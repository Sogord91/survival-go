// relics.js – RELIKVIÁK, TRÓFEAFAL, ERŐSÍTÉS, GYŰJTŐ (v0.1.152). Közös a kliensnek és a szervernek.
// Cél: a csak eladható tárgyaknak (értéktárgy, trófea, ritkaság, relikvia) is legyen szerepe, és legyen hosszú távú cél.
// - Relikvia: egyszerre egy viselhető, erős hatás + egy hátrány. Bármikor cserélhető. Halálkor a hullazsákba kerül.
// - Trófeafal (a saját menedékedben): értéktárgyat, trófeát, ritkaságot tehetsz ki VÉGLEG; darabonként kis, végleges bónusz.
// - Erősítés: a felszerelés-helyek (fegyver, sisak, felsőtest, nadrág, cipő, kesztyű, mellény, hátizsák) 1–5. szintig
//   anyagokból és pénzből erősíthetők a menedékben. Halálkor megmarad (a menedékhez tartozik).
// - Gyűjtő: minden héten 3 kérés (ugyanaz mindenkinek), a kereskedőknél teljesíthető jutalomért.
(function (root) {
    const RELICS = {
        artifact_gravi:      { name: 'Gravi', fx: { maxWeight: 8, maxHp: -10 }, plus: '+8 kg teherbírás', minus: '−10 max HP' },
        artifact_flash:      { name: 'Villám', fx: { dmgMelee: 0.12, dmgRanged: 0.12, defense: -3 }, plus: '+12% sebzés', minus: '−3 védelem' },
        artifact_medusa:     { name: 'Medúza', fx: { healPct: 0.25, foodPct: 0.15, dmgMelee: -0.05, dmgRanged: -0.05 }, plus: '+25% gyógyulás, +15% étel és ital', minus: '−5% sebzés' },
        artifact_mama_beads: { name: 'Mama Gyöngye', fx: { combatXp: 0.12, exploreXp: 0.12, flee: -0.05 }, plus: '+12% XP harcból és kutatásból', minus: '−5% menekülés' }
    };
    // Trófeafal: kategória → bónusz darabonként
    const WALL_CAT = {
        trophy:      { name: 'Trófea', place: 'TRÓFEAFAL', need: 'trophy_shelf', needName: 'Trófeafal', needAcc: 'Trófeafalat', mine: 'trófeáidat', fx: { dmgMelee: 0.02, dmgRanged: 0.02 }, label: '+2% sebzés', set: { dmgMelee: 0.06, dmgRanged: 0.06 }, setLabel: '+6% sebzés' },
        valuable:    { name: 'Értéktárgy', place: 'VITRIN', need: 'vitrine', needName: 'Vitrin', needAcc: 'Vitrint', mine: 'értéktárgyaidat', fx: { exploreXp: 0.02, combatXp: 0.02 }, label: '+2% XP', set: { exploreXp: 0.10, combatXp: 0.10 }, setLabel: '+10% XP' },
        collectible: { name: 'Ritkaság', place: 'RITKASÁGPOLC', need: 'curio_shelf', needName: 'Ritkaságpolc', needAcc: 'Ritkaságpolcot', mine: 'ritkaságaidat', fx: { maxHp: 5 }, label: '+5 max HP', set: { maxHp: 25 }, setLabel: '+25 max HP' }
    };
    const WALL_ITEMS = {
        gold_ring: 'valuable', silver_necklace: 'valuable', rolex_watch: 'valuable', diamond_gem: 'valuable', gold_tooth: 'valuable',
        pearl_strand: 'valuable', jade_pendant: 'valuable', gold_bar: 'valuable', pocket_watch: 'valuable', war_medal: 'valuable',
        church_cross: 'valuable', ancient_coin: 'valuable', porcelain_vase: 'valuable', stethoscope: 'valuable', fox_fur: 'valuable', silver_coin: 'valuable',
        fox_trophy: 'trophy', deer_trophy: 'trophy', boar_trophy: 'trophy', hound_trophy: 'trophy',
        pheasant_plume: 'trophy', ghoul_skull: 'trophy', beast_fang: 'trophy', shade_mask: 'trophy', bonecrusher_jaw: 'trophy', alpha_pelt: 'trophy', nest_eye: 'trophy', tuner_crown: 'trophy', // v0.1.152
        colossus_skull: 'trophy', choir_tongue: 'trophy', bog_heart: 'trophy', commander_insignia: 'trophy', blood_bell: 'trophy', // v0.1.178 (+ v0.1.202 Vértehén): főellenségek
        prewar_photo: 'collectible', soviet_badge: 'collectible', vinyl_record: 'collectible', antique_compass: 'collectible', old_passport: 'collectible',
        rubber_ducky: 'collectible', music_box: 'collectible', brass_orrery: 'collectible', baby_rattle: 'collectible'
    };
    const WALL_MAX = Object.keys(WALL_ITEMS).length; // v0.1.152: nincs külön korlát, minden fajtából egy
    const MONSTER_TROPHY = ['baby_rattle', 'ghoul_skull', 'beast_fang', 'shade_mask', 'bonecrusher_jaw', 'alpha_pelt', 'nest_eye', 'tuner_crown', 'pheasant_plume', 'colossus_skull', 'choir_tongue', 'bog_heart', 'commander_insignia', 'blood_bell'];
    // Erősítés
    const REINF_MAX = 5;
    // v0.1.152: a TÁRGY kap szintet (+1..+5). v0.1.234: mindenre egységesen +10% / szint (sebzés, védelem, hely és teherbírás).
    const REINF_SLOTS = {
        weapon:    { name: 'Fegyver', group: 'weapon', label: '+10% sebzés / szint' },
        secondary: { name: 'Pisztoly', group: 'weapon', label: '+10% sebzés / szint' },
        melee:     { name: 'Közelharc', group: 'weapon', label: '+10% sebzés / szint' },
        helmet:    { name: 'Sisak', group: 'wear', label: '+10% védelem / szint' },
        torso:     { name: 'Felső', group: 'wear', label: '+10% védelem / szint' },
        armor:     { name: 'Mellény', group: 'wear', label: '+10% védelem / szint' },
        legs:      { name: 'Nadrág', group: 'wear', label: '+10% védelem / szint' },
        gloves:    { name: 'Kesztyű', group: 'wear', label: '+10% védelem / szint' },
        shoes:     { name: 'Cipő', group: 'wear', label: '+10% védelem / szint' },
        backpack:  { name: 'Táska', group: 'pack', label: '+10% hely és teherbírás / szint' }
    };
    // ár: n = a következő szint, tier = a tárgy szintje (1–5)
    // v0.1.155: erősítés a barkácsasztalnál (menedék) vagy városi műhelyben, bármelyik fegyverre, ruhára, táskára
    // (felvett vagy a hátizsákban lévő). Van esélye: ha nem sikerül, az anyag és a pénz elvész, a tárgy marad a szintjén.
    const REINF_CHANCE = [0, 0.85, 0.65, 0.45, 0.30, 0.19]; // alap esély a következő szintre
    const REINF_CAP = 0.90;                                 // mindennel együtt legfeljebb (a +5: legfeljebb 55%)
    const REINF_BOOSTS = { wave_stone: 0.10, blessed_oil: 0.10 }; // elhasználódó szerek
    const LVL = (arr, n) => arr[Math.max(1, Math.min(5, n)) - 1];
    const MONEY_MUL = [1, 2, 3.5, 5, 7];
    function groupOf(it) { return !it ? null : it.type === 'weapon' ? 'weapon' : it.type === 'backpack' ? 'pack' : 'wear'; }
    function reinfCostFor(it, n) {
        const g = groupOf(it), t = Math.max(1, Math.min(5, Number(it && it.tier) || 1));
        const money = Math.round((30 + 20 * t) * LVL(MONEY_MUL, n));
        const items = {};
        const put = (k, arr) => { const v = LVL(arr, n); if (v > 0) items[k] = v; };
        if (g === 'weapon') {
            put('metal_scrap', [2, 4, 7, 10, 14]); put('duct_tape', [1, 2, 3, 5, 7]); put('whetstone', [1, 1, 2, 3, 4]);
            if (it.reqAmmo) put('gun_spring', [0, 0, 0, 1, 2]); else put('whetstone', [1, 1, 2, 4, 6]);
        } else if (g === 'pack') { put('cotton_cord', [3, 6, 9, 13, 18]); put('leather', [1, 2, 3, 5, 7]); put('rag', [2, 4, 6, 9, 12]); }
        else { put('leather', [1, 2, 3, 5, 7]); put('rag', [3, 6, 9, 13, 18]); put('nails', [3, 6, 9, 13, 18]); put('glue', [1, 1, 2, 3, 4]); }
        return { items, money };
    }
    function reinfCost(slot, n, tier) { // régi hívás (helyből): a tárgy fajtája szerint
        const g = (REINF_SLOTS[slot] || {}).group;
        return reinfCostFor({ type: g === 'weapon' ? 'weapon' : g === 'pack' ? 'backpack' : 'armor', tier, reqAmmo: slot !== 'melee' }, n);
    }
    // a siker esélye: alap + képesség és könyv (reinfW: fegyver, reinfA: ruha és táska) + a kiválasztott szerek
    function reinfChance(it, n, fxv, boosts) {
        const base = REINF_CHANCE[Math.max(1, Math.min(5, n))], g = groupOf(it);
        const skill = Math.max(0, Number((fxv || {})[g === 'weapon' ? 'reinfW' : 'reinfA']) || 0);
        const extra = Object.keys(REINF_BOOSTS).filter(k => boosts && boosts[k]).reduce((t, k) => t + REINF_BOOSTS[k], 0);
        return { base, skill, extra, total: Math.min(REINF_CAP, base + skill + extra) };
    }
    function nextKey(itemDb, key) {
        const K = (typeof ItemKeys !== 'undefined' && ItemKeys) || (typeof globalThis !== 'undefined' && globalThis.ItemKeys);
        const parsed = K ? K.parse(key) : { pre: key, atts: {} };
        const it = itemDb[parsed.pre]; if (!it) return null;
        const base = it.plusOf || parsed.pre, n = (it.plus || 0) + 1, np = `${base}__p${n}`;
        if (!itemDb[np]) return null;
        return K ? K.build(np, parsed.atts) : np;
    }
    // Gyűjtő: heti 3 kérés
    const COLLECT_POOL = Object.keys(WALL_ITEMS).filter(k => !MONSTER_TROPHY.includes(k)).map(k => [k, WALL_ITEMS[k] === 'valuable' ? 1 : 1]).concat([['deer_hide', 3], ['boar_hide', 3], ['hound_hide', 3]]);
    const COLLECT_REWARD = { valuable: { money: 150, xp: 120 }, trophy: { money: 200, xp: 150 }, collectible: { money: 120, xp: 120 }, hide: { money: 100, xp: 100 } };
    const COLLECT_BONUS = 'crate_survival'; // mind a hármat teljesítve
    const TZ = 'Europe/Budapest';
    function weekKey(ms) { // hétfőtől vasárnapig, budapesti idő szerint
        const d = new Date(new Intl.DateTimeFormat('sv-SE', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms)) + 'T12:00:00Z');
        const wd = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - wd); return d.toISOString().slice(0, 10);
    }
    function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
    function collectorWeek(ms) {
        const wk = weekKey(ms), out = [], used = new Set();
        for (let i = 0; out.length < 3 && i < 50; i++) {
            const [key, count] = COLLECT_POOL[hash(wk + ':' + i) % COLLECT_POOL.length];
            if (used.has(key)) continue; used.add(key);
            const cat = WALL_ITEMS[key] || 'hide', r = COLLECT_REWARD[cat];
            out.push({ key, count, money: r.money * (cat === 'hide' ? 1 : count), xp: r.xp });
        }
        return { week: wk, list: out };
    }
    // Összes hatás egy játékosra (a képességekhez adódik: skills.fxOf)
    function add(out, fx, mul) { Object.entries(fx).forEach(([k, v]) => { out[k] = (out[k] || 0) + v * (mul || 1); }); }
    function fx(player) {
        const out = {};
        if (!player) return out;
        const r = player.relic && RELICS[player.relic]; if (r) add(out, r.fx);
        const wall = player.shelter && Array.isArray(player.shelter.wall) ? player.shelter.wall : [];
        wall.slice(0, WALL_MAX).forEach(k => { const c = WALL_CAT[WALL_ITEMS[k]]; if (c) add(out, c.fx); });
        // v0.1.174: teljes sor – ha egy kategória minden (nem egyedi) darabja kint van, külön nagy bónusz
        Object.keys(WALL_CAT).forEach(c => { if (setComplete(wall, c)) add(out, WALL_CAT[c].set); });
        return out;
    }
    // a kategória gyűjthető darabjai (az egyedi, személyre szóló tárgy, pl. a babacsörgő nem kell hozzá)
    const WALL_UNIQUE = ['baby_rattle', 'colossus_skull', 'choir_tongue', 'bog_heart', 'commander_insignia', 'blood_bell']; // v0.1.178: a főellenség-trófeák pluszban // egyedi, személyre szóló darab: a teljes sorhoz nem kell
    function setItems(c) { return Object.keys(WALL_ITEMS).filter(k => WALL_ITEMS[k] === c && !WALL_UNIQUE.includes(k)); }
    function setComplete(wall, c) { const need = setItems(c); return need.length > 0 && need.every(k => wall.includes(k)); }
    const api = { setItems, setComplete, RELICS, WALL_MAX, WALL_CAT, WALL_ITEMS, REINF_MAX, REINF_SLOTS, REINF_CHANCE, REINF_CAP, REINF_BOOSTS, groupOf, reinfCost, reinfCostFor, reinfChance, nextKey, COLLECT_BONUS, COLLECT_REWARD, weekKey, collectorWeek, fx };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') window.SurvivalRelics = api;
})(this);
