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
        red_dot:           { mount: 'optic', crit: 0.05, dmg: 0.04, kinds: ALL, text: '+5% kritikus esély, +4% sebzés' },
        holo_sight:        { mount: 'optic', crit: 0.07, dmg: 0.05, hit: 0.05, kinds: ALL, text: '+7% kritikus esély, +5% sebzés, PvP-ben pontosabb első lövés' },
        acog_scope:        { mount: 'optic', crit: 0.12, dmg: 0.04, hit: 0.12, kinds: ['rifle', 'assault'], text: '+12% kritikus esély, +4% sebzés, PvP-ben sokkal pontosabb első lövés' },
        foregrip:          { mount: 'under', dmg: 0.03, steady: true, kinds: ['smg', 'shotgun', 'rifle', 'assault'], text: '+3% sebzés, és fáradtan is feleannyit romlik a célzásod' },
        angled_grip:       { mount: 'under', crit: 0.04, steady: true, kinds: ['smg', 'shotgun', 'rifle', 'assault'], text: '+4% kritikus esély, és fáradtan is feleannyit romlik a célzásod' },
        bipod:             { mount: 'under', dmg: 0.10, flee: -0.05, kinds: ['rifle', 'assault'], text: '+10% sebzés, de 5%-kal nehezebb elmenekülni' },
        laser_sight:       { mount: 'rail', crit: 0.04, hit: 0.05, kinds: ALL, text: '+4% kritikus esély, PvP-ben pontosabb első lövés' },
        weapon_light:      { mount: 'rail', flee: 0.08, kinds: ALL, text: 'elvakítod az ellenfelet: +8% esély a menekülésre' },
        ext_mag:           { mount: 'mag', ammoEvery: 3, kinds: ['pistol', 'smg', 'rifle', 'assault'], text: 'minden 3. lövés nem fogyaszt lőszert' },
        drum_mag:          { mount: 'mag', ammoEvery: 2, kinds: ['smg', 'assault'], text: 'minden 2. lövés nem fogyaszt lőszert (nehéz)' },
        speed_loader:      { mount: 'mag', ammoEvery: 3, kinds: ['revolver', 'shotgun'], text: 'minden 3. lövés nem fogyaszt lőszert' }
    };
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
    const SMG = ['submachine_ppsh', 'darazs_smg', 'szocske_smg', 'val_rifle'];
    const ASSAULT = ['ak47', 'm4a1_carbine', 'amd65', 'vihar_rifle', 'ordogszeker', 'rpk_machinegun', 'medve_lmg', 'sks_rifle', 'vasvarju_dmr', 'zx_karabely'];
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
        if (!g || !key || g.key !== key || !Array.isArray(g.parts)) return [];
        return g.parts.filter(k => UPGRADES[k]);
    }
    // a fegyverhely kiegészítői { mount: key } – a régi, egy kulcsos formát is érti
    function attachMap(player, slot) {
        const m = player && player.mods && player.mods[slot];
        if (!m) return {};
        if (typeof m === 'string') { const a = ATTACH[m]; return a ? { [a.mount]: m } : {}; }
        const out = {};
        Object.keys(MOUNTS).forEach(mt => { const k = m[mt]; if (typeof k === 'string' && ATTACH[k] && ATTACH[k].mount === mt) out[mt] = k; });
        return out;
    }
    function attachList(player, slot) { return Object.values(attachMap(player, slot)); }
    function allAttachments(player) { const out = []; SLOTS.forEach(s => out.push(...attachList(player, s))); return out; }
    function fits(attKey, kind) { const a = ATTACH[attKey]; return !!(a && kind && a.kinds.includes(kind)); }
    // egy fegyverhely összesített hatása (belső alkatrészek + kiegészítők)
    function fxOf(player, slot) {
        const out = { dmg: 0, crit: 0, wearSave: 0, weight: 1, hit: 0, quiet: false, ammoEvery: 0, flee: 0, steady: false };
        modsOf(player, slot).forEach(k => { const u = UPGRADES[k]; out.dmg += u.dmg || 0; out.crit += u.crit || 0; out.wearSave += u.wearSave || 0; if (u.weight) out.weight *= u.weight; if (u.steady) out.steady = true; });
        let aDmg = 0, aCrit = 0;
        attachList(player, slot).forEach(k => { const a = ATTACH[k]; aDmg += a.dmg || 0; aCrit += a.crit || 0; out.hit += a.hit || 0; out.flee += a.flee || 0;
            if (a.quiet) out.quiet = true; if (a.steady) out.steady = true; if (a.ammoEvery && (!out.ammoEvery || a.ammoEvery < out.ammoEvery)) out.ammoEvery = a.ammoEvery; });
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
        attachList(player, slot).forEach(k => { const it = itemDatabase && itemDatabase[k]; kg += (it && Number(it.weight)) || 0; });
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
            const map = attachMap(raw && { mods: raw }, s); if (Object.keys(map).length) out[s] = map;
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
    const api = { MAX_PARTS, DMG_CAP, UPGRADES, SLOTS, KIND_PARTS, MOUNTS, ATTACH, LEGACY, ATTACH_DMG_CAP, kindOf, stripParts, modsOf, fxOf, dmgMult, extraWeight, suffix, normalize,
        attachMap, attachList, allAttachments, fits, isQuiet, fleeBonus, normalizeMods };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') window.SurvivalGunsmith = api;
})(this);
