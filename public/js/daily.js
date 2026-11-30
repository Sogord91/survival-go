// daily.js
// NAPI BÓNUSZ (v0.1.11): 7 napos sor. Minden nap egyszer vehető át (magyar idő szerint éjfélkor indul az új nap).
// Ha egy nap kimarad, a sor elölről kezdődik; a 7. nap után újra az 1. jön. Közös a kliensnek és a szervernek.
(function (root) {
    // v0.1.74: a jutalmak HÉTRŐL HÉTRE VÁLTOZNAK (hétfőtől vasárnapig ugyanaz a sor mindenkinek): négy téma váltja egymást,
    // a Fagyos Csend alatt (dec. 1. – jan. 6.) téli sor. A 7. nap mindig a legnagyobb.
    const I = (key, count) => ({ key, count: count || 1 });
    const SETS = {
        tulelo: { name: 'Túlélő hét', days: [
            { items: [I('water_bottle')], xp: 20 }, { items: [I('canned_food', 2)], xp: 20 }, { items: [I('bandage', 2)], xp: 30 },
            { items: [I('matchbox'), I('rag', 3)], xp: 30 }, { items: [I('mineral_water', 2), I('energy_bar', 2)], xp: 40 },
            { items: [I('compression_bandage'), I('aa_batteries', 2)], xp: 40 }, { items: [I('duct_tape'), I('canned_food', 3)], xp: 100, money: 150 }] },
        konyha: { name: 'Konyha hét', days: [
            { items: [I('mineral_water', 2)], xp: 20 }, { items: [I('instant_noodles', 2)], xp: 20 }, { items: [I('coffee', 2)], xp: 30 },
            { items: [I('tuna_can', 2), I('salt')], xp: 30 }, { items: [I('canned_peaches', 2), I('iso_drink')], xp: 40 },
            { items: [I('mre_ration'), I('vitamin_pills')], xp: 40 }, { items: [I('crate_survival')], xp: 100, money: 150 }] },
        muhely: { name: 'Műhely hét', days: [
            { items: [I('nails', 10)], xp: 20 }, { items: [I('rusty_bolts', 6)], xp: 20 }, { items: [I('duct_tape')], xp: 30 },
            { items: [I('machine_oil'), I('cotton_cord', 3)], xp: 30 }, { items: [I('copper_wire', 2), I('glue')], xp: 40 },
            { items: [I('metal_scrap', 6), I('wire', 2)], xp: 40 }, { items: [I('crate_tools')], xp: 100, money: 150 }] },
        vadasz: { name: 'Vadász hét', days: [
            { items: [I('worms', 6)], xp: 20 }, { items: [I('arrow', 4)], xp: 20 }, { items: [I('salt', 2)], xp: 30 },
            { items: [I('fishing_line'), I('fish_hook', 3)], xp: 30 }, { items: [I('rabbit_snare')], xp: 40 },
            { items: [I('whetstone'), I('pemmican')], xp: 40 }, { items: [I('ammo_buckshot', 10), I('hunting_knife')], xp: 100, money: 150 }] },
        teli: { name: 'Fagyos Csend hét', days: [
            { items: [I('hot_cocoa')], xp: 25 }, { items: [I('candle', 2)], xp: 25 }, { items: [I('pogacsa', 3)], xp: 35 },
            { items: [I('mint_tea', 2), I('honey_water')], xp: 35 }, { items: [I('knit_mittens')], xp: 45 },
            { items: [I('soup_packets', 3), I('orn_capstar')], xp: 45 }, { items: [I('crate_winter')], xp: 120, money: 150 }] },
        teli2: { name: 'Fagyos Csend hét', days: [
            { items: [I('honey_water')], xp: 25 }, { items: [I('muffin', 2)], xp: 25 }, { items: [I('kolbasz', 2)], xp: 35 },
            { items: [I('hot_cocoa', 2), I('candle')], xp: 35 }, { items: [I('knit_wool_hat')], xp: 45 },
            { items: [I('teli_szalami'), I('orn_canball')], xp: 45 }, { items: [I('crate_gear')], xp: 120, money: 150 }] }
    };
    const ROTATION = ['tulelo', 'konyha', 'muhely', 'vadasz'];
    const WINTER = ['2026-12-01', '2027-01-06'];
    // hányadik hét (hétfőtől) – a magyar naptár szerint
    function weekIndex(ms) {
        const k = dayKey(ms); const [y, m, d] = k.split('-').map(Number);
        const t = Date.UTC(y, m - 1, d), dow = (new Date(t).getUTCDay() + 6) % 7; // hétfő = 0
        return Math.floor((t - dow * 86400000) / (7 * 86400000));
    }
    function setKey(ms) { const k = dayKey(ms); if (k >= WINTER[0] && k <= WINTER[1]) return weekIndex(ms) % 2 ? 'teli2' : 'teli'; return ROTATION[((weekIndex(ms) % ROTATION.length) + ROTATION.length) % ROTATION.length]; }
    function rewardsFor(ms) { const set = SETS[setKey(ms)]; return set.days.map((r, i) => ({ day: i + 1, ...r })); }
    function setName(ms) { return SETS[setKey(ms)].name; }
    const TIME_ZONE = 'Europe/Budapest';

    // 'ÉÉÉÉ-HH-NN' a magyar naptár szerint
    function dayKey(ms) {
        return new Intl.DateTimeFormat('sv-SE', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
    }
    function prevDayKey(key) {
        const [y, m, d] = key.split('-').map(Number);
        const t = new Date(Date.UTC(y, m - 1, d) - 86400000);
        return t.toISOString().slice(0, 10);
    }
    // Ma átvehető-e, és hányadik nap jönne
    function status(daily, now) {
        const today = dayKey(now);
        const last = daily && daily.lastDay;
        const streak = (daily && daily.streak) || 0;
        if (last === today) return { available: false, today, day: streak, claimedToday: true };
        const continues = last && prevDayKey(today) === last && streak < 7;
        return { available: true, today, day: continues ? streak + 1 : 1, claimedToday: false };
    }

    const api = { SETS, ROTATION, TIME_ZONE, dayKey, prevDayKey, status, rewardsFor, setName, setKey };
    // REWARDS: mindig az e heti sor (a régi hívások így változatlanul működnek)
    Object.defineProperty(api, 'REWARDS', { get: () => rewardsFor(Date.now()), enumerable: true });
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') window.SurvivalDaily = api;
})(this);
