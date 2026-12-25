// trenches.js – LÖVÉSZÁRKOK (v0.1.238, benedek ötlete). Közös a kliensnek és a szervernek.
// Erdőben, mezőn, a puszta szélén, ahol nincs épület, régi lövészárkok bújnak meg. Ásóval tudod kiásni. Szintkorlát nincs.
(function () {
    const T = {
        PER_PLAYER: 2, NEAR_METERS: 600, MIN_SPAWN_METERS: 80, RANGE: 25,
        RESPAWN_MIN: 45, LIFETIME_MIN: 240,
        SECONDS: 10, XP: 10,
        DETECTOR: 'metal_detector', SHOVELS: ['shovel', 'folding_shovel'] // v0.1.243: az összecsukható ásó is jó
    };
    const KIND = { name: 'Régi Lövészárok', img: '/images/items/new/trench.webp' };
    // [tárgy vagy [választható tárgyak], esély, [min, max] darab]
    const COMMON = [
        ['metal_scrap', 0.7, [1, 3]], ['empty_casing', 0.65, [2, 6]], ['rusty_ammo', 0.6, [2, 6]],
        ['copper_coins', 0.3, [1, 3]], ['army_spoon', 0.2, [1, 1]],
        [['gun_spring', 'gun_trigger', 'gun_mag'], 0.18, [1, 1]],          // letört fegyverdarabok
        [['ammo_9mm', 'ammo_sniper', 'ammo_792'], 0.15, [3, 8]]            // jó állapotú éles lőszer
    ];
    const UNCOMMON = [
        ['war_badge', 0.07, [1, 1]], ['soviet_badge', 0.04, [1, 1]], ['silver_coin', 0.05, [1, 1]],
        ['knife', 0.03, [1, 1]], ['old_ordnance', 0.07, [1, 1]]
    ];
    const RARE = [[['stahlhelm', 'ssh40', 'old_army_boots', 'old_greatcoat', 'bayonet'], 0.035, [1, 1]],
        [['pu_scope', 'field_bayonet', 'flash_hider', 'saddle_drum'], 0.03, [1, 1]]]; // korabeli kiegészítők a régi fegyverekhez
    // nagyon ritka: régi lőfegyver (a már meglévő azonos típusok maradnak: PPSh-41, Mosin-Nagant)
    const WEAPON_CHANCE = 0.012;
    const WEAPONS = {
        3: ['hunting_rifle', 'mauser_98k', 'luger_p08', 'submachine_ppsh', 'gewehr43', 'mp38'],
        4: ['stg44', 'mg34', 'mp40', 'dp28', 'svt40'],
        5: ['mg42', 'ptrd41'] // ezek majd a helikopter-roncsból jönnek (később), az árokból nem
    };
    const pick = (a, random) => Array.isArray(a) ? a[Math.floor(random() * a.length)] : a;
    // random: () => [0,1)
    function roll(random, luck) { // luck: Hadtörténeti Magazin (+50%) – a ritka leletek és a fegyver esélye nő
        const out = [], L = 1 + (Number(luck) || 0);
        [COMMON, UNCOMMON, RARE].forEach(list => list.forEach(([k, ch, [a, b]]) => {
            if (random() >= ch * (list === COMMON ? 1 : L)) return;
            out.push([pick(k, random), a + Math.floor(random() * (b - a + 1))]);
        }));
        if (random() < WEAPON_CHANCE * L) {
            const tier = random() < 0.75 ? 3 : 4;
            out.push([pick(WEAPONS[tier], random), 1]);
        }
        if (!out.length) out.push(['metal_scrap', 1]);
        return out;
    }
    // REJTETT KINCS A VÁROSBAN (v0.1.238): elásott fémdoboz az utcák, parkok mentén. Csak fémkeresővel (kiegészítőként) látod,
    // ásóval ásod ki. Ritka: egyszerre legfeljebb egy, és csak pár óránként jön új.
    const CACHE = { NAME: 'Elásott Fémdoboz', IMG: '/images/items/new/metal_detector.webp', RESPAWN_MIN: 240, LIFETIME_MIN: 240, CHANCE: 0.5, MONEY: [50, 250] }; // v0.1.245: pénz 100 Ft-os egységben (5000–25000 Ft) – eddig véletlenül 100× ennyit adott
    const CACHE_POOL = [['copper_coins', 2, 0.5], ['silver_coin', 1, 0.25], ['gold_ring', 1, 0.08], ['pocket_watch', 1, 0.06], ['war_badge', 1, 0.2],
        ['ammo_9mm', 12, 0.35], ['medkit', 1, 0.2], ['uncut_gem', 1, 0.02], ['gold_bar', 1, 0.01]];
    function rollCache(random) {
        const out = [];
        CACHE_POOL.forEach(([k, n, ch]) => { if (random() < ch) out.push([k, n]); });
        if (!out.length) out.push(['silver_coin', 1]);
        const money = Math.round(CACHE.MONEY[0] + random() * (CACHE.MONEY[1] - CACHE.MONEY[0]));
        return { items: out, money };
    }
    const RARE_KEYS = [].concat(WEAPONS[3], WEAPONS[4], ['stahlhelm', 'ssh40', 'old_army_boots', 'old_greatcoat', 'bayonet', 'old_ordnance', 'pu_scope', 'field_bayonet', 'flash_hider', 'saddle_drum']);
    const api = { T, KIND, roll, WEAPONS, RARE_KEYS, CACHE, rollCache };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') window.SurvivalTrenches = api;
})();
