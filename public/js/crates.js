// crates.js – ZÓNA LÁDÁK TARTALMA (v0.1.59). A szerver és a kliens is ezt használja.
// Minden láda három fiókból sorsol: alap (a legtöbbször), ritka (kis eséllyel), csak ládából (nagyon ritkán).
// item: [kulcs, min darab, max darab]. price: egységben (1 = 100 Ft). daily: a kereskedőnél fejenként napi ennyi.
(function (root, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') window.SurvivalCrates = api;
})(this, function () {
    // v0.1.60: négy fiók. v0.1.73: sokkal több tárgy minden fiókban, és kisebb esély a nagy nyereményre:
    // alap 85%, ritka 11,5%, nagyon ritka 3%, csak ládából 0,5%. Új: Téli Láda (csak a Fagyos Csend alatt).
    const W = { common: 85, rare: 11.5, epic: 3, legend: 0.5 };
    const T = (common, rare, epic, legend) => [{ tier: 'common', w: W.common, items: common }, { tier: 'rare', w: W.rare, items: rare }, { tier: 'epic', w: W.epic, items: epic }, { tier: 'legend', w: W.legend, items: legend }];
    const one = (...keys) => keys.map(k => [k, 1, 1]);
    const CRATES = {
        crate_survival: { price: 100, daily: 5, tiers: T(
            [['canned_food', 2, 4], ['tuna_can', 1, 2], ['water_bottle', 2, 3], ['mineral_water', 2, 3], ['energy_bar', 2, 3], ['dry_galette', 2, 4], ['canned_peaches', 1, 2], ['canned_beans_rice', 1, 2],
             ['soup_packets', 2, 3], ['instant_oatmeal', 2, 3], ['instant_noodles', 2, 3], ['trail_mix', 1, 2], ['cookies', 1, 2], ['lentil_can', 1, 2], ['coffee', 1, 2], ['mint_tea', 1, 2], ['iso_drink', 1, 2],
             ['bandage', 1, 2], ['rag_bandage', 2, 3], ['band_aid', 2, 4], ['gauze_pad', 1, 2], ['painkillers', 1, 2], ['antiseptic_wipes', 1, 2], ['iodine', 1, 1], ['vitamin_pills', 1, 1], ['charcoal_tablets', 1, 1],
             ['matchbox', 1, 2], ['candle', 1, 2], ['aa_batteries', 2, 2], ['torch', 1, 1], ['rescue_whistle', 1, 1]],
            [['medkit', 1, 1], ['morphine', 1, 1], ['antibiotics', 1, 1], ['mre_ration', 2, 2], ['pemmican', 2, 2], ['salmon_jerky', 2, 2], ['canned_bacon', 2, 2], ['energy_drink', 2, 2],
             ...one('first_aid_pouch', 'hiker_med_kit', 'suture_kit', 'tourniquet', 'splint', 'burn_ointment', 'antirad_pills', 'honey_syrup', 'wallet_leather', 'sleeping_bag', 'thermos', 'straw_filter', 'ferro_rod', 'headlamp', 'camping_stove', 'flashlight'),
             ['compression_bandage', 2, 2], ['hemostatic_gauze', 1, 2]],
            [...one('repair_kit', 'artifact_mama_beads', 'artifact_medusa', 'diamond_gem', 'gold_bar', 'rolex_watch', 'night_vision', 'adrenaline_shot', 'blood_bag', 'chest_seal', 'led_lantern', 'power_bank', 'field_radio', 'geiger_counter', 'pearl_strand')],
            one('zx_patko', 'zx_bakancs')) },
        crate_weapon: { price: 300, daily: 3, tiers: T(
            [['ammo_9mm', 10, 20], ['ammo_buckshot', 6, 12], ['arrow', 6, 10], ['ammo_762', 6, 10], ['ammo_918', 10, 20], ['ammo_545', 6, 10], ...one('knife', 'baseball_bat', 'pipe_pistol', 'makarov', 'crowbar', 'spear', 'wrench', 'machete', 'baton', 'folding_shovel', 'bayonet', 'butcher_cleaver', 'hand_crossbow', 'varju9', 'tisza_single', 'foregrip', 'weapon_light', 'speed_loader', 'file_set', 'hand_drill', 'bp_gun_fecske', 'bp_gun_tisza'),
             ['molotov', 1, 2], ['smoke_grenade', 1, 1], ['whetstone', 1, 1], ['gun_cleaning_kit', 1, 1]],
            [...one('double_barrel', 'revolver_nagant', 'gl17', 'p09', 'tt33', 'sks_rifle', 'hunting_knife', 'axe', 'silencer', 'ext_mag', 'shotgun', 'submachine_ppsh', 'hussar_saber', 'ice_axe', 'kotro38', 'crossbow', 'bow', 'rifle_scope', 'demo_hammer', 'red_dot', 'laser_sight', 'compensator', 'bipod', 'shotgun_choke', 'bp_gun_optics', 'bp_gun_heja', 'bp_gun_csakany', 'bp_gun_precision'),
             ['ammo_762', 15, 25], ['ammo_556', 10, 20], ['flashbang', 1, 2], ['frag_grenade', 1, 1]],
            [...one('m4a1_carbine', 'ak74', 'b2_carbine', 'mp5', 'evo3', 'ordogszeker', 'vasvarju_dmr', 'kalapacs12', 'darazs_smg', 'val_rifle', 'vintorez_sniper', 'ak47', 'hunting_rifle', 'combat_shotgun', 'chainsaw', 'rpk_machinegun', 'medve_lmg', 'holo_sight', 'acog_scope', 'suppressor_factory', 'angled_grip', 'drum_mag', 'bp_gun_szocske', 'bp_gun_nagant', 'bp_gun_modern', 'bp_gun_ak47'), ['frag_grenade', 2, 3], ['ammo_sniper', 10, 15]],
            one('zx_karabely', 'zx_macseta')) },
        crate_gear: { price: 240, daily: 3, tiers: T(
            one('tshirt', 'flannel_shirt', 'hoodie', 'jeans', 'work_pants', 'sneakers', 'rubber_boots', 'beanie', 'cap', 'work_gloves', 'fanny_pack', 'school_backpack', 'shorts', 'windbreaker', 'tracksuit_top', 'tracksuit_pants',
                'canvas_shoes', 'approach_shoes', 'garden_gloves', 'fingerless_gloves', 'market_tote', 'field_satchel', 'hivis_vest', 'security_vest', 'earflap_cap', 'balaclava', 'wool_trousers', 'work_overalls', 'knit_wool_hat', 'knit_sweater', 'knit_mittens', 'lined_work_pants', 'felt_boots'),
            one('parka', 'leather_jacket', 'tactical_gloves', 'hiking_boots', 'leather_pants', 'daypack', 'hunter_backpack', 'motorcycle_helmet', 'ushanka', 'moto_jacket', 'hunting_jacket', 'camo_hunting_pants', 'steel_toe_boots', 'desert_boots',
                'winter_gloves', 'moto_gloves', 'paca_vest', 'hunting_vest', 'leather_backpack', 'medical_bag', 'nordvarg_coat', 'nordvarg_snowboots',
                'fur_hunter_hat', 'hunter_winter_coat', 'insulated_hunter_pants', 'hunter_snow_boots', 'hunter_shooting_mitts'),
            one('rhino_plate', 'police_tac_vest', 'rhino_helmet', 'rhino_pants', 'rhino_boots', 'mountain_boots', 'ghillie_suit', 'rhino_combat', 'shearling_coat', 'nordvarg_70l', 'rhino_3day', 'expedition_backpack', 'altyn_helmet', 'kevlar_boots',
                'kevlar_gloves', 'kevlar_vest', 'tactical_backpack', 'combat_boots', 'tactical_helmet', 'military_jacket', 'tactical_pants',
                'arctic_hood', 'arctic_down_parka', 'arctic_bib_pants', 'arctic_expedition_boots', 'arctic_gauntlets'),
            one('zx_parka', 'zx_pack', 'zx_sisak', 'zx_kesztyu')) },
        crate_tools: { price: 200, daily: 3, tiers: T(
            [['nails', 10, 20], ['duct_tape', 2, 3], ['metal_scrap', 4, 8], ['rag', 4, 8], ['cotton_cord', 3, 5], ['copper_wire', 2, 4], ['glue', 1, 2], ['machine_oil', 1, 2], ['coil_spring', 1, 2],
             ['rusty_bolts', 5, 10], ['wire', 2, 4], ['hemp_rope', 1, 2], ['zip_ties', 3, 6], ['heavy_nails', 5, 10], ['pipe', 1, 2], ['iron_sheet', 1, 2], ['wall_planks', 2, 3], ['canvas_roll', 1, 2], ['leather', 1, 2],
             ['lamp_oil', 1, 2], ['alcohol', 1, 2], ['battery', 1, 2], ['electrical_switch', 1, 1], ['ball_bearing', 1, 2], ['fishing_line', 1, 2], ['fish_hook', 2, 4], ...one('screwdriver', 'pliers', 'claw_hammer', 'whetstone')],
            [...one('toolbox', 'multitool', 'sewing_kit', 'gun_cleaning_kit', 'repair_kit', 'socket_wrench', 'pipe_wrench', 'bolt_cutters', 'tin_snips', 'bow_saw', 'hand_riveter', 'lockpick', 'grappling_hook', 'blowtorch', 'fishing_rod', 'rabbit_snare', 'fish_trap', 'grill_grate', 'storage_crate', 'supply_crate', 'hinge_latch'),
             ['steel_plate', 1, 2], ['timber_beam', 1, 2], ['concrete_mix', 1, 2], ['steel_cable', 1, 1], ['gear_wheel', 1, 1]],
            [...one('bp_grenade', 'bp_scope', 'bp_silencer', 'bp_ext_mag', 'bp_trap', 'bp_flashbang', 'bp_smoke', 'bp_rain', 'cast_iron_pot', 'iron_banded_chest', 'metal_locker', 'smoker_box', 'car_battery', 'solar_panel', 'generator_part', 'kevlar_fabric', 'hideout_box')],
            one('bp_workbench', 'bp_smelter', 'bp_generator', 'zx_patko', 'gun_safe')) },
        // TÉLI LÁDA (v0.1.73): csak a Fagyos Csend alatt árulja a kereskedő
        crate_winter: { price: 250, daily: 3, season: ['2026-12-01', '2027-01-06'], tiers: T(
            [['hot_cocoa', 2, 3], ['mint_tea', 2, 3], ['honey_water', 1, 2], ['soup_packets', 2, 3], ['pogacsa', 2, 4], ['teli_szalami', 1, 1], ['kolbasz', 1, 2], ['muffin', 2, 3], ['cookies', 2, 3], ['candle', 2, 3],
             ...one('thermos', 'beanie', 'earflap_cap', 'wool_trousers', 'winter_gloves', 'nordvarg_beanie', 'knit_wool_hat', 'knit_sweater', 'knit_mittens', 'lined_work_pants', 'felt_boots', 'sleeping_bag', 'ferro_rod'),
             ['orn_capstar', 1, 2], ['orn_canball', 1, 1]],
            [...one('parka', 'ushanka', 'nordvarg_coat', 'nordvarg_snowboots', 'fur_hunter_hat', 'hunter_winter_coat', 'insulated_hunter_pants', 'hunter_snow_boots', 'hunter_shooting_mitts', 'camping_stove', 'honey_syrup'),
             ['orn_angel', 1, 1], ['orn_bulb', 1, 1], ['orn_icicle', 1, 1]],
            [...one('arctic_hood', 'arctic_down_parka', 'arctic_bib_pants', 'arctic_expedition_boots', 'arctic_gauntlets', 'shearling_coat', 'mountain_boots', 'orn_gasmask_santa')],
            one('zx_parka', 'zx_kesztyu', 'zx_bakancs')) }
    };
    // DERES LÁDA (v0.1.133): egy Téli kiadású tárgy. A kereskedő nem árulja (noShop): szezonbérletből és a csapatboltból jön.
    const dr = (...keys) => keys.map(k => ['dr_' + k, 1, 1]);
    CRATES.crate_deres = { price: 250, daily: 0, noShop: true, tiers: T(
        dr('baseball_bat', 'canvas_shoes', 'cap', 'fanny_pack', 'hivis_vest', 'improvised_bow', 'market_tote', 'nail_club', 'shorts', 'sling', 'slippers', 'tshirt',
            'approach_shoes', 'beanie', 'double_barrel', 'earflap_cap', 'field_satchel', 'hoodie', 'jeans', 'medical_bag', 'pipe_club', 'pipe_pistol', 'revolver_nagant', 'rubber_boots', 'school_backpack', 'sneakers', 'spear', 'windbreaker', 'wool_trousers', 'wrench'),
        dr('daypack', 'desert_boots', 'half_respirator', 'hard_hat', 'hiking_boots', 'hunting_vest', 'leather_backpack', 'leather_jacket', 'leather_pants', 'makarov', 'motorcycle_helmet', 'paca_vest', 'parka', 'shotgun', 'sks_rifle', 'steel_toe_boots', 'submachine_ppsh', 'ushanka', 'pickaxe', 'sledgehammer'),
        dr('ak47', 'bow', 'combat_boots', 'combat_shotgun', 'expedition_backpack', 'fire_helmet', 'firefighter_suit', 'gorka_jacket', 'gorka_pants', 'gp5_mask', 'hunting_rifle', 'kevlar_vest', 'm4a1_carbine', 'm50_gas_mask', 'military_jacket', 'tactical_backpack', 'tactical_helmet', 'tactical_pants'),
        dr('6b43_armor', 'altyn_helmet', 'attack_backpack', 'exo_skeleton', 'gauss_gun', 'night_vision', 'rpk_machinegun', 'seva_suit', 'val_rifle', 'vintorez_sniper')) };
    // v0.2: ROZSDÁS LÁDA – ugyanaz, mint a Deres, csak rozsdás kiadásban (szezonbérlet)
    CRATES.crate_rozsdas = { price: 250, daily: 0, noShop: true, tiers: CRATES.crate_deres.tiers.map(t => Object.assign({}, t, { items: t.items.map(([k, a, b]) => ['rs_' + k.slice(3), a, b]) })) };
    // a Téli Ládában kis eséllyel a meleg holmi deres változata
    CRATES.crate_winter.tiers[1].items.push(...dr('beanie', 'earflap_cap', 'wool_trousers', 'hoodie'));
    CRATES.crate_winter.tiers[2].items.push(...dr('parka', 'ushanka', 'leather_jacket', 'hiking_boots'));
    CRATES.crate_winter.tiers[3].items.push(...dr('gorka_jacket', 'seva_suit'));
    // v0.1.97: könyvek a ládákban – a képességpont-könyv nagyon ritka nyeremény
    CRATES.crate_survival.tiers[2].items.push(['book_notes', 1, 1]);
    CRATES.crate_tools.tiers[2].items.push(['book_notes', 1, 1]);
    CRATES.crate_tools.tiers[1].items.push(...one('book_handyman', 'book_mechanic', 'book_locksmith', 'book_chemistry'));
    CRATES.crate_survival.tiers[1].items.push(...one('book_firstaid', 'book_survival', 'book_mushroom', 'book_sleep'));
    CRATES.crate_weapon.tiers[1].items.push(...one('book_firearms', 'book_selfdef', 'book_scout'));
    CRATES.crate_survival.tiers[0].items.push(...one('mag_hiking', 'mag_quiet'));
    CRATES.crate_tools.tiers[0].items.push(...one('mag_diy'));
    // v0.1.176: az újabb tárgyak is a ládákba (pluszban, a régiek mellé)
    const addTo = (crate, tier, ...keys) => CRATES[crate].tiers[tier].items.push(...keys.map(k => Array.isArray(k) ? k : [k, 1, 1]));
    addTo('crate_weapon', 0, 'nail_club', 'pipe_club', 'sling', 'improvised_bow', 'pa63', 'fecske_22');
    addTo('crate_weapon', 1, 'sledgehammer', 'pickaxe', 'szocske_smg', 'amd65', 'szurkefarkas_rig');
    addTo('crate_weapon', 2, 'vihar_rifle', 'puszta_sniper', '6b43_armor');
    addTo('crate_weapon', 3, 'gepard_rifle');
    addTo('crate_tools', 0, 'trench_lighter', 'casing_lure', ['fertilizer', 1, 2], 'hand_plane', 'wood_chisel', 'mortar_pestle');
    addTo('crate_tools', 1, 'gps_tracker', 'gps_device', 'kerosene_lantern', 'binoculars', 'pocket_compass', 'walkie_talkie', 'tarp_crate', 'wheelbarrow');
    addTo('crate_tools', 2, 'army_chest', 'hand_cart');
    addTo('crate_survival', 0, ['flare', 1, 2], 'strong_painkiller');
    addTo('crate_survival', 1, 'saline_bag', 'cooler_bag', 'csuka_vest');
    addTo('crate_gear', 1, 'kodar_courier', 'alu_plate_vest');
    addTo('crate_gear', 2, 'military_rucksack');
    // a szezonális ládát csak az időszakában árulják (magyar dátum szerint)
    const dayKey = (ms) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Budapest', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms || Date.now()));
    function onSale(key, now) { const c = CRATES[key]; if (!c || c.noShop) return false; if (!c.season) return true; const k = dayKey(now); return k >= c.season[0] && k <= c.season[1]; }
    const KEYS = Object.keys(CRATES);
    const TIER_NAMES = { common: 'Alap', rare: 'Ritka', epic: 'Nagyon ritka', legend: 'Legritkább' }; // v0.1.180: nem minden tárgy „csak ládából” ebben a fiókban (pl. a menedék-tervrajzok épületben is megtalálhatók)
    function pick(list, rnd) { return list[Math.floor(rnd() * list.length) % list.length]; }
    // egy nyitás: { key, count, tier }
    function roll(crateKey, rnd) {
        const c = CRATES[crateKey]; if (!c) return null;
        rnd = rnd || Math.random;
        const total = c.tiers.reduce((a, t) => a + t.w, 0);
        let x = rnd() * total, t = c.tiers[0];
        for (const tt of c.tiers) { if (x < tt.w) { t = tt; break; } x -= tt.w; }
        const [key, lo, hi] = pick(t.items, rnd);
        return { key, count: lo + Math.floor(rnd() * (hi - lo + 1)), tier: t.tier };
    }
    // a pörgetés szalagja (csak a látvány): véletlen tárgyak a láda tartalmából, a nyertes a megadott helyen
    function strip(crateKey, won, n, at, rnd) {
        const c = CRATES[crateKey]; rnd = rnd || Math.random;
        const out = [];
        for (let i = 0; i < n; i++) { if (i === at) { out.push({ key: won.key, tier: won.tier }); continue; } const r = roll(crateKey, rnd); out.push({ key: r.key, tier: r.tier }); }
        return out;
    }
    // esélyek a kliensnek (százalékban)
    function odds(crateKey) { const c = CRATES[crateKey]; if (!c) return []; const total = c.tiers.reduce((a, t) => a + t.w, 0); return c.tiers.map(t => ({ tier: t.tier, name: TIER_NAMES[t.tier], pct: Math.round(t.w / total * 1000) / 10, items: t.items.map(i => i[0]) })); }
    // a kereskedő alapkínálata (a ládák mellett), fejenként napi korláttal – a szerver (market.js) és a tárgyinfó ablak is ezt használja (v0.1.74)
    const BASIC_SHOP = [['water_bottle', 5], ['canned_food', 5], ['dry_galette', 5], ['rag_bandage', 5], ['bandage', 3], ['painkillers', 2],
        ['matchbox', 3], ['candle', 2], ['aa_batteries', 3], ['rag', 10], ['nails', 10], ['duct_tape', 3], ['cotton_cord', 5],
        ['machine_oil', 2], ['worms', 10], ['ammo_9mm', 20], ['ammo_buckshot', 10], ['arrow', 10], ['zone_locator', 1]]; // v0.1.221: Zóna-lokátor
    return { CRATES, KEYS, TIER_NAMES, roll, strip, odds, onSale, BASIC_SHOP };
});
