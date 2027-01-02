// view25d.js
// 2,5D TÉRKÉP (próba, csak a stábnak) – a Csendzóna nézete a sétálós Survival GO-ban.
// A világot egy saját vászon rajzolja, pontosan úgy, mint a Csendzóna: ferdén felülről (42°, enyhe mélység), saját színekkel
// rajzolt talaj, fűcsomók, széles utak utcanevekkel, és a valódi alaprajzú, romos házak (fajtánként saját rajz: templom,
// bolt, benzinkút, panelház, gyár, pajta stb.; beszakadt tetők, repedések, betört vagy bedeszkázott ablakok, korom, moha, törmelék).
// A kamera a játékoson áll. Egy ujjal elhúzva mozog (a célkereszt visszahozza), két ujjal tekerve forog, csípve nagyít (asztali gépen görgő, Q / E).
// A játék jelölői (épületek, menedék, más játékosok…) a helyükön maradnak: minden képkockán a nézet szerint tesszük őket a helyükre.
// Csak a 400 méteres körzet házai látszanak (éjjel fény nélkül csak a közvetlen környezet). Házra koppintva megnyílik az épület.
// Bekapcsolás: Menü → „2,5D térkép (próba)”. Egyelőre csak a stábnak (window.SG_25D_PUBLIC = true esetén mindenkinek).
(function () {
    'use strict';
    const TILES = '/tiles/hungary.pmtiles', Z = 15;
    const VIEW_M = 400;
    const TILT = 42 * Math.PI / 180, PP = 900, SIN = Math.sin(TILT), COS = Math.cos(TILT);
    const PAL = {
        zold: { g: '#1d2718', main: '#6f9152', road: '#527340', small: '#466337', edge: '#0f150b', path: '#34452a', t1: '#2f3f25', t2: '#141c10', park: '#1c3020', water: '#152a30', lab: '#cfe3b4', fog: '10,14,8' },
        ejjel: { g: '#18212b', main: '#5b7083', road: '#465869', small: '#3b4b5a', edge: '#0b1016', path: '#2a3643', t1: '#263441', t2: '#101720', park: '#182b2c', water: '#10283d', lab: '#cfdfee', fog: '7,10,15' }
    };
    let C = PAL.zold;
    let on = false, cv = null, g = null, pm = null, loopId = 0, VW = 0, VH = 0, OX = 0, OY = 0, DPR = 1, PXM = 4, cs = 1, sn = 0;
    const me = { x: 0, y: 0, tx: 0, ty: 0, cam: 0, face: 0, anim: 0, gait: 0, fast: 0, view: 0, until: 0, t: 0, ready: false };
    const tiles = new Map();

    const allowed = () => !!(window.SG_25D_PUBLIC || (typeof player !== 'undefined' && player && player.staffRole));
    const wanted = () => { try { return localStorage.getItem('sg_25d') === 'on'; } catch (e) { return false; } };
    const hash = (x, y) => { let h = (Math.round(x) * 73856093) ^ (Math.round(y) * 19349663); h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; };
    const rnd = (n, k) => { let h = Math.imul(n ^ Math.imul(k + 1, 0x9e3779b1), 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    const dim = (h, k) => '#' + [1, 3, 5].map(i => Math.max(0, Math.min(255, Math.round(parseInt(h.slice(i, i + 2), 16) * k))).toString(16).padStart(2, '0')).join('');
    const rad = d => d * Math.PI / 180, norm = a => Math.atan2(Math.sin(a), Math.cos(a));
    const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const bil = (q, u, v) => lerp(lerp(q[0], q[1], u), lerp(q[3], q[2], u), v);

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


    // ===== TÉRKÉP: helyi méterek (x kelet, y dél), a csempék a szerver saját térképéből (mint a Csendzónában) =====
    const CIRC = 40075016.686; let org = null, K = 1, tileM = 0, orgV = 0;
    const merc = (lat, lng) => { const s = Math.sin(lat * Math.PI / 180); return [(lng + 180) / 360, .5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)]; };
    function setOrigin(lat, lng) { tiles.clear(); org = merc(lat, lng); K = CIRC * Math.cos(lat * Math.PI / 180); tileM = K / 2 ** Z; orgV++; }
    const toLocal = (lat, lng) => { const m = merc(lat, lng); return [(m[0] - org[0]) * K, (m[1] - org[1]) * K]; };
    const WAY = { highway: null, major_road: 9, medium_road: 8, minor_road: 6, path: 2.5, other: 4 };
    function side(o, k, h) { const P = o.p, l = [], r = []; for (let i = 0; i < P.length; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / d * h, ny = (b[0] - a[0]) / d * h; l.push([P[i][0] + nx, P[i][1] + ny]); r.push([P[i][0] - nx, P[i][1] - ny]); } o[k] = [l, r, h]; }
    function loadScript() { return new Promise((ok, no) => { if (window.CZ && window.CZ.PMTiles) return ok(); const s = document.createElement('script'); s.src = 'js/czpm.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }
    let noLoad = false; // próbához
    function loadAround(x, y) {
        if (noLoad) return;
        const R = 470, tx = v => Math.floor(org[0] * 2 ** Z + v / tileM), ty = v => Math.floor(org[1] * 2 ** Z + v / tileM);
        for (let a = tx(x - R); a <= tx(x + R); a++) for (let b = ty(y - R); b <= ty(y + R); b++) { const k = a + '/' + b; if (!tiles.has(k)) { tiles.set(k, { ok: 0 }); loadTile(a, b, k, orgV); } }
    }
    async function loadTile(tx, ty, k, v) {
        try {
            await loadScript(); pm = pm || new CZ.PMTiles(TILES);
            const r = await pm.getZxy(Z, tx, ty); if (v !== orgV) return; const t = { ok: 1, roads: [], b: [], area: [] };
            if (r) {
                const vt = new CZ.VectorTile(new CZ.Pbf(new Uint8Array(r.data))), ox = (tx - org[0] * 2 ** Z) * tileM, oy = (ty - org[1] * 2 ** Z) * tileM;
                const each = (n, f) => { const L0 = vt.layers[n]; if (!L0) return; for (let i = 0; i < L0.length; i++) { const q = L0.feature(i), s = tileM / L0.extent; f(q, q.loadGeometry().map(r => r.map(p => [ox + p.x * s, oy + p.y * s])), q.properties || {}); } };
                each('landuse', (q, G, p) => { if (q.type === 3 && /park|forest|wood|grass|meadow|cemetery|pitch|garden|scrub/.test(p.kind || '')) t.area.push(['park', G]); });
                each('water', (q, G) => { if (q.type === 3) t.area.push(['water', G]); });
                each('roads', (q, G, p) => {
                    let w = WAY[p.kind]; if (q.type !== 2 || !w || p.kind_detail === 'ferry' || p.kind_detail === 'pier') return;
                    if (p.kind === 'minor_road' && p.kind_detail === 'service') w = 4;
                    for (const L1 of G) { const o = { w, p: [], n: p.name || '' };
                        for (let i = 0; i < L1.length; i++) { if (i) { const [a, b] = [L1[i - 1], L1[i]], d = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.ceil(d / 8); for (let j = 1; j < m; j++) o.p.push([a[0] + (b[0] - a[0]) * j / m, a[1] + (b[1] - a[1]) * j / m]); } o.p.push(L1[i]); }
                        if (o.p.length > 1) { side(o, 'e', w / 2 + (w < 3 ? 0 : .8)); side(o, 'f', w / 2); t.roads.push(o); } }
                });
                const inside = (x, y) => x >= ox && y >= oy && x < ox + tileM && y < oy + tileM;
                each('buildings', (q, G, p) => { if (q.type !== 3) return; const P = G[0]; if (!P || P.length < 4) return; let A = 0, cx = 0, cy = 0;
                    for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const c = P[j][0] * P[i][1] - P[i][0] * P[j][1]; A += c; cx += (P[j][0] + P[i][0]) * c; cy += (P[j][1] + P[i][1]) * c; }
                    if (Math.abs(A) < 1) return; cx /= 3 * A; cy /= 3 * A; if (!inside(cx, cy)) return; // a csempe szélén átlógó ház csak egyszer
                    if (P[0][0] !== P[P.length - 1][0] || P[0][1] !== P[P.length - 1][1]) P.push(P[0].slice());
                    t.b.push(mkB(P, cx, cy, Math.abs(A / 2), Number(p.height) || 0)); });
            }
            tiles.set(k, t);
        } catch (e) { console.warn('2,5D csempe hiba', e); setTimeout(() => tiles.delete(k), 4000); }
    }
    const mkB = (P, x, y, A, lv) => ({ P, x, y, A, h: hash(x * 10, y * 10), lv });

    // a játék épületei (fajta, kifosztott-e): a ház alaprajzán belüli vagy legközelebbi (15 m) játékbeli pont
    let gridV = '', ggrid = new Map();
    const pipM = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
    function gameGrid() {
        const list = typeof markerById !== 'undefined' ? [...markerById.values()] : [];
        const v = orgV + ':' + list.length + ':' + list.reduce((s, o) => s + (o.state === 'locked' ? 1 : 0), 0);
        if (v === gridV) return; gridV = v; ggrid = new Map();
        list.forEach(o => { if (typeof o.lat !== 'number') return; const [x, y] = toLocal(o.lat, o.lng); o._lx = x; o._ly = y; const k = Math.floor(x / 25) + ':' + Math.floor(y / 25); (ggrid.get(k) || ggrid.set(k, []).get(k)).push(o); });
        tiles.forEach(t => (t.b || []).forEach(b => { b.g = undefined; }));
    }
    function gameOf(b) {
        if (b.g !== undefined) return b.g;
        const kx = Math.floor(b.x / 25), ky = Math.floor(b.y / 25); let best = null, bd = 15;
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) (ggrid.get((kx + i) + ':' + (ky + j)) || []).forEach(o => {
            if (bd < 0) return;
            if (pipM(b.P, o._lx, o._ly)) { best = o; bd = -1; return; }
            const d = Math.hypot(o._lx - b.x, o._ly - b.y); if (d < bd) { bd = d; best = o; }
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



    // ===== NÉZET (a Csendzónáéval azonos vetítés) =====
    let CX = 0, CY = 0; const cam = { x: 0, y: 0 }, pan = { x: 0, y: 0 }; // v0.2.3: pan = egy ujjal elhúzott kamera
    function pr(x, y) { const Q = PXM, a = (x - CX) * Q, b = (y - CY) * Q, X = a * cs + b * sn, Y = -a * sn + b * cs; if (Y > 700 || Y < -2100) return null; const s = PP / (PP - Y * SIN); return [OX + X * s, OY + Y * COS * s, s]; }
    function shape(rings) { let any = false; for (const R of rings) { let f = true; for (const p of R) { let q = pr(p[0], p[1]); if (!q) { const a = (p[0] - CX) * PXM, b = (p[1] - CY) * PXM, X = a * cs + b * sn, Y = Math.max(-2100, Math.min(700, -a * sn + b * cs)), s = PP / (PP - Y * SIN); q = [OX + X * s, OY + Y * COS * s]; } else any = true; f ? g.moveTo(q[0], q[1]) : g.lineTo(q[0], q[1]); f = false; } g.closePath(); } return any; }
    const llPr = (ll) => { const p = toLocal(ll.lat, ll.lng); return pr(p[0], p[1]); };
    let drawn = [];
    function size() {
        const el = map.getContainer(); VW = el.clientWidth; VH = el.clientHeight; DPR = Math.min(2, window.devicePixelRatio || 1); OX = VW / 2; OY = VH * .54; // v0.2.2: feljebb, hogy a napló ne takarja az alakot
        if (cv.width !== Math.round(VW * DPR) || cv.height !== Math.round(VH * DPR)) { cv.width = Math.round(VW * DPR); cv.height = Math.round(VH * DPR); cv.style.width = VW + 'px'; cv.style.height = VH + 'px'; }
    }
    function draw() {
        size(); L.DomUtil.setPosition(cv, map.containerPointToLayerPoint([0, 0]));
        cs = Math.cos(me.cam); sn = Math.sin(me.cam); g.setTransform(DPR, 0, 0, DPR, 0, 0); g.fillStyle = C.g; g.fillRect(0, 0, VW, VH);
        const T = [...tiles.values()].filter(t => t.ok), far = 540;
        for (const t of T) for (const [c, G] of t.area) { g.beginPath(); shape(G); g.fillStyle = C[c]; g.fill('evenodd'); }
        { const D = 7, n = Math.ceil(95 / D), bx = Math.floor(CX / D), by = Math.floor(CY / D); for (let a = bx - n; a <= bx + n; a++) for (let b = by - n; b <= by + n; b++) { const h = hash(a, b + 9999); if (h % 5 > 2) continue; const q = pr((a + (h >> 4 & 15) / 16) * D, (b + (h >> 8 & 15) / 16) * D); if (!q || q[0] < 0 || q[0] > VW || q[1] > VH) continue; const z = 3.4 * q[2]; g.strokeStyle = h & 4096 ? C.t1 : C.t2; g.lineWidth = 1.3 * q[2]; g.beginPath(); g.moveTo(q[0] - z * .6, q[1] - z); g.lineTo(q[0], q[1]); g.lineTo(q[0] + z * .6, q[1] - z * 1.1); g.stroke(); } }
        g.lineJoin = 'round'; const seen = [];
        for (const t of T) for (const r of t.roads) { let any = false; const P = r.p.map(p => { const q = Math.abs(p[0] - CX) < far && Math.abs(p[1] - CY) < far ? pr(p[0], p[1]) : null; if (q && q[0] > -160 && q[0] < VW + 160 && q[1] < VH + 160) any = true; return q; }); if (any) seen.push([r, P]); }
        seen.sort((a, b) => a[0].w - b[0].w);
  const ribbon = (r, P, k) => { const [L, R, h] = r[k]; let i = 0; while (i < P.length) { while (i < P.length && !P[i]) i++; let j = i; while (j < P.length && P[j]) j++; if (j - i > 1) { g.beginPath(); let f = 1; for (let n = i; n < j; n++) { const q = pr(L[n][0], L[n][1]) || P[n]; f ? g.moveTo(q[0], q[1]) : g.lineTo(q[0], q[1]); f = 0; } for (let n = j - 1; n >= i; n--) { const q = pr(R[n][0], R[n][1]) || P[n]; g.lineTo(q[0], q[1]); } g.fill(); for (const n of [i, j - 1]) { g.beginPath(); g.ellipse(P[n][0], P[n][1], h * PXM * P[n][2], h * PXM * P[n][2] * P[n][2] * COS, 0, 0, 7); g.fill(); } } i = j + 1; } };
  g.fillStyle = C.path; for (const [r, P] of seen) if (r.w < 3) ribbon(r, P, 'f');
  g.fillStyle = C.edge; for (const [r, P] of seen) if (r.w > 3) ribbon(r, P, 'e');
  for (const [r, P] of seen) if (r.w > 3) { g.fillStyle = r.w >= 8 ? C.main : r.w > 5 ? C.road : C.small; ribbon(r, P, 'f'); }
        // a térkép körei és területei a földön (biztonságos zóna, vörös zóna, hatótáv, események, csapatbázis…)
        zones();
        // házak: a 400 m-es körzeten belül (éjjel fény nélkül csak a közvetlen környezet), hátulról előre
        gameGrid();
        const dark = typeof nightState !== 'undefined' && nightState.night && !nightState.light, VM = dark && typeof nightMeters === 'function' ? nightMeters() + 10 : VIEW_M, FD = dark ? 10 : 60;
        const HS = []; for (const t of T) for (const b of t.b) { const dm = Math.hypot(b.x - CX, b.y - CY); if (dm > VM) continue; const q = pr(b.x, b.y); if (!q || q[0] < -90 || q[0] > VW + 90 || q[1] < 10 || q[1] > VH + 120) continue; b.fade = dm > VM - FD ? (VM - dm) / FD : 1; HS.push([q[1], b, q[2]]); }
        othersInto(HS, VM);
        HS.sort((a, b) => a[0] - b[0]); drawn = HS;
        for (const [y, b, s] of HS) { if (b._op) { drawMe(g, b._q[0], b._q[1], 66 * s, b._op); continue; } const P = b.P.map(p => pr(p[0], p[1])); if (P.some(p => !p)) { b._hit = null; continue; } g.globalAlpha = b.fade; try { building(b, P, PXM * SIN * s); } catch (e) { } }
        g.globalAlpha = 1;
        // v0.2.1: a kék hatótáv-kör a házak fölött is látszik (a házak eddig eltakarták, főleg ha épületben állsz)
        if (typeof myReachRing !== 'undefined' && myReachRing && map.hasLayer(myReachRing)) { const c = myReachRing.getLatLng(), [cx, cy] = toLocal(c.lat, c.lng), r = myReachRing.getRadius(), R = []; for (let i = 0; i < 64; i++) R.push([cx + Math.cos(i / 64 * 6.2832) * r, cy + Math.sin(i / 64 * 6.2832) * r]); g.beginPath(); if (shape([R])) { g.strokeStyle = '#7cc4ff'; g.globalAlpha = 0.5; g.lineWidth = 1.6; g.setLineDash([6, 5]); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; } }
  // utcanevek
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; const LB = [];
  for (const [r, P] of seen) { if (!r.n || P.length < 4) continue; for (let i = 2; i < P.length - 1; i += 4) { const a = P[i - 1], b = P[i], c = P[i]; if (!a || !b || c[0] < 40 || c[0] > VW - 40 || c[1] < 110 || c[1] > VH - 90 || LB.some(l => Math.hypot(l[0] - c[0], l[1] - c[1]) < (l[2] === r.n ? 260 : 60))) continue; LB.push([c[0], c[1], r.n]);
    let an = Math.atan2(b[1] - a[1], b[0] - a[0]); if (an > Math.PI / 2) an -= Math.PI; if (an < -Math.PI / 2) an += Math.PI; g.save(); g.translate(c[0], c[1]); g.rotate(an); g.font = `600 ${Math.max(11, Math.min(16, 15 * c[2]))}px "Barlow Condensed","Roboto Condensed",sans-serif`; g.strokeStyle = C.edge; g.lineWidth = 3.5; g.strokeText(r.n, 0, 0); g.fillStyle = C.lab; g.fillText(r.n, 0, 0); g.restore(); } }
        // köd fent és lent, mint a Csendzónában
        const f = a => `rgba(${C.fog},${a})`; let gr = g.createLinearGradient(0, 0, 0, VH * .38); gr.addColorStop(0, f(1)); gr.addColorStop(.16, f(.88)); gr.addColorStop(.45, f(.5)); gr.addColorStop(1, f(0)); g.fillStyle = gr; g.fillRect(0, 0, VW, VH * .38);
        gr = g.createLinearGradient(0, VH, 0, VH * .73); gr.addColorStop(0, f(.95)); gr.addColorStop(.44, f(.66)); gr.addColorStop(1, f(0)); g.fillStyle = gr; g.fillRect(0, VH * .73, VW, VH * .27);
        { const q = (cam.x || cam.y) ? pr(me.x, me.y) : [OX, OY, 1]; if (q) drawMe(g, q[0], q[1], 66 * (q[2] || 1)); }
    }
    // a Leaflet-térkép köreit és sokszögeit (amik a 2,5D nézetben rejtve vannak) a földre rajzoljuk, ugyanazzal a színnel és szaggatással
    function zones() {
        const lays = []; map.eachLayer(l => { if (l instanceof L.Circle || (l instanceof L.Polygon && !(l.options && l.options.renderer))) lays.push(l); });
        for (const l of lays) {
            const o = l.options || {}; let rings = []; const pn = map.getPane(o.pane || 'overlayPane'); if (pn && pn.style.display === 'none') continue; // kikapcsolt réteg (pl. a biztonságos zónák)
            if (l instanceof L.Circle) {
                const c = l.getLatLng(), [cx, cy] = toLocal(c.lat, c.lng), r = l.getRadius(); if (Math.hypot(cx - CX, cy - CY) - r > 600) continue;
                const R = []; for (let i = 0; i < 64; i++) R.push([cx + Math.cos(i / 64 * 6.2832) * r, cy + Math.sin(i / 64 * 6.2832) * r]); rings = [R];
            } else {
                let ll = l.getLatLngs(); while (ll.length && Array.isArray(ll[0]) && Array.isArray(ll[0][0])) ll = ll[0];
                const arr = Array.isArray(ll[0]) ? ll : [ll]; rings = arr.map(r => r.map(p => toLocal(p.lat, p.lng)));
                if (!rings.length || !rings[0].length || rings[0].every(p => Math.hypot(p[0] - CX, p[1] - CY) > 900)) continue;
            }
            g.beginPath(); if (!shape(rings)) continue;
            if (o.fill !== false && o.fillOpacity) { g.globalAlpha = Math.min(1, o.fillOpacity) * (o.pane === 'sgSafeFill' ? 0.14 : 1); g.fillStyle = o.fillColor || o.color || '#3388ff'; g.fill('evenodd'); g.globalAlpha = 1; }
            if (o.stroke !== false) { g.strokeStyle = o.color || '#3388ff'; g.globalAlpha = o.opacity == null ? 1 : o.opacity; g.lineWidth = (o.weight || 2) * 1.2; g.setLineDash(o.dashArray ? String(o.dashArray).split(/[ ,]+/).map(Number).filter(n => n > 0) : []); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; }
        }
    }
    // a játék jelölői a nézet szerinti helyükre
    function placeMarkers() {
        const off = map.containerPointToLayerPoint([0, 0]);
        // az épületjelölők csak a közelben (mint a Csendzónában): távolabb a rajzolt ház elég, különben ellepik a képet
        const bm = new Map(); if (typeof markerById !== 'undefined') markerById.forEach(o => { if (o.marker) bm.set(o.marker, o); });
        const ICON_M = 170 * Math.max(0.7, Math.min(1.6, PXM / 4));
        const shelterSet = new Set(typeof shelterMarkers !== 'undefined' ? [...shelterMarkers.values()] : []);
        const opSet = new Set(ops.keys());
        map.eachLayer(l => {
            const el = l._icon; if (!el || !l._latlng) return;
            if (typeof playerMarker !== 'undefined' && l === playerMarker) { el.style.opacity = '0'; return; }
            const q = llPr(l._latlng); l._sg25 = 1;
            // messziről csak a menedékek és a szolgáltatások (kereskedő, bank, kórház) látszanak; minden más (épület, kóborló, szörny, alak) csak a közelben
            const keep = (l.options && l.options.zIndexOffset > 0) || (typeof shelterMarkers !== 'undefined' && shelterSet.has(l));
            if (!keep) { const bo = bm.get(l), p = bo && bo._lx != null ? [bo._lx, bo._ly] : toLocal(l._latlng.lat, l._latlng.lng); if (Math.hypot(p[0] - CX, p[1] - CY) > ICON_M) { el.style.visibility = 'hidden'; return; } }
            if (!q || q[0] < -60 || q[0] > VW + 60 || q[1] < 30 || q[1] > VH + 60) { el.style.visibility = 'hidden'; return; }
            el.style.visibility = '';
            if (opSet.has(l)) { const st = ops.get(l); if (!st || !st._q) { el.style.visibility = 'hidden'; return; } L.DomUtil.setPosition(el, L.point(st._q[0] + off.x, st._q[1] - 66 * st._q[2] - 24 + off.y)); el.style.zIndex = String(99000); el.classList.add('sg25-op'); return; }
            L.DomUtil.setPosition(el, L.point(q[0] + off.x, q[1] + off.y)); el.style.zIndex = String(Math.round(q[1]) + ((l.options && l.options.zIndexOffset) || 0));
            { const bo = bm.get(l), nr = !bo && NAT_R[(l.options && l.options.zIndexOffset) || 0]; if (bo || nr) { const inR = bo ? reachOf(bo) : natReach(l, nr); el.classList.toggle('sg25-in', inR); el.classList.toggle('sg25-out', !inR); if (inR) el.style.zIndex = String(Math.round(q[1]) + 50000); } }
            if (shelterSet.has(l)) el.style.zIndex = String(Math.round(q[1]) + 80000); // v0.2.3: a menedék mindig legfelül, hogy könnyű legyen rákoppintani
        });
    }
    function restoreMarkers() { map.eachLayer(l => { if (!l._icon || !l._sg25) return; l._icon.style.visibility = ''; l._icon.classList.remove('sg25-op', 'sg25-in', 'sg25-out'); l._sg25 = 0; try { l.update(); } catch (e) { } }); }

    // ===== A JÁTÉKOS KÖVETÉSE, KÉPKOCKÁNKÉNT =====
    function frame(t) {
        loopId = 0; if (!on) return;
        const dt = Math.min(0.05, ((t || 0) - me.t) / 1000 || 0); me.t = t || 0;
        if (typeof playerMarker !== 'undefined' && playerMarker) {
            const ll = playerMarker.getLatLng();
            if (!org || Math.hypot(...toLocal(ll.lat, ll.lng)) > 3000) { if (!noLoad) setOrigin(ll.lat, ll.lng); me.ready = false; }
            const [tx, ty] = toLocal(ll.lat, ll.lng);
            if (!me.ready) { me.x = me.tx = tx; me.y = me.ty = ty; me.ready = true; }
            if (Math.hypot(tx - me.tx, ty - me.ty) > 0.6) { me.face = Math.atan2(tx - me.tx, -(ty - me.ty)); me.until = performance.now() + 1500; me.tx = tx; me.ty = ty; }
            const k = 1 - Math.exp(-dt * 3); me.x += (me.tx - me.x) * k; me.y += (me.ty - me.y) * k; // lágyan követi a GPS ugrásait
            const moving = performance.now() < me.until; me.gait += ((moving ? 1 : 0) - me.gait) * (1 - Math.exp(-dt * 9)); if (me.gait > 0.02) me.anim += dt * 1.6;
            // v0.2.1: drónrepülés közben a kamera a drónt követi, az alakod a helyén marad
            { const f = window.sgDroneFocus; let ox = pan.x, oy = pan.y; if (f && org) { const [fx, fy] = toLocal(f.lat, f.lng); ox = fx - me.x; oy = fy - me.y; } const kk = (!f && pt.size === 1 && moved > 4) ? 1 : 1 - Math.exp(-dt * 6); cam.x += (ox - cam.x) * kk; cam.y += (oy - cam.y) * kk; if (!f && !pan.x && !pan.y && Math.hypot(cam.x, cam.y) < 0.3) cam.x = cam.y = 0; CX = me.x + cam.x; CY = me.y + cam.y; }
            loadAround(CX, CY);
            stepOthers(dt);
            // a Leaflet-térkép a játékoson áll (a jelölők és a cellák betöltése miatt)
            const c = map.getCenter(); if (Math.abs(c.lat - ll.lat) > 0.00012 || Math.abs(c.lng - ll.lng) > 0.00018 || map.getZoom() !== 19) map.setView(ll, 19, { animate: false });
        }
        C = (typeof nightState !== 'undefined' && nightState.night) ? PAL.ejjel : PAL.zold;
        if (window.scrollY || window.scrollX) window.scrollTo(0, 0); // ha mégis elgördült volna az oldal
        if (org) { draw(); placeMarkers(); }
        loopId = requestAnimationFrame(frame);
    }

    // ===== KEZELÉS: egy ujjal oldalra húzva forog, két ujjal csípve nagyít és tekerve forog; koppintás a házra =====
    const pt = new Map(); let pdist = 0, pang = 0, moved = 0;
    // v0.1.265: a legkisebb nagyításon túl kicsinyítve átvált a sima térképre (pl. hogy az egész országot lásd); ha ott újra közel nagyítasz, visszajön a 2,5D
    let tempOff = false;
    const zoomTo = z => { if (z < 1.6 * 0.8) { PXM = 1.6; tempOff = true; pt.clear(); tp = null; touching2 = false; apply(); try { map.setZoom(15); } catch (e) { } return; } PXM = Math.max(1.6, Math.min(7, z)); };
    const onUi = e => !!(e.target && e.target.closest && e.target.closest('.leaflet-marker-icon,.leaflet-popup,.leaflet-control'));
    const inMap = e => { const el = map.getContainer(); return e.target === el || (e.target && el.contains(e.target)); };
    function pdown(e) { if (!on || touching2 || !inMap(e) || onUi(e)) return; pt.set(e.pointerId, [e.clientX, e.clientY]); pdist = 0; if (pt.size === 1) moved = 0; }
    function pmove(e) {
        if (!on || touching2) return; const o = pt.get(e.pointerId); if (!o) return; const dx = e.clientX - o[0]; pt.set(e.pointerId, [e.clientX, e.clientY]);
        if (pt.size === 1) { // v0.2.3: egy ujjal elhúzod a térképet (az alakod a helyén marad); forgatni két ujjal tekerve lehet
            const dy = e.clientY - o[1]; moved += Math.abs(dx) + Math.abs(dy);
            if (moved > 4 && !window.sgDroneFocus) { const X = dx, Y = dy / COS, a = X * cs - Y * sn, b = X * sn + Y * cs; pan.x -= a / PXM; pan.y -= b / PXM; const d = Math.hypot(pan.x, pan.y), M = VIEW_M * 0.9; if (d > M) { pan.x *= M / d; pan.y *= M / d; } }
        }
        else if (pt.size === 2) { moved = 99; const [a, b] = [...pt.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), an = Math.atan2(b[1] - a[1], b[0] - a[0]); if (pdist) { zoomTo(PXM * d / pdist); me.cam = norm(me.cam - norm(an - pang)); } pdist = d; pang = an; }
    }
    function pup(e) {
        if (!pt.has(e.pointerId)) return; const single = pt.size === 1; pt.delete(e.pointerId); pdist = 0;
        if (single && moved <= 6 && on) tapAt(e);
    }
    function tapAt(e) {
        const r = map.getContainer().getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
        for (let i = drawn.length - 1; i >= 0; i--) {
            const b = drawn[i][1]; if (!b._hit || !inPoly(b._hit, x, y)) continue;
            const o = gameOf(b); if (!o || !o.id || typeof interactWithBuilding !== 'function') return;
            if (typeof shelterSwallowClick === 'function' && shelterSwallowClick()) return;
            interactWithBuilding(o); return;
        }
    }
    // két ujj: érintés-eseményekből (a telefonokon ez a megbízható), a mutató-események közben nem forgatnak
    let tp = null, touching2 = false;
    function tmove(e) {
        if (on && e.touches && e.touches.length === 1 && e.type === 'touchmove' && inMap(e) && e.cancelable) e.preventDefault(); // egy ujjal se görgessen az oldal
        if (!on || !e.touches || e.touches.length !== 2 || !inMap(e)) { if (e.touches && e.touches.length < 2) { tp = null; touching2 = false; } return; }
        touching2 = true; moved = 99; pt.clear();
        const a = e.touches[0], b = e.touches[1], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), an = Math.atan2(b.clientY - a.clientY, b.clientX - a.clientX);
        if (tp && tp.d > 10) { zoomTo(PXM * d / tp.d); me.cam = norm(me.cam - norm(an - tp.a)); }
        tp = { d, a: an }; if (e.cancelable) e.preventDefault();
    }
    function tend(e) { if (!e.touches || e.touches.length < 2) { tp = null; if (!e.touches || !e.touches.length) touching2 = false; } }
    // nagyító gombok (ha a csípés nem menne)
    function zoomBtns(show) {
        let w = document.getElementById('sg25d-zoom');
        if (!show) { if (w) w.remove(); return; }
        if (w) return; w = document.createElement('div'); w.id = 'sg25d-zoom';
        w.innerHTML = '<button type="button" data-z="1.25">+</button><button type="button" data-z="0.8">−</button>';
        w.querySelectorAll('button').forEach(b => b.addEventListener('click', (e) => { e.stopPropagation(); zoomTo(PXM * Number(b.dataset.z)); }));
        document.body.appendChild(w);
    }
    const wheel = e => { if (on && !onUi(e)) zoomTo(PXM * Math.exp(-e.deltaY * .001)); };
    const keyRot = e => { if (!on || /input|textarea/i.test((e.target && e.target.tagName) || '')) return; if (e.key === 'q' || e.key === 'e') me.cam = norm(me.cam + (e.key === 'q' ? -0.2 : 0.2)); };

    // ===== BE / KI =====
    const HANDLERS = ['dragging', 'touchZoom', 'doubleClickZoom', 'scrollWheelZoom', 'boxZoom', 'keyboard'];
    const hOn = {};
    function css() {
        if (document.getElementById('sg25d-css')) return;
        const s = document.createElement('style'); s.id = 'sg25d-css';
        s.textContent = `
body.sg25d #map .leaflet-map-pane>.leaflet-pane:not(.leaflet-marker-pane):not(.leaflet-popup-pane):not(.leaflet-tooltip-pane):not(.leaflet-sg25d-pane){visibility:hidden}
body.sg25d #map .leaflet-control-zoom{display:none}
body.sg25d #map,body.sg25d #map *{touch-action:none!important}
body.sg25d #map{background:#1d2718}
html.sg25d-on,body.sg25d{overflow:hidden!important;overscroll-behavior:none!important}
#sg25d-zoom{position:fixed;right:14px;top:calc(env(safe-area-inset-top) + 380px);z-index:1200;display:flex;flex-direction:column;gap:8px}
#sg25d-zoom button{width:46px;height:46px;border-radius:50%;background:radial-gradient(circle at 50% 38%,#3a3f2c,#1b1d15 80%);border:2px solid #d9c58a;color:#f0e6c4;font:800 24px/1 sans-serif;box-shadow:0 3px 10px #0008}`;
        document.head.appendChild(s);
    }
    function apply() {
        const want = allowed() && wanted() && !tempOff;
        if (want === on || typeof map === 'undefined' || !map) { syncToggle(); return; }
        on = want; css(); document.body.classList.toggle('sg25d', on); document.documentElement.classList.toggle('sg25d-on', on);
        const el = map.getContainer();
        if (on) {
            if (!map.getPane('sg25d')) { const p = map.createPane('sg25d'); p.style.zIndex = 350; p.style.pointerEvents = 'none'; }
            cv = document.createElement('canvas'); cv.className = 'sg25d-canvas'; cv.style.position = 'absolute'; cv.style.pointerEvents = 'none'; g = cv.getContext('2d', { alpha: false }); map.getPane('sg25d').appendChild(cv);
            HANDLERS.forEach(h => { if (map[h]) { hOn[h] = map[h].enabled(); map[h].disable(); } });
            window.addEventListener('pointerdown', pdown, true); window.addEventListener('pointermove', pmove, true); window.addEventListener('pointerup', pup, true); window.addEventListener('pointercancel', pup, true);
            el.addEventListener('wheel', wheel, { passive: true }); document.addEventListener('keydown', keyRot);
            document.addEventListener('touchstart', tmove, { passive: false, capture: true }); document.addEventListener('touchmove', tmove, { passive: false, capture: true }); document.addEventListener('touchend', tend, true); document.addEventListener('touchcancel', tend, true); 
            me.ready = false; pan.x = pan.y = 0; cam.x = cam.y = 0; if (!noLoad) org = null; loopId = requestAnimationFrame(frame);
        } else {
            cancelAnimationFrame(loopId); loopId = 0; if (cv) { cv.remove(); cv = null; }
            HANDLERS.forEach(h => { if (map[h] && hOn[h]) map[h].enable(); });
            window.removeEventListener('pointerdown', pdown, true); window.removeEventListener('pointermove', pmove, true); window.removeEventListener('pointerup', pup, true); window.removeEventListener('pointercancel', pup, true);
            el.removeEventListener('wheel', wheel); document.removeEventListener('keydown', keyRot);
            document.removeEventListener('touchstart', tmove, true); document.removeEventListener('touchmove', tmove, true); document.removeEventListener('touchend', tend, true); document.removeEventListener('touchcancel', tend, true); zoomBtns(false);
            restoreMarkers(); const pm2 = typeof playerMarker !== 'undefined' && playerMarker && playerMarker.getElement && playerMarker.getElement(); if (pm2) pm2.style.opacity = '';
            if (!noLoad) { tiles.clear(); org = null; }
        }
        syncToggle();
    }
    window.toggle25d = function (v) { tempOff = false; try { localStorage.setItem('sg_25d', v ? 'on' : 'off'); } catch (e) { } apply(); };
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
    setInterval(() => { if (typeof map !== 'undefined' && map) { if (!map._sg25z) { map._sg25z = 1; map.on('zoomend', () => { if (tempOff && map.getZoom() >= 18) { tempOff = false; apply(); } }); } apply(); } }, 2000);
    // v0.1.265: a tűzijáték ide kérdez rá: a pont képernyőhelye a 2,5D nézetben ([x, y, méret]), null ha nem látszik; undefined ha a nézet ki van kapcsolva
    window.sg25dScreen = (lat, lng) => { if (!on || !org) return undefined; const q = llPr({ lat, lng }); if (!q) return null; const r = map.getContainer().getBoundingClientRect(); return [q[0] + r.left, q[1] + r.top, Math.max(0.3, Math.min(1.2, q[2] * PXM / 4))]; };
    window.sg25dOn = () => !!on;
    // v0.2.3: a célkereszt gomb 2,5D-ben is visszahozza a kamerát hozzád
    window.sg25dRecenter = () => { pan.x = pan.y = 0; };
    document.addEventListener('click', (e) => { if (e.target && e.target.closest && e.target.closest('#btn-recenter')) pan.x = pan.y = 0; }, true);
    window.sg25dCam = (deg, pxm) => { me.cam = rad(deg); if (pxm) PXM = pxm; };
    // próbához: kézzel megadott utak és házak (helyi méterben, a megadott középponttól), a valódi térkép helyett
    window.sg25dTest = (lat, lng, roads, houses) => {
        noLoad = true; setOrigin(lat, lng); tiles.clear();
        const t = { ok: 1, area: [], roads: roads.map(([pts, w, n]) => { const o = { w, p: [], n: n || '' }; for (let i = 0; i < pts.length; i++) { if (i) { const a = pts[i - 1], b = pts[i], m = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 8); for (let j = 1; j < m; j++) o.p.push([a[0] + (b[0] - a[0]) * j / m, a[1] + (b[1] - a[1]) * j / m]); } o.p.push(pts[i]); } side(o, 'e', w / 2 + .8); side(o, 'f', w / 2); return o; }),
            b: houses.map(P => { const Q = P.concat([P[0]]); let A = 0, cx = 0, cy = 0; for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) { const c = Q[j][0] * Q[i][1] - Q[i][0] * Q[j][1]; A += c; cx += (Q[j][0] + Q[i][0]) * c; cy += (Q[j][1] + Q[i][1]) * c; } return mkB(Q, cx / (3 * A), cy / (3 * A), Math.abs(A / 2), 0); }) };
        tiles.set('teszt', t); gridV = '';
    };
    // ===== v0.2.1: A TÖBBI JÁTÉKOS IS ALAKKÉNT LÉPKED (a jelölőjük, a kis avatar, a feje fölött marad: arra koppintva jön a körmenü) =====
    { const st = document.createElement('style'); st.textContent = '.sg25-op > *{transform:scale(.62);transform-origin:50% 100%}.sg25-out > *{transform:scale(.72);opacity:.85;transition:transform .25s,opacity .25s}.sg25-in > *{transform:scale(1.12);filter:drop-shadow(0 0 6px rgba(124,196,255,.95));transition:transform .25s}'; document.head.appendChild(st); }
    // v0.2.1: a kutatási körön belül elérhető épületek ikonja kiemelve, a többi kisebb (félmásodpercenként számolva, ugyanúgy, mint kutatáskor)
    function reachOf(o) {
        const now = performance.now(); if (o._r25t && now - o._r25t < 500) return o._r25;
        let r = false; try { if (typeof playerMarker !== 'undefined' && playerMarker && typeof lootReachMeters === 'function' && SurvivalBuildings.distanceToBuilding) { const ll = playerMarker.getLatLng(); r = SurvivalBuildings.distanceToBuilding({ lat: ll.lat, lng: ll.lng }, o) <= lootReachMeters(o) + 15; } } catch (e) { r = false; }
        o._r25 = r; o._r25t = now; return r;
    }
    // v0.2.2: fa, gyógynövény, érc, árok, vad: ezekhez közelebb kell menni (25–30 m), ezért a saját távolságukkal számolunk
    const NAT_R = { 390: 25, 400: 30, 385: 25, 384: 25, 450: 25, 300: 45 };
    function natReach(l, r) {
        const now = performance.now(); if (l._r25t && now - l._r25t < 500) return l._r25;
        let ok = false; try { if (typeof playerMarker !== 'undefined' && playerMarker && l._latlng) ok = playerMarker.getLatLng().distanceTo(l._latlng) <= r + 8; } catch (e) { ok = false; }
        l._r25 = ok; l._r25t = now; return ok;
    }
    const ops = new Map(); // Leaflet-jelölő -> { x, y, tx, ty, face, anim, gait, until, view }
    function stepOthers(dt) {
        const live = new Set(); const now = performance.now();
        if (typeof otherPlayerMarkers !== 'undefined') Object.values(otherPlayerMarkers).forEach(e => {
            const m = e && e.marker; if (!m || !m._latlng) return; live.add(m);
            const [tx, ty] = toLocal(m._latlng.lat, m._latlng.lng); let st = ops.get(m);
            if (!st || Math.hypot(tx - st.tx, ty - st.ty) > 300) { st = { x: tx, y: ty, tx, ty, face: 0, anim: 0, gait: 0, fast: 0, until: 0, view: 0 }; ops.set(m, st); }
            if (Math.hypot(tx - st.tx, ty - st.ty) > 0.6) { st.face = Math.atan2(tx - st.tx, -(ty - st.ty)); st.until = now + 2500; st.tx = tx; st.ty = ty; }
            const k = 1 - Math.exp(-dt * 1.5); st.x += (st.tx - st.x) * k; st.y += (st.ty - st.y) * k;
            st.gait += ((now < st.until ? 1 : 0) - st.gait) * (1 - Math.exp(-dt * 6)); if (st.gait > 0.02) st.anim += dt * 1.6;
        });
        [...ops.keys()].forEach(m => { if (!live.has(m)) ops.delete(m); });
    }
    function othersInto(HS, VM) {
        const lim = Math.min(VM, 170 * Math.max(0.7, Math.min(1.6, PXM / 4)));
        ops.forEach(st => { st._q = null; if (Math.hypot(st.x - CX, st.y - CY) > lim) return; const q = pr(st.x, st.y); if (!q || q[0] < -60 || q[0] > VW + 60 || q[1] < 40 || q[1] > VH + 80) return; st._q = q; HS.push([q[1], { _op: st, _q: q }, q[2]]); });
    }
    // ===== A JÁTÉKOS: a Csendzóna lépkedő alakja =====
    const strip = new Image(); strip.src = '/images/map25d/alak.webp';
    function drawMe(g, x, y, H, o) {
        o = o || me; // v0.2.1: a többi játékos is ugyanígy lépked (o: az alak állapota)
        if (!strip.complete || !strip.width) return; const sw = strip.width / (strip.width / strip.height > 3.2 ? 9 : 7), sh = strip.height, k = H / sh, W = sw * k, G = o.gait, F = (o.fast || 0) * G, ph = o.anim * 2 * Math.PI, hip = .585 * H, mix = (a, b) => (a + (b - a) * F) * G;
        const bob = -Math.abs(Math.sin(ph)) * mix(1.5, 4.6), top = y - H + 3, sway = Math.sin(ph) * G;
        const rel = norm(o.face - me.cam), ar = Math.abs(rel), was = o.view || 0, b1 = rad(was === 0 ? 58 : 46), b2 = rad(was === 2 ? 122 : 134), v = o.view = ar < b1 ? 0 : ar > b2 ? 2 : 1;
        g.fillStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.ellipse(x, y, (16 + bob * .6) * H / 66, (5.5 + bob * .25) * H / 66, 0, 0, 7); g.fill();
        const band = (i, y0, y1, px, py, ry, a) => { g.save(); g.translate(px, py); g.rotate(a); g.drawImage(strip, i * sw, y0 * sh, sw, (y1 - y0) * sh, -W / 2, (y0 - ry) * H, W, (y1 - y0) * H); g.restore(); };
        const joint = (i, y0, ym, y1, px, py, a, b) => { const l = (ym - y0) * H, kx = px - Math.sin(a) * l, ky = py + Math.cos(a) * l; band(i, ym - .012, y1, kx, ky, ym, a + b); band(i, y0 - .03, ym + .012, px, py, y0, a); };
        if (v === 1) { g.save(); if (rel < 0) { g.translate(x, 0); g.scale(-1, 1); g.translate(-x, 0); }
            // v0.1.263: festett oldalnézet (váll a csípő fölött .307 H-val); a túlsó kar és láb sötétebb (7., 8. kocka), a túlsó kar kisebbet lendül
            const A = mix(.5, .85), lean = mix(.03, .24), hy = top + bob + .56 * H, sx = x + Math.sin(lean) * .307 * H, ay = hy - Math.cos(lean) * .307 * H, far = sw * 9 <= strip.width + 1;
            const leg = (p, i) => joint(i, .56, .745, 1, x, hy, -Math.sin(p) * A - mix(0, .12), Math.max(0, Math.cos(p)) * mix(.85, 1.55) + mix(.06, .22)), arm = (p, i, k) => joint(i, .253, .39, .66, sx, ay, Math.sin(p) * mix(.38, .85) * k, -mix(.12, 1.55));
            arm(ph + Math.PI, far ? 7 : 5, .55); leg(ph + Math.PI, far ? 8 : 6); leg(ph, 6); band(4, 0, 1, x, hy, .56, lean); arm(ph, 5, 1); g.restore(); return; }
        const dir = v === 2 ? -1 : 1, hp = Math.round(hip), lh = H - hp;
        for (const i of [0, 1]) { const p = ph + i * Math.PI, fwd = Math.cos(p) * dir, lift = Math.max(0, -Math.sin(p));
            const dy = -fwd * mix(3.1, 5) - lift * mix(3.4, 11), dx = (i ? -1 : 1) * mix(1.1, 1.8), hh = Math.max(lh * .45, lh + dy - bob);
            g.drawImage(strip, i * sw, 0, sw, hp / k, x - W / 2 + sway * .5, top + bob, W, hp);
            g.save(); g.translate(x + sway * .5, top + bob + hp - .4); g.transform(1, 0, dx / lh, 1, 0, 0); g.drawImage(strip, i * sw, hp / k, sw, sh - hp / k, -W / 2, 0, W, hh); g.restore(); }
        const c = v === 2 ? 3 : 2; g.save(); g.translate(x + sway * .7, top + bob + hip); g.rotate(sway * .022); g.transform(1, sway * .035, 0, 1, 0, 0);
        g.drawImage(strip, c * sw, 0, sw, sh, -W / 2, -hip, W, H); g.restore();
    }


})();
