// teams.js
// CSAPATOK (v0.1.22): címer, csapatkereső, jelentkezés, vezető / helyettes / tag szerepek, kezelőfelület
// (jelentkezők, tagok aktivitása), heti csapatküldetések, csapat-csevegés, hirdetőtábla, napló, admin nézet.
// A social.js indítja (setup), a socket-eseményeket is ő köti be (attach).
'use strict';
const { ftx } = require('./public/js/money.js'); // forint kijelzés (v0.1.53)
const crypto = require('crypto');
const T = require('./public/js/teams');
const TB = require('./public/js/teambase'); // csapatbázis és képességfa (v0.1.71)
const Market = require('./market');           // tárgyak értéke az érdemhez (v0.1.133)

const NAME_RE = /^[\p{L}\p{N} ._-]{3,24}$/u;
const TAG_RE = /^[A-Z0-9ÁÉÍÓÖŐÚÜŰ]{2,4}$/;
const CHAT_MAX = 80, LOG_MAX = 40, REQ_MAX = 30, APPS_MAX = 3;
const Prices = require('./public/js/prices');
const BANK_LOG_MAX = 40, DEPOSIT_MIN = 10, REROLL_MAX = 3; // csapatkassza (v0.1.23)
const KINDS = Object.keys(T.QUESTS);

function makeModel() {
    const mongoose = require('mongoose');
    const Mixed = mongoose.Schema.Types.Mixed;
    const team = new mongoose.Schema({
        _id: String, name: String, tag: String, owner: String, officers: [String], members: [String], invites: [String],
        requests: Mixed, emblem: Mixed, desc: String, board: Mixed, mode: String, minLevel: Number, t: Number,
        week: String, prog: Mixed, qdone: Mixed, allDone: Boolean, contrib: Mixed, joined: Mixed,
        chat: Mixed, log: Mixed, stats: Mixed, bank: Number, bankLog: Mixed, free: Mixed, kinds: Mixed, rerolls: Number,
        upgrades: Mixed, stash: Mixed, inbound: Mixed /* v0.1.254: futárral érkező felajánlások */, // csapatkassza fejlesztései: közös raktár, csapatbónusz (v0.1.60)
        boosts: Mixed,                 // 24 órás csapatakciók (v0.1.69)
        base: Mixed, tp: Number, skills: Mixed, // csapatbázis, csapatpont, képességfa (v0.1.71)
        merit: Mixed, shopA: Mixed, m133: Boolean, // érdem, gyári csapatbolt, a v0.1.133-as átállás jelzője
        meters: Number, done: Boolean // régi (v0.1.21) mezők: az első heti váltáskor átvesszük őket
    });
    return mongoose.models.SurvivalTeam || mongoose.model('SurvivalTeam', team);
}

// CSAPAT-CSEVEGÉS ARCHÍVUM (v0.1.26.5): minden üzenet külön is megmarad, így a játékban és az adminban is sokkal visszább olvasható.
// A csapat dokumentumában csak az utolsó CHAT_MAX üzenet van (gyors betöltés), a régebbiek innen jönnek, lapozva.
function makeChatModel() {
    const mongoose = require('mongoose');
    const s = new mongoose.Schema({ _id: String, team: { type: String, index: true }, t: { type: Number, index: true }, from: String, text: String, del: Boolean });
    return mongoose.models.SurvivalTeamChat || mongoose.model('SurvivalTeamChat', s);
}
const HIST_PAGE = 100, HIST_PAGE_ADMIN = 300;

function setup(ctx) {
    const { PlayerModel, activePlayers, Admin, weekKey, seasonMonth, reward, notify, emitTo, withPlayer, sendPlayerState } = ctx;
    const prices = () => (Admin.gamePrices ? Admin.gamePrices() : Prices.normalize(null));
    const prem = () => (ctx.premium ? ctx.premium() : null);
    const TeamModel = ctx.TeamModel || makeModel();
    const ChatModel = ctx.ChatModel || makeChatModel();
    const backfilled = new Set();
    // v0.1.153: a csapat-csevegés 1 év után törlődik (az adatkezelési tájékoztató szerint), 6 óránként takarítunk
    const CHAT_KEEP_MS = 365 * 24 * 3600 * 1000;
    const chatCleanup = () => { const cut = Date.now() - CHAT_KEEP_MS; ChatModel.deleteMany({ t: { $lt: cut } }).catch(() => { }); TeamModel.updateMany({}, { $pull: { chat: { t: { $lt: cut } } } }).catch(() => { }); };
    { const t1 = setTimeout(chatCleanup, 60 * 1000), t2 = setInterval(chatCleanup, 6 * 3600 * 1000); if (t1.unref) t1.unref(); if (t2.unref) t2.unref(); }
    // a régi (archívum előtti) üzeneteket egyszer átmásoljuk az archívumba
    async function backfill(id) {
        if (backfilled.has(id)) return; backfilled.add(id);
        try {
            const d = await TeamModel.findById(id).lean(); if (!d || !Array.isArray(d.chat) || !d.chat.length) return;
            const have = new Set((await ChatModel.find({ team: id }, { _id: 1 }).lean()).map(x => x._id));
            for (const m of d.chat) if (m && m.id && !have.has(m.id)) await ChatModel.create({ _id: m.id, team: id, t: m.t, from: m.from, text: m.text, del: false }).catch(() => { });
        } catch (e) { backfilled.delete(id); }
    }
    // régebbi üzenetek: a `before` időpont előttiek, a legújabbtól visszafelé `limit` darab; időrendben adjuk vissza
    async function history(id, before, limit) {
        await backfill(id);
        const q = { team: id, del: { $ne: true } }; if (Number(before) > 0) q.t = { $lt: Number(before) };
        const rows = await ChatModel.find(q).sort({ t: -1 }).limit(limit + 1).lean();
        const more = rows.length > limit;
        return { list: rows.slice(0, limit).reverse().map(m => ({ id: m._id, t: m.t, from: m.from, text: m.text })), more };
    }
    const isStaff = (n) => (Admin.isStaffName ? Admin.isStaffName(n) : false);
    // a stáb csapata (a vezetője stábtag): csak a stáb látja, csak stábtag lehet benne, a ranglistán sincs
    const staffTeam = (t) => !!t && isStaff(t.owner);
    const STAFF_ONLY = 'A stáb csapatába csak stábtag kerülhet.';

    // ---------- csapatonként sorban futó módosítás (nincs két egyszerre futó írás ugyanarra a csapatra) ----------
    const locks = new Map();
    // CSAPATKASSZA FEJLESZTÉSEI (v0.1.60): közös raktár (20/40/60 hely) és csapatbónusz (+10/+20% csapatküldetés-jutalom)
    const UPG = {
        stash: [{ price: 1000, slots: 20 }, { price: 2500, slots: 40 }, { price: 5000, slots: 60 }],
        bonus: [{ price: 1500, pct: 10 }, { price: 4000, pct: 20 }],
        // v0.1.69: tartós tagbónuszok (minden tagra, mindenhol érvényes)
        xp: [{ price: 2000, pct: 3 }, { price: 5000, pct: 6 }, { price: 10000, pct: 10 }],      // több XP mindenből
        loot: [{ price: 2500, pct: 5 }, { price: 6000, pct: 10 }],                             // kevesebb üres épület
        discount: [{ price: 1500, pct: 10 }, { price: 4000, pct: 20 }],                        // olcsóbb szolgáltatások
        members: [{ price: 5000, max: 20 }, { price: 12000, max: 25 }, { price: 24000, max: 30 }] // v0.1.87: nagyobb létszám (500 000 / 1 200 000 / 2 400 000 Ft)
    };
    const UPG_KINDS = Object.keys(UPG);
    const UPG_NAME = { stash: 'Közös raktár', bonus: 'Csapatbónusz', xp: 'Közös tapasztalat', loot: 'Felderítő hálózat', discount: 'Törzsvendég kártya', members: 'Tábori létszám' };
    // v0.1.69: 24 órás csapatakciók a kasszából (újra megvéve meghosszabbodik, legfeljebb 3 napra előre)
    const BOOSTS = {
        feast: { name: 'Lakoma', price: 300, hours: 24, needs: 25, desc: 'az éhség és a szomjúság 25%-kal lassabban fogy' },
        camp: { name: 'Edzőtábor', price: 500, hours: 24, xp: 15, desc: '+15% XP mindenből' },
        luck: { name: 'Szerencsenap', price: 500, hours: 24, loot: 10, desc: '10%-kal kevesebb üres épület' }
    };
    const BOOST_MAX_MS = 72 * 3600000;
    // a tagok bónuszai memóriában (a szerver minden XP-nél, átkutatásnál, fizetésnél kérdezi, ezért nem várhat az adatbázisra)
    const perkCache = new Map();
    const perkRaw = (t) => { const sk = TB.skillPerks(t.skills); return { xp: (t.upgrades.xp ? UPG.xp[t.upgrades.xp - 1].pct : 0) + sk.xp, loot: (t.upgrades.loot ? UPG.loot[t.upgrades.loot - 1].pct : 0) + sk.loot,
        discount: (t.upgrades.discount ? UPG.discount[t.upgrades.discount - 1].pct : 0) + sk.discount, needs: sk.needs, fatigue: sk.fatigue, boosts: { ...t.boosts },
        base: null }; }; // v0.1.133: a bázison nincs már gyengélkedő / műhely
    const NO_PERKS = { xp: 0, loot: 0, needs: 0, discount: 0, fatigue: 0, base: null };
    function perksNow(raw) {
        if (!raw) return NO_PERKS;
        const n = Date.now(), on = (k) => (raw.boosts[k] || 0) > n;
        return { xp: raw.xp + (on('camp') ? BOOSTS.camp.xp : 0), loot: raw.loot + (on('luck') ? BOOSTS.luck.loot : 0), needs: Math.min(60, (raw.needs || 0) + (on('feast') ? BOOSTS.feast.needs : 0)),
            discount: Math.min(40, raw.discount), fatigue: Math.min(40, raw.fatigue || 0), base: raw.base };
    }
    const stashSlots = (t) => (t.upgrades.stash ? UPG.stash[t.upgrades.stash - 1].slots : 0) + TB.storageSlots(t.base); // + a bázis csapattárolója (v0.1.71)
    const maxOf = (t) => (t && t.upgrades && t.upgrades.members ? UPG.members[t.upgrades.members - 1].max : T.MAX); // v0.1.87
    const bonusMult = (t) => 1 + (t.upgrades.bonus ? UPG.bonus[t.upgrades.bonus - 1].pct : 0) / 100;
    const boosted = (r, t) => { const m = bonusMult(t); return m === 1 ? r : { ...r, xp: Math.round((r.xp || 0) * m), money: Math.round((r.money || 0) * m) }; };
    function withTeam(id, fn) {
        const prev = locks.get(id) || Promise.resolve();
        const run = prev.catch(() => { }).then(async () => {
            const doc = await TeamModel.findById(id).lean();
            if (!doc) { const o = await fn(null); return { t: null, out: o && (o.__nosave || o.__delete) ? o.value : o }; }
            const t = normalize(doc);
            const out = await fn(t);
            if (out && out.__delete) { await TeamModel.deleteOne({ _id: id }); perkCache.delete(String(id)); return { t: null, out: out.value }; }
            if (!(out && out.__nosave)) {
                const { _id, __v, meters, done, ...rest } = t;
                await TeamModel.updateOne({ _id: id }, { $set: rest });
            }
            perkCache.set(String(id), perkRaw(t));
            return { t, out: out && (out.__nosave || out.__delete) ? out.value : out };
        });
        locks.set(id, run.finally(() => { if (locks.get(id) === run) locks.delete(id); }).catch(() => { })); // v0.1.129: a kezeletlen hiba eddig leállította a szervert (502)
        return run;
    }
    const nosave = (value) => ({ __nosave: true, value });

    function normalize(d) {
        const t = { ...d };
        t.members = Array.isArray(t.members) ? t.members : [];
        t.officers = (Array.isArray(t.officers) ? t.officers : []).filter(n => t.members.includes(n) && n !== t.owner);
        t.invites = Array.isArray(t.invites) ? t.invites : [];
        t.requests = Array.isArray(t.requests) ? t.requests : [];
        t.emblem = T.normEmblem(t.emblem);
        t.desc = typeof t.desc === 'string' ? t.desc : '';
        t.board = t.board && typeof t.board === 'object' && t.board.text ? t.board : null;
        t.mode = T.MODES.some(m => m.key === t.mode) ? t.mode : 'request';
        t.minLevel = Math.max(1, Math.min(99, Math.floor(Number(t.minLevel) || 1)));
        t.joined = t.joined && typeof t.joined === 'object' ? t.joined : {};
        t.chat = Array.isArray(t.chat) ? t.chat : [];
        t.log = Array.isArray(t.log) ? t.log : [];
        t.stats = t.stats && typeof t.stats === 'object' ? t.stats : { quests: 0, weeks: 0, km: 0 };
        t.bank = Math.max(0, Math.floor(Number(t.bank) || 0));
        t.bankLog = Array.isArray(t.bankLog) ? t.bankLog : [];
        t.free = t.free && typeof t.free === 'object' ? t.free : {}; // melyik ingyenes első alkalmat használták már el
        t.rerolls = Math.max(0, Math.floor(Number(t.rerolls) || 0));
        t.upgrades = Object.fromEntries(UPG_KINDS.map(k => [k, Math.max(0, Math.min(UPG[k].length, Math.floor(Number(t.upgrades && t.upgrades[k]) || 0)))]));
        t.boosts = Object.fromEntries(Object.keys(BOOSTS).map(k => [k, Math.max(0, Math.floor(Number(t.boosts && t.boosts[k]) || 0))]));
        // csapatbázis és képességfa (v0.1.71); a csapatpont induláskor a már kész csapatküldetések száma
        // v0.1.133: a bázis = gyülekezőhely (lat/lng, ha kijelölték) + a csapattároló szintje (hely nélkül is lehet)
        { const hasLoc = t.base && typeof t.base.lat === 'number' && typeof t.base.lng === 'number', st = t.base ? TB.level(t.base, 'storage') : 0;
          t.base = t.base && (hasLoc || st) ? { ...(hasLoc ? { lat: t.base.lat, lng: t.base.lng } : {}), at: Number(t.base.at) || 0, movedAt: Number(t.base.movedAt) || 0,
                levels: Object.fromEntries(Object.keys(TB.STRUCT).map(k => [k, TB.level(t.base, k)])) } : null; }
        // érdem: { név: { p: elkölthető, total: összes valaha, day: 'YYYY-MM-DD', dn: aznapi felajánlás-érdem } }
        t.merit = t.merit && typeof t.merit === 'object' ? Object.fromEntries(Object.entries(t.merit).filter(([n]) => t.members.includes(n)).map(([n, m]) => [n, { p: Math.max(0, Math.floor(Number(m && m.p) || 0)), total: Math.max(0, Math.floor(Number(m && m.total) || 0)), day: String((m && m.day) || ''), dn: Math.max(0, Math.floor(Number(m && m.dn) || 0)), don: cleanDon(m && m.don) }])) : {};
        t.shopA = t.shopA && typeof t.shopA === 'object' ? { week: String(t.shopA.week || ''), stock: t.shopA.stock && typeof t.shopA.stock === 'object' ? t.shopA.stock : {}, bought: t.shopA.bought && typeof t.shopA.bought === 'object' ? t.shopA.bought : {} } : { week: '', stock: {}, bought: {} };
        if (t.shopA) { const ob = (o) => o && typeof o === 'object' ? o : {}; const src = (d && d.shopA) || {}; t.shopA.extra = ob(t.shopA.extra || src.extra); t.shopA.ord = ob(t.shopA.ord || src.ord); } // v0.1.136: utánrendelt készlet
        t.tp = Number.isFinite(Number(t.tp)) && t.tp !== null ? Math.max(0, Math.floor(Number(t.tp))) : Math.max(0, Math.floor(Number(t.stats && t.stats.quests) || 0));
        t.skills = Object.fromEntries(Object.keys(TB.SKILLS).map(k => [k, TB.skillLevel(t.skills, k)]));
        t.stash = Array.isArray(t.stash) ? t.stash.filter(x => x && typeof x.key === 'string' && x.count > 0) : [];
        // v0.1.254: a menedékből felajánlott tárgy előbb úton van; ha megérkezett, bekerül a boltba (mindig ugyanabban a sorrendben, így az indexek egyeznek)
        t.inbound = Array.isArray(t.inbound) ? t.inbound.filter(x => x && x.slot && typeof x.slot.key === 'string' && x.slot.count > 0) : [];
        if (t.inbound.length) { const now = Date.now(); t.inbound.filter(x => x.at <= now).forEach(x => { if (!mergeInto(t.stash, x.slot)) t.stash.push(x.slot); }); t.inbound = t.inbound.filter(x => x.at > now); }
        if (!t.prog || typeof t.prog !== 'object') { // átállás a régi heti séta-célról
            t.prog = { walk: Number(t.meters) || 0 };
            t.qdone = { walk: !!t.done };
        }
        t.qdone = t.qdone && typeof t.qdone === 'object' ? t.qdone : {};
        t.contrib = t.contrib && typeof t.contrib === 'object' ? t.contrib : {};
        freshWeek(t);
        return t;
    }
    function freshWeek(t) {
        const wk = weekKey(Date.now());
        if (t.week === wk) return t;
        if (t.week) { t.stats.weeks = (t.stats.weeks || 0) + 1; }
        t.week = wk; t.prog = {}; t.qdone = {}; t.allDone = false; t.contrib = {}; t.kinds = null; t.rerolls = 0;
        return t;
    }
    const kindsOf = (t) => (Array.isArray(t.kinds) && t.kinds.length === 3 ? t.kinds : T.questKinds(t._id, t.week));
    const addBank = (t, amount, who, what) => {
        t.bank = Math.max(0, t.bank + amount);
        t.bankLog.push({ t: Date.now(), who, amount, what }); if (t.bankLog.length > BANK_LOG_MAX) t.bankLog = t.bankLog.slice(-BANK_LOG_MAX);
    };
    // ÉRDEM (v0.1.133): withTeam-en belül hívd. capped: a felajánlásért járó érdemre napi felső határ van.
    const today = () => new Date(Date.now() + 3600000).toISOString().slice(0, 10);
    // v0.1.134: amit valaki felajánlott, azt annyi érdemért veheti vissza, amennyit kapott érte (így a raktár tárolóként is használható)
    function cleanDon(d) { const o = {}; if (d && typeof d === 'object') Object.entries(d).slice(0, 200).forEach(([k, v]) => { const n = Math.floor(Number(v && v.n) || 0), m = Math.max(0, Number(v && v.m) || 0); if (n > 0) o[k] = { n, m }; }); return o; }
    function takeCost(t, name, slot) {
        const cnt = Math.max(1, slot.count || 1), full = worth(slot) * TB.MERIT.TAKE_PCT, unit = full / cnt;
        const d = name && t.merit[name] && t.merit[name].don && t.merit[name].don[slot.key];
        if (!d || !d.n) return { cost: Math.max(1, Math.ceil(full)), own: 0, ownCost: 0 };
        const own = slot.kg ? (d.n >= 1 ? cnt : 0) : Math.min(cnt, d.n), ownCost = Math.ceil(own * d.m / d.n);
        return { cost: ownCost + Math.ceil((cnt - own) * unit), own, ownCost };
    }
    function addMerit(t, name, n, capped) {
        if (!name || !t.members.includes(name)) return 0;
        const m = t.merit[name] = t.merit[name] || { p: 0, total: 0, day: '', dn: 0 };
        let add = Math.max(0, Math.floor(n));
        if (capped) { if (m.day !== today()) { m.day = today(); m.dn = 0; } if (TB.MERIT.DAY_CAP > 0) add = Math.min(add, Math.max(0, TB.MERIT.DAY_CAP - m.dn)); m.dn += add; }
        m.p += add; m.total += add; return add;
    }
    const meritOf = (t, name) => (t.merit[name] || { p: 0, total: 0 });
    // a gyári bolt heti kínálata (a csapatbolt szintje: 1 + a Közös raktár fejlesztés szintje)
    const shopLevel = (t) => Math.min(4, 1 + (t.upgrades.stash || 0));
    function shopFresh(t) {
        const wk = weekKey(Date.now());
        if (t.shopA.week === wk) return;
        const lvl = shopLevel(t), winter = (() => { try { return require('./public/js/winter').active(Date.now()); } catch (e) { return false; } })();
        t.shopA = { week: wk, stock: Object.fromEntries(TB.SHOP.filter(x => !x.winter || winter).map(x => [x.key, x.stock[lvl - 1] || 0])), bought: {}, extra: {}, ord: {} };
    }
    // v0.1.136: utánrendelés – a vezető/helyettes a kasszából rendelhet egy tárgyból; adagonként az érték kétszerese; a heti alapkészletnyi a felső határ
    const orderUnit = (x) => Math.max(1, Math.ceil(2 * worth({ key: x.key, count: x.n })));
    const orderMax = (t, x) => Math.max(0, (x.stock[shopLevel(t) - 1] || 0) - (t.shopA.ord[x.key] || 0));
    async function shopOrder(id, username, key, count) {
        const x = TB.SHOP.find(q => q.key === key); if (!x) return { error: 'Nincs ilyen áru.' };
        const r = await withTeam(id, (t) => {
            if (!t) return nosave({ error: 'Nem vagy csapatban.' });
            if (!isLeader(t, username)) return nosave({ error: 'Utánrendelni csak a vezető és a helyettes tud.' });
            shopFresh(t);
            if (t.shopA.stock[key] === undefined) return nosave({ error: 'Ez az áru most nincs a kínálatban.' });
            const max = orderMax(t, x), n = Math.max(1, Math.min(max, Math.floor(Number(count) || 0)));
            if (max <= 0) return nosave({ error: (x.stock[shopLevel(t) - 1] || 0) ? 'Ebből a héten már nem rendelhettek többet.' : 'Ezt a bolt ezen a szintjén még nem lehet rendelni.' });
            const cost = orderUnit(x) * n;
            if (t.bank < cost) return nosave({ error: `Ehhez ${(cost * 100).toLocaleString('hu-HU')} Ft kell a kasszában.` });
            addBank(t, -cost, username, `utánrendelés: ${n} × ${x.n > 1 ? x.n + ' ' : ''}${(ctx.itemDatabase[key] || {}).name || key}`);
            t.shopA.extra[key] = (t.shopA.extra[key] || 0) + n; t.shopA.ord[key] = (t.shopA.ord[key] || 0) + n;
            addLog(t, `${username} utánrendelt: ${n} adag ${(ctx.itemDatabase[key] || {}).name || key}`);
            return { message: `Utánrendelve: ${n} adag. A kasszából ${(cost * 100).toLocaleString('hu-HU')} Ft fogyott.` };
        });
        if (r.t) ping(r.t);
        return r.out || { error: 'Hiba.' };
    }
    function shopView(t, name) {
        shopFresh(t);
        const mine = t.shopA.bought[name] || {};
        return { level: shopLevel(t), week: t.shopA.week, leader: isLeader(t, name), bank: t.bank, items: TB.SHOP.filter(x => t.shopA.stock[x.key] !== undefined).map(x => ({ key: x.key, n: x.n, price: x.price, left: (t.shopA.stock[x.key] || 0) + (t.shopA.extra[x.key] || 0), extra: t.shopA.extra[x.key] || 0, per: x.per, mine: mine[x.key] || 0, unit: orderUnit(x), ordMax: orderMax(t, x) })) };
    }
    // Fizetés egy csapat-szolgáltatásért (withTeam-en belül hívd): első alkalom ingyenes, utána a kasszából vagy kristállyal.
    // keys: több tétel együtt (pl. név + rövidítés); előbb mindet ellenőrzi, csak utána von le.
    async function teamCharge(t, keys, username, pay, crystalsOn) {
        const P = prices(), free = [], paid = [];
        keys.forEach(k => { if (P[k].free && !t.free[k]) free.push(k); else paid.push(k); });
        const money = paid.reduce((a, k) => a + P[k].money, 0), crystals = paid.reduce((a, k) => a + P[k].crystals, 0);
        const what = keys.map(k => P[k].name).join(' + ');
        if (paid.length && pay === 'crystal') {
            if (!crystalsOn) return { error: 'Kristállyal most nem lehet fizetni.' };
            if (!crystals) return { error: 'Ezt kristállyal nem lehet kifizetni.' };
            const r = prem() ? await prem().spendCredits(username, crystals, `Csapat: ${what}`) : { error: 'Kristállyal most nem lehet fizetni.' };
            if (!r || r.error) return { error: (r && r.error) || 'Nem sikerült a fizetés.' };
            free.forEach(k => { t.free[k] = true; });
            return { ok: true, how: `${crystals} 💎` };
        }
        if (paid.length && t.bank < money) return { error: `Ehhez ${ftx(money)} kell a csapatkasszában, most ${ftx(t.bank)} van. Bárki befizethet: Csapat fül → Csapatkassza.` };
        free.forEach(k => { t.free[k] = true; });
        if (paid.length) addBank(t, -money, username, what);
        return { ok: true, how: paid.length ? `${ftx(money)} a kasszából` : 'ingyen (első alkalom)' };
    }
    const roleOf = (t, n) => (n === t.owner ? 'owner' : t.officers.includes(n) ? 'officer' : t.members.includes(n) ? 'member' : null);
    const isLeader = (t, n) => { const r = roleOf(t, n); return r === 'owner' || r === 'officer'; };
    const addLog = (t, text) => { t.log.push({ t: Date.now(), text }); if (t.log.length > LOG_MAX) t.log = t.log.slice(-LOG_MAX); };
    const tell = (t, msg, except) => t.members.forEach(n => { if (n !== except) { emitTo(n, 'player_notice', { message: msg }); emitTo(n, 'social_ping', {}); } });
    const ping = (t) => t.members.forEach(n => emitTo(n, 'social_ping', {}));
    const leaders = (t) => [t.owner, ...t.officers];

    // ---------- a játékos csapata (gyorsítótár) ----------
    const teamOf = new Map();
    async function myTeamId(username) {
        if (teamOf.has(username)) return teamOf.get(username);
        const u = await PlayerModel.findOne({ username }, { team: 1 }).lean();
        const id = (u && u.team) || null; teamOf.set(username, id); return id;
    }
    async function setTeam(username, id) {
        teamOf.set(username, id);
        const u = await PlayerModel.findOne({ username }, { teamApps: 1 }).lean();
        const apps = (u && u.teamApps) || [];
        await PlayerModel.updateOne({ username }, id ? { team: id, teamInvites: [], teamApps: [] } : { team: null });
        if (id) for (const other of apps) if (other !== id) await withTeam(other, (o) => { if (!o) return nosave(); o.requests = o.requests.filter(r => r.name !== username); });
    }

    // ---------- heti küldetések: számlálás memóriában, percenként mentés ----------
    const pending = new Map(); // id -> { kind: n, by: { user: { kind: n } } }
    function bump(username, kind, n) {
        if (!(n > 0) || !T.QUESTS[kind]) return;
        const id = teamOf.get(username);
        if (id === undefined) { myTeamId(username).catch(() => { }); return; }
        if (!id) return;
        const p = pending.get(id) || { sum: {}, by: {} };
        p.sum[kind] = (p.sum[kind] || 0) + n;
        p.by[username] = p.by[username] || {};
        p.by[username][kind] = (p.by[username][kind] || 0) + n;
        pending.set(id, p);
    }
    function onWalk(username, meters) { bump(username, 'walk', meters); }
    // a server.js questEvent-jéből: loot / win / craft / új terület / teljesített egyéni küldetés
    function onEvent(username, kind, n) {
        const map = { loot: 'loot', win: 'win', craft: 'craft', cell: 'cells', quest: 'quests', hunt: 'hunt', fish: 'fish', herb: 'herb', chop: 'tree', cook: 'cook' };
        if (map[kind]) bump(username, map[kind], n || 1);
    }
    async function flush() {
        const list = [...pending.entries()]; pending.clear();
        for (const [id, p] of list) {
            const done = [];
            const res = await withTeam(id, (t) => {
                if (!t) return nosave();
                const kinds = kindsOf(t), n = t.members.length;
                for (const [user, by] of Object.entries(p.by)) {
                    if (!t.members.includes(user)) continue;
                    const c = t.contrib[user] = t.contrib[user] || {};
                    for (const [k, v] of Object.entries(by)) c[k] = (c[k] || 0) + v;
                    c.last = Date.now();
                }
                for (const [k, v] of Object.entries(p.sum)) {
                    t.prog[k] = (t.prog[k] || 0) + v;
                    if (k === 'walk') t.stats.km = Math.round(((t.stats.km || 0) + v / 1000) * 10) / 10;
                }
                const need = T.helpersNeeded(n), helpers = (k) => t.members.filter(m => t.contrib[m] && t.contrib[m][k] > 0).length;
                kinds.forEach(k => { if (!t.qdone[k] && (t.prog[k] || 0) >= T.target(k, n) && helpers(k) >= need) { t.qdone[k] = true; t.stats.quests = (t.stats.quests || 0) + 1; t.tp += TB.TP_QUEST; done.push(k); t.members.filter(m => t.contrib[m] && t.contrib[m][k] > 0).forEach(m => addMerit(t, m, TB.MERIT.QUEST)); addLog(t, `✅ Kész a csapatküldetés: ${T.QUESTS[k].icon} ${T.QUESTS[k].title}`); addBank(t, T.BANK_QUEST, null, `Csapatküldetés: ${T.QUESTS[k].title}`); } });
                let all = false;
                if (!t.allDone && kinds.every(k => t.qdone[k])) { t.allDone = true; all = true; t.tp += TB.TP_ALL; addLog(t, '🏆 Mind a 3 heti csapatküldetés kész!'); addBank(t, T.BANK_ALL, null, 'Mind a 3 heti csapatküldetés'); }
                if (!done.length && !all) return {};
                return { all };
            });
            const t = res.t; if (!t || (!done.length && !(res.out && res.out.all))) continue;
            // jutalom: aki a héten bármivel hozzájárult (a stáb is kap, de a ranglistán nem szerepel)
            const active = t.members.filter(n => t.contrib[n]);
            for (const k of done) {
                const q = T.QUESTS[k];
                Admin.logEvent('team_quest', t.owner, { team: t.name, kind: k, members: t.members.length, active: active.length });
                for (const n of active) {
                    const rw = boosted(q.reward, t);
                    await reward(n, rw, `🏕️ [${t.tag}] csapatküldetés kész: ${q.icon} ${q.title}!`);
                    notify(n, `🏕️ ${q.title}: kész!`, `A(z) ${t.name} teljesítette a heti csapatküldetést. Jutalmad: +${rw.xp} XP, +${ftx(rw.money)}.`);
                }
                t.members.filter(n => !t.contrib[n]).forEach(n => emitTo(n, 'player_notice', { message: `🏕️ A csapatod teljesítette: ${q.title}. Jutalmat az kap, aki a héten segített – indulj el te is!` }));
            }
            if (res.out && res.out.all) for (const n of active) await reward(n, boosted(T.ALL_BONUS, t), `🏆 [${t.tag}] mind a 3 heti csapatküldetés kész!`);
            ping(t);
        }
    }
    if (!process.env.SG_NO_TIMERS) setInterval(() => flush().catch(e => console.error('Csapat mentés hiba:', e.message)), 60000);

    // ---------- adatok a kliensnek ----------
    function questView(t) {
        const n = t.members.length;
        const need = T.helpersNeeded(n);
        return kindsOf(t).map(k => { const q = T.QUESTS[k]; return { kind: k, icon: q.icon, title: q.title, unit: q.unit, desc: q.desc, div: q.div || 1, progress: Math.round(t.prog[k] || 0), target: T.target(k, n), done: !!t.qdone[k], reward: q.reward,
            helpers: t.members.filter(m => t.contrib[m] && t.contrib[m][k] > 0).length, need }; });
    }
    function brief(t, extra) {
        return { id: t._id, name: t.name, tag: t.tag, emblem: t.emblem, members: t.members.length, max: maxOf(t), mode: t.mode, minLevel: t.minLevel, desc: t.desc, owner: t.owner, ...(extra || {}) };
    }
    async function memberRows(t) {
        const users = await PlayerModel.find({ username: { $in: t.members } }, { username: 1, avatar: 1, 'premium.frame': 1, 'premium.title': 1, 'playerData.level': 1, 'playerData.season': 1, 'playerData.lastSeen': 1, 'playerData.dead': 1 }).lean();
        const month = seasonMonth();
        return t.members.map(n => {
            const x = users.find(v => v.username === n) || {}, pd = x.playerData || {};
            const se = pd.season && pd.season.month === month ? pd.season : {};
            const c = t.contrib[n] || {};
            return { name: n, role: roleOf(t, n), level: pd.level || 1, online: !!activePlayers[n], lastSeen: activePlayers[n] ? Date.now() : (pd.lastSeen || null),
                points: se.xp || 0, joined: t.joined[n] || null, staff: isStaff(n),
                avatar: x.avatar || 'avatar1.png', frame: (x.premium && x.premium.frame) || '', title: (x.premium && x.premium.title) || '', dead: !!pd.dead, // v0.1.80: a tagkártyához
                week: { km: Math.round((c.walk || 0) / 100) / 10, loot: c.loot || 0, win: c.win || 0, cells: c.cells || 0, craft: c.craft || 0, quests: c.quests || 0, last: c.last || null, active: !!t.contrib[n] } };
        }).sort((a, b) => (a.role === 'owner' ? -1 : b.role === 'owner' ? 1 : 0) || (b.role === 'officer') - (a.role === 'officer') || b.points - a.points);
    }
    async function info(username) {
        const id = await myTeamId(username);
        const u = await PlayerModel.findOne({ username }, { teamInvites: 1, teamApps: 1 }).lean();
        const invites = [], apps = [];
        for (const tid of ((u && u.teamInvites) || []).slice(0, 5)) { const d = await TeamModel.findById(tid).lean(); if (d) invites.push(brief(normalize(d))); }
        for (const tid of ((u && u.teamApps) || []).slice(0, APPS_MAX)) { const d = await TeamModel.findById(tid).lean(); if (d) apps.push(brief(normalize(d))); }
        const base = { invites, apps, rules: { max: T.MAX, minLevel: T.MIN_LEVEL, appsMax: APPS_MAX, allBonus: T.ALL_BONUS, prices: prices(), depositMin: DEPOSIT_MIN, bankQuest: T.BANK_QUEST, bankAll: T.BANK_ALL } };
        if (!id) return { ...base, team: null };
        const doc = await TeamModel.findById(id).lean();
        if (!doc) { teamOf.set(username, null); return { ...base, team: null }; }
        const t = normalize(doc);
        const members = await memberRows(t);
        const me = roleOf(t, username);
        const lead = me === 'owner' || me === 'officer';
        return { ...base, team: {
            ...brief(t), role: me, officers: t.officers, board: t.board, week: t.week,
            quests: questView(t), allDone: !!t.allDone, members, points: members.filter(m => !m.staff).reduce((a, m) => a + m.points, 0),
            stats: t.stats, log: t.log.slice(-20).reverse(),
            requests: lead ? t.requests : [], invited: t.invites,
            bank: t.bank, bankLog: t.bankLog.slice(-15).reverse(), free: t.free, rerolls: t.rerolls, rerollMax: REROLL_MAX,
            upgrades: t.upgrades, upg: UPG, stashSlots: stashSlots(t), stashCount: t.stash.length, boosts: t.boosts, boostDefs: BOOSTS,
            base: t.base, tp: t.tp, skills: t.skills,
            merit: { ...meritOf(t, username), rank: TB.rankOf(meritOf(t, username).total), cap: TB.MERIT.DAY_CAP, today: (t.merit[username] && t.merit[username].day === today()) ? t.merit[username].dn : 0 },
            merits: Object.fromEntries(t.members.map(n => [n, { total: meritOf(t, n).total, rank: TB.rankOf(meritOf(t, n).total) }])),
            shop: shopView(t, username), stashHave: Object.fromEntries(TB.reqKeys().map(k => [k, t.stash.reduce((a, s) => a + (s.key === k ? s.count : 0), 0)])),
            chatLast: t.chat.length ? t.chat[t.chat.length - 1].t : 0
        } };
    }
    // csapat-ranglista: a tagok havi szezonpontjainak összege (a stáb pontja nem számít)
    async function board(rows) {
        // a stáb csapata (a vezetője stábtag) nem kerül a ranglistára
        const teams = (await TeamModel.find({}).lean()).map(normalize).filter(t => !isStaff(t.owner));
        const byUser = {}; rows.forEach(r => { byUser[r.name] = r; });
        return teams.map(t => ({ id: t._id, name: `[${t.tag}] ${t.name}`, tag: t.tag, emblem: t.emblem, members: t.members.length, xp: t.members.reduce((a, n) => a + ((byUser[n] && byUser[n].xp) || 0), 0), memberNames: t.members }))
            .filter(t => t.xp > 0).sort((a, b) => b.xp - a.xp);
    }

    // ---------- belépés / kilépés ----------
    async function join(username, id, how) {
        const lv = await levelOf(username);
        const r = await withTeam(id, (t) => {
            if (!t) return nosave({ error: 'Ez a csapat már nem létezik.' });
            if (staffTeam(t) && !isStaff(username)) return nosave({ error: STAFF_ONLY });
            if (t.members.includes(username)) return nosave({ error: 'Már tagja vagy.' });
            if (t.members.length >= maxOf(t)) return nosave({ error: `A csapat megtelt (${maxOf(t)} fő).` });
            t.members.push(username); t.joined[username] = Date.now();
            t.invites = t.invites.filter(x => x !== username); t.requests = t.requests.filter(x => x.name !== username);
            addLog(t, `➕ ${username} csatlakozott (${how}, ${lv}. szint)`);
            return { ok: true };
        });
        if (!r.out || r.out.error) return r.out || { error: 'Ez a csapat már nem létezik.' };
        await setTeam(username, id);
        tell(r.t, `🏕️ ${username} csatlakozott a csapathoz!`, username);
        Admin.logEvent('team_join', username, { team: r.t.name, how });
        return { ok: true, t: r.t };
    }
    async function leave(who, by) {
        const id = await myTeamId(who); if (!id) return null;
        const r = await withTeam(id, (t) => {
            if (!t) return nosave(null);
            t.members = t.members.filter(n => n !== who); t.officers = t.officers.filter(n => n !== who);
            delete t.joined[who];
            if (!t.members.length) return { __delete: true, value: { name: t.name, tag: t.tag, deleted: true } };
            if (t.owner === who) { // új vezető: a helyettes, különben a legrégebbi tag
                const next = t.officers[0] || t.members.slice().sort((a, b) => (t.joined[a] || 0) - (t.joined[b] || 0))[0];
                t.owner = next; t.officers = t.officers.filter(n => n !== next);
                addLog(t, `👑 Új vezető: ${next}`);
            }
            addLog(t, by ? `➖ ${who}-t elküldte: ${by}` : `➖ ${who} kilépett`);
            return { name: t.name, tag: t.tag };
        });
        await PlayerModel.updateOne({ username: who }, { team: null }); teamOf.set(who, null);
        if (r.t) tell(r.t, by ? `🏕️ ${who} kikerült a csapatból.` : `🏕️ ${who} kilépett a csapatból.`, who);
        if (by && r.out) { emitTo(who, 'player_notice', { message: `🏕️ Kikerültél a(z) [${r.out.tag}] csapatból.` }); emitTo(who, 'social_ping', {}); }
        Admin.logEvent('team_leave', who, { team: r.out && r.out.name, by: by || null, deleted: !!(r.out && r.out.deleted) });
        return r.out;
    }
    async function levelOf(username) {
        const a = (activePlayers[username] && activePlayers[username].level) || 0;
        const u = await PlayerModel.findOne({ username }, { 'playerData.level': 1 }).lean();
        return Math.max(a, (u && u.playerData && u.playerData.level) || 1);
    }
    const fold = (x) => String(x || '').toLocaleLowerCase('hu').normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

    // ---------- socket ----------
    const chatPushAt = new Map();
    function attach(socket, h) {
        const username = socket.data.username;
        const { ok, bad, guard, sendAll } = h;
        const R = 'social_result';
        const cOn = () => !!(prem() && prem().enabledFor && prem().enabledFor(socket.data.role));
        myTeamId(username).catch(() => { });
        const mine = async () => { const id = await myTeamId(username); return id; };

        socket.on('team_create', guard(async (d) => {
            const name = String(d.name || '').trim().replace(/\s+/g, ' '), tag = String(d.tag || '').trim().toUpperCase();
            if (await mine()) return bad(R, 'Már tagja vagy egy csapatnak.');
            if (await levelOf(username) < T.MIN_LEVEL) return bad(R, `Csapatot a ${T.MIN_LEVEL}. szinttől alapíthatsz.`);
            if (!NAME_RE.test(name)) return bad(R, 'A csapatnév 3–24 karakter: betű, szám, szóköz, pont, kötőjel.');
            if (!TAG_RE.test(tag)) return bad(R, 'A rövidítés 2–4 nagybetű vagy szám (pl. ZÓNA, ERD).');
            if (await TeamModel.findOne({ tag }).lean()) return bad(R, 'Ez a rövidítés már foglalt.');
            const all = await TeamModel.find({}, { name: 1 }).lean();
            if (all.some(x => fold(x.name) === fold(name))) return bad(R, 'Ilyen nevű csapat már van.');
            // alapítási díj a játékos saját pénzéből (az admin oldalon állítható)
            const cost = prices().team_create;
            if (cost.money > 0) {
                const pay = await withPlayer(username, (p) => {
                    if (p.dead) return { save: false, error: 'Halott túlélő nem alapíthat csapatot.' };
                    if (p.money < cost.money) return { save: false, error: `A csapat alapítása ${ftx(cost.money)}, neked ${ftx(p.money)} van.` };
                    p.money -= cost.money; return {};
                });
                if (!pay || (pay.result && pay.result.error) || pay.error) return bad(R, (pay && ((pay.result && pay.result.error) || pay.error)) || 'Nem sikerült a fizetés.');
                if (pay.p && activePlayers[username]) sendPlayerState(username, pay.p);
            }
            const id = 't' + crypto.randomBytes(5).toString('hex'), now = Date.now();
            const mode = T.MODES.some(m => m.key === d.mode) ? d.mode : 'request';
            await TeamModel.create({ _id: id, m133: true, name, tag, owner: username, officers: [], members: [username], invites: [], requests: [], emblem: T.normEmblem(d.emblem), desc: '', board: null, mode, minLevel: 1,
                t: now, week: weekKey(now), prog: {}, qdone: {}, allDone: false, contrib: {}, joined: { [username]: now }, chat: [], log: [{ t: now, text: `🏕️ ${username} megalapította a csapatot` }], stats: { quests: 0, weeks: 0, km: 0 }, bank: 0, bankLog: [], free: {}, kinds: null, rerolls: 0 });
            await setTeam(username, id);
            Admin.logEvent('team_create', username, { name, tag, cost: cost.money });
            ok(R, `🏕️ Megalapítottad: [${tag}] ${name}! Állítsd be a címert, és hívd meg a barátaidat.`); return sendAll();
        }));

        // csapatkereső: név vagy rövidítés alapján; üres keresésre a legnagyobb, még nem teli csapatok
        socket.on('team_search', guard(async (d) => {
            const q = fold(String(d.q || '').slice(0, 24));
            const u = await PlayerModel.findOne({ username }, { teamApps: 1 }).lean();
            const apps = (u && u.teamApps) || [];
            const teams = (await TeamModel.find({}).lean()).map(normalize)
                .filter(t => !staffTeam(t) || isStaff(username))
                .filter(t => !q || fold(t.name).includes(q) || fold(t.tag).includes(q))
                .sort((a, b) => (a.mode === 'invite') - (b.mode === 'invite') || (a.members.length >= maxOf(a)) - (b.members.length >= maxOf(b)) || b.members.length - a.members.length)
                .slice(0, 20);
            socket.emit('team_search_result', { q: String(d.q || ''), teams: teams.map(t => brief(t, { applied: apps.includes(t._id), full: t.members.length >= maxOf(t), km: Math.round(t.stats.km || 0), quests: t.stats.quests || 0 })) });
        }));
        // NYILVÁNOS CSAPATLAP (v0.1.85): a ranglistáról bárki megnézheti, kik vannak egy csapatban
        socket.on('team_public', guard(async (d) => {
            const doc = d && d.id ? await TeamModel.findById(String(d.id)).lean().catch(() => null) : null;
            if (!doc) return socket.emit('team_public', { error: 'Ez a csapat már nem létezik.' });
            const t = normalize(doc);
            const users = await PlayerModel.find({ username: { $in: t.members } }, { username: 1, avatar: 1, 'premium.frame': 1, 'premium.title': 1, 'playerData.level': 1, 'playerData.lastSeen': 1 }).lean();
            const by = {}; users.forEach(u => { by[u.username] = u; });
            const u = await PlayerModel.findOne({ username }, { teamApps: 1 }).lean();
            const members = t.members.map(n => { const x = by[n] || {}, pd = x.playerData || {}; return { name: n, role: roleOf(t, n), level: pd.level || 1, avatar: x.avatar || 'avatar1.png', frame: (x.premium && x.premium.frame) || '', title: (x.premium && x.premium.title) || '', online: !!activePlayers[n], staff: isStaff(n) }; })
                .sort((a, b) => ({ owner: 0, officer: 1 }[a.role] ?? 2) - ({ owner: 0, officer: 1 }[b.role] ?? 2) || b.level - a.level);
            socket.emit('team_public', { team: brief(t, { km: Math.round(t.stats.km || 0), quests: t.stats.quests || 0, full: t.members.length >= maxOf(t), applied: ((u && u.teamApps) || []).includes(t._id), mine: t.members.includes(username) }), members });
        }));
        // jelentkezés: nyitott csapatba azonnal belép, jelentkezősbe kérelem megy, zártba nem lehet
        socket.on('team_apply', guard(async (d) => {
            if (await mine()) return bad(R, 'Már tagja vagy egy csapatnak. Előbb lépj ki belőle.');
            const id = String(d.id || ''), msg = String(d.msg || '').trim().slice(0, 120);
            const doc = await TeamModel.findById(id).lean(); if (!doc) return bad(R, 'Ez a csapat már nem létezik.');
            const t0 = normalize(doc), lv = await levelOf(username);
            if (staffTeam(t0) && !isStaff(username)) return bad(R, 'Ez a csapat már nem létezik.');
            if (t0.mode === 'invite' && !t0.invites.includes(username)) return bad(R, 'Ez zárt csapat: csak meghívóval lehet belépni.');
            if (lv < t0.minLevel) return bad(R, `Ehhez a csapathoz legalább ${t0.minLevel}. szint kell.`);
            if (t0.members.length >= maxOf(t0)) return bad(R, 'A csapat megtelt.');
            if (t0.mode === 'open' || t0.invites.includes(username)) {
                const r = await join(username, id, t0.mode === 'open' ? 'nyitott csapat' : 'meghívó');
                if (r.error) return bad(R, r.error);
                ok(R, `🏕️ Csatlakoztál: [${r.t.tag}] ${r.t.name}!`); return sendAll();
            }
            const u = await PlayerModel.findOne({ username }, { teamApps: 1 }).lean();
            const apps = ((u && u.teamApps) || []).filter(x => x !== id);
            if (apps.length >= APPS_MAX) return bad(R, `Egyszerre legfeljebb ${APPS_MAX} csapathoz jelentkezhetsz. Vond vissza valamelyiket.`);
            const r = await withTeam(id, (t) => {
                if (!t) return nosave({ error: 'Ez a csapat már nem létezik.' });
                if (t.requests.some(x => x.name === username)) return nosave({ error: 'Már jelentkeztél ide, várd meg a választ.' });
                t.requests.push({ name: username, t: Date.now(), msg, level: lv });
                if (t.requests.length > REQ_MAX) t.requests = t.requests.slice(-REQ_MAX);
                return { ok: true };
            });
            if (r.out.error) return bad(R, r.out.error);
            await PlayerModel.updateOne({ username }, { teamApps: apps.concat([id]) });
            leaders(r.t).forEach(n => { emitTo(n, 'player_notice', { message: `🏕️ ${username} (${lv}. szint) jelentkezett a csapatba! Barátok → Csapat → Kezelés.` }); emitTo(n, 'social_ping', {}); notify(n, '🏕️ Új jelentkező', `${username} (${lv}. szint) csatlakozna a(z) ${r.t.name} csapathoz.`); });
            Admin.logEvent('team_apply', username, { team: r.t.name });
            ok(R, `📨 Jelentkeztél ide: [${r.t.tag}] ${r.t.name}. Értesítünk, ha elfogadják.`); return sendAll();
        }));
        socket.on('team_unapply', guard(async (d) => {
            const id = String(d.id || '');
            const u = await PlayerModel.findOne({ username }, { teamApps: 1 }).lean();
            await PlayerModel.updateOne({ username }, { teamApps: ((u && u.teamApps) || []).filter(x => x !== id) });
            await withTeam(id, (t) => { if (!t) return nosave(); t.requests = t.requests.filter(x => x.name !== username); });
            ok(R, 'Jelentkezés visszavonva.'); return sendAll();
        }));
        // meghívó elfogadása / elutasítása
        socket.on('team_join', guard(async (d) => {
            if (await mine()) return bad(R, 'Már tagja vagy egy csapatnak.');
            const id = String(d.id || ''); const u = await PlayerModel.findOne({ username }, { teamInvites: 1 }).lean();
            if (!((u && u.teamInvites) || []).includes(id)) return bad(R, 'Ide nincs meghívód.');
            const r = await join(username, id, 'meghívó');
            if (r.error) return bad(R, r.error);
            ok(R, `🏕️ Csatlakoztál: [${r.t.tag}] ${r.t.name}!`); return sendAll();
        }));
        socket.on('team_decline', guard(async (d) => {
            const u = await PlayerModel.findOne({ username }, { teamInvites: 1 }).lean();
            await PlayerModel.updateOne({ username }, { teamInvites: ((u && u.teamInvites) || []).filter(x => x !== String(d.id || '')) });
            return sendAll();
        }));

        // --- vezetőknek ---
        const asLeader = async (fn, ownerOnly) => {
            const id = await mine(); if (!id) return { error: 'Nem vagy csapatban.' };
            const r = await withTeam(id, async (t) => {
                if (!t) return nosave({ error: 'Nem vagy csapatban.' });
                const role = roleOf(t, username);
                if (ownerOnly ? role !== 'owner' : !(role === 'owner' || role === 'officer')) return nosave({ error: ownerOnly ? 'Ezt csak a csapat vezetője teheti meg.' : 'Ezt csak a vezető vagy a helyettes teheti meg.' });
                return fn(t, role);
            });
            return { ...(r.out || {}), t: r.t };
        };
        socket.on('team_accept', guard(async (d) => {
            const other = String(d.name || '');
            const pre = await asLeader((t) => {
                const req = t.requests.find(x => x.name === other);
                if (!req) return nosave({ error: 'Nincs ilyen jelentkező.' });
                if (t.members.length >= maxOf(t)) return nosave({ error: 'A csapat megtelt.' });
                t.requests = t.requests.filter(x => x.name !== other);
                return { ok: true };
            });
            if (pre.error) return bad(R, pre.error);
            if (await myTeamId(other)) return bad(R, `${other} közben másik csapatba lépett.`);
            const r = await join(other, pre.t._id, `elfogadta: ${username}`);
            if (r.error) return bad(R, r.error);
            emitTo(other, 'player_notice', { message: `🏕️ Felvettek a(z) [${r.t.tag}] ${r.t.name} csapatba!` }); emitTo(other, 'social_ping', {});
            notify(other, '🏕️ Felvettek a csapatba!', `Mostantól a(z) ${r.t.name} tagja vagy. Nézd meg a heti csapatküldetéseket!`);
            ok(R, `✓ ${other} felvéve.`); return sendAll();
        }));
        socket.on('team_reject', guard(async (d) => {
            const other = String(d.name || '');
            const r = await asLeader((t) => { if (!t.requests.some(x => x.name === other)) return nosave({ error: 'Nincs ilyen jelentkező.' }); t.requests = t.requests.filter(x => x.name !== other); return { ok: true }; });
            if (r.error) return bad(R, r.error);
            const u = await PlayerModel.findOne({ username: other }, { teamApps: 1 }).lean();
            await PlayerModel.updateOne({ username: other }, { teamApps: ((u && u.teamApps) || []).filter(x => x !== r.t._id) });
            emitTo(other, 'player_notice', { message: `🏕️ A(z) [${r.t.tag}] csapat most nem fogadta el a jelentkezésedet. Keress másikat a csapatkeresőben!` }); emitTo(other, 'social_ping', {});
            ok(R, `${other} jelentkezése elutasítva.`); return sendAll();
        }));
        // meghívás: bármelyik tag hívhat, kivéve zárt csapatban (ott csak a vezetők)
        socket.on('team_invite', guard(async (d) => {
            const id = await mine(); if (!id) return bad(R, 'Nem vagy csapatban.');
            const other = String(d.name || '').trim();
            const u = await PlayerModel.findOne({ username: other }, { username: 1, team: 1, teamInvites: 1 }).lean();
            if (!u) return bad(R, 'Nincs ilyen nevű túlélő.');
            if (u.team) return bad(R, `${other} már egy másik csapat tagja.`);
            const r = await withTeam(id, (t) => {
                if (!t) return nosave({ error: 'Nem vagy csapatban.' });
                if (staffTeam(t) && !isStaff(u.username)) return nosave({ error: STAFF_ONLY });
                if (t.mode === 'invite' && !isLeader(t, username)) return nosave({ error: 'Zárt csapatban csak a vezető és a helyettes hívhat meg.' });
                if (t.members.length >= maxOf(t)) return nosave({ error: `A csapat megtelt (${maxOf(t)} fő).` });
                t.invites = [...new Set(t.invites.concat([other]))].slice(-30);
                return { ok: true };
            });
            if (r.out.error) return bad(R, r.out.error);
            const inv = (u.teamInvites || []).filter(x => x !== id).concat([id]).slice(-5);
            await PlayerModel.updateOne({ username: other }, { teamInvites: inv });
            emitTo(other, 'player_notice', { message: `🏕️ ${username} meghívott a(z) [${r.t.tag}] ${r.t.name} csapatba! Barátok gomb → Csapat.` });
            emitTo(other, 'social_ping', {});
            notify(other, '🏕️ Csapatmeghívó', `${username} meghívott a(z) ${r.t.name} csapatba.`);
            ok(R, `Meghívó elküldve: ${other}.`); return sendAll();
        }));
        socket.on('team_kick', guard(async (d) => {
            const other = String(d.name || '');
            const id = await mine(); const doc = id && await TeamModel.findById(id).lean();
            if (!doc) return bad(R, 'Nem vagy csapatban.');
            const t = normalize(doc), me = roleOf(t, username), them = roleOf(t, other);
            if (!them || other === username) return bad(R, 'Nincs ilyen tag.');
            if (!(me === 'owner' || (me === 'officer' && them === 'member'))) return bad(R, me === 'officer' ? 'Helyettesként csak sima tagot küldhetsz el.' : 'Ezt csak a vezető vagy a helyettes teheti meg.');
            await leave(other, username); ok(R, `${other} már nem tag.`); return sendAll();
        }));
        socket.on('team_role', guard(async (d) => {
            const other = String(d.name || ''), role = String(d.role || '');
            if (!['officer', 'member', 'owner'].includes(role)) return bad(R, 'Ismeretlen szerep.');
            const r = await asLeader((t) => {
                if (!t.members.includes(other) || other === username) return nosave({ error: 'Nincs ilyen tag.' });
                t.officers = t.officers.filter(n => n !== other);
                if (role === 'officer') t.officers.push(other);
                if (role === 'owner') { t.officers.push(username); t.owner = other; t.officers = t.officers.filter(n => n !== other); }
                addLog(t, role === 'owner' ? `👑 ${username} átadta a vezetést neki: ${other}` : role === 'officer' ? `⭐ ${other} helyettes lett` : `${other} újra sima tag`);
                return { ok: true };
            }, true);
            if (r.error) return bad(R, r.error);
            emitTo(other, 'player_notice', { message: role === 'owner' ? `👑 Te lettél a(z) [${r.t.tag}] csapat vezetője!` : role === 'officer' ? `⭐ Helyettes lettél a(z) [${r.t.tag}] csapatban!` : `A(z) [${r.t.tag}] csapatban újra sima tag vagy.` });
            ping(r.t);
            ok(R, role === 'owner' ? `👑 Átadtad a vezetést: ${other}.` : 'Szerep módosítva.'); return sendAll();
        }));
        socket.on('team_settings', guard(async (d) => {
            const r = await asLeader(async (t, role) => {
                // 1) ellenőrzés: mi változik, és melyik fizetős
                const ch = [], paid = [], apply = [];
                if (d.emblem) {
                    const e = T.normEmblem(d.emblem);
                    if (JSON.stringify(e) !== JSON.stringify(t.emblem)) { paid.push('team_emblem'); ch.push('címer'); apply.push(() => { t.emblem = e; addLog(t, `🛡️ Új címer (${username})`); }); }
                }
                if (typeof d.desc === 'string') { const v = d.desc.trim().replace(/\s+/g, ' ').slice(0, 140); if (v !== t.desc) { ch.push('leírás'); apply.push(() => { t.desc = v; }); } }
                if (d.mode !== undefined && d.mode !== t.mode) { if (role !== 'owner') return nosave({ error: 'A csatlakozás módját csak a vezető állíthatja.' }); if (T.MODES.some(m => m.key === d.mode)) { ch.push('csatlakozás'); apply.push(() => { t.mode = d.mode; }); } }
                if (d.minLevel !== undefined) {
                    const v = Math.max(1, Math.min(99, Math.floor(Number(d.minLevel) || 1)));
                    if (v !== t.minLevel) { if (role !== 'owner') return nosave({ error: 'A minimum szintet csak a vezető állíthatja.' }); ch.push('min. szint'); apply.push(() => { t.minLevel = v; }); }
                }
                if (d.name !== undefined && String(d.name).trim().replace(/\s+/g, ' ') !== t.name) {
                    if (role !== 'owner') return nosave({ error: 'A nevet csak a vezető változtathatja meg.' });
                    const name = String(d.name).trim().replace(/\s+/g, ' ');
                    if (!NAME_RE.test(name)) return nosave({ error: 'A csapatnév 3–24 karakter: betű, szám, szóköz, pont, kötőjel.' });
                    const all = await TeamModel.find({}, { name: 1 }).lean();
                    if (all.some(x => x._id !== t._id && fold(x.name) === fold(name))) return nosave({ error: 'Ilyen nevű csapat már van.' });
                    paid.push('team_name'); ch.push('név'); apply.push(() => { addLog(t, `✏️ Új név: ${name} (korábban ${t.name})`); t.name = name; });
                }
                if (d.tag !== undefined && String(d.tag).trim().toUpperCase() !== t.tag) {
                    if (role !== 'owner') return nosave({ error: 'A rövidítést csak a vezető változtathatja meg.' });
                    const tag = String(d.tag).trim().toUpperCase();
                    if (!TAG_RE.test(tag)) return nosave({ error: 'A rövidítés 2–4 nagybetű vagy szám.' });
                    const other = await TeamModel.findOne({ tag }).lean();
                    if (other && other._id !== t._id) return nosave({ error: 'Ez a rövidítés már foglalt.' });
                    paid.push('team_tag'); ch.push('rövidítés'); apply.push(() => { addLog(t, `🏷️ Új rövidítés: [${tag}] (korábban [${t.tag}])`); t.tag = tag; });
                }
                if (!ch.length) return nosave({ error: 'Nincs mit menteni: nem változott semmi.' });
                // 2) fizetés (első alkalom ingyenes), 3) mentés
                let how = '';
                if (paid.length) { const c = await teamCharge(t, paid, username, d.pay, cOn()); if (c.error) return nosave({ error: c.error }); how = c.how; }
                apply.forEach(f => f());
                return { ok: true, ch, how };
            });
            if (r.error) return bad(R, r.error);
            ping(r.t); ok(R, `✓ Mentve (${r.ch.join(', ')})${r.how ? ` · ${r.how}` : ''}.`); return sendAll();
        }));
        // másik csapatküldetés a héten (a közös séta marad; a kész küldetés nem cserélhető)
        socket.on('team_reroll', guard(async (d) => {
            const kind = String(d.kind || '');
            const r = await asLeader(async (t) => {
                const kinds = kindsOf(t).slice(), i = kinds.indexOf(kind);
                if (i < 1) return nosave({ error: 'Ezt a küldetést nem lehet cserélni.' });
                if (t.qdone[kind]) return nosave({ error: 'A kész küldetést már nem lehet cserélni.' });
                if (t.rerolls >= REROLL_MAX) return nosave({ error: `Egy héten legfeljebb ${REROLL_MAX}-szor cserélhettek.` });
                const pool = T.POOL.filter(k => !kinds.includes(k));
                if (!pool.length) return nosave({ error: 'Nincs másik küldetés.' });
                const c = await teamCharge(t, ['team_reroll'], username, d.pay, cOn()); if (c.error) return nosave({ error: c.error });
                const nk = pool[Math.floor(Math.random() * pool.length)];
                kinds[i] = nk; t.kinds = kinds; t.rerolls++;
                t.prog[nk] = 0; t.qdone[nk] = false; Object.values(t.contrib).forEach(x => { if (x) x[nk] = 0; }); // az új küldetés nulláról indul
                addLog(t, `🔄 ${username} lecserélte: ${T.QUESTS[kind].title} → ${T.QUESTS[nk].icon} ${T.QUESTS[nk].title}`);
                return { ok: true, how: c.how, title: T.QUESTS[nk].title };
            });
            if (r.error) return bad(R, r.error);
            ping(r.t); ok(R, `🔄 Új csapatküldetés: ${r.title} (${r.how}).`); return sendAll();
        }));
        // befizetés a csapatkasszába (bármelyik tag; kivenni nem lehet, csak a csapatra költeni)
        socket.on('team_deposit', guard(async (d) => {
            const amount = Math.floor(Number(d.amount) || 0);
            if (amount < DEPOSIT_MIN) return bad(R, `Legalább ${ftx(DEPOSIT_MIN)}-ot fizethetsz be.`);
            const id = await mine(); if (!id) return bad(R, 'Nem vagy csapatban.');
            const pay = await withPlayer(username, (p) => {
                if (p.money < amount) return { save: false, error: `Nincs ennyi pénzed (${ftx(p.money)}).` };
                p.money -= amount; return {};
            });
            if (!pay || (pay.result && pay.result.error)) return bad(R, (pay && pay.result && pay.result.error) || 'Nem sikerült.');
            const r = await withTeam(id, (t) => { if (!t) return nosave(null); addBank(t, amount, username, 'Befizetés'); return { ok: true, merit: addMerit(t, username, amount * TB.MERIT.DEPOSIT_PCT) }; });
            if (!r.t) { await withPlayer(username, (p) => { p.money += amount; return {}; }); return bad(R, 'Nem vagy csapatban.'); }
            if (pay.p && activePlayers[username]) sendPlayerState(username, pay.p);
            Admin.logEvent('team_deposit', username, { team: r.t.name, amount });
            ping(r.t); ok(R, `Befizettél ${ftx(amount)}-ot a csapatkasszába.${r.out && r.out.merit ? ` +${r.out.merit} érdem.` : ''}`); return sendAll();
        }));
        socket.on('team_upgrade', guard(async (d) => {
            const kind = UPG_KINDS.includes(d.kind) ? d.kind : 'stash';
            const EFFECT = { stash: (s) => `${s.slots} hely a közös raktárban`, bonus: (s) => `+${s.pct}% jutalom a csapatküldetésekből`, xp: (s) => `+${s.pct}% XP minden tagnak`,
                loot: (s) => `${s.pct}%-kal kevesebb üres épület minden tagnak`, discount: (s) => `${s.pct}% kedvezmény a szolgáltatásokból minden tagnak`, members: (s) => `legfeljebb ${s.max} tag` };
            const r = await asLeader((t) => {
                const lvl = t.upgrades[kind], step = UPG[kind][lvl];
                if (!step) return nosave({ error: 'Ez már a legmagasabb szint.' });
                if (t.bank < step.price) return nosave({ error: `Ehhez ${ftx(step.price)} kell a csapatkasszában, most ${ftx(t.bank)} van.` });
                addBank(t, -step.price, username, `${UPG_NAME[kind]} ${lvl + 1}. szint`);
                t.upgrades[kind] = lvl + 1;
                addLog(t, `⭐ ${username} fejlesztette: ${UPG_NAME[kind]} ${lvl + 1}. szint (${EFFECT[kind](step)})`);
                return { ok: true, msg: `${UPG_NAME[kind]}: ${EFFECT[kind](step)}.` };
            });
            if (r.error) return bad(R, r.error);
            if (r.t) tell(r.t, `⭐ [${r.t.tag}] Új csapatfejlesztés: ${r.msg}`, username);
            ok(R, r.msg); return sendAll();
        }));
        // ---------- CSAPATBÁZIS (v0.1.71) ----------
        const here = () => { const e = activePlayers[username]; return e && typeof e.lat === 'number' && (!e.positionAt || Date.now() - e.positionAt <= 120000) ? { lat: e.lat, lng: e.lng } : null; };
        const placeBase = async (move) => {
            const pos = here(); if (!pos) return bad(R, 'Várd meg a friss GPS pozíciót!');
            const others = await basesAll();
            const r = await asLeader((t) => {
                const hasLoc = !!(t.base && typeof t.base.lat === 'number'); // v0.1.133: a bázis gyülekezőhely
                if (move ? !hasLoc : hasLoc) return nosave({ error: move ? 'Még nincs kijelölve a gyülekezőhely.' : 'Már van gyülekezőhelyetek. Áthelyezni a Csapat → Központ lapon lehet.' });
                if (move && Date.now() - (t.base.movedAt || t.base.at) < TB.MOVE_DAYS * 86400000) return nosave({ error: `A bázist ${TB.MOVE_DAYS} naponta lehet költöztetni. Legközelebb: ${new Date((t.base.movedAt || t.base.at) + TB.MOVE_DAYS * 86400000).toLocaleDateString('hu-HU')}.` });
                const near = others.find(o => o.id !== t._id && dist(pos, o) < TB.MIN_DIST);
                if (near) return nosave({ error: `Túl közel van a(z) [${near.tag}] csapat bázisához (${Math.round(dist(pos, near))} m). Legalább ${TB.MIN_DIST} m kell.` });
                const price = move ? TB.MOVE : TB.FOUND;
                if (price && t.bank < price) return nosave({ error: `Ehhez ${ftx(price)} kell a csapatkasszában, most ${ftx(t.bank)} van.` });
                if (price) addBank(t, -price, username, move ? 'Gyülekezőhely áthelyezése' : 'Gyülekezőhely kijelölése');
                if (move) { t.base.lat = pos.lat; t.base.lng = pos.lng; t.base.movedAt = Date.now(); }
                else t.base = { ...(t.base || {}), lat: pos.lat, lng: pos.lng, at: Date.now(), movedAt: 0, levels: (t.base && t.base.levels) || Object.fromEntries(Object.keys(TB.STRUCT).map(k => [k, 0])) };
                addLog(t, move ? `${username} áthelyezte a gyülekezőhelyet.` : `${username} kijelölte a gyülekezőhelyet.`);
                return { ok: true };
            });
            if (r.error) return bad(R, r.error);
            basesCache = null;
            if (r.t) tell(r.t, move ? `[${r.t.tag}] A gyülekezőhely új helyre került.` : `[${r.t.tag}] ${username} kijelölte a gyülekezőhelyet. Nézd meg a térképen.`, username);
            ok(R, move ? 'A gyülekezőhely átkerült ide.' : 'Kijelöltétek a gyülekezőhelyet! Itt gyűlik majd a csapat a közös eseményeken.');
            broadcastBases();
            return sendAll();
        };
        socket.on('team_base_found', guard(async () => placeBase(false)));
        socket.on('team_base_move', guard(async () => placeBase(true)));
        socket.on('team_base_build', guard(async (d) => {
            const key = String(d.key || ''); const def = TB.STRUCT[key]; if (!def) return;
            const r = await asLeader((t) => {
                if (!t.base) t.base = { at: Date.now(), movedAt: 0, levels: Object.fromEntries(Object.keys(TB.STRUCT).map(k => [k, 0])) }; // v0.1.133: gyülekezőhely nélkül is
                const lvl = TB.level(t.base, key), step = def.levels[lvl];
                if (!step) return nosave({ error: 'Ez már a legmagasabb szint.' });
                for (const [k, n] of Object.entries(def.requires || {})) if (TB.level(t.base, k) < n) return nosave({ error: `Előbb kell: ${TB.STRUCT[k].name}.` });
                if (t.bank < step.price) return nosave({ error: `Ehhez ${ftx(step.price)} kell a csapatkasszában, most ${ftx(t.bank)} van.` });
                const have = (k) => t.stash.reduce((a, s) => a + (s.key === k ? s.count : 0), 0);
                const miss = Object.entries(step.req).filter(([k, n]) => have(k) < n).map(([k, n]) => `${n - have(k)}× ${itemName(k)}`);
                if (miss.length) return nosave({ error: `Hiányzik a közös raktárból: ${miss.join(', ')}.` });
                for (const [k, n] of Object.entries(step.req)) {
                    let left = n;
                    for (let i = t.stash.length - 1; i >= 0 && left > 0; i--) {
                        const s = t.stash[i]; if (s.key !== k) continue;
                        const take = Math.min(left, s.count); s.count -= take; left -= take;
                        if (s.count <= 0) t.stash.splice(i, 1);
                    }
                }
                addBank(t, -step.price, username, `${def.name} ${lvl + 1}. szint`);
                t.base.levels[key] = lvl + 1;
                addLog(t, `🏰 ${username} megépítette: ${def.name}${def.levels.length > 1 ? ` ${lvl + 1}. szint` : ''} (${step.desc})`);
                return { ok: true, msg: `${def.name}: ${step.desc}.` };
            });
            if (r.error) return bad(R, r.error);
            if (r.t) tell(r.t, `[${r.t.tag}] Csapatfejlesztés: ${r.msg}`, username);
            ok(R, r.msg); return sendAll();
        }));
        // CSAPAT-KÉPESSÉGFA (v0.1.71): csapatpontból
        socket.on('team_skill', guard(async (d) => {
            const key = String(d.key || ''); const def = TB.SKILLS[key]; if (!def) return;
            const r = await asLeader((t) => {
                const lvl = TB.skillLevel(t.skills, key);
                if (lvl >= def.max) return nosave({ error: 'Ez már a legmagasabb szint.' });
                const cost = TB.SKILL_COST[lvl];
                if (t.tp < cost) return nosave({ error: `Ehhez ${cost} csapatpont kell, most ${t.tp} van. Csapatpontot a heti csapatküldetések adnak.` });
                t.tp -= cost; t.skills[key] = lvl + 1;
                addLog(t, `🌳 ${username} fejlesztette: ${def.name} ${lvl + 1}. szint (${def.text((lvl + 1) * def.per)})`);
                return { ok: true, msg: `${def.name} ${lvl + 1}. szint: ${def.text((lvl + 1) * def.per)}, minden tagnak.` };
            });
            if (r.error) return bad(R, r.error);
            if (r.t) tell(r.t, `🌳 [${r.t.tag}] ${r.msg}`, username);
            ok(R, '🌳 ' + r.msg); return sendAll();
        }));
        socket.on('team_bases', guard(async () => { socket.emit('team_bases', { list: await basesFor(username) }); }));

        // 24 órás csapatakció a kasszából (v0.1.69)
        socket.on('team_boost', guard(async (d) => {
            const b = BOOSTS[d.kind]; if (!b) return;
            const r = await asLeader((t) => {
                const n = Date.now(), from = Math.max(n, t.boosts[d.kind] || 0);
                if (from + b.hours * 3600000 - n > BOOST_MAX_MS) return nosave({ error: 'Legfeljebb 3 napra előre veheted meg.' });
                if (t.bank < b.price) return nosave({ error: `Ehhez ${ftx(b.price)} kell a csapatkasszában, most ${ftx(t.bank)} van.` });
                addBank(t, -b.price, username, `${b.name} (${b.hours} óra)`);
                t.boosts[d.kind] = from + b.hours * 3600000;
                addLog(t, `🔥 ${username} elindította: ${b.name} – ${b.desc}`);
                return { ok: true, msg: `${b.name}: ${b.desc}, minden tagnak.` };
            });
            if (r.error) return bad(R, r.error);
            if (r.t) tell(r.t, `🔥 [${r.t.tag}] ${username} elindította: ${b.name} – ${b.desc}!`, username);
            ok(R, r.msg); return sendAll();
        }));
        socket.on('team_board', guard(async (d) => {
            const text = String(d.text || '').trim().slice(0, 200);
            const r = await asLeader((t) => { t.board = text ? { text, by: username, t: Date.now() } : null; return { ok: true }; });
            if (r.error) return bad(R, r.error);
            if (text) tell(r.t, `📌 [${r.t.tag}] ${username}: ${text.slice(0, 80)}${text.length > 80 ? '…' : ''}`, username); else ping(r.t);
            ok(R, text ? '📌 Kitűzve a hirdetőtáblára.' : 'Hirdetőtábla törölve.'); return sendAll();
        }));
        socket.on('team_disband', guard(async () => {
            const r = await asLeader((t) => ({ ok: true, members: t.members.slice() }), true);
            if (r.error) return bad(R, r.error);
            for (const n of r.members) if (n !== username) await leave(n, username);
            await leave(username);
            Admin.logEvent('team_disband', username, { team: r.t.name });
            ok(R, 'A csapat feloszlott.'); return sendAll();
        }));
        socket.on('team_leave', guard(async () => { const t = await leave(username); if (!t) return bad(R, 'Nem vagy csapatban.'); ok(R, 'Kiléptél a csapatból.'); return sendAll(); }));

        // --- csapat-csevegés ---
        let lastChat = 0;
        socket.on('team_chat_load', guard(async () => {
            const id = await mine(); if (!id) return socket.emit('team_chat', { all: true, list: [] });
            const d = await TeamModel.findById(id).lean();
            const list = d ? normalize(d).chat.slice(-50) : [];
            // van-e még régebbi (az archívumban, vagy a dokumentumban 50-nél több)
            let more = d && normalize(d).chat.length > 50;
            if (!more && list.length) { try { await backfill(id); more = !!(await ChatModel.findOne({ team: id, del: { $ne: true }, t: { $lt: list[0].t } }, { _id: 1 }).lean()); } catch (e) { /* */ } }
            socket.emit('team_chat', { all: true, list, more: !!more });
        }));
        socket.on('team_chat_more', guard(async (d) => {
            const id = await mine(); if (!id) return;
            const r = await history(id, d && d.before, HIST_PAGE);
            socket.emit('team_chat_older', r);
        }));
        socket.on('team_chat_send', guard(async (d) => {
            const text = String(d.text || '').replace(/\s+/g, ' ').trim().slice(0, 200);
            if (!text) return;
            if (Date.now() - lastChat < 1500) return bad(R, 'Lassabban írj. 🙂');
            lastChat = Date.now();
            const id = await mine(); if (!id) return bad(R, 'Nem vagy csapatban.');
            const msg = { id: crypto.randomBytes(4).toString('hex'), t: Date.now(), from: username, text };
            const r = await withTeam(id, (t) => { if (!t) return nosave(null); t.chat.push(msg); if (t.chat.length > CHAT_MAX) t.chat = t.chat.slice(-CHAT_MAX); return { ok: true }; });
            if (!r.t) return;
            await backfill(id);
            ChatModel.updateOne({ _id: msg.id }, { $setOnInsert: { team: id, t: msg.t, from: username, text, del: false } }, { upsert: true }).catch(e => console.error('Csapatchat archív hiba:', e.message)); // v0.1.119: a backfill már elmenthette (nem hiba)
            r.t.members.forEach(n => emitTo(n, 'team_chat', { msg }));
            // telefonos értesítés a nem online tagoknak: tagonként legfeljebb félóránként egy
            r.t.members.filter(n => n !== username && !activePlayers[n] && Date.now() - (chatPushAt.get(n) || 0) > 30 * 60000).forEach(n => { chatPushAt.set(n, Date.now()); notify(n, `💬 [${r.t.tag}] ${username}`, text.slice(0, 100)); });
        }));
    }

    // ---------- admin ----------
    async function adminList() {
        const teams = (await TeamModel.find({}).lean()).map(normalize);
        const month = seasonMonth();
        const users = await PlayerModel.find({ team: { $in: teams.map(t => t._id) } }, { username: 1, 'playerData.season': 1, 'playerData.lastSeen': 1 }).lean();
        const byName = {}; users.forEach(u => { byName[u.username] = u; });
        const week = Date.now() - 7 * 86400000;
        return teams.map(t => {
            const pts = t.members.reduce((a, n) => { const se = byName[n] && byName[n].playerData && byName[n].playerData.season; return a + (se && se.month === month && !isStaff(n) ? se.xp || 0 : 0); }, 0);
            const active7 = t.members.filter(n => activePlayers[n] || ((byName[n] && byName[n].playerData && byName[n].playerData.lastSeen) || 0) > week).length;
            return { ...brief(t), bank: t.bank, points: pts, active7, online: t.members.filter(n => activePlayers[n]).length, created: t.t, quests: questView(t), stats: t.stats, requests: t.requests.length, chat: t.chat.length, lastChat: t.chat.length ? t.chat[t.chat.length - 1].t : null };
        }).sort((a, b) => b.points - a.points || b.members - a.members);
    }
    async function adminDetail(id) {
        const d = await TeamModel.findById(id).lean(); if (!d) return null;
        const t = normalize(d);
        return { ...brief(t), bank: t.bank, bankLog: t.bankLog.slice().reverse(), free: t.free, rerolls: t.rerolls, officers: t.officers, board: t.board, created: t.t, week: t.week, quests: questView(t), allDone: t.allDone, stats: t.stats,
            members: (await memberRows(t)).map(m => ({ ...m, merit: meritOf(t, m.name).p, meritTotal: meritOf(t, m.name).total })), requests: t.requests, invites: t.invites, ...(await adminChat(id)), log: t.log.slice().reverse(),
            // v0.1.232: a közös raktár (felajánlások) és a gyári bolt készlete képekkel, az admin rácsos nézetéhez
            stashSlots: stashSlots(t), stash: t.stash.map((x, i) => ({ i, key: x.key, name: imgName(x.key).name, img: imgName(x.key).img, count: x.count || 1, dur: x.dur, by: Object.entries(t.merit || {}).filter(([, m]) => m && m.don && m.don[x.key] && m.don[x.key].n > 0).map(([n]) => n).join(', ') || null })),
            shopItems: (() => { try { return shopView(t, '').items.map(x => ({ key: x.key, name: imgName(x.key).name, img: imgName(x.key).img, count: x.left, price: x.price })); } catch (e) { return []; } })() };
    }
    const imgName = (k) => { const it = (ctx.itemDatabase || {})[k]; return { name: (it && it.name) || k, img: it && it.img ? '/images/items/' + it.img + '.webp' : '/images/icons/cardboard-box.webp' }; };
    async function adminChat(id, before) {
        const r = await history(id, before, HIST_PAGE_ADMIN);
        const total = await ChatModel.countDocuments({ team: id, del: { $ne: true } }).catch(() => r.list.length);
        return { chat: r.list, chatMore: r.more, chatTotal: total };
    }
    async function adminAction(admin, id, a) {
        const act = String(a.action || '');
        if (act === 'kick') { const doc = await TeamModel.findById(id).lean(); if (!doc || !doc.members.includes(a.name)) return { error: 'Nincs ilyen tag.' }; await leave(String(a.name), `stáb (${admin})`); return { message: `${a.name} eltávolítva.` }; }
        if (act === 'disband') {
            const doc = await TeamModel.findById(id).lean(); if (!doc) return { error: 'Nincs ilyen csapat.' };
            for (const n of doc.members) await leave(n, `stáb (${admin})`);
            await TeamModel.deleteOne({ _id: id });
            return { message: `A(z) ${doc.name} csapat feloszlatva.` };
        }
        const r = await withTeam(id, (t) => {
            if (!t) return nosave({ error: 'Nincs ilyen csapat.' });
            if (act === 'chat_del') { t.chat = t.chat.filter(m => m.id !== a.msg); ChatModel.updateOne({ _id: String(a.msg) }, { $set: { del: true } }).catch(() => { }); addLog(t, '🛡️ A stáb törölt egy üzenetet'); return { message: 'Üzenet törölve.' }; }
            if (act === 'bank_add') { const v = Math.floor(Number(a.amount) || 0); if (!v || Math.abs(v) > 1000000) return nosave({ error: 'Érvénytelen összeg.' }); addBank(t, v, `stáb (${admin})`, v > 0 ? 'Stáb jóváírás' : 'Stáb levonás'); return { message: `Csapatkassza: ${v > 0 ? '+' : ''}${ftx(v)}` }; }
            if (act === 'board_clear') { t.board = null; return { message: 'Hirdetőtábla törölve.' }; }
            if (act === 'stash_take') { // v0.1.232: tárgy elvétele a közös raktárból (stáb)
                const i = Math.floor(Number(a.index)), x = t.stash[i]; if (!x || x.key !== a.key) return nosave({ error: 'Ez a tárgy már nincs ott.' });
                const c = Math.max(1, Math.min(x.count || 1, Math.floor(Number(a.count) || (x.count || 1))));
                if (c >= (x.count || 1)) t.stash.splice(i, 1); else x.count -= c;
                addLog(t, `🛡️ A stáb elvett a közös raktárból: ${c > 1 ? c + ' ' : ''}${imgName(x.key).name}`);
                return { message: `Elvéve: ${c > 1 ? c + ' db ' : ''}${imgName(x.key).name}.` };
            }
            // v0.1.136: érdem jóváírása / levonása egy tagnak (a stábtól; nem számít a napi keretbe)
            if (act === 'merit_add') {
                const v = Math.floor(Number(a.amount) || 0), name = String(a.name || '');
                if (!t.members.includes(name)) return nosave({ error: 'Nincs ilyen tag.' });
                if (!v || Math.abs(v) > 100000) return nosave({ error: 'Érvénytelen érdem.' });
                const m = t.merit[name] = t.merit[name] || { p: 0, total: 0, day: '', dn: 0 };
                m.p = Math.max(0, m.p + v); if (v > 0) m.total += v;
                addLog(t, `🛡️ A stáb ${v > 0 ? `+${v}` : v} érdemet ${v > 0 ? 'adott' : 'vont le'}: ${name}`);
                Admin.logEvent('team_merit', name, { team: t.name, amount_merit: v, by: admin });
                return { message: `${name}: ${v > 0 ? '+' : ''}${v} érdem (most ${m.p}).` };
            }
            if (act === 'desc_clear') { t.desc = ''; return { message: 'Leírás törölve.' }; }
            if (act === 'rename') {
                const name = String(a.name || '').trim(), tag = String(a.tag || '').trim().toUpperCase();
                if (name && !NAME_RE.test(name)) return nosave({ error: 'Érvénytelen név.' });
                if (tag && !TAG_RE.test(tag)) return nosave({ error: 'Érvénytelen rövidítés.' });
                if (name) t.name = name; if (tag) t.tag = tag; addLog(t, '🛡️ A stáb átnevezte a csapatot'); return { message: 'Átnevezve.' };
            }
            if (act === 'owner') { if (!t.members.includes(a.name)) return nosave({ error: 'Nincs ilyen tag.' }); t.officers = t.officers.filter(n => n !== a.name); if (t.owner !== a.name) t.officers.push(t.owner); t.owner = a.name; addLog(t, `🛡️ A stáb kinevezte vezetőnek: ${a.name}`); return { message: 'Új vezető beállítva.' }; }
            return nosave({ error: 'Ismeretlen művelet.' });
        });
        if (r.t) ping(r.t);
        return r.out;
    }

    // admin átnevezés: a csapatokban is az új név szerepeljen
    async function renameUser(from, to) {
        const id = await myTeamId(from); teamOf.delete(from); teamOf.delete(to);
        if (!id) return;
        await withTeam(id, (t) => {
            if (!t) return nosave();
            const sw = (n) => (n === from ? to : n);
            t.members = t.members.map(sw); t.officers = t.officers.map(sw); t.owner = sw(t.owner);
            if (t.joined[from]) { t.joined[to] = t.joined[from]; delete t.joined[from]; }
            if (t.contrib[from]) { t.contrib[to] = t.contrib[from]; delete t.contrib[from]; }
        });
        await ChatModel.updateMany({ from }, { $set: { from: to } }).catch(() => { });
    }

    // közös raktár (a szerver hívja; v0.1.68 óta bárhonnan elérhető)
    async function stashView(id, username) {
        const d = await TeamModel.findById(id).lean(); if (!d) return null; const t = normalize(d);
        const m = meritOf(t, username);
        return { slots: stashSlots(t), items: t.stash.map(x => { const c = takeCost(t, username, x); return { ...x, cost: c.cost, own: c.own }; }), name: t.name, inbound: t.inbound.map(x => ({ key: x.slot.key, count: x.slot.count || 1, at: x.at, mine: x.from === username })),
            merit: { p: m.p, total: m.total, rank: TB.rankOf(m.total), today: (t.merit[username] && t.merit[username].day === today()) ? t.merit[username].dn : 0, cap: TB.MERIT.DAY_CAP }, shop: shopView(t, username) };
    }
    // v0.1.133: a felajánlásért érdem jár (v0.1.136-tól a tárgy értékének 80%-a, napi korlát nélkül); a héten a gyári boltból vett tárgyért nem
    // v0.1.134: a valueOf darabárat ad, ezért a halom értéke darabár × darabszám (eddig egy halom csak egy darabnak számított)
    const worth = (slot) => { try { return Math.max(0, Number(Market.valueOf(ctx.itemDatabase || {}, slot)) || 0) * Math.max(1, Math.floor(Number(slot && slot.count) || 1)); } catch (e) { return 0; } };
    async function stashPut(id, slot, username, arriveAt) { // v0.1.254: arriveAt – futárral érkezik (az érdem azonnal jár)
        const r = await withTeam(id, (t) => { if (!t) return nosave({ error: 'Nem vagy csapatban.' }); if (!stashSlots(t)) return nosave({ error: 'A csapatnak még nincs közös raktára (Csapat fül → Fejlesztések).' });
            if (arriveAt && arriveAt > Date.now()) { if (t.stash.length + t.inbound.length >= stashSlots(t)) return nosave({ error: 'Tele a csapatbolt felajánlásai (az úton lévőkkel együtt).' }); t.inbound.push({ slot, at: arriveAt, from: username }); }
            else if (!mergeInto(t.stash, slot)) { if (t.stash.length + t.inbound.length >= stashSlots(t)) return nosave({ error: 'Tele a csapatbolt felajánlásai.' }); t.stash.push(slot); }
            shopFresh(t);
            const fromShop = username && t.shopA.bought[username] && t.shopA.bought[username][slot.key];
            const merit = fromShop ? 0 : addMerit(t, username, worth(slot) * TB.MERIT.DONATE_PCT, true);
            if (username && t.merit[username]) { const dn = t.merit[username].don = t.merit[username].don || {}; const e = dn[slot.key] || { n: 0, m: 0 }; dn[slot.key] = { n: e.n + Math.max(1, slot.count || 1), m: e.m + merit }; }
            return { ok: true, merit, fromShop: !!fromShop }; });
        return r.out || { error: 'Hiba.' };
    }
    // v0.1.83: egyforma, egyszerű halmok összeolvadnak (lőszer, étel…); a kopó, súlyos vagy romló tárgyak külön maradnak
    const plain = (s) => s && !s.kg && s.dur == null && !s.exp && !s.mods && Object.keys(s).every(k => k === 'key' || k === 'count');
    function mergeInto(list, slot) { if (!plain(slot)) return false; const e = list.find(x => x.key === slot.key && plain(x)); if (!e) return false; e.count += slot.count; return true; }
    // v0.1.85: rendezés – az egyforma halmok összeolvadnak, utána a megadott sorrend (a szerver rendezője)
    async function stashSort(id, sorter) {
        const r = await withTeam(id, (t) => { if (!t) return nosave({ error: 'Nem vagy csapatban.' });
            const out = []; t.stash.forEach(s => { if (!mergeInto(out, s)) out.push(s); });
            t.stash = sorter(out); return { ok: true }; });
        return r.out || { error: 'Hiba.' };
    }
    // v0.1.133: kivenni érdemért lehet (a tárgy teljes értékéért, legalább 1)
    async function stashTake(id, idx, key, n, username) {
        const r = await withTeam(id, (t) => { if (!t) return nosave({ error: 'Nem vagy csapatban.' }); const s = t.stash[idx]; if (!s || s.key !== key) return nosave({ error: 'Ez már nincs a csapatboltban.' });
            const want = Math.floor(Number(n)), part = want >= 1 && want < (s.count || 1) && !s.kg;
            const slot = part ? { ...s, count: want } : s;
            const tc = takeCost(t, username, slot), cost = tc.cost, m = meritOf(t, username);
            if (!username || m.p < cost) return nosave({ error: `Ehhez ${cost} érdem kell, neked ${m.p} van. Érdemet felajánlással, befizetéssel és csapatküldetéssel szerezhetsz.` });
            if (cost > 0) t.merit[username].p -= cost;
            if (tc.own) { const dn = t.merit[username].don, e = dn[slot.key]; e.n -= tc.own; e.m = Math.max(0, e.m - tc.ownCost); if (e.n <= 0) delete dn[slot.key]; }
            if (part) s.count -= want; else t.stash.splice(idx, 1);
            return { ok: true, slot, cost }; });
        return r.out || { error: 'Hiba.' };
    }
    async function stashReturn(id, slot, username, cost) { await withTeam(id, (t) => { if (!t) return nosave(null); if (!mergeInto(t.stash, slot)) t.stash.push(slot); if (cost && username && t.merit[username]) t.merit[username].p += cost; return { ok: true }; }); }
    // GYÁRI CSAPATBOLT (v0.1.133): érdemért, heti készlettel és fejenkénti korláttal
    async function shopBuy(id, username, key) {
        const def = TB.SHOP.find(x => x.key === key); if (!def) return { error: 'Nincs ilyen áru.' };
        const r = await withTeam(id, (t) => {
            if (!t) return nosave({ error: 'Nem vagy csapatban.' });
            shopFresh(t);
            const left = t.shopA.stock[key] || 0, extra = t.shopA.extra[key] || 0, mine = (t.shopA.bought[username] || {})[key] || 0, m = meritOf(t, username);
            if (t.shopA.stock[key] === undefined || left + extra <= 0) return nosave({ error: 'Ebből a héten elfogyott a készlet.' });
            // a heti alapkészletből fejenként korlátozott; az utánrendelt adagokra nincs fejenkénti korlát (v0.1.136)
            const fromExtra = mine >= def.per || left <= 0;
            if (fromExtra && extra <= 0) return nosave({ error: left > 0 ? `Ebből hetente ${def.per} darabot vehetsz.` : 'Ebből a héten elfogyott a készlet.' });
            if (m.p < def.price) return nosave({ error: `Ehhez ${def.price} érdem kell, neked ${m.p} van.` });
            t.merit[username].p -= def.price; if (fromExtra) t.shopA.extra[key] = extra - 1; else t.shopA.stock[key] = left - 1;
            if (fromExtra) return { ok: true };
            t.shopA.bought[username] = { ...(t.shopA.bought[username] || {}), [key]: mine + 1 };
            return { ok: true };
        });
        return r.out || { error: 'Hiba.' };
    }
    async function shopRefund(id, username, key) {
        const def = TB.SHOP.find(x => x.key === key); if (!def) return;
        await withTeam(id, (t) => { if (!t) return nosave(null); if (t.merit[username]) t.merit[username].p += def.price; t.shopA.stock[key] = (t.shopA.stock[key] || 0) + 1; const b = t.shopA.bought[username]; if (b && b[key]) b[key]--; return { ok: true }; });
    }
    // ---------- ÁTÁLLÁS (v0.1.133): a bázis épületei megszűntek ----------
    // A műhely, a kohó, a gyengélkedő és a csapdakert árát a kassza visszakapja, az anyagaik a csapatbolt felajánlásai közé kerülnek.
    // Érdem visszamenőleg: a kasszabefizetésekért (a kassza naplójából) és a közös raktárba tett tárgyakért (az eseménynaplóból).
    // Kárpótlás: minden tag +100 érdem, és ahol volt bázis, a kassza +50 000 Ft.
    async function migrate133() {
        const EventModel = Admin && Admin.models && Admin.models.EventModel;
        const docs = await TeamModel.find({ m133: { $ne: true } }).lean();
        let n = 0;
        for (const raw of docs) {
            const rb = raw.base && raw.base.levels ? raw.base.levels : {};
            let refund = 0; const mats = {};
            Object.entries(TB.RETIRED).forEach(([k, def]) => {
                const L = Math.max(0, Math.min(def.levels.length, Math.floor(Number(rb[k]) || 0)));
                for (let i = 0; i < L; i++) { refund += def.levels[i].price; Object.entries(def.levels[i].req).forEach(([ik, c]) => { mats[ik] = (mats[ik] || 0) + c; }); }
            });
            const hadBase = !!(raw.base && typeof raw.base.lat === 'number');
            const members = Array.isArray(raw.members) ? raw.members : [];
            const back = {};
            (Array.isArray(raw.bankLog) ? raw.bankLog : []).forEach(e => { if (e && e.who && members.includes(e.who) && Number(e.amount) > 0 && /Befizet/i.test(String(e.what || ''))) back[e.who] = (back[e.who] || 0) + Math.floor(Number(e.amount) * TB.MERIT.DEPOSIT_PCT); });
            if (EventModel && members.length) {
                try {
                    const evs = await EventModel.find({ type: 'team_stash_put', user: { $in: members } }, { user: 1, data: 1 }).lean();
                    evs.forEach(e => { const d = e.data || {}; const v = worth({ key: d.key, count: Number(d.count) || 1 }); back[e.user] = (back[e.user] || 0) + Math.floor(v * TB.MERIT.DONATE_PCT); });
                } catch (e) { /* napló nélkül is megy */ }
            }
            await withTeam(raw._id, (t) => {
                if (!t || t.m133) return nosave(null);
                if (refund) addBank(t, refund, null, 'Visszatérítés: megszűnt bázisépületek');
                if (hadBase) addBank(t, 500, null, 'Kárpótlás az átállásért');
                Object.entries(mats).forEach(([k, c]) => { if (ctx.itemDatabase && ctx.itemDatabase[k]) { const slot = { key: k, count: c }; if (!mergeInto(t.stash, slot)) t.stash.push(slot); } });
                t.members.forEach(m => addMerit(t, m, TB.MERIT.WELCOME + (back[m] || 0)));
                t.m133 = true;
                addLog(t, 'A csapatbázis átalakult: csapatközpont, gyülekezőhely és csapatbolt. A megszűnt épületek árát visszakaptátok, és mindenki kapott érdemet.');
                return { ok: true };
            }).catch(e => console.error('Csapat-átállás hiba:', e.message));
            n++;
        }
        if (n) console.log(`v0.1.133 csapat-átállás: ${n} csapat`);
    }
    if (!process.env.SG_NO_TIMERS) setTimeout(() => migrate133().catch(e => console.error('Csapat-átállás hiba:', e.message)), 15000);
    // ---------- CSAPATBÁZISOK A TÉRKÉPEN (v0.1.71) ----------
    const dist = (a, b) => { const R = 6371000, r = (x) => x * Math.PI / 180; const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
    const itemName = (k) => (ctx.itemDatabase && ctx.itemDatabase[k] ? ctx.itemDatabase[k].name : k);
    let basesCache = null, basesAt = 0;
    async function basesAll() {
        if (basesCache && Date.now() - basesAt < 60000) return basesCache;
        const docs = await TeamModel.find({ base: { $ne: null } }, { name: 1, tag: 1, base: 1, emblem: 1, owner: 1 }).lean();
        basesCache = docs.filter(d => d.base && typeof d.base.lat === 'number' && !staffTeam(d)).map(d => ({ id: d._id, name: d.name, tag: d.tag, lat: d.base.lat, lng: d.base.lng, emblem: T.normEmblem(d.emblem) }));
        basesAt = Date.now();
        return basesCache;
    }
    async function basesFor(username) {
        const mineId = await myTeamId(username);
        const list = (await basesAll()).map(b => ({ ...b, mine: b.id === mineId }));
        if (mineId && !list.some(b => b.mine)) { // a stáb csapata a listában nincs, de a saját tagjai lássák
            const d = await TeamModel.findById(mineId, { name: 1, tag: 1, base: 1, emblem: 1 }).lean();
            if (d && d.base && typeof d.base.lat === 'number') list.push({ id: d._id, name: d.name, tag: d.tag, lat: d.base.lat, lng: d.base.lng, emblem: T.normEmblem(d.emblem), mine: true });
        }
        return list;
    }
    function broadcastBases() { basesCache = null; for (const n of Object.keys(activePlayers)) basesFor(n).then(list => emitTo(n, 'team_bases', { list })).catch(() => { }); }
    // a csapat bázisa egy épp ott álló tagnak: műhely / olvasztó a barkácsoláshoz
    async function baseStation(username, station) {
        return false; // v0.1.133: a csapatműhely és -kohó megszűnt (mindenki a saját menedékében barkácsol)
        const id = await myTeamId(username); if (!id) return false;
        const d = await TeamModel.findById(id, { base: 1 }).lean(); if (!d || !d.base || typeof d.base.lat !== 'number') return false;
        const key = station === 'smelter' ? 'smelter' : station === 'workshop' ? 'workbench' : null; if (!key || TB.level(d.base, key) < 1) return false;
        const e = activePlayers[username]; if (!e || typeof e.lat !== 'number') return false;
        return dist(e, d.base) <= TB.RANGE + 10;
    }
    // v0.1.142: a csapat központjánál áll-e (a csapatbolthoz)
    async function atBase(username) {
        const id = await myTeamId(username); if (!id) return false;
        const d = await TeamModel.findById(id, { base: 1 }).lean(); if (!d || !d.base || typeof d.base.lat !== 'number') return false;
        const e = activePlayers[username]; if (!e || typeof e.lat !== 'number') return false;
        return dist(e, d.base) <= TB.RANGE + 10;
    }
    // v0.1.142: milyen messze van a központ (méter; nincs központ: Infinity) – a csapatfutárhoz
    async function baseDistance(username) {
        const id = await myTeamId(username); if (!id) return null;
        const d = await TeamModel.findById(id, { base: 1 }).lean(); if (!d || !d.base || typeof d.base.lat !== 'number') return Infinity;
        const e = activePlayers[username]; if (!e || typeof e.lat !== 'number') return null;
        return dist(e, d.base);
    }
    // v0.1.254: a központ helye (a csapatfutár idejéhez); nincs központ: null
    async function baseLoc(username) {
        const id = await myTeamId(username); if (!id) return null;
        const d = await TeamModel.findById(id, { base: 1 }).lean();
        return d && d.base && typeof d.base.lat === 'number' ? { lat: d.base.lat, lng: d.base.lng } : null;
    }
    // CSAPDAKERT: 6 óránként fog a közös raktárba (legfeljebb 4 kör gyűlik össze)
    function trapCatch() { const r = Math.random(); return r < 0.65 ? 'rabbit_carcass' : 'pheasant_carcass'; }
    async function baseTick() {
        const docs = await TeamModel.find({ 'base.levels.traps': { $gt: 0 } }, { _id: 1 }).lean();
        for (const d of docs) {
            await withTeam(d._id, (t) => {
                if (!t || !t.base) return nosave(null);
                const c = TB.catches(t.base); if (!c) return nosave(null);
                const every = TB.TRAP_EVERY_H * 3600000, rounds = Math.floor((Date.now() - (t.base.trapAt || Date.now())) / every);
                if (rounds < 1) return nosave(null);
                t.base.trapAt = Math.max(t.base.trapAt + rounds * every, Date.now() - TB.TRAP_MAX_ROUNDS * every);
                const n = Math.min(rounds, TB.TRAP_MAX_ROUNDS);
                const got = {};
                for (let i = 0; i < n * c; i++) {
                    if (Math.random() >= TB.TRAP_CHANCE) continue;
                    if (t.stash.length >= stashSlots(t)) break;
                    const key = trapCatch(); t.stash.push({ key, count: 1 }); got[key] = (got[key] || 0) + 1;
                }
                const txt = Object.entries(got).map(([k, v]) => `${v}× ${itemName(k)}`).join(', ');
                if (txt) addLog(t, `🪤 A csapdakert fogott: ${txt}`);
                return { ok: true };
            }).catch(() => { });
        }
    }
    // v0.1.133: a csapdakert megszűnt (az árát visszakapták), a baseTick nem fut

    // a játékos csapatának bónuszai most (szinkron; ha még nincs betöltve, betölti a háttérben és addig nincs bónusz)
    function perks(username) {
        if (!username) return NO_PERKS;
        const id = teamOf.get(username);
        if (id === undefined) { myTeamId(username).catch(() => { }); return NO_PERKS; }
        if (!id) return NO_PERKS;
        const raw = perkCache.get(String(id));
        if (!perkCache.has(String(id))) {
            perkCache.set(String(id), null);
            TeamModel.findById(id).lean().then(d => { if (d) perkCache.set(String(id), perkRaw(normalize(d))); else perkCache.delete(String(id)); }).catch(() => perkCache.delete(String(id)));
            return NO_PERKS;
        }
        return perksNow(raw); // null = épp töltődik → perksNow(null) = nincs bónusz
    }
    return { perks, baseStation, atBase, baseDistance, baseLoc, baseTick, basesAll, BOOSTS, stashView, stashPut, stashTake, stashReturn, stashSort, shopBuy, shopRefund, shopOrder, migrate133, UPG, renameUser, attach, info, onWalk, onEvent, flush, board, myTeamId, adminList, adminDetail, adminAction, adminChat, history, TeamModel, ChatModel };
}

module.exports = { setup, makeModel, makeChatModel, NAME_RE, TAG_RE };
