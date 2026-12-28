// raids.js – MENEDÉK-BETÖRÉS (v0.1.213), a szabályok a public/js/raid.js-ben.
// Események: raid_info (állapot), raid_hit (bontás szerszámmal/kézzel), raid_blast (robbantás), raid_view (a feltört menedék tárolói),
// raid_take (tárgy kivitele), raid_repair (a tulajdonos javít). Válasz: raid_result / raid_state / raid_loot; a tulajdonosnak raid_alert.
'use strict';
const Raid = require('./public/js/raid.js');
const raidTime = (t) => !!process.env.SG_RAID_ALWAYS || Raid.isRaidTime(t); // tesztben bármikor

function setup(ctx) {
    const { io, activePlayers, withPlayer, sendPlayerState, itemDatabase, Shelter, shelterIndex, updateShelterIndex, distanceToBuilding,
        canAddItem, pushItem, isStackable, removeItem, countItem, addFatigue, wearEquipment, myTeamId, isStaff, inFight, notifyPush, queueNotice,
        logEvent, positionMaxAgeMs, pvpStart, computeStats, weaponInfo, Guard, stashPut } = ctx;
    const now = () => Date.now();
    const lastHit = new Map();          // betörő -> utolsó ütés ideje
    const sieges = new Map();           // tulajdonos -> { raiders: Set, startedAt, alerted, trapped: Set }
    const breaches = new Map();         // tulajdonos -> { until, raiders: Set }
    const emitTo = (n, ev, d) => { const e = activePlayers[n]; if (e) io.to(e.socketId).emit(ev, d); };
    const name = (k) => (itemDatabase[k] ? itemDatabase[k].name : k);

    function rowOf(owner) { return shelterIndex.get(owner) || null; }
    function hpOf(row) { const settled = Shelter.settle({ levels: row.levels, build: row.build }, now()); return { max: Shelter.structureHp(settled), cur: Math.max(0, Shelter.structureHp(settled) - Math.max(0, row.dmg || 0)) }; }
    function publicState(owner, me) {
        const row = rowOf(owner); if (!row) return null;
        const hp = hpOf(row), b = breaches.get(owner);
        return { owner, hp: hp.cur, max: hp.max, time: raidTime(now()), done: row.raidWk === Raid.weekendKey(now()) && !(b && b.until > now()),
            open: !!(b && b.until > now() && b.raiders.has(me)), openUntil: b && b.until > now() ? b.until : 0, alarm: !!(row.levels && row.levels.alarm) };
    }

    // ki törhet be? (null = igen, különben az ok)
    async function blocker(me, owner) {
        if (!raidTime(now())) return 'Betörni csak szombaton és vasárnap 11:00 és 18:00 között lehet.';
        if (me === owner) return 'A saját menedékedbe nem törhetsz be.';
        const row = rowOf(owner); if (!row) return 'Ez a menedék már nem létezik.';
        if (isStaff && (isStaff(owner) || isStaff(me))) return 'Ide nem lehet betörni.';
        if ((row.residents || []).some(r => r.u === me)) return 'A közös menedéketekbe nem törhetsz be.';
        if (myTeamId) { const [a, b] = await Promise.all([myTeamId(me), myTeamId(owner)]); if (a && a === b) return 'A csapattársad menedékébe nem törhetsz be.'; }
        if (row.raidWk === Raid.weekendKey(now()) && !(breaches.get(owner) && breaches.get(owner).until > now())) return 'Ezt a menedéket ezen a hétvégén már feltörték.';
        if (inFight && inFight(me)) return 'Épp harcolsz.';
        const e = activePlayers[me];
        if (!e || e.lat === null || !e.positionAt || now() - e.positionAt > positionMaxAgeMs) return 'Várd meg a friss GPS pozíciót!';
        const d = distanceToBuilding({ lat: e.lat, lng: e.lng }, { lat: row.lat, lng: row.lng, bounds: row.bounds });
        if (d > Shelter.RANGE_METERS) return `Menj közelebb a menedékhez! (${Math.round(d)} m)`;
        return null;
    }

    // értesítés a tulajdonosnak és a lakótársaknak – csak ha van riasztó
    function alert(owner, raider, text) {
        const row = rowOf(owner); if (!row || !(row.levels && row.levels.alarm)) return;
        [owner, ...(row.residents || []).map(r => r.u)].forEach(n => {
            emitTo(n, 'raid_alert', { owner, text }); // v0.1.213: a betörő nevét nem írjuk ki
            if (!activePlayers[n] && notifyPush) notifyPush(n, '🚨 Betörnek a menedékedbe!', text);
        });
    }

    // kár a tulajdonos menedékén; visszaadja az új állapotot
    async function damage(owner, raider, amount) {
        let out = null, breached = false;
        await withPlayer(owner, (p) => {
            if (!p.shelter) return { save: false };
            const max = Shelter.structureHp(p.shelter);
            p.shelter.dmg = Math.min(max, Math.max(0, Math.floor(p.shelter.dmg || 0)) + Math.round(amount));
            const cur = Math.max(0, max - p.shelter.dmg);
            if (cur <= 0 && p.shelter.raidWk !== Raid.weekendKey(now())) {
                p.shelter.raidWk = Raid.weekendKey(now());
                p.shelter.raidLog = [...(p.shelter.raidLog || []), { t: now(), by: raider, a: 'breach', items: [] }].slice(-30);
                p.shelter.raidNew = now(); // v0.1.256: az áldozat jelzést kap (térkép + belépéskori üzenet), név és tárgylista nélkül
                breached = true;
            }
            out = { cur, max };
            updateShelterIndex(owner, p.shelter);
            return {};
        });
        if (breached) {
            const text = 'Betörtek a menedékedbe! A raktáradból elvihettek holmit. Nézd meg a Menedék ablakban, és javítsd meg a falat.';
            if (queueNotice) queueNotice(owner, text);
            if (!activePlayers[owner] && notifyPush) notifyPush(owner, '🚨 Betörtek a menedékedbe', text);
        }
        return out;
    }

    // ---------- v0.1.228: A MENEDÉK ŐRE ----------
    const glog = (g, text) => { g.log = [...(g.log || []), { t: now(), text }].slice(-12); };
    function putBack(p, sl) { // tárgy a tulajdonos raktárába (ha tele, akkor is: az őrhelynél hagyta)
        if (!p.shelter) return;
        p.shelter.stash = p.shelter.stash || [];
        if (!(stashPut && stashPut(p.shelter, { ...sl, count: 1 }))) p.shelter.stash.push({ ...sl, count: 1 });
        if (p.markModified) p.markModified('shelter');
    }
    // napi elszámolás; ha éhen maradt 3 napig, elmegy (a felszerelését a raktárban hagyja). true, ha változott valami
    function guardSettle(p, who) {
        if (!Guard || !p.guard || !Guard.active(p.guard)) return false;
        const st = Guard.settle(p.guard, now());
        if (st.left) {
            const g = p.guard;
            Object.values(g.gear || {}).forEach(sl => putBack(p, sl));
            const text = `${g.name} elhagyta a menedéket, mert napok óta nem kapott enni és inni. A felszerelését a raktárban hagyta.`;
            p.guard = { recruit: 0, gear: {}, food: 0, water: 0, log: [...(g.log || []), { t: now(), text }].slice(-12) };
            if (queueNotice && who) queueNotice(who, text);
            return true;
        }
        if (p.markModified && st.days) p.markModified('guard');
        return st.days > 0;
    }
    // offline betörés: előbb az őrrel kell megküzdeni. null = nincs (aktív) őr, mehet a bontás
    async function guardGate(owner, me) {
        if (!Guard || activePlayers[owner]) return null; // a tulajdonos a játékban van: ő véd
        let g = null;
        await withPlayer(owner, (p) => {
            if (!p.guard) return { save: false };
            const ch = guardSettle(p, owner);
            g = p.guard ? JSON.parse(JSON.stringify(p.guard)) : null;
            return ch ? {} : { save: false };
        });
        if (!Guard.active(g) || Guard.wounded(g, now())) return null;
        const wk = Raid.weekendKey(now());
        if (g.repelled && g.repelled.wk === wk && g.repelled.users.includes(me)) return { error: `A menedék őre (${g.name}) ezen a hétvégén már elkergetett innen.` };
        const gs = Guard.stats(g, itemDatabase);
        let f = null;
        const r = await withPlayer(me, (p) => {
            if (p.dead) return { save: false, error: 'Előbb kelj újra életre.' };
            const st = computeStats ? computeStats(p) : { defense: 0 };
            const w = weaponInfo ? weaponInfo(p) : { dmg: 5 };
            f = Guard.fight({ hp: Math.max(1, Math.round(p.hp)), dmg: Math.max(1, Math.round(w.dmg || 5)), def: st.defense || 0 }, gs);
            p.hp = Math.max(1, Math.round(p.hp - f.taken));
            return {};
        });
        if (!r || (r.result && r.result.error) || !f) return { error: (r && r.result && r.result.error) || 'Hiba történt.' };
        if (r.p) sendPlayerState(me, r.p);
        // v0.1.238: az őr lőszert fogyaszt (betörésenként legfeljebb AMMO_PER_FIGHT lövés)
        const gw0 = g.gear && g.gear.weapon && itemDatabase[g.gear.weapon.key];
        if (Guard.hasAmmo(g, gw0)) await withPlayer(owner, (p) => {
            if (!p.guard || !(p.guard.ammo > 0)) return { save: false };
            p.guard.ammo = Math.max(0, p.guard.ammo - Math.min(Guard.AMMO_PER_FIGHT, f.rounds));
            if (p.markModified) p.markModified('guard');
            return {};
        });
        lastHit.set(me, now());
        const notifyOwner = (text) => { if (queueNotice) queueNotice(owner, text); if (notifyPush) notifyPush(owner, '🛡 Az őröd harcolt', text); };
        if (!f.raiderWon) {
            await withPlayer(owner, (p) => {
                if (!p.guard) return { save: false };
                const rp = p.guard.repelled && p.guard.repelled.wk === wk ? p.guard.repelled : { wk, users: [] };
                rp.users = [...rp.users, me].slice(-30); p.guard.repelled = rp;
                glog(p.guard, `Elkergetett egy betörőt (${f.rounds} kör).`);
                if (p.markModified) p.markModified('guard');
                return {};
            });
            notifyOwner(`${g.name}, a menedéked őre elkergetett egy betörőt.`);
            if (logEvent) logEvent('guard_win', me, { owner, rounds: f.rounds, taken: f.taken });
            return { message: `${g.name}, a menedék őre rád támadt. ${f.rounds} kör után elkergetett: -${f.taken} élet. Ezen a hétvégén ide már nem jöhetsz vissza.`, state: publicState(owner, me) };
        }
        // a betörő nyert: az őr megsebesül, a felszerelését elhagyja
        let gear = [];
        await withPlayer(owner, (p) => {
            if (!p.guard) return { save: false };
            gear = Object.values(p.guard.gear || {}); p.guard.gear = {};
            p.guard.woundUntil = now() + Guard.WOUND_MS;
            glog(p.guard, `Egy betörő legyőzte (${f.rounds} kör), és elvitte a felszerelését.`);
            if (p.markModified) p.markModified('guard');
            return {};
        });
        const got = [], left = [];
        if (gear.length) {
            const gr = await withPlayer(me, (p) => {
                gear.forEach(sl => { const c = canAddItem(p, sl.key, 1, sl.kg); if (c && c.ok) { p.inventory.push({ ...sl, count: 1 }); got.push(sl); } else left.push(sl); });
                return got.length ? {} : { save: false };
            });
            if (gr && gr.p && got.length) sendPlayerState(me, gr.p);
            if (left.length) await withPlayer(owner, (p) => { left.forEach(sl => putBack(p, sl)); return {}; });
        }
        notifyOwner(`${g.name}, a menedéked őre megsebesült egy betöréskor, és elvesztette a felszerelését.`);
        if (logEvent) logEvent('guard_lost', me, { owner, rounds: f.rounds, taken: f.taken, items: got.map(s => s.key).join(',') });
        return { message: `Legyőzted a menedék őrét (${g.name}), ${f.rounds} kör alatt (-${f.taken} élet).${got.length ? ` Elvetted a felszerelését: ${got.map(s => name(s.key)).join(', ')}.` : ''}${left.length ? ' Ami nem fért el nálad, ott maradt a menedékben.' : ''} Most már bonthatod a falat.`, state: publicState(owner, me) };
    }

    // a tulajdonos kezeli az őrt (a menedéknél)
    function guardView(p) {
        const g = p.guard || { recruit: 0, gear: {}, food: 0, water: 0, log: [] };
        return { post: (p.shelter && p.shelter.levels && p.shelter.levels.guardpost) || 0, guard: g, now: now() };
    }
    async function guardAction(me, atShelter, d, fn) {
        let view = null;
        const r = await withPlayer(me, (p) => {
            if (!p.shelter) return { save: false, error: 'Nincs menedéked.' };
            if (!(p.shelter.levels && p.shelter.levels.guardpost >= 1)) return { save: false, error: 'Előbb építsd meg az Őrhelyet.' };
            if (fn) { const at = atShelter(activePlayers[me], p.shelter); if (at.error) return { save: false, error: at.error }; }
            p.guard = Guard.normalize(p.guard) || { recruit: 0, gear: {}, food: 0, water: 0, lastMeal: 0, hungry: 0, woundUntil: 0, repelled: null, log: [] };
            const ch = guardSettle(p, me);
            const out = fn ? fn(p, p.guard) : {};
            if (out && out.error) { view = guardView(p); return ch ? { error: out.error } : { save: false, error: out.error }; }
            if (p.markModified) p.markModified('guard');
            view = guardView(p);
            return { message: out && out.message };
        });
        if (r && r.p) sendPlayerState(me, r.p);
        if (view) emitTo(me, 'guard_state', view);
        const res = r && r.result;
        return res && (res.error || res.message) ? res : null;
    }
    const takeWhere = (p, test, n) => { // n darab a táskából, ami megfelel (a legkisebb értékűek előbb)
        let left = n;
        const slots = p.inventory.filter(s => s.count > 0 && test(itemDatabase[s.key], s.key)).sort((a, b) => ((itemDatabase[a.key].sellValue || 0) - (itemDatabase[b.key].sellValue || 0)));
        for (const s of slots) { if (left <= 0) break; const t = Math.min(left, s.count); removeItem(p, s.key, t); left -= t; }
        return n - left;
    };
    const countWhere = (p, test) => p.inventory.filter(s => test(itemDatabase[s.key], s.key)).reduce((a, s) => a + (s.count || 1), 0);
    function recruitStep(p, g, me) {
        if (Guard.active(g)) return { error: 'Már van őröd.' };
        const st = Guard.RECRUIT[g.recruit]; if (!st) return { error: 'Hiba a toborzásban.' };
        if (st.food) {
            const f = countWhere(p, Guard.isFood), w = countWhere(p, Guard.isWater);
            if (f < st.food || w < st.water) return { error: `Kardos őrmester: „Még nincs meg: ${st.food} étel (nálad ${f}) és ${st.water} ital (nálad ${w}).”` };
            takeWhere(p, Guard.isFood, st.food); takeWhere(p, Guard.isWater, st.water);
        }
        if (st.gun) {
            const gi = p.inventory.findIndex(s => itemDatabase[s.key] && itemDatabase[s.key].reqAmmo);
            const vi = p.inventory.findIndex(s => { const it = itemDatabase[s.key]; return it && Guard.gearSlotOf(it) === 'armor' && (Number(it.def) || 0) >= st.vest; });
            if (gi < 0 || vi < 0) return { error: `Kardos őrmester: „Kell egy lőfegyver és egy legalább ${st.vest} védelmű mellény. A táskádban hozd!”` };
            const gk = p.inventory[gi].key, vk = p.inventory[vi].key;
            removeItem(p, gk, 1); removeItem(p, vk, 1);
        }
        if (st.money) {
            if (Math.floor(p.money || 0) < st.money) return { error: 'Kardos őrmester: „50 000 Ft előleg nélkül nincs üzlet.”' };
            p.money -= st.money;
        }
        g.recruit++;
        if (g.recruit >= Guard.RECRUIT.length) {
            g.name = Guard.NAMES[Math.floor(Math.random() * Guard.NAMES.length)];
            g.lastMeal = now(); g.hungry = 0; g.woundUntil = 0; g.food = Math.min(Guard.SUPPLY_MAX, g.food); g.water = Math.min(Guard.SUPPLY_MAX, g.water);
            glog(g, `${g.name} szolgálatba állt Kardos őrmester ajánlására.`);
            if (logEvent) logEvent('guard_hired', me, {});
            return { message: `Kardos őrmester: „Megállapodtunk. ${g.name} mostantól a te embered. Szereld fel, és ne hagyd éhezni!”` };
        }
        return { message: `Kardos őrmester: „Rendben. Jöhet a következő: ${Guard.RECRUIT[g.recruit].title.toLowerCase()}.”` };
    }
    function supply(p, g, d) {
        if (!Guard.active(g)) return { error: 'Még nincs őröd.' };
        const kind = d.kind === 'water' ? 'water' : 'food', key = String(d.key || ''), it = itemDatabase[key];
        const ok = kind === 'food' ? Guard.isFood(it) : Guard.isWater(it, key);
        if (!ok) return { error: kind === 'food' ? 'Ez nem jó ételnek.' : 'Ez nem jó italnak (szesz nem lehet).' };
        const room = Guard.SUPPLY_MAX - g[kind]; if (room <= 0) return { error: 'Ebből már 2 hétre elég van.' };
        const n = Math.min(room, Math.max(1, Math.floor(Number(d.n) || 1)), countItem(p, key));
        if (n <= 0) return { error: 'Nincs nálad.' };
        removeItem(p, key, n); g[kind] += n;
        return { message: `Bekészítettél ${n} ${kind === 'food' ? 'adag ételt' : 'italt'}.` };
    }
    function ammo(p, g, d) { // v0.1.238: lőszer az őrnek
        if (!Guard.active(g)) return { error: 'Még nincs őröd.' };
        const w = g.gear && g.gear.weapon && itemDatabase[g.gear.weapon.key], ak = w && w.reqAmmo;
        if (!ak) return { error: 'Előbb adj az őrnek lőfegyvert.' };
        if (g.ammoKey && g.ammoKey !== ak && g.ammo > 0) { // másik fegyver: a régi lőszer a raktárba kerül
            p.shelter.stash = p.shelter.stash || [];
            const old = { key: g.ammoKey, count: g.ammo };
            if (!(stashPut && stashPut(p.shelter, old))) p.shelter.stash.push(old);
            if (p.markModified) p.markModified('shelter');
            g.ammo = 0;
        }
        g.ammoKey = ak;
        const room = Guard.AMMO_MAX - (g.ammo || 0); if (room <= 0) return { error: `Ennél több lőszert (${Guard.AMMO_MAX}) nem tud tárolni.` };
        const n = Math.min(room, Math.max(1, Math.floor(Number(d.n) || 1)), countItem(p, ak));
        if (n <= 0) return { error: 'Nincs nálad ilyen lőszer.' };
        removeItem(p, ak, n); g.ammo = (g.ammo || 0) + n;
        return { message: `${g.name} kapott ${n} db ${name(ak)} lőszert.` };
    }
    function equip(p, g, d) {
        if (!Guard.active(g)) return { error: 'Még nincs őröd.' };
        const slot = String(d.slot || ''); if (!Guard.SLOTS.includes(slot)) return { error: 'Hibás hely.' };
        const idx = p.inventory.findIndex(s => s.key === d.key && Guard.gearSlotOf(itemDatabase[s.key]) === slot && !(s.dur !== undefined && s.dur <= 0));
        if (idx < 0) return { error: 'Nincs nálad ilyen tárgy.' };
        const sl = p.inventory[idx];
        if (g.gear[slot]) { const old = g.gear[slot]; const c = canAddItem(p, old.key, 1, old.kg); if (!c || !c.ok) return { error: 'A régi felszerelése nem fér el nálad.' }; }
        if (sl.count > 1) { sl.count -= 1; } else p.inventory.splice(idx, 1);
        const give = { ...sl, count: 1 };
        if (g.gear[slot]) p.inventory.push({ ...g.gear[slot], count: 1 });
        g.gear[slot] = give;
        return { message: `${g.name} megkapta: ${name(give.key)}.` };
    }
    function unequip(p, g, d) {
        const slot = String(d.slot || ''); const sl = g.gear && g.gear[slot]; if (!sl) return { error: 'Ott nincs semmi.' };
        const c = canAddItem(p, sl.key, 1, sl.kg); if (!c || !c.ok) return { error: 'Nem fér el nálad.' };
        p.inventory.push({ ...sl, count: 1 }); delete g.gear[slot];
        return { message: `Visszavetted: ${name(sl.key)}.` };
    }
    function heal(p, g, d) {
        if (!Guard.wounded(g, now())) return { error: 'Az őröd nem sebesült.' };
        const key = String(d.key || ''), h = Guard.healHours(itemDatabase[key]);
        if (!h) return { error: 'Ezzel nem lehet ellátni.' };
        if (countItem(p, key) < 1) return { error: 'Nincs nálad.' };
        removeItem(p, key, 1); g.woundUntil = Math.max(now(), g.woundUntil - h * 3600000);
        if (g.woundUntil <= now()) { g.woundUntil = 0; return { message: `Ellátod ${g.name} sebeit. Újra szolgálatba állt.` }; }
        return { message: `Ellátod ${g.name} sebeit: ${h} órával hamarabb felépül.` };
    }

    async function onHit(me, d, blastKey) {
        const owner = String(d.owner || '');
        const why = await blocker(me, owner); if (why) return { error: why };
        if (ctx.raidTrust && !(isStaff && isStaff(me))) { const t = await ctx.raidTrust(me, owner); if (t) return { error: t }; } // v0.1.232
        const b = breaches.get(owner);
        if (b && b.until > now()) { b.raiders.add(me); return { message: 'A menedék már nyitva áll: bemehetsz!', state: publicState(owner, me) }; }
        { const gg = await guardGate(owner, me); if (gg) return gg; } // v0.1.228: offline betörésnél előbb az őr
        if (!blastKey && now() - (lastHit.get(me) || 0) < Raid.HIT_MS - 300) return { error: 'Lassan, még nem tudsz újra ütni.' };
        // a betörő oldala: szint, szerszám / robbanóanyag, fáradtság, kopás, csapda
        let dmg = 0, used = '', trapHit = 0;
        const sg = sieges.get(owner) || { raiders: new Set(), startedAt: now(), alerted: 0, trapped: new Set() };
        const r = await withPlayer(me, (p) => {
            if (p.dead) return { save: false, error: 'Előbb kelj újra életre.' };
            if ((p.level || 1) < Raid.MIN_LEVEL) return { save: false, error: `Betörni az ${Raid.MIN_LEVEL}. szinttől lehet.` };
            if (blastKey) {
                const bl = Raid.BLASTS[blastKey]; if (!bl) return { save: false, error: 'Ezzel nem lehet falat bontani.' };
                if (countItem(p, blastKey) < 1) return { save: false, error: `Nincs nálad: ${name(blastKey)}.` };
                if (bl.needs) {
                    const det = p.inventory.find(s => s.key === bl.needs && s.count > 0);
                    if (!det) return { save: false, error: `Ehhez ${name(bl.needs)} is kell.` };
                    det.dur = (det.dur === undefined ? (itemDatabase[bl.needs].durability || 5) : det.dur) - 1;
                    if (det.dur <= 0) p.inventory = p.inventory.filter(s => s !== det);
                }
                removeItem(p, blastKey, 1); dmg = bl.dmg; used = name(blastKey);
            } else {
                // a legjobb bontószerszám: kézben (fegyver) vagy a táskában
                let best = { dmg: Raid.HAND, key: null, slot: null };
                ['weapon', 'secondary'].forEach(sl => { const k = p.equipment && p.equipment[sl]; const v = Raid.toolDmg(k); if (v > best.dmg && !(p.equipmentDur && p.equipmentDur[sl] <= 0)) best = { dmg: v, key: k, slot: sl }; });
                p.inventory.forEach(s => { const v = Raid.toolDmg(s.key); if (v > best.dmg && s.count > 0 && !(s.dur !== undefined && s.dur <= 0)) best = { dmg: v, key: s.key, slot: null, s }; });
                dmg = best.dmg; used = best.key ? name(best.key) : 'puszta kéz';
                if (best.slot) wearEquipment(p, best.slot, 1);
                else if (best.s && best.s.dur !== undefined) best.s.dur = Math.max(0, best.s.dur - 1);
                if (addFatigue) addFatigue(p, 0.4);
            }
            const row = rowOf(owner);
            if (row && row.levels && row.levels.trap >= 2 && !sg.trapped.has(me)) { // medvecsapda: az első ütésnél
                sg.trapped.add(me); trapHit = Math.min(Math.max(0, Math.round(p.hp) - 1), 25); p.hp -= trapHit;
            }
            return {};
        });
        if (!r || (r.result && r.result.error)) return { error: (r && r.result && r.result.error) || 'Hiba történt.' };
        if (!blastKey) lastHit.set(me, now());
        sg.raiders.add(me); sg.lastAt = now(); sieges.set(owner, sg);
        if (r.p) sendPlayerState(me, r.p);
        const st = await damage(owner, me, dmg);
        if (!st) return { error: 'Ez a menedék már nem létezik.' };
        if (!sg.alerted || now() - sg.alerted > 5 * 60000) { sg.alerted = now(); alert(owner, me, `Épp betörnek a menedékedbe! Szerkezeti pont: ${st.cur}/${st.max}`); }
        if (logEvent) logEvent('raid_hit', me, { owner, dmg, used, left: st.cur });
        let msg = `${blastKey ? '💥 Robbantás' : '🔨 Bontás'} (${used}): -${dmg} szerkezeti pont. Maradt: ${st.cur}/${st.max}.`;
        if (trapHit) msg += ` Beleléptél egy medvecsapdába: -${trapHit} élet!`;
        if (st.cur <= 0) {
            const br = breaches.get(owner) && breaches.get(owner).until > now() ? breaches.get(owner) : { until: now() + Raid.BREACH_MS, raiders: new Set() };
            sg.raiders.forEach(n => br.raiders.add(n)); breaches.set(owner, br); sieges.delete(owner);
            msg += ' A fal leomlott: bemehetsz!';
            alert(owner, me, 'Feltörték a menedékedet! A fal leomlott.');
            if (logEvent) logEvent('raid_breach', me, { owner });
        }
        return { message: msg, state: publicState(owner, me) };
    }

    // a feltört menedék tárolói
    async function onView(me, d) {
        const owner = String(d.owner || ''), b = breaches.get(owner);
        if (!b || b.until <= now() || !b.raiders.has(me)) return { error: 'Ez a menedék nincs nyitva előtted.' };
        let lists = null;
        await withPlayer(owner, (p) => {
            if (!p.shelter) return { save: false };
            lists = { stash: p.shelter.stash || [] };
            Shelter.BIN_KEYS.forEach(k => { const l = p.shelter.bins && p.shelter.bins[k]; if (Array.isArray(l) && l.length) lists[k] = l; });
            return { save: false };
        });
        if (!lists) return { error: 'Ez a menedék már nem létezik.' };
        const out = {};
        Object.entries(lists).forEach(([k, l]) => { out[k] = l.map(s => ({ key: s.key, count: s.count, dur: s.dur })); });
        emitTo(me, 'raid_loot', { owner, until: b.until, bins: Object.fromEntries(Shelter.BIN_KEYS.map(k => [k, (Shelter.BINS[k] && Shelter.BINS[k].name) || k])), lists: out });
        return null;
    }

    async function onTake(me, d) {
        const owner = String(d.owner || ''), bin = String(d.bin || 'stash'), idx = Number(d.index);
        const b = breaches.get(owner);
        if (!b || b.until <= now() || !b.raiders.has(me)) return { error: 'Ez a menedék már nincs nyitva előtted.' };
        if (!Number.isInteger(idx) || idx < 0) return { error: 'Hibás tárgy.' };
        const why = await blocker(me, owner); if (why && !/feltörték/.test(why)) return { error: why };
        // 1) elfér-e nálad (a tulajdonos listáját még nem bántjuk)
        let slot = null;
        await withPlayer(owner, (p) => { const l = bin === 'stash' ? (p.shelter && p.shelter.stash) : (p.shelter && p.shelter.bins && p.shelter.bins[bin]); slot = l && l[idx] ? { ...l[idx] } : null; return { save: false }; });
        if (!slot || (typeof d.key === 'string' && d.key !== slot.key)) return { error: 'Ez a tárgy már nincs ott.' };
        const want = isStackable(slot.key) ? Math.max(1, Math.min(slot.count, Number.isInteger(d.count) && d.count > 0 ? d.count : slot.count)) : 1;
        const fit = await withPlayer(me, (p) => { const c = canAddItem(p, slot.key, want, slot.kg); return { save: false, ok: c.ok }; });
        if (!fit || !fit.result || !fit.result.ok) return { error: 'Ez már nem fér el nálad.' };
        // 2) kivesszük a tulajdonostól
        let taken = null;
        await withPlayer(owner, (p) => {
            const l = bin === 'stash' ? (p.shelter && p.shelter.stash) : (p.shelter && p.shelter.bins && p.shelter.bins[bin]);
            const s = l && l[idx];
            if (!s || s.key !== slot.key) return { save: false };
            const n = isStackable(s.key) ? Math.min(want, s.count) : 1;
            taken = { ...s, count: n };
            if (isStackable(s.key)) { s.count -= n; if (s.count <= 0) l.splice(idx, 1); } else l.splice(idx, 1);
            p.shelter.raidLog = [...(p.shelter.raidLog || [])];
            const last = p.shelter.raidLog[p.shelter.raidLog.length - 1];
            if (last && last.by === me && now() - last.t < Raid.BREACH_MS + 60000) { last.items = [...(last.items || []), [s.key, n]].slice(-60); last.a = 'loot'; }
            else p.shelter.raidLog.push({ t: now(), by: me, a: 'loot', items: [[s.key, n]] });
            p.shelter.raidLog = p.shelter.raidLog.slice(-30);
            if (p.markModified) p.markModified('shelter');
            return {};
        });
        if (!taken) return { error: 'Ez a tárgy már nincs ott.' };
        // 3) hozzád
        const got = await withPlayer(me, (p) => {
            if (isStackable(taken.key)) pushItem(p, taken.key, taken.count, undefined, taken.exp ? { exp: taken.exp } : undefined);
            else { const { count, ...rest } = taken; p.inventory.push({ ...rest, count: 1 }); }
            return {};
        });
        if (got && got.p) sendPlayerState(me, got.p);
        if (logEvent) logEvent('raid_take', me, { owner, key: taken.key, count: taken.count });
        await onView(me, { owner });
        return { message: `Elvitted: ${name(taken.key)}${taken.count > 1 ? ` (${taken.count} db)` : ''}.` };
    }

    // a tulajdonos javít: REPAIR_STEP pont, a fal szintjéhez illő anyagból (táska, ha ott nincs: raktár)
    async function onRepair(me, atShelter) {
        if (sieges.has(me) && now() - sieges.get(me).startedAt < 15 * 60000 && raidTime(now())) return { error: 'Most épp ostromolják a menedékedet, a javítás várhat!' };
        const r = await withPlayer(me, (p) => {
            if (!p.shelter) return { save: false, error: 'Nincs menedéked.' };
            const at = atShelter(activePlayers[me], p.shelter); if (at.error) return { save: false, error: at.error };
            const dmgNow = Math.max(0, Math.floor(p.shelter.dmg || 0));
            if (!dmgNow) return { save: false, error: 'A menedékednek nincs sérülése.' };
            const req = Raid.repairReq(p.shelter);
            const have = (k) => countItem(p, k) + (p.shelter.stash || []).filter(s => s.key === k).reduce((a, s) => a + s.count, 0);
            const miss = Object.entries(req).filter(([k, n]) => have(k) < n);
            if (miss.length) return { save: false, error: `A javításhoz kell: ${Object.entries(req).map(([k, n]) => `${n} ${name(k)}`).join(', ')}.` };
            Object.entries(req).forEach(([k, n]) => {
                const fromBag = Math.min(n, countItem(p, k)); if (fromBag) removeItem(p, k, fromBag);
                let left = n - fromBag;
                (p.shelter.stash || []).forEach(s => { if (left > 0 && s.key === k) { const t = Math.min(left, s.count); s.count -= t; left -= t; } });
                p.shelter.stash = (p.shelter.stash || []).filter(s => s.count > 0);
            });
            p.shelter.dmg = Math.max(0, dmgNow - Raid.REPAIR_STEP);
            updateShelterIndex(me, p.shelter);
            return { message: `Megjavítottad: +${Math.min(dmgNow, Raid.REPAIR_STEP)} szerkezeti pont.` };
        });
        if (r && r.p) sendPlayerState(me, r.p);
        return r ? r.result : { error: 'Hiba történt.' };
    }

    // folyamatban lévő ostrom (az elmúlt 3 percben bontottak), amiről a tulajdonos vagy lakótárs tud (riasztóval)
    function activeSiegeFor(n) {
        for (const [owner, sg] of sieges) {
            if (now() - (sg.lastAt || 0) > 3 * 60000) continue;
            const row = rowOf(owner); if (!row || !(row.levels && row.levels.alarm)) continue;
            if (owner === n || (row.residents || []).some(r => r.u === n)) return { owner, sg, row };
        }
        return null;
    }
    // VÉDEKEZÉS: a menedéknél álló tulajdonos/lakótárs megtámadja a legközelebbi betörőt (nem lesz bandita)
    async function onDefend(me, atShelter) {
        const own = activeSiegeFor(me) || (() => { const sg = sieges.get(me); return sg && now() - (sg.lastAt || 0) < 3 * 60000 ? { owner: me, sg, row: rowOf(me) } : null; })();
        if (!own) return { error: 'Most nem törnek be a menedékedbe.' };
        const e = activePlayers[me];
        if (!e || e.lat === null) return { error: 'Várd meg a friss GPS pozíciót!' };
        const d = distanceToBuilding({ lat: e.lat, lng: e.lng }, { lat: own.row.lat, lng: own.row.lng, bounds: own.row.bounds });
        if (d > Shelter.RANGE_METERS + 30) return { error: `Menj a menedékedhez! (${Math.round(d)} m)` };
        const cand = [...own.sg.raiders].filter(n => activePlayers[n] && activePlayers[n].lat !== null)
            .sort((a, b) => distanceToBuilding(activePlayers[a], own.row) - distanceToBuilding(activePlayers[b], own.row));
        if (!cand.length || !pvpStart) return { error: 'A betörő már elment.' };
        const r = await pvpStart(me, cand[0], { defend: true });
        return r && r.error ? { error: r.error } : { pvp: true };
    }

    function attach(socket, atShelter) {
        const me = socket.data.username;
        setTimeout(() => { const a = activeSiegeFor(me); if (a) { const hp = hpOf(a.row); socket.emit('raid_alert', { owner: a.owner, text: `Épp betörnek a menedékedbe! Szerkezeti pont: ${hp.cur}/${hp.max}`, siege: true }); } }, 2500);
        const res = (r) => { if (!r) return; socket.emit('raid_result', r.error ? { success: false, message: r.error } : { success: true, message: r.message, state: r.state }); };
        const guard = (fn) => async (d) => { try { res(await fn(d || {})); } catch (e) { console.error('Betörés hiba:', e.message); res({ error: 'Hiba történt.' }); } };
        socket.on('raid_info', guard(async (d) => { const st = publicState(String(d.owner || ''), me); if (st) socket.emit('raid_state', st); return null; }));
        socket.on('raid_hit', guard((d) => onHit(me, d, null)));
        socket.on('raid_blast', guard((d) => onHit(me, d, String(d.item || ''))));
        socket.on('raid_view', guard((d) => onView(me, d)));
        socket.on('raid_take', guard((d) => onTake(me, d)));
        socket.on('raid_repair', guard(() => onRepair(me, atShelter)));
        // v0.1.228: az őr kezelése
        const gres = (r) => { if (!r) return; socket.emit('guard_result', r.error ? { success: false, message: r.error } : { success: true, message: r.message }); };
        const gw = (fn) => async (d) => { try { gres(await fn(d || {})); } catch (e) { console.error('Őr hiba:', e.message); gres({ error: 'Hiba történt.' }); } };
        socket.on('guard_open', gw(() => guardAction(me, atShelter, {}, null)));
        socket.on('guard_recruit', gw((d) => guardAction(me, atShelter, d, (p, g) => recruitStep(p, g, me))));
        socket.on('guard_supply', gw((d) => guardAction(me, atShelter, d, (p, g) => supply(p, g, d))));
        socket.on('guard_equip', gw((d) => guardAction(me, atShelter, d, (p, g) => equip(p, g, d))));
        socket.on('guard_ammo', gw((d) => guardAction(me, atShelter, d, (p, g) => ammo(p, g, d))));
        socket.on('guard_unequip', gw((d) => guardAction(me, atShelter, d, (p, g) => unequip(p, g, d))));
        socket.on('guard_heal', gw((d) => guardAction(me, atShelter, d, (p, g) => heal(p, g, d))));
        socket.on('raid_defend', guard(async () => { const r = await onDefend(me, atShelter); if (r && r.pvp) { socket.emit('pvp_result', { success: true }); return null; } return r; }));
    }
    return { attach, publicState, hpOf, siegeFor: activeSiegeFor, guardGate, guardSettle, _breaches: breaches, _index: shelterIndex, _sieges: sieges };
}
module.exports = { setup };
