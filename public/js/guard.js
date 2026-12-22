// guard.js – A MENEDÉK ŐRE (v0.1.228): közös szabályok a kliensnek és a szervernek.
// • Az Őrhely megépítése után Kardos őrmestertől lehet őrt felvenni (3 lépés: ellátmány, felszerelés, zsold).
// • Az őrt a tulajdonos szereli fel (fegyver, páncél, sisak), és etetni-itatni kell: naponta 3 étel és 3 víz.
//   1 nap ellátás nélkül gyengébben harcol, 3 nap után elhagyja a menedéket (a felszerelését a raktárban hagyja).
// • Offline betöréskor (a tulajdonos nincs a játékban) a betörőnek előbb az őrrel kell megküzdenie.
//   Ha az őr nyer, a betörő ezen a hétvégén nem próbálkozhat újra. Ha veszít, megsebesül (felépül, elsősegéllyel gyorsabban),
//   és a teljes felszerelését elhagyja: a betörő elviheti.
(function (root) {
    const MAX_HP = 300;
    const DAY = 24 * 3600000;
    const FOOD_PER_DAY = 3, WATER_PER_DAY = 3;
    const SUPPLY_MAX = 42;               // legfeljebb 2 hétre való ellátmány
    const HUNGRY_WEAK = 0.7;             // éhesen ennyit üt
    const LEAVE_DAYS = 3;                // ennyi nap ellátás nélkül elmegy
    const WOUND_MS = 36 * 3600000;       // sebesülés után ennyi idő a felépülés
    const HEAL_HP_PER_HOUR = 8;          // az elsősegély-tárgy élet-értéke / 8 = ennyi órával rövidebb felépülés
    const UNARMED = 5;
    const AMMO_PER_FIGHT = 10, AMMO_MAX = 300; // v0.1.238: lőszer – betörésenként legfeljebb ennyi lövés; lőszer nélkül puskatussal, feleakkora sebzéssel
    const NO_AMMO_WEAK = 0.5;
    const SLOTS = ['weapon', 'armor', 'helmet'];
    const SLOT_NAMES = { weapon: 'fegyver', armor: 'páncél', helmet: 'sisak' };
    const NAMES = ['Bence', 'Gergő', 'Laci', 'Tibor', 'Zoli', 'Ádám', 'Csaba', 'Dénes', 'Feri', 'Gábor', 'Imre', 'Jóska', 'Kristóf', 'Máté', 'Norbi', 'Pista', 'Robi', 'Sanyi', 'Tomi', 'Vili'];
    // Kardos őrmester toborzása
    const RECRUIT = [
        { title: 'Ellátmány', say: 'Bizonyítsd, hogy el tudod tartani az emberemet. Hozz 15 adag ételt és 15 palack italt (víz, ásványvíz, üdítő – szesz nem). Ez az én díjam; az őr ellátását utána neked kell adnod.', food: 15, water: 15 },
        { title: 'Felszerelés', say: 'Bizonyítsd, hogy fel tudod szerelni. Hozz egy lőfegyvert és egy golyóálló mellényt (legalább 10 védelem). Ezt is én kapom; az őrt utána neked kell felszerelned.', gun: 1, vest: 10 },
        { title: 'Zsold', say: 'Az utolsó lépés: 50 000 Ft előleg. Utána már ott is áll a kapudnál.', money: 500 }
    ];

    const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
    const isFood = (it) => !!(it && it.type === 'food' && it.effects && num(it.effects.hunger) >= 20);
    const isWater = (it, key) => !!(it && it.type === 'drink' && it.effects && num(it.effects.thirst) >= 20 && !it.addict && !it.alcohol
        && !/vodka|moonshine|champagne|wine|beer|palinka|pálinka|szesz|bor\b/i.test(String(key || '') + ' ' + (it.name || '')));
    function gearSlotOf(it) {
        if (!it) return null;
        if (it.type === 'weapon' || it.slot === 'weapon' || it.slot === 'secondary' || it.slot === 'melee') return 'weapon';
        const s = it.slot || it.type;
        if (s === 'armor') return 'armor';
        if (s === 'helmet') return 'helmet';
        return null;
    }
    const healHours = (it) => (it && it.type === 'medicine' && it.effects && num(it.effects.hp) >= 15 ? Math.max(1, Math.round(num(it.effects.hp) / HEAL_HP_PER_HOUR)) : 0);

    function normalize(raw) {
        if (!raw || typeof raw !== 'object') return null;
        const g = {
            recruit: Math.max(0, Math.min(RECRUIT.length, Math.floor(num(raw.recruit, 0)))), // hányadik toborzó lépésnél tart
            name: typeof raw.name === 'string' ? raw.name.slice(0, 20) : null,               // ha van neve, szolgálatban van
            gear: {},
            food: Math.max(0, Math.min(SUPPLY_MAX, Math.floor(num(raw.food, 0)))),
            water: Math.max(0, Math.min(SUPPLY_MAX, Math.floor(num(raw.water, 0)))),
            ammo: Math.max(0, Math.min(AMMO_MAX, Math.floor(num(raw.ammo, 0)))), ammoKey: typeof raw.ammoKey === 'string' ? raw.ammoKey.slice(0, 40) : null,
            lastMeal: Math.max(0, num(raw.lastMeal, 0)),
            hungry: Math.max(0, Math.min(LEAVE_DAYS, Math.floor(num(raw.hungry, 0)))),
            woundUntil: Math.max(0, num(raw.woundUntil, 0)),
            repelled: raw.repelled && typeof raw.repelled === 'object' && typeof raw.repelled.wk === 'string'
                ? { wk: raw.repelled.wk.slice(0, 10), users: (Array.isArray(raw.repelled.users) ? raw.repelled.users : []).filter(u => typeof u === 'string').slice(-30) } : null,
            log: (Array.isArray(raw.log) ? raw.log : []).filter(x => x && typeof x.text === 'string').slice(-12).map(x => ({ t: num(x.t, 0), text: x.text.slice(0, 160) }))
        };
        SLOTS.forEach(s => { const x = raw.gear && raw.gear[s]; if (x && typeof x.key === 'string') g.gear[s] = { ...x, count: 1 }; });
        return g;
    }
    function hasAmmo(g, w) { return !!(g && w && w.reqAmmo && g.ammoKey === w.reqAmmo && num(g.ammo) > 0); }
    function ammoOf(g, db) { const w = g && g.gear && g.gear.weapon && db[g.gear.weapon.key]; return w && w.reqAmmo && g.ammoKey === w.reqAmmo ? num(g.ammo) : 0; }
    function active(g) { return !!(g && g.name); }
    function wounded(g, now) { return !!(g && g.woundUntil > (now || Date.now())); }

    // napi fogyasztás: visszaadja, hány napot számolt el, és hogy elment-e
    function settle(g, now) {
        if (!active(g)) return { days: 0, left: false };
        now = now || Date.now();
        if (!g.lastMeal) { g.lastMeal = now; return { days: 0, left: false }; }
        let days = 0;
        while (now - g.lastMeal >= DAY && days < 60) {
            g.lastMeal += DAY; days++;
            if (g.food >= FOOD_PER_DAY && g.water >= WATER_PER_DAY) { g.food -= FOOD_PER_DAY; g.water -= WATER_PER_DAY; g.hungry = 0; }
            else { g.food = Math.max(0, g.food - FOOD_PER_DAY); g.water = Math.max(0, g.water - WATER_PER_DAY); g.hungry++; }
            if (g.hungry >= LEAVE_DAYS) return { days, left: true };
        }
        return { days, left: false };
    }
    // hány napra elég az ellátmány
    function daysLeft(g) { return g ? Math.min(Math.floor(g.food / FOOD_PER_DAY), Math.floor(g.water / WATER_PER_DAY)) : 0; }

    // harci értékek a felszerelésből
    function stats(g, db) {
        const w = g && g.gear.weapon && db[g.gear.weapon.key], a = g && g.gear.armor && db[g.gear.armor.key], h = g && g.gear.helmet && db[g.gear.helmet.key];
        let dmg = w && num(w.dmg) > 0 ? num(w.dmg) : UNARMED;
        if (w && w.reqAmmo && !hasAmmo(g, w)) dmg = Math.max(UNARMED, Math.round(dmg * NO_AMMO_WEAK)); // v0.1.238
        if (g && g.hungry >= 1) dmg = Math.round(dmg * HUNGRY_WEAK);
        const def = num(a && (a.def || a.defense)) + num(h && (h.def || h.defense));
        return { hp: MAX_HP, dmg, def };
    }

    // gyors harc: a betörő kezd, felváltva ütnek (legfeljebb 40 kör)
    // r: { hp, dmg, def } (a betörő), g: { hp, dmg, def } (az őr); rnd: 0..1
    function fight(r, g, rnd) {
        rnd = rnd || Math.random;
        let rh = r.hp, gh = g.hp, rounds = 0, dealt = 0, taken = 0;
        const hit = (dmg, def) => Math.max(1, Math.round(dmg * (1 + (rnd() * 2 - 1) * 0.2) * (1 - Math.min(0.6, def * 0.01))));
        while (rh > 0 && gh > 0 && rounds < 40) {
            rounds++;
            const a = hit(r.dmg, g.def); gh -= a; dealt += a;
            if (gh <= 0) break;
            const b = hit(g.dmg, r.def); rh -= b; taken += b;
        }
        const raiderWon = gh <= 0;
        return { raiderWon, rounds, dealt, taken: Math.min(taken, r.hp - 1), guardHpLeft: Math.max(0, gh) };
    }

    const api = { AMMO_PER_FIGHT, AMMO_MAX, hasAmmo, ammoOf, MAX_HP, DAY, FOOD_PER_DAY, WATER_PER_DAY, SUPPLY_MAX, LEAVE_DAYS, WOUND_MS, HEAL_HP_PER_HOUR, SLOTS, SLOT_NAMES, NAMES, RECRUIT,
        isFood, isWater, gearSlotOf, healHours, normalize, active, wounded, settle, daysLeft, stats, fight };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') window.SurvivalGuard = api;
})(this);
