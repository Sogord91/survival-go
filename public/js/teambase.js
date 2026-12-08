// teambase.js – CSAPATBÁZIS és CSAPAT-KÉPESSÉGFA (v0.1.71), a szerver és a kliens is ezt használja.
// A bázis egy saját hely a térképen: a vezető vagy a helyettes alapítja a csapatkasszából.
// Az épületeit a kasszából és a KÖZÖS RAKTÁR anyagaiból építik. A képességfát csapatpontból nyitják
// (csapatpont: minden kész heti csapatküldetés +1, mind a három +2).
// Pénz: belső egység (1 = 100 Ft), mint mindenhol.
(function (root) {
    const TB = {
        RANGE: 40,            // ennyi méteren belül vagy „a bázison”
        FOUND: 0,             // v0.1.133: a bázis gyülekezőhely lett – kijelölése ingyenes
        MOVE: 0,              // áthelyezése is ingyenes (7 naponta)
        MOVE_DAYS: 7,         // ennyi naponta költöztethető
        MIN_DIST: 150,        // két csapat bázisa legalább ennyire legyen egymástól (m)
        TRAP_EVERY_H: 6,      // a csapdakert ennyi óránként fog
        TRAP_CHANCE: 0.6,     // csapdánként ennyi eséllyel van benne valami
        TRAP_MAX_ROUNDS: 4,   // legfeljebb ennyi kör gyűlik össze (24 óra)
        TP_QUEST: 1, TP_ALL: 2,
        STRUCT: {
            storage: { name: 'Csapattároló', icon: '📦', levels: [ // v0.1.72: nagyobb, 5 szint
                { price: 1000, req: { supply_crate: 2, nails: 10 }, slots: 40, desc: '+40 hely a közös raktárban' },
                { price: 2000, req: { iron_banded_chest: 2, hinge_latch: 2 }, slots: 80, desc: '+80 hely a közös raktárban' },
                { price: 4000, req: { storage_crate: 2, iron_banded_chest: 2, steel_plate: 2 }, slots: 130, desc: '+130 hely a közös raktárban' },
                { price: 8000, req: { metal_locker: 2, steel_plate: 3, rusty_bolts: 10 }, slots: 190, desc: '+190 hely a közös raktárban' },
                { price: 16000, req: { gun_safe: 1, metal_locker: 2, steel_plate: 4 }, slots: 260, desc: '+260 hely a közös raktárban' }
            ] },
        },
        // v0.1.133: a műhely, a kohó, a gyengélkedő és a csapdakert kikerült (a menedékben vannak); az árukat a csapatok visszakapták
        RETIRED: {
            workbench: { name: 'Csapatműhely', icon: '🔨', levels: [
                { price: 1500, req: { wall_planks: 6, timber_beam: 3, nails: 20, iron_sheet: 2, steel_plate: 1, duct_tape: 2 }, desc: 'A bázison elkészítheted a műhelyes recepteket (tervrajz nélkül épül)' }
            ] },
            smelter: { name: 'Csapatkohó', icon: '🔥', requires: { workbench: 1 }, levels: [
                { price: 2500, req: { concrete_mix: 5, iron_sheet: 3, pipe: 3, metal_scrap: 10, steel_plate: 2 }, desc: 'A bázison elkészítheted az olvasztós recepteket' }
            ] },
            infirmary: { name: 'Gyengélkedő', icon: '🩹', levels: [
                { price: 800, req: { wall_planks: 2, rag: 10, bandage: 3 }, mult: 2, desc: 'A bázison 2× gyorsabban gyógyulsz és pihensz' },
                { price: 2000, req: { wall_planks: 4, bandage: 6, medkit: 1 }, mult: 3, desc: 'A bázison 3× gyorsabban gyógyulsz és pihensz' }
            ] },
            traps: { name: 'Csapdakert', icon: '🪤', levels: [
                { price: 600, req: { rabbit_snare: 2 }, catches: 1, desc: '6 óránként 1 csapda fog a közös raktárba' },
                { price: 1500, req: { rabbit_snare: 3, fish_trap: 1 }, catches: 2, desc: '6 óránként 2 csapda fog a közös raktárba' },
                { price: 3000, req: { rabbit_snare: 4, fish_trap: 2 }, catches: 3, desc: '6 óránként 3 csapda fog a közös raktárba' }
            ] }
        },
        // képességfa: szintenként ennyi csapatpont (1., 2., 3. szint)
        SKILL_COST: [2, 4, 6],
        SKILLS: {
            scout: { name: 'Felderítők', icon: '🔍', per: 3, perk: 'loot', max: 3, text: (n) => `${n}%-kal kevesebb üres épület` },
            learn: { name: 'Tanulók', icon: '🎖', per: 2, perk: 'xp', max: 3, text: (n) => `+${n}% XP mindenből` },
            survive: { name: 'Takarékos tábor', icon: '🍲', per: 5, perk: 'needs', max: 3, text: (n) => `${n}%-kal lassabban éhezel, szomjazol` },
            tough: { name: 'Edzett csapat', icon: '💪', per: 5, perk: 'fatigue', max: 3, text: (n) => `${n}%-kal lassabban fáradsz` },
            bargain: { name: 'Alkudozók', icon: '🏷', per: 5, perk: 'discount', max: 2, text: (n) => `${n}% kedvezmény a szolgáltatásokból` }
        }
    };
    // ===== CSAPATBOLT és ÉRDEM (v0.1.133) =====
    // Érdempont: amit a csapatnak adsz (befizetés, felajánlás, csapatküldetés), azt érdemben kapod vissza, és ebből vásárolhatsz.
    TB.MERIT = {
        DONATE_PCT: 0.8,   // felajánlás: a tárgy értékének 80%-a érdemben (1 érdem = 100 Ft érték) – v0.1.136: 60% helyett
        TAKE_PCT: 1,       // a felajánlásokból kivenni a teljes értékért lehet
        DAY_CAP: 0,        // v0.1.136: nincs napi felső határ (0 = korlátlan); a bolt heti fejenkénti korlátja úgyis fékez
        DEPOSIT_PCT: 0.5,  // kasszabefizetés: a befizetett összeg (100 Ft-os egységben) fele érdemben
        QUEST: 20,         // kész heti csapatküldetés: minden résztvevőnek
        WELCOME: 100,      // v0.1.133 átállás: kárpótlás minden tagnak
        RANKS: [[0, 'Újonc'], [100, 'Tag'], [500, 'Veterán'], [1500, 'Bajtárs']]
    };
    TB.rankOf = (total) => { let r = TB.MERIT.RANKS[0][1]; TB.MERIT.RANKS.forEach(([n, name]) => { if ((Number(total) || 0) >= n) r = name; }); return r; };
    // gyári kínálat: hetente újratöltődik; készlet a csapatbolt szintje szerint (1–4: a Közös raktár fejlesztéssel nő), fejenként heti korlát
    TB.SHOP = [
        { key: 'crate_survival', n: 1, price: 60, stock: [10, 14, 18, 24], per: 2 },
        { key: 'crate_winter', n: 1, price: 150, stock: [3, 4, 6, 8], per: 1, winter: true },
        { key: 'ammo_9mm', n: 25, price: 30, stock: [15, 20, 25, 30], per: 3 },
        { key: 'ammo_762', n: 15, price: 35, stock: [0, 10, 15, 20], per: 2 },
        { key: 'metal_scrap', n: 10, price: 40, stock: [10, 12, 15, 20], per: 2 },
        { key: 'wall_planks', n: 4, price: 40, stock: [10, 12, 15, 20], per: 2 },
        { key: 'nails', n: 20, price: 20, stock: [10, 12, 15, 20], per: 2 },
        { key: 'medkit', n: 1, price: 20, stock: [6, 8, 10, 12], per: 1 },
        { key: 'repair_kit', n: 1, price: 30, stock: [0, 4, 6, 8], per: 1 },
        { key: 'crate_gear', n: 1, price: 140, stock: [0, 2, 3, 5], per: 1 },
        { key: 'crate_weapon', n: 1, price: 160, stock: [0, 0, 2, 4], per: 1 },
        { key: 'crate_deres', n: 1, price: 220, stock: [0, 0, 1, 2], per: 1, winter: true } // csak a 3. szinttől, a téli időszakban
    ];
    TB.level = (base, key) => Math.max(0, Math.min(TB.STRUCT[key] ? TB.STRUCT[key].levels.length : 0, Math.floor(Number(base && base.levels && base.levels[key]) || 0)));
    TB.storageSlots = (base) => { const l = TB.level(base, 'storage'); return l ? TB.STRUCT.storage.levels[l - 1].slots : 0; };
    TB.infirmary = (base) => { const l = TB.level(base, 'infirmary'); return l ? TB.STRUCT.infirmary.levels[l - 1].mult : 1; };
    TB.catches = (base) => { const l = TB.level(base, 'traps'); return l ? TB.STRUCT.traps.levels[l - 1].catches : 0; };
    TB.skillLevel = (skills, key) => Math.max(0, Math.min(TB.SKILLS[key] ? TB.SKILLS[key].max : 0, Math.floor(Number(skills && skills[key]) || 0)));
    // a képességfa hatása százalékban: { loot, xp, needs, fatigue, discount }
    TB.skillPerks = (skills) => {
        const out = { loot: 0, xp: 0, needs: 0, fatigue: 0, discount: 0 };
        Object.entries(TB.SKILLS).forEach(([k, s]) => { out[s.perk] += TB.skillLevel(skills, k) * s.per; });
        return out;
    };
    // az összes anyag, ami bármelyik épülethez kell (a kliens ennyit kér a raktár készletéből)
    TB.reqKeys = () => { const s = new Set(); Object.values(TB.STRUCT).forEach(d => d.levels.forEach(l => Object.keys(l.req).forEach(k => s.add(k)))); return [...s]; };
    if (typeof module !== 'undefined' && module.exports) module.exports = TB;
    else root.SurvivalTeamBase = TB;
})(typeof window !== 'undefined' ? window : this);
