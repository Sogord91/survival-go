// trench-ui.js – LÖVÉSZÁRKOK a kliensen (v0.1.238): a térképen erdőben, mezőn; ásóval ásod ki.
let trenchList = [];
const trenchMarkers = new Map();
let trenchDigging = null;
function trenchHasDetector() { return !!(player && Array.isArray(player.belt) && player.belt.some(s => s && s.key === SurvivalTrenches.T.DETECTOR)); }
function trenchTick() {
    if (typeof socket === 'undefined' || !socket || !player || player.dead) return;
    socket.emit('trench_near');
}
function trenchClear() { trenchMarkers.forEach(m => { try { map.removeLayer(m); } catch (e) { } }); trenchMarkers.clear(); trenchList = []; }
setTimeout(() => { trenchTick(); setInterval(trenchTick, 50000); }, 13000);
function trenchIcon() {
    return L.divIcon({ className: 'custom-icon', html: `<div class="sg-herb-mk sg-trench-mk"><img src="${SurvivalTrenches.KIND.img}" alt="" style="width:40px;height:40px"></div>`, iconSize: [44, 44], iconAnchor: [22, 22] });
}
(function () { const st = document.createElement('style'); st.textContent = '.sg-trench-mk img{filter:drop-shadow(0 0 6px rgba(180,200,120,.85))}.sg-cache-mk img{filter:drop-shadow(0 0 7px rgba(240,200,90,.95))}'; document.head.appendChild(st); })();
socket.on('trench_data', (d) => {
    trenchList = (d && d.spots) || [];
    if (trenchList.length && typeof huntHint === 'function') huntHint('trench', 'LÖVÉSZÁRKOK', [
        'Régi lövészárok rejtőzik a közelben, az erdőben vagy a mezőn!',
        `Menj oda ${SurvivalTrenches.T.RANGE} méteren belülre, és koppints rá. Ásó kell hozzá.`,
        'Fémet, hüvelyt, régi érmét és rozsdás lőszert találsz bennük. A rozsdás lőszerből szétszedve lőpor lesz, a puskagránátból trotil, abból kézigránát.',
        'Ritkán régi sisak, bakancs, köpeny vagy korabeli fegyverkiegészítő, nagyon ritkán pedig régi lőfegyver is előkerül.']);
    if (typeof map === 'undefined' || !map || typeof L === 'undefined') return;
    const alive = new Set();
    trenchList.forEach(t => {
        alive.add(t.id);
        if (!trenchMarkers.has(t.id)) {
            const m = L.marker([t.lat, t.lng], { icon: trenchIcon(), zIndexOffset: 384 }).addTo(map);
            m.on('click', () => tapTrench(t.id));
            trenchMarkers.set(t.id, m);
        }
    });
    const c = d && d.cache; // rejtett kincs (csak fémkeresővel)
    if (c) {
        alive.add(c.id); trenchList.push(c);
        if (!trenchMarkers.has(c.id)) {
            const m = L.marker([c.lat, c.lng], { icon: L.divIcon({ className: 'custom-icon', html: `<div class="sg-herb-mk sg-cache-mk"><img src="${SurvivalTrenches.CACHE.IMG}" alt="" style="width:40px;height:40px"></div>`, iconSize: [44, 44], iconAnchor: [22, 22] }), zIndexOffset: 386 }).addTo(map);
            m.on('click', () => tapTrench(c.id));
            trenchMarkers.set(c.id, m);
            if (typeof showToast === 'function') showToast('A fémkereső jelez: valami fém van elásva a közelben!');
        }
    }
    trenchMarkers.forEach((m, id) => { if (!alive.has(id)) { map.removeLayer(m); trenchMarkers.delete(id); } });
});
function trenchHasShovel() {
    const S = SurvivalTrenches.T.SHOVELS, base = (k) => String(k || '').split('__')[0];
    return ((player && player.inventory) || []).some(s => S.includes(base(s.key))) || Object.values((player && player.equipment) || {}).some(k => S.includes(base(k)));
}
function tapTrench(id) {
    const t = trenchList.find(x => x.id === id);
    if (!t || trenchDigging) return;
    const R = SurvivalTrenches.T.RANGE, name = t.id[0] === 'c' ? SurvivalTrenches.CACHE.NAME : SurvivalTrenches.KIND.name;
    const dist = typeof playerMarker !== 'undefined' && playerMarker ? Math.round(SurvivalBuildings.haversine(playerMarker.getLatLng().lat, playerMarker.getLatLng().lng, t.lat, t.lng)) : null;
    if (dist !== null && dist > R + 10) { if (typeof showToast === 'function') showToast(`${name}: menj ${R} m-en belülre (most ${dist} m)`); return; }
    if (!trenchHasShovel()) { if (typeof showToast === 'function') showToast('Ásó kell a kiásásához.'); return; }
    const sec = SurvivalTrenches.T.SECONDS;
    trenchDigging = id;
    if (typeof showToast === 'function') showToast(`Ásol… (${sec} mp)`);
    if (typeof playSfx === 'function') try { playSfx('chop'); } catch (e) { }
    setTimeout(() => { socket.emit('trench_dig', { id }); }, sec * 1000);
    setTimeout(() => { if (trenchDigging === id) trenchDigging = null; }, sec * 1000 + 8000);
}
socket.on('trench_result', (d) => {
    if (!d) return;
    trenchDigging = null;
    const pl = d.payload || d, id = d.gone || (d.success && pl.id);
    if (id) { const m = trenchMarkers.get(id); if (m && map) { map.removeLayer(m); trenchMarkers.delete(id); } trenchList = trenchList.filter(t => t.id !== id); }
    if (d.message) { logMessage(d.message); if (typeof showToast === 'function') showToast(d.message); }
});
