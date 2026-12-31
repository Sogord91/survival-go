// stats.js
// KÖZÖS számítások a kliensnek és a szervernek (ugyanaz a fájl fut mindkét helyen, mint az items.js).
// A származtatott értékeket (max HP, védelem, slotok, teherbírás, fáradási szorzó) SEHOL nem tároljuk:
// mindig a felszerelésből és a szintből számoljuk újra, így nem csúszhatnak szét.
(function (root) {
    // Alapértékek egy felszerelés nélküli, 1. szintű karakterre
    const BASE = { maxHp: 100, defense: 0, slots: 18, maxWeight: 70, fatigueRate: 1 }; // v0.1.152: 15 -> 18 hely, 60 -> 70 kg // v0.1.43: 10 -> 15 alap hely; v0.1.45: 35 kg; v0.1.47: 40 kg; v0.1.55: 60 kg

    // weapon = elsődleges fegyver, secondary = másodlagos (pisztoly), melee = közelharci
    const EQUIPMENT_SLOTS = ['helmet', 'torso', 'armor', 'legs', 'shoes', 'backpack', 'weapon', 'secondary', 'melee', 'gloves'];

    const HP_PER_LEVEL = 5;         // szintenként +5 max HP (v0.1.20: a többit a képességek adják)
    const OVERWEIGHT_FACTOR = 2;    // túlsúly fáradási szorzója: 10% túlsúly -> 1.2x, 50% -> 2x
    const OVERWEIGHT_HARD_CAP = 1.5; // a teherbírás 150%-a fölé már semmit nem lehet felvenni

    function skillsApi() {
        if (root && root.SurvivalSkills) return root.SurvivalSkills;
        if (typeof window !== 'undefined' && window.SurvivalSkills) return window.SurvivalSkills;
        try { return require('./skills'); } catch (e) { return null; }
    }

    function num(value, fallback) {
        const n = Number(value);
        return Number.isFinite(n) ? n : fallback;
    }

    // A bónuszok listája. Minden forrás (szint, felszerelés, később képességek) ugyanilyen
    // bejegyzést ad, a számolás pedig csak összegzi őket. Új bónuszforrás = új bejegyzés.
    //   { source, maxHp, defense, slots, maxWeight, fatigueRate (szorzó) }
    // MELEG SZETTEK (v0.1.73): ha 3 darabot viselsz egy szettből, kisebb, ha mind az 5-öt, nagyobb bónusz jár
    const SETS = {
        falusi: { name: 'Falusi téli szett', half: { maxHp: 8, fatigueRate: 0.96 }, full: { maxHp: 16, defense: 3, fatigueRate: 0.92 } },
        vadasz: { name: 'Vadász téli szett', half: { maxHp: 12, defense: 2, fatigueRate: 0.94 }, full: { maxHp: 26, defense: 5, fatigueRate: 0.87 } },
        sarki: { name: 'Sarki expedíciós szett', half: { maxHp: 18, defense: 3, fatigueRate: 0.92 }, full: { maxHp: 36, defense: 8, fatigueRate: 0.82, slots: 6 } }
    };
    const SET_TEXT = (b) => [b.maxHp ? `+${b.maxHp} élet` : '', b.defense ? `+${b.defense} Véd.` : '', b.fatigueRate ? `${Math.round((1 - b.fatigueRate) * 100)}%-kal lassabb fáradás` : '', b.slots ? `+${b.slots} hely` : ''].filter(Boolean).join(', ');
    function collectBonuses(player, itemDatabase) {
        const bonuses = [];
        const level = Math.max(1, Math.floor(num(player && player.level, 1)));
        if (level > 1) bonuses.push({ source: 'level', maxHp: (level - 1) * HP_PER_LEVEL });

        // prémium: végleges +hátizsák hely (v0.1.16)
        const premiumSlots = Math.max(0, Math.floor(num(player && player.premiumSlots, 0)));
        if (premiumSlots) bonuses.push({ source: 'premium', slots: premiumSlots });

        const equipment = (player && player.equipment) || {};
        EQUIPMENT_SLOTS.forEach(slot => {
            const key = equipment[slot];
            const item = key && itemDatabase[key];
            if (!item) return;
            if (isBroken(player, slot)) return; // a tönkrement felszerelés rajtad marad, de nem ad bónuszt
            bonuses.push({
                source: 'equipment:' + slot,
                maxHp: num(item.hpBonus, 0),
                defense: num(item.def, 0),
                slots: num(item.bonusSlots, 0),
                maxWeight: num(item.maxWeightBonus, 0),
                fatigueRate: item.fatigueRate === undefined ? 1 : num(item.fatigueRate, 1)
            });
        });

        // szettbónusz (v0.1.73): 3 / 5 darab ugyanabból a szettből
        const worn = {};
        EQUIPMENT_SLOTS.forEach(slot => { const it = equipment[slot] && itemDatabase[equipment[slot]]; if (it && it.set && !isBroken(player, slot)) worn[it.set] = (worn[it.set] || 0) + 1; });
        Object.entries(worn).forEach(([set, n]) => { const def = SETS[set]; if (!def) return; const b = n >= 5 ? def.full : n >= 3 ? def.half : null; if (b) bonuses.push({ source: 'set:' + set, ...b }); });

        // Erőnlét (v0.1.45)
        const tk = trainingKg(player);
        if (tk > 0) bonuses.push({ source: 'training', maxWeight: tk });

        // pénztárca (v0.1.53): a legjobb pénztárca extra helyet ad
        const wallet = walletOf(player, itemDatabase);
        if (wallet && num(wallet.wallet.slots, 0)) bonuses.push({ source: 'wallet', slots: num(wallet.wallet.slots, 0) });

        // Képességek (v0.1.20)
        const SK = skillsApi();
        if (SK && player && (player.skills || player.books || player.relic || player.reinforce || (player.shelter && player.shelter.wall))) {
            const fx = SK.fxOf ? SK.fxOf(player) : SK.effects(player.skills); // + könyvek (v0.1.97)
            if (fx.maxHp || fx.defense || fx.slots || fx.maxWeight || fx.fatigueSave) {
                bonuses.push({ source: 'skills', maxHp: fx.maxHp || 0, defense: fx.defense || 0, slots: fx.slots || 0, maxWeight: fx.maxWeight || 0,
                    fatigueRate: 1 - Math.min(0.5, fx.fatigueSave || 0) });
            }
        }
        return bonuses;
    }

    // --- KOPÁS ---
    // A felvett tárgyak tartóssága: player.equipmentDur[slot] (a leltárban lévőké a slot "dur" mezőjében)
    function equipmentDur(player, slot) {
        const d = player && player.equipmentDur && player.equipmentDur[slot];
        return d === undefined || d === null ? null : num(d, null);
    }
    // Tönkrement: a tárgy kopó (wear), és a tartóssága elfogyott
    function isBroken(player, slot) {
        const d = equipmentDur(player, slot);
        return d !== null && d <= 0;
    }

    // Egy leltárhely súlya: a halaknak saját súlyuk van (slot.kg, v0.1.45), a többi a tárgy súlya × darab
    function slotWeight(slot, item) {
        const kg = item && item.kg ? num(slot && slot.kg, 0) : 0;
        return (kg > 0 ? kg : num(item && item.weight, 0)) * Math.max(0, num(slot && slot.count, 1));
    }

    // ERŐNLÉT (v0.1.47): edzés a térképen lévő edzőtermekben (Sportcsarnok / Edzőterem).
    // Egy edzés SECONDS másodperc, utána COOLDOWN_H órát pihen az izom. Eleinte keveset ad, később egyre többet:
    // STEPS: [eddig a kg-ig, ennyit ad egy edzés]. Halálkor a fele megmarad.
    const TRAIN = {
        MAX: 40, SECONDS: 60, COOLDOWN_H: 4, KEEP_ON_DEATH: 0.5,
        STEPS: [[10, 0.25], [25, 0.5], [40, 1]], // v0.1.47: ahogy erősödsz, egyre többet bírsz edzeni, így egyre többet ad
        COST: { fatigue: 15, hunger: 10, thirst: 15 },
        NEED: { hunger: 25, thirst: 25, fatigueMax: 70 }
    };
    function trainingKg(player) { return Math.max(0, Math.min(TRAIN.MAX, num(player && player.strength && player.strength.kg, 0))); }
    function trainGain(kg) { const s = TRAIN.STEPS.find(x => kg < x[0]); return s ? Math.min(s[1], TRAIN.MAX - kg) : 0; }

    // A leltár és a felszerelés össztömege (kg)
    function carriedWeight(player, itemDatabase) {
        let total = 0;
        const inventory = Array.isArray(player && player.inventory) ? player.inventory : [];
        inventory.forEach(slot => {
            const item = slot && itemDatabase[slot.key];
            if (item) total += slotWeight(slot, item);
        });
        const equipment = (player && player.equipment) || {};
        EQUIPMENT_SLOTS.forEach(slot => {
            const item = equipment[slot] && itemDatabase[equipment[slot]];
            if (item) total += num(item.weight, 0);
        });
        beltList(player).forEach(sl => { const it = itemDatabase[sl.key]; if (it) total += num(it.weight, 0); }); // kiegészítők (v0.1.105)
        // fegyverkiegészítők súlya, könnyített tus / polimer tok (v0.1.100)
        const GS = (typeof window !== 'undefined' && window.SurvivalGunsmith) || (typeof require === 'function' ? require('./gunsmith') : null);
        if (GS) GS.SLOTS.forEach(sl => { total += GS.extraWeight(player, sl, itemDatabase); });
        total += cashWeight(player, itemDatabase); // a készpénz súlya (v0.1.53)
        return Math.round(total * 100) / 100;
    }

    // KÉSZPÉNZ A HÁTIZSÁKBAN (v0.1.53): a pénz bankjegyekben és érmékben van nálad. A hátizsákban minden címlet
    // külön helyet foglal; a pénztárcába (player.walletMoney) tett pénz nem foglal helyet. A kapott pénz a hátizsákba
    // kerül, a kiadott előbb a hátizsákból fogy, utána a tárcából.
    // A pénznek súlya is van (a bankjegy 1 g, az érme 4–9 g).
    function moneyApi() {
        if (root && root.SurvivalMoney) return root.SurvivalMoney;
        if (typeof window !== 'undefined' && window.SurvivalMoney) return window.SurvivalMoney;
        try { return require('./money.js'); } catch (e) { return null; }
    }
    const CASH_KG = { 200: 0.009, 100: 0.008, 50: 0.0077, 20: 0.0069, 10: 0.0061, 5: 0.0042 }; // bankjegy: 0,001 kg
    const parts = (units) => { const M = moneyApi(); return M ? M.breakdown(Math.max(0, units)) : []; };
    // a pénztárcában lévő összeg (egységben): csak ha van nálad pénztárca, és legfeljebb annyi, amennyi pénzed van
    function walletMoney(player, itemDatabase) {
        if (!itemDatabase || !walletOf(player, itemDatabase)) return 0;
        return Math.max(0, Math.min(num(player && player.money, 0), num(player && player.walletMoney, 0)));
    }
    // a hátizsákban szabadon lévő bankjegyek és érmék (ezek foglalnak helyet): [[címlet, darab], ...]
    function cashParts(player, itemDatabase) { return parts(num(player && player.money, 0) - walletMoney(player, itemDatabase)); }
    function walletParts(player, itemDatabase) { return parts(walletMoney(player, itemDatabase)); }
    function cashWeight(player, itemDatabase) { return cashParts(player, itemDatabase).concat(walletParts(player, itemDatabase)).reduce((w, [v, n]) => w + (CASH_KG[v] || 0.001) * n, 0); }
    // KIEGÉSZÍTŐK (v0.1.105): a karakterre csatolt, nálad lévő hasznos tárgyak. Csak innen hatnak, és nem foglalnak helyet a hátizsákban.
    const BELT_SIZE = 9; // v0.1.238: 6 → 9
    const BELT_KEYS = ['field_radio', 'walkie_talkie', 'binoculars', 'pocket_compass', 'topo_map', 'rescue_whistle', 'sleeping_bag', 'thermos',
        'ladle_spoon', 'cutlery_set', 'tin_mug', 'lockpick', 'chimney_sweep', 'rabbit_foot', 'zx_patko', 'gps_tracker', 'gps_device', 'zone_locator', 'metal_detector']; // v0.1.238: fémkereső; v0.1.177: nyomkövető, v0.1.179: GPS
    function isBeltItem(key, item) { return BELT_KEYS.includes(key) || !!(item && item.wallet); }
    function beltList(player) { return Array.isArray(player && player.belt) ? player.belt.filter(s => s && typeof s.key === 'string') : []; }
    function beltHas(player, key) { return beltList(player).some(s => s.key === key); }
    function walletOf(player, itemDatabase) {
        let best = null;
        beltList(player).forEach(s => {
            const it = s && itemDatabase[s.key];
            if (it && it.wallet && (!best || num(it.wallet.slots, 0) > num(best.wallet.slots, 0))) best = it;
        });
        return best;
    }
    function cashSlots(player, itemDatabase) { return cashParts(player, itemDatabase).length; }
    // a foglalt helyek: a tárgyak + a pénztárca nélküli készpénz címletei
    function usedSlots(player, itemDatabase) { return (Array.isArray(player && player.inventory) ? player.inventory.length : 0) + cashSlots(player, itemDatabase); }

    // A most ható ételhatás (v0.1.92), vagy null: { key, name, until, maxHp, regen, fatigue, needs, dmg, night }
    // v0.2: egyszerre legfeljebb FOOD_MAX különböző ételhatás (player.foodBuff tömb; a régi mentésben egyetlen objektum)
    const FOOD_MAX = 3, FOOD_META = ['key', 'name', 'until', 'at'];
    function foodBuffs(player, now) {
        const raw = player && player.foodBuff, t = now || Date.now();
        const list = Array.isArray(raw) ? raw : (raw && typeof raw === 'object' ? [raw] : []);
        return list.filter(b => b && typeof b === 'object' && num(b.until, 0) > t);
    }
    // az összes ható ételhatás összevonva (a mezők összeadódnak); a név: egy hatásnál az étel neve
    function foodBuff(player, now) {
        const list = foodBuffs(player, now);
        if (!list.length) return null;
        if (list.length === 1) return list[0];
        const out = { name: list.length + ' ételhatás', until: Math.min(...list.map(b => num(b.until, 0))), list };
        list.forEach(b => Object.keys(b).forEach(k => { if (!FOOD_META.includes(k) && typeof b[k] === 'number') out[k] = (out[k] || 0) + b[k]; else if (!FOOD_META.includes(k) && b[k] === true) out[k] = true; }));
        return out;
    }
    // új ételhatás: az azonos fajta (ugyanazt a mezőt adó, vagy ugyanaz az étel) lecserélődik, és ha több lenne FOOD_MAX-nál, a legrégebbi kiesik
    function addFoodBuff(player, nb, now) {
        const fields = Object.keys(nb).filter(k => !FOOD_META.includes(k));
        let list = foodBuffs(player, now).filter(b => b.key !== nb.key && !fields.some(k => k in b));
        list.push({ ...nb, at: now || Date.now() });
        list.sort((a, b) => num(a.at, 0) - num(b.at, 0));
        while (list.length > FOOD_MAX) list.shift();
        player.foodBuff = list;
        return list;
    }
    // Szerhatás (v0.1.93): { key, name, until, ...hatás, after: { until, ...mellékhatás } }. A mellékhatás a hatás után jön.
    function herbBuff(player, now) {
        const b = player && player.herbBuff, t = now || Date.now();
        if (!b || typeof b !== 'object') return null;
        if (num(b.until, 0) > t) return { phase: 'main', ...b };
        if (b.after && num(b.after.until, 0) > t) return { phase: 'after', key: b.key, name: b.name, ...b.after };
        return null;
    }
    // Az összes most ható étel- és szerhatás összege egy mezőre (pl. 'regen', 'night', 'calm')
    // v0.2: edzés után 1 óráig (bérlettel 2 óráig) bemelegedve: +5% sebzés, lassabb fáradás
    function gymBuff(player, now) { const b = player && player.gymBuff; return b && typeof b === 'object' && num(b.until, 0) > (now || Date.now()) ? b : null; }
    function buffSum(player, field, now) {
        return [foodBuff(player, now), herbBuff(player, now), addictionPenalty(player, now), gymBuff(player, now)].reduce((s, b) => s + (b ? num(b[field], 0) : 0), 0);
    }
    // ---- FÜGGŐSÉG (v0.1.96) ----
    // player.addiction = { pts, at }: a pontok maguktól fogynak (naponta ADDICT.DECAY). 50-től sóvárgás, 80-tól elvonás.
    // A sóvárgás csak akkor hat, ha épp nem hat szer; az elvonás mindig.
    const ADDICT = { DECAY: 30, CRAVE: 50, WITHDRAW: 80, MAX: 150, COMBAT_PER_DAY: 3 };
    function addictionPts(player, now) {
        const a = player && player.addiction;
        if (!a || typeof a !== 'object') return 0;
        const t = now || Date.now();
        return Math.max(0, num(a.pts, 0) - Math.max(0, t - num(a.at, t)) / 86400000 * ADDICT.DECAY);
    }
    function addictionLevel(player, now) {
        const v = addictionPts(player, now);
        return v >= ADDICT.WITHDRAW ? 'withdraw' : v >= ADDICT.CRAVE ? 'crave' : null;
    }
    function addictionPenalty(player, now) {
        const lv = addictionLevel(player, now);
        if (lv === 'withdraw') return { dmg: -0.20, regen: -0.5, fatigue: -0.15 };
        if (lv === 'crave') { const h = herbBuff(player, now); return h && h.phase === 'main' ? null : { dmg: -0.10, fatigue: -0.15 }; }
        return null;
    }
    function computeStats(player, itemDatabase) {
        const stats = { ...BASE };
        collectBonuses(player, itemDatabase).forEach(b => {
            stats.maxHp += num(b.maxHp, 0);
            stats.defense += num(b.defense, 0);
            stats.slots += num(b.slots, 0);
            stats.maxWeight += num(b.maxWeight, 0);
            stats.fatigueRate *= b.fatigueRate === undefined ? 1 : num(b.fatigueRate, 1);
        });
        // ételhatás (v0.1.92): max élet %-ban, lassabb fáradás
        const bMax = buffSum(player, 'maxHp'), bFat = buffSum(player, 'fatigue');
        if (bMax) stats.maxHp = Math.round(stats.maxHp * (1 + bMax));
        if (bFat) stats.fatigueRate *= 1 - Math.max(-0.5, Math.min(0.5, bFat));
        stats.weight = carriedWeight(player, itemDatabase);
        stats.used = usedSlots(player, itemDatabase); // tárgyak + a pénztárca nélküli készpénz (v0.1.53)
        stats.weightHardCap = Math.round(stats.maxWeight * OVERWEIGHT_HARD_CAP * 100) / 100;
        stats.overweightMultiplier = overweightMultiplier(stats.weight, stats.maxWeight);
        return stats;
    }

    // 1.0, ha nincs túlsúly; különben a túlsúly arányában nő
    function overweightMultiplier(weight, maxWeight) {
        if (maxWeight <= 0 || weight <= maxWeight) return 1;
        return 1 + ((weight - maxWeight) / maxWeight) * OVERWEIGHT_FACTOR;
    }

    // --- TÁRGYTÍPUSOK ---
    const EFFECT_KEYS = ['hunger', 'thirst', 'hp', 'fatigue'];

    // Fogyasztható: van legalább egy hatása (éhség, szomjúság, HP, fáradtság)
    function isConsumable(item) {
        return !!(item && ((item.effects && EFFECT_KEYS.some(k => num(item.effects[k], 0) !== 0)) || item.herb || item.cure || item.story)); // v0.2: a mellékszál tárgyát elolvasod // v0.1.96: a hatás nélküli szer (Ködcsepp) is használható
    }

    // Melyik felszerelési helyre való a tárgy (fegyvereknél a "slot" mező, egyébként a típusa)
    function equipSlot(item) {
        if (!item) return null;
        const slot = item.slot || item.type;
        return EQUIPMENT_SLOTS.includes(slot) ? slot : null;
    }

    // Felvehető: van felszerelési helye
    function isEquippable(item) {
        return !!equipSlot(item);
    }

    // A hatások alkalmazása a játékosra (határok között). Visszaadja a tényleges változásokat.
    function applyEffects(player, effects, maxHp) {
        const changes = {};
        const limits = { hunger: [0, 100], thirst: [0, 100], fatigue: [0, 100], hp: [0, maxHp] };
        EFFECT_KEYS.forEach(key => {
            const amount = num(effects && effects[key], 0);
            if (amount === 0) return;
            const before = num(player[key], 0);
            const after = Math.min(limits[key][1], Math.max(limits[key][0], before + amount));
            player[key] = after;
            if (after !== before) changes[key] = Math.round((after - before) * 10) / 10;
        });
        return changes;
    }

    // --- FÉNYFORRÁSOK ---
    // Melyik fény ég: előbb az elemes / olajos lámpák, a fáklyát (ami elfogy) a végére hagyjuk
    const LIGHT_ORDER = ['led_lantern', 'headlamp', 'flashlight', 'rescue_strobe', 'kerosene_lantern', 'torch', 'candle', 'flare'];

    // Használható (működő) fényforrás a leltárban: { slot, item, needsRefill: false } vagy null.
    // A lemerült lámpát a játékos tölti fel kézzel (elem / olaj / powerbank) – lásd refuel_light.
    function findUsableLight(inventory, itemDatabase) {
        const slots = (Array.isArray(inventory) ? inventory : []).filter(s => itemDatabase[s.key] && itemDatabase[s.key].light);
        // fajta szerint (LIGHT_ORDER), azon belül a legjobban lemerült / elhasznált darab előbb (v0.1.19.1),
        // így a félig lemerült lámpa ég, nem a teli – bárhol van a hátizsákban
        const left = (sl) => { const max = num(itemDatabase[sl.key].durability, 1) || 1; return sl.dur === undefined ? 1 : num(sl.dur, 0) / max; };
        slots.sort((a, b) => {
            const ia = LIGHT_ORDER.indexOf(a.key), ib = LIGHT_ORDER.indexOf(b.key);
            return ((ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib)) || (left(a) - left(b));
        });
        // Csak a működő (fel van töltve / még ég) fény számít. Az elemet / olajat a játékos teszi be kézzel (v0.1.19).
        for (const slot of slots) {
            if (slot.dur === undefined || num(slot.dur, 0) > 0) return { slot, item: itemDatabase[slot.key], needsRefill: false };
        }
        return null;
    }

    const api = { SETS, SET_TEXT, foodBuff, foodBuffs, addFoodBuff, FOOD_MAX, herbBuff, buffSum, ADDICT, addictionPts, addictionLevel, addictionPenalty,
        BASE, EQUIPMENT_SLOTS, HP_PER_LEVEL, OVERWEIGHT_FACTOR, OVERWEIGHT_HARD_CAP, EFFECT_KEYS,
        BELT_SIZE, BELT_KEYS, isBeltItem, beltList, beltHas,
        num, collectBonuses, carriedWeight, slotWeight, cashParts, walletParts, walletMoney, cashWeight, cashSlots, walletOf, usedSlots, CASH_KG, TRAIN, trainingKg, trainGain, computeStats, overweightMultiplier,
        isConsumable, isEquippable, equipSlot, applyEffects, findUsableLight,
        equipmentDur, isBroken
    };

    if (typeof module !== 'undefined' && module.exports) module.exports = api; // szerver (Node.js)
    if (typeof window !== 'undefined') window.SurvivalStats = api;             // böngésző
})(this);
