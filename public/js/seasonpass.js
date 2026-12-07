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

    // jutalom: { items: [[kulcs, db]...], money (egységben, 1 = 100 Ft), xp, frost: true (véletlen Fagyos szett darab) }
    // v0.1.133: minden szinten jár valami; minden 5. szinten (5, 10, 15…) jobb nyeremény. Deres Láda: ingyen a 10/20/30., prémiumban az 5/15/25. szinten
    const FREE = {
        1: { items: [['apple', 2]] },
        2: { items: [['rag', 3]] },
        3: { items: [['canned_food', 2], ['water_bottle', 1]] },
        4: { money: 10 },
        5: { items: [['crate_survival', 1], ['bandage', 2]] },
        6: { items: [['energy_bar', 2]] },
        7: { items: [['coffee', 1], ['candle', 1]] },
        8: { items: [['nails', 10]] },
        9: { items: [['ammo_9mm', 10]] },
        10: { items: [['crate_deres', 1], ['mre_ration', 1], ['painkillers', 2]], money: 50 },
        11: { items: [['aa_batteries', 2]] },
        12: { items: [['bandage', 3]] },
        13: { items: [['arrow', 5]] },
        14: { items: [['duct_tape', 1], ['rag', 3]] },
        15: { items: [['crate_gear', 1], ['repair_kit', 1]], money: 50 },
        16: { items: [['energy_drink', 1]] },
        17: { money: 30 },
        18: { items: [['canned_food', 2], ['water_bottle', 2]] },
        19: { items: [['sewing_kit', 1]] },
        20: { items: [['crate_deres', 1], ['medkit', 1], ['ammo_762', 15]], xp: 200 },
        21: { items: [['gunpowder', 2]] },
        22: { items: [['bandage', 2], ['painkillers', 1]] },
        23: { money: 40 },
        24: { items: [['metal_scrap', 6]] },
        25: { items: [['crate_weapon', 1]], money: 80 },
        26: { items: [['coffee', 2], ['energy_bar', 2]] },
        27: { items: [['ammo_9mm', 15]] },
        28: { items: [['aa_batteries', 3], ['candle', 2]] },
        29: { money: 60, xp: 300 },
        30: { items: [['crate_deres', 1], ['crate_winter', 1]], money: 200, xp: 500 }
    };
    const BIG = (l) => l % 5 === 0; // a jobb ingyenes nyeremények szintjei (a felületen kiemelve)
    const PREMIUM = {
        1: { items: [['energy_drink', 2]], money: 30 },
        2: { items: [['bandage', 4]] },
        3: { items: [['crate_survival', 1]] },
        4: { items: [['metal_scrap', 8], ['duct_tape', 2]] },
        5: { items: [['crate_deres', 1]], money: 100 },
        6: { items: [['ammo_9mm', 25]] },
        7: { items: [['sewing_kit', 1], ['gun_cleaning_kit', 1]] },
        8: { items: [['crate_tools', 1]] },
        9: { items: [['mre_ration', 2]] },
        10: { items: [['crate_weapon', 1]], xp: 300 },
        11: { items: [['antibiotics', 2], ['painkillers', 3]] },
        12: { items: [['gunpowder', 4]] },
        13: { money: 150 },
        14: { items: [['lockpick', 2]] },
        15: { items: [['crate_deres', 1], ['crate_gear', 1]] },
        16: { items: [['ammo_762', 25]] },
        17: { items: [['wall_planks', 6], ['nails', 10]] },
        18: { items: [['repair_kit', 2]] },
        19: { items: [['medkit', 1]] },
        20: { items: [['crate_winter', 1]], xp: 400 },
        21: { items: [['ammo_buckshot', 15]] },
        22: { money: 200 },
        23: { items: [['crate_tools', 1]] },
        24: { items: [['morphine', 1], ['antibiotics', 2]] },
        25: { items: [['crate_deres', 1], ['crate_weapon', 1]] },
        26: { items: [['aa_batteries', 6], ['energy_drink', 3]] },
        27: { items: [['crate_survival', 2]] },
        28: { money: 300 },
        29: { items: [['crate_gear', 1], ['medkit', 1]] },
        30: { frost: true, items: [['crate_winter', 1]], xp: 800 }
    };
    const FROST_POOL = ['fz_helmet', 'fz_parka', 'fz_vest', 'fz_pants', 'fz_boots', 'fz_gloves', 'fz_backpack', 'fz_pistol', 'fz_carbine', 'fz_iceaxe'];

    // a játékos bérlet-állapota (havonta új): { m: hónap, f: [felvett ingyenes szintek], p: [felvett prémium szintek] }
    function fresh(s, month) {
        if (!s || typeof s !== 'object' || s.m !== month) return { m: month, f: [], p: [] };
        const ok = (a) => [...new Set((Array.isArray(a) ? a : []).map(Number).filter(n => n >= 1 && n <= LEVELS))];
        return { m: month, f: ok(s.f), p: ok(s.p) };
    }
    function rewardText(r, itemName, money) {
        const parts = [];
        (r.items || []).forEach(([k, n]) => parts.push(`${n > 1 ? n + ' ' : ''}${itemName(k)}`));
        if (r.frost) parts.unshift('egy Fagyos szett darab');
        if (r.money) parts.push(money(r.money));
        if (r.xp) parts.push(`+${r.xp} XP`);
        return parts.join(', ');
    }

    const api = { BIG, LEVELS, TOTAL_POINTS, PREMIUM_PRICE, FREE, PREMIUM, FROST_POOL, levelOf, pointsFor, fresh, rewardText };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') window.SurvivalPass = api;
})(this);
