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
              steps: [{ t: 'ev', kind: 'win', n: 5 }], done: 'Csend van odalent. Ezt a ládát egy katonától kaptam, neked jobban kell.', reward: { xp: 150, money: 80, items: { crate_survival: 1 } } }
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

    function questOf(npc, ref) { // ref: { r: 0|1, i }
        const list = (ref && ref.r ? REPEAT : STORY)[npc] || [];
        return list[ref ? ref.i : -1] || null;
    }
    function atPlace(npc, b, traderAt) {
        const n = NPCS[npc]; if (!n || n.wander || !b) return false;
        if (n.where.trader) return !!(traderAt && traderAt(b));
        return (n.where.types || []).includes(b.type);
    }
    function npcsAt(b, traderAt) { return FIXED.filter(k => atPlace(k, b, traderAt)); }
    const fmtKm = (m) => (m >= 1000 ? (m / 1000).toLocaleString('hu-HU', { maximumFractionDigits: 1 }) + ' km' : m + ' m');
    const KIND_TXT = { loot: 'Kutass át', win: 'Győzz le', hunt: 'Ejts el', skin: 'Nyúzz meg', craft: 'Barkácsolj', cook: 'Főzz meg', herb: 'Szedj', fish: 'Fogj', move: 'Gyalogolj' };
    const KIND_UNIT = { loot: 'épületet', win: 'ellenséget', hunt: 'vadat', skin: 'vadat', craft: 'tárgyat', cook: 'ételt', herb: 'növényt', fish: 'halat' };
    // Egy lépés rövid leírása (names: tárgynév-kereső a kliensen / szerveren)
    function stepText(st, nameOf) {
        const nm = nameOf || ((k) => k);
        if (st.t === 'bring') return 'Hozd el: ' + Object.entries(st.items).map(([k, n]) => `${n} ${nm(k)}`).join(', ');
        if (st.t === 'visit') { const n = NPCS[st.npc]; return `Keresd fel ${n.acc} (${n.place}), legalább ${fmtKm(st.dist)}-re innen`; }
        if (st.kind === 'move') return `${KIND_TXT.move} ${fmtKm(st.n)}-t${st.night ? ' sötétben' : ''}`;
        return `${KIND_TXT[st.kind] || st.kind} ${st.n} ${st.what || KIND_UNIT[st.kind] || ''}`.trim(); // what: szűrt lépésnél pontosan mit (v0.1.119)
    }

    const api = { RANGE, REPEAT_HOURS, WANDER, NPCS, FIXED, WANDERERS, STORY, REPEAT, questOf, atPlace, npcsAt, stepText, fmtKm };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') window.SurvivalNpcs = api;
})(typeof window !== 'undefined' ? window : globalThis);
