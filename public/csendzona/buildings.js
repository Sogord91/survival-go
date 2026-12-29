// buildings.js
// KÖZÖS épület-adatok a kliensnek és a szervernek (mint az items.js és a stats.js).
// - BUILDING_TYPES: megjelenés (ikon, szín) és játékmenet (mi található benne, mennyire üres, mennyire veszélyes)
// - classifyBuilding(tags): OSM címkékből épülettípus. A SZERVER is ezt futtatja a saját OSM-lekérdezésén,
//   így a kliens nem tudja egy kisboltra ráfogni, hogy katonai bázis.
(function (root) {
    // groups:    loot-csoportok; az items.js "loot" mezője ezekre hivatkozik (pl. loot: { grocery: 10, household: 2 })
    // empty:     esély, hogy az épület üres
    // encounter: esély, hogy ellenséggel találkozol bent
    const BUILDING_TYPES = {
        'Élelmiszerbolt':                                { icon: '🛒', color: '#10b981', groups: ['grocery', 'drinks'], empty: 0.40, encounter: 0.05 },
        'Kisbolt / Trafik':                              { icon: '🏪', color: '#14b8a6', groups: ['grocery', 'drinks', 'smallgoods'], empty: 0.40, encounter: 0.05 },
        'Barkácsáruház':                                 { icon: '🛠️', color: '#d97706', groups: ['hardware', 'tools'], empty: 0.40, encounter: 0.05 },
        'Étterem / Kávézó / Fagyizó / Csárda':           { icon: '☕', color: '#ec4899', groups: ['kitchen', 'drinks'], empty: 0.40, encounter: 0.05 },
        // v0.1.53: bank (a számlán lévő pénz halál után is megmarad) és piac (mindig van kereskedő); nincs bennük ellenség
        'Bank / Pénzintézet':                            { icon: '🏦', color: '#3b6e8f', groups: ['office', 'valuables'], empty: 0.55, encounter: 0, bank: true },
        'Pénzautomata (ATM)':                            { icon: '🏧', color: '#3b6e8f', groups: [], empty: 1, encounter: 0, atm: true }, // v0.1.161: be- és kifizetés, utalás; a sérült feltörhető
        'Piac / Vásárcsarnok':                           { icon: '🛒', color: '#5d8a3a', groups: ['grocery', 'farm', 'smallgoods'], empty: 0.45, encounter: 0 },
        'Benzinkút / Kút':                               { icon: '⛽', color: '#dc2626', groups: ['drinks', 'smallgoods', 'auto'], empty: 0.40, encounter: 0.05 },
        'Kocsma / Pub / Söröző':                         { icon: '🍺', color: '#f97316', groups: ['drinks', 'kitchen'], empty: 0.40, encounter: 0.05, stations: ['distiller'] },
        'Gyógyszertár':                                  { icon: '💊', color: '#ef4444', groups: ['medical'], empty: 0.40, encounter: 0.05, stations: ['lab'] },
        'Kórház':                                        { icon: '🏥', color: '#dc2626', groups: ['medical', 'hospital'], empty: 0.50, encounter: 0.10, stations: ['lab'] },
        'Rendőrség':                                     { icon: '🛡️', color: '#3b82f6', groups: ['police', 'office'], empty: 0.50, encounter: 0.10 },
        'Tűzoltóság':                                    { icon: '🚒', color: '#f97316', groups: ['fire', 'tools'], empty: 0.50, encounter: 0.05 },
        'Katonai bázis':                                 { icon: '⭐', color: '#b91c1c', groups: ['military'], empty: 0.50, encounter: 0.20 },
        'Kormányzati Bunker / Óvóhely':                  { icon: '☢️', color: '#7f1d1d', groups: ['military', 'hazmat', 'grocery'], empty: 0.50, encounter: 0.20 },
        'Elhagyatott Katonai Ellenőrzőpont / Blokád':    { icon: '🚧', color: '#b45309', groups: ['military'], empty: 0.55, encounter: 0.15 },
        'Katasztrófavédelmi / Vegyvédelmi Központ':      { icon: '☣️', color: '#047857', groups: ['hazmat', 'medical'], empty: 0.50, encounter: 0.15, stations: ['lab'] },
        'Iskola / Óvoda':                                { icon: '🏫', color: '#0ea5e9', groups: ['office', 'household', 'school'], noGuns: true, empty: 0.50, encounter: 0.05 },
        'Könyvtár':                                      { icon: '📚', color: '#8b5cf6', groups: ['office', 'culture'], empty: 0.55, encounter: 0.05 },
        'Templom / Kápolna':                             { icon: '⛪', color: '#eab308', groups: ['culture', 'valuables', 'church'], empty: 0.55, encounter: 0.02 },
        'Kolostor / Apátság':                            { icon: '⛪', color: '#ca8a04', groups: ['culture', 'kitchen', 'valuables', 'church'], empty: 0.55, encounter: 0.02 },
        'Városháza / Polgármesteri Hivatal':             { icon: '🏛️', color: '#6366f1', groups: ['office', 'valuables'], empty: 0.50, encounter: 0.05 },
        'Múzeum / Kiállítóterem':                        { icon: '🏛️', color: '#a855f7', groups: ['culture', 'valuables', 'museum'], empty: 0.55, encounter: 0.05 },
        'Bíróság / Ügyvédi Iroda':                       { icon: '⚖️', color: '#4f46e5', groups: ['office', 'valuables'], empty: 0.55, encounter: 0.05 },
        'Mozi / Színház / Művelődési Ház':               { icon: '🎭', color: '#db2777', groups: ['culture', 'smallgoods'], empty: 0.55, encounter: 0.05 },
        'Elhagyatott raktár':                            { icon: '🏭', color: '#f59e0b', groups: ['warehouse', 'hardware'], empty: 0.50, encounter: 0.05 },
        'Ipari létesítmény / Gyár':                      { icon: '⚙️', color: '#7c2d12', groups: ['industrial', 'hardware'], empty: 0.50, encounter: 0.05, stations: ['distiller', 'workshop', 'smelter'] },
        'Autószerviz / Gumis':                           { icon: '🔧', color: '#b45309', groups: ['auto', 'tools'], empty: 0.40, encounter: 0.05, stations: ['workshop'] },
        'Autóbontó / Roncstelep':                        { icon: '🚗', color: '#78716c', groups: ['auto', 'scrap'], empty: 0.50, encounter: 0.05, stations: ['smelter'] },
        'Garázs':                                        { icon: '🚗', color: '#78716c', groups: ['auto', 'household', 'tools'], empty: 0.55, encounter: 0.05 },
        'Vasútállomás / Rendezőpályaudvar':              { icon: '🚂', color: '#374151', groups: ['industrial', 'smallgoods'], empty: 0.55, encounter: 0.05 },
        'Posta / Csomagátvevő pont':                     { icon: '📦', color: '#d97706', groups: ['office', 'smallgoods', 'warehouse'], empty: 0.50, encounter: 0.05 },
        'Mezőgazdasági Géptelep / Téesz':                { icon: '🚜', color: '#65a30d', groups: ['farm', 'tools', 'auto'], empty: 0.50, encounter: 0.05, stations: ['distiller', 'workshop'] },
        'Malom / Gabonasiló':                            { icon: '🌾', color: '#ca8a04', groups: ['farm'], empty: 0.55, encounter: 0.05 },
        'Állatfarm / Lovarda':                           { icon: '🐎', color: '#854d0e', groups: ['farm', 'kitchen'], empty: 0.55, encounter: 0.05 },
        'Víztorony / Vízmű':                             { icon: '💧', color: '#0284c7', groups: ['utility', 'drinks'], empty: 0.55, encounter: 0.05 },
        'Elektromos Alállomás / Trafóház':               { icon: '⚡', color: '#eab308', groups: ['utility', 'industrial'], empty: 0.55, encounter: 0.05 },
        'Romos ház':                                     { icon: '🏠', color: '#c9a66b', groups: ['household'], empty: 0.60, encounter: 0.05 },
        // v0.1.207: udvari melléképületek, mind külön: kevesebb, de jellegzetes zsákmány; lőfegyver nincs. art: a térképi kép (images/icons)
        'Fészer':                                        { icon: '🪚', art: 'shed', color: '#8a7a55', groups: ['tools', 'hardware', 'farm', 'shed'], noGuns: true,
                                                           onlyTypes: ['tool', 'material', 'weapon', 'gloves', 'shoes', 'food', 'drink'], empty: 0.68, encounter: 0.03 },
        'Kamra':                                         { icon: '🫙', art: 'pantry', color: '#8a7a55', groups: ['grocery', 'kitchen', 'farm', 'pantry'], noGuns: true,
                                                           onlyTypes: ['food', 'drink', 'material', 'tool'], empty: 0.68, encounter: 0.02 },
        'Ól':                                            { icon: '🥓', art: 'sty', color: '#8a7a55', groups: ['farm', 'sty'], noGuns: true,
                                                           onlyTypes: ['food', 'material', 'tool', 'weapon', 'gloves', 'shoes'], empty: 0.72, encounter: 0.06 },
        'Pajta':                                         { icon: '🌾', art: 'barn', color: '#8a7a55', groups: ['farm', 'tools', 'hardware', 'barn'], noGuns: true,
                                                           onlyTypes: ['tool', 'material', 'weapon', 'gloves', 'shoes', 'food', 'drink'], empty: 0.62, encounter: 0.04 },
        // v0.1.208: további valós épülettípusok az OSM building címkéje alapján (eddig mind romos háznak látszott)
        'Panelház / Társasház':                          { icon: '🏢', art: 'panel', color: '#a39577', groups: ['household', 'kitchen', 'smallgoods'], empty: 0.58, encounter: 0.06 },
        'Hétvégi ház / Nyaraló':                         { icon: '🏡', art: 'cabin', color: '#a39577', groups: ['household', 'beach', 'kitchen', 'drinks'], noGuns: true, empty: 0.64, encounter: 0.04 },
        'Lakókocsi':                                     { icon: '🚐', art: 'caravan', color: '#a39577', groups: ['household', 'grocery', 'smallgoods', 'caravan'], noGuns: true, empty: 0.68, encounter: 0.04 },
        'Kastély / Kúria':                               { icon: '🏰', art: 'manor', color: '#c2a046', groups: ['valuables', 'culture', 'museum', 'manor'], empty: 0.62, encounter: 0.06 },
        'Üvegház / Fóliasátor':                          { icon: '🌱', art: 'greenhouse', color: '#a3a33c', groups: ['farm', 'greenhouse'], noGuns: true,
                                                           onlyTypes: ['food', 'material', 'tool', 'gloves', 'shoes'], empty: 0.7, encounter: 0.03 },
        'Csónakház':                                     { icon: '⚓', art: 'boathouse', color: '#5b93b5', groups: ['beach', 'sport', 'hardware', 'boathouse'], noGuns: true, empty: 0.66, encounter: 0.04 },
        'Irodaház':                                      { icon: '💼', art: 'office', color: '#4f66a0', groups: ['office', 'smallgoods'], noGuns: true, empty: 0.6, encounter: 0.05 },
        'Bunker':                                        { icon: '🪖', art: 'bunker', color: '#c2702c', groups: ['military', 'hazmat', 'bunker'], empty: 0.8, encounter: 0.08 },
        'Szálloda / Hotel / Panzió':                     { icon: '🏨', color: '#9333ea', groups: ['household', 'kitchen', 'valuables'], empty: 0.50, encounter: 0.05 },
        'Motel / Kamionos pihenő':                       { icon: '🏨', color: '#793e75', groups: ['household', 'drinks', 'smallgoods'], empty: 0.50, encounter: 0.05 },
        'Sportcsarnok / Edzőterem':                      { icon: '🏋️', color: '#2563eb', groups: ['sport', 'drinks'], empty: 0.50, encounter: 0.05, gym: true },
        'Stadion / Futballpálya':                        { icon: '⚽', color: '#16a34a', groups: ['sport'], empty: 0.55, encounter: 0.05 },
        'Strand / Uszoda':                               { icon: '🏊', color: '#06b6d4', groups: ['sport', 'drinks', 'beach'], empty: 0.55, encounter: 0.05 },
        'Temető':                                        { icon: '⚰️', color: '#3f3f46', groups: ['cemetery', 'valuables'], empty: 0.60, encounter: 0.05 },
        // Boltok (v0.1.x): a diszkontok, plázák, ruha- és drogériaboltok eddig romos háznak látszottak.
        // onlyTypes: csak ezek a tárgyfajták eshetnek (a csoportok súlyával), hogy egy ruhaboltban ne legyen kalapács.
        'Diszkont / Áruház':                             { icon: '🛒', color: '#22c55e', groups: ['grocery', 'drinks', 'household', 'smallgoods'],
                                                           onlyTypes: ['food', 'drink', 'medicine', 'tool', 'material', 'backpack', 'torso', 'legs', 'shoes', 'gloves', 'helmet'], empty: 0.40, encounter: 0.05 },
        'Ruházati bolt':                                 { icon: '👕', color: '#e879f9', groups: ['household', 'sport', 'smallgoods'],
                                                           onlyTypes: ['torso', 'legs', 'shoes', 'gloves', 'helmet', 'backpack'], empty: 0.45, encounter: 0.05 },
        'Drogéria / Szépségbolt':                        { icon: '🧴', color: '#f472b6', groups: ['household', 'smallgoods', 'sport'],
                                                           onlyTypes: ['medicine', 'drink'], empty: 0.45, encounter: 0.05 },
        'Üzlet / Bolt':                                  { icon: '🏷️', color: '#a3a3a3', groups: ['smallgoods', 'household'],
                                                           onlyTypes: ['food', 'drink', 'medicine', 'tool', 'material', 'backpack', 'torso', 'legs', 'shoes', 'gloves', 'helmet', 'valuable', 'collectible', 'curio'], empty: 0.45, encounter: 0.05 },
        // lootRangeBonus: ennyivel messzebbről is átkutatható (nagy épület, nem kell bemenni)
        'Bevásárlóközpont / Pláza':                      { icon: '🏪', color: '#8b5cf6', groups: ['grocery', 'drinks', 'smallgoods', 'household', 'sport', 'medical'],
                                                           onlyTypes: ['food', 'drink', 'medicine', 'tool', 'material', 'backpack', 'torso', 'legs', 'shoes', 'gloves', 'helmet', 'valuable', 'collectible', 'curio'],
                                                           empty: 0.40, encounter: 0.10, lootRangeBonus: 20 },
        // Partnerhely (v0.1.51): valódi üzlet, amellyel együttműködünk. A zsákmányát és a kinézetét a partners.js adja
        // (az admin panelben állítható), ezért nincs loot-csoportja; nincs benne ellenség. A wikiben külön oldalon van.
        'Partnerhely':                                   { icon: '⭐', color: '#e8c35a', groups: [], empty: 0.25, encounter: 0, partner: true, hidden: true },
        // Saját ház (v0.1.146): a játékos rakta le, mert a térképen (OSM) nincs rajta a háza. Csak menedéknek jó, nem kutatható.
        'Saját ház':                                     { icon: '🏠', color: '#c9a66b', groups: [], empty: 1, encounter: 0, own: true, hidden: true }
    };

    // v0.1.141: bekerített (ipari) helyek – a Csapszegvágóval a kerítésen át messzebbről is átkutathatók, ha gyalog jöttél
    const FENCED_TYPES = ['Elhagyatott raktár', 'Ipari létesítmény / Gyár', 'Autóbontó / Roncstelep', 'Vasútállomás / Rendezőpályaudvar', 'Víztorony / Vízmű', 'Elektromos Alállomás / Trafóház',
        'Katonai bázis', 'Elhagyatott Katonai Ellenőrzőpont / Blokád', 'Katasztrófavédelmi / Vegyvédelmi Központ', 'Kormányzati Bunker / Óvóhely', 'Mezőgazdasági Géptelep / Téesz', 'Malom / Gabonasiló']; // v0.1.164: + katonai és mezőgazdasági telepek
    const FENCE_BONUS_M = 40;
    function isFenced(type) { return FENCED_TYPES.includes(type); }

    // Kiskereskedelmi típusok: ha egy sima épületben ilyen pont (bolt) van, az épület is ezt a típust kapja
    const RETAIL_TYPES = ['Élelmiszerbolt', 'Kisbolt / Trafik', 'Barkácsáruház', 'Diszkont / Áruház', 'Ruházati bolt',
        'Drogéria / Szépségbolt', 'Üzlet / Bolt', 'Bevásárlóközpont / Pláza', 'Gyógyszertár', 'Autószerviz / Gumis'];
    const MALL_TYPE = 'Bevásárlóközpont / Pláza';
    const MALL_MIN_SHOPS = 4; // ennyi bolt egy épületben = bevásárlóközpont

    // OSM bolt-címkék csoportjai
    const SHOP_DISCOUNT = ['discount', 'department_store', 'variety_store', 'wholesale'];
    const SHOP_FOOD = ['bakery', 'butcher', 'greengrocer', 'deli', 'pastry', 'confectionery', 'beverages', 'alcohol', 'wine',
        'tobacco', 'newsagent', 'cheese', 'dairy', 'frozen_food', 'seafood', 'coffee', 'tea'];
    const SHOP_CLOTHES = ['clothes', 'shoes', 'boutique', 'fashion', 'sports', 'outdoor', 'bag', 'fashion_accessories', 'second_hand', 'charity'];
    const SHOP_CHEMIST = ['chemist', 'cosmetics', 'beauty', 'perfumery', 'medical_supply', 'herbalist', 'health_food', 'drugstore'];

    const DEFAULT_TYPE = 'Romos ház';

    // v0.1.151: egy épület = egy tárgy (eddig: 1 tárgy 80%, 2 tárgy 17%, 3 tárgy 3%). Plusz tárgy csak képességből (Kincsvadász, Hulladékgyűjtő) és eseményből jöhet.
    const LOOT_COUNT_WEIGHTS = [[1, 100]];

    // Egyértelmű OSM azonosító: a node és a way azonosítók átfedhetnek, ezért a típus is benne van.
    function buildingId(element) {
        const prefix = element.type === 'way' ? 'w' : 'n';
        return `osm_${prefix}${element.id}`;
    }

    const ID_PATTERN = /^osm_([nw])(\d{1,15})$/;
    function parseBuildingId(id) {
        const m = typeof id === 'string' ? ID_PATTERN.exec(id) : null;
        return m ? { osmType: m[1] === 'w' ? 'way' : 'node', osmId: m[2] } : null;
    }

    // OSM címkék -> épülettípus (a régi map.js szabályai, változatlan sorrendben)
    function classifyBuilding(tags) {
        tags = tags || {};
        if (tags.shop === 'supermarket' || tags.shop === 'grocery') return 'Élelmiszerbolt';
        if (tags.shop === 'convenience' || tags.shop === 'kiosk' || tags.shop === 'general') return 'Kisbolt / Trafik';
        if (tags.shop === 'hardware' || tags.shop === 'doityourself' || tags.shop === 'houseware') return 'Barkácsáruház';
        if (tags.shop === 'car_repair' || tags.shop === 'tyres' || tags.shop === 'car_parts') return 'Autószerviz / Gumis';
        if (tags.shop === 'agrarian' || tags.shop === 'farm') return 'Mezőgazdasági Géptelep / Téesz';
        if (tags.shop === 'post' || tags.amenity === 'post_office') return 'Posta / Csomagátvevő pont';
        if (tags.shop === 'mall') return MALL_TYPE;
        if (SHOP_DISCOUNT.includes(tags.shop)) return 'Diszkont / Áruház';
        if (SHOP_FOOD.includes(tags.shop)) return 'Kisbolt / Trafik';
        if (SHOP_CLOTHES.includes(tags.shop)) return 'Ruházati bolt';
        if (SHOP_CHEMIST.includes(tags.shop)) return 'Drogéria / Szépségbolt';
        if (tags.shop === 'car') return 'Autószerviz / Gumis';
        if (['restaurant', 'cafe', 'ice_cream', 'fast_food'].includes(tags.amenity)) return 'Étterem / Kávézó / Fagyizó / Csárda';
        if (['pub', 'bar', 'nightclub'].includes(tags.amenity)) return 'Kocsma / Pub / Söröző';
        if (tags.tourism === 'museum') return 'Múzeum / Kiállítóterem';
        if (['cinema', 'theatre', 'arts_centre', 'community_centre'].includes(tags.amenity)) return 'Mozi / Színház / Művelődési Ház';
        if (tags.amenity === 'pharmacy') return 'Gyógyszertár';
        if (tags.amenity === 'hospital' || tags.amenity === 'clinic') return 'Kórház';
        if (tags.amenity === 'police') return 'Rendőrség';
        if (tags.amenity === 'fire_station') return 'Tűzoltóság';
        if (tags.military === 'bunker' || tags.bunker === 'yes') return 'Kormányzati Bunker / Óvóhely';
        if (tags.military === 'checkpoint' || tags.barrier === 'blockade') return 'Elhagyatott Katonai Ellenőrzőpont / Blokád';
        if (tags.military === 'danger_area' || tags.amenity === 'cbrn') return 'Katasztrófavédelmi / Vegyvédelmi Központ';
        if (tags.military) return 'Katonai bázis';
        if (['school', 'kindergarten', 'university', 'college'].includes(tags.amenity)) return 'Iskola / Óvoda';
        if (tags.amenity === 'library') return 'Könyvtár';
        if (tags.amenity === 'place_of_worship') {
            return (tags.religion === 'christian' && (tags.building === 'monastery' || tags.building === 'abbey'))
                ? 'Kolostor / Apátság' : 'Templom / Kápolna';
        }
        if (tags.amenity === 'townhall' || tags.amenity === 'public_building') return 'Városháza / Polgármesteri Hivatal';
        if (tags.amenity === 'court') return 'Bíróság / Ügyvédi Iroda';
        if (tags.building === 'warehouse' || tags.building === 'industrial') return 'Elhagyatott raktár';
        if (tags.industrial || tags.building === 'factory') return 'Ipari létesítmény / Gyár';
        if (tags.amenity === 'fuel') return 'Benzinkút / Kút';
        if (tags.amenity === 'bank') return 'Bank / Pénzintézet'; // v0.1.53
        if (tags.amenity === 'bureau_de_change') return 'Kisbolt / Trafik'; // v0.1.249: a pénzváltó nem bank (Pesten túl sok volt)
        if (tags.amenity === 'atm') return 'Pénzautomata (ATM)'; // v0.1.161
        if (tags.amenity === 'marketplace') return 'Piac / Vásárcsarnok';
        if (tags.building === 'garages' || tags.building === 'garage' || tags.amenity === 'parking') return 'Garázs';
        // v0.1.207: az udvari melléképületek külön típust kapnak
        if (/^(shed|hut)$/.test(tags.building || '')) return 'Fészer';
        if (/^(storage|outbuilding)$/.test(tags.building || '')) return 'Kamra';
        if (/^(sty|cowshed|farm_auxiliary)$/.test(tags.building || '')) return 'Ól';
        if (tags.building === 'barn') return 'Pajta';
        // v0.1.208: további valós típusok
        const bt = tags.building || '';
        if (bt === 'apartments' || (bt === 'residential' && Number(tags['building:levels']) >= 4)) return 'Panelház / Társasház';
        if (bt === 'cabin' || bt === 'bungalow') return 'Hétvégi ház / Nyaraló';
        if (bt === 'static_caravan') return 'Lakókocsi';
        if (bt === 'manor' || bt === 'castle' || tags.historic === 'manor' || tags.historic === 'castle') return 'Kastély / Kúria';
        if (bt === 'greenhouse') return 'Üvegház / Fóliasátor';
        if (bt === 'boathouse') return 'Csónakház';
        if (bt === 'office') return 'Irodaház';
        if (bt === 'bunker' || tags.military === 'bunker') return 'Bunker'; // v0.1.205: az egyes garázs (building=garage) is Garázs, nem romos ház
        if (tags.landuse === 'garages') return 'Autóbontó / Roncstelep';
        if (tags.railway === 'station' || tags.building === 'train_station') return 'Vasútállomás / Rendezőpályaudvar';
        if (tags.man_made === 'water_tower' || tags.utility === 'water') return 'Víztorony / Vízmű';
        if (tags.power === 'substation' || tags.building === 'transformer_tower') return 'Elektromos Alállomás / Trafóház';
        if (tags.building === 'windmill' || tags.man_made === 'windmill' || tags.building === 'silo') return 'Malom / Gabonasiló';
        if (['hotel', 'hostel', 'guest_house'].includes(tags.tourism)) return 'Szálloda / Hotel / Panzió';
        if (tags.tourism === 'motel') return 'Motel / Kamionos pihenő';
        if (tags.leisure === 'sports_centre' || tags.amenity === 'gym') return 'Sportcsarnok / Edzőterem';
        if (tags.leisure === 'stadium' || tags.pitch) return 'Stadion / Futballpálya';
        if (tags.leisure === 'water_park' || tags.amenity === 'swimming_pool') return 'Strand / Uszoda';
        if (tags.amenity === 'grave_yard' || tags.landuse === 'cemetery') return 'Temető';
        if (tags.landuse === 'farm' || tags.amenity === 'animal_shelter') return 'Állatfarm / Lovarda';
        // Bármilyen más bolt (műszaki, telefon, ajándék...) - a megszűnt bolt (vacant) marad romos ház
        if (tags.shop && tags.shop !== 'vacant' && tags.shop !== 'no') return 'Üzlet / Bolt';
        // Bolt-címke nélküli üzletépületek
        if (tags.building === 'supermarket') return 'Élelmiszerbolt';
        if (tags.building === 'kiosk') return 'Kisbolt / Trafik';
        if (tags.building === 'retail' || tags.building === 'commercial') return 'Üzlet / Bolt';
        // v0.1.207: ha csak az épület címkéje mondja meg, mi az (egyéb jelölés nélkül), az is számítson – eddig ezek romos háznak látszottak
        const BY_BUILDING = { church: 'Templom / Kápolna', chapel: 'Templom / Kápolna', cathedral: 'Templom / Kápolna', school: 'Iskola / Óvoda', kindergarten: 'Iskola / Óvoda',
            hospital: 'Kórház', water_tower: 'Víztorony / Vízmű', service: 'Elektromos Alállomás / Trafóház', transformer_tower: 'Elektromos Alállomás / Trafóház',
            stable: 'Állatfarm / Lovarda', hangar: 'Elhagyatott raktár', dormitory: 'Szálloda / Hotel / Panzió', hotel: 'Szálloda / Hotel / Panzió' };
        if (BY_BUILDING[tags.building]) return BY_BUILDING[tags.building];
        return DEFAULT_TYPE;
    }

    // Átveheti-e egy épület a benne lévő bolt típusát? Csak a "semmilyen" épület (romos ház, általános üzlet),
    // és csak ha nem lakóépület (egy panelház alján lévő bolttól a panel még nem lesz bolt).
    const ADOPT_BUILDINGS = ['yes', 'retail', 'commercial', 'supermarket', 'kiosk'];
    function canAdoptShop(type, tags) {
        if (type !== DEFAULT_TYPE && type !== 'Üzlet / Bolt') return false;
        return !!(tags && ADOPT_BUILDINGS.includes(tags.building));
    }

    // Egy épület típusa a benne lévő bolt-pontok alapján (shopTypes: a pontok típusai).
    // MALL_MIN_SHOPS vagy több bolt: bevásárlóközpont; egyébként a legjellemzőbb bolt típusa
    // (az általános "Üzlet / Bolt" csak akkor, ha nincs konkrétabb). Ha nincs bolt: null.
    function typeFromShops(shopTypes) {
        if (!shopTypes || shopTypes.length === 0) return null;
        if (shopTypes.length >= MALL_MIN_SHOPS) return MALL_TYPE;
        if (shopTypes.includes(MALL_TYPE)) return MALL_TYPE;
        const specific = shopTypes.filter(t => t !== 'Üzlet / Bolt');
        return specific.length ? specific[0] : shopTypes[0];
    }

    function isRetailType(type) { return RETAIL_TYPES.includes(type); }

    // Megjelenő név: típus + (OSM név, ha van)
    // --- TERÜLETHASZNÁLAT (v0.1.70) ---
    // Az iparterületen, a kereskedelmi övezetben stb. álló, közelebbről meg nem jelölt épület (building=yes, hangar, shed...)
    // ne romos ház legyen, hanem a területhez illő épület. Épületenként mindig ugyanaz (az azonosítóból sorsoljuk).
    const ZONE_LANDUSE = ['industrial', 'retail', 'commercial', 'railway', 'farmyard', 'military', 'construction', 'brownfield', 'garages'];
    const GENERIC_BUILDINGS = ['yes', 'hangar', 'shed', 'roof', 'service', 'storage_tank', 'manufacture', 'construction', 'ruins', 'barn', 'farm_auxiliary', 'outbuilding', 'commercial', 'retail', 'office', 'industrial'];
    const ZONE_MIX = {
        industrial: [['Elhagyatott raktár', 40], ['Ipari létesítmény / Gyár', 30], ['Autóbontó / Roncstelep', 10], ['Garázs', 10], ['Elektromos Alállomás / Trafóház', 5], ['Autószerviz / Gumis', 5]],
        brownfield: [['Ipari létesítmény / Gyár', 45], ['Elhagyatott raktár', 35], ['Autóbontó / Roncstelep', 20]],
        construction: [['Elhagyatott raktár', 50], ['Garázs', 30], ['Ipari létesítmény / Gyár', 20]],
        garages: [['Garázs', 80], ['Autóbontó / Roncstelep', 20]],
        retail: [['Üzlet / Bolt', 55], ['Diszkont / Áruház', 15], ['Ruházati bolt', 10], ['Élelmiszerbolt', 10], ['Elhagyatott raktár', 10]],
        commercial: [['Üzlet / Bolt', 40], ['Elhagyatott raktár', 25], ['Bíróság / Ügyvédi Iroda', 15], ['Autószerviz / Gumis', 10], ['Garázs', 10]],
        railway: [['Vasútállomás / Rendezőpályaudvar', 50], ['Elhagyatott raktár', 35], ['Elektromos Alállomás / Trafóház', 15]],
        farmyard: [['Mezőgazdasági Géptelep / Téesz', 45], ['Állatfarm / Lovarda', 35], ['Malom / Gabonasiló', 10], ['Garázs', 10]],
        military: [['Katonai bázis', 70], ['Elhagyatott Katonai Ellenőrzőpont / Blokád', 20], ['Kormányzati Bunker / Óvóhely', 10]]
    };
    function zoneEligible(type, tags) {
        if (type !== DEFAULT_TYPE) return false;
        const b = tags && tags.building;
        if (!b || !GENERIC_BUILDINGS.includes(b)) return false; // lakóház (house, residential, apartments...) marad
        return !(tags.shop || tags.amenity);
    }
    function zoneType(landuse, seed) {
        const mix = ZONE_MIX[landuse]; if (!mix) return null;
        let h = 2166136261; const s = String(seed); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
        let r = (h >>> 0) % 100;
        for (const [t, w] of mix) { if (r < w) return BUILDING_TYPES[t] ? t : null; r -= w; }
        return null;
    }

    function displayName(type, tags) {
        return tags && typeof tags.name === 'string' && tags.name ? `${type} (${tags.name})` : type;
    }

    // --- TÁVOLSÁG ---
    function haversine(aLat, aLng, bLat, bLng) {
        const R = 6371000;
        const rad = d => d * Math.PI / 180;
        const h = Math.sin(rad(bLat - aLat) / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(rad(bLng - aLng) / 2) ** 2;
        return 2 * R * Math.asin(Math.sqrt(Math.min(1, h)));
    }

    const MAX_BOUNDS_DIAGONAL_METERS = 10000; // ennél nagyobb (gyanús) területnél csak a középpont számít (egy nagy repülőtér is belefér)

    // Az OSM "bounds" (befoglaló téglalap) ellenőrzése és egységes formára hozása
    function cleanBounds(b) {
        if (!b || ![b.minlat, b.minlon, b.maxlat, b.maxlon].every(v => typeof v === 'number' && Number.isFinite(v))) return null;
        if (b.minlat > b.maxlat || b.minlon > b.maxlon) return null;
        if (haversine(b.minlat, b.minlon, b.maxlat, b.maxlon) > MAX_BOUNDS_DIAGONAL_METERS) return null;
        return { minlat: b.minlat, minlon: b.minlon, maxlat: b.maxlat, maxlon: b.maxlon };
    }

    // Egy Overpass elem helye. A pontoknak (node) saját koordinátájuk van; a vonalas elemeknél (way)
    // a lekérdezés "out bb" módban csak a befoglaló téglalapot adja, ilyenkor annak a közepét vesszük.
    // (Az Overpass "out" parancsában a center és a bb egymást kizárja: a kettő közül csak az utolsó érvényes.)
    function elementPosition(el) {
        if (!el) return null;
        if (typeof el.lat === 'number' && typeof el.lon === 'number') return { lat: el.lat, lng: el.lon };
        if (el.center && typeof el.center.lat === 'number' && typeof el.center.lon === 'number') {
            return { lat: el.center.lat, lng: el.center.lon };
        }
        const b = el.bounds;
        if (b && [b.minlat, b.minlon, b.maxlat, b.maxlon].every(v => typeof v === 'number' && Number.isFinite(v))) {
            return { lat: (b.minlat + b.maxlat) / 2, lng: (b.minlon + b.maxlon) / 2 };
        }
        return null;
    }

    // Távolság az épülettől: nagy létesítménynél (repülőtér, gyár) a SZÉLÉTŐL, egyébként a középpontjától.
    // Ha a játékos a területen belül van, 0.
    // v0.1.164: BEKERÍTETT TELEP – ha az épület egy telepen (gyár, katonai terület, rendezőpályaudvar…) áll, a telep kerítésétől mérünk,
    // így senkinek nem kell bemennie: elég a kerítés mellett, kívül állni. site: { minlat, minlon, maxlat, maxlon, poly: [[lat, lng], ...] }
    function cleanSite(st) {
        if (!st || !Array.isArray(st.poly) || st.poly.length < 3) return null;
        const poly = st.poly.filter(p => Array.isArray(p) && p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1])).slice(0, 80);
        if (poly.length < 3) return null;
        let minlat = 90, maxlat = -90, minlon = 180, maxlon = -180;
        poly.forEach(([a, b]) => { minlat = Math.min(minlat, a); maxlat = Math.max(maxlat, a); minlon = Math.min(minlon, b); maxlon = Math.max(maxlon, b); });
        if (haversine(minlat, minlon, maxlat, maxlon) > 6000) return null; // irreálisan nagy telep
        return { minlat, minlon, maxlat, maxlon, poly };
    }
    function inPolygon(lat, lng, poly) {
        let inside = false;
        for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
            const [yi, xi] = poly[i], [yj, xj] = poly[j];
            if ((yi > lat) !== (yj > lat) && lng < (xj - xi) * (lat - yi) / (yj - yi) + xi) inside = !inside;
        }
        return inside;
    }
    function distanceToSite(point, st) {
        if (inPolygon(point.lat, point.lng, st.poly)) return 0;
        const ky = 111320, kx = 111320 * Math.cos(point.lat * Math.PI / 180);
        let best = Infinity;
        for (let i = 0, j = st.poly.length - 1; i < st.poly.length; j = i++) {
            const ax = (st.poly[j][1] - point.lng) * kx, ay = (st.poly[j][0] - point.lat) * ky, bx = (st.poly[i][1] - point.lng) * kx, by = (st.poly[i][0] - point.lat) * ky;
            const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
            const t = L2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L2)) : 0;
            const cx = ax + t * dx, cy = ay + t * dy;
            best = Math.min(best, Math.sqrt(cx * cx + cy * cy));
        }
        return best;
    }
    function distanceToBuilding(point, building) {
        const st = building && building.site && isFenced(building.type) ? cleanSite(building.site) : null;
        if (st) return Math.min(distanceToSite(point, st), distanceToBuildingOnly(point, building));
        return distanceToBuildingOnly(point, building);
    }
    function distanceToBuildingOnly(point, building) {
        const b = building && cleanBounds(building.bounds);
        if (b) {
            const lat = Math.min(b.maxlat, Math.max(b.minlat, point.lat));
            const lng = Math.min(b.maxlon, Math.max(b.minlon, point.lng));
            return haversine(point.lat, point.lng, lat, lng);
        }
        return haversine(point.lat, point.lng, building.lat, building.lng);
    }

    // Átkutatási idő (másodperc) épülettípusonként: a kis házak gyorsak, a nagy létesítmények lassúak (v0.1.10, v0.1.10.3: felezve)
    const SEARCH_SECONDS_SMALL = 8;
    const SEARCH_SECONDS_MEDIUM = 15;
    const SEARCH_SECONDS_LARGE = 30;
    const SMALL_TYPES = ['Romos ház', 'Garázs', 'Fészer', 'Kamra', 'Ól', 'Pajta', 'Hétvégi ház / Nyaraló', 'Lakókocsi', 'Üvegház / Fóliasátor', 'Csónakház', 'Kisbolt / Trafik', 'Temető', 'Ruházati bolt', 'Drogéria / Szépségbolt', 'Üzlet / Bolt', 'Partnerhely'];
    const LARGE_TYPES = ['Kórház', 'Rendőrség', 'Tűzoltóság', 'Katonai bázis', 'Kormányzati Bunker / Óvóhely',
        'Elhagyatott Katonai Ellenőrzőpont / Blokád', 'Katasztrófavédelmi / Vegyvédelmi Központ', 'Elhagyatott raktár',
        'Ipari létesítmény / Gyár', 'Vasútállomás / Rendezőpályaudvar', 'Szálloda / Hotel / Panzió', 'Stadion / Futballpálya',
        'Mezőgazdasági Géptelep / Téesz', 'Kolostor / Apátság', 'Városháza / Polgármesteri Hivatal', 'Barkácsáruház',
        'Bevásárlóközpont / Pláza', 'Kastély / Kúria'];
    function searchSeconds(type) {
        if (SMALL_TYPES.includes(type)) return SEARCH_SECONDS_SMALL;
        if (LARGE_TYPES.includes(type)) return SEARCH_SECONDS_LARGE;
        return SEARCH_SECONDS_MEDIUM;
    }

    function typeInfo(type) {
        return BUILDING_TYPES[type] || BUILDING_TYPES[DEFAULT_TYPE];
    }
    // v0.1.47: a városi műhelyek és olvasztók (a jobb holmik itt készülnek), és az edzőtermek
    const STATION_LABELS = { workshop: 'Műhely', bench: 'Munkapad', smelter: 'Olvasztó', dryer: 'Szárító', compost: 'Komposztáló', distiller: 'Lepárló', lab: 'Labor' };
    function stationsOf(type) { return (BUILDING_TYPES[type] && BUILDING_TYPES[type].stations) || []; }
    function isGym(type) { return !!(BUILDING_TYPES[type] && BUILDING_TYPES[type].gym); }
    function stationTypes(station) { if (station === 'bench') station = 'workshop'; return Object.keys(BUILDING_TYPES).filter(t => stationsOf(t).includes(station)); } // v0.1.178: a munkapados recept a városi műhelyben is
    // Nem minden szerviz / gyár műhely: csak minden ~5. műhely és minden ~8. olvasztó (az épület azonosítójából, így mindig ugyanaz)
    const STATION_CHANCE = { workshop: 20, smelter: 12, distiller: 25, lab: 35 }; // százalék
    function idHash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
    // KERESKEDŐ (v0.1.53): a piacon mindig, néhány benzinkúton, pályaudvaron, plázában, motelben is (az azonosítóból)
    // v0.1.67: kisebb településeken is legyen kereskedő (városháza, boltok)
    const TRADER_CHANCE = { 'Piac / Vásárcsarnok': 100, 'Városháza / Polgármesteri Hivatal': 60, 'Bevásárlóközpont / Pláza': 40, 'Vasútállomás / Rendezőpályaudvar': 35, 'Diszkont / Áruház': 30,
        'Motel / Kamionos pihenő': 25, 'Barkácsáruház': 20, 'Benzinkút / Kút': 15, 'Élelmiszerbolt': 12, 'Kisbolt / Trafik': 10, 'Üzlet / Bolt': 10, 'Ruházati bolt': 10 };
    // v0.1.86: a kereskedőket a szerver jelöli ki, egymástól legalább TRADER_SPACING_M távolságra (egy faluban 1, kisvárosban 2-3,
    // nagyvárosban kerületenként 1-2). A kliens az épülettel együtt kapja (b.trader), a szerver a saját listájából tudja.
    const TRADER_SPACING_M = 2000;
    const TRADER_RANK = Object.keys(TRADER_CHANCE); // a sorrend a fontosság: piac, városháza, pláza, pályaudvar…
    const TRADER_IDS = new Set();
    function isTraderCandidate(b) { return !!(b && b.id && TRADER_CHANCE[b.type]); }
    function traderAt(b) { if (!b || !b.id) return false; if (b.trader !== undefined) return !!b.trader; return TRADER_IDS.has(b.id); }
    function isBank(type) { return !!(BUILDING_TYPES[type] && BUILDING_TYPES[type].bank); }
    // PÉNZAUTOMATA (v0.1.161): minden ötödik „sérült”: nem lehet vele bankolni, de szerszámmal feltörhető (az azonosítóból, mindenkinek ugyanaz)
    function isAtm(type) { return !!(BUILDING_TYPES[type] && BUILDING_TYPES[type].atm); }
    function atmBroken(b) { return !!(b && b.id && isAtm(b.type) && idHash('atm:' + b.id) % 100 < 20); }
    function isHospital(type) { return type === 'Kórház'; } // orvos (v0.1.57)
    const SERVICE_ZONE_METERS = 120; // a kereskedő körül biztonságos zóna (nincs PvP)
    const BANK_ZONE_METERS = 0;      // v0.1.249: a bank körül nincs biztonságos zóna (sűrű városban túl sok volt)
    const serviceZoneR = (b) => (b && isBank(b.type) ? BANK_ZONE_METERS : SERVICE_ZONE_METERS);
    function stationsAt(b) {
        if (!b || !b.id) return [];
        const list = stationsOf(b.type).filter(s => idHash(b.id + ':' + s) % 100 < (STATION_CHANCE[s] || 0));
        if (list.includes('workshop')) list.push('bench'); // v0.1.178
        return list;
    }

    // Súlyozott sorsolás: [[érték, súly], ...]
    function weightedPick(entries, random) {
        const total = entries.reduce((sum, e) => sum + e[1], 0);
        if (total <= 0) return null;
        let r = random() * total;
        for (const [value, weight] of entries) {
            r -= weight;
            if (r < 0) return value;
        }
        return entries[entries.length - 1][0];
    }

    // Egy épülettípus loot-táblája az items.js "loot" mezőiből: [[tárgykulcs, súly], ...]
    function lootTable(type, itemDatabase) {
        const info = typeInfo(type), groups = info.groups;
        const table = [];
        for (const key in itemDatabase) {
            const loot = itemDatabase[key].loot;
            if (!loot) continue;
            // pl. iskolában nincs lőfegyver és lőszer (v0.1.41)
            if (info.noGuns && (itemDatabase[key].reqAmmo || itemDatabase[key].type === 'ammo' || itemDatabase[key].type === 'throwable')) continue;
            // pl. ruhaboltban csak ruha (v0.1.x)
            if (info.onlyTypes && !info.onlyTypes.includes(itemDatabase[key].type)) continue;
            const weight = groups.reduce((sum, g) => sum + (Number(loot[g]) || 0), 0);
            if (weight > 0) table.push([key, weight]);
        }
        return table;
    }

    // Az épület átkutatásának eredménye: [{ key, count }, ...] (üres, ha nem találtál semmit).
    // A darabszám a tárgy "lootCount" mezőjéből jön (pl. lőszer 5-15), alapból 1.
    // opts.emptyFactor: az üres esély szorzója (pl. 0.5 győzelem után)
    // v0.1.52: valamivel kevesebb étel és ital az épületekben (a játékosok túl sokat találtak; a friss étel romlik is). A kiválasztott étel ennyi
    // eséllyel marad meg, különben az a hely üres – a többi zsákmány esélye nem változik. A partnerhelyek külön dobnak.
    const FOOD_KEEP = { food: 0.6, drink: 0.65 }; // v0.1.151: ritkább étel és ital (eddig 0.7 / 0.75)
    // v0.1.168: TÁJ SZERINTI ZSÁKMÁNY – az általános épületekben vidéken több falusi holmi (mezőgazdaság, szerszám, befőtt, fa),
    // kevesebb gyógyszer, lőszer és lőfegyver; városban több gyógyszer, elem, lőszer. Az össz-mennyiség (üres esély, darabszám) nem változik.
    const LAND_TYPES = ['Romos ház', 'Garázs', 'Panelház / Társasház', 'Hétvégi ház / Nyaraló', 'Lakókocsi', 'Kisbolt / Trafik', 'Üzlet / Bolt', 'Piac / Vásárcsarnok', 'Kocsma / Pub / Söröző', 'Motel / Kamionos pihenő', 'Szálloda / Hotel / Panzió'];
    const LAND_CORE = ['Romos ház', 'Garázs', 'Panelház / Társasház', 'Hétvégi ház / Nyaraló', 'Lakókocsi']; // a település sűrűségét a többi (nem lakó) épület száma adja
    function landTable(type, itemDatabase, land) {
        const table = lootTable(type, itemDatabase);
        if (!land || !LAND_TYPES.includes(type)) return table;
        const gun = (it) => it.type === 'ammo' || !!it.reqAmmo;
        const map = new Map(table);
        if (land === 'rural') {
            const base = table.reduce((a, [, w]) => a + w, 0) / Math.max(1, table.length);
            for (const key in itemDatabase) { // falusi holmi a tanyákról, téeszekből (fegyver és lőszer nélkül)
                const it = itemDatabase[key]; if (!it.loot || !it.loot.farm || gun(it) || it.plus) continue;
                map.set(key, (map.get(key) || 0) + Math.min(Number(it.loot.farm) || 0, base) * 0.5);
            }
        }
        return [...map].map(([key, w]) => {
            const it = itemDatabase[key] || {};
            let f = 1;
            if (land === 'rural') { if (it.type === 'medicine') f = 0.75; else if (gun(it)) f = 0.7; }
            else if (land === 'urban') {
                if (it.type === 'medicine') f = 1.3; else if (gun(it)) f = 1.25; else if (/batter/.test(key)) f = 1.3;
                // városban kevesebb a háztáji: állatos, kerti holmi, mag, virág, fa
                else if ((it.loot && it.loot.farm) || /^seed_|flower|herb|plant|wood|plank|branch|firewood|log_|timber|feed|egg|hay|straw/.test(key)) f = 0.5;
                else if (it.type === 'food') f = 0.9;
            }
            return [key, w * f];
        });
    }
    // v0.2: BÁRMI BÁRHOL – minden épületben bármelyik tárgy előfordulhat, csak az épületnek megfelelő eséllyel.
    // A saját lista adja a találatok zömét (a túl gyakori holmi súlya le van korlátozva, hogy ne mindig ugyanaz jöjjön),
    // mellé a rokon épületek tárgyai, ritkán bármi más, és nagyon ritkán a katonai/rendőrségi felszerelés.
    const MIX = {
        general: { own: 0.85, related: 0.12, other: 0.03 },   // lakóházak, általános boltok
        special: { own: 0.94, related: 0.05, other: 0.01 },   // szakboltok, intézmények: szigorúbb készlet
        rarePerFind: 0.00007,  // a ritka katonai holmi esélye egy találatban (kb. 0,004% átkutatásonként, ~45% üres mellett)
        capMult: 4             // a saját lista egy tárgyának súlya legfeljebb a medián négyszerese
    };
    const RELATED = {
        household: ['kitchen', 'culture', 'hardware', 'smallgoods', 'office', 'sport', 'pantry', 'tools'],
        kitchen: ['household', 'grocery', 'pantry', 'drinks'], grocery: ['kitchen', 'drinks', 'pantry', 'smallgoods'],
        drinks: ['grocery', 'kitchen'], smallgoods: ['grocery', 'household', 'office'], pantry: ['kitchen', 'grocery', 'farm'],
        hardware: ['tools', 'industrial', 'household', 'auto'], tools: ['hardware', 'industrial', 'auto'],
        industrial: ['hardware', 'tools', 'warehouse', 'scrap', 'utility'], warehouse: ['industrial', 'hardware', 'scrap'],
        scrap: ['industrial', 'auto', 'hardware'], auto: ['tools', 'hardware', 'scrap'], utility: ['industrial', 'hardware'],
        farm: ['pantry', 'tools', 'household', 'barn', 'shed', 'sty'], barn: ['farm', 'tools'], shed: ['farm', 'tools', 'hardware'], sty: ['farm'],
        greenhouse: ['farm', 'tools'], office: ['culture', 'smallgoods', 'household'], culture: ['office', 'household', 'school', 'museum'],
        school: ['culture', 'office', 'sport'], museum: ['culture', 'church'], church: ['culture', 'cemetery'], cemetery: ['church'],
        sport: ['household', 'medical'], medical: ['hospital', 'household'], hospital: ['medical', 'hazmat'], hazmat: ['hospital', 'industrial'],
        fire: ['tools', 'medical', 'hardware'], police: ['office', 'medical'], military: ['police', 'tools'], bunker: ['military', 'hazmat'],
        valuables: ['office', 'household'], caravan: ['household', 'kitchen'], boathouse: ['tools', 'sport'], beach: ['sport', 'drinks'], manor: ['household', 'culture', 'valuables']
    };
    const RARE_GROUPS = ['military', 'police', 'bunker', 'hazmat'];
    const RARE_TYPES = ['weapon', 'ammo', 'armor', 'torso', 'helmet', 'legs', 'gloves', 'shoes', 'attachment', 'throwable', 'backpack'];
    function isRareGear(it) { // csak veszélyes helyen terem, és felszerelés (fegyver, páncél, lőszer…)
        const gs = Object.keys(it.loot || {}).filter(g => Number(it.loot[g]) > 0);
        return gs.length > 0 && gs.every(g => RARE_GROUPS.includes(g)) && (RARE_TYPES.includes(it.type) || (it.tier || 0) >= 3);
    }
    const mixCache = new Map();
    function mixedTable(type, itemDatabase, land) {
        const ck = type + '|' + (land || '');
        if (mixCache.has(ck)) return mixCache.get(ck);
        const info = typeInfo(type);
        const own = (land ? landTable(type, itemDatabase, land) : lootTable(type, itemDatabase)).slice();
        if (!own.length) { mixCache.set(ck, own); return own; }
        const ws = own.map(([, w]) => w).sort((x, y) => x - y), cap = ws[Math.floor(ws.length / 2)] * MIX.capMult;
        const armed = (info.groups || []).some(g => ['military', 'police', 'bunker'].includes(g)); // v0.2: katonai helyeken kicsit több jobb fegyver
        const ownT = own.map(([k, w]) => { const it = itemDatabase[k] || {}; return [k, Math.min(w, cap) * (armed && it.type === 'weapon' && (it.tier || 1) >= 3 ? 1.1 : 1)]; });
        const T = ownT.reduce((a, [, w]) => a + w, 0);
        const cfg = LAND_TYPES.includes(type) ? MIX.general : MIX.special;
        const ownKeys = new Set(ownT.map(([k]) => k));
        const rel = new Set(); (info.groups || []).forEach(g => (RELATED[g] || []).forEach(x => rel.add(x)));
        const relP = [], othP = [], rareP = [];
        for (const key in itemDatabase) {
            if (ownKeys.has(key)) continue;
            const it = itemDatabase[key]; const loot = it && it.loot;
            if (!loot || it.plus || it.eventLoot) continue;
            const gun = it.reqAmmo || it.type === 'ammo' || it.type === 'throwable';
            if (info.noGuns && gun) continue;
            if (info.onlyTypes && gun) continue;
            const base = Object.keys(loot).reduce((a, g) => a + (Number(loot[g]) || 0), 0);
            if (!(base > 0)) continue;
            if (isRareGear(it)) { rareP.push([key, base]); continue; }
            const rw = [...rel].reduce((a, g) => a + (Number(loot[g]) || 0), 0);
            if (rw > 0) relP.push([key, rw]); else othP.push([key, base]);
        }
        const scale = (pool, share) => { const s = pool.reduce((a, [, w]) => a + w, 0); return s > 0 ? pool.map(([k, w]) => [k, w / s * T * share / cfg.own]) : []; };
        const table = ownT.concat(scale(relP, cfg.related), scale(othP, cfg.other), scale(rareP, MIX.rarePerFind));
        mixCache.set(ck, table);
        return table;
    }

    function rollLoot(type, itemDatabase, random, opts) {
        random = random || Math.random;
        const info = typeInfo(type);
        const table = opts && opts.mix === false ? (opts.land ? landTable(type, itemDatabase, opts.land) : lootTable(type, itemDatabase)) : mixedTable(type, itemDatabase, opts && opts.land); // v0.2: bármi bárhol
        const emptyFactor = opts && typeof opts.emptyFactor === 'number' ? opts.emptyFactor : 1;
        if (table.length === 0 || random() < info.empty * emptyFactor) return [];
        const picks = weightedPick(LOOT_COUNT_WEIGHTS, random);
        const found = [];
        for (let i = 0; i < picks; i++) {
            const key = weightedPick(table, random);
            const keep = FOOD_KEEP[itemDatabase[key].type];
            if (keep !== undefined && random() > keep) continue;
            if (itemDatabase[key].lootKeep && random() > itemDatabase[key].lootKeep) continue; // v0.1.165: túl gyakori holmi helyett inkább üres
            const range = itemDatabase[key].lootCount;
            const count = Array.isArray(range)
                ? range[0] + Math.floor(random() * (range[1] - range[0] + 1))
                : 1;
            found.push({ key, count });
        }
        return found;
    }

    // ===================== TÉRKÉPRÁCS (épületek betöltése négyzetenként) =====================
    // A világot kb. 200 x 200 méteres négyzetekre (cellákra) osztjuk. A kliens mindig a körülötte lévő
    // cellákat kéri, a szerver pedig cellánként tárolja az OSM-ből lekérdezett épületeket (gyorsítótár).
    // A cella azonosítója "sor_oszlop", pl. "26222_7054". Magyarország szélességén ~200 m x ~205 m.
    const CELL_LAT = 0.0018;
    const CELL_LNG = 0.0027;
    const CELL_ID_PATTERN = /^(-?\d{1,6})_(-?\d{1,6})$/;

    function cellOf(lat, lng) {
        return Math.floor(lat / CELL_LAT) + '_' + Math.floor(lng / CELL_LNG);
    }

    function parseCellId(id) {
        const m = typeof id === 'string' ? CELL_ID_PATTERN.exec(id) : null;
        if (!m) return null;
        const row = parseInt(m[1], 10), col = parseInt(m[2], 10);
        const south = row * CELL_LAT, west = col * CELL_LNG;
        if (south < -90 || south + CELL_LAT > 90 || west < -180 || west + CELL_LNG > 180) return null;
        return { row, col, south, west, north: south + CELL_LAT, east: west + CELL_LNG };
    }

    function cellCenter(id) {
        const c = parseCellId(id);
        return c ? { lat: (c.south + c.north) / 2, lng: (c.west + c.east) / 2 } : null;
    }

    // A cellák a ponttól legfeljebb "ring" távolságra (1 = a saját cella és a 8 szomszédja)
    function cellsAround(lat, lng, ring) {
        const row = Math.floor(lat / CELL_LAT), col = Math.floor(lng / CELL_LNG);
        const out = [];
        for (let dr = -ring; dr <= ring; dr++) {
            for (let dc = -ring; dc <= ring; dc++) out.push((row + dr) + '_' + (col + dc));
        }
        return out;
    }

    // Két cella távolsága cellában mérve (a szomszéd 1, az átlós szomszéd is 1)
    function cellDistance(a, b) {
        const ca = parseCellId(a), cb = parseCellId(b);
        if (!ca || !cb) return Infinity;
        return Math.max(Math.abs(ca.row - cb.row), Math.abs(ca.col - cb.col));
    }

    // v0.1.95: SZÍNCSALÁDOK a térképen – a hasonló helyek közös színt kapnak, hogy messziről is látsszon, mi az
    const FAMILIES = {
        // v0.1.100: tompa, „poros” színek (a játékosok szerint a v0.1.95 élénk színei nem illettek a Zónához)
        food:     { name: 'Élelem és ital',          color: '#6b9a45' },
        shop:     { name: 'Boltok és áruházak',      color: '#3f8c80' },
        medical:  { name: 'Orvosi',                  color: '#b34a3c' },
        military: { name: 'Katonai és veszélyes',    color: '#c2702c' },
        office:   { name: 'Hivatal, iskola, rend',   color: '#4f66a0' },
        money:    { name: 'Bank',                    color: '#86689e' },
        culture:  { name: 'Templom, kultúra, temető', color: '#c2a046' },
        industry: { name: 'Ipar, autó, közmű',       color: '#8e6b45' },
        farm:     { name: 'Mezőgazdaság',            color: '#a3a33c' },
        living:   { name: 'Lakóház és szállás',      color: '#a39577' },
        sport:    { name: 'Sport és strand',         color: '#5b93b5' }
    };
    const FAMILY_OF = {
        'Élelmiszerbolt': 'food', 'Kisbolt / Trafik': 'food', 'Étterem / Kávézó / Fagyizó / Csárda': 'food', 'Piac / Vásárcsarnok': 'food', 'Kocsma / Pub / Söröző': 'food', 'Diszkont / Áruház': 'food',
        'Ruházati bolt': 'shop', 'Drogéria / Szépségbolt': 'shop', 'Üzlet / Bolt': 'shop', 'Bevásárlóközpont / Pláza': 'shop', 'Posta / Csomagátvevő pont': 'shop', 'Barkácsáruház': 'shop',
        'Gyógyszertár': 'medical', 'Kórház': 'medical',
        'Katonai bázis': 'military', 'Kormányzati Bunker / Óvóhely': 'military', 'Elhagyatott Katonai Ellenőrzőpont / Blokád': 'military', 'Katasztrófavédelmi / Vegyvédelmi Központ': 'military',
        'Rendőrség': 'office', 'Tűzoltóság': 'office', 'Iskola / Óvoda': 'office', 'Könyvtár': 'office', 'Városháza / Polgármesteri Hivatal': 'office', 'Bíróság / Ügyvédi Iroda': 'office',
        'Bank / Pénzintézet': 'money', 'Pénzautomata (ATM)': 'money',
        'Templom / Kápolna': 'culture', 'Kolostor / Apátság': 'culture', 'Múzeum / Kiállítóterem': 'culture', 'Mozi / Színház / Művelődési Ház': 'culture', 'Temető': 'culture',
        'Elhagyatott raktár': 'industry', 'Ipari létesítmény / Gyár': 'industry', 'Autószerviz / Gumis': 'industry', 'Autóbontó / Roncstelep': 'industry', 'Garázs': 'industry', 'Vasútállomás / Rendezőpályaudvar': 'industry',
        'Benzinkút / Kút': 'industry', 'Víztorony / Vízmű': 'industry', 'Elektromos Alállomás / Trafóház': 'industry',
        'Mezőgazdasági Géptelep / Téesz': 'farm', 'Malom / Gabonasiló': 'farm', 'Állatfarm / Lovarda': 'farm', 'Fészer': 'farm', 'Kamra': 'farm', 'Ól': 'farm', 'Pajta': 'farm',
        'Romos ház': 'living', 'Saját ház': 'living', 'Panelház / Társasház': 'living', 'Hétvégi ház / Nyaraló': 'living', 'Lakókocsi': 'living', 'Kastély / Kúria': 'culture', 'Üvegház / Fóliasátor': 'farm', 'Csónakház': 'sport', 'Irodaház': 'office', 'Bunker': 'military', 'Szálloda / Hotel / Panzió': 'living', 'Motel / Kamionos pihenő': 'living',
        'Sportcsarnok / Edzőterem': 'sport', 'Stadion / Futballpálya': 'sport', 'Strand / Uszoda': 'sport'
    };
    function familyOf(type) { const k = FAMILY_OF[type] || 'living'; return { key: k, ...FAMILIES[k] }; }

    const api = {
        LAND_TYPES, LAND_CORE, landTable,
        BUILDING_TYPES, DEFAULT_TYPE, LOOT_COUNT_WEIGHTS, FENCED_TYPES, FENCE_BONUS_M, isFenced, cleanSite, inPolygon, distanceToSite,
        RETAIL_TYPES, MALL_TYPE, MALL_MIN_SHOPS, canAdoptShop, typeFromShops, isRetailType,
        buildingId, parseBuildingId, classifyBuilding, displayName, ZONE_LANDUSE, zoneEligible, zoneType, typeInfo, STATION_LABELS, stationsOf, stationsAt, isGym, stationTypes, TRADER_CHANCE, BANK_ZONE_METERS, serviceZoneR, traderAt, TRADER_IDS, TRADER_SPACING_M, TRADER_RANK, isTraderCandidate, idHash, isBank, isAtm, atmBroken, isHospital, SERVICE_ZONE_METERS, haversine, cleanBounds, elementPosition, distanceToBuilding,
        weightedPick, lootTable, mixedTable, MIX, rollLoot, searchSeconds,
        CELL_LAT, CELL_LNG, cellOf, parseCellId, cellCenter, cellsAround, cellDistance, FAMILIES, FAMILY_OF, familyOf
    };

    if (typeof module !== 'undefined' && module.exports) module.exports = api; // szerver (Node.js)
    if (typeof window !== 'undefined') window.SurvivalBuildings = api;         // böngésző
})(this);
