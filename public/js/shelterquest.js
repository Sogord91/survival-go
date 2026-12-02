// shelterquest.js
// SAJÁT MENEDÉK (v0.1.91): egyszeri küldetéssor az 5. szinttől, ami végigvezet az első menedék megszerzésén.
// Nem ad ingyen menedéket: csak egy kalapácsot ad, a deszkát, a szöget és a tolózárat magadnak kell megszerezned.
// Közös a kliensnek és a szervernek. A szerver figyeli, mi teljesült; a jutalmat a játékos kézzel veszi át, ha elfér.
(function (root) {
    const MIN_LEVEL = 5;
    const LOOT_TARGET = 5;
    const MATS = { wall_planks: 2, nails: 6, sliding_bolt: 1 }; // a Menedékalapító Csomag hozzávalói
    const STEPS = [
        { key: 'loot', title: `Kutass át ${LOOT_TARGET} épületet`, hint: 'Bármilyen épület számít. A végén kapsz egy kalapácsot, ez kell a barkácsoláshoz.', xp: 30, items: [{ key: 'claw_hammer', count: 1 }] },
        { key: 'mats', title: 'Szerezz 2 deszkacsomagot, 6 szöget és egy tolózárat', hint: 'Barkácsboltban, raktárban és garázsban a legjobb az esély. Tolózár ritkán romos házban is akad.', xp: 40 },
        { key: 'kit', title: 'Barkácsold el a Menedékalapító Csomagot', hint: 'Barkács → Menedék → Menedékalapító Csomag. A kalapács kell hozzá.', xp: 30 },
        { key: 'claim', title: 'Foglalj el egy épületet', hint: 'A térképen NYOMD HOSSZAN azt az épületet, amit a menedékednek szánsz (például a saját házadat), és válaszd az elfoglalást.', xp: 60 },
        { key: 'bed', title: 'Építs fekhelyet a menedékben', hint: 'Nyisd meg a menedéket (hosszú nyomás rajta), és koppints a fekhelyre. Mellette gyorsabban pihensz.', xp: 80 }
    ];

    function stepIndex(sq) { return sq && Number.isFinite(Number(sq.step)) ? Math.max(0, Math.min(STEPS.length, Math.floor(Number(sq.step)))) : 0; }
    function active(sq) { return !!(sq && sq.start && !sq.skip && stepIndex(sq) < STEPS.length); }
    function finished(sq) { return !!(sq && sq.start && !sq.skip && stepIndex(sq) >= STEPS.length); }

    const api = { MIN_LEVEL, LOOT_TARGET, MATS, STEPS, stepIndex, active, finished };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') window.SurvivalShelterQuest = api;
})(this);
