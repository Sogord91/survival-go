// crates.js – ZÓNA LÁDÁK TARTALMA (v0.1.59). A szerver és a kliens is ezt használja.
// Minden láda három fiókból sorsol: alap (a legtöbbször), ritka (kis eséllyel), csak ládából (nagyon ritkán).
// item: [kulcs, min darab, max darab]. price: egységben (1 = 100 Ft). daily: a kereskedőnél fejenként napi ennyi.
(function (root, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') window.SurvivalCrates = api;
})(this, function () {
    // v0.1.60: négy fiók – alap 80%, ritka 15%, nagyon ritka 4% (amit a Zónában is csak ritkán találni), csak ládából 1%
    const CRATES = {
        crate_survival: { price: 100, daily: 5, tiers: [
            { tier: 'common', w: 80, items: [['canned_food', 2, 4], ['water_bottle', 2, 3], ['bandage', 1, 2], ['rag_bandage', 2, 3], ['painkillers', 1, 2], ['energy_bar', 2, 3], ['matchbox', 1, 2], ['candle', 1, 1], ['aa_batteries', 2, 2], ['dry_galette', 2, 4], ['antiseptic_wipes', 1, 2]] },
            { tier: 'rare', w: 15, items: [['medkit', 1, 1], ['morphine', 1, 1], ['antibiotics', 1, 1], ['mre_ration', 2, 2], ['first_aid_pouch', 1, 1], ['hiker_med_kit', 1, 1], ['wallet_leather', 1, 1], ['sleeping_bag', 1, 1], ['thermos', 1, 1]] },
            { tier: 'epic', w: 4, items: [['repair_kit', 1, 1], ['artifact_mama_beads', 1, 1], ['diamond_gem', 1, 1], ['gold_bar', 1, 1], ['night_vision', 1, 1]] },
            { tier: 'legend', w: 1, items: [['zx_patko', 1, 1], ['zx_bakancs', 1, 1]] }] },
        crate_weapon: { price: 300, daily: 3, tiers: [
            { tier: 'common', w: 80, items: [['ammo_9mm', 10, 20], ['ammo_buckshot', 6, 12], ['arrow', 6, 10], ['knife', 1, 1], ['baseball_bat', 1, 1], ['pipe_pistol', 1, 1], ['makarov', 1, 1], ['crowbar', 1, 1], ['spear', 1, 1]] },
            { tier: 'rare', w: 15, items: [['double_barrel', 1, 1], ['revolver_nagant', 1, 1], ['sks_rifle', 1, 1], ['ammo_762', 10, 20], ['hunting_knife', 1, 1], ['axe', 1, 1], ['silencer', 1, 1], ['ext_mag', 1, 1]] },
            { tier: 'epic', w: 4, items: [['m4a1_carbine', 1, 1], ['ordogszeker', 1, 1], ['vasvarju_dmr', 1, 1], ['kalapacs12', 1, 1], ['darazs_smg', 1, 1], ['frag_grenade', 2, 3], ['val_rifle', 1, 1], ['vintorez_sniper', 1, 1]] },
            { tier: 'legend', w: 1, items: [['zx_karabely', 1, 1], ['zx_macseta', 1, 1]] }] },
        crate_gear: { price: 240, daily: 3, tiers: [
            { tier: 'common', w: 80, items: [['tshirt', 1, 1], ['flannel_shirt', 1, 1], ['hoodie', 1, 1], ['jeans', 1, 1], ['work_pants', 1, 1], ['sneakers', 1, 1], ['rubber_boots', 1, 1], ['beanie', 1, 1], ['cap', 1, 1], ['work_gloves', 1, 1], ['fanny_pack', 1, 1], ['school_backpack', 1, 1]] },
            { tier: 'rare', w: 15, items: [['parka', 1, 1], ['leather_jacket', 1, 1], ['tactical_gloves', 1, 1], ['hiking_boots', 1, 1], ['leather_pants', 1, 1], ['daypack', 1, 1], ['hunter_backpack', 1, 1], ['motorcycle_helmet', 1, 1]] },
            { tier: 'epic', w: 4, items: [['rhino_plate', 1, 1], ['police_tac_vest', 1, 1], ['rhino_helmet', 1, 1], ['rhino_pants', 1, 1], ['rhino_boots', 1, 1], ['mountain_boots', 1, 1], ['ghillie_suit', 1, 1], ['rhino_combat', 1, 1], ['shearling_coat', 1, 1], ['nordvarg_70l', 1, 1], ['rhino_3day', 1, 1], ['expedition_backpack', 1, 1], ['altyn_helmet', 1, 1], ['kevlar_boots', 1, 1]] },
            { tier: 'legend', w: 1, items: [['zx_parka', 1, 1], ['zx_pack', 1, 1], ['zx_sisak', 1, 1], ['zx_kesztyu', 1, 1]] }] },
        crate_tools: { price: 200, daily: 3, tiers: [
            { tier: 'common', w: 80, items: [['nails', 10, 20], ['duct_tape', 2, 3], ['metal_scrap', 4, 8], ['rag', 4, 8], ['cotton_cord', 3, 5], ['copper_wire', 2, 4], ['glue', 1, 2], ['machine_oil', 1, 2], ['coil_spring', 1, 2]] },
            { tier: 'rare', w: 15, items: [['toolbox', 1, 1], ['multitool', 1, 1], ['sewing_kit', 1, 1], ['gun_cleaning_kit', 1, 1], ['repair_kit', 1, 1]] },
            { tier: 'epic', w: 4, items: [['bp_grenade', 1, 1], ['bp_scope', 1, 1], ['bp_silencer', 1, 1], ['bp_ext_mag', 1, 1], ['bp_trap', 1, 1], ['bp_flashbang', 1, 1], ['bp_smoke', 1, 1], ['cast_iron_pot', 1, 1], ['iron_banded_chest', 1, 1]] },
            { tier: 'legend', w: 1, items: [['bp_workbench', 1, 1], ['bp_smelter', 1, 1], ['zx_patko', 1, 1]] }] }
    };
    const KEYS = Object.keys(CRATES);
    const TIER_NAMES = { common: 'Alap', rare: 'Ritka', epic: 'Nagyon ritka', legend: 'Csak ládából' };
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
    return { CRATES, KEYS, TIER_NAMES, roll, strip, odds };
});
