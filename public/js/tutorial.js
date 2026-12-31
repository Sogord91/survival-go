// tutorial.js
// ELSŐ LÉPÉSEK (v0.1.11): az új túlélők bevezető küldetéssora. Közös a kliensnek és a szervernek.
// A szerver pipálja ki a lépéseket a valódi műveleteknél (átkutatás, evés, felszerelés...), és adja a jutalmat.
(function (root) {
    const WALK_METERS = 100;
    const STEPS = [
        // v0.1.133: előbb otthonról is megy (kutatás, használat, felszerelés, barkács), a séta utána jön, nagyobb jutalommal
        { key: 'loot', title: 'Kutass át egy épületet', hint: 'Koppints egy közeli épületre a térképen. Kezdőként (a 3. szintig) 80 méterről is átkutathatod, így otthonról is elérsz néhány házat. Ha végzett a keresés, tedd el, amit találtál.', xp: 20 },
        { key: 'use', title: 'Egyél, igyál vagy kötözz', hint: 'Készlet → koppints egy ételre, italra vagy kötszerre → Használ. Figyeld lent az étel és a víz csíkot!', xp: 20 },
        { key: 'pin', title: 'Tűzz ki valamit a gyorssávra', hint: 'Készlet → koppints egy ételre vagy kötszerre → Gyorssávra. Így a térképről egy koppintással használhatod.', xp: 20 },
        { key: 'equip', title: 'Vegyél fel egy felszerelést', hint: 'Készlet → koppints egy fegyverre, ruhára vagy táskára → Felvesz. A kés már nálad van!', xp: 20 },
        { key: 'craft', title: 'Barkácsolj valamit', hint: 'Barkács → válassz egy receptet, amihez minden megvan (zöld). Jó kezdés a rongykötés.', xp: 30 },
        { key: 'walk', title: 'Sétálj 100 métert a valóságban', hint: 'Nincs joystick: a karaktered csak akkor mozog, ha TE magad sétálsz a telefonnal a kezedben. Indulj el az utcán, és figyeld, ahogy a jelölőd veled halad a térképen. Jutalom: egy Túlélő Láda és 5 000 Ft!', xp: 40, reward: { items: [['crate_survival', 1]], money: 50 } },
        { key: 'combat', title: 'Élj túl egy harcot', hint: 'Az épületekben néha ellenség vár. Harcolj, vagy menekülj el: mindkettő számít.', xp: 40 }
    ];
    // A végén ez jár (a "Jutalom átvétele" gombbal, ha elfér a hátizsákban)
    const FINAL_REWARD = [
        { key: 'water_bottle', count: 2 },
        { key: 'canned_food', count: 2 },
        { key: 'bandage', count: 2 },
        { key: 'matchbox', count: 1 },
        { key: 'walkie_talkie', count: 1 } // v0.2: az adó-vevő – ezen szól a rádiós (A RÁDIÓ küldetéssor)
    ];
    const FINAL_XP = 50;

    function doneCount(tutorial) {
        const done = (tutorial && tutorial.done) || {};
        return STEPS.filter(s => done[s.key]).length;
    }
    function allDone(tutorial) { return doneCount(tutorial) === STEPS.length; }

    const api = { STEPS, WALK_METERS, FINAL_REWARD, FINAL_XP, doneCount, allDone };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') window.SurvivalTutorial = api;
})(this);
