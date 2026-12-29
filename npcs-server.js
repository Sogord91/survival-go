// npcs-server.js – NPC-K ÉS MEGBÍZÁSAIK a szerveren (v0.1.110). Az adatok és a szövegek: public/js/npcs.js
// Játékosállapot (playerData.npc):
//   a:     { npc: { r, i, s, n, t, lat, lng } }  – folyamatban lévő megbízások (r: 0 történet / 1 ismétlődő, i: sorszám, s: lépés, n: haladás)
//   story: { npc: n }                            – hányadik történet-megbízásnál tart
//   rep:   { npc: időpont }                       – mikortól kérhet újra ismétlődő megbízást
//   rc:    { npc: n }                             – az ismétlődő megbízások sorszáma (körbe jár)
//   tr:    { npc: pont }                          – bizalom (v0.1.129); az a[npc].k: a bizalmi szint az elvállaláskor
// A halál után új túlélő indul: a szereplők nem ismerik (az állapot nem öröklődik).
const N = require('./public/js/npcs');
const Market = require('./market'); // az adomány értékéhez (v0.1.134)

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
        const out = { a: {}, story: {}, rep: {}, rc: {}, tr: {} };
        Object.keys(N.NPCS).forEach(k => {
            const q = r.a && r.a[k];
            if (q && typeof q === 'object' && N.questOf(k, { r: q.r ? 1 : 0, i: Math.floor(num(q.i, -1)), g: q.g ? 1 : 0 })) {
                out.a[k] = { r: q.r ? 1 : 0, i: Math.floor(num(q.i, 0)), s: Math.max(0, Math.floor(num(q.s, 0))), n: Math.max(0, num(q.n, 0)), t: num(q.t, now()),
                    lat: Number.isFinite(q.lat) ? q.lat : null, lng: Number.isFinite(q.lng) ? q.lng : null };
                const kk = Math.max(0, Math.min(N.TRUST.MAX, Math.floor(num(q.k, 0)))); if (kk && out.a[k].r) out.a[k].k = kk;
                if (q.g && out.a[k].r) { out.a[k].g = 1; out.a[k].d = Math.max(0, Math.min(999, Math.floor(num(q.d, 0)))); }
            }
            if (r.tr && r.tr[k]) out.tr[k] = Math.max(0, Math.floor(num(r.tr[k], 0)));
            if (r.story && r.story[k]) out.story[k] = Math.max(0, Math.floor(num(r.story[k], 0)));
            if (r.rep && r.rep[k]) out.rep[k] = num(r.rep[k], 0);
            if (r.rc && r.rc[k]) out.rc[k] = Math.max(0, Math.floor(num(r.rc[k], 0)));
            if (r.dv && r.dv[k] && typeof r.dv[k].d === 'string') (out.dv = out.dv || {})[k] = { d: r.dv[k].d, v: Math.max(0, num(r.dv[k].v, 0)), p: Math.max(0, Math.floor(num(r.dv[k].p, 0))) };
            if (r.dc && r.dc[k] && typeof r.dc[k].d === 'string') (out.dc = out.dc || {})[k] = { d: r.dc[k].d, n: Math.max(0, Math.floor(num(r.dc[k].n, 0))) };
        });
        return out;
    }
    const state = (p) => { if (!p.npc || !p.npc.a) p.npc = normalize(p.npc); return p.npc; };
    // v0.1.129: "any:<típus>" = bármilyen ilyen típusú tárgy a hátizsákból (a festett/skines darabot nem adjuk oda)
    const anyKeys = (p, k) => { const t = k.slice(4); return [...new Set((p.inventory || []).filter(sl => sl && !sl.skin && itemDatabase[sl.key] && itemDatabase[sl.key].type === t).map(sl => sl.key))]; };
    const cnt = (p, k) => k.slice(0, 4) === 'any:' ? anyKeys(p, k).reduce((a, key) => a + (p.inventory || []).filter(sl => sl && sl.key === key && !sl.skin).reduce((b, sl) => b + (sl.count || 1), 0), 0) : countItem(p, k);
    const rem = (p, k, n) => { if (k.slice(0, 4) !== 'any:') return removeItem(p, k, n); for (const key of anyKeys(p, k)) { if (n <= 0) break; const have = (p.inventory || []).filter(sl => sl && sl.key === key && !sl.skin).reduce((b, sl) => b + (sl.count || 1), 0); const take = Math.min(have, n); if (take) { removeItem(p, key, take); n -= take; } } };

    // Mit ajánl most a szereplő? { ref } vagy { wait: ms } vagy { lvl } vagy null
    function offerFor(p, npc) {
        const st = state(p);
        if (st.a[npc]) return null;
        const si = st.story[npc] || 0, story = N.STORY[npc] || [];
        if (si < story.length) return (p.level || 1) >= (story[si].lvl || 1) ? { ref: { r: 0, i: si } } : { lvl: story[si].lvl };
        if (!N.WISH[npc] && !(N.REPEAT[npc] || []).length) return null;
        if (now() < (st.rep[npc] || 0)) return { wait: st.rep[npc] - now() };
        // v0.1.129: folyamatosan jönnek a változatos megbízások, a bizalmi szinthez méretezve; a nap sokadik kevesebb XP-t és pénzt ér
        const dc = (st.dc && st.dc[npc]) || {}, today = N.dayKey(now()), done = dc.d === today ? dc.n : 0;
        const k = N.trustLevel(st.tr[npc] || 0), ref = { r: 1, g: 1, i: st.rc[npc] || 0, d: done };
        if (k) ref.k = k;
        return { ref };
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
        // v0.1.129: bizalom (csak az állandó szereplőknél) és magasabb szinten ajándék
        let trustTxt = '';
        {
            const before = N.trustLevel(st.tr[npc] || 0), k = q.r ? (q.k || 0) : before;
            if (q.r && (q.d || 0) < 5 && N.TRUST.gift(k) && Math.random() < N.TRUST.gift(k)) {
                const pool = (N.GIFTS[npc] || []).filter(g => g[2] <= k && (itemDatabase[g[0]] || (g[0][0] === '@' && ctx.giveKey && ctx.giveKey.ok !== false)));
                const g0 = pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
                if (g0 && g0[0][0] === '@') { if (ctx.giveKey && ctx.giveKey(username, g0[0].slice(1), N.NPCS[npc].name)) got.push('ajándékba: Láda kulcs (a Gyűjteményben)'); else { const w = giveItem(p, 'crate_survival', 1, N.NPCS[npc].name, username); got.push(`ajándékba: ${nameOf('crate_survival')}${w === 'rescue' ? ' (a földön, mert nem fért el)' : ''}`); } }
                else if (pool.length) { const g = g0; const w = giveItem(p, g[0], g[1], N.NPCS[npc].name, username); got.push(`ajándékba: ${g[1] > 1 ? g[1] + ' ' : ''}${nameOf(g[0])}${w === 'rescue' ? ' (a földön, mert nem fért el)' : ''}`); log('npc_gift', username, { npc, item: g[0], n: g[1] }); }
            }
            st.tr[npc] = (st.tr[npc] || 0) + N.TRUST.PER; // a bizalom mindig ugyanannyi (v0.1.129)
            const after = N.trustLevel(st.tr[npc]);
            if (after > before) { trustTxt = ` Bizalom: ${N.TRUST.TITLES[after].toLowerCase()} (${after}. szint)! ${N.NPCS[npc].name} ezután nagyobb megbízásokat ad, és többet is fizet értük.`; log('npc_trust', username, { npc, level: after }); }
            // v0.1.129: Szilvánusz atya áldása a legmagasabb bizalmi szinten (egyszerre egy; a halállal elfogy)
            if (npc === N.BLESS.npc && after >= N.BLESS.level && !(p.blessing > 0)) { p.blessing = 1; trustTxt += ` ${N.NPCS[npc].name} megáldott: ha meghalsz, a holmid közelebb marad, nem kopik, és senki nem őrzi.`; log('npc_blessing', username, { npc }); }
        }
        if (q.r && q.g) { // v0.1.129: napi számláló, rövid szünet a következőig
            const today = N.dayKey(now()); st.dc = st.dc || {};
            const dc = st.dc[npc] && st.dc[npc].d === today ? st.dc[npc] : { d: today, n: 0 }; dc.n++; st.dc[npc] = dc;
            st.rep[npc] = now() + N.DAILY.GAP_MIN * 60000; st.rc[npc] = (st.rc[npc] || 0) + 1;
        } else if (q.r) { st.rep[npc] = now() + N.TRUST.WAIT_H * 3600000; st.rc[npc] = (st.rc[npc] || 0) + 1; } else st.story[npc] = (st.story[npc] || 0) + 1;
        delete st.a[npc];
        log('npc_done', username, { npc, q: quest.key, r: q.r });
        return { levels, text: `${N.NPCS[npc].name}: „${quest.done}” Kaptál: ${got.join(', ')}.${trustTxt}` };
    }

    // v0.1.134: bizalmi pont jóváírása (adomány): szintlépés és áldás ugyanúgy, mint a megbízásnál
    function addTrust(p, username, npc, pts) {
        const st = state(p), before = N.trustLevel(st.tr[npc] || 0);
        st.tr[npc] = (st.tr[npc] || 0) + pts;
        const after = N.trustLevel(st.tr[npc]); let txt = '';
        if (after > before) { txt = ` Bizalom: ${N.TRUST.TITLES[after].toLowerCase()} (${after}. szint)! ${N.NPCS[npc].name} ezután nagyobb megbízásokat ad, és többet is fizet értük.`; log('npc_trust', username, { npc, level: after }); }
        if (npc === N.BLESS.npc && after >= N.BLESS.level && !(p.blessing > 0)) { p.blessing = 1; txt += ` ${N.NPCS[npc].name} megáldott: ha meghalsz, a holmid közelebb marad, nem kopik, és senki nem őrzi.`; log('npc_blessing', username, { npc }); }
        return txt;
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
        if (kind === 'fight') { // v0.2: a "harc nélkül" séta elölről kezdődik, ha harcba keveredtél
            Object.keys(st.a).forEach(npc => { const q = st.a[npc], quest = N.questOf(npc, q), step = quest && quest.steps[q.s];
                if (step && step.t === 'ev' && step.kind === 'move' && step.noCombat && q.n > 0) { q.n = 0; changed = true; notes.push(`${N.NPCS[npc].name}: harcba keveredtél, a csendes utat elölről kell kezdened.`); } });
            notes.forEach(t => queueNotice(username, '💬 ' + t));
            return changed;
        }
        Object.keys(st.a).forEach(npc => {
            const q = st.a[npc], quest = N.questOf(npc, q), step = quest && quest.steps[q.s];
            if (!step || step.t !== 'ev' || step.kind !== kind) return;
            if (step.groups && !step.groups.some(g => groups.includes(g))) return;
            if (kind === 'win' && data && data.animal && !step.enemies) return; // a vad nem ellenség
            if (step.enemies && !(data && step.enemies.includes(data.enemy))) return;
            if (step.animals && !(data && step.animals.includes(data.enemy))) return;
            if (step.night && !(data && data.night)) return;
            if (step.minDist && !(data && Number.isFinite(data.lat) && Number.isFinite(q.lat) && distanceMeters({ lat: data.lat, lng: data.lng }, { lat: q.lat, lng: q.lng }) >= step.minDist)) { if (kind === 'bank' && step.need && cnt(p, step.need) > 0) notes.push(`${N.NPCS[npc].name}: ez a bank túl közel van. Legalább ${N.fmtKm(step.minDist)}-re kell vinned a csomagot onnan, ahol elvállaltad.`); return; } // v0.2
            if (step.need && cnt(p, step.need) < 1) return; // v0.2: a tárgynak nálad kell lennie
            if (step.need) rem(p, step.need, 1); // v0.2: leadod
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
                if (quest.give) { // v0.2: a megbízás tárgyat ad (pl. lepecsételt csomag)
                    const trial = { ...p, inventory: (p.inventory || []).map(s => ({ ...s })) };
                    for (const [k, n] of Object.entries(quest.give)) { const r = addItem(trial, k, n); if (!r.ok) return { save: false, error: `${capacityMessages[r.reason] || 'Nincs hely.'} Csinálj helyet a csomagnak.` }; }
                    Object.entries(quest.give).forEach(([k, n]) => addItem(p, k, n));
                }
                state(p).a[d.npc] = { r: off.ref.r, i: off.ref.i, s: 0, n: 0, t: now(), lat: pr.e.lat, lng: pr.e.lng };
                if (off.ref.k) state(p).a[d.npc].k = off.ref.k; // v0.1.129: a megbízás mérete rögzül az elvállaláskor
                if (off.ref.g) { state(p).a[d.npc].g = 1; state(p).a[d.npc].d = off.ref.d || 0; }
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
                    const miss = Object.entries(step.items).filter(([k, n]) => cnt(p, k) < n);
                    if (miss.length) return { save: false, error: 'Még hiányzik: ' + miss.map(([k, n]) => `${n - cnt(p, k)} ${N.anyName(k) || nameOf(k)}`).join(', ') + '.' };
                    Object.entries(step.items).forEach(([k, n]) => rem(p, k, n));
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

        // v0.1.134: adomány egy állandó szereplőnek – list: [{ idx, key, count }]
        socket.on('npc_donate', guard(async (d) => {
            const D = N.DONATE; if (!D.npcs.includes(d.npc)) return;
            const pr = await presence(username, d.npc, d); if (pr.error) return reply({ error: pr.error, npc: d.npc });
            const list = Array.isArray(d.list) ? d.list.slice(0, 120) : [];
            if (!list.length) return reply({ error: 'Válaszd ki, mit adományozol.', npc: d.npc });
            await act((p) => {
                const seen = new Set(); let value = 0, pieces = 0; const names = [];
                list.map(x => ({ idx: Math.floor(Number(x && x.idx)), key: String(x && x.key || ''), count: Math.floor(num(x && x.count, 1)) }))
                    .filter(x => Number.isInteger(x.idx) && !seen.has(x.idx) && seen.add(x.idx))
                    .sort((a, b) => b.idx - a.idx).forEach(x => {
                        const s = (p.inventory || [])[x.idx]; if (!s || s.key !== x.key || x.key === 'baby_rattle') return;
                        const it = itemDatabase[s.key]; if (!it || it.type === 'event' || it.ornament || it.questItem) return;
                        const n = Math.max(1, Math.min(s.count || 1, x.count));
                        const v = Math.max(0, Number(Market.valueOf(itemDatabase, s)) || 0) * n; // darabár × darab
                        s.count -= n; if (s.count <= 0) p.inventory.splice(x.idx, 1);
                        value += v; pieces += n; names.push(`${it.name}${n > 1 ? ` ×${n}` : ''}`);
                    });
                if (!pieces) return { save: false, error: 'Ezeket nem tudod adományozni.' };
                const st = state(p), today = N.dayKey(now());
                st.dv = st.dv && typeof st.dv === 'object' && !st.dv.d ? st.dv : {};
                const dv = st.dv[d.npc] && st.dv[d.npc].d === today ? st.dv[d.npc] : { d: today, v: 0, p: 0 };
                dv.v += value;
                const pts = Math.max(0, Math.min(D.DAY_PTS, Math.floor(dv.v / D.PER)) - dv.p);
                dv.p += pts; st.dv[d.npc] = dv;
                const tt = pts ? addTrust(p, username, d.npc, pts) : '';
                log('npc_donate', username, { pieces, value, pts });
                const nm = N.NPCS[d.npc].name;
                // v0.1.143: mindig kiírjuk, mennyit ért az adomány, és mennyi kell még a következő bizalmi ponthoz
                const fFt = (u) => `${Math.round(u * 100).toLocaleString('hu-HU')} Ft`;
                const nextNeed = dv.p < D.DAY_PTS ? (dv.p + 1) * D.PER - dv.v : 0;
                const progress = pts ? ` +${pts} bizalom.` : dv.p >= D.DAY_PTS ? ` Mára már megkaptad tőle a teljes bizalmat az adományokért (${D.DAY_PTS} pont), de a holmit szívesen fogadja.`
                    : ` Ez még nem elég egy bizalmi ponthoz: 1 pont ${fFt(D.PER)} értékű adományért jár, a következőhöz még kb. ${fFt(Math.max(1, nextNeed))} kell ma.`;
                return { message: `${nm}: „${D.thanks[d.npc] || 'Köszönöm.'}” Odaadtad: ${names.slice(0, 4).join(', ')}${names.length > 4 ? ` és még ${names.length - 4} tétel` : ''} (${fFt(value)} értékben).${progress}${tt}`, npc: d.npc };
            });
        }));

        socket.on('npc_abandon', guard(async (d) => {
            if (!okNpc(d.npc)) return;
            await act((p) => {
                const st = state(p), q = st.a[d.npc], quest = q && N.questOf(d.npc, q);
                if (!quest) return { save: false, error: 'Nincs tőle megbízásod.' };
                delete st.a[d.npc];
                if (q.r && q.g) { st.rep[d.npc] = now() + 10 * 60000; st.rc[d.npc] = (st.rc[d.npc] || 0) + 1; } // v0.1.129: 10 perc múlva egy MÁSIK megbízást ad
                else if (q.r) st.rep[d.npc] = now() + 2 * 3600000; // ismétlődőnél 2 óra múlva kérhetsz újat
                log('npc_drop', username, { npc: d.npc, q: quest.key });
                return { message: `Feladtad: ${quest.title}.${q.r && q.g ? ' 10 perc múlva valami mást kér tőled.' : q.r ? '' : ' Később újra elvállalhatod.'}`, npc: d.npc };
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
