// services.js – PÉNZES SZOLGÁLTATÁSOK ÉS REJTEKHELYEK (v0.1.60)
// Edzőtermi bérlet, fegyverfinomítás és tárgyfelújítás a műhelyben, kocsma, motel, hírszerző, rádióhirdetés,
// biztosítás, heti lottó, rejtekhely. Pénz: belső egység (1 = 100 Ft), lásd public/js/money.js.
'use strict';
const crypto = require('crypto');
const { ftx } = require('./public/js/money.js');
const Market = require('./market');

const S = {
    RANGE: 45,                          // ennyire kell megközelíteni az épületet (m)
    GYM_PASS: 150, GYM_PASS_MS: 24 * 3600000, GYM_COOLDOWN_H: 2,      // edzőtermi bérlet: 15 000 Ft / nap, 2 óra pihenő a 4 helyett
    REFINE: [                           // fegyverfinomítás fokozatai (+5% sebzés fokonként)
        { price: 100, req: { metal_scrap: 3, machine_oil: 1 } },
        { price: 250, req: { metal_scrap: 6, machine_oil: 1, duct_tape: 1 } },
        { price: 500, req: { metal_scrap: 10, machine_oil: 2, steel_plate: 1 } }
    ],
    RENOVATE_MIN: 10,                   // felújítás: a tárgy értékének fele, legalább 1 000 Ft
    PUB_DRINK: 20, PUB_MS: 3600000, PUB_FATIGUE: 10,                   // kocsma: 2 000 Ft, 1 óráig fele annyit fáradsz, és most -10%
    MOTEL: 50, MOTEL_COOLDOWN_MS: 6 * 3600000,                         // motelszoba: 5 000 Ft, teljes pihenés, 6 óránként egyszer
    INTEL: 100, INTEL_MS: 24 * 3600000, INTEL_RADIUS: 2000,           // hírszerző: 10 000 Ft, 24 óráig él a tipp
    RADIO_AD: 50,                       // rádióhirdetés: 5 000 Ft
    INSURANCE: 120, INSURANCE_MS: 7 * 24 * 3600000,                    // biztosítás: 12 000 Ft / hét (v0.2: 20 000 volt; a legjobb fegyvert védi)
    LOTTO_TICKET: 10, LOTTO_MAX: 50, LOTTO_SHARE: 0.8,                 // lottó: 1 000 Ft / szelvény, hetente legfeljebb 50, a befizetés 80%-a a nyeremény (régi, v0.1.136-ig)
    // v0.1.136: számhúzásos lottó (4 a 20-ból) a LOTTO2_FROM héttől. 2 találat = a szelvény ára vissza, 3 = fix nyeremény,
    // 4 = főnyeremény (a befizetés 40%-a + az előző hetekből átgördült összeg; ha senki nem talál, továbbmegy)
    LOTTO2_FROM: '2026-12-07', LOTTO_PICK: 4, LOTTO_NUMS: 20, LOTTO_P2: 10, LOTTO_P3: 200, LOTTO_JP_SHARE: 0.4, LOTTO_SEED: 500,
    HIDEOUT_MAX: 3, HIDEOUT_SLOTS: 12, HIDEOUT_RANGE: 25,
    HOUSE_SLOTS: 50, HOUSE_RANGE: 30, HOUSE_MOVE_DAYS: 3, HOUSE_SHELTER_GAP: 1000, // v0.1.169: Rejtekház – 1 db, ágy + 50 helyes raktár; 3 naponta áthelyezhető              // rejtekhely: legfeljebb 3, egyenként 12 hely, 25 m-ről nyitható
    TRAP_MAX: 4, TRAP_USES: 5, TRAP_RANGE: 25,                         // csapdák (v0.1.61): legfeljebb 4 kint, 5 fogásig bírja
    TRAPS: { snare: { item: 'rabbit_snare', readyMs: 2 * 3600000, chance: 0.6 }, fish: { item: 'fish_trap', readyMs: 3 * 3600000, chance: 0.65, water: 40 } }
};
const PUB_TYPES = ['Kocsma / Pub / Söröző', 'Étterem / Kávézó / Fagyizó / Csárda'];
const MOTEL_TYPES = ['Motel / Kamionos pihenő', 'Szálloda / Hotel / Panzió'];
const INTEL_GROUPS = ['military', 'police', 'valuables', 'hazmat', 'hospital', 'museum'];

function makeModels() {
    const mongoose = require('mongoose');
    const Mixed = mongoose.Schema.Types.Mixed;
    const hide = new mongoose.Schema({ _id: String, owner: { type: String, index: true }, name: String, lat: Number, lng: Number, items: Mixed, t: Number, kind: String }); // v0.1.169: kind 'house' = rejtekház
    const trap = new mongoose.Schema({ _id: String, owner: { type: String, index: true }, kind: String, lat: Number, lng: Number, t: Number, uses: Number });
    const lotto = new mongoose.Schema({ _id: String, tickets: Mixed, drawn: Boolean, winner: String, pot: Number, t: Number, nums: [Number], h2: Number, h3: Number, h4: Number, winners: [String], carry: Boolean, res: Mixed });
    return {
        HideoutModel: mongoose.models.SurvivalHideout || mongoose.model('SurvivalHideout', hide),
        LottoModel: mongoose.models.SurvivalLotto || mongoose.model('SurvivalLotto', lotto),
        TrapModel: mongoose.models.SurvivalTrap || mongoose.model('SurvivalTrap', trap)
    };
}

// a lottóhét azonosítója: vasárnap 20:00-tól (budapesti idő) a következő vasárnap 20:00-ig
// v0.1.136: nyári időszámítással is pontos (márc. utolsó vasárnapja – okt. utolsó vasárnapja: UTC+2)
function budaOffH(t) {
    const y = new Date(t).getUTCFullYear();
    const lastSun = (m) => { const d = new Date(Date.UTC(y, m + 1, 0, 1)); d.setUTCDate(d.getUTCDate() - d.getUTCDay()); return d.getTime(); };
    return t >= lastSun(2) && t < lastSun(9) ? 2 : 1;
}
function lottoWeek(t) {
    const d = new Date(t + budaOffH(t) * 3600000 + 4 * 3600000); // budapesti idő, 4 órával eltolva: a vasárnap 20:00 legyen a hét határa
    const day = (d.getUTCDay() + 6) % 7;            // hétfő = 0
    const monday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day));
    return monday.toISOString().slice(0, 10);
}
function lottoDrawAt(week) { const base = Date.parse(week + 'T00:00:00Z') + 7 * 86400000 - 4 * 3600000; return base - budaOffH(base - 3600000) * 3600000; }
const isLottoWeek = (id) => /^\d{4}-\d{2}-\d{2}$/.test(String(id));
const isLotto2 = (week) => String(week) >= S.LOTTO2_FROM;
// egy szelvény: 4 különböző egész szám 1..20 között, növekvő sorrendben (rossz szelvény → null)
function lottoTicket(a) {
    if (!Array.isArray(a) || a.length !== S.LOTTO_PICK) return null;
    const n = a.map(x => Math.floor(Number(x)));
    if (n.some(x => !Number.isFinite(x) || x < 1 || x > S.LOTTO_NUMS) || new Set(n).size !== S.LOTTO_PICK) return null;
    return n.sort((x, y) => x - y);
}
function lottoQuick() { const a = []; while (a.length < S.LOTTO_PICK) { const x = 1 + crypto.randomInt(S.LOTTO_NUMS); if (!a.includes(x)) a.push(x); } return a.sort((x, y) => x - y); }
const lottoCount = (v, v2) => Array.isArray(v) ? v.length : (v2 ? 0 : (Number(v) || 0)); // régi hét: darabszám, új hét: szelvények listája

function setup(ctx) {
    const { io, activePlayers, itemDatabase, withPlayer, sendPlayerState, getBuilding, SurvivalBuildings, canAddItem, pushItem, cellBuildings } = ctx;
    const { HideoutModel, LottoModel, TrapModel } = ctx.models || makeModels();
    const now = () => Date.now();
    const num = (v, d) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
    const posAge = ctx.positionMaxAgeMs || 120000;
    const freshPos = (e) => e && e.lat !== null && e.lat !== undefined && (!e.positionAt || now() - e.positionAt <= posAge);
    const emitTo = (name, ev, data) => { const e = activePlayers[name]; if (e) io.to(e.socketId).emit(ev, data); };
    const name = (k) => (itemDatabase[k] ? itemDatabase[k].name : k);
    const money = (p) => Math.floor(p.money || 0);
    let payer = null; // az aktuális act() játékosa (a naplóhoz)
    // v0.1.69: a csapat Törzsvendég kártyája kedvezményt ad a helyi szolgáltatásokra (az üzenet végére kiírjuk, mennyit spórolt)
    const DISCOUNTED = ['gym_pass', 'refine', 'renovate', 'pub', 'motel'];
    const pay = (p, cost, kind) => {
        const who = p.__user || payer;
        const real = DISCOUNTED.includes(kind) && ctx.teamPrice ? ctx.teamPrice(who, cost) : cost;
        if (money(p) < real) return `Ehhez ${ftx(real)} kell, nincs nálad ennyi.`;
        p.money = money(p) - real;
        Object.defineProperty(p, '__saved', { value: { saved: cost - real, paid: real }, enumerable: false, configurable: true }); // nem mentődik
        if (ctx.log && kind) ctx.log('money', who, { kind, amount: -real }); return null;
    };

    async function atBuilding(username, buildingId, test, what) {
        if (typeof buildingId !== 'string' || !SurvivalBuildings.parseBuildingId(buildingId)) return { error: 'Ismeretlen épület.' };
        let b; try { b = await getBuilding(buildingId); } catch (e) { return { error: 'Az épület most nem érhető el.' }; }
        if (!test(b)) return { error: `Itt nincs ${what}.` };
        const e = activePlayers[username];
        if (!freshPos(e)) return { error: 'Várd meg a friss GPS pozíciót!' };
        const d = SurvivalBuildings.distanceToBuilding(e, b);
        if (d > S.RANGE) return { error: `Menj közelebb! (${Math.round(d)} m)` };
        return { b };
    }
    const isWorkshop = (b) => SurvivalBuildings.stationsAt(b).includes('workshop');
    const isGym = (b) => SurvivalBuildings.isGym(b.type);
    const isPub = (b) => PUB_TYPES.includes(b.type);
    const isMotel = (b) => MOTEL_TYPES.includes(b.type);
    const isBank = (b) => SurvivalBuildings.isBank(b.type);

    // ---------- halál: biztosítás ----------
    // A legértékesebb felvett tárgy megmarad (a halál pillanatában félreteszi, újrakezdéskor visszakapod)
    function insuranceOnDeath(p) {
        if (!(num(p.insuredUntil, 0) > now()) || p.insuredKeep) return null;
        let best = null, bestV = -1;
        // v0.2: elsősorban a legjobb fegyver (a legnagyobb sebzésű) marad meg; ha nincs fegyver, a legértékesebb felvett tárgy
        const weapons = ['weapon', 'secondary', 'melee'].filter(sl => p.equipment && p.equipment[sl] && itemDatabase[p.equipment[sl]]);
        Object.entries(p.equipment || {}).forEach(([slot, key]) => {
            if (!key || !itemDatabase[key]) return;
            if (weapons.length && !weapons.includes(slot)) return;
            const v = weapons.length ? (Number(itemDatabase[key].dmg) || 0) * 1e6 + Market.valueOf(itemDatabase, { key }) : Market.valueOf(itemDatabase, { key });
            if (v > bestV) { best = { slot, key, dur: p.equipmentDur && p.equipmentDur[slot] }; bestV = v; }
        });
        if (!best) return null;
        p.equipment[best.slot] = null;
        if (p.equipmentDur) delete p.equipmentDur[best.slot];
        p.insuredKeep = { key: best.key, dur: best.dur };
        return best.key;
    }

    // ---------- hírszerző: a tipp épületének átkutatásakor jár egy Zóna láda ----------
    function intelOnLoot(p, buildingId) {
        const it = p.intel;
        if (!it || it.buildingId !== buildingId || num(it.until, 0) < now()) return null;
        p.intel = null;
        return ['crate_survival', 'crate_survival', 'crate_tools', 'crate_gear', 'crate_weapon'][Math.floor(Math.random() * 5)];
    }

    // ---------- lottó ----------
    async function lottoJackpot() { const j = await LottoModel.findById('jackpot').lean().catch(() => null); return j ? Math.floor(j.pot || 0) : S.LOTTO_SEED; }
    async function lottoState(username) {
        const wk = lottoWeek(now());
        const doc = await LottoModel.findById(wk).lean().catch(() => null);
        const tickets = (doc && doc.tickets) || {};
        const total = Object.values(tickets).reduce((a, n) => a + lottoCount(n, isLotto2(wk)), 0);
        const last = await LottoModel.find({ drawn: true }).lean().catch(() => []);
        const prev = (last || []).filter(d => isLottoWeek(d._id)).sort((a, b) => (b.t || 0) - (a.t || 0))[0] || null;
        const mine = tickets[username];
        const st = { week: wk, drawAt: lottoDrawAt(wk), mine: lottoCount(mine, isLotto2(wk)), total, price: S.LOTTO_TICKET, max: S.LOTTO_MAX };
        if (isLotto2(wk)) {
            Object.assign(st, { v: 2, pick: S.LOTTO_PICK, nums: S.LOTTO_NUMS, p2: S.LOTTO_P2, p3: S.LOTTO_P3, tickets: Array.isArray(mine) ? mine : [],
                pot: (await lottoJackpot()) + Math.floor(total * S.LOTTO_TICKET * S.LOTTO_JP_SHARE) });
        } else st.pot = Math.floor(total * S.LOTTO_TICKET * S.LOTTO_SHARE);
        if (prev) st.last = prev.nums ? { nums: prev.nums, h2: prev.h2 || 0, h3: prev.h3 || 0, h4: prev.h4 || 0, jackpot: prev.pot || 0, winners: prev.winners || [], carry: !!prev.carry,
            mine: (prev.res && prev.res[username]) || null, played: (prev.played && prev.played[username]) || null } : { winner: prev.winner || null, pot: prev.pot || 0 };
        return st;
    }
    const lottoPay = async (user, amt) => withPlayer(user, (p) => { p.bank = Math.floor(p.bank || 0) + amt; return {}; }).then(r => { if (r && activePlayers[user]) sendPlayerState(user, r.p); }).catch(() => { });
    // v0.1.136: az átállás hetén a régi (darabszámos) szelvények árát visszaadjuk a bankszámlára, és törlődnek
    async function lottoRefundOld() {
        try {
            const docs = (await LottoModel.find({ drawn: { $ne: true } }).lean()).filter(d => isLottoWeek(d._id) && isLotto2(d._id));
            for (const doc of docs) for (const [u, v] of Object.entries(doc.tickets || {})) {
                if (Array.isArray(v) || !(Number(v) > 0)) continue;
                const amt = Math.floor(Number(v)) * S.LOTTO_TICKET;
                await LottoModel.updateOne({ _id: doc._id }, { $unset: { ['tickets.' + u]: 1 } });
                await lottoPay(u, amt);
                if (ctx.log) { ctx.log('money', u, { kind: 'lotto_refund', amount: amt }); ctx.log('lotto_refund', u, { n: Math.floor(Number(v)), amount: amt, week: doc._id }); }
                if (ctx.notify) ctx.notify(u, 'Új lottó', `Megújult a lottó, a ${Math.floor(Number(v))} szelvényed árát (${ftx(amt)}) visszakaptad a bankszámládra. Most már számokat tippelhetsz!`);
            }
        } catch (e) { console.error('Lottó visszatérítés hiba:', e.message); }
    }
    if (!process.env.SG_NO_TIMERS) setTimeout(lottoRefundOld, 15000);
    let drawing = false;
    async function lottoDraw() {
        if (drawing) return; drawing = true;
        try {
            const docs = (await LottoModel.find({ drawn: { $ne: true } }).lean()).filter(d => isLottoWeek(d._id)).sort((a, b) => (a._id < b._id ? -1 : 1));
            for (const doc of docs) {
                if (lottoDrawAt(doc._id) > now()) continue;
                const tickets = doc.tickets || {};
                const total = Object.values(tickets).reduce((a, n) => a + lottoCount(n, isLotto2(doc._id)), 0);
                if (isLotto2(doc._id)) { await lottoDraw2(doc, tickets, total); continue; }
                const pot = Math.floor(total * S.LOTTO_TICKET * S.LOTTO_SHARE);
                let winner = null;
                if (total > 0) {
                    let x = Math.floor(Math.random() * total);
                    for (const [n, c] of Object.entries(tickets)) { const k = lottoCount(c); if (x < k) { winner = n; break; } x -= k; }
                }
                await LottoModel.updateOne({ _id: doc._id }, { $set: { drawn: true, winner, pot, t: now() } });
                if (winner && pot > 0) {
                    // a nyeremény a bankszámlára megy (így biztonságban van)
                    await lottoPay(winner, pot);
                    if (ctx.notify) ctx.notify(winner, 'Megnyerted a heti lottót!', `${ftx(pot)} került a bankszámládra.`);
                    if (ctx.advert) ctx.advert('Zóna Lottó', `A heti lottó nyertese: ${winner}! Nyeremény: ${ftx(pot)}. Új hét, új szelvények!`, { toast: true }).catch(() => { });
                    if (ctx.log) ctx.log('lotto_win', winner, { pot, tickets: total });
                }
            }
        } catch (e) { console.error('Lottó húzás hiba:', e.message); } finally { drawing = false; }
    }
    // v0.1.136: számhúzás. A fix nyeremények (2 és 3 találat) mindig járnak, a főnyeremény a telitalálatosok között oszlik el.
    async function lottoDraw2(doc, tickets, total) {
        const nums = lottoQuick();
        const jackpot = (await lottoJackpot()) + Math.floor(total * S.LOTTO_TICKET * S.LOTTO_JP_SHARE);
        const res = {}, played = {}; let h2 = 0, h3 = 0, h4 = 0;
        for (const [u, list] of Object.entries(tickets)) {
            if (!Array.isArray(list)) continue;
            const r = { h2: 0, h3: 0, h4: 0, won: 0 };
            let best = 0; // v0.1.174: a legjobb szelvény találatai (a nem nyerőknek is megmutatjuk)
            for (const t of list) { const k = (t || []).filter(x => nums.includes(x)).length; best = Math.max(best, k); if (k === 2) r.h2++; else if (k === 3) r.h3++; else if (k >= 4) r.h4++; }
            played[u] = { n: list.length, best };
            h2 += r.h2; h3 += r.h3; h4 += r.h4;
            r.won = r.h2 * S.LOTTO_P2 + r.h3 * S.LOTTO_P3;
            if (r.h2 || r.h3 || r.h4) res[u] = r;
        }
        const per = h4 ? Math.floor(jackpot / h4) : 0;
        const winners = [];
        for (const [u, r] of Object.entries(res)) if (r.h4) { r.won += r.h4 * per; winners.push(u); }
        await LottoModel.updateOne({ _id: doc._id }, { $set: { drawn: true, nums, pot: jackpot, h2, h3, h4, winners, carry: !h4, res, played, t: now() } });
        await LottoModel.updateOne({ _id: 'jackpot' }, { $set: { pot: h4 ? 0 : jackpot, drawn: true, t: 0 } }, { upsert: true });
        if (ctx.log) ctx.log('lotto_draw', null, { week: doc._id, nums: nums.join(', '), tickets: total, players: Object.keys(tickets).length, h2, h3, h4, jackpot, winners: winners.length ? winners.join(', ') : 'nincs', carry: !h4 });
        for (const [u, r] of Object.entries(res)) {
            if (!r.won) continue;
            await lottoPay(u, r.won);
            if (ctx.notify) ctx.notify(u, r.h4 ? 'TELITALÁLAT a lottón!' : 'Nyertél a lottón!', `${r.h4 ? 'Főnyeremény! ' : ''}${ftx(r.won)} került a bankszámládra. Nyerőszámok: ${nums.join(', ')}.`);
            if (ctx.log) ctx.log('lotto_win', u, { pot: r.won, h2: r.h2, h3: r.h3, h4: r.h4 });
        }
        // v0.1.174: minden szelvényes játékos megtudja a játékban is, nyert-e (a következő belépéskor vagy azonnal)
        if (ctx.queueNotice) for (const [u, pl] of Object.entries(played)) {
            const r = res[u];
            ctx.queueNotice(u, r && r.won
                ? `Zóna Lottó: nyertél! ${ftx(r.won)} került a bankszámládra (${[r.h4 ? `${r.h4}× telitalálat` : '', r.h3 ? `${r.h3}× 3 találat` : '', r.h2 ? `${r.h2}× 2 találat` : ''].filter(Boolean).join(', ')}). Nyerőszámok: ${nums.join(', ')}.`
                : `Zóna Lottó: ezen a héten nem nyertél. Nyerőszámok: ${nums.join(', ')}. ${pl.n} szelvényed volt, a legjobb ${pl.best} találatos. Jövő héten újra próbálhatod!`);
        }
        if (ctx.advert && total > 0) ctx.advert('Zóna Lottó', `A heti nyerőszámok: ${nums.join(', ')}. ${h4 ? `TELITALÁLAT: ${winners.join(', ')} – ${ftx(jackpot)}!` : `Telitalálat nem volt, a főnyeremény (${ftx(jackpot)}) átmegy a jövő hétre!`} 3 találat: ${h3} db, 2 találat: ${h2} db.`, { toast: true }).catch(() => { });
    }
    if (!process.env.SG_NO_TIMERS) setInterval(lottoDraw, 10 * 60000);

    // ---------- rejtekhely ----------
    const isHouse = (h) => !!h && h.kind === 'house';
    const slotsOf = (h) => isHouse(h) ? S.HOUSE_SLOTS : S.HIDEOUT_SLOTS;
    const hidePub = (h) => ({ id: h._id, name: h.name, lat: h.lat, lng: h.lng, n: (h.items || []).length, slots: slotsOf(h), kind: h.kind || 'box',
        ...(isHouse(h) ? { moveAt: (h.t || 0) + S.HOUSE_MOVE_DAYS * 86400000 } : {}) });
    async function myHideouts(username) { return (await HideoutModel.find({ owner: username }).lean().catch(() => [])) || []; }
    async function hideView(username, id) {
        const h = await HideoutModel.findById(String(id || '')).lean();
        if (!h || h.owner !== username) return { error: 'Ez nem a te rejtekhelyed.' };
        const e = activePlayers[username];
        if (!freshPos(e)) return { error: 'Várd meg a friss GPS pozíciót!' };
        const d = SurvivalBuildings.haversine(e.lat, e.lng, h.lat, h.lng);
        if (d > (isHouse(h) ? S.HOUSE_RANGE : S.HIDEOUT_RANGE)) return { error: `Menj közelebb ${isHouse(h) ? 'a rejtekházhoz' : 'a rejtekhelyhez'}! (${Math.round(d)} m)` };
        return { h };
    }
    const slotPub = (s, i) => ({ idx: i, key: s.key, count: s.count, kg: s.kg || 0, dur: s.dur, name: name(s.key), icon: (itemDatabase[s.key] || {}).icon || '' });
    const hideLocks = new Map();
    const locked = (id, fn) => { const prev = hideLocks.get(id) || Promise.resolve(); const run = prev.catch(() => { }).then(fn); hideLocks.set(id, run.finally(() => { if (hideLocks.get(id) === run) hideLocks.delete(id); }).catch(() => { })); return run; };

    // ---------- csapdák (v0.1.61) ----------
    const trapPub = (t) => { const def = S.TRAPS[t.kind] || {}; return { id: t._id, kind: t.kind, lat: t.lat, lng: t.lng, ready: now() >= t.t + (def.readyMs || 0), readyAt: t.t + (def.readyMs || 0), uses: t.uses }; };
    async function myTraps(username) { return (await TrapModel.find({ owner: username }).lean().catch(() => [])) || []; }
    function trapCatch(kind) {
        if (kind === 'fish') {
            const H = require('./public/js/hunting.js');
            const key = Math.random() < 0.7 ? 'fish_crucian' : 'fish_carp';
            const kg = H.rollKg(key, Math.random, false);
            return { key, kg: key === 'fish_carp' ? Math.min(kg, 3) : kg };
        }
        return { key: Math.random() < 0.75 ? 'rabbit_carcass' : 'pheasant_carcass' };
    }

    function attach(socket, username) {
        const res = (r) => socket.emit('service_result', r);
        const guard = (fn) => (d) => { Promise.resolve(fn(d || {})).catch(err => { console.error('Szolgáltatás hiba:', err); res({ error: 'Hiba történt.' }); }); };
        const act = async (fn) => {
            const r = await withPlayer(username, (p) => {
                payer = username;
                if (p.dead) return { save: false, error: 'Halott karakterrel ezt nem teheted.' };
                if (p.combat) return { save: false, error: 'Harc közben ezt nem teheted!' };
                return fn(p);
            });
            if (!r) return;
            if (r.result.error) return res({ error: r.result.error });
            sendPlayerState(username, r.p);
            const sv = r.p && r.p.__saved;
            let msg = r.result.message;
            if (msg && sv && sv.saved > 0) { const note = `Fizettél: ${ftx(sv.paid)} (csapatkedvezmény: −${ftx(sv.saved)}).`; msg = /Fizettél: [^.]*\./.test(msg) ? msg.replace(/Fizettél: [^.]*\./, note) : `${msg} ${note}`; }
            res({ message: msg, ...(r.result.payload || {}) });
        };

        // EDZŐTERMI BÉRLET
        socket.on('gym_pass', guard(async (d) => {
            const at = await atBuilding(username, d.buildingId, isGym, 'edzőterem'); if (at.error) return res(at);
            await act((p) => {
                const e = pay(p, S.GYM_PASS, 'gym_pass'); if (e) return { save: false, error: e };
                p.gymPass = Math.max(num(p.gymPass, 0), now()) + S.GYM_PASS_MS;
                // ha most pihen az izom, a bérlettel rövidebb a hátralévő idő
                if (p.strength && num(p.strength.next, 0) > now()) p.strength.next = Math.min(p.strength.next, now() + S.GYM_COOLDOWN_H * 3600000);
                return { message: `💪 Edzőtermi bérlet 24 órára: két edzés között csak ${S.GYM_COOLDOWN_H} óra a pihenő. Fizettél: ${ftx(S.GYM_PASS)}.` };
            });
        }));

        // FEGYVERFINOMÍTÁS a műhelyben: a felvett fegyverre, fokonként +5% sebzés (legfeljebb 3)
        socket.on('weapon_refine', guard(async (d) => {
            const at = await atBuilding(username, d.buildingId, isWorkshop, 'műhely'); if (at.error) return res(at);
            const slot = ['weapon', 'secondary', 'melee'].includes(d.slot) ? d.slot : 'weapon';
            await act((p) => {
                const key = p.equipment && p.equipment[slot];
                if (!key || !itemDatabase[key] || itemDatabase[key].type !== 'weapon') return { save: false, error: 'Ezen a helyen nincs fegyver.' };
                p.refine = p.refine && typeof p.refine === 'object' ? p.refine : {};
                const cur = p.refine[slot] && p.refine[slot].key === key ? num(p.refine[slot].lvl, 0) : 0;
                if (cur >= S.REFINE.length) return { save: false, error: 'Ez a fegyver már a legjobban be van állítva (+15%).' };
                const step = S.REFINE[cur];
                const lack = Object.entries(step.req).filter(([k, n]) => p.inventory.reduce((a, s) => a + (s.key === k ? s.count : 0), 0) < n);
                if (lack.length) return { save: false, error: `A finomításhoz kell: ${Object.entries(step.req).map(([k, n]) => `${n}× ${name(k)}`).join(', ')}.` };
                const e = pay(p, step.price, 'refine'); if (e) return { save: false, error: e };
                Object.entries(step.req).forEach(([k, n]) => { ctx.removeItem(p, k, n); });
                p.refine[slot] = { key, lvl: cur + 1 };
                return { message: `🔧 A műhelyes beállította: ${name(key)} +${(cur + 1) * 5}% sebzés. Fizettél: ${ftx(step.price)}.` };
            });
        }));

        // TÁRGY FELÚJÍTÁSA a műhelyben: teljes tartósság, a tárgy értékének feléért
        socket.on('item_renovate', guard(async (d) => {
            const at = await atBuilding(username, d.buildingId, isWorkshop, 'műhely'); if (at.error) return res(at);
            await act((p) => {
                let key, cur, set;
                let rep = 0, setRep = () => { };
                if (d.source === 'eq') { key = p.equipment && p.equipment[d.slot]; cur = p.equipmentDur && p.equipmentDur[d.slot]; set = (v) => { p.equipmentDur[d.slot] = v; };
                    rep = (p.equipmentRep && Number(p.equipmentRep[d.slot])) || 0; setRep = (v) => { p.equipmentRep = p.equipmentRep || {}; p.equipmentRep[d.slot] = v; }; }
                else { const s = p.inventory[Number(d.index)]; if (!s) return { save: false, error: 'Ez a tárgy már nincs nálad.' }; key = s.key; cur = s.dur; set = (v) => { s.dur = v; }; rep = Number(s.rep) || 0; setRep = (v) => { s.rep = v; }; }
                const it = key && itemDatabase[key];
                if (!it || !it.durability) return { save: false, error: 'Ezt nem lehet felújítani.' };
                // v0.1.170: a felújítás is javításnak számít (elhasználódás: -8% a legnagyobb tartósságból, 8 után nem javítható)
                const wear = it.wear && it.type !== 'tool';
                if (wear && rep >= 8) return { save: false, error: `${it.name}: annyiszor javították már, hogy elhasználódott, többé nem javítható.` };
                const top = wear ? Math.max(1, Math.round(it.durability * (1 - 0.08 * (rep + 1)))) : it.durability;
                if (cur === undefined || cur === null || cur >= top) return { save: false, error: 'Ez a tárgy nem szorul felújításra.' };
                const cost = Math.max(S.RENOVATE_MIN, Math.round(Market.baseValue(itemDatabase, key) * 0.5));
                const e = pay(p, cost, 'renovate'); if (e) return { save: false, error: e };
                set(top); if (wear) setRep(rep + 1);
                return { message: `✨ Felújíttattad: ${it.name} (${top}/${it.durability}). Fizettél: ${ftx(cost)}.${wear ? ` ${rep + 1}. javítás.` : ''}` };
            });
        }));

        // KOCSMA: egy ital (1 óráig fele annyit fáradsz) és a hírszerző
        socket.on('pub_drink', guard(async (d) => {
            const at = await atBuilding(username, d.buildingId, isPub, 'kocsma'); if (at.error) return res(at);
            await act((p) => {
                // v0.1.188: a hatás (és a -10% fáradtság) óránként egyszer jár; eddig minden sörrel újra levonta a fáradtságot
                const left = num(p.pubUntil, 0) - now();
                if (left > 0) return { save: false, error: `🍺 Még hat az előző söröd: ${Math.max(1, Math.ceil(left / 60000))} perc múlva ihatsz újra.` };
                const e = pay(p, S.PUB_DRINK, 'pub'); if (e) return { save: false, error: e };
                p.pubUntil = now() + S.PUB_MS;
                p.fatigue = Math.max(0, num(p.fatigue, 0) - S.PUB_FATIGUE);
                return { message: `🍺 Leültél egy sörre, és kifújtad magad: +${S.PUB_FATIGUE}% energia, és egy óráig fele annyit fáradsz. Fizettél: ${ftx(S.PUB_DRINK)}.` };
            });
        }));
        socket.on('pub_intel', guard(async (d) => {
            const at = await atBuilding(username, d.buildingId, isPub, 'kocsma'); if (at.error) return res(at);
            const e0 = activePlayers[username];
            // a környék egy ritka épülete (katonai, rendőrségi, értékes...), ami nem ez
            const list = [];
            const ring = Math.ceil(S.INTEL_RADIUS / 600);
            SurvivalBuildings.cellsAround(e0.lat, e0.lng, ring).forEach(c => (cellBuildings(c) || []).forEach(b => {
                const info = SurvivalBuildings.typeInfo(b.type);
                if (!info || !(info.groups || []).some(g => INTEL_GROUPS.includes(g))) return;
                const dist = SurvivalBuildings.haversine(e0.lat, e0.lng, b.lat, b.lng);
                if (dist < 150 || dist > S.INTEL_RADIUS) return;
                list.push({ b, dist });
            }));
            if (!list.length) return res({ error: 'A csapos vállat von: errefelé most semmi érdekeset nem hallott.' });
            const pick = list[Math.floor(Math.random() * list.length)].b;
            await act((p) => {
                const e = pay(p, S.INTEL, 'intel'); if (e) return { save: false, error: e };
                p.intel = { buildingId: pick.id, name: pick.name || pick.type.split(' / ')[0], lat: pick.lat, lng: pick.lng, until: now() + S.INTEL_MS };
                return { message: `🕵️ A csapos súgja: „${p.intel.name}” épületben valaki elrejtett egy ládát. A térképen megjelöltem, 24 óráig érdemes megnézni. Fizettél: ${ftx(S.INTEL)}.`, payload: { intel: p.intel } };
            });
        }));

        // MOTEL: teljes pihenés (6 óránként egyszer)
        socket.on('motel_rest', guard(async (d) => {
            const at = await atBuilding(username, d.buildingId, isMotel, 'szálláshely'); if (at.error) return res(at);
            await act((p) => {
                const wait = num(p.motelAt, 0) + S.MOTEL_COOLDOWN_MS - now();
                if (wait > 0) return { save: false, error: `Még nem vagy álmos. ${Math.ceil(wait / 3600000)} óra múlva vehetsz ki újra szobát.` };
                const e = pay(p, S.MOTEL, 'motel'); if (e) return { save: false, error: e };
                p.fatigue = 0; p.motelAt = now();
                return { message: `🛏 Kialudtad magad egy rendes ágyban: teljesen kipihent vagy. Fizettél: ${ftx(S.MOTEL)}.` };
            });
        }));

        // RÁDIÓHIRDETÉS: kiemelt adás az országos csatornán
        socket.on('radio_ad', guard(async (d) => {
            const text = String(d.text || '').replace(/\s+/g, ' ').trim().slice(0, 200);
            if (text.length < 3) return res({ error: 'Írj egy rövid hirdetést!' });
            if (!ctx.advert) return res({ error: 'A rádió most nem érhető el.' });
            let ok = false;
            await act((p) => { const e = pay(p, S.RADIO_AD, 'radio_ad'); if (e) return { save: false, error: e }; ok = true; return { message: `📢 A hirdetésed elment az országos csatornán. Fizettél: ${ftx(S.RADIO_AD)}.` }; });
            if (ok) await ctx.advert(username, text);
        }));

        // BIZTOSÍTÁS a bankban: heti díj, halálkor a legértékesebb felvett tárgyad megmarad
        socket.on('insurance_buy', guard(async (d) => {
            const at = await atBuilding(username, d.buildingId, isBank, 'bank'); if (at.error) return res(at);
            await act((p) => {
                const e = pay(p, S.INSURANCE, 'insurance'); if (e) return { save: false, error: e };
                p.insuredUntil = Math.max(num(p.insuredUntil, 0), now()) + S.INSURANCE_MS;
                return { message: `🛡 Biztosítás ${new Date(p.insuredUntil).toLocaleDateString('hu-HU', { timeZone: 'Europe/Budapest', month: 'short', day: 'numeric' })}-ig: ha meghalsz, a legjobb fegyvered megmarad. Fizettél: ${ftx(S.INSURANCE)}.` };
            });
        }));

        // LOTTÓ a bankban
        socket.on('lotto_state', guard(async () => socket.emit('lotto_state', await lottoState(username))));
        // v0.1.174: a hátizsákban lévő szelvény megnézése: a számaid, húzás után a találatok
        socket.on('lotto_ticket_view', guard(async () => {
            const r = await withPlayer(username, (p) => ({ save: false, wk: p.lottoWk || null }));
            const wk = (r && r.result.wk) || lottoWeek(now());
            const doc = await LottoModel.findById(wk).lean().catch(() => null);
            const tickets = doc && doc.tickets && Array.isArray(doc.tickets[username]) ? doc.tickets[username] : [];
            const out = { week: wk, drawAt: lottoDrawAt(wk), tickets, drawn: !!(doc && doc.drawn), nums: (doc && doc.nums) || null, p2: S.LOTTO_P2, p3: S.LOTTO_P3,
                won: doc && doc.res && doc.res[username] ? doc.res[username].won : 0, jackpot: doc ? doc.pot || 0 : 0 };
            socket.emit('lotto_ticket', out);
        }));
        socket.on('lotto_buy', guard(async (d) => {
            const at = await atBuilding(username, d.buildingId, isBank, 'bank'); if (at.error) return res(at);
            const wk = lottoWeek(now());
            const st = await lottoState(username);
            if (st.mine >= S.LOTTO_MAX) return res({ error: `Egy héten legfeljebb ${S.LOTTO_MAX} szelvényt vehetsz.` });
            if (st.v === 2) {
                // v0.1.136: saját számok (d.picks: [[4 szám], ...]) vagy gépi tipp (d.quick: darab)
                let list = [];
                if (Array.isArray(d.picks)) { for (const t of d.picks.slice(0, S.LOTTO_MAX)) { const tk = lottoTicket(t); if (!tk) return res({ error: `Minden szelvényen ${S.LOTTO_PICK} különböző szám kell 1 és ${S.LOTTO_NUMS} között.` }); list.push(tk); } }
                else { const q = Math.max(1, Math.floor(num(d.quick, 1))); for (let k = 0; k < q && k < S.LOTTO_MAX; k++) list.push(lottoQuick()); }
                list = list.slice(0, S.LOTTO_MAX - st.mine);
                if (!list.length) return res({ error: 'Nincs megjelölt szelvény.' });
                const n = list.length; let paid = false;
                await act((p) => { const e = pay(p, n * S.LOTTO_TICKET, 'lotto'); if (e) return { save: false, error: e }; paid = true;
                    // v0.1.174: a szelvény a hátizsákba kerül (a régi heti szelvény helyére), ha elfér
                    if (p.lottoWk !== wk) { p.inventory = p.inventory.filter(s => s.key !== 'lotto_ticket'); p.lottoWk = wk; }
                    if (canAddItem(p, 'lotto_ticket', n).ok) pushItem(p, 'lotto_ticket', n);
                    return { message: `${n} lottószelvény feladva (${ftx(n * S.LOTTO_TICKET)})${n === 1 ? `: ${list[0].join(', ')}` : ''}. Húzás vasárnap 20:00-kor, a nyeremény a bankszámládra megy.` }; });
                if (paid) await LottoModel.updateOne({ _id: wk }, { $push: { ['tickets.' + username]: { $each: list } } }, { upsert: true });
                if (paid && ctx.log) ctx.log('lotto_buy', username, { n, quick: !Array.isArray(d.picks), picks: list.slice(0, 5).map(t => t.join('-')), amount: n * S.LOTTO_TICKET, week: wk });
                socket.emit('lotto_state', await lottoState(username));
                return;
            }
            const n = Math.max(1, Math.min(S.LOTTO_MAX - st.mine, Math.floor(num(d.count, 1))));
            let paid = false;
            await act((p) => { const e = pay(p, n * S.LOTTO_TICKET, 'lotto'); if (e) return { save: false, error: e }; paid = true; return { message: `🎟 ${n} lottószelvény (${ftx(n * S.LOTTO_TICKET)}). Húzás vasárnap 20:00-kor, a nyeremény a bankszámládra megy.` }; });
            if (paid) await LottoModel.updateOne({ _id: wk }, { $inc: { ['tickets.' + username]: n } }, { upsert: true });
            socket.emit('lotto_state', await lottoState(username));
        }));

        // CSAPDÁK: kihelyezed, pár óra múlva megnézed (csak te látod a térképen)
        const trapsSend = async () => socket.emit('traps', { list: (await myTraps(username)).map(trapPub) });
        socket.on('traps', guard(trapsSend));
        socket.on('trap_place', guard(async (d) => {
            const kind = d.key === 'fish_trap' ? 'fish' : d.key === 'rabbit_snare' ? 'snare' : null;
            if (!kind) return res({ error: 'Ez nem csapda.' });
            const e = activePlayers[username];
            if (!freshPos(e)) return res({ error: 'Várd meg a friss GPS pozíciót!' });
            const mine = await myTraps(username);
            if (mine.length >= S.TRAP_MAX) return res({ error: `Legfeljebb ${S.TRAP_MAX} csapdád lehet kint. Szedj fel egyet!` });
            if (mine.some(t => SurvivalBuildings.haversine(e.lat, e.lng, t.lat, t.lng) < 30)) return res({ error: 'Itt a közelben már van egy csapdád.' });
            if (kind === 'fish') {
                let w = null; try { w = ctx.nearestWater ? await ctx.nearestWater(e) : null; } catch (err) { w = null; }
                if (!w || w.dist > S.TRAPS.fish.water) return res({ error: `A varsát víz mellé kell tenni! ${w ? `(${Math.round(w.dist)} m)` : ''}` });
            }
            let ok = false;
            // v0.1.236: a felszedett, már használt csapda megtartja a hátralévő fogásait (nem lehet felszedéssel "újratölteni")
            let uses = S.TRAP_USES;
            await act((p) => {
                if (!ctx.removeItem(p, d.key, 1)) return { save: false, error: 'Nincs nálad ilyen csapda.' };
                const left = ctx.countItem ? ctx.countItem(p, d.key) : 0;
                const w = (p.trapWear && Array.isArray(p.trapWear[d.key])) ? p.trapWear[d.key].slice(0, left + 1).sort((a, b) => a - b) : [];
                if (w.length) { uses = w.shift(); p.trapWear = { ...(p.trapWear || {}), [d.key]: w }; p.markModified && p.markModified('trapWear'); }
                ok = true;
                return { message: `🪤 Kihelyezted: ${name(d.key)}${uses < S.TRAP_USES ? ` (még ${uses} fogásra jó)` : ''}. ${kind === 'fish' ? '3' : '2'} óra múlva nézd meg (a térképen csak te látod).` };
            });
            if (!ok) return;
            await TrapModel.create({ _id: 't' + crypto.randomBytes(5).toString('hex'), owner: username, kind, lat: e.lat, lng: e.lng, t: now(), uses });
            await trapsSend();
        }));
        const trapNear = async (id) => {
            const t = await TrapModel.findById(String(id || '')).lean();
            if (!t || t.owner !== username) return { error: 'Ez nem a te csapdád.' };
            const e = activePlayers[username];
            if (!freshPos(e)) return { error: 'Várd meg a friss GPS pozíciót!' };
            const dist = SurvivalBuildings.haversine(e.lat, e.lng, t.lat, t.lng);
            if (dist > S.TRAP_RANGE) return { error: `Menj közelebb a csapdához! (${Math.round(dist)} m)` };
            return { t };
        };
        socket.on('trap_check', guard(async (d) => locked(String(d.id), async () => {
            const v = await trapNear(d.id); if (v.error) return res(v);
            const t = v.t, def = S.TRAPS[t.kind];
            if (now() < t.t + def.readyMs) return res({ error: `Még üres. Nézz vissza kb. ${Math.ceil((t.t + def.readyMs - now()) / 60000)} perc múlva!` });
            const hit = Math.random() < def.chance;
            const uses = (t.uses || S.TRAP_USES) - 1;
            if (!hit) {
                if (uses <= 0) await TrapModel.deleteOne({ _id: t._id }); else await TrapModel.updateOne({ _id: t._id }, { $set: { t: now(), uses } });
                res({ message: `Üres volt. ${uses > 0 ? 'Újra felállítottad.' : 'A csapda elhasználódott.'}` });
                return trapsSend();
            }
            const c = trapCatch(t.kind);
            let got = false, dropped = false;
            await act((p) => {
                if (canAddItem(p, c.key, 1, c.kg).ok) {
                    if (c.kg) p.inventory.push(ctx.shelfMs && ctx.shelfMs(c.key) ? { key: c.key, count: 1, kg: c.kg, exp: now() + ctx.shelfMs(c.key) } : { key: c.key, count: 1, kg: c.kg });
                    else pushItem(p, c.key, 1);
                    got = true;
                } else dropped = true;
                return { message: `🪤 Fogás: ${name(c.key)}${c.kg ? ` (${String(Math.round(c.kg * 100) / 100).replace('.', ',')} kg)` : ''}!${dropped ? ' Nem fért el, a földön hagytad (30 percig felveheted).' : ''} ${uses > 0 ? 'Újra felállítottad.' : 'A csapda elhasználódott.'}` };
            });
            if (dropped && ctx.dropBag) { const e = activePlayers[username]; await ctx.dropBag(username, 0, { lat: e.lat, lng: e.lng }, [c.kg ? { key: c.key, count: 1, kg: c.kg } : { key: c.key, count: 1 }], 'hunt').catch(() => { }); }
            if (got || dropped) { if (uses <= 0) await TrapModel.deleteOne({ _id: t._id }); else await TrapModel.updateOne({ _id: t._id }, { $set: { t: now(), uses } }); }
            await trapsSend();
        })));
        socket.on('trap_pickup', guard(async (d) => locked(String(d.id), async () => {
            const v = await trapNear(d.id); if (v.error) return res(v);
            const key = S.TRAPS[v.t.kind].item;
            let ok = false;
            const usesLeft = Math.max(1, Math.min(S.TRAP_USES, Math.floor(Number(v.t.uses) || S.TRAP_USES)));
            await act((p) => {
                if (!canAddItem(p, key, 1).ok) return { save: false, error: 'Nem fér el a hátizsákodban.' };
                pushItem(p, key, 1); ok = true;
                if (usesLeft < S.TRAP_USES) { const w = (p.trapWear && Array.isArray(p.trapWear[key])) ? p.trapWear[key].slice() : []; w.push(usesLeft); p.trapWear = { ...(p.trapWear || {}), [key]: w.slice(-20) }; p.markModified && p.markModified('trapWear'); }
                return { message: `Felszedted: ${name(key)}${usesLeft < S.TRAP_USES ? ` (még ${usesLeft} fogásra jó)` : ''}.` };
            });
            if (ok) { await TrapModel.deleteOne({ _id: v.t._id }); await trapsSend(); }
        })));

        // REJTEKHELY: elásott láda bárhol, csak a gazdája látja és nyithatja
        socket.on('hideouts', guard(async () => socket.emit('hideouts', { list: (await myHideouts(username)).map(hidePub) })));
        socket.on('hideout_place', guard(async (d) => {
            const e = activePlayers[username];
            if (!freshPos(e)) return res({ error: 'Várd meg a friss GPS pozíciót!' });
            const mine = (await myHideouts(username)).filter(h => !isHouse(h));
            if (mine.length >= S.HIDEOUT_MAX) return res({ error: `Legfeljebb ${S.HIDEOUT_MAX} rejtekhelyed lehet. Ásd ki valamelyiket!` });
            if (mine.some(h => SurvivalBuildings.haversine(e.lat, e.lng, h.lat, h.lng) < 50)) return res({ error: 'Itt a közelben már van egy rejtekhelyed.' });
            let ok = false;
            await act((p) => {
                if (!ctx.removeItem(p, 'hideout_box', 1)) return { save: false, error: 'Ehhez egy Rejtekhely Láda kell (Barkács → Menedék).' };
                ok = true; return { message: '🕳 Elástad a ládát. A rejtekhelyet csak te látod a térképen, és csak te nyithatod ki.' };
            });
            if (!ok) return;
            const h = { _id: 'h' + crypto.randomBytes(5).toString('hex'), owner: username, name: String(d.name || '').trim().slice(0, 30) || `Rejtekhely ${mine.length + 1}`, lat: e.lat, lng: e.lng, items: [], t: now() };
            await HideoutModel.create(h);
            socket.emit('hideouts', { list: (await myHideouts(username)).map(hidePub) });
        }));
        // v0.1.169: REJTEKHÁZ – második, kisebb hely: ágy (pihenés, életpont) és 50 helyes raktár; főzni, építeni csak a menedékben
        socket.on('safehouse_place', guard(async (d) => {
            const e = activePlayers[username];
            if (!freshPos(e)) return res({ error: 'Várd meg a friss GPS pozíciót!' });
            const all = await myHideouts(username);
            if (all.some(isHouse)) return res({ error: 'Már van rejtekházad. Ha máshová vinnéd, előbb pakold össze (üresen, 3 naponta).' });
            if (all.some(h => SurvivalBuildings.haversine(e.lat, e.lng, h.lat, h.lng) < 50)) return res({ error: 'Itt a közelben már van egy rejtekhelyed.' });
            let ok = false;
            await act((p) => {
                if (p.shelter && typeof p.shelter.lat === 'number' && SurvivalBuildings.haversine(e.lat, e.lng, p.shelter.lat, p.shelter.lng) < S.HOUSE_SHELTER_GAP) return { save: false, error: `A rejtekház legalább ${S.HOUSE_SHELTER_GAP / 1000} km-re legyen a menedékedtől: ez a távoli helyekre való (nyaraló, munkahely, rokonok).` };
                if (!ctx.removeItem(p, 'safehouse_kit', 1)) return { save: false, error: 'Ehhez egy Rejtekház-csomag kell (Barkács → Menedék).' };
                p.safehouse = { lat: e.lat, lng: e.lng, t: now() };
                ok = true; return { message: 'Berendezted a rejtekházat: van egy ágyad és egy 50 helyes raktárad. Csak te látod a térképen.' };
            });
            if (!ok) return;
            const h = { _id: 'h' + crypto.randomBytes(5).toString('hex'), owner: username, kind: 'house', name: String(d.name || '').trim().slice(0, 30) || 'Rejtekház', lat: e.lat, lng: e.lng, items: [], t: now() };
            await HideoutModel.create(h);
            socket.emit('hideouts', { list: (await myHideouts(username)).map(hidePub) });
        }));
        const hideSend = async (id) => { const v = await hideView(username, id); socket.emit('hideout_view', v.error ? { error: v.error } : { ...hidePub(v.h), items: (v.h.items || []).map(slotPub), inv: [] }); };
        socket.on('hideout_open', guard(async (d) => hideSend(d.id)));
        socket.on('hideout_put', guard(async (d) => locked(String(d.id), async () => {
            const v = await hideView(username, d.id); if (v.error) return res(v);
            const items = (v.h.items || []).map(x => ({ ...x }));
            let moved = null, full = false;
            await act((p) => {
                const i = Number(d.idx), s = p.inventory[i];
                if (!Number.isInteger(i) || !s || s.key !== d.key) return { save: false, error: 'Ez a tárgy már nincs nálad.' };
                if (s.key === 'baby_rattle') return { save: false, error: 'Az emléktárgyat nem rejtheted el.' }; // v0.1.153
                // v0.1.193: választható darabszám, és a meglévő halomhoz kerül (nem foglal új helyet)
                const want = s.kg ? s.count : Math.max(1, Math.min(s.count || 1, Math.floor(Number(d.count)) || s.count || 1));
                const ex = ctx.isStackable(s.key) && !s.kg ? items.find(x => x.key === s.key && (x.exp || 0) === (s.exp || 0) && x.dur === s.dur) : null;
                if (!ex && items.length >= slotsOf(v.h)) { full = true; return { save: false, error: isHouse(v.h) ? 'Tele a rejtekház.' : 'Tele a rejtekhely.' }; }
                const part = { ...s, count: want };
                if (want >= (s.count || 1)) p.inventory.splice(i, 1); else s.count -= want;
                if (ex) ex.count += want; else items.push(part);
                moved = part;
                return { message: `Elrejtetted: ${name(s.key)}${want > 1 ? ` ×${want}` : ''}.` };
            });
            if (!moved) return;
            await HideoutModel.updateOne({ _id: v.h._id }, { $set: { items } });
            await hideSend(d.id);
        })));
        // v0.1.159: rendezés és felpakolás a rejtekhelyen is
        socket.on('hideout_sort', guard(async (d) => locked(String(d.id), async () => {
            const v = await hideView(username, d.id); if (v.error) return res(v);
            const mode = d && (ctx.sortModes || []).includes(d.mode) ? d.mode : 'type';
            await HideoutModel.updateOne({ _id: v.h._id }, { $set: { items: ctx.sortInventory((v.h.items || []).slice(), mode) } });
            await hideSend(d.id);
        })));
        socket.on('hideout_stack_all', guard(async (d) => locked(String(d.id), async () => {
            const v = await hideView(username, d.id); if (v.error) return res(v);
            const items = (v.h.items || []).map(x => ({ ...x })), have = new Set(items.map(x => x.key));
            let moved = 0, kinds = new Set(), full = false;
            await act((p) => {
                for (let i = p.inventory.length - 1; i >= 0; i--) {
                    const s = p.inventory[i];
                    if (!s || !have.has(s.key) || s.key === 'baby_rattle' || (itemDatabase[s.key] || {}).bound) continue;
                    const ex = ctx.isStackable(s.key) && !s.kg ? items.find(x => x.key === s.key && (x.exp || 0) === (s.exp || 0) && x.dur === s.dur) : null;
                    if (ex) ex.count += s.count;
                    else if (items.length < slotsOf(v.h)) items.push({ ...s });
                    else { full = true; continue; }
                    moved += s.count || 1; kinds.add(s.key); p.inventory.splice(i, 1);
                }
                if (!moved) return { save: false, error: full ? 'Tele a rejtekhely.' : 'Nincs nálad olyan tárgy, ami már a rejtekhelyen van.' };
                return { message: `Felpakolva: ${moved} db, ${kinds.size} féle tárgy a többi mellé.${full ? ' (Néhány nem fért el.)' : ''}` };
            });
            if (!moved) return;
            await HideoutModel.updateOne({ _id: v.h._id }, { $set: { items } });
            await hideSend(d.id);
        })));
        socket.on('hideout_take', guard(async (d) => locked(String(d.id), async () => {
            const v = await hideView(username, d.id); if (v.error) return res(v);
            const items = (v.h.items || []).slice(), i = Number(d.idx), s = items[i];
            if (!s || s.key !== d.key) return res({ error: 'Ez már nincs a rejtekhelyen.' });
            let ok = false;
            const want = s.kg ? s.count : Math.max(1, Math.min(s.count || 1, Math.floor(Number(d.count)) || s.count || 1)); // v0.1.193: választható darabszám
            await act((p) => {
                if (!canAddItem(p, s.key, want, s.kg).ok) return { save: false, error: 'Nem fér el a hátizsákodban.' };
                if (s.kg) p.inventory.push({ ...s }); else pushItem(p, s.key, want, s.dur, s.exp || s.rep ? { exp: s.exp, rep: s.rep } : undefined);
                ok = true; return { message: `Kivetted: ${name(s.key)}${want > 1 ? ` ×${want}` : ''}.` };
            });
            if (!ok) return;
            if (want >= (s.count || 1)) items.splice(i, 1); else items[i] = { ...s, count: s.count - want };
            await HideoutModel.updateOne({ _id: v.h._id }, { $set: { items } });
            await hideSend(d.id);
        })));
        socket.on('hideout_dig', guard(async (d) => locked(String(d.id), async () => {
            const v = await hideView(username, d.id); if (v.error) return res(v);
            if ((v.h.items || []).length) return res({ error: 'Előbb vedd ki belőle a holmit!' });
            if (isHouse(v.h)) { // v0.1.169: a rejtekház 3 naponta helyezhető át (a csomag visszajár)
                const at = (v.h.t || 0) + S.HOUSE_MOVE_DAYS * 86400000;
                if (at > now()) return res({ error: `A rejtekházat ${S.HOUSE_MOVE_DAYS} naponta lehet áthelyezni. Legközelebb: ${new Date(at).toLocaleString('hu-HU', { timeZone: 'Europe/Budapest', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })}.` });
                let ok = false;
                await act((p) => { if (!canAddItem(p, 'safehouse_kit', 1).ok) return { save: false, error: 'Nem fér el a csomag a hátizsákodban.' }; pushItem(p, 'safehouse_kit', 1); p.safehouse = null; ok = true; return { message: 'Összepakoltad a rejtekházat. A csomagot máshol újra felállíthatod.' }; });
                if (!ok) return;
                await HideoutModel.deleteOne({ _id: v.h._id });
                socket.emit('hideout_view', null);
                return socket.emit('hideouts', { list: (await myHideouts(username)).map(hidePub) });
            }
            await act((p) => { if (!canAddItem(p, 'hideout_box', 1).ok) return { save: false, error: 'Nem fér el a láda a hátizsákodban.' }; pushItem(p, 'hideout_box', 1); return { message: 'Kiástad a rejtekhely ládáját, máshol újra elásthatod.' }; });
            await HideoutModel.deleteOne({ _id: v.h._id });
            socket.emit('hideout_view', null);
            socket.emit('hideouts', { list: (await myHideouts(username)).map(hidePub) });
        })));
    }

    return { attach, insuranceOnDeath, intelOnLoot, lottoDraw, lottoRefundOld, lottoWeek, S, models: { HideoutModel, LottoModel, TrapModel } };
}

module.exports = { setup, makeModels, S, lottoWeek, lottoDrawAt, lottoTicket, budaOffH };
