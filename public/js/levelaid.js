// levelaid.js – SZINTJUTALOM / VÁROSHÁZI SEGÉLY (v0.1.147). Közös a kliensnek és a szervernek.
// Minden 5. szintnél (5, 10, 15, 20...) segélycsomag jár, amit a városházán (polgármesteri hivatalban) kell átvenni.
// Aki már magasabb szinten van, utólag mindet megkapja (egyesével veszi át, hogy elférjen).
// A 15. szinten Menedékalapító Csomag jár; akinek már van menedéke, az helyette két ládát kap.
// A későbbi szinteken nincs fix menedékfejlesztő anyag: ládák (véletlen tartalommal) és pénz.
// A jogosultság fiókra szól: halál és újrakezdés után nem jár újra (aidClaimed megmarad).
(function (root) {
    const STEP = 5;
    const TOWNHALL = 'Városháza / Polgármesteri Hivatal';
    const ROTATION = [['crate_survival', 'crate_tools'], ['crate_weapon', 'crate_gear'], ['crate_tools', 'crate_survival'], ['crate_gear', 'crate_weapon']];

    // Egy mérföldkő csomagja: { level, title, items: [[kulcs, db]], money, note }
    function packFor(level, hasShelter) {
        const L = Math.floor(Number(level) || 0);
        if (L < STEP || L % STEP) return null;
        if (L === 5) return { level: L, title: 'Kezdő segélycsomag', money: 30,
            items: [['canned_food', 3], ['water_bottle', 3], ['bandage', 3], ['painkillers', 2], ['matchbox', 1]],
            note: 'Az 5. szinttől más túlélők is megtámadhatnak. Vigyázz magadra!' };
        if (L === 10) return { level: L, title: 'Bővített segélycsomag', money: 50,
            items: [['medkit', 1], ['mre_ration', 2], ['flashlight', 1], ['energy_bar', 2], ['crate_survival', 1]] };
        if (L === 15) return hasShelter
            ? { level: L, title: 'Letelepedési segély', money: 80, items: [['crate_survival', 1], ['crate_tools', 1]], note: 'Már van menedéked, ezért alapító csomag helyett két ládát kapsz.' }
            : { level: L, title: 'Letelepedési segély', money: 80, items: [['shelter_kit', 1]], note: 'Ezzel elfoglalhatsz egy épületet: ez lesz a menedéked.' };
        const k = Math.floor((L - 20) / STEP), pair = ROTATION[k % ROTATION.length];
        const extra = Math.floor((L - 20) / 15); // 35., 50., 65. szinttől még egy-egy láda
        const items = [[pair[0], 1], [pair[1], 1]];
        for (let i = 0; i < extra; i++) items.push([ROTATION[(k + i + 1) % ROTATION.length][0], 1]);
        return { level: L, title: `${L}. szintes segélyláda`, money: 50 + L * 4, items };
    }
    // a még át nem vett mérföldkövek (szintek) listája
    function pending(level, claimed) {
        const out = [], top = Math.floor(Number(level) || 0), from = Math.floor(Number(claimed) || 0);
        for (let L = STEP; L <= top; L += STEP) if (L > from) out.push(L);
        return out;
    }
    const isTownhall = (type) => type === TOWNHALL;

    const api = { STEP, TOWNHALL, packFor, pending, isTownhall };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') window.SurvivalLevelAid = api;
})(this);
