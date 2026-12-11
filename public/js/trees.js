// trees.js – FAVÁGÁS (v0.1.153). Közös a kliensnek és a szervernek.
// A játékos körül (erdők, parkok, fás területek mellett több) kidőlt fák jelennek meg a térképen, csak neki.
// Fejszével (vagy láncfűrésszel) 25 m-en belülről feldarabolhatod: rönk, faág, néha gyanta vagy tölgyrönk.
(function () {
    const T = {
        PER_PLAYER: 3,          // egyszerre ennyi kidőlt fa lehet a közeledben
        NEAR_METERS: 500,       // ennyin belül látod őket
        MIN_SPAWN_METERS: 50,
        RANGE: 25,              // ennyire kell odamenni
        RESPAWN_MIN: 20,        // ennyi percenként dől ki egy új (ha kevesebb van)
        LIFETIME_MIN: 240,      // ennyi idő után elkorhad / elviszik
        CHOP_SECONDS: 8,        // ennyi ideig tart a vágás
        MIN_LEVEL: 2,
        TOOLS: ['chainsaw', 'axe', 'forged_axe', 'stone_axe'], // a láncfűrész az első (ha nálad van, azt használod)
        LOGS: [1, 2],           // ennyi rönk egy fából (láncfűrésszel +1)
        STICKS: [2, 4],
        RESIN_CHANCE: 0.35,
        OAK_CHANCE: 0.12,       // ennyi eséllyel az egyik rönk helyett tölgyrönk
        XP: 6
    };
    function pickN(random, [a, b]) { return a + Math.floor(random() * (b - a + 1)); }
    const api = { T, pickN };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') window.SurvivalTrees = api;
})();
