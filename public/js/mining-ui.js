// mining-ui.js – BÁNYÁSZAT a kliensen (v0.1.235): kőzetkibúvások és érctelérek a térképen, koppintásra (csákánnyal) bányászás.
let mineSpotsList = [];
const mineMarkers = new Map();
let mineDigging = null;
function mineTick() {
    if (typeof socket === 'undefined' || !socket || !player || player.dead || (player.level || 1) < SurvivalMining.T.MIN_LEVEL) return;
    socket.emit('mine_near');
}
setTimeout(() => { mineTick(); setInterval(mineTick, 55000); }, 11000);
function mineIcon(kind) {
    const k = SurvivalMining.KINDS[kind] || SurvivalMining.KINDS.rock;
    return L.divIcon({ className: 'custom-icon', html: `<div class="sg-herb-mk sg-mine-mk ${kind}"><img src="${k.img}" alt="" style="width:40px;height:40px"></div>`, iconSize: [44, 44], iconAnchor: [22, 22] });
}
(function () { const st = document.createElement('style'); st.textContent = '.sg-mine-mk.vein img{filter:drop-shadow(0 0 6px rgba(240,200,90,.85))}.sg-mine-mk.rock img{filter:drop-shadow(0 0 4px rgba(200,200,200,.5))}'; document.head.appendChild(st); })();
socket.on('mine_data', (d) => {
    mineSpotsList = (d && d.spots) || [];
    if (mineSpotsList.length && typeof huntHint === 'function') huntHint('mining', 'BÁNYÁSZAT', [
        'A Hullám felszakította a földet: kőzetkibúvások és érctelérek bukkantak elő a közeledben!',
        `Menj oda ${SurvivalMining.T.RANGE} méteren belülre, és koppints rá. Csákány kell hozzá: a Rozsdás Csákányt a Barkács → Fegyverek alatt készítheted el.`,
        'Minél erősebb a csákány, annál gyorsabb, és annál több és ritkább ércet ad. A fejlesztett csákány még többet.',
        'Az ércből az olvasztóban kőszénnel acél-, réz- és ólomtömb lesz. A kvarcot és a drágakövet jó pénzért megveszik.']);
    if (typeof map === 'undefined' || !map || typeof L === 'undefined') return;
    const alive = new Set();
    mineSpotsList.forEach(t => {
        alive.add(t.id);
        if (!mineMarkers.has(t.id)) {
            const m = L.marker([t.lat, t.lng], { icon: mineIcon(t.kind), zIndexOffset: 385 }).addTo(map);
            m.on('click', () => tapMine(t.id));
            mineMarkers.set(t.id, m);
        }
    });
    mineMarkers.forEach((m, id) => { if (!alive.has(id)) { map.removeLayer(m); mineMarkers.delete(id); } });
});
function minePower() {
    const inv = (player && player.inventory) || [], eq = (player && player.equipment) || {};
    let p = 0; inv.forEach(s => { p = Math.max(p, Number((itemDatabase[s.key] || {}).mine) || 0); }); Object.values(eq).forEach(k => { p = Math.max(p, Number((itemDatabase[k] || {}).mine) || 0); });
    return p;
}
function tapMine(id) {
    const t = mineSpotsList.find(x => x.id === id);
    if (!t || mineDigging) return;
    const R = SurvivalMining.T.RANGE, name = (SurvivalMining.KINDS[t.kind] || {}).name || 'Lelőhely';
    const dist = typeof playerMarker !== 'undefined' && playerMarker ? Math.round(SurvivalBuildings.haversine(playerMarker.getLatLng().lat, playerMarker.getLatLng().lng, t.lat, t.lng)) : null;
    if (dist !== null && dist > R + 10) { if (typeof showToast === 'function') showToast(`${name}: menj ${R} m-en belülre (most ${dist} m)`); return; }
    const pw = minePower();
    if (!pw) { if (typeof showToast === 'function') showToast('Csákány kell a bányászáshoz (Barkács → Fegyverek: Rozsdás Csákány).'); return; }
    const sec = SurvivalMining.T.SECONDS[pw] || 10;
    mineDigging = id;
    if (typeof showToast === 'function') showToast(`Bányászol… (${sec} mp)`);
    if (typeof playSfx === 'function') try { playSfx('chop'); } catch (e) { }
    setTimeout(() => { socket.emit('mine_dig', { id }); }, sec * 1000);
    setTimeout(() => { if (mineDigging === id) mineDigging = null; }, sec * 1000 + 8000);
}
socket.on('mine_result', (d) => {
    if (!d) return;
    mineDigging = null;
    const pl = d.payload || d, id = d.gone || (d.success && pl.id);
    if (id) { const m = mineMarkers.get(id); if (m && map) { map.removeLayer(m); mineMarkers.delete(id); } mineSpotsList = mineSpotsList.filter(t => t.id !== id); }
    if (d.message) { logMessage(d.message); if (typeof showToast === 'function') showToast(d.message); }
});
