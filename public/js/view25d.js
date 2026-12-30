// view25d.js
// 2,5D TÉRKÉP (próba): a térkép lapítva látszik (ferdén felülről, perspektíva nélkül: az utcák párhuzamosak maradnak),
// minden épület a fajtája szerinti festett képet kapja, a játékost egy hátulról látszó, lépkedő figura mutatja.
// Bekapcsolás: Menü → „2,5D térkép (próba)”. Egyelőre csak a stábnak (window.SG_25D_PUBLIC = true esetén mindenkinek).
(function () {
    const K = 0.62;                       // függőleges lapítás
    const MIN_ZOOM = 15;                  // ennél kisebb nagyításon nincsenek festett épületek
    const BIG = 2.1;                      // a festett épületek a valódi méretüknél nagyobbak, hogy jól látsszanak (mint a játékokban)
    const IMG = '/images/map25d/';
    const HOUSES = ['haz_ep', 'haz_felromos', 'haz_leegett', 'haz_kertes', 'haz_emeletes', 'haz_tornacos', 'haz_tegla', 'haz_kocka', 'romos_haz'];
    const DEF_M = { templom: 22, benzinkut: 18, garazs: 12, gyar: 34, korhaz: 26, panelhaz: 28, pajta: 15, feszer: 7, bolt: 14 };
    let on = false, pane = null, sprites = new Map(), timer = null, walk = { moving: 0, frame: 0, last: null, flip: false };

    const allowed = () => !!(window.SG_25D_PUBLIC || (typeof player !== 'undefined' && player && player.staffRole));
    const wanted = () => { try { return localStorage.getItem('sg_25d') === 'on'; } catch (e) { return false; } };
    const hash = (s) => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

    function spriteOf(o) {
        const t = o.type || '';
        if (/Templom|Kolostor/.test(t)) return 'templom';
        if (/Benzinkút/.test(t)) return 'benzinkut';
        if (/Garázs|Autószerviz|Autóbontó/.test(t)) return 'garazs';
        if (/Ipari|raktár|Malom|Géptelep|Vasútállomás|Alállomás|Víztorony|Téesz|Katonai|Bunker|Ellenőrzőpont|Katasztrófavédelmi/.test(t)) return 'gyar';
        if (/Kórház|Iskola|Városháza|Rendőrség|Tűzoltóság|Múzeum|Könyvtár|Bíróság|Mozi|Szálloda|Motel|Irodaház|Kastély|Posta|Sportcsarnok/.test(t)) return 'korhaz';
        if (/Panelház/.test(t)) return 'panelhaz';
        if (/Pajta|Ól|Állatfarm|Csónakház/.test(t)) return 'pajta';
        if (/Fészer|Kamra|Üvegház|Lakókocsi/.test(t)) return 'feszer';
        if (/bolt|Bolt|Trafik|Áruház|Diszkont|Drogéria|Gyógyszertár|Étterem|Kocsma|Bank|Piac|Barkács|Pláza|Partnerhely/.test(t)) return 'bolt';
        return HOUSES[hash(o.id) % HOUSES.length];
    }
    // az épület szélessége méterben: a körvonalából, ha van, különben a fajtájából
    function widthM(o, k) {
        const b = o.bounds;
        if (b && typeof b.minlat === 'number') {
            const dx = (b.maxlon - b.minlon) * 111320 * Math.cos(o.lat * Math.PI / 180), dy = (b.maxlat - b.minlat) * 110540;
            return Math.max(7, Math.min(48, Math.max(dx, dy) * 1.2));
        }
        return DEF_M[k] || 11;
    }
    const center = (o) => { const b = o.bounds; return b && typeof b.minlat === 'number' ? [(b.minlat + b.maxlat) / 2, (b.minlon + b.maxlon) / 2] : [o.lat, o.lng]; };

    function css() {
        if (document.getElementById('sg25d-css')) return;
        const s = document.createElement('style'); s.id = 'sg25d-css';
        const inv = (1 / K).toFixed(4);
        s.textContent = `
body.sg25d #map{height:calc(100% / ${K});bottom:auto;transform:scaleY(${K});transform-origin:0 0}
body.sg25d .leaflet-marker-icon:not(.sg25d-b):not(.sg25d-me)>*,body.sg25d .leaflet-tooltip,body.sg25d .leaflet-popup{transform:scaleY(${inv});transform-origin:50% 50%}
body.sg25d .leaflet-popup{transform-origin:50% 100%}
body.sg25d .custom-icon>.sg-poi{transform:translateY(-26px) scaleY(${inv})}
.sg25d-b{pointer-events:none}
.sg25d-b img{position:absolute;left:0;bottom:0;width:100%!important;height:auto!important;max-width:none;transform:scaleY(${inv});transform-origin:50% 100%;filter:drop-shadow(4px 5px 5px rgba(0,0,0,.45))}
.sg25d-b.done img{opacity:.6;filter:grayscale(.4) drop-shadow(4px 5px 5px rgba(0,0,0,.45))}
.sg25d-me{pointer-events:auto}
.sg25d-me img{position:absolute;left:0;bottom:0;width:100%!important;height:auto!important;max-width:none;transform:scaleY(${inv});transform-origin:50% 100%}
.sg25d-me.flip img{transform:scaleY(${inv}) scaleX(-1)}
.sg25d-me:before{content:'';position:absolute;left:12%;right:12%;bottom:-5px;height:12px;border-radius:50%;background:rgba(0,0,0,.45)}`;
        document.head.appendChild(s);
    }

    function ppm() { // képpont / méter az aktuális nagyításon
        const c = map.getCenter();
        return 256 * Math.pow(2, map.getZoom()) / (40075016.686 * Math.cos(c.lat * Math.PI / 180));
    }
    function iconFor(o, k, done) {
        const w = Math.round(Math.max(22, Math.min(170, widthM(o, k) * ppm() * BIG))), img = SPR[k], h = Math.round(w * (img ? img.r : 0.85));
        return L.divIcon({ className: 'sg25d-b' + (done ? ' done' : ''), html: `<img src="${IMG}${k}.webp" alt="">`, iconSize: [w, Math.round(h * K)], iconAnchor: [w / 2, Math.round(h * K * 0.78)] });
    }
    // a képek arányai (magasság / szélesség), hogy a rajzolt épület talpa a helyére kerüljön
    const SPR = {};
    ['benzinkut', 'bolt', 'feszer', 'garazs', 'gyar', 'korhaz', 'pajta', 'panelhaz', 'templom', ...HOUSES].forEach(k => { const i = new Image(); i.onload = () => { SPR[k] = { r: i.height / i.width }; }; i.src = IMG + k + '.webp'; });
    const FRAMES = [0, 1, 2, 3].map(i => { const m = new Image(); m.src = IMG + 'seta_' + i + '.webp'; return m.src; });

    function sync() {
        if (!on || typeof map === 'undefined' || !map || typeof markerById === 'undefined') return;
        const show = map.getZoom() >= MIN_ZOOM;
        if (pane) pane.style.display = show ? '' : 'none';
        if (!show) return;
        const bnd = map.getBounds().pad(0.3), seen = new Set();
        markerById.forEach((o) => {
            const c = center(o); if (!bnd.contains(c)) return;
            seen.add(o.id);
            const k = spriteOf(o), done = o.state === 'locked';
            let s = sprites.get(o.id);
            const z = map.getZoom();
            if (!s) { s = { m: L.marker(c, { icon: iconFor(o, k, done), pane: 'sg25d', interactive: false, keyboard: false }).addTo(map), z, done }; sprites.set(o.id, s); }
            else if (s.z !== z || s.done !== done) { s.m.setIcon(iconFor(o, k, done)); s.z = z; s.done = done; }
        });
        sprites.forEach((s, id) => { if (!seen.has(id)) { map.removeLayer(s.m); sprites.delete(id); } });
    }
    function clear() { sprites.forEach(s => map.removeLayer(s.m)); sprites.clear(); }

    // a játékos: lépkedő figura hátulról; ha mozog, váltakoznak a képek, nyugatra menet tükrözve
    function meIcon() { return L.divIcon({ className: 'sg25d-me', html: `<img src="${FRAMES[0]}" alt="">`, iconSize: [40, Math.round(80 * K)], iconAnchor: [20, Math.round(78 * K)] }); }
    function walker() {
        if (!on || typeof playerMarker === 'undefined' || !playerMarker) return;
        const el = playerMarker.getElement && playerMarker.getElement();
        if (!el || !el.classList.contains('sg25d-me')) { playerMarker.setIcon(meIcon()); return; }
        const ll = playerMarker.getLatLng(), now = Date.now();
        if (walk.last && (Math.abs(ll.lat - walk.last.lat) > 2e-6 || Math.abs(ll.lng - walk.last.lng) > 2e-6)) {
            walk.moving = now + 2500;
            const dx = ll.lng - walk.last.lng, dy = ll.lat - walk.last.lat;
            if (Math.abs(dx) > Math.abs(dy) * 0.6) walk.flip = dx < 0;
        }
        walk.last = ll;
        const img = el.querySelector('img'); if (!img) return;
        if (now < walk.moving) { walk.frame = (walk.frame + 1) % 4; img.src = FRAMES[walk.frame]; } else if (walk.frame) { walk.frame = 0; img.src = FRAMES[0]; }
        el.classList.toggle('flip', walk.flip);
    }

    function apply() {
        const want = allowed() && wanted();
        if (want === on || typeof map === 'undefined' || !map) { syncToggle(); return; }
        on = want; css();
        document.body.classList.toggle('sg25d', on);
        if (on) {
            if (!map.getPane('sg25d')) { pane = map.createPane('sg25d'); pane.style.zIndex = 450; pane.style.pointerEvents = 'none'; } else pane = map.getPane('sg25d');
            map.on('zoomend moveend', sync);
            timer = setInterval(() => { walker(); }, 180);
            setTimeout(() => { map.invalidateSize(); sync(); walker(); }, 50);
        } else {
            map.off('zoomend moveend', sync); clearInterval(timer); clear();
            if (typeof refreshPlayerMarker === 'function') refreshPlayerMarker(); else if (playerMarker && typeof myMarkerHtml === 'function') playerMarker.setIcon(L.divIcon({ className: 'custom-player-icon', html: myMarkerHtml(player.avatar || 'avatar1.png'), iconSize: [40, 40], iconAnchor: [20, 20] }));
            setTimeout(() => map.invalidateSize(), 50);
        }
        syncToggle();
    }
    window.toggle25d = function (v) { try { localStorage.setItem('sg_25d', v ? 'on' : 'off'); } catch (e) { } apply(); };
    function syncToggle() {
        const base = document.getElementById('safe-zone-toggle'); if (!base) return;
        let lab = document.getElementById('sg25d-row');
        if (!allowed()) { if (lab) lab.remove(); return; }
        if (!lab) {
            lab = document.createElement('label'); lab.className = 'sg-mchk'; lab.id = 'sg25d-row';
            lab.innerHTML = `<input type="checkbox" id="sg25d-toggle" onchange="toggle25d(this.checked)"> 2,5D térkép (próba)${window.SG_25D_PUBLIC ? '' : ' · csak a stábnak'}`;
            base.closest('label').after(lab);
        }
        const cb = document.getElementById('sg25d-toggle'); if (cb) cb.checked = on;
    }
    // a térkép és a játékos betöltése után kapcsol be; az épületek frissülésekor újrarajzol
    setInterval(() => { if (typeof map !== 'undefined' && map) { apply(); if (on) sync(); } }, 2000);
    window.sg25dSync = sync;
})();
