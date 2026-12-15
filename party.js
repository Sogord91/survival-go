// PARTY (v0.1.177): ideiglenes, 2–4 fős csoport közös sétához és kutatáshoz.
// - meghívni csak 150 m-en belülről lehet; a party a memóriában él (újraindításkor feloszlik)
// - a térképen messzebbről csak akkor látjátok egymást, ha MINDKETTŐTÖKNÉL van Nyomkövető (ilyenkor bárhonnan)
// - értesítés, ha egy társ harcba kerül
// - közös jelölők: 150 m-en belül mindenkinek, azon túl csak adó-vevővel (mindkettőnél, WALKIE_METERS-ig)
// - közös kutatás: ha egy jogosult társ ott áll az épületnél, több a zsákmány és fele a fáradtság
//   (csak ha külön eszközről játszotok, és a két fiók nem ugyanarról a böngészőről ismert)
const MAX = 4, INVITE_M = 150, INVITE_MS = 90 * 1000, OFFLINE_DROP_MS = 30 * 60000;
const PIN_M = 150, PIN_MAX = 8, PIN_MS = 2 * 3600 * 1000, HELP_M = 50, POS_FRESH_MS = 3 * 60000;
const PIN_KINDS = { meet: 'Gyülekező', danger: 'Veszély', loot: 'Zsákmány', look: 'Nézd meg' };

function setup(ctx) {
    const { io, activePlayers, haversine, sendNearby, notify, linkBetween, walkieMeters } = ctx;
    const parties = new Map();   // id -> { id, leader, members: [név], pins: [], at, off: { név: ms } }
    const partyOf = new Map();   // név -> party id
    const invites = new Map();   // meghívott -> { from, at }
    const linkCache = new Map(); // 'a|b' -> { at, linked }
    let seq = 0;

    const P = (name) => { const id = partyOf.get(name); return id ? parties.get(id) : null; };
    const pos = (n) => { const e = activePlayers[n]; return e && e.lat !== null && e.lat !== undefined && e.positionAt && Date.now() - e.positionAt < POS_FRESH_MS ? e : null; };
    const dist = (a, b) => (a && b ? haversine(a.lat, a.lng, b.lat, b.lng) : Infinity);
    const emitTo = (n, ev, d) => { const e = activePlayers[n]; if (e) io.to(e.socketId).emit(ev, d); };
    const mates = (name) => { const pt = P(name); return pt ? pt.members.filter(m => m !== name) : []; };
    const sameParty = (a, b) => { const id = partyOf.get(a); return !!id && id === partyOf.get(b); };
    // nyomkövetővel bárhonnan látjátok egymást (mindkettőnél kell)
    const tracked = (a, b) => { const ea = activePlayers[a], eb = activePlayers[b]; return sameParty(a, b) && !!(ea && eb && ea.hasTracker && eb.hasTracker); };

    function visibleTo(viewer, m) { // a társ helye kiadható-e a nézőnek
        const a = pos(viewer), b = pos(m); if (!a || !b) return false;
        return tracked(viewer, m) || dist(a, b) <= INVITE_M;
    }
    function stateFor(pt, me) {
        const now = Date.now();
        return {
            id: pt.id, leader: pt.leader, max: MAX, kinds: PIN_KINDS,
            members: pt.members.map(n => {
                const e = activePlayers[n];
                const vis = n === me || visibleTo(me, n);
                return { name: n, online: !!e, level: e ? e.level || 1 : null, avatar: e ? e.avatar : null,
                    hp: e && vis ? Math.round(e.hp ?? 0) : null, maxHp: e && vis ? Math.round(e.maxHp || 100) : null,
                    fight: !!(e && e.inCombat), dist: n !== me && vis ? Math.round(dist(pos(me), pos(n))) : null,
                    tracker: !!(e && e.hasTracker), walkie: !!(e && e.hasWalkie) };
            }),
            pins: pt.pins.filter(x => x.until > now && (x.by === me || x.to.includes(me))).map(x => ({ id: x.id, by: x.by, kind: x.kind, lat: x.lat, lng: x.lng, until: x.until }))
        };
    }
    function push(pt) { pt.members.forEach(n => emitTo(n, 'party_state', stateFor(pt, n))); }
    function refreshMaps(pt) { pt.members.forEach(n => { if (activePlayers[n]) sendNearby(n); }); }
    function removeMember(pt, name, why) {
        pt.members = pt.members.filter(m => m !== name); partyOf.delete(name); delete pt.off[name];
        pt.pins = pt.pins.filter(x => x.by !== name);
        emitTo(name, 'party_state', null);
        if (why) emitTo(name, 'party_msg', why);
        if (pt.members.length < 2) {
            pt.members.forEach(n => { partyOf.delete(n); emitTo(n, 'party_state', null); emitTo(n, 'party_msg', 'A party feloszlott.'); if (activePlayers[n]) sendNearby(n); });
            parties.delete(pt.id);
        } else {
            if (pt.leader === name) pt.leader = pt.members[0];
            pt.members.forEach(n => emitTo(n, 'party_msg', `${name} kilépett a partyból.`));
            push(pt); refreshMaps(pt);
        }
        if (activePlayers[name]) sendNearby(name);
    }

    function invite(me, target) {
        target = String(target || '');
        if (!target || target === me) return { error: 'Kit hívnál?' };
        const a = pos(me), b = pos(target);
        if (!activePlayers[target]) return { error: `${target} most nincs a Zónában.` };
        if (!a || !b) return { error: 'Nincs friss helyzet. Mozdulj egy kicsit, és próbáld újra!' };
        if (dist(a, b) > INVITE_M) return { error: `Partyba csak a közeledben lévőt hívhatod (${INVITE_M} m-en belül).` };
        const mine = P(me);
        if (mine && mine.members.includes(target)) return { error: `${target} már a partydban van.` };
        if (P(target)) return { error: `${target} már egy másik partyban van.` };
        if (mine && mine.members.length >= MAX) return { error: `Egy partyban legfeljebb ${MAX} túlélő lehet.` };
        const prev = invites.get(target);
        if (prev && prev.from === me && Date.now() - prev.at < 15000) return { error: 'Már elküldted a meghívót, várd meg a választ!' };
        invites.set(target, { from: me, at: Date.now() });
        emitTo(target, 'party_invite', { from: me });
        return { ok: true, message: `Partymeghívó elküldve: ${target}.` };
    }
    function answer(me, accept) {
        const inv = invites.get(me); invites.delete(me);
        if (!inv || Date.now() - inv.at > INVITE_MS) return { error: 'Ez a meghívó már lejárt.' };
        const from = inv.from;
        if (!accept) { emitTo(from, 'party_msg', `${me} nem kért a partyból.`); return { ok: true }; }
        if (!activePlayers[from]) return { error: `${from} közben kilépett.` };
        if (P(me)) return { error: 'Már egy partyban vagy. Előbb lépj ki belőle!' };
        if (dist(pos(me), pos(from)) > INVITE_M * 1.5) return { error: `Túl messze kerültetek egymástól. Menj közelebb ${from}-hoz, és kérj új meghívót!` };
        let pt = P(from);
        if (!pt) { pt = { id: 'p' + (++seq) + '_' + Date.now().toString(36), leader: from, members: [from], pins: [], at: Date.now(), off: {} }; parties.set(pt.id, pt); partyOf.set(from, pt.id); }
        if (pt.members.length >= MAX) return { error: 'A party közben megtelt.' };
        pt.members.push(me); partyOf.set(me, pt.id);
        pt.members.forEach(n => emitTo(n, 'party_msg', n === me ? `Beléptél ${from} partyjába.` : `${me} csatlakozott a partyhoz.`));
        push(pt); refreshMaps(pt);
        return { ok: true };
    }
    function leave(me) { const pt = P(me); if (!pt) return { error: 'Nem vagy partyban.' }; removeMember(pt, me, 'Kiléptél a partyból.'); return { ok: true }; }
    function kick(me, name) {
        const pt = P(me); if (!pt) return { error: 'Nem vagy partyban.' };
        if (pt.leader !== me) return { error: 'Csak a party vezetője küldhet el valakit.' };
        if (!pt.members.includes(name) || name === me) return { error: 'Nincs ilyen tag.' };
        removeMember(pt, name, `${me} elküldött a partyból.`); return { ok: true };
    }
    function pin(me, d) {
        const pt = P(me); if (!pt) return { error: 'Közös jelölőt csak partyban tehetsz le.' };
        const lat = Number(d && d.lat), lng = Number(d && d.lng);
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return { error: 'Hibás hely.' };
        const kind = PIN_KINDS[d.kind] ? d.kind : 'meet';
        const a = pos(me); if (!a) return { error: 'Nincs friss helyzeted. Mozdulj egy kicsit!' };
        if (dist(a, { lat, lng }) > 2000) return { error: 'Jelölőt legfeljebb 2 km-re tehetsz magadtól.' };
        const now = Date.now();
        pt.pins = pt.pins.filter(x => x.until > now);
        const mine = pt.pins.filter(x => x.by === me);
        if (mine.length >= 3) pt.pins = pt.pins.filter(x => x !== mine[0]); // tagonként a 3 legutóbbi marad
        if (pt.pins.length >= PIN_MAX) pt.pins.shift();
        const me_ = activePlayers[me];
        const to = [], missed = [];
        pt.members.filter(m => m !== me).forEach(m => {
            const e = activePlayers[m], b = pos(m);
            const d2 = dist(a, b);
            if (b && (d2 <= PIN_M || (me_ && me_.hasWalkie && e && e.hasWalkie && d2 <= walkieMeters))) to.push(m); else missed.push(m);
        });
        const p = { id: 'k' + (++seq), by: me, kind, lat, lng, at: now, until: now + PIN_MS, to };
        pt.pins.push(p);
        to.forEach(m => emitTo(m, 'party_msg', `${me} közös jelölőt tett le: ${PIN_KINDS[kind]}.`));
        push(pt);
        return { ok: true, message: `Jelölő letéve (${PIN_KINDS[kind]}).` + (missed.length ? ` Nem kapta meg: ${missed.join(', ')} (${PIN_M} m-en túl csak akkor, ha mindkettőtöknél van adó-vevő).` : '') };
    }
    function unpin(me, id) {
        const pt = P(me); if (!pt) return { error: 'Nem vagy partyban.' };
        const p = pt.pins.find(x => x.id === id); if (!p) return { ok: true };
        if (p.by !== me && pt.leader !== me) return { error: 'Csak a saját jelölődet veheted le.' };
        pt.pins = pt.pins.filter(x => x !== p); push(pt); return { ok: true };
    }

    // ---- a szerver hívja ----
    // harcba került: a társak értesítése (játékban üzenet, telefonra csak ha épp nincs nyitva a játék)
    function fightAlert(name, what) {
        mates(name).forEach(m => {
            if (activePlayers[m]) emitTo(m, 'party_alert', { name, text: `${name} harcba került: ${what}!` });
            else if (notify) notify(m, 'A partytársad bajban van', `${name} harcba került: ${what}.`);
        });
        const pt = P(name); if (pt) setTimeout(() => { if (parties.has(pt.id)) push(pt); }, 300);
    }
    async function linked(a, b) {
        const k = [a, b].sort().join('|'), c = linkCache.get(k);
        if (c && Date.now() - c.at < 10 * 60000) return c.linked;
        let l = null; try { l = linkBetween ? await linkBetween(a, b) : null; } catch (e) { l = null; }
        const v = !!(l && l.dev); linkCache.set(k, { at: Date.now(), linked: v });
        return v;
    }
    // közös kutatás: az épületnél álló, jogosult társak (külön eszköz, nem ugyanarról a böngészőről ismert fiók)
    async function helpersAt(name, building, distanceToBuilding) {
        const me = activePlayers[name]; if (!me) return [];
        const out = [];
        for (const m of mates(name)) {
            const e = activePlayers[m], b = pos(m);
            if (!e || !b || e.inCombat) continue;
            if (distanceToBuilding(b, building) > HELP_M) continue;
            if (!me.dev || !e.dev || me.dev === e.dev) continue;
            if (await linked(name, m)) continue;
            out.push(m);
        }
        return out;
    }
    // v0.1.179: KÖZÖS HARC – besegíthet-e a társ (partytárs, mindketten itt vannak 50 m-en belül, külön telefon, nem kapcsolódó fiók)
    async function canHelp(helper, fighter) {
        if (!sameParty(helper, fighter)) return 'Csak a partytársadnak segíthetsz.';
        const a = pos(helper), b = pos(fighter), ea = activePlayers[helper], eb = activePlayers[fighter];
        if (!a || !b || !ea || !eb) return 'Nem látom, hol vagytok. Várj egy kicsit.';
        if (haversine(a.lat, a.lng, b.lat, b.lng) > HELP_M) return `Ehhez legfeljebb ${HELP_M} m-re kell lenned tőle.`;
        if (!ea.dev || !eb.dev || ea.dev === eb.dev || await linked(helper, fighter)) return 'Ugyanarról a készülékről nem segíthetsz magadnak.';
        return null;
    }
    function onDisconnect(name) { const pt = P(name); if (pt) { pt.off[name] = Date.now(); push(pt); } }
    function onConnect(name) { const pt = P(name); if (pt) { delete pt.off[name]; setTimeout(() => { if (parties.has(pt.id)) { push(pt); refreshMaps(pt); } }, 1500); } }
    function tick() {
        const now = Date.now();
        for (const [k, v] of invites) if (now - v.at > INVITE_MS) invites.delete(k);
        for (const pt of [...parties.values()]) {
            for (const n of [...pt.members]) if (!activePlayers[n] && pt.off[n] && now - pt.off[n] > OFFLINE_DROP_MS) removeMember(pt, n, null);
            if (!parties.has(pt.id)) continue;
            pt.pins = pt.pins.filter(x => x.until > now);
            push(pt); refreshMaps(pt);
        }
    }
    const timer = process.env.SG_NO_TIMERS ? null : setInterval(tick, 8000);

    function attach(socket) {
        const me = socket.data.username;
        const res = (r) => { if (r && r.error) socket.emit('party_msg', r.error); else if (r && r.message) socket.emit('party_msg', r.message); };
        const on = (ev, fn) => socket.on(ev, (d) => { try { res(fn(d || {})); } catch (e) { console.error('Party hiba:', e.message); } });
        on('party_invite', (d) => invite(me, d.name));
        on('party_answer', (d) => answer(me, !!d.accept));
        on('party_leave', () => leave(me));
        on('party_kick', (d) => kick(me, String(d.name || '')));
        on('party_pin', (d) => pin(me, d));
        on('party_unpin', (d) => unpin(me, String(d.id || '')));
        on('party_get', () => { const pt = P(me); socket.emit('party_state', pt ? stateFor(pt, me) : null); return null; });
        onConnect(me);
    }
    return { attach, canHelp, sameParty, tracked, partyOf: (n) => partyOf.get(n) || null, mates, fightAlert, helpersAt, onDisconnect, tick, stop: () => timer && clearInterval(timer),
        _parties: parties, INVITE_M, HELP_M, PIN_KINDS };
}
module.exports = { setup };
