// shelter-ui.js
// MENEDÉK (v0.1.12) – a kliens oldala: jelölők a térképen, a menedék ablaka (raktár, állomások, védelem), elfoglalás.
// A szabályok a közös shelter.js-ben vannak; minden döntés a szerveré, a kliens csak kér és megjelenít.

let shelterList = [];             // a környék menedékei (szervertől)
const shelterMarkers = new Map(); // tulajdonos -> Leaflet jelölő
let shelterClaimMode = false;     // "Menedék elfoglalása" mód: a következő épület-koppintás elfoglal
let shelterClaimTarget = null;    // a megerősítésre váró épület
let shelterTab = 'home'; // v0.1.79: a ház (jelenet) az alap nézet
// v0.1.163: SZOBÁK – a menedék helyiségenként, saját háttérrel; és a külön tárolók (melyik van kiválasztva a Raktár fülön)
var shelterBin = 'stash';
var shelterRoom = (() => { try { return localStorage.getItem('sgShRoom') || 'kitchen'; } catch (e) { return 'kitchen'; } })();
const SH_ROOMS = [
    { k: 'kitchen', n: 'KONYHA', spots: { hearth: [27, 50], fridge: [80, 49], distiller: [52, 30], dryer: [52, 66] } },
    { k: 'living', n: 'NAPPALI', spots: { stove: [25, 55], trophy_shelf: [40, 27], vitrine: [63, 38], curio_shelf: [83, 52] } },
    { k: 'bedroom', n: 'HÁLÓ', spots: { bed: [32, 55], wardrobe: [57, 35], medcab: [79, 46] } },
    { k: 'garage', n: 'GARÁZS', spots: { bench: [38, 86], workbench: [30, 46], lab: [58, 31], smelter: [83, 44], generator: [62, 68], toolchest: [17, 62] } },
    { k: 'cellar', n: 'PINCE', spots: { stash: [36, 50], gunlocker: [72, 40] } },
    { k: 'garden', n: 'KERT', spots: { rain: [16, 44], garden: [42, 52], greenhouse: [74, 36], compost: [22, 69] } },
    { k: 'outside', n: 'HÁZ KÖRÜL', spots: { wall: [30, 38], barricade: [32, 70], trap: [76, 72], shed: [70, 31], container: [84, 49], woodshed: [53, 56], alarm: [12, 20], guardpost: [50, 18] } }
];
const SH_FURN = { living: ['storage_sofa', 'bookshelf'], kitchen: ['sideboard', 'pantry_shelf'], bedroom: ['dresser', 'nightstand'], garage: ['pegboard', 'metal_rack'], cellar: ['jar_shelf', 'storage_barrels'], outside: ['tarp_shelter'] }; // v0.1.163: bútorok
function shRoomSet(k) { shelterRoom = k; shSheet = null; try { localStorage.setItem('sgShRoom', k); } catch (e) { } renderShelterModal(); }
let shLockMode = false; // v0.1.237: rögzítő mód a hátizsáknál
function shBinSet(k) { shelterBin = k; renderShelterModal(); }
function shUnpack(bin) { // v0.1.163: a tároló tartalma a hátizsákba (amennyi elfér)
    const n = ((bin === 'stash' ? (myShelter() || {}).stash : ((myShelter() || {}).bins || {})[bin]) || []).length;
    if (!confirm(`Kipakolod a(z) ${bin === 'stash' ? 'Raktár' : (SH_SHORT[bin] || bin)} tartalmát (${n} féle tárgy) a hátizsákodba? Amennyi nem fér el, az bent marad.`)) return;
    socket.emit('shelter_unpack', { bin });
}
function shOpenBin(k) { shelterBin = k; shSheet = null; setShelterTab('stash'); }
let shSheet = null;
let shelterTimer = null;
let sgHomeShelter = null; // v0.1.142: lakótársként a közös menedék (a szervertől)

// ---------- Segédek ----------
function shelterNow() { return Date.now(); }
function myShelter() {
    if (player.shelter) return SurvivalShelter.settle(player.shelter, shelterNow());
    return sgHomeShelter ? SurvivalShelter.settle(sgHomeShelter, shelterNow()) : null; // v0.1.142: lakótársként a közös menedék
}
// v0.1.142: lakótárs-jog (a saját menedékben minden szabad)
function shCan(sh, perm) { return !sh || !sh.shared || !!(sh.perms && sh.perms[perm]); }
function shelterDistanceToMe(sh) {
    if (!sh || typeof playerMarker === 'undefined' || !playerMarker) return null;
    const ll = playerMarker.getLatLng();
    return SurvivalBuildings.distanceToBuilding({ lat: ll.lat, lng: ll.lng }, sh);
}
function shelterNear(sh) {
    const d = shelterDistanceToMe(sh);
    return d !== null && d <= SurvivalShelter.RANGE_METERS;
}
function fmtDuration(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
}
function fmtMinutes(min) { return min >= 60 ? `${Math.round(min / 60 * 10) / 10} óra` : `${min} perc`; }
function stashCountClient(sh, key) { return sh ? SurvivalShelter.allLists(sh).flat().reduce((n, s) => n + (s && s.key === key ? s.count : 0), 0) : 0; } // v0.1.163: a tárolókkal együtt
function invCountClient(key) { return (player.inventory || []).reduce((n, s) => n + (s.key === key ? s.count : 0), 0); }

// A menedék jelölője: ház alakú hímzett folt; a perem a fal anyaga (saját: arany)
// v0.1.256: a saját feltört/sérült menedék repedt, kitört ajtóval; piros jel, amíg meg nem nézed (csak te látod így)
function shelterPatchSvg(levels, mine, hurt, alert) {
    if (mine && (hurt || alert)) {
        return `<svg viewBox="0 0 46 50" aria-hidden="true"><path d="M23 2 L44 19 V47 H2 V19 Z" fill="#15170f"/><path d="M23 6 L41 20.5 V44 H5 V20.5 Z" fill="#b9a46e"/>`
            + `<path d="M23 9.5 L38 21.7 V41 H8 V21.7 Z" fill="none" stroke="#15170f" stroke-opacity=".6" stroke-dasharray="1.5 1.8"/>`
            + `<path d="M12 18 L16 24 L13 29 L18 33" fill="none" stroke="#15170f" stroke-width="1.4"/><path d="M33 15 L30 21 L35 25" fill="none" stroke="#15170f" stroke-width="1.4"/>`
            + `<path d="M18 27 L28 27 L26 32 L28 36 L25 41 L18 41 L20 35 Z" fill="#15170f"/><path d="M28 27 L28 41 L25 41 L28 36 L26 32 Z" fill="#7a1f12" opacity=".8"/>`
            + (alert ? `<circle cx="39" cy="9" r="6.5" fill="#c0392b" stroke="#15170f" stroke-width="1.5"/><rect x="38.1" y="5.2" width="1.8" height="4.8" fill="#fff"/><rect x="38.1" y="11.2" width="1.8" height="1.8" fill="#fff"/>` : '')
            + `</svg>`;
    }
    return shelterPatchSvgPlain(levels, mine);
}
function shelterPatchSvgPlain(levels, mine) {
    const wall = (levels && levels.wall) || 0;
    const bg = mine ? '#d9c58a' : wall >= 2 ? '#77776f' : wall >= 1 ? '#7a5634' : '#3a3f2c';
    const th = mine ? '#15170f' : '#e9e3cf';
    return `<svg viewBox="0 0 46 50" aria-hidden="true"><path d="M23 2 L44 19 V47 H2 V19 Z" fill="#15170f"/><path d="M23 6 L41 20.5 V44 H5 V20.5 Z" fill="${bg}"/>`
        + `<path d="M23 9.5 L38 21.7 V41 H8 V21.7 Z" fill="none" stroke="${th}" stroke-opacity=".6" stroke-dasharray="1.5 1.8"/>`
        + `<rect x="18" y="27" width="10" height="14" fill="#15170f" opacity=".75"/><circle cx="25.5" cy="34.5" r="1.3" fill="${th}"/></svg>`;
}

// ---------- Térkép ----------
function requestShelters() {
    if (typeof socket === 'undefined' || !socket || !socket.connected) return;
    if (typeof playerMarker === 'undefined' || !playerMarker) return;
    const ll = playerMarker.getLatLng();
    socket.emit('shelters_request', { lat: ll.lat, lng: ll.lng });
}

function renderShelterMarkers(me) {
    if (typeof map === 'undefined' || !map || typeof L === 'undefined') return;
    const alive = new Set();
    shelterList.forEach(sh => {
        alive.add(sh.owner);
        const mine = sh.owner === me || !!(sgHomeShelter && sh.owner === sgHomeShelter.owner); // v0.1.142
        const own = mine && player && player.shelter && !player.shelter.shared ? player.shelter : null; // v0.1.256
        const hurt = !!(own && typeof SurvivalRaid !== 'undefined' && SurvivalRaid.curHp(own, SurvivalShelter) < SurvivalShelter.structureHp(own)), alertOn = !!(own && own.raidNew);
        const html = `<div class="sg-shelter-marker${mine ? ' mine' : ''}">${shelterPatchSvg(sh.levels, mine, hurt, alertOn)}<span>${escapeAttr(mine ? 'MENEDÉKED' : sh.owner)}</span></div>`;
        const icon = L.divIcon({ className: 'sg-shelter-icon', html, iconSize: [46, 50], iconAnchor: [23, 46] });
        let m = shelterMarkers.get(sh.owner);
        if (!m) {
            m = L.marker([sh.lat, sh.lng], { icon, zIndexOffset: 500 }).addTo(map);
            m.on('click', () => onShelterMarkerClick(m.shelterData));
            shelterMarkers.set(sh.owner, m);
        } else {
            m.setLatLng([sh.lat, sh.lng]);
            m.setIcon(icon);
        }
        m.shelterData = { ...sh, mine };
    });
    shelterMarkers.forEach((m, owner) => {
        if (alive.has(owner)) return;
        map.removeLayer(m);
        shelterMarkers.delete(owner);
    });
}

function onShelterMarkerClick(sh) {
    if (!sh) return;
    // v0.1.190: a 'mine' a jelölő rajzolásakor dől el; ha a lakótársi adat (sgHomeShelter) csak később érkezett meg,
    // a lakótárs az idegen adatlapot kapta (sokszor kellett koppintani). Most koppintáskor is ellenőrizzük.
    const me = typeof player !== 'undefined' && player ? player.username : null;
    if (sh.mine || sh.owner === me || (sgHomeShelter && sh.owner === sgHomeShelter.owner)) { openShelterModal(); return; }
    showShelterInfo(sh);
}

// Idegen menedék: rövid adatlap
function showShelterInfo(sh) {
    const modal = document.getElementById('shelter-info-modal');
    if (!modal) return;
    const wallName = SurvivalShelter.STRUCTURES.wall.levels[sh.levels.wall || 0].name;
    const barName = SurvivalShelter.STRUCTURES.barricade.levels[sh.levels.barricade || 0].name;
    document.getElementById('shelter-info-title').textContent = `${sh.owner} menedéke`;
    document.getElementById('shelter-info-body').innerHTML = `
        <div class="sg-sh-sub">${escapeAttr(sh.name)}</div>
        <div class="sg-sh-facts"><span>FAL <b>${escapeAttr(wallName)}</b></span><span>BARIKÁD <b>${escapeAttr(barName)}</b></span><span>SZERKEZETI PONT <b>${sh.hp}</b></span></div>
        ${typeof raidForeignHtml === 'function' ? raidForeignHtml(sh) : ''}`;
    // v0.1.152: ha a tulajdonos meghívott lakótársnak, itt, a menedékére koppintva is elfogadható
    const inv = (typeof homeInvites !== 'undefined' ? homeInvites : []).find(x => x.owner === sh.owner);
    if (inv) {
        const own = !!myShelter();
        document.getElementById('shelter-info-body').innerHTML += `<div class="sg-hm-inv" style="margin-top:10px"><b>${escapeAttr(sh.owner)}</b> meghívott a menedékébe lakótársnak.
            <div class="sg-sh-hint">Az elfogadáshoz a menedéknél kell állnod.${own ? ' A saját menedéked ekkor megszűnik: előbb ürítsd ki a raktárát és a kasszáját.' : ''}</div>
            <button class="sg-sh-btn" style="width:100%;margin-top:6px" onclick="homeJoinInfo('${escapeAttr(sh.owner)}', ${own ? 1 : 0})">ELFOGADOM, BEKÖLTÖZÖM</button></div>`;
    }
    modal.classList.remove('hidden');
}

// ---------- Elfoglalás ----------
// A Menü gombja (a stílusszabályok a "hidden"/"close" szavas onclick-et bezáró gombnak nézik, ezért függvény)
function openShelterFromMenu() {
    document.getElementById('settings-modal').classList.add('hidden');
    openShelterModal();
}
function startShelterClaim() {
    closeShelterModal();
    shelterClaimMode = true; // egy sima koppintás is jó (régi út), de a hosszú nyomás a fő mód
    logMessage('🏚 Tartsd hosszan az ujjad (gépen: jobb klikk) egy épületen a térképen, és ott elfoglalhatod.');
}
function cancelShelterClaim() { shelterClaimMode = false; shelterClaimTarget = null; }

// A map.js hívja: ha épp menedéket választunk, az épület-koppintás ide fut be (true = elkaptuk)
function shelterClaimIntercept(b) {
    if (!shelterClaimMode) return false;
    openShelterClaimFor(b);
    return true;
}

// ---------- Hosszú nyomás egy épületen -> menedék kártya ----------
// A Leaflet a setIcon-nál lecseréli a jelölő elemét, ezért nem az elemre kötünk, hanem a térképre (delegálás).
const shelterPress = { timer: null, x: 0, y: 0, swallowUntil: 0 };
function shelterSwallowClick() { return Date.now() < shelterPress.swallowUntil; }
function buildingFromEl(el) {
    const icon = el && el.closest && el.closest('.leaflet-marker-icon');
    if (!icon || typeof markerById === 'undefined') return null;
    for (const obj of markerById.values()) if (obj.marker && obj.marker.getElement && obj.marker.getElement() === icon) return obj;
    return null;
}
function shelterPressStart(target, x, y) {
    clearTimeout(shelterPress.timer);
    const b = buildingFromEl(target);
    if (!b) return;
    shelterPress.x = x; shelterPress.y = y;
    shelterPress.timer = setTimeout(() => {
        shelterPress.timer = null;
        shelterPress.swallowUntil = Date.now() + 700; // az elengedés utáni "click" ne kutasson át
        if (navigator.vibrate) { try { navigator.vibrate(25); } catch (e) {} }
        openShelterClaimFor(b);
    }, 550);
}
function shelterPressMove(x, y) { if (shelterPress.timer && Math.hypot(x - shelterPress.x, y - shelterPress.y) > 10) { clearTimeout(shelterPress.timer); shelterPress.timer = null; } }
function shelterPressEnd() { clearTimeout(shelterPress.timer); shelterPress.timer = null; }
(function bindShelterPress() {
    const el = document.getElementById('map');
    if (!el) return;
    el.addEventListener('touchstart', (e) => { if (e.touches.length === 1) shelterPressStart(e.target, e.touches[0].clientX, e.touches[0].clientY); else shelterPressEnd(); }, { passive: true });
    el.addEventListener('touchmove', (e) => { if (e.touches[0]) shelterPressMove(e.touches[0].clientX, e.touches[0].clientY); }, { passive: true });
    el.addEventListener('touchend', shelterPressEnd, { passive: true });
    el.addEventListener('touchcancel', shelterPressEnd, { passive: true });
    el.addEventListener('mousedown', (e) => { if (e.button === 0) shelterPressStart(e.target, e.clientX, e.clientY); });
    el.addEventListener('mousemove', (e) => shelterPressMove(e.clientX, e.clientY));
    el.addEventListener('mouseup', shelterPressEnd);
    el.addEventListener('contextmenu', (e) => { // gépen jobb klikk, telefonon a hosszú nyomás menüje helyett
        const b = buildingFromEl(e.target);
        if (!b) return;
        e.preventDefault();
        if (shelterPress.swallowUntil > Date.now()) return; // a hosszú nyomás már megnyitotta
        shelterPressEnd();
        shelterPress.swallowUntil = Date.now() + 400;
        openShelterClaimFor(b);
    });
})();

// v0.1.158: a tulajdonos hosszú nyomásra a kereskedőt is ide teheti (a 2 km-en belüli régi megszűnik)
function adminTraderBtn(b) {
    if (!player || player.staffRole !== 'owner' || !b || !b.id) return '';
    return `<button class="sg-shc-btn" style="margin-top:8px;width:100%;background:#3b2a10;border:1.5px solid #c9a24a;color:#f3c75a;padding:8px;border-radius:8px;font:800 12px var(--sg-font);letter-spacing:.06em" onclick="if(this.dataset.s){socket.emit('admin_trader_move',{buildingId:'${b.id}'});this.disabled=true;this.textContent='ÁTHELYEZÉS…'}else{this.dataset.s=1;this.textContent='BIZTOS? A RÉGI KERESKEDŐ MEGSZŰNIK'}">ADMIN: KERESKEDŐ IDE</button>`;
}
function bindTraderSocket() {
    if (typeof socket === 'undefined' || !socket || socket.__sgTrader) return !!(typeof socket !== 'undefined' && socket && socket.__sgTrader);
    socket.__sgTrader = true;
    socket.on('admin_trader_result', (d) => { if (d && d.message) { if (typeof showToast === 'function') showToast(d.message); if (typeof logMessage === 'function') logMessage(d.message); } if (d && d.success && typeof cancelShelterClaim === 'function') cancelShelterClaim(); });
    socket.on('trader_moved', (d) => {
        if (!d || typeof savedBuildings === 'undefined') return;
        savedBuildings.forEach(x => { if (x.id === d.add) x.trader = true; if ((d.remove || []).includes(x.id)) x.trader = false; });
        if (typeof refreshMapMarkers === 'function') refreshMapMarkers();
    });
    return true;
}
if (!bindTraderSocket()) { const iv = setInterval(() => { if (bindTraderSocket()) clearInterval(iv); }, 1000); }
// A kártya: az épület, a távolság, a csomag, és mit kapsz
function openShelterClaimFor(b) {
    const sh = myShelter();
    if (sh && sh.buildingId === b.id) { cancelShelterClaim(); openShelterModal(); return; } // ez már a tiéd
    shelterClaimTarget = b;
    const S = SurvivalShelter, kit = itemDatabase[S.CLAIM_ITEM];
    const t = (window.SurvivalBuildings && SurvivalBuildings.BUILDING_TYPES && SurvivalBuildings.BUILDING_TYPES[b.type]) || {};
    let dist = null;
    if (typeof playerMarker !== 'undefined' && playerMarker) { const ll = playerMarker.getLatLng(); dist = Math.round(SurvivalBuildings.distanceToBuilding({ lat: ll.lat, lng: ll.lng }, b)); }
    const near = dist !== null && dist <= S.RANGE_METERS;
    const kits = invCountClient(S.CLAIM_ITEM);
    const cooldownUntil = sh ? (sh.claimedAt || 0) + S.MOVE_COOLDOWN_DAYS * 86400000 : 0;
    const coolLeft = cooldownUntil - Date.now();
    const row = (ok, txt) => `<div class="sg-shc-req ${ok ? 'ok' : 'no'}"><i>${ok ? '✔' : '✕'}</i><span>${txt}</span></div>`;
    // költözés ára (v0.1.23): az első ingyenes, utána pénz (vagy kristály, ha be van kapcsolva)
    const mv = shelterMovePrice(sh);
    const money = (player && player.money) || 0;
    const canPay = !mv || mv.free || money >= mv.money || mv.crystalsOn;
    const kitImg = kit && kit.img ? `<img src="/images/items/${kit.img}.webp" alt="">` : '🏚';
    document.getElementById('shelter-claim-body').innerHTML = `
        <div class="sg-shc-head" style="--bc:${t.color || '#d9c58a'}">
            <div class="sg-shc-ic">${t.icon || '🏠'}</div>
            <div><b>${escapeAttr(b.name || 'Épület')}</b><small>${escapeAttr(b.type || '')}</small></div>
        </div>
        <div class="sg-shc-title">${sh ? 'KÖLTÖZÉS IDE?' : 'LEGYEN EZ A MENEDÉKED?'}</div>
        <div class="sg-shc-perks">
            <div><span>📦</span><b>Raktár</b><small>${S.STASH_SLOTS[0]} hely, halál után is megmarad</small></div>
            <div><span>🛏</span><b>Fekhely</b><small>gyorsabb pihenés és gyógyulás, kilépve is</small></div>
            <div><span>🔥</span><b>Tűzhely</b><small>főzés gyufa nélkül</small></div>
            <div><span>🧱</span><b>Falak</b><small>fa, majd fém védelem</small></div>
        </div>
        ${row(near, dist === null ? 'Várd meg a GPS-t' : near ? `Itt vagy (${dist} m)` : `Túl messze: ${dist} m (legfeljebb ${S.RANGE_METERS} m)`)}
        ${row(kits > 0, `<span class="sg-shc-kit">${kitImg}</span>${escapeAttr(kit ? kit.name : 'Menedékalapító Csomag')}: ${kits} db ${kits > 0 ? '(1 elfogy)' : '– barkácsolható: Barkács → Menedék'}`)}
        ${sh ? row(coolLeft <= 0, coolLeft <= 0 ? 'Költözhetsz: a raktár és az építmények veled jönnek' : `Költözni ${Math.ceil(coolLeft / 86400000)} nap múlva lehet`) : ''}
        ${sh && mv ? row(canPay, mv.free ? '🎁 Az első költözés ingyenes' : `Költözés ára: ${ftx(mv.money)}${mv.crystalsOn && mv.crystals ? ` vagy ${mv.crystals} 💎` : ''} (neked ${ftx(money)} van)`) : ''}
        <p class="sg-sh-dim" style="margin-top:6px">A menedékedet a térképen mindenki látja, a neveddel együtt.</p>${adminTraderBtn(b)}`;
    const ok = near && kits > 0 && (!sh || coolLeft <= 0) && canPay;
    const yes = document.getElementById('shelter-claim-yes');
    yes.disabled = !ok;
    yes.textContent = ok ? (sh ? 'IDE KÖLTÖZÖM' : 'IGEN, EZ LESZ') : 'MÉG NEM LEHET';
    document.getElementById('shelter-claim-craft').classList.toggle('hidden', kits > 0);
    document.getElementById('shelter-claim-modal').classList.remove('hidden');
}
function shelterMovePrice(sh) {
    if (!sh) return null;
    const r = (typeof socialState !== 'undefined' && socialState && socialState.teamRules) || {};
    const p = (r.prices && r.prices.shelter_move) || (window.SurvivalPrices && SurvivalPrices.ITEMS.shelter_move);
    if (!p) return null;
    return { free: !!(p.free && !sh.movedFree), money: p.money || 0, crystals: p.crystals || 0, crystalsOn: !!r.crystals };
}
function confirmShelterClaim() {
    const mv = shelterMovePrice(myShelter());
    if (mv && !mv.free && mv.crystalsOn && mv.crystals && typeof sgChoose === 'function') {
        sgChoose({ title: 'Költözés', text: 'Miből fizeted a költözést?', options: [
            { label: ftx(mv.money), sub: 'pénzből', value: 'money', off: !!(player && player.money < mv.money) },
            { label: `${mv.crystals} 💎`, sub: 'kristályból', value: 'crystal', off: !!(player && (player.crystals || 0) < mv.crystals) }],
            onPick: (pay) => doShelterClaim(pay) });
        return;
    }
    doShelterClaim('money');
}
function doShelterClaim(pay) {
    document.getElementById('shelter-claim-modal').classList.add('hidden');
    if (shelterClaimTarget) socket.emit('shelter_claim', { buildingId: shelterClaimTarget.id, pay });
    cancelShelterClaim();
}
function abortShelterClaim() {
    document.getElementById('shelter-claim-modal').classList.add('hidden');
    cancelShelterClaim();
}
function shelterClaimToCraft() {
    abortShelterClaim();
    closeShelterModal();
    const b = document.getElementById('btn-open-crafting');
    if (b) b.click();
}

// ---------- A menedék ablaka ----------
function openShelterModal(tab) {
    if (player && player.shelter && player.shelter.raidNew && typeof socket !== 'undefined') { player.shelter.raidNew = 0; socket.emit('shelter_raid_seen'); setTimeout(() => { try { renderShelterMarkers(player.username); } catch (e) { } }, 50); } // v0.1.256
    if (tab) shelterTab = tab;
    Object.keys(shGridMax).forEach(k => delete shGridMax[k]); // új megnyitáskor újra a tartalomhoz igazodik
    socket.emit('home_request'); // v0.1.142
    document.getElementById('shelter-modal').classList.remove('hidden');
    renderShelterModal();
    clearInterval(shelterTimer);
    shelterTimer = setInterval(() => {
        const modal = document.getElementById('shelter-modal');
        if (!modal || modal.classList.contains('hidden')) { clearInterval(shelterTimer); return; }
        const sh = myShelter();
        if (sh && (sh.build || (player.shelter && player.shelter.build))) renderShelterModal();
    }, 1000);
}
function closeShelterModal() {
    const modal = document.getElementById('shelter-modal');
    if (modal) modal.classList.add('hidden');
    clearInterval(shelterTimer);
}
function setShelterTab(tab) { shelterTab = tab; shSheet = null; renderShelterModal(); }

function shelterCostHtml(req, sh) {
    return Object.entries(req || {}).map(([key, need]) => {
        const item = itemDatabase[key] || { name: key };
        const have = invCountClient(key) + stashCountClient(sh, key);
        return `<span class="sg-sh-cost${have < need ? ' miss' : ''}" data-ik="${escapeAttr(key)}" title="${escapeAttr(item.name)}">${tileIconHtml(item)}<b>${Math.min(have, 999)}/${need}</b></span>`;
    }).join('');
}

// Egy építmény kártyája: név, szint-pöttyök, a következő szint ára és gombja (vagy a visszaszámlálás)
function shelterStructureCard(key, sh, near) {
    const def = SurvivalShelter.STRUCTURES[key];
    const lvl = SurvivalShelter.level(sh, key);
    const max = SurvivalShelter.maxLevel(key);
    const cur = def.levels[lvl];
    const next = lvl < max ? def.levels[lvl + 1] : null;
    const building = sh.build && sh.build.key === key;
    const pips = Array.from({ length: max }, (_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('');
    const icon = (next && next.img) || (cur && cur.img);
    const iconHtml = SurvivalShelter.BINS[key] ? `<img src="/images/shelter/s-${key}.webp" alt="">` : icon ? `<img src="/images/items/${icon}.webp" alt="" onerror="this.onerror=null;this.src='/images/icons/cardboard-box.webp'">` : `<span>${def.icon}</span>`; // v0.1.163: a tárolók saját képe
    let action = '';
    if (sh.shared && !shCan(sh, 'build')) { // v0.1.142: lakótárs: építeni és fejleszteni csak a tulajdonos tud (v0.1.223: vagy akinek megengedte)
        action = lvl > 0 ? `<span class="sg-sh-btn done">${lvl}. SZINT</span>` : '';
    } else if (building && sh.shared) {
        action = `<span class="sg-sh-btn time">${fmtDuration(sh.build.until - shelterNow())}</span>`;
    } else if (building) {
        action = `<span class="sg-sh-btn time">${fmtDuration(sh.build.until - shelterNow())}</span><button class="sg-sh-btn" onclick="if(confirm('Befejezteted most ${ftx(SurvivalShelter.rushPrice(sh.build, shelterNow()))}-ért?'))socket.emit('shelter_rush')" title="Gyorsítás pénzért">${ftx(SurvivalShelter.rushPrice(sh.build, shelterNow()))}</button>`;
    } else if (next) {
        const blocker = sh.shared ? (sh.build ? 'épül' : null) : SurvivalShelter.buildBlocker(sh, key, shelterNow(), player.blueprints); // a lakótársnál a szerver dönt
        const lack = (req) => Object.entries(req || {}).some(([k, n]) => (sh.shared ? 0 : invCountClient(k)) + stashCountClient(sh, k) < n); // lakótárs: csak a közös raktárból
        const missing = lack(next.req) && (!next.alt || lack(next.alt)); // v0.1.163: megtalált tárolóval is
        const disabled = !near || blocker || missing;
        action = `<button class="sg-sh-btn${disabled ? ' dim' : ''}" ${disabled ? 'disabled' : ''} onclick="buildShelter('${key}')">${lvl === 0 ? 'ÉPÍT' : 'FEJLESZT'}</button>`;
    } else {
        action = `<span class="sg-sh-btn done">KÉSZ</span>`;
    }
    // v0.1.48: a saját műhely / olvasztó megnyitása (a Barkács fülön csak a kézi receptek vannak)
    const homeSt = { workbench: 'workshop', bench: 'bench', smelter: 'smelter', dryer: 'dryer', compost: 'compost', distiller: 'distiller', lab: 'lab' }[key];
    const canUse = near && shCan(sh, 'craft'); // v0.1.142
    if (key === 'guardpost' && lvl >= 1 && !building && !sh.shared && typeof openGuard === 'function') action = `<button class="sg-sh-btn" onclick="openGuard()">ŐR</button>`; // v0.1.228
    if (key === 'hearth' && lvl >= 1 && !building && !sh.shared && typeof openHearth === 'function') { const ck = sh.cook || {}, nq = (ck.q || []).length; action = `<button class="sg-sh-btn" onclick="openHearth()">${nq ? 'TŰZHELY (' + nq + ')' : 'HASZNÁL'}</button>`; } // v0.2
    if (homeSt && lvl >= 1 && !building) action = `<button class="sg-sh-btn${canUse ? '' : ' dim'}" ${canUse ? '' : 'disabled'} onclick="openHomeStation('${homeSt}')">HASZNÁL</button>`;
    const title = lvl > 0 ? cur.name : def.name;
    const nextInfo = next
        ? `<div class="sg-sh-next">${building ? 'Épül' : 'Következő'}: <b>${escapeAttr(next.name)}</b> · ${escapeAttr(next.desc || '')} · ${fmtMinutes(next.minutes)}${next.hp ? ` · +${next.hp} pont` : ''}</div>
           ${building ? '' : next.alt && !Object.entries(next.alt).some(([k, n]) => invCountClient(k) + stashCountClient(sh, k) < n)
                ? `<div class="sg-sh-costs">${shelterCostHtml(next.alt, sh)}</div><div class="sg-sh-hint" style="color:#9fd08a">Megvan a megtalált tároló: anyag nélkül felállíthatod.</div>`
                : `<div class="sg-sh-costs">${shelterCostHtml(next.req, sh)}</div>${next.alt ? `<div class="sg-sh-hint">Vagy anyag helyett: egy megtalált ${Object.keys(next.alt).map(k => escapeAttr((itemDatabase[k] || {}).name || k)).join(', ')}.</div>` : ''}`}
           ${!building && SurvivalShelter.buildBlocker(sh, key, shelterNow(), player.blueprints) && !(sh.build && sh.build.until > shelterNow()) ? `<div class="sg-sh-warn">${escapeAttr(SurvivalShelter.buildBlocker(sh, key, shelterNow(), player.blueprints))}</div>` : ''}`
        : `<div class="sg-sh-next">${escapeAttr(cur.desc || 'Elkészült.')}</div>`;
    return `<div class="sg-sh-card"><div class="sg-sh-ic">${iconHtml}</div><div class="sg-sh-main"><div class="sg-sh-name">${escapeAttr(title.toUpperCase())}</div>
        <div class="sg-sh-pips">${pips}</div>${nextInfo}</div><div class="sg-sh-act">${action}</div></div>`;
}

// ===== A MENEDÉK HÁZA (v0.1.79): a ház belseje felülről, a berendezésre koppintva felcsúszik a lapja =====
const SH_SPOTS = { garden: [86, 30], greenhouse: [9, 34], compost: [89, 80], dryer: [36, 66], distiller: [21, 19], lab: [35, 34], stash: [24, 46], workbench: [47, 22], bed: [67, 32], hearth: [73, 47], rain: [12, 64], barricade: [51.5, 78],
    wall: [87, 66], smelter: [55, 58], generator: [22, 82], trap: [74, 88], bench: [60, 16], alarm: [8, 12],
    stove: [45, 44], trophy_shelf: [64, 68], vitrine: [38, 86], curio_shelf: [94, 47] }; // v0.1.153
const SH_SHORT = { storage_sofa: 'Kanapé', bookshelf: 'Könyvespolc', sideboard: 'Kredenc', pantry_shelf: 'Kamrapolc', dresser: 'Komód', nightstand: 'Éjjeliszekr.', pegboard: 'Szerszámfal', metal_rack: 'Fémpolc', jar_shelf: 'Befőttespolc', storage_barrels: 'Hordók', tarp_shelter: 'Ponyva', gunlocker: 'Fegyverek', medcab: 'Gyógyszerek', fridge: 'Hűtő', wardrobe: 'Ruhás', toolchest: 'Szerszámos', woodshed: 'Fatároló', shed: 'Fészer', container: 'Konténer', stove: 'Kályha', trophy_shelf: 'Trófeafal', vitrine: 'Vitrin', curio_shelf: 'Ritkaságok', distiller: 'Lepárló', lab: 'Labor', garden: 'Veteményes', greenhouse: 'Üvegház', compost: 'Komposzt', dryer: 'Szárító', stash: 'Raktár', bench: 'Munkapad', workbench: 'Műhely', bed: 'Fekhely', hearth: 'Tűzhely', rain: 'Esővíz', barricade: 'Barikád', wall: 'Falak', smelter: 'Kohó', generator: 'Generátor', trap: 'Csapdák' };
function shOpen(k) { shSheet = k; gardenPick = null; renderShelterModal(); }
// ---------- KERT (v0.1.94): ágyások a veteményes / üvegház lapján ----------
let gardenPick = null; // melyik üres ágyásba ültetnénk (magválasztó)
function gardenFmt(ms) { const m = Math.max(1, Math.ceil(ms / 60000)); return m >= 60 ? `${Math.floor(m / 60)} ó ${m % 60} p` : `${m} p`; }
// v0.1.95: látványos kert – a kert képén ágyások, az ágyás földje és a növény az állapottól függ
let gardenWaterAt = 0;
const GD_IMG = '/images/garden/';
// növekedési szakasz kép + szélesség (az ágyás szélességének %-a)
function gardenStage(p) {
    if (p < 0.1) return null;
    if (p < 0.3) return ['stage1', 34];
    if (p < 0.55) return ['stage2', 56];
    if (p < 0.8) return ['stage3', 70];
    return ['stage4', 60];
}
function gardenBedHtml(sh, i, near, now) {
    const G = window.SurvivalGarden;
    const b = sh.beds && sh.beds[i], st = G.bedState(sh, i, now), gh = G.isGreenhouseBed(sh, i);
    const c = b && G.CROPS[b.crop], it = c && itemDatabase[c.item];
    let soil = 'bed_empty', plant = '', label, sub = '', tap = '', cls = st.state;
    if (!b) {
        label = gh ? 'Üres · üvegház' : 'Üres ágyás'; sub = near ? 'Ültetés' : '';
        if (near) tap = `gardenPick=${i};renderShelterModal()`;
    } else {
        if (st.state === 'thirsty') soil = 'bed_dry';
        else if (st.state === 'growing' && b.wateredAt) soil = 'bed_wet';
        else if (st.state === 'growing' && st.progress < 0.1) soil = 'bed_sown';
        const stage = st.state === 'withered' ? ['withered', 54] : st.state === 'ready' ? ['stage4', 60] : gardenStage(st.progress);
        if (stage) plant = `<img class="gd-plant ${stage[0]}" src="${GD_IMG}${stage[0]}.webp" style="width:${stage[1]}%" alt="">`;
        if (st.state === 'ready' && it) plant += `<span class="gd-crop">${tileIconHtml(it)}</span>`;
        label = c.name;
        sub = { growing: (b.fert ? 'trágyázva · ' : '') + (b.wateredAt ? gardenFmt(st.readyAt - now) : 'Öntözd meg!'), thirsty: 'Öntözés kell!', ready: near ? 'Betakarítás!' : 'Beérett!', withered: near ? 'Kitakarítás' : 'Elszáradt' }[st.state];
        if (near && (st.state === 'ready' || st.state === 'withered')) tap = `socket.emit('garden_harvest',{bed:${i}})`;
    }
    const glass = gh ? `<img class="gd-glass" src="${GD_IMG}bed_glass.webp" alt="">` : '';
    const sign = it ? `<span class="gd-sign"><img src="${GD_IMG}marker.webp" alt=""><span>${tileIconHtml(it)}</span></span>` : '';
    const can = Date.now() - gardenWaterAt < 1600 && b && st.state !== 'ready' && st.state !== 'withered' ? `<img class="gd-can" src="${GD_IMG}watering.webp" alt="">` : '';
    const bar = b && (st.state === 'growing' || st.state === 'thirsty') ? `<span class="gd-bar"><i style="width:${Math.round(st.progress * 100)}%"></i></span>` : '';
    return `<button class="gd-bed ${cls}${gh ? ' gh' : ''}${gardenPick === i ? ' pick' : ''}" ${tap ? `onclick="${tap}"` : 'disabled'}>
        <span class="gd-art"><img class="gd-soil" src="${GD_IMG}${soil}.webp" alt="">${plant}${glass}${sign}${can}</span>
        <b>${escapeAttr(label)}</b>${bar}<small class="gd-st ${cls}">${sub || '&nbsp;'}</small></button>`;
}
function gardenHtml(sh, near) {
    const G = window.SurvivalGarden; if (!G) return '';
    const n = G.bedCount(sh), now = Date.now();
    if (!n) return '<div class="sg-sh-hint">Építsd meg a veteményest, és utána ültethetsz.</div>';
    const beds = Array.from({ length: n }, (_, i) => gardenBedHtml(sh, i, near, now)).join('');
    const thirsty = (sh.beds || []).some((b, i) => b && !b.wateredAt && ['growing', 'thirsty'].includes(G.bedState(sh, i, now).state));
    const water = thirsty ? `<button class="sg-sh-btn gd-water${near ? '' : ' dim'}" ${near ? '' : 'disabled'} onclick="socket.emit('garden_water')"><img src="${GD_IMG}watering.webp" alt="">ÖNTÖZÉS<small>locsolókanna + víz</small></button>` : '';
    let pick = '';
    if (gardenPick !== null && gardenPick < n && !(sh.beds && sh.beds[gardenPick])) {
        const gh = G.isGreenhouseBed(sh, gardenPick);
        // v0.1.233: a menedék raktárában (és tárolóiban) lévő mag és trágya is választható
        const stashLists = [sh.stash].concat(Object.values(sh.bins || {})).filter(Array.isArray);
        const has = (k) => (player.inventory || []).some(s => s && s.key === k) || stashLists.some(l => l.some(s => s && s.key === k));
        const seeds = Object.entries(G.CROPS).filter(([, c]) => has(c.seed));
        const hasCompost = has('compost');
        pick = `<div class="gd-pick"><div class="sg-q-head"><span>MIT ÜLTETSZ? (${gardenPick + 1}. ágyás)</span><button class="sg-claim" style="margin:0" onclick="gardenPick=null;renderShelterModal()">Mégse</button></div>
            ${hasCompost ? '<label class="gd-fert"><input type="checkbox" id="gd-fert" checked> Trágyával (+1 termés)</label>' : ''}
            ${seeds.length ? seeds.map(([k, c]) => { const bad = c.gh && !gh; return `<button class="gd-seed${bad ? ' off' : ''}" ${bad ? 'disabled' : ''} onclick="gardenPlant(${gardenPick},'${c.seed}')">${tileIconHtml(itemDatabase[c.seed])}<b>${escapeAttr(c.name)}</b><small>${bad ? 'csak üvegházban' : `${c.hours} óra`}</small></button>`; }).join('')
                : '<div class="sg-sh-hint">Nincs magod (se nálad, se a raktárban). Növényszedéskor, tanyákon, barkácsboltokban és betakarításkor akad.</div>'}</div>`;
    }
    return `<div class="gd-yard"><div class="gd-head">ÁGYÁSOK${near ? '' : ' · csak a menedéknél kezelheted'}</div><div class="gd-grid">${beds}</div></div>${water}${pick}
        <div class="sg-tip sg-sh-hint">Ültetéshez ásó, öntözéshez locsolókanna kell. Öntözés nélkül félidőben megáll a növekedés. Ha 2 napig nem takarítod be, elszárad.</div>`;
}
function gardenPlant(bed, seed) {
    const f = document.getElementById('gd-fert');
    socket.emit('garden_plant', { bed, seed, fert: !!(f && f.checked) });
    gardenPick = null;
}
socket.on('garden_result', (d) => {
    if (d && d.success && d.action === 'water') { gardenWaterAt = Date.now(); setTimeout(() => { if (shSheet) renderShelterModal(); }, 1700); }
    if (d && d.message) { logMessage(d.message); if (typeof showToast === 'function') showToast(d.message); }
    setTimeout(() => { if (typeof renderShelterModal === 'function' && shSheet) renderShelterModal(); }, 50);
});
function shClose() { shSheet = null; renderShelterModal(); }
function shelterSceneHtml(sh, near) {
    const room = SH_ROOMS.find(r => r.k === shelterRoom) || SH_ROOMS[0];
    const tabs = `<div class="shs-rooms">${SH_ROOMS.map(r => {
        const n = Object.keys(r.spots).concat(SH_FURN[r.k] || []).filter(k => SurvivalShelter.STRUCTURES[k] && (SurvivalShelter.level(sh, k) > 0 || k === 'stash')).length;
        return `<button class="shs-room${r.k === room.k ? ' on' : ''}" onclick="shRoomSet('${r.k}')">${r.n}${n ? `<i>${n}</i>` : ''}</button>`; }).join('')}</div>`;
    const spots = Object.entries(room.spots).filter(([k]) => SurvivalShelter.STRUCTURES[k]).map(([k, [x, y]]) => {
        const def = SurvivalShelter.STRUCTURES[k], lvl = SurvivalShelter.level(sh, k), max = SurvivalShelter.maxLevel(k);
        const built = lvl > 0 || k === 'stash', building = sh.build && sh.build.key === k;
        const pips = max > 0 ? `<span class="tb-pips">${Array.from({ length: max }, (_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('')}</span>` : '';
        return `<button class="shs-spot big${built ? ' built' : ' ghost'}${building ? ' busy' : ''}" style="left:${x}%;top:${y}%" onclick="shOpen('${k}')">
            <span class="shs-medal"><img src="/images/shelter/s-${k}.webp" alt=""></span><span class="tbs-name">${SH_SHORT[k] || escapeAttr(def.name)}${pips}</span>${building ? '<i class="tbs-badge">ÉPÜL</i>' : ''}</button>`;
    }).join('');
    const furn = (SH_FURN[room.k] || []).filter(k => SurvivalShelter.STRUCTURES[k]).map(k => {
        const on = SurvivalShelter.level(sh, k) >= 1, busy = sh.build && sh.build.key === k, c = SurvivalShelter.BINS[k].caps[1];
        return `<button class="shs-furn${on ? ' on' : ''}${busy ? ' busy' : ''}" onclick="shOpen('${k}')"><img src="/images/shelter/s-${k}.webp" alt=""><b>${escapeAttr(SurvivalShelter.STRUCTURES[k].name)}</b><small>${busy ? 'épül' : on ? `${((sh.bins && sh.bins[k]) || []).length}/${c} hely` : `+${c} hely`}</small></button>`; }).join('');
    return `${tabs}<div class="tbs-scene shs-scene"><div class="tbs-bg shs-bg" style="background-image:url(/images/shelter/room-${room.k}.webp)"></div>${spots}</div>
        ${furn ? `<div class="sg-sh-sect"><span>BÚTOROK · ${room.n}</span><span class="sg-tip">A bútorokat a Barkácsban (Fafeldolgozás) készítheted el, vagy ritkán megtalálhatod. Mindegyik külön tároló, a RAKTÁR fülön látszik.</span></div><div class="shs-furns">${furn}</div>` : ''}
        <div class="sg-tip sg-sh-hint">Felül választhatsz helyiséget. Koppints a berendezésre: ott építheted és fejlesztheted. A tárolók tartalma a RAKTÁR fülön van.</div>
        <div class="sg-sh-note"><b>VÉDELEM: ${SurvivalShelter.structureHp(sh)} PONT.</b> A falak, a barikád és a csapda védi a menedéket. Szombaton és vasárnap 11:00–18:00 között lehet majd betörni a menedékekbe.</div>`;
}
function shelterSheetHtml(sh, near, k) {
    const def = SurvivalShelter.STRUCTURES[k]; if (!def) return '';
    const binOpen = SurvivalShelter.BINS[k] && SurvivalShelter.level(sh, k) >= 1; // v0.1.163 (v0.1.223: a lakótársnak is)
    const extra = k === 'stash' ? `<button class="bg-emerald-800 tb-wide" onclick="shOpenBin('stash')">RAKTÁR MEGNYITÁSA<small>${sh.stash.length} / ${SurvivalShelter.stashSlots(sh)} hely</small></button>`
        : binOpen ? `<button class="bg-emerald-800 tb-wide" onclick="shOpenBin('${k}')">${escapeAttr(def.name.toUpperCase())} MEGNYITÁSA<small>${SurvivalShelter.binList({ ...sh, bins: { ...(sh.bins || {}) } }, k).length} / ${SurvivalShelter.binSlots(sh, k)} hely</small></button>`
        : (k === 'garden' || k === 'greenhouse') ? gardenHtml(sh, near && shCan(sh, 'garden')) : '';
    const still = shSheetShown === k ? ' tbs-noanim' : '';
    return `<div class="tbs-sheet-veil${still}" onclick="shClose()"></div><div class="tbs-sheet${still}"><div class="tbs-sheet-head"><span class="tbs-sheet-art"><img class="tbs-img" src="/images/shelter/s-${k}.webp" alt=""></span><div><b>${escapeAttr(def.name)}</b><small>${sh.shared ? 'A közös menedékben' : 'A menedékedben'}</small></div><button class="tbs-x" onclick="shClose()">✕</button></div>
        <div class="tbs-sheet-body">${shelterStructureCard(k, sh, near)}${extra}</div></div>`;
}
function renderShelterModal() {
    const body = document.getElementById('shelter-body');
    if (!body) return;
    const sh = myShelter();
    const sub = document.getElementById('shelter-sub');
    const tabs = document.getElementById('shelter-tabs');
    if (!sh) {
        sub.textContent = 'Még nincs menedéked';
        tabs.classList.add('hidden');
        const kits = invCountClient(SurvivalShelter.CLAIM_ITEM);
        body._sgHtml = null;
        body.innerHTML = homeInvitesHtml(false) + `
            <div class="sg-sh-empty">
                <div class="sg-sh-hero">🏚</div>
                <p class="sg-tip sg-sh-lead">Tegyél egy valódi épületet a saját menedékeddé.</p>
                <div class="sg-sh-steps">
                    <div class="${kits ? 'done' : ''}"><i>1</i><span><b>Menedékalapító Csomag</b>${kits ? `nálad: ${kits} db ✔` : 'Barkács → Menedék (deszka, szög, tolózár)'}</span></div>
                    <div><i>2</i><span><b>Menj egy épülethez</b>legfeljebb ${SurvivalShelter.RANGE_METERS} m-re</span></div>
                    <div><i>3</i><span><b>Tartsd rajta hosszan az ujjad</b>a térképen (gépen: jobb klikk)</span></div>
                </div>
                <div class="sg-shc-perks">
                    <div><span>📦</span><b>Raktár</b><small>${SurvivalShelter.STASH_SLOTS[0]} hely, halál után is megmarad</small></div>
                    <div><span>🛏</span><b>Fekhely</b><small>gyorsabb pihenés és gyógyulás, kilépve is</small></div>
                    <div><span>🔥</span><b>Tűzhely</b><small>főzés gyufa nélkül</small></div>
                    <div><span>🧱</span><b>Falak</b><small>fa, majd fém védelem</small></div>
                </div>
                ${kits ? '<button class="sg-sh-big" onclick="startShelterClaim()">RENDBEN, KIVÁLASZTOM A TÉRKÉPEN</button>' : '<button class="sg-sh-big" onclick="shelterClaimToCraft()">CSOMAG BARKÁCSOLÁSA</button>'}
                <p class="sg-sh-dim" style="margin-top:8px;text-align:center">A menedéket mindenki látja a térképen. Költözni hetente egyszer lehet.</p>
            </div>`;
        return;
    }
    tabs.classList.remove('hidden');
    tabs.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === shelterTab));
    const wallName = SurvivalShelter.STRUCTURES.wall.levels[SurvivalShelter.level(sh, 'wall')].name;
    sub.innerHTML = sh.shared ? `${escapeAttr(sh.name)} · <b>${escapeAttr(String(sh.owner).toUpperCase())} MENEDÉKE</b> · LAKÓTÁRS VAGY`
        : `${escapeAttr(sh.name)} · <b>${escapeAttr(wallName.toUpperCase())}</b> · ${SurvivalShelter.structureHp(sh)} PONT`;
    const dist = shelterDistanceToMe(sh);
    const near = dist !== null && dist <= SurvivalShelter.RANGE_METERS;
    const farHtml = near ? '' : `<div class="sg-sh-far">📍 ${dist === null ? 'Várd meg a GPS-t.' : `${Math.round(dist)} m-re vagy.`} ${sh.shared ? 'A közös menedéket csak ott állva (45 m-en belül) használhatod.' : 'A raktárt és az építést csak a menedékednél (45 m-en belül) használhatod.'}</div>`;

    let html = farHtml;
    if (shelterTab === 'stash') {
        // v0.1.163: tárolók – a megépítettek sora; a rács a kiválasztottat mutatja
        const bins = ['stash'].concat(SurvivalShelter.BIN_KEYS.filter(k => SurvivalShelter.level(sh, k) >= 1));
        const multi = bins.length > 1; // v0.1.163: közös nézet (ÖSSZES) – minden tároló tartalma egyben, kereshetően
        if (!bins.includes(shelterBin) && !(shelterBin === 'all' && multi)) shelterBin = 'stash';
        const bin = shelterBin, binArr = (k) => k === 'stash' ? sh.stash : ((sh.bins && sh.bins[k]) || []);
        const allRows = bin === 'all' ? bins.flatMap(k => binArr(k).map((slot, i) => ({ slot, bin: k, i }))) : null;
        const list = bin === 'all' ? allRows.map(r => r.slot) : binArr(bin);
        const cap = bin === 'all' ? bins.reduce((a, k) => a + SurvivalShelter.binSlots(sh, k), 0) : SurvivalShelter.binSlots(sh, bin);
        const binTitle = (k) => k === 'all' ? 'Összes' : k === 'stash' ? 'Raktár' : (SH_SHORT[k] || SurvivalShelter.STRUCTURES[k].name);
        const allCard = multi ? `<button class="shs-bin all${bin === 'all' ? ' on' : ''}" onclick="shBinSet('all')"><img src="/images/shelter/s-stash.webp" alt=""><b>Összes</b><small>${list.length && bin === 'all' ? list.length : bins.reduce((a, k) => a + binArr(k).length, 0)}/${bins.reduce((a, k) => a + SurvivalShelter.binSlots(sh, k), 0)}</small></button>` : '';
        const strip = multi ? `<div class="shs-bins">${allCard}${bins.map(k => { const n = binArr(k).length, c = SurvivalShelter.binSlots(sh, k);
            return `<button class="shs-bin${k === bin ? ' on' : ''}${n >= c ? ' full' : ''}" onclick="shBinSet('${k}')"><img src="/images/shelter/s-${k}.webp" alt=""><b>${binTitle(k)}</b><small>${n}/${c}</small>${k === 'fridge' ? `<em>${SurvivalShelter.fridgeCold(sh) ? 'áram van' : 'nincs áram'}</em>` : ''}</button>`; }).join('')}</div>` : '';
        const unbuilt = sh.shared ? [] : SurvivalShelter.BIN_KEYS.filter(k => SurvivalShelter.level(sh, k) < 1);
        // a teli helyek, kiegészítve egy teljes sorra üresekkel (a 70-120 üres hely nem fér ki egyben)
        let shown = bin === 'all' ? Math.max(12, Math.ceil(list.length / 6) * 6) : Math.min(cap, Math.max(12, Math.ceil((list.length + 1) / 6) * 6)); // 6 oszlop (v0.1.118)
        shown = shGridKeep('s:' + bin, shown, bin === 'all' ? Infinity : cap); // v0.1.163: kipakoláskor ne „ugorjon össze” a rács
        let grid = '';
        for (let j = 0; j < shown; j++) {
            const slot = list[j];
            if (!slot) { grid += '<div class="inv-tile empty"></div>'; continue; }
            const item = itemDatabase[slot.key] || { name: slot.key, icon: '📦' };
            const sb = bin === 'all' ? allRows[j].bin : bin, i = bin === 'all' ? allRows[j].i : j; // melyik tároló hányadik helye
            const tag = bin === 'all' ? `<img class="shs-src" src="/images/shelter/s-${sb}.webp" alt="" title="${escapeAttr(binTitle(sb))}">` : '';
            grid += `${tag ? '<div class="shs-tilewrap">' + tag : ''}<button class="inv-tile" data-src="stash" data-bin="${sb}" data-index="${i}" ${near && shCan(sh, 'take') ? `onclick="shelterTileClick('stash', ${i}, '${sb}')"` : 'disabled'} title="${escapeAttr(item.name)} – kivétel">${tileIconHtml(item)}${typeof tileDurabilityHtml === 'function' ? tileDurabilityHtml(slot, item) : ''}${slot.count > 1 ? `<span class="tile-count">×${slot.count}</span>` : ''}${slot.kg && item.kg ? `<span class="sg-fish-kg">${sgKg(slot.kg)}</span>` : ''}${typeof sgFreshTag === 'function' ? sgFreshTag(slot, item) : ''}</button>${tag ? '</div>' : ''}`;
        }
        let bag = '';
        const inv = player.inventory || [];
        const bagShown = shGridKeep('bag', Math.max(inv.length, Math.min(player.maxInv || 10, Math.max(12, Math.ceil((inv.length + 1) / 6) * 6))), Math.max(inv.length, player.maxInv || 10)); // v0.1.118: nem kell 100+ üres hely
        for (let i = 0; i < bagShown; i++) {
            const slot = inv[i];
            if (!slot) { bag += '<div class="inv-tile empty"></div>'; continue; }
            const item = itemDatabase[slot.key] || { name: slot.key, icon: '📦' };
            const lk = typeof sgIsLocked === 'function' && sgIsLocked(slot.key, slot); // v0.1.237; v0.1.256: darabonként
            bag += `<button class="inv-tile${lk ? ' locked' : ''}" data-src="bag" data-index="${i}" ${shLockMode ? `onclick="socket.emit('inv_lock',{key:'${slot.key}',index:${i}})"` : near && shCan(sh, 'put') && !lk ? `onclick="shelterTileClick('bag', ${i})"` : lk ? `onclick="logMessage('Rögzítve van – a RÖGZÍT gombbal oldhatod fel.')"` : 'disabled'} title="${escapeAttr(item.name)}${shLockMode ? (lk ? ' – feloldás' : ' – rögzítés') : lk ? ' – rögzítve' : ' – raktárba'}">${tileIconHtml(item)}${lk ? sgLockTag(slot.key) : ''}${typeof tileDurabilityHtml === 'function' ? tileDurabilityHtml(slot, item) : ''}${slot.count > 1 ? `<span class="tile-count">×${slot.count}</span>` : ''}${slot.kg && item.kg ? `<span class="sg-fish-kg">${sgKg(slot.kg)}</span>` : ''}${typeof sgFreshTag === 'function' ? sgFreshTag(slot, item) : ''}</button>`;
        }
        html += `
            ${strip}<div class="sg-sh-sect"><span>${sh.shared && bin === 'stash' ? 'KÖZÖS RAKTÁR' : bin === 'all' ? `MINDEN TÁROLÓ · ${list.length} tárgy` : `${binTitle(bin).toUpperCase()} · ${list.length} / ${cap} hely`}</span><span class="mono">${!sh.shared && list.length && bin !== 'all' ? `<button class="sg-sh-sort" onclick="shUnpack('${bin}')" title="A tároló tartalma a hátizsákodba, amennyi elfér">▼ KIPAKOL</button> ` : ''}${list.length > 1 && bin !== 'all' ? `<button class="sg-sh-sort" onclick="sgSortMenu('stash', this)" title="Rendezés">⇅ RENDEZ</button>` : ''}</span></div>
            ${bin === 'fridge' ? `<div class="sg-tip sg-sh-hint" style="color:${SurvivalShelter.fridgeCold(sh) ? '#9fd08a' : '#e0a060'}">${SurvivalShelter.fridgeCold(sh) ? 'Benne háromszor lassabban romlik az étel (a Generátor ad áramot).' : 'Áram nélkül csak tárol: építs Generátort, és háromszor lassabban romlik benne az étel.'}</div>` : ''}
            <div class="sg-tip sg-sh-hint">${sh.shared ? `${shCan(sh, 'take') ? 'Kivehetsz a raktárból.' : 'Kivenni nem engedte a tulajdonos.'} ${shCan(sh, 'put') ? 'Betehetsz a raktárba.' : 'Betenni nem engedte a tulajdonos.'}` : 'Koppints egy tárgyra a kivételhez, vagy húzd le a hátizsákba. A KIPAKOL ennek a tárolónak az egészét kiveszi.'}</div>
            ${typeof sgSearchHtml === 'function' ? sgSearchHtml() : ''}
            <div class="sg-sh-grid" data-drop="stash">${grid}</div>
            ${bin === 'all' ? `<div class="sg-tip sg-sh-hint">Itt minden tárolód tartalma egyben látszik (a kis kép mutatja, melyikben van). Keress rá, koppints, és kiveszed. Ha innen teszel be valamit, a játék a hozzá illő tárolóba teszi.</div>` : ''}
            <div class="sg-sh-free">+ még ${Math.max(0, cap - list.length)} szabad hely${bin === 'stash' && SurvivalShelter.spacePrice(sh) && near && !sh.shared ? ` · <button class="sg-sh-btn" onclick="if(confirm('+${SurvivalShelter.SPACE_STEP} raktárhely ${ftx(SurvivalShelter.spacePrice(sh))}-ért?'))socket.emit('shelter_buy_space')">+${SurvivalShelter.SPACE_STEP} hely: ${ftx(SurvivalShelter.spacePrice(sh))}</button>` : ''}</div>
            ${sh.shared || bin === 'all' ? '' : shelterStructureCard(bin, sh, near)}
            ${unbuilt.length && bin === 'stash' ? `<div class="sg-tip sg-sh-hint">Még építhető tárolók: ${unbuilt.map(k => SurvivalShelter.STRUCTURES[k].name).join(', ')} (a Menedék fülön, a helyiségeknél).</div>` : ''}
            <div class="sg-sh-sect bagbar"><span>HÁTIZSÁK</span><span class="mono">${shLockMode ? `<button class="sg-sh-sort on" onclick="shLockMode=false;renderShelterModal()">KÉSZ</button> ` : `${inv.length ? `<button class="sg-sh-sort" onclick="shLockMode=true;renderShelterModal()" title="Tárgyak rögzítése: a lakatos tárgyakat a BEPAKOL nem teszi el, és nem adhatod el, nem dobhatod el, amíg fel nem oldod">RÖGZÍT</button> ` : ''}`}${shLockMode ? '' : !sh.shared ? `<button class="sg-sh-sort" onclick="socket.emit('box_take_home')" title="Futárral érkezett vagy a Zsibárusnál rád váró csomagok átvétele">📦 CSOMAGOK</button> ` : ''}${!shLockMode && !sh.shared && inv.length ? `<button class="sg-sh-sort" onclick="socket.emit('shelter_stack_all')" title="Ami már valamelyik tárolóban van, a többi mellé kerül; ami nincs sehol, a hozzá illő tárolóba (étel a hűtőbe, ruha a szekrénybe, fa a fatárolóba). A többi nálad marad.">▲ BEPAKOL</button> ` : ''}${!shLockMode && inv.length > 1 ? `<button class="sg-sh-sort" onclick="sortInventory(this)" title="Rendezés: típus, név, érték, súly, darabszám, ritkaság">⇅ RENDEZ</button> ` : ''}${inv.length} / ${player.maxInv || 10}</span></div>
            ${shLockMode ? '<div class="sg-sh-lockhint"><b>Rögzítés:</b> koppints a tárgyakra a lezáráshoz vagy feloldáshoz. A lakatos tárgyat a BEPAKOL nem teszi el, és nem adhatod el, nem dobhatod el, amíg fel nem oldod.</div>' : '<div class="sg-tip sg-sh-hint">Koppints egy tárgyra (a fent kiválasztott tárolóba kerül), vagy húzd fel. A BEPAKOL egyszerre a helyére tesz mindent, ami a tárolókba illik. A lakatos (rögzített) tárgyak nálad maradnak.</div>'}
            <div class="sg-sh-grid${shLockMode ? ' lockmode' : ''}" data-drop="bag">${bag}</div>${(player.maxInv || 10) > bagShown ? `<div class="sg-sh-free">+ még ${(player.maxInv || 10) - inv.length} szabad hely</div>` : ''}`;
    } else if (shelterTab === 'home') {
        html += shelterSceneHtml(sh, near);
    } else if (shelterTab === 'people') {
        html += shelterPeopleHtml(sh, near);
    } else if (shelterTab === 'stations') {
        html += `<div class="sg-sh-sect"><span>ÁLLOMÁSOK</span><span></span></div>
            ${shelterStructureCard('bench', sh, near)}${shelterStructureCard('workbench', sh, near)}${shelterStructureCard('smelter', sh, near)}${shelterStructureCard('bed', sh, near)}${shelterStructureCard('hearth', sh, near)}${shelterStructureCard('rain', sh, near)}${shelterStructureCard('generator', sh, near)}
            <div class="sg-tip sg-sh-hint">Az alapanyag a hátizsákodból fogy, ha ott nincs elég, a raktárból. Egyszerre egy építkezés futhat, valódi időben.</div>`;
    } else {
        html += `<div class="sg-sh-sect"><span>VÉDELEM</span><span class="mono">${window.SurvivalRaid ? SurvivalRaid.curHp(sh, SurvivalShelter) : SurvivalShelter.structureHp(sh)} / ${SurvivalShelter.structureHp(sh)} PONT</span></div>
            ${shelterStructureCard('wall', sh, near)}${shelterStructureCard('barricade', sh, near)}${shelterStructureCard('trap', sh, near)}${shelterStructureCard('alarm', sh, near)}${shelterStructureCard('guardpost', sh, near)}
            ${typeof raidOwnHtml === 'function' ? raidOwnHtml(sh, near) : ''}`;
    }
    if (!sh.shared && typeof openRelics === 'function') html += `<button class="sg-sh-btn" style="width:100%;margin:8px 0" onclick="openRelics('wall')">TRÓFEAFAL ÉS ERŐSÍTÉS</button>`; // v0.1.152
    if (!sh.shared) html += `<button class="sg-sh-link" onclick="startShelterClaim()">Költözés másik épületbe</button>`;
    if (shelterTab === 'home' && shSheet) html += shelterSheetHtml(sh, near, shSheet);
    // v0.1.223: ha semmi nem változott, nem rajzoljuk újra (eddig a gyakori frissítéstől a kert képe 1-2 mp-enként ugrált)
    if (body._sgHtml === html && body.childElementCount) { shSheetShown = shelterTab === 'home' && shSheet ? shSheet : null; return; }
    // v0.1.243: ha csak a kert csíkjai / hátralévő idői vagy az építés visszaszámlálója változott, helyben frissítjük őket –
    // nem rajzoljuk újra az egészet (az újrarajzolástól ugrált a veteményes)
    const liveKey = (h) => h.replace(/<span class="gd-bar"><i style="width:\d+%"><\/i><\/span>/g, '<GB>').replace(/<small class="gd-st ([^"]*)">[^<]*<\/small>/g, '<GS $1>').replace(/<span class="sg-sh-btn time">[^<]*<\/span>/g, '<TM>');
    if (body._sgHtml && body.childElementCount && liveKey(body._sgHtml) === liveKey(html)) {
        const tmp = document.createElement('div'); tmp.innerHTML = html;
        const sel = ['.gd-bar i', '.gd-st', '.sg-sh-btn.time'];
        if (sel.every(q => tmp.querySelectorAll(q).length === body.querySelectorAll(q).length)) {
            sel.forEach(q => { const n = tmp.querySelectorAll(q), o = body.querySelectorAll(q); n.forEach((x, k) => {
                if (q === '.gd-bar i') { if (o[k].style.width !== x.style.width) o[k].style.width = x.style.width; }
                else if (o[k].innerHTML !== x.innerHTML) o[k].innerHTML = x.innerHTML;
            }); });
            body._sgHtml = html; shSheetShown = shelterTab === 'home' && shSheet ? shSheet : null; return;
        }
    }
    body._sgHtml = html;
    const hadFocus = document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('sg-item-search') && body.contains(document.activeElement);
    // v0.1.163: frissítéskor (be-/kipakolás után) ne ugorjon a tetejére, és a vízszintes sávok (helyiségek, tárolók) se ugorjanak vissza
    const scrollers = [document.getElementById('shelter-modal'), body, body.parentElement].filter(Boolean);
    const keepY = scrollers.map(e => e.scrollTop);
    const keepX = {}; body.querySelectorAll('.shs-bins, .shs-rooms').forEach(e => { keepX[e.className] = e.scrollLeft; });
    body.innerHTML = html;
    scrollers.forEach((e, i) => { if (e.scrollTop !== keepY[i]) e.scrollTop = keepY[i]; });
    body.querySelectorAll('.shs-bins, .shs-rooms').forEach(e => { if (keepX[e.className] != null) e.scrollLeft = keepX[e.className]; });
    if (typeof sgSearchApply === 'function') { sgSearchApply(); if (hadFocus) { const el = body.querySelector('.sg-item-search'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } } } // v0.1.153: tárgykereső
    shSheetShown = shelterTab === 'home' && shSheet ? shSheet : null; // v0.1.119: a már nyitott lap frissítéskor nem ugrik be újra
}
let shSheetShown = null;

// ---------- Műveletek (a szerver dönt) ----------
function shelterDeposit(index) { socket.emit('shelter_deposit', { index, bin: shelterBin === 'all' ? 'auto' : shelterBin }); }
const shGridMax = {}; // v0.1.163: amíg az ablak nyitva, a rácsok sorainak száma nem csökken
function shGridKeep(k, n, cap) { const v = Math.min(cap, Math.max(n, shGridMax[k] || 0)); shGridMax[k] = v; return v; }
var shelterActBin = 'stash'; // v0.1.163: melyik tárolóra vonatkozik a kivétel/betétel (az ÖSSZES nézetben a tárgy saját tárolója)
function shelterTileClick(src, index, bin) {
    shelterActBin = src === 'stash' ? (bin || shelterBin) : (shelterBin === 'all' ? 'auto' : shelterBin);
    if (window.SurvivalDrag && SurvivalDrag.justDropped()) return; // a húzás végét ne vegye koppintásnak
    // v0.1.136: halomnál megkérdezi, mennyit (1 / fele / mind / tetszőleges); egy darab azonnal mozog
    const msh = myShelter(); // v0.1.142: a közös raktár is
    const ab = shelterActBin, binArr = msh ? (ab === 'stash' || ab === 'auto' ? msh.stash : ((msh.bins && msh.bins[ab]) || [])) : [];
    const slot = src === 'stash' ? (binArr || [])[index] : (player.inventory || [])[index];
    if (slot && slot.count > 1 && !slot.kg && typeof tsPick === 'function') { tsPick(src === 'stash' ? 'sh_take' : 'sh_put', index, slot.key, slot.count); return; }
    if (src === 'stash') shelterWithdraw(index, shelterActBin); else shelterDeposit(index);
}

// ---------- Húzás (egérrel és ujjal) a raktár és a hátizsák között ----------
// A közös húzás-kezelő (js/drag.js) intézi; telefonon rövid nyomva tartás után indul.
if (window.SurvivalDrag) SurvivalDrag.bind({
    tiles: '#shelter-body .inv-tile[data-src]',
    zones: '#shelter-body [data-drop]',
    scrollers: () => [document.getElementById('shelter-modal')], // v0.1.118: az egész ablak görög
    onDrop: (tile, zone) => {
        const src = tile.dataset.src, index = Number(tile.dataset.index);
        if (!zone.dataset.drop || zone.dataset.drop === src) return;
        const msh = myShelter(); if (msh && !shCan(msh, src === 'stash' ? 'take' : 'put')) return; // v0.1.142
        if (src === 'stash') shelterWithdraw(index, tile.dataset.bin); else { shelterActBin = shelterBin === 'all' ? 'auto' : shelterBin; shelterDeposit(index); }
    }
});
function shelterWithdraw(index, bin) { bin = bin || shelterBin; const msh = myShelter(), l = msh ? (bin === 'stash' ? msh.stash : ((msh.bins && msh.bins[bin]) || [])) : []; socket.emit('shelter_withdraw', { index, bin, key: l[index] && l[index].key }); }
function buildShelter(key) { socket.emit('shelter_build', { key }); }

socket.on('inv_lock_result', () => { const m = document.getElementById('shelter-modal'); if (m && !m.classList.contains('hidden')) setTimeout(renderShelterModal, 60); }); // v0.1.237
socket.on('sort_result', () => { // v0.1.118: rendezés után a menedék ablaka is frissül
    const m = document.getElementById('shelter-modal');
    if (m && !m.classList.contains('hidden')) setTimeout(renderShelterModal, 60);
});
socket.on('shelter_result', (data) => {
    if (data.message) logMessage((data.success ? '🏚 ' : '') + data.message);
    if (!data.success) playSound('hit');
    renderShelterModal();
    requestShelters();
});

// ===================== KÖZÖS MENEDÉK (v0.1.142) =====================
let homeInvites = [];
socket.on('home_shelter', (d) => {
    if (window.sgPeek) return; // v0.1.229
    sgHomeShelter = (d && d.home) || null;
    if (d && Array.isArray(d.invites)) homeInvites = d.invites;
    try { if (shelterList.length) renderShelterMarkers(player && player.username); } catch (e) { } // v0.1.190: a jelölő is 'MENEDÉKED' legyen
    const m = document.getElementById('shelter-modal');
    if (m && !m.classList.contains('hidden')) renderShelterModal();
});
socket.on('connect', () => setTimeout(() => socket.emit('home_request'), 2200));
const HM_PERMS = [['put', 'Tárgyat betehet'], ['take', 'Tárgyat kivehet'], ['cin', 'Pénzt betehet'], ['cout', 'Pénzt kivehet'], ['craft', 'Műhelyek'], ['garden', 'Kert'], ['build', 'Építhet']];
const HM_ACT = { build: 'építkezést indított:', put: 'betett', take: 'kivett', cin: 'pénzt tett a kasszába', cout: 'pénzt vett ki a kasszából', join: 'beköltözött', leave: 'kiköltözött', kick: 'kitette:', invite: 'meghívta:', plant: 'ültetett:', water: 'öntözött', harvest: 'betakarított:' };
function homeInvitesHtml(hasOwn) {
    if (!homeInvites.length) return '';
    return homeInvites.map(x => `<div class="sg-hm-inv"><b>${escapeAttr(x.owner)}</b> meghívott a menedékébe lakótársnak (${escapeAttr(x.name || '')}).
        <div class="sg-sh-hint">Az elfogadáshoz a menedéknél kell állnod.${hasOwn ? ' A saját menedéked ekkor megszűnik: előbb ürítsd ki a raktárát és a kasszáját.' : ''}</div>
        <button class="sg-sh-btn" onclick="homeJoin('${escapeAttr(x.owner)}', ${hasOwn ? 1 : 0})">ELFOGADOM, BEKÖLTÖZÖM</button></div>`).join('');
}
// v0.1.217: külön függvény – a bezáró gombok stílusa minden olyan gombot X-nek rajzol, aminek az onclick-jében ablakbezárás van
function homeJoinInfo(owner, hasOwn) { const m = document.getElementById('shelter-info-modal'); if (m) m.classList.add('hidden'); homeJoin(owner, hasOwn); }
function homeJoin(owner, hasOwn) {
    if (hasOwn && !confirm('Biztosan beköltözöl? A saját menedéked és minden építménye megszűnik.')) return;
    socket.emit('shelter_join', { owner });
}
function homeCash(dir) {
    const el = document.getElementById('hm-cash-amt'); const ft = Math.floor(Number(el && el.value) || 0);
    if (ft < 100) { logMessage('Adj meg egy összeget (legalább 100 Ft).'); return; }
    socket.emit('shelter_cash', { dir, amount: Math.floor(ft / 100) });
}
function homeLogHtml(sh) {
    const log = (sh.log || []).slice().reverse();
    if (!log.length) return '<div class="sg-sh-hint">Még nincs bejegyzés.</div>';
    const t = (ms) => { const d = new Date(ms); return `${d.getMonth() + 1}.${String(d.getDate()).padStart(2, '0')}. ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
    const what = (x) => {
        const it = x.k && itemDatabase[x.k] ? itemDatabase[x.k].name : x.k;
        if (x.a === 'cin' || x.a === 'cout') return `${HM_ACT[x.a]}: ${ftx(x.n || 0)}`;
        if (x.a === 'put' || x.a === 'take') return `${HM_ACT[x.a]}: ${escapeAttr(it || '')}${x.n > 1 ? ` (${x.n} db)` : ''}`;
        if (x.a === 'plant' || x.a === 'harvest') return `${HM_ACT[x.a]} ${escapeAttr((typeof SurvivalGarden !== 'undefined' && SurvivalGarden.CROPS[x.k] && SurvivalGarden.CROPS[x.k].name) || x.k || '')}`;
        if (x.a === 'build') return `${HM_ACT.build} ${escapeAttr((SurvivalShelter.STRUCTURES[x.k] && SurvivalShelter.STRUCTURES[x.k].name) || x.k)}`;
        return `${HM_ACT[x.a] || x.a}${x.k ? ' ' + escapeAttr(x.k) : ''}`;
    };
    return `<div class="sg-hm-log">${log.map(x => `<div><i>${t(x.t)}</i><b>${escapeAttr(x.u)}</b> ${what(x)}</div>`).join('')}</div>`;
}
function shelterPeopleHtml(sh, near) {
    const cash = `<div class="sg-hm-row"><h4><span>KASSZA</span><span class="sg-hm-cash">${ftx(sh.cash || 0)}</span></h4>
        <div class="sg-hm-in"><input id="hm-cash-amt" type="number" min="100" step="100" placeholder="Összeg (Ft)" inputmode="numeric">
        <button class="sg-sh-btn${near && shCan(sh, 'cin') ? '' : ' dim'}" ${near && shCan(sh, 'cin') ? '' : 'disabled'} onclick="homeCash('in')">BETESZ</button>
        <button class="sg-sh-btn${near && shCan(sh, 'cout') ? '' : ' dim'}" ${near && shCan(sh, 'cout') ? '' : 'disabled'} onclick="homeCash('out')">KIVESZ</button></div></div>`;
    if (sh.shared) {
        const perms = HM_PERMS.map(([k, l]) => `<span class="sg-hm-perm${sh.perms && sh.perms[k] ? ' on' : ''}">${l}</span>`).join('');
        const mates = (sh.residents || []).map(r => escapeAttr(r.u)).join(', ');
        return `<div class="sg-sh-sect"><span>KÖZÖS MENEDÉK</span><span></span></div>
            <div class="sg-hm-row"><h4><span>${escapeAttr(sh.owner)} MENEDÉKE</span></h4>
            <div class="sg-sh-hint">Lakótársak: ${mates || '–'}. A fekhely a tiéd is. Ezeket engedte meg neked a tulajdonos:</div>
            <div class="sg-hm-perms">${perms}</div></div>
            ${cash}
            <div class="sg-sh-sect"><span>NAPLÓ</span><span></span></div>${homeLogHtml(sh)}
            <button class="sg-sh-link" onclick="if(confirm('Biztosan kiköltözöl? Amit a közös raktárban hagytál, ott marad.'))socket.emit('shelter_leave')">Kiköltözöm</button>`;
    }
    const slots = SurvivalShelter.residentSlots(sh), res = sh.residents || [], inv = sh.invites || [];
    const rows = res.map(r => `<div class="sg-hm-row"><h4><span>${escapeAttr(r.u)}</span><button class="sg-sh-btn" onclick="if(confirm('Kiteszed ${escapeAttr(r.u)}-t a menedékből?'))socket.emit('shelter_kick',{name:'${escapeAttr(r.u)}'})">KITESZ</button></h4>
        <div class="sg-hm-perms">${HM_PERMS.map(([k, l]) => `<button class="sg-hm-perm${r.perms && r.perms[k] ? ' on' : ''}" onclick="socket.emit('shelter_perm',{name:'${escapeAttr(r.u)}',perm:'${k}',on:${!(r.perms && r.perms[k])}})">${l}</button>`).join('')}</div></div>`).join('');
    const invRows = inv.map(x => `<div class="sg-hm-row"><h4><span>${escapeAttr(x.u)} <small style="color:#8f8a7a;font-weight:600">· meghívva</small></span><button class="sg-sh-btn" onclick="socket.emit('shelter_invite_cancel',{name:'${escapeAttr(x.u)}'})">VISSZAVON</button></h4></div>`).join('');
    const free = slots - res.length - inv.length;
    const invite = free > 0 ? `<div class="sg-hm-in"><input id="hm-invite" type="text" maxlength="40" placeholder="Játékos neve" autocomplete="off">
        <button class="sg-sh-btn" onclick="const v=document.getElementById('hm-invite').value.trim();if(v)socket.emit('shelter_invite',{name:v})">MEGHÍV</button></div>` : '';
    return `${homeInvitesHtml(true)}<div class="sg-sh-sect"><span>LAKÓTÁRSAK</span><span class="mono">${res.length} / ${slots}</span></div>
        <div class="sg-tip sg-sh-hint">Barátod, párod vagy családtagod beköltözhet hozzád. Mindenkinek külön pótágy kell. A menedéket csak az használhatja, aki ott áll mellette. Lakótársanként beállíthatod, mit szabad.</div>
        ${shelterStructureCard('guestbed', sh, near)}
        ${rows}${invRows}${invite}
        ${cash}
        <div class="sg-sh-sect"><span>NAPLÓ</span><span></span></div>${homeLogHtml(sh)}`;
}
socket.on('shelters_list', (data) => {
    shelterList = Array.isArray(data && data.shelters) ? data.shelters : [];
    renderShelterMarkers(data && data.me);
});

// A közeli menedékek frissítése: amint megvan a pozíció, aztán percenként
setInterval(requestShelters, 60000);
let shelterFirstFetch = setInterval(() => {
    if (typeof playerMarker !== 'undefined' && playerMarker && socket.connected) { requestShelters(); clearInterval(shelterFirstFetch); }
}, 2000);

// v0.1.167: csomagok átvétele a menedékben (futár, Zsibárus)
if (typeof socket !== 'undefined') socket.on('box_result', (d) => { if (!d) return; if (typeof showToast === 'function') showToast(d.error || d.message); else if (typeof toast === 'function') toast(d.error || d.message); });
