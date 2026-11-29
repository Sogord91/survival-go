// radio.js
// RÁDIÓ (v0.1.49): közös csevegés csatornákon. Csak akinél Tábori Rádió van, az hallja és beszélhet.
// Az 1-es csatorna az országos (mindenki ide hangol először), a többi szabad csatorna: aki ugyanarra hangol, hallja egymást.
// Védelem: 3. szinttől lehet adni, küldési korlát, a letiltott (DM-ben tiltott) játékosok üzenetei rejtve,
// jelentés a stábnak, a stáb törölhet és némíthat.
'use strict';
const crypto = require('crypto');

const CHANNELS = 40;          // 1..40
const GLOBAL_CH = 1;          // országos csatorna
const MSG_MAX = 200, KEEP = 80, PAGE = 40;
const SEND_LEVEL = 3;
const GAP_MS = 2500, PER_MIN = 12;

function makeModel() {
    const mongoose = require('mongoose');
    const s = new mongoose.Schema({ _id: String, ch: Number, t: Number, from: String, text: String, del: Boolean, ad: Boolean });
    s.index({ ch: 1, t: -1 });
    return mongoose.models.SurvivalRadioMsg || mongoose.model('SurvivalRadioMsg', s);
}

function setup(ctx) {
    const { PlayerModel, activePlayers, Admin, emitTo } = ctx;
    const MsgModel = ctx.RadioModel || makeModel();
    const isStaff = (n) => (Admin.isStaffName ? Admin.isStaffName(n) : false);
    const tuned = new Map();      // username -> csatorna
    const cache = new Map();      // csatorna -> utolsó üzenetek (régi -> új)
    const sent = new Map();       // username -> küldési idők
    const hasRadio = (n) => !!(activePlayers[n] && activePlayers[n].hasRadio);
    const chOk = (c) => Number.isInteger(c) && c >= 1 && c <= CHANNELS;

    async function recent(ch) {
        if (cache.has(ch)) return cache.get(ch);
        let list = [];
        try { list = (await MsgModel.find({ ch, del: { $ne: true } }).sort({ t: -1 }).limit(KEEP).lean()).reverse().map(m => ({ id: m._id, t: m.t, from: m.from, text: m.text, ad: m.ad || undefined })); } catch (e) { list = []; }
        cache.set(ch, list);
        return list;
    }
    function listeners(ch) { return Object.keys(activePlayers).filter(n => hasRadio(n) && (tuned.get(n) || GLOBAL_CH) === ch).length; }
    function scan() {
        const out = {};
        Object.keys(activePlayers).forEach(n => { if (!hasRadio(n)) return; const c = tuned.get(n) || GLOBAL_CH; out[c] = (out[c] || 0) + 1; });
        cache.forEach((list, c) => { if (list.length && !out[c]) out[c] = 0; });
        return Object.entries(out).map(([c, n]) => { const l = cache.get(Number(c)) || []; return { ch: Number(c), listeners: n, last: l.length ? l[l.length - 1].t : 0 }; }).sort((a, b) => a.ch - b.ch);
    }
    async function muteOf(n) { const u = await PlayerModel.findOne({ username: n }, { radioMute: 1 }).lean(); return (u && u.radioMute) || 0; }
    async function blocksOf(n) { const u = await PlayerModel.findOne({ username: n }, { dmBlocks: 1 }).lean(); return (u && Array.isArray(u.dmBlocks)) ? u.dmBlocks : []; }
    function broadcast(ch, evt, data) { Object.keys(activePlayers).forEach(n => { if (hasRadio(n) && (tuned.get(n) || GLOBAL_CH) === ch) emitTo(n, evt, data); }); }

    function attach(socket) {
        const me = socket.data.username;
        const R = 'radio_result';
        const bad = (message) => socket.emit(R, { success: false, message });
        const guard = (fn) => (d) => { Promise.resolve(fn(d || {})).catch(e => { console.error('Rádió hiba:', e); bad('Recseg a rádió… próbáld újra.'); }); };
        const need = () => { if (hasRadio(me)) return true; socket.emit('radio_state', { noRadio: true }); return false; };

        socket.on('radio_tune', guard(async (d) => {
            if (!need()) return;
            const ch = chOk(Number(d.ch)) ? Number(d.ch) : (tuned.get(me) || GLOBAL_CH);
            tuned.set(me, ch);
            const [list, mute, blocks] = await Promise.all([recent(ch), muteOf(me), blocksOf(me)]);
            socket.emit('radio_state', { ch, global: ch === GLOBAL_CH, list: list.slice(-PAGE), more: list.length > PAGE, listeners: listeners(ch), scan: scan(), mute: mute > Date.now() ? mute : 0, blocks, staff: isStaff(me), sendLevel: SEND_LEVEL, channels: CHANNELS, globalCh: GLOBAL_CH });
        }));
        socket.on('radio_more', guard(async (d) => {
            if (!need()) return;
            const ch = tuned.get(me) || GLOBAL_CH, before = Number(d.before) || Date.now();
            const list = (await MsgModel.find({ ch, del: { $ne: true }, t: { $lt: before } }).sort({ t: -1 }).limit(PAGE + 1).lean()).map(m => ({ id: m._id, t: m.t, from: m.from, text: m.text }));
            socket.emit('radio_older', { ch, list: list.slice(0, PAGE).reverse(), more: list.length > PAGE });
        }));
        socket.on('radio_send', guard(async (d) => {
            if (!need()) return bad('Ehhez rádió kell.');
            const text = String(d.text || '').replace(/\s+/g, ' ').trim().slice(0, MSG_MAX);
            if (!text) return;
            const lvl = (activePlayers[me] && activePlayers[me].level) || 1;
            if (lvl < SEND_LEVEL && !isStaff(me)) return bad(`Adni a ${SEND_LEVEL}. szinttől tudsz. Addig hallgathatod a csatornát.`);
            const mute = await muteOf(me);
            if (mute > Date.now()) return bad(`A stáb elnémított a rádión eddig: ${new Date(mute).toLocaleString('hu-HU', { timeZone: 'Europe/Budapest', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}.`);
            const now = Date.now(), times = (sent.get(me) || []).filter(t => now - t < 60000);
            if (!isStaff(me) && (times.length && now - times[times.length - 1] < GAP_MS || times.length >= PER_MIN)) return bad('Lassabban adj, túlterheled a frekvenciát.');
            times.push(now); sent.set(me, times);
            const ch = tuned.get(me) || GLOBAL_CH;
            const msg = { id: crypto.randomBytes(5).toString('hex'), t: now, from: me, text, staff: isStaff(me) || undefined };
            const list = await recent(ch);
            list.push(msg); if (list.length > KEEP) list.splice(0, list.length - KEEP);
            MsgModel.create({ _id: msg.id, ch, t: now, from: me, text, del: false }).catch(e => console.error('Rádió mentési hiba:', e.message));
            broadcast(ch, 'radio_msg', { ch, msg, listeners: listeners(ch) });
        }));
        socket.on('radio_report', guard(async (d) => {
            const ch = tuned.get(me) || GLOBAL_CH, list = await recent(ch);
            const i = list.findIndex(m => m.id === String(d.id || ''));
            if (i < 0) return bad('Ez az üzenet már nincs meg.');
            const m = list[i], why = String(d.reason || '').trim().slice(0, 300);
            const log = list.slice(Math.max(0, i - 10), i + 5).map(x => `[${new Date(x.t).toLocaleString('hu-HU', { timeZone: 'Europe/Budapest' })}] ${x.from}: ${x.text}`).join('\n');
            const RM = Admin.models && Admin.models.ReportModel;
            if (RM) await RM.create({ t: Date.now(), at: new Date(), user: me, text: `[RÁDIÓ JELENTÉSE] ${me} jelenti: ${m.from} (${ch}. csatorna)\nIndok: ${why || '(nincs megadva)'}\nÜzenet: ${m.text}\n\n--- környező üzenetek ---\n${log}`.slice(0, 6000), ua: 'radio_report', status: 'open' });
            if (Admin.logEvent) Admin.logEvent('radio_report', me, { name: m.from, ch });
            socket.emit(R, { success: true, message: '🛡️ Köszönjük, a stáb megnézi. Ha zavar, a nevére koppintva le is tilthatod.' });
        }));
        // stáb: törlés és némítás
        socket.on('radio_del', guard(async (d) => {
            if (!isStaff(me)) return;
            const id = String(d.id || '');
            await MsgModel.updateOne({ _id: id }, { $set: { del: true } });
            cache.forEach((list, ch) => { const i = list.findIndex(m => m.id === id); if (i >= 0) { list.splice(i, 1); broadcast(ch, 'radio_del', { id }); } });
            if (Admin.logEvent) Admin.logEvent('radio_del', me, { id });
        }));
        socket.on('radio_mute', guard(async (d) => {
            if (!isStaff(me)) return;
            const name = String(d.name || ''), hours = Math.max(0, Math.min(24 * 30, Number(d.hours) || 0));
            const until = hours ? Date.now() + hours * 3600000 : 0;
            await PlayerModel.updateOne({ username: name }, { $set: { radioMute: until } });
            if (Admin.logEvent) Admin.logEvent('radio_mute', me, { name, hours });
            socket.emit(R, { success: true, message: hours ? `${name} elnémítva ${hours} órára.` : `${name} némítása feloldva.` });
            if (hours) emitTo(name, R, { success: false, message: `📻 A stáb ${hours} órára elnémított a rádión.` });
        }));
        socket.on('disconnect', () => { /* a hangolás megmarad a következő belépésig */ });
    }

    // Rádióhirdetés (v0.1.60): kiemelt adás az országos csatornán; aki online, rádió nélkül is értesül róla
    async function advert(from, text, opts) {
        text = String(text || '').replace(/\s+/g, ' ').trim().slice(0, MSG_MAX);
        if (!text) return null;
        const now = Date.now(), ch = GLOBAL_CH;
        const msg = { id: crypto.randomBytes(5).toString('hex'), t: now, from, text, ad: true };
        const list = await recent(ch);
        list.push(msg); if (list.length > KEEP) list.splice(0, list.length - KEEP);
        MsgModel.create({ _id: msg.id, ch, t: now, from, text, del: false, ad: true }).catch(e => console.error('Rádió mentési hiba:', e.message));
        broadcast(ch, 'radio_msg', { ch, msg, listeners: listeners(ch) });
        if (!opts || opts.toast !== false) Object.keys(activePlayers).forEach(n => { if (!hasRadio(n)) emitTo(n, 'radio_ad', { from, text }); });
        return msg;
    }

    return { attach, advert, CHANNELS, GLOBAL_CH, MsgModel };
}

module.exports = { setup, makeModel, CHANNELS, GLOBAL_CH };
