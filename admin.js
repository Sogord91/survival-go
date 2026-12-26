// admin.js – ADMIN RENDSZER (v0.1.13)
// Az admin oldal (/admin) adatai és műveletei, az eseménynapló, a bejelentések, a hibajelentések,
// az élő játékbeállítások (eventek) és a tiltások. Admin az, akinek a neve szerepel az ADMIN_USERS
// környezeti változóban (vesszővel elválasztva) – a belépés a játék saját tokenjével történik.
const { ftx } = require('./public/js/money.js'); // forint kijelzés (v0.1.53)
const mongoose = require('mongoose');
const path = require('path');
const fs = require('fs');
const { execFile } = require('child_process');
const XLSX = require('./xlsx');
const Roles = require('./public/js/roles');
const AiHelper = require('./ai-helper'); // v0.1.219: Rádiós, az AI segítő

const DAY = 86400000;
const TZ = 'Europe/Budapest';
const { dayKey, hourOf } = require('./tz'); // v0.1.126: gyorsítótárazott (a régi minden hívásnál új formázót épített, ettől akadt a szerver)
const localTime = (ms) => ms ? new Date(ms).toLocaleString('sv-SE', { timeZone: TZ }).slice(0, 16) : '';
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);

// ---------------- adatmodellek ----------------
const EVENT_KEEP_DAYS = 180;
const eventSchema = new mongoose.Schema({
    t: { type: Number, index: true }, type: { type: String, index: true }, user: { type: String, index: true },
    data: { type: mongoose.Schema.Types.Mixed, default: null }, at: { type: Date, expires: EVENT_KEEP_DAYS * 86400 }
});
const EventModel = mongoose.models.SurvivalEvent || mongoose.model('SurvivalEvent', eventSchema);
// v0.1.145: KAPCSOLÓDÓ FIÓKOK – honnan lép be egy fiók (a hálózat és a böngésző titkosított lenyomata, 30 napig).
// Csak jelzés az adminnak: ha két fiók ugyanarról a hálózatról vagy böngészőből jár, és egymás között mozgat pénzt vagy tárgyat.
const LINK_KEEP_DAYS = 30;
const accessSchema = new mongoose.Schema({ _id: String, u: { type: String, index: true }, ip: { type: String, index: true }, dev: { type: String, index: true },
    hw: { type: String, index: true }, // v0.1.179: a készülék típusának lenyomata (képernyő, videókártya, mag, időzóna) – böngészőcserét is túlél
    first: Number, last: Number, n: Number, at: { type: Date, expires: LINK_KEEP_DAYS * 86400 } }, { versionKey: false });
const AccessModel = mongoose.models.SurvivalAccess || mongoose.model('SurvivalAccess', accessSchema);
const crypto = require('crypto');
const linkSalt = () => String(process.env.JWT_SECRET || 'sg') + ':links';
const fp = (v) => v ? crypto.createHash('sha256').update(linkSalt() + ':' + v).digest('hex').slice(0, 16) : '';
// v0.1.179: FIÓKVÁLTÁS – ugyanazon a készüléken az egyik fiók kilép, és 20 percen belül egy másik lép be
const switchSchema = new mongoose.Schema({ _id: String, a: String, b: String, nDev: Number, nHw: Number, gap: Number, last: Number, at: { type: Date, expires: LINK_KEEP_DAYS * 86400 } }, { versionKey: false });
const SwitchModel = mongoose.models.SurvivalSwitch || mongoose.model('SurvivalSwitch', switchSchema);
const SWITCH_MS = 20 * 60000;
const lastOnKey = new Map(); // készülék-kulcs → { u, t } (belépés és kilépés is frissíti)
const hashes = (ip, dev, hw) => ({ ih: fp(String(ip || '').trim()), dh: fp(String(dev || '').replace(/[^a-zA-Z0-9-]/g, '').slice(0, 64)), hh: fp(String(hw || '').slice(0, 400)) });
function noteSwitch(user, key, kind, t) {
    if (!key) return;
    const prev = lastOnKey.get(key);
    if (prev && prev.u !== user && t - prev.t < SWITCH_MS) {
        const [a, b] = [prev.u, user].sort();
        SwitchModel.updateOne({ _id: a + '|' + b }, { $inc: { [kind === 'dev' ? 'nDev' : 'nHw']: 1 }, $min: { gap: Math.round((t - prev.t) / 60000) }, $set: { a, b, last: t, at: new Date(t) } }, { upsert: true }).catch(() => { });
    }
    lastOnKey.set(key, { u: user, t });
    if (lastOnKey.size > 20000) lastOnKey.clear();
}
function noteAccess(user, ip, dev, hw) {
    if (!user) return;
    const { ih, dh, hh } = hashes(ip, dev, hw);
    const t = Date.now();
    AccessModel.updateOne({ _id: `${user}|${ih}|${dh}` }, { $set: { u: user, ip: ih, dev: dh, ...(hh ? { hw: hh } : {}), last: t, at: new Date(t) }, $setOnInsert: { first: t }, $inc: { n: 1 } }, { upsert: true }).catch(() => { });
    if (dh) noteSwitch(user, 'd:' + dh, 'dev', t);
    if (hh && ih) noteSwitch(user, 'h:' + hh + ':' + ih, 'hw', t);
}
function noteLeave(user, ip, dev, hw) { // kilépéskor frissítjük, hogy a hosszú játék utáni váltást is lássuk
    if (!user) return;
    const { ih, dh, hh } = hashes(ip, dev, hw), t = Date.now();
    if (dh) lastOnKey.set('d:' + dh, { u: user, t });
    if (hh && ih) lastOnKey.set('h:' + hh + ':' + ih, { u: user, t });
}
// v0.1.180: HALÁLKORI MENTÉS – az új túlélő indításakor elmentjük a régi karaktert (7 napig), hogy jó okkal vissza lehessen állítani
const lifeSchema = new mongoose.Schema({ _id: String, u: { type: String, index: true }, t: Number, data: String, bag: String, at: { type: Date, expires: 7 * 86400 } }, { versionKey: false });
const LifeModel = mongoose.models.SurvivalLifeSnap || mongoose.model('SurvivalLifeSnap', lifeSchema);
function saveLife(user, dataStr, bagId) {
    if (!user || !dataStr) return;
    const t = Date.now();
    LifeModel.create({ _id: `${user}|${t}`, u: user, t, data: dataStr, bag: bagId || '', at: new Date(t) }).catch(e => console.error('Halálkori mentés hiba:', e.message));
}
// a halál után is megmaradó részek (a respawn is ezeket tartja meg) – visszaállításkor a mostani állapotuk marad
const LIFE_KEEP = ['stats', 'tutorial', 'daily', 'quests', 'season', 'pass', 'advent', 'winter', 'premiumSlots', 'shelter', 'newyear', 'bank', 'traderDay', 'atmDay', 'safe', 'collections', 'gymPass', 'insuredUntil', 'lastSeen'];
// v0.1.179: PÉNZNAPLÓ – játékosonként, naponként és műveletenként összesítve, mennyi pénz jött be és ment ki (60 napig)
const ledgerSchema = new mongoose.Schema({ _id: String, u: { type: String, index: true }, day: String, act: String, in: Number, out: Number, n: Number, last: Number, at: { type: Date, expires: 60 * 86400 } }, { versionKey: false });
const LedgerModel = mongoose.models.SurvivalLedger || mongoose.model('SurvivalLedger', ledgerSchema);
function noteMoney(user, act, delta) {
    if (!user || !delta || !Number.isFinite(delta)) return;
    const t = Date.now(), day = new Date(t + 3600000).toISOString().slice(0, 10), a = String(act || '?').slice(0, 60);
    LedgerModel.updateOne({ _id: `${user}|${day}|${a}` }, { $inc: { in: delta > 0 ? delta : 0, out: delta < 0 ? -delta : 0, n: 1 }, $set: { u: user, day, act: a, last: t, at: new Date(t) } }, { upsert: true }).catch(() => { });
}
// v0.1.179: HELYSZÍNEK – 3 percenként feljegyezzük, ki melyik kb. 200 m-es cellában van (30 napig).
// A ritka (legfeljebb 3 fiók által járt) közös helyek, pl. az otthon, erős jelek; a forgalmas helyek (főtér, bolt) nem számítanak.
const spotSchema = new mongoose.Schema({ _id: String, u: { type: String, index: true }, c: { type: String, index: true }, n: Number, last: Number, at: { type: Date, expires: LINK_KEEP_DAYS * 86400 } }, { versionKey: false });
const SpotModel = mongoose.models.SurvivalSpot || mongoose.model('SurvivalSpot', spotSchema);
const spotCell = (lat, lng) => fp('spot:' + Math.round(lat * 500) + ':' + Math.round(lng * 350)); // csak lenyomat: a helyet nem tároljuk visszaolvasható formában
function noteSpots(list) { // [{ u, lat, lng }]
    const t = Date.now();
    list.slice(0, 500).forEach(x => { if (!Number.isFinite(x.lat) || !Number.isFinite(x.lng)) return; const c = spotCell(x.lat, x.lng);
        SpotModel.updateOne({ _id: x.u + '|' + c }, { $inc: { n: 1 }, $set: { u: x.u, c, last: t, at: new Date(t) } }, { upsert: true }).catch(() => { }); });
}
// közös hálózat vagy böngésző két fiók között (az utolsó 30 napban)
// v0.1.171: a hálózat csak akkor számít, ha kevesen használják (otthoni net); a sok fiókos cím mobilnet vagy nyilvános wifi, az nem bizonyíték
const SHARED_IP_MIN = 4;
async function linkBetween(a, b) {
    if (!a || !b || a === b) return null;
    const rows = await AccessModel.find({ u: { $in: [a, b] } }, { u: 1, ip: 1, dev: 1 }).lean();
    const A = rows.filter(r => r.u === a), B = rows.filter(r => r.u === b);
    const dev = A.some(x => x.dev && B.some(y => y.dev === x.dev));
    const common = [...new Set(A.filter(x => x.ip && B.some(y => y.ip === x.ip)).map(x => x.ip))];
    let ip = false;
    if (common.length) { const since = Date.now() - LINK_KEEP_DAYS * 86400000; for (const h of common) { const us = await AccessModel.distinct('u', { ip: h, last: { $gt: since } }).catch(() => []); if (us.length < SHARED_IP_MIN) { ip = true; break; } } }
    return dev || ip ? { dev, ip } : null;
}
const FLOW_PARTNER = { transfer: (d) => d && d.to, trade: (d) => d && d.with, zsib_sold: (d) => d && d.buyer, zsib_swap: (d) => d && d.by, zsib_want: (d) => d && d.by, pvp_loot: (d) => d && d.owner };
const FLOW_NAMES = { transfer: 'átutalás', trade: 'csere', zsib_sold: 'Zsibárus-adásvétel', zsib_swap: 'Zsibárus-csere', zsib_want: 'Zsibárus-keresés teljesítése', pvp_loot: 'a másik zsákjából vett fel (pl. eldobott tárgyat)' };
function checkFlow(type, user, data) {
    const pick = FLOW_PARTNER[type]; if (!pick) return;
    const other = pick(data); if (!other || other === user) return;
    linkBetween(user, other).then(l => {
        if (!l) return;
        const t = Date.now();
        const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
        const detail = type === 'trade' ? `adott: ${data.gave || 'semmit'} · kapott: ${data.got || 'semmit'}` : '';
        EventModel.create({ t, type: 'alt_flag', user, data: { with: other, kind: type, what: FLOW_NAMES[type], dev: l.dev, ip: l.ip,
            amount: num(data.amount) || num(data.price) || num(data.money) || 0, detail }, at: new Date(t) }).catch(() => { });
    }).catch(() => { });
}
// v0.1.147: NYUGTÁZOTT fiókpárok (pl. család, lakótárs): a közös aktivitásukat külön listázzuk, nem riaszt
const altAckSchema = new mongoose.Schema({ _id: String, a: String, b: String, by: String, t: Number, note: String }, { versionKey: false });
const AltAckModel = mongoose.models.SurvivalAltAck || mongoose.model('SurvivalAltAck', altAckSchema);
const pairKey = (a, b) => [String(a), String(b)].sort().join('|');
// v0.1.150: EGYÜTT MOZGÓ fiókok: 3 percenként megnézzük, kik vannak 25 m-en belül egymáshoz, miközben mindketten mozognak.
// Csak a kapcsolódó fiókoknál mutatjuk (két valódi ember is sétálhat együtt; az a gyanús, ha közös hálózat/böngésző mellett mindig együtt vannak).
const coMoveSchema = new mongoose.Schema({ _id: String, a: String, b: String, n: Number, km: Number, first: Number, last: Number, at: { type: Date, expires: 30 * 86400 } }, { versionKey: false });
const CoMoveModel = mongoose.models.SurvivalCoMove || mongoose.model('SurvivalCoMove', coMoveSchema);
function noteCoMove(pairs) { // pairs: [{ a, b, km }]
    const t = Date.now();
    pairs.slice(0, 200).forEach(x => CoMoveModel.updateOne({ _id: pairKey(x.a, x.b) },
        { $inc: { n: 1, km: Math.round((x.km || 0) * 1000) / 1000 }, $set: { last: t, at: new Date(t), a: [x.a, x.b].sort()[0], b: [x.a, x.b].sort()[1] }, $setOnInsert: { first: t } },
        { upsert: true }).catch(() => { }));
}
const metricSchema = new mongoose.Schema({ t: { type: Number, index: true }, online: Number, names: [String], at: { type: Date, expires: 400 * 86400 } });
const MetricModel = mongoose.models.SurvivalMetric || mongoose.model('SurvivalMetric', metricSchema);
const settingSchema = new mongoose.Schema({ _id: String, value: mongoose.Schema.Types.Mixed });
const SettingModel = mongoose.models.SurvivalSetting || mongoose.model('SurvivalSetting', settingSchema);
const annSchema = new mongoose.Schema({ title: String, body: String, createdAt: Number, active: { type: Boolean, default: true }, author: String,
    publishAt: { type: Number, default: 0 }, published: { type: Boolean, default: true } }); // publishAt: időzített (éjféli) megjelenés (v0.1.36)
// a következő éjfél (magyar idő) időbélyege
function nextBudapestMidnight(now) {
    now = now || Date.now();
    const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Budapest', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now).split('-').map(Number);
    const guess = Date.UTC(p[0], p[1] - 1, p[2] + 1);
    const off = (t) => Date.parse(new Date(t).toLocaleString('sv-SE', { timeZone: 'Europe/Budapest' }).replace(' ', 'T') + 'Z') - t;
    return guess - off(guess);
}
const AnnouncementModel = mongoose.models.SurvivalAnnouncement || mongoose.model('SurvivalAnnouncement', annSchema);
const BUG_HUNTER_MIN = 10; // v0.1.143: ennyi elfogadott hibajelentés után jár a Hibavadász jelvény
const reportSchema = new mongoose.Schema({ t: Number, user: String, text: String, ua: String, status: { type: String, default: 'open' }, note: String, hunt: Boolean /* v0.1.143: hasznos jelzés (Hibavadász) */, at: { type: Date, expires: 365 * 86400 } });
const ReportModel = mongoose.models.SurvivalReport || mongoose.model('SurvivalReport', reportSchema);
// v0.1.146: HIÁNYZÓ ÉPÜLETEK – a játékos jelzi (a saját helyén), a stáb berajzolja az OSM-be, és frissíti a környéket
const missingSchema = new mongoose.Schema({ t: Number, user: String, lat: Number, lng: Number, acc: Number, kind: String, note: String, status: { type: String, default: 'open' }, doneBy: String, doneAt: Number, at: { type: Date, expires: 365 * 86400 } });
const MissingModel = mongoose.models.SurvivalMissing || mongoose.model('SurvivalMissing', missingSchema);
const MISSING_PER_DAY = 10;
async function reportMissing(user, d) {
    const day = Date.now() - 86400000;
    if (await MissingModel.countDocuments({ user, t: { $gt: day } }) >= MISSING_PER_DAY) return { success: false, message: `Egy nap legfeljebb ${MISSING_PER_DAY} hiányzó épületet jelezhetsz.` };
    const dup = await MissingModel.findOne({ status: 'open', lat: { $gt: d.lat - 0.0003, $lt: d.lat + 0.0003 }, lng: { $gt: d.lng - 0.0005, $lt: d.lng + 0.0005 } }).lean();
    if (dup) return { success: true, message: 'Ezt a helyet már jelezték, a stáb hamarosan berajzolja. Köszönjük!' };
    await MissingModel.create({ t: Date.now(), user, lat: d.lat, lng: d.lng, acc: d.acc, kind: d.kind, note: d.note, at: new Date() });
    return { success: true, message: 'Köszönjük, továbbítottuk a stábnak! Ha berajzolták, értesítést kapsz.' };
}
// csevegés a stábbal (v0.1.14): játékosonként egy beszélgetés
const supportSchema = new mongoose.Schema({ t: { type: Number, index: true }, user: { type: String, index: true }, from: String, staff: String, staffRole: String, text: String,
    readByStaff: { type: Boolean, default: false }, readByPlayer: { type: Boolean, default: false }, edited: Number, aiNote: String /* v0.1.219: a Rádiós (AI) átadási jegyzete a stábnak */, at: { type: Date, expires: 365 * 86400 } });
const SupportModel = mongoose.models.SurvivalSupport || mongoose.model('SurvivalSupport', supportSchema);

// ---------------- élő beállítások (eventek) ----------------
const DEFAULT_SETTINGS = { xpMultiplier: 1, lootMultiplier: 1, eventName: '', eventFrom: 0, eventUntil: 0 };
let settings = { ...DEFAULT_SETTINGS };
function normalizeSettings(s) {
    s = s || {};
    return {
        xpMultiplier: Math.min(5, Math.max(1, num(s.xpMultiplier, 1))),
        lootMultiplier: Math.min(5, Math.max(1, num(s.lootMultiplier, 1))),
        eventName: String(s.eventName || '').slice(0, 60),
        eventFrom: Math.max(0, num(s.eventFrom, 0)), // v0.1.183: időzített kezdés (0 = azonnal)
        eventUntil: Math.max(0, num(s.eventUntil, 0))
    };
}
// Lejárt event = alapértékek
function activeSettings() {
    if (settings.eventUntil && Date.now() > settings.eventUntil) return { ...DEFAULT_SETTINGS };
    if (settings.eventFrom && Date.now() < settings.eventFrom) return { ...DEFAULT_SETTINGS }; // v0.1.183: még nem kezdődött el
    return settings;
}
// Képesség-újraosztás ára (v0.1.20): nem jár le, mint az eventek
const Skills = require('./public/js/skills');
const Quests = require('./public/js/quests');
let skillPricesValue = { ...Skills.RESPEC_DEFAULTS };
function normalizeSkillPrices(v) {
    v = v || {};
    const clampN = (x, d, lo, hi) => Math.min(hi, Math.max(lo, Math.round(num(x, d))));
    return { moneyPerLevel: clampN(v.moneyPerLevel, 100, 0, 100000), crystalBase: clampN(v.crystalBase, 50, 0, 100000), crystalPerLevel: clampN(v.crystalPerLevel, 2, 0, 10000) };
}
function skillPrices() { return skillPricesValue; }
// Szolgáltatások ára (v0.1.23): csapat alapítás / címer / átnevezés / küldetéscsere, menedék költöztetése
const Prices = require('./public/js/prices');
let gamePricesValue = Prices.normalize(null);
function gamePrices() { return gamePricesValue; }
// v0.1.254: CSAPATFUTÁR – perc kilométerenként (menedék → központ), és a felső határ percben (0 = nincs határ)
const COURIER_DEFAULTS = { perKm: 1, maxMin: 120 };
let courierValue = { ...COURIER_DEFAULTS };
function normalizeCourier(v) { v = v || {}; const c = (x, d, lo, hi) => { const n = Number(x); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; }; return { perKm: c(v.perKm, 1, 0, 30), maxMin: Math.round(c(v.maxMin, 120, 0, 24 * 60)) }; }
function courierSettings() { return courierValue; }
function xpMultiplier() { return activeSettings().xpMultiplier; }
function lootMultiplier() { return activeSettings().lootMultiplier; }
function publicEvent() {
    const s = activeSettings();
    if (!s.eventName && s.xpMultiplier === 1 && s.lootMultiplier === 1) return null;
    return { name: s.eventName, xp: s.xpMultiplier, loot: s.lootMultiplier, until: s.eventUntil || null };
}

// ---------------- eseménynapló ----------------
// Nem várunk rá: a játékot soha nem lassítja és nem állítja meg a naplózás hibája
function logEvent(type, user, data) {
    const t = Date.now();
    EventModel.create({ t, type, user: user || null, data: data || null, at: new Date(t) }).catch(() => { });
    if (FLOW_PARTNER[type]) checkFlow(type, user, data); // v0.1.145: kapcsolódó fiókok közti pénz- és tárgymozgás
}
// A játékos mentésekor: mi változott (szintlépés, halál, átkutatás, barkács, győzelem)
function onPlayerSaved(username, before, p) {
    if (!before || !p) return;
    try {
        if (p.level > before.level) logEvent('level_up', username, { from: before.level, to: p.level });
        if (!before.dead && p.dead) logEvent('death', username, { level: p.level, by: before.enemy || null, building: before.building || null });
        const s = p.stats || {}, b = before.stats || {};
        if (num(s.buildingsLooted) > num(b.buildingsLooted)) logEvent('loot', username, { building: before.searchBuilding || null });
        if (num(s.itemsCrafted) > num(b.itemsCrafted)) logEvent('craft', username, { count: num(s.itemsCrafted) - num(b.itemsCrafted) });
        if (num(s.combatsWon) > num(b.combatsWon)) logEvent('combat_won', username, { enemy: before.enemy || null });
        if (before.dead && !p.dead) logEvent('respawn', username, null);
        // funkcióhasználat a számlálókból (v0.1.98, elemzés)
        [['animalsHunted', 'hunt'], ['fishCaught', 'fish'], ['herbsGathered', 'herb'], ['herbUses', 'drug'], ['booksRead', 'book']].forEach(([k, f]) => {
            const d = num(s[k]) - num(b[k]); if (d > 0) logEvent('feat', username, { f, n: d });
        });
        // Fagyos Csend és napi dolgok (v0.1.18): a monitorozáshoz
        const d = p.daily || {};
        if (d.lastDay && d.lastDay !== before.dailyDay) logEvent('daily_claim', username, { day: num(d.streak), date: d.lastDay });
        const opened = (p.advent && Array.isArray(p.advent.opened)) ? p.advent.opened : [];
        if (!(p.advent && p.advent.test)) opened.filter(x => !before.adventOpened.includes(x)).forEach(day => logEvent('advent_open', username, { day, catchup: !!(p.advent.catchupDay && p.advent.catchupDay !== before.adventCatchup) }));
        const shId = p.shelter && p.shelter.buildingId;
        if (shId && shId !== before.shelterId) logEvent('shelter_claim', username, { building: p.shelter.name || null, move: !!before.shelterId });
    } catch (e) { /* a napló hibája nem állíthatja meg a mentést */ }
}
function snapshotBefore(p) {
    return {
        level: p.level, dead: !!p.dead, stats: { ...(p.stats || {}) },
        enemy: p.combat && p.combat.enemy ? p.combat.enemy.key : null,
        building: p.combat ? p.combat.buildingName : null,
        dailyDay: p.daily ? p.daily.lastDay || null : null,
        adventOpened: (p.advent && !p.advent.test && Array.isArray(p.advent.opened)) ? [...p.advent.opened] : [],
        adventCatchup: p.advent ? p.advent.catchupDay || null : null,
        shelterId: p.shelter ? p.shelter.buildingId || null : null
    };
}

// ---------------- szerverhibák gyűjtése ----------------
const errorLog = []; let errorCount = 0; const startedAt = Date.now();
// v0.1.178: A GÉP ÁLLAPOTA (memória, processzor, lemez) + percenkénti minta az utolsó 24 órából
const os = require('os');
function machineNow() {
    let avail = os.freemem();
    try { const m = /MemAvailable:\s+(\d+)/.exec(fs.readFileSync('/proc/meminfo', 'utf8')); if (m) avail = Number(m[1]) * 1024; } catch (e) { /* nem Linux */ }
    let disk = null;
    try { const s = fs.statfsSync('/'); disk = { total: s.blocks * s.bsize, free: s.bavail * s.bsize }; } catch (e) { /* régi Node */ }
    const mem = process.memoryUsage();
    return { total: os.totalmem(), avail, load: os.loadavg().map(x => Math.round(x * 100) / 100), cpus: (os.cpus() || []).length || 1, disk, rss: mem.rss, heap: mem.heapUsed };
}
const MEM_HIST = []; // { t, rss (MB), used (MB, a gép), load }
const MEM_WARN = { availPct: 15, rssMb: 2500 }; // riasztás: ha a gépen 15% alá megy a szabad memória, vagy a játék 2,5 GB fölé nő
function memSample() {
    try { const m = machineNow(); MEM_HIST.push({ t: Date.now(), rss: Math.round(m.rss / 1048576), used: Math.round((m.total - m.avail) / 1048576), load: m.load[0] }); if (MEM_HIST.length > 1440) MEM_HIST.shift(); } catch (e) { /* */ }
}
if (!process.env.SG_NO_TIMERS) { memSample(); const t = setInterval(memSample, 60000); if (t.unref) t.unref(); }
const origError = console.error.bind(console);
console.error = (...args) => {
    // a könyvtárak elavulási figyelmeztetései (pl. Mongoose "Warning: ... deprecated") nem valódi hibák
    const first = String(args[0] && args[0].message ? args[0].message : args[0] || '');
    if (/Warning:|DeprecationWarning/.test(first)) return origError(...args);
    errorCount++;
    errorLog.unshift({ t: Date.now(), text: args.map(a => (a && a.stack) ? a.stack.split('\n').slice(0, 3).join(' | ') : String(a)).join(' ').slice(0, 400) });
    if (errorLog.length > 100) errorLog.length = 100;
    origError(...args);
};

// ---------------- tiltás ----------------
function banInfo(user) {
    if (!user || !user.bannedUntil || user.bannedUntil < Date.now()) return null;
    const forever = user.bannedUntil > Date.now() + 50 * 365 * DAY;
    return {
        until: user.bannedUntil, reason: user.banReason || '',
        message: `A fiókodat ${forever ? 'véglegesen' : localTime(user.bannedUntil) + '-ig'} felfüggesztettük.${user.banReason ? ' Ok: ' + user.banReason : ''} Kérdés esetén: info@survivalgo.hu`
    };
}

// ---------------- összeállítás (setup) ----------------
let ctx = null;
const adminNames = () => String(process.env.ADMIN_USERS || '').split(',').map(s => s.trim().toLocaleLowerCase('hu')).filter(Boolean);
function isAdminName(name) { return !!name && adminNames().includes(String(name).toLocaleLowerCase('hu')); }
// a felhasználó stáb rangja: az ADMIN_USERS-ben szereplő mindig tulajdonos, a többieké az adatbázisból (role mező)
function roleOf(user) {
    if (!user) return '';
    if (isAdminName(user.username)) return 'owner';
    return Roles.isStaff(user.role) && user.role !== 'owner' ? user.role : '';
}

// A stáb nevei (a nyilvános toplistákból kimaradnak). 5 percenként frissül.
let staffSet = new Set();
let staffRoles = new Map(); // v0.1.231: név -> rang (a riasztásokhoz)
async function refreshStaff() {
    try {
        const users = await ctx.PlayerModel.find({}, { username: 1, role: 1 }).lean(); // v0.1.180: csak a név és a rang kell (5 percenként fut, ne töltse be az egész adatbázist)
        staffSet = new Set(users.filter(u => roleOf(u)).map(u => String(u.username)));
        staffRoles = new Map(users.filter(u => roleOf(u)).map(u => [String(u.username), roleOf(u)])); // v0.1.231
    } catch (e) { /* marad a régi */ }
}
// v0.1.154: ki van épp bent az admin panelben (az utolsó admin kérés ideje). Amíg bent van, a karaktere nem éhezik / szomjazik.
const adminSeen = new Map();
function inAdminPanel(name) { const t = adminSeen.get(String(name)); return !!t && Date.now() - t < 3 * 60000; }
// v0.1.231: azok a stábtagok, akiknek megvan az adott joguk (pl. a csalás-riasztáshoz)
function staffWith(perm) { return [...staffRoles.entries()].filter(([, r]) => Roles.can(r, perm)).map(([n]) => n); }
function isStaffName(name) { return !!name && (staffSet.has(String(name)) || isAdminName(name)); }

function setup(c) {
    ctx = c;
    refreshStaff(); setInterval(refreshStaff, 5 * 60000);
    const { app, io, PlayerModel, config, authToken, activePlayers } = c;

    SettingModel.findById('game').lean().then(d => { if (d) settings = normalizeSettings(d.value); }).catch(() => { });
    // v0.1.183: az időzített event magától indul és ér véget: ha változik, szólunk a játékosoknak
    let evSeen = JSON.stringify(publicEvent());
    if (!c.noTimers) setInterval(() => { const now = JSON.stringify(publicEvent()); if (now !== evSeen) { evSeen = now; io.emit('game_event', { event: publicEvent() }); } }, 30000);
    SettingModel.findById('skills').lean().then(d => { if (d) skillPricesValue = normalizeSkillPrices(d.value); }).catch(() => { });
    SettingModel.findById('prices').lean().then(d => { if (d) gamePricesValue = Prices.normalize(d.value); }).catch(() => { });
    SettingModel.findById('courier').lean().then(d => { if (d) courierValue = normalizeCourier(d.value); }).catch(() => { }); // v0.1.254

    // 10 percenként rögzítjük, hányan vannak online (napszak-grafikonhoz, csúcsokhoz)
    const snap = () => {
        const names = Object.keys(activePlayers);
        const t = Date.now();
        MetricModel.create({ t, online: names.length, names, at: new Date(t) }).catch(() => { });
    };
    if (!c.noTimers) { setTimeout(snap, 30000); setInterval(snap, 10 * 60000); }

    // GAZDASÁG PILLANATKÉP (v0.1.63): 6 óránként a játékban lévő összes készpénz és banki pénz (a pénzkészlet görbéjéhez)
    const econSnap = async () => {
        try {
            const r = await PlayerModel.aggregate([{ $group: { _id: null, cash: { $sum: { $ifNull: ['$playerData.money', 0] } }, bank: { $sum: { $ifNull: ['$playerData.bank', 0] } }, n: { $sum: 1 } } }]);
            const g = r && r[0]; if (g) logEvent('econ', null, { cash: Math.round(g.cash), bank: Math.round(g.bank), players: g.n });
        } catch (e) { /* adatbázis nélkül kihagyjuk */ }
    };
    if (!c.noTimers) { setTimeout(econSnap, 60000); setInterval(econSnap, 6 * 3600000); }

    // --- hitelesítés: a játék tokenje + ADMIN_USERS ---
    const needAdmin = (perm) => async (req, res, next) => {
        let payload;
        try {
            const header = req.headers.authorization || '';
            const token = header.startsWith('Bearer ') ? header.slice(7) : String((req.query && req.query.token) || '');
            payload = authToken.verify(token, config.JWT_SECRET);
        } catch (e) {
            return res.status(401).json({ success: false, message: 'Jelentkezz be a stábhoz tartozó fiókoddal.' });
        }
        const user = payload && await PlayerModel.findOne({ username: payload.username }, { username: 1, role: 1, bannedUntil: 1 }).lean();
        const role = roleOf(user);
        if (!role || banInfo(user)) return res.status(403).json({ success: false, message: 'Ehhez a fiókhoz nincs admin jog.' });
        if (perm && !Roles.can(role, perm)) return res.status(403).json({ success: false, denied: true, message: `Ehhez a művelethez nincs jogod (${Roles.info(role).name}).` });
        req.admin = user.username; req.role = role; adminSeen.set(String(user.username), Date.now()); // v0.1.154: amíg az admin panel nyitva van, a karakter nem éhezik
        return next();
    };
    const route = (method, url, fn, perm) => app[method](url, needAdmin(perm || 'view'), async (req, res) => {
        try { await fn(req, res); } catch (e) { console.error('Admin hiba:', url, e); res.status(500).json({ success: false, message: 'Szerverhiba: ' + e.message }); }
    });
    const deny = (res, msg) => res.status(403).json({ success: false, denied: true, message: msg || 'Ehhez a művelethez nincs jogod.' });
    const audit = (req, action, target, data) => logEvent('admin', req.admin, { action, target, ...(data || {}) });

    app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));
    require('./deploy').setup({ route, audit, io, SettingModel, noTimers: c.noTimers }); // v0.1.166: napi ritmus, Discord // v0.1.154: frissítés feltöltése az admin panelből (csak a tulajdonos)

    route('get', '/api/admin/me', async (req, res) => res.json({ success: true, username: req.admin, role: req.role, roleName: Roles.info(req.role).name, perms: Roles.permsOf(req.role) }));

    // ---- áttekintés ----
    let overviewCache = null; // a 7 napos (alap) nézet; a többi időszak külön gyorsítótárban (v0.1.154)
    const ovCache = new Map();
    async function getOverview(span) {
        const c = ovCache.get(span); if (c && Date.now() - c.t < 25000) return c.data;
        const data = await buildOverview(span); ovCache.set(span, { t: Date.now(), data }); if (ovCache.size > 8) ovCache.delete(ovCache.keys().next().value);
        if (span === 7) overviewCache = { t: Date.now(), data };
        return data;
    }
    if (process.env.SG_TEST) global.__buildOverview = (span) => buildOverview(span);
    route('get', '/api/admin/overview', async (req, res) => {
        const span = Math.max(1, Math.min(45, Math.round(Number(req.query.days) || 7)));
        res.json(redact(await getOverview(span), req.role));
    });

    // v0.1.154: RIASZTÁSOK a tulajdonos(ok) telefonjára (push): ha az új játékosoknál sok a GPS-hiba, vagy új hibajelentés jött.
    // Félóránként néz rá; ugyanazért a riasztásért naponta legfeljebb egyszer szól (hibajelentésnél csak ha nőtt a szám).
    const alertSent = new Map(); let lastReports = null;
    async function alertCheck() {
        try {
            if (!ctx.push || !ctx.push.notifyUser) return;
            const owners = adminNames(); if (!owners.length) return;
            const users = await PlayerModel.find({}, { username: 1 }).lean();
            const names = users.map(u => u.username).filter(n => owners.includes(String(n).toLocaleLowerCase('hu')));
            const send = async (key, msg) => { const day = dayKey(Date.now()); if (alertSent.get(key) === day) return; alertSent.set(key, day); for (const n of names) await ctx.push.notifyUser(n, { ...msg, url: '/admin.html', tag: 'admin-' + key }).catch(() => 0); };
            const data = overviewCache && Date.now() - overviewCache.t < 10 * 60000 ? overviewCache.data : await getOverview(7);
            const nb = data.newbies && data.newbies.cur;
            if (nb && nb.n >= 10 && nb.gps / nb.n >= 0.4) await send('gps', { title: '⚠ Survival GO: GPS-hiba', body: `Az elmúlt 7 nap új játékosainak ${Math.round(100 * nb.gps / nb.n)}%-ánál nem működött a GPS (${nb.gps} / ${nb.n} fő).` });
            const rep = data.totals && data.totals.openReports;
            if (lastReports !== null && rep > lastReports) { alertSent.delete('rep'); await send('rep', { title: '🐞 Új hibajelentés', body: `${rep} nyitott hibajelentés vár rád az admin panelben.` }); }
            lastReports = rep;
            const errs = data.server && Array.isArray(data.server.recentErrors) ? data.server.recentErrors.filter(e => e && e.t && Date.now() - e.t < 30 * 60000).length : 0;
            if (errs >= 5) await send('srv', { title: '🔥 Szerverhibák', body: `Az elmúlt fél órában ${errs} szerverhiba történt. Nézd meg a Szerver fület.` });
            // v0.1.178: memória-riasztás (a gép szabad memóriája vagy a játék mérete)
            const m = machineNow(), availPct = Math.round(100 * m.avail / m.total), rssMb = Math.round(m.rss / 1048576);
            if (availPct < MEM_WARN.availPct || rssMb > MEM_WARN.rssMb) await send('mem', { title: '⚠ Survival GO: fogy a memória', body: `A gépen ${availPct}% szabad memória maradt, a játék ${rssMb} MB-ot használ. Nézd meg a Szerver fület; egy újraindítás felszabadítja.` });
        } catch (e) { /* a riasztás nem állíthatja meg a szervert */ }
    }
    { const t1 = setTimeout(alertCheck, 3 * 60000), t2 = setInterval(alertCheck, 30 * 60000); if (t1.unref) t1.unref(); if (t2.unref) t2.unref(); }

    // v0.1.159: A FŐ SZÁMOK RÉSZLETEI – a kártyára kattintva ki az, aki mögötte van (név, mikor, mit csinált)
    const GPS_CODE = { 1: 'nem adott engedélyt', 2: 'nincs jel', 3: 'túl lassú jel' };
    async function kpiDetail(kind, span) {
        const now = Date.now(), from = now - span * DAY;
        const users = await allUsers();
        const pd = (u) => u.playerData || {};
        const base = (u) => ({ name: u.username, lvl: num(pd(u).level) || 1, seen: num(pd(u).lastSeen) || null, reg: regTime(u), online: !!activePlayers[u.username] });
        const newbies = () => users.filter(u => regTime(u) >= from);
        if (kind === 'active') return { title: 'Aktív az elmúlt 24 órában', cols: ['Név', 'Szint', 'Utoljára', 'Regisztrált'], rows: users.filter(u => pd(u).lastSeen && now - pd(u).lastSeen < DAY).map(base).sort((a, b) => b.seen - a.seen).map(r => [r.name + (r.online ? ' ●' : ''), r.lvl, r.seen, r.reg]), types: ['name', 'num', 'time', 'date'] };
        if (kind === 'all') return { title: `Összes játékos (${users.length})`, cols: ['Név', 'Szint', 'Regisztrált', 'Utoljára', 'Épület', 'Állapot'],
            rows: users.map(u => ({ ...base(u), looted: num(pd(u).stats && pd(u).stats.buildingsLooted), ban: !!(u.bannedUntil && u.bannedUntil > now) })).sort((a, b) => (b.seen || 0) - (a.seen || 0))
                .map(r => [r.name + (r.online ? ' ●' : ''), r.lvl, r.reg, r.seen, r.looted, r.ban ? 'kitiltva' : r.online ? 'online' : !r.seen ? 'még nem játszott' : now - r.seen < DAY ? 'ma aktív' : now - r.seen < 7 * DAY ? 'a héten aktív' : 'régóta nem jött']),
            types: ['name', 'num', 'date', 'time', 'num', 'text'] };
        if (kind === 'online') return { title: 'Most online', cols: ['Név', 'Szint', 'Regisztrált'], rows: users.filter(u => activePlayers[u.username]).map(base).sort((a, b) => b.lvl - a.lvl).map(r => [r.name, r.lvl, r.reg]), types: ['name', 'num', 'date'] };
        if (kind === 'new' || kind === 'gps' || kind === 'loot') {
            const ev = await EventModel.find({ t: { $gte: from - DAY }, type: 'gps_error' }, { user: 1, t: 1, data: 1 }).lean();
            const gps = new Map(); ev.forEach(e => { if (e.user && !gps.has(e.user)) gps.set(e.user, e.data || {}); });
            let list = newbies().map(u => ({ ...base(u), looted: num(pd(u).stats && pd(u).stats.buildingsLooted), walked: Math.round(num(pd(u).stats && pd(u).stats.walkedMeters) / 100) / 10, g: gps.get(u.username) }));
            if (kind === 'gps') list = list.filter(r => r.g);
            if (kind === 'loot') list = list.sort((a, b) => (a.looted > 0) - (b.looted > 0));
            const gtxt = (g) => g ? [GPS_CODE[g.code] || 'hiba', g.browser, g.os, g.pwa ? 'telepítve' : ''].filter(Boolean).join(' · ') : '';
            return {
                title: kind === 'gps' ? 'GPS-hibába futott újak' : kind === 'loot' ? 'Új játékosok: eljutottak-e az első épületig' : 'Új játékosok',
                cols: ['Név', 'Regisztrált', 'Szint', 'Épület', 'Séta (km)', 'GPS', 'Utoljára'],
                rows: list.sort((a, b) => kind === 'loot' ? 0 : b.reg - a.reg).map(r => [r.name + (r.online ? ' ●' : ''), r.reg, r.lvl, r.looted, r.walked, gtxt(r.g), r.seen]),
                types: ['name', 'time', 'num', 'num', 'num', 'text', 'time']
            };
        }
        if (kind === 'retention') {
            const ev = await EventModel.find({ t: { $gte: now - 15 * DAY }, user: { $ne: null } }, { user: 1, t: 1 }).lean();
            const act = new Map(); ev.forEach(e => { const k = dayKey(e.t); if (!act.has(k)) act.set(k, new Set()); act.get(k).add(e.user); });
            const rows = [];
            for (let i = 14; i >= 1; i--) {
                const d0 = now - i * DAY, k0 = dayKey(d0), k1 = dayKey(d0 + DAY);
                const regs = users.filter(u => dayKey(regTime(u)) === k0);
                const back = regs.filter(u => act.has(k1) && act.get(k1).has(u.username));
                const wk = regs.filter(u => { for (let j = 1; j <= 7; j++) { const s = act.get(dayKey(d0 + j * DAY)); if (s && s.has(u.username)) return true; } return false; });
                rows.push([k0, regs.length, back.length, regs.length ? Math.round(100 * back.length / regs.length) + '%' : '–', wk.length, back.map(u => u.username).join(', ')]);
            }
            return { title: 'Visszatérés napi bontásban (regisztráció napja szerint)', cols: ['Nap', 'Új', 'Másnap vissza', '%', 'Első héten', 'Kik jöttek vissza másnap'], rows: rows.reverse(), types: ['text', 'num', 'num', 'text', 'num', 'text'] };
        }
        if (kind === 'play') {
            const ev = await EventModel.find({ t: { $gte: from }, type: 'session' }, { user: 1, data: 1 }).lean();
            const m = new Map(); ev.forEach(e => { if (!e.user) return; const r = m.get(e.user) || { min: 0, n: 0 }; r.min += num(e.data && e.data.ms) / 60000; r.n++; m.set(e.user, r); });
            const lv = new Map(users.map(u => [u.username, num(pd(u).level) || 1]));
            return { title: `Játékidő játékosonként (${span === 1 ? 'ma' : span + ' nap'})`, cols: ['Név', 'Szint', 'Perc', 'Alkalom', 'Átlag / alkalom'], rows: [...m.entries()].sort((a, b) => b[1].min - a[1].min).map(([n, r]) => [n, lv.get(n) || '', Math.round(r.min), r.n, Math.round(r.min / Math.max(1, r.n))]), types: ['name', 'num', 'num', 'num', 'num'] };
        }
        if (kind === 'rating') {
            const ev = await EventModel.find({ type: 'feedback' }, { user: 1, t: 1, data: 1 }).sort({ t: -1 }).limit(500).lean();
            const rated = ev.filter(e => e.data && !e.data.skip && num(e.data.r) > 0);
            const dist = [5, 4, 3, 2, 1].map(r => [r + ' ★', rated.filter(e => num(e.data.r) === r).length]);
            return { title: `Értékelések (${rated.length} db)`, summary: dist, cols: ['Mikor', 'Név', 'Csillag', 'Vélemény', 'Eszköz'], rows: rated.map(e => [e.t, e.user, '★'.repeat(num(e.data.r)), e.data.text || '', e.data.os || '']), types: ['time', 'name', 'text', 'text', 'text'] };
        }
        return { error: 'Ismeretlen adat.' };
    }
    if (process.env.SG_TEST) global.__kpi = kpiDetail;
    route('get', '/api/admin/kpi', async (req, res) => {
        const span = Math.max(1, Math.min(45, Math.round(Number(req.query.days) || 7)));
        const d = await kpiDetail(String(req.query.kind || ''), span);
        res.json({ success: !d.error, ...d });
    });
    function redact(data, role) {
        if (Roles.can(role, 'server')) return data;
        return { ...data, server: { ...data.server, recentErrors: [] } };
    }
    // GAZDASÁG ÉS AZ ÚJ RENDSZEREK FIGYELÉSE (v0.1.63)
    // Banki átutalások figyelése (v0.1.68): összesítés + gyanús minták (több fiókból egy helyre gyűjtés, sok utalás ugyanannak, nagy összeg, friss fiók)
    function transferWatch(list, users, now) {
        const LARGE = 20000; // 2 000 000 Ft felett „nagy” utalás
        const reg = new Map(users.map(u => [String(u.username).toLowerCase(), regTime(u)]));
        const key = n => String(n || '').toLowerCase();
        const name = new Map(users.map(u => [key(u.username), u.username]));
        const nm = n => name.get(key(n)) || n;
        const sum = list.reduce((a, x) => a + x.amount, 0), fees = list.reduce((a, x) => a + x.fee, 0);
        const agg = (by) => { const m = {}; list.forEach(x => { const k = nm(x[by]); const r = m[k] || (m[k] = { name: k, n: 0, sum: 0, peers: new Set() }); r.n++; r.sum += x.amount; r.peers.add(nm(by === 'from' ? x.to : x.from)); }); return Object.values(m).map(r => ({ name: r.name, n: r.n, sum: r.sum, peers: r.peers.size })).sort((a, b) => b.sum - a.sum); };
        const senders = agg('from'), receivers = agg('to');
        const alerts = [];
        receivers.forEach(r => { if (r.peers >= 3) alerts.push({ level: 'red', who: r.name, text: `${r.peers} különböző játékostól kapott utalást (${r.n} db)`, amount: r.sum }); });
        const pairs = {};
        list.forEach(x => { const k = nm(x.from) + '→' + nm(x.to); const r = pairs[k] || (pairs[k] = { from: nm(x.from), to: nm(x.to), n: 0, sum: 0 }); r.n++; r.sum += x.amount; });
        Object.values(pairs).forEach(r => { if (r.n >= 5) alerts.push({ level: 'yellow', who: r.to, text: `${r.from} már ${r.n}× utalt neki`, amount: r.sum }); });
        list.forEach(x => {
            if (x.amount >= LARGE) alerts.push({ level: 'yellow', who: nm(x.to), text: `nagy utalás ${nm(x.from)} játékostól`, amount: x.amount, t: x.t });
            const r = reg.get(key(x.from));
            if (r && x.t - r < 3 * DAY && x.amount >= 1000) alerts.push({ level: 'red', who: nm(x.to), text: `${nm(x.from)} a regisztrációja utáni 3 napon belül utalt neki`, amount: x.amount, t: x.t });
        });
        alerts.sort((a, b) => (a.level === b.level ? b.amount - a.amount : a.level === 'red' ? -1 : 1));
        return { n: list.length, sum, fees, users: new Set(list.map(x => key(x.from))).size, senders: senders.slice(0, 10), receivers: receivers.slice(0, 10),
            alerts: alerts.slice(0, 30), recent: list.sort((a, b) => b.t - a.t).slice(0, 40).map(x => ({ ...x, from: nm(x.from), to: nm(x.to) })) };
    }
    async function economyDetails(users, events, now) {
        const W = now - 7 * DAY;
        let bank = 0, safeItems = 0, safeSlots = 0, insured = 0, gym = 0, pub = 0, refined = 0, walletMoney = 0;
        const bounties = [];
        users.forEach(u => {
            const p = u.playerData || {};
            bank += num(p.bank); walletMoney += num(p.walletMoney);
            if (p.safe) { safeSlots += num(p.safe.slots); safeItems += (p.safe.items || []).length; }
            if (num(p.insuredUntil) > now) insured++;
            if (num(p.gymPass) > now) gym++;
            if (num(p.pubUntil) > now) pub++;
            if (p.refine && Object.keys(p.refine).length) refined++;
            if (num(u.bounty) > 0) bounties.push({ name: u.username, bounty: num(u.bounty), bandit: num(u.banditUntil) > now });
        });
        bounties.sort((a, b) => b.bounty - a.bounty);
        // pénzmozgás az elmúlt 7 napban (a 'money' naplóból: + bevétel, - kiadás)
        const flows = {};
        const KIND = { trader_sell: 'Eladás a kereskedőnek', trader_buy: 'Vásárlás a kereskedőtől', crate_buy: 'Láda vásárlás', safe_buy: 'Bankszéf rekesz', doctor: 'Orvos', bank_fee: 'Banki díj',
            gym_pass: 'Edzőtermi bérlet', refine: 'Fegyverfinomítás', renovate: 'Felújítás', pub: 'Kocsma', intel: 'Hírszerző', motel: 'Motel', radio_ad: 'Rádióhirdetés', insurance: 'Biztosítás',
            lotto: 'Lottószelvény', lotto_refund: 'Lottó visszatérítés', lotto_win: 'Lottónyeremény', workshop_repair: 'Műhelyes javítás', shelter_rush: 'Építés gyorsítása', shelter_space: 'Raktárbővítés', bounty: 'Vérdíj kitűzése', bounty_won: 'Vérdíj kifizetve', transfer_fee: 'Átutalási díj' };
        const crates = { common: 0, rare: 0, epic: 0, legend: 0 }, legends = [];
        let trades = 0;
        const tr = [];
        events.forEach(e => {
            if (e.t < W) return;
            if (e.type === 'money' && e.data) {
                const k = e.data.kind || '?'; const f = flows[k] || (flows[k] = { kind: k, name: KIND[k] || k, n: 0, sum: 0, users: new Set() });
                f.n++; f.sum += num(e.data.amount); f.users.add(e.user);
            } else if (e.type === 'crate' && e.data) {
                crates[e.data.tier] = (crates[e.data.tier] || 0) + 1;
                if (e.data.tier === 'legend') legends.push({ t: e.t, user: e.user, item: (ctx.itemDatabase[e.data.item] || {}).name || e.data.item });
            } else if (e.type === 'lotto_win' && e.data) {
                const f = flows.lotto_win || (flows.lotto_win = { kind: 'lotto_win', name: KIND.lotto_win, n: 0, sum: 0, users: new Set() }); f.n++; f.sum += num(e.data.pot); f.users.add(e.user);
            } else if (e.type === 'trade') trades++;
            else if (e.type === 'transfer' && e.data) tr.push({ t: e.t, from: e.user, to: String(e.data.to || ''), amount: num(e.data.amount), fee: num(e.data.fee) });
        });
        const transfers = transferWatch(tr, users, now);
        const flowList = Object.values(flows).map(f => ({ kind: f.kind, name: f.name, n: f.n, sum: f.sum, users: f.users.size })).sort((a, b) => Math.abs(b.sum) - Math.abs(a.sum));
        // pénzkészlet görbe (6 óránkénti pillanatképek, 30 nap)
        const snaps = events.filter(e => e.type === 'econ' && e.data).map(e => ({ t: e.t, cash: num(e.data.cash), bank: num(e.data.bank) })).sort((a, b) => a.t - b.t);
        // rendszerek az adatbázisból
        const count = async (model, q) => { try { const M = mongoose.models[model]; return M ? await M.countDocuments(q || {}) : null; } catch (e) { return null; } };
        let lotto = null;
        try {
            const L = mongoose.models.SurvivalLotto;
            if (L) { const docs = await L.find({}).lean(); const open = docs.filter(d => !d.drawn && d._id !== 'jackpot').sort((a, b) => (a._id < b._id ? 1 : -1))[0]; const last = docs.filter(d => d.drawn && d._id !== 'jackpot').sort((a, b) => num(b.t) - num(a.t))[0];
                const total = open ? Object.values(open.tickets || {}).reduce((a, n) => a + (Array.isArray(n) ? n.length : (String(open._id) >= '2026-12-07' ? 0 : num(n))), 0) : 0;
                const jp = docs.find(d => d._id === 'jackpot'), v2 = open && String(open._id) >= '2026-12-07'; // v0.1.136: számhúzásos lottó
                lotto = { week: open ? open._id : null, tickets: total, players: open ? Object.keys(open.tickets || {}).length : 0, pot: v2 ? (jp ? num(jp.pot) : 500) + Math.floor(total * 10 * 0.4) : Math.floor(total * 10 * 0.8),
                    last: last ? { winner: last.winner || (last.winners || []).join(', ') || null, pot: num(last.pot), t: last.t, nums: last.nums || null } : null }; }
        } catch (e) { lotto = null; }
        let teams = [];
        try { const T = mongoose.models.SurvivalTeam; if (T) teams = (await T.find({}, { name: 1, tag: 1, bank: 1, upgrades: 1, stash: 1, boosts: 1, base: 1, tp: 1, skills: 1 }).lean()).map(t => ({ name: t.name, tag: t.tag, bank: num(t.bank), stash: num(t.upgrades && t.upgrades.stash), bonus: num(t.upgrades && t.upgrades.bonus),
                xp: num(t.upgrades && t.upgrades.xp), loot: num(t.upgrades && t.upgrades.loot), discount: num(t.upgrades && t.upgrades.discount), items: (t.stash || []).length,
                base: t.base && typeof t.base.lat === 'number' ? Object.entries(t.base.levels || {}).filter(([, l]) => num(l) > 0).map(([k, l]) => `${({ storage: 'tároló', workbench: 'műhely', smelter: 'kohó', infirmary: 'gyengélkedő', traps: 'csapdakert' })[k] || k} ${l}`).join(', ') || 'üres' : null,
                tp: num(t.tp), skills: Object.values(t.skills || {}).reduce((a, l) => a + num(l), 0),
                boosts: Object.entries(t.boosts || {}).filter(([, u]) => num(u) > now).map(([k]) => ({ feast: 'Lakoma', camp: 'Edzőtábor', luck: 'Szerencsenap' }[k] || k)) })).sort((a, b) => b.bank - a.bank); } catch (e) { teams = []; }
        return {
            bank, walletMoney, safeItems, safeSlots, flows: flowList, crates, legends: legends.sort((a, b) => b.t - a.t).slice(0, 20), trades, transfers, snaps,
            systems: { hideouts: await count('SurvivalHideout'), traps: await count('SurvivalTrap'), insured, gym, pub, refined, bounties: bounties.slice(0, 15), lotto, teams: teams.slice(0, 20) }
        };
    }
    // v0.1.180: az admin panel 20 mp-enként frissít, és egy frissítésen belül több lista is kéri az összes játékost –
    // 15 mp-ig ugyanazt az eredményt adjuk vissza (csak olvasásra), és a nagy, itt nem használt zsákmánytörténetet nem töltjük be
    let usersCache = null, usersAt = 0;
    async function allUsers() {
        if (usersCache && Date.now() - usersAt < 15000) return usersCache;
        usersAt = Date.now();
        usersCache = PlayerModel.find({}, { password: 0, 'playerData.lootHist': 0 }).lean().catch(e => { usersCache = null; throw e; });
        return usersCache;
    }
    const regTime = (u) => (u._id && u._id.getTimestamp ? u._id.getTimestamp().getTime() : 0);

    async function buildOverview(span) {
        span = span || 7; // v0.1.154: a kiválasztott időszak napjai (Ma = 1, 7 nap, 30 nap, egyedi)
        const now = Date.now();
        const users = await allUsers();
        const nDays = Math.max(30, 2 * span);
        const since30 = now - nDays * DAY;
        const eventsAll = await EventModel.find({ t: { $gte: since30 } }, { type: 1, user: 1, t: 1, data: 1 }).lean();
        const events = nDays > 30 ? eventsAll.filter(e => e.t >= now - 30 * DAY) : eventsAll; // a többi statisztika marad 30 napos
        const metrics = await MetricModel.find({ t: { $gte: now - 14 * DAY } }, { t: 1, online: 1 }).lean();

        // napi regisztráció és napi aktív (30 nap)
        const days = [];
        for (let i = nDays - 1; i >= 0; i--) days.push(dayKey(now - i * DAY));
        const regs = Object.fromEntries(days.map(d => [d, 0]));
        users.forEach(u => { const k = dayKey(regTime(u)); if (k in regs) regs[k]++; });
        const activeByDay = Object.fromEntries(days.map(d => [d, new Set()]));
        eventsAll.forEach(e => { if (!e.user || e.type === 'admin') return; const k = dayKey(e.t); if (activeByDay[k]) activeByDay[k].add(e.user); });
        users.forEach(u => { const ls = u.playerData && u.playerData.lastSeen; if (ls) { const k = dayKey(ls); if (activeByDay[k]) activeByDay[k].add(u.username); } });
        const daily = days.map(d => ({ day: d, regs: regs[d], active: activeByDay[d].size }));

        // napszak: átlagos online óránként (14 nap mintavételéből)
        const hours = Array.from({ length: 24 }, () => ({ sum: 0, n: 0, max: 0 }));
        metrics.forEach(m => { const h = hours[hourOf(m.t)]; h.sum += m.online; h.n++; h.max = Math.max(h.max, m.online); });
        const byHour = hours.map((h, i) => ({ hour: i, avg: h.n ? +(h.sum / h.n).toFixed(2) : 0, max: h.max }));
        const peak = metrics.reduce((a, m) => (m.online > a.online ? m : a), { online: 0, t: 0 });

        // visszatérők: a regisztráció utáni napon (D1) és hetedik napon belül újra (D7)
        const activeDaysOf = new Map();
        events.forEach(e => { if (!e.user || e.type === 'admin') return; if (!activeDaysOf.has(e.user)) activeDaysOf.set(e.user, new Set()); activeDaysOf.get(e.user).add(dayKey(e.t)); });
        let d1Base = 0, d1Hit = 0, d7Base = 0, d7Hit = 0;
        users.forEach(u => {
            const r = regTime(u); if (!r) return;
            const set = activeDaysOf.get(u.username) || new Set();
            if (now - r > 2 * DAY) { d1Base++; if (set.has(dayKey(r + DAY))) d1Hit++; }
            if (now - r > 8 * DAY) { d7Base++; let hit = false; for (let i = 1; i <= 7; i++) if (set.has(dayKey(r + i * DAY))) hit = true; if (hit) d7Hit++; }
        });

        // Első lépések tölcsér
        const STEPS = ['loot', 'use', 'pin', 'equip', 'craft', 'combat'];
        const funnel = STEPS.map(k => ({ step: k, count: users.filter(u => u.playerData && u.playerData.tutorial && u.playerData.tutorial.done && u.playerData.tutorial.done[k]).length }));
        const playedOnce = users.filter(u => u.playerData && u.playerData.lastSeen).length;

        // gazdaság: pénz, tárgyak
        const items = {};
        let money = 0;
        users.forEach(u => {
            const p = u.playerData || {};
            money += num(p.money);
            (p.inventory || []).forEach(s => { if (s && s.key) items[s.key] = (items[s.key] || 0) + num(s.count, 1); });
            Object.values(p.equipment || {}).forEach(k => { if (k) items[k] = (items[k] || 0) + 1; });
        });
        const itemName = (k) => (ctx.itemDatabase[k] && ctx.itemDatabase[k].name) || k;
        const topItems = Object.entries(items).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => ({ key: k, name: itemName(k), count: v }));
        const richest = users.map(u => ({ name: u.username, money: num(u.playerData && u.playerData.money), bank: num(u.playerData && u.playerData.bank) })).sort((a, b) => (b.money + b.bank) - (a.money + a.bank)).slice(0, 2000);
        const econ = await economyDetails(users, events, now);

        // ellenfelek: kit győztek le, ki öl
        const kills = {}, deathsBy = {};
        users.forEach(u => Object.entries((u.playerData && u.playerData.stats && u.playerData.stats.kills) || {}).forEach(([k, v]) => { kills[k] = (kills[k] || 0) + num(v); }));
        events.forEach(e => { if (e.type === 'death') { const k = (e.data && e.data.by) || 'egyéb (éhség, szomjúság…)'; deathsBy[k] = (deathsBy[k] || 0) + 1; } });
        const enemyName = (k) => (ctx.enemies && ctx.enemies[k] && ctx.enemies[k].name) || k;
        const enemies = [...new Set([...Object.keys(kills), ...Object.keys(deathsBy)])]
            .map(k => ({ key: k, name: enemyName(k), killed: kills[k] || 0, killedPlayers: deathsBy[k] || 0 }))
            .sort((a, b) => (b.killed + b.killedPlayers) - (a.killed + a.killedPlayers));

        // online most (pozícióval)
        const online = Object.values(activePlayers).map(a => {
            const u = users.find(x => x.username === a.username);
            const p = (u && u.playerData) || {};
            let portya = 0, sus = false; try { portya = ctx.portyaTier ? ctx.portyaTier(a.username) : 0; sus = ctx.gpsSuspect ? !!ctx.gpsSuspect(a.username) : false; } catch (e) { /* */ }
            return { name: a.username, lat: a.lat, lng: a.lng, level: p.level || a.level || 1, hp: Math.round(num(p.hp)), maxHp: Math.round(num(p.maxHp)), combat: !!p.combat, dead: !!p.dead, early: !!a.earlySurvivor, role: roleOf(u),
                hunger: Math.round(num(p.hunger)), thirst: Math.round(num(p.thirst)), money: num(p.money), since: a.since || null, team: (u && u.team) || null, portya, sus, avatar: (u && u.avatar) || a.avatar || null }; // v0.1.232
        });

        // szerver
        let lastBackup = null;
        try {
            const dir = process.env.BACKUP_DIR || '/var/backups/survival-go';
            const files = fs.readdirSync(dir).filter(f => /^sg-.*\.json\.gz$/.test(f)).map(f => ({ f, s: fs.statSync(path.join(dir, f)) })).sort((a, b) => b.s.mtimeMs - a.s.mtimeMs);
            if (files[0]) lastBackup = { file: files[0].f, t: files[0].s.mtimeMs, size: files[0].s.size };
        } catch (e) { /* nincs mentési mappa (pl. helyi gépen) */ }
        const mem = process.memoryUsage();
        const counts = {};
        for (const name of ['survivalbuildings', 'survivalcells', 'survivalevents']) {
            try { counts[name] = await mongoose.connection.db.collection(name).estimatedDocumentCount(); } catch (e) { counts[name] = null; }
        }

        const cutoff = (ms) => users.filter(u => u.playerData && u.playerData.lastSeen && now - u.playerData.lastSeen < ms).length;
        return {
            success: true, now,
            totals: {
                users: users.length, today: regs[dayKey(now)] || 0, week: users.filter(u => now - regTime(u) < 7 * DAY).length,
                online: online.length, active1h: Math.max(cutoff(3600000), online.length), active24h: cutoff(DAY), active7d: cutoff(7 * DAY),
                early: users.filter(u => u.earlySurvivor).length, earlyLimit: config.EARLY_SURVIVOR_LIMIT,
                neverPlayed: users.length - playedOnce, banned: users.filter(u => u.bannedUntil && u.bannedUntil > now).length,
                dead: users.filter(u => u.playerData && u.playerData.dead).length,
                looted: users.reduce((a, u) => a + num(u.playerData && u.playerData.stats && u.playerData.stats.buildingsLooted), 0),
                kills: Object.values(kills).reduce((a, b) => a + b, 0),
                deaths: users.reduce((a, u) => a + num(u.playerData && u.playerData.stats && u.playerData.stats.deaths), 0),
                km: +(users.reduce((a, u) => a + num(u.playerData && u.playerData.stats && u.playerData.stats.walkedMeters), 0) / 1000).toFixed(1),
                crafted: users.reduce((a, u) => a + num(u.playerData && u.playerData.stats && u.playerData.stats.itemsCrafted), 0),
                money, openReports: await ReportModel.countDocuments({ status: 'open' })
            },
            span, daily, byHour, peak: { online: peak.online, t: peak.t },
            retention: { d1: d1Base ? Math.round(100 * d1Hit / d1Base) : null, d1Base, d7: d7Base ? Math.round(100 * d7Hit / d7Base) : null, d7Base },
            newbies: (() => { // v0.1.154: az utóbbi 7 nap új játékosai (és az előző 7 nap, összehasonlításhoz): GPS-hiba, első épület, 3. szint
                // v0.1.215: GPS-hiba = telefonról jött, volt helyhiba, és NEM is indult el (nem kutatott, nem sétált). A gépről nézőket külön számoljuk.
                const DESK = /^(Windows|Mac|Linux)$/;
                const gpsUsers = new Set(eventsAll.filter(e => e.type === 'gps_error' && e.user && !(e.data && DESK.test(e.data.os || ''))).map(e => e.user));
                const deskUsers = new Set(eventsAll.filter(e => e.type === 'gps_error' && e.user && e.data && DESK.test(e.data.os || '')).map(e => e.user));
                const started = (u) => num(u.playerData && u.playerData.stats && u.playerData.stats.buildingsLooted) > 0 || num(u.playerData && u.playerData.stats && u.playerData.stats.walkedMeters) > 0;
                const win = (from, to) => { const list = users.filter(u => { const r = regTime(u); return r >= from && r < to; });
                    const looted = list.filter(u => num(u.playerData && u.playerData.stats && u.playerData.stats.buildingsLooted) > 0).length;
                    const desk = list.filter(u => deskUsers.has(u.username) && !gpsUsers.has(u.username)).length;
                    return { n: list.length - desk, desk, gps: list.filter(u => gpsUsers.has(u.username) && !started(u)).length, looted, lvl2: list.filter(u => num(u.playerData && u.playerData.level) >= 2).length,
                        lvl3: list.filter(u => num(u.playerData && u.playerData.level) >= 3).length }; };
                return { span, cur: win(now - span * DAY, now + 1), prev: win(now - 2 * span * DAY, now - span * DAY) };
            })(),
            funnel: { registered: users.length, played: playedOnce, steps: funnel, claimed: users.filter(u => u.playerData && u.playerData.tutorial && u.playerData.tutorial.finalClaimed).length },
            economy: { money, topItems, richest, ...econ },
            enemies, online,
            server: {
                uptimeSec: Math.round((now - startedAt) / 1000), node: process.version, rssMb: Math.round(mem.rss / 1048576), heapMb: Math.round(mem.heapUsed / 1048576), heapTotalMb: Math.round(mem.heapTotal / 1048576), extMb: Math.round(((mem.external || 0) + (mem.arrayBuffers || 0)) / 1048576), // v0.1.183: hová megy a memória
                errors: errorCount, recentErrors: errorLog.slice(0, 20), lastBackup, counts, dbState: mongoose.connection ? mongoose.connection.readyState : null,
                perf: c.perfStats ? c.perfStats() : null, // v0.1.119: válaszidők (ms)
                machine: (() => { const m = machineNow(); return { totalMb: Math.round(m.total / 1048576), availMb: Math.round(m.avail / 1048576), load: m.load, cpus: m.cpus,
                    disk: m.disk ? { totalGb: Math.round(m.disk.total / 1073741824 * 10) / 10, freeGb: Math.round(m.disk.free / 1073741824 * 10) / 10 } : null,
                    peakRssMb: MEM_HIST.reduce((a, x) => Math.max(a, x.rss), 0), warn: MEM_WARN,
                    hist: MEM_HIST.filter((x, i) => i % 5 === 0 || i === MEM_HIST.length - 1).map(x => [x.t, x.rss, x.used, x.load]) }; })() // v0.1.178
            },
            settings: activeSettings(), savedSettings: settings
        };
    }

    // ---- játékosok ----
    function playerRow(u) {
        const p = u.playerData || {}, s = p.stats || {};
        const kills = Object.values(s.kills || {}).reduce((a, b) => a + num(b), 0);
        return {
            name: u.username, email: u.email, role: roleOf(u), early: !!u.earlySurvivor, level: num(p.level, 1), xp: num(p.xp), money: num(p.money), bank: num(p.bank), bounty: num(u.bounty),
            hp: Math.round(num(p.hp)), maxHp: Math.round(num(p.maxHp)), hunger: Math.round(num(p.hunger)), thirst: Math.round(num(p.thirst)), fatigue: Math.round(num(p.fatigue)),
            dead: !!p.dead, combat: !!p.combat, online: !!activePlayers[u.username],
            kills, deaths: num(s.deaths), looted: num(s.buildingsLooted), crafted: num(s.itemsCrafted), won: num(s.combatsWon), km: +(num(s.walkedMeters) / 1000).toFixed(2),
            longestH: +(num(s.longestLifeMs) / 3600000).toFixed(1), tutorial: Object.keys((p.tutorial && p.tutorial.done) || {}).length, dailyStreak: num(p.daily && p.daily.streak),
            lastSeen: num(p.lastSeen) || null, registered: regTime(u), banned: !!(u.bannedUntil && u.bannedUntil > Date.now()), bannedUntil: u.bannedUntil || null, banReason: u.banReason || ''
        };
    }
    route('get', '/api/admin/players', async (req, res) => {
        const users = await allUsers();
        const showEmail = Roles.can(req.role, 'emails');
        res.json({ success: true, players: users.map(playerRow).map(r => (showEmail ? r : { ...r, email: '' })) });
    });
    // v0.1.226: GPS-PONTOSSÁG FIGYELŐ – a kutatások naplójából (7 nap). Valódi telefonon a pontosság ingadozik (3–50 m),
    // a hamis helyadat-alkalmazások jellemzően állandóan 1 m-t (vagy kevesebbet) jelentenek.
    const gpsAgg = async (user) => {
        const match = { type: 'search', t: { $gte: Date.now() - 7 * 86400000 }, 'data.acc': { $exists: true } };
        if (user) match.user = user;
        // v0.1.232: nullázás – a 'gps_reset' előtti adatokat nem számoljuk (új mérés indul)
        const rm = { type: 'gps_reset' }; if (user) rm.user = user;
        const resets = new Map((await EventModel.aggregate([{ $match: rm }, { $group: { _id: '$user', t: { $max: '$t' } } }])).map(r => [r._id, r.t]));
        const cut = (m) => resets.size ? { ...m, $nor: [...resets].map(([u, t]) => ({ user: u, t: { $lt: t } })) } : m;
        const rows = await EventModel.aggregate([{ $match: cut(match) }, { $group: { _id: '$user', n: { $sum: 1 }, low: { $sum: { $cond: [{ $lte: ['$data.acc', 1] }, 1, 0] } }, avg: { $avg: '$data.acc' }, max: { $max: '$data.acc' } } }]);
        const jm = { type: 'gps_jump', t: match.t }; if (user) jm.user = user;
        const jumps = new Map((await EventModel.aggregate([{ $match: cut(jm) }, { $group: { _id: '$user', j: { $sum: 1 } } }])).map(r => [r._id, r.j]));
        // v0.1.229: nyers GPS-jelek (gps_stat), kapcsolódó fiókok (alt_flag)
        const sm = { type: 'gps_stat', t: match.t }; if (user) sm.user = user;
        const stat = new Map((await EventModel.aggregate([{ $match: cut(sm) }, { $group: { _id: '$user', n: { $sum: '$data.n' }, a1: { $sum: '$data.a1' }, x: { $sum: '$data.x' }, na: { $sum: '$data.na' }, st: { $sum: '$data.st' }, sm: { $sum: '$data.sm' } } }])).map(r => [r._id, r]));
        const fm = { type: 'gps_fake', t: match.t }; if (user) fm.user = user;
        const fakes = new Map((await EventModel.aggregate([{ $match: cut(fm) }, { $group: { _id: '$user', k: { $sum: 1 } } }])).map(r => [r._id, r.k]));
        const am = { type: 'alt_flag', t: match.t }; if (user) am.user = user;
        const alts = new Map((await EventModel.aggregate([{ $match: cut(am) }, { $group: { _id: '$user', k: { $sum: 1 } } }])).map(r => [r._id, r.k]));
        const names = new Set([...rows.map(r => r._id), ...stat.keys()]);
        if (user && resets.has(user)) names.add(user); // nullázás után is látszódjon a kártya
        const byName = new Map(rows.map(r => [r._id, r]));
        return [...names].filter(Boolean).map(name => {
            const r = byName.get(name) || { n: 0, low: 0, avg: 0, max: 0 }, g = stat.get(name) || { n: 0, a1: 0, x: 0, na: 0, st: 0, sm: 0 };
            const pct = r.n ? Math.round(r.low / r.n * 100) : (g.n ? Math.round(g.a1 / g.n * 100) : 0);
            const raw = g.n ? Math.round(g.a1 / g.n * 100) : null;            // nyers jelek: hány % volt ≤ 1 m
            const noAlt = g.x >= 20 ? Math.round(g.na / g.x * 100) : null;      // hány %-ban hiányzott a magasság
            const frozen = g.st >= 20 ? Math.round(g.sm / g.st * 100) : null;   // állva hány %-ban volt pontosan ugyanaz a koordináta
            const jumpsN = jumps.get(name) || 0, altN = alts.get(name) || 0;
            // gyanú pontszám (0–100): csak jelzés, nem bizonyíték
            let score = 0;
            const acc1 = raw !== null && g.n >= 30 ? raw : (r.n >= 15 ? pct : 0);
            if (acc1 >= 80) score += 35; else if (acc1 >= 50) score += 15;
            if (noAlt !== null && noAlt >= 80) score += 25;
            if (frozen !== null && frozen >= 70) score += 20;
            score += Math.min(60, jumpsN * 6); // v0.1.250: a sok GPS-ugrás valódi telefonon ritka (egy héten 1-3), hamis GPS-nél tömeges
            if (altN >= 5) score += 20; else if (altN) score += 10;
            const fakeN = fakes.get(name) || 0; if (fakeN) score += 30; // v0.1.231: élő riasztás (helyutánzó minta)
            return { name, n: r.n, low: r.low, pct, avg: Math.round(r.avg || 0), max: Math.round(r.max || 0), jumps: jumpsN, fixes: g.n, raw, noAlt, frozen, alts: altN, fakes: fakeN, resetAt: resets.get(name) || null, score: Math.min(100, score) };
        });
    };
    route('post', '/api/admin/gps-reset/:name', async (req, res) => { // v0.1.232: csalásfigyelő nullázása egy játékosnál
        if (!Roles.can(req.role, 'edit_player')) return deny(res, 'Ehhez a művelethez nincs jogod.');
        const u = await PlayerModel.findOne({ username: req.params.name }, { username: 1 }).lean();
        if (!u) return res.status(404).json({ success: false, message: 'Nincs ilyen játékos.' });
        const t = Date.now(); await EventModel.create({ t, type: 'gps_reset', user: u.username, data: { by: req.admin }, at: new Date(t) });
        audit(req, 'gps_reset', u.username);
        res.json({ success: true });
    });
    route('get', '/api/admin/cheat-feed', async (req, res) => { // v0.1.232: Csalás – élő riasztások egy helyen
        const ev = await EventModel.find({ type: { $in: ['gps_fake', 'raid_block', 'gps_jump', 'alt_flag', 'gps_reset'] }, t: { $gte: Date.now() - 3 * 86400000 } }).sort({ t: -1 }).limit(150).lean();
        res.json({ success: true, events: ev.map(e => ({ t: e.t, type: e.type, user: e.user, data: e.data || {} })) });
    });
    route('get', '/api/admin/gps-check', async (req, res) => {
        const all = await gpsAgg(null);
        const tot = all.reduce((a, r) => a + r.n, 0), low = all.reduce((a, r) => a + r.low, 0);
        const list = all.filter(r => r.n >= 15 || r.fixes >= 30 || r.jumps || r.fakes).sort((a, b) => b.score - a.score || b.pct - a.pct || b.n - a.n);
        res.json({ success: true, list, overall: { players: all.length, n: tot, pct: tot ? Math.round(low / tot * 100) : 0 } });
    });
    route('get', '/api/admin/player/:name', async (req, res) => {
        const u = await PlayerModel.findOne({ username: req.params.name }, { password: 0 }).lean();
        if (!u) return res.status(404).json({ success: false, message: 'Nincs ilyen játékos.' });
        const events = await EventModel.find({ user: u.username, type: { $nin: ['items', 'gps_stat'] } }).sort({ t: -1 }).limit(150).lean();
        const gps = (await gpsAgg(u.username).catch(() => []))[0] || null; // v0.1.226
        const reports = await ReportModel.find({ user: u.username }).sort({ t: -1 }).limit(20).lean();
        const p = u.playerData || {};
        const itemName = (k) => (ctx.itemDatabase[k] && ctx.itemDatabase[k].name) || k;
        // v0.1.232: képek és tartósság a rácsos (raktárszerű) nézethez
        const itemImg = (k) => { const it = ctx.itemDatabase[k]; return it && it.img ? '/images/items/' + it.img + '.webp' : '/images/icons/cardboard-box.webp'; };
        const cell = (s, i) => ({ i, key: s.key, name: itemName(s.key), count: s.count || 1, dur: s.dur, img: itemImg(s.key), maxDur: (ctx.itemDatabase[s.key] && ctx.itemDatabase[s.key].durability) || null });
        res.json({
            success: true, row: Roles.can(req.role, 'emails') ? playerRow(u) : { ...playerRow(u), email: '' }, events, reports,
            belt: (Array.isArray(p.belt) ? p.belt : []).filter(x => x && x.key).map(x => itemName(x.key)), // v0.1.230: övtáska
            beltItems: (Array.isArray(p.belt) ? p.belt : []).filter(x => x && x.key).map((x, i) => cell(x, i)),
            inventory: (p.inventory || []).map((s, i) => cell(s, i)),
            // v0.1.229: a menedék tartalma (raktár + külön tárolók), lakótársak, kassza
            shelterBox: p.shelter ? {
                name: p.shelter.name || 'Menedék', cash: p.shelter.cash || 0,
                residents: (p.shelter.residents || []).map(r => r.u),
                bins: Object.entries({ stash: p.shelter.stash || [], ...(p.shelter.bins || {}) }).filter(([, l]) => Array.isArray(l) && l.length)
                    .map(([k, l]) => ({ k, label: k === 'stash' ? 'Raktár' : ((require('./public/js/shelter.js').STRUCTURES[k] || {}).name || k), items: l.map((s, i) => cell(s, i)) }))
            } : null,
            equipment: Object.fromEntries(Object.entries(p.equipment || {}).map(([k, v]) => [k, v ? itemName(v) : null])),
            eqItems: Object.fromEntries(Object.entries(p.equipment || {}).map(([k, v]) => [k, v ? { key: v, name: itemName(v), img: itemImg(v), dur: p.equipmentDur ? p.equipmentDur[k] : undefined, maxDur: (ctx.itemDatabase[v] && ctx.itemDatabase[v].durability) || null } : null])),
            stats: p.stats || {}, tutorial: p.tutorial || null, daily: p.daily || null,
            position: activePlayers[u.username] ? { lat: activePlayers[u.username].lat, lng: activePlayers[u.username].lng } : null,
            gps,
            itemLog: await EventModel.find({ user: u.username, type: 'items' }).sort({ t: -1 }).limit(120).lean().catch(() => []), // v0.1.232: tárgymozgások
            ref: { by: u.refBy || null, invited: (await PlayerModel.find({ refBy: u.username }, { username: 1, 'playerData.level': 1 }).limit(100).lean().catch(() => [])).map(x => ({ name: x.username, level: (x.playerData && x.playerData.level) || 1 })) }, // v0.1.232
            home: p.shelter && Number.isFinite(p.shelter.lat) ? { lat: p.shelter.lat, lng: p.shelter.lng, name: p.shelter.name || 'Menedék' } : null, // v0.1.228
            where: (() => { // v0.1.225: utolsó ismert hely (élő pozíció, különben a menedéke, különben ahol a legtöbbet kutat)
                const a = activePlayers[u.username]; if (a && Number.isFinite(a.lat)) return { lat: a.lat, lng: a.lng, src: 'most itt van' };
                const sh = p.shelter; if (sh && Number.isFinite(sh.lat)) return { lat: sh.lat, lng: sh.lng, src: 'a menedéke' };
                try { const h = require('./public/js/quests').homeOf(p.quests || {}, null); if (h && Number.isFinite(h.lat)) return { lat: h.lat, lng: h.lng, src: 'ahol a legtöbbet kutat' }; } catch (e) { }
                return null; })(),
            seenNotices: u.seenNotices || [], bugHunter: u.bugHunter || 0, bugHunterMin: BUG_HUNTER_MIN,
            lastLife: await LifeModel.findOne({ u: u.username }, { t: 1, bag: 1 }).sort({ t: -1 }).lean().then(x => (x ? { t: x.t } : null)).catch(() => null) // v0.1.180
        });
    });

    // Fiók átnevezése mindenhol (admin és a prémium névváltoztatás is ezt használja)
    async function renameUser(id, name, newName) {
        await PlayerModel.updateOne({ _id: id }, { username: newName, usernameLower: newName.toLocaleLowerCase('hu') });
        await EventModel.updateMany({ user: name }, { user: newName }).catch(() => { });
        await ReportModel.updateMany({ user: name }, { user: newName }).catch(() => { });
        await SupportModel.updateMany({ user: name }, { user: newName }).catch(() => { });
        if (ctx.onRename) await ctx.onRename(name, newName).catch(() => { });
    }
    const kick = (name, message) => {
        const a = activePlayers[name];
        const s = a && io.sockets.sockets.get(a.socketId);
        if (s) { s.emit('kicked', { message }); setTimeout(() => s.disconnect(true), 300); }
    };

    route('post', '/api/admin/player/:name/:action', async (req, res) => {
        const name = req.params.name, action = req.params.action, body = req.body || {};
        const u = await PlayerModel.findOne({ username: name });
        if (!u) return res.status(404).json({ success: false, message: 'Nincs ilyen játékos.' });
        const targetRole = roleOf(u);
        if (!Roles.canActOn(req.role, targetRole)) return deny(res, `${name} rangja (${Roles.info(targetRole).name}) nem alacsonyabb a tiédnél, nem módosíthatod.`);
        const need = { ban: (num(body.hours, 0) > 0 && num(body.hours, 0) <= Roles.BAN_TEMP_MAX_HOURS) ? 'ban_temp' : 'ban_perm', unban: 'ban_temp', kick: 'kick',
            password: 'edit_player', email: 'emails', rename: 'edit_player', gift: 'edit_player', hunt: 'reports', heal: 'edit_player', set: 'edit_player', role: 'roles', restore: 'edit_player', take: 'edit_player', empty: 'edit_player', kill: 'edit_player', spawn: 'edit_player' }[action];
        if (need && !Roles.can(req.role, need)) return deny(res, need === 'ban_perm' ? `Legfeljebb ${Roles.BAN_TEMP_MAX_HOURS / 24} napra tilthatsz.` : 'Ehhez a művelethez nincs jogod.');
        if (action === 'hunt') { // v0.1.146: Hibavadász pont kézzel (pl. chatben vagy Discordon jelzett hibáért)
            const d = num(body.delta, 1) < 0 ? -1 : 1;
            const nu = await PlayerModel.findOneAndUpdate({ _id: u._id }, { $inc: { bugHunter: d } }, { new: true, projection: { bugHunter: 1 } }).lean();
            let n = Math.max(0, (nu && nu.bugHunter) || 0);
            if (nu && nu.bugHunter < 0) { await PlayerModel.updateOne({ _id: u._id }, { $set: { bugHunter: 0 } }); n = 0; }
            if (d > 0 && ctx.queueNotice) ctx.queueNotice(name, n === BUG_HUNTER_MIN ? `Köszönjük a segítséged! Ez már a ${n}. hasznos hibajelzésed: megkaptad a Hibavadász jelvényt, ott van a profilodon.`
                : n > BUG_HUNTER_MIN ? `Köszönjük a segítséged! Hibavadász: már ${n} hasznos jelzésnél jársz.` : `Köszönjük a hibajelzésed, segített javítani a játékot! Még ${BUG_HUNTER_MIN - n} hasznos jelzés, és megkapod a Hibavadász jelvényt.`);
            audit(req, 'hunt_manual', name, { delta: d, n });
            return res.json({ success: true, message: `${name}: ${n} hasznos jelzés${n >= BUG_HUNTER_MIN ? ' (Hibavadász)' : ` (a jelvényig még ${BUG_HUNTER_MIN - n})`}.` });
        }
        if (action === 'role') {
            const role = String(body.role || '');
            setTimeout(refreshStaff, 500);
            if (role && (!Roles.isStaff(role) || role === 'owner')) return res.status(400).json({ success: false, message: 'Tulajdonost csak a szerver beállításában (ADMIN_USERS) lehet megadni.' });
            if (isAdminName(name)) return res.status(400).json({ success: false, message: 'A tulajdonos rangja nem változtatható itt.' });
            await PlayerModel.updateOne({ _id: u._id }, { role });
            const a = activePlayers[name];
            if (a) { a.role = role; io.to(a.socketId).emit('staff_role', { role }); }
            audit(req, 'role', name, { role: role || 'játékos' });
            return res.json({ success: true, message: role ? `${name} új rangja: ${Roles.info(role).name}.` : `${name} már nem a stáb tagja.` });
        }
        if (action === 'ban') {
            const hours = num(body.hours, 0);
            const until = hours > 0 ? Date.now() + hours * 3600000 : Date.now() + 100 * 365 * DAY;
            const reason = String(body.reason || '').slice(0, 200);
            await PlayerModel.updateOne({ _id: u._id }, { bannedUntil: until, banReason: reason });
            kick(name, banInfo({ bannedUntil: until, banReason: reason }).message);
            audit(req, 'ban', name, { hours, reason });
            return res.json({ success: true, message: `${name} felfüggesztve ${hours > 0 ? hours + ' órára' : 'véglegesen'}.` });
        }
        if (action === 'unban') {
            await PlayerModel.updateOne({ _id: u._id }, { bannedUntil: null, banReason: '' });
            audit(req, 'unban', name);
            return res.json({ success: true, message: `${name} tiltása feloldva.` });
        }
        if (action === 'kick') { kick(name, String(body.message || 'Az adminisztrátor kiléptetett. Lépj be újra.')); audit(req, 'kick', name); return res.json({ success: true, message: `${name} kiléptetve.` }); }
        if (action === 'password') {
            const pw = String(body.password || '');
            if (pw.length < config.PASSWORD_MIN || pw.length > config.PASSWORD_MAX) return res.status(400).json({ success: false, message: `A jelszó ${config.PASSWORD_MIN}-${config.PASSWORD_MAX} karakter legyen.` });
            await PlayerModel.updateOne({ _id: u._id }, { password: await ctx.bcrypt.hash(pw, 10), pwAt: Math.floor(Date.now() / 1000) }); // v0.1.143: a régi munkamenetek lejárnak
            audit(req, 'password', name);
            return res.json({ success: true, message: `${name} új jelszava beállítva. Közöld vele biztonságos módon.` });
        }
        if (action === 'email') { // v0.1.201: elírt vagy kitalált e-mail-cím javítása (az elfelejtett jelszóhoz kell)
            if (!Roles.can(req.role, 'edit_player')) return deny(res, 'Ehhez a művelethez nincs jogod.');
            const email = String(body.email || '').trim();
            if (email.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ success: false, message: 'Ez nem érvényes e-mail-cím.' });
            await PlayerModel.updateOne({ _id: u._id }, { email });
            audit(req, 'email', name);
            return res.json({ success: true, message: `${name} e-mail-címe átírva: ${email}` });
        }
        if (action === 'rename') {
            const newName = String(body.newName || '').trim();
            if (!ctx.usernameValid(newName)) return res.status(400).json({ success: false, message: 'Érvénytelen név (3–16 betű vagy szám).' });
            const lower = newName.toLocaleLowerCase('hu');
            const taken = await PlayerModel.findOne({ $or: [{ username: newName }, { usernameLower: lower }], _id: { $ne: u._id } });
            if (taken) return res.status(400).json({ success: false, message: 'Ez a név már foglalt.' });
            kick(name, `Az adminisztrátor átnevezte a fiókodat erre: ${newName}. Ezzel a névvel lépj be újra.`);
            await renameUser(u._id, name, newName);
            audit(req, 'rename', name, { newName });
            return res.json({ success: true, message: `Átnevezve: ${name} → ${newName}`, newName });
        }
        if (action === 'restore') { // v0.1.180: visszaállítás a halál előtti állapotra (új túlélő indítása után)
            const reason = String(body.reason || '').trim().slice(0, 200);
            if (!reason) return res.status(400).json({ success: false, message: 'Írd be az okát is.' });
            const snap = await LifeModel.findOne({ u: name }).sort({ t: -1 }).lean();
            if (!snap) return res.status(400).json({ success: false, message: 'Nincs halálkori mentés (7 napig őrizzük).' });
            let old; try { old = JSON.parse(snap.data); } catch (e) { return res.status(500).json({ success: false, message: 'A mentés sérült.' }); }
            let bagNote = '';
            try {
                const Bag = mongoose.models.SurvivalBag;
                if (snap.bag && Bag) { const d = await Bag.deleteOne({ _id: snap.bag }); if (!d.deletedCount) bagNote = ' Figyelem: a hullazsák már nem volt meg (felvette, vagy lejárt).'; }
                else if (!snap.bag) bagNote = '';
            } catch (e) { /* */ }
            const r = await ctx.withPlayer(name, (p) => {
                if (p.dead) return { save: false, error: 'A karakter még a halálképernyőn áll: ehhez a GYÓGYÍT / FELTÁMASZT gomb kell.' };
                const keep = {}; LIFE_KEEP.forEach(k => { if (p[k] !== undefined) keep[k] = p[k]; });
                Object.keys(p).forEach(k => { if (k !== 'username') delete p[k]; });
                Object.assign(p, old, keep);
                if (old.insuredKeep && ctx.itemDatabase[old.insuredKeep.key]) ctx.pushItem(p, old.insuredKeep.key, 1, old.insuredKeep.dur);
                p.insuredKeep = null; p.dead = false; p.combat = null; p.deathInfo = null;
                const st = ctx.playerStats(p); p.hp = st.maxHp; p.hunger = Math.max(60, Number(p.hunger) || 0); p.thirst = Math.max(60, Number(p.thirst) || 0);
                if (p.stats && p.stats.deaths > 0) p.stats.deaths -= 1;
                return { message: 'Az adminisztrátor visszaállította a karakteredet a halálod előtti állapotra. Ha furcsán látod, töltsd újra a játékot.' };
            });
            if (!r) return res.status(404).json({ success: false, message: 'Nincs ilyen játékos.' });
            if (r.result.error) return res.status(400).json({ success: false, message: r.result.error });
            await LifeModel.deleteOne({ _id: snap._id }).catch(() => { });
            ctx.sendPlayerState(name, r.p);
            const a = activePlayers[name]; if (a) io.to(a.socketId).emit('server_notice', { text: r.result.message });
            audit(req, 'restore', name, { reason, snapAt: snap.t });
            return res.json({ success: true, message: `${name} visszaállítva a ${new Date(snap.t).toLocaleString('hu-HU')} előtti állapotra.${bagNote}` });
        }
        if (action === 'spawn') { // v0.1.253: gyűjtőpont a játékos mellé (árok, kidőlt fa, növényfolt)
            if (!ctx.spawnGather) return res.status(500).json({ success: false, message: 'Nem érhető el.' });
            const kind = String(body.kind || '');
            const r = ctx.spawnGather(name, kind);
            if (r.error) return res.status(400).json({ success: false, message: r.error });
            audit(req, 'spawn_gather', name, { kind, lat: r.lat, lng: r.lng });
            return res.json({ success: true, message: r.message });
        }
        if (action === 'gift' || action === 'heal' || action === 'set' || action === 'take' || action === 'empty' || action === 'kill') {
            const r = await applyToPlayer(name, action, body);
            if (r.error) return res.status(400).json({ success: false, message: r.error });
            audit(req, action, name, body);
            return res.json({ success: true, message: r.message });
        }
        res.status(400).json({ success: false, message: 'Ismeretlen művelet.' });
    });

    // Ajándék / gyógyítás / érték beállítása egy játékoson (a játékos sorában, mentéssel és élő frissítéssel)
    function cleanGift(body) {
        const items = (Array.isArray(body.items) ? body.items : []).map(i => ({ key: String(i.key || ''), count: Math.max(1, Math.min(999, Math.floor(num(i.count, 1)))) }))
            .filter(i => ctx.itemDatabase[i.key]);
        return { items, money: Math.max(-1e7, Math.min(1e7, Math.floor(num(body.money)))), xp: Math.max(0, Math.min(1e6, Math.floor(num(body.xp)))), note: String(body.note || '').slice(0, 200) };
    }
    function applyToPlayer(name, action, body) {
        return ctx.withPlayer(name, (p) => {
            if (action === 'gift') {
                const g = cleanGift(body);
                if (!g.items.length && !g.money && !g.xp) return { save: false, error: 'Üres ajándék.' };
                g.items.forEach(i => ctx.pushItem(p, i.key, i.count));
                p.money = Math.max(0, num(p.money) + g.money);
                if (g.xp) ctx.grantXp(p, g.xp, true);
                const parts = [...g.items.map(i => `${ctx.itemDatabase[i.key].name} ×${i.count}`), g.money ? `${ftx(g.money)}` : '', g.xp ? `${g.xp} XP` : ''].filter(Boolean);
                return { message: `🎁 Ajándék az adminisztrátortól: ${parts.join(', ')}${g.note ? ' – ' + g.note : ''}` };
            }
            if (action === 'heal') {
                const st = ctx.playerStats(p);
                if (p.dead) { // v0.1.180: feltámasztás a halálképernyőről: mintha meg sem halt volna
                    if (p.insuredKeep && ctx.itemDatabase[p.insuredKeep.key]) ctx.pushItem(p, p.insuredKeep.key, 1, p.insuredKeep.dur);
                    p.insuredKeep = null; p.deathInfo = null; if (p.stats && p.stats.deaths > 0) p.stats.deaths -= 1;
                }
                p.dead = false; p.combat = null; p.hp = st.maxHp; p.hunger = 100; p.thirst = 100; p.fatigue = 0;
                return { message: '❤️ Az adminisztrátor meggyógyított.' };
            }
            if (action === 'empty' && String(body.where) === 'eq') { // v0.1.229: a teljes felszerelés levétele
                const n = Object.values(p.equipment || {}).filter(Boolean).length;
                if (!n) return { save: false, error: 'Nincs rajta felszerelés.' };
                Object.keys(p.equipment).forEach(k => { p.equipment[k] = null; }); p.equipmentDur = {}; p.mods = {};
                if (p.markModified) { p.markModified('equipment'); p.markModified('equipmentDur'); }
                return { message: `Az adminisztrátor elvette a teljes felszerelést (${n} tárgy).`, quiet: true };
            }
            if (action === 'empty') { // v0.1.229: egy tároló (vagy az egész menedék / hátizsák) kiürítése
                const where = String(body.where || '');
                const lists = where === 'inv' ? [['inv', p.inventory]] : where === 'shelter' ? (p.shelter ? [['stash', p.shelter.stash], ...Object.entries(p.shelter.bins || {})] : [])
                    : where === 'stash' ? [['stash', p.shelter && p.shelter.stash]] : [[where, p.shelter && p.shelter.bins && p.shelter.bins[where]]];
                let n = 0;
                lists.forEach(([k, l]) => { if (!Array.isArray(l) || !l.length) return; n += l.length; if (k === 'inv') p.inventory = []; else if (k === 'stash') p.shelter.stash = []; else p.shelter.bins[k] = []; });
                if (!n) return { save: false, error: 'Ez már üres.' };
                if (p.markModified) { p.markModified('shelter'); p.markModified('inventory'); }
                return { message: `Az adminisztrátor kiürítette: ${where === 'inv' ? 'hátizsák' : where === 'shelter' ? 'a teljes menedék' : where} (${n} tétel).`, quiet: true };
            }
            if (action === 'kill') { // v0.1.229: a karakter megölése (csalás miatt). wipe: a hullazsákba se kerüljön semmi
                if (p.dead) return { save: false, error: 'Már halott.' };
                if (body.wipe) {
                    p.inventory = []; Object.keys(p.equipment || {}).forEach(k => { p.equipment[k] = null; }); p.equipmentDur = {};
                    p.money = 0; p.walletMoney = 0; p.insuredKeep = null; p.insuredUntil = 0;
                    p.belt = []; p.relic = null; p.mods = {}; // v0.1.230: az övtáska, a relikvia és a fegyverkiegészítők is (ezek is a hullazsákba kerülnének)
                    if (p.markModified) { p.markModified('inventory'); p.markModified('equipment'); }
                }
                p.combat = null; p.hp = 0;
                return { message: 'Az adminisztrátor csalás miatt megölte a karakteredet.' };
            }
            if (action === 'take' && String(body.where) === 'eq') { // v0.1.229: felszerelt tárgy elvétele
                const slot = String(body.slot || ''), k = p.equipment && p.equipment[slot];
                if (!k) return { save: false, error: 'Ezen a helyen nincs semmi.' };
                p.equipment[slot] = null;
                if (p.equipmentDur) delete p.equipmentDur[slot];
                if (p.markModified) { p.markModified('equipment'); p.markModified('equipmentDur'); }
                return { message: `Az adminisztrátor elvette a felszerelésedből: ${(ctx.itemDatabase[k] || {}).name || k}.`, quiet: true };
            }
            if (action === 'take') { // v0.1.229: tárgy elvétele a hátizsákból vagy a menedékből (pl. csalással szerzett holmi)
                const where = String(body.where || 'inv'), idx = Math.floor(num(body.index, -1));
                const list = where === 'inv' ? p.inventory : where === 'stash' ? (p.shelter && p.shelter.stash) : (p.shelter && p.shelter.bins && p.shelter.bins[where]);
                const sl = Array.isArray(list) && idx >= 0 ? list[idx] : null;
                if (!sl || (body.key && sl.key !== body.key)) return { save: false, error: 'Ez a tárgy már nincs ott. Frissítsd az adatlapot.' };
                const have = sl.count || 1, n = body.count === 'all' ? have : Math.max(1, Math.min(have, Math.floor(num(body.count, have))));
                if (n >= have) list.splice(idx, 1); else sl.count = have - n;
                if (p.markModified) p.markModified(where === 'inv' ? 'inventory' : 'shelter');
                return { message: `Az adminisztrátor elvett: ${(ctx.itemDatabase[sl.key] || {}).name || sl.key} ×${n}${where === 'inv' ? '' : ' (a menedékből)'}.`, quiet: true, took: { key: sl.key, n, where } };
            }
            if (action === 'set') {
                const fields = ['level', 'xp', 'money', 'bank', 'hp', 'hunger', 'thirst', 'fatigue']; // bank: v0.1.63
                const changed = [];
                fields.forEach(f => { if (body[f] !== undefined && body[f] !== '' && Number.isFinite(Number(body[f]))) { p[f] = Math.max(f === 'level' ? 1 : 0, Math.floor(Number(body[f]))); changed.push(f); } });
                if (!changed.length) return { save: false, error: 'Nincs megadott érték.' };
                return { message: `Az adminisztrátor módosította: ${changed.join(', ')}.`, quiet: true };
            }
            return { save: false, error: 'Ismeretlen művelet.' };
        }).then(r => {
            if (!r) return { error: 'Nincs ilyen játékos.' };
            if (r.result.error) return { error: r.result.error };
            ctx.sendPlayerState(name, r.p);
            const a = activePlayers[name];
            if (a && r.result.message && !r.result.quiet) io.to(a.socketId).emit('server_notice', { text: r.result.message });
            return { message: r.result.message || 'Kész.' };
        });
    }

    // Ajándék mindenkinek (pl. kárpótlás egy hiba után)
    route('post', '/api/admin/gift-all', async (req, res) => {
        const g = cleanGift(req.body || {});
        if (!g.items.length && !g.money && !g.xp) return res.status(400).json({ success: false, message: 'Üres ajándék.' });
        const names = (await PlayerModel.find({}, { username: 1 }).lean()).map(u => u.username);
        let ok = 0;
        for (const n of names) { const r = await applyToPlayer(n, 'gift', g); if (!r.error) ok++; }
        audit(req, 'gift_all', null, g);
        res.json({ success: true, message: `Ajándék elküldve ${ok} játékosnak.` });
    }, 'gift_all');

    // időzített bejelentések: amikor eljön az idejük, az online játékosok is megkapják (v0.1.36)
    setInterval(async () => {
        try {
            const due = await AnnouncementModel.find({ active: true, published: false, publishAt: { $lte: Date.now() } });
            for (const a of due) {
                a.published = true; await a.save();
                for (const n of Object.keys(activePlayers)) io.to(activePlayers[n].socketId).emit('announcements', { list: [publicAnn(a)] });
            }
        } catch (e) { console.error('Hiba az időzített bejelentésnél:', e.message); }
    }, 30000);

    // ---- bejelentések (üdvözlő üzenet és hírek) ----
    route('get', '/api/admin/announcements', async (req, res) => {
        const list = await AnnouncementModel.find({}).sort({ createdAt: -1 }).lean();
        const total = await PlayerModel.countDocuments({});
        for (const a of list) a.readCount = await PlayerModel.countDocuments({ seenNotices: String(a._id) });
        res.json({ success: true, announcements: list, players: total });
    });
    route('post', '/api/admin/announcements', async (req, res) => {
        const title = String((req.body && req.body.title) || '').trim().slice(0, 80);
        const body = String((req.body && req.body.body) || '').trim().slice(0, 3000);
        if (!title || !body) return res.status(400).json({ success: false, message: 'Cím és szöveg is kell.' });
        const atMidnight = !!(req.body && req.body.atMidnight);
        const publishAt = atMidnight ? nextBudapestMidnight() : 0;
        const a = await AnnouncementModel.create({ title, body, createdAt: Date.now(), active: true, author: req.admin, publishAt, published: !atMidnight });
        // akik most online vannak, azonnal megkapják (az időzítettet csak éjfélkor)
        if (!atMidnight) for (const n of Object.keys(activePlayers)) io.to(activePlayers[n].socketId).emit('announcements', { list: [publicAnn(a)] });
        audit(req, 'announcement', null, { title, atMidnight });
        res.json({ success: true, message: atMidnight ? 'Időzítve: éjfélkor jelenik meg (a frissítéssel együtt).' : 'Bejelentés közzétéve. Mindenki egyszer látja a következő belépéskor (aki online, az most).' });
    }, 'announce');
    route('post', '/api/admin/announcements/:id/toggle', async (req, res) => {
        const a = await AnnouncementModel.findById(req.params.id);
        if (!a) return res.status(404).json({ success: false, message: 'Nincs ilyen.' });
        a.active = !a.active; await a.save();
        audit(req, 'announcement_toggle', null, { id: req.params.id, active: a.active });
        res.json({ success: true, message: a.active ? 'Újra aktív.' : 'Kikapcsolva: többen már nem kapják meg.' });
    }, 'announce');
    route('post', '/api/admin/announcements/:id/edit', async (req, res) => {
        const a = await AnnouncementModel.findById(req.params.id);
        if (!a) return res.status(404).json({ success: false, message: 'Nincs ilyen.' });
        if (req.body.title) a.title = String(req.body.title).slice(0, 80);
        if (req.body.body) a.body = String(req.body.body).slice(0, 3000);
        await a.save();
        res.json({ success: true, message: 'Mentve. (Aki már olvasta, nem kapja meg újra.)' });
    }, 'announce');

    // ---- hibajelentések ----
    // v0.1.145: KAPCSOLÓDÓ FIÓKOK – közös hálózatú vagy böngészőjű fiókcsoportok, és a köztük történt pénz-/tárgymozgás jelzései
    route('get', '/api/admin/links', async (req, res) => {
        const since = Date.now() - LINK_KEEP_DAYS * 86400000;
        const rows = await AccessModel.find({ last: { $gt: since } }, { u: 1, ip: 1, dev: 1, hw: 1, last: 1 }).lean();
        // v0.1.179: TÖBB FIÓK SZŰRÉSE PONTOZÁSSAL. Szabály: egy ember – egy fiók.
        // Minden gyanús párhoz összegyűjtjük a jeleket (böngésző, fiókváltás, készüléktípus, hálózat, ritka közös helyek,
        // felváltva játszanak, egyirányú ellátás), és a pontokból szintet adunk. Ha egyszerre, külön telefonon játszanak, az levon (két ember).
        const pk = (a, b) => (a < b ? a + '|' + b : b + '|' + a);
        const P = new Map(); const pair = (u, w) => { const key = pk(u, w); let o = P.get(key); if (!o) { o = { a: u < w ? u : w, b: u < w ? w : u, dev: false, ip: false, hw: false, spots: 0 }; P.set(key, o); } return o; };
        const shared = [];
        const groupBy = (k) => { const by = {}, lastBy = {}; rows.forEach(r => { if (r[k]) { (by[r[k]] = by[r[k]] || new Set()).add(r.u); lastBy[r[k]] = Math.max(lastBy[r[k]] || 0, r.last || 0); } }); return { by, lastBy }; };
        const each = (arr, fn) => arr.forEach((u, i) => arr.slice(i + 1).forEach(w => fn(u, w)));
        { const { by } = groupBy('dev'); Object.values(by).forEach(set => each([...set], (u, w) => { pair(u, w).dev = true; })); }
        { const { by, lastBy } = groupBy('ip'); Object.entries(by).forEach(([h, set]) => { const arr = [...set]; if (arr.length < 2) return;
            if (arr.length >= SHARED_IP_MIN) { shared.push({ users: arr.sort(), last: lastBy[h] }); return; } // mobilnet, nyilvános wifi: nem bizonyíték
            each(arr, (u, w) => { pair(u, w).ip = true; }); }); }
        const hwOf = {}; rows.forEach(r => { if (r.hw) (hwOf[r.u] = hwOf[r.u] || new Set()).add(r.hw); });
        const sameHw = (u, w) => !!(hwOf[u] && hwOf[w] && [...hwOf[u]].some(h => hwOf[w].has(h)));
        // fiókváltások
        const sw = new Map((await SwitchModel.find({}).lean().catch(() => [])).map(x => [x._id, x]));
        sw.forEach(x => { pair(x.a, x.b); });
        // ritka közös helyek (legfeljebb 3 fiók járja, és mindketten legalább kétszer voltak ott)
        const spots = await SpotModel.find({ last: { $gt: since }, n: { $gte: 2 } }, { u: 1, c: 1 }).lean().catch(() => []);
        const cellUsers = {}; spots.forEach(x => { (cellUsers[x.c] = cellUsers[x.c] || new Set()).add(x.u); });
        Object.values(cellUsers).forEach(set => { if (set.size < 2 || set.size > 3) return; each([...set], (u, w) => { pair(u, w).spots++; }); });
        // együtt mozgás
        const co = new Map((await CoMoveModel.find({}).lean()).map(x => [x._id, x]));
        co.forEach(x => { if (x.a && x.b && (x.n || 0) >= 2) pair(x.a, x.b); });
        // pénz- és tárgymozgás köztük
        const flags = await EventModel.find({ type: 'alt_flag', t: { $gt: since } }).sort({ t: -1 }).limit(500).lean();
        // egyszerre játszanak-e (a munkamenetek átfedése)
        const allPairs = [...P.values()];
        const inP = [...new Set(allPairs.flatMap(p => [p.a, p.b]))];
        const iv = {};
        try { const ses = inP.length ? await EventModel.find({ type: 'session', user: { $in: inP }, t: { $gt: since } }, { user: 1, t: 1, data: 1 }).lean() : [];
            ses.forEach(e => { const ms = Number(e.data && e.data.ms) || 0; if (ms > 0) (iv[e.user] = iv[e.user] || []).push([e.t - ms, e.t]); }); } catch (e) { /* adat nélkül is megy */ }
        const overlap = (a, b) => { let m = 0; (iv[a] || []).forEach(([s1, e1]) => (iv[b] || []).forEach(([s2, e2]) => { const o = Math.min(e1, e2) - Math.max(s1, s2); if (o > 0) m += o; })); return Math.round(m / 60000); };
        const total = (u) => Math.round((iv[u] || []).reduce((s, [a, b]) => s + (b - a), 0) / 60000);
        allPairs.forEach(p => {
            const R = []; let sc = 0; const add = (n, t) => { sc += n; R.push({ n, t }); };
            p.hw = sameHw(p.a, p.b);
            const s = sw.get(pk(p.a, p.b)); p.switches = s ? (s.nDev || 0) + (s.nHw || 0) : 0;
            const c = co.get(pk(p.a, p.b)); p.coMove = c && (c.n || 0) >= 2 ? { n: c.n, km: Math.round((c.km || 0) * 10) / 10 } : null;
            p.together = overlap(p.a, p.b); p.minA = total(p.a); p.minB = total(p.b);
            const both = p.minA >= 60 && p.minB >= 60;
            if (p.dev) add(4, 'ugyanaz a böngésző (ugyanaz a telefon)');
            if (s && s.nDev) add(s.nDev >= 3 ? 5 : 4, `${s.nDev}× fiókváltás ugyanazon a telefonon (az egyik kilép, ${Math.max(1, s.gap || 0)} percen belül belép a másik)`);
            else if (s && s.nHw) add(2, `${s.nHw}× fiókváltás azonos típusú telefonon, ugyanazon a hálózaton`);
            if (p.hw && !p.dev) add(1, 'azonos típusú készülék (képernyő, videókártya, processzor)');
            if (p.ip) add(1, 'közös otthoni hálózat');
            if (p.spots >= 3) add(3, `${p.spots} közös ritka helyszín (pl. otthon, munkahely), ahol más alig jár`);
            else if (p.spots) add(2, `${p.spots} közös ritka helyszín (pl. otthon)`);
            if (both && p.together < 5) add(2, 'sosem játszanak egyszerre: felváltva');
            if (p.coMove) add(2, `együtt mozognak (${p.coMove.n}× láttuk őket 25 m-en belül, séta közben): két telefon egy kézben?`);
            else if (both && p.together >= Math.max(30, Math.min(p.minA, p.minB) * 0.15) && !p.dev && !(s && s.nDev)) add(-4, `egyszerre is játszanak (${Math.round(p.together / 6) / 10} óra), külön telefonon, nem egymás mellett: két ember`);
            const fl = flags.filter(f => f.data && ((f.user === p.a && f.data.with === p.b) || (f.user === p.b && f.data.with === p.a)));
            if (fl.length) { const one = Math.max(fl.filter(f => f.user === p.a).length, fl.filter(f => f.user === p.b).length) / fl.length;
                if (fl.length >= 3 && one >= 0.8) add(2, `egyirányú ellátás: ${fl.length}× mozgott pénz vagy tárgy, szinte mindig ugyanabba az irányba`); else add(1, `${fl.length}× mozgott köztük pénz vagy tárgy`); }
            p.score = sc; p.reasons = R; p.level = sc >= 7 ? 'strong' : sc >= 4 ? 'medium' : sc >= 1 ? 'weak' : 'two';
            p.verdict = p.level; // a régi felülethez
        });
        const strong = allPairs.filter(p => p.level === 'strong' || p.level === 'medium');
        const weak = allPairs.filter(p => p.level === 'weak' || (p.level === 'two' && (p.ip || p.spots || p.hw)));
        const par = {}; const f = (x) => (par[x] === undefined ? (par[x] = x) : par[x] === x ? x : (par[x] = f(par[x])));
        strong.forEach(p => { par[f(p.a)] = f(p.b); });
        const groups = {}; strong.forEach(p => [p.a, p.b].forEach(u => { (groups[f(u)] = groups[f(u)] || new Set()).add(u); }));
        const flagged = new Set(); flags.forEach(x => { flagged.add(x.user); if (x.data && x.data.with) flagged.add(x.data.with); });
        const lastOf = (u) => Math.max(0, ...rows.filter(r => r.u === u).map(r => r.last));
        const list = Object.values(groups).map(set => [...set].sort()).filter(g => g.length > 1).map(g => {
            const pairs = strong.filter(p => g.includes(p.a) && g.includes(p.b)).sort((x, y) => y.score - x.score);
            return { users: g, dev: pairs.some(p => p.dev), ip: pairs.some(p => p.ip), pairs, score: Math.max(...pairs.map(p => p.score)), level: pairs.some(p => p.level === 'strong') ? 'strong' : 'medium',
                last: Math.max(...g.map(lastOf)), flagged: g.some(u => flagged.has(u)) };
        });
        const warns = await EventModel.find({ type: 'alt_warn', t: { $gt: Date.now() - 30 * 86400000 } }).sort({ t: -1 }).lean();
        list.forEach(g => { const w = warns.find(x => x.data && Array.isArray(x.data.users) && g.users.filter(u => x.data.users.includes(u)).length >= 2); if (w) g.warned = { t: w.t, by: w.data.by }; });
        list.forEach(g => { let n = 0, km = 0, last = 0; g.users.forEach((u, i) => g.users.slice(i + 1).forEach(w => { const c = co.get(pairKey(u, w)); if (c) { n += c.n || 0; km += c.km || 0; last = Math.max(last, c.last || 0); } }));
            if (n) g.coMove = { n, km: Math.round(km * 10) / 10, last }; });
        const acks = await AltAckModel.find({}).lean(), acked = new Map(acks.map(x => [x._id, x]));
        const isAck = (u, w) => acked.has(pairKey(u, w));
        list.forEach(g => { const pairs = []; g.users.forEach((u, i) => g.users.slice(i + 1).forEach(w => pairs.push([u, w])));
            g.acked = pairs.length > 0 && pairs.every(([u, w]) => isAck(u, w));
            const ak = pairs.map(([u, w]) => acked.get(pairKey(u, w))).filter(Boolean).sort((x, y) => y.t - x.t)[0];
            if (ak) { g.ackBy = ak.by; g.ackT = ak.t; g.ackNote = ak.note || ''; }
            g.flagged = flags.some(x => x.data && g.users.includes(x.user) && g.users.includes(x.data.with) && !isAck(x.user, x.data.with)); });
        list.sort((a, b) => (a.acked - b.acked) || (b.score - a.score) || (b.flagged - a.flagged) || (b.last - a.last));
        res.json({ success: true, days: LINK_KEEP_DAYS, groups: list, weak: weak.sort((x, y) => y.score - x.score).slice(0, 60), shared: shared.sort((a, b) => b.last - a.last).slice(0, 30), sharedMin: SHARED_IP_MIN, flags: flags.map(x => ({ t: x.t, user: x.user, ...(x.data || {}), acked: !!(x.data && isAck(x.user, x.data.with)) })) });
    }, 'view');
    // v0.1.179: honnan van egy játékos pénze? (pénznapló, műveletenként)
    route('get', '/api/admin/ledger/:name', async (req, res) => {
        const days = Math.max(1, Math.min(60, Number(req.query.days) || 30));
        const since = new Date(Date.now() - days * 86400000 + 3600000).toISOString().slice(0, 10);
        const rows = await LedgerModel.find({ u: String(req.params.name), day: { $gte: since } }).lean();
        const by = {}; rows.forEach(r => { const o = by[r.act] || (by[r.act] = { act: r.act, in: 0, out: 0, n: 0, last: 0 }); o.in += r.in || 0; o.out += r.out || 0; o.n += r.n || 0; o.last = Math.max(o.last, r.last || 0); });
        const list = Object.values(by).sort((a, b) => (b.in - b.out) - (a.in - a.out));
        res.json({ success: true, days, list, totalIn: list.reduce((s, x) => s + x.in, 0), totalOut: list.reduce((s, x) => s + x.out, 0) });
    }, 'view');
    // v0.1.179: a legnagyobb bevételek az utolsó N napban (ki miből keresett a legtöbbet)
    route('get', '/api/admin/ledger-top', async (req, res) => {
        const days = Math.max(1, Math.min(60, Number(req.query.days) || 7));
        const since = new Date(Date.now() - days * 86400000 + 3600000).toISOString().slice(0, 10);
        const rows = await LedgerModel.find({ day: { $gte: since } }).lean();
        const by = {}; rows.forEach(r => { const o = by[r.u] || (by[r.u] = { u: r.u, in: 0, out: 0, acts: {} }); o.in += r.in || 0; o.out += r.out || 0; o.acts[r.act] = (o.acts[r.act] || 0) + (r.in || 0) - (r.out || 0); });
        const list = Object.values(by).map(o => ({ u: o.u, in: o.in, out: o.out, net: o.in - o.out, top: Object.entries(o.acts).sort((a, b) => b[1] - a[1]).slice(0, 3).filter(x => x[1] > 0) })).sort((a, b) => b.net - a.net).slice(0, 30);
        res.json({ success: true, days, list });
    }, 'view');
    // v0.1.150: figyelmeztetés a kapcsolódó fiókoknak (egy ember – egy fiók)
    route('post', '/api/admin/links/warn', async (req, res) => {
        const users = Array.isArray(req.body.users) ? req.body.users.map(String).filter(Boolean).slice(0, 12) : [];
        if (users.length < 2) return res.status(400).json({ success: false, message: 'Legalább két fiók kell.' });
        const text = 'Figyelmeztetés a stábtól: a rendszer szerint a fiókodat és ezt / ezeket a fiókokat (' + users.join(', ') + ') ugyanaz a személy használhatja. A szabályzat szerint egy ember – egy fiók. Ha ti valóban külön emberek vagytok (pl. család, lakótársak), írjatok nekünk a Menü → Csevegés részben, és rendben van. Ha nem, a további fiókokat ne használd tovább, mert az kitiltással járhat.';
        users.forEach(u => { if (ctx.queueNotice) ctx.queueNotice(u, text); });
        await EventModel.create({ t: Date.now(), type: 'alt_warn', user: users[0], data: { users, by: req.admin }, at: new Date() }).catch(() => { });
        audit(req, 'alt_warn', users.join(','), {});
        res.json({ success: true, message: `Figyelmeztetés elküldve ${users.length} fióknak.` });
    }, 'ban_temp');
    // v0.1.147: fiókcsoport vagy -pár nyugtázása / visszavonása (a közös aktivitás innentől külön listában)
    route('post', '/api/admin/links/ack', async (req, res) => {
        const users = Array.isArray(req.body.users) ? req.body.users.map(String).filter(Boolean).slice(0, 12) : [];
        if (users.length < 2) return res.status(400).json({ success: false, message: 'Legalább két fiók kell.' });
        const pairs = []; users.forEach((u, i) => users.slice(i + 1).forEach(w => { if (u !== w) pairs.push([u, w]); }));
        if (req.body.undo) { await AltAckModel.deleteMany({ _id: { $in: pairs.map(([u, w]) => pairKey(u, w)) } }); audit(req, 'alt_unack', users.join(','), {}); return res.json({ success: true, message: 'Nyugtázás visszavonva.' }); }
        const note = String(req.body.note || '').slice(0, 200), t = Date.now();
        for (const [u, w] of pairs) await AltAckModel.updateOne({ _id: pairKey(u, w) }, { $set: { a: u, b: w, by: req.admin || '', t, note } }, { upsert: true });
        audit(req, 'alt_ack', users.join(','), { note });
        res.json({ success: true, message: 'Nyugtázva: a közös aktivitásukat innentől külön listázzuk.' });
    }, 'ban_temp');
    // v0.1.146: hiányzó épületek és a lerakott saját házak
    route('get', '/api/admin/missing', async (req, res) => {
        const list = await MissingModel.find({}).sort({ t: -1 }).limit(300).lean();
        const houses = ctx.ownHouses ? ctx.ownHouses() : [];
        res.json({ success: true, list, houses });
    }, 'reports');
    route('post', '/api/admin/missing/:id', async (req, res) => {
        const r = await MissingModel.findById(req.params.id);
        if (!r) return res.status(404).json({ success: false, message: 'Nincs ilyen.' });
        const action = req.body.action;
        if (action === 'done') {
            r.status = 'done'; r.doneBy = req.admin || ''; r.doneAt = Date.now(); await r.save();
            if (ctx.adminAreaCells) await ctx.adminAreaCells(r.lat, r.lng, 0.4, true);
            if (ctx.areaInvalidate) ctx.areaInvalidate(r.lat, r.lng, 0.4);
            // v0.1.199: eddig csak a memóriába ment egy felugró üzenet, ami éjféli újraindításkor elveszett, ha a játékos nem volt bent.
            // Most a stáb-csevegésbe is bekerül (Üzenetek, megmarad), és ha nincs bent, push-értesítést is kap.
            const text = '🏠 Berajzoltuk a hiányzó épületet, amit jeleztél' + (r.note ? ` („${String(r.note).slice(0, 60)}”)` : '') + ': már ott van a térképen. Köszönjük a segítséget!';
            if (ctx.queueNotice) ctx.queueNotice(r.user, 'Berajzoltuk a hiányzó épületet, amit jeleztél: már ott van a térképen. Köszönjük!');
            let how = 'a következő belépéskor látja az Üzenetekben';
            try {
                const m = await SupportModel.create({ t: Date.now(), at: new Date(), user: r.user, from: 'staff', staff: req.admin, staffRole: req.role, text, readByStaff: true, readByPlayer: false });
                const a = activePlayers[r.user];
                if (a) { io.to(a.socketId).emit('support_msg', { message: publicSupport(m) }); how = 'bent van, azonnal látja'; }
                else if (ctx.push && await ctx.push.notifyUser(r.user, { title: '🏠 Berajzoltuk!', body: 'A hiányzó épület, amit jeleztél, már ott van a térképen.', url: '/?support=1', tag: 'support' }).catch(() => 0)) how = 'értesítést kapott a telefonjára';
            } catch (e) { /* a felugró üzenet akkor is ott van */ }
            audit(req, 'missing_done', r.user, { lat: r.lat, lng: r.lng });
            return res.json({ success: true, message: `Kész: a környék frissült, a játékos üzenetet kapott (${how}).` });
        }
        if (action === 'refresh') { // csak frissítés (pl. ha még nem jelent meg)
            if (ctx.adminAreaCells) await ctx.adminAreaCells(r.lat, r.lng, 0.4, true);
            if (ctx.areaInvalidate) ctx.areaInvalidate(r.lat, r.lng, 0.4);
            return res.json({ success: true, message: 'A környék újratöltve.' });
        }
        r.status = action === 'reject' ? 'rejected' : 'open'; await r.save();
        res.json({ success: true, message: 'Mentve.' });
    }, 'reports');
    route('post', '/api/admin/ownhouse/:id/delete', async (req, res) => {
        if (!ctx.ownHouseDelete) return res.status(500).json({ success: false, message: 'Nem érhető el.' });
        const r = await ctx.ownHouseDelete(req.params.id);
        if (r.ok) audit(req, 'own_house_delete', r.owner || '', { id: req.params.id });
        res.json({ success: !!r.ok, message: r.message });
    }, 'reports');
    route('get', '/api/admin/reports', async (req, res) => {
        res.json({ success: true, reports: await ReportModel.find({}).sort({ t: -1 }).limit(300).lean() });
    });
    // v0.1.143: HIBAVADÁSZ – a hasznos (javítást hozó) jelentést a stáb elfogadja; aki BUG_HUNTER_MIN ilyet összegyűjt, jelvényt kap
    route('post', '/api/admin/reports/:id/hunt', async (req, res) => {
        const r = await ReportModel.findById(req.params.id);
        if (!r) return res.status(404).json({ success: false, message: 'Nincs ilyen.' });
        if (r.hunt) return res.json({ success: false, message: 'Ezt már elfogadtad.' });
        r.hunt = true; if (r.status === 'open') r.status = 'done'; await r.save();
        const u = await ctx.PlayerModel.findOneAndUpdate({ username: r.user }, { $inc: { bugHunter: 1 } }, { new: true, projection: { bugHunter: 1 } }).lean();
        const n = (u && u.bugHunter) || 0, MIN = BUG_HUNTER_MIN;
        const text = n === MIN ? `Köszönjük a hibajelentésed, segített javítani a játékot! Ez már a ${n}. hasznos jelzésed: megkaptad a Hibavadász jelvényt, ott van a profilodon.`
            : n > MIN ? `Köszönjük a hibajelentésed, segített javítani a játékot! Hibavadász: már ${n} hasznos jelzésnél jársz.`
                : `Köszönjük a hibajelentésed, segített javítani a játékot! Még ${MIN - n} hasznos jelzés, és megkapod a Hibavadász jelvényt.`;
        if (ctx.queueNotice) ctx.queueNotice(r.user, text);
        audit(req, 'report_hunt', r.user, { n });
        res.json({ success: true, message: `Elfogadva. ${r.user}: ${n} hasznos jelzés${n >= MIN ? ' (Hibavadász)' : ` (a jelvényig még ${MIN - n})`}.` });
    }, 'reports');
    route('post', '/api/admin/reports/:id', async (req, res) => {
        const status = ['open', 'done', 'ignored'].includes(req.body.status) ? req.body.status : 'done';
        await ReportModel.updateOne({ _id: req.params.id }, { status, note: String(req.body.note || '').slice(0, 500) });
        res.json({ success: true, message: 'Mentve.' });
    }, 'reports');

    // ---- élő beállítások, eventek, üzenet mindenkinek ----
    route('post', '/api/admin/settings', async (req, res) => {
        settings = normalizeSettings(req.body || {});
        await SettingModel.updateOne({ _id: 'game' }, { value: settings }, { upsert: true });
        io.emit('game_event', { event: publicEvent() });
        audit(req, 'settings', null, settings);
        const soon = settings.eventFrom && Date.now() < settings.eventFrom;
        res.json({ success: true, message: soon ? 'Beállítások elmentve, a megadott kezdéskor magától indul.' : 'Beállítások élesítve.', settings });
    }, 'events');
    route('post', '/api/admin/broadcast', async (req, res) => {
        const text = String((req.body && req.body.text) || '').trim().slice(0, 300);
        if (!text) return res.status(400).json({ success: false, message: 'Üres üzenet.' });
        io.emit('server_notice', { text: '📢 ' + text, big: true });
        audit(req, 'broadcast', null, { text });
        res.json({ success: true, message: `Elküldve ${Object.keys(activePlayers).length} online játékosnak.` });
    }, 'announce');

    // ---- csevegés a játékosokkal ----
    const supportStaffOnline = () => Object.values(activePlayers).filter(a => Roles.can(a.role, 'support'));
    route('get', '/api/admin/support', async (req, res) => {
        const msgs = await SupportModel.find({}).sort({ t: -1 }).limit(3000).lean();
        const conv = new Map();
        msgs.forEach(m => {
            if (!conv.has(m.user)) conv.set(m.user, { user: m.user, last: m, unread: 0, count: 0, online: !!activePlayers[m.user] });
            const c = conv.get(m.user); c.count++;
            if (m.from === 'player' && m.readByStaff !== true) c.unread++;
        });
        res.json({ success: true, conversations: [...conv.values()].sort((a, b) => b.last.t - a.last.t) });
    }, 'support');
    route('get', '/api/admin/support/:user', async (req, res) => {
        const user = req.params.user;
        const msgs = await SupportModel.find({ user }).sort({ t: 1 }).lean();
        await SupportModel.updateMany({ user, from: 'player', readByStaff: { $ne: true } }, { readByStaff: true });
        res.json({ success: true, user, online: !!activePlayers[user], messages: msgs.slice(-300) });
    }, 'support');
    route('post', '/api/admin/support/:user', async (req, res) => {
        const user = req.params.user;
        const text = String((req.body && req.body.text) || '').trim().slice(0, 1000);
        if (!text) return res.status(400).json({ success: false, message: 'Üres üzenet.' });
        if (!(await PlayerModel.findOne({ username: user }, { username: 1 }).lean())) return res.status(404).json({ success: false, message: 'Nincs ilyen játékos.' });
        const m = await SupportModel.create({ t: Date.now(), at: new Date(), user, from: 'staff', staff: req.admin, staffRole: req.role, text, readByStaff: true, readByPlayer: false });
        const a = activePlayers[user];
        if (a) io.to(a.socketId).emit('support_msg', { message: publicSupport(m) });
        // ha nincs bent, a telefonjára értesítés megy (ha bekapcsolta)
        let pushed = 0;
        if (!a && ctx.push) pushed = await ctx.push.notifyUser(user, { title: '📩 Üzenet a stábtól', body: text.slice(0, 140), url: '/?support=1', tag: 'support' }).catch(() => 0);
        res.json({ success: true, message: a ? 'Elküldve (online, azonnal látja).' : pushed ? 'Elküldve, és értesítést kapott a telefonjára.' : 'Elküldve (a következő belépéskor látja; értesítést nem kapcsolt be).' });
    }, 'support');

    // v0.1.122: üzenet szerkesztése / törlése a csevegésben (⋮ menü). A stáb üzenetét a küldője (vagy a tulajdonos) szerkesztheti és törölheti,
    // a játékos üzenetét bármelyik ügyfélszolgálatos törölheti (pl. kéretlen, dupla). A játékosnál azonnal frissül, ha bent van.
    const supportMine = (req, m) => m.from === 'staff' && (m.staff === req.admin || Roles.can(req.role, 'roles'));
    const supportNotify = (user) => { const a = activePlayers[user]; if (a) io.to(a.socketId).emit('support_changed'); };
    route('post', '/api/admin/support/:user/:id/edit', async (req, res) => {
        const text = String((req.body && req.body.text) || '').trim().slice(0, 1000);
        if (!text) return res.status(400).json({ success: false, message: 'Üres üzenet.' });
        const m = await SupportModel.findOne({ _id: req.params.id, user: req.params.user }).lean().catch(() => null);
        if (!m) return res.status(404).json({ success: false, message: 'Nincs ilyen üzenet.' });
        if (!supportMine(req, m)) return res.status(400).json({ success: false, message: 'Csak a saját üzenetedet szerkesztheted.' });
        await SupportModel.updateOne({ _id: m._id }, { $set: { text, edited: Date.now() } });
        audit(req, 'support_edit', req.params.user, { old: String(m.text).slice(0, 200), text: text.slice(0, 200) });
        supportNotify(req.params.user);
        res.json({ success: true, message: 'Üzenet módosítva.' });
    }, 'support');
    route('post', '/api/admin/support/:user/:id/delete', async (req, res) => {
        const m = await SupportModel.findOne({ _id: req.params.id, user: req.params.user }).lean().catch(() => null);
        if (!m) return res.status(404).json({ success: false, message: 'Nincs ilyen üzenet.' });
        if (m.from === 'staff' && !supportMine(req, m)) return res.status(400).json({ success: false, message: 'Más stábtag üzenetét nem törölheted.' });
        await SupportModel.deleteOne({ _id: m._id });
        audit(req, 'support_delete', req.params.user, { from: m.from, text: String(m.text).slice(0, 200) });
        supportNotify(req.params.user);
        res.json({ success: true, message: 'Üzenet törölve.' });
    }, 'support');

    // ---- csapatok (v0.1.22): lista, részletek (tagok aktivitása, küldetések, csevegés, napló), moderálás ----
    const teamsApi = () => (ctx.teams ? ctx.teams() : null);
    route('get', '/api/admin/teams', async (req, res) => {
        const T = teamsApi(); if (!T) return res.json({ success: true, teams: [] });
        res.json({ success: true, teams: await T.adminList() });
    });
    route('get', '/api/admin/team/:id', async (req, res) => {
        const T = teamsApi(); const d = T && await T.adminDetail(String(req.params.id));
        if (!d) return res.status(404).json({ success: false, message: 'Nincs ilyen csapat.' });
        res.json({ success: true, team: d });
    });
    route('get', '/api/admin/team/:id/chat', async (req, res) => {
        const T = teamsApi(); if (!T) return res.status(400).json({ success: false, message: 'Nem elérhető.' });
        res.json({ success: true, ...(await T.adminChat(String(req.params.id), Number(req.query.before) || 0)) });
    });
    route('post', '/api/admin/team/:id', async (req, res) => {
        const T = teamsApi(); if (!T) return res.status(400).json({ success: false, message: 'Nem elérhető.' });
        const r = await T.adminAction(req.admin, String(req.params.id), req.body || {});
        if (!r || r.error) return res.status(400).json({ success: false, message: (r && r.error) || 'Hiba.' });
        audit(req, 'team_' + String((req.body || {}).action || ''), String(req.params.id), { name: (req.body || {}).name || null });
        res.json({ success: true, message: r.message });
    }, 'kick');

    // ---- QR-matricák (v0.1.24): gyártás, statisztika, ki-/bekapcsolás ----
    const qrApi = () => (ctx.qr ? ctx.qr() : null);
    route('get', '/api/admin/qr', async (req, res) => {
        const Q = qrApi(); if (!Q) return res.json({ success: true, batches: [], total: {} });
        res.json({ success: true, ...(await Q.adminList()) });
    });
    route('post', '/api/admin/qr', async (req, res) => {
        const Q = qrApi(); if (!Q) return res.status(400).json({ success: false, message: 'Nem elérhető.' });
        const b = req.body || {};
        const r = b.action === 'create' ? await Q.adminCreate(req.admin, b) : b.action === 'hint' ? await Q.adminHint(b) : await Q.adminUpdate(req.admin, b);
        if (!r || r.error) return res.status(400).json({ success: false, message: (r && r.error) || 'Hiba.' });
        audit(req, 'qr_' + (b.action || 'update'), b.code || b.batch || r.batch || null, { count: b.count, label: b.label, money: b.money, xp: b.xp, active: b.active });
        res.json({ success: true, ...r });
    }, 'events');

    // ---- Partnerhelyek (v0.1.51): hely, logó, saját tárgyak, kupon, pultos link, statisztika (csak a tulajdonos) ----
    const partnersApi = () => (ctx.partners ? ctx.partners() : null);
    route('get', '/api/admin/partners', async (req, res) => {
        const P = partnersApi(); if (!P) return res.json({ success: true, partners: [] });
        res.json({ success: true, ...(await P.adminList()) });
    }, 'partners');
    route('post', '/api/admin/partners', async (req, res) => {
        const P = partnersApi(); if (!P) return res.status(400).json({ success: false, message: 'Nem elérhető.' });
        const b = req.body || {};
        const r = await P.adminAction(req.admin, b);
        if (!r || r.error) return res.status(400).json({ success: false, message: (r && r.error) || 'Hiba.' });
        audit(req, 'partner_' + String(b.action || ''), String(b.id || r.id || ''), { name: b.name, active: b.active, item: b.item ? b.item.name : undefined });
        res.json({ success: true, ...r });
    }, 'partners');

    // ---- LOTTÓ (v0.1.136): az e heti szelvények játékosonként, a húzások története, visszatérítések ----
    route('get', '/api/admin/lotto', async (req, res) => {
        const SV = require('./services.js'), S = SV.S;
        const L = mongoose.models.SurvivalLotto;
        if (!L) return res.json({ success: true, cur: null, history: [], refunds: [] });
        const docs = await L.find({}).lean();
        const jp = docs.find(d => d._id === 'jackpot');
        const weeks = docs.filter(d => /^\d{4}-\d{2}-\d{2}$/.test(String(d._id)));
        const wk = SV.lottoWeek(Date.now());
        const cur = weeks.find(d => d._id === wk) || { _id: wk, tickets: {} };
        const players = Object.entries(cur.tickets || {}).filter(([, v]) => Array.isArray(v)).map(([name, list]) => ({ name, n: list.length, spent: list.length * S.LOTTO_TICKET, tickets: list }))
            .sort((a, b) => b.n - a.n);
        const total = players.reduce((a, p) => a + p.n, 0);
        const freq = Array.from({ length: S.LOTTO_NUMS }, () => 0);
        players.forEach(p => p.tickets.forEach(t => (t || []).forEach(x => { if (freq[x - 1] !== undefined) freq[x - 1]++; })));
        const carry = jp ? num(jp.pot) : S.LOTTO_SEED;
        const history = weeks.filter(d => d.drawn).sort((a, b) => (a._id < b._id ? 1 : -1)).slice(0, 26).map(d => {
            const tk = Object.values(d.tickets || {}).reduce((a, v) => a + (Array.isArray(v) ? v.length : num(v)), 0);
            const pays = Object.entries(d.res || {}).map(([name, r]) => ({ name, h2: r.h2 || 0, h3: r.h3 || 0, h4: r.h4 || 0, won: r.won || 0 })).sort((a, b) => b.won - a.won);
            const paid = d.nums ? pays.reduce((a, r) => a + r.won, 0) : (d.winner ? num(d.pot) : 0);
            return { week: d._id, t: d.t || 0, v: d.nums ? 2 : 1, nums: d.nums || null, tickets: tk, players: Object.keys(d.tickets || {}).length, income: tk * S.LOTTO_TICKET,
                h2: d.h2 || 0, h3: d.h3 || 0, h4: d.h4 || 0, jackpot: num(d.pot), carry: !!d.carry, winners: d.winners || (d.winner ? [d.winner] : []), paid, pays };
        });
        const refunds = (await EventModel.find({ type: 'lotto_refund' }).sort({ t: -1 }).limit(300).lean()).map(e => ({ t: e.t, name: e.user, n: num(e.data && e.data.n), amount: num(e.data && e.data.amount) }));
        res.json({ success: true, rules: { price: S.LOTTO_TICKET, max: S.LOTTO_MAX, pick: S.LOTTO_PICK, nums: S.LOTTO_NUMS, p2: S.LOTTO_P2, p3: S.LOTTO_P3, share: S.LOTTO_JP_SHARE },
            cur: { week: wk, drawAt: SV.lottoDrawAt(wk), total, players, freq, carry, jackpot: carry + Math.floor(total * S.LOTTO_TICKET * S.LOTTO_JP_SHARE), income: total * S.LOTTO_TICKET },
            history, refunds });
    });

    // ---- PvP (v0.1.26): ki-/bekapcsolás, biztonságos zónák, harcnapló ----
    const pvpApi = () => (ctx.pvp ? ctx.pvp() : null);
    // v0.1.178: VÖRÖS ZÓNÁK
    const rzApi = () => (ctx.redzone ? ctx.redzone() : null);
    route('get', '/api/admin/redzone', async (req, res) => {
        const R = rzApi(); if (!R) return res.json({ success: true, settings: { on: false, perDay: 0 }, active: [], recent: [], bosses: {} });
        res.json({ success: true, ...(await R.adminState()) });
    });
    route('post', '/api/admin/redzone', async (req, res) => {
        const R = rzApi(); if (!R) return res.status(400).json({ success: false, message: 'Nem elérhető.' });
        const b = req.body || {};
        if (b.action === 'open') {
            const lat = Number(b.lat), lng = Number(b.lng);
            if (!Number.isFinite(lat) || !Number.isFinite(lng)) return res.status(400).json({ success: false, message: 'Hibás hely.' });
            const z = await R.open(lat, lng, { boss: b.boss, manual: true, by: req.admin || '', hours: Math.max(1, Math.min(24, Number(b.hours) || 8)) });
            audit(req, 'redzone_open', null, { boss: z.boss, lat, lng });
            return res.json({ success: true, message: `Vörös zóna nyílt (${R.BOSSES[z.boss].name}).` });
        }
        if (b.action === 'close') { const ok = await R.adminClose(String(b.id || '')); audit(req, 'redzone_close', null, { id: b.id }); return res.json({ success: ok, message: ok ? 'Bezárva.' : 'Nincs ilyen zóna.' }); }
        const s = await R.adminSet(b); audit(req, 'redzone_settings', null, s);
        res.json({ success: true, settings: s });
    }, 'events');
    route('get', '/api/admin/pvp', async (req, res) => {
        const P = pvpApi(); if (!P) return res.json({ success: true, settings: { enabled: false, safeZones: [], squares: { on: true, r: 100 } }, logs: [], fights: [], bandits: [] });
        res.json({ success: true, ...(await P.adminState()) });
    });
    route('post', '/api/admin/pvp', async (req, res) => {
        const P = pvpApi(); if (!P) return res.status(400).json({ success: false, message: 'Nem elérhető.' });
        const r = await P.adminSave(req.body || {});
        audit(req, 'pvp_settings', null, { enabled: (req.body || {}).enabled !== false, zones: ((req.body || {}).safeZones || []).length });
        res.json({ success: true, ...r });
    }, 'events');

    // ---- telefonos értesítés (push) mindenkinek ----
    route('get', '/api/admin/push', async (req, res) => {
        res.json({ success: true, ...(await ctx.push.stats()) });
    }, 'announce');
    route('post', '/api/admin/push', async (req, res) => {
        const title = String((req.body && req.body.title) || '').trim().slice(0, 60);
        const body = String((req.body && req.body.body) || '').trim().slice(0, 200);
        if (!title || !body) return res.status(400).json({ success: false, message: 'Cím és szöveg is kell.' });
        const r = await ctx.push.notifyAll({ title, body, url: '/', tag: 'news' });
        audit(req, 'push_all', null, { title, body, ok: r.ok, total: r.total });
        res.json({ success: true, message: `Elküldve: ${r.ok} / ${r.total} eszközre megérkezett.`, ...r });
    }, 'announce');

    // ---- napló ----
    route('get', '/api/admin/events', async (req, res) => {
        const q = {};
        if (req.query.type) { const ts = String(req.query.type).split(',').filter(Boolean).slice(0, 30); q.type = ts.length > 1 ? { $in: ts } : ts[0]; } // v0.1.232: több fajta egyszerre
        if (req.query.user) { const u = String(req.query.user); q.$or = [{ user: u }, { type: 'trade', 'data.with': u }]; } // a cserénél a másik fél is (v0.1.115)
        const limit = Math.min(1000, Math.max(10, num(req.query.limit, 200)));
        res.json({ success: true, events: await EventModel.find(q).sort({ t: -1 }).limit(limit).lean() });
    });

    // ---- Fagyos Csend és napi dolgok monitorozása (v0.1.18) ----
    route('get', '/api/admin/winter', async (req, res) => {
        const now = Date.now(), since = now - 45 * 86400000;
        const ev = async (type) => EventModel.find({ type, t: { $gte: since } }).sort({ t: -1 }).limit(50000).lean();
        const dayKey = (t) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Budapest', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t));
        const today = dayKey(now);
        const [daily, advent, spins, shelters] = await Promise.all([ev('daily_claim'), ev('advent_open'), ev('wheel_spin'), ev('shelter_claim')]);
        // napi bónusz: az utolsó 14 nap
        const days = []; for (let i = 13; i >= 0; i--) days.push(dayKey(now - i * 86400000));
        const perDay = (list) => days.map(k => ({ day: k, n: list.filter(e => dayKey(e.t) === k).length }));
        const streaks = {}; daily.forEach(e => { const d = num(e.data && e.data.day); streaks[d] = (streaks[d] || 0) + 1; });
        // adventi naptár: ablakonként
        const windows = Array.from({ length: 24 }, (_, i) => ({ day: i + 1, n: 0, catchup: 0 }));
        advent.forEach(e => { const w = windows[num(e.data && e.data.day) - 1]; if (w) { w.n++; if (e.data.catchup) w.catchup++; } });
        // szerencsekerék
        const prizes = {}; let credits = 0; const jackpots = [];
        spins.forEach(e => { const k = e.data && e.data.prize; prizes[k] = (prizes[k] || 0) + 1; if (k === 'jackpot') { credits += num(e.data.credits, 100); jackpots.push({ t: e.t, user: e.user }); } });
        let trees = { total: 0, decorated: 0, top: [], hung: 0 };
        try {
            const TM = (mongoose.models && mongoose.models.SurvivalTree) || mongoose.model('SurvivalTree');
            const all = (await TM.find({ place: { $in: ['city', 'town', 'village', 'district'] } }).lean()).filter(t => num(t.points) > 0);
            trees = { total: all.length, hung: all.reduce((a, t) => a + num(t.hung), 0), top: all.sort((a, b) => b.points - a.points).slice(0, 15).map(t => ({ name: t.name, place: t.place, points: t.points, hung: t.hung || 0, people: Object.keys(t.contributors || {}).length })) };
        } catch (e) { /* még nincs fa */ }
        const hangs = await ev('tree_hang');
        const giftEv = await ev('gift_open');
        const users = await allUsers();
        const shelterCount = users.filter(u => u.playerData && u.playerData.shelter && u.playerData.shelter.buildingId).length;
        res.json({ success: true, today,
            daily: { today: daily.filter(e => dayKey(e.t) === today).length, users7: new Set(daily.filter(e => e.t > now - 7 * 86400000).map(e => e.user)).size, perDay: perDay(daily), streaks },
            advent: { total: advent.length, today: advent.filter(e => dayKey(e.t) === today).length, users: new Set(advent.map(e => e.user)).size, catchups: advent.filter(e => e.data && e.data.catchup).length, windows, perDay: perDay(advent) },
            wheel: { total: spins.length, today: spins.filter(e => dayKey(e.t) === today).length, users: new Set(spins.map(e => e.user)).size, prizes, credits, jackpots: jackpots.slice(0, 20), perDay: perDay(spins) },
            gifts: { total: giftEv.length, today: giftEv.filter(e => dayKey(e.t) === today).length, gold: giftEv.filter(e => e.data && e.data.kind === 'gold').length, users: new Set(giftEv.map(e => e.user)).size, perDay: perDay(giftEv) },
            trees: { ...trees, hangsToday: hangs.filter(e => dayKey(e.t) === today).reduce((a, e) => a + num(e.data && e.data.count), 0), perDay: perDay(hangs) },
            shelter: { count: shelterCount, claims: shelters.length, today: shelters.filter(e => dayKey(e.t) === today).length }
        });
    }, 'events');

    // ---- FEJLŐDÉS (v0.1.20): képességek, újraosztás, küldetések ----
    route('get', '/api/admin/progress', async (req, res) => {
        const now = Date.now(), since = now - 30 * 86400000;
        const ev = async (type) => EventModel.find({ type, t: { $gte: since } }).sort({ t: -1 }).limit(50000).lean();
        const dayKey = (t) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Budapest', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t));
        const days = []; for (let i = 13; i >= 0; i--) days.push(dayKey(now - i * 86400000));
        const perDay = (list) => days.map(k => ({ day: k, n: list.filter(e => dayKey(e.t) === k).length }));
        const [learns, respecs, qdone, qbonus, rerolls] = await Promise.all([ev('skill_learn'), ev('skill_respec'), ev('quest_done'), ev('quest_bonus'), ev('quest_reroll')]);
        // a mostani karakterek képességei (a stáb nélkül)
        const users = (await allUsers()).filter(u => !isStaffName(u.username));
        const bySkill = {}, byBranch = {}; let withSkills = 0;
        Skills.SKILLS.forEach(sk => { bySkill[sk.key] = { key: sk.key, name: sk.name, branch: sk.branch, players: 0, ranks: 0 }; });
        users.forEach(u => {
            const sk = Skills.normalize(u.playerData && u.playerData.skills);
            const keys = Object.keys(sk.ranks);
            if (keys.length) withSkills++;
            keys.forEach(k => { bySkill[k].players++; bySkill[k].ranks += sk.ranks[k]; byBranch[Skills.BY_KEY[k].branch] = (byBranch[Skills.BY_KEY[k].branch] || 0) + sk.ranks[k]; });
        });
        const pay = { free: 0, money: 0, crystal: 0, moneySum: 0, crystalSum: 0 };
        respecs.forEach(e => { const d = e.data || {}; pay[d.pay] = (pay[d.pay] || 0) + 1; if (d.pay === 'money') pay.moneySum += num(d.price); if (d.pay === 'crystal') pay.crystalSum += num(d.price); });
        const kinds = {};
        // v0.1.154: a küldetés neve magyarul (a kulcs helyett), napi / heti jelöléssel
        const questTitleHu = (k) => { const D = Quests.DEFS[k]; if (!D) return k; let t = k; try { t = typeof D.title === 'function' ? D.title({ target: (D.targets || [1])[0], dist: D.dist || 1 }) : (D.title || k); } catch (e) { t = k; } return `${D.icon || ''} ${t}${D.scope === 'daily' ? ' (napi)' : D.scope === 'weekly' ? ' (heti)' : ''}`.trim(); };
        qdone.forEach(e => { const k = e.data && e.data.kind; if (!kinds[k]) kinds[k] = { kind: k, title: questTitleHu(k), move: !!(e.data && e.data.move), n: 0 }; kinds[k].n++; });
        const moveDone = qdone.filter(e => e.data && e.data.move).length;
        res.json({ success: true, prices: skillPricesValue, defaults: Skills.RESPEC_DEFAULTS,
            skills: { players: users.length, withSkills, byBranch, bySkill: Object.values(bySkill).sort((a, b) => b.ranks - a.ranks), learns: learns.length, perDay: perDay(learns) },
            respec: { total: respecs.length, ...pay, recent: respecs.slice(0, 30).map(e => ({ t: e.t, user: e.user, ...(e.data || {}) })) },
            quests: { done: qdone.length, today: qdone.filter(e => dayKey(e.t) === dayKey(now)).length, users: new Set(qdone.map(e => e.user)).size,
                movePct: qdone.length ? Math.round(moveDone / qdone.length * 100) : 0, dailyBonus: qbonus.filter(e => e.data && e.data.scope === 'daily').length,
                weeklyBonus: qbonus.filter(e => e.data && e.data.scope === 'weekly').length, rerolls: rerolls.length, kinds: Object.values(kinds).sort((a, b) => b.n - a.n), perDay: perDay(qdone) },
            recentLearns: learns.slice(0, 40).map(e => ({ t: e.t, user: e.user, ...(e.data || {}) }))
        });
    }, 'events');
    // MEGHÍVÁSOK (v0.1.77): ki kit hívott meg, ki érte el az 5. szintet, gyanús sorozatok
    route('get', '/api/admin/referrals', async (req, res) => {
        const now = Date.now(), REF_LEVEL = 5;
        const invited = await PlayerModel.find({ refBy: { $ne: null } }, { username: 1, refBy: 1, refRewarded: 1, 'playerData.level': 1, 'playerData.lastSeen': 1 }).lean();
        const byInv = {};
        const rows = invited.map(u => {
            const reg = regTime(u), lvl = (u.playerData && u.playerData.level) || 1, seen = (u.playerData && u.playerData.lastSeen) || 0;
            const r = { name: u.username, by: u.refBy, reg, level: lvl, seen, done: !!u.refRewarded || lvl >= REF_LEVEL };
            r.stuck = !r.done && now - Math.max(reg, seen) > 3 * 86400000; // 3 napja nem játszik és nincs meg az 5. szint
            (byInv[r.by] = byInv[r.by] || []).push(r);
            return r;
        });
        // gyors sorozat: ugyanattól a meghívótól 10 percen belül több regisztráció (lehet több saját fiók)
        Object.values(byInv).forEach(list => { list.sort((a, b) => a.reg - b.reg); for (let i = 1; i < list.length; i++) if (list[i].reg && list[i].reg - list[i - 1].reg < 10 * 60000) { list[i].burst = true; list[i - 1].burst = true; } });
        const inviters = Object.entries(byInv).map(([name, list]) => ({ name, staff: isStaffName(name), joined: list.length, done: list.filter(r => r.done).length,
            stuck: list.filter(r => r.stuck).length, burst: list.filter(r => r.burst).length, last: Math.max(...list.map(r => r.reg)) }))
            .sort((a, b) => b.done - a.done || b.joined - a.joined);
        const dayKey = (t) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Budapest', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t));
        const days = []; for (let i = 13; i >= 0; i--) days.push(dayKey(now - i * 86400000));
        const perDay = days.map(k => ({ day: k, n: rows.filter(r => r.reg && dayKey(r.reg) === k).length }));
        const total = await PlayerModel.countDocuments({});
        res.json({ success: true, level: REF_LEVEL, total, joined: rows.length, done: rows.filter(r => r.done).length, inviters, perDay,
            recent: rows.sort((a, b) => b.reg - a.reg).slice(0, 200) });
    }, 'events');
    // Szezon: a mostani állás (első 10) és a lezárt hónapok nyertesei; kézi lezárás (ha az automatikus valamiért elmaradt)
    route('get', '/api/admin/season', async (req, res) => {
        res.json({ success: true, ...(await ctx.season.status()) });
    }, 'events');
    route('post', '/api/admin/season-close', async (req, res) => {
        const r = await ctx.season.close();
        audit(req, 'season_close', null, r ? { month: r.month, winners: r.winners.length } : null);
        res.json({ success: true, message: r ? `${r.month} lezárva: ${r.winners.length} jutalmazott.` : 'Nincs lezárandó szezon (vagy már lezárult).', result: r });
    }, 'server');
    route('get', '/api/admin/courier', async (req, res) => res.json({ success: true, courier: courierValue, defaults: COURIER_DEFAULTS })); // v0.1.254
    route('post', '/api/admin/courier', async (req, res) => {
        courierValue = normalizeCourier(req.body || {});
        await SettingModel.updateOne({ _id: 'courier' }, { value: courierValue }, { upsert: true });
        audit(req, 'courier_settings', null, courierValue);
        res.json({ success: true, message: 'A csapatfutár beállításai mentve.', courier: courierValue });
    }, 'events');
    route('get', '/api/admin/game-prices', async (req, res) => res.json({ success: true, prices: gamePricesValue, defaults: Prices.ITEMS }));
    route('post', '/api/admin/game-prices', async (req, res) => {
        gamePricesValue = Prices.normalize(req.body || {});
        await SettingModel.updateOne({ _id: 'prices' }, { value: gamePricesValue }, { upsert: true });
        audit(req, 'game_prices', null, Object.fromEntries(Object.entries(gamePricesValue).map(([k, v]) => [k, `${v.money}$/${v.crystals}💎${v.free ? '/1x ingyen' : ''}`])));
        res.json({ success: true, message: 'Az árak mentve.', prices: gamePricesValue });
    }, 'events');
    route('post', '/api/admin/skill-prices', async (req, res) => {
        skillPricesValue = normalizeSkillPrices(req.body || {});
        await SettingModel.updateOne({ _id: 'skills' }, { value: skillPricesValue }, { upsert: true });
        audit(req, 'skill_prices', null, skillPricesValue);
        res.json({ success: true, message: 'Az újraosztás ára mentve.', prices: skillPricesValue });
    }, 'events');

    // ---- e-mail hírlevél (v0.1.113): csak a feliratkozottaknak ----
    const NL = () => (c.newsletter ? c.newsletter() : null);
    const nlMsg = (b) => ({ subject: String((b && b.subject) || '').trim().slice(0, 120), body: String((b && b.body) || '').trim().slice(0, 5000) });
    route('get', '/api/admin/newsletter', async (req, res) => { const n = NL(); if (!n) return res.status(500).json({ success: false, message: 'Nem érhető el.' }); res.json({ success: true, ...(await n.stats()) }); }, 'announce');
    route('post', '/api/admin/newsletter/preview', async (req, res) => {
        const n = NL(), m = nlMsg(req.body); if (!n) return res.status(500).json({ success: false, message: 'Nem érhető el.' });
        res.json({ success: true, html: n.render({ username: req.admin }, m.subject || '(tárgy)', m.body || '(szöveg)').html });
    }, 'announce');
    route('post', '/api/admin/newsletter/test', async (req, res) => {
        const n = NL(), m = nlMsg(req.body); if (!n) return res.status(500).json({ success: false, message: 'Nem érhető el.' });
        if (!m.subject || !m.body) return res.status(400).json({ success: false, message: 'Írd meg a tárgyat és a szöveget.' });
        const me = await PlayerModel.findOne({ username: req.admin }, { username: 1, email: 1 }).lean();
        // v0.1.200: a tesztlevél mehet egy megadott címre is (ha a saját fiókodban nem valódi e-mail van)
        const to = String((req.body && req.body.to) || '').trim().toLowerCase();
        if (to && !/^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/.test(to)) return res.status(400).json({ success: false, message: 'Ez nem érvényes e-mail-cím.' });
        if (to) me.email = to;
        if (!me.email) return res.status(400).json({ success: false, message: 'Add meg, melyik címre menjen a tesztlevél.' });
        await n.sendOne(me, '[TESZT] ' + m.subject, m.body);
        res.json({ success: true, message: `Tesztlevél elküldve ide: ${me.email}` });
    }, 'announce');
    route('post', '/api/admin/newsletter/send', async (req, res) => {
        const n = NL(), m = nlMsg(req.body); if (!n) return res.status(500).json({ success: false, message: 'Nem érhető el.' });
        if (!m.subject || !m.body) return res.status(400).json({ success: false, message: 'Írd meg a tárgyat és a szöveget.' });
        const job = await n.sendAll(m.subject, m.body);
        audit(req, 'newsletter', null, { subject: m.subject, total: job.total });
        res.json({ success: true, message: `A küldés elindult: ${job.total} feliratkozott játékos.` });
    }, 'announce');

    // ---- karácsonyfák a térképen (v0.1.107) ----
    route('get', '/api/admin/trees', async (req, res) => {
        const W = require('./public/js/winter.js');
        let all = [];
        try { const TM = (mongoose.models && mongoose.models.SurvivalTree) || mongoose.model('SurvivalTree'); all = await TM.find({ place: { $in: W.TREE_TYPES } }).lean(); } catch (e) { all = []; }
        if (all.filter(t => t.place === 'district').length >= 20) all = all.filter(t => !(t.place === 'city' && /^budapest$/i.test(String(t.name || '').trim()))); // v0.1.121: a kerületi fák helyett
        res.json({ success: true, trees: all.filter(t => Number.isFinite(t.lat) && Number.isFinite(t.lng)).map(t => {
            const contrib = Object.entries(t.contributors || {}).sort((a, b) => b[1] - a[1]);
            return { id: t._id, name: t.name, place: t.place, lat: t.lat, lng: t.lng, hall: t.hall || null, square: !!t.square,
                points: num(t.points), hung: num(t.hung), ornaments: t.ornaments || {}, stage: W.stageOf(num(t.points), t.place), goal: (W.STAGES[t.place] || W.STAGES.village),
                people: contrib.length, top: contrib.slice(0, 5).map(([name, pts]) => ({ name, pts })) };
        }) });
    }, 'events');
    route('post', '/api/admin/trees/load', async (req, res) => {
        const b = req.body || {}, lat = Number(b.lat), lng = Number(b.lng);
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return res.status(400).json({ success: false, message: 'Adj meg egy koordinátát, pl. 47.4979, 19.0402' });
        if (!c.adminTreesLoad) return res.status(500).json({ success: false, message: 'Nem érhető el.' });
        const n = await c.adminTreesLoad(lat, lng);
        res.json({ success: true, message: `${n} fa van ezen a környéken (12 km).` });
    }, 'events');

    // ---- mentés most ----
    // térképadatok egy környéken (v0.1.105): ellenőrzés vagy újratöltés
    route('post', '/api/admin/area', async (req, res) => {
        const b = req.body || {}, lat = Number(b.lat), lng = Number(b.lng);
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return res.status(400).json({ success: false, message: 'Adj meg egy koordinátát, pl. 47.68, 19.28' });
        if (!c.adminAreaCells) return res.status(500).json({ success: false, message: 'Nem érhető el.' });
        const r = await c.adminAreaCells(lat, lng, b.km, !!b.refresh);
        if (b.refresh) audit(req, 'area_refresh', `${lat.toFixed(4)},${lng.toFixed(4)}`, { km: b.km });
        res.json({ success: true, ...r });
    }, 'server');
    // v0.1.125: TELJESÍTMÉNY-VIZSGÁLAT. 20 másodpercig figyeli, mivel tölti az idejét a szerver (CPU-profil),
    // és visszaadja a legtöbb időt vivő függvényeket. Így kiderül, mi okozza a szerver akadását.
    let profiling = false;
    route('post', '/api/admin/profile', async (req, res) => {
        if (profiling) return res.status(400).json({ success: false, message: 'Már fut egy vizsgálat.' });
        profiling = true;
        const inspector = require('inspector');
        const session = new inspector.Session();
        const post = (m, p) => new Promise((ok, bad) => session.post(m, p || {}, (e, r) => e ? bad(e) : ok(r)));
        try {
            session.connect();
            await post('Profiler.enable'); await post('Profiler.setSamplingInterval', { interval: 1000 }); await post('Profiler.start');
            const secs = Math.max(5, Math.min(60, Number(req.body && req.body.secs) || 20));
            await new Promise(r => setTimeout(r, secs * 1000));
            const { profile } = await post('Profiler.stop');
            const total = (profile.endTime - profile.startTime) / 1000; // ms
            const per = profile.samples && profile.samples.length ? total / profile.samples.length : 1;
            const agg = new Map(); let idle = 0, gc = 0;
            profile.nodes.forEach(n => {
                const f = n.callFrame, ms = (n.hitCount || 0) * per;
                if (!ms) return;
                if (f.functionName === '(idle)') { idle += ms; return; }
                if (f.functionName === '(garbage collector)') gc += ms;
                const key = `${f.functionName || '(névtelen)'} · ${(f.url || '').split(/[\\/]/).slice(-2).join('/') || 'node'}:${f.lineNumber + 1}`;
                agg.set(key, (agg.get(key) || 0) + ms);
            });
            const busy = Math.max(1, total - idle);
            const top = [...agg.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20).map(([k, ms]) => ({ fn: k, ms: Math.round(ms), pct: Math.round(ms / busy * 1000) / 10 }));
            audit(req, 'profile', null, { secs });
            res.json({ success: true, secs, busyPct: Math.round(busy / total * 1000) / 10, gcMs: Math.round(gc), top });
        } catch (e) {
            res.status(500).json({ success: false, message: 'Vizsgálati hiba: ' + e.message });
        } finally {
            try { session.disconnect(); } catch (e) { /* */ }
            profiling = false;
        }
    }, 'server');
    route('post', '/api/admin/backup', async (req, res) => {
        execFile(process.execPath, [path.join(__dirname, 'scripts', 'mentes.js')], { env: process.env, timeout: 120000 }, (err, stdout, stderr) => {
            audit(req, 'backup');
            if (err) return res.status(500).json({ success: false, message: 'Mentési hiba: ' + (stderr || err.message).slice(0, 300) });
            res.json({ success: true, message: stdout.trim().slice(0, 400) });
        });
    }, 'server');

    // ---- Excel ----
    route('get', '/api/admin/export.xlsx', async (req, res) => {
        const users = await allUsers();
        const rows = users.map(playerRow);
        const ov = await buildOverview();
        const events = await EventModel.find({}).sort({ t: -1 }).limit(20000).lean();
        const itemName = (k) => (ctx.itemDatabase[k] && ctx.itemDatabase[k].name) || k;
        const sheets = [
            { name: 'Játékosok', rows: [['Név', 'E-mail', 'Korai túlélő', 'Szint', 'XP', 'Pénz', 'Élet', 'Max élet', 'Étel %', 'Víz %', 'Fáradtság %', 'Halott', 'Online', 'Ölések', 'Halálok', 'Épületek', 'Barkácsolt', 'Megnyert harc', 'Km', 'Leghosszabb élet (óra)', 'Első lépések (6)', 'Napi sorozat', 'Utoljára', 'Regisztrált', 'Tiltva', 'Tiltás oka'],
                ...rows.map(r => [r.name, r.email, r.early ? 'igen' : '', r.level, r.xp, r.money, r.hp, r.maxHp, r.hunger, r.thirst, r.fatigue, r.dead ? 'igen' : '', r.online ? 'igen' : '', r.kills, r.deaths, r.looted, r.crafted, r.won, r.km, r.longestH, r.tutorial, r.dailyStreak, localTime(r.lastSeen), localTime(r.registered), r.banned ? localTime(r.bannedUntil) : '', r.banReason])] },
            { name: 'Napi', rows: [['Nap', 'Regisztráció', 'Aktív játékos'], ...ov.daily.map(d => [d.day, d.regs, d.active])] },
            { name: 'Napszak', rows: [['Óra', 'Átlag online', 'Max online'], ...ov.byHour.map(h => [h.hour, h.avg, h.max])] },
            { name: 'Ellenfelek', rows: [['Ellenfél', 'Legyőzve', 'Játékost ölt'], ...ov.enemies.map(e => [e.name, e.killed, e.killedPlayers])] },
            { name: 'Tárgyak', rows: [['Tárgy', 'Kulcs', 'Darab a játékosoknál'], ...ov.economy.topItems.map(i => [i.name, i.key, i.count])] },
            { name: 'Események', rows: [['Időpont', 'Típus', 'Játékos', 'Részletek'], ...events.map(e => [localTime(e.t), e.type, e.user || '', e.data ? JSON.stringify(e.data).replace(/[{}"]/g, '').slice(0, 300) : ''])] }
        ];
        const buf = XLSX.build(sheets);
        res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.set('Content-Disposition', `attachment; filename="survivalgo-${dayKey(Date.now())}.xlsx"`);
        res.send(buf);
        void itemName;
    }, 'export');

    // ---------------- játékos oldali socket események ----------------
    // v0.1.219: Rádiós (AI segítő) – az „Üzenet a stábnak” beszélgetésben válaszol először
    const aiHelper = AiHelper.setup({ SupportModel, SettingModel, PlayerModel, activePlayers, io, publicSupport, staffOnline: supportStaffOnline, logEvent, itemDatabase: c.itemDatabase || {} });
    route('get', '/api/admin/ai', async (req, res) => res.json({ success: true, ...(await aiHelper.status()) }), 'support');
    route('post', '/api/admin/ai', async (req, res) => { const st = await aiHelper.setOn(!!(req.body && req.body.on)); audit(req, 'ai_helper', '', { on: st.on }); res.json({ success: true, ...st }); }, 'support');
    function publicSupport(m) {
        if (m.from === 'ai') return { id: String(m._id), t: m.t, from: 'ai', staff: AiHelper.NAME, staffRole: null, staffRoleName: 'AI segítő', text: m.text, edited: m.edited || undefined };
        const r = Roles.info(m.staffRole);
        return { id: String(m._id), t: m.t, from: m.from, staff: m.from === 'staff' ? m.staff : null, staffRole: m.from === 'staff' ? (m.staffRole || '') : null, staffRoleName: r ? r.name : null, text: m.text, edited: m.edited || undefined };
    }
    function publicAnn(a) { return { id: String(a._id), title: a.title, body: a.body, createdAt: a.createdAt }; }
    return {
        route, renameUser, kick, audit: (admin, action, target, data) => logEvent('admin', admin, { action, target, ...(data || {}) }),
        onConnect(socket, username) {
            logEvent('login', username, null);
            const me = activePlayers[username];
            if (me) me.role = socket.data.role || '';
            // olvasatlan válasz a stábtól / a stábnak: olvasatlan üzenetek
            SupportModel.countDocuments({ user: username, from: 'staff', readByPlayer: { $ne: true } }).then(n => { if (n) socket.emit('support_unread', { count: n }); }).catch(() => { });
            if (Roles.can(socket.data.role, 'support')) SupportModel.countDocuments({ from: 'player', readByStaff: { $ne: true } }).then(n => { if (n) socket.emit('support_staff_unread', { count: n }); }).catch(() => { });
            socket.on('support_history', () => {
                SupportModel.find({ user: username }).sort({ t: 1 }).lean().then(async (msgs) => {
                    socket.emit('support_history', { messages: msgs.slice(-100).map(publicSupport), ai: aiHelper.isOn() });
                    await SupportModel.updateMany({ user: username, from: 'staff', readByPlayer: { $ne: true } }, { readByPlayer: true });
                }).catch(err => console.error('Hiba a csevegés betöltésekor:', err));
            });
            let lastSupportAt = 0;
            socket.on('support_send', (data) => {
                const text = data && typeof data.text === 'string' ? data.text.trim().slice(0, 500) : '';
                if (!text) return;
                if (Date.now() - lastSupportAt < 3000) return socket.emit('support_error', { message: 'Lassabban, pár másodperc múlva küldheted.' });
                lastSupportAt = Date.now();
                SupportModel.create({ t: Date.now(), at: new Date(), user: username, from: 'player', text, readByPlayer: true, readByStaff: false }).then(async m => {
                    socket.emit('support_msg', { message: publicSupport(m) });
                    // v0.1.219: először a Rádiós (AI) próbál válaszolni; ha nem veszi át, a stáb kap értesítést, mint eddig
                    const took = await aiHelper.onPlayerMessage(username, m, socket).catch(() => false);
                    if (!took) supportStaffOnline().forEach(a => { if (a.username !== username) io.to(a.socketId).emit('support_staff_new', { user: username, text: text.slice(0, 80) }); });
                }).catch(() => socket.emit('support_error', { message: 'Nem sikerült elküldeni, próbáld újra.' }));
            });
            const ev = publicEvent();
            if (ev) socket.emit('game_event', { event: ev });
            PlayerModel.findOne({ username }, { seenNotices: 1 }).lean().then(async (u) => {
                const seen = (u && u.seenNotices) || [];
                const list = (await AnnouncementModel.find({ active: true }).sort({ createdAt: 1 }).lean()).filter(a => !a.publishAt || a.publishAt <= Date.now());
                const unseen = list.filter(a => !seen.includes(String(a._id))).map(publicAnn);
                if (unseen.length) socket.emit('announcements', { list: unseen });
            }).catch(err => console.error('Hiba a bejelentések küldésekor:', err));

            socket.on('announcement_seen', (data) => {
                const id = data && typeof data.id === 'string' && /^[0-9a-f]{24}$/.test(data.id) ? data.id : null;
                if (!id) return;
                PlayerModel.updateOne({ username }, { $addToSet: { seenNotices: id } }).catch(() => { });
            });
            let lastReportAt = 0;
            socket.on('bug_report', (data) => {
                const text = data && typeof data.text === 'string' ? data.text.trim().slice(0, 1500) : '';
                if (text.length < 3) return socket.emit('bug_report_result', { success: false, message: 'Írj le pár szót a hibáról.' });
                if (Date.now() - lastReportAt < 60000) return socket.emit('bug_report_result', { success: false, message: 'Egy perc múlva küldhetsz újat.' });
                lastReportAt = Date.now();
                ReportModel.create({ t: Date.now(), at: new Date(), user: username, text, ua: String((data && data.ua) || '').slice(0, 200), status: 'open' })
                    .then(() => socket.emit('bug_report_result', { success: true, message: 'Köszönjük! A hibajelentés megérkezett.' }))
                    .catch(() => socket.emit('bug_report_result', { success: false, message: 'Nem sikerült elküldeni, próbáld később.' }));
            });
        }
    };
}

module.exports = {
    isStaffName, staffWith, refreshStaff, inAdminPanel,
    setup, logEvent, noteAccess, noteLeave, noteSpots, noteMoney, saveLife, linkBetween, reportMissing, noteCoMove, onPlayerSaved, skillPrices, gamePrices, courierSettings, snapshotBefore, banInfo, isAdminName, roleOf, xpMultiplier, lootMultiplier, publicEvent,
    models: { EventModel, MetricModel, SettingModel, AnnouncementModel, ReportModel, SupportModel, MissingModel },
    _setSettings: (s) => { settings = normalizeSettings(s); }
};
