// seasonpass.js – SZEZONBÉRLET (v0.1.132). Havonta indul újra a ranglista szezonjával együtt; a szezonpont (a hónap XP-je) viszi előre.
// Ingyenes sáv: minden szinten jutalom (minden 5. szinten jobb). Prémium sáv: minden szinten, kristályért nyitható meg (visszamenőleg is jár, amit elértél).
// A jutalmakat kézzel kell felvenni; ami nem fér el, a vésztárolóba kerül.
(function (root) {
    // v0.2 (2027. január): 50 szint, kb. 120 000 pont. Az első 10 szint gyors és hasznos, a 20. szintig felszerelés-ládák,
    // feljebb kinézet (Rozsdás kiadás), anyagok és nagyobb pénz. Ingyen a 40. és 50. szinten Fagyos szett darab.
    const LEVELS = 50;
    // az első 10 szint olcsó (300-tól), utána szintenként drágul: a 10. kb. 4 000, a 20. kb. 18 000, az 50. kb. 120 000 pont
    const pointsFor = (level) => { const L = Math.max(0, Math.min(LEVELS, Math.floor(level))); let t = 0; for (let i = 1; i <= L; i++) t += i <= 10 ? 250 + 30 * i : 900 + 97 * (i - 10); return t; };
    const PREMIUM_PRICE = 200;                  // kristály (≈ 2 000 Ft)
    const TOTAL_POINTS = pointsFor(LEVELS);
    const levelOf = (xp) => { const x = Number(xp) || 0; let l = 0; while (l < LEVELS && pointsFor(l + 1) <= x) l++; return l; };

    // jutalom: { items: [[kulcs, db]...], money (egységben, 1 = 100 Ft), xp, frost: true (véletlen Fagyos szett darab), key: prémium kulcs, rust: Rozsdás darab }
    // orn: karácsonyi díszek, csak a Fagyos Csend alatt (jan. 6-ig)
    const FREE = {
        1: { items: [['canned_food', 2], ['water_bottle', 2]] },
        2: { items: [['crate_survival', 1]], orn: [['orn_capstar', 2]] },
        3: { items: [['bandage', 2], ['painkillers', 2]] },
        4: { items: [['matchbox', 2], ['firewood', 2]] },
        5: { items: [['crate_gear', 1]], money: 30, orn: [['orn_bell', 2]] },
        6: { items: [['ammo_9mm', 15]] },
        7: { items: [['onion', 2], ['potato', 3], ['lard', 1]] },
        8: { items: [['crate_tools', 1]] },
        9: { items: [['energy_bar', 2], ['coffee', 2]] },
        10: { items: [['crate_weapon', 1], ['medkit', 1]], money: 50, orn: [['orn_icicle', 1]] },
        11: { items: [['nails', 12], ['wall_planks', 2]] },
        12: { items: [['crate_survival', 1]] },
        13: { items: [['ammo_762', 15]] },
        14: { items: [['duct_tape', 2], ['copper_wire', 2]] },
        15: { items: [['crate_gear', 1], ['repair_kit', 1]], money: 60 },
        16: { items: [['mre_ration', 2]] },
        17: { items: [['crate_tools', 1]] },
        18: { items: [['ammo_buckshot', 12]] },
        19: { items: [['morphine', 1], ['antibiotics', 1]] },
        20: { items: [['crate_weapon', 1], ['crate_gear', 1]], money: 80, xp: 300 },
        21: { items: [['pipe', 2], ['iron_sheet', 2]] },
        22: { money: 50 },
        23: { items: [['gunpowder', 3]] },
        24: { items: [['concrete_mix', 1], ['timber_beam', 2]] },
        25: { items: [['crate_deres', 1]], money: 100 },
        26: { items: [['steel_plate', 1], ['metal_scrap', 8]] },
        27: { items: [['coffee', 2], ['energy_drink', 2]] },
        28: { money: 70 },
        29: { items: [['sewing_kit', 1], ['gun_cleaning_kit', 1]] },
        30: { items: [['crate_survival', 2]], money: 120, xp: 400 },
        31: { items: [['ammo_9mm', 25]] },
        32: { items: [['steel_cable', 1], ['gear_wheel', 1]] },
        33: { money: 80 },
        34: { items: [['medkit', 1]] },
        35: { items: [['crate_deres', 1], ['crate_tools', 1]], money: 150 },
        36: { items: [['concrete_mix', 2]] },
        37: { items: [['ammo_762', 25]] },
        38: { money: 100 },
        39: { items: [['steel_plate', 2]] },
        40: { frost: true, money: 200, xp: 500 },
        41: { items: [['gunpowder', 4]] },
        42: { money: 120 },
        43: { items: [['repair_kit', 2]] },
        44: { items: [['timber_beam', 4], ['wall_planks', 4]] },
        45: { items: [['crate_deres', 1], ['crate_weapon', 1]], money: 200 },
        46: { items: [['morphine', 2]] },
        47: { money: 150 },
        48: { items: [['steel_plate', 2], ['concrete_mix', 2]] },
        49: { money: 200, xp: 600 },
        50: { frost: true, items: [['crate_deres', 1]], money: 400, xp: 1000 }
    };
    const BIG = (l) => l % 5 === 0; // a jobb ingyenes nyeremények szintjei (a felületen kiemelve)
    const PREMIUM = {
        1: { items: [['crate_rozsdas', 1]], money: 30 },
        2: { items: [['energy_drink', 2]] },
        3: { items: [['crate_gear', 1]] },
        4: { items: [['ammo_9mm', 25]] },
        5: { items: [['crate_rozsdas', 1]], money: 100 },
        6: { items: [['crate_tools', 1]] },
        7: { items: [['medkit', 1], ['antibiotics', 2]] },
        8: { items: [['crate_weapon', 1]] },
        9: { items: [['mre_ration', 2]] },
        10: { items: [['crate_rozsdas', 1], ['crate_gear', 1]], xp: 300 },
        11: { items: [['gunpowder', 4]] },
        12: { items: [['crate_survival', 2]] },
        13: { money: 150 },
        14: { items: [['lockpick', 2]] },
        15: { items: [['crate_rozsdas', 1], ['crate_weapon', 1]] },
        16: { items: [['ammo_762', 25]] },
        17: { items: [['repair_kit', 2]] },
        18: { items: [['crate_tools', 1]] },
        19: { items: [['morphine', 1], ['medkit', 1]] },
        20: { key: 'key_basic', items: [['crate_rozsdas', 1]], xp: 400 },
        21: { items: [['steel_plate', 2]] },
        22: { money: 200 },
        23: { items: [['crate_gear', 1]] },
        24: { items: [['concrete_mix', 2], ['timber_beam', 3]] },
        25: { items: [['crate_rozsdas', 2]], money: 200 },
        26: { items: [['ammo_buckshot', 20]] },
        27: { items: [['crate_survival', 2]] },
        28: { money: 250 },
        29: { items: [['steel_cable', 2], ['gear_wheel', 2]] },
        30: { items: [['crate_rozsdas', 1], ['crate_deres', 1]], xp: 600 },
        31: { items: [['gunpowder', 6]] },
        32: { money: 250 },
        33: { items: [['crate_weapon', 1]] },
        34: { items: [['repair_kit', 2], ['gun_cleaning_kit', 1]] },
        35: { items: [['crate_rozsdas', 2]], money: 300 },
        36: { items: [['steel_plate', 3]] },
        37: { money: 300 },
        38: { items: [['medkit', 2]] },
        39: { items: [['crate_tools', 1], ['crate_gear', 1]] },
        40: { key: 'key_basic', items: [['crate_rozsdas', 2]], xp: 800 },
        41: { money: 350 },
        42: { items: [['concrete_mix', 3], ['steel_plate', 2]] },
        43: { items: [['crate_weapon', 1]] },
        44: { money: 400 },
        45: { items: [['crate_rozsdas', 3]], money: 400 },
        46: { items: [['morphine', 2], ['medkit', 2]] },
        47: { money: 450 },
        48: { items: [['crate_deres', 2]] },
        49: { money: 500, xp: 800 },
        50: { rust: true, frost: true, items: [['crate_rozsdas', 3]], money: 800, xp: 1500 }
    };
    // v0.2: Rozsdás darab a prémium 50. szinten (véletlen a komoly felszerelésből)
    const RUST_POOL = ['rs_ak47', 'rs_m4a1_carbine', 'rs_gorka_jacket', 'rs_gorka_pants', 'rs_tactical_helmet', 'rs_combat_boots', 'rs_tactical_backpack', 'rs_kevlar_vest'];
    const FROST_POOL = ['fz_helmet', 'fz_parka', 'fz_vest', 'fz_pants', 'fz_boots', 'fz_gloves', 'fz_backpack', 'fz_pistol', 'fz_carbine', 'fz_iceaxe'];

    // a játékos bérlet-állapota (havonta új): { m: hónap, f: [felvett ingyenes szintek], p: [felvett prémium szintek] }
    function fresh(s, month) {
        if (!s || typeof s !== 'object' || s.m !== month) return { m: month, f: [], p: [] };
        const ok = (a) => [...new Set((Array.isArray(a) ? a : []).map(Number).filter(n => n >= 1 && n <= LEVELS))];
        return Object.assign({ m: month, f: ok(s.f), p: ok(s.p) }, s.o ? { o: 1 } : {}); // o: a v0.1.134-es dísz-pótlás megtörtént
    }
    // winter: a Fagyos Csend tart-e (a díszek csak akkor járnak)
    function rewardText(r, itemName, money, winter) {
        const parts = [];
        (r.items || []).concat(winter ? (r.orn || []) : []).forEach(([k, n]) => parts.push(`${n > 1 ? n + ' ' : ''}${itemName(k)}`));
        if (r.frost) parts.unshift('egy Fagyos szett darab');
        if (r.rust) parts.unshift('egy Rozsdás felszerelés');
        if (r.key) parts.push('Láda kulcs');
        if (r.money) parts.push(money(r.money));
        if (r.xp) parts.push(`+${r.xp} XP`);
        return parts.join(', ');
    }

    const api = { BIG, LEVELS, TOTAL_POINTS, PREMIUM_PRICE, FREE, PREMIUM, FROST_POOL, RUST_POOL, levelOf, pointsFor, fresh, rewardText };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') window.SurvivalPass = api;
})(this);
