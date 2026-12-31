// winterend.js
// v0.2: A FAGYOS CSEND VÉGE (2027. jan. 7.)
// – BEVÁLTÓ (jan. 7–14.): a megmaradt pörgetésekért ládát választhatsz (Ruhaláda 10, Túlélő 10, Műhely 12, Fegyveres 15, Deres 25).
//   Jan. 14. után a maradék pörgetés magától pénz lesz (pörgetésenként 500 Ft). A fel nem akasztott díszeket senki nem veszi vissza:
//   nálad maradnak, jövő decemberben felakaszthatod őket.
// – DOBOGÓ: a három legtöbb pontot gyűjtött fa díszítői (legalább 5 ponttal) 3 / 2 / 1 ingyenes ládát választhatnak a beváltóban,
//   és pénzt kapnak a bankszámlájukra a pontjaik arányában (összesen 200 000 / 100 000 / 50 000 Ft). A stáb díszei nem számítanak.
// – EMLÉKFA: az első fa egész évben a térképen marad „Az Ország Fája 2026” néven, a legtöbbet díszítő 10 játékos nevével.
//   Aki odamegy, EGYSZER (fejenként egyszer, nem naponta) kap tőle egy ajándékot; a fa saját díszítői nem, ők már megkapták a jutalmukat.
'use strict';

const EX = {
    FROM: '2027-01-07', TO: '2027-01-14', YEAR: 2026,
    CRATES: [['crate_gear', 10], ['crate_survival', 10], ['crate_tools', 12], ['crate_weapon', 15], ['crate_deres', 25]],
    FT_PER_SPIN: 5,                 // 100 Ft-os egységben: 500 Ft
    FREE: [3, 2, 1], POOL: [2000, 1000, 500], MIN_PTS: 5,
    GIFT_RANGE: 60,
    GIFT: [['crate_survival', 1], ['crate_gear', 1], ['crate_tools', 1]] // egy láda a háromból, véletlenszerűen
};

function setup(ctx) {
    const { mongoose, TreeModel, Admin, SurvivalWinter, withPlayer, addItem, itemDatabase, queueNotice, sendPlayerState, activePlayers, treeOk, distanceMeters, discordPost } = ctx;
    const DoneModel = mongoose.models.SurvivalWinterEnd || mongoose.model('SurvivalWinterEnd', new mongoose.Schema({ _id: String, at: Number, podium: mongoose.Schema.Types.Mixed }));
    const day = () => SurvivalWinter.dayKey(Date.now());
    const isStaff = (n) => (Admin.isStaffName ? Admin.isStaffName(n) : false);
    let podiumCache = null;

    async function podium() {
        if (podiumCache) return podiumCache;
        const d = await DoneModel.findById('podium-' + EX.YEAR).lean().catch(() => null);
        if (d) podiumCache = d.podium;
        return podiumCache;
    }

    // egyszer fut: jan. 7-én (vagy utána az első alkalommal)
    async function closeIfNeeded() {
        if (day() < EX.FROM) return null;
        if (await podium()) return null;
        const all = (await TreeModel.find({ points: { $gt: 0 }, place: { $in: SurvivalWinter.TREE_TYPES } }).lean()).filter(treeOk);
        const rows = all.map(t => {
            const by = Object.entries(t.contributors || {}).filter(([n]) => !isStaff(n)).map(([n, v]) => [n, Math.floor(Number(v) || 0)]).filter(([, v]) => v > 0);
            return { id: String(t._id), name: t.name, lat: t.lat, lng: t.lng, place: t.place, points: by.reduce((a, [, v]) => a + v, 0), by };
        }).filter(t => t.points > 0).sort((a, b) => b.points - a.points).slice(0, 3);
        const pod = rows.map((t, i) => ({ rank: i + 1, id: t.id, name: t.name, lat: t.lat, lng: t.lng, points: t.points,
            top: t.by.slice().sort((a, b) => b[1] - a[1]).slice(0, 10).map(([n, v]) => ({ name: n, points: v })),
            all: i === 0 ? t.by.map(([n]) => n) : undefined }));
        // előbb jelöljük lezártnak (ha két folyamat futna, se adjunk kétszer)
        try { await DoneModel.create({ _id: 'podium-' + EX.YEAR, at: Date.now(), podium: pod }); } catch (e) { return null; }
        podiumCache = pod;
        for (let i = 0; i < rows.length; i++) {
            const t = rows[i], ok = t.by.filter(([, v]) => v >= EX.MIN_PTS), sum = ok.reduce((a, [, v]) => a + v, 0) || 1;
            for (const [n, v] of ok) {
                const money = Math.floor(EX.POOL[i] * v / sum);
                try {
                    await withPlayer(n, (p) => {
                        p.winter = { ...(p.winter || {}), free: (Number(p.winter && p.winter.free) || 0) + EX.FREE[i] };
                        p.bank = Math.floor(p.bank || 0) + money;
                        if (p.markModified) p.markModified('winter');
                        queueNotice(n, `Fagyos Csend: a(z) ${t.name} fája ${i + 1}. lett az országban! Díszítőként ${EX.FREE[i]} ingyenes ládát választhatsz a Beváltóban (jan. 14-ig), és ${(money * 100).toLocaleString('hu-HU')} Ft került a bankszámládra.`);
                        return {};
                    });
                } catch (e) { console.error('Téli jutalom hiba:', n, e.message); }
            }
            Admin.logEvent && Admin.logEvent('winter_podium', '-', { rank: i + 1, tree: t.name, people: ok.length });
        }
        if (discordPost && pod.length) {
            const lines = pod.map(t => `${t.rank}. ${t.name} – ${t.points} pont`).join('\n');
            discordPost('Fagyos Csend: az ország legszebb fái', `${lines}\n\nAz első fa egész évben a térképen marad „Az Ország Fája ${EX.YEAR}” néven. Aki odamegy, egyszer ajándékot kap tőle.`).catch(() => { });
        }
        console.log(`🎄 Fagyos Csend lezárva: ${pod.map(t => t.name).join(', ')}`);
        return pod;
    }

    // jan. 14. után: a maradék pörgetés pénz lesz, a fel nem használt ingyenes láda Túlélő Láda (belépéskor / állapotkéréskor)
    function settle(p, username) {
        if (day() <= EX.TO) return null;
        const w = p.winter || {};
        if (w.settled === EX.YEAR) return null;
        const bank = Math.max(0, Math.floor(Number(w.bank) || 0)), free = Math.max(0, Math.floor(Number(w.free) || 0));
        const notes = [];
        if (bank) { p.money = Math.floor(p.money || 0) + bank * EX.FT_PER_SPIN; notes.push(`${bank} megmaradt pörgetésedért ${(bank * EX.FT_PER_SPIN * 100).toLocaleString('hu-HU')} Ft-ot kaptál`); }
        let gave = 0;
        for (let i = 0; i < free; i++) if (addItem(p, 'crate_survival', 1).ok) gave++;
        if (gave) notes.push(`${gave} be nem váltott ingyenes ládád Túlélő Ládaként a hátizsákodba került`);
        p.winter = { ...w, bank: 0, free: free - gave, settled: EX.YEAR };
        if (p.markModified) p.markModified('winter');
        return notes.length ? `Fagyos Csend: ${notes.join(', ')}.` : null;
    }

    function state(p, pod) {
        const w = p.winter || {};
        const open = day() >= EX.FROM && day() <= EX.TO;
        return { open, from: EX.FROM, to: EX.TO, spins: Math.max(0, Math.floor(Number(w.bank) || 0)), free: Math.max(0, Math.floor(Number(w.free) || 0)),
            crates: EX.CRATES.map(([k, c]) => ({ key: k, cost: c, name: (itemDatabase[k] || {}).name || k })), ft: EX.FT_PER_SPIN, podium: pod || [] };
    }

    function attach(socket, username) {
        const R = (d) => socket.emit('winter_ex_result', d);
        socket.on('winter_ex_state', async () => {
            const pod = await podium();
            const r = await withPlayer(username, (p) => {
                const note = settle(p, username);
                return { save: !!note, note, st: state(p, pod) };
            });
            if (!r) return;
            if (r.result.note) { R({ success: true, message: r.result.note }); sendPlayerState(username, r.p); }
            socket.emit('winter_ex_state', r.result.st);
        });
        socket.on('winter_exchange', async (d) => {
            const key = String((d && d.key) || ''), useFree = !!(d && d.free);
            const def = EX.CRATES.find(([k]) => k === key);
            if (!def) return;
            if (!(day() >= EX.FROM && day() <= EX.TO)) return R({ success: false, message: `A Beváltó ${EX.FROM.slice(5).replace('-', '. ')}. és ${EX.TO.slice(5).replace('-', '. ')}. között van nyitva.` });
            const pod = await podium();
            const r = await withPlayer(username, (p) => {
                const w = { ...(p.winter || {}) };
                const bank = Math.floor(Number(w.bank) || 0), free = Math.floor(Number(w.free) || 0);
                if (useFree ? free < 1 : bank < def[1]) return { save: false, error: useFree ? 'Nincs ingyenes ládád.' : `Ehhez ${def[1]} pörgetés kell, neked ${bank} van.` };
                const a = addItem(p, key, 1);
                if (!a.ok) return { save: false, error: 'Nem fér el a hátizsákodban. Csinálj helyet, és próbáld újra.' };
                if (useFree) w.free = free - 1; else w.bank = bank - def[1];
                p.winter = w; if (p.markModified) p.markModified('winter');
                return { message: `Beváltottad: ${(itemDatabase[key] || {}).name}${useFree ? ' (ingyenes láda)' : ` (${def[1]} pörgetés)`}. A hátizsákodban van.`, st: state(p, pod) };
            });
            if (!r) return;
            if (r.result.error) return R({ success: false, message: r.result.error });
            sendPlayerState(username, r.p);
            R({ success: true, message: r.result.message });
            socket.emit('winter_ex_state', r.result.st);
            Admin.logEvent && Admin.logEvent('winter_exchange', username, { key, free: useFree });
        });
        // emlékfa
        socket.on('memorial_get', async () => {
            const pod = await podium(); const t = pod && pod[0];
            if (!t) return socket.emit('memorial', null);
            const { all, ...pub } = t;
            socket.emit('memorial', { ...pub, year: EX.YEAR, range: EX.GIFT_RANGE });
        });
        socket.on('memorial_gift', async () => {
            const pod = await podium(); const t = pod && pod[0];
            if (!t) return;
            const e = activePlayers[username];
            if (!e || e.lat == null || distanceMeters({ lat: e.lat, lng: e.lng }, { lat: t.lat, lng: t.lng }) > EX.GIFT_RANGE) return R({ success: false, message: `Menj közelebb a fához (${EX.GIFT_RANGE} m-en belül).` });
            const r = await withPlayer(username, (p) => {
                const w = { ...(p.winter || {}) };
                if (w.memGift === EX.YEAR) return { save: false, error: 'Ettől a fától már kaptál ajándékot. Fejenként egyszer jár.' };
                if ((t.all || []).includes(username) || (t.top || []).some(x => x.name === username)) return { save: false, error: 'Ezt a fát te is díszítetted: a jutalmadat már megkaptad. Az ajándék a látogatóknak jár.' };
                const [k, n] = EX.GIFT[Math.floor(Math.random() * EX.GIFT.length)];
                if (!addItem(p, k, n).ok) return { save: false, error: 'Nem fér el a hátizsákodban. Csinálj helyet, és próbáld újra.' };
                w.memGift = EX.YEAR; p.winter = w; if (p.markModified) p.markModified('winter');
                return { message: `Az Ország Fája ${EX.YEAR} megajándékozott: ${(itemDatabase[k] || {}).name}.`, key: k };
            });
            if (!r) return;
            if (r.result.error) return R({ success: false, message: r.result.error });
            sendPlayerState(username, r.p);
            R({ success: true, message: r.result.message });
        });
    }

    return { closeIfNeeded, attach, settle, podium, EX };
}

module.exports = { setup, EX };
