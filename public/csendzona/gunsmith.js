// gunsmith.js – FEGYVERKÉSZÍTÉS (v0.1.100): alkatrészek, finom alkatrészek a fegyverbe, szétszedés.
// Közös a kliensnek és a szervernek. Az öntés és a megmunkálás receptjei a recipes.js-ben, a tárgyak az items.js-ben vannak.
// A fejlesztett alkatrész a fegyver HELYÉHEZ és a fegyver fajtájához kötődik (ahogy a műhelyes finomítás):
// player.gunmods = { weapon: { key, parts: [...] }, secondary: { key, parts: [...] } }
(function (root) {
    const MAX_PARTS = 3;          // egy fegyveren legfeljebb ennyi fejlesztett alkatrész
    const DMG_CAP = 0.25;         // a finomítás és a pontos cső együtt legfeljebb +25% sebzés
    const UPGRADES = {
        gun_barrel_precise: { short: 'pontos cső', dmg: 0.10, text: '+10% sebzés (a műhelyes finomítással együtt legfeljebb +25%)' },
        gun_trigger_match:  { short: 'versenyelsütő', crit: 0.05, text: '+5% esély kritikus találatra' },
        gun_spring_hard:    { short: 'edzett rugó', wearSave: 0.4, text: '40%-kal ritkábban kopik a fegyver' },
        gun_stock_light:    { short: 'könnyű tus', weight: 0.5, text: 'feleannyit nyom a fegyver' },
        // modern alkatrészek (Modern fegyvertechnika tervrajz vagy katonai lelet)
        gun_barrel_polygonal: { short: 'poligonális cső', dmg: 0.06, wearSave: 0.2, text: '+6% sebzés, és 20%-kal ritkábban kopik a fegyver' },
        gun_bcg_nitride:    { short: 'nitridált zár', crit: 0.03, wearSave: 0.3, text: '+3% kritikus esély, és 30%-kal ritkábban kopik a fegyver' },
        gun_buffer:         { short: 'csillapító', crit: 0.02, steady: true, text: '+2% kritikus esély, és fáradtan is feleannyit romlik a célzásod' },
        gun_receiver_polymer: { short: 'polimer tok', weight: 0.7, wearSave: 0.1, text: '30%-kal könnyebb fegyver, és 10%-kal ritkábban kopik' }
    };
    // KIEGÉSZÍTŐK (v0.1.100): a fegyver sínjeire és csövére szerelhető tárgyak, rögzítési helyenként egy.
    // player.mods = { weapon: { optic, muzzle, under, rail, mag }, secondary: {...} } (régen egyetlen kulcs volt helyenként)
    const MOUNTS = { optic: 'Irányzék', muzzle: 'Csőtorkolat', under: 'Alsó sín', rail: 'Oldalsín', mag: 'Tár' };
    const ALL = ['pistol', 'revolver', 'smg', 'shotgun', 'rifle', 'assault'];
    // hatások: dmg, crit, hit (PvP első lövés), quiet (csendes), ammoEvery (minden N. lövés ingyen), flee, steady (fáradtság fele), weight (kg)
    const ATTACH = {
        silencer:          { mount: 'muzzle', quiet: true, kinds: ['pistol', 'smg', 'rifle', 'assault'], text: 'a lövéseidet nem hallják a környéken, az állatok is ritkábban riadnak meg' },
        suppressor_factory:{ mount: 'muzzle', quiet: true, crit: 0.03, kinds: ['pistol', 'smg', 'rifle', 'assault'], text: 'csendes lövés és +3% kritikus esély' },
        compensator:       { mount: 'muzzle', dmg: 0.06, kinds: ['pistol', 'smg', 'rifle', 'assault'], text: '+6% sebzés (kisebb visszarúgás, pontosabb sorozat)' },
        shotgun_choke:     { mount: 'muzzle', dmg: 0.10, kinds: ['shotgun'], text: '+10% sebzés sörétes fegyverrel' },
        rifle_scope:       { mount: 'optic', crit: 0.10, hit: 0.10, kinds: ['rifle', 'assault'], text: '+10% kritikus esély, PvP-ben pontosabb első lövés' },
        red_dot:           { mount: 'optic', crit: 0.05, dmg: 0.04, modern: true, kinds: ALL, text: '+5% kritikus esély, +4% sebzés' },
        holo_sight:        { mount: 'optic', crit: 0.07, dmg: 0.05, hit: 0.05, modern: true, kinds: ALL, text: '+7% kritikus esély, +5% sebzés, PvP-ben pontosabb első lövés' },
        acog_scope:        { mount: 'optic', crit: 0.12, dmg: 0.04, hit: 0.12, modern: true, kinds: ['rifle', 'assault'], text: '+12% kritikus esély, +4% sebzés, PvP-ben sokkal pontosabb első lövés' },
        foregrip:          { mount: 'under', dmg: 0.03, steady: true, modern: true, kinds: ['smg', 'shotgun', 'rifle', 'assault'], text: '+3% sebzés, és fáradtan is feleannyit romlik a célzásod' },
        angled_grip:       { mount: 'under', crit: 0.04, steady: true, modern: true, kinds: ['smg', 'shotgun', 'rifle', 'assault'], text: '+4% kritikus esély, és fáradtan is feleannyit romlik a célzásod' },
        bipod:             { mount: 'under', dmg: 0.10, flee: -0.05, kinds: ['rifle', 'assault'], text: '+10% sebzés, de 5%-kal nehezebb elmenekülni' },
        laser_sight:       { mount: 'rail', crit: 0.04, hit: 0.05, modern: true, kinds: ALL, text: '+4% kritikus esély, PvP-ben pontosabb első lövés' },
        weapon_light:      { mount: 'rail', flee: 0.08, modern: true, kinds: ALL, text: 'elvakítod az ellenfelet: +8% esély a menekülésre' },
        ext_mag:           { mount: 'mag', ammoEvery: 3, kinds: ['pistol', 'smg', 'rifle', 'assault'], text: 'minden 3. lövés nem fogyaszt lőszert' },
        drum_mag:          { mount: 'mag', ammoEvery: 2, kinds: ['smg', 'assault'], text: 'minden 2. lövés nem fogyaszt lőszert (nehéz)' },
        speed_loader:      { mount: 'mag', ammoEvery: 3, kinds: ['revolver', 'shotgun'], text: 'minden 3. lövés nem fogyaszt lőszert' },
        // v0.1.238: korabeli kiegészítők a régi (második világháborús) fegyverekhez – csak azokra jók
        pu_scope:          { mount: 'optic', crit: 0.12, hit: 0.10, dmg: 0.03, kinds: ['rifle'], only: 'old', text: '+12% kritikus esély, +3% sebzés, PvP-ben pontosabb első lövés' },
        field_bayonet:     { mount: 'under', dmg: 0.08, kinds: ['rifle', 'assault'], only: 'old', text: '+8% sebzés (szuronyroham)' },
        flash_hider:       { mount: 'muzzle', dmg: 0.04, crit: 0.04, kinds: ['smg', 'rifle', 'assault'], only: 'old', text: '+4% sebzés, +4% kritikus esély' },
        saddle_drum:       { mount: 'mag', ammoEvery: 2, kinds: ['smg', 'assault'], only: 'old', text: 'minden 2. lövés nem fogyaszt lőszert' }
    };
    // a régi fegyverek (a korabeli kiegészítők csak ezekre jók)
    const OLD_GUNS = ['vador_rifle', 'tt33', 'hunting_rifle', 'submachine_ppsh', 'nagant_carbine', 'mauser_98k', 'luger_p08', 'gewehr43', 'mp38', 'stg44', 'mg34', 'mp40', 'dp28', 'svt40', 'mg42', 'ptrd41'];
    // v0.1.247: sín nélküli (régi vagy egyszerű) fegyverek – a modern, sínre szerelhető kiegészítők ezekre nem mennek
    const NO_RAIL = [...OLD_GUNS, 'revolver_nagant', 'kotro38', 'csakany45', 'pa63', 'makarov', 'varju9', 'fecske_22', 'tisza_single', 'double_barrel', 'heja_sawed', 'shotgun', 'pipe_pistol', 'rozsda_pistol', 'darazs_smg'];
    // beépített hangtompító: a csőtorkolatra semmi nem mehet, cserébe alapból csendes
    const INTEGRAL_SUPP = ['val_rifle', 'vintorez_sniper'];
    const LEGACY = { silencer: 'silencer', scope: 'rifle_scope', mag: 'ext_mag' };
    const ATTACH_DMG_CAP = 0.15, ATTACH_CRIT_CAP = 0.20;
    const SLOTS = ['weapon', 'secondary'];
    // szétszedés: a lőfegyver fajtája szerint ezek az alkatrészek nyerhetők vissza (kopottan, a tier szerint 2 vagy 3)
    const KIND_PARTS = {
        pistol:   ['gun_barrel_short', 'gun_trigger', 'gun_spring'],
        revolver: ['gun_barrel_short', 'gun_cylinder', 'gun_trigger'],
        smg:      ['gun_barrel_short', 'gun_mag', 'gun_spring'],
        shotgun:  ['gun_barrel_shotgun', 'gun_trigger', 'gun_stock'],
        rifle:    ['gun_barrel_long', 'gun_bolt', 'gun_stock'],
        assault:  ['gun_barrel_long', 'gun_bolt', 'gun_mag', 'gun_receiver']
    };
    const SMG = ['submachine_ppsh', 'darazs_smg', 'szocske_smg', 'mp38', 'mp40', 'mp5', 'evo3'];
    const ASSAULT = ['ak47', 'ak74', 'b2_carbine', 'val_rifle', 'm4a1_carbine', 'amd65', 'vihar_rifle', 'ordogszeker', 'rpk_machinegun', 'medve_lmg', 'sks_rifle', 'zx_karabely', 'stg44', 'mg34', 'mg42', 'dp28'];
    const NO_STRIP = ['bow', 'improvised_bow', 'sling', 'crossbow', 'hand_crossbow', 'gauss_gun'];
    function kindOf(key, item) {
        if (item && item.baseKey) key = item.baseKey; // a Téli kiadású fegyver ugyanúgy szerelhető (v0.1.133)
        if (!item || item.type !== 'weapon' || !item.reqAmmo || NO_STRIP.includes(key) || item.reqAmmo === 'arrow' || item.reqAmmo === 'stone') return null;
        if (SMG.includes(key)) return 'smg';
        if (ASSAULT.includes(key)) return 'assault';
        if (item.reqAmmo === 'ammo_buckshot') return 'shotgun';
        if (/revolver/i.test(item.name) || ['kotro38', 'csakany45', 'revolver_nagant'].includes(key)) return 'revolver';
        if (item.slot === 'secondary') return 'pistol';
        return 'rifle';
    }
    function stripParts(key, item) {
        if (item && item.baseKey) key = item.baseKey;
        const kind = kindOf(key, item);
        if (!kind) return null;
        if (key === 'pipe_pistol' || /^zx_/.test(key)) return null; // a csőfegyver csak egy cső, a Zóna-fegyvert nem lehet szétszedni
        const list = KIND_PARTS[kind];
        return list.slice(0, (item.tier || 1) >= 3 ? Math.min(list.length, (item.tier || 1) >= 4 && kind === 'assault' ? 4 : 3) : 2);
    }
    function modsOf(player, slot) {
        const g = player && player.gunmods && player.gunmods[slot];
        const key = player && player.equipment && player.equipment[slot];
        if (!g || !key || !Array.isArray(g.parts)) return [];
        if (g.key !== key && baseOf(g.key) !== baseOf(key)) return []; // v0.1.155: erősítés / kiegészítő után is ugyanaz a fegyver
        return g.parts.filter(k => UPGRADES[k]);
    }
    const IK = () => (typeof ItemKeys !== 'undefined' && ItemKeys) || (typeof globalThis !== 'undefined' && globalThis.ItemKeys) || null;
    const DB = () => (typeof itemDatabase !== 'undefined' && itemDatabase) || (typeof globalThis !== 'undefined' && globalThis.__sgItemDb) || null;
    function baseOf(key) { const K = IK(); return K ? K.base(key) : String(key || '').split('__')[0]; }
    // v0.1.155: a kiegészítők a FEGYVER kulcsában vannak ({ mount: { k, d } }), így a fegyverrel együtt utaznak
    function attOfKey(key) { const K = IK(); return K && key ? K.atts(key) : {}; }
    function attachMapKey(key) { const out = {}; Object.entries(attOfKey(key)).forEach(([m, a]) => { if (ATTACH[a.k] && ATTACH[a.k].mount === m) out[m] = a.k; }); return out; }
    // a fegyverhely kiegészítői { mount: key }: a felvett fegyver kulcsából (új), vagy a régi, helyhez kötött tárolásból
    function attachMap(player, slot) {
        const key = player && player.equipment && player.equipment[slot];
        if (key && String(key).indexOf('__x') >= 0) return attachMapKey(key);
        return legacyMap(player, slot);
    }
    function legacyMap(player, slot) {
        const m = player && player.mods && player.mods[slot];
        if (!m) return {};
        if (typeof m === 'string') { const a = ATTACH[m]; return a ? { [a.mount]: m } : {}; }
        const out = {};
        Object.keys(MOUNTS).forEach(mt => { const k = m[mt]; if (typeof k === 'string' && ATTACH[k] && ATTACH[k].mount === mt) out[mt] = k; });
        return out;
    }
    function attachList(player, slot) { return Object.values(attachMap(player, slot)); }
    // csak a régi, helyhez kötött kiegészítők (a fegyver kulcsában lévők a fegyverrel együtt mennek)
    function allAttachments(player) { const out = []; SLOTS.forEach(s => out.push(...Object.values(legacyMap(player, s)))); return out; }
    function fits(attKey, kind, gunKey) {
        const a = ATTACH[attKey]; if (!(a && kind && a.kinds.includes(kind))) return false;
        const gb = gunKey ? String(baseOf(gunKey)).replace(/^dr_/, '') : null;
        if (a.only === 'old' && gunKey) return OLD_GUNS.includes(gb); // v0.1.238
        if (gb && a.modern && NO_RAIL.includes(gb)) return false; // v0.1.247: sín nélkül nem szerelhető
        if (gb && a.mount === 'muzzle' && INTEGRAL_SUPP.includes(gb)) return false; // beépített hangtompító
        return true;
    }
    // egy fegyverhely összesített hatása (belső alkatrészek + kiegészítők)
    function fxOf(player, slot) {
        const out = { dmg: 0, crit: 0, wearSave: 0, weight: 1, hit: 0, quiet: false, ammoEvery: 0, flee: 0, steady: false };
        modsOf(player, slot).forEach(k => { const u = UPGRADES[k]; out.dmg += u.dmg || 0; out.crit += u.crit || 0; out.wearSave += u.wearSave || 0; if (u.weight) out.weight *= u.weight; if (u.steady) out.steady = true; });
        let aDmg = 0, aCrit = 0;
        attachList(player, slot).forEach(k => { const a = ATTACH[k]; aDmg += a.dmg || 0; aCrit += a.crit || 0; out.hit += a.hit || 0; out.flee += a.flee || 0;
            if (a.quiet) out.quiet = true; if (a.steady) out.steady = true; if (a.ammoEvery && (!out.ammoEvery || a.ammoEvery < out.ammoEvery)) out.ammoEvery = a.ammoEvery; });
        { const wk = player && player.equipment && player.equipment[slot]; if (wk && INTEGRAL_SUPP.includes(String(baseOf(wk)).replace(/^dr_/, ''))) out.quiet = true; } // v0.1.247: beépített hangtompító
        out.attDmg = Math.min(ATTACH_DMG_CAP, aDmg);
        out.crit = Math.min(ATTACH_CRIT_CAP, out.crit + aCrit);
        out.wearSave = Math.min(0.6, out.wearSave);
        return out;
    }
    // a lőfegyver sebzésszorzója: (finomítás + belső alkatrész, legfeljebb +25%) × (kiegészítők, legfeljebb +15%)
    function dmgMult(player, slot, refineMult) {
        const f = fxOf(player, slot);
        return (1 + Math.min(DMG_CAP, (refineMult || 1) - 1 + f.dmg)) * (1 + f.attDmg);
    }
    // a fegyverhely extra súlya: a kiegészítők tömege, és a könnyített alkatrészek miatti csökkenés
    function extraWeight(player, slot, itemDatabase) {
        let kg = 0;
        Object.values(legacyMap(player, slot)).forEach(k => { const it = itemDatabase && itemDatabase[k]; kg += (it && Number(it.weight)) || 0; }); // a kulcsban lévők súlya már a fegyverben van
        const key = player && player.equipment && player.equipment[slot], w = key && itemDatabase && itemDatabase[key];
        if (w) kg -= (Number(w.weight) || 0) * (1 - fxOf(player, slot).weight);
        return kg;
    }
    function isQuiet(player) { return SLOTS.some(s => fxOf(player, s).quiet); }
    function fleeBonus(player) { return Math.max(-0.1, Math.min(0.15, SLOTS.reduce((t, s) => t + fxOf(player, s).flee, 0))); }
    function normalizeMods(raw) {
        const out = {};
        if (!raw || typeof raw !== 'object') return out;
        SLOTS.forEach(s => {
            const m = raw[s];
            if (typeof m === 'string') { const k = ATTACH[m] ? m : LEGACY[m]; if (k && ATTACH[k]) out[s] = { [ATTACH[k].mount]: k }; return; }
            const map = legacyMap(raw && { mods: raw }, s); if (Object.keys(map).length) out[s] = map;
        });
        return out;
    }
    function suffix(player, slot) { const m = modsOf(player, slot); return m.length ? ` (${m.map(k => UPGRADES[k].short).join(', ')})` : ''; }
    function normalize(raw) {
        if (!raw || typeof raw !== 'object') return null;
        const out = {};
        SLOTS.forEach(s => { const g = raw[s]; if (g && typeof g.key === 'string' && Array.isArray(g.parts)) out[s] = { key: g.key, parts: [...new Set(g.parts.filter(k => UPGRADES[k]))].slice(0, MAX_PARTS) }; });
        return Object.keys(out).length ? out : null;
    }
    const api = { NO_RAIL, INTEGRAL_SUPP, OLD_GUNS, MAX_PARTS, DMG_CAP, UPGRADES, SLOTS, KIND_PARTS, MOUNTS, ATTACH, LEGACY, ATTACH_DMG_CAP, kindOf, stripParts, modsOf, fxOf, dmgMult, extraWeight, suffix, normalize,
        attachMap, attachList, allAttachments, fits, isQuiet, fleeBonus, normalizeMods, legacyMap, attOfKey, attachMapKey, baseOf };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') window.SurvivalGunsmith = api;
})(this);
