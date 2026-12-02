// herbquest.js – AZ ELSŐ GYŰJTÉS (v0.1.93): egyszeri bevezető küldetéssor a növényekhez és a szerekhez.
// Ugyanúgy működik, mint a Saját menedék: a szerver figyeli a lépéseket, a jutalmat kézzel kell átvenni (ha elfér).
(function (root) {
    const MIN_LEVEL = 2;
    const STEPS = [
        { key: 'gather', target: 5, title: 'Szedj 5 növényt a térképen', hint: 'Parkokban, réteken, tanyák és házak kertjei közelében virágos foltok jelennek meg a térképen. Koppints rájuk 30 méteren belülről.', xp: 30, items: [{ key: 'drying_net', count: 1 }] },
        { key: 'dry', target: 1, title: 'Száríts meg egy csokor növényt', hint: 'Barkács → Füvek és szerek → Szárítás. A szárítóháló kell hozzá (most megkaptad). A menedék szárítóján jobb az arány.', xp: 30 },
        { key: 'brew', target: 1, title: 'Főzz egy teát vagy főzetet', hint: 'Barkács → Füvek és szerek. Víz, tűz és egy bögre vagy bogrács kell hozzá.', xp: 40 },
        { key: 'use', target: 1, title: 'Idd meg', hint: 'Készlet → koppints a teára → Használ. A hatását az óra alatt látod.', xp: 40, items: [{ key: 'pruning_shears', count: 1 }] }
    ];
    const STAT = { gather: 'herbsGathered', dry: 'herbsDried', brew: 'herbBrews', use: 'herbUses' };
    function stepIndex(sq) { return sq && Number.isFinite(Number(sq.step)) ? Math.max(0, Math.min(STEPS.length, Math.floor(Number(sq.step)))) : 0; }
    function active(sq) { return !!(sq && sq.start && !sq.skip && stepIndex(sq) < STEPS.length); }
    function finished(sq) { return !!(sq && sq.start && !sq.skip && stepIndex(sq) >= STEPS.length); }
    const api = { MIN_LEVEL, STEPS, STAT, stepIndex, active, finished, TITLE: 'AZ ELSŐ GYŰJTÉS' };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') window.SurvivalHerbQuest = api;
})(this);
