// npcs-server.js – NPC-K ÉS MEGBÍZÁSAIK a szerveren (v0.1.110). Az adatok és a szövegek: public/js/npcs.js
// Játékosállapot (playerData.npc):
//   a:     { npc: { r, i, s, n, t, lat, lng } }  – folyamatban lévő megbízások (r: 0 történet / 1 ismétlődő, i: sorszám, s: lépés, n: haladás)
//   story: { npc: n }                            – hányadik történet-megbízásnál tart
//   rep:   { npc: időpont }                       – mikortól kérhet újra ismétlődő megbízást
//   rc:    { npc: n }                             – az ismétlődő megbízások sorszáma (körbe jár)
// A halál után új túlélő indul: a szereplők nem ismerik (az állapot nem öröklődik).
const N = require('./public/js/npcs');

function setup(ctx) {
    const { withPlayer, getBuilding, activePlayers, itemDatabase, SurvivalBuildings, sendPlayerState, countItem, removeItem, addItem, giveItem,
        grantXp, queueNotice, distanceMeters, capacityMessages, positionMaxAgeMs, streetPointsAround, offsetPoint } = ctx;
    const log = ctx.log || (() => { });
    const now = () => Date.now();
    const num = (v, d) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
    const nameOf = (k) => (itemDatabase[k] ? itemDatabase[k].name : k);
    const freshPos = (u) => { const e = activePlayers[u]; return e && e.lat !== null && e.lat !== undefined && e.positionAt && now() - e.positionAt <= positionMaxAgeMs ? e : null; };
    const traderAt = (b) => SurvivalBuildings.traderAt(b);

    function normalize(raw) {
        const r = raw && typeof raw === 'object' ? raw : {};
        const out = { a: {}, story: {}, rep: {}, rc: {} };
        Object.keys(N.NPCS).forEach(k => {
            const q = r.a && r.a[k];
            if (q && typeof q === 'object' && N.questOf(k, { r: q.r ? 1 : 0, i: Math.floor(num(q.i, -1)) })) {
                out.a[k] = { r: q.r ? 1 : 0, i: Math.floor(num(q.i, 0)), s: Math.max(0, Math.floor(num(q.s, 0))), n: Math.max(0, num(q.n, 0)), t: num(q.t, now()),
                    lat: Number.isFinite(q.lat) ? q.lat : null, lng: Number.isFinite(q.lng) ? q.lng : null };
            }
            if (r.story && r.story[k]) out.story[k] = Math.max(0, Math.floor(num(r.story[k], 0)));
            if (r.rep && r.rep[k]) out.rep[k] = num(r.rep[k], 0);
            if (r.rc && r.rc[k]) out.rc[k] = Math.max(0, Math.floor(num(r.rc[k], 0)));
        });
        return out;
    }
    const state = (p) => { if (!p.npc || !p.npc.a) p.npc = normalize(p.npc); return p.npc; };

    // Mit ajánl most a szereplő? { ref } vagy { wait: ms } vagy { lvl } vagy null
    function offerFor(p, npc) {
        const st = state(p);
        if (st.a[npc]) return null;
        const si = st.story[npc] || 0, story = N.STORY[npc] || [];
        if (si < story.length) return (p.level || 1) >= (story[si].lvl || 1) ? { ref: { r: 0, i: si } } : { lvl: story[si].lvl };
        const rep = N.REPEAT[npc] || [];
        if (!rep.length) return null;
        if (now() < (st.rep[npc] || 0)) return { wait: st.rep[npc] - now() };
        return { ref: { r: 1, i: (st.rc[npc] || 0) % rep.length } };
    }

    // Jelen van-e a szereplő: állandónál egy hozzá illő épület mellett állsz, vándornál a vándor mellett
    async function presence(username, npc, d) {
        const n = N.NPCS[npc]; if (!n) return { error: 'Ismeretlen szereplő.' };
        const e = freshPos(username); if (!e) return { error: 'Várd meg a friss GPS pozíciót!' };
        if (n.wander) {
            const w = wanderers.get(username), cur = w && w.w;
            if (!cur || cur.npc !== npc || cur.id !== d.wid || cur.until < now()) return { error: `${n.name} már továbbállt.` };
            const dist = distanceMeters(e, cur);
            if (dist > N.RANGE + 15) return { error: `Menj közelebb! (${Math.round(dist)} m)` };
            return { e };
        }
        if (typeof d.buildingId !== 'string' || !SurvivalBuildings.parseBuildingId(d.buildingId)) return { error: 'Ismeretlen hely.' };
        let b; try { b = await getBuilding(d.buildingId); } catch (err) { return { error: 'A hely most nem érhető el.' }; }
        if (!b || !N.atPlace(npc, b, traderAt)) return { error: `Itt nincs ${n.name}.` };
        const dist = SurvivalBuildings.distanceToBuilding(e, b);
        if (dist > N.RANGE + 15) return { error: `Menj közelebb! (${Math.round(dist)} m)` };
        return { e, b };
    }

    // A megbízás vége: jutalom (állandónál csak ha elfér; vándornál ami nem fér el, a földre kerül)
    function finish(p, username, npc, force) {
        const st = state(p), q = st.a[npc], quest = q && N.questOf(npc, q);
        if (!quest) return { error: 'Nincs ilyen megbízásod.' };
        const R = quest.reward || {}, items = Object.entries(R.items || {});
        if (!force && items.length) {
            const trial = JSON.parse(JSON.stringify(p));
            for (const [k, n] of items) { const r = addItem(trial, k, n); if (!r.ok) return { error: `${capacityMessages[r.reason] || 'Nincs hely.'} Csinálj helyet, és utána vedd át a jutalmat.` }; }
        }
        const got = [];
        if (R.money) { p.money = Math.floor(num(p.money, 0)) + R.money; got.push(`${R.money * 100} Ft`); }
        items.forEach(([k, n]) => { const w = giveItem(p, k, n, N.NPCS[npc].name, username); got.push(`${n > 1 ? n + ' ' : ''}${nameOf(k)}${w === 'rescue' ? ' (a földön, mert nem fért el)' : ''}`); });
        const levels = R.xp ? grantXp(p, R.xp) : 0;
        if (R.xp) got.unshift(`+${R.xp} XP`);
        if (q.r) { st.rep[npc] = now() + N.REPEAT_HOURS * 3600000; st.rc[npc] = (st.rc[npc] || 0) + 1; } else st.story[npc] = (st.story[npc] || 0) + 1;
        delete st.a[npc];
        log('npc_done', username, { npc, q: quest.key, r: q.r });
        return { levels, text: `${N.NPCS[npc].name}: „${quest.done}” Kaptál: ${got.join(', ')}.` };
    }

    // Lépés kész: tovább a következőre; ha mind kész, állandónál "vissza a megbízóhoz", vándornál azonnal jutalom
    function advance(p, username, npc, notes, inPerson) {
        const st = state(p), q = st.a[npc], quest = N.questOf(npc, q);
        q.s += 1; q.n = 0;
        const n = N.NPCS[npc];
        if (q.s < quest.steps.length) { notes.push(`${quest.title}: következik – ${N.stepText(quest.steps[q.s], nameOf)}.`); return; }
        if (n.wander && !inPerson) { const f = finish(p, username, npc, true); if (f.text) notes.push(`${n.name} megtalált. ${f.text}`); return; }
        if (!inPerson) notes.push(`${quest.title}: kész! Menj vissza ${n.to} (${n.place}) a jutalomért.`);
    }
    const ready = (p, npc) => { const q = state(p).a[npc], quest = q && N.questOf(npc, q); return !!(quest && q.s >= quest.steps.length); };

    // Zóna-esemény (a questEvent hívja, a játékos sorában): az aktív "ev" lépések haladása
    function onEvent(p, username, kind, data) {
        if (!p || p.dead || !p.npc || !p.npc.a) return false;
        const st = state(p), notes = [];
        let changed = false;
        const groups = kind === 'loot' && data && data.type ? ((SurvivalBuildings.typeInfo(data.type) || {}).groups || []) : [];
        Object.keys(st.a).forEach(npc => {
            const q = st.a[npc], quest = N.questOf(npc, q), step = quest && quest.steps[q.s];
            if (!step || step.t !== 'ev' || step.kind !== kind) return;
            if (step.groups && !step.groups.some(g => groups.includes(g))) return;
            if (kind === 'win' && data && data.animal && !step.enemies) return; // a vad nem ellenség
            if (step.enemies && !(data && step.enemies.includes(data.enemy))) return;
            if (step.animals && !(data && step.animals.includes(data.enemy))) return;
            if (step.night && !(data && data.night)) return;
            const add = kind === 'move' ? Math.max(0, num(data && data.meters, 0)) : Math.max(1, Math.floor(num(data && data.count, 1)));
            if (!add) return;
            q.n = Math.min(step.n, q.n + add); changed = true;
            if (q.n >= step.n) advance(p, username, npc, notes);
        });
        notes.forEach(t => queueNotice(username, '💬 ' + t));
        return changed;
    }

    // ---------- vándorok (csak memóriában, mint a kóborlók) ----------
    const wanderers = new Map(); // játékos -> { w: { id, npc, lat, lng, until }, check, pause }
    let wseq = 0;
    function wanderCandidates(p) {
        const st = state(p), out = [];
        N.WANDERERS.forEach(k => {
            const q = st.a[k], quest = q && N.questOf(k, q), step = quest && quest.steps[q.s];
            if (step && step.t === 'bring') { out.push([k, 3]); return; } // vár rád valamivel: hamarabb jön
            if (q) return; // a többi lépés nélküle is megy
            const off = offerFor(p, k); if (off && off.ref) out.push([k, 1]);
        });
        return out;
    }

    function attach(socket, username) {
        const reply = (r) => socket.emit('npc_result', r);
        const guard = (fn) => (d) => { Promise.resolve(fn(d && typeof d === 'object' ? d : {})).catch(err => { console.error('NPC hiba:', err); reply({ error: 'Hiba történt.' }); }); };
        const act = async (fn) => {
            const r = await withPlayer(username, (p) => {
                if (p.dead) return { save: false, error: 'Halott karakterrel ezt nem teheted.' };
                if (p.combat) return { save: false, error: 'Harc közben ezt nem teheted!' };
                return fn(p);
            });
            if (!r) return;
            if (r.result.error) return reply({ error: r.result.error });
            sendPlayerState(username, r.p);
            reply({ success: true, message: r.result.message, npc: r.result.npc, leveledUp: r.result.leveledUp });
        };
        const okNpc = (k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(N.NPCS, k);

        // Beszélgetés: ha egy másik megbízó ide küldött (visit lépés), az itt teljesül
        socket.on('npc_talk', guard(async (d) => {
            if (!okNpc(d.npc)) return;
            const pr = await presence(username, d.npc, d); if (pr.error) return reply({ error: pr.error, npc: d.npc });
            await act((p) => {
                const st = state(p), notes = [];
                Object.keys(st.a).forEach(k => {
                    const q = st.a[k], quest = N.questOf(k, q), step = quest && quest.steps[q.s];
                    if (!step || step.t !== 'visit' || step.npc !== d.npc) return;
                    if (q.lat === null || distanceMeters(pr.e, { lat: q.lat, lng: q.lng }) < step.dist) { notes.push(`${quest.title}: ez túl közel van (legalább ${N.fmtKm(step.dist)} kell attól, ahol a megbízást kaptad).`); return; }
                    advance(p, username, k, notes);
                });
                if (!notes.length) return { save: false, npc: d.npc };
                return { message: notes.join(' '), npc: d.npc };
            });
        }));

        socket.on('npc_accept', guard(async (d) => {
            if (!okNpc(d.npc)) return;
            const pr = await presence(username, d.npc, d); if (pr.error) return reply({ error: pr.error, npc: d.npc });
            await act((p) => {
                const off = offerFor(p, d.npc);
                if (!off || !off.ref) return { save: false, error: off && off.lvl ? `Ehhez legalább ${off.lvl}. szint kell.` : 'Most nincs megbízás.' };
                const quest = N.questOf(d.npc, off.ref);
                state(p).a[d.npc] = { r: off.ref.r, i: off.ref.i, s: 0, n: 0, t: now(), lat: pr.e.lat, lng: pr.e.lng };
                log('npc_take', username, { npc: d.npc, q: quest.key, r: off.ref.r });
                return { message: `Új megbízás: ${quest.title}. ${N.stepText(quest.steps[0], nameOf)}.`, npc: d.npc };
            });
        }));

        // Átadás / jelentés: a "hozd el" lépés tárgyai, és ha minden kész, a jutalom
        socket.on('npc_turnin', guard(async (d) => {
            if (!okNpc(d.npc)) return;
            const pr = await presence(username, d.npc, d); if (pr.error) return reply({ error: pr.error, npc: d.npc });
            await act((p) => {
                const st = state(p), q = st.a[d.npc], quest = q && N.questOf(d.npc, q);
                if (!quest) return { save: false, error: 'Nincs tőle megbízásod.' };
                const notes = [];
                const step = quest.steps[q.s];
                if (step && step.t === 'bring') {
                    const miss = Object.entries(step.items).filter(([k, n]) => countItem(p, k) < n);
                    if (miss.length) return { save: false, error: 'Még hiányzik: ' + miss.map(([k, n]) => `${n - countItem(p, k)} ${nameOf(k)}`).join(', ') + '.' };
                    Object.entries(step.items).forEach(([k, n]) => removeItem(p, k, n));
                    advance(p, username, d.npc, notes, true);
                    if (N.NPCS[d.npc].wander) { const w = wanderers.get(username); if (w && w.w && !st.a[d.npc]) w.w.until = Math.min(w.w.until, now() + 3 * 60000); }
                } else if (!ready(p, d.npc)) return { save: false, error: 'Ezzel még nem végeztél: ' + N.stepText(step, nameOf) + '.' };
                let levels = 0;
                if (ready(p, d.npc)) {
                    const f = finish(p, username, d.npc, false);
                    if (f.error) { if (notes.length) return { message: notes.join(' ') + ' ' + f.error, npc: d.npc }; return { save: false, error: f.error }; }
                    levels = f.levels; notes.length = 0; notes.push(f.text);
                }
                return { message: notes.join(' '), npc: d.npc, leveledUp: levels > 0 };
            });
        }));

        socket.on('npc_abandon', guard(async (d) => {
            if (!okNpc(d.npc)) return;
            await act((p) => {
                const st = state(p), q = st.a[d.npc], quest = q && N.questOf(d.npc, q);
                if (!quest) return { save: false, error: 'Nincs tőle megbízásod.' };
                delete st.a[d.npc];
                if (q.r) st.rep[d.npc] = now() + 2 * 3600000; // ismétlődőnél 2 óra múlva kérhetsz újat
                log('npc_drop', username, { npc: d.npc, q: quest.key });
                return { message: `Feladtad: ${quest.title}.${q.r ? '' : ' Később újra elvállalhatod.'}`, npc: d.npc };
            });
        }));

        socket.on('wanderers_near', guard(async () => {
            const e = freshPos(username); if (!e) return;
            const t = now(), here = { lat: e.lat, lng: e.lng };
            const ws = wanderers.get(username) || { w: null, check: 0, pause: 0 };
            if (ws.w && (ws.w.until < t || distanceMeters(here, ws.w) > 2000)) { ws.w = null; ws.pause = t + (N.WANDER.PAUSE_H[0] + Math.random() * (N.WANDER.PAUSE_H[1] - N.WANDER.PAUSE_H[0])) * 3600000; }
            if (!ws.w && t >= ws.pause && t >= ws.check) {
                ws.check = t + N.WANDER.CHECK_MIN * 60000;
                const r = await withPlayer(username, (p) => ({ save: false, lvl: p.level || 1, busy: !!(p.dead || p.combat), cand: wanderCandidates(p) }));
                const info = r && r.result;
                if (info && !info.busy && info.lvl >= N.WANDER.MIN_LEVEL && info.cand.length) {
                    const pri = info.cand.filter(c => c[1] > 1), pool = pri.length ? pri : info.cand;
                    if (Math.random() < (pri.length ? Math.min(0.9, N.WANDER.CHANCE * 2) : N.WANDER.CHANCE)) {
                        const npc = pool[Math.floor(Math.random() * pool.length)][0];
                        let lat, lng;
                        try {
                            const pts = (await streetPointsAround(e.lat, e.lng)).filter(pt => { const dd = distanceMeters(here, { lat: pt[0], lng: pt[1] }); return dd >= N.WANDER.DIST[0] && dd <= N.WANDER.DIST[1]; });
                            if (pts.length) { const s0 = pts[Math.floor(Math.random() * pts.length)]; [lat, lng] = offsetPoint(s0[0], s0[1], Math.random() * 10, Math.random() * Math.PI * 2); }
                        } catch (err) { /* utcák nélkül is megy */ }
                        if (lat === undefined) [lat, lng] = offsetPoint(e.lat, e.lng, N.WANDER.DIST[0] + Math.random() * (N.WANDER.DIST[1] - N.WANDER.DIST[0]), Math.random() * Math.PI * 2);
                        ws.w = { id: 'w' + (++wseq) + '_' + Math.floor(Math.random() * 1e6).toString(36), npc, lat, lng, until: t + N.WANDER.LIFETIME_MIN * 60000 };
                        log('npc_wander', username, { npc });
                    }
                }
            }
            wanderers.set(username, ws);
            socket.emit('wanderers_data', { w: ws.w && ws.w.until > t ? { id: ws.w.id, npc: ws.w.npc, lat: ws.w.lat, lng: ws.w.lng, until: ws.w.until } : null });
        }));
    }

    return { attach, onEvent, normalize, offerFor, wanderers };
}

module.exports = { setup };
