// TÉRKÉPSZÉLI JELEK (v0.1.221): a térkép szélén kis „blipek” mutatják a legközelebbi kereskedő, bank, kórház
// és a saját menedéked irányát és távolságát. Ha a hely a képernyőn van, a jel eltűnik (ott a jelölője).
// Rákoppintva a térkép odaugrik (a célkereszt gombbal jössz vissza). A „📡 JELEK” gombbal ki-be kapcsolható.
// Kell hozzá a Zóna-lokátor a kiegészítők között (a kereskedőknél kapható).
(function () {
    if (typeof socket === 'undefined' || !socket) return;
    const KINDS = {
        trader: { ic: '💰', name: 'Kereskedő' },
        bank: { ic: '🏦', name: 'Bank' },
        hospital: { ic: '✚', name: 'Kórház' },
        home: { ic: '🏠', name: 'Menedéked' }
    };
    const KEY = 'sg_blips';
    let on = true; try { on = localStorage.getItem(KEY) !== 'off'; } catch (e) { /* */ }
    let list = [], askedAt = 0, askedPos = null;
    const els = {};

    const here = () => (typeof playerMarker !== 'undefined' && playerMarker ? playerMarker.getLatLng() : null);
    const dist = (a, b) => (window.SurvivalBuildings ? SurvivalBuildings.haversine(a.lat, a.lng, b.lat, b.lng) : 0);
    const km = (m) => m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0).replace('.', ',')} km`;
    const dirName = (a, b) => {
        const y = b.lat - a.lat, x = (b.lng - a.lng) * Math.cos(a.lat * Math.PI / 180);
        const ang = (Math.atan2(x, y) * 180 / Math.PI + 360) % 360;
        return ['északra', 'északkeletre', 'keletre', 'délkeletre', 'délre', 'délnyugatra', 'nyugatra', 'északnyugatra'][Math.round(ang / 45) % 8];
    };

    function tgl() {
        let b = document.getElementById('blip-toggle');
        if (!b) {
            b = document.createElement('button');
            b.id = 'blip-toggle'; b.className = 'sg-blip-tg';
            b.onclick = () => {
                if (!allowed().length) { if (typeof showToast === 'function') showToast('A jelekhez Zóna-lokátor kell a kiegészítők közé. A kereskedőknél kapható.'); return; }
                on = !on; try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch (e) { /* */ } render(); if (on) ask(true); };
            (document.getElementById('map-ui') || document.body).appendChild(b);
        }
        const can = allowed().length > 0;
        b.textContent = !can ? '◉ JELEK ?' : on ? '◉ JELEK' : '◉ JELEK KI';
        b.classList.toggle('off', !on || !can);
    }

    const belt = () => (typeof player !== 'undefined' && player && Array.isArray(player.belt) ? player.belt.map(x => x && x.key) : []);
    function allowed() { return belt().includes('zone_locator') ? ['trader', 'bank', 'hospital', 'home'] : []; }
    function targets() {
        const ok = allowed();
        const out = list.filter(t => ok.includes(t.kind));
        const sh = typeof player !== 'undefined' && player && player.shelter;
        if (ok.includes('home') && sh && typeof sh.lat === 'number' && typeof sh.lng === 'number') out.push({ kind: 'home', id: 'home', lat: sh.lat, lng: sh.lng, name: '' });
        return out;
    }

    function ask(force) {
        const p = here(); if (!p || !on) return;
        if (!force && askedPos && dist(askedPos, p) < 250 && Date.now() - askedAt < 120000) return;
        askedAt = Date.now(); askedPos = { lat: p.lat, lng: p.lng };
        socket.emit('blips_get', { lat: p.lat, lng: p.lng });
    }
    socket.on('blips', (d) => { list = (d && Array.isArray(d.list)) ? d.list : []; render(); });

    function el(t) {
        let b = els[t.kind];
        if (!b) {
            b = document.createElement('button');
            b.className = 'sg-blip';
            (document.getElementById('map-ui') || document.body).appendChild(b);
            els[t.kind] = b;
        }
        return b;
    }

    function render() {
        tgl();
        const ts = on && typeof map !== 'undefined' && map ? targets() : [];
        const seen = new Set();
        const p = here();
        if (ts.length && p) {
            const size = map.getSize();
            // a képernyő „szabad” sávja: fent a fejléc, lent a sávok és a gombok alatt nem rajzolunk
            const top = 165, bottom = size.y - 320, left = 8, right = size.x - 70; // fent a fejléc, lent a napló, jobb oldalt a gombsor
            const cx = size.x / 2, cy = (top + bottom) / 2;
            ts.forEach(t => {
                const pt = map.latLngToContainerPoint([t.lat, t.lng]);
                const b = el(t); seen.add(t.kind);
                if (pt.x > left + 20 && pt.x < right - 20 && pt.y > top && pt.y < bottom) { b.classList.add('hidden'); return; } // látszik a térképen
                // a középpontból a cél felé húzott egyenes metszése a téglalap szélével
                const dx = pt.x - cx, dy = pt.y - cy;
                const sx = dx ? ((dx > 0 ? right - 46 : left + 46) - cx) / dx : Infinity;
                const sy = dy ? ((dy > 0 ? bottom - 14 : top + 14) - cy) / dy : Infinity;
                const k = Math.min(Math.abs(sx), Math.abs(sy));
                const x = cx + dx * k, y = cy + dy * k;
                const m = dist(p, t), K = KINDS[t.kind];
                const r = Math.atan2(dy, dx), P = (a, d) => `${(5 + d * Math.cos(r + a)).toFixed(2)} ${(5 + d * Math.sin(r + a)).toFixed(2)}`;
                b.innerHTML = `<svg class="ar" viewBox="0 0 10 10"><path d="M${P(0, 4.8)}L${P(2.45, 4.6)}L${P(Math.PI, 1.6)}L${P(-2.45, 4.6)}z" fill="#e0a238"/></svg><span>${K.ic}</span><b>${km(m)}</b>`; // a nyíl csúcsai kiszámolva (CSS-forgatás nélkül)
                b.style.left = `${Math.round(x)}px`; b.style.top = `${Math.round(y)}px`;
                b.className = `sg-blip k-${t.kind}`;
                b.onclick = () => {
                    const nm = t.name ? ` (${t.name})` : '';
                    if (typeof showToast === 'function') showToast(`${K.ic} Legközelebbi ${K.name.toLowerCase()}${nm}: ${km(m)} ${dirName(p, t)}. A célkereszttel jössz vissza.`);
                    map.flyTo([t.lat, t.lng], Math.max(map.getZoom(), 16), { duration: 0.8 });
                };
            });
        }
        Object.keys(els).forEach(k => { if (!seen.has(k)) els[k].classList.add('hidden'); });
    }

    function hook() {
        if (typeof map === 'undefined' || !map || map._sgBlips) return;
        map._sgBlips = true;
        map.on('move zoom resize', render);
    }
    setInterval(() => { hook(); ask(false); render(); }, 3000);
})();
