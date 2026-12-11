// trees-ui.js – FAVÁGÁS a kliensen (v0.1.153): kidőlt fák a térképen, koppintásra (fejszével) feldarabolás.
let treeSpotsList = [];
const treeMarkers = new Map();
let treeChopping = null;
function treeTick() {
    if (typeof socket === 'undefined' || !socket || !player || player.dead || (player.level || 1) < SurvivalTrees.T.MIN_LEVEL) return;
    socket.emit('logs_near');
}
setTimeout(() => { treeTick(); setInterval(treeTick, 50000); }, 9000);
function treeIcon() {
    return L.divIcon({ className: 'custom-icon', html: '<div class="sg-herb-mk"><img src="/images/items/new/tree_fallen.webp" alt="" style="width:44px;height:44px"></div>', iconSize: [44, 44], iconAnchor: [22, 22] });
}
socket.on('logs_data', (d) => {
    treeSpotsList = (d && d.logs) || [];
    if (treeSpotsList.length && typeof huntHint === 'function') huntHint('woodcut', 'FAVÁGÁS', [
        'Kidőlt fák jelentek meg a közeledben a térképen!',
        `Menj oda ${SurvivalTrees.T.RANGE} méteren belülre, és koppints rá. Fejsze (Tűzoltó Balta, Kovácsolt Fejsze, Kőbalta) vagy láncfűrész kell hozzá.`,
        'Rönköt, faágat, néha gyantát és ritkán tölgyrönköt kapsz. A Barkács → Fafeldolgozás alatt deszka, gerenda, tűzifa és bútor lesz belőlük.',
        'Erdőben és parkban több kidőlt fát találsz.']);
    if (typeof map === 'undefined' || !map || typeof L === 'undefined') return;
    const alive = new Set();
    treeSpotsList.forEach(t => {
        alive.add(t.id);
        if (!treeMarkers.has(t.id)) {
            const m = L.marker([t.lat, t.lng], { icon: treeIcon(), zIndexOffset: 390 }).addTo(map);
            m.on('click', () => tapTree(t.id));
            treeMarkers.set(t.id, m);
        }
    });
    treeMarkers.forEach((m, id) => { if (!alive.has(id)) { map.removeLayer(m); treeMarkers.delete(id); } });
});
function treeHasTool() {
    const inv = (player && player.inventory) || [], eq = (player && player.equipment) || {};
    const base = (k) => { const it = k && itemDatabase[k]; return it && it.plusOf ? it.plusOf : k; };
    return SurvivalTrees.T.TOOLS.some(t => inv.some(s => base(s.key) === t) || Object.values(eq).some(k => base(k) === t));
}
function tapTree(id) {
    const t = treeSpotsList.find(x => x.id === id);
    if (!t || treeChopping) return;
    const R = SurvivalTrees.T.RANGE;
    const dist = typeof playerMarker !== 'undefined' && playerMarker ? Math.round(SurvivalBuildings.haversine(playerMarker.getLatLng().lat, playerMarker.getLatLng().lng, t.lat, t.lng)) : null;
    if (dist !== null && dist > R + 10) { if (typeof showToast === 'function') showToast(`Kidőlt fa: menj ${R} m-en belülre (most ${dist} m)`); return; }
    if (!treeHasTool()) { if (typeof showToast === 'function') showToast('Fejsze vagy láncfűrész kell a favágáshoz (Tűzoltó Balta, Kovácsolt Fejsze, Kőbalta).'); return; }
    const sec = SurvivalTrees.T.CHOP_SECONDS;
    treeChopping = id;
    if (typeof showToast === 'function') showToast(`Vágod a fát… (${sec} mp)`);
    if (typeof playSfx === 'function') try { playSfx('chop'); } catch (e) { }
    setTimeout(() => { socket.emit('log_chop', { id }); }, sec * 1000);
    setTimeout(() => { if (treeChopping === id) treeChopping = null; }, sec * 1000 + 8000);
}
socket.on('log_result', (d) => {
    if (!d) return;
    treeChopping = null;
    const pl = d.payload || d, id = d.gone || (d.success && pl.id);
    if (id) { const m = treeMarkers.get(id); if (m && map) { map.removeLayer(m); treeMarkers.delete(id); } treeSpotsList = treeSpotsList.filter(t => t.id !== id); }
    if (d.message) { logMessage(d.message); if (typeof showToast === 'function') showToast(d.message); }
});
