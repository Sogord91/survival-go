// roamers-ui.js – KÓBORLÓ ELLENSÉGEK a térképen (v0.1.103). Csak neked látszanak, mint az állatok.
// Koppints rá, ha elég közel vagy (közelharci fegyverrel 30 m, lőfegyverrel 75 m), és harc indul.
// A piros keretes vérszomjas: ha 30 m-en belülre mész, ő támad rád.
let roamList = [];
const roamMarkers = new Map();
function roamTick() {
    if (typeof socket === 'undefined' || !socket || !player || player.dead) return;
    socket.emit('roamers_near');
}
setTimeout(() => { roamTick(); setInterval(roamTick, 15000); }, 8000);

function roamIcon(r) {
    const img = `<img class="sg-hunt-img" src="/images/enemies/${r.key}.webp" alt="" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'sg-hunt-emo',textContent:'${(r.avatar || '').replace(/'/g, '')}'}))">`;
    return L.divIcon({ className: 'custom-icon', html: `<div class="sg-roam-mk${r.aggro ? ' aggro' : ''}">${img}</div>`, iconSize: [42, 42], iconAnchor: [21, 21] });
}
socket.on('roamers_data', (d) => {
    roamList = (d && d.roamers) || [];
    if (roamList.length && typeof huntHint === 'function') huntHint('roam', 'KÓBORLÓK', [
        'Ellenségek kóborolnak a környékeden! A térképen az ő portréjuk jelzi őket, csak te látod őket.',
        'Koppints rá, ha elég közel vagy: közelharci fegyverrel 30 m, lőfegyverrel vagy íjjal 75 m. Ha legyőzöd, több XP jár, és gyakran van nála valami.',
        'A PIROS keretes vérszomjas: ha 30 m-en belülre mész, ő támad rád. Kerüld ki, vagy készülj fel! Éjjel többen vannak, és vérszomjasabbak.',
        'Bank, kereskedő és a menedéked mellett nem támadnak rád.']);
    if (typeof map === 'undefined' || !map || typeof L === 'undefined') return;
    const alive = new Set();
    roamList.forEach(r => {
        alive.add(r.id);
        let m = roamMarkers.get(r.id);
        if (!m) {
            m = L.marker([r.lat, r.lng], { icon: roamIcon(r), zIndexOffset: 460 }).addTo(map);
            m.on('click', () => tapRoamer(r.id));
            roamMarkers.set(r.id, m);
        }
    });
    roamMarkers.forEach((m, id) => { if (!alive.has(id)) { map.removeLayer(m); roamMarkers.delete(id); } });
});
function roamRemove(id) { const m = roamMarkers.get(id); if (m && map) { map.removeLayer(m); roamMarkers.delete(id); } roamList = roamList.filter(r => r.id !== id); }
function tapRoamer(id) {
    const r = roamList.find(x => x.id === id);
    if (!r) return;
    const R = window.SurvivalRoamers ? SurvivalRoamers.R : { RANGE_MELEE: 30, RANGE_RANGED: 75 };
    const here = typeof playerMarker !== 'undefined' && playerMarker ? playerMarker.getLatLng() : null;
    const dist = here ? Math.round(SurvivalBuildings.haversine(here.lat, here.lng, r.lat, r.lng)) : null;
    const eq = player.equipment || {};
    const ranged = window.SurvivalHunting && (SurvivalHunting.isRanged(itemDatabase[eq.weapon]) || SurvivalHunting.isRanged(itemDatabase[eq.secondary]));
    const range = ranged ? R.RANGE_RANGED : R.RANGE_MELEE;
    const mk = roamMarkers.get(id), el = mk && mk.getElement && mk.getElement(), rc = el ? el.getBoundingClientRect() : null;
    const x = rc ? rc.left + rc.width / 2 : innerWidth / 2, y = rc ? rc.top + rc.height / 2 : innerHeight / 2;
    const far = dist !== null && dist > range + 10;
    const items = [far ? { ic: '📏', t: `${dist} m (kell: ${range} m)`, off: true } : { ic: '⚔️', t: 'Megtámadom', js: `socket.emit('roamer_attack',{id:'${id}'})`, danger: true },
        { ic: '❌', t: 'Kikerülöm', js: '' }];
    if (typeof radialMenu === 'function') return radialMenu({ img: `/images/enemies/${r.key}.webp`, title: r.name || 'Kóborló', sub: r.aggro ? 'Vérszomjas: 30 m-en belül rád támad!' : 'Kóborló' }, items, x, y);
    if (!far) socket.emit('roamer_attack', { id });
}
socket.on('roamer_result', (d) => {
    if (!d) return;
    const pl = d.payload || d;
    if (d.gone) roamRemove(d.gone);
    if (d.success && pl.id) roamRemove(pl.id);
    if (d.message) { logMessage((d.success ? '⚔️ ' : '⚠️ ') + d.message); if (!d.success && typeof showToast === 'function') showToast(d.message); }
});
socket.on('roamer_ambush', (d) => {
    if (typeof playSound === 'function') playSound('hit');
    try { navigator.vibrate && navigator.vibrate([250, 100, 250]); } catch (e) { /* */ }
    if (d && d.name && typeof showToast === 'function') showToast(`Rajtaütés! ${d.name} rád támadt!`);
    roamTick();
});
