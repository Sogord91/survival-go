// view25d.js
// 2,5D TÉRKÉP (próba, csak a stábnak): az épületek a valódi körvonalukból, térbeli tömbként rajzolódnak a térképre
// (ferdén felülről, perspektíva nélkül, ahogy a Csendzónában), romos kinézettel: beszakadt tető szarufákkal, repedések,
// betört vagy bedeszkázott ablakok, korom, moha, törmelék. Minden épületfajta saját rajzot kap (templom toronnyal,
// bolt előtetővel, benzinkút tetővel és kutakkal, panelház erkélyekkel, gyár kéménnyel, pajta deszkákkal stb.).
// A romos részletek épületenként állandók (az épület helyéből számolva). A játékost a Csendzóna lépkedő alakja mutatja.
// A kamera csak kézzel forog: két ujjal tekerve (asztali gépen Q / E). Magától nem fordul el.
// Bekapcsolás: Menü → „2,5D térkép (próba)”. Egyelőre csak a stábnak (window.SG_25D_PUBLIC = true esetén mindenkinek).
(function () {
    const TILES = '/tiles/hungary.pmtiles', Z = 15;
    const VIEW_M = 400;       // nappal a játékos 400 méteres körzetében lévő házak látszanak (ennyire tölti be a játék az épületeket: 3×3 kb. 200 m-es cella)
    const MIN_ZOOM = 16;      // ennél kisebb nagyításon nincs térbeli rajz
    const EX = 1.6;           // a magasságok nagyítása a 16–17-es nagyításon, hogy ott is látsszanak (közelebb a valódi arány)
    const VK = 0.74;          // a talaj lapítása (ferdén felülről nézve, perspektíva nélkül, mint a Csendzónában)
    const PAD = 0.25;         // a rajzvászon ennyivel nagyobb a képernyőnél (húzáskor ne legyen üres a széle)
    let on = false, layer = null, cv = null, g = null, fig = null, fg = null, pm = null, raf = 0, figRaf = 0;
    const tiles = new Map();  // 'x/y' -> { ok, b: [ { R: [[lat,lng],..], c: [lat,lng], A, h } ] }
    let test = null;          // próbához: kézzel megadott épületek

    const allowed = () => !!(window.SG_25D_PUBLIC || (typeof player !== 'undefined' && player && player.staffRole));
    const wanted = () => { try { return localStorage.getItem('sg_25d') === 'on'; } catch (e) { return false; } };
    const hash = (x, y) => { let h = (Math.round(x) * 73856093) ^ (Math.round(y) * 19349663); h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; };
    const rnd = (n, k) => { let h = Math.imul(n ^ Math.imul(k + 1, 0x9e3779b1), 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    const dim = (h, k) => '#' + [1, 3, 5].map(i => Math.max(0, Math.min(255, Math.round(parseInt(h.slice(i, i + 2), 16) * k))).toString(16).padStart(2, '0')).join('');
    const rad = d => d * Math.PI / 180, norm = a => Math.atan2(Math.sin(a), Math.cos(a));
    const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const bil = (q, u, v) => lerp(lerp(q[0], q[1], u), lerp(q[3], q[2], u), v); // négyszög belső pontja (u: az eresz mentén, v: felfelé)

    // ===== ÉPÜLETFAJTÁK =====
    function kindOf(t, A) {
        t = t || '';
        if (/Templom|Kolostor|Kápolna/.test(t)) return 'church';
        if (/Benzinkút/.test(t)) return 'gas';
        if (/Garázs|Autószerviz|Autóbontó/.test(t)) return 'garage';
        if (/Kórház|Rendelő|Orvos/.test(t)) return 'hospital';
        if (/Kocsma|Pub|Söröző/.test(t)) return 'pub';
        if (/Ipari|raktár|Malom|Géptelep|Vasútállomás|Alállomás|Téesz|Katonai|Bunker|Gyár|Üzem/.test(t)) return 'factory';
        if (/Iskola|Városháza|Rendőrség|Tűzoltóság|Múzeum|Könyvtár|Bíróság|Mozi|Szálloda|Motel|Irodaház|Kastély|Posta|Sportcsarnok|Óvoda|Művelődési/.test(t)) return 'civic';
        if (/Panelház|Társasház/.test(t)) return 'panel';
        if (/Pajta|Ól|Állatfarm|Csónakház|Istálló/.test(t)) return 'barn';
        if (/Fészer|Kamra|Üvegház|Lakókocsi/.test(t)) return 'shed';
        if (/bolt|Bolt|Trafik|Áruház|Diszkont|Drogéria|Gyógyszertár|Étterem|Kávézó|Bank|Piac|Barkács|Pláza|Partnerhely|Élelmiszer/.test(t)) return 'shop';
        if (t) return A > 650 ? 'block' : 'house';
        return A < 14 ? 'shed' : A > 900 ? 'factory' : A > 380 ? 'block' : 'house';
    }
    // magasság (m), fal- és tetőszínek; gable: nyeregtető, ha négyszög
    const SPEC = {
        house: { h: (b) => b.A < 45 ? 2.9 : 4, gable: true, wall: [['#a39474', '#7d7158'], ['#8f8a78', '#6d695b'], ['#a07f5c', '#7a6146'], ['#8a8f7c', '#686c5d'], ['#9b8f86', '#756c65']], roof: [['#7c4632', '#5f3425'], ['#6b4a35', '#4f3627'], ['#8a5638', '#69412b'], ['#5d574e', '#46413a'], ['#6d5b46', '#524434']] },
        shed: { h: () => 2.5, gable: false, wall: [['#7d7a72', '#5f5c55']], roof: [['#7a4e33', '#5c3a26']] },
        barn: { h: () => 5, gable: true, wall: [['#7a5a3c', '#5c432c'], ['#6e4f35', '#523a27']], roof: [['#6e3328', '#52251d'], ['#5f5a52', '#47433d']] },
        garage: { h: () => 3, gable: false, wall: [['#9a978e', '#75736c']], roof: [['#55524b', '#423f3a']] },
        shop: { h: () => 4.2, gable: false, wall: [['#b3a68a', '#8a7f69'], ['#a8a49a', '#827f77']], roof: [['#5a5852', '#45433e']] },
        pub: { h: () => 4, gable: true, wall: [['#a88d68', '#806b4f']], roof: [['#7c4632', '#5f3425']] },
        gas: { h: () => 3.6, gable: false, wall: [['#b8b6ae', '#8e8c85']], roof: [['#5a5852', '#45433e']] },
        panel: { h: (b) => b.A > 900 ? 22 : 14, gable: false, wall: [['#a6a59d', '#7e7d77'], ['#b0a898', '#878174']], roof: [['#5d5c57', '#474643']] },
        factory: { h: () => 8, gable: false, wall: [['#8c6a55', '#6a5040'], ['#8f8d85', '#6d6b65']], roof: [['#5b5953', '#45433f']] },
        civic: { h: () => 8, gable: false, wall: [['#c2b8a0', '#968d7a'], ['#b9ae95', '#8f8673']], roof: [['#5e4f44', '#483c34']] },
        hospital: { h: () => 10, gable: false, wall: [['#cfcbc0', '#a19d94']], roof: [['#6a6862', '#52504b']] },
        church: { h: () => 9, gable: true, wall: [['#d0c6ae', '#a29a87']], roof: [['#5a4a3f', '#443830']] },
        block: { h: () => 7, gable: false, wall: [['#9e9789', '#78736a']], roof: [['#5b5a55', '#464541']] }
    };

    // ===== CSEMPÉK (a szerver saját térképéből, ugyanaz, mint a Csendzónában) =====
    const tileLL = (tx, ty, x, y, ext) => { const n = 2 ** Z, X = (tx + x / ext) / n, Y = (ty + y / ext) / n; return [Math.atan(Math.sinh(Math.PI * (1 - 2 * Y))) * 180 / Math.PI, X * 360 - 180]; };
    function loadScript() {
        return new Promise((ok, no) => { if (window.CZ) return ok(); const s = document.createElement('script'); s.src = 'js/czpm.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
    }
    async function loadTile(tx, ty, k) {
        try {
            await loadScript(); pm = pm || new CZ.PMTiles(TILES);
            const r = await pm.getZxy(Z, tx, ty), t = { ok: 1, b: [] };
            if (r) {
                const vt = new CZ.VectorTile(new CZ.Pbf(new Uint8Array(r.data))), L0 = vt.layers.buildings;
                if (L0) for (let i = 0; i < L0.length; i++) {
                    const f = L0.feature(i); if (f.type !== 3) continue;
                    const G = f.loadGeometry(), ring = G[0]; if (!ring || ring.length < 4) continue;
                    const R = ring.map(p => tileLL(tx, ty, p.x, p.y, L0.extent));
                    const b = mk(R, f.properties || {}); if (b && b.A >= 6) t.b.push(b);
                }
            }
            tiles.set(k, t); redraw();
        } catch (e) { console.warn('2,5D csempe hiba', e); setTimeout(() => tiles.delete(k), 5000); }
    }
    // épület: körvonal (lat,lng), közép, alapterület (m²), állandó véletlenszám
    function mk(R, props) {
        const la0 = R[0][0], cx = Math.cos(la0 * Math.PI / 180) * 111320, cy = 110540;
        let A = 0, x = 0, y = 0;
        for (let i = 0, j = R.length - 1; i < R.length; j = i++) { const ax = R[j][1] * cx, ay = R[j][0] * cy, bx = R[i][1] * cx, by = R[i][0] * cy, c = ax * by - bx * ay; A += c; x += (ax + bx) * c; y += (ay + by) * c; }
        if (Math.abs(A) < 1e-6) return null;
        const c = [y / (3 * A) / cy, x / (3 * A) / cx];
        return { R, c, A: Math.abs(A / 2), h: hash(c[0] * 1e5, c[1] * 1e5), lv: Number(props.height) || 0 };
    }
    function need() {
        const bd = map.getBounds().pad(0.15), n = 2 ** Z;
        const tx = lng => Math.floor((lng + 180) / 360 * n), ty = lat => { const s = Math.sin(lat * Math.PI / 180); return Math.floor((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n); };
        for (let a = tx(bd.getWest()); a <= tx(bd.getEast()); a++) for (let b = ty(bd.getNorth()); b <= ty(bd.getSouth()); b++) {
            const k = a + '/' + b; if (!tiles.has(k)) { tiles.set(k, { ok: 0, b: [] }); loadTile(a, b, k); }
        }
    }

    // a játék épületei (fajta, kifosztott-e): az épület körvonalán belüli vagy legközelebbi (15 m) játékbeli pont
    let gridV = -1, grid = new Map();
    function gameGrid() {
        const list = typeof markerById !== 'undefined' ? [...markerById.values()] : (typeof savedBuildings !== 'undefined' ? savedBuildings : []);
        const v = list.length + ':' + list.reduce((s, o) => s + (o.state === 'locked' ? 1 : 0), 0);
        if (v === gridV) return; gridV = v; grid = new Map();
        list.forEach(o => { if (typeof o.lat !== 'number') return; const k = Math.round(o.lat * 2000) + ':' + Math.round(o.lng * 2000); (grid.get(k) || grid.set(k, []).get(k)).push(o); });
        tiles.forEach(t => t.b.forEach(b => { b.g = undefined; }));
        if (test) test.forEach(b => { b.g = undefined; });
    }
    function pip(R, la, ln) { let c = false; for (let i = 0, j = R.length - 1; i < R.length; j = i++) { const a = R[i], b = R[j]; if ((a[0] > la) !== (b[0] > la) && ln < (b[1] - a[1]) * (la - a[0]) / (b[0] - a[0]) + a[1]) c = !c; } return c; }
    function gameOf(b) {
        if (b.g !== undefined) return b.g;
        const k0 = Math.round(b.c[0] * 2000), k1 = Math.round(b.c[1] * 2000); let best = null, bd = 15;
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) (grid.get((k0 + i) + ':' + (k1 + j)) || []).forEach(o => {
            if (pip(b.R, o.lat, o.lng)) { best = o; bd = -1; return; }
            const d = Math.hypot((o.lat - b.c[0]) * 110540, (o.lng - b.c[1]) * 111320 * Math.cos(o.lat * Math.PI / 180)); if (d < bd) { bd = d; best = o; }
        });
        return (b.g = best);
    }

    // ===== RAJZOLÁS =====
    const fillP = (p, c) => { g.beginPath(); p.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); g.fillStyle = c; g.fill(); };
    const line = (pts, c, w) => { g.beginPath(); pts.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.strokeStyle = c; g.lineWidth = w; g.stroke(); };
    const INK = 'rgba(12,10,7,.78)';

    // egy ablak a fal (a–c alul, A–D felül) u..u+w szakaszán, y0..y1 magasságban
    function win(q, u, w, y0, y1, n, k, sc) {
        const P = [bil(q, u, y0), bil(q, u + w, y0), bil(q, u + w, y1), bil(q, u, y1)], s = rnd(n, k);
        if (s < 0.3) { // betört: sötét lyuk, egy megmaradt üvegszilánk
            fillP(P, '#0c0d0b'); fillP([P[3], lerp(P[3], P[2], 0.45), lerp(P[3], P[0], 0.5)], 'rgba(150,170,170,.35)');
        } else if (s < 0.5) { // bedeszkázva
            fillP(P, '#2a241c'); g.lineCap = 'butt';
            line([lerp(P[0], P[3], 0.1), lerp(P[1], P[2], 0.85)], '#8a6a44', Math.max(1, 0.55 * sc)); line([lerp(P[0], P[3], 0.8), lerp(P[1], P[2], 0.25)], '#7a5d3b', Math.max(1, 0.55 * sc));
        } else if (s < 0.53) { fillP(P, '#d39a46'); // ritkán gyertyafény
        } else { fillP(P, '#1b2122'); if (sc > 3) line([lerp(P[3], P[2], 0.2), lerp(P[0], P[1], 0.5)], 'rgba(200,215,215,.18)', 0.8); }
    }
    // repedés a falon
    function crack(q, n, sc) { let p = bil(q, 0.2 + rnd(n, 41) * 0.6, 1), pts = [p]; for (let i = 1; i <= 4; i++) pts.push(bil(q, 0.2 + rnd(n, 41) * 0.6 + (rnd(n, 50 + i) - 0.5) * 0.12, 1 - i * 0.17)); line(pts, 'rgba(25,20,15,.7)', Math.max(0.6, 0.3 * sc)); }
    // moha / korom a fal alján, tetején
    function stains(q, n, burnt, moss, sc) {
        if (burnt) fillP([q[3], q[2], bil(q, 1, 0.45), bil(q, 0.6, 0.62), bil(q, 0.25, 0.4), bil(q, 0, 0.55)], 'rgba(18,14,10,.55)');
        if (moss) for (let i = 0; i < 4; i++) { const p = bil(q, rnd(n, 60 + i), 0.05 + rnd(n, 70 + i) * 0.15); g.fillStyle = 'rgba(70,88,40,.55)'; g.beginPath(); g.ellipse(p[0], p[1] - 0.4 * sc, (0.8 + rnd(n, 80 + i)) * sc, 0.5 * sc, 0, 0, 7); g.fill(); }
    }
    // beszakadt tető szarufákkal (q: tetősík négy sarka, eresz a 0–1 oldalon)
    function hole(q, n, sc) {
        const u = 0.3 + rnd(n, 90) * 0.35, v = 0.25 + rnd(n, 91) * 0.3, w = 0.22 + rnd(n, 92) * 0.18, h = 0.3 + rnd(n, 93) * 0.25;
        const pts = []; for (let i = 0; i < 9; i++) { const a = i / 9 * 6.2832, r = 0.75 + rnd(n, 100 + i) * 0.4; pts.push(bil(q, u + Math.cos(a) * w / 2 * r + w / 2, v + Math.sin(a) * h / 2 * r + h / 2)); }
        fillP(pts, '#15110d');
        for (let i = 1; i <= 3; i++) line([bil(q, u + w * i / 4, v - 0.03), bil(q, u + w * i / 4 + 0.02, v + h + 0.04)], '#6a4a2c', Math.max(0.8, 0.45 * sc));
        line([bil(q, u - 0.02, v + h * 0.55), bil(q, u + w + 0.02, v + h * 0.5)], '#5a3e25', Math.max(0.7, 0.35 * sc));
    }
    // hiányzó cserepek
    function tilesGone(q, n, sc) { for (let i = 0; i < 6; i++) { if (rnd(n, 120 + i) < 0.4) continue; const u = rnd(n, 130 + i) * 0.85, v = rnd(n, 140 + i) * 0.8, P = [bil(q, u, v), bil(q, u + 0.06, v), bil(q, u + 0.06, v + 0.1), bil(q, u, v + 0.1)]; fillP(P, 'rgba(20,16,12,.55)'); } }
    // törmelék a ház előtt
    function rubble(P, front, n, sc) {
        for (let k = 0; k < 7; k++) { const i = front[Math.floor(rnd(n, 150 + k) * front.length)]; if (i == null) return; const p = lerp(P[i - 1], P[i], rnd(n, 160 + k)), x = p[0] + (rnd(n, 170 + k) - 0.5) * 3 * sc, y = p[1] + (0.6 + rnd(n, 180 + k) * 2.2) * sc, r = (0.35 + rnd(n, 190 + k) * 0.6) * sc;
            fillP([[x - r, y], [x - r * 0.3, y - r * 0.9], [x + r, y - r * 0.4], [x + r * 0.6, y + r * 0.3]], k % 3 ? '#6b665c' : '#7a5a40'); }
    }

    // konvex burok (a koppintás vizsgálatához: a ház teljes látható alakja)
    function hull(pts) {
        const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
        for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
        for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
        return lo.slice(0, -1).concat(up.slice(0, -1));
    }
    const inPoly = (R, x, y) => { let c = false; for (let i = 0, j = R.length - 1; i < R.length; j = i++) { const a = R[i], b = R[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
    function building(b, P, sc) {
        const o = gameOf(b), K = kindOf(o && o.type, b.A), S = SPEC[K], n = b.h, done = o && o.state === 'locked';
        const burnt = rnd(n, 1) < 0.12, moss = rnd(n, 2) < 0.4, holeOn = rnd(n, 3) < 0.38, k = (done ? 0.68 : 1) * (burnt ? 0.62 : 1);
        const W = S.wall[n % S.wall.length].map(c => dim(c, k)), RF = burnt ? ['#2b2622', '#221e1b'] : S.roof[(n >>> 5) % S.roof.length].map(c => dim(c, k));
        const hm = b.lv ? Math.min(40, b.lv) : S.h(b), up = sc, H = hm * up, U = P.map(p => [p[0], p[1] - H]), det = sc > 1.5;
        let ar = 0; for (let i = 1; i < P.length; i++) ar += P[i - 1][0] * P[i][1] - P[i][0] * P[i - 1][1]; const sg = ar > 0 ? 1 : -1;
        const len = (i) => Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]) / sc; // méterben (a képen)
        fillP(P.map(p => [p[0] + 0.42 * H, p[1] + 0.22 * H]), 'rgba(0,0,0,.26)'); // árnyék
        const front = []; for (let i = 1; i < P.length; i++) if ((P[i][0] - P[i - 1][0]) * sg < 0) front.push(i);
        // nyeregtető, ha négyszög
        let slopes = null, Rg = null, quad = false, s0 = 0;
        if (S.gable && P.length === 5 && b.A < 700) {
            const l = i => Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]); s0 = l(0) < l(1) ? 0 : 1;
            quad = Math.abs(l(0) - l(2)) < 3 * sc && Math.abs(l(1) - l(3)) < 3 * sc;
            if (quad) { const rh = H + (K === 'church' ? 3.4 : K === 'barn' ? 2.4 : b.A < 45 ? 1.1 : 1.8) * up, m = i => { const a = P[i], c = P[(i + 1) % 4]; return [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2 - rh]; };
                Rg = { [s0]: m(s0), [s0 + 2]: m(s0 + 2) }; const w = i => i % 4;
                slopes = [[U[s0 + 1], U[w(s0 + 2)], Rg[s0 + 2], Rg[s0]], [U[w(s0 + 3)], U[s0], Rg[s0], Rg[s0 + 2]]].sort((x, y) => x[0][1] + x[1][1] - y[0][1] - y[1][1]); }
        }
        const roof = () => {
            if (slopes) slopes.forEach((q, i) => {
                fillP(q, i ? RF[0] : RF[1]);
                if (det) { g.strokeStyle = dim(RF[1], 0.82); g.lineWidth = 0.7; g.beginPath(); for (const t of [0.2, 0.4, 0.6, 0.8]) { const x = lerp(q[0], q[3], t), y = lerp(q[1], q[2], t); g.moveTo(x[0], x[1]); g.lineTo(y[0], y[1]); } g.stroke(); tilesGone(q, n + i * 7, sc); }
                if (i === 1 && holeOn) hole(q, n, sc);
                if (i === 1 && moss) { const p = bil(q, rnd(n, 200), 0.15); g.fillStyle = 'rgba(70,88,40,.45)'; g.beginPath(); g.ellipse(p[0], p[1], 2 * sc, 0.9 * sc, 0, 0, 7); g.fill(); }
            });
            else {
                fillP(U, RF[0]); const c = U.slice(1).reduce((a, p) => [a[0] + p[0] / (U.length - 1), a[1] + p[1] / (U.length - 1)], [0, 0]);
                fillP(U.map(p => lerp(p, c, 0.1)), RF[1]);
                if (K === 'factory' && det) saw(U, c);
                if (K === 'hospital') redCross(c, sc, burnt);
                if (holeOn && K !== 'gas' && K !== 'hospital') { const r = Math.min(4.5, Math.sqrt(b.A) * 0.18) * sc, pts = []; for (let i = 0; i < 9; i++) { const a = i / 9 * 6.2832, q = r * (0.7 + rnd(n, 210 + i) * 0.5); pts.push([c[0] + (rnd(n, 300) - 0.5) * r + Math.cos(a) * q, c[1] + Math.sin(a) * q * 0.6]); }
                    fillP(pts, '#15110d'); for (let i = -1; i <= 1; i++) line([[c[0] + i * r * 0.4 - r * 0.2, c[1] - r * 0.6], [c[0] + i * r * 0.4 + r * 0.2, c[1] + r * 0.6]], '#5a4a3a', Math.max(0.8, 0.4 * sc)); }
                g.strokeStyle = INK; g.lineWidth = Math.max(0.6, 0.35 * sc); g.beginPath(); U.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.stroke();
            }
        };
        if (slopes) roof();
        let door = false;
        for (const i of front) {
            const a = P[i - 1], c = P[i], A = U[i - 1], D = U[i], lit = (c[1] - a[1]) * sg > 0, q = [a, c, D, A], wl = len(i);
            fillP(q, lit ? W[1] : W[0]);
            if (Rg && Rg[i - 1]) { fillP([A, D, Rg[i - 1]], lit ? W[1] : W[0]); line([A, Rg[i - 1], D], INK, Math.max(0.5, 0.3 * sc)); }
            if (K === 'barn' || K === 'shed') { const m = Math.floor(wl / 0.9); g.strokeStyle = 'rgba(30,22,14,.45)'; g.lineWidth = 0.6; g.beginPath(); for (let j = 1; j < m; j++) { const x = lerp(a, c, j / m), y = lerp(A, D, j / m); g.moveTo(x[0], x[1]); g.lineTo(y[0], y[1]); } g.stroke(); }
            if (K === 'factory' && det) { g.strokeStyle = 'rgba(40,25,18,.25)'; g.lineWidth = 0.5; g.beginPath(); for (let j = 1; j < 8; j++) { const x = lerp(a, A, j / 8), y = lerp(c, D, j / 8); g.moveTo(x[0], x[1]); g.lineTo(y[0], y[1]); } g.stroke(); }
            fillP([a, c, lerp(c, D, 0.12), lerp(a, A, 0.12)], 'rgba(0,0,0,.25)'); // lábazat
            if (det && wl > 1.6) {
                const floors = K === 'panel' ? Math.round(hm / 2.8) : K === 'civic' || K === 'hospital' ? 2 : K === 'factory' ? 1 : 1;
                if (K === 'garage' && !door && wl > 3) { door = true; const u = 0.5 - 1.4 / wl, w = 2.8 / wl, G = [bil(q, u, 0), bil(q, u + w, 0), bil(q, u + w, 0.78), bil(q, u, 0.78)]; fillP(G, '#6f6c64'); g.strokeStyle = 'rgba(20,18,14,.55)'; g.lineWidth = 0.6; g.beginPath(); for (let j = 1; j < 7; j++) { const x = lerp(G[0], G[3], j / 7), y = lerp(G[1], G[2], j / 7); g.moveTo(x[0], x[1]); g.lineTo(y[0], y[1]); } g.stroke(); fillP([G[0], G[1], lerp(G[1], G[2], 0.28), lerp(G[0], G[3], 0.33)], '#0e0e0c'); }
                else if (K === 'barn' && !door && wl > 4) { door = true; const u = 0.5 - 1.5 / wl, w = 3 / wl, G = [bil(q, u, 0), bil(q, u + w, 0), bil(q, u + w, 0.7), bil(q, u, 0.7)]; fillP(G, '#4a3423'); line([G[0], G[2]], '#2a1d12', 0.8); line([G[1], G[3]], '#2a1d12', 0.8); }
                else if (K === 'shop' && !door && wl > 4) { door = true; const u = 0.12, w = 0.76; win(q, u, w * 0.62, 0.08, 0.7, n, 400 + i, sc); win(q, u + w * 0.68, w * 0.18, 0.02, 0.7, n, 410, sc); awning(q, u - 0.04, u + w + 0.04, n, sc); }
                else if (K === 'gas' && !door && wl > 3) { door = true; win(q, 0.15, 0.5, 0.1, 0.72, n, 420, sc); win(q, 0.72, 0.15, 0.02, 0.72, n, 421, sc); }
                else {
                    const m = Math.floor(wl / (K === 'panel' ? 2.6 : K === 'church' ? 4.2 : 3.4)), ww = (K === 'church' ? 1.1 : 1.25) / wl;
                    for (let f = 0; f < floors; f++) for (let j = 0; j < m; j++) {
                        const u = (j + 0.5) / m;
                        if (f === 0 && !door && K !== 'panel' && b.A >= 45 && j === (m >> 1)) { door = true; const P2 = [bil(q, u - ww / 2, 0), bil(q, u + ww / 2, 0), bil(q, u + ww / 2, 0.62 / floors), bil(q, u - ww / 2, 0.62 / floors)]; fillP(P2, rnd(n, 500) < 0.5 ? '#0e0b08' : '#3a2618'); continue; }
                        const y0 = (f + (K === 'church' ? 0.2 : 0.36)) / floors, y1 = (f + (K === 'church' ? 0.78 : 0.8)) / floors;
                        win(q, u - ww / 2, ww, y0, y1, n, 600 + i * 97 + f * 13 + j, sc);
                        if (K === 'panel' && f > 0 && (j + f) % 2 === 0) fillP([bil(q, u - ww * 0.9, y0 - 0.1 / floors), bil(q, u + ww * 0.9, y0 - 0.1 / floors), bil(q, u + ww * 0.9, y0 - 0.02 / floors), bil(q, u - ww * 0.9, y0 - 0.02 / floors)].map(p => [p[0], p[1] + 0.6 * sc]), dim(W[1], 0.8)); // erkély
                    }
                }
                if (K === 'civic') for (let j = 1; j < 6; j++) line([bil(q, j / 6, 0.02), bil(q, j / 6, 0.45)], 'rgba(235,228,210,.55)', Math.max(0.8, 0.4 * sc)); // oszlopok
                if (K === 'pub' && i === front[0]) sign(q, sc);
                if (rnd(n, 30 + i) < 0.45) crack(q, n + i, sc);
                stains(q, n + i, burnt, moss, sc);
            }
            line([A, a, c, D], INK, Math.max(0.5, 0.3 * sc));
        }
        if (!slopes) roof();
        if (det && front.length && (burnt || holeOn || rnd(n, 7) < 0.5)) rubble(P, front, n, sc);
        b._hit = hull(P.concat(U, Rg ? Object.values(Rg) : []));
        if (K === 'church') tower(P, U, H, s0, sg, sc, W, n, burnt);
        if (K === 'factory') chimney(P, U, H, sc, n);
        if (K === 'gas') canopy(b, P, sc, n);
    }
    // fűrészfogas gyártető
    function saw(U, c) { const xs = U.map(p => p[0]), ys = U.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), m = Math.max(2, Math.round((x1 - x0) / 14));
        g.save(); g.beginPath(); U.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.clip();
        for (let i = 0; i < m; i++) { const a = x0 + (x1 - x0) * i / m, b = x0 + (x1 - x0) * (i + 1) / m; fillP([[a, y1], [b, y1], [b, y0], [a + (b - a) * 0.15, y0]], i % 2 ? '#4d4b46' : '#56544e'); line([[b, y0], [b, y1]], 'rgba(150,170,175,.35)', 1.2); }
        g.restore(); }
    function redCross(c, sc, burnt) { const s = 2.2 * sc, t = 0.7 * sc; fillP([[c[0] - s - 1, c[1] - s * 0.6 - 1], [c[0] + s + 1, c[1] - s * 0.6 - 1], [c[0] + s + 1, c[1] + s * 0.6 + 1], [c[0] - s - 1, c[1] + s * 0.6 + 1]], 'rgba(220,215,205,.7)'); const r = burnt ? '#5a2a22' : '#a8322a'; fillP([[c[0] - t, c[1] - s * 0.5], [c[0] + t, c[1] - s * 0.5], [c[0] + t, c[1] + s * 0.5], [c[0] - t, c[1] + s * 0.5]], r); fillP([[c[0] - s * 0.8, c[1] - t * 0.6], [c[0] + s * 0.8, c[1] - t * 0.6], [c[0] + s * 0.8, c[1] + t * 0.6], [c[0] - s * 0.8, c[1] + t * 0.6]], r); }
    // szakadt csíkos előtető a bolt kirakata fölött
    function awning(q, u0, u1, n, sc) {
        const m = Math.max(3, Math.round((u1 - u0) * 10)), dy = 1.6 * sc;
        for (let j = 0; j < m; j++) { if (rnd(n, 700 + j) < 0.22) continue; const a = bil(q, u0 + (u1 - u0) * j / m, 0.86), b = bil(q, u0 + (u1 - u0) * (j + 1) / m, 0.86), torn = rnd(n, 720 + j) < 0.3 ? 0.45 : 1;
            fillP([a, b, [b[0], b[1] + dy * torn], [a[0], a[1] + dy * (rnd(n, 740 + j) < 0.3 ? 0.5 : 1)]], j % 2 ? '#7a2e26' : '#b9ae94'); }
        line([bil(q, u0, 0.86), bil(q, u1, 0.86)], INK, 0.8);
    }
    function sign(q, sc) { const p = bil(q, 0.08, 0.72), x = p[0] - 1.6 * sc, y = p[1]; line([p, [x, y]], '#2a221a', Math.max(1, 0.3 * sc)); fillP([[x - 0.9 * sc, y + 0.3 * sc], [x + 0.9 * sc, y + 0.3 * sc], [x + 0.9 * sc, y + 1.9 * sc], [x - 0.9 * sc, y + 1.9 * sc]], '#5b3d24'); line([[x - 0.5 * sc, y + 1.1 * sc], [x + 0.5 * sc, y + 1.1 * sc]], '#c9a86a', 0.8); }
    // templomtorony a hosszabbik tengely egyik végén, toronysisakkal és kereszttel
    function tower(P, U, H, s0, sg, sc, W, n, burnt) {
        const pts = P.slice(0, -1); if (pts.length < 4) return;
        const e = pts.reduce((m, p) => (p[1] > m[1] ? p : m), pts[0]); // a legalsó (elöl lévő) sarok közelében
        const c = pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]), t = lerp(c, e, 0.55), s = 2.6 * sc, th = 21 * sc;
        const B = [[t[0] - s, t[1]], [t[0] + s, t[1]], [t[0] + s, t[1] - s * 0.9], [t[0] - s, t[1] - s * 0.9]], T = B.map(p => [p[0], p[1] - th]);
        fillP([B[0], B[1], T[1], T[0]], W[0]); fillP([B[1], B[2], T[2], T[1]], W[1]);
        for (const y of [0.55, 0.8]) { const a = lerp(lerp(B[0], T[0], y), lerp(B[1], T[1], y), 0.36), b = lerp(lerp(B[0], T[0], y + 0.1), lerp(B[1], T[1], y + 0.1), 0.64); fillP([[a[0], b[1]], [b[0], b[1]], [b[0], a[1]], [a[0], a[1]]], '#121310'); }
        g.fillStyle = '#2a2620'; g.beginPath(); const cc = lerp(lerp(B[0], T[0], 0.68), lerp(B[1], T[1], 0.68), 0.5); g.arc(cc[0], cc[1], 0.9 * sc, 0, 7); g.fill(); // óra
        const ap = [(T[0][0] + T[2][0]) / 2, T[0][1] - 0.45 * s - 7 * sc]; fillP([T[0], T[1], ap], burnt ? '#2a2622' : '#3f4a44'); fillP([T[1], T[2], ap], burnt ? '#1f1c19' : '#56635b');
        line([[ap[0], ap[1]], [ap[0], ap[1] - 2.2 * sc]], '#2a2620', Math.max(1, 0.35 * sc)); line([[ap[0] - 0.8 * sc, ap[1] - 1.5 * sc], [ap[0] + 0.8 * sc, ap[1] - 1.5 * sc]], '#2a2620', Math.max(1, 0.35 * sc));
        line([T[0], B[0], B[1], T[1], T[0]], INK, Math.max(0.5, 0.3 * sc));
        if (rnd(n, 800) < 0.5) crack([B[0], B[1], T[1], T[0]], n + 9, sc);
    }
    function chimney(P, U, H, sc, n) {
        const pts = U.slice(0, -1), p = pts[Math.floor(rnd(n, 810) * pts.length)], c = pts.reduce((a, q) => [a[0] + q[0] / pts.length, a[1] + q[1] / pts.length], [0, 0]), b = lerp(p, c, 0.25), r = 1.3 * sc, h = 14 * sc;
        fillP([[b[0] - r, b[1]], [b[0] + r, b[1]], [b[0] + r * 0.8, b[1] - h], [b[0] - r * 0.8, b[1] - h]], '#7a4a36');
        g.fillStyle = '#3a241a'; g.beginPath(); g.ellipse(b[0], b[1] - h, r * 0.8, r * 0.35, 0, 0, 7); g.fill();
        for (let i = 1; i < 6; i++) line([[b[0] - r + i * 0.03 * r, b[1] - h * i / 6], [b[0] + r - i * 0.03 * r, b[1] - h * i / 6]], 'rgba(30,18,12,.4)', 0.7);
        if (rnd(n, 811) < 0.5) fillP([[b[0] + r * 0.8, b[1] - h], [b[0] + r * 0.2, b[1] - h * 0.86], [b[0] + r * 0.82, b[1] - h * 0.8]], '#15110d'); // letört perem
    }
    // benzinkút: tető oszlopokon a ház előtt, alatta a kutak
    function canopy(b, P, sc, n) {
        const ys = P.map(p => p[1]), xs = P.map(p => p[0]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, top = Math.max(...ys) + 4 * sc;
        const w = 7 * sc, d = 4.5 * sc, h = 5 * sc, B = [[cx - w, top], [cx + w, top], [cx + w, top + d], [cx - w, top + d]];
        g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(cx - w + 0.42 * h, top + 0.22 * h, 2 * w, d);
        for (const x of [cx - w * 0.7, cx + w * 0.7]) { line([[x, top + d * 0.5], [x, top + d * 0.5 - h]], '#8a8880', Math.max(1.2, 0.5 * sc)); fillP([[x - 0.9 * sc, top + d * 0.5 + 0.3 * sc], [x - 0.9 * sc, top + d * 0.5 - 1.6 * sc], [x - 0.1 * sc, top + d * 0.5 - 1.6 * sc], [x - 0.1 * sc, top + d * 0.5 + 0.3 * sc]], rnd(n, 830 + x) < 0.5 ? '#7a2e26' : '#55524a'); }
        const T = B.map(p => [p[0], p[1] - h]); fillP(T, '#c9c5b9'); fillP([T[3], T[2], [T[2][0], T[2][1] + 1.1 * sc], [T[3][0], T[3][1] + 1.1 * sc]], '#9a3a2e');
        if (rnd(n, 840) < 0.6) fillP([lerp(T[0], T[1], 0.55), lerp(T[0], T[1], 0.85), lerp(T[3], T[2], 0.75), lerp(T[3], T[2], 0.6)], '#1a1713'); // leszakadt darab
        line([...T, T[0]], INK, 0.8);
    }


    // ===== RÉTEG A TÉRKÉPEN =====
    // A térkép (#map) ferdén döntve és elforgatva látszik: transform: scaleY(VK) rotate(θ), a közepe körül.
    // Ezért a térkép nagyobb a képernyőnél (D×D), hogy forgatva is mindenhol kitöltse.
    // Az épületeket KÉPERNYŐ-koordinátákban számoljuk (így a falak mindig függőlegesek), a vászon pedig
    // a fordított átalakítással rajzol, hogy a forgatott térképen pont a helyükre kerüljenek.
    let drawn = [];
    let th = 0, thT = 0, manualUntil = 0, W0 = 0, H0 = 0, D = 0;
    function ppm() { const c = map.getCenter(); return 256 * Math.pow(2, map.getZoom()) / (40075016.686 * Math.cos(c.lat * Math.PI / 180)); }
    const toS = (c) => { const o = D / 2, x = c.x - o, y = c.y - o, cs = Math.cos(th), sn = Math.sin(th); return [o + x * cs - y * sn, o + (x * sn + y * cs) * VK]; }; // térképpont -> képernyő (a doboz saját keretében)
    function layout() {
        const el = map.getContainer(); W0 = window.innerWidth; H0 = window.innerHeight;
        const nd = Math.ceil(Math.hypot(W0, H0 / VK)) + 8;
        if (nd !== D) { D = nd; el.style.inset = 'auto'; Object.assign(el.style, { right: 'auto', bottom: 'auto', left: ((W0 - D) / 2) + 'px', top: ((H0 - D) / 2) + 'px', width: D + 'px', height: D + 'px', transformOrigin: '50% 50%' }); map.invalidateSize({ pan: false }); }
        el.style.transform = `scaleY(${VK}) rotate(${th}rad)`;
        document.body.style.setProperty('--sgr', th + 'rad');
    }
    function setRot(v) { th = norm(v); if (on) { layout(); redraw(); } }
    function redraw() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; drawAll(); }); }
    function drawAll() {
        if (!on || !cv) return;
        const pd = 40, w = D + 2 * pd, h = D + 2 * pd, dpr = Math.min(1.5, window.devicePixelRatio || 1);
        if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.width = w + 'px'; cv.style.height = h + 'px'; }
        L.DomUtil.setPosition(cv, map.containerPointToLayerPoint([-pd, -pd]));
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
        if (map.getZoom() < MIN_ZOOM) return;
        // képernyő -> vászon: A = R(-θ)·diag(1, 1/VK), a doboz közepe körül, majd a vászon eltolása
        const cs = Math.cos(th), sn = Math.sin(th), o = D / 2, a = cs, b = -sn, c = sn / VK, d = cs / VK;
        g.setTransform(dpr * a, dpr * b, dpr * c, dpr * d, dpr * (o - (a * o + c * o) + pd), dpr * (o - (b * o + d * o) + pd));
        if (!test) need();
        gameGrid();
        const z = map.getZoom(), sc = ppm() * (z >= 19 ? 0.72 : z >= 18 ? 0.9 : EX), list = [];
        const x0 = (D - W0) / 2 - 80, x1 = (D + W0) / 2 + 80, y0 = (D - H0) / 2 - 40, y1 = (D + H0) / 2 + 200; // a látható képernyő (a doboz keretében)
        const all = test ? [test] : [...tiles.values()].filter(t => t.ok).map(t => t.b);
        const me0 = typeof playerMarker !== 'undefined' && playerMarker ? playerMarker.getLatLng() : null, kx = me0 ? 111320 * Math.cos(me0.lat * Math.PI / 180) : 0;
        // éjjel fényforrás nélkül csak a közvetlen környezet látszik (mint a jelölőknél)
        const dark = typeof nightState !== 'undefined' && nightState.night && !nightState.light, VM = dark && typeof nightMeters === 'function' ? nightMeters() + 10 : VIEW_M, FD = dark ? 10 : 60;
        for (const arr of all) for (const bb of arr) {
            if (me0) { const dm = Math.hypot((bb.c[0] - me0.lat) * 110540, (bb.c[1] - me0.lng) * kx); if (dm > VM) continue; bb.fade = dm > VM - FD ? (VM - dm) / FD : 1; } else bb.fade = 1;
            const q = toS(map.latLngToContainerPoint(bb.c)); if (q[0] < x0 || q[0] > x1 || q[1] < y0 || q[1] > y1) continue;
            const P = bb.R.map(ll => toS(map.latLngToContainerPoint(ll)));
            if (P.length > 1 && (P[0][0] !== P[P.length - 1][0] || P[0][1] !== P[P.length - 1][1])) P.push(P[0].slice());
            list.push([Math.max(...P.map(p => p[1])), bb, P]);
        }
        list.sort((m, n) => m[0] - n[0]); drawn = list;
        g.lineJoin = 'round';
        for (const [, bb, P] of list) { try { g.globalAlpha = bb.fade; building(bb, P, sc); } catch (e) { /* egy hibás körvonal ne állítsa meg */ } }
        g.globalAlpha = 1;
    }
    const Layer = L.Layer.extend({
        onAdd(m) { cv = L.DomUtil.create('canvas', 'sg25d-canvas'); cv.style.position = 'absolute'; cv.style.pointerEvents = 'none'; g = cv.getContext('2d'); m.getPane('sg25d').appendChild(cv); m.on('moveend zoomend resize viewreset', redraw); m.on('zoomstart', hideCv); m.on('zoomend', showCv); m.on('click', onTap); redraw(); },
        onRemove(m) { m.off('moveend zoomend resize viewreset', redraw); m.off('zoomstart', hideCv); m.off('zoomend', showCv); m.off('click', onTap); cv.remove(); cv = null; }
    });
    // a rajzolt házra koppintva is megnyílik az épület (a legfelül látszó házat választjuk)
    function onTap(e) {
        if (!on || !e || !e.containerPoint || map.getZoom() < MIN_ZOOM) return;
        const [x, y] = toS(e.containerPoint);
        for (let i = drawn.length - 1; i >= 0; i--) {
            const bb = drawn[i][1]; if (!bb._hit || !inPoly(bb._hit, x, y)) continue;
            const o = gameOf(bb); if (!o || !o.id || typeof interactWithBuilding !== 'function') return;
            if (typeof shelterSwallowClick === 'function' && shelterSwallowClick()) return;
            interactWithBuilding(o); return;
        }
    }
    const hideCv = () => { if (cv) cv.style.visibility = 'hidden'; }, showCv = () => { if (cv) cv.style.visibility = ''; };

    // ===== BEMENET a forgatott térképen: a koppintás és a húzás képernyő-pontját visszaforgatjuk =====
    const unrot = (dx, dy) => { const y = dy / VK, cs = Math.cos(-th), sn = Math.sin(-th); return [dx * cs - y * sn, dx * sn + y * cs]; };
    (function patch() {
        if (typeof L === 'undefined') return setTimeout(patch, 500);
        const m0 = L.Map.prototype.mouseEventToContainerPoint;
        L.Map.prototype.mouseEventToContainerPoint = function (e) {
            if (!on || this !== map) return m0.call(this, e);
            const r = this._container.getBoundingClientRect(), [x, y] = unrot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2));
            return L.point(x + this._container.offsetWidth / 2, y + this._container.offsetHeight / 2);
        };
        const u0 = L.Draggable.prototype._updatePosition;
        L.Draggable.prototype._updatePosition = function () {
            if (on && typeof map !== 'undefined' && map && this._element === map.getPane('mapPane') && this._lastEvent && this._startPoint) {
                const e = this._lastEvent, f = e.touches && e.touches.length ? e.touches[0] : e, [x, y] = unrot(f.clientX - this._startPoint.x, f.clientY - this._startPoint.y);
                this._newPos = this._startPos.add(L.point(x, y));
            }
            return u0.call(this);
        };
    })();
    // két ujjal tekerve forgatható
    let tw = null;
    function twist(e) {
        if (!on || !e.touches || e.touches.length !== 2) { tw = null; return; }
        const a = Math.atan2(e.touches[1].clientY - e.touches[0].clientY, e.touches[1].clientX - e.touches[0].clientX);
        if (tw !== null) { const dlt = norm(a - tw); if (Math.abs(dlt) < 0.5) { setRot(th + dlt); thT = th; manualUntil = performance.now() + 20000; } }
        tw = a;
    }
    document.addEventListener('touchstart', twist, { passive: true }); document.addEventListener('touchmove', twist, { passive: true }); document.addEventListener('touchend', () => { tw = null; }, { passive: true });
    // asztali gépen: Q / E forgat
    document.addEventListener('keydown', (e) => { if (!on || /input|textarea/i.test((e.target && e.target.tagName) || '')) return; if (e.key === 'q' || e.key === 'e') { setRot(th + (e.key === 'q' ? -0.2 : 0.2)); thT = th; manualUntil = performance.now() + 20000; } });

    // ===== A JÁTÉKOS: a Csendzóna lépkedő alakja (hátulról, oldalról, szemből) =====
    const strip = new Image(); strip.src = '/images/map25d/alak.webp';
    const me = { anim: 0, gait: 0, face: 0, fast: 0, view: 0, last: null, until: 0, t: 0 };
    function figure(t) {
        figRaf = 0; if (!on || !fig) return;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        if (fig.width !== Math.round(W0 * dpr) || fig.height !== Math.round(H0 * dpr)) { fig.width = Math.round(W0 * dpr); fig.height = Math.round(H0 * dpr); fig.style.width = W0 + 'px'; fig.style.height = H0 + 'px'; }
        fg.setTransform(dpr, 0, 0, dpr, 0, 0); fg.clearRect(0, 0, W0, H0);
        const dt = Math.min(0.05, ((t || 0) - me.t) / 1000 || 0); me.t = t || 0;
        if (typeof playerMarker !== 'undefined' && playerMarker) {
            const ll = playerMarker.getLatLng();
            if (me.last) { const dx = (ll.lng - me.last.lng) * Math.cos(ll.lat * Math.PI / 180), dy = ll.lat - me.last.lat; if (Math.hypot(dx, dy) > 3e-7) { me.face = Math.atan2(dx, dy); me.until = performance.now() + 1400; } }
            me.last = ll;
            const moving = performance.now() < me.until; me.gait += ((moving ? 1 : 0) - me.gait) * (1 - Math.exp(-dt * 9)); if (me.gait > 0.02) me.anim += dt * 1.6;
            const dd = norm(thT - th); if (Math.abs(dd) > 0.003) setRot(th + dd * (1 - Math.exp(-dt * 2.2)));
            const el = playerMarker.getElement && playerMarker.getElement(); if (el) el.style.opacity = '0';
            if (!me.drawnAt || Math.abs(ll.lat - me.drawnAt.lat) > 0.00018 || Math.abs(ll.lng - me.drawnAt.lng) > 0.00026) { me.drawnAt = ll; redraw(); } // kb. 20 m-enként frissül a 600 m-es kör
            const s = toS(map.latLngToContainerPoint(ll)), z = map.getZoom();
            drawMe(fg, s[0] + (W0 - D) / 2, s[1] + (H0 - D) / 2 + 4, z >= 19 ? 70 : z >= 18 ? 58 : z >= 17 ? 46 : 38);
        }
        figRaf = requestAnimationFrame(figure);
    }
    function drawMe(g, x, y, H) {
        if (!strip.complete || !strip.width) return; const sw = strip.width / 7, sh = strip.height, k = H / sh, W = sw * k, G = me.gait, F = (me.fast || 0) * G, ph = me.anim * 2 * Math.PI, hip = .585 * H, mix = (a, b) => (a + (b - a) * F) * G;
        const bob = -Math.abs(Math.sin(ph)) * mix(1.5, 4.6), top = y - H + 3, sway = Math.sin(ph) * G;
        const rel = norm(me.face + th), ar = Math.abs(rel), was = me.view || 0, b1 = rad(was === 0 ? 58 : 46), b2 = rad(was === 2 ? 122 : 134), v = me.view = ar < b1 ? 0 : ar > b2 ? 2 : 1;
        g.fillStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.ellipse(x, y, 16 + bob * .6, 5.5 + bob * .25, 0, 0, 7); g.fill();
        const band = (i, y0, y1, px, py, ry, a) => { g.save(); g.translate(px, py); g.rotate(a); g.drawImage(strip, i * sw, y0 * sh, sw, (y1 - y0) * sh, -W / 2, (y0 - ry) * H, W, (y1 - y0) * H); g.restore(); };
        const joint = (i, y0, ym, y1, px, py, a, b) => { const l = (ym - y0) * H, kx = px - Math.sin(a) * l, ky = py + Math.cos(a) * l; band(i, ym - .012, y1, kx, ky, ym, a + b); band(i, y0 - .03, ym + .012, px, py, y0, a); };
        if (v === 1) { g.save(); if (rel < 0) { g.translate(x, 0); g.scale(-1, 1); g.translate(-x, 0); }
            const A = mix(.42, .85), lean = mix(.03, .24), hy = top + bob + .56 * H, sx = x + Math.sin(lean) * .34 * H, ay = hy - Math.cos(lean) * .34 * H;
            const leg = p => joint(6, .56, .745, 1, x, hy, -Math.sin(p) * A - mix(0, .12), Math.max(0, Math.cos(p)) * mix(.5, 1.55) + mix(.04, .22)), arm = p => joint(5, .22, .355, .62, sx, ay, Math.sin(p) * mix(.38, .85), -mix(.12, 1.55));
            arm(ph + Math.PI); leg(ph + Math.PI); leg(ph); band(4, 0, 1, x, hy, .56, lean); arm(ph); g.restore(); return; }
        const dir = v === 2 ? -1 : 1, hp = Math.round(hip), lh = H - hp;
        for (const i of [0, 1]) { const p = ph + i * Math.PI, fwd = Math.cos(p) * dir, lift = Math.max(0, -Math.sin(p));
            const dy = -fwd * mix(3.1, 5) - lift * mix(3.4, 11), dx = (i ? -1 : 1) * mix(1.1, 1.8), hh = Math.max(lh * .45, lh + dy - bob);
            g.drawImage(strip, i * sw, 0, sw, hp / k, x - W / 2 + sway * .5, top + bob, W, hp);
            g.save(); g.translate(x + sway * .5, top + bob + hp - .4); g.transform(1, 0, dx / lh, 1, 0, 0); g.drawImage(strip, i * sw, hp / k, sw, sh - hp / k, -W / 2, 0, W, hh); g.restore(); }
        const c = v === 2 ? 3 : 2; g.save(); g.translate(x + sway * .7, top + bob + hip); g.rotate(sway * .022); g.transform(1, sway * .035, 0, 1, 0, 0);
        g.drawImage(strip, c * sw, 0, sw, sh, -W / 2, -hip, W, H); g.restore();
    }


    function css() {
        if (document.getElementById('sg25d-css')) return;
        const s = document.createElement('style'); s.id = 'sg25d-css'; const inv = (1 / VK).toFixed(4);
        s.textContent = `
body.sg25d .leaflet-marker-icon>*,body.sg25d .leaflet-tooltip{transform:rotate(calc(-1 * var(--sgr, 0rad))) scaleY(${inv});transform-origin:50% 50%}
body.sg25d .leaflet-popup{transform:rotate(calc(-1 * var(--sgr, 0rad))) scaleY(${inv});transform-origin:50% 100%}
body.sg25d .custom-icon>.sg-poi{transform:rotate(calc(-1 * var(--sgr, 0rad))) translateY(-22px) scaleY(${inv})}
body.sg25d #map .leaflet-control-container{display:none}
body.sg25d .leaflet-marker-icon:has(.sg-shelter-marker){z-index:1!important}
body.sg25d .sg-shelter-marker{scale:.72;opacity:.9}
#sg25d-attr{position:fixed;right:0;bottom:calc(env(safe-area-inset-bottom, 0px) + 64px);z-index:3;font-size:9px;line-height:1.3;background:rgba(255,255,255,.7);padding:0 5px;opacity:.75}
#sg25d-attr a{color:#0078a8}`;
        document.head.appendChild(s);
    }
    let mvc0 = null;
    function apply() {
        const want = allowed() && wanted();
        if (want === on || typeof map === 'undefined' || !map) { syncToggle(); return; }
        on = want; css();
        document.body.classList.toggle('sg25d', on);
        const el = map.getContainer();
        if (on) {
            if (!map.getPane('sg25d')) { const p = map.createPane('sg25d'); p.style.zIndex = 450; p.style.pointerEvents = 'none'; }
            // a játékos a képernyő közepén legyen (forgatva a régi eltolás félremenne)
            if (typeof mapViewCenter === 'function' && !mvc0) { mvc0 = mapViewCenter; window.mapViewCenter = (lat, lng) => (on ? L.latLng(lat, lng) : mvc0(lat, lng)); try { mapViewCenter = window.mapViewCenter; } catch (e) { } }
            D = 0; layout(); if (map.getZoom() < 19) map.setZoom(19);
            layer = new Layer(); layer.addTo(map);
            fig = document.createElement('canvas'); fig.className = 'sg25d-fig'; fig.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none;z-index:2';
            fg = fig.getContext('2d'); document.body.appendChild(fig); me.last = null; figRaf = requestAnimationFrame(figure);
            const at = document.createElement('div'); at.id = 'sg25d-attr'; const src = el.querySelector('.leaflet-control-attribution'); at.innerHTML = src ? src.innerHTML : '© OpenStreetMap'; document.body.appendChild(at);
            if (typeof playerMarker !== 'undefined' && playerMarker) map.setView(playerMarker.getLatLng(), map.getZoom(), { animate: false });
        } else {
            if (layer) { map.removeLayer(layer); layer = null; }
            if (fig) { fig.remove(); fig = null; } cancelAnimationFrame(figRaf); figRaf = 0;
            const at = document.getElementById('sg25d-attr'); if (at) at.remove();
            th = thT = 0; D = 0; ['left', 'top', 'width', 'height', 'right', 'bottom', 'inset', 'transform', 'transformOrigin'].forEach(k => { el.style[k] = ''; });
            document.body.style.removeProperty('--sgr'); setTimeout(() => map.invalidateSize(), 30);
            const pm2 = typeof playerMarker !== 'undefined' && playerMarker && playerMarker.getElement && playerMarker.getElement(); if (pm2) pm2.style.opacity = '';
        }
        syncToggle();
    }
    window.addEventListener('resize', () => { if (on) { layout(); redraw(); } });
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
    setInterval(() => { if (typeof map !== 'undefined' && map) { apply(); if (on) redraw(); } }, 2000);
    window.sg25dSync = redraw;
    window.sg25dRot = (deg) => { setRot(deg * Math.PI / 180); thT = th; manualUntil = performance.now() + 20000; };
    // próbához: épületek kézzel (körvonal [[lat,lng],...]), csempék helyett
    window.sg25dTest = (list) => { test = list.map(R => mk(R, {})).filter(Boolean); redraw(); };
})();
