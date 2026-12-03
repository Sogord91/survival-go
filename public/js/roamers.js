// roamers.js – KÓBORLÓ ELLENSÉGEK A TÉRKÉPEN (v0.1.103). Közös a kliensnek és a szervernek.
// Csak a te térképeden jelennek meg (mint az állatok). Odasétálsz és megtámadod, vagy kikerülöd.
// A vérszomjas (piros keretes) kóborló rád támad, ha túl közel mész hozzá.
(function () {
    const R = {
        PER_PLAYER_DAY: 2,       // nappal ennyi kóborló lehet a közeledben
        PER_PLAYER_NIGHT: 3,     // éjjel ennyi
        NEAR_METERS: 500,        // ennyin belül látod őket
        MIN_SPAWN_METERS: 140,   // ennél közelebb nem bukkannak fel
        LIFETIME_MIN: 30,        // ennyi perc után továbbállnak
        RESPAWN_MIN: 6,          // legyőzött / elmenekült kóborló helyett legkorábban ennyi perc múlva jön új
        RANGE_MELEE: 30,         // közelharci fegyverrel ennyire kell odamenni
        RANGE_RANGED: 75,        // lőfegyverrel, íjjal innen is
        AGGRO_METERS: 30,        // a vérszomjas kóborló ennyin belül rád támad
        AGGRO_DAY: 0.3,          // nappal ennyi eséllyel vérszomjas
        AGGRO_NIGHT: 0.6,        // éjjel ennyi
        AGGRO_MIN_LEVEL: 3,      // a kezdőkre nem támadnak rá
        AGGRO_COOLDOWN_MIN: 5,   // két rajtaütés között legalább ennyi perc
        XP_BONUS: 0.25,          // a kóborló legyőzése +25% XP
        DROP_CHANCE: 0.7,        // ennyi eséllyel van nála valami
        GROUPS_DAY: ['household', 'auto', 'scrap', 'smallgoods'], // ilyen helyek ellenségei kóborolnak az utcán
        GROUPS_NIGHT: ['household', 'auto', 'scrap', 'smallgoods', 'cemetery']
    };
    const api = { R };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') window.SurvivalRoamers = api;
})();
