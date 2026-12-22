// books.js – KÖNYVEK (v0.1.97): olvasással tanulható, végleges kis bónuszok (halálkor elvesznek), ritka képességpont-könyvek,
// és magazinok (1 óráig ható kis bónusz). Az olvasás időbe telik, és közben nem kalandozhatsz el (a kezdőponttól 60 m-en belül
// kell maradni). A menedékben feleannyi ideig tart. Közös a kliensnek és a szervernek.
// A könyvek hatásai ugyanazok a kulcsok, mint a képességeké (skills.js), így a játék minden helyen magától számolja őket.
(function (root) {
    const READ_RANGE = 60;      // ennyi méteren belül kell maradni olvasás közben
    const SHELTER_FACTOR = 0.5; // a menedékben gyorsabb
    const SP_MAX = 3;           // képességpont-könyvből életenként legfeljebb ennyi
    const MAG_MIN = 60;         // a magazin hatása ennyi percig tart
    // kind: 'perk' (végleges bónusz), 'sp' (+1 képességpont), 'mag' (ideiglenes, elfogy)
    // fx: a hatás (skills.js kulcsai), text: a hatás leírása, min: olvasási idő percben, series: sorozat
    const BOOKS = {
        book_firstaid:   { kind: 'perk', name: 'Elsősegély Kézikönyv',      fx: { healPct: 0.05 },      text: '+5% gyógyulás kötszerből és gyógyszerből', min: 8,  loot: { medical: 0.4, hospital: 0.4, school: 0.2 } },
        book_survival:   { kind: 'perk', name: 'A Túlélés Kézikönyve',      fx: { needSave: 0.04 },     text: '4%-kal lassabban éhezel és szomjazol',       min: 10, loot: { culture: 0.25, military: 0.2, household: 0.08 } },
        book_mushroom:   { kind: 'perk', name: 'Gombász- és Füveskalauz',   fx: { gatherExtra: 0.1 },   text: '10% eséllyel +1 növény gyűjtéskor',          min: 8,  loot: { culture: 0.3, household: 0.08, farm: 0.1 } },
        book_hunter:     { kind: 'perk', name: 'Vadászok Évkönyve',         fx: { huntQuiet: 0.08 },    text: '8%-kal ritkábban neszel meg az állat',        min: 8,  loot: { sport: 0.25, farm: 0.15, culture: 0.1 } },
        book_angler:     { kind: 'perk', name: 'Horgászok Kézikönyve',      fx: { fishFast: 0.06 },     text: '6%-kal hamarabb jön a kapás',                 min: 8,  loot: { sport: 0.3, household: 0.05 } },
        book_locksmith:  { kind: 'perk', name: 'Lakatosmesterség',          fx: { pickSave: 0.1 },      text: '10% eséllyel nem kopik az álkulcs',           min: 10, loot: { hardware: 0.2, culture: 0.1 } },
        book_handyman:   { kind: 'perk', name: 'Ezermester',                fx: { toolSave: 0.05 },     text: '5% eséllyel nem kopik a szerszám barkácsoláskor', min: 10, loot: { hardware: 0.25, household: 0.06 } },
        book_mechanic:   { kind: 'perk', name: 'Autószerelők Könyve',       fx: { repairPct: 0.06 },    text: '+6% javítás',                                 min: 10, loot: { auto: 0.3, tools: 0.1 } },
        book_cookbook:   { kind: 'perk', name: 'Nagymama Receptjei',        fx: { foodPct: 0.05 },      text: '+5% az ételek és italok hatásából',          min: 8,  loot: { kitchen: 0.2, household: 0.1 } },
        book_garden:     { kind: 'perk', name: 'Kertészkönyv',              fx: { growFast: 0.05 },     text: '5%-kal gyorsabban érnek a növényeid',         min: 8,  loot: { farm: 0.3, household: 0.08, culture: 0.1 } },
        book_chemistry:  { kind: 'perk', name: 'Kémia Tankönyv',            fx: { brewDouble: 0.04 },   text: '4% eséllyel dupla adag szer',                 min: 12, loot: { school: 0.4, culture: 0.1 } },
        book_sleep:      { kind: 'perk', name: 'Az Alvás Tudománya',        fx: { restPct: 0.06 },      text: '+6% gyorsabb pihenés',                        min: 8,  loot: { medical: 0.2, culture: 0.15, hospital: 0.1 } },
        book_firearms:   { kind: 'perk', name: 'Fegyverismeret',            fx: { dmgRanged: 0.03 },    text: '+3% lőfegyver- és íjsebzés',                  min: 12, loot: { police: 0.25, military: 0.25 } },
        book_selfdef:    { kind: 'perk', name: 'Önvédelem',                 fx: { dmgMelee: 0.03 },     text: '+3% közelharci sebzés',                       min: 10, loot: { sport: 0.2, police: 0.15 } },
        book_orient:     { kind: 'perk', name: 'Tájékozódás és Térképolvasás', fx: { walkXp: 0.04 },    text: '+4% XP a sétáért',                            min: 10, loot: { school: 0.3, culture: 0.15, military: 0.1 } },
        book_gunsmith:   { kind: 'perk', name: 'Fegyverkovács Kézikönyv',   fx: { reinfW: 0.04 },       text: '+4% esély a fegyver fejlesztésére',             min: 14, loot: { military: 0.12, police: 0.12, hardware: 0.05 } }, // v0.1.155
        book_tailor:     { kind: 'perk', name: 'Szabó- és Bőrösmesterség',  fx: { reinfA: 0.04 },       text: '+4% esély a ruha és a táska fejlesztésére',     min: 12, loot: { culture: 0.12, household: 0.04 } }, // v0.1.155
        book_scout:      { kind: 'perk', name: 'Felderítők Kézikönyve',     fx: { emptySave: 0.03 },    text: '3%-kal ritkábban üres az épület',             min: 12, loot: { military: 0.25, police: 0.2 } },
        // sorozat: mind a 3 kötet után extra bónusz
        book_zone1:      { kind: 'perk', name: 'Zóna-kalauz I. – A Csend', series: 'zone', fx: { encounterSave: 0.02 }, text: '2%-kal ritkábban támadnak rád az épületekben', min: 10, loot: { culture: 0.12, hazmat: 0.15, military: 0.06 } },
        book_zone2:      { kind: 'perk', name: 'Zóna-kalauz II. – A Mutánsok', series: 'zone', fx: { encounterSave: 0.02 }, text: '2%-kal ritkábban támadnak rád az épületekben', min: 10, loot: { culture: 0.1, hazmat: 0.12, military: 0.06 } },
        book_zone3:      { kind: 'perk', name: 'Zóna-kalauz III. – A K-7', series: 'zone', fx: { encounterSave: 0.02 }, text: '2%-kal ritkábban támadnak rád az épületekben', min: 10, loot: { culture: 0.06, hazmat: 0.1, military: 0.05 } },
        // képességpont: nagyon ritka, főleg ládákból
        book_notes:      { kind: 'sp', name: 'Tapasztalt Túlélő Jegyzetei', text: '+1 képességpont (életenként legfeljebb 3 ilyen könyvből)', min: 20, loot: { military: 0.02, hazmat: 0.02, valuables: 0.01 } },
        // magazinok: elolvasva elfogynak (újságpapír marad), 1 óráig hatnak
        mag_hiking:      { kind: 'mag', name: 'Túrázó Magazin',            fx: { walkXp: 0.10 },       text: '1 óráig +10% XP a sétáért',                   min: 1,  loot: { sport: 1, smallgoods: 0.6, household: 0.3 } },
        mag_guns:        { kind: 'mag', name: 'Fegyver és Lőtér Magazin',  fx: { dmgRanged: 0.05 },    text: '1 óráig +5% lőfegyver-sebzés',                min: 1,  loot: { police: 0.6, smallgoods: 0.4, military: 0.3 } },
        mag_diy:         { kind: 'mag', name: 'Barkácsújság',              fx: { craftXp: 3 },         text: '1 óráig +3 XP minden barkácsolásért',          min: 1,  loot: { hardware: 1, smallgoods: 0.5, household: 0.3 } },
        mag_outdoor:     { kind: 'mag', name: 'Vadász és Horgász Magazin', fx: { huntQuiet: 0.1, fishFast: 0.1 }, text: '1 óráig ritkábban neszel meg az állat, és hamarabb kap a hal', min: 1, loot: { sport: 0.8, smallgoods: 0.5, farm: 0.3 } },
        mag_treasure:    { kind: 'mag', name: 'Régiségvadász Magazin',     fx: { emptySave: 0.05 },    text: '1 óráig 5%-kal ritkábban üres az épület',     min: 1,  loot: { culture: 0.8, smallgoods: 0.4 } },
        // v0.1.238: a lövészárok, a bányászat és a rejtett kincs esélyeit növelő magazinok
        mag_wartime:     { kind: 'mag', name: 'Hadtörténeti Magazin',      fx: { trenchLuck: 0.5 },    text: '1 óráig másfélszer akkora esély ritka leletre és régi fegyverre a lövészárokban', min: 1, loot: { culture: 0.6, military: 0.4, smallgoods: 0.3 } },
        mag_geology:     { kind: 'mag', name: 'Geológia Magazin',          fx: { oreLuck: 0.3 },       text: '1 óráig +30% esély a ritka ércekre, drágakőre és Hullámkőre', min: 1, loot: { school: 0.6, culture: 0.4, smallgoods: 0.3 } },
        mag_detector:    { kind: 'mag', name: 'Kincskereső Magazin',       fx: { cacheLuck: 0.3 },     text: '1 óráig gyakrabban jelez a fémkereső a rejtett kincsekre', min: 1, loot: { hardware: 0.5, sport: 0.4, smallgoods: 0.3 } },
        mag_quiet:       { kind: 'mag', name: 'Túlélő Hírlevél',           fx: { encounterSave: 0.08 }, text: '1 óráig 8%-kal ritkábban támadnak rád',       min: 1,  loot: { household: 0.4, smallgoods: 0.5, culture: 0.3 } }
    };
    const SERIES = { zone: { name: 'Zóna-kalauz', books: ['book_zone1', 'book_zone2', 'book_zone3'], fx: { maxHp: 10, searchFast: 0.05 }, text: 'Mind a 3 kötet: +10 max élet és 5%-kal gyorsabb átkutatás' } };

    function state(player) {
        const b = player && player.books;
        return {
            read: b && Array.isArray(b.read) ? b.read.filter(k => BOOKS[k] && BOOKS[k].kind === 'perk') : [],
            sp: b ? Math.max(0, Math.min(SP_MAX, Math.floor(Number(b.sp) || 0))) : 0,
            mag: b && b.mag && BOOKS[b.mag.key] && Number(b.mag.until) > 0 ? { key: b.mag.key, until: Number(b.mag.until) } : null,
            reading: b && b.reading && BOOKS[b.reading.key] ? b.reading : null
        };
    }
    function hasRead(player, key) { return state(player).read.includes(key); }
    function seriesDone(player, s) { const r = state(player).read; return SERIES[s].books.every(k => r.includes(k)); }
    // az összes könyvből (és a ható magazinból) származó hatás
    function fx(player, now) {
        const st = state(player), out = {};
        const add = (f) => Object.entries(f || {}).forEach(([k, v]) => { out[k] = (out[k] || 0) + v; });
        st.read.forEach(k => add(BOOKS[k].fx));
        Object.keys(SERIES).forEach(s => { if (seriesDone(player, s)) add(SERIES[s].fx); });
        if (st.mag && st.mag.until > (now || Date.now())) add(BOOKS[st.mag.key].fx);
        return out;
    }
    function readMs(key, atShelter) { const b = BOOKS[key]; return Math.round((b ? b.min : 5) * 60000 * (atShelter ? SHELTER_FACTOR : 1)); }

    const api = { BOOKS, SERIES, READ_RANGE, SHELTER_FACTOR, SP_MAX, MAG_MIN, state, hasRead, seriesDone, fx, readMs };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') window.SurvivalBooks = api;
})(this);
