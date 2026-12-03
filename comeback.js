// comeback.js – „HIÁNYZOL A ZÓNÁBÓL” (v0.1.101): visszatérő csomag és értesítés a régóta nem játszóknak.
// - Aki legalább MIN_DAYS napja nem lépett be, belépéskor csomagot kap (COOLDOWN_DAYS naponta legfeljebb egyszer),
//   és egy ablakban látja, mi jött a játékba, amióta utoljára itt járt.
// - Telefonos értesítés: a távollét 5. és 12. napján egy-egy, délután fél hatkor (egy távollét alatt legfeljebb kettő).
const DAY = 86400000;
const TZ = 'Europe/Budapest';
const RULES = {
    MIN_DAYS: 5,
    BIG_DAYS: 14,
    COOLDOWN_DAYS: 30,
    MIN_LEVEL: 2,
    PUSH_DAYS: [5, 12],     // a távollét hányadik napján megy értesítés
    PUSH_HOUR: 17, PUSH_MIN: 30,
    PUSH_MAX_DAYS: 30       // ennél régebben eltűnteknek már nem írunk
};
const PACK_SMALL = { money: 50, items: [['crate_survival', 1], ['bandage', 3], ['water_bottle', 2], ['mre_ration', 1]] };
const PACK_BIG = { money: 50, items: [['crate_survival', 1], ['crate_weapon', 1], ['bandage', 3], ['water_bottle', 2], ['mre_ration', 2]] };

// belépéskor: jár-e csomag (a lastSeen frissítése ELŐTT kell hívni). Visszaad: null, vagy { days, since, money, items }
function packFor(p, now) {
    if (!p || p.dead || !p.lastSeen) return null;
    if ((Number(p.level) || 1) < RULES.MIN_LEVEL) return null;
    const away = now - Number(p.lastSeen);
    if (!(away >= RULES.MIN_DAYS * DAY)) return null;
    if (p.comebackAt && now - Number(p.comebackAt) < RULES.COOLDOWN_DAYS * DAY) return null;
    const days = Math.floor(away / DAY);
    const pack = days >= RULES.BIG_DAYS ? PACK_BIG : PACK_SMALL;
    return { days, since: Number(p.lastSeen), money: pack.money, items: pack.items.map(([key, count]) => ({ key, count })) };
}

function pushText(days) {
    return days >= 12
        ? { title: 'Hiányzol a Zónából', body: 'Rég jártál erre, túlélő. Azóta sok minden változott, és egy nagyobb csomag vár rád, ha visszatérsz.', url: '/', tag: 'sg-comeback' }
        : { title: 'Hiányzol a Zónából', body: 'Pár napja nem láttunk. Egy csomag vár rád a következő belépéskor, és közben új dolgok kerültek a játékba.', url: '/', tag: 'sg-comeback' };
}

function setup(ctx) {
    const { PlayerModel, push, logEvent, noTimers } = ctx;
    const hm = (now) => { const s = new Date(now).toLocaleTimeString('en-GB', { timeZone: TZ, hour12: false }); return { h: Number(s.slice(0, 2)), m: Number(s.slice(3, 5)) }; };
    const dayKey = (now) => new Date(now).toLocaleDateString('sv-SE', { timeZone: TZ });
    let lastRun = '';
    // a régóta nem látott játékosok értesítése (naponta egyszer, fél hatkor)
    async function run(force, nowArg) {
        const now = nowArg || Date.now(), t = hm(now), today = dayKey(now);
        if (!force && (lastRun === today || t.h !== RULES.PUSH_HOUR || t.m < RULES.PUSH_MIN)) return { sent: 0 };
        lastRun = today;
        const minSeen = now - RULES.PUSH_MAX_DAYS * DAY, maxSeen = now - RULES.PUSH_DAYS[0] * DAY;
        const users = await PlayerModel.find({ 'playerData.lastSeen': { $gte: minSeen, $lte: maxSeen }, 'playerData.dead': { $ne: true } },
            { username: 1, cbPush: 1, 'playerData.lastSeen': 1, 'playerData.level': 1 }).lean();
        let sent = 0;
        for (const u of users) {
            const seen = u.playerData.lastSeen, days = Math.floor((now - seen) / DAY);
            if ((u.playerData.level || 1) < RULES.MIN_LEVEL) continue;
            const st = u.cbPush && u.cbPush.seen === seen ? u.cbPush : { seen, n: 0 };
            const due = RULES.PUSH_DAYS.filter(d => days >= d).length; // hány értesítés járt volna eddig
            if (st.n >= due) continue;
            const ok = await push.notifyUser(u.username, pushText(days)).catch(() => 0);
            // egyszerre csak egy megy (a kimaradtakat nem pótoljuk); akkor is továbblépünk, ha nincs feliratkozása
            await PlayerModel.updateOne({ username: u.username }, { cbPush: { seen, n: due, at: now } }).catch(() => { });
            if (ok) { sent++; if (logEvent) logEvent('comeback_push', u.username, { days }); }
        }
        return { sent, checked: users.length };
    }
    if (!noTimers) setInterval(() => run(false).catch(() => { }), 10 * 60000);
    return { run, packFor };
}

module.exports = { setup, packFor, pushText, RULES, PACK_SMALL, PACK_BIG, DAY };
