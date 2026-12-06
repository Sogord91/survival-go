// tz.js – GYORS magyar idő szerinti nap- és órakulcs (v0.1.126)
// A toLocaleDateString(..., { timeZone }) minden hívásnál új időzóna-formázót épít, ami nagyon lassú: az admin
// áttekintő több tízezer eseményen futtatta, és ettől a szerver másodpercekre megakadt. Itt egyszer készül a formázó,
// és óránként gyorsítótárazzuk az eredményt (Budapest eltolódása mindig egész óra, így egy órán belül azonos a nap és az óra).
const TZ = 'Europe/Budapest';
const DTF_DAY = new Intl.DateTimeFormat('sv-SE', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const DTF_HOUR = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hour12: false });
const HOUR = 3600000, dayCache = new Map(), hourCache = new Map();
function dayKey(ms) {
    ms = Number(ms);
    if (!Number.isFinite(ms)) return 'Invalid Date';
    const b = Math.floor(ms / HOUR);
    let v = dayCache.get(b);
    if (v === undefined) { v = DTF_DAY.format(new Date(b * HOUR)); if (dayCache.size > 50000) dayCache.clear(); dayCache.set(b, v); }
    return v;
}
function hourOf(ms) {
    ms = Number(ms);
    if (!Number.isFinite(ms)) return NaN;
    const b = Math.floor(ms / HOUR);
    let v = hourCache.get(b);
    if (v === undefined) { v = Number(DTF_HOUR.format(new Date(b * HOUR))) % 24; if (hourCache.size > 50000) hourCache.clear(); hourCache.set(b, v); }
    return v;
}
module.exports = { dayKey, hourOf, TZ };
