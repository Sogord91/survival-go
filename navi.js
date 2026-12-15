// navi.js
// NAVIGÁCIÓ (v0.1.179)
// 1) KOORDINÁTA-JELÖLŐK: akinél kiegészítőként Topográfiai Térkép vagy GPS készülék van, koordinátát írhat be (pl. a rádióból),
//    és a pont megjelenik a térképén. Ha a pont egy vörös zónába esik, a zóna köre is látszik neki, bárhonnan.
// 2) NYOMKÖVETŐ-KÓD: minden nyomkövetős játékosnak van egy rövid kódja. Akinek megadja, és annak GPS készüléke van,
//    a kód beírása után bárhonnan látja őt a térképen (egyirányú). Ha leveszi a nyomkövetőt, senki nem látja;
//    a követőit egyenként kitilthatja.
'use strict';
const mongoose = require('mongoose');
const crypto = require('crypto');

const PIN_MAX = 6;          // jelölők száma játékosonként
const FOLLOW_MAX = 10;      // ennyi kódot követhet valaki
const LABEL_MAX = 24;
const ZONE_PIN_EXTRA_M = 300; // a jelölő ennyivel a körön kívül is „eltalálja” a zónát
const CODE_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // összetéveszthető betűk (I, O, 0, 1) nélkül

const pinSchema = new mongoose.Schema({ _id: String, u: { type: String, index: true }, lat: Number, lng: Number, label: String, t: Number }, { versionKey: false });
const codeSchema = new mongoose.Schema({ _id: String, code: { type: String, index: true, unique: true }, t: Number }, { versionKey: false }); // _id: a tulajdonos neve
const followSchema = new mongoose.Schema({ _id: String, viewer: { type: String, index: true }, owner: { type: String, index: true }, banned: Boolean, t: Number }, { versionKey: false });
const PinModel = mongoose.models.SurvivalNavPin || mongoose.model('SurvivalNavPin', pinSchema);
const CodeModel = mongoose.models.SurvivalNavCode || mongoose.model('SurvivalNavCode', codeSchema);
const FollowModel = mongoose.models.SurvivalNavFollow || mongoose.model('SurvivalNavFollow', followSchema);

// „46.95123, 18.94234”, „46,95123 18,94234”, „N 46.95 E 18.94”, Google-térkép link (@46.95,18.94 vagy ?q=46.95,18.94)
function parseCoords(text) {
    let s = String(text || '').trim();
    const at = /@(-?\d+\.\d+),(-?\d+\.\d+)/.exec(s) || /[?&](?:q|query|ll)=(-?\d+\.\d+)(?:,|%2C)(-?\d+\.\d+)/i.exec(s);
    if (at) s = at[1] + ' ' + at[2];
    s = s.replace(/[NnÉé]\s*/g, '').replace(/[EeKk]\s*/g, ' ').replace(/°/g, ' ');
    let m = /(-?\d{1,2}(?:[.,]\d+)?)\s*[;,\s]\s*(-?\d{1,3}(?:[.,]\d+)?)/.exec(s);
    if (!m) return null;
    // ha vesszővel írta a tizedeseket („46,95 18,94”), a két szám közt szóköz van
    const two = /^\s*(-?\d{1,2},\d+)\s+(-?\d{1,3},\d+)\s*$/.exec(s);
    if (two) m = [null, two[1], two[2]];
    const lat = Number(String(m[1]).replace(',', '.')), lng = Number(String(m[2]).replace(',', '.'));
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
    return { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 };
}

function setup(ctx) {
    const { io, activePlayers, haversine, sendNearby } = ctx;
    const noTimers = !!process.env.SG_NO_TIMERS;
    const emitTo = (n, ev, d) => { const e = activePlayers[n]; if (e) io.to(e.socketId).emit(ev, d); };
    const hasNav = (n) => { const e = activePlayers[n]; return !!(e && (e.hasMap || e.hasGps)); };
    const hasGps = (n) => { const e = activePlayers[n]; return !!(e && e.hasGps); };
    const pins = new Map();     // név -> [jelölők] (az online játékosoké)
    const follows = new Map();  // néző -> Set(tulajdonosok), csak a nem kitiltottak
    const banned = new Map();   // tulajdonos -> Set(kitiltott nézők)

    async function loadFor(n) {
        try {
            const [ps, fs, bs] = await Promise.all([PinModel.find({ u: n }).lean(), FollowModel.find({ viewer: n, banned: { $ne: true } }).lean(), FollowModel.find({ owner: n, banned: true }).lean()]);
            pins.set(n, ps.sort((a, b) => a.t - b.t).map(p => ({ id: p._id, lat: p.lat, lng: p.lng, label: p.label || '', t: p.t })));
            follows.set(n, new Set(fs.map(f => f.owner)));
            banned.set(n, new Set(bs.map(f => f.viewer)));
        } catch (e) { /* adatbázis nélkül üresen */ }
    }
    // a néző látja-e a tulajdonost a nyomkövető-kód miatt
    function canSee(viewer, owner) {
        if (!hasGps(viewer)) return false;
        const o = activePlayers[owner]; if (!o || !o.hasTracker) return false;
        const f = follows.get(viewer); if (!f || !f.has(owner)) return false;
        const b = banned.get(owner); return !(b && b.has(viewer));
    }
    // a vörös zóna látszik-e a jelölők miatt
    function pinSees(n, z) {
        if (!hasNav(n)) return false;
        return (pins.get(n) || []).some(p => haversine(p.lat, p.lng, z.lat, z.lng) <= (z.r || 0) + ZONE_PIN_EXTRA_M);
    }
    async function codeOf(n, create) {
        const d = await CodeModel.findById(n).lean().catch(() => null);
        if (d && d.code) return d.code;
        if (!create) return '';
        for (let i = 0; i < 6; i++) {
            const b = crypto.randomBytes(6); let c = ''; for (let j = 0; j < 6; j++) c += CODE_ABC[b[j] % CODE_ABC.length];
            const code = c.slice(0, 3) + '-' + c.slice(3);
            try { await CodeModel.create({ _id: n, code, t: Date.now() }); return code; } catch (e) { const again = await CodeModel.findById(n).lean().catch(() => null); if (again && again.code) return again.code; }
        }
        return '';
    }
    async function state(n) {
        const e = activePlayers[n] || {};
        const out = { hasMap: !!e.hasMap, hasGps: !!e.hasGps, hasTracker: !!e.hasTracker, pins: pins.get(n) || [], pinMax: PIN_MAX, followMax: FOLLOW_MAX };
        out.code = e.hasTracker ? await codeOf(n, true) : await codeOf(n, false);
        try {
            const [mine, fol] = await Promise.all([FollowModel.find({ owner: n }).lean(), FollowModel.find({ viewer: n, banned: { $ne: true } }).lean()]);
            out.followers = mine.map(f => ({ name: f.viewer, banned: !!f.banned, t: f.t })).sort((a, b) => a.banned - b.banned || b.t - a.t);
            out.following = fol.map(f => { const o = activePlayers[f.owner]; const b = banned.get(f.owner); return { name: f.owner, online: !!o, visible: canSee(n, f.owner), tracker: !!(o && o.hasTracker), ok: !(b && b.has(n)) }; });
        } catch (err) { out.followers = []; out.following = []; }
        return out;
    }
    const push = async (n) => { emitTo(n, 'navi_state', await state(n)); };
    const zonesChanged = (n) => { if (ctx.onPins) try { ctx.onPins(n); } catch (e) { /* */ } };

    function attach(socket) {
        const me = socket.data.username;
        loadFor(me).then(() => { push(me); zonesChanged(me); sendNearby(me); });
        const R = (msg, ok) => socket.emit('navi_result', { success: !!ok, message: msg });
        const guard = (fn) => async (d) => { try { await fn(d || {}); } catch (e) { console.error('Navigáció hiba:', e.message); R('Most nem sikerült.'); } };
        socket.on('navi_get', guard(async () => { push(me); }));
        socket.on('navi_pin_add', guard(async (d) => {
            if (!hasNav(me)) return R('Ehhez Topográfiai Térkép vagy GPS készülék kell kiegészítőként a karakteren.');
            const c = parseCoords(d.text); if (!c) return R('Nem értem a koordinátát. Így írd: 46.9512, 18.9423');
            const list = pins.get(me) || [];
            if (list.length >= PIN_MAX) return R(`Legfeljebb ${PIN_MAX} jelölőd lehet. Törölj egyet.`);
            const p = { id: 'np' + Date.now().toString(36) + crypto.randomBytes(2).toString('hex'), lat: c.lat, lng: c.lng, label: String(d.label || '').replace(/\s+/g, ' ').trim().slice(0, LABEL_MAX), t: Date.now() };
            await PinModel.create({ _id: p.id, u: me, lat: p.lat, lng: p.lng, label: p.label, t: p.t });
            list.push(p); pins.set(me, list);
            R('Jelölő a térképen' + (p.label ? `: ${p.label}` : '') + '.', true); push(me); zonesChanged(me);
            socket.emit('navi_goto', { lat: p.lat, lng: p.lng });
        }));
        socket.on('navi_pin_del', guard(async (d) => {
            const id = String(d.id || ''); await PinModel.deleteOne({ _id: id, u: me });
            pins.set(me, (pins.get(me) || []).filter(p => p.id !== id)); push(me); zonesChanged(me);
        }));
        socket.on('navi_follow', guard(async (d) => {
            if (!hasGps(me)) return R('A nyomkövető-kód beírásához GPS készülék kell kiegészítőként a karakteren.');
            const code = String(d.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
            if (code.length !== 6) return R('A kód 6 karakter, pl. K7Q-3FM.');
            const owner = await CodeModel.findOne({ code: code.slice(0, 3) + '-' + code.slice(3) }).lean();
            if (!owner) return R('Ilyen kódú nyomkövető nincs.');
            if (owner._id === me) return R('Ez a saját kódod.');
            const prev = await FollowModel.findById(me + '|' + owner._id).lean();
            if (prev && prev.banned) return R('Ez a nyomkövető kizárt téged.');
            const mine = follows.get(me) || new Set();
            if (!mine.has(owner._id) && mine.size >= FOLLOW_MAX) return R(`Legfeljebb ${FOLLOW_MAX} nyomkövetőt követhetsz.`);
            await FollowModel.updateOne({ _id: me + '|' + owner._id }, { $set: { viewer: me, owner: owner._id, banned: false, t: Date.now() } }, { upsert: true });
            mine.add(owner._id); follows.set(me, mine);
            R(`Követed: ${owner._id}. Amíg rajta van a nyomkövető, bárhonnan látod a térképen.`, true);
            push(me); push(owner._id); sendNearby(me);
            emitTo(owner._id, 'navi_result', { success: true, message: `📍 ${me} beírta a nyomkövető-kódodat, és mostantól lát a térképen. (Nyomkövető → követők: kitilthatod.)` });
        }));
        socket.on('navi_unfollow', guard(async (d) => {
            const owner = String(d.name || ''); await FollowModel.deleteOne({ _id: me + '|' + owner, banned: { $ne: true } });
            const f = follows.get(me); if (f) f.delete(owner); push(me); sendNearby(me);
        }));
        socket.on('navi_ban', guard(async (d) => { // a tulajdonos kitilt (vagy visszaenged) egy követőt
            const viewer = String(d.name || ''), on = d.on !== false; if (!viewer) return;
            const id = viewer + '|' + me;
            if (on) await FollowModel.updateOne({ _id: id }, { $set: { viewer, owner: me, banned: true, t: Date.now() } }, { upsert: true });
            else await FollowModel.deleteOne({ _id: id });
            const b = banned.get(me) || new Set(); if (on) b.add(viewer); else b.delete(viewer); banned.set(me, b);
            const f = follows.get(viewer); if (f) f.delete(me);
            R(on ? `${viewer} többé nem lát a nyomkövetőd alapján.` : `${viewer} kikerült a listából; a kódoddal újra követhet.`, true);
            push(me); sendNearby(viewer); if (activePlayers[viewer]) push(viewer);
        }));
        socket.on('disconnect', () => { setTimeout(() => { if (!activePlayers[me]) { pins.delete(me); follows.delete(me); banned.delete(me); } }, 60000); });
    }

    // 8 másodpercenként: aki követ valakit, kapjon friss helyzetet (a követett mozgásáról)
    function tick() {
        for (const [viewer, set] of follows) { if (!set.size || !activePlayers[viewer] || !hasGps(viewer)) continue; if ([...set].some(o => canSee(viewer, o))) sendNearby(viewer); }
    }
    if (!noTimers) { const t = setInterval(tick, 8000); if (t.unref) t.unref(); }
    // a kiegészítők változásakor (térkép, GPS, nyomkövető fel/le) újraküldjük az állapotot
    const lastFlags = new Map();
    function onEquip(n) {
        const e = activePlayers[n]; if (!e) return;
        const k = `${!!e.hasMap}${!!e.hasGps}${!!e.hasTracker}`;
        if (lastFlags.get(n) === k) return; lastFlags.set(n, k);
        push(n).catch(() => { }); zonesChanged(n);
        // nyomkövető le/fel: a követők térképe frissüljön
        FollowModel.find({ owner: n, banned: { $ne: true } }).lean().then(rows => rows.forEach(r => { if (activePlayers[r.viewer]) sendNearby(r.viewer); })).catch(() => { });
    }
    return { attach, canSee, pinSees, onEquip, parseCoords, state, PIN_MAX, FOLLOW_MAX };
}

module.exports = { setup, parseCoords };
