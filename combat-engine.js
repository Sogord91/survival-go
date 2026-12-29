// combat-engine.js
// KÖRÖS HARC – a szabályok (csak a szerver futtatja).
// Minden lépés egy eseménylistát ad vissza ([{ actor, type, amount, ... }]), amiből a kliens most szöveges
// naplót ír, később pedig animációt (pl. Shakes & Fidget-stílusban) lehet építeni rá. A PvP ugyanerre épülhet.
const SurvivalStats = require('./public/js/stats');
const Skills = require('./public/js/skills'); // képességek (v0.1.20)
const Gunsmith = require('./public/js/gunsmith'); // fegyveralkatrészek és kiegészítők (v0.1.100)

// Ellenségek (lvl: veszélyességi szint, hp/dmg: alapérték 1. szintű játékoshoz)
// v0.1.107: a 4. szinttől felfelé egyenletesebb görbe (élet +80, ütés +6 szintenként), a régi túl gyorsan nőtt a fegyverekhez képest
// drops: a legyőzött ellenségnél talált tárgyak lehetséges listája
// Ellenségek. habitat: az épületek loot-csoportjai (buildings.js), ahol előfordulnak; night: csak éjjel jön;
// nightWeight: éjjel ennyiszer gyakoribb (a ghoulok és a kutyák éjjel aktívak); redZoneOnly: csak a vörös zónákban (v0.2).
// A kép: public/images/enemies/<kulcs>.webp (ha nincs, az avatar emoji látszik).
const ENEMIES = {
    // v0.2: UTÁNZÓ – a Csend után megjelent mutáns, lemásolja az ellenfele erejét (fegyver, páncél, élet). Nem lakik sehol: a 10. szinttől néha felbukkan.
    mimic:          { name: 'Utánzó',                 avatar: '🎭', lvl: 10, hp: 400, dmg: 40, drops: ['old_battery', 'radio_parts', 'antirad_pills', 'silver_necklace'], mimic: true, habitat: [] },
    looter:         { name: 'Fosztogató',             avatar: '🧑', lvl: 1, hp: 70, dmg: 8,  drops: ['canned_food', 'rag', 'water_bottle', 'copper_coins'],
                      habitat: ['household', 'grocery', 'smallgoods', 'drinks', 'kitchen', 'office', 'culture', 'sport', 'medical'] },
    rats:           { name: 'Patkányraj',             avatar: '🐀', lvl: 1, hp: 60, dmg: 6,  drops: ['rag', 'mutant_steak'],
                      habitat: ['kitchen', 'warehouse', 'grocery', 'farm', 'household', 'utility'] },
    mutant:         { name: 'Kóbor Mutáns',           avatar: '🧟', lvl: 2, hp: 110, dmg: 10, drops: ['mutant_steak', 'rag', 'leather'],
                      habitat: ['household', 'industrial', 'scrap', 'auto', 'utility', 'cemetery', 'warehouse'] },
    ghoul:          { name: 'Sugárzott Ghoul',        avatar: '👹', lvl: 3, hp: 150, dmg: 13, drops: ['rag', 'old_battery', 'radio_parts'], trophy: ['ghoul_skull', 0.03], nightWeight: 2,
                      habitat: ['household', 'culture', 'cemetery', 'office', 'industrial', 'smallgoods'] },
    dogpack:        { name: 'Kóbor Kutyafalka',       avatar: '🐕', lvl: 2, hp: 100, dmg: 10, drops: ['mutant_steak', 'leather'], nightWeight: 2,
                      habitat: ['household', 'farm', 'sport', 'scrap', 'cemetery', 'auto'] },
    hospital_ghoul: { name: 'Kórházi Ghoul',          avatar: '🧟', lvl: 4, hp: 230, dmg: 24, drops: ['bandage', 'painkillers', 'iodine', 'antiseptic_wipes'], trophy: ['ghoul_skull', 0.03], nightWeight: 2,
                      habitat: ['medical', 'hospital'] },
    bandit:         { name: 'Zóna Bandita',           avatar: '🦹', lvl: 3, hp: 150, dmg: 14, drops: ['ammo_9mm', 'canned_food', 'bandage', 'copper_coins'],
                      habitat: ['grocery', 'smallgoods', 'drinks', 'auto', 'warehouse', 'valuables', 'household'] },
    beast:          { name: 'Mutáns Fenevad',         avatar: '🐺', lvl: 4, hp: 250, dmg: 28, drops: ['mutant_steak', 'leather'], trophy: ['beast_fang', 0.04],
                      habitat: ['farm', 'scrap', 'sport', 'utility', 'cemetery', 'industrial'] },
    shade:          { name: 'Árnyék',                 avatar: '👤', lvl: 5, hp: 220, dmg: 36, drops: ['old_battery', 'silver_necklace'], trophy: ['shade_mask', 0.04], night: true,
                      habitat: [] }, // éjjel bárhol felbukkanhat (lásd enemyPoolFor)
    wavewalker:     { name: 'Hullámjáró',             avatar: '☢️', lvl: 5, hp: 340, dmg: 34, drops: ['antirad_pills', 'old_battery', 'radio_parts'],
                      habitat: ['hazmat', 'industrial', 'utility'] },
    cordon_soldier: { name: 'Kordon-katona',          avatar: '🪖', lvl: 6, hp: 360, dmg: 37, drops: ['ammo_762', 'ammo_9mm', 'mre_ration', 'bandage'],
                      habitat: ['military', 'police'] },
    mercenary:      { name: 'Nehézfegyveres Zsoldos', avatar: '🪖', lvl: 6, hp: 400, dmg: 43, drops: ['ammo_762', 'mre_ration', 'bandage', 'tourniquet'],
                      habitat: ['military', 'hazmat', 'police'] },
    // v0.1.91: erősebb ellenségek a fejlettebb túlélőknek (7–12. szint). A kezdők nem találkoznak velük (lásd enemyPoolFor).
    wave_hunter:    { name: 'Hullámvadász',           avatar: '👁️', lvl: 7, hp: 440, dmg: 46, drops: ['antirad_pills', 'old_battery', 'radio_parts'], nightWeight: 2,
                      habitat: ['household', 'culture', 'cemetery', 'industrial', 'office'] },
    deserter:       { name: 'Kordonszökevény',        avatar: '🪖', lvl: 7, hp: 460, dmg: 48, drops: ['ammo_762', 'mre_ration', 'tourniquet', 'bandage'],
                      habitat: ['police', 'military', 'warehouse', 'auto', 'grocery'] },
    rust_hunter:    { name: 'Rozsdás Vadász',         avatar: '🗡️', lvl: 7, hp: 480, dmg: 44, drops: ['metal_scrap', 'rusty_bolts', 'duct_tape', 'leather'],
                      habitat: ['scrap', 'industrial', 'auto', 'utility', 'hardware'] },
    swamp_ghoul:    { name: 'Mocsári Ghoul',          avatar: '🧟', lvl: 8, hp: 530, dmg: 49, drops: ['bones', 'rag', 'iodine'], trophy: ['ghoul_skull', 0.04], nightWeight: 2,
                      habitat: ['farm', 'utility', 'beach', 'cemetery'] },
    bonecrusher:    { name: 'Csontrágó',              avatar: '👹', lvl: 8, hp: 600, dmg: 53, drops: ['mutant_steak', 'bones', 'leather'], trophy: ['bonecrusher_jaw', 0.05],
                      habitat: ['farm', 'scrap', 'industrial', 'warehouse'] },
    prophet:        { name: 'Szektás Próféta',        avatar: '🕯️', lvl: 8, hp: 500, dmg: 54, drops: ['silver_necklace', 'candle', 'old_battery'],
                      habitat: ['church', 'culture', 'cemetery', 'museum'] },
    fogling:        { name: 'Ködlény',                avatar: '👤', lvl: 9, hp: 570, dmg: 61, drops: ['old_battery', 'silver_necklace', 'antirad_pills'], trophy: ['shade_mask', 0.05], night: true,
                      habitat: [] }, // éjjel bárhol (csak az erősebb túlélőknél)
    riot_ghoul:     { name: 'Páncélos Ghoul',         avatar: '🧟', lvl: 9, hp: 670, dmg: 55, drops: ['ammo_9mm', 'tourniquet', 'bandage'], trophy: ['ghoul_skull', 0.04],
                      habitat: ['police', 'fire', 'industrial', 'school'] },
    flame_merc:     { name: 'Tüzes Zsoldos',          avatar: '🔥', lvl: 10, hp: 750, dmg: 61, drops: ['gasoline_can', 'ammo_762', 'mre_ration'],
                      habitat: ['military', 'hazmat', 'industrial'] },
    test_subject:   { name: 'Kísérleti Alany',        avatar: '🧪', lvl: 10, hp: 650, dmg: 67, drops: ['antirad_pills', 'painkillers', 'adrenaline_shot', 'medkit'],
                      habitat: ['hospital', 'hazmat', 'medical'] },
    pack_alpha:     { name: 'Falkavezér',             avatar: '🐺', lvl: 11, hp: 780, dmg: 70, drops: ['mutant_steak', 'leather', 'bones'], trophy: ['alpha_pelt', 0.05], nightWeight: 2,
                      habitat: ['farm', 'sport', 'cemetery', 'scrap'] },
    nest_mother:    { name: 'Fészekanya',             avatar: '👾', lvl: 12, hp: 880, dmg: 76, drops: ['mutant_steak', 'bones', 'old_battery', 'silver_necklace'], trophy: ['nest_eye', 0.06],
                      habitat: ['warehouse', 'utility', 'scrap', 'industrial'] },
    tuner:          { name: 'A Hangoló',              avatar: '🧠', lvl: 8, hp: 700, dmg: 60, drops: ['antirad_pills', 'medkit'], trophy: ['tuner_crown', 0.08], redZoneOnly: true,
                      habitat: [] },
    // v0.1.178: a vörös zónák főellenségei (a harcuk a redzone.js-ben; itt csak a nevük, képük és a statisztikához)
    colossus:         { name: 'A Kolosszus',          avatar: '🗿', lvl: 14, hp: 3200, dmg: 62, drops: [], redZoneOnly: true, boss: true, habitat: [] },
    choir:            { name: 'A Kórus',              avatar: '👥', lvl: 10, hp: 1400, dmg: 42, drops: [], redZoneOnly: true, boss: true, habitat: [] },
    bog_mother:       { name: 'A Lápanya',            avatar: '🌿', lvl: 10, hp: 1300, dmg: 40, drops: [], redZoneOnly: true, boss: true, habitat: [] },
    blood_cow:        { name: 'A Vértehén',           avatar: '🐄', lvl: 12, hp: 1500, dmg: 52, drops: [], redZoneOnly: true, boss: true, habitat: [] }, // v0.1.202
    cordon_commander: { name: 'A Kordon-parancsnok',  avatar: '🎖', lvl: 10, hp: 1200, dmg: 48, drops: [], redZoneOnly: true, boss: true, habitat: [] },
    // VADÁSZAT (v0.1.42): az állatok csak a térképen, becserkészve jönnek (épületben soha: üres a habitat)
    rabbit:         { name: 'Mezei Nyúl',             avatar: '🏹', lvl: 1, hp: 25,  dmg: 1,  drops: [], animal: true, habitat: [] },
    pheasant:       { name: 'Fácán',                  avatar: '🦅', lvl: 1, hp: 18,  dmg: 1,  drops: [], animal: true, habitat: [] },
    fox:            { name: 'Róka',                   avatar: '🦊', lvl: 1, hp: 45,  dmg: 5,  drops: [], animal: true, habitat: [] },
    deer:           { name: 'Őz',                     avatar: '🦌', lvl: 2, hp: 80,  dmg: 6,  drops: [], animal: true, habitat: [] },
    boar:           { name: 'Vaddisznó',              avatar: '🐗', lvl: 3, hp: 170, dmg: 16, drops: [], animal: true, habitat: [] },
    mutant_hound:   { name: 'Mutáns Kopó',            avatar: '🐺', lvl: 3, hp: 130, dmg: 15, drops: [], animal: true, habitat: [] },
    chicken:        { name: 'Tyúk',       avatar: '🐤', lvl: 1, hp: 15,  dmg: 1,  drops: [], animal: true, habitat: [] },
    goose:          { name: 'Liba',                   avatar: '🪶', lvl: 1, hp: 30,  dmg: 3,  drops: [], animal: true, habitat: [] },
    goat:           { name: 'Kecske',                 avatar: '🐂', lvl: 1, hp: 55,  dmg: 4,  drops: [], animal: true, habitat: [] },
    pig:            { name: 'Disznó',           avatar: '🐗', lvl: 2, hp: 95,  dmg: 6,  drops: [], animal: true, habitat: [] },
    cow:            { name: 'Tehén',       avatar: '🐂', lvl: 2, hp: 170, dmg: 9,  drops: [], animal: true, habitat: [] }
};

// A választás súlya a játékos szintjéhez képest: a vele egyező szintű ellenség a leggyakoribb, utána az eggyel
// gyengébb; az eggyel erősebb ritkább (kihívás), a még erősebbek nem jönnek (kivéve a veszélyes helyeken).
const LEVEL_AHEAD_MAX = 1;
function levelWeight(enemyLvl, playerLvl) {
    const d = enemyLvl - playerLvl;
    // v0.1.151: több gyengébb ellenség jön (ezekkel inkább harcolnak, mint menekülnek), kevesebb erősebb
    if (d === 0 || d === -1) return 3;
    if (d <= -2) return 2;
    return 0.6; // erősebb
}

const DANGEROUS_ENCOUNTER = 0.15; // e fölött (katonai bázis, bunker, ellenőrzőpont, vegyvédelmi központ) a hely saját ellenségei szinttől függetlenül jönnek
const FALLBACK_POOL = ['rats', 'looter', 'mutant'];

// Melyik ellenség jöhet egy épületben: az épület típusa (loot-csoportjai), a napszak és a játékos szintje szerint.
// opts: { night, playerLevel }. Visszaad: súlyozott lista [[kulcs, súly], ...]
function enemyPoolFor(buildingInfo, opts) {
    const info = buildingInfo || {};
    const night = !!(opts && opts.night);
    const groups = new Set(info.groups || []);
    const dangerous = (typeof info.encounter === 'number' ? info.encounter : 0) >= DANGEROUS_ENCOUNTER;

    const candidates = Object.keys(ENEMIES).filter(key => {
        const e = ENEMIES[key];
        if (e.redZoneOnly || e.mimic) return false;
        if (e.night) return night;
        return e.habitat.some(g => groups.has(g));
    });
    // v0.1.91: ha a játékos erősebb, mint a hely legerősebb ellensége, a hely legerősebbjei jönnek (felerősítve, lásd scaleEnemy)
    const playerLvl = Math.max(1, Math.min(Math.floor(Number(opts && opts.playerLevel) || 1), habitatTop(buildingInfo)));
    const weightOf = key => {
        const e = ENEMIES[key];
        return levelWeight(e.lvl, playerLvl) * (night && e.nightWeight ? e.nightWeight : 1);
    };

    // v0.1.91: a 7. szinttől felfelé az ellenség csak akkor jön, ha a játékos ereje már eléri a szintjét (nincs "eggyel erősebb" meglepetés)
    const ahead = (lvl) => (lvl >= 7 ? 0 : LEVEL_AHEAD_MAX);
    const rawLvl = Math.max(1, Math.floor(Number(opts && opts.playerLevel) || 1)); // az éjszakai (bárhol felbukkanó) ellenségeknél nincs helyi plafon
    let pool = candidates.filter(key => ENEMIES[key].lvl <= (ENEMIES[key].night ? rawLvl : playerLvl) + ahead(ENEMIES[key].lvl)).map(key => [key, weightOf(key)]);
    if (dangerous) {
        // a veszélyes hely saját (erős) ellenségei mindig jöhetnek; a túl erősek ritkábban
        // v0.1.91: legfeljebb 6. szintig, vagy 3-mal a játékos fölött (a 7–12. szintű új ellenségek csak a fejlettebbeknek)
        candidates.filter(key => ENEMIES[key].lvl > playerLvl + LEVEL_AHEAD_MAX && ENEMIES[key].lvl <= Math.max(6, playerLvl + 3) && !ENEMIES[key].night)
            .forEach(key => pool.push([key, 1]));
    }
    if (pool.length === 0) {
        // csak erős ellenségek laknak itt: a leggyengébbjük jön
        const habitat = candidates.filter(key => !ENEMIES[key].night);
        if (habitat.length > 0) {
            const minLvl = Math.min(...habitat.map(key => ENEMIES[key].lvl));
            pool = habitat.filter(key => ENEMIES[key].lvl === minLvl).map(key => [key, 1]);
        }
    }
    if (pool.length === 0) pool = FALLBACK_POOL.map(key => [key, 1]);
    return pool;
}

// A hely (épület) legerősebb, nem éjszakai ellenségének szintje
function habitatTop(buildingInfo) {
    const groups = new Set((buildingInfo && buildingInfo.groups) || []);
    const lv = Object.keys(ENEMIES).filter(k => { const e = ENEMIES[k]; return !e.redZoneOnly && !e.mimic && !e.night && !e.animal && e.habitat.some(g => groups.has(g)); }).map(k => ENEMIES[k].lvl);
    return lv.length ? Math.max(...lv) : 2;
}

const RULES = {
    UNARMED_DMG: 5,          // fegyver nélkül
    NO_AMMO_DMG: 6,          // lőfegyver lőszer nélkül (puskatussal ütsz)
    LEVEL_DMG_BONUS: 0,      // v0.1.20 óta a szint nem ad sebzést (a Harcos ág képességei igen)
    DMG_RANDOM: 4,           // +0..4 véletlen sebzés
    CRIT_CHANCE: 0.10,
    CRIT_MULT: 1.5,
    ENEMY_VARIANCE: 0.2,     // az ellenség ütése ±20%
    DEFENSE_PER_POINT: 0.01,  // 1 védelem = 1% sebzéscsökkentés (v0.1.133: 1,5% volt)
    DEFENSE_CAP: 0.60,        // legfeljebb 60% (v0.1.133: 75% volt)
    FLEE_CHANCE: 0.55,        // v0.1.151: 70% volt (v0.1.133 előtt 85%)
    DROP_CHANCE: 0.4,
    CASING_CHANCE: 0.6      // lövés után ekkora eséllyel kapsz vissza üres hüvelyt
};

const WEAPON_SLOTS = ['weapon', 'secondary', 'melee']; // elsődleges, másodlagos, közelharci

// Fáradtság hatása (a megbeszélt sávok): 60% fölött -15% sebzés és nehezebb menekülés, 85% fölött -30%
function fatiguePenalty(fatigue) {
    if (fatigue >= 85) return { dmg: 0.70, flee: -0.20 };
    if (fatigue >= 60) return { dmg: 0.85, flee: -0.10 };
    return { dmg: 1, flee: 0 };
}

function pick(list, random) {
    return list[Math.floor(random() * list.length)];
}

function pickWeighted(pool, random) {
    const total = pool.reduce((sum, entry) => sum + entry[1], 0);
    let roll = random() * total;
    for (const [key, weight] of pool) {
        roll -= weight;
        if (roll < 0) return key;
    }
    return pool[pool.length - 1][0];
}

// Új harc: ellenség kiválasztása és a játékos szintjéhez igazítása
// opts.night: éjszaka van-e az épületnél (Árnyék, aktívabb ghoulok és kutyák)
// Vadászat: harc egy becserkészett állattal (v0.1.42)
function createHunt(animal) {
    const base = ENEMIES[animal.kind];
    return {
        hunt: animal.id, buildingId: 'hunt:' + animal.id, buildingName: 'a vadonban', buildingType: null,
        enemy: { key: animal.kind, name: base.name, avatar: base.avatar, lvl: base.lvl, hp: base.hp, maxHp: base.hp, dmg: base.dmg },
        round: 1, startedAt: Date.now()
    };
}

// ===== FENYEGETETTSÉG (v0.1.91, titkos) =====
// A játékos valódi ereje: a szint, a legerősebb használható fegyvere és a védelme együtt. Ebből dől el, milyen
// erős ellenség jön. A kezdőknek (6. szintig) a szint dönt, utána a szint lassabban számít, a felszerelés egyre jobban.
const THREAT = { LEVEL_W: 0.35, WEAPON_W: 0.40, DEF_W: 0.25, DMG_PER_TIER: 8, DEF_PER_TIER: 3, MAX: 30, SAFE: 4, HP_STEP: 0.25, DMG_STEP: 0.15 }; // v0.1.133: SAFE 6 → 4, DMG_STEP 0,12 → 0,15
function threatOf(p, itemDatabase) {
    const level = Math.max(1, Math.floor(Number(p && p.level) || 1));
    const tierL = Math.min(level, 6) + Math.max(0, level - 6) / 4;
    let best = RULES.UNARMED_DMG;
    WEAPON_SLOTS.forEach(slot => {
        const key = p.equipment && p.equipment[slot], w = key && itemDatabase[key];
        if (!w || SurvivalStats.isBroken(p, slot)) return;
        if (w.reqAmmo && !(p.inventory || []).some(s => s.key === w.reqAmmo && s.count > 0)) return; // lőszer nélkül nem számít
        let fx = null; try { fx = Gunsmith.fxOf(p, slot); } catch (e) { fx = null; } // v0.1.155: a kiegészítők és a krit is számít
        const mult = fx ? (1 + (fx.attDmg || 0)) * (1 + (fx.crit || 0) * 0.5) : 1;
        best = Math.max(best, (Number(w.dmg) || 0) * mult);
    });
    let def = 0;
    try { def = SurvivalStats.computeStats(p, itemDatabase).defense || 0; } catch (e) { def = 0; }
    const t = THREAT.LEVEL_W * tierL + THREAT.WEAPON_W * (best / THREAT.DMG_PER_TIER) + THREAT.DEF_W * (def / THREAT.DEF_PER_TIER);
    // a kezdők ne kapjanak a szintjüknél gyengébbet csak azért, mert gyenge a fegyverük
    return Math.max(1, Math.min(THREAT.MAX, Math.max(t, Math.min(level, 6))));
}
// Ha a játékos erősebb, mint a hely legerősebb ellensége, a hely összes ellensége felerősödik (több élet, nagyobb ütés),
// és új nevet kap. Amíg a hely ellenségei elég erősek, nincs erősítés (a kezdőknek nem lesz nehezebb).
const RANKS = [[10, 'Rettegett'], [7, 'Elit'], [4, 'Veterán'], [2, 'Edzett']];
function scaleEnemy(base, threat, topLvl) {
    // a kezdők védelme: THREAT.SAFE fenyegetettségig senki nem erősödik
    const step = Math.max(0, Math.min(20, Math.floor(threat - Math.max(base.lvl, topLvl || base.lvl, THREAT.SAFE))));
    const rank = (RANKS.find(([n]) => step >= n) || [0, ''])[1];
    return {
        name: rank ? `${rank} ${base.name}` : base.name,
        lvl: base.lvl + step,
        hp: Math.round(base.hp * (1 + THREAT.HP_STEP * step)),
        dmg: Math.round(base.dmg * (1 + THREAT.DMG_STEP * step)),
        rank
    };
}

// v0.2: IGAZÍTOTT ELLENFÉL – a 10. szinttől az ellenség a játékos valódi erejéhez igazodik (fegyver, élet, páncél, kitérés),
// így minden jól felszerelt és gyengébben felszerelt játékosnak nagyjából ugyanolyan nehéz: kb. 5–6 kör, és a harcok
// kb. 4%-a elveszhet (gyógyítással, menekülés nélkül). A régi lépcsős erősítés ugrásszerű volt (egy pont 0% → 33%).
// A szint és a rang ("Veterán", "Elit"…) továbbra is a fenyegetettségből jön (a jutalom ehhez igazodik).
const MATCH = { LEVEL: 10, ROUNDS: 5.5, ROUND_VAR: 0.25, TAKE: 0.73, STEP_TAKE: 0.04, STEP_ROUNDS: 0.4,
    // v0.2: FÉLIG IGAZODIK – az ellenség a szinthez illő „átlagos” felszereléshez méretez, és a játékos ezen felüli
    // (vagy alatti) erejének csak a FOLLOW részét (70%) követi. Jobb fegyver / páncél / képesség így érezhetően könnyít.
    FOLLOW: 0.7, REF_DMG: (l) => 12 + 3 * l, REF_DEF: (l) => 5 + 1.5 * l, BASE_PULL: 0.15, TAKE_VAR: 0.42 };
function powerOf(p, itemDatabase) {
    let best = RULES.UNARMED_DMG, ranged = false;
    WEAPON_SLOTS.forEach(slot => {
        const key = p.equipment && p.equipment[slot], w = key && itemDatabase[key];
        if (!w || SurvivalStats.isBroken(p, slot)) return;
        if (w.reqAmmo && !(p.inventory || []).some(s => s.key === w.reqAmmo && s.count > 0)) return;
        let fx = null; try { fx = Gunsmith.fxOf(p, slot); } catch (e) { fx = null; }
        const d = (Number(w.dmg) || 0) * (fx ? (1 + (fx.attDmg || 0)) * (1 + (fx.crit || 0) * 0.5) : 1);
        if (d > best) { best = d; ranged = !!w.reqAmmo; }
    });
    let st = { maxHp: 100, defense: 0 };
    try { st = SurvivalStats.computeStats(p, itemDatabase) || st; } catch (e) { /* alap */ }
    let sk = {}; try { sk = Skills.fxOf(p) || {}; } catch (e) { sk = {}; }
    const dpr = (best + RULES.DMG_RANDOM / 2) * (1 + ((ranged ? sk.dmgRanged : sk.dmgMelee) || 0)) * (1 + (RULES.CRIT_CHANCE + (sk.critChance || 0)) * (RULES.CRIT_MULT - 1));
    const mit = 1 - Math.min(RULES.DEFENSE_CAP, (st.defense || 0) * RULES.DEFENSE_PER_POINT);
    const dodge = Math.min(0.5, sk.dodge || 0);
    return { dpr, maxHp: st.maxHp || 100, mit, dodge };
}
// sc: a scaleEnemy eredménye; extraSteps: vörös zóna, éjszaka stb. plusz nehézség
function matchEnemy(p, itemDatabase, base, sc, extraSteps, random, o) {
    o = o || {}; // v0.2: o.follow (mennyire követi a felszerelést), o.take (mekkora harc), o.mult (az ellenségfajta ereje)
    if (!p || !itemDatabase || (Number(p.level) || 1) < MATCH.LEVEL) return sc;
    random = random || Math.random;
    const real = powerOf(p, itemDatabase), x = Math.max(0, Number(extraSteps) || 0), L = Number(p.level) || 1;
    const refDpr = (MATCH.REF_DMG(L) + RULES.DMG_RANDOM / 2) * (1 + RULES.CRIT_CHANCE * (RULES.CRIT_MULT - 1));
    const refMit = 1 - Math.min(RULES.DEFENSE_CAP, MATCH.REF_DEF(L) * RULES.DEFENSE_PER_POINT);
    const F = typeof o.follow === 'number' ? o.follow : MATCH.FOLLOW;
    const pw = { ...real, maxHp: 100 + (F >= 1 ? real.maxHp - 100 : 5 * (L - 1)) + F * (real.maxHp - 100 - 5 * (L - 1)) * (F >= 1 ? 0 : 1), dpr: refDpr + F * (real.dpr - refDpr), mit: refMit + F * (real.mit - refMit), dodge: real.dodge * F };
    const rounds = (MATCH.ROUNDS + MATCH.STEP_ROUNDS * x) * (1 - MATCH.ROUND_VAR + 2 * MATCH.ROUND_VAR * random());
    const take = ((typeof o.take === 'number' ? o.take : MATCH.TAKE) + MATCH.STEP_TAKE * x) * (1 - MATCH.TAKE_VAR + 2 * MATCH.TAKE_VAR * random()); // v0.2: nem minden harc egyforma kemény
    const k = typeof o.mult === 'number' ? o.mult : 1;
    const hp = Math.round(pw.dpr * rounds * k);
    const dmg = Math.round(take * pw.maxHp * k / (rounds * pw.mit * (1 - pw.dodge)));
    // v0.2: az erősebb fajta ellenség (dezertőr, rozsdavadász…) alapértéke nem írja felül az igazítást, csak kicsit erősít rajta (max +25%)
    const up = (b, m) => Math.round(m + Math.min(0.25 * m, Math.max(0, MATCH.BASE_PULL * (b - m))));
    if (o.noPull) return { ...sc, hp, dmg, matched: true };
    return { ...sc, hp: up(base.hp, hp), dmg: up(base.dmg, dmg), matched: true };
}

// v0.2: a sima ellenség a 10. szinttől FIX erős a szintedhez: egy szintedhez illő átlagos felszerelésű túlélőre méretezve
// (a valódi felszerelésedet nem követi). Az erősebb fajták (magasabb alapszint) erősebbek, több XP-t adnak.
const FIXED = { TAKE: 0.4, TYPE_STEP: 0.05, TYPE_MID: 5, TYPE_MIN: 0.85, TYPE_MAX: 1.35 };
function fixedEnemy(p, itemDatabase, base, sc, extraSteps, random) {
    if (!p || !itemDatabase || (Number(p.level) || 1) < MATCH.LEVEL) return sc;
    const mult = Math.max(FIXED.TYPE_MIN, Math.min(FIXED.TYPE_MAX, 1 + FIXED.TYPE_STEP * ((base.lvl || 1) - FIXED.TYPE_MID)));
    return matchEnemy(p, itemDatabase, base, sc, extraSteps, random, { follow: 0, take: FIXED.TAKE, mult, noPull: true });
}
// v0.2 VEGYES RENDSZER: a sima ellenség a SZINTEDHEZ igazodik (mintha a szintedhez illő átlagos felszerelésed lenne),
// a felszerelésedhez nem. Jobb fegyverrel / páncéllal / képességgel így tényleg könnyebb. Az XP a harc valódi nehézségét követi.
function levelThreat(p) {
    const L = Math.max(1, Math.floor(Number(p && p.level) || 1));
    const tierL = Math.min(L, 6) + Math.max(0, L - 6) / 4;
    const t = THREAT.LEVEL_W * tierL + THREAT.WEAPON_W * (MATCH.REF_DMG(L) / THREAT.DMG_PER_TIER) + THREAT.DEF_W * (MATCH.REF_DEF(L) / THREAT.DEF_PER_TIER);
    return Math.max(1, Math.min(THREAT.MAX, Math.max(t, Math.min(L, 6))));
}
// XP-szorzó: mennyire volt nehéz a harc (a várható elvesztett élet aránya), a "normál" harchoz mérve. 1/3 … 2.
const XPD = { NORM: 0.35, EXP: 0.8, MIN: 0.33, MAX: 2, BIG: 2 };
function xpMultFor(p, itemDatabase, enemy) {
    if (!itemDatabase || !enemy) return 1;
    let pw; try { pw = powerOf(p, itemDatabase); } catch (e) { return 1; }
    const c = (enemy.hp / Math.max(1, pw.dpr)) * enemy.dmg * pw.mit * (1 - pw.dodge) / Math.max(1, pw.maxHp);
    let m = Math.pow(c / XPD.NORM, XPD.EXP);
    if ((Number(p.level) || 1) < MATCH.LEVEL) m = Math.max(1, m); // a kezdőktől nem veszünk el XP-t
    m = Math.max(XPD.MIN, Math.min(XPD.MAX, m));
    return { xm: Math.round(m * 100) / 100, big: c >= XPD.BIG * XPD.NORM };
}
const MIMIC = { LEVEL: 10, DAY: 0.05, NIGHT: 0.10, DANGER: 2, XP: 1.25 };
function xpTag(p, itemDb, enemy) {
    const r = xpMultFor(p, itemDb, enemy);
    if (typeof r !== 'object') return {};
    return { xm: enemy.mimic ? Math.round(Math.max(r.xm, 1) * MIMIC.XP * 100) / 100 : r.xm, big: r.big || !!enemy.mimic || undefined };
}
function mimicEnemy(p, itemDatabase, random) {
    const base = ENEMIES.mimic, L = Math.max(base.lvl, Number(p.level) || 1);
    const sc = matchEnemy(p, itemDatabase, base, { name: base.name, lvl: L, hp: base.hp, dmg: base.dmg }, 0, random);
    return { key: 'mimic', name: base.name, avatar: base.avatar, lvl: L, hp: sc.hp, maxHp: sc.hp, dmg: sc.dmg, mimic: true };
}
function createCombat(p, building, buildingInfo, random, opts) {
    random = random || Math.random;
    const itemDb = opts && opts.itemDatabase;
    const threat = (Number(p.level) || 1) >= MATCH.LEVEL ? levelThreat(p) : (itemDb ? threatOf(p, itemDb) : (p.level || 1)); // v0.2: a 10. szinttől a szinthez, nem a felszereléshez
    const night = !!(opts && opts.night);
    const dangerous = (typeof (buildingInfo || {}).encounter === 'number' ? buildingInfo.encounter : 0) >= DANGEROUS_ENCOUNTER;
    let enemy;
    if (itemDb && (Number(p.level) || 1) >= MIMIC.LEVEL && random() < (night ? MIMIC.NIGHT : MIMIC.DAY) * (dangerous ? MIMIC.DANGER : 1)) {
        enemy = mimicEnemy(p, itemDb, random); // v0.2: Utánzó
    } else {
        const key = pickWeighted(enemyPoolFor(buildingInfo, { night, playerLevel: Math.round(threat) }), random);
        const base = ENEMIES[key];
        const sc = fixedEnemy(p, itemDb, base, scaleEnemy(base, threat, base.night ? base.lvl : habitatTop(buildingInfo)), 0, random);
        enemy = { key, name: sc.name, avatar: base.avatar, lvl: sc.lvl, hp: sc.hp, maxHp: sc.hp, dmg: sc.dmg, rank: sc.rank || undefined };
    }
    Object.assign(enemy, xpTag(p, itemDb, enemy));
    return {
        buildingId: building.id,
        buildingName: building.name,
        buildingType: building.type,
        enemy,
        round: 1,
        startedAt: Date.now()
    };
}

// A választott fegyver és lőszere: { name, dmg, ammoKey (ha fogy) }. slot: weapon | secondary | melee
function weaponInfo(p, itemDatabase, slot) {
    const slotName = WEAPON_SLOTS.includes(slot) ? slot : 'weapon';
    const key = p.equipment && p.equipment[slotName];
    const weapon = key && itemDatabase[key];
    if (!weapon) return { name: 'Puszta kéz', dmg: RULES.UNARMED_DMG, ammoKey: null, noAmmo: false };
    // Tönkrement fegyver: csak annyit ér, mint a puszta kéz, és lőszert sem használ
    if (SurvivalStats.isBroken(p, slotName)) return { name: weapon.name + ' (tönkrement)', dmg: RULES.UNARMED_DMG, ammoKey: null, noAmmo: false, broken: true };
    // fegyverfinomítás a műhelyben (v0.1.60): fokonként +5% sebzés, ha ugyanaz a fegyver van ezen a helyen
    const ref = p.refine && p.refine[slotName];
    const refMult = ref && ref.key === key ? 1 + 0.05 * Math.max(0, Math.min(3, Number(ref.lvl) || 0)) : 1;
    // v0.1.100: lőfegyvernél a beépített alkatrészek és a kiegészítők is (finomítás + alkatrész legfeljebb +25%, kiegészítők legfeljebb +15%)
    const mult = weapon.reqAmmo ? Gunsmith.dmgMult(p, slotName, refMult) : refMult;
    const base = Math.round((weapon.dmg || RULES.UNARMED_DMG) * mult);
    const name = weapon.name + (mult > 1 ? ` +${Math.round((mult - 1) * 100)}%` : '');
    if (weapon.reqAmmo) {
        const hasAmmo = p.inventory.some(s => s.key === weapon.reqAmmo && s.count > 0);
        if (!hasAmmo) return { name: weapon.name, dmg: RULES.NO_AMMO_DMG, ammoKey: null, noAmmo: true };
        return { name, dmg: base, ammoKey: weapon.reqAmmo, noAmmo: false, ranged: true };
    }
    return { name, dmg: base, ammoKey: null, noAmmo: false };
}

// Mi kapható vissza egy lövés után: a lőszer "recover" mezője, alapból üres hüvely (lőfegyverek)
function ammoRecovery(ammoItem) {
    if (!ammoItem || ammoItem.recover === false) return null;
    if (ammoItem.recover && ammoItem.recover.key) return { key: ammoItem.recover.key, chance: Number(ammoItem.recover.chance) || 0 };
    return { key: 'empty_casing', chance: RULES.CASING_CHANCE };
}

function useAmmo(p, ammoKey) {
    const slot = p.inventory.find(s => s.key === ammoKey && s.count > 0);
    if (!slot) return;
    slot.count -= 1;
    if (slot.count <= 0) p.inventory = p.inventory.filter(s => s !== slot);
}

// Az ellenség köre: a sebzést a játékos védelme csökkenti
function enemyTurn(p, combat, itemDatabase, random) {
    // Kitérés (Harcos): eséllyel elkerülöd az ütést
    const dodge = (Skills.fxOf(p).dodge || 0) + Math.max(0, SurvivalStats.buffSum(p, 'dodge')); // + Rozsdapor (v0.1.94)
    if (dodge && random() < Math.min(0.5, dodge)) return { actor: 'enemy', type: 'dodge', amount: 0, hpAfter: Math.round(p.hp) };
    const stats = SurvivalStats.computeStats(p, itemDatabase);
    const mitigation = 1 - Math.min(RULES.DEFENSE_CAP, stats.defense * RULES.DEFENSE_PER_POINT);
    const roll = 1 + (random() * 2 - 1) * RULES.ENEMY_VARIANCE;
    let amount = Math.max(1, Math.round(combat.enemy.dmg * roll * mitigation));
    if (combat.k7 > 0) { amount = Math.max(1, Math.round(amount / 2)); combat.k7 = Number(combat.k7) - 1; } // K-7 injekció: a következő két ütés fél sebzés (v0.1.99)
    p.hp = Math.max(0, p.hp - amount);
    // Utolsó lehelet (Túlélő): harconként egyszer 1 élettel túléled a halálos ütést
    if (p.hp <= 0 && !combat.lastStand && Skills.fxOf(p).lastStand) { p.hp = 1; combat.lastStand = true; return { actor: 'enemy', type: 'hit', amount, hpAfter: 1, lastStand: true }; }
    return { actor: 'enemy', type: 'hit', amount, hpAfter: Math.round(p.hp) };
}

// Támadás a választott fegyverrel (a fegyverváltás nem vesz el kört): a játékos üt, majd ha az ellenség él, visszaüt.
// Visszatérés: { events, outcome: 'won' | 'lost' | null, recovered: tárgykulcs, ha a lövés után visszakaptál valamit
//   (lőfegyver: üres hüvely, íj: nyílvessző) }
// Fegyverkiegészítő a helyen (v0.1.34): 'silencer' | 'scope' | 'mag' – csak lőfegyveren hat
// v0.1.100 óta helyenként több kiegészítő lehet; ez a régi hívóknak az első kiegészítő régi azonosítóját adja
function modOf(p, itemDatabase, slot) {
    const f = Gunsmith.fxOf(p, slot);
    return f.quiet ? 'silencer' : f.ammoEvery ? 'mag' : f.hit ? 'scope' : null;
}
// Bővített tár / dobtár / gyorstöltő: minden N. lövés ingyen
function magSaves(p, slot, every) {
    p.magShots = p.magShots || {};
    p.magShots[slot] = (p.magShots[slot] || 0) + 1;
    return p.magShots[slot] % (every || 3) === 0;
}
// a fáradtság sebzésszorzója: a Vasakarat kioltja, a markolat / csillapító felezi a romlást (v0.1.100)
function fatigueDmg(p, gx) {
    if (SurvivalStats.buffSum(p, 'nofatigue') > 0) return 1;
    const d = fatiguePenalty(p.fatigue || 0).dmg;
    return gx && gx.steady ? 1 - (1 - d) / 2 : d;
}
// Az ellenség köre a dobható hatásokkal: égés (sebez), kábulás (kimarad)
function enemyPhase(p, combat, itemDatabase, random, events) {
    if (combat.burn && combat.burn.rounds > 0) {
        combat.enemy.hp = Math.max(0, combat.enemy.hp - combat.burn.dmg);
        combat.burn.rounds -= 1;
        events.push({ actor: 'player', type: 'burn', amount: combat.burn.dmg, hpAfter: combat.enemy.hp });
        if (combat.enemy.hp <= 0) return 'won';
    }
    if (combat.stunned) { combat.stunned = false; events.push({ actor: 'enemy', type: 'stunned', amount: 0, hpAfter: Math.round(p.hp) }); return null; }
    events.push(enemyTurn(p, combat, itemDatabase, random));
    return null;
}

// Dobható fegyver (v0.1.34): molotov, gránát, füst, villanó. A füst biztos menekülés.
function throwItem(p, combat, itemDatabase, itemKey, random) {
    random = random || Math.random;
    const item = itemDatabase[itemKey];
    if (!item || item.type !== 'throwable' || !item.throwFx) return { error: 'Ezt nem lehet eldobni.' };
    const slot = p.inventory.find(s => s.key === itemKey && s.count > 0);
    if (!slot) return { error: 'Nincs ilyen a leltáradban!' };
    slot.count -= 1;
    if (slot.count <= 0) p.inventory = p.inventory.filter(s => s !== slot);
    const fx = item.throwFx, events = [];
    if (fx.smoke) return { events: [{ actor: 'player', type: 'smoke', item: item.name }], outcome: 'fled' };
    const amount = Math.max(0, Math.round(fx.dmg || 0));
    combat.enemy.hp = Math.max(0, combat.enemy.hp - amount);
    if (fx.burn) combat.burn = { dmg: fx.burn, rounds: fx.burnRounds || 2 };
    if (fx.stun) combat.stunned = true;
    events.push({ actor: 'player', type: 'throw', item: item.name, amount, burn: !!fx.burn, stun: !!fx.stun, hpAfter: combat.enemy.hp });
    if (combat.enemy.hp <= 0) return { events, outcome: 'won' };
    if (enemyPhase(p, combat, itemDatabase, random, events) === 'won') return { events, outcome: 'won' };
    combat.round += 1;
    return { events, outcome: p.hp <= 0 ? 'lost' : null };
}

function attack(p, combat, itemDatabase, random, slot) {
    random = random || Math.random;
    const events = [];
    const weapon = weaponInfo(p, itemDatabase, slot);
    let recovered = null;
    const fx = Skills.fxOf(p);
    const gSlot = WEAPON_SLOTS.includes(slot) ? slot : 'weapon';
    const gx = weapon.ammoKey ? Gunsmith.fxOf(p, gSlot) : null; // kiegészítők és alkatrészek (v0.1.34, v0.1.100)
    if (weapon.ammoKey) {
        if (!(gx.ammoEvery && magSaves(p, gSlot, gx.ammoEvery))) useAmmo(p, weapon.ammoKey);
        const back = ammoRecovery(itemDatabase[weapon.ammoKey]);
        if (back && random() < Math.min(0.95, back.chance + (fx.casing || 0))) recovered = back.key;
    }

    const penalty = { dmg: fatigueDmg(p, gx) }; // Vasakarat (v0.1.96), markolat (v0.1.100)
    let amount = weapon.dmg + Math.floor(random() * (RULES.DMG_RANDOM + 1)) + ((p.level || 1) - 1) * RULES.LEVEL_DMG_BONUS;
    // Képességek: közelharc / lőfegyver sebzés, rajtaütés, kritikus esély és sebzés
    amount *= 1 + ((weapon.ranged ? fx.dmgRanged : fx.dmgMelee) || 0);
    const bDmg = SurvivalStats.buffSum(p, 'dmg'); if (bDmg) amount *= 1 + Math.max(-0.35, Math.min(0.35, bDmg)); // v0.1.96: a Hullámkivonat +30%-ig // étel- és szerhatás (v0.1.92–93)
    if (ENEMIES[combat.enemy.key] && ENEMIES[combat.enemy.key].animal) amount *= 1 + (fx.animalDmg || 0); // Vadászösztön (v0.1.43)
    if (fx.firstStrike && !combat.struck) amount *= 1.5;
    combat.struck = true;
    const crit = random() < RULES.CRIT_CHANCE + (fx.critChance || 0) + (gx ? gx.crit : 0);
    if (crit) amount *= RULES.CRIT_MULT + (fx.critDmg || 0);
    amount = Math.max(1, Math.round(amount * penalty.dmg));

    combat.enemy.hp = Math.max(0, combat.enemy.hp - amount);
    events.push({ actor: 'player', type: crit ? 'crit' : 'hit', amount, weapon: weapon.name, noAmmo: weapon.noAmmo, hpAfter: combat.enemy.hp });

    if (combat.enemy.hp <= 0) return { events, outcome: 'won', recovered };
    if (enemyPhase(p, combat, itemDatabase, random, events) === 'won') return { events, outcome: 'won', recovered };
    combat.round += 1;
    return { events, outcome: p.hp <= 0 ? 'lost' : null, recovered };
}

// Gyógyítás harc közben: nem vesz el kört (utána még támadhatsz), de KÖRÖNKÉNT CSAK EGYSZER (v0.1.122).
// Így nincs „végtelen élet” a kötszerhalommal, és a nagyobb gyógyszernek is értelme van.
function heal(p, combat, itemDatabase, itemKey, random) {
    random = random || Math.random;
    const item = itemDatabase[itemKey];
    if (!item || !item.effects || !(item.effects.hp > 0)) return { error: 'Ezzel nem tudsz gyógyulni.' };
    if (combat.healedRound === combat.round) return { error: 'Ebben a körben már gyógyultál. Támadj vagy menekülj, a következő körben újra gyógyulhatsz.' };
    const slot = p.inventory.find(s => s.key === itemKey && s.count > 0);
    if (!slot) return { error: 'Nincs ilyen tárgy a leltáradban!' };

    const maxHp = SurvivalStats.computeStats(p, itemDatabase).maxHp;
    const healPct = Skills.fxOf(p).healPct || 0;
    const effects = healPct ? { ...item.effects, hp: Math.round(item.effects.hp * (1 + healPct)) } : item.effects;
    const changes = SurvivalStats.applyEffects(p, effects, maxHp);
    slot.count -= 1;
    if (slot.count <= 0) p.inventory = p.inventory.filter(s => s !== slot);
    combat.healedRound = combat.round;

    return { events: [{ actor: 'player', type: 'heal', amount: Math.round(changes.hp || 0), item: item.name, hpAfter: Math.round(p.hp) }], outcome: null };
}

// Menekülés: nagy eséllyel sikerül (fáradtan nehezebb); ha nem, az ellenség üt
function flee(p, combat, itemDatabase, random) {
    random = random || Math.random;
    // Mentősíp a leltárban: a sípszóra a támadó megtorpan, a menekülés mindig sikerül
    const fx = Skills.fxOf(p);
    const whistle = SurvivalStats.beltHas(p, 'rescue_whistle') || !!fx.fleeAlways; // v0.1.105: kiegészítőként
    const chance = whistle ? 1 : Math.min(1, RULES.FLEE_CHANCE + (SurvivalStats.buffSum(p, 'nofatigue') > 0 ? 0 : fatiguePenalty(p.fatigue || 0).flee) + (fx.flee || 0) + Gunsmith.fleeBonus(p));
    if (whistle || random() < chance) return { events: [{ actor: 'player', type: 'flee', chance, whistle }], outcome: 'fled' };
    const events = [{ actor: 'player', type: 'flee_fail', chance }];
    if (enemyPhase(p, combat, itemDatabase, random, events) === 'won') return { events, outcome: 'won' };
    combat.round += 1;
    return { events, outcome: p.hp <= 0 ? 'lost' : null };
}

// Jutalom a győzelemért (XP, pénz, esetleg az ellenségnél talált tárgy)
function rewards(combat, random) {
    random = random || Math.random;
    const base = ENEMIES[combat.enemy.key];
    const lvl = combat.enemy.lvl;
    if (base.animal) return { xp: 8 + 8 * lvl, money: 0, drop: null }; // vadászat: a jutalom a tetem
    const big = !!combat.enemy.big; // v0.2: a sokkal erősebb ellenfélnél (és az Utánzónál) mindig van zsákmány, és több pénz
    const xm = Number(combat.enemy.xm) > 0 ? Number(combat.enemy.xm) : 1; // v0.2: a harc valódi nehézsége
    const drop = random() < (big ? 1 : RULES.DROP_CHANCE) ? pick(base.drops, random) : null;
    const trophy = base.trophy && random() < base.trophy[1] ? base.trophy[0] : null; // v0.1.152: ritka szörnytrófea
    return { xp: Math.max(1, Math.round((15 + 10 * lvl) * xm)), money: Math.round((5 * lvl + Math.floor(random() * 11)) * (big ? 1.5 : 1)), drop, trophy, xm };
}

module.exports = { fixedEnemy, FIXED, levelThreat, xpMultFor, xpTag, mimicEnemy, MIMIC, XPD, enemyPhase, fatigueDmg, ENEMIES, RULES, WEAPON_SLOTS, THREAT, MATCH, threatOf, scaleEnemy, matchEnemy, powerOf, habitatTop, enemyPoolFor, levelWeight, fatiguePenalty, createCombat, createHunt, weaponInfo, attack, heal, flee, throwItem, modOf, magSaves, rewards };
