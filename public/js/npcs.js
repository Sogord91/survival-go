// npcs.js – NPC-K ÉS MEGBÍZÁSAIK (v0.1.110). Közös a kliensnek és a szervernek.
// Két fajta szereplő van:
//  - állandó: bizonyos helyeken (kocsma, kórház/gyógyszertár, kereskedő, tanya/piac, templom) mindenütt ott áll ugyanaz a figura;
//  - vándor: időnként felbukkan a közeledben (csak te látod), egy ideig vár, aztán továbbáll.
// Minden szereplőnek van egy történetszála (sorban jönnek a megbízások), az állandóknak utána ismétlődő megbízásaik is.
// Egy szereplőtől egyszerre egy megbízásod lehet. A lépések:
//  - bring: tárgyak átadása a megbízónak
//  - ev: valamit csinálsz a Zónában (kind: loot, win, hunt, skin, craft, cook, herb, fish, move); szűrők: groups (épület), enemies/animals, night
//  - visit: elmész egy másik helyre, ahol a megadott szereplő áll, legalább dist méterre attól, ahol a megbízást kaptad
// Az állandó szereplőnél a jutalomért vissza kell menni (bármelyik ilyen helyre), a vándor a végén magától odaadja.
(function (root) {
    const RANGE = 45;               // ennyire kell megközelíteni a helyet / a vándort (m)
    const REPEAT_HOURS = 20;        // az ismétlődő megbízások között ennyi idő telik el szereplőnként
    const WANDER = {
        MIN_LEVEL: 2,
        CHECK_MIN: 10,              // ilyen gyakran nézzük, jöjjön-e vándor
        CHANCE: 0.35,               // ennyi eséllyel bukkan fel egy-egy ellenőrzéskor
        PAUSE_H: [2, 4],            // egy vándor után ennyi óra szünet
        LIFETIME_MIN: 45,           // ennyi ideig vár rád
        DIST: [120, 350]            // ilyen messze bukkan fel tőled (m)
    };

    const PUB = ['Kocsma / Pub / Söröző', 'Étterem / Kávézó / Fagyizó / Csárda'];
    const DOC = ['Kórház', 'Gyógyszertár'];
    const FARM = ['Mezőgazdasági Géptelep / Téesz', 'Malom / Gabonasiló', 'Állatfarm / Lovarda', 'Piac / Vásárcsarnok'];
    const CHURCH = ['Templom / Kápolna', 'Kolostor / Apátság'];

    // where: melyik helyen áll (a kereskedő ott, ahol a térképen kereskedő van)
    const NPCS = {
        vendel: { name: 'Hordós Vendel', acc: 'Hordós Vendelt', to: 'Hordós Vendelhez', role: 'csapos', icon: '🍺', where: { types: PUB }, place: 'kocsmákban és csárdákban',
            hello: 'Na, egy új arc! Ülj le, de ne a pultra könyökölj, az még ragad. Ha dolgoznál, nekem mindig akad munkám.' },
        irma: { name: 'Fehérholló Irma', acc: 'Fehérholló Irmát', to: 'Fehérholló Irmához', role: 'doktornő', icon: '🩺', where: { types: DOC }, place: 'kórházakban és gyógyszertárakban',
            hello: 'Ha vérzel, ülj le. Ha nem, segíts: itt mindenből hiány van, csak a betegből nem.' },
        todor: { name: 'Vasmarok Tódor', acc: 'Vasmarok Tódort', to: 'Vasmarok Tódorhoz', role: 'kereskedő', icon: '💰', where: { trader: true }, place: 'a kereskedőknél',
            hello: 'Mindent veszek, mindent eladok. A megbízásaimért pedig jól fizetek, ha nem kérdezel sokat.' },
        ambrus: { name: 'Csendes Ambrus', acc: 'Csendes Ambrust', to: 'Csendes Ambrushoz', role: 'öreg vadász', icon: '🏹', where: { types: FARM }, place: 'tanyákon, géptelepeken és piacokon',
            hello: '...Lassan beszélj, elijeszted a vadat. Ha tudsz bánni a fegyverrel, akad dolgod nálam.' },
        szilvanusz: { name: 'Harangos Szilvánusz', acc: 'Harangos Szilvánuszt', to: 'Harangos Szilvánuszhoz', role: 'atya', icon: '🕯️', where: { types: CHURCH }, place: 'templomokban és kolostorokban',
            hello: 'Béke veled, vándor. A harang már nem szól, de az ajtó nyitva. Ha jó szándékkal jöttél, segíthetsz.' },
        // vándorok
        kincso: { name: 'Szélfútta Kincső', acc: 'Szélfútta Kincsőt', to: 'Szélfútta Kincsőhöz', role: 'menekült lány', icon: '🧣', wander: true,
            hello: 'Ne bánts! ...Bocsánat. Napok óta úton vagyok, az öcsémet keresem. Segítenél?' },
        barnabas: { name: 'Rozsdaszív Barnabás', acc: 'Rozsdaszív Barnabást', to: 'Rozsdaszív Barnabáshoz', role: 'sebesült katona', icon: '🪖', wander: true,
            hello: 'Állj! ...Jó, nem vagy fosztogató. Megsebesültem a kordonnál, és nem jutok messzire. Kell egy kis segítség.' },
        hamu: { name: 'A Hamuvándor', acc: 'a Hamuvándort', to: 'a Hamuvándorhoz', role: 'titokzatos öregember', icon: '🌫️', wander: true,
            hello: 'Láttalak már. Nem itt, nem most, de láttalak. A Zóna mesél, csak hallgatni kell. Akarsz hallani?' }
    };
    const FIXED = Object.keys(NPCS).filter(k => !NPCS[k].wander);
    const WANDERERS = Object.keys(NPCS).filter(k => NPCS[k].wander);

    // Megbízások. lvl: legalább ennyi szint kell; say: amit a megbízó mond; done: amit a végén mond
    // reward: { xp, money (1 = 100 Ft), items: { kulcs: db } }
    const STORY = {
        vendel: [
            { key: 'thirst', title: 'Száraz torok', lvl: 1, say: 'A kút befagyott, a vendégek meg inni akarnak. Hozz tiszta vizet és pár konzervet, a pult alól fizetek.',
              steps: [{ t: 'bring', items: { water_bottle: 3, canned_food: 2 } }], done: 'Na, ez az! Ezt megérdemled.', reward: { xp: 80, money: 60 } },
            { key: 'parcel', title: 'Csomag Tódornak', lvl: 2, say: 'Van egy csomagom Vasmarok Tódornak, a kereskedőnek. Ne nyisd ki, ne kérdezd, mi van benne. Vidd el valamelyik kereskedőhöz, legalább 800 méterre innen, aztán gyere vissza.',
              steps: [{ t: 'visit', npc: 'todor', dist: 800 }], done: 'Tódor üzent, hogy megjött. Megbízható vagy, ezt nem sokan mondhatják el magukról.', reward: { xp: 120, money: 100, items: { ammo_9mm: 10 } } },
            { key: 'cellar', title: 'Patkányok a pincében', lvl: 3, say: 'Valami lakik a pincében, és nem a macska. Takaríts ki a környéken: győzz le öt ellenséget, akárhol, csak ne errefelé szaporodjanak.',
              steps: [{ t: 'ev', kind: 'win', n: 5 }], done: 'Csend van odalent. Ezt a ládát egy katonától kaptam, neked jobban kell.', reward: { xp: 150, money: 80, items: { crate_survival: 1 } } },
            // v0.2: új megbízások (a Zóna 0.2 terve szerint, csak meglévő tárgyakból)
            { key: 'potatoes', title: 'Krumpli a levesbe', lvl: 2, say: 'A gulyáshoz krumpli kell, a pincében meg csak a hűlt helye. Hozz ötöt, a házak kamrájában és a tanyákon még akad.',
              steps: [{ t: 'bring', items: { potato: 5 } }], done: 'Ebből lesz a leves. Gyere vissza este, neked is jut egy tányér.', reward: { xp: 90, money: 50, items: { onion: 2, ground_paprika: 1 } } },
            { key: 'spirits', title: 'Három üveg', lvl: 3, say: 'Három különböző üveg kellene a pult mögé: egy vodka, egy pálinka és egy miseboros palack. Ne kérdezd, mire, a vendégek nem válogatósak, csak én.',
              steps: [{ t: 'bring', items: { vodka: 1, moonshine: 1, communion_wine: 1 } }], done: 'Szép gyűjtemény. A pálinkát persze megkóstolom, csak hogy tudjam, mit adok el.', reward: { xp: 130, money: 110 } },
            { key: 'milk', title: 'Friss tej', lvl: 4, say: 'A tanyákon még fejnek valamit. Hozz öt kanna friss tejet, mielőtt megsavanyodik. Túrós csuszát akarok csinálni, ha már a világ véget ért.',
              steps: [{ t: 'bring', items: { fresh_milk: 5 } }], done: 'Még langyos. Jó gyerek vagy.', reward: { xp: 150, money: 120, items: { sour_cream: 2 } } },
            { key: 'quietroad', title: 'Csendes út', lvl: 4, say: 'Valaki figyeli a kocsmát. Sétálj egy kilométert úgy, hogy közben senkivel nem keveredsz harcba. Ha mégis, kezdheted elölről. Csak így tudom meg, tiszta-e a környék.',
              steps: [{ t: 'ev', kind: 'move', n: 1000, noCombat: true, what: 'métert harc nélkül' }], done: 'Tiszta a környék. Akkor mégis csak a szomszéd macskája volt.', reward: { xp: 160, money: 100 } },
            { key: 'nine', title: 'Kilenc milliméter', lvl: 5, say: 'A pult alatt van egy pisztolyom, de üres. Hozz huszonöt 9x19-es töltényt, és nem felejtem el.',
              steps: [{ t: 'bring', items: { ammo_9mm: 25 } }], done: 'Így már nyugodtabban alszom. Ezt fogadd el tőlem.', reward: { xp: 200, money: 150, items: { crate_survival: 1 } } },
            { key: 'table', title: 'Egy rendes asztal', lvl: 5, say: 'Az utolsó asztalomat a múlt héten valaki szétverte egy másik ember fején. Csinálj nekem egy rendes kocsmaasztalt a műhelyedben. Deszka, gerenda, szög, ennyi kell.',
              steps: [{ t: 'bring', items: { tavern_table: 1 } }], done: 'Na, ez már asztal! Ezt nem töri el senki. Igyál egyet a ház kontójára.', reward: { xp: 220, money: 160, items: { moonshine: 1 } } },
            { key: 'sealed', title: 'A lepecsételt csomag', lvl: 6, give: { sealed_package: 1 }, say: 'Ezt a csomagot el kell vinni egy bankba. Messze innen, legalább két kilométerre. Ne bontsd fel, és ne kérdezd, mi van benne. Ha odaérsz, lépj be a bankba, és a csomag a helyére kerül.',
              steps: [{ t: 'ev', kind: 'bank', n: 1, minDist: 2000, need: 'sealed_package', what: 'Lepecsételt Csomagot egy bankba, legalább 2 km-re' }], done: 'Megérkezett. Jó. Akik megkapták, elégedettek. Én is.', reward: { xp: 260, money: 250, items: { crate_survival: 1 } } },
            { key: 'bandits', title: 'Banditák az úton', lvl: 6, say: 'A szállítóimat kirabolják az úton. Győzz le öt banditát, fosztogatót vagy zsoldost, hogy megtanulják, ki etet itt mindenkit.',
              steps: [{ t: 'ev', kind: 'win', n: 5, enemies: ['looter', 'bandit', 'mercenary', 'deserter', 'flame_merc'], what: 'banditát, fosztogatót vagy zsoldost' }], done: 'Megjött a szállítmány. A Zónában is van igazság, csak néha neked kell elhozni.', reward: { xp: 260, money: 200, items: { crate_tools: 1 } } }
        ],
        irma: [
            { key: 'bandages', title: 'Kötszerhiány', lvl: 1, say: 'Elfogyott a kötszer. Rongyból és tiszta alkoholból tudok csinálni, hozz nekem.',
              steps: [{ t: 'bring', items: { rag: 5, alcohol: 1 } }], done: 'Köszönöm. Fogd, ebből neked is jut.', reward: { xp: 80, money: 30, items: { bandage: 3, painkillers: 2 } } },
            { key: 'pharmacy', title: 'Gyógyszertári kör', lvl: 2, say: 'A környék gyógyszertáraiban és kórházaiban még maradhatott valami. Kutass át hármat közülük (gyógyszertár, kórház, de a plázák patikáiban is akad), és ami használható, tartsd meg, csak legyél óvatos.',
              steps: [{ t: 'ev', kind: 'loot', n: 3, groups: ['medical', 'hospital'], what: 'gyógyszertárat, kórházat vagy plázát' }], done: 'Ügyes vagy. Az ilyen kör többet ér, mint gondolnád.', reward: { xp: 120, money: 80, items: { antiseptic_wipes: 2 } } },
            { key: 'infected', title: 'A fertőzöttek', lvl: 4, say: 'A ghoulok egyre közelebb jönnek a kórházhoz. Győzz le hármat közülük, mielőtt valakit elkapnak.',
              steps: [{ t: 'ev', kind: 'win', n: 3, enemies: ['ghoul', 'hospital_ghoul', 'swamp_ghoul', 'riot_ghoul'], what: 'ghoult (bármilyen fajtát)' }], done: 'Ma éjjel nyugodtan alszanak a betegek. Ezt tedd el, egyszer még megmenti az életed.', reward: { xp: 200, money: 100, items: { medkit: 1, antirad_pills: 2 } } }
        ],
        todor: [
            { key: 'scrap', title: 'Ócskavas', lvl: 1, say: 'A fém most aranyat ér. Hozz fémhulladékot és csavart, jobb árat adok, mint bárki.',
              steps: [{ t: 'bring', items: { metal_scrap: 5, rusty_bolts: 5 } }], done: 'Rendben, áll az üzlet.', reward: { xp: 80, money: 90 } },
            { key: 'debtors', title: 'Rossz adósok', lvl: 3, say: 'Banditák tartoznak nekem, és nem akarnak fizetni. Győzz le hármat a fajtájukból: fosztogatót, banditát, zsoldost, szökevényt, mindegy.',
              steps: [{ t: 'ev', kind: 'win', n: 3, enemies: ['looter', 'bandit', 'mercenary', 'deserter', 'flame_merc', 'cordon_soldier'], what: 'banditát, fosztogatót, zsoldost vagy katonát' }], done: 'Híre megy, hogy velem nem érdemes kukoricázni. A részed.', reward: { xp: 150, money: 150 } },
            { key: 'longroad', title: 'A hosszú út', lvl: 5, say: 'Egy fontos szállítmányt kell eljuttatni egy másik kereskedőhöz, legalább 2 kilométerre innen. Gyalog, mert az autókat már mind kifosztották.',
              steps: [{ t: 'visit', npc: 'todor', dist: 2000 }], done: 'Megérkezett, hiánytalanul. Ritka az ilyen. Ezt a ládát magamnak tettem félre, de megérdemled.', reward: { xp: 220, money: 200, items: { crate_tools: 1 } } }
        ],
        ambrus: [
            { key: 'stew', title: 'Nyúlpörkölt', lvl: 1, say: 'Az öreg fogam már csak a puha húst bírja. Ejts el két nyulat vagy fácánt, a többit a bogrács elintézi.',
              steps: [{ t: 'ev', kind: 'hunt', n: 2, animals: ['rabbit', 'pheasant'], what: 'nyulat vagy fácánt' }], done: 'Szép lövések. Ezek a vesszők jobban repülnek, mint a boltiak.', reward: { xp: 80, money: 40, items: { arrow: 10 } } },
            { key: 'hides', title: 'Bőrök a télre', lvl: 2, say: 'Jön a fagy, a bundám meg lyukas. Nyúzz meg három vadat, a bőrt tartsd meg, csak tanuld meg rendesen csinálni.',
              steps: [{ t: 'ev', kind: 'skin', n: 3 }], done: 'Már nem úgy fogod a kést, mint egy hentesinas. Jó.', reward: { xp: 120, money: 80 } },
            { key: 'boars', title: 'A vaddisznók nyomában', lvl: 4, say: 'A vaddisznók és a mutáns kopók feltúrják a földeket. Ejts el kettőt közülük, mielőtt a falkák még közelebb jönnek.',
              steps: [{ t: 'ev', kind: 'hunt', n: 2, animals: ['boar', 'mutant_hound'], what: 'vaddisznót vagy mutáns kopót' }], done: 'Most már vadásznak hívnálak. Ez a láda a fiamé volt. Neki már nem kell.', reward: { xp: 200, money: 100, items: { crate_weapon: 1 } } }
        ],
        szilvanusz: [
            { key: 'candles', title: 'Gyertyák az oltárra', lvl: 1, say: 'Sötét van a templomban, és az emberek félnek a sötétben. Hozz gyertyát, ha találsz.',
              steps: [{ t: 'bring', items: { candle: 3 } }], done: 'Fény van. Ezt a szegényeknek gyűjtöttük, de neked is jár belőle.', reward: { xp: 80, money: 30, items: { canned_food: 2, bandage: 2 } } },
            { key: 'souls', title: 'Nyugtalan lelkek', lvl: 3, say: 'Éjjelente árnyak járnak a temető körül. Győzz le hármat a sötét teremtményekből: árnyékot, ghoult, ködlényt vagy szektást.',
              steps: [{ t: 'ev', kind: 'win', n: 3, enemies: ['shade', 'fogling', 'ghoul', 'prophet', 'wave_hunter'], what: 'árnyat, ghoult, ködlényt vagy szektást' }], done: 'Csend van a temetőben. Isten veled, és ez is veled.', reward: { xp: 160, money: 100 } },
            { key: 'pilgrim', title: 'Zarándokút', lvl: 4, say: 'A zarándok lába viszi a reményt egyik faluból a másikba. Gyalogolj öt kilométert, és vidd a hírt, hogy itt még van menedék.',
              steps: [{ t: 'ev', kind: 'move', n: 5000 }], done: 'Hallottam, merre jártál. Ezt egy öreg asszony hagyta itt szerencsére. Rád fér.', reward: { xp: 200, money: 60, items: { rabbit_foot: 1 } } }
        ],
        kincso: [
            { key: 'hungry', title: 'Éhes vándor', lvl: 2, say: 'Két napja nem ettem. Ha van egy kis vized és egy konzerved, megosztom veled, amit tudok: van egy térképem, nekem már nincs rá szükségem.',
              steps: [{ t: 'bring', items: { water_bottle: 2, canned_food: 1 } }], done: 'Köszönöm... Fogd a térképet. Az öcsém rajzolt rá, ő mindig tudta, merre kell menni.', reward: { xp: 100, items: { topo_map: 1 } } },
            { key: 'brother', title: 'Az eltűnt öcs', lvl: 2, say: 'Az öcsém azt írta, a házakban rejtőzik, és jeleket hagy. Kutass át öt épületet, hátha találsz valamit tőle. Megkereslek, ha megtaláltad.',
              steps: [{ t: 'ev', kind: 'loot', n: 5 }], done: 'Ez az ő írása! Él, és északra ment. Köszönöm. Ennyit tudok adni, ennyit spóroltam.', reward: { xp: 150, money: 100 } }
        ],
        barnabas: [
            { key: 'wound', title: 'A seb', lvl: 3, say: 'Golyó ment át a karomon. Ha van két kötszered és egy fájdalomcsillapítód, nem felejtem el.',
              steps: [{ t: 'bring', items: { bandage: 2, painkillers: 1 } }], done: 'Na, így már megy. Fogd a töltényeket, nekem már nincs mihez.', reward: { xp: 120, items: { ammo_762: 10 } } },
            { key: 'cover', title: 'Fedezék', lvl: 4, say: 'A szakaszom szétszóródott, a környék tele van ellenséggel. Tisztíts meg egy kicsit: győzz le öt ellenfelet, utána elindulok. Megkereslek.',
              steps: [{ t: 'ev', kind: 'win', n: 5 }], done: 'Szép munka, katona. Ezt a ládát a kordonnál zsákmányoltuk. Most a tiéd.', reward: { xp: 200, money: 80, items: { crate_weapon: 1 } } }
        ],
        hamu: [
            { key: 'nightwalk', title: 'Éjszakai út', lvl: 3, say: 'A Zóna éjjel mutatja meg az igazi arcát. Gyalogolj három kilométert sötétben, és figyeld, mit hallasz. Utána megkereslek.',
              steps: [{ t: 'ev', kind: 'move', n: 3000, night: true }], done: 'Hallottad, ugye? A suttogást a rádióban... Ezt tedd el. Ne kérdezd, honnan van.', reward: { xp: 160, items: { antirad_pills: 2, field_radio: 1 } } },
            { key: 'signal', title: 'A K-7 jele', lvl: 6, say: 'Valaki még ad a régi intézet frekvenciáján. Hozz rádióalkatrészt és régi elemeket, hogy meghallgathassam, mit mond.',
              steps: [{ t: 'bring', items: { radio_parts: 3, old_battery: 2 } }], done: 'K-7... Hát mégis igaz. Ezt a papírt évekig őriztem. Talán te jobban tudod használni.', reward: { xp: 250, items: { bp_k7: 1 } } }
        ]
    };
    // Ismétlődő megbízások (a történetszál után, szereplőnként REPEAT_HOURS óránként egy)
    const REPEAT = {
        // vándorok (v0.1.129): a történetük után ők is visszatérnek egy-egy kéréssel
        kincso: [
            { key: 'food', title: 'Élelem az útra', say: 'Újra útnak indulok, az öcsém nyomában. Kellene egy kis élelem: két konzerv és két palack víz.', steps: [{ t: 'bring', items: { canned_food: 2, water_bottle: 2 } }], done: 'Ezzel kibírom pár napig. Köszönöm.', reward: { xp: 70, money: 40 } },
            { key: 'signs', title: 'Jelek a házakban', say: 'Az öcsém jeleket hagy, ahol megfordul. Kutass át négy épületet, hátha találsz újat.', steps: [{ t: 'ev', kind: 'loot', n: 4 }], done: 'Megint ő volt! Már nincs messze.', reward: { xp: 70, money: 40 } },
            { key: 'warm', title: 'Meleg holmi', say: 'Éjjel nagyon hideg van. Hozz egy kis rongyot, abból összevarrok valamit.', steps: [{ t: 'bring', items: { rag: 4 } }], done: 'Így már nem fogok fázni.', reward: { xp: 60, money: 40 } }
        ],
        barnabas: [
            { key: 'dressing', title: 'Kötéscsere', say: 'A seb nem gyógyul, ha nem cserélem a kötést. Hozz két kötszert és két rongyot.', steps: [{ t: 'bring', items: { bandage: 2, rag: 2 } }], done: 'Jobb már. Katonadolog.', reward: { xp: 70, money: 50 } },
            { key: 'patrol', title: 'Őrjárat', say: 'Nem bírok még harcolni. Tisztítsd meg helyettem a környéket: győzz le három ellenséget.', steps: [{ t: 'ev', kind: 'win', n: 3 }], done: 'Tiszta munka, katona.', reward: { xp: 80, money: 50 } },
            { key: 'ammo', title: 'Tölténytár', say: 'Üres a tárom. Tíz 9 mm-es töltény kellene, ha tudsz nélkülözni.', steps: [{ t: 'bring', items: { ammo_9mm: 10 } }], done: 'Így már meg tudom védeni magam.', reward: { xp: 70, money: 60 } }
        ],
        hamu: [
            { key: 'listen', title: 'A Zóna hangja', say: 'A Zóna beszél, de csak annak, aki jár. Gyalogolj két és fél kilométert, és figyelj.', steps: [{ t: 'ev', kind: 'move', n: 2500 }], done: 'Hallottad? Én igen.', reward: { xp: 80, money: 30 } },
            { key: 'herbs', title: 'Füvek a ködben', say: 'Szedj négy növényt. Nem bánom, melyiket, a köd úgyis megmutatja, mire jó.', steps: [{ t: 'ev', kind: 'herb', n: 4 }], done: 'Jó szemed van.', reward: { xp: 70, money: 30 } },
            { key: 'offering', title: 'Áldozat', say: 'A Zóna állatai nem válogatnak. Hozz három romlott ételt, kiteszem nekik, hogy békén hagyjanak.', steps: [{ t: 'bring', items: { spoiled_food: 3 } }], done: 'Ma éjjel csend lesz.', reward: { xp: 60, money: 30 } }
        ],
        vendel: [
            { key: 'firewood', title: 'Tűzifa a kályhába', say: 'Hideg van, és fogy a fa. Hozz két deszkacsomagot, eltüzelem.', steps: [{ t: 'bring', items: { wall_planks: 2 } }], done: 'Na, ez melegít.', reward: { xp: 60, money: 50 } },
            { key: 'meat', title: 'Friss hús', say: 'A vendégek húst akarnak. Hozz hármat, akármilyet, csak ne kérdezzék, mi volt.', steps: [{ t: 'bring', items: { mutant_steak: 3 } }], done: 'Ma lesz pörkölt.', reward: { xp: 60, money: 50 } },
            { key: 'message', title: 'Üzenet az atyának', say: 'Vigyél üzenetet egy templomba, Szilvánusz atyának. Legalább egy kilométerre innen.', steps: [{ t: 'visit', npc: 'szilvanusz', dist: 1000 }], done: 'Megkapta? Jó.', reward: { xp: 80, money: 60 } }
        ],
        irma: [
            { key: 'herbs', title: 'Gyógynövények', say: 'Gyógyteához kellenek a mezei füvek. Szedj öt csokrot, és azt is tedd el, amit találsz.', steps: [{ t: 'ev', kind: 'herb', n: 5 }], done: 'Ebből jut a betegeknek is.', reward: { xp: 70, money: 50, items: { bandage: 1 } } },
            { key: 'iodine', title: 'Jód és kötszer', say: 'Hozz egy üveg jódot és két kötszert, sürgős.', steps: [{ t: 'bring', items: { iodine: 1, bandage: 2 } }], done: 'Időben jöttél.', reward: { xp: 70, money: 60 } },
            { key: 'cook', title: 'Meleg étel', say: 'A betegeknek meleg étel kell. Főzz meg két ételt, akármit.', steps: [{ t: 'ev', kind: 'cook', n: 2 }], done: 'Látszik rajtuk, hogy jólesett.', reward: { xp: 70, money: 50 } }
        ],
        todor: [
            { key: 'wire', title: 'Rézdrót', say: 'Rézdrót kell, sok. Hozz hármat.', steps: [{ t: 'bring', items: { copper_wire: 3 } }], done: 'Rendben.', reward: { xp: 60, money: 80 } },
            { key: 'leather', title: 'Bőr', say: 'Egy vevőm bőrt keres. Hozz kettőt.', steps: [{ t: 'bring', items: { leather: 2 } }], done: 'Már viszem is.', reward: { xp: 60, money: 70 } },
            { key: 'scout', title: 'Felderítés', say: 'Tudnom kell, mi maradt a környéken. Kutass át öt épületet, és mondd el, mit láttál.', steps: [{ t: 'ev', kind: 'loot', n: 5 }], done: 'Hasznos infó.', reward: { xp: 70, money: 60 } }
        ],
        ambrus: [
            { key: 'fish', title: 'Halászat', say: 'Fogj három halat. A hal nem kérdez, csak harap.', steps: [{ t: 'ev', kind: 'fish', n: 3 }], done: 'Jó fogás.', reward: { xp: 70, money: 50 } },
            { key: 'hunt', title: 'Vadászat', say: 'Ejts el három vadat, akármit.', steps: [{ t: 'ev', kind: 'hunt', n: 3 }], done: 'Ügyes.', reward: { xp: 80, money: 50, items: { arrow: 5 } } },
            { key: 'pack', title: 'A falka', say: 'Kutyafalkák és fenevadak járnak a földeken. Győzz le kettőt.', steps: [{ t: 'ev', kind: 'win', n: 2, enemies: ['dogpack', 'beast', 'pack_alpha', 'bonecrusher'], what: 'kutyafalkát vagy fenevadat' }], done: 'Nyugodtabb lesz az éjszaka.', reward: { xp: 90, money: 60 } }
        ],
        szilvanusz: [
            { key: 'alms', title: 'Alamizsna', say: 'A szegényeknek nincs mit enniük. Hozz három konzervet.', steps: [{ t: 'bring', items: { canned_food: 3 } }], done: 'Isten fizesse meg. Addig is én.', reward: { xp: 60, money: 50 } },
            { key: 'letter', title: 'Levél a csaposnak', say: 'Vidd el ezt a levelet egy kocsmába, Hordós Vendelnek. Legalább egy kilométerre.', steps: [{ t: 'visit', npc: 'vendel', dist: 1000 }], done: 'Köszönöm, fiam.', reward: { xp: 80, money: 60 } },
            { key: 'walk', title: 'Esti séta', say: 'Járd be a környéket, és nézd meg, kinek kell segítség. Két kilométer elég.', steps: [{ t: 'ev', kind: 'move', n: 2000 }], done: 'Jó, hogy vigyázol a környékre.', reward: { xp: 70, money: 40 } }
        ]
    };

    // ---------- BIZALOM (v0.1.129) ----------
    // Minden teljesített megbízás +5 bizalmi pontot ad (állandó szereplő és vándor is); a 10. szinthez kb. 85 megbízás kell. A bizalom 0-tól 10-ig terjedő szint:
    // amíg nem lépsz szintet, ugyanakkora megbízásokat kapsz; szintlépés után a szereplő TÖBBET KÉR, és TÖBBET IS AD.
    // Példa (Irma, alap: 1 jód + 2 kötszer, 70 XP, 6000 Ft): 1. szint 2 + 4, 100 XP, 8600 Ft; 10. szint 10 + 20, 299 XP, 25 800 Ft.
    const TRUST = {
        MAX: 10,
        PER: 5,                                          // ennyi bizalmi pont jár egy teljesített megbízásért
        step: (L) => 20 + 5 * L,                         // ennyi pont kell az L. szintről a következőre (0→1: 20 = 4 megbízás, 9→10: 65 = 13; összesen 425 = 85 megbízás)
        need: (L) => 1 + 0.9 * L,                        // a "hozd el" mennyiségek szorzója (10. szinten 10×)
        ev: (L, move) => 1 + (move ? 0.2 : 0.3) * L,     // a feladatok (győzz le, kutass át, gyalogolj…) szorzója
        visit: (L) => 1 + 0.1 * L,                       // üzenetvivő megbízás: a táv marad, a jutalom kicsit nő
        bonus: (L) => 1 + 0.035 * L,                     // a hűségért járó ráadás (10. szinten +35%)
        gift: (L) => (L >= 5 ? 0.1 + 0.04 * (L - 5) : 0), // ajándéktárgy esélye 5. szinttől (10. szinten 30%)
        WAIT_H: 20,
        TITLES: ['Idegen', 'Ismerős', 'Ismerős', 'Barát', 'Barát', 'Bizalmas', 'Bizalmas', 'Szövetséges', 'Szövetséges', 'Testvér', 'Legenda']
    };
    // ajándékok: [tárgy, db, legalább ennyi bizalmi szint]
    const GIFTS = {
        irma: [['compression_bandage', 2, 5], ['hemostatic_gauze', 1, 5], ['first_aid_pouch', 1, 7], ['morphine', 1, 7], ['hiker_med_kit', 1, 9], ['medkit', 1, 9]],
        vendel: [['moonshine', 1, 5], ['teli_szalami', 1, 5], ['bogracs_gulyas', 1, 7], ['vodka', 1, 7], ['vadporkolt', 1, 9]],
        todor: [['ammo_9mm', 15, 5], ['repair_kit', 1, 5], ['lockpick', 1, 7], ['ammo_762', 15, 7], ['crate_survival', 1, 9], ['@key_basic', 1, 9]], // @: prémium kulcs (Láda kulcs)
        ambrus: [['arrow', 10, 5], ['rabbit_snare', 1, 5], ['hemp_rope', 1, 7], ['hunting_knife', 1, 7], ['bow', 1, 9]],
        szilvanusz: [['candle', 3, 5], ['chamomile_tea', 2, 5], ['canned_food', 3, 5], ['earflap_cap', 1, 7], ['shearling_coat', 1, 9]],
        kincso: [['canned_food', 2, 5], ['topo_map', 1, 7], ['crate_survival', 1, 9]],
        barnabas: [['ammo_9mm', 20, 5], ['compression_bandage', 2, 7], ['crate_survival', 1, 9]],
        hamu: [['silent_tea', 1, 5], ['chamomile_tea', 2, 5], ['crate_survival', 1, 9]]
    };
    function trustLevel(pts) { let L = 0, need = 0; pts = pts || 0; while (L < TRUST.MAX && pts >= need + TRUST.step(L)) { need += TRUST.step(L); L++; } return L; }
    function trustInfo(pts) {
        pts = pts || 0; const L = trustLevel(pts);
        let min = 0; for (let i = 0; i < L; i++) min += TRUST.step(i);
        const next = L < TRUST.MAX ? min + TRUST.step(L) : null;
        return { k: L, name: `${L}. szint · ${TRUST.TITLES[L]}`, pts, min, next, nextName: next ? `${L + 1}. szint` : null };
    }
    function scaleQuest(base, L) {
        if (!base || !L) return base;
        const q = JSON.parse(JSON.stringify(base));
        let effort = 1;
        q.steps.forEach((s, i) => {
            let m = 1;
            if (s.t === 'bring') { m = TRUST.need(L); Object.keys(s.items).forEach(it => { s.items[it] = Math.ceil(s.items[it] * m); }); }
            else if (s.t === 'ev') { m = TRUST.ev(L, s.kind === 'move'); s.n = s.kind === 'move' ? Math.round(s.n * m / 100) * 100 : Math.ceil(s.n * m); }
            else if (s.t === 'visit') m = TRUST.visit(L);
            if (i === 0 || m > effort) effort = m;
        });
        // a jutalom a kért mennyiség gyökével nő (10. szinten ~4,3×): az alapjutalmak már most bőkezűek (pl. Irma 3 tárgyért 6000 Ft),
        // egyenes arányban egy megbízás a gazdaságot szétfeszítené (és fél szintnyi XP-t érne)
        const R = q.reward || (q.reward = {}), k = Math.sqrt(effort) * TRUST.bonus(L);
        if (R.xp) R.xp = Math.round(R.xp * k);
        if (R.money) R.money = Math.round(R.money * k);
        q.tier = L;
        return q;
    }
    // ---------- VÁLTOZATOS ISMÉTLŐDŐ MEGBÍZÁSOK (v0.1.129) ----------
    // Az ismétlődő megbízásokat a szereplő "kívánságlistájából" rakjuk össze: más-más tárgyakat kér (1–2 félét), vagy egy
    // feladatot ad. A sorsolás a megbízás sorszámából jön (kliens és szerver ugyanazt látja). Az "any:<típus>" bármilyen
    // ilyen típusú tárgyat jelent (pl. any:torso = bármilyen felsőruha), így a sok szétszedni való ruha is elfogy.
    const ANY_NAMES = { torso: 'felsőruha (bármilyen)', legs: 'nadrág (bármilyen)', shoes: 'lábbeli (bármilyen)', helmet: 'fejfedő (bármilyen)', gloves: 'kesztyű (bármilyen)', food: 'élelmiszer (bármilyen)', drink: 'ital (bármilyen)' };
    const WISH = {
        vendel: { bring: [['wall_planks', 2], ['water_bottle', 3], ['canned_food', 2], ['potato', 3], ['onion', 3], ['bread_loaf', 1], ['mutant_steak', 2], ['raw_game_meat', 2], ['sugar', 1], ['coffee', 2], ['empty_can', 4], ['wooden_pallet', 1], ['broken_chair', 1], ['spoiled_food', 3], ['any:drink', 3]],
            ev: [['hunt', 1], ['cook', 2], ['loot', 3]],
            titles: ['A konyha kér', 'Kocsmai beszerzés', 'Tüzelő és élelem', 'Vendégjárás', 'A pult alá'],
            say: ['Fogy a készlet, a vendégek meg nem fogynak. Ha hozol pár dolgot, nem bánod meg.', 'Ma este nagy a nyüzsgés. Kellene egy-két dolog, segítesz?', 'Tudod, hogy megy ez: te hozod, én fizetek, és senki nem kérdez semmit.', 'A disznóknak is jut a maradékból, ne aggódj, semmi nem vész kárba.'],
            done: ['Na, ez az! Fogd, megérdemled.', 'Jó üzlet ez, mindkettőnknek.', 'Ezzel kihúzom a hétvégét. Köszönöm.', 'Rád mindig lehet számítani.'] },
        irma: { bring: [['bandage', 2], ['rag', 3], ['gauze_pad', 2], ['iodine', 1], ['painkillers', 2], ['antiseptic_wipes', 2], ['band_aid', 3], ['rag_bandage', 2], ['alcohol', 1], ['antibiotics', 1], ['water_bottle', 2], ['chamomile', 2], ['mint', 2], ['any:torso', 1], ['dirty_rag', 3]],
            ev: [['herb', 3], ['loot', 3]],
            titles: ['Utánpótlás a rendelőbe', 'Sürgős szállítmány', 'A betegeknek', 'Kötszer és tisztaság', 'A polcok kiürültek'],
            say: ['Fogynak a készleteim, és egyre többen jönnek. Hozz, amit tudsz.', 'Ma három sebesültet hoztak. Kellene pár dolog, sürgősen.', 'A régi ruhából is tudok kötést tépni, ne dobd ki.', 'Ha útba esik, hozz nekem ezt-azt. A betegeknek kell, nem nekem.'],
            done: ['Köszönöm, ezzel sokat segítesz.', 'Időben jöttél. Valaki holnap is élni fog miattad.', 'Ez pont elég lesz egy hétre. Talán.', 'Jó ember vagy. Ritka ez mostanában.'] },
        todor: { bring: [['metal_scrap', 4], ['rusty_bolts', 4], ['copper_wire', 2], ['wire', 2], ['scrap_wire_bundle', 2], ['nails', 3], ['duct_tape', 2], ['aa_batteries', 2], ['old_battery', 2], ['battery', 1], ['pipe', 2], ['corrugated_sheet', 1], ['radio_parts', 1], ['empty_can', 5], ['plastic_bottle', 4]],
            ev: [['loot', 4], ['craft', 3]],
            titles: ['Alkatrész-beszerzés', 'Fém a műhelybe', 'Egy jó üzlet', 'Megrendelés', 'Bontott anyag'],
            say: ['Van egy vevőm, de nincs elég anyagom. Hozz nekem ezt-azt, és jól jársz.', 'A piacon minden eladható, ami fémből van. Szerezz nekem egy kicsit.', 'Ne kérdezd, mire kell. Hozd, és fizetek.', 'Egy jó kereskedő sosem mondja, hogy elég. Hozz még.'],
            done: ['Rendben, áll az üzlet.', 'Ezt jól megcsináltad. Itt a részed.', 'Ebből lesz valami. Gyere máskor is.', 'Pontos vagy. Szeretem a pontos embereket.'] },
        ambrus: { bring: [['rabbit_fur', 1], ['raw_game_meat', 2], ['bones', 3], ['feather', 4], ['hemp_rope', 1], ['arrow', 5], ['fishing_line', 1], ['fish_hook', 2], ['fish_crucian', 2], ['leather', 1], ['spoiled_food', 4], ['salt', 1], ['nettle', 3]],
            ev: [['hunt', 2], ['skin', 1], ['fish', 2], ['move', 1500]],
            titles: ['Vadászzsákmány', 'Csapdák és csalik', 'Az erdő ajándéka', 'Bőr és csont', 'Les a fák között'],
            say: ['A vad nem jön magától. Hozz, amit a vadonban találsz, megfizetem.', 'A romlott hús jó csalinak, ne dobd ki. A többit is szívesen fogadom.', 'Szűkös a tél. Segíts egy kicsit, és nem felejtem el.', 'Járd be az erdőt, és hozz nekem valamit belőle.'],
            done: ['Ügyes vagy. A vadon téged is elfogadott.', 'Ebből lesz vacsora és meleg bunda is.', 'Jó fogás. Köszönöm.', 'Na, ezt már szeretem.'] },
        szilvanusz: { bring: [['candle', 2], ['canned_food', 2], ['water_bottle', 2], ['bread_loaf', 1], ['rag', 3], ['any:torso', 1], ['any:legs', 1], ['any:shoes', 1], ['any:helmet', 1], ['any:gloves', 1], ['hot_cocoa', 1], ['cookies', 1], ['matchbox', 1], ['any:food', 3]],
            ev: [['move', 2000], ['herb', 2]],
            titles: ['A szegények asztala', 'Meleg ruha a rászorulóknak', 'Gyertya és kenyér', 'A templom kamrája', 'Adomány'],
            say: ['Egyre többen kopognak a templom ajtaján. Hozz, amit tudsz: ruhát, ételt, bármit.', 'A régi ruhát se dobd ki, fiam. Valakinek az is meleg kabát lesz.', 'A hit nem lakat jól senkit. Kellene egy kis segítség.', 'Isten megfizeti, és én is, amennyire tudom.'],
            done: ['Isten áldjon meg érte.', 'Ma este senki nem megy éhesen aludni.', 'Köszönöm, gyermekem. Ezt nem felejtem el.', 'A jóság visszatér. Majd meglátod.'] },
        kincso: { bring: [['canned_food', 2], ['water_bottle', 2], ['rag', 3], ['any:torso', 1], ['any:shoes', 1], ['energy_bar', 2], ['tuna_can', 1], ['candle', 1]],
            ev: [['loot', 3], ['move', 1500]],
            titles: ['Élelem az útra', 'Jelek a házakban', 'Meleg holmi', 'Tovább északra'],
            say: ['Újra útnak indulok, az öcsém nyomában. Kellene egy kis segítség.', 'Az öcsém jeleket hagy, ahol megfordul. Hátha te is találsz.', 'Éjjel nagyon hideg van. Bármi jól jönne.'],
            done: ['Köszönöm, ezzel kibírom pár napig.', 'Már nincs messze, érzem.', 'Így már nem fogok fázni.'] },
        barnabas: { bring: [['bandage', 2], ['rag', 2], ['painkillers', 1], ['ammo_9mm', 10], ['canned_food', 2], ['water_bottle', 2], ['duct_tape', 1], ['any:shoes', 1]],
            ev: [['win', 3], ['loot', 3]],
            titles: ['Kötéscsere', 'Őrjárat', 'Tölténytár', 'Katonai ellátmány'],
            say: ['A seb nem gyógyul magától. Kellene egy kis segítség.', 'Nem bírok még harcolni. Segíts ki, katona.', 'Egy katona sosem kér kétszer. Most kérek.'],
            done: ['Katonadolog. Köszönöm.', 'Tiszta munka, katona.', 'Így már meg tudom védeni magam.'] },
        hamu: { bring: [['spoiled_food', 3], ['candle', 2], ['chamomile', 2], ['mint', 2], ['bones', 2], ['old_battery', 1], ['dirty_rag', 2]],
            ev: [['move', 2500], ['herb', 4], ['loot', 2]],
            titles: ['A Zóna hangja', 'Füvek a ködben', 'Áldozat', 'Hamu és csend'],
            say: ['A Zóna beszél, de csak annak, aki figyel.', 'A Zóna állatai nem válogatnak. Hozz, amit kérek, és békén hagynak.', 'Ne kérdezd, mire kell. A köd tudja.'],
            done: ['Hallottad? Én igen.', 'Ma éjjel csend lesz.', 'Jó szemed van. A köd is így látja.'] }
    };
    function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
    function hashStr(x) { let h = 2166136261; for (let i = 0; i < x.length; i++) { h ^= x.charCodeAt(i); h = Math.imul(h, 16777619); } return h; }
    function genRepeat(npc, i) {
        const W = WISH[npc]; if (!W) return null;
        const r = rng(hashStr(npc) + i * 7919), pick = (a) => a[Math.floor(r() * a.length)];
        const q = { key: 'g' + i, title: pick(W.titles), say: pick(W.say), done: pick(W.done), reward: { xp: 60, money: 25 }, gen: true };
        if (W.ev && W.ev.length && r() < 0.3) {
            const [kind, n] = pick(W.ev);
            q.steps = [{ t: 'ev', kind, n }];
        } else {
            const items = {}, a = pick(W.bring); items[a[0]] = a[1];
            if (r() < 0.45) { const b = pick(W.bring); if (!items[b[0]]) items[b[0]] = b[1]; }
            q.steps = [{ t: 'bring', items }];
        }
        return q;
    }
    // Az ismétlődő megbízások folyamatosan jönnek (1 perc szünettel), nincs napi felső határ: aki ráér, egy szereplőnél
    // 2–4 nap alatt is kimaxolhatja a bizalmat. A bizalom minden megbízásnál ugyanannyi; az XP és a pénz viszont a nap
    // sokadik megbízásánál csökken, hogy ne lehessen vele pénzt "gyártani".
    const BLESS = { npc: 'szilvanusz', level: 10 }; // v0.1.129: áldás a pap legmagasabb bizalmi szintjén
    // v0.1.134: ADOMÁNY bármelyik állandó szereplőnek. Bármilyen fölösleges tárgyat leadhatsz; pénz nem jár érte, csak bizalom annál a szereplőnél:
    // a nap adományainak összértéke után PER (egység, 1 = 100 Ft) értékenként 1 pont, szereplőnként naponta legfeljebb DAY_PTS (egy megbízásnyi).
    const DONATE = { PER: 30, DAY_PTS: 5, npcs: ['vendel', 'irma', 'todor', 'ambrus', 'szilvanusz'],
        who: { vendel: 'a konyhának és a vendégeknek', irma: 'a betegeknek', todor: 'a raktárba', ambrus: 'a tanyának', szilvanusz: 'a rászorulóknak' },
        thanks: { vendel: 'Na, ennek is hasznát vesszük. Kösz, cimbora.', irma: 'Köszönöm. Mindennek hasznát veszem, még a rongynak is.', todor: 'Ingyen? Na, ilyet se látni minden nap. Megjegyzem.',
            ambrus: '...Jó. Ami nekem nem kell, a tanyán valakinek még jól jön.', szilvanusz: 'Isten fizesse meg. Ez sokat segít a rászorulóknak.' } };
    const DAILY = { TIERS: [[0, 1], [5, 0.7], [10, 0.5], [20, 0.3]], GAP_MIN: 1 }; // [ennyi már kész ma, szorzó]
    const dailyMult = (n) => { let m = 1; DAILY.TIERS.forEach(([from, x]) => { if ((n || 0) >= from) m = x; }); return m; };
    let DTF_NPC = null;
    function dayKey(ms) { if (!DTF_NPC) DTF_NPC = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Budapest', year: 'numeric', month: '2-digit', day: '2-digit' }); return DTF_NPC.format(new Date(ms)); }
    function anyName(k) { return k.slice(0, 4) === 'any:' ? (ANY_NAMES[k.slice(4)] || k.slice(4)) : null; }
    function questOf(npc, ref) { // ref: { r: 0|1, i, k? } – k: a bizalmi szint, amikor elvállaltad (az ismétlődőt ehhez méretezzük)
        let base;
        if (ref && ref.r && ref.g) base = genRepeat(npc, ref.i | 0);
        else { const list = (ref && ref.r ? REPEAT : STORY)[npc] || []; base = list[ref ? ref.i : -1] || null; }
        if (!(ref && ref.r) || !base) return base;
        let q = scaleQuest(base, Math.max(0, Math.min(TRUST.MAX, (ref.k | 0))));
        if (ref.g) { // generált: a pénz alacsony szinten kevesebb, a 10. szintre kb. a régi alap négyszerese; a napi sokadik kevesebbet ér
            if (q === base) q = JSON.parse(JSON.stringify(base));
            const L = Math.max(0, Math.min(TRUST.MAX, ref.k | 0)), d = dailyMult(ref.d | 0);
            q.reward.money = Math.max(5, Math.round((25 + 21.5 * L) * d));
            q.reward.xp = Math.max(10, Math.round(q.reward.xp * d));
            q.daily = d;
        }
        return q;
    }
    function atPlace(npc, b, traderAt) {
        const n = NPCS[npc]; if (!n || n.wander || !b) return false;
        if (n.where.trader) return !!(traderAt && traderAt(b));
        return (n.where.types || []).includes(b.type);
    }
    function npcsAt(b, traderAt) { return FIXED.filter(k => atPlace(k, b, traderAt)); }
    const fmtKm = (m) => (m >= 1000 ? (m / 1000).toLocaleString('hu-HU', { maximumFractionDigits: 1 }) + ' km' : m + ' m');
    const KIND_TXT = { bank: 'Vidd el', loot: 'Kutass át', win: 'Győzz le', hunt: 'Ejts el', skin: 'Nyúzz meg', craft: 'Barkácsolj', cook: 'Főzz meg', herb: 'Szedj', fish: 'Fogj', move: 'Gyalogolj' };
    const KIND_UNIT = { loot: 'épületet', win: 'ellenséget', hunt: 'vadat', skin: 'vadat', craft: 'tárgyat', cook: 'ételt', herb: 'növényt', fish: 'halat' };
    // Egy lépés rövid leírása (names: tárgynév-kereső a kliensen / szerveren)
    function stepText(st, nameOf) {
        const nm0 = nameOf || ((k) => k), nm = (k) => anyName(k) || nm0(k);
        if (st.t === 'bring') return 'Hozd el: ' + Object.entries(st.items).map(([k, n]) => `${n} ${nm(k)}`).join(', ');
        if (st.t === 'visit') { const n = NPCS[st.npc]; return `Keresd fel ${n.acc} (${n.place}), legalább ${fmtKm(st.dist)}-re innen`; }
        if (st.kind === 'move') return `${KIND_TXT.move} ${fmtKm(st.n)}-t${st.night ? ' sötétben' : ''}`;
        return `${KIND_TXT[st.kind] || st.kind} ${st.n} ${st.what || KIND_UNIT[st.kind] || ''}`.trim(); // what: szűrt lépésnél pontosan mit (v0.1.119)
    }

    const api = { RANGE, REPEAT_HOURS, WANDER, NPCS, FIXED, WANDERERS, STORY, REPEAT, TRUST, GIFTS, WISH, DAILY, BLESS, DONATE, dailyMult, dayKey, anyName, trustLevel, trustInfo, questOf, atPlace, npcsAt, stepText, fmtKm };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') window.SurvivalNpcs = api;
})(typeof window !== 'undefined' ? window : globalThis);
