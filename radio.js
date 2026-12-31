// radio.js
// RÁDIÓ (v0.1.49, v0.2 átírva): közös csevegés csatornákon.
// v0.2: – ORSZÁGOS csatorna ('g'): mindenki hallja, tárgy nélkül; adni a 3. szinttől lehet. Csúnyaszó-szűrő, lassú mód,
//         jelentés, letiltás; a stáb törölhet és némíthat.
//       – CSAPAT csatorna ('t:<csapat>'): csak a csapattagok; adó-vevő vagy Tábori Rádió kell hozzá.
//       – SAJÁT csatorna ('p:<frekvencia>'): bárki létrehozhat (adó-vevővel / rádióval), a játék ad frekvenciát, a létrehozó
//         négyjegyű kódot választ; aki tudja a frekvenciát és a kódot, csatlakozhat. Bárhonnan lehet beszélni (nincs hatótáv).
//         A csapat- és saját csatornákat a stáb nem látja; csak egy jelentett üzenet környéke kerül hozzá.
'use strict';
const crypto = require('crypto');

const GLOBAL_CH = 1, CHANNELS = 1;     // régi kompatibilitás
const G = 'g';
const MSG_MAX = 200, KEEP = 80, PAGE = 40;
const SEND_LEVEL = 3;
const GAP_MS = 2500, PER_MIN = 12;
const OWN_MAX = 2, MEMBER_MAX = 6, CHAN_PEOPLE = 30, NAME_MAX = 24;
const JOIN_TRIES = 5, JOIN_WINDOW = 10 * 60000;

// csúnyaszó-szűrő (csak az országos csatornán): a szótő elején illeszt, az egész szót csillagozza
const BAD = ['kurv', 'geci', 'fasz', 'pics', 'pina', 'piná', 'buzi', 'köcsög', 'kocsog', 'bazdm', 'baszd', 'baszo', 'baszt', 'baszn', 'baszi', 'basze', 'szopj', 'szopd', 'szopó', 'cigó', 'nigg', 'ribanc', 'csicska'];
const BAD_OK = ['faszén', 'faszék', 'faszer', 'pinak']; // ártatlan szavak, amik így kezdődnek
const LETTER = 'a-zA-ZáéíóöőúüűÁÉÍÓÖŐÚÜŰ';
const WORD_RE = new RegExp(`[${LETTER}]+`, 'g');
function clean(text) {
    return String(text).replace(WORD_RE, (w) => {
        const l = w.toLowerCase();
        if (BAD_OK.some(ok => l.startsWith(ok))) return w;
        return BAD.some(b => l.startsWith(b)) ? '*'.repeat(Math.min(6, w.length)) : w;
    });
}

function makeModel() {
    const mongoose = require('mongoose');
    const s = new mongoose.Schema({ _id: String, ch: Number, ck: String, t: Number, from: String, text: String, del: Boolean, ad: Boolean });
    s.index({ ch: 1, t: -1 }); s.index({ ck: 1, t: -1 });
    return mongoose.models.SurvivalRadioMsg || mongoose.model('SurvivalRadioMsg', s);
}
function makeChanModel() {
    const mongoose = require('mongoose');
    const s = new mongoose.Schema({ _id: String, name: String, owner: String, code: String, members: [String], t: Number });
    s.index({ members: 1 });
    return mongoose.models.SurvivalRadioChan || mongoose.model('SurvivalRadioChan', s);
}

function setup(ctx) {
    const { PlayerModel, activePlayers, Admin, emitTo } = ctx;
    const MsgModel = ctx.RadioModel || makeModel();
    const ChanModel = ctx.RadioChanModel || makeChanModel();
    const TeamModel = ctx.TeamModel || null;
    const isStaff = (n) => (Admin.isStaffName ? Admin.isStaffName(n) : false);
    const tuned = new Map();      // username -> csatornakulcs
    const cache = new Map();      // kulcs -> utolsó üzenetek (régi -> új)
    const sent = new Map();       // username -> küldési idők
    const tries = new Map();      // username -> rossz kódok ideje
    const chans = new Map();      // frekvencia -> csatorna (gyorsítótár)
    const device = (n) => !!(activePlayers[n] && (activePlayers[n].hasRadio || activePlayers[n].hasWalkie));
    const online = () => Object.keys(activePlayers);
    const teamIdOf = (n) => (activePlayers[n] && activePlayers[n].teamId) || null;

    async function chanGet(freq) {
        if (chans.has(freq)) return chans.get(freq);
        const c = await ChanModel.findById(freq).lean().catch(() => null);
        if (c) chans.set(freq, c);
        return c || null;
    }
    async function myChans(n) {
        const list = await ChanModel.find({ members: n }).lean().catch(() => []);
        list.forEach(c => chans.set(c._id, c));
        return list;
    }
    async function teamName(id) {
        if (!TeamModel || !id) return 'Csapat';
        try { const t = await TeamModel.findById(id, { name: 1 }).lean(); return (t && t.name) || 'Csapat'; } catch (e) { return 'Csapat'; }
    }
    // hozzáférés: { ok, why }
    async function access(n, key) {
        if (key === G) return { ok: true };
        if (!device(n)) return { ok: false, why: 'Ehhez a csatornához adó-vevő vagy Tábori Rádió kell.' };
        if (key.startsWith('t:')) return teamIdOf(n) && key === 't:' + teamIdOf(n) ? { ok: true } : { ok: false, why: 'Ez a csapatod csatornája, de nem vagy a csapatban.' };
        if (key.startsWith('p:')) { const c = await chanGet(key.slice(2)); return c && c.members.includes(n) ? { ok: true, c } : { ok: false, why: 'Nem vagy tagja ennek a csatornának.' }; }
        return { ok: false, why: 'Ismeretlen csatorna.' };
    }
    const keyQuery = (key) => (key === G ? { $or: [{ ck: G }, { ck: { $exists: false }, ch: GLOBAL_CH }] } : { ck: key });
    async function recent(key) {
        if (cache.has(key)) return cache.get(key);
        let list = [];
        try { list = (await MsgModel.find({ ...keyQuery(key), del: { $ne: true } }).sort({ t: -1 }).limit(KEEP).lean()).reverse().map(m => ({ id: m._id, t: m.t, from: m.from, text: m.text, ad: m.ad || undefined })); } catch (e) { list = []; }
        cache.set(key, list);
        return list;
    }
    // kik hallják (online): az országosat mindenki, a többit a jogosultak
    function hearers(key) {
        if (key === G) return online();
        if (key.startsWith('t:')) return online().filter(n => device(n) && 't:' + teamIdOf(n) === key);
        const c = chans.get(key.slice(2));
        return c ? c.members.filter(n => activePlayers[n] && device(n)) : [];
    }
    async function muteOf(n) { const u = await PlayerModel.findOne({ username: n }, { radioMute: 1 }).lean(); return (u && u.radioMute) || 0; }
    async function blocksOf(n) { const u = await PlayerModel.findOne({ username: n }, { dmBlocks: 1 }).lean(); return (u && Array.isArray(u.dmBlocks)) ? u.dmBlocks : []; }
    function broadcast(key, evt, data) { hearers(key).forEach(n => emitTo(n, evt, data)); }
    const lastT = async (key) => { const l = await recent(key); return l.length ? l[l.length - 1].t : 0; };

    // a csatornák listája a játékosnak (csapat + saját), utolsó üzenet idejével (az olvasatlanokhoz)
    async function chanList(n) {
        const out = [{ key: G, kind: 'g', name: 'Országos', sub: `${online().length} hallgató`, last: await lastT(G) }];
        const tid = teamIdOf(n);
        if (tid) out.push({ key: 't:' + tid, kind: 't', name: await teamName(tid), sub: `csak a csapattagok · ${hearers('t:' + tid).length} online`, last: await lastT('t:' + tid), locked: !device(n) });
        for (const c of await myChans(n)) out.push({ key: 'p:' + c._id, kind: 'p', freq: c._id, name: c.name, sub: `${c._id} MHz · ${c.members.length} tag${c.owner === n ? ' · te hoztad létre' : ''}`, last: await lastT('p:' + c._id), locked: !device(n), owner: c.owner === n });
        return out;
    }

    async function sendState(socket, me, key) {
        const a = await access(me, key);
        if (!a.ok) { key = G; socket.emit('radio_result', { success: false, message: a.why }); }
        tuned.set(me, key);
        const [list, mute, blocks, list2] = await Promise.all([recent(key), muteOf(me), blocksOf(me), chanList(me)]);
        let chan = null;
        if (key.startsWith('p:')) { const c = await chanGet(key.slice(2)); if (c) chan = { freq: c._id, name: c.name, owner: c.owner, isOwner: c.owner === me, code: c.owner === me ? c.code : undefined, members: c.members }; }
        const cur = list2.find(x => x.key === key) || list2[0];
        socket.emit('radio_state', { key, kind: cur.kind, title: cur.name, sub: cur.sub, freq: cur.freq, list: list.slice(-PAGE), more: list.length > PAGE,
            listeners: hearers(key).length, chans: list2, chan, mute: mute > Date.now() ? mute : 0, blocks, staff: isStaff(me) && key === G, sendLevel: SEND_LEVEL, device: device(me) });
    }

    function attach(socket) {
        const me = socket.data.username;
        const R = 'radio_result';
        const bad = (message) => socket.emit(R, { success: false, message });
        const good = (message) => socket.emit(R, { success: true, message });
        const guard = (fn) => (d) => { Promise.resolve(fn(d || {})).catch(e => { console.error('Rádió hiba:', e); bad('Recseg a rádió… próbáld újra.'); }); };
        const keyOf = (d) => { const k = String(d.key || ''); return k === G || /^t:[\w-]{1,40}$/.test(k) || /^p:\d{3}\.\d{2}$/.test(k) ? k : (d.ch ? G : (tuned.get(me) || G)); };

        socket.on('radio_tune', guard(async (d) => sendState(socket, me, keyOf(d))));
        socket.on('radio_more', guard(async (d) => {
            const key = tuned.get(me) || G;
            if (!(await access(me, key)).ok) return;
            const before = Number(d.before) || Date.now();
            const list = (await MsgModel.find({ ...keyQuery(key), del: { $ne: true }, t: { $lt: before } }).sort({ t: -1 }).limit(PAGE + 1).lean()).map(m => ({ id: m._id, t: m.t, from: m.from, text: m.text }));
            socket.emit('radio_older', { key, list: list.slice(0, PAGE).reverse(), more: list.length > PAGE });
        }));
        socket.on('radio_send', guard(async (d) => {
            const key = tuned.get(me) || G;
            const a = await access(me, key);
            if (!a.ok) return bad(a.why);
            let text = String(d.text || '').replace(/\s+/g, ' ').trim().slice(0, MSG_MAX);
            if (!text) return;
            const lvl = (activePlayers[me] && activePlayers[me].level) || 1;
            if (key === G && lvl < SEND_LEVEL && !isStaff(me)) return bad(`Az országos csatornán a ${SEND_LEVEL}. szinttől adhatsz. Addig hallgathatod.`);
            if (key === G) {
                const mute = await muteOf(me);
                if (mute > Date.now()) return bad(`A stáb elnémított az országos csatornán eddig: ${new Date(mute).toLocaleString('hu-HU', { timeZone: 'Europe/Budapest', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}.`);
                text = clean(text);
            }
            const now = Date.now(), times = (sent.get(me) || []).filter(t => now - t < 60000);
            if (!isStaff(me) && (times.length && now - times[times.length - 1] < GAP_MS || times.length >= PER_MIN)) return bad('Lassabban adj, túlterheled a frekvenciát.');
            times.push(now); sent.set(me, times);
            const msg = { id: crypto.randomBytes(5).toString('hex'), t: now, from: me, text, staff: (key === G && isStaff(me)) || undefined };
            const list = await recent(key);
            list.push(msg); if (list.length > KEEP) list.splice(0, list.length - KEEP);
            MsgModel.create({ _id: msg.id, ck: key, ch: key === G ? GLOBAL_CH : 0, t: now, from: me, text, del: false }).catch(e => console.error('Rádió mentési hiba:', e.message));
            broadcast(key, 'radio_msg', { key, msg, listeners: hearers(key).length });
        }));

        // ---- saját csatornák ----
        socket.on('radio_create', guard(async (d) => {
            if (!device(me)) return bad('Saját csatornához adó-vevő vagy Tábori Rádió kell.');
            const name = String(d.name || '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
            const code = String(d.code || '');
            if (name.length < 2) return bad('Adj nevet a csatornának (legalább 2 betű).');
            if (!/^\d{4}$/.test(code)) return bad('A kód pontosan négy számjegy legyen.');
            const mine = await myChans(me);
            if (mine.filter(c => c.owner === me).length >= OWN_MAX) return bad(`Legfeljebb ${OWN_MAX} saját csatornát hozhatsz létre.`);
            if (mine.length >= MEMBER_MAX) return bad(`Legfeljebb ${MEMBER_MAX} csatornán lehetsz egyszerre. Lépj ki egyből.`);
            let freq = null;
            for (let i = 0; i < 20 && !freq; i++) { const f = (100 + Math.floor(Math.random() * 30000) / 100).toFixed(2); if (!(await ChanModel.findById(f).lean())) freq = f; }
            if (!freq) return bad('Nem találtam szabad frekvenciát, próbáld újra.');
            const c = { _id: freq, name: clean(name), owner: me, code, members: [me], t: Date.now() };
            await ChanModel.create(c); chans.set(freq, c);
            if (Admin.logEvent) Admin.logEvent('radio_chan', me, { freq });
            good(`Kész: ${c.name}, ${freq} MHz, kód: ${code}. Ezt a kettőt add meg a társaidnak.`);
            await sendState(socket, me, 'p:' + freq);
        }));
        socket.on('radio_join', guard(async (d) => {
            if (!device(me)) return bad('Ehhez adó-vevő vagy Tábori Rádió kell.');
            const freq = String(d.freq || '').trim().replace(',', '.');
            const code = String(d.code || '');
            const now = Date.now(), tr = (tries.get(me) || []).filter(t => now - t < JOIN_WINDOW);
            if (tr.length >= JOIN_TRIES) return bad('Túl sok rossz próbálkozás. Várj pár percet.');
            const c = /^\d{3}\.\d{2}$/.test(freq) ? await chanGet(freq) : null;
            if (!c || c.code !== code) { tr.push(now); tries.set(me, tr); return bad('Ezen a frekvencián ezzel a kóddal csak sistergés hallatszik. Nézd meg a frekvenciát és a kódot.'); }
            if (c.members.includes(me)) return sendState(socket, me, 'p:' + freq);
            if (c.members.length >= CHAN_PEOPLE) return bad('Ez a csatorna megtelt.');
            if ((await myChans(me)).length >= MEMBER_MAX) return bad(`Legfeljebb ${MEMBER_MAX} csatornán lehetsz egyszerre. Lépj ki egyből.`);
            await ChanModel.updateOne({ _id: freq }, { $addToSet: { members: me } }); c.members.push(me);
            broadcast('p:' + freq, 'radio_info', { key: 'p:' + freq, text: `${me} csatlakozott a csatornához.` });
            await sendState(socket, me, 'p:' + freq);
        }));
        socket.on('radio_leave', guard(async (d) => {
            const freq = String(d.freq || ''), c = await chanGet(freq);
            if (!c || !c.members.includes(me)) return;
            if (c.owner === me) { // a létrehozó kilépése megszünteti a csatornát
                const was = c.members.slice();
                await ChanModel.deleteOne({ _id: freq }); await MsgModel.deleteMany({ ck: 'p:' + freq }).catch(() => { });
                chans.delete(freq); cache.delete('p:' + freq);
                was.forEach(n => { if (n !== me) emitTo(n, 'radio_gone', { key: 'p:' + freq, text: `A(z) ${c.name} csatornát a létrehozója megszüntette.` }); });
                good('A csatornát megszüntetted.');
            } else {
                await ChanModel.updateOne({ _id: freq }, { $pull: { members: me } }); c.members = c.members.filter(n => n !== me);
                broadcast('p:' + freq, 'radio_info', { key: 'p:' + freq, text: `${me} kilépett a csatornáról.` });
                good('Kiléptél a csatornáról.');
            }
            await sendState(socket, me, G);
        }));
        socket.on('radio_kick', guard(async (d) => {
            const freq = String(d.freq || ''), name = String(d.name || ''), c = await chanGet(freq);
            if (!c || c.owner !== me || name === me || !c.members.includes(name)) return;
            await ChanModel.updateOne({ _id: freq }, { $pull: { members: name } }); c.members = c.members.filter(n => n !== name);
            emitTo(name, 'radio_gone', { key: 'p:' + freq, text: `Kitettek a(z) ${c.name} csatornáról.` });
            good(`${name} már nem tagja a csatornának. Ha nem akarod, hogy visszajöjjön, cseréld le a kódot.`);
            await sendState(socket, me, 'p:' + freq);
        }));
        socket.on('radio_code', guard(async (d) => {
            const freq = String(d.freq || ''), code = String(d.code || ''), c = await chanGet(freq);
            if (!c || c.owner !== me) return;
            if (!/^\d{4}$/.test(code)) return bad('A kód pontosan négy számjegy legyen.');
            await ChanModel.updateOne({ _id: freq }, { $set: { code } }); c.code = code;
            good(`Az új kód: ${code}. A régivel már nem lehet csatlakozni.`);
            await sendState(socket, me, 'p:' + freq);
        }));

        socket.on('radio_report', guard(async (d) => {
            const key = tuned.get(me) || G, list = await recent(key);
            if (!(await access(me, key)).ok) return;
            const i = list.findIndex(m => m.id === String(d.id || ''));
            if (i < 0) return bad('Ez az üzenet már nincs meg.');
            const m = list[i], why = String(d.reason || '').trim().slice(0, 300);
            const where = key === G ? 'országos csatorna' : key.startsWith('t:') ? 'csapatcsatorna' : `saját csatorna ${key.slice(2)}`;
            const log = list.slice(Math.max(0, i - 10), i + 5).map(x => `[${new Date(x.t).toLocaleString('hu-HU', { timeZone: 'Europe/Budapest' })}] ${x.from}: ${x.text}`).join('\n');
            const RM = Admin.models && Admin.models.ReportModel;
            if (RM) await RM.create({ t: Date.now(), at: new Date(), user: me, text: `[RÁDIÓ JELENTÉSE] ${me} jelenti: ${m.from} (${where})\nIndok: ${why || '(nincs megadva)'}\nÜzenet: ${m.text}\n\n--- környező üzenetek (a jelentő küldte be) ---\n${log}`.slice(0, 4000) });
            if (Admin.logEvent) Admin.logEvent('radio_report', me, { name: m.from, ch: where });
            good('Köszönjük, a stáb megnézi. Ha zavar, a nevére koppintva le is tilthatod.');
        }));
        // stáb: törlés és némítás – csak az országos csatornán
        socket.on('radio_del', guard(async (d) => {
            if (!isStaff(me)) return;
            const id = String(d.id || ''), list = await recent(G), i = list.findIndex(m => m.id === id);
            if (i < 0) return;
            await MsgModel.updateOne({ _id: id }, { $set: { del: true } });
            list.splice(i, 1); broadcast(G, 'radio_del', { key: G, id });
            if (Admin.logEvent) Admin.logEvent('radio_del', me, { id });
        }));
        socket.on('radio_mute', guard(async (d) => {
            if (!isStaff(me)) return;
            const name = String(d.name || ''), hours = Math.max(0, Math.min(24 * 30, Number(d.hours) || 0));
            const until = hours ? Date.now() + hours * 3600000 : 0;
            await PlayerModel.updateOne({ username: name }, { $set: { radioMute: until } });
            if (Admin.logEvent) Admin.logEvent('radio_mute', me, { name, hours });
            good(hours ? `${name} elnémítva ${hours} órára az országos csatornán.` : `${name} némítása feloldva.`);
            if (hours) emitTo(name, R, { success: false, message: `A stáb ${hours} órára elnémított az országos csatornán.` });
        }));
        socket.on('disconnect', () => { /* a hangolás megmarad a következő belépésig */ });
    }

    // Rádióhirdetés (v0.1.60): kiemelt adás az országos csatornán; aki online, értesül róla
    async function advert(from, text, opts) {
        text = String(text || '').replace(/\s+/g, ' ').trim().slice(0, MSG_MAX);
        if (!text) return null;
        const now = Date.now();
        const msg = { id: crypto.randomBytes(5).toString('hex'), t: now, from, text, ad: true };
        const list = await recent(G);
        list.push(msg); if (list.length > KEEP) list.splice(0, list.length - KEEP);
        MsgModel.create({ _id: msg.id, ck: G, ch: GLOBAL_CH, t: now, from, text, del: false, ad: true }).catch(e => console.error('Rádió mentési hiba:', e.message));
        broadcast(G, 'radio_msg', { key: G, msg, listeners: hearers(G).length });
        if (!opts || opts.toast !== false) online().forEach(n => emitTo(n, 'radio_ad', { from, text }));
        return msg;
    }

    return { attach, advert, clean, CHANNELS, GLOBAL_CH, MsgModel, ChanModel };
}

module.exports = { setup, makeModel, makeChanModel, clean, CHANNELS, GLOBAL_CH };
