// herbs.js – GYŰJTÉS (v0.1.93, Zóna-szerek 1. lépés). Közös a kliensnek és a szervernek.
// A játékos körül (parkok, rétek, tanyák, házak kertjei) növényfoltok jelennek meg a térképen, csak neki.
// Koppintás 30 m-en belülről: 1–4 friss növény. Egy folt egyszer szedhető, utána egy idő múlva másutt nő új.
(function (root) {
    const HERBS = {
        chamomile:    { name: 'Kamilla',  weight: 40, count: [2, 4] },
        nettle:       { name: 'Csalán',   weight: 30, count: [2, 3] },
        mint:         { name: 'Menta',    weight: 22, count: [1, 3] },
        silent_grass: { name: 'Csendfű',  weight: 10, count: [1, 2], nightWeight: 2 } // éjjel gyakoribb (halványan világít)
    };
    const PER_PLAYER = 3;        // egyszerre ennyi folt lehet a közeledben
    const NEAR_METERS = 450;     // ennyin belül látod őket
    const MIN_SPAWN_METERS = 40;
    const RANGE = 30;            // ennyire kell odamenni
    const RESPAWN_MIN = 15;      // ennyi percenként nő egy új folt (ha kevesebb van a megengedettnél)
    const LIFETIME_MIN = 180;    // ennyi idő után elhervad
    const SHEARS_BONUS = 1;      // metszőollóval +1 növény
    function pickHerb(random, night) {
        const list = Object.entries(HERBS).map(([k, h]) => [k, h.weight * (night && h.nightWeight ? h.nightWeight : 1)]);
        let r = random() * list.reduce((s, x) => s + x[1], 0);
        for (const [k, w] of list) { r -= w; if (r <= 0) return k; }
        return list[0][0];
    }
    const api = { HERBS, PER_PLAYER, NEAR_METERS, MIN_SPAWN_METERS, RANGE, RESPAWN_MIN, LIFETIME_MIN, SHEARS_BONUS, pickHerb };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') window.SurvivalHerbs = api;
})(this);
