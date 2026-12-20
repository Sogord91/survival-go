// shelter.js
// MENEDÉK (v0.1.12) – közös szabályok a kliensnek és a szervernek (mint az items.js és a buildings.js).
// - Egy játékosnak egy menedéke lehet: egy valódi épület a térképen. Mindenki látja.
// - A raktár tartalma a halál után is megmarad.
// - Az építmények szintenként fejleszthetők; egyszerre egy építkezés fut, valódi időben.
// - Betörés (v0.1.213, raid.js): szombaton és vasárnap 11:00–18:00 között.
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
                { name: 'Deszkafalak', desc: 'Deszkafalak, deszkaajtó (régi nevén Fa barakk)', req: { wall_planks: 6, timber_beam: 4, plank_door: 1, nails: 10 }, minutes: 30, hp: 300, img: 'SURV-1913_wall_plank_bundle' },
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
        // v0.1.213: riasztó – ha betörnek, a tulajdonos (és a lakótársak) azonnal értesítést kapnak
        alarm: {
            name: 'Riasztó', tab: 'defense', icon: '🚨',
            levels: [
                { name: 'Nincs riasztó' },
                { name: 'Riasztórendszer', desc: 'Ha betörnek a menedékedbe, azonnal értesítést kapsz a telefonodra (a lakótársaid is)', req: { radio_parts: 3, copper_wire: 2, aa_batteries: 2, car_battery: 1 }, minutes: 60, img: 'new/field_radio', requires: { wall: 1 } }
            ]
        },
        // v0.1.228: ŐRHELY – ide lehet őrt felvenni Kardos őrmestertől; offline betöréskor az őr véd (public/js/guard.js)
        guardpost: {
            name: 'Őrhely', tab: 'defense', icon: '🛡',
            levels: [
                { name: 'Nincs őrhely' },
                { name: 'Őrhely', desc: 'Egy felvett őr vigyáz a menedékre, amíg nem vagy a játékban. Fel kell szerelni, és etetni kell', req: { wall_planks: 4, rusty_bolts: 6, iron_sheet: 2, hemp_rope: 2 }, minutes: 90, img: 'drawn_tactical_helmet', requires: { wall: 1 } }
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
        // v0.1.178: EGYSZERŰ MUNKAPAD – tervrajz nélkül; a nagyobb famunkák, bútorok, táskák, sapkák, kesztyűk ezen készülnek (a Barkácsasztal is jó hozzájuk)
        bench: {
            name: 'Egyszerű munkapad', tab: 'stations', icon: '🪚',
            levels: [
                { name: 'Nincs munkapad' },
                { name: 'Egyszerű munkapad', desc: 'Két bakra fektetett gerenda: a nagyobb famunkák, bútorok, táskák, sapkák és kesztyűk ezen készülnek. Tervrajz nem kell hozzá', req: { wood_log: 2, nails: 10, hemp_rope: 1 }, minutes: 20, img: 'new/simple_bench' }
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
        // v0.1.163: BÚTOROK – egyszintes, külön tárolók; a bútor tárgyból állítod fel (barkácsolható vagy megtalálható)
        storage_sofa: { name: 'Ágyneműtartós Kanapé', tab: 'stash', furniture: true, icon: '🪑', levels: [{ name: 'Nincs ágyneműtartós kanapé' }, { name: 'Ágyneműtartós Kanapé (30 hely)', desc: 'Külön tároló a menedékben', req: { storage_sofa: 1 }, minutes: 10 }] },
        bookshelf: { name: 'Könyvespolc', tab: 'stash', furniture: true, icon: '🪑', levels: [{ name: 'Nincs könyvespolc' }, { name: 'Könyvespolc (25 hely)', desc: 'Külön tároló a menedékben', req: { bookshelf: 1 }, minutes: 10 }] },
        sideboard: { name: 'Kredenc', tab: 'stash', furniture: true, icon: '🪑', levels: [{ name: 'Nincs kredenc' }, { name: 'Kredenc (30 hely)', desc: 'Külön tároló a menedékben', req: { sideboard: 1 }, minutes: 10 }] },
        pantry_shelf: { name: 'Kamrapolc', tab: 'stash', furniture: true, icon: '🪑', levels: [{ name: 'Nincs kamrapolc' }, { name: 'Kamrapolc (35 hely)', desc: 'Külön tároló a menedékben', req: { pantry_shelf: 1 }, minutes: 10 }] },
        dresser: { name: 'Komód', tab: 'stash', furniture: true, icon: '🪑', levels: [{ name: 'Nincs komód' }, { name: 'Komód (30 hely)', desc: 'Külön tároló a menedékben', req: { dresser: 1 }, minutes: 10 }] },
        nightstand: { name: 'Éjjeliszekrény', tab: 'stash', furniture: true, icon: '🪑', levels: [{ name: 'Nincs éjjeliszekrény' }, { name: 'Éjjeliszekrény (15 hely)', desc: 'Külön tároló a menedékben', req: { nightstand: 1 }, minutes: 10 }] },
        pegboard: { name: 'Szerszámfal', tab: 'stash', furniture: true, icon: '🪑', levels: [{ name: 'Nincs szerszámfal' }, { name: 'Szerszámfal (20 hely)', desc: 'Külön tároló a menedékben', req: { pegboard: 1 }, minutes: 10 }] },
        metal_rack: { name: 'Fémpolc', tab: 'stash', furniture: true, icon: '🪑', levels: [{ name: 'Nincs fémpolc' }, { name: 'Fémpolc (35 hely)', desc: 'Külön tároló a menedékben', req: { metal_rack: 1 }, minutes: 10 }] },
        jar_shelf: { name: 'Befőttespolc', tab: 'stash', furniture: true, icon: '🪑', levels: [{ name: 'Nincs befőttespolc' }, { name: 'Befőttespolc (35 hely)', desc: 'Külön tároló a menedékben', req: { jar_shelf: 1 }, minutes: 10 }] },
        storage_barrels: { name: 'Tárolóhordók', tab: 'stash', furniture: true, icon: '🪑', levels: [{ name: 'Nincs tárolóhordók' }, { name: 'Tárolóhordók (30 hely)', desc: 'Külön tároló a menedékben', req: { storage_barrels: 1 }, minutes: 10 }] },
        tarp_shelter: { name: 'Ponyvás Tároló', tab: 'stash', furniture: true, icon: '🪑', levels: [{ name: 'Nincs ponyvás tároló' }, { name: 'Ponyvás Tároló (25 hely)', desc: 'Külön tároló a menedékben', req: { tarp_shelter: 1 }, minutes: 10 }] },
        // v0.1.163: KÜLÖN TÁROLÓK – mindegyiknek saját helye van; bármit beletehetsz, a FELPAKOL a hozzá illőt teszi bele
        fridge: {
            name: 'Hűtő', tab: 'stash', icon: '🧊',
            levels: [
                { name: 'Nincs hűtő' },
                { name: 'Öreg hűtő (30 hely)', desc: 'Ételnek és italnak. Ha van Generátor, benne háromszor lassabban romlik az étel', req: { iron_sheet: 2, copper_wire: 2, duct_tape: 2, rusty_bolts: 6 }, alt: { old_fridge: 1 }, minutes: 45 },
                { name: 'Felújított hűtő (50 hely)', desc: '+20 hely', req: { iron_sheet: 3, copper_wire: 3, radio_parts: 1, rusty_bolts: 8 }, minutes: 90, requires: { fridge: 1 } },
                { name: 'Kétajtós hűtő (80 hely)', desc: '+30 hely', req: { steel_plate: 2, copper_wire: 4, radio_parts: 2, duct_tape: 3 }, minutes: 180, requires: { fridge: 2 } }
            ]
        },
        wardrobe: {
            name: 'Ruhásszekrény', tab: 'stash', icon: '🚪',
            levels: [
                { name: 'Nincs ruhásszekrény' },
                { name: 'Foltozott szekrény (40 hely)', desc: 'Ruháknak, cipőknek, táskáknak', req: { wall_planks: 4, nails: 10, hinge_latch: 1 }, alt: { locker_wardrobe: 1 }, minutes: 30 },
                { name: 'Gyalult szekrény (70 hely)', desc: '+30 hely', req: { planed_plank: 5, nails: 12, hinge_latch: 1, resin_glue: 1 }, minutes: 60, requires: { wardrobe: 1 } },
                { name: 'Kétajtós gardrób (100 hely)', desc: '+30 hely', req: { planed_plank: 8, timber_beam: 2, hinge_latch: 2, resin_glue: 2 }, minutes: 120, requires: { wardrobe: 2 } }
            ]
        },
        toolchest: {
            name: 'Szerszámosláda', tab: 'stash', icon: '🧰',
            levels: [
                { name: 'Nincs szerszámosláda' },
                { name: 'Szerszámosláda (40 hely)', desc: 'Szerszámoknak és alapanyagoknak', req: { iron_sheet: 2, rusty_bolts: 6, hinge_latch: 1 }, alt: { steel_toolchest: 1 }, minutes: 30 },
                { name: 'Fiókos szerszámkocsi (70 hely)', desc: '+30 hely', req: { iron_sheet: 3, steel_plate: 1, rusty_bolts: 8 }, minutes: 60, requires: { toolchest: 1 } },
                { name: 'Műhelyszekrény (100 hely)', desc: '+30 hely', req: { steel_plate: 3, iron_sheet: 2, hinge_latch: 2, rusty_bolts: 10 }, minutes: 120, requires: { toolchest: 2 } }
            ]
        },
        gunlocker: {
            name: 'Fegyverszekrény', tab: 'stash', icon: '🔫',
            levels: [
                { name: 'Nincs fegyverszekrény' },
                { name: 'Fegyverszekrény (30 hely)', desc: 'Fegyvereknek, lőszernek, kiegészítőknek, gránátoknak', req: { steel_plate: 2, iron_sheet: 2, hinge_latch: 1, rusty_bolts: 8 }, alt: { gun_cabinet: 1 }, minutes: 45 },
                { name: 'Zárható fegyverszekrény (50 hely)', desc: '+20 hely', req: { steel_plate: 3, iron_sheet: 2, rusty_bolts: 10 }, minutes: 90, requires: { gunlocker: 1 } },
                { name: 'Fegyverraktár (80 hely)', desc: '+30 hely', req: { steel_plate: 5, hinge_latch: 2, rusty_bolts: 12 }, minutes: 180, requires: { gunlocker: 2 } }
            ]
        },
        medcab: {
            name: 'Gyógyszeres szekrény', tab: 'stash', icon: '💊',
            levels: [
                { name: 'Nincs gyógyszeres szekrény' },
                { name: 'Falra szerelt szekrényke (30 hely)', desc: 'Kötszernek, gyógyszernek, szereknek', req: { wall_planks: 2, glass_shards: 2, hinge_latch: 1, nails: 6 }, alt: { medicine_cabinet: 1 }, minutes: 30 },
                { name: 'Üvegajtós szekrény (50 hely)', desc: '+20 hely', req: { planed_plank: 3, glass_shards: 4, hinge_latch: 1, resin_glue: 1 }, minutes: 60, requires: { medcab: 1 } },
                { name: 'Orvosi szekrény (70 hely)', desc: '+20 hely', req: { iron_sheet: 2, glass_shards: 4, hinge_latch: 1, rusty_bolts: 6 }, minutes: 120, requires: { medcab: 2 } }
            ]
        },
        woodshed: {
            name: 'Fatároló', tab: 'stash', icon: '🪵',
            levels: [
                { name: 'Nincs fatároló' },
                { name: 'Fatároló (60 hely)', desc: 'Tűzifának és faanyagnak. A kályha innen is fogyasztja a tűzifát', req: { wall_planks: 4, timber_beam: 2, nails: 10 }, minutes: 30 },
                { name: 'Fedett fatároló (100 hely)', desc: '+40 hely', req: { timber_beam: 3, corrugated_sheet: 2, nails: 12 }, minutes: 60, requires: { woodshed: 1 } },
                { name: 'Nagy fatároló (150 hely)', desc: '+50 hely', req: { timber_beam: 4, corrugated_sheet: 3, rusty_bolts: 8 }, minutes: 120, requires: { woodshed: 2 } }
            ]
        },
        shed: {
            name: 'Fészer', tab: 'stash', icon: '🛖',
            levels: [
                { name: 'Nincs fészer' },
                { name: 'Fészer (100 hely)', desc: 'Nagy, kinti tároló bármihez. Kint van: betörésnél ehhez férnek hozzá először', req: { wall_planks: 8, timber_beam: 4, nails: 20, corrugated_sheet: 2 }, minutes: 60 },
                { name: 'Bővített fészer (150 hely)', desc: '+50 hely', req: { wall_planks: 8, timber_beam: 4, corrugated_sheet: 4, hinge_latch: 2, nails: 20 }, minutes: 120, requires: { shed: 1 } },
                { name: 'Nagy fészer (200 hely)', desc: '+50 hely', req: { planed_plank: 10, timber_beam: 6, corrugated_sheet: 6, rusty_bolts: 12, hinge_latch: 2 }, minutes: 240, requires: { shed: 2 } }
            ]
        },
        container: {
            name: 'Szállítókonténer', tab: 'stash', icon: '📦',
            levels: [
                { name: 'Nincs konténer' },
                { name: 'Rozsdás konténer (150 hely)', desc: 'A legnagyobb kinti tároló. Kint van: betörésnél ehhez férnek hozzá először', req: { steel_plate: 6, iron_sheet: 8, rusty_bolts: 20, hinge_latch: 2 }, alt: { container_papers: 1 }, minutes: 120, requires: { shed: 1 } },
                { name: 'Felújított konténer (250 hely)', desc: '+100 hely', req: { steel_plate: 8, iron_sheet: 8, rusty_bolts: 24 }, minutes: 240, requires: { container: 1 } },
                { name: 'Dupla konténer (400 hely)', desc: '+150 hely', req: { steel_plate: 12, iron_sheet: 10, rusty_bolts: 30, hinge_latch: 2 }, minutes: 480, requires: { container: 2 } }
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
    const STATIONS = { workshop: 'workbench', bench: 'bench', smelter: 'smelter', dryer: 'dryer', compost: 'compost', distiller: 'distiller', lab: 'lab' }; // recept "station" -> építmény
    const STATION_NAMES = { workshop: 'Barkácsasztal', bench: 'Egyszerű munkapad', smelter: 'Olvasztókemence', dryer: 'Szárító', compost: 'Komposztáló', distiller: 'Lepárló', lab: 'Laborasztal' };
    // v0.1.178: a munkapados recept a Barkácsasztalnál is készül
    function hasStation(sh, station) { return level(sh, STATIONS[station]) >= 1 || (station === 'bench' && level(sh, 'workbench') >= 1); }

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
    // v0.1.163: külön tárolók – szintenkénti hely, és hogy a FELPAKOL mit tesz bele magától
    const BINS = {
        fridge: { caps: [0, 30, 50, 80], fits: (it) => it && ['food', 'drink', 'carcass'].includes(it.type) },
        wardrobe: { caps: [0, 40, 70, 100], fits: (it) => it && ['helmet', 'torso', 'legs', 'shoes', 'armor', 'backpack', 'gloves'].includes(it.type) },
        // a fegyvert, a gyógyszert és a szerszámot a BEPAKOL magától nem veszi el tőled (útközben kellhet) – csak oda teszi, ahol már van belőle
        gunlocker: { caps: [0, 30, 50, 80], fits: () => false, kind: 'fegyver, lőszer, kiegészítő, gránát' },
        medcab: { caps: [0, 30, 50, 70], fits: () => false, kind: 'kötszer, gyógyszer, szerek' },
        woodshed: { caps: [0, 60, 100, 150], fits: (it, k) => ['firewood', 'wood_log', 'stick', 'wall_planks', 'planed_plank', 'timber_beam'].includes(k) },
        toolchest: { caps: [0, 40, 70, 100], fits: (it) => it && ['material', 'mod'].includes(it.type) }, // a szerszámot kézzel teszed bele (a BEPAKOL nem veszi el a kezedből)
        storage_sofa: { caps: [0, 30], furniture: true, fits: () => false },
        bookshelf: { caps: [0, 25], furniture: true, fits: (it) => it && it.type === 'book' },
        sideboard: { caps: [0, 30], furniture: true, fits: (it) => it && ['food', 'drink'].includes(it.type) },
        pantry_shelf: { caps: [0, 35], furniture: true, fits: (it) => it && ['food', 'drink'].includes(it.type) },
        dresser: { caps: [0, 30], furniture: true, fits: (it) => it && ['helmet', 'torso', 'legs', 'shoes', 'armor', 'backpack', 'gloves'].includes(it.type) },
        nightstand: { caps: [0, 15], furniture: true, fits: () => false },
        pegboard: { caps: [0, 20], furniture: true, fits: () => false },
        metal_rack: { caps: [0, 35], furniture: true, fits: (it) => it && ['material', 'mod'].includes(it.type) },
        jar_shelf: { caps: [0, 35], furniture: true, fits: (it) => it && ['food', 'drink'].includes(it.type) },
        storage_barrels: { caps: [0, 30], furniture: true, fits: (it) => it && it.type === 'drink' },
        tarp_shelter: { caps: [0, 25], furniture: true, fits: (it, k) => ['firewood', 'wood_log', 'stick', 'wall_planks', 'planed_plank', 'timber_beam'].includes(k) },
        shed: { caps: [0, 100, 150, 200], fits: () => false },
        container: { caps: [0, 150, 250, 400], fits: () => false }
    };
    const BIN_KEYS = Object.keys(BINS);
    const FRIDGE_SLOW = 3; // ennyiszer lassabban romlik az étel a hűtőben (ha van Generátor)
    function binSlots(shelter, k) { if (k === 'stash' || !k) return stashSlots(shelter); const b = BINS[k]; return b ? b.caps[Math.min(level(shelter, k), b.caps.length - 1)] : 0; }
    function binList(shelter, k) { if (!shelter) return null; if (k === 'stash' || !k) return shelter.stash; if (!BINS[k]) return null; if (!shelter.bins) shelter.bins = {}; if (!Array.isArray(shelter.bins[k])) shelter.bins[k] = []; return shelter.bins[k]; }
    function fridgeCold(shelter) { return level(shelter, 'fridge') >= 1 && level(shelter, 'generator') >= 1; }
    // minden tároló listája (a raktárral együtt), a barkácshoz és az építéshez
    function allLists(shelter) { if (!shelter) return []; return [shelter.stash || []].concat(BIN_KEYS.map(k => (shelter.bins && Array.isArray(shelter.bins[k])) ? shelter.bins[k] : [])); }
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
            if (level(shelter, k) < reqs[k]) return `Előbb építsd meg: ${STRUCTURES[k].name} → ${STRUCTURES[k].levels[reqs[k]].name} (${reqs[k]}. szint).`; // v0.1.173: a csoport neve is látszik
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

    const api = { BINS, BIN_KEYS, FRIDGE_SLOW, binSlots, binList, fridgeCold, allLists, STOVE_REST, STOVE_FUEL_HOURS, RESIDENT_MAX, residentSlots, BOXES, BOX_MAX, boxSlots, SPACE_STEP, SPACE_PRICES, spacePrice, rushPrice, RANGE_METERS, MOVE_COOLDOWN_DAYS, CLAIM_ITEM, STASH_SLOTS, BED_REST_MULTIPLIER, BED_REST, BED_HEAL, bedRest, bedHeal, bedHealAt, GENERATOR_REST_MULTIPLIER, RAIN_EVERY_MS, RAIN_MAX, TRAP_DMG, RAID_WINDOW, STRUCTURES, STRUCTURE_KEYS, STATIONS, STATION_NAMES, hasStation,
        maxLevel, settle, level, stashSlots, structureHp, buildBlocker, isRaidTime };

    if (typeof module !== 'undefined' && module.exports) module.exports = api; // szerver (Node.js)
    if (typeof window !== 'undefined') window.SurvivalShelter = api;          // böngésző
})(this);
