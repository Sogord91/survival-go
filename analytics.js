// analytics.js – JÁTÉKELEMZÉS (v0.1.98): munkamenetek, készülékek, funkcióhasználat, egyensúly, megtartás,
// települések és hőtérkép, kliens oldali hibák, játékos-visszajelzés, napi és heti összesítő.
// Minden adat névtelenül, összesítve jelenik meg az admin panel ELEMZÉS lapján. A nyers események az
// eseménynaplóban (admin.js, 180 napig) vannak; a térképes pillanatképek 120 napig maradnak meg.
const mongoose = require('mongoose');
const Quests = require('./public/js/quests');

const DAY = 86400000;
const TZ = 'Europe/Budapest';
const { dayKey, hourOf } = require('./tz'); // v0.1.126: gyorsítótárazott
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const pct = (a, b) => (b ? Math.round(a / b * 1000) / 10 : 0);
const median = (arr) => { if (!arr.length) return 0; const s = [...arr].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };

// 10 percenként: hol vannak a játékosok (kb. 500 m-es négyzetek) és melyik településen – név nélkül
const snapSchema = new mongoose.Schema({ t: { type: Number, index: true }, cells: mongoose.Schema.Types.Mixed, towns: mongoose.Schema.Types.Mixed, at: { type: Date, expires: 120 * 86400 } });
const SnapModel = mongoose.models.SurvivalGeoSnap || mongoose.model('SurvivalGeoSnap', snapSchema);
// heti összesítők (megmaradnak)
const weeklySchema = new mongoose.Schema({ _id: String, t: Number, data: mongoose.Schema.Types.Mixed });
const WeeklyModel = mongoose.models.SurvivalWeekly || mongoose.model('SurvivalWeekly', weeklySchema);

const CELL = 0.005; // ~500 m
const cellKey = (lat, lng) => `${(Math.floor(lat / CELL) * CELL).toFixed(3)},${(Math.floor(lng / CELL) * CELL).toFixed(3)}`;

// funkciók: melyik esemény számít használatnak
const FEATURES = [
    ['loot', 'Átkutatás'], ['combat', 'Harc'], ['craft', 'Barkácsolás'], ['cook', 'Főzés'], ['herb', 'Növénygyűjtés'], ['brew', 'Teák és szerek készítése'],
    ['drug', 'Szerhasználat'], ['garden', 'Kert'], ['hunt', 'Vadászat'], ['fish', 'Horgászat'], ['book', 'Olvasás'], ['shelter', 'Menedék (van)'],
    ['trader', 'Kereskedő'], ['bank', 'Bank'], ['quest', 'Küldetés teljesítése'], ['daily', 'Napi bónusz'], ['skill', 'Képesség tanulása'],
    ['team', 'Csapat'], ['friend', 'Barát, ajándék'], ['pvp', 'PvP'], ['advent', 'Adventi naptár'], ['tree', 'Karácsonyfa-díszítés']
];

function setup(ctx) {
    const { route, EventModel, PlayerModel, activePlayers, items, enemies, recipes, isStaffName, logEvent, push, isAdminName, noTimers } = ctx;
    // v0.1.214: egyszeri pótlás – akik már értékeltek, azoknál eltároljuk a legutóbbi csillagszámot (ebből tudjuk, kit kérdezzünk újra)
    if (!noTimers) setTimeout(async () => {
        try {
            const ev = await EventModel.find({ type: 'feedback' }, { _id: 0, user: 1, t: 1, data: 1 }).sort({ t: 1 }).lean();
            const last = new Map(); ev.forEach(e => { if (e.user && e.data && !e.data.skip && e.data.r) last.set(e.user, Math.round(Number(e.data.r))); });
            for (const [u, r] of last) await PlayerModel.updateOne({ username: u, $or: [{ 'playerData.feedbackR': { $exists: false } }, { 'playerData.feedbackR': 0 }] }, { $set: { 'playerData.feedbackR': r } });
        } catch (e) { console.error('Értékelés-pótlás hiba:', e.message); }
    }, 30000);

    // ---------- 1. adatgyűjtés ----------
    function snap() {
        const cells = {}, towns = {};
        Object.entries(activePlayers).forEach(([name, e]) => {
            if (!e || e.lat === null || e.lat === undefined || isStaffName(name)) return;
            const k = cellKey(e.lat, e.lng); cells[k] = (cells[k] || 0) + 1;
            if (e.town) towns[e.town] = (towns[e.town] || 0) + 1;
        });
        if (!Object.keys(cells).length) return;
        const t = Date.now();
        SnapModel.create({ t, cells, towns, at: new Date(t) }).catch(() => { });
    }
    if (!noTimers) { setTimeout(snap, 60000); setInterval(snap, 10 * 60000); }

    // socketenként: munkamenet, készülék, kliens hibák, visszajelzés
    function attach(socket, username) {
        const started = Date.now();
        let client = null, errs = 0;
        socket.on('client_info', (d) => {
            if (!d || typeof d !== 'object' || client) return;
            const ua = String(d.ua || '').slice(0, 300);
            const os = /iPhone|iPad|iPod/i.test(ua) ? 'iPhone' : /Android/i.test(ua) ? 'Android' : /Windows/i.test(ua) ? 'Windows' : /Macintosh|Mac OS/i.test(ua) ? 'Mac' : /Linux/i.test(ua) ? 'Linux' : 'egyéb';
            const browser = /SamsungBrowser/i.test(ua) ? 'Samsung' : /Brave/i.test(ua) || d.brave ? 'Brave' : /Edg\//i.test(ua) ? 'Edge' : /Firefox|FxiOS/i.test(ua) ? 'Firefox' : /CriOS|Chrome/i.test(ua) ? 'Chrome' : /Safari/i.test(ua) ? 'Safari' : 'egyéb';
            client = { os, browser, pwa: !!d.pwa, push: String(d.push || '').slice(0, 12), w: Math.round(num(d.w)), v: String(d.v || '').slice(0, 12) };
        });
        socket.on('client_error', (d) => {
            if (!d || typeof d !== 'object' || ++errs > 8) return;
            logEvent('client_error', username, { msg: String(d.msg || '').slice(0, 300), src: String(d.src || '').replace(/^https?:\/\/[^/]+/, '').slice(0, 120), line: num(d.line), col: num(d.col),
                stack: String(d.stack || '').slice(0, 600), v: String(d.v || '').slice(0, 12), os: client && client.os, browser: client && client.browser });
        });
        // v0.1.133: GPS-hiba (1 = nincs engedély, 2 = nincs jel, 3 = időtúllépés), kapcsolatonként egyszer
        let gpsSent = false;
        socket.on('gps_problem', (d) => {
            if (gpsSent || !d || typeof d !== 'object') return; gpsSent = true;
            // v0.1.180: a kliens a böngésző adatait is küldi (a client_info gyakran később érkezik), és hogy látta-e a magyarázó ablakot
            const ua = String(d.ua || '').slice(0, 300);
            const inApp = /FBAN|FBAV|FB_IAB|FBIOS|FB4A|Messenger|Instagram|MicroMessenger|TikTok|musical_ly|Bytedance|Snapchat|Discord/i.test(ua) ? 'app' : /Android/i.test(ua) && /; wv\)/.test(ua) ? 'webview' : '';
            const os = client ? client.os : /iPhone|iPad|iPod/i.test(ua) ? 'iPhone' : /Android/i.test(ua) ? 'Android' : /Windows/i.test(ua) ? 'Windows' : /Macintosh|Mac OS/i.test(ua) ? 'Mac' : ua ? 'egyéb' : null;
            const browser = client ? client.browser : /SamsungBrowser/i.test(ua) ? 'Samsung' : /Edg\//i.test(ua) ? 'Edge' : /Firefox|FxiOS/i.test(ua) ? 'Firefox' : /CriOS|Chrome/i.test(ua) ? 'Chrome' : /Safari/i.test(ua) ? 'Safari' : ua ? 'egyéb' : null;
            logEvent('gps_error', username, { code: Math.round(num(d.code)), os, browser, pwa: client ? client.pwa : !!d.pwa, inApp, explained: d.explained === true ? true : d.explained === false ? false : null });
        });
        socket.on('feedback', (d) => {
            if (!d || typeof d !== 'object') return;
            const r = Math.round(num(d.rating));
            if (!(r >= 1 && r <= 5) && !d.skip) return;
            const text = String(d.text || '').trim().slice(0, 1000);
            if (!d.skip) logEvent('feedback', username, { r, text, os: client && client.os });
            if (ctx.withPlayer) ctx.withPlayer(username, (p) => { p.feedbackAt = Date.now(); if (!d.skip) p.feedbackR = r; return {}; }).catch(() => { }); // v0.1.214: az utolsó értékelés
        });
        socket.on('disconnect', () => {
            const ms = Date.now() - started;
            if (ms < 15000) return;
            logEvent('session', username, { ms, ...(client || {}) });
        });
    }

    // ---------- 2. elemzés ----------
    const caches = new Map();
    // v0.1.183: a játékosokat és az utolsó 30 nap naplóját egyszer töltjük be, és 3 percig az 1/7/30 napos elemzés
    // (és az export) is ezt használja. Korábban mindegyik külön betöltötte: ez sok memóriát vitt el, és másodpercekre megakasztotta a szervert.
    let base = null, baseAt = 0, baseSpan = 0;
    function loadBase(span) {
        if (base && baseSpan >= span && Date.now() - baseAt < 180000) return base;
        baseAt = Date.now(); baseSpan = span; const t0 = baseAt;
        base = (async () => {
            const users = (await PlayerModel.find({}, { password: 0, 'playerData.lootHist': 0 }).lean()).filter(u => !isStaffName(u.username));
            const players = new Set(users.map(u => u.username));
            const evs = (await EventModel.find({ t: { $gte: t0 - span * DAY } }, { _id: 0, t: 1, type: 1, user: 1, data: 1 }).lean()).filter(e => !e.user || players.has(e.user));
            return { users, players, evs };
        })().catch(e => { base = null; throw e; });
        const drop = setTimeout(() => { if (baseAt === t0) base = null; }, 180000); if (drop.unref) drop.unref(); // utána ne tartsa a memóriában
        return base;
    }
    async function build(days) {
        const now = Date.now(), from = now - days * DAY;
        const { users, players, evs } = await loadBase(Math.max(30, days));
        const regOf = (u) => (u._id && u._id.getTimestamp ? u._id.getTimestamp().getTime() : 0);
        const inRange = evs.filter(e => e.t >= from);
        const by = (type) => inRange.filter(e => e.type === type);

        // --- aktivitás és munkamenetek ---
        const activeUsers = new Set(inRange.filter(e => ['login', 'session'].includes(e.type)).map(e => e.user));
        const sessions = by('session');
        const sesMin = sessions.map(e => num(e.data && e.data.ms) / 60000);
        const perUserDay = {};
        inRange.filter(e => e.type === 'login').forEach(e => { const k = e.user + '|' + dayKey(e.t); perUserDay[k] = (perUserDay[k] || 0) + 1; });
        const playMin = {}; sessions.forEach(e => { playMin[e.user] = (playMin[e.user] || 0) + num(e.data && e.data.ms) / 60000; });
        const session = {
            count: sessions.length, avgMin: Math.round(sesMin.reduce((a, b) => a + b, 0) / Math.max(1, sesMin.length) * 10) / 10, medianMin: Math.round(median(sesMin) * 10) / 10,
            perDay: Math.round(Object.values(perUserDay).reduce((a, b) => a + b, 0) / Math.max(1, Object.keys(perUserDay).length) * 10) / 10,
            playMinPerUser: Math.round(Object.values(playMin).reduce((a, b) => a + b, 0) / Math.max(1, Object.keys(playMin).length)),
            buckets: [[0, 2], [2, 5], [5, 15], [15, 30], [30, 60], [60, 1e9]].map(([a, b]) => ({ label: b > 1e8 ? `${a}+ p` : `${a}–${b} p`, n: sesMin.filter(m => m >= a && m < b).length })),
            byHour: Array.from({ length: 24 }, (_, h) => sessions.filter(e => hourOf(e.t) === h).length)
        };

        // --- megtartás: regisztrációs naponként, hányan jöttek vissza 1, 3, 7, 14 nap múlva ---
        const daysPlayed = {};
        evs.filter(e => e.type === 'login' || e.type === 'session').forEach(e => { (daysPlayed[e.user] = daysPlayed[e.user] || new Set()).add(dayKey(e.t)); });
        const addDays = (k, n) => dayKey(Date.parse(k + 'T12:00:00Z') + n * DAY);
        const cohorts = {};
        users.forEach(u => { const r = regOf(u); if (r < now - 30 * DAY) return; const k = dayKey(r); (cohorts[k] = cohorts[k] || []).push(u.username); });
        const retention = Object.keys(cohorts).sort().reverse().map(k => {
            const list = cohorts[k];
            const back = (n) => { if (addDays(k, n) > dayKey(now)) return null; return pct(list.filter(name => { const s = daysPlayed[name]; if (!s) return false; for (let i = n; i <= n + (n >= 7 ? 2 : 0); i++) if (s.has(addDays(k, i))) return true; return false; }).length, list.length); };
            return { day: k, n: list.length, d1: back(1), d3: back(3), d7: back(7), d14: back(14) };
        });
        // akik abbahagyták (7 napja nem jártak itt): hányadik szinten és hány játéknap után
        const gone = users.filter(u => { const ls = num(u.playerData && u.playerData.lastSeen); return ls && ls < now - 7 * DAY && regOf(u) > now - 60 * DAY; });
        const churn = {
            n: gone.length,
            byLevel: [[1, 1], [2, 3], [4, 5], [6, 9], [10, 14], [15, 999]].map(([a, b]) => ({ label: a === b ? `${a}.` : b > 900 ? `${a}+` : `${a}–${b}.`, n: gone.filter(u => { const l = num(u.playerData && u.playerData.level, 1); return l >= a && l <= b; }).length })),
            byDays: [[1, 1], [2, 2], [3, 4], [5, 7], [8, 999]].map(([a, b]) => ({ label: a === b ? `${a} nap` : b > 900 ? `${a}+ nap` : `${a}–${b} nap`, n: gone.filter(u => { const d = (daysPlayed[u.username] || new Set()).size || 1; return d >= a && d <= b; }).length }))
        };

        // --- funkcióhasználat: az aktív játékosok hány százaléka használta ---
        const fu = {}; FEATURES.forEach(([k]) => { fu[k] = new Set(); });
        const mark = (k, u) => { if (fu[k] && u) fu[k].add(u); };
        const recipeOf = {}; (recipes || []).forEach(r => { recipeOf[r.key] = r; });
        inRange.forEach(e => {
            const d = e.data || {};
            switch (e.type) {
                case 'search': mark('loot', e.user); break;
                case 'fight': mark(d.hunt ? 'hunt' : 'combat', e.user); break;
                case 'craft_r': { const r = recipeOf[d.r] || {}; mark(r.cat === 'Konyha' ? 'cook' : r.brew ? 'brew' : 'craft', e.user); break; }
                case 'feat': mark(d.f, e.user); break;
                case 'garden': mark('garden', e.user); break;
                case 'money': if (/^trader/.test(d.kind)) mark('trader', e.user); if (/^bank|transfer|safe/.test(d.kind)) mark('bank', e.user); break;
                case 'quest_done': mark('quest', e.user); break;
                case 'daily_claim': mark('daily', e.user); break;
                case 'skill_learn': mark('skill', e.user); break;
                case 'friend_add': case 'friend_gift': mark('friend', e.user); break;
                case 'advent_open': mark('advent', e.user); break;
                case 'tree_hang': mark('tree', e.user); break;
                default: if (/^team_/.test(e.type)) mark('team', e.user); if (/^pvp_/.test(e.type)) mark('pvp', e.user);
            }
        });
        users.forEach(u => { if (u.playerData && u.playerData.shelter && activeUsers.has(u.username)) fu.shelter.add(u.username); });
        const features = FEATURES.map(([k, name]) => ({ key: k, name, users: fu[k].size, pct: pct(fu[k].size, activeUsers.size) })).sort((a, b) => b.users - a.users);

        // --- egyensúly ---
        const btypes = {};
        by('search').forEach(e => { const d = e.data || {}; const b = btypes[d.bt || '?'] = btypes[d.bt || '?'] || { type: d.bt || '?', n: 0, empty: 0, enc: 0, items: 0 }; b.n++; if (d.enc) b.enc++; else if (!d.n) b.empty++; else b.items += num(d.n); });
        const buildings = Object.values(btypes).map(b => ({ ...b, emptyPct: pct(b.empty, b.n - b.enc), encPct: pct(b.enc, b.n), avgItems: Math.round(b.items / Math.max(1, b.n - b.enc - b.empty) * 10) / 10 })).sort((a, b) => b.n - a.n);
        const en = {};
        by('fight').forEach(e => { const d = e.data || {}; const x = en[d.e] = en[d.e] || { key: d.e, n: 0, won: 0, fled: 0, lost: 0, dmg: 0, rounds: 0, lvl: 0, hunt: !!d.hunt }; x.n++; x[d.o === 'won' ? 'won' : d.o === 'fled' ? 'fled' : 'lost']++; x.dmg += num(d.dmg); x.rounds += num(d.r); x.lvl += num(d.lvl); });
        const fights = Object.values(en).map(x => ({ key: x.key, name: (enemies && enemies[x.key] && enemies[x.key].name) || x.key, hunt: x.hunt, n: x.n, wonPct: pct(x.won, x.n), fledPct: pct(x.fled, x.n), lostPct: pct(x.lost, x.n),
            avgDmg: Math.round(x.dmg / x.n), avgRounds: Math.round(x.rounds / x.n * 10) / 10, avgLvl: Math.round(x.lvl / x.n * 10) / 10 })).sort((a, b) => b.n - a.n);
        const cnt = (list, f) => { const m = {}; list.forEach(e => { const k = f(e); if (k) m[k] = (m[k] || 0) + (num(e.data && e.data.n) || 1); }); return m; };
        const top = (m, n, nameOf) => Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => ({ key: k, name: nameOf ? nameOf(k) : k, n: v }));
        const itemName = (k) => (items[k] && items[k].name) || k;
        // v0.1.165: zsákmány-statisztika – mi esik gyakran, mi ritkán (a v0.1.165 előtti kutatásoknál nincs tárgylista)
        const lootM = {}; let lootSearches = 0, lootEmpty = 0;
        by('search').forEach(e => { const d = e.data || {}; if (d.enc || !Array.isArray(d.it)) return; lootSearches++; if (!d.it.length) lootEmpty++;
            d.it.forEach(x => { const k = Array.isArray(x) ? x[0] : x; if (typeof k !== 'string') return; const m = lootM[k] = lootM[k] || { n: 0, pcs: 0 }; m.n++; m.pcs += num(Array.isArray(x) ? x[1] : 1) || 1; }); });
        const lootFinds = Object.values(lootM).reduce((s, m) => s + m.n, 0);
        const lootRow = ([k, m]) => { const it = items[k] || {}; return { key: k, name: it.name || k, type: it.type || '', tier: num(it.tier), n: m.n, pcs: m.pcs, share: pct(m.n, lootFinds), every: m.n ? Math.round(lootSearches / m.n) : 0 }; };
        const lootAll = Object.entries(lootM).map(lootRow).sort((a, b) => b.n - a.n);
        const loot = { searches: lootSearches, empty: lootEmpty, emptyPct: pct(lootEmpty, lootSearches), finds: lootFinds, kinds: lootAll.length,
            top: lootAll.slice(0, 60), rare: lootAll.slice(-40).reverse(),
            valuable: lootAll.filter(r => r.type === 'weapon' || r.tier >= 3 || ['valuable', 'artifact', 'blueprint', 'attachment', 'mod'].includes(r.type)).slice(0, 40),
            never: Object.keys(items).filter(k => { const it = items[k]; return it && it.loot && !it.plus && !lootM[k]; }).length };
        const crafted = cnt(by('craft_r'), e => e.data && e.data.r);
        const used = cnt(by('use'), e => e.data && e.data.k);
        const consumables = Object.keys(items).filter(k => { const it = items[k]; return it && (it.effects || it.herb) && !['event'].includes(it.type); });
        const neverUsed = consumables.filter(k => !used[k]).map(k => itemName(k));
        const neverCrafted = (recipes || []).filter(r => !crafted[r.key] && !r.event).map(r => r.name || r.key);
        // pénz: honnan jön, hová megy
        const money = {}; by('money').forEach(e => { const d = e.data || {}; const m = money[d.kind || '?'] = money[d.kind || '?'] || { kind: d.kind || '?', in: 0, out: 0, n: 0 }; m.n++; if (num(d.amount) > 0) m.in += num(d.amount); else m.out -= num(d.amount); });
        // szintek
        const lv = users.map(u => num(u.playerData && u.playerData.level, 1));
        const levelDist = [[1, 1], [2, 3], [4, 5], [6, 9], [10, 14], [15, 19], [20, 29], [30, 999]].map(([a, b]) => ({ label: a === b ? `${a}.` : b > 900 ? `${a}+` : `${a}–${b}.`, n: lv.filter(l => l >= a && l <= b).length }));
        const reg = {}; users.forEach(u => { reg[u.username] = regOf(u); });
        const reach = (L) => { const ts = evs.filter(e => e.type === 'level_up' && num(e.data && e.data.to) === L && reg[e.user]).map(e => (e.t - reg[e.user]) / 3600000); return { n: ts.length, medianH: Math.round(median(ts) * 10) / 10 }; };
        const levelTime = [5, 10, 15, 20].map(L => ({ level: L, ...reach(L) }));
        // küldetések: teljesítés és csere fajtánként
        const qd = cnt(by('quest_done'), e => e.data && e.data.kind), qr = cnt(by('quest_reroll'), e => e.data && e.data.from);
        const quests = [...new Set([...Object.keys(qd), ...Object.keys(qr)])].map(k => { let title = k; try { const d = Quests.DEFS[k]; if (d) title = d.title({ kind: k, target: d.targets[0], dist: d.dist && d.dist[0], group: '' }); } catch (e) { /* marad a kulcs */ } return { kind: title, done: qd[k] || 0, rerolled: qr[k] || 0 }; }).sort((a, b) => b.rerolled - a.rerolled || b.done - a.done);
        const skills = cnt(by('skill_learn'), e => e.data && e.data.branch);

        // --- hol játszanak ---
        const snaps = await SnapModel.find({ t: { $gte: from } }).lean();
        const cellSum = {}, townSum = {};
        snaps.forEach(s => { Object.entries(s.cells || {}).forEach(([k, v]) => { cellSum[k] = (cellSum[k] || 0) + v; }); Object.entries(s.towns || {}).forEach(([k, v]) => { townSum[k] = (townSum[k] || 0) + v; }); });
        const towns = top(townSum, 25).map(t => ({ name: t.key, hours: Math.round(t.n * 10 / 60 * 10) / 10 }));
        const heat = Object.entries(cellSum).sort((a, b) => b[1] - a[1]).slice(0, 300).map(([k, v]) => { const [lat, lng] = k.split(',').map(Number); return { lat: lat + CELL / 2, lng: lng + CELL / 2, h: Math.round(v * 10 / 60 * 10) / 10 }; });

        // --- technika ---
        const lastClient = {}; sessions.forEach(e => { if (e.data && e.data.os) lastClient[e.user] = e.data; });
        const cl = Object.values(lastClient);
        const tally = (f) => { const m = {}; cl.forEach(c => { const k = f(c); m[k] = (m[k] || 0) + 1; }); return Object.entries(m).sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ k, n, pct: pct(n, cl.length) })); };
        const tech = { n: cl.length, os: tally(c => c.os), browser: tally(c => c.browser), pwa: tally(c => (c.pwa ? 'telepítve' : 'böngészőben')), push: tally(c => ({ granted: 'engedélyezve', denied: 'letiltva', default: 'nem kérte' })[c.push] || 'nem támogatott') };
        const errGroups = {};
        by('client_error').forEach(e => { const d = e.data || {}; const k = (d.msg || '?') + ' @' + (d.src || '') + ':' + (d.line || 0); const g = errGroups[k] = errGroups[k] || { msg: d.msg, src: d.src, line: d.line, n: 0, users: new Set(), last: 0, v: d.v, stack: d.stack, os: {} }; g.n++; g.users.add(e.user); g.last = Math.max(g.last, e.t); if (d.os) g.os[d.os] = (g.os[d.os] || 0) + 1; });
        const errors = Object.values(errGroups).map(g => ({ ...g, users: g.users.size, os: Object.entries(g.os).map(([k, v]) => `${k} ${v}`).join(', ') })).sort((a, b) => b.n - a.n).slice(0, 40);

        // --- visszajelzés ---
        // v0.1.214: aki újra értékelt, annak csak a legutóbbi értékelése számít az átlagba
        const fbAll = evs.filter(e => e.type === 'feedback' && e.data && !e.data.skip);
        const fbLast = new Map(); fbAll.forEach(e => { const o = fbLast.get(e.user); if (!o || e.t > o.t) fbLast.set(e.user, e); });
        const fb = [...fbLast.values()];
        const feedback = { n: fb.length, avg: Math.round(fb.reduce((a, e) => a + num(e.data && e.data.r), 0) / Math.max(1, fb.length) * 10) / 10,
            dist: [1, 2, 3, 4, 5].map(r => fb.filter(e => num(e.data && e.data.r) === r).length),
            texts: fbAll.filter(e => e.data && e.data.text).sort((a, b) => b.t - a.t).slice(0, 60).map(e => ({ t: e.t, user: e.user, r: e.data.r, text: e.data.text })) };

        return {
            days, generatedAt: now, players: users.length, active: activeUsers.size,
            session, retention, churn, features, buildings, fights, loot,
            crafted: top(crafted, 20, k => (recipeOf[k] && recipeOf[k].name) || k), used: top(used, 20, itemName), neverUsed: neverUsed.slice(0, 80), neverUsedCount: neverUsed.length,
            neverCrafted: neverCrafted.slice(0, 80), neverCraftedCount: neverCrafted.length,
            money: Object.values(money).sort((a, b) => (b.in + b.out) - (a.in + a.out)), levelDist, levelTime, quests, skills, towns, heat, tech, errors, feedback
        };
    }
    async function analytics(days) {
        const key = String(days); // v0.1.154: időszakonként külön gyorsítótár (az áttekintés és az Elemzés fül ne írja felül egymásét)
        const c = caches.get(key); if (c && Date.now() - c.t < 60000) return c.data;
        const data = await build(days);
        caches.set(key, { t: Date.now(), data }); if (caches.size > 6) caches.delete(caches.keys().next().value);
        return data;
    }

    // ---------- 3. heti összesítő ----------
    // A hét hétfőtől vasárnapig (magyar idő). A lezárt hetet hétfő reggel menti, és összeveti az előzővel.
    const weekStart = (ms) => { const d = new Date(dayKey(ms) + 'T12:00:00Z'); const wd = (d.getUTCDay() + 6) % 7; return dayKey(d.getTime() - wd * DAY); };
    async function buildWeek(startKey) {
        const start = Date.parse(startKey + 'T00:00:00+01:00'), end = start + 7 * DAY;
        const users = (await PlayerModel.find({}, { password: 0, 'playerData.lootHist': 0 }).lean()).filter(u => !isStaffName(u.username)); // v0.1.182: a nagy zsákmánytörténet itt nem kell (memória)
        const players = new Set(users.map(u => u.username));
        const evs = (await EventModel.find({ t: { $gte: start, $lt: end } }, { _id: 0, t: 1, type: 1, user: 1, data: 1 }).lean()).filter(e => !e.user || players.has(e.user));
        const of = (t) => evs.filter(e => e.type === t);
        const active = new Set(evs.filter(e => e.type === 'login' || e.type === 'session').map(e => e.user));
        const regs = users.filter(u => { const r = u._id.getTimestamp().getTime(); return r >= start && r < end; }).length;
        const ses = of('session').map(e => num(e.data && e.data.ms) / 60000);
        const fb = of('feedback');
        const fights = of('fight');
        return {
            week: startKey, until: dayKey(end - DAY), registered: regs, active: active.size,
            sessions: ses.length, avgSessionMin: Math.round(ses.reduce((a, b) => a + b, 0) / Math.max(1, ses.length) * 10) / 10,
            playHours: Math.round(ses.reduce((a, b) => a + b, 0) / 60 * 10) / 10,
            searches: of('search').length, fights: fights.length, fightsLost: fights.filter(e => e.data && e.data.o === 'lost').length,
            deaths: of('death').length, levelUps: of('level_up').length, crafted: of('craft_r').reduce((a, e) => a + (num(e.data && e.data.n) || 1), 0),
            quests: of('quest_done').length, booksRead: of('feat').filter(e => e.data && e.data.f === 'book').length,
            errors: of('client_error').length,
            feedback: fb.length, rating: Math.round(fb.reduce((a, e) => a + num(e.data && e.data.r), 0) / Math.max(1, fb.length) * 10) / 10
        };
    }
    async function saveWeek(startKey) {
        const data = await buildWeek(startKey);
        await WeeklyModel.findByIdAndUpdate(startKey, { t: Date.now(), data }, { upsert: true });
        return data;
    }
    const owners = async () => (await PlayerModel.find({}, { username: 1 }).lean()).map(u => u.username).filter(n => isAdminName(n));
    async function notifyOwners(msg) { try { for (const n of await owners()) await push.notifyUser(n, msg); } catch (e) { /* nem baj */ } }

    // napi összefoglaló reggel 8-kor, hétfőn a heti is
    let lastDaily = '';
    async function morning(force) {
        const now = Date.now(), today = dayKey(now);
        if (!force && (hourOf(now) !== 8 || lastDaily === today)) return;
        lastDaily = today;
        const y0 = Date.parse(dayKey(now - DAY) + 'T00:00:00+01:00'), y1 = y0 + DAY;
        const evs = await EventModel.find({ t: { $gte: y0, $lt: y1 } }, { _id: 0, type: 1, user: 1 }).lean();
        const regs = evs.filter(e => e.type === 'register').length, act = new Set(evs.filter(e => e.type === 'login').map(e => e.user)).size;
        const deaths = evs.filter(e => e.type === 'death').length, errs = evs.filter(e => e.type === 'client_error').length, fb = evs.filter(e => e.type === 'feedback').length;
        await notifyOwners({ title: 'Survival GO – tegnap', body: `${act} aktív, ${regs} új játékos, ${deaths} halál, ${errs} kliens hiba${fb ? `, ${fb} visszajelzés` : ''}. Részletek: Admin → Elemzés.`, url: '/admin' });
        if (new Date(now).toLocaleDateString('en-US', { timeZone: TZ, weekday: 'short' }) === 'Mon' || force === 'week') {
            const w = await saveWeek(weekStart(now - 7 * DAY));
            await notifyOwners({ title: `Heti összesítő (${w.week} – ${w.until})`, body: `${w.active} aktív, ${w.registered} új, ${w.playHours} óra játék, ${w.searches} átkutatás. Admin → Elemzés → Heti összesítő.`, url: '/admin' });
        }
    }
    if (!noTimers) setInterval(() => morning(false).catch(() => { }), 10 * 60000);

    // ---------- 4. admin API ----------
    route('get', '/api/admin/analytics', async (req, res) => {
        const days = Math.max(1, Math.min(45, Math.round(Number(req.query.days) || 7))); // v0.1.154: egyedi időszak is (1–45 nap)
        res.json({ success: true, ...(await analytics(days)) });
    });
    route('get', '/api/admin/weekly', async (req, res) => {
        const list = await WeeklyModel.find({}).sort({ _id: -1 }).limit(26).lean();
        const current = await buildWeek(weekStart(Date.now()));
        res.json({ success: true, current, weeks: list.map(w => w.data) });
    });
    route('post', '/api/admin/weekly/build', async (req, res) => {
        const w = await saveWeek(weekStart(Date.now() - 7 * DAY));
        res.json({ success: true, week: w });
    });

    return { attach, snap, analytics, buildWeek, saveWeek, morning, cellKey };
}

module.exports = { setup, FEATURES, cellKey };
