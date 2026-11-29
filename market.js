// market.js – BANK, KERESKEDŐ (csak felvásárol) és CSERE JÁTÉKOSOK KÖZÖTT (v0.1.53)
// A pénz belső egysége a régi "$": 1 egység = 100 Ft (public/js/money.js). Minden összeg egész egység.
'use strict';
const { ftx, breakdown } = require('./public/js/money.js');
const SurvivalStats = require('./public/js/stats.js');

const M = {
    SERVICE_RANGE: 45,          // ennyire kell megközelíteni a bankot / kereskedőt (m)
    TRADER_DAILY: 600,          // a kereskedő naponta ennyiért vásárol fel egy játékostól (egység = 60 000 Ft)
    TRADE_RANGE: 50,            // csere: ennyire lehet a másik túlélő (m)
    INVITE_MS: 60 * 1000,       // a csereajánlat ennyi ideig él
    TRADE_IDLE_MS: 5 * 60 * 1000 // a nyitott csere ennyi tétlenség után bezárul
};

// ---------- tárgyak értéke (a kereskedő felvásárlási ára egy darabra, egységben) ----------
const TYPE_BASE = {
    food: 3, drink: 2, medicine: 6, material: 2, tool: 10, valuable: 30, collectible: 15, curio: 15, artifact: 150,
    trophy: 40, carcass: 6, ammo: 1, mod: 30, attachment: 30, blueprint: 40, throwable: 6
};
const GEAR = ['weapon', 'helmet', 'torso', 'legs', 'shoes', 'armor', 'backpack', 'gloves'];
const TIER_VALUE = [0, 8, 20, 45, 90, 160];
function valueOf(itemDb, slot) {
    const it = itemDb[slot && slot.key];
    if (!it) return 0;
    if (it.type === 'event' || it.ornament || it.eventLoot || slot.key === 'spoiled_food' || it.noSell) return 0;
    let v;
    if (it.kg) { // hal: kilóra (v0.1.45 súlyok)
        const kg = Number(slot.kg) > 0 ? Number(slot.kg) : Number(it.weight) || 0.5;
        return Math.max(1, Math.round(2 + kg * 5));
    }
    if (GEAR.includes(it.type)) v = TIER_VALUE[Math.max(1, Math.min(5, it.tier || 1))];
    else v = TYPE_BASE[it.type] !== undefined ? TYPE_BASE[it.type] : 2;
    if (it.type === 'food') v += Math.round(((it.effects && it.effects.hunger) || 0) / 15);
    if (it.type === 'drink') v += Math.round(((it.effects && it.effects.thirst) || 0) / 15);
    if (it.type === 'medicine') v += Math.round(((it.effects && it.effects.hp) || 0) / 10);
    // ritkaság: a ritkán található tárgy többet ér
    const lw = it.loot ? Object.values(it.loot).reduce((a, b) => a + (Number(b) || 0), 0) : 0;
    if (it.loot && lw > 0) v *= lw >= 10 ? 0.7 : lw >= 4 ? 0.9 : lw >= 2 ? 1 : 1.4;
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

function setup(ctx) {
    const { io, activePlayers, itemDatabase, withPlayer, sendPlayerState, getBuilding, SurvivalBuildings, canAddItem, pushItem, cellBuildings, isStaff } = ctx;
    const haversine = SurvivalBuildings.haversine;
    const now = () => Date.now();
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
        const ok = kind === 'bank' ? SurvivalBuildings.isBank(b.type) : SurvivalBuildings.traderAt(b);
        if (!ok) return { error: kind === 'bank' ? 'Itt nincs bank.' : 'Itt nincs kereskedő.' };
        const e = activePlayers[username];
        if (!freshPos(e)) return { error: 'Várd meg a friss GPS pozíciót!' };
        const d = SurvivalBuildings.distanceToBuilding(e, b);
        if (d > M.SERVICE_RANGE) return { error: `Menj közelebb! (${Math.round(d)} m)` };
        return { b };
    }

    // ---------- BANK ----------
    function bankView(p, b) { return { buildingId: b.id, name: b.name || 'Bank', cash: Math.floor(p.money || 0), bank: Math.floor(p.bank || 0) }; }

    // ---------- KERESKEDŐ ----------
    function traderLeft(p) { const t = p.traderDay; return M.TRADER_DAILY - (t && t.day === dayKey() ? num(t.sold, 0) : 0); }
    function traderView(p, b) {
        const items = [];
        (p.inventory || []).forEach((s, i) => {
            const price = valueOf(itemDatabase, s);
            const it = itemDatabase[s.key] || {};
            items.push({ idx: i, key: s.key, count: s.count, kg: s.kg || 0, dur: s.dur, exp: s.exp || 0, name: it.name || s.key, img: it.img || null, icon: it.icon || '', price });
        });
        return { buildingId: b.id, name: b.name || b.type.split(' / ')[0], cash: Math.floor(p.money || 0), left: Math.max(0, traderLeft(p)), daily: M.TRADER_DAILY, items };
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
        clearTimeout(t.timer);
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

    function attach(socket, username) {
        const res = (ev, r) => socket.emit(ev, r);
        const guard = (fn) => (d) => { Promise.resolve(fn(d || {})).catch(err => { console.error('market hiba:', err); }); };

        // --- BANK ---
        socket.on('bank_open', guard(async (d) => {
            const n = await nearService(username, d.buildingId, 'bank');
            if (n.error) return res('bank_view', { error: n.error });
            const r = await withPlayer(username, (p) => ({ save: false, view: bankView(p, n.b) }));
            if (r) res('bank_view', r.result.view);
        }));
        socket.on('bank_move', guard(async (d) => {
            const n = await nearService(username, d.buildingId, 'bank');
            if (n.error) return res('bank_view', { error: n.error });
            const dir = d.dir === 'out' ? 'out' : 'in';
            const r = await withPlayer(username, (p) => {
                if (p.dead) return { save: false, error: 'Halott karakterrel ezt nem teheted.' };
                if (p.combat) return { save: false, error: 'Harc közben ezt nem teheted!' };
                const have = dir === 'in' ? Math.floor(p.money || 0) : Math.floor(p.bank || 0);
                const amt = d.all ? have : Math.floor(num(d.amount, 0));
                if (!(amt > 0)) return { save: false, error: 'Adj meg egy összeget!' };
                if (amt > have) return { save: false, error: dir === 'in' ? 'Nincs ennyi készpénzed.' : 'Nincs ennyi a számládon.' };
                if (dir === 'in') { p.money = have - amt; p.bank = Math.floor(p.bank || 0) + amt; }
                else { p.bank = have - amt; p.money = Math.floor(p.money || 0) + amt; }
                return { message: dir === 'in' ? `Befizetve: ${ftx(amt)}. A bankban halál után is megmarad.` : `Felvéve: ${ftx(amt)}.`, view: bankView(p, n.b) };
            });
            if (!r) return;
            if (r.result.error) return res('bank_view', { error: r.result.error });
            sendPlayerState(username, r.p);
            res('bank_view', { ...r.result.view, message: r.result.message });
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
                const left = traderLeft(p);
                let count = Math.max(1, Math.min(s.count, Math.floor(num(d.count, 1))));
                count = Math.min(count, Math.floor(left / price));
                if (count < 1) return { save: false, error: left <= 0 ? 'A kereskedő mára nem vesz tőled többet. Holnap gyere vissza!' : `A kereskedőnek mára csak ${ftx(left)} kerete maradt rád.` };
                const total = price * count;
                const name = (itemDatabase[s.key] || {}).name || s.key;
                s.count -= count; if (s.count <= 0) p.inventory.splice(i, 1);
                p.money = Math.floor(p.money || 0) + total;
                const day = dayKey();
                p.traderDay = { day, sold: (p.traderDay && p.traderDay.day === day ? num(p.traderDay.sold, 0) : 0) + total };
                if (p.stats) p.stats.traded = (p.stats.traded || 0) + total;
                return { message: `Eladtad: ${name}${count > 1 ? ` ×${count}` : ''}. Kaptál ${ftx(total)}.`, view: traderView(p, n.b) };
            });
            if (!r) return;
            if (r.result.error) return res('trader_view', { error: r.result.error });
            sendPlayerState(username, r.p);
            res('trader_view', { ...r.result.view, message: r.result.message });
        }));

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
            if (t && !t.busy) closeTrade(t, `${username} kilépett, a csere elmaradt.`);
        });
    }

    return { attach, serviceZoneAt, valueOf: (s) => valueOf(itemDatabase, s), M, _trades: trades };
}

module.exports = { setup, valueOf, M };
