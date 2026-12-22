// mining.js – BÁNYÁSZAT (v0.1.235). Közös a kliensnek és a szervernek.
// A Hullám felszakította a földet: kőzetkibúvások és érctelérek bukkantak elő. 30. szinttől, csak neked látszanak.
// Csákánnyal 25 m-en belülről bányászhatod. Minél erősebb a csákány (1–5), annál gyorsabb, annál több és ritkább az érc;
// a csákány fejlesztése (+1..+5) szintenként +10% ércet és +10% esélyt ad a ritkábbakra.
(function () {
    const T = {
        MIN_LEVEL: 30,
        PER_PLAYER: 3, NEAR_METERS: 500, MIN_SPAWN_METERS: 60, RANGE: 25,
        RESPAWN_MIN: 25, LIFETIME_MIN: 240,
        VEIN_CHANCE: 0.35,            // ennyi eséllyel érctelér (a többi kőzetkibúvás)
        SECONDS: [0, 12, 10, 8, 7, 5], // bányászás ideje csákányerő szerint
        XP: 8
    };
    const KINDS = {
        rock: { name: 'Kőzetkibúvás', img: '/images/items/new/mine_rock.webp' },
        vein: { name: 'Érctelér', img: '/images/items/new/mine_vein.webp' }
    };
    // [tárgy, min. csákányerő, esély, [min, max] darab]
    const DROPS = {
        rock: [['stone', 1, 1, [2, 4]], ['raw_iron_ore', 1, 0.6, [1, 2]], ['coal', 2, 0.55, [1, 2]], ['quartz', 3, 0.2, [1, 1]]],
        vein: [['raw_iron_ore', 1, 1, [1, 3]], ['coal', 1, 0.4, [1, 2]], ['raw_copper_ore', 2, 0.75, [1, 2]], ['lead_ore', 3, 0.6, [1, 2]], ['quartz', 3, 0.4, [1, 1]],
               ['uncut_gem', 4, 0.06, [1, 1]], ['diamond_gem', 4, 0.01, [1, 1]]]
    };
    const RARE = ['quartz', 'uncut_gem', 'diamond_gem', 'wave_stone'];
    // a csákány: { power 1–5, plus 0–5 }; random: () => [0,1)
    function roll(kind, power, plus, random, luck) { // luck: Geológia Magazin
        const out = [], mult = (1 + 0.1 * (plus || 0)) * (1 + (Number(luck) || 0));
        (DROPS[kind] || []).forEach(([k, minP, ch, [a, b]]) => {
            if (power < minP) return;
            let c = ch * (RARE.includes(k) ? mult : 1);
            if (random() >= Math.min(0.95, c)) return;
            let n = a + Math.floor(random() * (b - a + 1));
            if (!RARE.includes(k)) n = Math.max(1, Math.round(n * mult + (power - 1) * 0.25 * random()));
            out.push([k, n]);
        });
        // Hullámkő: bármelyik csákányból, nagyon ritkán; a jobb csákány és a +4/+5 fejlesztés növeli, az érctelér is
        if (random() < waveChance(kind, power, plus) * (1 + (Number(luck) || 0))) out.push(['wave_stone', 1]);
        return out;
    }
    const WAVE = [0, 0.001, 0.0025, 0.005, 0.01, 0.02]; // csákányerő szerint, bányászásonként (T1: 0,1% … T5: 2%)
    function waveChance(kind, power, plus) { return (WAVE[power] || 0) * ((plus || 0) >= 5 ? 2 : (plus || 0) >= 4 ? 1.5 : 1) * (kind === 'vein' ? 1.5 : 1); }
    const api = { T, KINDS, DROPS, roll, waveChance };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') window.SurvivalMining = api;
})();
