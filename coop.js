// coop.js
// KÖZÖS HARC (v0.1.179): partytárs besegíthet egy sima harcba (épület, utca, vadászat, hullazsák őre).
// - Belépni a „SEGÍTEK” gombbal lehet, ha 50 m-en belül vagy a harcolóhoz, és te magad nem harcolsz (legfeljebb 3 segítő).
// - A segítő MAGA lép: körönként egyszer támadhat a saját fegyverével (lőszer, kopás az övé). Automatikusan semmit nem csinál.
// - Az ellenség minden körében eséllyel a bent lévő segítőket is megüti – aki bent van, sebződhet, akár bele is halhat.
// - XP csak a támadások arányában jár (aki bent van, de nem támad, nem kap semmit). A zsákmány a harcolóé.
// - Az utolsó csapás mindig a harcolóé: a segítő ütése legfeljebb 1 életig viszi le az ellenséget.
'use strict';

const MAX_HELPERS = 3;
const HIT_HELPER_CHANCE = 0.5;   // az ellenség körében ekkora eséllyel üti meg a segítőt is
const ACT_GAP_MS = 1500;

function setup(ctx) {
    const { io, activePlayers, withPlayer, sendPlayerState, itemDatabase, Combat, wearEquipment, wearGearOnHit, addItem, grantXp, partyHooks, logEvent } = ctx;
    const emitTo = (n, ev, d) => { const e = activePlayers[n]; if (e) io.to(e.socketId).emit(ev, d); };
    const fights = new Map();   // harcoló -> { key, enemy, round, helpers: Map(név -> { acts, lastRound, at }), log: [] }
    const helping = new Map();  // segítő -> harcoló
    const fightKey = (c) => `${c.buildingId || ''}:${c.startedAt || ''}`;

    const say = (f, text) => { f.log.push(text); if (f.log.length > 8) f.log.shift(); };
    function view(f, fighter, helper) {
        const h = f.helpers.get(helper) || { acts: 0 };
        const me = activePlayers[helper];
        return { fighter, enemy: { name: f.enemy.name, hp: Math.max(0, Math.round(f.enemy.hp)), maxHp: f.enemy.maxHp || f.enemy.hp, key: f.enemy.key, lvl: f.enemy.lvl },
            round: f.round, acted: h.lastRound === f.round, acts: h.acts, helpers: [...f.helpers.keys()], log: f.log.slice(-6),
            hp: me ? Math.round(me.hp || 0) : null, maxHp: me ? Math.round(me.maxHp || 100) : null };
    }
    function pushAll(fighter) {
        const f = fights.get(fighter); if (!f) return;
        f.helpers.forEach((_, n) => emitTo(n, 'coop_state', view(f, fighter, n)));
    }
    function end(fighter, text) {
        const f = fights.get(fighter); if (!f) return;
        fights.delete(fighter);
        f.helpers.forEach((_, n) => { helping.delete(n); if (activePlayers[n]) activePlayers[n].coopHelp = false; emitTo(n, 'coop_end', { fighter, text }); });
    }
    const helperDrop = (n, text) => {
        const fighter = helping.get(n); if (!fighter) return;
        helping.delete(n); if (activePlayers[n]) activePlayers[n].coopHelp = false;
        const f = fights.get(fighter); if (f) { f.helpers.delete(n); say(f, text || `${n} kiszállt.`); emitTo(fighter, 'coop_note', { text: text || `${n} kiszállt a harcból.` }); pushAll(fighter); }
    };

    // belépés
    async function join(helper, fighter) {
        if (helper === fighter) return { error: 'Magadnak nem segíthetsz.' };
        if (helping.has(helper)) return { error: 'Már besegítesz valakinek.' };
        const why = partyHooks ? await partyHooks.canHelp(helper, fighter) : 'Nincs party.';
        if (why) return { error: why };
        const me = await withPlayer(helper, (p) => ({ save: false, ok: !p.dead && !p.combat }));
        if (!me || !me.result.ok) return { error: 'Most nem tudsz beszállni (harcolsz, vagy halott vagy).' };
        const r = await withPlayer(fighter, (p) => ({ save: false, c: p.combat && p.combat.enemy && !p.dead ? JSON.parse(JSON.stringify(p.combat)) : null }));
        const c = r && r.result.c;
        if (!c || !c.enemy || c.enemy.hp <= 0) return { error: `${fighter} már nem harcol.` };
        let f = fights.get(fighter);
        if (!f || f.key !== fightKey(c)) { f = { key: fightKey(c), enemy: c.enemy, round: c.round || 1, helpers: new Map(), log: [] }; fights.set(fighter, f); }
        if (f.helpers.size >= MAX_HELPERS) return { error: 'Már elegen segítenek.' };
        f.helpers.set(helper, { acts: 0, lastRound: 0, at: Date.now() });
        helping.set(helper, fighter); if (activePlayers[helper]) activePlayers[helper].coopHelp = true; // v0.1.241: a portya ideje közben nem fogy
        say(f, `${helper} beszállt a harcba!`);
        emitTo(fighter, 'coop_note', { text: `${helper} beszállt, hogy segítsen!` });
        if (logEvent) logEvent('coop_join', helper, { with: fighter, e: c.enemy.key });
        pushAll(fighter);
        return { ok: true };
    }

    // a segítő támad (körönként egyszer)
    async function attack(helper, slot) {
        const fighter = helping.get(helper); const f = fighter && fights.get(fighter);
        if (!f) return { error: 'Nem segítesz most senkinek.' };
        const h = f.helpers.get(helper);
        if (h.lastRound === f.round) return { error: 'Ebben a körben már támadtál. Várd meg, hogy a társad lépjen.' };
        if (Date.now() - (h.lastAt || 0) < ACT_GAP_MS) return { error: 'Lassabban!' };
        const why = partyHooks ? await partyHooks.canHelp(helper, fighter) : null;
        if (why) { helperDrop(helper, `${helper} eltávolodott, kiesett a harcból.`); return { error: why + ' Kiestél a harcból.' }; }
        // 1) a segítő oldala: a sebzés a saját fegyverével, lőszer és kopás nála
        const shadow = { enemy: { ...f.enemy }, stunned: true, struck: true, round: f.round };
        const startHp = shadow.enemy.hp;
        const a = await withPlayer(helper, (p) => {
            if (p.dead) return { save: false, error: 'Halott vagy.' };
            if (p.combat) return { save: false, error: 'Most a saját harcodat vívod.' };
            const s = Combat.WEAPON_SLOTS.includes(slot) ? slot : 'weapon';
            const step = Combat.attack(p, shadow, itemDatabase, Math.random, s);
            if (step.error) return { save: false, error: step.error };
            const notes = [];
            if (p.equipment[s]) notes.push(wearEquipment(p, s, 1));
            if (step.recovered) addItem(p, step.recovered, 1);
            const ev = step.events[0] || {};
            return { dmg: Math.max(0, startHp - shadow.enemy.hp), crit: ev.type === 'crit', weapon: ev.weapon, notes: notes.filter(Boolean) };
        });
        if (!a || a.result.error) return { error: a ? a.result.error : 'Hiba.' };
        if (a.p) sendPlayerState(helper, a.p);
        let dmg = a.result.dmg;
        // 2) a harcoló oldala: az ellenség élete (az utolsó csapás az övé)
        const b = await withPlayer(fighter, (p) => {
            const c = p.combat;
            if (!c || !c.enemy || fightKey(c) !== f.key || p.dead) return { save: false, gone: true };
            const before = c.enemy.hp;
            c.enemy.hp = Math.max(1, before - dmg); dmg = before - c.enemy.hp;
            c.lastAt = Date.now();
            return { hp: c.enemy.hp, round: c.round || f.round };
        });
        if (!b || b.result.gone) { end(fighter, 'A harc közben véget ért.'); return { error: 'A harc közben véget ért.' }; }
        if (b.p) sendPlayerState(fighter, b.p);
        f.enemy.hp = b.result.hp; f.round = b.result.round;
        h.acts += 1; h.lastRound = f.round; h.lastAt = Date.now();
        const text = dmg > 0 ? `${helper}${a.result.crit ? ' KRITIKUSAT' : ''} ütött (${a.result.weapon || 'ököl'}): −${dmg}${f.enemy.hp <= 1 ? ' – a végső csapás a tiéd!' : ''}` : `${helper} ütése nem fogott rajta.`;
        say(f, text);
        emitTo(fighter, 'coop_note', { text, enemyHp: f.enemy.hp });
        a.result.notes.forEach(t => emitTo(helper, 'coop_note', { text: t }));
        pushAll(fighter);
        return { ok: true };
    }

    // a szerver hívja a harcoló minden lépése után: { key, enemy, round, enemyActed, outcome, xp }
    async function afterRound(fighter, snap) {
        const f = fights.get(fighter);
        if (!f) return;
        if (snap.key !== f.key) { end(fighter, 'A harc véget ért.'); return; }
        f.enemy = { ...snap.enemy }; f.round = snap.round;
        if (snap.outcome) {
            const xpBase = Math.max(0, Number(snap.xp) || 0), rounds = Math.max(1, snap.round || 1);
            for (const [n, h] of f.helpers) {
                let text;
                if (snap.outcome === 'won' && h.acts > 0 && xpBase > 0) {
                    const xp = Math.max(1, Math.round(xpBase * Math.min(1, h.acts / rounds)));
                    const r = await withPlayer(n, (p) => { if (p.dead) return { save: false }; const lv = grantXp(p, xp); return { lv }; }).catch(() => null);
                    if (r && r.p) sendPlayerState(n, r.p);
                    text = `Győzelem! ${f.enemy.name} legyőzve. +${xp} XP (${h.acts} támadásért).`;
                    if (logEvent) logEvent('coop_xp', n, { with: fighter, xp, acts: h.acts, rounds });
                } else text = snap.outcome === 'won' ? `${fighter} legyőzte: ${f.enemy.name}. Mivel nem támadtál, XP nem jár.` : snap.outcome === 'fled' ? `${fighter} elmenekült. A harc véget ért.` : `${fighter} elesett. A harc véget ért.`;
                emitTo(n, 'coop_end', { fighter, text });
                helping.delete(n); if (activePlayers[n]) activePlayers[n].coopHelp = false;
            }
            fights.delete(fighter);
            return;
        }
        if (!snap.enemyActed) { pushAll(fighter); return; }
        // az ellenség köre: a bent lévő segítőket is megütheti
        for (const [n] of [...f.helpers]) {
            if (Math.random() >= HIT_HELPER_CHANCE) continue;
            const r = await withPlayer(n, (p) => {
                if (p.dead || p.combat) return { save: false };
                const sh = { enemy: { ...f.enemy } }, evs = [];
                Combat.enemyPhase(p, sh, itemDatabase, Math.random, evs);
                const ev = evs[0] || {};
                if (ev.type === 'hit' && ev.amount > 0) wearGearOnHit(p);
                if (p.hp <= 0) { const e = activePlayers[n]; p.combat = { enemy: f.enemy, deathPos: e && typeof e.lat === 'number' ? { lat: e.lat, lng: e.lng } : null }; }
                return { ev, dead: p.hp <= 0 };
            }).catch(() => null);
            if (!r || !r.result || !r.result.ev) continue;
            if (r.p) sendPlayerState(n, r.p);
            const ev = r.result.ev;
            const text = ev.type === 'dodge' ? `${f.enemy.name} ${n}-ra is lecsapott, de kitért.` : `${f.enemy.name} ${n}-t is megütötte: −${ev.amount}`;
            say(f, text); emitTo(fighter, 'coop_note', { text });
            if (r.result.dead) { say(f, `${n} belehalt a sérüléseibe.`); helperDrop(n, `${n} belehalt a sérüléseibe.`); emitTo(n, 'coop_end', { fighter, text: `${f.enemy.name} végzett veled.`, died: true }); if (logEvent) logEvent('coop_death', n, { with: fighter, e: f.enemy.key }); }
        }
        pushAll(fighter);
    }

    function attach(socket) {
        const me = socket.data.username;
        const R = (r) => { if (r && r.error) socket.emit('coop_msg', { text: r.error, error: true }); };
        const guard = (fn) => async (d) => { try { R(await fn(d || {})); } catch (e) { console.error('Közös harc hiba:', e.message); R({ error: 'Most nem sikerült.' }); } };
        socket.on('coop_join', guard((d) => join(me, String(d.name || ''))));
        socket.on('coop_attack', guard((d) => attack(me, String(d.slot || 'weapon'))));
        socket.on('coop_leave', guard(async () => { helperDrop(me, `${me} kiszállt a harcból.`); socket.emit('coop_end', { text: 'Kiszálltál a harcból.' }); }));
        socket.on('coop_view', () => { const fighter = helping.get(me), f = fighter && fights.get(fighter); if (f) socket.emit('coop_state', view(f, fighter, me)); });
        socket.on('disconnect', () => { if (helping.has(me)) helperDrop(me, `${me} kilépett a játékból.`); });
    }
    return { attach, join, attack, afterRound, helping, fights, isHelping: (n) => helping.has(n), end, MAX_HELPERS };
}

module.exports = { setup };
