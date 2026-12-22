// v0.1.232: PORTYA – aki aktívan, sétálva játszik (kutatás, harc, gyűjtés egymás után, közben továbbsétálva), annak
// egyre magasabb fokozatú portyája lesz: több XP, félóránként portyaláda (napi 3), útközben felbukkanó leletek.
// Csak az aktív játék számít: ha 5 percig nincs új tevékenység, 2 perc türelmi idő után a portya véget ér.
// A helyutánzó-gyanús játékosnál (ld. csalásfigyelő) a tevékenység nem számít bele, és nincs XP-szorzó.
'use strict';

const MIN = 60000;
const TIERS = [{ m: 5, xp: 5 }, { m: 10, xp: 10 }, { m: 20, xp: 20 }, { m: 30, xp: 30 }, { m: 45, xp: 40 }];
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];
const WINDOW = 5 * MIN, GRACE = 2 * MIN;
const STEP_M = 40;            // ennyit kell sétálni két tevékenység között, hogy számítson
const BOX_EVERY = 30 * MIN, BOX_DAY = 3;
const EV_NEAR = 60;           // ennyi méterre kell odaérni egy lelethez (v0.1.233: 30 → 60, mert sokszor udvarba, épületbe esett)
const EV_TYPES = {
    pack: { title: 'Elejtett hátizsák', img: '/images/items/SURV-1305_leather_trail_backpack.webp', life: 4 * MIN, btn: 'FELVESZEM' },
    hurt: { title: 'Sebesült túlélő', img: '/images/items/SURV-0301_rolled_gauze_bandage.webp', life: 3 * MIN, btn: 'SEGÍTEK', note: 'kötszert kér' }
};
const BANDAGES = ['rag_bandage', 'bandage', 'gauze_pad', 'band_aid', 'compression_bandage', 'hemostatic_gauze'];

function setup(ctx) {
    const { io, activePlayers, withPlayer, sendPlayerState, itemDatabase, giveItem, removeItem, countItem, grantXp, queueNotice, suspect, distance, logEvent, SettingModel } = ctx;
    const partyMates = ctx.mates || (() => []); // v0.1.241: közös portya a party-társakkal
    const S = new Map();          // játékos -> futó portya
    const pending = new Map();    // játékos -> összesítő, ha épp nem volt online a végén
    const daily = new Map();      // játékos -> { day, n } megszerzett ládák ma
    const day = () => new Date(Date.now() + 3600000).toISOString().slice(0, 10);
    const boxesToday = (u) => { const d = daily.get(u); return d && d.day === day() ? d.n : 0; };
    const tierOf = (ms) => { let t = 0; TIERS.forEach((x, i) => { if (ms >= x.m * MIN) t = i + 1; }); return t; };
    const pos = (u) => { const a = activePlayers[u]; return a && Number.isFinite(a.lat) && a.positionAt && Date.now() - a.positionAt < 2 * MIN ? { lat: a.lat, lng: a.lng } : null; };
    const emit = (u, ev, d) => { const a = activePlayers[u]; if (a && a.socketId) io.to(a.socketId).emit(ev, d); return !!(a && a.socketId); };
    const nm = (k) => (itemDatabase[k] && itemDatabase[k].name) || k;
    const img = (k) => { const it = itemDatabase[k]; return it && it.img ? '/images/items/' + it.img + '.webp' : '/images/icons/cardboard-box.webp'; };

    // a ládák és leletek tartalma
    const pool = (pred) => Object.keys(itemDatabase).filter(k => !k.includes('__') && itemDatabase[k].loot && pred(itemDatabase[k], k));
    let P = null;
    const pools = () => P || (P = {
        food: pool(it => it.type === 'food' || it.type === 'drink').filter(k => !/^raw_|dirty_water|vodka|moonshine|communion_wine|eggs|fresh_milk/.test(k)),
        med: pool(it => it.type === 'medicine').filter(k => !['blood_bag', 'saline_bag', 'adrenaline_shot', 'morphine'].includes(k)),
        mat: pool(it => it.type === 'material').filter(k => !/^broken_|pure_metal_bar|raw_.*_ore/.test(k)),
        ammo: ['ammo_9mm', 'ammo_9mm', 'ammo_762', 'ammo_556', 'ammo_buckshot'].filter(k => itemDatabase[k]),
        gun: pool(it => it.type === 'weapon' && (it.reqAmmo || it.ammo) && (it.tier || 1) >= 2 && (it.tier || 1) <= 3)
    });
    const pick = (a) => a[Math.floor(Math.random() * a.length)];
    const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
    function rollBox() {
        const p = pools(), out = [];
        out.push([pick(p.food), rnd(1, 2)]);
        out.push([pick(p.food), 1]);
        if (p.ammo.length) out.push([pick(p.ammo), rnd(6, 15)]);
        out.push([pick(p.mat), rnd(1, 3)]);
        if (Math.random() < 0.5) out.push([pick(p.med), 1]);
        if (p.gun.length && Math.random() < 0.06) out.push([pick(p.gun), 1]); // ritkán egy jobb fegyver
        return out.filter(x => x[0]);
    }

    function stateOf(u) {
        const s = S.get(u); if (!s) return { on: false };
        const now = Date.now(), el = now - s.start, t = tierOf(el);
        const left = BOX_DAY - boxesToday(u);
        const ev = s.ev ? { id: s.ev.id, type: s.ev.type, title: EV_TYPES[s.ev.type].title, img: EV_TYPES[s.ev.type].img, note: EV_TYPES[s.ev.type].note || '', btn: EV_TYPES[s.ev.type].btn, lat: s.ev.lat, lng: s.ev.lng, until: s.ev.until, r: EV_NEAR } : null;
        return {
            on: true, now, start: s.start, tier: t, roman: ROMAN[t], xp: t ? TIERS[t - 1].xp : 0, nextTierAt: t < TIERS.length ? s.start + TIERS[t].m * MIN : null, nextXp: t < TIERS.length ? TIERS[t].xp : null,
            actUntil: s.lastAct + WINDOW, endAt: s.lastAct + WINDOW + GRACE, boxAt: left > 0 ? (s.boxStart || s.start) + (s.boxes + 1) * BOX_EVERY : null, ev, mates: (s.mates || []).slice(0, 4)
        };
    }
    const push = (u) => emit(u, 'portya_state', stateOf(u));

    // egy tevékenység (kutatás, győztes harc, vadászat, horgászat, gyűjtés, lelet)
    function act(u, force) {
        if (suspect && suspect(u)) return;
        const here = pos(u); if (!here) return;
        const now = Date.now();
        let s = S.get(u);
        if (s && now > s.lastAct + WINDOW + GRACE) { finish(u); s = null; }
        if (!s) {
            s = { start: now, boxStart: now, lastAct: now, actPos: here, prev: here, m: 0, acts: 1, tierMax: 0, boxes: 0, boxPending: 0, bonusXp: 0, evDone: 0, evTotal: 0, ev: null, nextEv: now + 4 * MIN + Math.random() * 2 * MIN };
            S.set(u, s); link(u, s, now); push(u); return;
        }
        if (!force && distance(here, s.actPos) < STEP_M) { // előbb sétálj tovább
            // v0.1.238: szólunk is (eddig némán nem számított, és úgy tűnt, hogy a piros szakaszban már nem lehet folytatni)
            if (queueNotice && now - (s.closeNote || 0) > 2 * MIN) { s.closeNote = now; queueNotice(u, `Portya: ez nem számított, mert túl közel volt az előzőhöz. Sétálj legalább ${STEP_M} métert, és utána kutass, harcolj vagy gyűjts.`); }
            return;
        }
        s.lastAct = now; s.actPos = here; s.acts++;
        link(u, s, now);
        push(u);
    }

    // v0.1.241: KÖZÖS PORTYA – a 100 m-en belüli party-társak portyája összekapcsolódik: közös az idő (fokozat, szorzó)
    // és a visszaszámláló; bármelyikük tevékenysége mindkettőjüknek számít. Ha eltávolodnak, külön mennek tovább.
    const LINK_M = 100;
    function nearMates(u) {
        const me = pos(u); if (!me) return [];
        return partyMates(u).filter(m => { const q = pos(m); return q && distance(me, q) <= LINK_M && !(suspect && suspect(m)); });
    }
    function link(u, s, now) {
        nearMates(u).forEach(m => {
            let ms = S.get(m);
            if (ms && now > ms.lastAct + WINDOW + GRACE) { finish(m); ms = null; }
            if (!ms) {
                const here = pos(m);
                ms = { start: s.start, boxStart: now, lastAct: now, actPos: here, prev: here, m: 0, acts: 0, tierMax: 0, boxes: 0, boxPending: 0, bonusXp: 0, evDone: 0, evTotal: 0, ev: null, nextEv: now + 4 * MIN + Math.random() * 2 * MIN };
                S.set(m, ms);
            }
            ms.lastAct = Math.max(ms.lastAct, now);
            const st = Math.min(s.start, ms.start); s.start = st; ms.start = st;
            push(m);
        });
    }
    function onSaved(u, before, p) {
        if (!before || !p || p.dead) return;
        const a = p.stats || {}, b = before.stats || {};
        const n = (k) => Number(a[k] || 0) > Number(b[k] || 0);
        if (n('buildingsLooted') || n('combatsWon') || n('animalsHunted') || n('fishCaught') || n('herbsGathered')) act(u);
    }

    function onPosition(u, lat, lng) {
        const s = S.get(u); if (!s) return;
        const d = distance(s.prev, { lat, lng });
        if (d < 300) s.m += d; // nagy ugrást nem számolunk
        s.prev = { lat, lng };
        if (s.ev) { const near = distance(s.ev, { lat, lng }) <= EV_NEAR; if (near !== s.ev.near) { s.ev.near = near; push(u); } }
    }

    function xpMult(u) {
        const s = S.get(u); if (!s || (suspect && suspect(u))) return 1;
        const t = tierOf(Date.now() - s.start); return t ? 1 + TIERS[t - 1].xp / 100 : 1;
    }
    function noteBonus(u, x) { const s = S.get(u); if (s) s.bonusXp += x; }

    async function finish(u) {
        const s = S.get(u); if (!s) return; S.delete(u);
        const el = Math.max(0, Math.min(Date.now(), s.lastAct + WINDOW) - s.start);
        const sum = { min: Math.round(el / MIN), tier: ROMAN[s.tierMax] || '–', km: Math.round(s.m / 100) / 10, acts: s.acts, ev: `${s.evDone} / ${s.evTotal}`, xp: s.bonusXp, box: [], boxes: s.boxPending };
        if (s.boxPending > 0) {
            const got = [];
            for (let i = 0; i < s.boxPending; i++) got.push(...rollBox());
            await withPlayer(u, (p) => {
                if (p.dead) return { save: false };
                got.forEach(([k, c]) => { const w = giveItem(p, k, c, 'Portyaláda', u); sum.box.push({ key: k, name: nm(k), img: img(k), count: c, rescue: w === 'rescue' }); });
                return {};
            }).then(r => { if (r && r.p) sendPlayerState(u, r.p); }).catch(() => { });
        }
        sum.left = Math.max(0, BOX_DAY - boxesToday(u));
        if (logEvent) logEvent('portya', u, { min: sum.min, tier: s.tierMax, km: sum.km, acts: s.acts, ev: s.evDone, xp: s.bonusXp, boxes: s.boxPending });
        if (sum.min < 5 && !s.boxPending) { emit(u, 'portya_state', { on: false }); return; } // rövid próbálkozásnál nincs összesítő
        if (!emit(u, 'portya_end', sum)) pending.set(u, sum);
        emit(u, 'portya_state', { on: false });
    }

    function spawnEvent(u, s, now) {
        const here = pos(u); if (!here) return;
        const type = Math.random() < 0.55 ? 'pack' : 'hurt';
        const dist = 90 + Math.random() * 90, br = Math.random() * 2 * Math.PI;
        const lat = here.lat + (dist * Math.cos(br)) / 111320, lng = here.lng + (dist * Math.sin(br)) / (111320 * Math.cos(here.lat * Math.PI / 180));
        s.ev = { id: Math.random().toString(36).slice(2, 9), type, lat, lng, until: now + EV_TYPES[type].life, near: false };
        s.evTotal++; push(u);
    }

    function tick() {
        const now = Date.now();
        for (const [u, s] of S) { // közös portya: a közelben lévő, portyázó party-társakkal közös az idő és a visszaszámláló (v0.1.241)
            if (!activePlayers[u] || now > s.lastAct + WINDOW + GRACE) continue;
            const ms = nearMates(u).filter(m => S.has(m) && now <= S.get(m).lastAct + WINDOW + GRACE), prev = (s.mates || []).join(',');
            ms.forEach(m => { const o = S.get(m); const st = Math.min(s.start, o.start), la = Math.max(s.lastAct, o.lastAct); s.start = o.start = st; s.lastAct = o.lastAct = la; });
            s.mates = ms; if (ms.join(',') !== prev) push(u);
        }
        for (const [u, s] of S) {
            if (now > s.lastAct + WINDOW + GRACE) { finish(u); continue; } // v0.1.236: újraindítás / rövid kiesés nem szakítja meg, csak az idő
            if (!activePlayers[u]) continue;
            if ((activePlayers[u].inCombat || activePlayers[u].coopHelp) && now <= s.lastAct + WINDOW + GRACE) { s.lastAct = Math.max(s.lastAct, now - 1000); push(u); } // v0.1.241: harc (és közös harc) közben nem fogy a portya ideje
            const t = tierOf(now - s.start);
            let changed = false;
            if (t > s.tierMax) { s.tierMax = t; changed = true; }
            const due = Math.floor((now - (s.boxStart || s.start)) / BOX_EVERY); // a láda a saját kezdéstől jár (a közös portyához csatlakozó nem kap rögtön ládát)
            if (due > s.boxes) {
                s.boxes = due;
                if (boxesToday(u) < BOX_DAY && !(suspect && suspect(u))) {
                    const d = daily.get(u); daily.set(u, { day: day(), n: (d && d.day === day() ? d.n : 0) + 1 }); s.boxPending++;
                    emit(u, 'player_notice', { message: 'Portyaláda megszerezve! A portya végén kinyithatod.' });
                }
                changed = true;
            }
            if (s.ev && now > s.ev.until) { s.ev = null; changed = true; }
            if (!s.ev && t >= 1 && now >= s.nextEv && now < s.lastAct + WINDOW) { spawnEvent(u, s, now); s.nextEv = now + 6 * MIN + Math.random() * 3 * MIN; }
            if (changed) push(u);
        }
    }
    // v0.1.236: a futó portyák túlélik a szerver újraindítását (éjféli frissítés). 15 mp-enként és leálláskor mentjük,
    // induláskor visszatöltjük; a leállás ideje nem számít bele sem a portya hosszába, sem az 5+2 perces ablakba.
    const KEY = 'portya_state';
    let lastSaved = '';
    async function save(force) {
        if (!SettingModel) return;
        const value = { at: Date.now(), S: [...S], daily: [...daily], pending: [...pending] };
        const str = JSON.stringify([value.S, value.daily, value.pending]);
        if (!force && str === lastSaved) return;
        lastSaved = str;
        try { await SettingModel.updateOne({ _id: KEY }, { $set: { value } }, { upsert: true }); } catch (e) { /* */ }
    }
    async function load() {
        if (!SettingModel) return;
        try {
            const d = await SettingModel.findById(KEY).lean(); const v = d && d.value; if (!v) return;
            const off = Math.max(0, Date.now() - (Number(v.at) || Date.now()));
            const sh = (x) => Number.isFinite(x) ? x + off : x;
            (v.S || []).forEach(([u, s]) => {
                if (!u || !s || S.has(u)) return;
                s.start = sh(s.start); s.lastAct = sh(s.lastAct); s.nextEv = sh(s.nextEv); if (s.boxStart) s.boxStart = sh(s.boxStart);
                if (s.ev) s.ev.until = sh(s.ev.until);
                S.set(u, s);
            });
            (v.daily || []).forEach(([u, x]) => { if (u && x && !daily.has(u)) daily.set(u, x); });
            (v.pending || []).forEach(([u, x]) => { if (u && x && !pending.has(u)) pending.set(u, x); });
            if (S.size) console.log(`🥾 Portyák visszatöltve: ${S.size}`);
        } catch (e) { /* */ }
    }
    if (!process.env.SG_NO_TIMERS) {
        load().then(() => {
            setInterval(tick, 5000).unref();
            setInterval(() => save(false), 15000).unref();
        });
        let quitting = false;
        const quit = (sig) => { if (quitting) return; quitting = true; save(true).finally(() => process.kill(process.pid, sig)); setTimeout(() => process.kill(process.pid, sig), 3000).unref(); };
        ['SIGTERM', 'SIGINT'].forEach(sig => process.once(sig, () => quit(sig)));
    }

    async function onEvent(u, id) {
        const s = S.get(u); if (!s || !s.ev || s.ev.id !== id) return { error: 'Ez a lelet már eltűnt.' };
        const here = pos(u); if (!here) return { error: 'Várd meg a friss GPS pozíciót!' };
        const d = distance(here, s.ev); if (d > EV_NEAR) return { error: `Menj közelebb! (${Math.round(d)} m)` };
        if (suspect && suspect(u)) { s.ev = null; push(u); return { error: 'Már nincs ott semmi.' }; }
        const ev = s.ev, p0 = pools();
        const r = await withPlayer(u, (p) => {
            if (p.dead) return { save: false, error: 'Előbb kelj újra életre.' };
            const got = [];
            if (ev.type === 'pack') {
                [[pick(p0.food), rnd(1, 2)], [Math.random() < 0.5 ? pick(p0.mat) : pick(p0.med), 1]].forEach(([k, c]) => { if (k) { giveItem(p, k, c, 'Elejtett hátizsák', u); got.push(`${c > 1 ? c + ' ' : ''}${nm(k)}`); } });
                grantXp(p, 15);
                return { msg: 'A hátizsákban: ' + got.join(', ') + '.' };
            }
            const b = BANDAGES.find(k => countItem(p, k) > 0);
            if (!b) return { save: false, error: 'Nincs nálad kötszer.' };
            removeItem(p, b, 1);
            const k = Math.random() < 0.6 && p0.ammo.length ? pick(p0.ammo) : pick(p0.med), c = /^ammo_/.test(k) ? rnd(5, 10) : 1;
            giveItem(p, k, c, 'Sebesült túlélő', u); grantXp(p, 40);
            return { msg: `Bekötözted. Hálából neked adta: ${c > 1 ? c + ' ' : ''}${nm(k)}.` };
        });
        if (!r) return { error: 'Hiba történt.' };
        if (r.result && r.result.error) return { error: r.result.error };
        if (r.p) sendPlayerState(u, r.p);
        if (S.get(u) === s) { s.ev = null; s.evDone++; act(u, true); push(u); }
        return { message: r.result.msg };
    }

    function attach(socket) {
        const u = socket.data.username;
        socket.on('portya_sync', () => { socket.emit('portya_state', stateOf(u)); const sum = pending.get(u); if (sum) { pending.delete(u); socket.emit('portya_end', sum); } });
        socket.on('portya_ev', async (d) => {
            try { const r = await onEvent(u, String((d && d.id) || '')); socket.emit('portya_ev_result', r.error ? { success: false, message: r.error } : { success: true, message: r.message }); }
            catch (e) { socket.emit('portya_ev_result', { success: false, message: 'Hiba történt.' }); }
        });
    }

    return { _ap: activePlayers, attach, save, load, onSaved, onPosition, xpMult, noteBonus, tick, finish, stateOf, act, _S: S, _daily: daily, TIERS, WINDOW, GRACE };
}

module.exports = { setup };
