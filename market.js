// market.js – BANK, KERESKEDŐ (csak felvásárol) és CSERE JÁTÉKOSOK KÖZÖTT (v0.1.53)
// A pénz belső egysége a régi "$": 1 egység = 100 Ft (public/js/money.js). Minden összeg egész egység.
'use strict';
const { ftx, breakdown } = require('./public/js/money.js');
const SurvivalStats = require('./public/js/stats.js');
const Crates = require('./public/js/crates.js'); // Zóna ládák (v0.1.59)
const mongoose = require('mongoose');

// ===================== ZSIBÁRUS (v0.1.144): bizományos kereskedés játékosok között, országos pult =====================
// A tárgy a kitételkor Kálmánhoz kerül; bármelyik Zsibárusnál (ahol kereskedő van) megvehető; a pénz az eladó bankszámlájára megy.
const Z = {
    DAYS: 3,                       // egy ajánlat ennyi napig él
    FEE: [0.05, 0.045, 0.04, 0.03], // jutalék a hírnév szerint
    SLOTS: [3, 5, 8, 12],          // egyszerre ennyi ajánlat
    LEVELS: [0, 5, 20, 50],        // ennyi eladás után lép szintet
    NAMES: ['Idegen', 'Ismerős', 'Megbízható', 'Törzsvendég'],
    CAP: 5,                        // ár legfeljebb a kereskedői érték ötszöröse
    LIST_MAX: 300                  // ennyi ajánlatot küld a pultról
};
const listingSchema = new mongoose.Schema({
    seller: { type: String, index: true }, item: mongoose.Schema.Types.Mixed, key: { type: String, index: true }, count: Number,
    price: Number, fee: Number, at: Number, until: { type: Number, index: true }, status: { type: String, default: 'open', index: true },
    buyer: String, soldAt: Number
}, { versionKey: false });
const ListingModel = mongoose.models.SurvivalListing || mongoose.model('SurvivalListing', listingSchema);
// a hét vásárnapja: hetente egy véletlen (de mindenkinek ugyanaz) nap, amikor fél a jutalék
function bpParts(t) {
    const f = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Budapest', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' });
    const o = {}; f.formatToParts(new Date(t)).forEach(x => { o[x.type] = x.value; });
    return { day: `${o.year}-${o.month}-${o.day}`, wd: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(o.weekday) };
}
function fairDayOfWeek(t) {
    const { day, wd } = bpParts(t);
    const monday = new Date(Date.parse(day + 'T12:00:00Z') - wd * 86400000).toISOString().slice(0, 10);
    let h = 2166136261; for (const c of 'zsibarus-' + monday) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
    return (h >>> 0) % 7; // 0 = hétfő
}
const isFairDay = (t) => bpParts(t).wd === fairDayOfWeek(t);

const M = {
    SAFE_MAX: 20,               // bankszéf: legfeljebb ennyi rekesz
    DOCTOR_MIN: 5,
    DETOX_MIN: 20,              // méregtelenítés: 2000 Ft + függőségi pontonként 150 Ft (v0.1.96)
    DETOX_PER_PT: 1.5,              // orvos: legalább 500 Ft (életpontonként 100 Ft, v0.1.58)
    WITHDRAW_FEE: 0.01,         // banki pénzfelvétel díja: 1%, legalább 100 Ft (v0.1.58)
    ATM_WITHDRAW_FEE: 0.02,     // v0.1.161: ATM-es pénzfelvétel díja: 2%, legalább 100 Ft (a bankban 1%)
    ATM_CRACK: { tools: ['crowbar', 'sledgehammer', 'demo_hammer'], boost: 'blowtorch', chance: 0.5, boostChance: 0.15, fatigue: 8, failFatigue: 10, failHp: 0.15,
        money: [20, 60], jackpot: 0.05, jackpotMoney: [150, 250], lockOkH: 24, lockFailH: 6, perDay: 3 }, // feltörés: 2 000–6 000 Ft, ritkán 15 000–25 000 Ft
    TRANSFER_FEE: 0.02,         // banki átutalás díja: 2%, legalább 100 Ft (v0.1.66)
    TRANSFER_MAX: 100000,       // egy átutalás legfeljebb 10 000 000 Ft
    SERVICE_RANGE: 45,          // ennyire kell megközelíteni a bankot / kereskedőt (m)
    TRADER_DAILY: 400,          // egy kereskedő ennyiért vásárol fel egy játékostól egy időablakban (40 000 Ft; a kincs nem számít bele, v0.1.58)
    TRADER_WINDOW_H: 6,         // v0.1.136: a kereskedő 6 óránként újra vásárol (az egy-kereskedős települések miatt)
    TRADER_DAY_MAX: 1200,       // v0.1.136: naponta összesen legfeljebb ennyit adhat el valaki, bárhány kereskedőnél (120 000 Ft)
    TRADE_RANGE: 50,            // csere: ennyire lehet a másik túlélő (m)
    INVITE_MS: 60 * 1000,       // a csereajánlat ennyi ideig él
    TRADE_IDLE_MS: 5 * 60 * 1000 // a nyitott csere ennyi tétlenség után bezárul
};

// ---------- tárgyak értéke (a kereskedő felvásárlási ára egy darabra, egységben; 1 = 100 Ft) ----------
// v0.1.58 gazdasági rendezés: a kincs (értéktárgy, trófea, artefaktum) a nagy pénz, a felszerelés kevesebbet ér,
// a megmunkált anyag az alapanyagai árának 1,2-szerese, a vadtetem a belőle nyert részek 80%-a.
const TYPE_BASE = {
    food: 3, drink: 2, medicine: 6, material: 2, tool: 10, valuable: 30, collectible: 15, curio: 15, artifact: 400,
    trophy: 40, carcass: 6, ammo: 1, mod: 30, attachment: 30, blueprint: 40, throwable: 6, book: 25
};
// egyedi árak (egységben): ezeknek nincs más hasznuk, csak eladni lehet őket
const FIXED = {
    copper_coins: 15, silver_coin: 40, gold_tooth: 50, war_medal: 50, silver_necklace: 60, fox_fur: 60, stethoscope: 30,
    gold_ring: 80, porcelain_vase: 90, church_cross: 100, jade_pendant: 100, pocket_watch: 120, ancient_coin: 120,
    pearl_strand: 150, rolex_watch: 250, diamond_gem: 300, gold_bar: 500,
    book_notes: 200, mag_hiking: 3, mag_guns: 3, mag_diy: 3, mag_outdoor: 3, mag_treasure: 3, mag_quiet: 3, // könyvek (v0.1.97)
    rabbit_foot: 20, fox_trophy: 60, hound_trophy: 80, boar_trophy: 120, deer_trophy: 150,
    storage_crate: 30, metal_locker: 60, gun_safe: 90, tarp_crate: 110, army_chest: 160, // v0.1.153: tárolók (legalább ennyi; ha a receptjük drágább, az számít)
    wood_log: 6, oak_log: 25, sawdust: 1, pine_resin: 6, hand_plane: 40, wood_chisel: 40, wood_clamp: 30, chainsaw: 150, // v0.1.153 (a barkácsolt fás tárgyak ára a receptjükből jön)
    pheasant_plume: 30, ghoul_skull: 140, beast_fang: 160, shade_mask: 200, bonecrusher_jaw: 220, alpha_pelt: 260, nest_eye: 300, tuner_crown: 400 // v0.1.152
};
const TREASURE = ['valuable', 'trophy', 'artifact']; // ezek nem számítanak a kereskedő napi keretébe
const GEAR = ['weapon', 'helmet', 'torso', 'legs', 'shoes', 'armor', 'backpack', 'gloves'];
const TIER_VALUE = [0, 6, 15, 30, 60, 100];
let RECIPES = null, SKIN = null;
function recipeList() { if (!RECIPES) { try { RECIPES = require('./public/js/recipes.js'); } catch (e) { RECIPES = []; } } return RECIPES; }
function skinTable() { if (!SKIN) { try { SKIN = require('./public/js/hunting.js').SKIN || {}; } catch (e) { SKIN = {}; } } return SKIN; }
const baseMemo = new Map();
// egy ép, friss darab alapértéke (kopás és romlás nélkül)
function baseValue(itemDb, key, seen) {
    if (baseMemo.has(key)) return baseMemo.get(key);
    const it = itemDb[key];
    if (!it) return 0;
    if (it.type === 'event' || it.ornament || it.eventLoot || key === 'spoiled_food' || it.noSell) return 0;
    if (it.attOf && it.atts && itemDb[it.attOf]) { // v0.1.155: fegyver a kiegészítőivel (a kiegészítő az állapota arányában)
        let v = baseValue(itemDb, it.attOf, seen);
        Object.values(it.atts).forEach(a => { v += Math.round(baseValue(itemDb, a.k, seen) * Math.max(0.1, (a.d || 10) / 10)); });
        v = Math.max(1, Math.round(v)); baseMemo.set(key, v); return v;
    }
    if (it.plus && it.plusOf && itemDb[it.plusOf]) { const pv = Math.max(1, Math.round(baseValue(itemDb, it.plusOf, seen) * (1 + 0.35 * it.plus))); baseMemo.set(key, pv); return pv; } // erősített tárgy (v0.1.152)
    if (it.baseKey && itemDb[it.baseKey]) { const bv = Math.max(1, Math.round(1.3 * baseValue(itemDb, it.baseKey, seen))); baseMemo.set(key, bv); return bv; } // kiadás (v0.1.133): az alaptárgynál kicsit többet ér
    seen = seen || new Set();
    if (seen.has(key)) return TYPE_BASE[it.type] || 2;
    seen.add(key);
    let v;
    if (it.sellValue !== undefined) v = it.sellValue; // a tárgy saját felvásárlási értéke (pl. hógömbök, v0.1.75)
    else if (FIXED[key] !== undefined) v = FIXED[key];
    else if (it.type === 'crate') v = Crates.CRATES[key] ? 0.4 * Crates.CRATES[key].price : 10; // a láda bontatlanul az ára 40%-át éri
    else if (it.type === 'carcass' && skinTable()[key]) {
        const sk = skinTable()[key];
        const parts = [[sk.meat[0], sk.meat[1]]].concat(sk.pelt ? [[sk.pelt, 1]] : [], sk.bones ? [['bones', sk.bones]] : [], Object.entries(sk.extra || {}));
        v = Math.max(1, Math.round(0.8 * parts.reduce((a, [k, n]) => a + baseValue(itemDb, k, seen) * n, 0)));
    } else {
        if (GEAR.includes(it.type)) v = TIER_VALUE[Math.max(1, Math.min(5, it.tier || 1))];
        else v = TYPE_BASE[it.type] !== undefined ? TYPE_BASE[it.type] : 2;
        if (it.type === 'food') v += Math.round(((it.effects && it.effects.hunger) || 0) / 15);
        if (it.type === 'drink') v += Math.round(((it.effects && it.effects.thirst) || 0) / 15);
        if (it.type === 'medicine') v += Math.round(((it.effects && it.effects.hp) || 0) / 10);
        const lw = it.loot ? Object.values(it.loot).reduce((a, b) => a + (Number(b) || 0), 0) : 0;
        if (it.loot && lw > 0 && !TREASURE.includes(it.type)) v *= lw >= 10 ? 0.7 : lw >= 4 ? 0.9 : lw >= 2 ? 1 : 1.4;
        if (it.crateOnly || it.frost) v *= 1.5; // csak ládából szerezhető: ritka
    }
    // megmunkált tárgy: legalább a legolcsóbb receptje alapanyagainak az ára + a munka (v0.1.153: nem csak az anyagokra,
    // hanem minden csak barkácsolással készülő tárgyra; +30% munka, szerszámonként +10%, műhelyben +15%). A talált lőszer, esemény- és kincstárgy kimarad.
    const craftOnly = !it.loot && !it.eventLoot && !it.crateOnly && !TREASURE.includes(it.type) && !['ammo', 'event', 'curio', 'crate', 'collectible', 'carcass'].includes(it.type) && it.sellValue === undefined;
    if (it.type === 'material' || craftOnly) {
        let best = Infinity;
        recipeList().forEach(r => {
            if ((r.result || r.key) !== key || /^(strip|scrap|renew)_/.test(r.key) || !r.req) return;
            const cost = Object.entries(r.req).reduce((a, [k, n]) => a + baseValue(itemDb, k, new Set(seen)) * n, 0) / (r.count || 1);
            const work = 1.3 + 0.1 * (r.tools || []).length + (r.station ? 0.15 : 0); // a munka is pénzt ér: +30%, szerszámonként +10%, műhelyben +15%
            if (cost > 0) best = Math.min(best, cost * work);
        });
        if (best < Infinity) v = Math.max(v, best);
    }
    v = Math.max(1, Math.round(v));
    baseMemo.set(key, v);
    return v;
}
function valueOf(itemDb, slot) {
    const it = itemDb[slot && slot.key];
    if (!it) return 0;
    if (it.kg) { // hal: kilóra (v0.1.45 súlyok)
        const kg = Number(slot.kg) > 0 ? Number(slot.kg) : Number(it.weight) || 0.5;
        return Math.max(1, Math.round(2 + kg * 5));
    }
    let v = baseValue(itemDb, slot.key);
    if (!v) return 0;
    // kopás: a használt darab kevesebbet ér
    const max = Number(it.durability);
    if (max && slot.dur !== undefined && slot.dur !== null) v *= Math.max(0.2, Math.min(1, Number(slot.dur) / max));
    // romlandó: a hervadó étel olcsóbb
    if (slot.exp && it.shelfH) {
        const left = (slot.exp - Date.now()) / (it.shelfH * 3600000);
        if (left < 0.33) v *= 0.5;
    }
    return Math.max(1, Math.round(v));
}
const isTreasure = (itemDb, key) => !!(itemDb[key] && (TREASURE.includes(itemDb[key].type) || itemDb[key].collect)); // v0.1.133: a gyűjthető hógömb sem számít a keretbe

// ---------- a kereskedő alapárui (v0.1.57): csak alapdolgok, fejenként napi korláttal; a vételár a felvásárlási ár háromszorosa ----------
const SHOP = [
    ...Object.keys(Crates.CRATES).filter(k => !Crates.CRATES[k].noShop).map(k => [k, Crates.CRATES[k].daily]), // Zóna ládák (v0.1.59; a Deres Láda nem kapható)
    ...Crates.BASIC_SHOP // alapdolgok (v0.1.74: a crates.js-ben, hogy a kliens is lássa)
];
const shopPrice = (itemDb, key) => Crates.CRATES[key] ? Crates.CRATES[key].price : Math.max(3, 3 * valueOf(itemDb, { key }));

function setup(ctx) {
    const { io, activePlayers, itemDatabase, withPlayer, sendPlayerState, getBuilding, SurvivalBuildings, canAddItem, pushItem, giveItem, cellBuildings, isStaff } = ctx;
    const haversine = SurvivalBuildings.haversine;
    const now = () => Date.now();
    const flow = (who, kind, amount) => { if (ctx.log && amount) ctx.log('money', who, { kind, amount }); }; // pénzmozgás a gazdasági monitorhoz (v0.1.63)
    const posAge = ctx.positionMaxAgeMs || 120000;
    const freshPos = (e) => e && e.lat !== null && e.lat !== undefined && (!e.positionAt || now() - e.positionAt <= posAge);
    const emitTo = (name, ev, data) => { const e = activePlayers[name]; if (e) io.to(e.socketId).emit(ev, data); };
    const dayKey = () => { const d = new Date(now() + 3600000); return d.toISOString().slice(0, 10); };
    const num = (v, d) => { const n = Number(v); return Number.isFinite(n) ? n : d; };

    // bank és kereskedő körül biztonságos zóna (a pvp.js kérdezi)
    function serviceZoneAt(pos) {
        if (!pos || pos.lat === null || pos.lat === undefined || !cellBuildings) return null;
        const r = SurvivalBuildings.SERVICE_ZONE_METERS;
        for (const cell of SurvivalBuildings.cellsAround(pos.lat, pos.lng, 1)) {
            for (const b of cellBuildings(cell) || []) {
                const bank = SurvivalBuildings.isBank(b.type), trader = !bank && SurvivalBuildings.traderAt(b);
                if (!bank && !trader) continue;
                if (SurvivalBuildings.distanceToBuilding(pos, b) <= r) return { name: `${bank ? 'Bank' : 'Kereskedő'}: ${b.name || b.type.split(' / ')[0]}`, lat: b.lat, lng: b.lng, r };
            }
        }
        return null;
    }

    async function nearService(username, buildingId, kind) {
        if (typeof buildingId !== 'string' || !SurvivalBuildings.parseBuildingId(buildingId)) return { error: 'Ismeretlen épület.' };
        let b; try { b = await getBuilding(buildingId); } catch (e) { return { error: 'Az épület most nem érhető el.' }; }
        const atm = SurvivalBuildings.isAtm(b.type);
        if (kind === 'money' && atm && SurvivalBuildings.atmBroken(b)) return { error: 'Ez az automata nem működik. Valaki már megrongálta…' };
        if (kind === 'atmBroken' && !(atm && SurvivalBuildings.atmBroken(b))) return { error: 'Ez az automata működik, nincs mit feltörni rajta.' };
        const ok = kind === 'money' ? (SurvivalBuildings.isBank(b.type) || atm) : kind === 'atmBroken' ? true : kind === 'bank' ? SurvivalBuildings.isBank(b.type) : kind === 'doctor' ? SurvivalBuildings.isHospital(b.type) : SurvivalBuildings.traderAt(b);
        if (!ok) return { error: kind === 'bank' || kind === 'money' ? 'Itt nincs bank.' : kind === 'doctor' ? 'Itt nincs orvos.' : 'Itt nincs kereskedő.' };
        const e = activePlayers[username];
        if (!freshPos(e)) return { error: 'Várd meg a friss GPS pozíciót!' };
        const d = SurvivalBuildings.distanceToBuilding(e, b);
        if (d > M.SERVICE_RANGE) return { error: `Menj közelebb! (${Math.round(d)} m)` };
        return { b };
    }

    // ---------- BANK ----------
    // bankszéf (v0.1.57): rekeszenként egy tárgy (vagy köteg), halál után is megmarad; egy új rekesz egyre drágább
    const safePrice = (p) => { const n = (p.safe && p.safe.slots) || 0; return n >= M.SAFE_MAX ? 0 : 50 + 25 * n; };
    const slotPub = (s, i) => { const it = itemDatabase[s.key] || {}; return { idx: i, key: s.key, count: s.count, kg: s.kg || 0, name: it.name || s.key, icon: it.icon || '' }; };
    function bankView(p, b) {
        const safe = p.safe || { slots: 0, items: [] };
        const atm = SurvivalBuildings.isAtm(b.type); // v0.1.161: az ATM-nél csak be- és kifizetés, utalás
        return { atm, fee: atm ? M.ATM_WITHDRAW_FEE : M.WITHDRAW_FEE, buildingId: b.id, name: atm ? 'Pénzautomata' : (b.name || 'Bank'), cash: Math.floor(p.money || 0), bank: Math.floor(p.bank || 0),
            safe: { slots: safe.slots || 0, items: (safe.items || []).map(slotPub), price: safePrice(p) }, inv: (p.inventory || []).map(slotPub) };
    }

    // ---------- KERESKEDŐ ----------
    // v0.1.133: a keret kereskedőnként külön számít, így aki több kereskedőhöz elsétál, többet adhat el
    // v0.1.136: kereskedőnként 6 órás ablak (by[bid] = { t: az ablak kezdete, s: eladott }), plusz napi összesített plafon
    const WIN = () => M.TRADER_WINDOW_H * 3600000;
    const winAt = (td, bid, now) => { const e = td && td.by && td.by[bid]; return e && typeof e === 'object' && now - num(e.t, 0) < WIN() ? { t: num(e.t, 0), s: num(e.s, 0) } : { t: now, s: 0 }; };
    const soldAt = (td, bid) => winAt(td, bid, Date.now()).s;
    const daySold = (p) => { const t = p.traderDay; return t && t.day === dayKey() ? num(t.sold, 0) : 0; };
    function traderLeft(p, bid) { const t = p.traderDay && p.traderDay.day === dayKey() ? p.traderDay : null; return Math.min(M.TRADER_DAILY - (t ? soldAt(t, bid) : 0), M.TRADER_DAY_MAX - daySold(p)); }
    const capMsg = (p, bid) => {
        if (M.TRADER_DAY_MAX - daySold(p) <= 0) return 'Mára elérted a napi 120 000 Ft-os eladási keretet. Holnap folytathatod!';
        const w = winAt(p.traderDay, bid, Date.now()), mins = Math.max(1, Math.ceil((w.t + WIN() - Date.now()) / 60000));
        return `Ez a kereskedő most nem vesz tőled többet. ${mins >= 60 ? `${Math.floor(mins / 60)} óra ${mins % 60} perc` : `${mins} perc`} múlva újra, vagy keress egy másik kereskedőt!`;
    };
    const tdNext = (td, day, bid, add, bought) => { const now = Date.now(), w = bid ? winAt(td, bid, now) : null;
        return { day, sold: num(td.sold, 0) + add, by: { ...(td.by || {}), ...(bid ? { [bid]: { t: w.t, s: w.s + add } } : {}) }, bought: bought || td.bought || {} }; };
    function traderView(p, b) {
        const items = [];
        (p.inventory || []).forEach((s, i) => {
            const price = valueOf(itemDatabase, s);
            const it = itemDatabase[s.key] || {};
            items.push({ idx: i, key: s.key, count: s.count, kg: s.kg || 0, dur: s.dur, exp: s.exp || 0, name: it.name || s.key, img: it.img || null, icon: it.icon || '', price, treasure: isTreasure(itemDatabase, s.key) });
        });
        const today = p.traderDay && p.traderDay.day === dayKey() ? (p.traderDay.bought || {}) : {};
        const shop = SHOP.filter(([k]) => itemDatabase[k] && (!Crates.CRATES[k] || Crates.onSale(k))).map(([key, lim]) => { // a téli láda csak a szezonban (v0.1.73)
            const it = itemDatabase[key];
            return { key, name: it.name, img: it.img || null, icon: it.icon || '', price: shopPrice(itemDatabase, key), left: Math.max(0, lim - (today[key] || 0)), limit: lim };
        });
        return { buildingId: b.id, name: b.name || b.type.split(' / ')[0], cash: Math.floor(p.money || 0), left: Math.max(0, traderLeft(p, b.id)), daily: M.TRADER_DAILY, dayLeft: Math.max(0, M.TRADER_DAY_MAX - daySold(p)), dayMax: M.TRADER_DAY_MAX,
            resetAt: (() => { const t = p.traderDay && p.traderDay.day === dayKey() ? p.traderDay : null; const w = winAt(t, b.id, Date.now()); return w.s > 0 ? w.t + WIN() : 0; })(), items, shop };
    }

    // ---------- CSERE ----------
    const invites = new Map();   // "kitől>kinek" -> lejárat
    const trades = new Map();    // id -> csere
    const tradeOf = new Map();   // játékos -> csere id
    let seq = 0;
    function canMeet(a, b) {
        const ea = activePlayers[a], eb = activePlayers[b];
        if (!eb) return { error: 'Ez a túlélő most nincs a Zónában.' };
        if (!freshPos(ea) || !freshPos(eb)) return { error: 'Várd meg a friss GPS pozíciót!' };
        const d = haversine(ea.lat, ea.lng, eb.lat, eb.lng);
        if (d > M.TRADE_RANGE) return { error: `Túl messze vagytok (${Math.round(d)} m). Cserélni legfeljebb ${M.TRADE_RANGE} m-ről lehet.` };
        if (ctx.inFight && (ctx.inFight(a) || ctx.inFight(b))) return { error: 'Harc közben nem lehet cserélni.' };
        return { ok: true };
    }
    function sideOf(t, name) { return t.a === name ? 'a' : t.b === name ? 'b' : null; }
    function itemLabel(s) {
        const it = itemDatabase[s.key] || {};
        return `${it.name || s.key}${s.kg ? ` (${String(Math.round(s.kg * 100) / 100).replace('.', ',')} kg)` : ''}${s.count > 1 ? ` ×${s.count}` : ''}`;
    }
    async function tradeState(t) {
        const pub = (side) => ({ name: t[side], money: t.offer[side].money, ready: t.ready[side], items: t.offer[side].items.map(o => {
            const it = itemDatabase[o.key] || {};
            return { idx: o.idx, key: o.key, count: o.count, kg: o.kg || 0, name: it.name || o.key, img: it.img || null, icon: it.icon || '' };
        }) });
        const a = pub('a'), b = pub('b');
        emitTo(t.a, 'trade_state', { id: t.id, me: a, other: b });
        emitTo(t.b, 'trade_state', { id: t.id, me: b, other: a });
    }
    function closeTrade(t, msg) {
        trades.delete(t.id); tradeOf.delete(t.a); tradeOf.delete(t.b);
        clearTimeout(t.timer); clearTimeout(t.drop);
        [t.a, t.b].forEach(n => emitTo(n, 'trade_closed', { message: msg || 'A csere lezárult.' }));
    }
    function touch(t) { clearTimeout(t.timer); t.timer = setTimeout(() => closeTrade(t, 'A csere tétlenség miatt bezárult.'), M.TRADE_IDLE_MS); }

    // egy játékos ajánlatának kivétele (pontosan az ajánlott slotokból); a kivett darabokat adja vissza
    function takeOffer(p, offer) {
        const out = [];
        const inv = p.inventory;
        for (const o of offer.items) {
            const s = inv[o.idx];
            if (!s || s.key !== o.key || s.count < o.count || (o.kg && s.kg !== o.kg)) return { error: 'A csere tárgyai közben megváltoztak. Nézd át újra!' };
        }
        if (Math.floor(p.money || 0) < offer.money) return { error: 'Nincs ennyi készpénz.' };
        offer.items.slice().sort((x, y) => y.idx - x.idx).forEach(o => {
            const s = inv[o.idx];
            const part = { key: s.key, count: o.count };
            if (s.dur !== undefined && s.dur !== null) part.dur = s.dur;
            if (s.exp) part.exp = s.exp;
            if (s.kg) part.kg = s.kg;
            out.push(part);
            s.count -= o.count;
            if (s.count <= 0) inv.splice(o.idx, 1);
        });
        p.money = Math.floor(p.money || 0) - offer.money;
        return { got: out, money: offer.money };
    }
    function insertSlot(p, s) {
        if (s.kg) { p.inventory.push({ ...s, count: 1 }); return; }
        pushItem(p, s.key, s.count, s.dur, s.exp ? { exp: s.exp } : undefined);
    }
    // mindent vagy semmit: ha nem fér el, visszaállít
    function giveAll(p, list) {
        const backup = p.inventory.map(s => ({ ...s }));
        for (const s of list) {
            const ok = canAddItem(p, s.key, s.count, s.kg);
            if (!ok.ok) { p.inventory = backup; return false; }
            insertSlot(p, s);
        }
        return true;
    }
    function refund(p, took) {
        p.money = Math.floor(p.money || 0) + took.money;
        took.got.forEach(s => insertSlot(p, s)); // visszakapja (a helye az előbb még megvolt)
    }

    async function execute(t) {
        t.busy = true;
        const A = t.a, B = t.b;
        const near = canMeet(A, B);
        if (near.error) { t.busy = false; t.ready.a = t.ready.b = false; await tradeState(t); return { error: near.error }; }
        // 1. A ajánlata kikerül A-tól
        let tookA = null;
        const ra = await withPlayer(A, (p) => {
            if (p.dead) return { save: false, error: 'Halott karakterrel nem lehet cserélni.' };
            const r = takeOffer(p, t.offer.a); if (r.error) return { save: false, error: r.error };
            tookA = r; return {};
        });
        if (!ra || ra.result.error) { t.busy = false; t.ready.a = t.ready.b = false; await tradeState(t); return { error: (ra && ra.result.error) || 'Hiba a cserénél.' }; }
        // 2. B: kiveszi a sajátját, megkapja A-ét (ha nem fér el: semmi nem történik nála)
        let tookB = null;
        const rb = await withPlayer(B, (p) => {
            if (p.dead) return { save: false, error: 'Halott karakterrel nem lehet cserélni.' };
            const r = takeOffer(p, t.offer.b); if (r.error) return { save: false, error: r.error };
            if (!giveAll(p, tookA.got)) { refund(p, r); return { save: false, error: `${B} hátizsákjában nincs elég hely (vagy túl nehéz lenne).` }; }
            p.money = Math.floor(p.money || 0) + tookA.money;
            tookB = r; return {};
        });
        if (!rb || rb.result.error) {
            await withPlayer(A, (p) => { refund(p, tookA); return {}; }).then(r => r && sendPlayerState(A, r.p));
            t.busy = false; t.ready.a = t.ready.b = false; await tradeState(t);
            return { error: (rb && rb.result.error) || 'Hiba a cserénél.' };
        }
        // 3. A megkapja B ajánlatát; ami már nem fér el, zsákban a lába elé kerül
        const lost = [];
        const ra2 = await withPlayer(A, (p) => {
            p.money = Math.floor(p.money || 0) + tookB.money;
            tookB.got.forEach(s => { if (canAddItem(p, s.key, s.count, s.kg).ok) insertSlot(p, s); else lost.push(s); });
            return {};
        });
        if (lost.length && ctx.dropBag) { const e = activePlayers[A]; if (e && e.lat !== null) await ctx.dropBag(A, 0, e, lost).catch(() => { }); }
        if (ra2) sendPlayerState(A, ra2.p);
        if (rb) sendPlayerState(B, rb.p);
        const sumA = [...tookA.got.map(itemLabel), tookA.money ? ftx(tookA.money) : ''].filter(Boolean).join(', ') || 'semmit';
        const sumB = [...tookB.got.map(itemLabel), tookB.money ? ftx(tookB.money) : ''].filter(Boolean).join(', ') || 'semmit';
        trades.delete(t.id); tradeOf.delete(A); tradeOf.delete(B); clearTimeout(t.timer);
        emitTo(A, 'trade_closed', { done: true, message: `Sikeres csere ${B} túlélővel. Kaptál: ${sumB}.${lost.length ? ' Ami nem fért el, zsákban a lábad előtt van.' : ''}` });
        emitTo(B, 'trade_closed', { done: true, message: `Sikeres csere ${A} túlélővel. Kaptál: ${sumA}.` });
        if (ctx.log) ctx.log('trade', A, { with: B, gave: sumA, got: sumB });
        return { ok: true };
    }


    // ===================== ZSIBÁRUS (v0.1.144) =====================
    const zLevel = (sold) => { let i = 0; Z.LEVELS.forEach((n, k) => { if (sold >= n) i = k; }); return i; };
    const zFee = (lv, t) => Z.FEE[lv] * (isFairDay(t) ? 0.5 : 1);
    const zSellable = (s) => {
        const it = itemDatabase[s.key];
        if (!it || it.type === 'quest' || String(s.key).slice(0, 3) === 'dr_') return 0; // küldetéstárgy és deres (prémium kinézet) nem
        return valueOf(itemDatabase, s);
    };
    const zPub = (l, me) => { const it = itemDatabase[l.key] || {}; return { id: String(l._id), key: l.key, count: l.count, price: l.price, seller: l.seller, mine: l.seller === me, until: l.until, at: l.at,
        name: it.name || l.key, dur: l.item && l.item.dur, maxDur: it.maxDur || 0, kg: (l.item && l.item.kg) || 0, status: l.status }; };
    async function zView(username, p, b, extra) {
        const now = Date.now();
        const [open, mine, sold] = await Promise.all([
            ListingModel.find({ status: 'open', until: { $gt: now } }).sort({ at: -1 }).limit(Z.LIST_MAX).lean(),
            ListingModel.find({ seller: username, status: 'open' }).sort({ at: -1 }).lean(),
            ListingModel.countDocuments({ seller: username, status: 'sold' })
        ]);
        const lv = zLevel(sold);
        const inv = (p.inventory || []).map((s, i) => { const it = itemDatabase[s.key] || {}; const v = zSellable(s); return { idx: i, key: s.key, count: s.count, kg: s.kg || 0, dur: s.dur, name: it.name || s.key, value: v, cap: v * Z.CAP }; });
        return { buildingId: b.id, open: open.filter(l => l.seller !== username).map(l => zPub(l, username)), mine: mine.map(l => ({ ...zPub(l, username), expired: l.until <= now })),
            inv, sold, level: lv, levelName: Z.NAMES[lv], next: Z.LEVELS[lv + 1] || null, slots: Z.SLOTS[lv], fee: zFee(lv, now), baseFee: Z.FEE[lv], fair: isFairDay(now),
            cash: Math.floor(p.money || 0), bank: Math.floor(p.bank || 0), bankOpened: !!p.bankOpened, days: Z.DAYS, cap: Z.CAP, ...(extra || {}) };
    }
    let fairAnnounced = '';
    function fairTick() {
        const t = Date.now(), { day } = bpParts(t), h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Budapest', hour: '2-digit', hour12: false }).format(t));
        if (!isFairDay(t) || fairAnnounced === day || h < 8) return;
        fairAnnounced = day;
        if (ctx.announceAs) ctx.announceAs('Zsibárus Kálmán', 'Ma vásárnap van! Egész nap fele annyi a jutalékom. Hozzátok, amit eladnátok, és nézzétek meg a pultot!');
    }
    if (!process.env.SG_NO_TIMERS) setInterval(fairTick, 5 * 60000);
    function attach(socket, username) {
        const res = (ev, r) => socket.emit(ev, r);
        const guard = (fn) => (d) => { Promise.resolve(fn(d || {})).catch(err => { console.error('market hiba:', err); }); };
        // v0.1.118: ha a kapcsolat csak rövid időre szakadt meg, a csere megvárja (1 perc), és újracsatlakozáskor folytatódik
        const back = trades.get(tradeOf.get(username));
        if (back && back.drop) {
            clearTimeout(back.drop); back.drop = null;
            const other = back.a === username ? back.b : back.a;
            setTimeout(() => { if (trades.get(back.id)) { tradeState(back); emitTo(other, 'trade_closed', { info: true, message: `${username} visszajött, folytathatjátok a cserét.` }); } }, 600);
        }

        // --- BANK ---
        socket.on('bank_open', guard(async (d) => {
            const n = await nearService(username, d.buildingId, 'money');
            if (n.error) return res('bank_view', { error: n.error });
            let opened = false;
            const r = await withPlayer(username, (p) => { if (!p.bankOpened) { p.bankOpened = true; opened = true; } return { save: opened, view: bankView(p, n.b) }; }); // v0.1.144: az első bankos látogatás megnyitja a számlát
            if (r) res('bank_view', opened ? { ...r.result.view, message: 'Megnyitottad a bankszámládat. Mostantól Zsibárus Kálmánnál is árulhatsz: az eladásaid pénze ide érkezik.' } : r.result.view);
        }));
        socket.on('bank_move', guard(async (d) => {
            const n = await nearService(username, d.buildingId, 'money');
            if (n.error) return res('bank_view', { error: n.error });
            const dir = d.dir === 'out' ? 'out' : 'in';
            const r = await withPlayer(username, (p) => {
                if (p.dead) return { save: false, error: 'Halott karakterrel ezt nem teheted.' };
                if (p.combat) return { save: false, error: 'Harc közben ezt nem teheted!' };
                const have = dir === 'in' ? Math.floor(p.money || 0) : Math.floor(p.bank || 0);
                const amt = d.all ? have : Math.floor(num(d.amount, 0));
                if (!(amt > 0)) return { save: false, error: 'Adj meg egy összeget!' };
                if (amt > have) return { save: false, error: dir === 'in' ? 'Nincs ennyi készpénzed.' : 'Nincs ennyi a számládon.' };
                let fee = 0;
                if (dir === 'in') { p.money = have - amt; p.bank = Math.floor(p.bank || 0) + amt; }
                else {
                    // pénzfelvétel díja: 1%, legalább 100 Ft; a számláról vonja le (ha nem fér bele, kevesebbet ad ki)
                    fee = Math.max(1, Math.ceil(amt * (SurvivalBuildings.isAtm(n.b.type) ? M.ATM_WITHDRAW_FEE : M.WITHDRAW_FEE)));
                    let out = amt; if (out + fee > have) out = have - fee;
                    if (out < 1) return { save: false, error: 'Ennyi a díjjal együtt már nincs a számládon.' };
                    p.bank = have - out - fee; p.money = Math.floor(p.money || 0) + out; flow(username, 'bank_fee', -fee);
                    if (SurvivalBuildings.isAtm(n.b.type) && ctx.log) ctx.log('atm', username, { dir: 'out', amount: out });
                    return { message: `Felvéve: ${ftx(out)} (díj: ${ftx(fee)}).`, view: bankView(p, n.b) };
                }
                return { message: `Befizetve: ${ftx(amt)}. A bankban halál után is megmarad.`, view: bankView(p, n.b) };
            });
            if (!r) return;
            if (r.result.error) return res('bank_view', { error: r.result.error });
            sendPlayerState(username, r.p);
            res('bank_view', { ...r.result.view, message: r.result.message });
        }));

        // --- SÉRÜLT PÉNZAUTOMATA FELTÖRÉSE (v0.1.161): feszítővas / bontókalapács kell, a forrasztólámpa segít.
        // Sikerül: pénz, az automata 24 órára kiürül (mindenkinek). Nem sikerül: megszólal a riasztó, megsérülsz, 6 óráig nem lehet újra.
        socket.on('atm_crack', guard(async (d) => {
            const n = await nearService(username, d.buildingId, 'atmBroken');
            if (n.error) return res('atm_crack_result', { error: n.error });
            const C = M.ATM_CRACK, now = Date.now();
            const lockedTill = ctx.currentLock ? await ctx.currentLock(n.b.id) : 0;
            if (lockedTill > now) return res('atm_crack_result', { error: `Ezt az automatát nemrég feltörték, üres. (kb. ${Math.max(1, Math.ceil((lockedTill - now) / 3600000))} óra)`, locks: { [n.b.id]: lockedTill } });
            const IK = globalThis.ItemKeys, base = (k) => (k && IK ? IK.base(k) : k);
            const has = (p, k) => (p.inventory || []).some(x => x && x.count > 0 && base(x.key) === k) || Object.values(p.equipment || {}).some(x => base(x) === k);
            let outcome = null;
            const r = await withPlayer(username, (p) => {
                if (p.dead) return { save: false, error: 'Halott karakterrel ezt nem teheted.' };
                if (p.combat) return { save: false, error: 'Harc közben ezt nem teheted!' };
                if ((p.fatigue || 0) >= 100) return { save: false, error: 'Teljesen kimerültél, ehhez pihenned kell.' };
                const tool = C.tools.find(k => has(p, k));
                if (!tool) return { save: false, error: `Ehhez feszítővas vagy bontókalapács kell (nálad vagy a kezedben).` };
                const day = new Date(now).toISOString().slice(0, 10);
                if (!p.atmDay || p.atmDay.d !== day) p.atmDay = { d: day, n: 0 };
                if (p.atmDay.n >= C.perDay) return { save: false, error: `Mára elég volt: naponta legfeljebb ${C.perDay} automatát törhetsz fel.` };
                p.atmDay.n += 1;
                const torch = has(p, C.boost);
                const ok = Math.random() < C.chance + (torch ? C.boostChance : 0);
                p.fatigue = Math.min(100, (p.fatigue || 0) + C.fatigue + (ok ? 0 : C.failFatigue));
                if (ok) {
                    const jack = Math.random() < C.jackpot, rg = jack ? C.jackpotMoney : C.money;
                    const amt = rg[0] + Math.floor(Math.random() * (rg[1] - rg[0] + 1));
                    p.money = Math.floor(p.money || 0) + amt; flow(username, 'atm_crack', amt);
                    outcome = { ok: true, amt, jack, tool, torch };
                    return { message: jack ? `Telitalálat! Az automata tele volt: ${ftx(amt)} a tiéd.` : `Sikerült feltörni az automatát: ${ftx(amt)} a tiéd.` };
                }
                const max = ctx.maxHp ? ctx.maxHp(p) : p.maxHp || 100, hurt = Math.max(1, Math.round(max * C.failHp));
                p.hp = Math.max(1, Math.floor((p.hp || 0) - hurt));
                outcome = { ok: false, hurt, tool, torch };
                return { message: `Megszólalt a riasztó! Menekülés közben megsérültél (−${hurt} életerő). Ez az automata most egy ideig őrzött.` };
            });
            if (!r) return;
            if (r.result.error) return res('atm_crack_result', { error: r.result.error });
            const until = now + (outcome.ok ? C.lockOkH : C.lockFailH) * 3600000;
            if (ctx.lockBuilding) await ctx.lockBuilding(n.b.id, username, now, until).catch(() => { });
            if (ctx.log) ctx.log('atm_crack', username, { ok: outcome.ok, amount: outcome.amt || 0, jackpot: !!outcome.jack, torch: !!outcome.torch });
            sendPlayerState(username, r.p);
            res('atm_crack_result', { ok: outcome.ok, message: r.result.message, locks: { [n.b.id]: until } });
        }));

        // --- ZÓNA LÁDA KINYITÁSA (v0.1.59) ---
        socket.on('crate_open', guard(async (d) => {
            let drop = null;
            const r = await withPlayer(username, (p) => {
                if (p.dead) return { save: false, error: 'Halott karakterrel ezt nem teheted.' };
                if (p.combat) return { save: false, error: 'Harc közben ezt nem teheted!' };
                let i = Number(d.index);
                if (!Number.isInteger(i) || !p.inventory[i] || !Crates.CRATES[p.inventory[i].key]) i = p.inventory.findIndex(s => s.key === d.key && Crates.CRATES[s.key]);
                const s = p.inventory[i];
                if (!s) return { save: false, error: 'Nincs ilyen ládád.' };
                const crate = s.key;
                s.count -= 1; if (s.count <= 0) p.inventory.splice(i, 1);
                const won = Crates.roll(crate, Math.random);
                if (!itemDatabase[won.key]) return { save: false, error: 'Hiba a láda tartalmában.' };
                let note = '';
                const where = giveItem ? giveItem(p, won.key, won.count, itemDatabase[crate].name, username) : (canAddItem(p, won.key, won.count).ok && (pushItem(p, won.key, won.count), 'bag'));
                if (where === 'rescue') note = ' Nem fért el, a vésztárolóba került (Készlet, 12 óráig).';
                else if (!where) { drop = { key: won.key, count: won.count }; note = ' Nem fért el, a lábad elé tetted (30 percig felveheted).'; }
                const name = itemDatabase[won.key].name, label = Crates.TIER_NAMES[won.tier];
                if (ctx.log) ctx.log('crate', username, { crate, item: won.key, tier: won.tier });
                return { message: `${label === 'Alap' ? '' : label.toUpperCase() + '! '}${name}${won.count > 1 ? ` ×${won.count}` : ''}.${note}`,
                    payload: { crate, won, strip: Crates.strip(crate, won, 44, 36, Math.random) } };
            });
            if (!r) return;
            if (r.result.error) return res('crate_result', { error: r.result.error });
            if (drop && ctx.dropBag) { const e = activePlayers[username]; if (e && e.lat !== null && e.lat !== undefined) await ctx.dropBag(username, 0, { lat: e.lat, lng: e.lng }, [drop], 'drop').catch(() => { }); }
            sendPlayerState(username, r.p);
            res('crate_result', { message: r.result.message, ...r.result.payload });
            if (r.result.payload.won.tier === 'legend' && ctx.announce) ctx.announce(`${username} egy ${itemDatabase[r.result.payload.crate].name}ból ezt húzta: ${itemDatabase[r.result.payload.won.key].name}!`);
        }));

        // --- BANKI ÁTUTALÁS (v0.1.66): a számládról bárki számlájára, 2% díjjal ---
        socket.on('bank_transfer', guard(async (d) => {
            const n = await nearService(username, d.buildingId, 'money');
            if (n.error) return res('bank_view', { error: n.error });
            const to = String(d.to || '').trim();
            const amt = Math.floor(num(d.amount, 0));
            if (!to) return res('bank_view', { error: 'Kinek utalsz? Írd be a nevét!' });
            if (to.toLowerCase() === username.toLowerCase()) return res('bank_view', { error: 'Magadnak nem utalhatsz.' });
            if (!(amt >= 1) || amt > M.TRANSFER_MAX) return res('bank_view', { error: `Az összeg 100 Ft és ${ftx(M.TRANSFER_MAX)} között lehet.` });
            const fee = Math.max(1, Math.ceil(amt * M.TRANSFER_FEE));
            // 1. levonjuk a küldő számlájáról
            const r = await withPlayer(username, (p) => {
                if (p.dead) return { save: false, error: 'Halott karakterrel ezt nem teheted.' };
                if (Math.floor(p.bank || 0) < amt + fee) return { save: false, error: `Nincs ennyi a számládon a díjjal együtt (${ftx(amt + fee)}).` };
                p.bank = Math.floor(p.bank || 0) - amt - fee;
                return {};
            });
            if (!r || r.result.error) return res('bank_view', { error: (r && r.result.error) || 'Hiba történt.' });
            // 2. jóváírjuk a címzettnek (ha nincs ilyen játékos, visszakapod)
            const t = await withPlayer(to, (p) => { p.bank = Math.floor(p.bank || 0) + amt; return {}; });
            if (!t) {
                const back = await withPlayer(username, (p) => { p.bank = Math.floor(p.bank || 0) + amt + fee; return { view: bankView(p, n.b) }; });
                return res('bank_view', { ...(back ? back.result.view : {}), error: `Nincs „${to}” nevű túlélő. A pénzt visszakaptad.` });
            }
            flow(username, 'transfer_fee', -fee);
            if (ctx.log) { ctx.log('transfer', username, { to, amount: amt, fee }); ctx.log('transfer_in', to, { from: username, amount: amt }); }
            if (activePlayers[to]) { sendPlayerState(to, t.p); emitTo(to, 'wallet_result', { message: `🏦 ${username} ${ftx(amt)}-ot utalt a bankszámládra.` }); }
            if (ctx.notify) ctx.notify(to, '🏦 Átutalás érkezett', `${username} ${ftx(amt)}-ot utalt a bankszámládra.`);
            const me = await withPlayer(username, (p) => ({ save: false, view: bankView(p, n.b) }));
            res('bank_view', { ...(me ? me.result.view : {}), message: `Átutaltál ${to} számlájára: ${ftx(amt)} (díj: ${ftx(fee)}).` });
        }));

        // --- BANKSZÉF (v0.1.57) ---
        const safeAct = (fn) => guard(async (d) => {
            const n = await nearService(username, d.buildingId, 'bank');
            if (n.error) return res('bank_view', { error: n.error });
            const r = await withPlayer(username, (p) => {
                if (p.dead) return { save: false, error: 'Halott karakterrel ezt nem teheted.' };
                if (p.combat) return { save: false, error: 'Harc közben ezt nem teheted!' };
                p.safe = p.safe || { slots: 0, items: [] }; p.safe.items = p.safe.items || [];
                const out = fn(p, d); if (out.error) return { save: false, error: out.error };
                return { message: out.message, view: bankView(p, n.b) };
            });
            if (!r) return;
            if (r.result.error) return res('bank_view', { error: r.result.error });
            sendPlayerState(username, r.p);
            res('bank_view', { ...r.result.view, message: r.result.message });
        });
        socket.on('safe_buy', safeAct((p) => {
            const cost = safePrice(p);
            if (!cost) return { error: 'Ennél nagyobb széfet nem bérelhetsz.' };
            if (Math.floor(p.money || 0) < cost) return { error: `Egy új rekesz ${ftx(cost)}, nincs nálad ennyi pénz.` };
            p.money = Math.floor(p.money || 0) - cost; p.safe.slots += 1; flow(username, 'safe_buy', -cost);
            return { message: `Új széfrekesz: ${p.safe.slots} rekeszed van. Fizettél: ${ftx(cost)}.` };
        }));
        socket.on('safe_put', safeAct((p, d) => {
            const i = Number(d.idx), s = p.inventory[i];
            if (!Number.isInteger(i) || !s || s.key !== d.key) return { error: 'Ez a tárgy már nincs nálad.' };
            if (p.safe.items.length >= p.safe.slots) return { error: p.safe.slots ? 'Tele a széfed. Bérelj még egy rekeszt!' : 'Még nincs széfrekeszed. Bérelj egyet!' };
            p.inventory.splice(i, 1); p.safe.items.push(s);
            return { message: `A széfbe tetted: ${(itemDatabase[s.key] || {}).name || s.key}.` };
        }));
        socket.on('safe_take', safeAct((p, d) => {
            const i = Number(d.idx), s = p.safe.items[i];
            if (!Number.isInteger(i) || !s || s.key !== d.key) return { error: 'Ez már nincs a széfben.' };
            const backup = p.inventory.map(x => ({ ...x }));
            if (!giveAll(p, [s])) { p.inventory = backup; return { error: 'Nem fér el a hátizsákodban.' }; }
            p.safe.items.splice(i, 1);
            return { message: `Kivetted a széfből: ${(itemDatabase[s.key] || {}).name || s.key}.` };
        }));

        // --- ORVOS a kórházban (v0.1.57): pénzért teljesen meggyógyít ---
        socket.on('doctor_heal', guard(async (d) => {
            const n = await nearService(username, d.buildingId, 'doctor');
            if (n.error) return res('wallet_result', { error: n.error });
            const r = await withPlayer(username, (p) => {
                if (p.dead) return { save: false, error: 'Rajtad már az orvos sem segít.' };
                if (p.combat) return { save: false, error: 'Harc közben ezt nem teheted!' };
                const max = ctx.maxHp ? ctx.maxHp(p) : p.maxHp || 100, miss = Math.max(0, Math.ceil(max - (p.hp || 0)));
                if (miss < 1) return { save: false, error: 'Az orvos szerint kutya bajod.' };
                const cost = ctx.teamPrice ? ctx.teamPrice(username, Math.max(M.DOCTOR_MIN, miss)) : Math.max(M.DOCTOR_MIN, miss); // csapatkedvezmény (v0.1.69)
                if (Math.floor(p.money || 0) < cost) return { save: false, error: `A kezelés ${ftx(cost)}, nincs nálad ennyi pénz.` };
                p.money = Math.floor(p.money || 0) - cost; p.hp = max; flow(username, 'doctor', -cost);
                return { message: `Az orvos rendbe tett: teljes életerő. Fizettél: ${ftx(cost)}.` };
            });
            if (!r) return;
            if (r.result.error) return res('wallet_result', { error: r.result.error });
            sendPlayerState(username, r.p);
            res('wallet_result', { message: r.result.message });
        }));

        // --- MÉREGTELENÍTÉS a kórházban (v0.1.96): pénzért megszünteti a függőséget ---
        socket.on('doctor_detox', guard(async (d) => {
            const n = await nearService(username, d.buildingId, 'doctor');
            if (n.error) return res('wallet_result', { error: n.error });
            const r = await withPlayer(username, (p) => {
                if (p.dead) return { save: false, error: 'Rajtad már az orvos sem segít.' };
                if (p.combat) return { save: false, error: 'Harc közben ezt nem teheted!' };
                const pts = SurvivalStats.addictionPts(p);
                if (pts < 10) return { save: false, error: 'Az orvos szerint nincs szükséged méregtelenítésre.' };
                const base = M.DETOX_MIN + Math.round(pts * M.DETOX_PER_PT);
                const cost = ctx.teamPrice ? ctx.teamPrice(username, base) : base;
                if (Math.floor(p.money || 0) < cost) return { save: false, error: `A méregtelenítés ${ftx(cost)}, nincs nálad ennyi pénz.` };
                p.money = Math.floor(p.money || 0) - cost; p.addiction = null; flow(username, 'doctor', -cost);
                return { message: `Az orvos kitisztított: a függőséged megszűnt. Fizettél: ${ftx(cost)}.` };
            });
            if (!r) return;
            if (r.result.error) return res('wallet_result', { error: r.result.error });
            sendPlayerState(username, r.p);
            res('wallet_result', { message: r.result.message });
        }));

        // --- PÉNZTÁRCA: bankjegy / érme a hátizsák és a tárca között (v0.1.53) ---
        // d: { dir: 'in' (a tárcába) | 'out' (a hátizsákba), v: címlet Ft-ban, all: true = mind }
        socket.on('wallet_move', guard(async (d) => {
            const r = await withPlayer(username, (p) => {
                if (p.dead) return { save: false, error: 'Halott karakterrel ezt nem teheted.' };
                const w = SurvivalStats.walletOf(p, itemDatabase);
                if (!w) return { save: false, error: 'Nincs nálad pénztárca.' };
                const inW = SurvivalStats.walletMoney(p, itemDatabase), loose = Math.floor(p.money || 0) - inW;
                const from = d.dir === 'out' ? inW : loose;
                let amt;
                if (d.all) amt = from;
                else {
                    const v = Number(d.v), part = breakdown(from).find(x => x[0] === v);
                    if (!part) return { save: false, error: 'Ez a címlet már nincs ott.' };
                    amt = v / 100;
                }
                if (!(amt > 0)) return { save: false, error: d.dir === 'out' ? 'Üres a pénztárca.' : 'Nincs pénz a hátizsákban.' };
                if (d.dir === 'out') {
                    p.walletMoney = inW - amt;
                    // a hátizsákba kerülő címleteknek hely kell
                    const st = SurvivalStats.computeStats(p, itemDatabase);
                    if (st.used > st.slots) { p.walletMoney = inW; return { save: false, error: 'Nincs elég hely a hátizsákban.' }; }
                } else p.walletMoney = inW + amt;
                return { save: true };
            });
            if (!r) return;
            if (r.result.error) return res('wallet_result', { error: r.result.error });
            sendPlayerState(username, r.p);
        }));

        // --- KERESKEDŐ (egyelőre csak felvásárol) ---
        socket.on('trader_open', guard(async (d) => {
            const n = await nearService(username, d.buildingId, 'trader');
            if (n.error) return res('trader_view', { error: n.error });
            const r = await withPlayer(username, (p) => ({ save: false, view: traderView(p, n.b) }));
            if (r) res('trader_view', r.result.view);
        }));
        socket.on('trader_sell', guard(async (d) => {
            const n = await nearService(username, d.buildingId, 'trader');
            if (n.error) return res('trader_view', { error: n.error });
            const r = await withPlayer(username, (p) => {
                if (p.dead) return { save: false, error: 'Halott karakterrel ezt nem teheted.' };
                if (p.combat) return { save: false, error: 'Harc közben ezt nem teheted!' };
                const i = Number(d.idx), s = p.inventory[i];
                if (!Number.isInteger(i) || !s || s.key !== d.key) return { save: false, error: 'Ez a tárgy már nincs nálad.' };
                const price = valueOf(itemDatabase, s);
                if (!price) return { save: false, error: 'Ezt a kereskedő nem veszi meg.' };
                const left = traderLeft(p, n.b.id), treasure = isTreasure(itemDatabase, s.key); // a kincs nem számít a keretbe (v0.1.58)
                let count = Math.max(1, Math.min(s.count, Math.floor(num(d.count, 1))));
                if (!treasure) count = Math.min(count, Math.floor(left / price));
                if (count < 1) return { save: false, error: left <= 0 ? capMsg(p, n.b.id) : `Most már csak ${ftx(left)} értékben vesz tőled.` };
                const total = price * count;
                const name = (itemDatabase[s.key] || {}).name || s.key;
                s.count -= count; if (s.count <= 0) p.inventory.splice(i, 1);
                p.money = Math.floor(p.money || 0) + total;
                const day = dayKey();
                const td = p.traderDay && p.traderDay.day === day ? p.traderDay : { day, sold: 0, bought: {} };
                p.traderDay = tdNext(td, day, n.b.id, treasure ? 0 : total);
                if (p.stats) p.stats.traded = (p.stats.traded || 0) + total;
                flow(username, 'trader_sell', total);
                return { message: `Eladtad: ${name}${count > 1 ? ` ×${count}` : ''}. Kaptál ${ftx(total)}.`, view: traderView(p, n.b) };
            });
            if (!r) return;
            if (r.result.error) return res('trader_view', { error: r.result.error });
            sendPlayerState(username, r.p);
            res('trader_view', { ...r.result.view, message: r.result.message });
        }));

        // több tárgy eladása egyszerre (v0.1.73, az új kereskedő ablak): list = [{ idx, key, count }]
        socket.on('trader_sell_many', guard(async (d) => {
            const n = await nearService(username, d.buildingId, 'trader');
            if (n.error) return res('trader_view', { error: n.error });
            const list = Array.isArray(d.list) ? d.list.slice(0, 120) : [];
            if (!list.length) return;
            const r = await withPlayer(username, (p) => {
                if (p.dead) return { save: false, error: 'Halott karakterrel ezt nem teheted.' };
                if (p.combat) return { save: false, error: 'Harc közben ezt nem teheted!' };
                const day = dayKey();
                const td = p.traderDay && p.traderDay.day === day ? p.traderDay : { day, sold: 0, bought: {} };
                const lim = Math.max(0, traderLeft(p, n.b.id)); let sold = 0, total = 0, pieces = 0, capped = false, gone = false; const sold0 = 0;
                const names = [];
                const seen = new Set();
                // csökkenő sorrendben, hogy a kivett helyek ne csússzanak el
                list.map(x => ({ idx: Math.floor(Number(x && x.idx)), key: String(x && x.key || ''), count: Math.floor(num(x && x.count, 1)) }))
                    .filter(x => Number.isInteger(x.idx) && !seen.has(x.idx) && seen.add(x.idx))
                    .sort((a, b) => b.idx - a.idx).forEach(x => {
                        const s = p.inventory[x.idx];
                        if (!s || s.key !== x.key) { gone = true; return; }
                        const price = valueOf(itemDatabase, s); if (!price) return;
                        const treasure = isTreasure(itemDatabase, s.key);
                        let count = Math.max(1, Math.min(s.count, x.count));
                        if (!treasure) { const can = Math.floor(Math.max(0, lim - sold) / price); if (can < count) { capped = true; count = can; } }
                        if (count < 1) return;
                        s.count -= count; if (s.count <= 0) p.inventory.splice(x.idx, 1);
                        total += price * count; pieces += count; if (!treasure) sold += price * count;
                        names.push(`${(itemDatabase[s.key] || {}).name || s.key}${count > 1 ? ` ×${count}` : ''}`);
                    });
                if (!pieces) return { save: false, error: capped ? capMsg(p, n.b.id) : gone ? 'Ezek a tárgyak már nincsenek nálad.' : 'Ezeket a kereskedő nem veszi meg.' };
                p.money = Math.floor(p.money || 0) + total;
                p.traderDay = tdNext(td, day, n.b.id, sold - sold0);
                if (p.stats) p.stats.traded = (p.stats.traded || 0) + total;
                flow(username, 'trader_sell', total);
                return { message: `Eladtad: ${names.slice(0, 4).join(', ')}${names.length > 4 ? ` és még ${names.length - 4} tétel` : ''}. Kaptál ${ftx(total)}.${capped ? (M.TRADER_DAY_MAX - daySold(p) - (sold - sold0) <= 0 ? ' Elérted a napi eladási keretet.' : ' Ennél a kereskedőnél most elfogyott a keret, a többit később vagy egy másik kereskedőnél adhatod el.') : ''}`, view: traderView(p, n.b) };
            });
            if (!r) return;
            if (r.result.error) return res('trader_view', { error: r.result.error });
            sendPlayerState(username, r.p);
            res('trader_view', { ...r.result.view, message: r.result.message, sold: true });
        }));

        socket.on('trader_buy', guard(async (d) => {
            const n = await nearService(username, d.buildingId, 'trader');
            if (n.error) return res('trader_view', { error: n.error });
            const row = SHOP.find(([k]) => k === d.key && (!Crates.CRATES[k] || Crates.onSale(k)));
            if (!row || !itemDatabase[row[0]]) return res('trader_view', { error: 'Ezt a kereskedő nem árulja.' });
            const r = await withPlayer(username, (p) => {
                if (p.dead) return { save: false, error: 'Halott karakterrel ezt nem teheted.' };
                if (p.combat) return { save: false, error: 'Harc közben ezt nem teheted!' };
                const day = dayKey();
                const td = p.traderDay && p.traderDay.day === day ? p.traderDay : { day, sold: 0, bought: {} };
                const bought = td.bought || {};
                const left = row[1] - (bought[row[0]] || 0);
                let count = Math.max(1, Math.min(left, Math.floor(num(d.count, 1))));
                if (left <= 0) return { save: false, error: 'Ebből mára elfogyott a készlete. Holnap gyere vissza!' };
                const price = shopPrice(itemDatabase, row[0]);
                count = Math.min(count, Math.floor(Math.floor(p.money || 0) / price));
                if (count < 1) return { save: false, error: `Nincs elég pénzed (${ftx(price)} / db).` };
                if (!canAddItem(p, row[0], count).ok) return { save: false, error: 'Nem fér el a hátizsákodban.' };
                pushItem(p, row[0], count);
                p.money = Math.floor(p.money || 0) - price * count;
                bought[row[0]] = (bought[row[0]] || 0) + count;
                p.traderDay = tdNext(td, day, null, 0, bought);
                flow(username, Crates.CRATES[row[0]] ? 'crate_buy' : 'trader_buy', -price * count);
                return { message: `Megvetted: ${itemDatabase[row[0]].name}${count > 1 ? ` ×${count}` : ''} (${ftx(price * count)}).`, view: traderView(p, n.b) };
            });
            if (!r) return;
            if (r.result.error) return res('trader_view', { error: r.result.error });
            sendPlayerState(username, r.p);
            res('trader_view', { ...r.result.view, message: r.result.message });
        }));


        // --- ZSIBÁRUS (v0.1.144) ---
        const zErr = (m) => res('zsib_view', { error: m });
        const zFresh = async (n, extra) => { const r = await withPlayer(username, (p) => ({ save: false })); if (r) res('zsib_view', await zView(username, r.p, n.b, extra)); };
        socket.on('zsib_open', guard(async (d) => {
            const n = await nearService(username, d.buildingId, 'trader'); if (n.error) return zErr(n.error);
            await zFresh(n, isFairDay(Date.now()) ? { message: 'Kálmán: „Ma vásárnap van, fele annyi a jutalékom!”' } : undefined);
        }));
        socket.on('zsib_list', guard(async (d) => {
            const n = await nearService(username, d.buildingId, 'trader'); if (n.error) return zErr(n.error);
            const now = Date.now();
            const [cnt, sold] = await Promise.all([ListingModel.countDocuments({ seller: username, status: 'open' }), ListingModel.countDocuments({ seller: username, status: 'sold' })]);
            const lv = zLevel(sold);
            if (cnt >= Z.SLOTS[lv]) return zErr(`Most legfeljebb ${Z.SLOTS[lv]} ajánlatod lehet egyszerre Kálmánnál. Várd meg, amíg elkel valami, vagy vegyél vissza egyet.`);
            let moved = null, price = 0;
            const r = await withPlayer(username, (p) => {
                if (p.dead) return { save: false, error: 'Halott karakterrel ezt nem teheted.' };
                if (p.combat) return { save: false, error: 'Harc közben ezt nem teheted!' };
                if (!p.bankOpened) return { save: false, error: 'Kálmán: „Hová küldjem a pénzed? Előbb nyiss bankszámlát: menj el egy bankba, és nyisd meg a bank ablakát.”' };
                const i = Number(d.idx), s = p.inventory[i];
                if (!Number.isInteger(i) || !s || s.key !== d.key) return { save: false, error: 'Ez a tárgy már nincs nálad.' };
                const count = Math.max(1, Math.min(s.count, Math.floor(num(d.count, 1))));
                const v = zSellable({ ...s, count: 1 });
                if (!v) return { save: false, error: 'Ezt Kálmán nem vállalja bizományba.' };
                price = Math.floor(num(d.price, 0));
                if (price < 1) return { save: false, error: 'Adj meg egy árat (legalább 100 Ft).' };
                if (price > v * count * Z.CAP) return { save: false, error: `Ennyiért senki nem venné meg. Legfeljebb ${ftx(v * count * Z.CAP)} lehet az ára.` };
                const part = { ...s, count }; s.count -= count; if (s.count <= 0) p.inventory.splice(i, 1);
                moved = part; return {};
            });
            if (!r || r.result.error) return zErr(r ? r.result.error : 'Hiba.');
            try {
                await ListingModel.create({ seller: username, item: moved, key: moved.key, count: moved.count, price, fee: Z.FEE[lv], at: now, until: now + Z.DAYS * 86400000, status: 'open' });
            } catch (e) {
                const back = await withPlayer(username, (p) => { insertSlot(p, moved); return {}; });
                if (back) sendPlayerState(username, back.p);
                return zErr('Most nem sikerült kitenni. Próbáld újra!');
            }
            if (ctx.log) ctx.log('zsib_list', username, { key: moved.key, count: moved.count, price });
            sendPlayerState(username, r.p);
            await zFresh(n, { message: `Kálmán kitette a pultra: ${(itemDatabase[moved.key] || {}).name || moved.key}${moved.count > 1 ? ` ×${moved.count}` : ''}, ${ftx(price)}. ${Z.DAYS} napig várja a vevőt.`, listed: true });
        }));
        socket.on('zsib_buy', guard(async (d) => {
            const n = await nearService(username, d.buildingId, 'trader'); if (n.error) return zErr(n.error);
            const now = Date.now();
            let l;
            try { l = await ListingModel.findOneAndUpdate({ _id: String(d.id || ''), status: 'open', until: { $gt: now }, seller: { $ne: username } }, { $set: { status: 'pending', buyer: username } }, { new: true }).lean(); } catch (e) { l = null; }
            if (!l) return zErr('Ezt már valaki megvette, vagy lejárt.');
            const reopen = () => ListingModel.updateOne({ _id: l._id, status: 'pending' }, { $set: { status: 'open' }, $unset: { buyer: 1 } }).catch(() => { });
            const fee = Math.ceil(l.price * zFee(zLevel(await ListingModel.countDocuments({ seller: l.seller, status: 'sold' })), now));
            const r = await withPlayer(username, (p) => {
                if (p.dead) return { save: false, error: 'Halott karakterrel ezt nem teheted.' };
                if (p.combat) return { save: false, error: 'Harc közben ezt nem teheted!' };
                const cash = Math.floor(p.money || 0), bank = Math.floor(p.bank || 0);
                if (cash + bank < l.price) return { save: false, error: `Nincs elég pénzed (kell: ${ftx(l.price)}, nálad és a bankban összesen: ${ftx(cash + bank)}).` };
                if (!canAddItem(p, l.item.key, l.item.count, l.item.kg).ok) return { save: false, error: 'Nem fér el a hátizsákodban (vagy túl nehéz lenne).' };
                const fromCash = Math.min(cash, l.price);
                p.money = cash - fromCash; p.bank = bank - (l.price - fromCash);
                insertSlot(p, l.item);
                return {};
            });
            if (!r || r.result.error) { await reopen(); return zErr(r ? r.result.error : 'Hiba.'); }
            await ListingModel.updateOne({ _id: l._id }, { $set: { status: 'sold', soldAt: now, fee } });
            const net = l.price - fee;
            await withPlayer(l.seller, (p) => { p.bank = Math.floor(p.bank || 0) + net; return {}; }).then(x => x && sendPlayerState(l.seller, x.p)).catch(() => { });
            const nm = (itemDatabase[l.key] || {}).name || l.key, what = `${nm}${l.count > 1 ? ` ×${l.count}` : ''}`;
            const msg = `Kálmán eladta: ${what}, ${ftx(l.price)}-ért ${username} vette meg. Jutalék után ${ftx(net)} került a bankszámládra.`;
            if (ctx.queueNotice) ctx.queueNotice(l.seller, msg);
            if (ctx.notify) ctx.notify(l.seller, 'Zsibárus: elkelt!', msg);
            flow(username, 'zsib_buy', -l.price); flow(l.seller, 'zsib_sell', net);
            if (ctx.log) ctx.log('zsib_sold', l.seller, { key: l.key, count: l.count, price: l.price, fee, buyer: username });
            sendPlayerState(username, r.p);
            await zFresh(n, { message: `Megvetted: ${what} (${ftx(l.price)}).` });
        }));
        socket.on('zsib_back', guard(async (d) => {
            const n = await nearService(username, d.buildingId, 'trader'); if (n.error) return zErr(n.error);
            let l;
            try { l = await ListingModel.findOneAndUpdate({ _id: String(d.id || ''), seller: username, status: 'open' }, { $set: { status: 'returning' } }, { new: true }).lean(); } catch (e) { l = null; }
            if (!l) return zErr('Ez az ajánlat már nincs a pulton.');
            const r = await withPlayer(username, (p) => {
                if (!canAddItem(p, l.item.key, l.item.count, l.item.kg).ok) return { save: false, error: 'Nem fér el a hátizsákodban. Csinálj helyet, és próbáld újra!' };
                insertSlot(p, l.item); return {};
            });
            if (!r || r.result.error) { await ListingModel.updateOne({ _id: l._id }, { $set: { status: 'open' } }); return zErr(r ? r.result.error : 'Hiba.'); }
            await ListingModel.updateOne({ _id: l._id }, { $set: { status: 'returned' } });
            sendPlayerState(username, r.p);
            await zFresh(n, { message: `Visszavetted: ${(itemDatabase[l.key] || {}).name || l.key}${l.count > 1 ? ` ×${l.count}` : ''}.` });
        }));
        // a vásárnapot belépéskor is jelezzük
        if (isFairDay(Date.now())) setTimeout(() => socket.emit('server_notice', { text: 'Ma vásárnap van Zsibárus Kálmánnál: egész nap fél jutalék! (a kereskedőknél)' }), 6000);
        // --- CSERE ---
        socket.on('trade_request', guard(async (d) => {
            const to = String(d.to || '');
            if (to === username) return;
            if (tradeOf.has(username)) return res('trade_closed', { message: 'Már van egy nyitott cseréd.' });
            if (tradeOf.has(to)) return res('trade_closed', { message: `${to} éppen mással cserél.` });
            const m = canMeet(username, to); if (m.error) return res('trade_closed', { message: m.error });
            invites.set(username + '>' + to, now() + M.INVITE_MS);
            emitTo(to, 'trade_invite', { from: username });
            res('trade_closed', { info: true, message: `Cserét ajánlottál ${to} túlélőnek. Várd meg, amíg elfogadja.` });
        }));
        socket.on('trade_accept', guard(async (d) => {
            const from = String(d.from || ''), k = from + '>' + username;
            if ((invites.get(k) || 0) < now()) { invites.delete(k); return res('trade_closed', { message: 'Ez az ajánlat már lejárt.' }); }
            invites.delete(k);
            if (tradeOf.has(username) || tradeOf.has(from)) return res('trade_closed', { message: 'Valamelyikőtöknek már van nyitott cseréje.' });
            const m = canMeet(username, from); if (m.error) return res('trade_closed', { message: m.error });
            const t = { id: 't' + (++seq), a: from, b: username, offer: { a: { items: [], money: 0 }, b: { items: [], money: 0 } }, ready: { a: false, b: false } };
            trades.set(t.id, t); tradeOf.set(from, t.id); tradeOf.set(username, t.id); touch(t);
            await tradeState(t);
        }));
        socket.on('trade_decline', guard(async (d) => {
            const from = String(d.from || ''); invites.delete(from + '>' + username);
            emitTo(from, 'trade_closed', { message: `${username} most nem akar cserélni.` });
        }));
        socket.on('trade_offer', guard(async (d) => {
            const t = trades.get(tradeOf.get(username)); if (!t || t.busy) return;
            const side = sideOf(t, username);
            const r = await withPlayer(username, (p) => {
                const items = [], seen = new Set();
                for (const o of Array.isArray(d.items) ? d.items.slice(0, 12) : []) {
                    const i = Number(o.idx), s = p.inventory[i];
                    if (!Number.isInteger(i) || !s || seen.has(i)) continue;
                    if (itemDatabase[s.key] && itemDatabase[s.key].bound) continue; // v0.1.153: emléktárgy nem cserélhető
                    seen.add(i);
                    const count = Math.max(1, Math.min(s.count, Math.floor(num(o.count, 1))));
                    items.push({ idx: i, key: s.key, count, kg: s.kg || 0 });
                }
                const money = Math.max(0, Math.min(Math.floor(p.money || 0), Math.floor(num(d.money, 0))));
                return { save: false, offer: { items, money } };
            });
            if (!r) return;
            t.offer[side] = r.result.offer;
            t.ready.a = t.ready.b = false; // bármi változik, mindkettőnek újra jóvá kell hagynia
            touch(t); await tradeState(t);
        }));
        socket.on('trade_ready', guard(async (d) => {
            const t = trades.get(tradeOf.get(username)); if (!t || t.busy) return;
            const side = sideOf(t, username);
            t.ready[side] = d.ready !== false;
            touch(t);
            if (t.ready.a && t.ready.b) {
                if (!t.offer.a.items.length && !t.offer.b.items.length && !t.offer.a.money && !t.offer.b.money) { t.ready.a = t.ready.b = false; return tradeState(t); }
                const r = await execute(t);
                if (r.error) [t.a, t.b].forEach(n => emitTo(n, 'trade_error', { message: r.error }));
            } else await tradeState(t);
        }));
        socket.on('trade_cancel', guard(async () => {
            const t = trades.get(tradeOf.get(username)); if (!t || t.busy) return;
            closeTrade(t, `${username} lemondta a cserét.`);
        }));
        socket.on('disconnect', () => {
            const t = trades.get(tradeOf.get(username));
            if (!t || t.busy) return;
            const e = activePlayers[username];
            if (e && e.socketId && e.socketId !== socket.id) return; // már új kapcsolattal van bent
            t.ready.a = t.ready.b = false;
            clearTimeout(t.drop);
            t.drop = setTimeout(() => closeTrade(t, `${username} kilépett, a csere elmaradt.`), 60000);
            const other = t.a === username ? t.b : t.a;
            emitTo(other, 'trade_closed', { info: true, message: `${username} kapcsolata megszakadt. Egy percig várunk rá, utána a csere elmarad.` });
            tradeState(t);
        });
    }

    return { attach, serviceZoneAt, valueOf: (s) => valueOf(itemDatabase, s), M, _trades: trades, isFairDay, ListingModel };
}

module.exports = { setup, valueOf, baseValue, isTreasure, M, SHOP, shopPrice, FIXED, Z, isFairDay, fairDayOfWeek };
