// drive.js – KARÁCSONYI SEGÉLYGYŰJTÉS (v0.1.151). Közös a kliensnek és a szervernek.
// A városházán a játékosok felajánlhatják a fölösleget (étel, víz, kötszer, rongy, lőszer...). Ezek eltűnnek a játékból.
// Országos közös cél: ha összegyűlik, minden adományozó (legalább MIN_PTS ponttal) átvehet egy Téli Ládát a városházán.
(function (root) {
    const FROM = '2026-12-12', UNTIL = '2027-01-06';
    const GOAL = 6000;          // ennyi pont kell országosan
    const MIN_PTS = 20;         // ennyi saját pont kell a jutalomhoz
    const REWARD = 'crate_winter';
    // kulcs: [hány darab ér 1 pontot]
    const ACCEPT = {
        canned_food: 1, water_bottle: 1, mineral_water: 1, hot_cocoa: 1, soup_packets: 1, honey_water: 1,
        bandage: 1, rag_bandage: 1, band_aid: 2, rag: 2, cotton_cord: 2, candle: 2, aa_batteries: 2, nails: 5,
        wallet_cloth: 2, knife: 1, spoiled_food: 5, empty_casing: 10,
        ammo_9mm: 5, ammo_762: 4, ammo_buckshot: 3
    };
    const TZ = 'Europe/Budapest';
    const day = (ms) => new Intl.DateTimeFormat('sv-SE', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
    const active = (ms) => { const d = day(ms); return d >= FROM && d <= UNTIL; };
    const points = (key, count) => { const per = ACCEPT[key]; return per ? Math.floor(Math.max(0, count) / per) : 0; };
    const api = { FROM, UNTIL, GOAL, MIN_PTS, REWARD, ACCEPT, active, points };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') window.SurvivalDrive = api;
})(this);
