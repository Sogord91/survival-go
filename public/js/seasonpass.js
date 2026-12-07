// seasonpass.js – SZEZONBÉRLET (v0.1.132). Havonta indul újra a ranglista szezonjával együtt; a szezonpont (a hónap XP-je) viszi előre.
// Ingyenes sáv: minden szinten jutalom (minden 5. szinten jobb). Prémium sáv: minden szinten, kristályért nyitható meg (visszamenőleg is jár, amit elértél).
// A jutalmakat kézzel kell felvenni; ami nem fér el, a vésztárolóba kerül.
(function (root) {
    const LEVELS = 30;
    // egyre drágább szintek: az első 500 pont, utána szintenként +58 (a 30. ~2 180); összesen ~40 000 pont (v0.1.133)
    const FIRST = 500, STEP = 58;
    const PREMIUM_PRICE = 200;                  // kristály (≈ 2 000 Ft)
    const pointsFor = (level) => { const L = Math.max(0, Math.min(LEVELS, Math.floor(level))); return FIRST * L + STEP * L * (L - 1) / 2; };
    const TOTAL_POINTS = pointsFor(LEVELS);
    const levelOf = (xp) => { const x = Number(xp) || 0; let l = 0; while (l < LEVELS && pointsFor(l + 1) <= x) l++; return l; };

    // jutalom: { items: [[kulcs, db]...], money (egységben, 1 = 100 Ft), xp, frost: true (véletlen Fagyos szett darab), key: prémium kulcs (pl. key_basic) }
    // v0.1.133: minden szinten jár valami; minden 5. szinten (5, 10, 15…) jobb nyeremény. Deres Láda: ingyen a 10/20/30., prémiumban az 5/15/25. szinten
    // v0.1.134: kötszer, rongy, elem, gyertya helyett fejlesztési anyag; orn: karácsonyi díszek, csak a Fagyos Csend alatt (dec. 6. – jan. 6.)
    const FREE = {
        1: { items: [['apple', 2]] },
        2: { items: [['rusty_bolts', 2]], orn: [['orn_capstar', 2], ['orn_canball', 1]] },
        3: { items: [['canned_food', 2], ['water_bottle', 1]] },
        4: { money: 10 },
        5: { items: [['crate_survival', 1], ['timber_beam', 2]], orn: [['orn_bell', 2]] },
        6: { items: [['energy_bar', 2]] },
        7: { items: [['coffee', 1], ['rusty_bolts', 3]], orn: [['orn_angel', 1]] },
        8: { items: [['nails', 10]] },
        9: { items: [['ammo_9mm', 10]] },
        10: { items: [['crate_deres', 1], ['mre_ration', 1], ['painkillers', 2]], money: 50, orn: [['orn_icicle', 1]] },
        11: { items: [['pipe', 2]] },
        12: { items: [['iron_sheet', 1], ['nails', 6]] },
        13: { items: [['arrow', 5]] },
        14: { items: [['duct_tape', 1], ['copper_wire', 1]] },
        15: { items: [['crate_gear', 1], ['repair_kit', 1]], money: 50, orn: [['orn_bulb', 2]] },
        16: { items: [['energy_drink', 1]], orn: [['orn_capstar', 3]] },
        17: { money: 30 },
        18: { items: [['canned_food', 2], ['water_bottle', 2]] },
        19: { items: [['sewing_kit', 1]] },
        20: { items: [['crate_deres', 1], ['medkit', 1], ['ammo_762', 15]], xp: 200, orn: [['orn_gasmask_santa', 1]] },
        21: { items: [['gunpowder', 2]] },
        22: { items: [['painkillers', 1], ['corrugated_wall_panel', 1]] },
        23: { money: 40 },
        24: { items: [['metal_scrap', 6], ['iron_sheet', 1]] },
        25: { items: [['crate_weapon', 1]], money: 80, orn: [['orn_angel', 2]] },
        26: { items: [['coffee', 2], ['energy_bar', 2]] },
        27: { items: [['ammo_9mm', 15]] },
        28: { items: [['concrete_mix', 1], ['wall_planks', 3]], orn: [['orn_bulb', 2]] },
        29: { money: 60, xp: 300 },
        30: { items: [['crate_deres', 1], ['crate_winter', 1]], money: 200, xp: 500, orn: [['orn_radball', 1]] }
    };
    const BIG = (l) => l % 5 === 0; // a jobb ingyenes nyeremények szintjei (a felületen kiemelve)
    const PREMIUM = {
        1: { items: [['energy_drink', 2]], money: 30, orn: [['orn_capstar', 3]] },
        2: { items: [['timber_beam', 3]] },
        3: { items: [['crate_survival', 1]] },
        4: { items: [['metal_scrap', 8], ['duct_tape', 2]] },
        5: { items: [['crate_deres', 1]], money: 100, orn: [['orn_icicle', 2]] },
        6: { items: [['ammo_9mm', 25]] },
        7: { items: [['sewing_kit', 1], ['gun_cleaning_kit', 1]] },
        8: { items: [['crate_tools', 1]] },
        9: { items: [['mre_ration', 2]], orn: [['orn_bulb', 2]] },
        10: { items: [['crate_weapon', 1]], xp: 300, orn: [['orn_gasmask_santa', 1]] },
        11: { items: [['antibiotics', 2], ['painkillers', 3]] },
        12: { items: [['gunpowder', 4]] },
        13: { money: 150 },
        14: { items: [['lockpick', 2]] },
        15: { items: [['crate_deres', 1], ['crate_gear', 1]], orn: [['orn_angel', 2]] },
        16: { items: [['ammo_762', 25]] },
        17: { items: [['wall_planks', 6], ['nails', 10]] },
        18: { items: [['repair_kit', 2]] },
        19: { items: [['medkit', 1]] },
        20: { key: 'key_basic', items: [['crate_winter', 1]], xp: 400, orn: [['orn_gasmask_santa', 1]] }, // v0.1.134: láda kulcs is
        21: { items: [['ammo_buckshot', 15]] },
        22: { money: 200 },
        23: { items: [['crate_tools', 1]] },
        24: { items: [['morphine', 1], ['antibiotics', 2]] },
        25: { items: [['crate_deres', 1], ['crate_weapon', 1]], orn: [['orn_icicle', 3]] },
        26: { items: [['steel_plate', 2], ['concrete_mix', 2]] },
        27: { items: [['crate_survival', 2]] },
        28: { money: 300 },
        29: { items: [['crate_gear', 1], ['medkit', 1]] },
        30: { frost: true, items: [['crate_winter', 1]], xp: 800, orn: [['orn_radball', 1]] }
    };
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
        if (r.key) parts.push('Láda kulcs');
        if (r.money) parts.push(money(r.money));
        if (r.xp) parts.push(`+${r.xp} XP`);
        return parts.join(', ');
    }

    const api = { BIG, LEVELS, TOTAL_POINTS, PREMIUM_PRICE, FREE, PREMIUM, FROST_POOL, levelOf, pointsFor, fresh, rewardText };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') window.SurvivalPass = api;
})(this);
