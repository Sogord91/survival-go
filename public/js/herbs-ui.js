// herbs-ui.js – GYŰJTÉS a kliensen (v0.1.93): növényfoltok a térképen, koppintásra szedés.
let herbSpotsList = [];
const herbMarkers = new Map();
function herbTick() {
    if (typeof socket === 'undefined' || !socket || !player || player.dead || (player.level || 1) < 2) return;
    socket.emit('herbs_near');
}
setTimeout(() => { herbTick(); setInterval(herbTick, 45000); }, 8000);
function herbIcon(kind) {
    return L.divIcon({ className: 'custom-icon', html: `<div class="sg-herb-mk k-${kind}"><img src="/images/items/new/herb_patch.webp" alt=""></div>`, iconSize: [38, 38], iconAnchor: [19, 19] });
}
socket.on('herbs_data', (d) => {
    herbSpotsList = (d && d.herbs) || [];
    if (herbSpotsList.length && typeof huntHint === 'function') huntHint('herbs', 'GYŰJTÉS', [
        'Virágos növényfoltok jelentek meg a közeledben a térképen!',
        'Menj oda 30 méteren belülre, és koppints rá: kamillát, csalánt, mentát, néha csendfüvet szedhetsz.',
        'A friss növény 2 nap alatt elszárad. Szárítsd meg (Barkács → Füvek és szerek), és főzz belőle teát.',
        'Metszőollóval minden foltból eggyel több növényt kapsz.']);
    if (typeof map === 'undefined' || !map || typeof L === 'undefined') return;
    const alive = new Set();
    herbSpotsList.forEach(h => {
        alive.add(h.id);
        if (!herbMarkers.has(h.id)) {
            const m = L.marker([h.lat, h.lng], { icon: herbIcon(h.kind), zIndexOffset: 400 }).addTo(map);
            m.on('click', () => tapHerb(h.id));
            herbMarkers.set(h.id, m);
        }
    });
    herbMarkers.forEach((m, id) => { if (!alive.has(id)) { map.removeLayer(m); herbMarkers.delete(id); } });
});
function tapHerb(id) {
    const h = herbSpotsList.find(x => x.id === id);
    if (!h) return;
    const R = (window.SurvivalHerbs && SurvivalHerbs.RANGE) || 30;
    const dist = typeof playerMarker !== 'undefined' && playerMarker ? Math.round(SurvivalBuildings.haversine(playerMarker.getLatLng().lat, playerMarker.getLatLng().lng, h.lat, h.lng)) : null;
    if (dist !== null && dist > R + 10) { if (typeof showToast === 'function') showToast(`Növényfolt: menj ${R} m-en belülre (most ${dist} m)`); return; }
    socket.emit('herb_gather', { id });
}
socket.on('herb_result', (d) => {
    if (!d) return;
    const pl = d.payload || d, id = d.gone || (d.success && pl.id);
    if (id) { const m = herbMarkers.get(id); if (m && map) { map.removeLayer(m); herbMarkers.delete(id); } herbSpotsList = herbSpotsList.filter(h => h.id !== id); }
    if (d.message) { logMessage(d.message); if (typeof showToast === 'function') showToast(d.message); }
});
