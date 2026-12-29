// map.js
let map = null;
let playerMarker = null;
let isMapInitialized = false;
let savedBuildings = [];   // a környék épületei (a szervertől, cellánként), csak a böngészőben élnek
let buildingLocks = {};    // épület-azonosító -> zár lejárata (a szervertől); a később betöltött épületekre is ráhúzzuk
let buildingCaches = {};   // épület-azonosító -> az otthagyott zsákmány (📦) lejárata

// Van-e még elvihető, otthagyott zsákmány az épületben
function cacheUntilFor(id) {
    const until = buildingCaches[id];
    return until && until > Date.now() ? until : 0;
}
function applyBuildingCaches(caches) {
    if (!caches || typeof caches !== 'object') return;
    Object.keys(caches).forEach(id => { buildingCaches[id] = Number(caches[id]) || 0; });
}
let buildings = [];

// Egy épület zárolásának rögzítése. Ha az épület még nincs betöltve, csak megjegyezzük,
// és amikor az OSM-ből megérkezik, zároltként jelenik meg (így nem keletkezik név nélküli "csonk" bejegyzés).
// A zár lejárta után az épület magától újra lootolható lesz.
function applyBuildingLock(id, lockedUntil) {
    if (typeof id !== 'string') return;
    buildingLocks[id] = lockedUntil || null;
    const target = savedBuildings.find(sb => sb.id === id);
    if (target) target.lockedUntil = lockedUntil || null;
}

// A betöltött épületek zárállapotának lekérése a szervertől (kötegekben)
function requestBuildingStatus(ids) {
    if (typeof socket === 'undefined' || !socket || !socket.connected) return;
    for (let i = 0; i < ids.length; i += 500) {
        socket.emit('building_status', { ids: ids.slice(i, i + 500) });
    }
}

if (typeof socket !== 'undefined' && socket) {
    socket.on('building_status', (data) => {
        if (!data || !data.locks) return;
        Object.keys(data.locks).forEach(id => applyBuildingLock(id, data.locks[id]));
        applyBuildingCaches(data.caches);
        refreshMapMarkers();
    });

    // (Újra)csatlakozáskor a már betöltött épületek zárállapotát is lekérjük
    socket.on('connect', () => requestBuildingStatus(savedBuildings.map(b => b.id)));
}

let otherPlayerMarkers = {};
let hasFetchedRealGPS = false;


// --- TÉRKÉPSTÍLUS ---
// A CSS szűrő csak a térképcsempékre kerül (.zone-tiles), ezért az épületek és a játékosok jelölői
// megtartják a saját színüket. A választás a Menüben állítható, és a böngésző megjegyzi.
const MAP_STYLES = {
    military: { label: 'Katonai zöld', filter: 'sepia(0.85) hue-rotate(50deg) saturate(1.6) brightness(0.95) contrast(1.1)' },
    olive:    { label: 'Tompa olajzöld', filter: 'sepia(0.6) hue-rotate(35deg) saturate(1.3) brightness(0.85) contrast(1.05)' },
    nightvision: { label: 'Éjjellátó', filter: 'sepia(1) hue-rotate(65deg) saturate(3) brightness(1.1) contrast(1.25)' },
    original: { label: 'Eredeti (sötét)', filter: 'none' }
};
const MAP_STYLE_KEY = 'survival_go_map_style';
const DEFAULT_MAP_STYLE = 'military';

function loadMapStyle() {
    try {
        const saved = localStorage.getItem(MAP_STYLE_KEY);
        if (saved && MAP_STYLES[saved]) return saved;
    } catch (e) { /* a böngésző tárolója nem elérhető */ }
    return DEFAULT_MAP_STYLE;
}

let currentMapStyle = DEFAULT_MAP_STYLE;

// A csempék szűrője: a választott stílus, éjszaka sötétebben
function applyTileFilter() {
    const base = (MAP_STYLES[currentMapStyle] || MAP_STYLES[DEFAULT_MAP_STYLE]).filter;
    const parts = [base === 'none' ? '' : base, nightState.night ? 'brightness(0.5)' : ''].filter(Boolean);
    document.documentElement.style.setProperty('--zone-tile-filter', parts.length ? parts.join(' ') : 'none');
}

function applyMapStyle(name) {
    currentMapStyle = MAP_STYLES[name] ? name : DEFAULT_MAP_STYLE;
    applyTileFilter();
    try { localStorage.setItem(MAP_STYLE_KEY, name); } catch (e) { /* nincs teendő */ }
    const select = document.getElementById('map-style-select');
    if (select && select.value !== name) select.value = name;
}

// --- ÉJSZAKA ---
// A játékos SAJÁT helyén napnyugtától napkeltéig sötét van. Fényforrás (fáklya, elemlámpa, lámpás) nélkül
// csak NIGHT_VISIBILITY_METERS méterre látod az épületeket, fénnyel ugyanannyira, mint nappal.
const NIGHT_VISIBILITY_METERS = 30;
const nightState = { night: false, light: false };

// Van-e működő fényforrás (nem merült le, vagy van hozzá elem / lámpaolaj) – ugyanaz, mint a szerveren
function hasLightSource() {
    if (player.equipment && player.equipment.helmet === 'night_vision') return true; // v0.1.148: viselt éjjellátó
    if (player.lightOff) return false; // v0.1.164: kézzel lekapcsolva
    return !!SurvivalStats.findUsableLight(player.inventory, itemDatabase);
}

function updateNightState() {
    const pos = playerMarker ? playerMarker.getLatLng() : null;
    const night = !!(pos && SurvivalSun.isNight(pos.lat, pos.lng, new Date()));
    const light = hasLightSource();
    const changed = night !== nightState.night || light !== nightState.light;
    if (night !== nightState.night) {
        logMessage(night
            ? (light ? '🌙 Leszállt az éj. A fényforrásod világít.' : '🌙 Leszállt az éj. Fényforrás nélkül csak a közvetlen környezetedet látod!')
            : '☀️ Felkelt a nap.');
    }
    nightState.night = night;
    nightState.light = light;
    if (changed) applyTileFilter();
    const indicator = document.getElementById('night-indicator');
    if (indicator) {
        indicator.classList.toggle('hidden', !night);
        const hasAny = !!(player && SurvivalStats.findUsableLight(player.inventory || [], itemDatabase));
        indicator.textContent = night ? (light ? '🌙🔦 BE' : player.lightOff && hasAny ? `🌙 ${nightMeters()} m · KI` : `🌙 ${nightMeters()} m`) : '';
        // v0.1.164: koppintásra ki-/bekapcsolod a fényforrást
        indicator.title = hasAny ? (player.lightOff ? 'Koppints: fény bekapcsolása (lángnál gyufa kell)' : 'Koppints: fény lekapcsolása (nem fogy)') : '';
        indicator.style.cursor = hasAny ? 'pointer' : '';
        indicator.onclick = hasAny ? () => socket.emit('light_toggle') : null;
    }
    if (typeof updateWatch === 'function') updateWatch(); // a karórán NAP / ÉJ
}

// Látszik-e az épület (éjszaka fény nélkül csak a közelben)
function isBuildingVisible(bData) {
    if (!nightState.night || nightState.light || !playerMarker) return true;
    const pos = playerMarker.getLatLng();
    return SurvivalBuildings.distanceToBuilding({ lat: pos.lat, lng: pos.lng }, bData) <= nightMeters();
}
// éjjeli látótáv fény nélkül: alap + ételhatás (v0.1.92, pl. gombapaprikás)
function nightMeters() { return Math.max(10, NIGHT_VISIBILITY_METERS + (SurvivalStats.buffSum ? SurvivalStats.buffSum(player, 'night') : 0)); }

applyMapStyle(loadMapStyle());

// v0.1.145: ALAPTÉRKÉP – a szerveren lévő saját Magyarország-térképből (PMTiles, korlátlan, ingyenes).
// Ha a fájl még nincs a szerveren, vagy a rajzoló nem töltődött be, a régi Stadia-réteg a tartalék.
const OSM_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
function addStadiaLayer() {
    L.tileLayer('https://tiles.stadiamaps.com/tiles/alidade_smooth_dark/{z}/{x}/{y}{r}.png', {
        maxZoom: 20, className: 'zone-tiles',
        attribution: '&copy; <a href="https://stadiamaps.com/">Stadia Maps</a>, &copy; <a href="https://openmaptiles.org/">OpenMapTiles</a> ' + OSM_ATTR
    }).addTo(map);
}
function addBaseMap() {
    const url = '/tiles/hungary.pmtiles';
    fetch(url, { method: 'GET', headers: { Range: 'bytes=0-15' } }).then(r => {
        if (!(r.ok || r.status === 206) || !window.protomapsL) throw new Error('nincs saját térkép');
        const layer = protomapsL.leafletLayer({ url, flavor: 'dark', lang: 'hu', maxZoom: 20, maxDataZoom: 15, attribution: '<a href="https://protomaps.com">Protomaps</a> ' + OSM_ATTR });
        layer.addTo(map);
        const c = layer.getContainer && layer.getContainer(); if (c) c.classList.add('zone-tiles');
    }).catch(() => addStadiaLayer());
}
function initMap(lat, lng, realPosition) {
    if (map) return;
    map = L.map('map').setView([lat, lng], 17);
    map.on('zoomend moveend', () => { if (typeof scheduleCluster === 'function') scheduleCluster(); }); // v0.1.95: jelölőcsoportok
    addBaseMap(); // v0.1.145: saját térkép a szerverről (Stadia csak tartaléknak)

    const avatarFile = player.avatar || 'avatar1.png';
    const icon = L.divIcon({
        className: 'custom-player-icon',
        // Hímzett folt: vászon perem, varrás, benne az avatar (v0.1.11)
        html: myMarkerHtml(avatarFile),
        iconSize: [40, 40],
        iconAnchor: [20, 20]
    });
    playerMarker = L.marker([lat, lng], {icon: icon}).addTo(map);
    playerMarker.on('click', askCompass); // v0.1.151: iPhone-on az iránytű engedélye

    // Valódi GPS-helyzetnél rögtön betöltjük a környéket (az alapértelmezett, tartalék helynél nem)
    if (realPosition) {
        sendMyPosition(lat, lng, null);
        updateArea(lat, lng);
    }
    startTracking();

    initOtherPlayersListener();
    initBuildingSyncListener();

    // A lejárt zárak percenként eltűnnek a térképről
    setInterval(refreshMapMarkers, 30000); // lejárt zárak és 📦 zsákmányok frissítése
}

// Ugrás a karakterre: ha elhúztad a térképet, egy koppintással visszaáll rád (legalább a játék alapnagyításával)
// v0.1.158: KÖVETÉS – a gombra koppintva a térkép követi a karaktert, amíg el nem húzod (vagy a játék máshová nem ugrik).
// A nagyítás (csípés, +/-) nem kapcsolja ki. Újra koppintva visszaáll a követés.
let mapFollow = true, mapSelfMove = false, mapZooming = false;
function setMapFollow(on) {
    mapFollow = !!on;
    const b = document.getElementById('btn-recenter'); if (b) b.classList.toggle('following', mapFollow);
}
function mapMoveSelf(fn) { mapSelfMove = true; try { fn(); } finally { setTimeout(() => { mapSelfMove = false; }, 450); } }
function initMapFollow() {
    if (!map || map._sgFollow) return; map._sgFollow = true;
    map.on('zoomstart', () => { mapZooming = true; });
    map.on('zoomend', () => { setTimeout(() => { mapZooming = false; }, 50); });
    map.on('dragstart', () => setMapFollow(false));
    map.on('movestart', () => { if (!mapSelfMove && !mapZooming) setMapFollow(false); });
    setMapFollow(mapFollow);
}
// v0.1.237: a játékos ne a képernyő mértani közepére kerüljön, hanem a fenti és a lenti kezelőfelület közötti szabad sáv közepére
// (eddig a lenti sávok – napló, gyorsgombok, állapotcsíkok – miatt a karakter túl lent, a napló környékén volt)
function mapViewCenter(lat, lng, zoom) {
    try {
        const el = map.getContainer().getBoundingClientRect();
        const vis = (e) => e && e.offsetParent !== null && e.getBoundingClientRect().height > 0;
        const top = [...document.querySelectorAll('.sg-top')].filter(vis).reduce((m, e) => Math.max(m, e.getBoundingClientRect().bottom), el.top);
        const bot = ['game-log', 'quickbar', 'hud-bottom'].map(id => document.getElementById(id)).filter(vis).reduce((m, e) => Math.min(m, e.getBoundingClientRect().top), el.bottom);
        if (!(bot - top > 120)) return L.latLng(lat, lng);
        const dy = Math.round((el.top + el.height / 2) - (top + bot) / 2); // ennyivel feljebb kell látszania
        const z = zoom == null ? map.getZoom() : zoom;
        return map.unproject(map.project(L.latLng(lat, lng), z).add([0, Math.max(-200, Math.min(200, dy))]), z);
    } catch (e) { return L.latLng(lat, lng); }
}
function followPlayer(lat, lng) {
    if (!mapFollow || !map || mapZooming) return;
    const t = mapViewCenter(lat, lng), c = map.getCenter(); if (Math.abs(c.lat - t.lat) < 1e-6 && Math.abs(c.lng - t.lng) < 1e-6) return;
    mapMoveSelf(() => map.panTo(t, { animate: true, duration: 0.6 }));
}
function recenterOnPlayer() {
    if (!map || !playerMarker) return;
    initMapFollow();
    const pos = playerMarker.getLatLng();
    const zoom = typeof map.getZoom === 'function' ? Math.max(map.getZoom(), 17) : 17;
    mapMoveSelf(() => map.setView(mapViewCenter(pos.lat, pos.lng, zoom), zoom, { animate: true }));
    setMapFollow(true);
    try { if (!localStorage.getItem('sgFollowTip') && typeof showToast === 'function') { localStorage.setItem('sgFollowTip', '1'); showToast('Követés bekapcsolva. Ha elhúzod a térképet, kikapcsol.'); } } catch (e) { }
}

let lastGpsAccuracy = null; // a bevezető GPS-ellenőrzéséhez
// v0.1.148: lezárt / háttérbe tett telefon után az első jelek még régiek lehetnek: ezek nem számítanak GPS-ugrásnak
let lastFixAge = null, resumedAt = 0;
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') resumedAt = Date.now(); });
window.addEventListener('pageshow', () => { resumedAt = Date.now(); });
const gpsLast = { sent: null, sentAt: 0, drawn: null, drawnAt: 0 };
function distM(a, lat, lng) { const dy = (lat - a.lat) * 111320, dx = (lng - a.lng) * 111320 * Math.cos(lat * Math.PI / 180); return Math.hypot(dx, dy); }
function startTracking() {
    if ("geolocation" in navigator) {
        navigator.geolocation.watchPosition(position => {
            const lat = position.coords.latitude;
            const lng = position.coords.longitude;
            const accuracy = position.coords.accuracy;
            lastGpsAccuracy = accuracy;
            { const c = position.coords; window._gpsX = { alt: typeof c.altitude === 'number' ? Math.round(c.altitude) : null, aa: typeof c.altitudeAccuracy === 'number' ? Math.round(c.altitudeAccuracy) : null, spd: typeof c.speed === 'number' ? Math.round(c.speed * 10) / 10 : null }; } // v0.1.229
            lastFixAge = typeof position.timestamp === 'number' ? Math.max(0, Date.now() - position.timestamp) : null;
            if (typeof position.coords.heading === 'number' && isFinite(position.coords.heading) && (position.coords.speed || 0) > 0.7) setHeading(position.coords.heading, 'gps'); // v0.1.151

            hideGpsProblem();
            window._gpsOkAt = Date.now(); // v0.1.215
            if (playerMarker) {
                // Ha ez az első valódi GPS jel, oda ugrik a térkép
                initMapFollow();
                if (!hasFetchedRealGPS) {
                    mapMoveSelf(() => map.setView([lat, lng], 17));
                    hasFetchedRealGPS = true;
                    logMessage("[GPS] Valódi pozíció rögzítve, épületek betöltése...");
                }

                // A megtett távot, a fáradtságot és a mozgásért járó XP-t a szerver számolja
                // a beküldött pozíciókból (a GPS pontosságát is elküldjük a szűréshez).
                playerMarker.setLatLng([lat, lng]);
                if (hasFetchedRealGPS) followPlayer(lat, lng); // v0.1.158: követés

                // v0.1.210: AKKUKÍMÉLÉS – állva nem küldjük és nem rajzoljuk újra másodpercenként ugyanazt.
                // A szerver a mozgást ugyanúgy megkapja (2 m-enként vagy 4 mp-enként), a térkép 5 m-enként vagy 8 mp-enként frissül.
                const nowFix = Date.now(), movedSent = gpsLast.sent ? distM(gpsLast.sent, lat, lng) : Infinity, movedDrawn = gpsLast.drawn ? distM(gpsLast.drawn, lat, lng) : Infinity;
                if (movedSent >= 2 || nowFix - gpsLast.sentAt >= 4000) { sendMyPosition(lat, lng, accuracy); gpsLast.sent = { lat, lng }; gpsLast.sentAt = nowFix; }
                if (movedDrawn >= 5 || nowFix - gpsLast.drawnAt >= 8000) {
                    gpsLast.drawn = { lat, lng }; gpsLast.drawnAt = nowFix;
                    updateArea(lat, lng);  // folyamatos betöltés: előtted megjelennek, mögötted eltűnnek az épületek
                    refreshMapMarkers();   // éjszaka a látható kör a játékossal együtt mozog
                }
            }

            if (!isMapInitialized && map && hasFetchedRealGPS) {
                mapMoveSelf(() => map.setView([lat, lng], 17));
                isMapInitialized = true;
            }
        }, error => {
            showGpsProblem(error);
            // v0.1.133: GPS-hiba naplózása (alkalmanként egyszer), hogy lássuk, hány embernél ez a gond
            // v0.1.215: a pillanatnyi időtúllépés (bent a házban, lassú első jel) nem hiba, ha utána megjön a jel: csak akkor naplózzuk, ha 60 mp alatt sem lett pozíció
            const gpsLogNow = () => { try { if (!window._gpsErrSent && typeof socket !== 'undefined') { window._gpsErrSent = true; socket.emit('gps_problem', { code: error && error.code, apple: typeof isAppleDevice === 'function' && isAppleDevice(), ua: navigator.userAgent, pwa: typeof isRunningAsApp === 'function' && isRunningAsApp(), explained: (() => { try { return localStorage.getItem('sgGpsExplained') === '1'; } catch (e) { return null; } })() }); } } catch (e) { /* */ } };
            if (error && error.code === 1) gpsLogNow();
            else if (!window._gpsErrTimer) { const t0 = Date.now(); window._gpsErrTimer = setTimeout(() => { window._gpsErrTimer = null; if (!window._gpsOkAt || window._gpsOkAt < t0) gpsLogNow(); }, 60000); }
        }, { 
            enableHighAccuracy: true,
            timeout: 20000,
            maximumAge: 0
        });
    }
}

// ===================== ÉPÜLETEK BETÖLTÉSE: TÉRKÉPRÁCS =====================
// A térkép kb. 200 x 200 méteres cellákra van osztva (buildings.js). Mindig be van töltve a cella,
// amelyben állsz, és a 8 szomszédja (~300 m körülötted), a haladási irányodban pedig előre is töltünk.
// Ami 2 cellánál messzebb került, az lekerül a térképről. Az épületeket a SZERVER adja (ő tárolja
// és kérdezi le az OSM-ből), így egy már bejárt környék azonnal betöltődik.
const AREA_RING = 1;                  // 3 x 3 cella körülötted
const AREA_KEEP_RING = 2;             // ennél messzebbi cellák épületei eltűnnek
const AREA_LOOKAHEAD_METERS = 200;    // ennyivel előrébb is töltünk a haladási irányban
const AREA_HEADING_MIN_METERS = 25;   // ekkora elmozdulás után számolunk új haladási irányt
const AREA_PENDING_TIMEOUT_MS = 40000;
const AREA_RETRY_MS = 15000;          // sikertelen cellát ennyi idő múlva kérünk újra

const areaCells = new Map();          // cellaazonosító -> { state: 'pending' | 'loaded' | 'failed', at }
let areaPosition = null;              // az utolsó ismert hely
let areaHeadingFrom = null;           // a haladási irány számításának kiindulópontja
let areaHeading = null;               // egységvektor méterben { north, east }
let areaRetryTimer = null;

// A ponttól adott irányban adott távolságra lévő pont
function areaProject(lat, lng, heading, meters) {
    return {
        lat: lat + (heading.north * meters) / 111320,
        lng: lng + (heading.east * meters) / (111320 * Math.cos(lat * Math.PI / 180))
    };
}

function updateAreaHeading(lat, lng) {
    if (!areaHeadingFrom) { areaHeadingFrom = { lat, lng }; return; }
    const north = (lat - areaHeadingFrom.lat) * 111320;
    const east = (lng - areaHeadingFrom.lng) * 111320 * Math.cos(lat * Math.PI / 180);
    const dist = Math.hypot(north, east);
    if (dist < AREA_HEADING_MIN_METERS) return;
    areaHeading = { north: north / dist, east: east / dist };
    areaHeadingFrom = { lat, lng };
}

function updateAreaIndicator() {
    const el = document.getElementById('area-loading');
    if (!el) return;
    let pending = false;
    areaCells.forEach(st => { if (st.state === 'pending') pending = true; });
    el.classList.toggle('hidden', !pending);
}

function updateArea(lat, lng) {
    if (typeof lat !== 'number' || typeof lng !== 'number') return;
    areaPosition = { lat, lng };
    updateAreaHeading(lat, lng);
    const now = Date.now();
    const current = SurvivalBuildings.cellOf(lat, lng);

    const wanted = new Set(SurvivalBuildings.cellsAround(lat, lng, AREA_RING));
    if (areaHeading) {
        const ahead = areaProject(lat, lng, areaHeading, AREA_LOOKAHEAD_METERS);
        SurvivalBuildings.cellsAround(ahead.lat, ahead.lng, 1).forEach(id => wanted.add(id));
    }

    // A messze került cellák épületei lekerülnek a térképről
    const dropped = new Set();
    areaCells.forEach((st, id) => {
        if (!wanted.has(id) && SurvivalBuildings.cellDistance(id, current) > AREA_KEEP_RING) dropped.add(id);
    });
    if (dropped.size > 0) {
        dropped.forEach(id => areaCells.delete(id));
        savedBuildings = savedBuildings.filter(b => !dropped.has(b.cell));
        refreshMapMarkers();
    }

    // A hiányzó (vagy újrapróbálandó) cellák kérése
    const need = [...wanted].filter(id => {
        const st = areaCells.get(id);
        if (!st) return true;
        if (st.state === 'pending') return now - st.at > AREA_PENDING_TIMEOUT_MS;
        if (st.state === 'failed') return now - st.at > AREA_RETRY_MS;
        return false;
    });
    if (need.length > 0 && typeof socket !== 'undefined' && socket && socket.connected) {
        need.forEach(id => areaCells.set(id, { state: 'pending', at: now }));
        socket.emit('area_request', { cells: need });
    }
    updateAreaIndicator();
}

function scheduleAreaRetry(ms) {
    if (areaRetryTimer) return;
    areaRetryTimer = setTimeout(() => {
        areaRetryTimer = null;
        if (areaPosition) updateArea(areaPosition.lat, areaPosition.lng);
    }, ms);
}

if (typeof socket !== 'undefined' && socket) {
    socket.on('area_data', (data) => {
        if (!data || typeof data !== 'object') return;
        const now = Date.now();
        const locks = data.locks && typeof data.locks === 'object' ? data.locks : {};
        Object.keys(locks).forEach(id => { buildingLocks[id] = locks[id]; });
        applyBuildingCaches(data.caches);

        const known = new Set(savedBuildings.map(b => b.id));
        let added = 0;
        const cells = data.cells && typeof data.cells === 'object' ? data.cells : {};
        Object.keys(cells).forEach(cellId => {
            const st = areaCells.get(cellId);
            if (!st) return; // közben messze kerültünk tőle
            areaCells.set(cellId, { state: 'loaded', at: now });
            (Array.isArray(cells[cellId]) ? cells[cellId] : []).forEach(b => {
                if (!b || typeof b.id !== 'string' || known.has(b.id)) return;
                if (typeof b.lat !== 'number' || typeof b.lng !== 'number' || typeof b.name !== 'string') return;
                known.add(b.id);
                savedBuildings.push({
                    id: b.id, cell: cellId, lat: b.lat, lng: b.lng, bounds: SurvivalBuildings.cleanBounds(b.bounds),
                    type: b.type, name: b.name, lockedUntil: buildingLocks[b.id] || null, trader: !!b.trader // v0.1.86: a szerver jelöli ki
                });
                added++;
            });
        });

        (Array.isArray(data.failed) ? data.failed : []).forEach(id => {
            if (areaCells.has(id)) areaCells.set(id, { state: 'failed', at: now });
        });
        if (Array.isArray(data.failed) && data.failed.length > 0) {
            logMessage("[Zóna] A környék egy részét most nem sikerült betölteni, kicsit később újra próbálkozik.");
            scheduleAreaRetry(AREA_RETRY_MS + 500);
        }

        // Még nincs pozíciója a szervernek / túl sok kérés: rövidesen újra
        if (Array.isArray(data.retry) && data.retry.length > 0) {
            data.retry.forEach(id => { if (areaCells.has(id)) areaCells.delete(id); });
            scheduleAreaRetry(2000);
        }

        if (added > 0 || Object.keys(locks).length > 0) refreshMapMarkers();
        updateAreaIndicator();
    });

    // v0.1.146: a stáb berajzolt egy hiányzó épületet (vagy töröltek egy saját házat): az a környék újratöltődik
    socket.on('area_invalidate', (d) => {
        if (!d || typeof d.lat !== 'number' || typeof d.lng !== 'number') return;
        const r = Math.max(100, Math.min(3000, (Number(d.km) || 0.4) * 1000)) + 200, drop = new Set();
        areaCells.forEach((st, id) => { const c = SurvivalBuildings.cellCenter(id); if (c && SurvivalBuildings.haversine(c.lat, c.lng, d.lat, d.lng) <= r) drop.add(id); });
        if (!drop.size) return;
        drop.forEach(id => areaCells.delete(id));
        savedBuildings = savedBuildings.filter(b => !drop.has(b.cell));
        refreshMapMarkers();
        if (areaPosition) updateArea(areaPosition.lat, areaPosition.lng);
    });
    // (Újra)csatlakozáskor a félbemaradt kéréseket újraküldjük
    socket.on('connect', () => {
        areaCells.forEach((st, id) => { if (st.state === 'pending') areaCells.delete(id); });
        if (areaPosition) {
            sendMyPosition(areaPosition.lat, areaPosition.lng, null, true); // lezárt telefon után ez már régi hely lehet
            updateArea(areaPosition.lat, areaPosition.lng);
        }
    });
}

// Menekülés utáni SZEMÉLYES zár (csak neked): az ellenség még bent van
function dangerUntilFor(id) {
    const until = player.dangerUntil && player.dangerUntil[id];
    return until && until > Date.now() ? until : 0;
}

// Egy épület jelölőjének kinézete:
//  'locked' (mindenkinek zárva, kifosztották): piros lakat
//  'danger' (csak neked, elmenekültél onnan): narancs figyelmeztető jel
//  'free': a típus ikonja és színe
// a túl sötét típusszínt kivilágosítjuk, hogy a sötét térképen is látsszon a gyűrű
const _poiRingCache = {};
function poiRing(hex) {
    if (_poiRingCache[hex]) return _poiRingCache[hex];
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return hex;
    let [r, g, b] = [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16));
    const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    const mix = lum < 0.2 ? 0.25 : lum < 0.3 ? 0.1 : 0; // v0.1.100: csak a nagyon sötét színek világosodnak (a tompa színek maradnak tompák)
    [r, g, b] = [r, g, b].map(v => Math.round(v + (255 - v) * mix));
    return (_poiRingCache[hex] = `rgb(${r},${g},${b})`);
}
// v0.1.38: nagyobb, kontrasztosabb jelölő – sötét alap, a típus színes gyűrűje, világosított festett ikon
function buildingMarkerIcon(bData, state) {
    // partnerhely (v0.1.51): a partner logója (partners-ui.js)
    if (bData.type === 'Partnerhely' && typeof partnerMarkerIcon === 'function' && state !== 'cache') { const pi = partnerMarkerIcon(bData, state); if (pi) return pi; }
    // v0.1.47: a műhely / olvasztó / edzőterem kis jelvényt kap (kifosztva is használható)
    const ti = SurvivalBuildings.typeInfo(bData.type), st = SurvivalBuildings.stationsAt(bData); // csak néhány épület műhely / olvasztó
    const svc = !SurvivalBuildings.isBank(bData.type) && SurvivalBuildings.traderAt(bData) ? '💰' : ''; // kereskedő (v0.1.53; a bank saját ikont kap)
    const badgeEmoji = svc || (ti.gym ? '💪' : st.includes('workshop') ? '🔨' : st.includes('smelter') ? '🔥' : st.includes('lab') ? '🧪' : st.includes('distiller') ? '🥃' : ''); // v0.1.96: labor, lepárló
    const badge = badgeEmoji && typeof sgEmojiIcon === 'function' ? `<span class="sg-poi-badge">${sgEmojiIcon(badgeEmoji, 'sg-poi-badge-img')}</span>` : '';
    const mk = (ring, emoji, extra) => {
        ring = poiRing(ring);
        const ic = typeof sgEmojiIcon === 'function' ? sgEmojiIcon(emoji, 'sg-poi-img') : emoji;
        return `<div class="sg-poi${extra ? ' ' + extra : ''}" style="--ring:${ring}" data-noicon>${ic}${state === 'cache' || state === 'danger' ? '' : badge}</div>`;
    };
    let iconHtml;
    if (state === 'cache') iconHtml = mk('#fbbf24', '📦', 'sg-poi-glow');        // otthagyott holmi: bárki elviheti 30 percig
    else if (state === 'danger') iconHtml = mk('#fb923c', '⚠️', 'sg-poi-dash');   // elmenekültél onnan
    else if (state === 'locked') iconHtml = mk('#ef4444', '🔒', 'sg-poi-dim');    // kifosztva
    else if (SurvivalBuildings.atmBroken && SurvivalBuildings.atmBroken(bData)) { // v0.1.161: a sérült automata saját képet kap
        iconHtml = `<div class="sg-poi" style="--ring:${poiRing('#c0603a')}" data-noicon>${typeof sgIcon === 'function' ? sgIcon('atm-broken', 'sg-poi-img') : '🏧'}</div>`;
    }
    else if (ti.art && typeof sgIcon === 'function') { // v0.1.207: saját térképi kép (pl. Fészer, Kamra, Ól, Pajta)
        iconHtml = `<div class="sg-poi" style="--ring:${poiRing(SurvivalBuildings.familyOf(bData.type).color)}" data-noicon>${sgIcon(ti.art, 'sg-poi-img')}${badge}</div>`;
    }
    else { const c = SurvivalBuildings.typeInfo(bData.type); iconHtml = mk(SurvivalBuildings.familyOf ? SurvivalBuildings.familyOf(bData.type).color : c.color, c.icon); } // v0.1.95: színcsalád
    if (SurvivalBuildings.isAtm && SurvivalBuildings.isAtm(bData.type)) return L.divIcon({ className: 'custom-icon sg-atm', html: iconHtml, iconSize: [26, 26], iconAnchor: [13, 13] }); // v0.1.161: kisebb jelölő
    return L.divIcon({ className: 'custom-icon', html: iconHtml, iconSize: [33, 33], iconAnchor: [16, 16] });
}

// A jelölők FOKOZATOS frissítése: új épületnél új jelölő, zárállapot-változásnál csak az ikon cserélődik,
// az elfelejtett épületek jelölője eltűnik. (Eddig minden frissítés az összes jelölőt újraépítette.)
// biztonságos zóna köre (v0.1.74): külön réteg a jelölők FÖLÖTT, hogy ne takarják; a koppintás átmegy rajta
// v0.1.86: a kitöltés külön rétegen, a réteg egészére adott áttetszőséggel: az egymást fedő körök így nem sötétednek össze,
// és a jelölők alatt van (az épületek látszanak). A szaggatott szél a jelölők fölött marad. Kikapcsolható a Menüben.
function safeZonePane() {
    if (!map.getPane('sgSafe')) { const p = map.createPane('sgSafe'); p.style.zIndex = 640; p.style.pointerEvents = 'none'; }
    if (!map.getPane('sgSafeFill')) { const p = map.createPane('sgSafeFill'); p.style.zIndex = 390; p.style.pointerEvents = 'none'; p.style.opacity = '0.14'; }
    safeZoneApply();
    return 'sgSafe';
}
function safeZoneOn() { try { return localStorage.getItem('sg_safe_zone') !== 'off'; } catch (e) { return true; } }
function safeZoneApply() {
    if (!map) return; const on = safeZoneOn();
    ['sgSafe', 'sgSafeFill'].forEach(k => { const p = map.getPane(k); if (p) p.style.display = on ? '' : 'none'; });
    const cb = document.getElementById('safe-zone-toggle'); if (cb) cb.checked = on;
}
function toggleSafeZone(on) { try { localStorage.setItem('sg_safe_zone', on ? 'on' : 'off'); } catch (e) { } safeZoneApply(); }
const markerById = new Map(); // épület-azonosító -> { id, lat, lng, name, type, looted, lockedUntil, marker }
function refreshMapMarkers() {
    if (!map) return;
    updateNightState();
    drawFenceSites(); // v0.1.164
    const now = Date.now();
    const alive = new Set();

    savedBuildings.forEach(bData => {
        // Csak a teljes (név + koordináta) épületek rajzolhatók ki
        if (!bData || typeof bData.name !== 'string' || typeof bData.lat !== 'number' || typeof bData.lng !== 'number') return;
        alive.add(bData.id);
        const locked = !!(bData.lockedUntil && now < bData.lockedUntil);
        const state = cacheUntilFor(bData.id) ? 'cache' : locked ? 'locked' : (dangerUntilFor(bData.id) ? 'danger' : 'free');

        let obj = markerById.get(bData.id);
        if (!obj) {
            const marker = L.marker([bData.lat, bData.lng], { icon: buildingMarkerIcon(bData, state), zIndexOffset: isServiceSpot(bData) ? 300 : 0 }).addTo(map); // a kereskedő / bank / kórház a csoportok fölött
            obj = { id: bData.id, lat: bData.lat, lng: bData.lng, bounds: bData.bounds, name: bData.name, type: bData.type, trader: !!bData.trader, looted: locked, state, lockedUntil: bData.lockedUntil, marker };
            marker.on('click', () => { if (typeof shelterSwallowClick === 'function' && shelterSwallowClick()) return; interactWithBuilding(obj); });
            // bank és kereskedő körül biztonságos zóna: zöld szaggatott kör (v0.1.67)
            if (!SurvivalBuildings.isBank(bData.type) && SurvivalBuildings.traderAt(bData)) { // v0.1.249: csak a kereskedő körül
                const zr = SurvivalBuildings.serviceZoneR ? SurvivalBuildings.serviceZoneR(bData) : 120;
                obj.zone = L.circle([bData.lat, bData.lng], { pane: safeZonePane(), radius: zr, color: '#b8f08a', opacity: 0.8, weight: 2, dashArray: '8 7', fill: false, interactive: false, className: 'sg-safe-ring' }).addTo(map);
                obj.zoneFill = L.circle([bData.lat, bData.lng], { pane: 'sgSafeFill', radius: zr, stroke: false, fillColor: '#7fd65a', fillOpacity: 1, interactive: false }).addTo(map); // v0.1.74: a jelölők fölött, halványzöld belsővel
            }
            markerById.set(bData.id, obj);
        } else if (obj.state !== state || obj.trader !== !!bData.trader) {
            obj.trader = !!bData.trader; // a kereskedő a marker menüjében is (v0.1.102)
            obj.marker.setIcon(buildingMarkerIcon(bData, state));
        }
        obj.looted = locked;
        obj.state = state;
        obj.lockedUntil = bData.lockedUntil;

        // Éjszakai láthatóság
        const visible = isBuildingVisible(bData);
        if (obj.visible === undefined) obj.visible = true;
        if (visible !== obj.visible) {
            if (visible) obj.marker.addTo(map);
            else map.removeLayer(obj.marker);
            obj.visible = visible;
        }
    });

    markerById.forEach((obj, id) => {
        if (alive.has(id)) return;
        if (obj.visible !== false) map.removeLayer(obj.marker);
        if (obj.zone) map.removeLayer(obj.zone);
        if (obj.zoneFill) map.removeLayer(obj.zoneFill);
        markerById.delete(id);
    });
    buildings = Array.from(markerById.values());
    clusterMarkers();
}

// ---------- CSOPORTOSÍTÁS (v0.1.95): az egymásra lógó épületjelölők egy körbe olvadnak, rajta a darabszám ----------
// A kör szeletei a bent lévő helyek színcsaládjai. Koppintásra lista nyílik, onnan választod ki az épületet.
let clusterLayer = null, clusterTimer = null;
// v0.1.102: a szolgáltató helyek (kereskedő, bank, kórház) soha nem bújnak el egy csoportban: mindig külön látszanak
function isServiceSpot(o) { return SurvivalBuildings.isBank(o.type) || (SurvivalBuildings.isAtm && SurvivalBuildings.isAtm(o.type)) || SurvivalBuildings.traderAt(o) || SurvivalBuildings.isHospital(o.type); }
function clusterable(o) { return o.visible !== false && o.type !== 'Partnerhely' && (o.state === 'free' || o.state === 'locked') && !isServiceSpot(o); }
function showBuildingMarker(o, on) {
    if (o.visible === false) return;
    const has = map.hasLayer(o.marker);
    if (on && !has) o.marker.addTo(map); else if (!on && has) map.removeLayer(o.marker);
}
function clusterMarkers() {
    if (!map) return;
    if (!clusterLayer) clusterLayer = L.layerGroup().addTo(map);
    clusterLayer.clearLayers();
    const z = map.getZoom(), R = z >= 19 ? 12 : z >= 17 ? 26 : 30;
    const view = map.getBounds().pad(0.25);
    const groups = [], grid = new Map(), key = (x, y) => Math.floor(x / R) + ':' + Math.floor(y / R);
    markerById.forEach(o => {
        if (!clusterable(o) || !view.contains([o.lat, o.lng])) { showBuildingMarker(o, true); return; }
        const p = map.latLngToLayerPoint([o.lat, o.lng]);
        const gx = Math.floor(p.x / R), gy = Math.floor(p.y / R);
        let g = null;
        for (let dx = -1; dx <= 1 && !g; dx++) for (let dy = -1; dy <= 1 && !g; dy++) {
            (grid.get((gx + dx) + ':' + (gy + dy)) || []).some(c => { if (Math.hypot(c.x - p.x, c.y - p.y) < R) { g = c; return true; } return false; });
        }
        if (!g) { g = { x: p.x, y: p.y, items: [] }; groups.push(g); const k = key(p.x, p.y); (grid.get(k) || grid.set(k, []).get(k)).push(g); }
        g.items.push(o);
    });
    groups.forEach(g => {
        if (g.items.length === 1) { showBuildingMarker(g.items[0], true); return; }
        g.items.forEach(o => showBuildingMarker(o, false));
        const lat = g.items.reduce((a, o) => a + o.lat, 0) / g.items.length, lng = g.items.reduce((a, o) => a + o.lng, 0) / g.items.length;
        const cols = g.items.map(o => o.state === 'locked' ? '#7a2a2a' : SurvivalBuildings.familyOf(o.type).color);
        const step = 360 / cols.length;
        const conic = cols.map((c, i) => `${c} ${Math.round(i * step)}deg ${Math.round((i + 1) * step)}deg`).join(',');
        const free = g.items.filter(o => o.state === 'free').length;
        const html = `<div class="sg-cluster${free ? '' : ' all-locked'}" style="background:conic-gradient(${conic})"><b>${g.items.length}</b></div>`;
        const m = L.marker([lat, lng], { icon: L.divIcon({ className: 'custom-icon', html, iconSize: [36, 36], iconAnchor: [18, 18] }), zIndexOffset: 100 });
        m.on('click', () => { if (typeof shelterSwallowClick === 'function' && shelterSwallowClick()) return; openClusterList(g.items); });
        clusterLayer.addLayer(m);
    });
}
function scheduleCluster() { clearTimeout(clusterTimer); clusterTimer = setTimeout(clusterMarkers, 120); }
// v0.1.153: összevont épületek listája – egy tag átkutatása után a lista magától visszajön (ne kelljen újra megkeresni)
let clusterReturn = null;
function reopenClusterList(delay) {
    const c = clusterReturn; if (!c || Date.now() - c.at > 10 * 60000) { clusterReturn = null; return; }
    setTimeout(() => {
        if (clusterReturn !== c) return;
        const busy = ['loot-modal', 'combat-modal'].some(id => { const m = document.getElementById(id); return m && !m.classList.contains('hidden'); });
        if (busy || document.getElementById('sg-clist')) return;
        openClusterList(c.items); clusterReturn = c; c.at = Date.now();
    }, delay || 400);
}
window.reopenClusterList = reopenClusterList;
function closeClusterList() { const el = document.getElementById('sg-clist'); if (el) el.remove(); }
function openClusterList(items) {
    closeClusterList();
    const here = playerMarker ? playerMarker.getLatLng() : null;
    const rows = items.map(o => {
        const ti = SurvivalBuildings.typeInfo(o.type), fam = SurvivalBuildings.familyOf(o.type);
        const d = here ? Math.round(SurvivalBuildings.distanceToBuilding({ lat: here.lat, lng: here.lng }, o)) : null;
        const ic = typeof sgEmojiIcon === 'function' ? sgEmojiIcon(o.state === 'locked' ? '🔒' : ti.icon, 'sg-poi-img') : '';
        const st = o.state === 'locked' ? `kifosztva${o.lockedUntil ? ' · ' + Math.max(1, Math.ceil((o.lockedUntil - Date.now()) / 60000)) + ' p' : ''}` : '';
        return { o, d, html: `<span class="sg-poi" style="--ring:${o.state === 'locked' ? '#ef4444' : fam.color}">${ic}</span><span class="cl-txt"><b>${escapeAttr(o.name)}</b><small>${escapeAttr(o.type || '')}${st ? ' · ' + st : ''}</small></span>${d !== null ? `<i>${d} m</i>` : ''}` };
    }).sort((a, b) => (a.d ?? 0) - (b.d ?? 0));
    const el = document.createElement('div'); el.id = 'sg-clist';
    el.innerHTML = `<div class="cl-veil"></div><div class="cl-box"><div class="cl-head"><span>${items.length} HELY ITT</span><button class="cl-x">✕</button></div><div class="cl-list"></div><div class="sg-tip cl-hint">Koppints egy helyre. Hosszan nyomva menedéknek választhatod.</div></div>`;
    const list = el.querySelector('.cl-list');
    rows.forEach(r => {
        const b = document.createElement('button'); b.className = 'cl-row'; b.innerHTML = r.html;
        let t = null, long = false;
        const start = () => { long = false; clearTimeout(t); t = setTimeout(() => { long = true; closeClusterList(); if (typeof openShelterClaimFor === 'function') openShelterClaimFor(r.o); }, 550); };
        const stop = () => clearTimeout(t);
        b.addEventListener('touchstart', start, { passive: true }); b.addEventListener('touchend', stop); b.addEventListener('touchmove', stop, { passive: true });
        b.addEventListener('mousedown', start); b.addEventListener('mouseup', stop); b.addEventListener('mouseleave', stop);
        b.addEventListener('contextmenu', (e) => e.preventDefault());
        b.addEventListener('click', () => { if (long) return; closeClusterList(); clusterReturn = { items, at: Date.now() }; interactWithBuilding(r.o); });
        list.appendChild(b);
    });
    const closeAll = () => { clusterReturn = null; closeClusterList(); };
    el.querySelector('.cl-veil').onclick = closeAll; el.querySelector('.cl-x').onclick = closeAll;
    document.body.appendChild(el);
}

function closeWorkshopModal() {
    const modal = document.getElementById('workshop-modal');
    if (modal) {
        modal.classList.add('hidden');
    }
}

// Átkutatási távolság (méter, GPS-tűréssel): ugyanaz, mint a szerveren – 30 m + 15 m tűrés,
// + Hosszú kar képesség, + nagy épületnél (pl. pláza) a típus bónusza
function lootReachMeters(b) {
    let fx = {};
    try { if (typeof SurvivalSkills !== 'undefined' && typeof player !== 'undefined') fx = SurvivalSkills.fxOf(player) || {}; } catch (e) { fx = {}; }
    const newbie = (typeof player !== 'undefined' && player && (player.level || 1) <= 3) ? 50 : 0; // v0.1.133: kezdő hatótáv a 3. szintig
    // v0.1.141: bekerített ipari helynél a Csapszegvágóval a kerítésen át (a szerver azt is nézi, hogy gyalog jöttél-e)
    const fence = b && !b.site && SurvivalBuildings.isFenced && SurvivalBuildings.isFenced(b.type) && typeof player !== 'undefined' && player && (player.inventory || []).some(s => s && (window.ItemKeys ? ItemKeys.base(s.key) : s.key) === 'bolt_cutters') ? SurvivalBuildings.FENCE_BONUS_M : 0;
    return 30 + (fx.lootRange || 0) + ((b && SurvivalBuildings.typeInfo(b.type).lootRangeBonus) || 0) + newbie + fence;
}

// ===== INTERAKCIÓS HATÓSUGÁR (v0.1.151, Discord-ötlet): ha túl messze vagy, a térképen megjelenik, honnan érhető el az épület
let reachRing = null, reachTimer = null;
function showReachRing(b, reach, distance) {
    if (!map || !b) return;
    if (reachRing) { map.removeLayer(reachRing); reachRing = null; }
    clearTimeout(reachTimer);
    const bb = SurvivalBuildings.cleanBounds ? SurvivalBuildings.cleanBounds(b.bounds) : null;
    const box = bb || { minlat: b.lat, maxlat: b.lat, minlon: b.lng, maxlon: b.lng };
    const mLat = 1 / 111320, mLng = 1 / (111320 * Math.cos(((box.minlat + box.maxlat) / 2) * Math.PI / 180));
    const corners = [[box.maxlat, box.maxlon, 0], [box.minlat, box.maxlon, 90], [box.minlat, box.minlon, 180], [box.maxlat, box.minlon, 270]];
    const pts = [];
    corners.forEach(([la, lo, start]) => { for (let a = start; a <= start + 90; a += 10) { const r = a * Math.PI / 180; pts.push([la + Math.cos(r) * reach * mLat, lo + Math.sin(r) * reach * mLng]); } });
    reachRing = L.polygon(pts, { color: '#5fd3a8', weight: 2, dashArray: '6 5', fillColor: '#5fd3a8', fillOpacity: 0.12, interactive: false }).addTo(map);
    reachRing.bindTooltip(`Innen kutatható: ${reach} m-en belül · most ${Math.round(distance)} m`, { permanent: true, direction: 'top', className: 'sg-reach-tip', offset: [0, -4] }).openTooltip(L.latLng(box.maxlat + reach * mLat, (box.minlon + box.maxlon) / 2));
    reachTimer = setTimeout(() => { if (reachRing) { map.removeLayer(reachRing); reachRing = null; } }, 10000);
}
function interactWithBuilding(b) {
    // partnerhely (v0.1.51): előbb a partner ablaka (leírás, nyitvatartás), onnan indul az átkutatás
    if (b && b.type === 'Partnerhely' && !b._partnerGo && typeof partnerOpen === 'function' && partnerOpen(b)) return;
    if (!playerMarker) {
        logMessage("Várd meg a GPS pozíciót!");
        return;
    }
    const pLatLng = playerMarker.getLatLng();
    const distance = SurvivalBuildings.distanceToBuilding({ lat: pLatLng.lat, lng: pLatLng.lng }, b); // nagy létesítménynél a szélétől

    if (distance > lootReachMeters(b) + 15) { // a szerver is így számol (+15 m GPS-tűrés)
        showReachRing(b, lootReachMeters(b), distance); // v0.1.151: a térképen is látszik, honnan érhető el
        logMessage(`Túl messze vagy az épülettől! (${Math.round(distance)}m) Sétálj oda ${lootReachMeters(b)} méteren belülre – a karaktered a valódi lépéseiddel mozog.`);
        return;
    }

    // Menedék kiválasztása (v0.1.12): ilyenkor a koppintás nem átkutat, hanem elfoglal
    if (typeof shelterClaimIntercept === 'function' && shelterClaimIntercept(b)) return;
    if (typeof homeInvites !== 'undefined' && homeInvites.some(x => x.buildingId === b.id) && typeof openShelterModal === 'function') { openShelterModal('people'); return; } // v0.1.148: meghívás a közös menedékbe: koppintásra elfogadható
    if (b.type === 'Saját ház') { // v0.1.146: játékos által lerakott ház: nem kutatható, csak menedéknek jó
        logMessage(player && player.ownHouse === b.id ? 'Ez a saját házad. Menedéknek a Menedék gombbal vagy hosszú nyomással foglalhatod el.' : 'Egy túlélő saját háza. Itt nincs mit átkutatni.');
        return;
    }

    // v0.1.47: műhely / olvasztó / edzőterem: körmenü (átkutatás, műhely, olvasztó, edzés)
    const tInfo = SurvivalBuildings.typeInfo(b.type);
    const svc = (SurvivalBuildings.isAtm && SurvivalBuildings.isAtm(b.type)) || SurvivalBuildings.isBank(b.type) || SurvivalBuildings.traderAt(b) || SurvivalBuildings.isHospital(b.type) || SV_PUB.includes(b.type) || SV_MOTEL.includes(b.type) || (typeof npcActionsFor === 'function' && npcActionsFor(b).length > 0) || (window.SurvivalLevelAid && SurvivalLevelAid.isTownhall(b.type)); // bank / kereskedő / orvos / kocsma / szállás (v0.1.53–60), városháza (v0.1.147)
    if (!b.__direct && (SurvivalBuildings.stationsAt(b).length || tInfo.gym || svc) && typeof radialMenu === 'function') { buildingActions(b, tInfo); return; }
    b.__direct = false;

    // Otthagyott zsákmány: a Zsákmány ablak nyílik (a megtalálójának ingyenes, másnak egy kutatásnyi fáradtság)
    if (cacheUntilFor(b.id)) {
        if (player.combat) { logMessage("Harc közben ezt nem teheted!"); return; }
        if (typeof socket !== 'undefined' && socket) socket.emit('cache_open', { buildingId: b.id });
        return;
    }

if (b.lockedUntil && Date.now() < b.lockedUntil) {
        const remainingMin = Math.ceil((b.lockedUntil - Date.now()) / 60000);
        logMessage(`Ezt az épületet nemrég kifosztották. Gyere vissza később! (Kb. ${remainingMin} perc)`);
        playSound('hit');
        return;
    }

    const danger = dangerUntilFor(b.id);
    if (danger) {
        const remainingMin = Math.ceil((danger - Date.now()) / 60000);
        logMessage(`Az ellenség még bent van, ahonnan elmenekültél. Gyere vissza később! (Kb. ${remainingMin} perc)`);
        playSound('hit');
        return;
    }

    if (player.combat) {
        logMessage("Harc közben nem kutathatsz át másik épületet!");
        return;
    }

    if ((player.fatigue || 0) >= 100) {
        logMessage("Teljesen kimerültél! Pihenned kell.");
        playSound('hit');
        return;
    }

    if ((player.usedInv ?? player.inventory.length) >= (player.maxInv || 10)) {
        logMessage("A hátizsákod tele van!");
        playSound('hit');
        return;
    }

    // A döntés a szerveré: ő kérdezi le az épületet, ellenőrzi a távolságot és a zárat,
    // és ő sorsolja a találkozást és a lootot. A kliens csak az azonosítót küldi.
    // Amíg a szerver válaszára várunk, ne lehessen újra rákoppintani (első alkalommal 1-2 mp is lehet)
    if (lootPending && Date.now() - lootPending.at < LOOT_PENDING_TIMEOUT_MS) {
        logMessage(`Már átkutatod: ${lootPending.name}...`);
        return;
    }

    if (typeof socket !== 'undefined' && socket) {
        // v0.1.10: az átkutatás időbe telik. Előbb elindítjuk (a szerver megmondja, hány másodperc),
        // a csík végén kérjük a zsákmányt.
        lootPending = { id: b.id, name: b.name, at: Date.now(), building: b };
        socket.emit('search_start', { buildingId: b.id });
    }
}

// v0.1.60: kocsma és szálláshely szolgáltatásai (services.js)
const SV_PUB = ['Kocsma / Pub / Söröző', 'Étterem / Kávézó / Fagyizó / Csárda'];
const SV_MOTEL = ['Motel / Kamionos pihenő', 'Szálloda / Hotel / Panzió'];
// ===== MŰHELY / OLVASZTÓ / EDZŐTEREM KÖRMENÜ (v0.1.47) =====
function buildingActions(b, info) {
    window.__actB = b;
    const el = b.marker && b.marker.getElement && b.marker.getElement(), rc = el ? el.getBoundingClientRect() : null;
    const x = rc ? rc.left + rc.width / 2 : innerWidth / 2, y = rc ? rc.top + rc.height / 2 : innerHeight / 2;
    const locked = b.lockedUntil && Date.now() < b.lockedUntil;
    if (SurvivalBuildings.isAtm && SurvivalBuildings.isAtm(b.type)) { // v0.1.161: pénzautomata: működik (bankolás) vagy sérült (feltörés)
        const broken = SurvivalBuildings.atmBroken(b);
        const it = broken ? [{ ic: '🔨', t: locked ? 'Kifosztva' : 'Feltörés', js: 'atmCrack(window.__actB)' }] : [{ ic: '🏧', t: 'ATM', js: 'openBank(window.__actB)' }];
        it.push({ ic: '❌', t: 'Mégse', js: '' });
        radialMenu({ img: '/images/icons/' + (broken ? 'atm-broken' : 'atm') + '.webp', title: broken ? 'Sérült pénzautomata' : 'Pénzautomata', sub: broken ? 'feltörhető' : 'be- és kifizetés, utalás' }, it, x, y);
        return;
    }
    const items = [{ ic: '🔍', t: locked ? 'Kifosztva' : 'Átkutatás', js: 'window.__actB.__direct=true;interactWithBuilding(window.__actB)' }];
    SurvivalBuildings.stationsAt(b).forEach(s => items.push({ ic: ({ smelter: '🔥', lab: '🧪', distiller: '🥃' })[s] || '🔨', t: SurvivalBuildings.STATION_LABELS[s], js: `openStation(window.__actB,'${s}')` }));
    if (info.gym) items.push({ ic: '💪', t: 'Edzés', js: 'trainStart(window.__actB)' });
    if (info.gym) items.push({ ic: '🎫', t: 'Bérlet', js: 'openGym(window.__actB)' });
    if (SurvivalBuildings.stationsAt(b).includes('workshop')) items.push({ ic: '🛠', t: 'Műhelyes', js: 'openWorkshopServices(window.__actB)' });
    if (SV_PUB.includes(b.type)) items.push({ ic: '🍺', t: 'Kocsma', js: 'openPub(window.__actB)' });
    if (SV_MOTEL.includes(b.type)) items.push({ ic: '🛏', t: 'Szoba', js: 'openMotel(window.__actB)' });
    if (SurvivalBuildings.isBank(b.type)) items.push({ ic: '🏦', t: 'Bank', js: 'openBank(window.__actB)' });
    if (SurvivalBuildings.traderAt(b)) items.push({ ic: '💰', t: 'Kereskedő', js: 'openTrader(window.__actB)' });
    if (SurvivalBuildings.traderAt(b) && window.SurvivalRelics) items.push({ ic: '<img src="/images/items/new/fox_trophy.webp" alt="" style="width:24px;height:24px;display:inline-block">', t: 'Gyűjtő', js: 'openCollector(window.__actB)' }); // v0.1.152
    if (SurvivalBuildings.isHospital(b.type)) items.push({ ic: '🏥', t: 'Orvos', js: 'doctorVisit(window.__actB)' });
    if (window.SurvivalLevelAid && SurvivalLevelAid.isTownhall(b.type)) { const n = SurvivalLevelAid.pending(player.level, player.aidClaimed).length; items.push({ ic: '<img src="/images/icons/cardboard-box.webp" alt="" style="width:24px;height:24px;display:inline-block">', t: n ? `Segély (${n})` : 'Segély', js: 'openLevelAid(window.__actB)' }); } // v0.1.147
    if (window.SurvivalLevelAid && SurvivalLevelAid.isTownhall(b.type) && window.SurvivalDrive && SurvivalDrive.active(Date.now())) items.push({ ic: '<img src="/images/items/orn_capstar.webp" alt="" style="width:24px;height:24px;display:inline-block">', t: 'Gyűjtés', js: 'openDrive(window.__actB)' }); // v0.1.151
    if (SurvivalBuildings.isHospital(b.type) && window.SurvivalStats && SurvivalStats.addictionPts(player) >= 10) items.push({ ic: '💉', t: 'Méregtelenítés', js: 'doctorDetox(window.__actB)' }); // v0.1.96
    if (typeof npcActionsFor === 'function') npcActionsFor(b).forEach(x => items.push(x)); // NPC-k (v0.1.110)
    items.push({ ic: '❌', t: 'Mégse', js: '' });
    const iconName = info.art || (window.SG_EMOJI && SG_EMOJI[String(info.icon).replace(/\ufe0f/g, '')]) || 'house'; // v0.1.207: art
    radialMenu({ img: `/images/icons/${iconName}.webp`, title: b.name || b.type, sub: b.type.split(' / ')[0] }, items, x, y);
}

// ===== EDZÉS (v0.1.47): egy percig az edzőteremben kell maradni =====
let trainState = null; // { buildingId, name, until, timer }
function trainPanel() {
    let p = document.getElementById('train-panel');
    if (!p) {
        p = document.createElement('div');
        p.id = 'train-panel'; p.className = 'sg-fish-panel hud-panel hidden';
        p.innerHTML = `<div class="sg-fish-title">Edzés</div><div id="train-text" class="sg-fish-text"></div>
            <div class="sg-fish-bar"><div id="train-fill" class="sg-fish-zone" style="left:0;width:0%"></div></div>
            <button class="w-full bg-slate-700 py-2 rounded-xl text-xs font-bold" onclick="trainStop()">Abbahagyom</button>`;
        document.body.appendChild(p);
    }
    return p;
}
function trainStart(b) {
    if (player.combat) { logMessage('Harc közben nem edzhetsz!'); return; }
    socket.emit('train_start', { buildingId: b.id });
}
function trainStop() {
    if (trainState) clearInterval(trainState.timer);
    trainState = null; trainPanel().classList.add('hidden');
}
function trainTick() {
    if (!trainState) return;
    const left = trainState.until - Date.now(), total = trainState.seconds * 1000;
    document.getElementById('train-fill').style.width = Math.min(100, (1 - left / total) * 100) + '%';
    document.getElementById('train-text').textContent = left > 0 ? `${trainState.name}: még ${Math.ceil(left / 1000)} mp. Maradj az edzőteremnél!` : 'Kész, mindjárt...';
    if (left <= 0 && !trainState.sent) { trainState.sent = true; socket.emit('train_finish'); }
}
socket.on('train_result', (d) => {
    if (!d) return;
    const pl = d.payload || d;
    if (d.message) { logMessage((d.success ? '' : '⚠️ ') + d.message); if (typeof showToast === 'function') showToast(d.message); }
    if (d.success && pl.started) {
        trainStop();
        trainState = { buildingId: pl.buildingId, name: pl.name, seconds: pl.seconds, until: Date.now() + pl.seconds * 1000, sent: false, timer: null };
        trainPanel().classList.remove('hidden');
        trainState.timer = setInterval(trainTick, 500); trainTick();
        return;
    }
    if (pl.done || !d.success) trainStop();
});

// ===== ÁTKUTATÁS FOLYAMATBAN (csík) =====
let searchState = null; // { id, name, building, startedAt, seconds, timer }

function startSearchProgress(data) {
    const b = (lootPending && lootPending.id === data.buildingId) ? lootPending.building : null;
    const name = data.buildingName || (b && b.name) || 'épület';
    logMessage(`Átkutatod: ${name}... (${data.seconds} mp)`);
    if (!data.seconds || data.seconds <= 0) { finishSearch({ id: data.buildingId, name }); return; }
    stopSearchProgress();
    searchState = { id: data.buildingId, name, building: b, startedAt: Date.now(), seconds: data.seconds };
    const panel = document.getElementById('search-panel');
    if (panel) {
        document.getElementById('search-panel-name').textContent = `Átkutatod: ${name}…`;
        panel.classList.remove('hidden');
    }
    searchState.timer = setInterval(tickSearch, 200);
    tickSearch();
}

function tickSearch() {
    if (!searchState) return;
    const elapsed = (Date.now() - searchState.startedAt) / 1000;
    const pct = Math.min(1, elapsed / searchState.seconds);
    const bar = document.getElementById('search-panel-bar');
    const left = document.getElementById('search-panel-left');
    if (bar) bar.style.width = (pct * 100).toFixed(1) + '%';
    if (left) left.textContent = `${Math.max(0, Math.ceil(searchState.seconds - elapsed))} mp`;
    // Ha közben eltávolodsz az épülettől, a kutatás megszakad
    if (searchState.building && playerMarker) {
        const ll = playerMarker.getLatLng();
        const d = SurvivalBuildings.distanceToBuilding({ lat: ll.lat, lng: ll.lng }, searchState.building);
        if (d > lootReachMeters(searchState.building) + 15 + 40) { cancelSearch('Eltávolodtál az épülettől, a kutatás megszakadt.'); return; } // v0.1.86: +40 m mozgástér, nem kell megállni
    }
    if (pct >= 1) finishSearch(searchState);
}

function finishSearch(st) {
    stopSearchProgress();
    if (lootPending) lootPending.at = Date.now(); // a válaszig ne lehessen újra kezdeni
    if (typeof socket !== 'undefined' && socket) socket.emit('loot_building', { buildingId: st.id });
}

function stopSearchProgress() {
    if (searchState && searchState.timer) clearInterval(searchState.timer);
    searchState = null;
    const panel = document.getElementById('search-panel');
    if (panel) panel.classList.add('hidden');
}

function cancelSearch(message) {
    if (!searchState) return;
    stopSearchProgress();
    lootPending = null;
    if (typeof socket !== 'undefined' && socket) socket.emit('search_cancel');
    logMessage(message || 'Megszakítottad az átkutatást.');
}

// A folyamatban lévő átkutatás (a szerver válaszáig). Ha válasz nem jön (pl. megszakadt a kapcsolat),
// a megadott idő után újra lehet próbálkozni.
let lootPending = null;
const LOOT_PENDING_TIMEOUT_MS = 45000; // a leghosszabb kutatás (30 mp) + a szerver válasza



// Saját pozíció küldése a szervernek
function sendMyPosition(lat, lng, accuracy, stale) {
    if (typeof socket !== 'undefined' && socket) {
        socket.emit('update_position', {
            lat: lat,
            lng: lng,
            accuracy: typeof accuracy === 'number' ? accuracy : null,
            stale: !!stale, // v0.1.146: újracsatlakozáskor a régi (utolsó ismert) hely: nem számít GPS-ugrásnak
            age: stale ? null : lastFixAge,                     // v0.1.148: a GPS-jel kora (ms)
            resumed: !!resumedAt && Date.now() - resumedAt < 30000, // v0.1.148: épp most került előtérbe az oldal
            x: stale ? null : (window._gpsX || null) // v0.1.229: magasság, sebesség (a csalásfigyelőhöz)
        });
        lastFixAge = null;
    }
}

// GPS alapú térkép és játék inicializálás a bejelentkezés után.
// Ha az első helymeghatározás nem sikerül (nincs engedély, nincs jel, túl lassú), a térkép egy alapértelmezett
// helyen nyílik meg, de a játék NEM teszi le oda csendben a játékost: kiírja a hiba okát, ad egy
// "Újrapróbálás" gombot, és a háttérben tovább figyeli a GPS-t (az első jó jelnél odaugrik).
const DEFAULT_POSITION = { lat: 47.4979, lng: 19.0402 };
const GPS_FIRST_FIX_OPTIONS = { enableHighAccuracy: true, timeout: 20000, maximumAge: 30000 };

// v0.1.153: ÚJ JÁTÉKOSOK GPS-E – az adatok szerint a Facebook/Messenger/Instagram beépített böngészőjéből érkezők
// nagy része nem kap helyadatot, és kilép. Ilyenkor egy nagy képernyő mondja meg, hogyan nyissa meg Chrome-ban / Safariban.
// Ha a telefon még nem kérdezett rá a helyre, előbb elmagyarázzuk, miért kell (utána jön a telefon saját kérdése).
function inAppBrowser() {
    const ua = navigator.userAgent || '';
    if (/FBAN|FBAV|FB_IAB|FBIOS|FB4A|Messenger|Instagram|Line\/|MicroMessenger|TikTok|musical_ly|Bytedance|Snapchat|Discord/i.test(ua)) return true;
    if (/Android/i.test(ua) && /; wv\)/.test(ua)) return true; // v0.1.180: más alkalmazás beépített böngészője (Android WebView)
    return false;
}
function gpsGate(title, html, buttons) {
    let m = document.getElementById('sg-gps-gate');
    if (!m) { m = document.createElement('div'); m.id = 'sg-gps-gate'; document.body.appendChild(m); }
    m.style.cssText = 'position:fixed;inset:0;z-index:99995;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(6,8,4,.94)';
    m.innerHTML = `<div style="max-width:420px;width:100%;background:#1d2015;border:2px solid #59652f;border-radius:16px;padding:20px;color:#e9e3cf;font:500 14px/1.45 var(--sg-font,sans-serif)">
        <div style="font:800 18px var(--sg-font,sans-serif);color:#f5c45a;margin-bottom:10px">${title}</div>${html}
        <div style="display:flex;flex-direction:column;gap:8px;margin-top:16px">${buttons}</div></div>`;
    return m;
}
function gpsGateClose() { const m = document.getElementById('sg-gps-gate'); if (m) m.remove(); }
function gpsGateBtn(label, onclick, primary) {
    return `<button onclick="${onclick}" style="padding:13px;border-radius:10px;font:800 14px var(--sg-font,sans-serif);letter-spacing:.04em;${primary ? 'background:#b45309;color:#fff;border:2px solid #f5b83d' : 'background:#2e3420;color:#e9e3cf;border:2px solid #59652f'}">${label}</button>`;
}
function gpsCopyLink() {
    const url = location.origin + '/';
    const done = () => { if (typeof showToast === 'function') showToast('Link kimásolva! Nyisd meg a Chrome-ot / Safarit, és illeszd be a címsorba.'); };
    try { navigator.clipboard.writeText(url).then(done, () => prompt('Másold ki ezt a linket:', url)); } catch (e) { prompt('Másold ki ezt a linket:', url); }
}
function showInAppGate(early) {
    const apple = isAppleDevice();
    const url = location.origin + '/';
    const androidIntent = 'intent://' + location.host + '/#Intent;scheme=https;package=com.android.chrome;end';
    const how = apple
        ? `<ol style="margin:0;padding-left:20px"><li>Koppints a jobb felső (vagy alsó) sarokban a <b>⋯</b> vagy a <b>megosztás</b> ikonra.</li><li>Válaszd: <b>Megnyitás Safariban</b> (vagy „Megnyitás böngészőben”).</li><li>A Safari kérdésére nyomd: <b>Engedélyezés</b>.</li></ol>`
        : `<p style="margin:0">Nyomd meg lent a <b>MEGNYITÁS CHROME-BAN</b> gombot. Ha nem működik: jobb felső sarok <b>⋮</b> → <b>Megnyitás böngészőben</b> / <b>Megnyitás Chrome-ban</b>.</p>`;
    gpsGate('📍 Ezt a játékot böngészőben nyisd meg!',
        `<p style="margin:0 0 10px">A Survival GO a valódi környéked: épületek, utcák, a te helyed. A Facebook / Messenger / Instagram beépített ablaka viszont <b>nem adja át a játéknak a helyzetedet</b>, ezért itt nem fog működni.</p>${how}
        <p style="margin:10px 0 0;color:#a7a28f;font-size:12px">A fiókod megmarad: a böngészőben ugyanazzal a névvel és jelszóval lépsz be.</p>`,
        (apple ? '' : gpsGateBtn('MEGNYITÁS CHROME-BAN', `location.href='${androidIntent}'`, true))
        + gpsGateBtn('LINK MÁSOLÁSA', 'gpsCopyLink()', apple)
        + gpsGateBtn('Mégis itt próbálom', early ? 'window.__iabSkip=true;gpsGateClose()' : 'gpsGateClose();gpsStart()', false));
}
function showGpsExplain() {
    gpsGate('📍 A Zóna a te környéked',
        `<p style="margin:0 0 10px">A játék a valódi helyeden játszódik: a környékbeli házakat, boltokat, tanyákat kutatod át, sétálva fejlődsz.</p>
        <p style="margin:0">Ehhez kell a helyzeted. A következő ablakban a telefonod megkérdezi: nyomd meg az <b>Engedélyezés</b> (vagy „Az alkalmazás használata közben”) gombot.</p>
        <p style="margin:10px 0 0;color:#a7a28f;font-size:12px">A pontos helyedet senki más nem látja, csak a játék használja.</p>`,
        gpsGateBtn('RENDBEN, MEHET', "try{localStorage.setItem('sgGpsExplained','1')}catch(e){};gpsGateClose();gpsStart()", true));
}
function isDesktopDevice() {
    const ua = navigator.userAgent || '';
    if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return false;
    if (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1) return false; // iPad asztali módban
    return /Windows|Macintosh|Linux|CrOS/i.test(ua);
}
// v0.1.215: gépről (Windows, Mac) a játék nem tud sétálni – szólunk, hogy telefonon játszható, és átküldhető a link
function showDesktopGate() {
    const url = location.origin + '/';
    const share = navigator.share ? gpsGateBtn('LINK KÜLDÉSE', `navigator.share({title:'Survival GO',url:'${url}'}).catch(()=>{})`, false) : '';
    gpsGate('📱 A Survival GO telefonos játék',
        `<p style="margin:0 0 10px">A játékban a valódi környékeden sétálsz: a telefonod GPS-e viszi a karakteredet. Számítógépről ezért nem lehet igazán játszani.</p>
        <p style="margin:0 0 10px">Nyisd meg a telefonodon: <b style="color:#f5c45a">${url.replace(/^https?:\/\//, '').replace(/\/$/, '')}</b> (Androidon Chrome, iPhone-on Safari). A fiókod ugyanaz marad.</p>`,
        gpsGateBtn('LINK MÁSOLÁSA', 'gpsCopyLink()', true) + share
        + gpsGateBtn('Mégis itt nézelődöm', "try{sessionStorage.setItem('sgDeskOk','1')}catch(e){};gpsGateClose();initMapAndGame()", false));
}
function initMapAndGame() {
    // 0) gépről: telefonos játék (egyszer munkamenetenként)
    let deskOk = false; try { deskOk = sessionStorage.getItem('sgDeskOk') === '1'; } catch (e) { deskOk = true; }
    if (isDesktopDevice() && !deskOk) { showDesktopGate(); return; }
    // 1) Facebook / Messenger / Instagram böngésző: ott nincs GPS – szólunk, hogyan nyissa meg máshol
    if (inAppBrowser() && !window.__iabSkip) { showInAppGate(); return; }
    // 2) Ha még sosem kérdezett rá a telefon, előbb elmagyarázzuk, miért kell a hely
    let explained = false; try { explained = localStorage.getItem('sgGpsExplained') === '1'; } catch (e) { explained = true; }
    if (!explained && navigator.permissions && navigator.permissions.query) {
        navigator.permissions.query({ name: 'geolocation' }).then(st => {
            if (st && st.state === 'prompt') { showGpsExplain(); return; }
            gpsStart();
        }).catch(() => gpsStart());
        return;
    }
    if (!explained && 'geolocation' in navigator) { showGpsExplain(); return; } // régebbi iPhone: nincs Permissions API
    iosHomeGpsTip();
    gpsStart();
}
// v0.1.158: iPhone, kezdőképernyőről indítva minden indításkor rákérdezhet a helyzetre, ha a Safari helyengedélye „Kérdezzen”.
// Ilyenkor (naponta legfeljebb egyszer) egy kis sáv mutatja, hol lehet ezt egyszer s mindenkorra átállítani (a lépések a „?” mögött).
function iosHomeGpsTip() {
    try {
        const standalone = navigator.standalone === true || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
        if (!isAppleDevice() || !standalone) return;
        const day = new Date().toISOString().slice(0, 10);
        if (localStorage.getItem('sgIosGpsTip') === day) return;
        const show = () => {
            localStorage.setItem('sgIosGpsTip', day);
            const d = document.createElement('div'); d.id = 'sg-ios-gps';
            d.style.cssText = 'position:fixed;left:10px;right:10px;top:calc(96px + env(safe-area-inset-top));z-index:4000;background:#1d2117f2;border:1.5px solid #c9a24a;border-radius:12px;padding:8px 10px;color:#e9e3cf;font:600 13px var(--sg-font);box-shadow:0 6px 18px #000a';
            d.innerHTML = `<div style="display:flex;align-items:center;gap:8px"><span style="flex:1">Minden indításkor kéri a helyzetedet?</span><b onclick="this.closest('#sg-ios-gps').remove()" style="display:inline-grid;place-items:center;width:22px;height:22px;border-radius:50%;border:1.5px solid #6d6a5c;cursor:pointer">✕</b></div>
                <div class="sg-tip">Ez az iPhone sajátossága: a kezdőképernyőre tett webes játéknál az iPhone nem jegyzi meg a helyengedélyt, minden indításkor újra kéri. Ilyenkor csak nyomd meg az <b>Engedélyezés</b> gombot.<br>Ha nem szeretnéd, hogy kérdezzen: játssz <b>Safariban</b> (a címet tedd a Kedvencek közé), és ott a címsor bal oldalán az <b>aA</b> (vagy a lap) ikon → <b>Webhely-beállítások → Helyzet → Engedélyezés</b>. Safariban ezt megjegyzi.</div>`;
            document.body.appendChild(d);
            setTimeout(() => { const x = document.getElementById('sg-ios-gps'); if (x && !x.querySelector('.sg-tip.open')) x.remove(); }, 25000);
        };
        if (navigator.permissions && navigator.permissions.query) navigator.permissions.query({ name: 'geolocation' }).then(st => { if (!st || st.state !== 'granted') show(); }).catch(show);
        else show();
    } catch (e) { }
}
let gpsStarted = false;
function gpsStart() { gpsStartReal(); }
// v0.1.173: ha elutasította: lépésről lépésre, a telefonjához illő útmutató
let gpsHelpShown = false;
function gpsDeniedHelp() {
    if (gpsHelpShown || document.getElementById('sg-gps-help')) return; gpsHelpShown = true;
    const ua = navigator.userAgent || '', app = typeof isRunningAsApp === 'function' && isRunningAsApp();
    const steps = isAppleDevice()
        ? (app ? ['Nyisd meg a telefon <b>Beállítások</b> alkalmazását.', '<b>Adatvédelem és biztonság → Helymeghatározás</b>: legyen bekapcsolva.', 'Lejjebb görgetve keresd meg a <b>Safari-webhelyek</b> sort, és válaszd: <b>„App használata közben”</b>, a <b>Pontos hely</b> legyen bekapcsolva.', 'Zárd be teljesen a játékot (húzd fel a futó appok közül), és indítsd újra.']
            : ['Koppints a címsorban az <b>„aA”</b> (vagy ⋯) gombra.', '<b>Webhelybeállítások → Hely</b>: válaszd az <b>Engedélyezés</b> lehetőséget.', 'Ha ott nem változik: Beállítások → Adatvédelem és biztonság → Helymeghatározás → <b>Safari-webhelyek → „App használata közben”</b>.', 'Töltsd újra az oldalt, vagy nyomd meg lent az ÚJRAPRÓBÁLOM gombot.'])
        : /SamsungBrowser/i.test(ua) ? ['Koppints a címsor melletti <b>lakat</b> ikonra.', '<b>Engedélyek → Hely</b>: kapcsold be.', 'Ha nincs ott: a böngésző menüje (☰) → Beállítások → Webhelyek és letöltések → Webhelyengedélyek → Hely.', 'Nyomd meg lent az ÚJRAPRÓBÁLOM gombot.']
        : ['Koppints a címsor bal szélén a <b>lakat</b> (vagy beállítások) ikonra.', '<b>Engedélyek → Hely</b>: válaszd az <b>Engedélyezés</b> lehetőséget.', app ? 'Ha a kezdőképernyőről indítod: tartsd nyomva a játék ikonját → <b>Alkalmazásinfó → Engedélyek → Hely → Engedélyezés</b>.' : 'Ellenőrizd azt is, hogy a telefonon be van-e kapcsolva a <b>Helymeghatározás</b> (húzd le a felső sávot).', 'Nyomd meg lent az ÚJRAPRÓBÁLOM gombot.'];
    const d = document.createElement('div'); d.id = 'sg-gps-help'; d.className = 'sg-gps-modal';
    d.innerHTML = `<div class="sg-gps-card sg-dev-gps"><div class="sg-gps-big">📍</div><h3>Nincs engedély a helyzetedhez</h3>
        <p>A játék a valódi helyzeted nélkül nem tud működni. Így kapcsolhatod vissza:</p>
        <ol>${steps.map(x => `<li>${x}</li>`).join('')}</ol>
        <button class="sg-gps-go">ÚJRAPRÓBÁLOM</button><button class="sg-gps-later">Később</button></div>`;
    d.querySelector('.sg-gps-go').onclick = () => { d.remove(); retryGps(); };
    d.querySelector('.sg-gps-later').onclick = () => d.remove();
    document.body.appendChild(d);
}
function gpsStartReal() {
    if (gpsStarted) return; gpsStarted = true;
    if (!("geolocation" in navigator)) {
        initMap(DEFAULT_POSITION.lat, DEFAULT_POSITION.lng);
        showGpsProblem({ code: 0 });
        return;
    }
    navigator.geolocation.getCurrentPosition(position => {
        hideGpsProblem();
        initMap(position.coords.latitude, position.coords.longitude, true);
        logMessage("[GPS] Pozíció rögzítve, épületek betöltése...");
    }, error => {
        console.warn("GPS hiba:", error && error.code, error && error.message);
        // v0.1.215: ha a pontos GPS nem jött meg időben (bent a házban), előbb egy gyors, közelítő hely (wifi / mobilhálózat),
        // hogy elindulhasson a játék; a pontos jel a háttérben tovább érkezik, és odaugrik
        if (error && (error.code === 3 || error.code === 2)) {
            navigator.geolocation.getCurrentPosition(pos => {
                hideGpsProblem();
                initMap(pos.coords.latitude, pos.coords.longitude, true);
                logMessage("[GPS] Közelítő hely: menj szabad ég alá vagy ablak közelébe, és a pontos jel pár pillanat alatt megjön.");
            }, () => { initMap(DEFAULT_POSITION.lat, DEFAULT_POSITION.lng); showGpsProblem(error); }, { enableHighAccuracy: false, timeout: 12000, maximumAge: 10 * 60000 });
            return;
        }
        initMap(DEFAULT_POSITION.lat, DEFAULT_POSITION.lng);
        showGpsProblem(error);
    }, GPS_FIRST_FIX_OPTIONS);
}

function isAppleDevice() {
    const ua = navigator.userAgent || '';
    return /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
}

// A GPS-hiba oka érthetően, a telefon típusához illő teendőkkel
function gpsProblemText(error) {
    const code = error && error.code;
    if (code === 1) {
        return isAppleDevice()
            ? { title: '📍 Nincs engedély a helyzetedhez', text: 'iPhone-on: Beállítások → Adatvédelem és biztonság → Helymeghatározás: kapcsold be, a Safari-webhelyeknél válaszd az „App használata közben” lehetőséget, és kapcsold be a Pontos helyet. Safariban a címsor melletti aA → Webhelybeállítások → Helyzet: Engedélyezés. Utána nyomd meg az Újrapróbálást vagy töltsd újra az oldalt.' }
            : { title: '📍 Nincs engedély a helyzetedhez', text: 'Engedélyezd a helymeghatározást ennek az oldalnak: a címsor melletti lakat/beállítások ikon → Engedélyek → Helyadatok: Engedélyezés. Ellenőrizd azt is, hogy a telefon helymeghatározása be van-e kapcsolva.' };
    }
    if (code === 2) return { title: '📡 Nincs GPS-jel', text: 'A telefon most nem tudja meghatározni a helyzetedet. Menj szabad ég alá vagy ablak közelébe, és ellenőrizd, hogy be van-e kapcsolva a helymeghatározás.' };
    if (code === 3) return { title: '📡 Keressük a GPS-jelet…', text: 'Az első helymeghatározás tovább tart a szokásosnál. A játék tovább próbálkozik, amint megvan a jel, a térkép odaugrik.' };
    return { title: '📡 Nincs helymeghatározás', text: 'Ez a böngésző nem ad helyadatot. Próbáld meg Chrome-ban (Android) vagy Safariban (iPhone).' };
}

function showGpsProblem(error) {
    const banner = document.getElementById('gps-banner');
    if (!banner) return;
    const msg = gpsProblemText(error);
    document.getElementById('gps-banner-title').textContent = msg.title;
    document.getElementById('gps-banner-text').textContent = msg.text;
    banner.classList.remove('hidden');
    if (error && error.code === 1) setTimeout(gpsDeniedHelp, 600); // v0.1.173: lépésről lépésre útmutató
}

function hideGpsProblem() {
    const banner = document.getElementById('gps-banner');
    if (banner) banner.classList.add('hidden');
}

// Újrapróbálás gomb: egy friss helymeghatározás; siker esetén a térkép és a jelölő odaugrik
function retryGps() {
    if (!("geolocation" in navigator)) return;
    document.getElementById('gps-banner-title').textContent = '📡 Keressük a GPS-jelet…';
    navigator.geolocation.getCurrentPosition(position => {
        hideGpsProblem();
        const lat = position.coords.latitude, lng = position.coords.longitude;
        if (!map) { initMap(lat, lng, true); return; }
        if (playerMarker) playerMarker.setLatLng([lat, lng]);
        map.setView([lat, lng], 17);
        hasFetchedRealGPS = true;
        sendMyPosition(lat, lng, position.coords.accuracy);
        updateArea(lat, lng);
        refreshMapMarkers();
    }, showGpsProblem, GPS_FIRST_FIX_OPTIONS);
}

// A többi játékos: a szerver CSAK a közelben lévőket küldi (nappal 150 m, éjszaka fény nélkül 30 m),
// mindig a teljes listát. Ami nincs benne, annak a jelölője eltűnik (így nem maradnak "szellem" jelölők).
const SAFE_AVATAR = /^avatar[1-9]\.png$/;
// Stáb rang a jelölőn: színes keret és felirat (v0.1.14)
// + prémium kinézet (v0.1.16): keret és cím; a stáb kerete elsőbbséget élvez (hogy mindig felismerhető legyen)
function staffMarkerExtra(role, cosmetic) {
    const r = window.SurvivalRoles && SurvivalRoles.info(role);
    if (r) return { cls: ` sg-role sg-role-${role}`, style: '', tag: `<span class="sg-marker-staff" style="--role-c:${r.color}">${r.tag}</span>` };
    const S = window.SurvivalShop;
    const f = S && cosmetic && S.BY_KEY[cosmetic.frame];
    const t = S && cosmetic && S.BY_KEY[cosmetic.title];
    return {
        cls: f ? ` sg-cos cos-${f.key}${f.img ? ' cos-img' : ''}${f.glow ? ' glow' : ''}${f.pulse ? ' pulse' : ''}${f.style === 'camo' ? ' camo' : ''}` : '',
        style: f ? ` style="--cos-c:${f.color}"` : '',
        tag: t ? `<span class="sg-marker-title t-${t.key}" style="--cos-c:${t.color}">${t.name.toUpperCase()}</span>` : ''
    };
}
function myMarkerHtml(avatarFile) {
    const st = staffMarkerExtra(player.staffRole, player.cosmetic);
    return `<div class="sg-heading"></div><div class="sg-marker sg-marker-me${st.cls}"${st.style}><img src="/images/avatars/${avatarFile}" alt="" onerror="this.src='/images/avatars/avatar1.png'">${st.tag}</div>`;
}
// ===== IRÁNYMUTATÓ (v0.1.151): kis nyíl a saját jelölőn, hogy merre nézel. Iránytűből (álló helyzetben is), vagy a GPS-ből mozgás közben.
// iPhone-on az iránytűhöz engedély kell: a saját jelölőre koppintva kérjük.
let sgHeading = null, sgHeadingSrc = null, sgHeadingDrawAt = 0, sgCompassAsked = false, sgHeadingShown = null, sgHeadingLate = null;
// v0.1.162: a nyíl mindig a rövidebb úton fordul (359° → 1° nem egy teljes kört pörög vissza), és az iránytű remegését kisimítjuk
function drawHeading() {
    const el = playerMarker && playerMarker.getElement && playerMarker.getElement();
    const h = el && el.querySelector('.sg-heading');
    if (!h) return;
    if (sgHeading === null) { h.style.display = 'none'; return; }
    h.style.display = 'block';
    if (sgHeadingShown === null) sgHeadingShown = sgHeading;
    else {
        const diff = ((sgHeading - sgHeadingShown) % 360 + 540) % 360 - 180; // -180..180
        if (Math.abs(diff) < 2) return; // apró remegésre nem mozdul
        sgHeadingShown += sgHeadingSrc === 'compass' && Math.abs(diff) < 60 ? diff * 0.6 : diff;
    }
    h.style.transform = `rotate(${Math.round(sgHeadingShown)}deg)`;
}
function setHeading(deg, src) {
    if (typeof deg !== 'number' || !isFinite(deg)) return;
    if (src === 'gps' && sgHeadingSrc === 'compass') return; // ha van iránytű, az pontosabb
    sgHeading = ((deg % 360) + 360) % 360; sgHeadingSrc = src;
    const now = Date.now();
    clearTimeout(sgHeadingLate); sgHeadingLate = setTimeout(drawHeading, 200); // az utolsó irány se maradjon le
    if (now - sgHeadingDrawAt < 150) return; sgHeadingDrawAt = now;
    drawHeading();
}
function screenAngle() { try { return (screen.orientation && screen.orientation.angle) || window.orientation || 0; } catch (e) { return 0; } }
// ===== ENERGIATAKARÉKOS MÓD (v0.1.162): nincs hóesés, áll minden végtelen animáció a térképen, nincs iránytű (kevesebb akkuhasználat) =====
function sgEco() { try { return localStorage.getItem('sg-eco') === 'on'; } catch (e) { return false; } }
function sgEcoApply() {
    const on = sgEco();
    document.body && document.body.classList.toggle('sg-eco', on);
    const cb = document.getElementById('eco-toggle'); if (cb) cb.checked = on;
    try { if (typeof snowRefresh === 'function') snowRefresh(); } catch (e) { /* a téli rész még nem töltődött be */ }
    if (on) { window.removeEventListener('deviceorientationabsolute', onCompass, true); window.removeEventListener('deviceorientation', onCompass, true); if (sgHeadingSrc === 'compass') { sgHeading = null; sgHeadingSrc = null; drawHeading(); } }
    else if (!(window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === 'function') || sgCompassOn) startCompass();
}
function toggleEco(on) { try { localStorage.setItem('sg-eco', on ? 'on' : 'off'); } catch (e) { } sgEcoApply(); if (on) logMessage('Energiatakarékos mód bekapcsolva: nincs hóesés, animáció és iránytű.'); }
// v0.1.210: ha fogy az akkumulátor (Androidon a böngésző megmondja), egyszer felajánljuk az Energiatakarékos módot
(function () {
    let told = false;
    function check(b) {
        if (told || !b || b.charging || b.level > 0.25 || sgEco()) return;
        told = true;
        logMessage('🔋 Fogy az akkumulátor. A Menüben bekapcsolhatod az Energiatakarékos módot, azzal tovább bírja a telefon.');
        if (typeof showToast === 'function') showToast('🔋 Fogy az akkumulátor: Menü → Energiatakarékos mód');
    }
    try { if (navigator.getBattery) navigator.getBattery().then(b => { check(b); b.addEventListener('levelchange', () => check(b)); }).catch(() => { }); } catch (e) { }
})();
document.addEventListener('DOMContentLoaded', sgEcoApply); if (document.readyState !== 'loading') setTimeout(sgEcoApply, 0);
let sgCompassOn = false;
function onCompass(e) {
    if (sgEco()) return;
    let h = null;
    if (typeof e.webkitCompassHeading === 'number') h = e.webkitCompassHeading;           // iPhone
    else if (e.absolute && typeof e.alpha === 'number') h = 360 - e.alpha;               // Android
    if (h === null) return;
    setHeading(h + screenAngle(), 'compass');
}
function startCompass() {
    if (sgEco()) return; sgCompassOn = true;
    window.removeEventListener('deviceorientationabsolute', onCompass, true); window.removeEventListener('deviceorientation', onCompass, true);
    if ('ondeviceorientationabsolute' in window) window.addEventListener('deviceorientationabsolute', onCompass, true);
    else window.addEventListener('deviceorientation', onCompass, true);
}
function askCompass() {
    if (sgCompassAsked) return; sgCompassAsked = true;
    try {
        if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === 'function') {
            DeviceOrientationEvent.requestPermission().then(r => { if (r === 'granted') { startCompass(); logMessage('Iránytű bekapcsolva: a nyíl mutatja, merre nézel.'); } }).catch(() => { });
        }
    } catch (e) { /* nincs iránytű */ }
}
if (!(window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === 'function')) startCompass(); // Androidon engedély nélkül megy
// rangváltáskor a saját jelölő újrarajzolása
function refreshMyMarker() {
    if (typeof playerMarker === 'undefined' || !playerMarker) return;
    const avatarFile = player.avatar || 'avatar1.png';
    playerMarker.setIcon(L.divIcon({ className: 'custom-player-icon', html: myMarkerHtml(avatarFile), iconSize: [40, 40], iconAnchor: [20, 20] }));
    sgHeadingShown = null; drawHeading();
    drawHeading();
}

function otherPlayerIcon(pData) {
    const avatarFile = SAFE_AVATAR.test(pData.avatar || '') ? pData.avatar : 'avatar1.png';
    const st = staffMarkerExtra(pData.role, pData.cosmetic);
    return L.divIcon({
        className: 'other-player-icon',
        // Hímzett folt rozsdabarna peremmel; a sarkában a játékos rangja (v0.1.11)
        html: `
            <div class="sg-marker sg-marker-other${st.cls}${window.sgFriendSet && window.sgFriendSet.has(pData.username) ? ' sg-marker-friend' : window.sgTeamSet && window.sgTeamSet.has(pData.username) ? ' sg-marker-team' : ''}${pData.bandit ? ' sg-marker-bandit' : ''}${pData.party ? ' sg-marker-party' : ''}${pData.traced ? ' sg-marker-traced' : ''}${pData.fight ? ' sg-marker-fight' : ''}"${st.style}><img src="/images/avatars/${avatarFile}" alt="" onerror="this.src='/images/avatars/avatar1.png'">
                ${typeof rankPatchSvg === 'function' ? `<span class="sg-marker-rank">${rankPatchSvg(rankIndexForLevel(Number(pData.level) || 1))}</span>` : ''}
                ${st.tag}
                ${pData.bandit ? '<span class="sg-marker-bandit-tag" title="Bandita: nemrég megtámadott valakit">BANDITA</span>' : ''}
                ${pData.party ? `<span class="sg-marker-hp"><i style="width:${Math.max(0, Math.min(100, Math.round((Number(pData.hp) || 0) / Math.max(1, Number(pData.maxHp) || 100) * 100)))}%"></i></span>${pData.fight ? '<span class="sg-marker-bandit-tag sg-marker-fight-tag">HARCBAN</span>' : ''}` : ''}
                ${pData.early === true ? '<span class="early-badge" style="position: absolute; left: -6px; bottom: -4px; font-size: 12px; line-height: 1; filter: drop-shadow(0 0 2px #000);">🎖️</span>' : ''}
            </div>
        `,
        iconSize: [40, 40],
        iconAnchor: [20, 20]
    });
}

function initOtherPlayersListener() {
    if (typeof socket === 'undefined' || !socket) return;

    socket.on('players_update', (playersData) => {
        if (!map || !playersData || typeof playersData !== 'object') return;
        const present = new Set();

        Object.keys(playersData).forEach(name => {
            const pData = playersData[name];
            if (!pData || pData.username === player.username) return;
            if (typeof pData.lat !== 'number' || typeof pData.lng !== 'number') return;
            present.add(name);

            const existing = otherPlayerMarkers[name];
            if (existing) {
                existing.marker.setLatLng([pData.lat, pData.lng]);
                if ((existing.data.role || '') !== (pData.role || '') || existing.data.level !== pData.level || !!existing.data.bandit !== !!pData.bandit || !!existing.data.party !== !!pData.party || !!existing.data.traced !== !!pData.traced || existing.data.hp !== pData.hp || !!existing.data.fight !== !!pData.fight || JSON.stringify(existing.data.cosmetic || null) !== JSON.stringify(pData.cosmetic || null)) existing.marker.setIcon(otherPlayerIcon(pData));
                existing.data = pData;
            } else {
                const marker = L.marker([pData.lat, pData.lng], { icon: otherPlayerIcon(pData) }).addTo(map);
                const entry = { marker, data: pData };
                // koppintásra: körmenü a játékos körül (üzenet, profil, barát, csapat, támadás – v0.1.26.10)
                marker.on('click', () => showOtherPlayer(entry.data, entry.marker));
                otherPlayerMarkers[name] = entry;
            }
        });

        Object.keys(otherPlayerMarkers).forEach(name => {
            if (present.has(name)) return;
            map.removeLayer(otherPlayerMarkers[name].marker);
            delete otherPlayerMarkers[name];
        });
    });
}

function showOtherPlayer(pData, marker) {
    const r = window.SurvivalRoles && SurvivalRoles.info(pData.role);
    // körmenü a jelölő közepén (a régi kis ablak helyett)
    if (typeof radialOpen === 'function') {
        const el = marker && marker.getElement && marker.getElement();
        const rc = el ? el.getBoundingClientRect() : null;
        radialOpen(pData, rc ? rc.left + rc.width / 2 : window.innerWidth / 2, rc ? rc.top + rc.height / 2 : window.innerHeight / 2);
        return;
    }
    logMessage(`👤 ${pData.username} – ${pData.level || 1}. szintű túlélő${r ? ' · ' + r.name + ' (a játék stábja)' : ''}${pData.early === true ? ' · 🎖️ Korai túlélő' : ''}`);
    if (typeof socialPlayerCard === 'function') socialPlayerCard(pData); // barátnak jelölés, csapatmeghívó (v0.1.21)
}

// --- BIZTONSÁGOS LOOT EREDMÉNY FOGADÁSA A SZERVERTŐL ---
if (typeof socket !== 'undefined' && socket) {
    socket.on('search_started', (data) => {
        if (!data) return;
        if (!data.success) {
            lootPending = null;
            stopSearchProgress();
            logMessage(data.message || 'Nem sikerült elkezdeni az átkutatást.');
            playSound('hit');
            return;
        }
        try { if (lootPending && lootPending.at) socket.emit('perf_tap', { ms: Date.now() - lootPending.at }); } catch (e) { } // v0.1.124: mérés az admin panelnek
        startSearchProgress(data);
    });

    socket.on('loot_result', (data) => {
        lootPending = null;
        stopSearchProgress();
        if (!data.success) {
            logMessage(data.message || "Hiba a lootolás során.");
            playSound('hit');
            return;
        }

        // A szerver üzenete (pl. találkozás az ellenséggel, üres épület)
        if (data.message) logMessage(data.message);
        // A talált holmi a Zsákmány ablakba kerül: ott döntöd el, mit teszel el (a többi 30 percig az épületben marad)
        if (data.cache && data.cache.items && data.cache.items.length) {
            playSound('loot');
            buildingCaches[data.buildingId] = data.cache.until;
            if (typeof openLootWindow === 'function') openLootWindow(data.buildingId, data.buildingName || 'Épület', data.cache);
        } else if (!data.message && !data.encounter) {
            logMessage('Semmi hasznosat nem találtál.');
        }
        if (!(data.cache && data.cache.items && data.cache.items.length) && !data.encounter) reopenClusterList(1500); // v0.1.153

        // Épület zárolása lokálisan is (a többiek a building_looted_update üzenetből tudják meg)
        applyBuildingLock(data.buildingId, data.lockedUntil);
        refreshMapMarkers();
    });
}

function initBuildingSyncListener() {
    if (typeof socket === 'undefined' || !socket) return;

    socket.on('building_looted_update', (data) => {
        if (!data) return;
        // Ha az épület még nincs betöltve, csak megjegyezzük a zárat (nem hozunk létre név nélküli bejegyzést)
        if (data.lockedUntil !== undefined) applyBuildingLock(data.id, data.lockedUntil);
        if (data.cacheUntil !== undefined && typeof data.id === 'string') buildingCaches[data.id] = Number(data.cacheUntil) || 0;

        // Azonnal frissítjük a térkép jelölőit (így azonnal piros lakat lesz rajta bárkinél, aki látja)
        refreshMapMarkers();
    });
}
// v0.1.124: a telefon (böngésző) akadásának mérése az admin panelnek. 250 ms-onként megnézzük, mennyit késett az időzítő;
// percenként az átlagot és a legnagyobbat elküldjük. Ha ez magas, a lassúság a telefonon van (pl. sok térképjelölő rajzolása).
(function () {
    let last = Date.now(), sum = 0, n = 0, max = 0;
    setInterval(() => { const now = Date.now(), lag = Math.max(0, now - last - 250); last = now; if (document.hidden || lag > 5000) return; /* 5 mp felett: a telefon a háttérben altatta */ sum += lag; n++; if (lag > max) max = lag; }, 250);
    setInterval(() => {
        if (n && typeof socket !== 'undefined' && socket && socket.connected) socket.emit('perf_phone', { avg: Math.round(sum / n), max });
        sum = 0; n = 0; max = 0;
    }, 60000);
})();

// v0.1.153: SAJÁT HATÓTÁV – halvány kék kör a karakter körül: ha egy épület bármelyik része (nem csak a jele) a körön belül van, átkutathatod
// (a méret a képességekkel és a kezdő bónusszal együtt nő; a nagy épületeknél és a kerítésnél ennél messzebbről is megy)
let myReachRing = null;
setInterval(() => {
    if (typeof map === 'undefined' || !map || typeof L === 'undefined' || typeof playerMarker === 'undefined' || !playerMarker) return;
    let r = 45; try { r = lootReachMeters(null) + 15; } catch (e) { r = 45; } // v0.1.157: a GPS-tűrés (15 m) is benne, mint a szerveren
    const ll = playerMarker.getLatLng();
    if (!myReachRing) myReachRing = L.circle(ll, { radius: r, color: '#7cc4ff', weight: 1.5, opacity: 0.55, fillColor: '#7cc4ff', fillOpacity: 0.06, interactive: false }).addTo(map);
    else { myReachRing.setLatLng(ll); if (myReachRing.getRadius() !== r) myReachRing.setRadius(r); }
}, 1000);


// ===== FELFEDEZETT TERÜLETEK (v0.1.164) – kapcsolható réteg: zöld a sajátod, kék a csapattársaidé; és a mai számláló =====
let exploreOn = false, exploreLayer = null, exploreData = null, exploreTimer = null, exploreRenderer = null;
function toggleExplore() {
    exploreOn = !exploreOn;
    try { localStorage.setItem('sgExplore', exploreOn ? '1' : '0'); } catch (e) { }
    const b = document.getElementById('btn-explore'); if (b) b.classList.toggle('on', exploreOn);
    const lg = document.getElementById('explore-legend'); if (lg) lg.classList.toggle('hidden', !exploreOn);
    clearInterval(exploreTimer);
    if (exploreOn) { exploreAsk(true); exploreTimer = setInterval(() => exploreAsk(true), 90000); }
    else if (exploreLayer) { exploreLayer.remove(); exploreLayer = null; }
}
function exploreDraw() {
    if (!exploreOn || !exploreData || typeof map === 'undefined' || !map) return;
    if (!exploreRenderer) exploreRenderer = L.canvas({ padding: 0.5 });
    if (exploreLayer) exploreLayer.remove();
    exploreLayer = L.layerGroup().addTo(map);
    const d = exploreData, bb = map.getBounds().pad(0.4);
    const rect = (c, col, op) => { const [a, b] = c.split(':').map(Number); const s = a * d.cellLat, w = b * d.cellLng;
        if (s > bb.getNorth() || s + d.cellLat < bb.getSouth() || w > bb.getEast() || w + d.cellLng < bb.getWest()) return;
        L.rectangle([[s, w], [s + d.cellLat, w + d.cellLng]], { renderer: exploreRenderer, stroke: true, weight: 1, color: col, opacity: 0.35, fillColor: col, fillOpacity: op, interactive: false }).addTo(exploreLayer); };
    (d.team || []).forEach(c => rect(c, '#60a5fa', 0.14));
    (d.mine || []).forEach(c => rect(c, '#6ee7b7', 0.2));
    const lg = document.getElementById('explore-legend');
    if (lg) lg.innerHTML = `MA: ${d.today} / ${d.max} ÚJ TERÜLET${d.today >= d.max ? ' (XP már nem jár)' : ''}<br><i style="background:#6ee7b7"></i>saját (${d.total})${(d.team || []).length ? `<i style="background:#60a5fa"></i>csapat` : ''}${d.capped ? '<br>Túl sok terület: közelíts a térképen' : ''}`;
}
// v0.1.259: a térkép látott részére kérjük (kicsit nagyobb körzetre), és ha kimozdulsz belőle, újra
let exploreAskT = null;
function exploreAsk(force) {
    if (!exploreOn) return;
    if (typeof map === 'undefined' || !map || !map.getBounds) { socket.emit('explore_cells'); return; }
    const b = map.getBounds(), v = exploreData && exploreData.vb;
    if (!force && v && b.getSouth() >= v.s && b.getNorth() <= v.n && b.getWest() >= v.w && b.getEast() <= v.e) return;
    const p = b.pad(0.5);
    clearTimeout(exploreAskT);
    exploreAskT = setTimeout(() => socket.emit('explore_cells', { s: p.getSouth(), w: p.getWest(), n: p.getNorth(), e: p.getEast() }), force ? 0 : 1600);
}
socket.on('explore_cells', (d) => { exploreData = d; exploreDraw(); });
setTimeout(() => {
    try { if (localStorage.getItem('sgExplore') === '1') toggleExplore(); } catch (e) { }
    const hook = () => { if (typeof map !== 'undefined' && map && map.on) map.on('moveend', () => { exploreDraw(); exploreAsk(false); }); else setTimeout(hook, 1500); }; hook();
}, 1500);


// ===== BEKERÍTETT TELEPEK (v0.1.164): a kerítés vonala szaggatottan – innen, kívülről lehet kutatni, nem kell bemenni =====
let fenceLayer = null, fenceKeys = '';
function drawFenceSites() {
    if (typeof map === 'undefined' || !map || typeof L === 'undefined') return;
    const show = map.getZoom() >= 15;
    const bb = map.getBounds().pad(0.3), seen = new Map();
    if (show) savedBuildings.forEach(b => {
        const st = b && b.site && SurvivalBuildings.cleanSite && SurvivalBuildings.isFenced(b.type) ? SurvivalBuildings.cleanSite(b.site) : null;
        if (!st || st.maxlat < bb.getSouth() || st.minlat > bb.getNorth() || st.maxlon < bb.getWest() || st.minlon > bb.getEast()) return;
        const k = st.poly[0].join(',') + ':' + st.poly.length;
        if (!seen.has(k)) seen.set(k, st);
    });
    const keys = [...seen.keys()].sort().join('|');
    if (keys === fenceKeys && fenceLayer) return;
    fenceKeys = keys;
    if (fenceLayer) fenceLayer.remove();
    fenceLayer = L.layerGroup();
    seen.forEach(st => L.polygon(st.poly, { color: '#d9b45a', weight: 1.6, opacity: 0.75, dashArray: '6 6', fill: true, fillColor: '#d9b45a', fillOpacity: 0.04, interactive: false }).addTo(fenceLayer));
    fenceLayer.addTo(map);
}
setTimeout(function fenceHook() { if (typeof map !== 'undefined' && map && map.on) map.on('moveend zoomend', drawFenceSites); else setTimeout(fenceHook, 1500); }, 1500);

// v0.1.179: ELFORGATÁS UTÁN SZÉTCSÚSZOTT KÉPERNYŐ – fektetésből visszaforgatva egyes telefonokon (főleg iPhone-on, telepített
// alkalmazásként) az oldal „elgördül”, és az alsó menüsor feljebb kerül. Forgatás / méretváltás után visszaállítjuk a nézetet.
(function () {
    let t = [];
    function fixView() {
        const a = document.activeElement; if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return; // gépelés közben (billentyűzet) ne ugráljon
        try { if (window.scrollX || window.scrollY) window.scrollTo(0, 0); } catch (e) { /* */ }
        try { if (document.scrollingElement) document.scrollingElement.scrollTop = 0; document.body.scrollTop = 0; } catch (e) { /* */ }
        try { if (typeof map !== 'undefined' && map) map.invalidateSize({ pan: false }); } catch (e) { /* */ }
    }
    function schedule() { t.forEach(clearTimeout); t = [60, 350, 800, 1500].map(ms => setTimeout(fixView, ms)); }
    let lastW = window.innerWidth;
    window.addEventListener('orientationchange', schedule);
    window.addEventListener('resize', () => { if (window.innerWidth !== lastW) { lastW = window.innerWidth; schedule(); } }); // csak forgatásnál (a billentyűzet a magasságot változtatja)
    // játék közben az oldal maga ne gördülhessen (a belépő képernyőn igen, kis telefonon kellhet)
    const st = document.createElement('style');
    st.textContent = 'html.sg-ingame, html.sg-ingame body { overflow: hidden; }';
    document.head.appendChild(st);
    setInterval(() => { const h = document.getElementById('game-hud-container'); document.documentElement.classList.toggle('sg-ingame', !!(h && !h.classList.contains('hud-hidden'))); }, 2000);
})();

// v0.1.212: a Facebook / Messenger / Instagram ablakában már a NYITÓKÉPERNYŐN szólunk (eddig csak regisztráció után,
// addigra sokan elakadtak). Androidon egy gombbal átvált Chrome-ba; iPhone-on lépésenkénti útmutató.
(function () {
    const go = () => { try { if (inAppBrowser()) showInAppGate(true); } catch (e) { } };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(go, 300)); else setTimeout(go, 300);
})();
