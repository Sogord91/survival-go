// shelter.js
// MENEDÉK (v0.1.12) – közös szabályok a kliensnek és a szervernek (mint az items.js és a buildings.js).
// - Egy játékosnak egy menedéke lehet: egy valódi épület a térképen. Mindenki látja.
// - A raktár tartalma a halál után is megmarad.
// - Az építmények szintenként fejleszthetők; egyszerre egy építkezés fut, valódi időben.
// - A betörés (raid) a PvP frissítéssel jön: csak szombaton és vasárnap 11:00–18:00 között lesz lehetséges.
(function (root) {
    const RANGE_METERS = 45;            // ilyen közel kell lenni a menedékhez (30 m + 15 m GPS-tűrés, mint a lootnál)
    const MOVE_COOLDOWN_DAYS = 7;       // ennyi időnként lehet máshová költözni
    const CLAIM_ITEM = 'shelter_kit';   // az elfoglaláshoz (és költözéshez) elfogy egy Menedékalapító Csomag
    const STASH_SLOTS = [70, 95, 120];  // a raktár mérete szintenként (0 = alap)
    const BED_REST_MULTIPLIER = 3;      // a fekhely mellett ennyiszer gyorsabban pihensz (1. szint; régi név)
    // v0.1.139: négyszintű fekhely – szintenként a pihenés (fáradtság) és a gyógyulás (élet) szorzója a rendes ütemhez képest.
    // A gyógyuláshoz elég, ha nem éhezel és nem szomjazol; a menedéknél kilépve is gyógyulsz (alvás otthon).
    const STOVE_REST = 1.3, STOVE_FUEL_HOURS = 2; // v0.1.153: kályha
    const BED_REST = [1, 3, 3, 4, 5], BED_HEAL = [0, 2, 3, 4, 6];
    const GENERATOR_REST_MULTIPLIER = 4.5; // fekhely + generátor (v0.1.34)
    const RAIN_EVERY_MS = 6 * 3600 * 1000, RAIN_MAX = 4, TRAP_DMG = 25;
    const RAID_WINDOW = { days: [6, 0], fromHour: 11, toHour: 18 }; // szombat, vasárnap 11–18 (a PvP-vel lép életbe)

    // Építmények. levels[0] = nincs megépítve; minden szint: név, alapanyag, építési idő (perc), szerkezeti pont,
    // és hogy melyik másik építmény milyen szintje kell hozzá (requires).
    const STRUCTURES = {
        wall: {
            name: 'Falak', tab: 'defense', icon: '🧱',
            levels: [
                { name: 'Nincs fal' },
                { name: 'Fa barakk', desc: 'Deszkafalak, deszkaajtó', req: { wall_planks: 6, timber_beam: 4, plank_door: 1, nails: 10 }, minutes: 30, hp: 300, img: 'SURV-1913_wall_plank_bundle' },
                { name: 'Fém falak', desc: 'Hullámlemez falak, megerősített ajtó', req: { corrugated_wall_panel: 6, timber_beam: 2, reinforced_door: 1, rusty_bolts: 10 }, minutes: 240, hp: 800, img: 'SURV-1962_corrugated_metal_wall_panel', requires: { wall: 1 } }
            ]
        },
        barricade: {
            name: 'Barikád', tab: 'defense', icon: '🪵',
            levels: [
                { name: 'Nincs barikád' },
                { name: 'Fa barikád', desc: 'Karók, deszkázott ablakok', req: { palisade_stake: 4, plywood_panel: 2, storm_shutter: 2 }, minutes: 20, hp: 150, img: 'SURV-1918_palisade_stake', requires: { wall: 1 } },
                { name: 'Fém barikád', desc: 'Lemezelt ablakok, szögesdrót', req: { corrugated_sheet: 4, iron_sheet: 2, barbed_wire: 1 }, minutes: 120, hp: 300, img: 'SURV-1939_corrugated_metal_roofing', requires: { wall: 2 } }
            ]
        },
        stash: {
            name: 'Raktár', tab: 'stash', icon: '📦',
            levels: [
                { name: 'Raktár (70 hely)' },
                { name: 'Ládákkal bővített raktár (95 hely)', desc: '+25 hely', req: { supply_crate: 1, nails: 5 }, minutes: 30, img: 'SURV-2201_wooden_supply_crate' },
                { name: 'Vasalt ládás raktár (120 hely)', desc: '+25 hely', req: { iron_banded_chest: 1, hinge_latch: 1 }, minutes: 120, img: 'SURV-2202_iron_banded_chest' }
            ]
        },
        bed: {
            name: 'Fekhely', tab: 'stations', icon: '🛏',
            levels: [
                { name: 'Nincs fekhely' },
                { name: 'Fekhely', desc: `Mellette ${BED_REST[1]}× gyorsabban pihensz és ${BED_HEAL[1]}× gyorsabban gyógyulsz (kilépve is)`, req: { wall_planks: 2, rag: 6 }, minutes: 20 },
                { name: 'Matracos ágy', desc: `${BED_REST[2]}× pihenés, ${BED_HEAL[2]}× gyógyulás`, req: { wall_planks: 2, rag: 8, coil_spring: 4, cotton_cord: 2 }, minutes: 45 },
                { name: 'Vaságy', desc: `${BED_REST[3]}× pihenés, ${BED_HEAL[3]}× gyógyulás`, req: { pipe: 4, rusty_bolts: 6, iron_sheet: 1, rag: 6 }, minutes: 90 },
                { name: 'Plüssborítású franciaágy', desc: `${BED_REST[4]}× pihenés, ${BED_HEAL[4]}× gyógyulás – a Zóna legkényelmesebb ágya`, req: { wall_planks: 4, coil_spring: 6, tanned_leather: 3, feather: 20, sewing_kit: 1 }, minutes: 180 }
            ]
        },
        // v0.1.142: közös menedék – minden lakótársnak külön fekhely kell (szintenként +1 lakótárs, legfeljebb 3)
        guestbed: {
            name: 'Lakótárs-fekhely', tab: 'stations', icon: '🛏',
            levels: [
                { name: 'Nincs lakótárs-fekhely' },
                { name: 'Pótágy (1 lakótárs)', desc: 'Egy barátod, párod vagy családtagod beköltözhet hozzád', req: { wall_planks: 3, rag: 8, nails: 6 }, minutes: 30, requires: { bed: 1 } },
                { name: 'Két pótágy (2 lakótárs)', desc: '+1 lakótárs', req: { wall_planks: 3, rag: 8, coil_spring: 4, cotton_cord: 2 }, minutes: 60, requires: { bed: 2 } },
                { name: 'Emeletes ágyak (3 lakótárs)', desc: '+1 lakótárs', req: { pipe: 4, rusty_bolts: 6, iron_sheet: 1, rag: 6 }, minutes: 120, requires: { bed: 3 } }
            ]
        },
        // v0.1.34: a "bp" szinthez előbb el kell olvasni a tervrajzot
        trap: {
            name: 'Csapdák', tab: 'defense', icon: '💥',
            levels: [
                { name: 'Nincs csapda' },
                { name: 'Konzervriasztó', desc: 'A zörgő konzervek figyelmeztetnek: a menedékednél az első lövés nehezebben talál el', req: { empty_can: 4, hemp_rope: 1 }, minutes: 15, img: 'new/bear_trap' },
                { name: 'Medvecsapda', desc: 'Aki a menedékednél rád támad, belelép: -25 élet', req: { bear_trap_part: 1, iron_chain: 1, rusty_bolts: 4 }, minutes: 60, img: 'new/bear_trap', requires: { trap: 1 }, bp: 'shelter:trap' }
            ]
        },
        rain: {
            name: 'Esővízgyűjtő', tab: 'stations', icon: '💧',
            levels: [
                { name: 'Nincs esővízgyűjtő' },
                { name: 'Esővízgyűjtő hordó', desc: '6 óránként 1 palack víz kerül a raktárba (legfeljebb 4 vár)', req: { rain_barrel: 1, pipe: 1, duct_tape: 1 }, minutes: 45, img: 'new/rain_barrel', bp: 'shelter:rain' }
            ]
        },
        generator: {
            name: 'Generátor', tab: 'stations', icon: '⚡',
            levels: [
                { name: 'Nincs generátor' },
                { name: 'Benzines generátor', desc: 'Áram a menedékben: a fekhely mellett még gyorsabban pihensz', req: { generator_part: 1, copper_wire: 3, gasoline_can: 1 }, minutes: 90, img: 'new/generator', requires: { bed: 1 }, bp: 'shelter:generator' }
            ]
        },
        // v0.1.35: barkácsasztal és olvasztókemence – a "station" receptek csak mellettük készülnek
        workbench: {
            name: 'Barkácsasztal', tab: 'stations', icon: '🔨',
            levels: [
                { name: 'Nincs barkácsasztal' },
                { name: 'Barkácsasztal', desc: 'Saját műhely otthon: nem kell a városba menned a műhelyes receptekhez. Ritka tervrajz kell hozzá', req: { wall_planks: 6, timber_beam: 3, nails: 20, iron_sheet: 2, steel_plate: 1, duct_tape: 2 }, minutes: 90, img: 'SURV-2201_wooden_supply_crate', bp: 'shelter:workbench' }
            ]
        },
        smelter: {
            name: 'Olvasztókemence', tab: 'stations', icon: '🔥',
            levels: [
                { name: 'Nincs olvasztókemence' },
                { name: 'Olvasztókemence', desc: 'Saját olvasztó otthon: nem kell a városba menned. Nagyon ritka tervrajz kell hozzá', req: { concrete_mix: 5, iron_sheet: 3, pipe: 3, metal_scrap: 10, steel_plate: 2 }, minutes: 180, img: 'SURV-2341_camp_cooking_hearth', requires: { workbench: 1 }, bp: 'shelter:smelter' }
            ]
        },
        // v0.1.94: kert – veteményes ágyások, üvegház, komposztáló (a növények: garden.js)
        garden: {
            name: 'Veteményes', tab: 'stations', icon: '🌱',
            levels: [
                { name: 'Nincs veteményes' },
                { name: 'Veteményes (2 ágyás)', desc: 'Magokat ültethetsz: kamilla, csalán, zöldségek, Zóna-növények', req: { wall_planks: 2, nails: 4 }, minutes: 30 },
                { name: 'Bővített veteményes (4 ágyás)', desc: '+2 ágyás', req: { wall_planks: 3, nails: 6, compost: 2 }, minutes: 60, requires: { garden: 1 } },
                { name: 'Nagy kert (6 ágyás)', desc: '+2 ágyás', req: { wall_planks: 4, nails: 8, compost: 4 }, minutes: 120, requires: { garden: 2 } }
            ]
        },
        greenhouse: {
            name: 'Üvegház', tab: 'stations', icon: '🪟',
            levels: [
                { name: 'Nincs üvegház' },
                { name: 'Üvegház', desc: '+2 ágyás, 25%-kal gyorsabb érés, és csak itt nő a ködvirág és a hullámliliom', req: { wall_planks: 4, glass_shards: 6, plastic_bottle: 6, duct_tape: 2 }, minutes: 180, requires: { garden: 1 }, bp: 'shelter:greenhouse' }
            ]
        },
        compost: {
            name: 'Komposztáló', tab: 'stations', icon: '🟤',
            levels: [
                { name: 'Nincs komposztáló' },
                { name: 'Komposztáló láda', desc: 'Romlott ételből és csontból trágya lesz (Barkács → Füvek és szerek, a menedéknél)', req: { wall_planks: 3, nails: 4 }, minutes: 20 }
            ]
        },
        // v0.1.93: szárító – a növények jobb aránnyal száradnak rajta (Barkács → Füvek és szerek, a menedéknél)
        dryer: {
            name: 'Szárító', tab: 'stations', icon: '🌿',
            levels: [
                { name: 'Nincs szárító' },
                { name: 'Szárítóállvány', desc: 'A növények itt jobb aránnyal száradnak: 2 friss csokorból lesz 1 szárított (hálón 3-ból)', req: { stick: 6, cotton_cord: 3, wall_planks: 1 }, minutes: 20 }
            ]
        },
        // v0.1.96: lepárló és laborasztal (Zóna-szerek 3. lépés) – tervrajzzal; a térképen is akad belőlük
        distiller: {
            name: 'Lepárló', tab: 'stations', icon: '🥃',
            levels: [
                { name: 'Nincs lepárló' },
                { name: 'Házi lepárló', desc: 'Kivonatok és a Keserű elixír (Barkács → Füvek és szerek, a menedéknél)', req: { cast_iron_pot: 1, copper_wire: 3, pipe: 2, glass_shards: 2 }, minutes: 60, bp: 'shelter:distiller' }
            ]
        },
        lab: {
            name: 'Laborasztal', tab: 'stations', icon: '🧪',
            levels: [
                { name: 'Nincs laborasztal' },
                { name: 'Laborasztal', desc: 'Cseppek, tabletták, injekciók (Barkács → Füvek és szerek, a menedéknél)', req: { wall_planks: 3, glass_vial: 6, radio_parts: 2, alcohol: 2, duct_tape: 2 }, minutes: 120, bp: 'shelter:lab' }
            ]
        },
        hearth: {
            name: 'Tűzhely', tab: 'stations', icon: '🔥',
            levels: [
                { name: 'Nincs tűzhely' },
                { name: 'Tábori tűzhely', desc: 'A menedéknél főzhetsz és forralhatsz gyufa nélkül', req: { iron_chain: 1, pipe: 1, iron_sheet: 1 }, minutes: 20, img: 'SURV-2341_camp_cooking_hearth' }
            ]
        },
        // v0.1.153: kályha (tűzifával fűt: a fekhely mellett gyorsabb pihenés és gyógyulás) és a kiállítóhelyek
        stove: {
            name: 'Kályha', tab: 'stations', icon: '🔥',
            levels: [
                { name: 'Nincs kályha' },
                { name: 'Öntöttvas kályha', desc: `Tűzifával fűt: a fekhely mellett +${Math.round((STOVE_REST - 1) * 100)}% pihenés és gyógyulás. ${STOVE_FUEL_HOURS} óránként 1 Tűzifa Köteget éget el (a raktárból vagy a hátizsákodból)`, req: { iron_sheet: 3, pipe: 2, rusty_bolts: 6, firewood: 3 }, minutes: 60, img: 'new/wood_stove', requires: { bed: 1 } }
            ]
        },
        trophy_shelf: {
            name: 'Trófeafal', tab: 'stations', icon: '🦌',
            levels: [
                { name: 'Nincs trófeafal' },
                { name: 'Trófeatartó falipolc', desc: 'Kiteheted a trófeáidat (Trófeák → Kiállítás)', req: { planed_plank: 4, nails: 12, resin_glue: 1 }, minutes: 40, img: 'new/wood_shelf' }
            ]
        },
        vitrine: {
            name: 'Vitrin', tab: 'stations', icon: '💍',
            levels: [
                { name: 'Nincs vitrin' },
                { name: 'Üveges vitrin', desc: 'Kiteheted az értéktárgyaidat (Trófeák → Kiállítás)', req: { planed_plank: 5, glass_shards: 8, hinge_latch: 1, resin_glue: 1 }, minutes: 60, img: 'new/wood_cabinet' }
            ]
        },
        curio_shelf: {
            name: 'Ritkaságpolc', tab: 'stations', icon: '📻',
            levels: [
                { name: 'Nincs ritkaságpolc' },
                { name: 'Gyűjtői polc', desc: 'Kiteheted a ritkaságaidat (Trófeák → Kiállítás)', req: { planed_plank: 3, nails: 10 }, minutes: 30, img: 'new/wood_shelf' }
            ]
        }
    };
    const STRUCTURE_KEYS = Object.keys(STRUCTURES);
    const STATIONS = { workshop: 'workbench', smelter: 'smelter', dryer: 'dryer', compost: 'compost', distiller: 'distiller', lab: 'lab' }; // recept "station" -> építmény
    const STATION_NAMES = { workshop: 'Barkácsasztal', smelter: 'Olvasztókemence', dryer: 'Szárító', compost: 'Komposztáló', distiller: 'Lepárló', lab: 'Laborasztal' };

    function maxLevel(key) { return STRUCTURES[key] ? STRUCTURES[key].levels.length - 1 : 0; }

    // A menedék aktuális állapota: a lejárt építkezés beszámítva (nem módosítja a bemenetet)
    function settle(shelter, now) {
        if (!shelter) return null;
        const s = { ...shelter, levels: { ...(shelter.levels || {}) } };
        if (s.build && s.build.until <= now) {
            s.levels[s.build.key] = Math.max(s.levels[s.build.key] || 0, s.build.level);
            s.build = null;
        }
        return s;
    }

    function level(shelter, key) { return (shelter && shelter.levels && shelter.levels[key]) || 0; }
    function bedRest(shelter) { return BED_REST[Math.min(level(shelter, 'bed'), BED_REST.length - 1)]; }
    function bedHeal(shelter) { return BED_HEAL[Math.min(level(shelter, 'bed'), BED_HEAL.length - 1)]; }
    const bedHealAt = (lv) => BED_HEAL[Math.min(Math.max(0, lv | 0), BED_HEAL.length - 1)];
    // v0.1.57: pénzért vett bővítés (+10 hely lépésenként) – a pénznek hasznos elfolyása
    const SPACE_STEP = 10, SPACE_PRICES = [300, 600, 1000, 1500, 2000]; // egységben (1 = 100 Ft): 30 000 – 200 000 Ft
    // v0.1.60: beépített tárolók (Tárolóláda +10, Fémszekrény +20, Páncélszekrény +30; fajtánként legfeljebb 2)
    const BOXES = { storage_crate: 10, metal_locker: 20, gun_safe: 30, tarp_crate: 40, army_chest: 60, wood_shelf: 20, wood_cabinet: 35 }, BOX_MAX = 3; // v0.1.152: +2 nagyobb fajta, fajtánként 3
    function boxSlots(shelter) { const b = (shelter && shelter.boxes) || {}; return Object.keys(BOXES).reduce((a, k) => a + BOXES[k] * Math.max(0, Math.min(BOX_MAX, Math.floor(b[k] || 0))), 0); }
    function stashSlots(shelter) { return STASH_SLOTS[Math.min(level(shelter, 'stash'), STASH_SLOTS.length - 1)] + SPACE_STEP * Math.max(0, Math.floor((shelter && shelter.space) || 0)) + boxSlots(shelter); }
    function spacePrice(shelter) { return SPACE_PRICES[Math.max(0, Math.floor((shelter && shelter.space) || 0))] || 0; }
    // építkezés azonnali befejezése: 300 Ft / hátralévő perc (legalább 500 Ft)
    function rushPrice(build, now) { return build && build.until > now ? Math.max(10, 10 * Math.ceil((build.until - now) / 60000)) : 0; } // v0.1.136: 1 000 Ft / perc (300 helyett)
    // Szerkezeti pont: a fal és a barikád együtt (a PvP-ben ezt kell lebontani)
    function structureHp(shelter) {
        const w = STRUCTURES.wall.levels[level(shelter, 'wall')].hp || 0;
        const b = STRUCTURES.barricade.levels[level(shelter, 'barricade')].hp || 0;
        return w + b;
    }

    // Megépíthető-e a következő szint (alapanyag nélkül): null = igen, különben az ok
    function buildBlocker(shelter, key, now, known) {
        const def = STRUCTURES[key];
        if (!def) return 'Ismeretlen építmény.';
        if (shelter.build && shelter.build.until > now) return 'Már folyik egy építkezés. Várd meg, amíg elkészül!';
        const next = level(shelter, key) + 1;
        if (next > maxLevel(key)) return 'Ez már a legmagasabb szint.';
        if (def.levels[next].bp && !(known || []).includes(def.levels[next].bp)) return 'Ehhez előbb el kell olvasnod a tervrajzát.';
        const reqs = def.levels[next].requires || {};
        for (const k of Object.keys(reqs)) {
            if (level(shelter, k) < reqs[k]) return `Előbb kell: ${STRUCTURES[k].levels[reqs[k]].name}.`;
        }
        return null;
    }

    // Raid-idő (a PvP-vel lép életbe): helyi idő szerint
    function isRaidTime(date) {
        const d = date || new Date();
        return RAID_WINDOW.days.includes(d.getDay()) && d.getHours() >= RAID_WINDOW.fromHour && d.getHours() < RAID_WINDOW.toHour;
    }

    // v0.1.142: ennyi lakótárs fér el (a lakótárs-fekhely szintje)
    const RESIDENT_MAX = 3;
    function residentSlots(shelter) { return Math.min(RESIDENT_MAX, level(shelter, 'guestbed')); }

    const api = { STOVE_REST, STOVE_FUEL_HOURS, RESIDENT_MAX, residentSlots, BOXES, BOX_MAX, boxSlots, SPACE_STEP, SPACE_PRICES, spacePrice, rushPrice, RANGE_METERS, MOVE_COOLDOWN_DAYS, CLAIM_ITEM, STASH_SLOTS, BED_REST_MULTIPLIER, BED_REST, BED_HEAL, bedRest, bedHeal, bedHealAt, GENERATOR_REST_MULTIPLIER, RAIN_EVERY_MS, RAIN_MAX, TRAP_DMG, RAID_WINDOW, STRUCTURES, STRUCTURE_KEYS, STATIONS, STATION_NAMES,
        maxLevel, settle, level, stashSlots, structureHp, buildBlocker, isRaidTime };

    if (typeof module !== 'undefined' && module.exports) module.exports = api; // szerver (Node.js)
    if (typeof window !== 'undefined') window.SurvivalShelter = api;          // böngésző
})(this);
