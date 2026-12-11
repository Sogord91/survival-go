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
        trophy:      { name: 'Trófea', place: 'TRÓFEAFAL', need: 'trophy_shelf', needName: 'Trófeafal', needAcc: 'Trófeafalat', mine: 'trófeáidat', fx: { dmgMelee: 0.01, dmgRanged: 0.01 }, label: '+1% sebzés' },
        valuable:    { name: 'Értéktárgy', place: 'VITRIN', need: 'vitrine', needName: 'Vitrin', needAcc: 'Vitrint', mine: 'értéktárgyaidat', fx: { exploreXp: 0.01, combatXp: 0.01 }, label: '+1% XP' },
        collectible: { name: 'Ritkaság', place: 'RITKASÁGPOLC', need: 'curio_shelf', needName: 'Ritkaságpolc', needAcc: 'Ritkaságpolcot', mine: 'ritkaságaidat', fx: { maxHp: 2 }, label: '+2 max HP' }
    };
    const WALL_ITEMS = {
        gold_ring: 'valuable', silver_necklace: 'valuable', rolex_watch: 'valuable', diamond_gem: 'valuable', gold_tooth: 'valuable',
        pearl_strand: 'valuable', jade_pendant: 'valuable', gold_bar: 'valuable', pocket_watch: 'valuable', war_medal: 'valuable',
        church_cross: 'valuable', ancient_coin: 'valuable', porcelain_vase: 'valuable', stethoscope: 'valuable', fox_fur: 'valuable', silver_coin: 'valuable',
        fox_trophy: 'trophy', deer_trophy: 'trophy', boar_trophy: 'trophy', hound_trophy: 'trophy',
        pheasant_plume: 'trophy', ghoul_skull: 'trophy', beast_fang: 'trophy', shade_mask: 'trophy', bonecrusher_jaw: 'trophy', alpha_pelt: 'trophy', nest_eye: 'trophy', tuner_crown: 'trophy', // v0.1.152
        prewar_photo: 'collectible', soviet_badge: 'collectible', vinyl_record: 'collectible', antique_compass: 'collectible', old_passport: 'collectible',
        rubber_ducky: 'collectible', music_box: 'collectible', brass_orrery: 'collectible', baby_rattle: 'collectible'
    };
    const WALL_MAX = Object.keys(WALL_ITEMS).length; // v0.1.152: nincs külön korlát, minden fajtából egy
    const MONSTER_TROPHY = ['baby_rattle', 'ghoul_skull', 'beast_fang', 'shade_mask', 'bonecrusher_jaw', 'alpha_pelt', 'nest_eye', 'tuner_crown', 'pheasant_plume'];
    // Erősítés
    const REINF_MAX = 5;
    // v0.1.152: a TÁRGY kap szintet (+1..+5). Fegyver: +8% sebzés/szint, ruha: +1 védelem/szint, táska: +1 hely és +2 kg/szint.
    const REINF_SLOTS = {
        weapon:    { name: 'Fegyver', group: 'weapon', label: '+8% sebzés / szint' },
        secondary: { name: 'Pisztoly', group: 'weapon', label: '+8% sebzés / szint' },
        melee:     { name: 'Közelharc', group: 'weapon', label: '+8% sebzés / szint' },
        helmet:    { name: 'Sisak', group: 'wear', label: '+1 védelem / szint' },
        torso:     { name: 'Felső', group: 'wear', label: '+1 védelem / szint' },
        armor:     { name: 'Mellény', group: 'wear', label: '+1 védelem / szint' },
        legs:      { name: 'Nadrág', group: 'wear', label: '+1 védelem / szint' },
        gloves:    { name: 'Kesztyű', group: 'wear', label: '+1 védelem / szint' },
        shoes:     { name: 'Cipő', group: 'wear', label: '+1 védelem / szint' },
        backpack:  { name: 'Táska', group: 'pack', label: '+1 hely és +2 kg / szint' }
    };
    // ár: n = a következő szint, tier = a tárgy szintje (1–5)
    function reinfCost(slot, n, tier) {
        const g = (REINF_SLOTS[slot] || {}).group, t = Math.max(1, Math.min(5, Number(tier) || 1));
        const money = Math.round((30 + 20 * t) * n);
        if (g === 'weapon') return { items: { metal_scrap: 2 * n, duct_tape: n, whetstone: Math.ceil(n / 2) }, money };
        if (g === 'pack') return { items: { cotton_cord: 3 * n, leather: n, rag: 2 * n }, money };
        return wearCost(n, money);
    }
    function nextKey(itemDb, key) {
        const it = itemDb[key]; if (!it) return null;
        const base = it.plusOf || key, n = (it.plus || 0) + 1;
        return itemDb[`${base}__p${n}`] ? `${base}__p${n}` : null;
    }
    function wearCost(n, money) { return { items: { leather: n, rag: 3 * n, nails: 3 * n, glue: Math.ceil(n / 2) }, money }; }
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
        return out;
    }
    const api = { RELICS, WALL_MAX, WALL_CAT, WALL_ITEMS, REINF_MAX, REINF_SLOTS, reinfCost, nextKey, COLLECT_BONUS, COLLECT_REWARD, weekKey, collectorWeek, fx };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') window.SurvivalRelics = api;
})(this);
