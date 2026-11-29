// partners.js
// PARTNERHELYEK (v0.1.51): valódi üzletek (pl. bár, bolt), amelyekkel együttműködünk.
//  - a térképen a partner logója látszik (egy "Partnerhely" épület a partner koordinátáján);
//    az ugyanott lévő OSM épület / pont elrejtődik, hogy ne legyen két jelölő egymáson
//  - az épületben csak a partner saját tárgyai esnek (étel, ital a saját nevükkel és képükkel), ellenség nincs
//  - körülötte biztonságos zóna (alapból 75 m): nincs mutánstámadás és PvP
//  - kupon (partnerenként állítható): ritkán esik, nem cserélhető, lejár; a pultos egy saját weboldalon váltja be
//  - statisztika: átkutatás, látogatók, kiadott és beváltott kuponok (az admin panelben és a partner oldalán)
//  - minden az admin panelből állítható (csak a tulajdonos), kódolás nélkül
'use strict';
const crypto = require('crypto');

const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // nincs 0/O, 1/I – a pultos könnyen be tudja gépelni
const COUPON_LEN = 8;
const COUPON_RE = /^[A-Z2-9]{8}$/;
const SLUG_RE = /^[a-z0-9-]{2,30}$/;
const ITEM_TYPES = ['food', 'drink'];
const MAX_ITEMS = 12;
const MAX_IMG_BYTES = 400 * 1024;
const HIDE_NODE_METERS = 25;          // ennyin belüli OSM pontot (pl. a bár pontját) elrejtjük a partner mellől
const DEFAULT_RADIUS = 75;
// virtuális épület-azonosító: 15 jegyű node szám, messze a valódi OSM azonosítók fölött
const BID_BASE = 900000000000000;

function rnd(len, alpha) {
    const b = crypto.randomBytes(len); let s = '';
    for (let i = 0; i < len; i++) s += alpha[b[i] % alpha.length];
    return s;
}
const clamp = (v, lo, hi, def) => { const n = Number(v); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : def; };
const str = (v, max) => String(v === undefined || v === null ? '' : v).trim().slice(0, max);
const MMDD_RE = /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

function makeModels() {
    const mongoose = require('mongoose');
    const Mixed = mongoose.Schema.Types.Mixed;
    const partner = new mongoose.Schema({
        _id: String,               // rövid azonosító, pl. 'tortuga'
        name: String, desc: String, hours: String, city: String,
        active: Boolean,
        season: { type: Mixed, default: null }, // { from: 'MM-DD', to: 'MM-DD' } vagy null (egész évben)
        lat: Number, lng: Number, r: Number,
        empty: Number,             // üres esély (0–0.9)
        wiki: Boolean,             // megjelenjen-e a wikiben (a partnerrel egyeztetve)
        items: { type: Mixed, default: [] }, // [{ id, name, type, desc, hunger, thirst, hp, fatigue, weight, w, imgT }]
        coupon: { type: Mixed, default: null }, // { on, text, chance, perWeek, days }
        key: String,               // a pultos oldal titkos kulcsa
        logoT: Number,             // a logó feltöltésének ideje (a böngésző gyorsítótárához)
        stats: { type: Mixed, default: {} }, // { loots, coupons, used }
        t: Number
    });
    const img = new mongoose.Schema({ _id: String, mime: String, data: Buffer, t: Number }); // 'logo:<slug>' vagy 'item:<kulcs>'
    const coupon = new mongoose.Schema({
        _id: String, partner: String, user: String, text: String, t: Number, exp: Number, used: Number
    });
    coupon.index({ user: 1, partner: 1, t: -1 });
    const visit = new mongoose.Schema({ _id: String, partner: String, day: String }); // '<partner>|<user>|<nap>' – egyedi látogatók
    const lock = new mongoose.Schema({ _id: String, until: Number }); // '<partner>|<user>' – egyéni zár (mindenki csak magának zárja le)
    const left = new mongoose.Schema({ _id: String, items: { type: Mixed, default: [] }, t: Number }); // '<partner>|<user>' – ami nem fért el
    return {
        PartnerModel: mongoose.models.SurvivalPartner || mongoose.model('SurvivalPartner', partner),
        PartnerImgModel: mongoose.models.SurvivalPartnerImg || mongoose.model('SurvivalPartnerImg', img),
        CouponModel: mongoose.models.SurvivalCoupon || mongoose.model('SurvivalCoupon', coupon),
        VisitModel: mongoose.models.SurvivalPartnerVisit || mongoose.model('SurvivalPartnerVisit', visit),
        LockModel: mongoose.models.SurvivalPartnerLock || mongoose.model('SurvivalPartnerLock', lock),
        LeftModel: mongoose.models.SurvivalPartnerLeft || mongoose.model('SurvivalPartnerLeft', left)
    };
}

function setup(ctx) {
    const { app, io, BuildingModel, Admin, itemDatabase, activePlayers, haversine, forgetBuilding } = ctx;
    const M = makeModels();
    let partners = new Map();   // slug -> partner doc (lean)
    let byBid = new Map();      // virtuális épület-azonosító -> slug

    const bidOf = (slug) => 'osm_n' + (BID_BASE + (parseInt(crypto.createHash('sha1').update('sgpartner|' + slug).digest('hex').slice(0, 10), 16) % 1e13));
    const itemKey = (slug, id) => `pt_${slug.replace(/-/g, '_')}_${id}`;
    const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Budapest' }).format(new Date());

    function inSeason(p, now) {
        if (!p.season || !MMDD_RE.test(p.season.from || '') || !MMDD_RE.test(p.season.to || '')) return true;
        const md = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Budapest', month: '2-digit', day: '2-digit' }).format(new Date(now || Date.now()));
        const { from, to } = p.season;
        return from <= to ? (md >= from && md <= to) : (md >= from || md <= to); // pl. 11-01 – 02-28 is lehet
    }
    const isLive = (p) => !!(p && p.active && Number.isFinite(p.lat) && Number.isFinite(p.lng) && inSeason(p));
    const live = () => [...partners.values()].filter(isLive);

    // A partner tárgyai a közös tárgyadatbázisba kerülnek (a kliens a partners_data üzenetben kapja meg).
    // A kikapcsolt partner tárgyai is megmaradnak, hogy a játékosoknál lévő darabok ne tűnjenek el.
    function itemDef(p, it) {
        const effects = {};
        ['hunger', 'thirst', 'hp', 'fatigue'].forEach(k => { const v = Math.round(Number(it[k]) || 0); if (v) effects[k] = v; });
        const parts = [];
        if (effects.hunger) parts.push(`+${effects.hunger} Éhség`);
        if (effects.thirst) parts.push(`+${effects.thirst} Szomjúság`);
        if (effects.hp) parts.push(`+${effects.hp} Élet`);
        if (effects.fatigue) parts.push(`${effects.fatigue < 0 ? '+' + (-effects.fatigue) : '-' + effects.fatigue} Energia`);
        const desc = [it.desc, parts.join(', ')].filter(Boolean).join(' – ');
        return {
            name: it.name, type: ITEM_TYPES.includes(it.type) ? it.type : 'food', icon: it.type === 'drink' ? '🥤' : '🍔',
            img: 'partner/' + itemKey(p._id, it.id), imgV: it.imgT || 0, desc: `${desc} (${p.name})`, effects,
            weight: clamp(it.weight, 0.05, 5, 0.3), stackable: true, partner: p._id, noTrade: true
        };
    }
    function rebuild(list) {
        partners = new Map(list.map(p => [p._id, p]));
        byBid = new Map(list.map(p => [bidOf(p._id), p._id]));
        list.forEach(p => (p.items || []).forEach(it => { if (it && it.id && it.name) itemDatabase[itemKey(p._id, it.id)] = itemDef(p, it); }));
    }
    async function reload() {
        const list = await M.PartnerModel.find({}).lean();
        rebuild(list);
        // a virtuális épület (a partner koordinátáján) a közös épülettárban van, így a zár és az otthagyott zsákmány is működik
        for (const p of list) {
            if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) continue;
            const bid = bidOf(p._id);
            await BuildingModel.updateOne({ _id: bid }, { $set: { type: 'Partnerhely', name: p.name, lat: p.lat, lng: p.lng, bounds: null, fetchedAt: Date.now() }, $setOnInsert: { lockedUntil: 0 } }, { upsert: true });
            if (forgetBuilding) forgetBuilding(bid);
        }
        return list;
    }
    const ready = reload().catch(e => { console.error('Partnerek betöltése:', e.message); });

    function publicPartner(p) {
        return { id: p._id, bid: bidOf(p._id), name: p.name, desc: p.desc || '', hours: p.hours || '', city: p.city || '',
            lat: p.lat, lng: p.lng, r: p.r || DEFAULT_RADIUS, logo: p.logoT ? `/images/partners/${p._id}.webp?v=${p.logoT}` : null,
            coupon: !!(p.coupon && p.coupon.on) };
    }
    function clientData() {
        const items = {};
        partners.forEach(p => (p.items || []).forEach(it => { const k = itemKey(p._id, it.id); if (itemDatabase[k]) items[k] = itemDatabase[k]; }));
        return { partners: live().map(publicPartner), items };
    }
    const broadcast = () => { if (io) io.emit('partners_data', clientData()); };

    // ---------- térkép ----------
    function covers(p, b) {
        if (!b || b.id === bidOf(p._id)) return false;
        const bb = b.bounds;
        if (bb && Number.isFinite(bb.minlat)) return p.lat >= bb.minlat && p.lat <= bb.maxlat && p.lng >= bb.minlon && p.lng <= bb.maxlon;
        return haversine(p.lat, p.lng, b.lat, b.lng) <= HIDE_NODE_METERS;
    }
    // Egy épület a partner alá tartozik-e (elrejtett OSM épület / pont)?
    function isHidden(b) { return live().some(p => covers(p, b)); }
    // A környék egy cellája a kliensnek: az elrejtett épületek nélkül, a partnerhellyel együtt
    function filterCell(cellId, list, cellOf) {
        const lv = live();
        if (!lv.length) return list.filter(b => b.type !== 'Partnerhely');
        const out = list.filter(b => b.type !== 'Partnerhely' && !lv.some(p => covers(p, b)));
        lv.forEach(p => { if (cellOf(p.lat, p.lng) === cellId) out.push({ id: bidOf(p._id), type: 'Partnerhely', name: p.name, lat: p.lat, lng: p.lng, bounds: null }); });
        return out;
    }
    function byBuilding(id) { const slug = byBid.get(id); const p = slug && partners.get(slug); return p || null; }
    function liveByBuilding(id) { const p = byBuilding(id); return isLive(p) ? p : null; }
    // Biztonságos zóna (mutánsok és PvP ellen): { name, lat, lng, r } vagy null
    function zoneAt(pos) {
        if (!pos || !Number.isFinite(pos.lat)) return null;
        const p = live().find(x => haversine(x.lat, x.lng, pos.lat, pos.lng) <= (x.r || DEFAULT_RADIUS));
        return p ? { name: p.name, lat: p.lat, lng: p.lng, r: p.r || DEFAULT_RADIUS } : null;
    }

    // ---------- egyéni zár ----------
    // A partnerhelyet mindenki csak magának zárja le: egyszerre bárki kutathat ott, de egy játékos csak
    // a zár lejárta után újra. (A memóriában is megvan, hogy a térkép betöltése gyors legyen.)
    const locks = new Map(); // '<partner>|<user>' -> until
    const locksReady = M.LockModel.find({ until: { $gt: Date.now() } }).lean()
        .then(list => list.forEach(l => locks.set(l._id, l.until))).catch(e => console.error('Partner zárak betöltése:', e.message));
    function userLock(username, bid) {
        const slug = byBid.get(bid); if (!slug) return 0;
        const until = locks.get(slug + '|' + username) || 0;
        if (until && until <= Date.now()) { locks.delete(slug + '|' + username); return 0; }
        return until;
    }
    // a játékos zárai a környék épületei közül (a térkép betöltésekor)
    function userLocks(username, ids) {
        const out = {};
        (ids || []).forEach(id => { if (byBid.has(id)) { const u = userLock(username, id); if (u) out[id] = u; } });
        return out;
    }
    async function lockFor(username, bid, until) {
        await locksReady;
        const slug = byBid.get(bid); if (!slug) return false;
        if (userLock(username, bid) > Date.now()) return false;
        locks.set(slug + '|' + username, until);
        await M.LockModel.updateOne({ _id: slug + '|' + username }, { $set: { until } }, { upsert: true });
        if (locks.size > 50000) { const now = Date.now(); for (const [k, u] of locks) if (u <= now) locks.delete(k); }
        return true;
    }

    // ---------- ami nem fért el ----------
    // A partnerhelyen talált, de a hátizsákba már be nem férő holmi nem vész el: a játékosnak ott vár a helyen
    // (csak neki), amíg el nem viszi. Elvinni a helyszínen lehet, a partner ablakából.
    async function leftGet(username, bid) {
        const slug = byBid.get(bid); if (!slug) return [];
        const d = await M.LeftModel.findById(slug + '|' + username).lean();
        return (d && Array.isArray(d.items) ? d.items : []).filter(it => it && it.count > 0 && itemDatabase[it.key]);
    }
    async function leftSet(username, bid, items) {
        const slug = byBid.get(bid); if (!slug) return;
        const list = (items || []).filter(it => it && it.count > 0);
        await M.LeftModel.updateOne({ _id: slug + '|' + username }, { $set: { items: list, t: Date.now() } }, { upsert: true });
    }
    async function leftAdd(username, bid, add) {
        const items = await leftGet(username, bid);
        (add || []).forEach(a => { const prev = items.find(x => x.key === a.key); if (prev) prev.count += a.count; else items.push({ key: a.key, count: a.count }); });
        await leftSet(username, bid, items);
        return items;
    }

    // ---------- zsákmány és kupon ----------
    function rollLoot(p, mult) {
        const items = (p.items || []).filter(it => it && it.id && itemDatabase[itemKey(p._id, it.id)]);
        if (!items.length || Math.random() < clamp(p.empty, 0, 0.9, 0.25) / (mult || 1)) return [];
        const table = items.map(it => [itemKey(p._id, it.id), clamp(it.w, 0.1, 100, 10)]);
        const pick = () => { const total = table.reduce((a, [, w]) => a + w, 0); let r = Math.random() * total; for (const [k, w] of table) { r -= w; if (r <= 0) return k; } return table[0][0]; };
        const found = [{ key: pick(), count: 1 }];
        if (Math.random() < 0.25) { const k = pick(); const same = found.find(f => f.key === k); if (same) same.count += 1; else found.push({ key: k, count: 1 }); }
        return found;
    }
    async function rollCoupon(p, username) {
        const c = p.coupon;
        if (!c || !c.on || !c.text || Admin.isStaffName(username)) return null;
        if (Math.random() >= clamp(c.chance, 0, 1, 0.05)) return null;
        const perWeek = Math.round(clamp(c.perWeek, 1, 7, 1));
        const recent = await M.CouponModel.countDocuments({ user: username, partner: p._id, t: { $gt: Date.now() - 7 * 86400000 } });
        if (recent >= perWeek) return null;
        const now = Date.now();
        for (let i = 0; i < 5; i++) {
            const code = rnd(COUPON_LEN, ALPHA);
            try {
                const doc = await M.CouponModel.create({ _id: code, partner: p._id, user: username, text: c.text, t: now, exp: now + Math.round(clamp(c.days, 1, 60, 7)) * 86400000, used: 0 });
                await bump(p._id, 'coupons');
                Admin.logEvent('partner_coupon', username, { partner: p._id, code });
                return publicCoupon(doc.toObject());
            } catch (e) { if (e.code !== 11000) throw e; }
        }
        return null;
    }
    async function bump(slug, field) {
        await M.PartnerModel.updateOne({ _id: slug }, { $inc: { ['stats.' + field]: 1 } });
        const p = partners.get(slug); if (p) { p.stats = p.stats || {}; p.stats[field] = (p.stats[field] || 0) + 1; }
    }
    // egy sikeres (nem stáb) átkutatás: számláló + egyedi látogató naponta
    async function onLoot(p, username) {
        if (Admin.isStaffName(username)) return;
        await bump(p._id, 'loots');
        try { await M.VisitModel.create({ _id: `${p._id}|${username}|${today()}`, partner: p._id, day: today() }); await bump(p._id, 'visits'); } catch (e) { /* ma már járt itt */ }
    }
    function publicCoupon(c) {
        const p = partners.get(c.partner);
        return { code: c._id, partner: c.partner, partnerName: p ? p.name : c.partner, logo: p && p.logoT ? `/images/partners/${p._id}.webp?v=${p.logoT}` : null,
            text: c.text, t: c.t, exp: c.exp, used: c.used || 0 };
    }
    async function myCoupons(username) {
        const list = await M.CouponModel.find({ user: username, $or: [{ exp: { $gt: Date.now() - 3 * 86400000 } }, { used: { $gt: Date.now() - 3 * 86400000 } }] }).sort({ t: -1 }).limit(30).lean();
        return list.map(publicCoupon);
    }

    function attach(socket) {
        const username = socket.data.username;
        socket.on('partners_req', async () => { await ready; socket.emit('partners_data', clientData()); });
        socket.on('partner_left_req', async (d) => {
            try { const bid = d && String(d.buildingId || ''); if (!byBid.has(bid)) return; socket.emit('partner_left', { buildingId: bid, items: await leftGet(username, bid) }); } catch (e) { /* */ }
        });
        socket.on('coupons_req', async () => { try { socket.emit('coupons_data', { coupons: await myCoupons(username), now: Date.now() }); } catch (e) { /* */ } });
    }

    // ---------- képek ----------
    async function sendImg(res, id) {
        const d = await M.PartnerImgModel.findById(id).lean();
        if (!d || !d.data) return res.status(404).end();
        res.set('Content-Type', d.mime || 'image/webp');
        res.set('Cache-Control', 'public, max-age=600');
        res.end(Buffer.from(d.data.buffer || d.data));
    }
    app.get('/images/partners/:file', (req, res) => {
        const slug = String(req.params.file || '').replace(/\.webp$/, '');
        if (!SLUG_RE.test(slug)) return res.status(404).end();
        sendImg(res, 'logo:' + slug).catch(() => res.status(500).end());
    });
    app.get('/images/items/partner/:file', (req, res) => {
        const key = String(req.params.file || '').replace(/\.webp$/, '');
        if (!/^pt_[a-z0-9_]{1,40}$/.test(key)) return res.status(404).end();
        sendImg(res, 'item:' + key).catch(() => res.status(500).end());
    });
    function parseImg(dataUrl) {
        const m = /^data:(image\/(?:png|webp|jpeg));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
        if (!m) return { error: 'Csak PNG, WEBP vagy JPG kép tölthető fel.' };
        const data = Buffer.from(m[2], 'base64');
        if (!data.length || data.length > MAX_IMG_BYTES) return { error: 'A kép túl nagy (legfeljebb 400 KB).' };
        return { mime: m[1], data };
    }

    // ---------- a pultos oldala (bejelentkezés nélkül, a titkos kulccsal) ----------
    const hits = new Map(); // ip -> { t, n } – próbálgatás ellen
    function limited(req) {
        const ip = req.ip || 'x', now = Date.now(), h = hits.get(ip);
        if (!h || now - h.t > 60000) { hits.set(ip, { t: now, n: 1 }); if (hits.size > 5000) hits.clear(); return false; }
        h.n += 1; return h.n > 40;
    }
    function partnerByKey(slug, key) {
        const p = partners.get(String(slug || ''));
        if (!p || !p.key || typeof key !== 'string' || key.length !== p.key.length) return null;
        return crypto.timingSafeEqual(Buffer.from(key), Buffer.from(p.key)) ? p : null;
    }
    function partnerStats(p) {
        const s = p.stats || {};
        return { loots: s.loots || 0, visits: s.visits || 0, coupons: s.coupons || 0, used: s.used || 0 };
    }
    app.get('/partner/:slug', (req, res) => res.sendFile(require('path').join(__dirname, 'public', 'partner.html')));
    app.post('/api/partner/:slug', async (req, res) => {
        try {
            if (limited(req)) return res.status(429).json({ success: false, message: 'Túl sok próbálkozás. Várj egy percet!' });
            await ready;
            const b = req.body || {};
            const p = partnerByKey(req.params.slug, b.key);
            if (!p) return res.status(403).json({ success: false, message: 'Hibás link. Kérd el újra a játék üzemeltetőjétől!' });
            const info = { name: p.name, logo: p.logoT ? `/images/partners/${p._id}.webp?v=${p.logoT}` : null, stats: partnerStats(p) };
            if (b.action === 'info') return res.json({ success: true, ...info });
            const code = String(b.code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
            if (!COUPON_RE.test(code)) return res.json({ success: false, ...info, message: 'A kupon kódja 8 karakter (betűk és számok).' });
            const c = await M.CouponModel.findById(code).lean();
            if (!c || c.partner !== p._id) return res.json({ success: false, ...info, message: 'Ilyen kupon nincs ennél a helynél.' });
            const now = Date.now();
            if (c.used) return res.json({ success: false, ...info, message: `Ezt a kupont már beváltották: ${new Date(c.used).toLocaleString('hu-HU', { timeZone: 'Europe/Budapest' })}.` });
            if (c.exp <= now) return res.json({ success: false, ...info, message: 'Ez a kupon lejárt.' });
            const coupon = { code, text: c.text, exp: c.exp, user: c.user };
            if (b.action !== 'redeem') return res.json({ success: true, ...info, valid: true, coupon });
            const r = await M.CouponModel.updateOne({ _id: code, used: 0, exp: { $gt: now } }, { $set: { used: now } });
            if (!r.modifiedCount) return res.json({ success: false, ...info, message: 'Ezt a kupont közben beváltották.' });
            await bump(p._id, 'used');
            Admin.logEvent('partner_coupon_used', c.user, { partner: p._id, code });
            const e = activePlayers && activePlayers[c.user];
            if (e && io) io.to(e.socketId).emit('coupon_used', { code, partnerName: p.name });
            res.json({ success: true, ...info, stats: partnerStats(p), redeemed: true, coupon });
        } catch (e) { console.error('Partner kupon hiba:', e.message); res.status(500).json({ success: false, message: 'Hiba történt. Próbáld újra!' }); }
    });

    // ---------- admin ----------
    function adminView(p) {
        return { id: p._id, name: p.name || '', desc: p.desc || '', hours: p.hours || '', city: p.city || '', active: !!p.active, live: isLive(p),
            season: p.season || null, lat: Number.isFinite(p.lat) ? p.lat : null, lng: Number.isFinite(p.lng) ? p.lng : null, r: p.r || DEFAULT_RADIUS,
            empty: Number.isFinite(p.empty) ? p.empty : 0.25, wiki: !!p.wiki, coupon: p.coupon || { on: false, text: '', chance: 0.05, perWeek: 1, days: 7 },
            items: (p.items || []).map(it => ({ ...it, key: itemKey(p._id, it.id), img: it.imgT ? `/images/items/partner/${itemKey(p._id, it.id)}.webp?v=${it.imgT}` : null })),
            logo: p.logoT ? `/images/partners/${p._id}.webp?v=${p.logoT}` : null, staffLink: `/partner/${p._id}#${p.key}`, stats: partnerStats(p), t: p.t };
    }
    async function adminList() {
        await ready;
        const list = [...partners.values()].sort((a, b) => (a.t || 0) - (b.t || 0));
        return { partners: list.map(adminView) };
    }
    async function save(slug, set) {
        await M.PartnerModel.updateOne({ _id: slug }, { $set: set });
        await reload();
        broadcast();
    }
    async function adminAction(admin, a) {
        await ready;
        a = a || {};
        if (a.action === 'create') {
            const slug = str(a.id, 30).toLowerCase();
            if (!SLUG_RE.test(slug)) return { error: 'Az azonosító 2–30 karakter: kisbetű, szám, kötőjel (pl. tortuga).' };
            if (partners.has(slug)) return { error: 'Ilyen azonosítójú partner már van.' };
            const name = str(a.name, 40); if (!name) return { error: 'Add meg a partner nevét!' };
            await M.PartnerModel.create({ _id: slug, name, desc: '', hours: '', city: '', active: false, season: null, lat: null, lng: null, r: DEFAULT_RADIUS,
                empty: 0.25, wiki: false, items: [], coupon: { on: false, text: '', chance: 0.05, perWeek: 1, days: 7 }, key: rnd(24, ALPHA.toLowerCase() + '23456789'), stats: {}, t: Date.now() });
            await reload();
            return { message: `Partner létrehozva: ${name}. Állítsd be a helyét, a tárgyait és a logóját, aztán kapcsold be.`, id: slug };
        }
        const p = partners.get(str(a.id, 30));
        if (!p) return { error: 'Nincs ilyen partner.' };
        if (a.action === 'update') {
            const set = {};
            if (a.name !== undefined) { const n = str(a.name, 40); if (!n) return { error: 'A név nem lehet üres.' }; set.name = n; }
            if (a.desc !== undefined) set.desc = str(a.desc, 300);
            if (a.hours !== undefined) set.hours = str(a.hours, 80);
            if (a.city !== undefined) set.city = str(a.city, 40);
            if (a.active !== undefined) set.active = !!a.active;
            if (a.wiki !== undefined) set.wiki = !!a.wiki;
            if (a.r !== undefined) set.r = Math.round(clamp(a.r, 20, 300, DEFAULT_RADIUS));
            if (a.empty !== undefined) set.empty = clamp(a.empty, 0, 0.9, 0.25);
            if (a.season !== undefined) {
                if (!a.season || (!a.season.from && !a.season.to)) set.season = null;
                else if (MMDD_RE.test(a.season.from) && MMDD_RE.test(a.season.to)) set.season = { from: a.season.from, to: a.season.to };
                else return { error: 'A szezon formátuma: HH-NN (pl. 05-01 és 09-30).' };
            }
            if (a.lat !== undefined) {
                const lat = Number(a.lat), lng = Number(a.lng);
                if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return { error: 'Hibás koordináta.' };
                set.lat = lat; set.lng = lng;
            }
            if (a.coupon !== undefined) {
                const c = a.coupon || {};
                const text = str(c.text, 80);
                if (c.on && !text) return { error: 'A kuponhoz írd be, mit ad (pl. „-10% egy limonádéra”).' };
                set.coupon = { on: !!c.on, text, chance: clamp(c.chance, 0, 1, 0.05), perWeek: Math.round(clamp(c.perWeek, 1, 7, 1)), days: Math.round(clamp(c.days, 1, 60, 7)) };
            }
            if (set.active && !Number.isFinite(set.lat !== undefined ? set.lat : p.lat)) return { error: 'Előbb add meg a partner helyét!' };
            if (!Object.keys(set).length) return { error: 'Nincs mit menteni.' };
            await save(p._id, set);
            return { message: 'Mentve.' };
        }
        if (a.action === 'logo') {
            const img = parseImg(a.img); if (img.error) return img;
            const t = Date.now();
            await M.PartnerImgModel.updateOne({ _id: 'logo:' + p._id }, { $set: { mime: img.mime, data: img.data, t } }, { upsert: true });
            await save(p._id, { logoT: t });
            return { message: 'Logó feltöltve.' };
        }
        if (a.action === 'item') {
            const items = (p.items || []).slice();
            const it = a.item || {};
            const name = str(it.name, 40); if (!name) return { error: 'Add meg a tárgy nevét!' };
            let cur = it.id ? items.find(x => x.id === it.id) : null;
            if (!cur) {
                if (items.length >= MAX_ITEMS) return { error: `Legfeljebb ${MAX_ITEMS} tárgya lehet egy partnernek.` };
                cur = { id: rnd(5, 'abcdefghjkmnpqrstuvwxyz23456789') }; items.push(cur);
            }
            Object.assign(cur, { name, type: ITEM_TYPES.includes(it.type) ? it.type : 'food', desc: str(it.desc, 80),
                hunger: Math.round(clamp(it.hunger, 0, 100, 0)), thirst: Math.round(clamp(it.thirst, 0, 100, 0)), hp: Math.round(clamp(it.hp, 0, 50, 0)),
                fatigue: -Math.round(clamp(it.energy, 0, 50, 0)), weight: clamp(it.weight, 0.05, 5, 0.3), w: clamp(it.w, 0.1, 100, 10) });
            if (!cur.hunger && !cur.thirst && !cur.hp && !cur.fatigue) return { error: 'Adj a tárgynak legalább egy hatást (éhség, szomjúság, élet vagy energia)!' };
            if (it.img) {
                const img = parseImg(it.img); if (img.error) return img;
                cur.imgT = Date.now();
                await M.PartnerImgModel.updateOne({ _id: 'item:' + itemKey(p._id, cur.id) }, { $set: { mime: img.mime, data: img.data, t: cur.imgT } }, { upsert: true });
            }
            await save(p._id, { items });
            return { message: `Tárgy mentve: ${name}.` };
        }
        if (a.action === 'item_remove') {
            // a tárgy a zsákmányból kikerül, de a játékosoknál lévő darabok megmaradnak (a tárgyadatbázisban marad)
            const items = (p.items || []).filter(x => x.id !== a.itemId);
            await save(p._id, { items });
            return { message: 'A tárgy kikerült a partner zsákmányából.' };
        }
        if (a.action === 'newkey') {
            await save(p._id, { key: rnd(24, ALPHA.toLowerCase() + '23456789') });
            return { message: 'Új pultos link készült. A régi link már nem működik.' };
        }
        return { error: 'Ismeretlen művelet.' };
    }

    // ---------- wiki ----------
    function wikiList() {
        return live().filter(p => p.wiki).map(p => ({ id: p._id, name: p.name, desc: p.desc || '', hours: p.hours || '', city: p.city || '',
            logo: p.logoT ? `/images/partners/${p._id}.webp?v=${p.logoT}` : null, coupon: !!(p.coupon && p.coupon.on), r: p.r || DEFAULT_RADIUS,
            season: p.season || null, items: (p.items || []).map(it => itemKey(p._id, it.id)).filter(k => itemDatabase[k]) }));
    }

    return { ready, attach, isHidden, filterCell, byBuilding, liveByBuilding, userLock, userLocks, lockFor, leftGet, leftSet, leftAdd, zoneAt, rollLoot, rollCoupon, onLoot, myCoupons, adminList, adminAction, wikiList, clientData, models: M };
}

module.exports = { setup, COUPON_RE };
