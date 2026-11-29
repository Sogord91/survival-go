// money.js
// PÉNZ (v0.1.53): a játék pénze a forint. Belül egy egység = 100 Ft (a régi 1 $), így minden ár és jutalom
// változatlan maradt, csak a kijelzés lett forint. A bankjegyek képei: /images/money/<címlet>.webp
(function (root, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') { window.SurvivalMoney = api; window.ftx = api.ftx; }
})(this, function () {
    const FT = 100;                                   // 1 egység = 100 Ft
    const NOTES = [20000, 10000, 5000, 2000, 1000, 500]; // bankjegyek (Ft)
    const COINS = [200, 100];                             // érmék (Ft); v0.1.55: az 5–50 Ft-os kis érmék kikerültek
    const ALL = NOTES.concat(COINS);
    const toFt = (units) => Math.round((Number(units) || 0) * FT);
    const toUnits = (ft) => Math.floor((Number(ft) || 0) / FT);
    // 32000 -> "32 000 Ft" (ezres tagolás szóközzel)
    const fmt = (ft) => String(Math.round(ft)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    const ftx = (units) => `${fmt(toFt(units))} Ft`;
    // a legnagyobb címlet, ami még belefér az összegbe (a képekhez): /images/money/<címlet>.webp
    const noteFor = (units) => { const f = toFt(units); return ALL.find(n => f >= n) || 100; };
    const img = (v) => `/images/money/${v}.webp`;
    // az összeg felbontása címletekre (a pénztárca képeihez): [[címlet, darab], ...]
    const breakdown = (units) => { let f = toFt(units); const out = []; ALL.forEach(n => { const c = Math.floor(f / n); if (c) { out.push([n, c]); f -= c * n; } }); return out; };
    return { FT, NOTES, COINS, toFt, toUnits, fmt, ftx, noteFor, img, breakdown };
});
