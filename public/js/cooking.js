// v0.2: TŰZ ÉS TŰZHELY (kliens és szerver közös szabályai)
// - Tábortűz: ha a menedéken kívül tüzet gyújtasz, 15 percig ég. Ezalatt a közelében (60 m) gyufa nélkül főzhetsz tovább.
// - Menedék tűzhelye: egyszer kell begyújtani tűzifával (vagy más fával), utána órákig ég. A tűzre több ételt is
//   feltehetsz egyszerre, mindegyiknek saját ideje van; közben elmehetsz, és később kiveheted, ami elkészült.
(function (root) {
    const CAMPFIRE = { MIN: 15, RANGE_M: 60 };
    // tüzelő a tűzhelyhez: [tárgy, darab, hány percig ég]
    const FUEL = [['firewood', 1, 120], ['charcoal', 1, 150], ['wooden_pallet', 1, 90], ['wall_planks', 1, 90], ['plywood_panel', 1, 60], ['stick', 3, 45], ['old_newspaper', 4, 20]];
    const FIRE_MAX_MIN = 6 * 60; // legfeljebb ennyi időre lehet előre megrakni
    const QUEUE_MAX = 4;
    // a tűzhelynek saját edénye van: ezek nem kellenek hozzá, és a tűzrakás sem (ég a tűz)
    const HEARTH_TOOLS = ['cast_iron_pot', 'tripod', 'baking_tray', 'empty_can'];
    const HEARTH_FREE_MATS = ['campfire_kit'];
    // főzési idő percben: a recept saját ideje, vagy az összetevők száma szerint 3–12 perc (a forralás 3 perc)
    function cookMinutes(recipe) {
        if (!recipe) return 5;
        if (Number(recipe.cookMin) > 0) return Number(recipe.cookMin);
        const parts = Object.values(recipe.req || {}).reduce((a, n) => a + (Number(n) || 0), 0);
        if (recipe.brew || (!parts && recipe.water)) return 3;
        return Math.max(3, Math.min(12, 2 + parts + (recipe.servings ? 2 : 0)));
    }
    function fireLeft(cook, now) { return cook && Number(cook.fireUntil) > now ? Number(cook.fireUntil) - now : 0; }
    function readyItems(cook, now) { return ((cook && cook.q) || []).filter(e => Number(e.ready) <= now); }
    const api = { CAMPFIRE, FUEL, FIRE_MAX_MIN, QUEUE_MAX, HEARTH_TOOLS, HEARTH_FREE_MATS, cookMinutes, fireLeft, readyItems };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.SurvivalCooking = api;
})(typeof window !== 'undefined' ? window : this);
