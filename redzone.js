// VÖRÖS ZÓNÁK (v0.1.178)
// Naponta néhány vörös kör nyílik egy-egy aktív játékos környékén (1–3 km-re, 300–500 m sugár, 8 óráig).
// A körön belül gyakoribb a támadás (épületben és az utcán), erősebbek a szörnyek, jobb a zsákmány.
// A kör közepén egy FŐELLENSÉG áll: közös körökkel harcolnak ellene (mindenki lép, utána ő támad; 20 mp / kör).
// 0 életnél leterítve: 2 körön belül egy társ felsegítheti, különben szokásos halál. Jutalom: XP mindenkinek, aki
// legalább 2-szer lépett; a zsákmány egy közös zsákba kerül a főellenség helyén.
const mongoose = require('mongoose');

const RZ = {
    PER_DAY: 4, DURATION_MS: 8 * 3600000, MIN_R: 300, MAX_R: 500, MIN_OFF: 1000, MAX_OFF: 3000, SPACING_M: 3000,
    HOURS: [8, 22],               // ennyi óra között nyílik új zóna (magyar idő)
    NOTIFY_M: 5000,               // ennyin belül szól (online és otthon)
    ENC_MULT: 2.5, ENC_ADD: 0.08, ENC_CAP: 0.7,   // épületben: gyakoribb támadás
    ROAM_MULT: 2, ROAM_AGGRO: 0.85,               // utcán: több és vérszomjasabb kóborló
    STEP: 2,                      // a zóna szörnyei ennyi fokkal erősebbek
    COLOSSUS: { CHANCE: 0.1, HP: 1.25, DMG: 1.15 }, // a Kolosszus népe (nem hirdetjük)
    BOSS_RANGE: 60, JOIN_RANGE: 100, JOIN_ROUNDS: 999, /* v0.1.186: a társak bármelyik körben beállhatnak */ ROUND_MS: 20000, MISS_OUT: 3, DOWN_ROUNDS: 2, MIN_ACTS: 2,
    PER_EXTRA: 0.8,               // főellenség élete: × (1 + 0,8 × (létszám − 1))
    REGEN_PCT_10M: 0.1            // harc nélkül 10 percenként ennyit gyógyul
};
// főellenségek: alapértékek (a legerősebb résztvevő szintjéhez igazítva), népe, képessége
const BOSSES = {
    tuner:            { name: 'A Hangoló',         hp: 1300, dmg: 46, minions: ['shade', 'fogling', 'wavewalker'], ability: 'scream', xp: 450, trophy: 'tuner_crown' },
    colossus:         { name: 'A Kolosszus',       hp: 3200, dmg: 62, minions: ['mutant', 'beast', 'bonecrusher'], ability: 'quake', xp: 1100, trophy: 'colossus_skull' },
    choir:            { name: 'A Kórus',           hp: 1400, dmg: 42, minions: ['ghoul', 'hospital_ghoul', 'prophet'], ability: 'song', xp: 450, trophy: 'choir_tongue' },
    bog_mother:       { name: 'A Lápanya',         hp: 1300, dmg: 40, minions: ['swamp_ghoul', 'fogling', 'ghoul'], ability: 'fog', xp: 450, trophy: 'bog_heart' },
    cordon_commander: { name: 'A Kordon-parancsnok', hp: 1200, dmg: 48, minions: ['cordon_soldier', 'deserter', 'mercenary'], ability: 'grenade', xp: 450, trophy: 'commander_insignia' },
    // v0.1.202: a Vértehén csak a tapasztalt (11.+ szintű) túlélők környékén nyílik; vért szív, a sebzése egy részét visszagyógyítja
    blood_cow:        { name: 'A Vértehén',        hp: 1500, dmg: 52, minions: ['pack_alpha', 'bonecrusher', 'beast'], ability: 'drain', xp: 650, trophy: 'blood_bell', minLvl: 11 }
};
const NORMAL = ['tuner', 'choir', 'bog_mother', 'cordon_commander', 'blood_cow'];
const DRAIN = { HIT: 0.25, BITE: 1, BITE_MULT: 1.3 }; // Vértehén: sima ütésnél a sebzés 25%-át, harapásnál 100%-át gyógyítja vissza
const LOOT = {
    common: [['medkit', 1], ['antirad_pills', 2], ['ammo_762', 20], ['ammo_9mm', 25], ['ammo_556', 15], ['ammo_545', 20], ['ammo_sniper', 10], ['box_ammo_762', 1], ['compression_bandage', 2], ['canned_bacon', 2], ['repair_kit', 1], ['gun_cleaning_kit', 1]],
    rare: [['night_vision', 1], ['acog_scope', 1], ['kevlar_vest', 1], ['ext_mag', 1], ['adrenaline_shot', 1], ['gold_bar', 1], ['diamond_gem', 1], ['bp_gun_modern', 1], ['bp_gun_ak47', 1]],
    cordon: [['ammo_762', 40], ['ammo_556', 30], ['ammo_939', 15], ['ak74', 1], ['b2_carbine', 1], ['frag_grenade', 2], ['gun_barrel_long', 1], ['gun_bolt', 1], ['bp_gun_nagant', 1], ['ak47', 1]]
};

function setup(ctx) {
    const { io, activePlayers, withPlayer, sendPlayerState, haversine, itemDatabase, Combat, SurvivalStats, grantXp, addFatigue, bumpStat, logEvent,
        notifyPush, discordPost, placeName, partyMates, dropBag, SettingModel, shelterIndex, killPlayerHook } = ctx;
    const noTimers = !!process.env.SG_NO_TIMERS;
    const ZoneModel = mongoose.models.SurvivalRedZone || mongoose.model('SurvivalRedZone', new mongoose.Schema({
        _id: String, lat: Number, lng: Number, r: Number, boss: String, at: Number, until: Number, hp: { type: Number, default: null }, max: { type: Number, default: null },
        hpAt: Number, defeatedAt: Number, winners: [String], place: String, manual: Boolean, by: String
    }, { versionKey: false }));
    let zones = [];             // élő zónák (memória, az adatbázisból töltve)
    let settings = { on: true, perDay: RZ.PER_DAY };
    const fights = new Map();   // zónaId -> harc
    const fightOf = new Map();  // játékos -> zónaId
    const now = () => Date.now();
    const dayKey = (t) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Budapest', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t || now()));
    const hourOf = (t) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Budapest', hour: '2-digit', hour12: false }).format(new Date(t || now()))) % 24;
    const emitTo = (n, ev, d) => { const e = activePlayers[n]; if (e) io.to(e.socketId).emit(ev, d); };
    const fresh = (e) => e && typeof e.lat === 'number' && e.positionAt && now() - e.positionAt < 3 * 60000;
    const offset = (lat, lng, m, ang) => [lat + (m * Math.cos(ang)) / 111320, lng + (m * Math.sin(ang)) / (111320 * Math.cos(lat * Math.PI / 180))];

    async function load() {
        try { zones = (await ZoneModel.find({ until: { $gt: now() } }).lean()) || []; } catch (e) { zones = []; }
        try { if (SettingModel) { const d = await SettingModel.findById('redzone').lean(); if (d && d.value) settings = { ...settings, ...d.value }; } } catch (e) { /* */ }
        broadcast();
    }
    load();

    // ---- a térképre ----
    function bossHp(z) {
        if (z.hp === null || z.hp === undefined || !z.max) return null;
        const f = fights.get(z._id);
        if (f) return { hp: Math.round(f.boss.hp), max: f.boss.max };
        // harc nélkül lassan gyógyul
        const steps = Math.floor((now() - (z.hpAt || now())) / 600000);
        return { hp: Math.min(z.max, Math.round(z.hp + z.max * RZ.REGEN_PCT_10M * steps)), max: z.max };
    }
    function pub(z) {
        const b = BOSSES[z.boss] || {}, f = fights.get(z._id), h = bossHp(z);
        return { id: z._id, lat: z.lat, lng: z.lng, r: z.r, boss: z.boss, name: b.name, until: z.until, place: z.place || '', defeated: !!z.defeatedAt,
            hp: h ? h.hp : null, max: h ? h.max : null, fight: f ? { round: f.round, n: Object.keys(f.p).length, open: f.round <= RZ.JOIN_ROUNDS } : null };
    }
    function list() { return zones.filter(z => z.until > now()).map(pub); }
    // v0.1.179: a zóna csak annak látszik, aki 5 km-en belül van (vagy a menedéke), aki a harcban van, vagy aki koordinátával bejelölte (térkép/GPS)
    function seen(n, z) {
        const e = activePlayers[n]; if (!e) return false;
        if (fightOf.get(n) === z._id) return true;
        if (typeof e.lat === 'number' && haversine(e.lat, e.lng, z.lat, z.lng) <= RZ.NOTIFY_M) return true;
        const s = shelterIndex && shelterIndex.get && shelterIndex.get(n); if (s && typeof s.lat === 'number' && haversine(s.lat, s.lng, z.lat, z.lng) <= RZ.NOTIFY_M) return true;
        return !!(ctx.zoneSeen && ctx.zoneSeen(n, z));
    }
    function listFor(n) { return zones.filter(z => z.until > now() && seen(n, z)).map(pub); }
    const sentSig = new Map();
    function sendTo(n, force) { const l = listFor(n), sig = l.map(z => z.id + ':' + z.hp + ':' + (z.fight ? z.fight.round + '/' + z.fight.n : '') + (z.defeated ? 'd' : '')).join(','); if (!force && sentSig.get(n) === sig) return; sentSig.set(n, sig); emitTo(n, 'redzones', l); }
    function broadcast() { Object.keys(activePlayers).forEach(n => sendTo(n)); }
    if (!noTimers) { const t2 = setInterval(() => { try { broadcast(); } catch (e) { /* */ } if (sentSig.size > 5000) sentSig.clear(); }, 30000); if (t2.unref) t2.unref(); } // a mozgás miatt
    function zoneAt(lat, lng) {
        if (typeof lat !== 'number' || typeof lng !== 'number') return null;
        return zones.find(z => z.until > now() && !z.defeatedAt && haversine(lat, lng, z.lat, z.lng) <= z.r) || null;
    }

    // ---- megnyitás ----
    async function open(lat, lng, opts) {
        opts = opts || {};
        const pool = NORMAL.filter(k => !BOSSES[k].minLvl || (opts.lvl || 0) >= BOSSES[k].minLvl);
        const boss = opts.boss && BOSSES[opts.boss] ? opts.boss : (Math.random() < RZ.COLOSSUS.CHANCE ? 'colossus' : pool[Math.floor(Math.random() * pool.length)]);
        const z = { _id: 'rz' + now().toString(36) + Math.floor(Math.random() * 1e4).toString(36), lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6,
            r: opts.r || Math.round(RZ.MIN_R + Math.random() * (RZ.MAX_R - RZ.MIN_R)), boss, at: now(), until: now() + (opts.hours ? opts.hours * 3600000 : RZ.DURATION_MS),
            hp: null, max: null, hpAt: now(), winners: [], place: '', manual: !!opts.manual, by: opts.by || '' };
        try { z.place = (placeName ? await placeName(z.lat, z.lng) : '') || ''; } catch (e) { z.place = ''; }
        zones.push(z);
        await ZoneModel.create(z).catch(() => { });
        broadcast();
        announce(z);
        if (logEvent) logEvent('redzone_open', opts.by || null, { boss, lat: z.lat, lng: z.lng, manual: !!opts.manual });
        return z;
    }
    function announce(z) {
        const b = BOSSES[z.boss], where = z.place ? `${z.place} közelében` : 'a közeledben';
        const text = `Vörös zóna nyílt ${where}! A közepén ${b.name} vár, a körben erősebb szörnyek és jobb zsákmány. Nagyjából 8 óráig marad.`;
        const told = new Set();
        Object.values(activePlayers).forEach(e => {
            if (!fresh(e) || haversine(e.lat, e.lng, z.lat, z.lng) > RZ.NOTIFY_M) return;
            told.add(e.username); emitTo(e.username, 'redzone_msg', { text, id: z._id });
        });
        if (notifyPush) {
            const near = new Set(told);
            if (shelterIndex) for (const [owner, s] of shelterIndex) if (s && typeof s.lat === 'number' && haversine(s.lat, s.lng, z.lat, z.lng) <= RZ.NOTIFY_M) near.add(owner);
            near.forEach(n => notifyPush(n, 'Vörös zóna nyílt', text));
        }
        const coords = `${z.lat.toFixed(4)}, ${z.lng.toFixed(4)}`; // v0.1.179: koordinátával (Topográfiai Térképpel vagy GPS-szel bejelölhető)
        if (ctx.radioPost) Promise.resolve(ctx.radioPost('Zónariasztás', `Vörös zóna nyílt${z.place ? ' ' + z.place + ' közelében' : ''}! Koordináta: ${coords}. A közepén ${b.name} vár.`)).catch(() => { });
        if (discordPost) discordPost('Vörös zóna nyílt', `**${z.place || 'Ismeretlen helyen'}**\nKoordináta: **${coords}**\nA zóna közepén **${b.name}** vár. A körön belül gyakoribbak a támadások, de jobb a zsákmány.\nNagyjából 8 óráig marad, vagy amíg le nem győzik.\n_Topográfiai Térképpel vagy GPS készülékkel beírhatod a koordinátát, és a zóna megjelenik a térképeden._`, 'events').catch(() => { });
    }
    async function tick() {
        const t = now();
        const before = zones.length;
        zones = zones.filter(z => z.until > t);
        if (zones.length !== before) broadcast();
        if (!settings.on) return;
        const h = hourOf(t); if (h < RZ.HOURS[0] || h >= RZ.HOURS[1]) return;
        const today = dayKey(t);
        let n = 0; try { n = await ZoneModel.countDocuments({ at: { $gte: t - 26 * 3600000 }, manual: { $ne: true } }); } catch (e) { return; }
        const todays = (await ZoneModel.find({ at: { $gte: t - 26 * 3600000 } }, { at: 1, manual: 1 }).lean().catch(() => [])).filter(z => !z.manual && dayKey(z.at) === today).length;
        void n;
        const per = Math.max(0, Math.min(20, Math.round(Number(settings.perDay) || 0)));
        if (todays >= per) return;
        // a nap hátralévő részére elosztva: óránként legfeljebb egy, kis véletlennel
        const hoursLeft = Math.max(1, RZ.HOURS[1] - h);
        if (Math.random() > Math.min(1, (per - todays) / hoursLeft * 0.5 + 0.05)) return;
        const cand = Object.values(activePlayers).filter(e => fresh(e) && !(Admin_isStaff(e.username)));
        if (!cand.length) return;
        const e = cand[Math.floor(Math.random() * cand.length)];
        for (let tries = 0; tries < 6; tries++) {
            const [lat, lng] = offset(e.lat, e.lng, RZ.MIN_OFF + Math.random() * (RZ.MAX_OFF - RZ.MIN_OFF), Math.random() * Math.PI * 2);
            if (zones.some(z => haversine(z.lat, z.lng, lat, lng) < RZ.SPACING_M)) continue;
            await open(lat, lng, { lvl: e.level || 1 });
            return;
        }
    }
    const Admin_isStaff = (n) => (ctx.isStaff ? ctx.isStaff(n) : false);
    if (!noTimers) { const t = setInterval(() => tick().catch(() => { }), 10 * 60000); if (t.unref) t.unref(); }

    // ---- a zóna hatása (a szerver hívja) ----
    // épületben: { mult, enemyKey, step, hpMul, dmgMul } vagy null
    function buildingEffect(b) {
        const z = b && zoneAt(b.lat, b.lng); if (!z) return null;
        return effectOf(z);
    }
    function effectOf(z) {
        const B = BOSSES[z.boss];
        const col = z.boss === 'colossus';
        return { zone: z._id, minions: B.minions, step: RZ.STEP, hpMul: col ? RZ.COLOSSUS.HP : 1, dmgMul: col ? RZ.COLOSSUS.DMG : 1, enc: RZ, roamMult: RZ.ROAM_MULT, roamAggro: RZ.ROAM_AGGRO };
    }
    function pointEffect(lat, lng) { const z = zoneAt(lat, lng); return z ? effectOf(z) : null; }
    // a zóna szörnye: a népéből, a játékoshoz igazítva, plusz fokokkal
    function zoneEnemy(p, fx, opts) {
        const key = fx.minions[Math.floor(Math.random() * fx.minions.length)];
        const base = Combat.ENEMIES[key];
        const threat = Combat.threatOf(p, itemDatabase) + fx.step;
        const sc = Combat.matchEnemy(p, itemDatabase, base, Combat.scaleEnemy(base, threat, base.lvl), fx.step); // v0.2: igazított, plusz a zóna fokai
        const hp = Math.round(sc.hp * fx.hpMul), dmg = Math.round(sc.dmg * fx.dmgMul);
        const e = { key, name: sc.name, avatar: base.avatar, lvl: sc.lvl + fx.step, hp, maxHp: hp, dmg, rank: sc.rank || undefined };
        return Object.assign(e, Combat.xpTag(p, itemDatabase, e)); // v0.2: XP a valódi nehézség szerint
    }

    // ---- FŐELLENSÉG-HARC ----
    // a főellenség a résztvevők erejéhez igazodik: élete ≈ ROUNDS kör a közös sebzésükkel, ütése ≈ egy átlagos résztvevő életének 1/HITS része
    // v0.1.185: csoportos ellenfél. Az élete legalább 2,5 fős csapatra méretezett (egyedül kb. 26 kör, és közben folyamatosan ütik),
    // az ütése kb. 4 találatból viszi le az átlagos életet. Egyedül szinte esélytelen, csak jó páncéllal és sok gyógyítással; ketten is kemény.
    const TUNE = { ROUNDS: 12, HITS: 4, GROUP_MIN: 2.5, COLOSSUS_HP: 2.2, COLOSSUS_DMG: 1.3, MIN_HP: 800 };
    function bossStats(z, fighters) {
        const B = BOSSES[z.boss], col = z.boss === 'colossus';
        // v0.1.184: a stáb (admin, tesztfiókok) nem számít bele a főellenség erejébe, különben a 999-es szintjük elrontja
        // (pl. egy 5000 életű admin mellett a főellenség egy ütéssel leviszi a sima játékost). Ha csak stáb harcol, akkor őket vesszük.
        const all = Object.entries(fighters), normal = all.filter(([n]) => !Admin_isStaff(n));
        const list = (normal.length ? normal : all).map(([, x]) => x);
        const n = Math.max(1, list.length);
        const avgDpr = list.reduce((a, x) => a + (x.dpr || 30), 0) / n;
        const avgMax = list.reduce((a, x) => a + (x.max || 100), 0) / n;
        const rel = B.hp / 1300, relD = B.dmg / 45; // a fajták egymáshoz mért ereje
        const crew = 1 + RZ.PER_EXTRA * (Math.max(n, TUNE.GROUP_MIN) - 1); // 1-2 főnél is 2,5 fős csapatnyi élet
        const max = Math.round(Math.max(TUNE.MIN_HP, avgDpr * TUNE.ROUNDS * crew * rel) * (col ? TUNE.COLOSSUS_HP : 1));
        const dmg = Math.round(avgMax / TUNE.HITS * relD * (col ? TUNE.COLOSSUS_DMG : 1));
        return { max, dmg };
    }
    function view(f, me) {
        const z = zones.find(x => x._id === f.zone) || {};
        return { id: f.zone, boss: f.bossKey, name: BOSSES[f.bossKey].name, round: f.round, deadline: f.deadline, hp: Math.round(f.boss.hp), max: f.boss.max,
            add: f.add && f.add.hp > 0 ? { name: f.add.name, hp: Math.round(f.add.hp), max: f.add.max } : null, fog: !!f.fog, open: f.round <= RZ.JOIN_ROUNDS, place: z.place || '',
            me: f.p[me] ? { acted: !!f.p[me].acted, down: !!f.p[me].down, stunned: !!f.p[me].stunned, healed: f.p[me].healedRound === f.round, poison: f.p[me].poison || 0 } : null,
            players: Object.entries(f.p).map(([n, x]) => ({ name: n, avatar: x.avatar || '', hp: Math.round(x.hp), max: x.max, acted: !!x.acted, down: !!x.down, out: !!x.out, stunned: !!x.stunned, poison: x.poison || 0 })),
            log: f.log.slice(-14), ended: f.ended || null };
    }
    function push(f) { Object.keys(f.p).forEach(n => emitTo(n, 'boss_state', view(f, n))); broadcast(); }
    function say(f, text, kind) { f.log.push({ t: now(), text, kind: kind || '' }); }
    const alive = (f) => Object.entries(f.p).filter(([, x]) => !x.out && !x.down);

    async function snap(name) { // a játékos élete és szintje
        const r = await withPlayer(name, (p) => {
            // a várható sebzése körönként (a legjobb fegyvere)
            let best = 0;
            Combat.WEAPON_SLOTS.forEach(sl => { try { const w = Combat.weaponInfo(p, itemDatabase, sl); best = Math.max(best, w.dmg || 0); } catch (e) { /* */ } });
            const dpr = Math.max(10, best + ((p.level || 1) - 1) * (Combat.RULES.LEVEL_DMG_BONUS || 0) + (Combat.RULES.DMG_RANDOM || 0) / 2);
            return { save: false, hp: p.hp, max: SurvivalStats.computeStats(p, itemDatabase).maxHp, lvl: p.level || 1, dead: !!p.dead, busy: !!p.combat, dpr, avatar: p.avatar || '' };
        });
        return r && r.result;
    }
    async function start(name, zoneId) {
        const z = zones.find(x => x._id === zoneId && x.until > now());
        if (!z || z.defeatedAt) return { error: 'Ez a zóna már bezárult.' };
        const e = activePlayers[name]; if (!fresh(e)) return { error: 'Várd meg a friss GPS pozíciót!' };
        const d = haversine(e.lat, e.lng, z.lat, z.lng);
        if (fightOf.has(name)) return { error: 'Már harcolsz a főellenséggel.' };
        let f = fights.get(z._id);
        if (f) { // beállás
            if (f.round > RZ.JOIN_ROUNDS) return { error: 'A harc már javában tart, most nem tudsz beállni.' };
            if (d > RZ.JOIN_RANGE) return { error: `Menj közelebb (${RZ.JOIN_RANGE} m-en belül), hogy beállhass a harcba! Most ${Math.round(d)} m.` };
        } else if (d > RZ.BOSS_RANGE) return { error: `Menj közelebb a főellenséghez (${RZ.BOSS_RANGE} m-en belül)! Most ${Math.round(d)} m.` };
        const s = await snap(name); if (!s || s.dead) return { error: 'Most ezt nem teheted.' };
        if (s.busy) return { error: 'Előbb fejezd be a mostani harcodat!' };
        if (s.hp < 1) return { error: 'Túl gyenge vagy a harchoz.' };
        if (!f) {
            const st = bossStats(z, { [name]: { dpr: s.dpr, max: s.max } });
            const h = bossHp(z);
            const frac = h && h.max ? h.hp / h.max : 1;
            f = { zone: z._id, bossKey: z.boss, round: 1, deadline: now() + RZ.ROUND_MS, boss: { hp: Math.round(st.max * frac), max: st.max, dmg: st.dmg, frac }, topLvl: s.lvl,
                p: {}, log: [], add: null, addCalled: false, fog: false, timer: null, startedAt: now() };
            fights.set(z._id, f);
            say(f, `${name} megtámadta: ${BOSSES[z.boss].name}!`, 'start');
            // a partytársak és a közeliek hívása
            (partyMates ? partyMates(name) : []).forEach(m => {
                const me2 = activePlayers[m]; if (!fresh(me2)) return;
                const dm = haversine(me2.lat, me2.lng, z.lat, z.lng);
                if (dm <= RZ.JOIN_RANGE + 50) emitTo(m, 'boss_invite', { id: z._id, from: name, boss: BOSSES[z.boss].name, dist: Math.round(dm) });
            });
            schedule(f);
        } else say(f, `${name} beállt a harcba!`, 'join');
        f.p[name] = { avatar: s.avatar, hp: s.hp, max: s.max, lvl: s.lvl, dpr: s.dpr, acted: false, acts: 0, miss: 0, down: 0, out: false, healedRound: 0, dmg: 0 };
        fightOf.set(name, z._id);
        // a létszámhoz igazítás: a meglévő sebzés aránya megmarad
        const n = Object.keys(f.p).length;
        f.topLvl = Math.max(f.topLvl, s.lvl);
        const st2 = bossStats(z, f.p);
        const ratio = f.boss.hp / Math.max(1, f.boss.max);
        f.boss.max = st2.max; f.boss.hp = Math.round(st2.max * ratio); f.boss.dmg = st2.dmg;
        z.hp = f.boss.hp; z.max = f.boss.max;
        push(f);
        return { ok: true, message: n === 1 ? `Megtámadtad: ${BOSSES[z.boss].name}. Minden körben egyet léphetsz, utána ő jön.` : 'Beálltál a harcba.' };
    }
    function schedule(f) {
        clearTimeout(f.timer);
        f.timer = setTimeout(() => { bossPhase(f).catch(err => console.error('Főellenség hiba:', err.message)); }, Math.max(200, f.deadline - now()));
    }
    function maybeEarly(f) {
        const need = alive(f).filter(([, x]) => !x.stunned);
        if (need.length && need.every(([, x]) => x.acted)) { clearTimeout(f.timer); setTimeout(() => bossPhase(f).catch(err => console.error('Főellenség hiba:', err.message)), 600); }
    }

    // játékos lépése: { type: 'attack', slot } | { type: 'heal', item, target } | { type: 'throw', item } | { type: 'flee' }
    async function act(name, d) {
        const id = fightOf.get(name), f = id && fights.get(id);
        if (!f || f.ended) return { error: 'Nem harcolsz főellenséggel.' };
        const me = f.p[name];
        if (me.out) return { error: 'Már kiestél ebből a harcból.' };
        if (me.down) return { error: 'Le vagy terítve: várd, hogy egy társad felsegítsen!' };
        if (me.stunned) return { error: 'Kábult vagy, ebben a körben nem léphetsz.' };
        const type = String(d.type || '');
        if (type === 'flee') {
            me.out = true; me.fled = true; fightOf.delete(name);
            say(f, `${name} elmenekült a harcból.`, 'flee');
            await withPlayer(name, (p) => { addFatigue(p, 5); return {}; }).then(r => r && r.p && sendPlayerState(name, r.p)).catch(() => { });
            emitTo(name, 'boss_state', { ...view(f, name), left: true });
            if (!alive(f).length) await finish(f, 'fled');
            else { push(f); maybeEarly(f); }
            return { ok: true, message: 'Elmenekültél a főellenség elől.' };
        }
        if (type === 'heal') {
            if (me.healedRound === f.round) return { error: 'Ebben a körben már gyógyítottál.' };
            const target = d.target && f.p[d.target] ? String(d.target) : name;
            const tx = f.p[target];
            if (tx.out) return { error: 'Ő már nincs a harcban.' };
            const item = itemDatabase[d.item];
            if (!item || !item.effects || !(item.effects.hp > 0)) return { error: 'Ezzel nem lehet gyógyítani.' };
            const reviving = !!tx.down;
            // a tárgy a gyógyítótól fogy, az élet a célpontnál nő
            const took = await withPlayer(name, (p) => {
                const slot = p.inventory.find(s => s.key === d.item && s.count > 0); if (!slot) return { save: false, error: 'Nincs ilyen tárgyad.' };
                slot.count -= 1; if (slot.count <= 0) p.inventory = p.inventory.filter(s => s !== slot);
                if (target === name) { const mx = SurvivalStats.computeStats(p, itemDatabase).maxHp; SurvivalStats.applyEffects(p, item.effects, mx); me.hp = p.hp; }
                return {};
            });
            if (!took || (took.result && took.result.error)) return { error: (took && took.result && took.result.error) || 'Hiba történt.' };
            if (took.p) sendPlayerState(name, took.p);
            if (target !== name || reviving) {
                const r2 = await withPlayer(target, (p) => {
                    const mx = SurvivalStats.computeStats(p, itemDatabase).maxHp;
                    if (reviving) p.hp = Math.max(p.hp, Math.round(mx * 0.3));
                    SurvivalStats.applyEffects(p, item.effects, mx);
                    return {};
                });
                if (r2 && r2.p) { tx.hp = r2.p.hp; sendPlayerState(target, r2.p); }
            }
            if (d.item === 'antidote' || (item.effects && item.effects.cure)) tx.poison = 0;
            if (reviving) { tx.down = 0; say(f, `${name} felsegítette: ${target}!`, 'revive'); }
            else say(f, target === name ? `${name} bekötözte magát (${item.name}).` : `${name} ellátta: ${target} (${item.name}).`, 'heal');
            me.healedRound = f.round;
            // a gyógyítás nem a kör lépése (mint a sima harcban), kivéve a felsegítést
            if (reviving) { me.acted = true; me.acts += 1; }
            else me.acts += 0.5;
            push(f); maybeEarly(f);
            return { ok: true };
        }
        if (me.acted) return { error: 'Ebben a körben már léptél. Várd meg a főellenséget!' };
        if (type === 'attack' || type === 'throw') {
            const onAdd = d.target === 'add' && f.add && f.add.hp > 0;
            const tgt = onAdd ? f.add : f.boss;
            let res = null;
            const r = await withPlayer(name, (p) => {
                const fake = { enemy: { key: onAdd ? 'cordon_soldier' : 'tuner', hp: tgt.hp, maxHp: tgt.max, dmg: 0 }, round: 1, stunned: true, struck: true };
                const step = type === 'throw' ? Combat.throwItem(p, fake, itemDatabase, String(d.item || ''), Math.random) : Combat.attack(p, fake, itemDatabase, Math.random, Combat.WEAPON_SLOTS.includes(d.slot) ? d.slot : 'weapon');
                if (step.error) return { save: false, error: step.error };
                let dealt = Math.max(0, tgt.hp - fake.enemy.hp);
                if (f.fog && type === 'attack' && Math.random() < 0.5) dealt = 0;
                if (step.recovered && ctx.addItem) ctx.addItem(p, step.recovered, 1);
                if (type === 'attack' && ctx.wearEquipment) { const sl = Combat.WEAPON_SLOTS.includes(d.slot) ? d.slot : 'weapon'; if (p.equipment[sl]) ctx.wearEquipment(p, sl, 1); }
                res = { dealt, crit: (step.events || []).some(ev => ev.type === 'crit'), weapon: ((step.events || [])[0] || {}).weapon || ((step.events || [])[0] || {}).item || '', fled: step.outcome === 'fled' };
                return {};
            });
            if (!r || (r.result && r.result.error)) return { error: (r && r.result && r.result.error) || 'Hiba történt.' };
            if (r.p) sendPlayerState(name, r.p);
            tgt.hp = Math.max(0, tgt.hp - res.dealt);
            me.dmg += res.dealt; me.acted = true; me.acts += 1; me.miss = 0;
            say(f, res.dealt ? `${name}${res.crit ? ' KRITIKUS' : ''} találat${res.weapon ? ` (${res.weapon})` : ''}: −${res.dealt}${onAdd ? ` (${f.add.name})` : ''}` : `${name} lövése mellément a ködben.`, res.crit ? 'crit' : 'hit');
            if (onAdd && f.add.hp <= 0) say(f, `${f.add.name} elesett!`, 'kill');
            if (!onAdd) { const z = zones.find(x => x._id === f.zone); if (z) { z.hp = f.boss.hp; z.hpAt = now(); } }
            if (f.boss.hp <= 0) { await finish(f, 'won'); return { ok: true }; }
            push(f); maybeEarly(f);
            return { ok: true };
        }
        return { error: 'Ismeretlen lépés.' };
    }

    // a főellenség köre
    async function bossPhase(f) {
        if (f.ended) return;
        const B = BOSSES[f.bossKey];
        // aki nem lépett: kimarad, 3 kimaradás után kiesik
        for (const [n, x] of Object.entries(f.p)) {
            if (x.out || x.down) continue;
            if (x.stunned) { x.stunned = false; continue; }
            if (!x.acted) { x.miss += 1; if (x.miss >= RZ.MISS_OUT) { x.out = true; fightOf.delete(n); say(f, `${n} nem lépett 3 körön át, kiesett a harcból.`, 'out'); emitTo(n, 'boss_state', { ...view(f, n), left: true }); } }
        }
        const targets = alive(f);
        if (!targets.length) { await finish(f, Object.values(f.p).some(x => x.down) ? 'lost' : 'fled'); return; }
        f.fog = false;
        const hits = []; // [név, sebzés-szorzó]
        const special = f.round % 3 === 0 || (f.bossKey === 'colossus' && f.boss.hp < f.boss.max * 0.5 && f.round % 2 === 0);
        const pickN = (k) => targets.slice().sort(() => Math.random() - 0.5).slice(0, k).map(([n]) => n);
        if (special) {
            if (B.ability === 'scream') { say(f, `${B.name}: SIKOLY! Mindenkit megráz.`, 'ability'); targets.forEach(([n]) => hits.push([n, 0.6])); const s = pickN(1)[0]; if (s) { f.p[s].stunned = true; say(f, `${s} elkábult egy körre.`, 'ability'); } }
            else if (B.ability === 'quake') { const all = f.boss.hp < f.boss.max * 0.5; say(f, `${B.name}: FÖLDRENGÉS!`, 'ability'); (all ? targets.map(([n]) => n) : pickN(Math.min(3, Math.max(2, targets.length)))).forEach(n => hits.push([n, 1])); }
            else if (B.ability === 'song') { say(f, `${B.name} rákezd az énekre, és sebei begyógyulnak.`, 'ability'); pickN(2).forEach(n => hits.push([n, 0.9])); f.boss.hp = Math.min(f.boss.max, Math.round(f.boss.hp + f.boss.max * 0.06)); }
            else if (B.ability === 'fog') { say(f, `${B.name} sűrű ködöt fúj: a következő körben nehéz célozni! Kettőtöket megmérgez.`, 'ability'); f.fog = true; pickN(2).forEach(n => { f.p[n].poison = 3; }); hits.push([pickN(1)[0], 0.6]); }
            else if (B.ability === 'grenade') { say(f, `${B.name} gránátot dob!`, 'ability'); targets.forEach(([n]) => hits.push([n, 0.7])); }
            else if (B.ability === 'drain') { const v = pickN(1)[0]; say(f, `${B.name} belemar valakibe: ${v} vérét szívja!`, 'ability'); hits.push([v, DRAIN.BITE_MULT, DRAIN.BITE]); }
        } else hits.push([pickN(1)[0], 1, B.ability === 'drain' ? DRAIN.HIT : 0]);
        // Kordon-parancsnok: 50% alatt egyszer erősítést hív
        if (f.bossKey === 'cordon_commander' && !f.addCalled && f.boss.hp < f.boss.max * 0.5) {
            f.addCalled = true; const m = Math.round(f.boss.max * 0.22);
            f.add = { name: 'Kordon-katona', hp: m, max: m, dmg: Math.round(f.boss.dmg * 0.45) };
            say(f, `${B.name} erősítést hívott: egy Kordon-katona is lő rátok!`, 'ability');
        }
        if (f.add && f.add.hp > 0) hits.push([pickN(1)[0], f.add.dmg / Math.max(1, f.boss.dmg)]);
        // méreg
        targets.forEach(([n, x]) => { if (x.poison > 0) { hits.push([n, 0.25]); x.poison -= 1; } });
        // a találatok alkalmazása (a játékos védelme és kitérése számít)
        let drained = 0;
        for (const [n, mult, drain] of hits) {
            if (!n || !f.p[n] || f.p[n].out || f.p[n].down) continue;
            const dmg = Math.max(1, Math.round(f.boss.dmg * mult));
            const r = await withPlayer(n, (p) => {
                if (p.dead) return { save: false };
                const fake = { enemy: { hp: 1, maxHp: 1, dmg }, round: 1 };
                const ev = [];
                Combat.enemyPhase(p, fake, itemDatabase, Math.random, ev);
                const e0 = ev[0] || {};
                let downed = false;
                if (p.hp <= 0) { p.hp = 1; downed = true; } // leterítve: 2 körön belül felsegíthető
                if (ctx.wearGearOnHit && e0.type === 'hit') ctx.wearGearOnHit(p);
                return { hit: e0.type === 'hit' ? e0.amount : 0, dodge: e0.type === 'dodge', downed, hp: p.hp };
            }).catch(() => null);
            const res = r && r.result; if (!res) continue;
            if (r.p) sendPlayerState(n, r.p);
            const x = f.p[n]; x.hp = res.hp;
            if (res.dodge) say(f, `${n} kitért az ütés elől.`, 'dodge');
            else if (res.hit) say(f, `${B.name} eltalálta: ${n} −${res.hit}`, 'bosshit');
            if (drain && res.hit) drained += Math.round(res.hit * drain);
            if (res.downed) { x.down = f.round; x.poison = 0; say(f, `${n} elesett! ${RZ.DOWN_ROUNDS} körön belül felsegíthetitek (kötszerrel, elsősegéllyel).`, 'down'); }
        }
        if (drained > 0 && f.boss.hp > 0) { // a Vértehén a kiszívott vérből gyógyul
            const before = f.boss.hp; f.boss.hp = Math.min(f.boss.max, Math.round(f.boss.hp + drained));
            if (f.boss.hp > before) { say(f, `${B.name} a kiszívott vérből gyógyul: +${Math.round(f.boss.hp - before)}`, 'ability'); const z = zones.find(x => x._id === f.zone); if (z) { z.hp = f.boss.hp; z.hpAt = now(); } }
        }
        // akit nem segítettek fel időben: meghal
        for (const [n, x] of Object.entries(f.p)) {
            if (x.down && !x.out && f.round - x.down >= RZ.DOWN_ROUNDS) await kill(f, n);
        }
        if (!alive(f).length) { await finish(f, 'lost'); return; }
        f.round += 1;
        Object.values(f.p).forEach(x => { x.acted = false; });
        f.deadline = now() + RZ.ROUND_MS;
        schedule(f);
        push(f);
    }
    async function kill(f, n) {
        const x = f.p[n]; x.out = true; x.dead = true; fightOf.delete(n);
        say(f, `${n} belehalt a sérüléseibe.`, 'death');
        const e = activePlayers[n];
        const r = await withPlayer(n, (p) => { p.combat = { deathPos: e && typeof e.lat === 'number' ? { lat: e.lat, lng: e.lng } : null }; p.hp = 0; return {}; }).catch(() => null);
        if (r && r.p) sendPlayerState(n, r.p);
        if (killPlayerHook) try { killPlayerHook(n, BOSSES[f.bossKey].name); } catch (err) { /* */ }
        emitTo(n, 'boss_state', { ...view(f, n), left: true, died: true });
    }
    async function finish(f, how) {
        if (f.ended) return; f.ended = how; clearTimeout(f.timer);
        const z = zones.find(x => x._id === f.zone);
        const B = BOSSES[f.bossKey];
        // a még leterítettek: győzelemnél felállnak, vereségnél meghalnak
        for (const [n, x] of Object.entries(f.p)) {
            if (!x.down || x.out) continue;
            if (how === 'won') { x.down = 0; const r = await withPlayer(n, (p) => { p.hp = Math.max(p.hp, 10); return {}; }).catch(() => null); if (r && r.p) sendPlayerState(n, r.p); }
            else await kill(f, n);
        }
        if (how === 'won') {
            say(f, `${B.name} elesett! Győzelem!`, 'win');
            const eligible = Object.entries(f.p).filter(([, x]) => !x.dead && !x.fled && x.acts >= RZ.MIN_ACTS && !x.out).map(([n]) => n);
            for (const n of eligible) {
                const r = await withPlayer(n, (p) => {
                    const lv = grantXp(p, B.xp); const money = 50 + Math.floor(Math.random() * 60) + (f.bossKey === 'colossus' ? 150 : 0);
                    p.money = (p.money || 0) + money; bumpStat(p, 'combatsWon'); bumpStat(p, 'killsTotal'); addFatigue(p, 8);
                    p.stats.kills[f.bossKey] = (p.stats.kills[f.bossKey] || 0) + 1;
                    return { leveledUp: lv > 0, money };
                }).catch(() => null);
                if (r && r.p) { sendPlayerState(n, r.p, { leveledUp: !!(r.result && r.result.leveledUp) }); emitTo(n, 'redzone_msg', { text: `Legyőztétek: ${B.name}! +${B.xp} XP, +${r.result.money * 100} Ft. A zsákmány egy zsákban van a helyén, bárki elveheti belőle.` }); }
            }
            // közös zsák a főellenség helyén
            const items = [];
            const pickL = (arr, k) => { for (let i = 0; i < k; i++) { const [key, c] = arr[Math.floor(Math.random() * arr.length)]; if (itemDatabase[key]) items.push({ key, count: c }); } };
            const n = Math.max(1, eligible.length);
            pickL(LOOT.common, 2 + n); if (Math.random() < 0.5 + 0.1 * n) pickL(LOOT.rare, 1 + (f.bossKey === 'colossus' ? 2 : 0));
            if (f.bossKey === 'cordon_commander') pickL(LOOT.cordon, 2);
            if (B.trophy && itemDatabase[B.trophy] && Math.random() < (f.bossKey === 'colossus' ? 0.6 : 0.4)) items.push({ key: B.trophy, count: 1 });
            if (z && dropBag) dropBag(B.name, { lat: z.lat, lng: z.lng }, items);
            if (z) { z.defeatedAt = now(); z.winners = eligible; z.until = Math.min(z.until, now() + 30 * 60000); ZoneModel.updateOne({ _id: z._id }, { $set: { defeatedAt: z.defeatedAt, winners: eligible, until: z.until, hp: 0 } }).catch(() => { }); }
            if (discordPost && eligible.length) discordPost(`${B.name} legyőzve`, `${z && z.place ? `**${z.place}** mellett ` : ''}${eligible.join(', ')} legyőzte: **${B.name}**.`, 'events').catch(() => { });
            if (logEvent) logEvent('boss_win', eligible[0] || null, { boss: f.bossKey, n: eligible.length, rounds: f.round, all: eligible });
        } else {
            say(f, how === 'lost' ? `${B.name} győzött.` : 'Mindenki elmenekült.', 'end');
            if (z) { z.hp = Math.max(1, f.boss.hp); z.max = f.boss.max; z.hpAt = now(); ZoneModel.updateOne({ _id: z._id }, { $set: { hp: z.hp, max: z.max, hpAt: z.hpAt } }).catch(() => { }); }
            if (logEvent) logEvent('boss_' + how, Object.keys(f.p)[0] || null, { boss: f.bossKey, n: Object.keys(f.p).length, rounds: f.round, left: Math.round(f.boss.hp / Math.max(1, f.boss.max) * 100) });
        }
        Object.keys(f.p).forEach(n => { fightOf.delete(n); emitTo(n, 'boss_state', view(f, n)); });
        fights.delete(f.zone);
        broadcast();
    }

    // ---- admin ----
    async function adminSet(v) {
        settings = { on: v.on !== false, perDay: Math.max(0, Math.min(20, Math.round(Number(v.perDay) || 0))) };
        if (SettingModel) await SettingModel.updateOne({ _id: 'redzone' }, { $set: { value: settings } }, { upsert: true }).catch(() => { });
        return settings;
    }
    async function adminClose(id) {
        const z = zones.find(x => x._id === id); if (!z) return false;
        const f = fights.get(id); if (f) await finish(f, 'fled');
        z.until = now(); zones = zones.filter(x => x !== z);
        await ZoneModel.updateOne({ _id: id }, { $set: { until: z.until } }).catch(() => { });
        broadcast(); return true;
    }
    async function adminState() {
        const recent = await ZoneModel.find({ at: { $gte: now() - 7 * 86400000 } }).sort({ at: -1 }).limit(60).lean().catch(() => []);
        return { settings, bosses: Object.fromEntries(Object.entries(BOSSES).map(([k, b]) => [k, b.name])), active: list(), recent: recent.map(z => ({ id: z._id, boss: z.boss, name: (BOSSES[z.boss] || {}).name, place: z.place, at: z.at, until: z.until, defeatedAt: z.defeatedAt || null, winners: z.winners || [], manual: !!z.manual, lat: z.lat, lng: z.lng })) };
    }

    function attach(socket) {
        const me = socket.data.username;
        sentSig.delete(me); setTimeout(() => sendTo(me, true), 50); setTimeout(() => sendTo(me, true), 4000); // a helyzet pár mp múlva érkezik
        const res = (r) => { if (r && r.error) socket.emit('redzone_msg', { text: r.error, error: true }); else if (r && r.message) socket.emit('redzone_msg', { text: r.message }); };
        const guard = (fn) => async (d) => { try { res(await fn(d || {})); } catch (e) { console.error('Vörös zóna hiba:', e.message); res({ error: 'Hiba történt.' }); } };
        socket.on('redzones_get', () => sendTo(me, true));
        socket.on('boss_attack', guard((d) => start(me, String(d.id || ''))));
        socket.on('boss_act', guard((d) => act(me, d)));
        socket.on('boss_view', () => { const id = fightOf.get(me), f = id && fights.get(id); if (f) socket.emit('boss_state', view(f, me)); });
        setTimeout(() => { const id = fightOf.get(me), f = id && fights.get(id); if (f) socket.emit('boss_state', view(f, me)); }, 1500);
    }
    return { attach, list, sendTo, listFor, zoneAt, buildingEffect, pointEffect, zoneEnemy, inBossFight: (n) => fightOf.has(n), open, tick, adminSet, adminClose, adminState, RZ, BOSSES, _fights: fights, _zones: () => zones, _bossPhase: bossPhase };
}
module.exports = { setup, RZ, BOSSES };
