// garden.js – KERT A MENEDÉKBEN (v0.1.94, Zóna-szerek 2. lépés). Közös a kliensnek és a szervernek.
// Az ágyások a menedékben vannak (shelter.beds). Ültetés: mag + ásó, a menedéknél. A növény valós időben érik.
// Öntözés nélkül a növekedés félidőben megáll, amíg meg nem öntözöd. Trágyával +1 termés. Az üvegház ágyásaiban
// 25%-kal gyorsabban érik, és csak ott terem a ködvirág és a hullámliliom. Ha 2 napig nem takarítod be, elszárad.
(function (root) {
    const H = 3600000;
    // seed: a mag tárgy; item: a termés; hours: érési idő; count: termés [min, max]; seedChance: eséllyel mag is jár; gh: csak üvegházban
    const CROPS = {
        chamomile:     { seed: 'seed_chamomile',     item: 'chamomile',     name: 'Kamilla',      hours: 4,  count: [3, 5], seedChance: 0.5 },
        nettle:        { seed: 'seed_nettle',        item: 'nettle',        name: 'Csalán',       hours: 4,  count: [3, 5], seedChance: 0.5 },
        mint:          { seed: 'seed_mint',          item: 'mint',          name: 'Menta',        hours: 5,  count: [3, 4], seedChance: 0.5 },
        silent_grass:  { seed: 'seed_silent',        item: 'silent_grass',  name: 'Csendfű',      hours: 6,  count: [2, 4], seedChance: 0.4 },
        onion:         { seed: 'seed_onion',         item: 'onion',         name: 'Hagyma',       hours: 6,  count: [3, 5], seedChance: 0.4 },
        potato:        { seed: 'seed_potato',        item: 'potato',        name: 'Krumpli',      hours: 8,  count: [4, 7], seedChance: 0.4 },
        rust_moss:     { seed: 'seed_rust_moss',     item: 'rust_moss',     name: 'Rozsdamoha',   hours: 8,  count: [2, 4], seedChance: 0.35 },
        bell_pepper:   { seed: 'seed_pepper',        item: 'bell_pepper',   name: 'Paprika',      hours: 10, count: [3, 5], seedChance: 0.4 },
        tomato:        { seed: 'seed_tomato',        item: 'tomato',        name: 'Paradicsom',   hours: 10, count: [3, 5], seedChance: 0.4 },
        blood_poppy:   { seed: 'seed_poppy',         item: 'blood_poppy',   name: 'Vérpipacs',    hours: 10, count: [2, 4], seedChance: 0.35 },
        wave_mushroom: { seed: 'seed_wave_mushroom', item: 'wave_mushroom', name: 'Hullámgomba',  hours: 12, count: [2, 3], seedChance: 0.3 },
        bitter_root:   { seed: 'seed_bitter_root',   item: 'bitter_root',   name: 'Keserűgyökér', hours: 16, count: [1, 3], seedChance: 0.3 },
        mist_flower:   { seed: 'seed_mist_flower',   item: 'mist_flower',   name: 'Ködvirág',     hours: 24, count: [1, 2], seedChance: 0.25, gh: true },
        wave_lily:     { seed: 'seed_wave_lily',     item: 'wave_lily',     name: 'Hullámliliom', hours: 48, count: [1, 1], seedChance: 0.15, gh: true }
    };
    const BY_SEED = Object.fromEntries(Object.entries(CROPS).map(([k, c]) => [c.seed, k]));
    const BEDS = [0, 2, 4, 6];          // a veteményes szintjei szerint
    const GH_BEDS = 2, GH_SPEED = 0.75; // az üvegház ágyásai és gyorsítása
    const WITHER_MS = 48 * H;           // ennyi idő után elszárad a beérett termés
    const PLANT_TOOLS = ['shovel', 'folding_shovel'];
    const HARVEST_TOOLS = ['pruning_shears', 'shovel', 'folding_shovel'];
    const WATER_TOOL = 'watering_can';

    function bedCount(shelter) {
        const lv = (shelter && shelter.levels) || {};
        return BEDS[Math.min(BEDS.length - 1, lv.garden || 0)] + ((lv.greenhouse || 0) >= 1 ? GH_BEDS : 0);
    }
    function isGreenhouseBed(shelter, i) { return i >= BEDS[Math.min(BEDS.length - 1, ((shelter && shelter.levels) || {}).garden || 0)]; }
    // speed: az ültetéskor rögzített szorzó (Füvesember: Zöld kéz, v0.1.96)
    function growMs(shelter, i, crop, speed) { return Math.round(CROPS[crop].hours * H * (isGreenhouseBed(shelter, i) ? GH_SPEED : 1) * (speed > 0 ? speed : 1)); }
    // Az ágyás állapota: { state: 'empty' | 'growing' | 'thirsty' | 'ready' | 'withered', progress 0..1, readyAt }
    function bedState(shelter, i, now) {
        const b = shelter && shelter.beds && shelter.beds[i];
        if (!b || !b.crop || !CROPS[b.crop]) return { state: 'empty', progress: 0 };
        const T = growMs(shelter, i, b.crop, b.speed), half = b.plantedAt + T / 2;
        if (!b.wateredAt && now >= half) return { state: 'thirsty', progress: 0.5 };
        const pause = b.wateredAt ? Math.max(0, b.wateredAt - half) : 0;
        const readyAt = b.plantedAt + T + pause;
        if (now >= readyAt + WITHER_MS) return { state: 'withered', progress: 1, readyAt };
        if (now >= readyAt) return { state: 'ready', progress: 1, readyAt };
        return { state: 'growing', progress: Math.max(0, Math.min(1, (now - b.plantedAt - pause) / T)), readyAt, watered: !!b.wateredAt };
    }
    const api = { CROPS, BY_SEED, BEDS, GH_BEDS, GH_SPEED, WITHER_MS, PLANT_TOOLS, HARVEST_TOOLS, WATER_TOOL, bedCount, isGreenhouseBed, growMs, bedState };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') window.SurvivalGarden = api;
})(this);
