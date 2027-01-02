// changelog.js – ÚJDONSÁGOK (v0.1.61). A játék (Menü → Újdonságok, és belépéskor egyszer az új tételek) és a wiki is ezt mutatja.
// Új verziónál: egy új bejegyzés a lista ELEJÉRE. Csak a játékosoknak szóló változások kerülnek ide.
(function (root) {
    const CHANGELOG = [
    { v: '0.2.2', date: '2027-01-03', title: 'Forgatható térkép', items: [
        'A sima térkép is forgatható: két ujjal tekerd, ahogy a Google Térképen. Az É gomb (a célkereszt mellett) visszaállítja északra. Asztali gépen: Shift + görgő.',
        '2,5D térkép: egy ujjal elhúzhatod a térképet, hogy körülnézz (az alakod a helyén marad). A célkereszt visszahozza a kamerát hozzád. Forgatni két ujjal tekerve lehet, nagyítani csípve.',
        '2,5D térkép: a menedéked ikonja mindig a többi fölött van, így könnyű rákoppintani.',
        '2,5D térkép: az alakod feljebb került a képernyőn, így nem takarja el a napló.',
        'A NAPLÓ gombbal a naplót el is rejtheted: egy koppintás lenyitja, a második elrejti, a harmadik visszahozza. Az elrejtést a játék megjegyzi.',
        '2,5D térkép: a fák, gyógynövények, érclelőhelyek, árkok és vadak ikonja csak akkor nagy, ha tényleg elég közel vagy hozzájuk.',
        'A menedék tűzhelyén főzéskor az üzenet is kiírja a barkácsolásért kapott XP-t (Barkácsújság, Gyakorlat, Mesterremek). Az XP eddig is járt, csak nem látszott.',
    ] },
    { v: '0.2.1', date: '2027-01-02', title: 'Újévi javítások', items: [
        '2,5D térkép: a közeledben lévő többi játékos is alakként lépked, a kis avatarja a feje fölött. Arra koppintva jön a szokásos menü.',
        '2,5D térkép: amit most át tudsz kutatni, annak az ikonja nagyobb és kéken világít, a többi épület ikonja kisebb.',
        '2,5D térkép: a kék kutatási kör a házak fölött is látszik, akkor is, ha épületben állsz.',
        'Rádió: a vörös zónás riasztások nem keverednek a beszélgetésbe. A kijelző alatt egy sáv mutatja a legutóbbit, rákoppintva lenyílik a többi.',
        'A Szilveszteri Csákót szerszám nélkül is szétszedheted, és a kereskedő is megveszi. A Kéményseprő Figura fölöslegét is eladhatod.',
        'Javítva: a havi ranglistán a jutalmas helyezések sorai óriásira nyúltak.',
        'Javítva: egyes telefonokon az alsó menüsor és az életcsíkok feljebb csúsztak, alattuk látszott a térkép.',
        'Drón: új, festett kép a térképen. A 2,5D nézetben a kamera repülés közben a drónt követi, az alakod a helyén marad.',
        'Javítva: néha nem lehetett leszállni a drónnal, a repülés beragadt.',
    ] },
    { v: '0.2.0', date: '2027-01-01', title: 'Survival GO 0.2 – Első rész', items: [
        'Prológus: az új túlélők megtudják, mi történt a Zónában (A Csend).',
        'A rádió: az Első lépések után egy ismeretlen hang szól az adó-vevődből. Beszélgetni lehet vele: elmondja, mit kér, visszakérdezhetsz, és te döntöd el, elvállalod-e. Végigvezet az első napokon. A térképen megjelöl egy közeli épületet egy elrejtett táskával, másnap egy távolabbit egy futár csomagjával, aztán jön a séta, a menedék, a fekhely, a tűzhely és az első főzés. Minden lépésért jutalom jár (nagyobb táska, menedékalapító csomag, ládák). Nem kötelező, a Küldetés gomb alatt bármikor folytathatod.',
        'Mellékszálak: ritkán egy megsárgult levelet, egy katona naplóját vagy egy üzenetes fényképet találsz. Ha elolvasod, egy rövid történet indul, a végén jutalommal.',
        'A halas, a növényes és a „másik település fája” napi feladat ritkábban jön.',
        'Új zsákmány: bármi bárhol előfordulhat, csak az épületnek megfelelő eséllyel. A házakban több a változatosság, kevesebb a mindig ugyanaz. A katonai helyeken kicsit több a jobb fegyver, és a katonai felszerelés ritkán, de máshol is felbukkanhat.',
        'Konyhai alapanyagok: hagyma, pirospaprika, zsír, tojás, liszt, tejföl és társaik most a házak konyhájában és kamrájában is akadnak. A bogrács is gyakoribb.',
        'Új tűzhely: egyszer gyújtsd be tűzifával, utána egyszerre négy ételt is feltehetsz, mindegyik a saját idejével. Közben elmehetsz, és később kiveheted. A tűzhelynek saját edénye van: bogrács és tűzrakás nem kell hozzá.',
        'Tábortűz: ha a menedéken kívül tüzet gyújtasz, 15 percig ég, és mellette gyufa nélkül főzhetsz tovább.',
        'Új rádió adó-vevő formában: az országos csatornán mostantól mindenki beszélhet, rádió nélkül is (a 3. szinttől). Adó-vevővel vagy Tábori Rádióval a csapatodnak saját csatornája van, és bárki nyithat saját, kódos csatornát: a játék ad frekvenciát, a kódot te választod, és bárhonnan beszélhettek.',
        '2,5D térkép (próba): a Menüben bekapcsolható rajzolt nézet, romos házakkal és utcákkal. Egy ujjal húzva forgatod, két ujjal nagyítasz.',
        'Felderítő drón: a műhelyben barkácsolható. Joystickkal repül körülötted (az akkumulátortól függően 300, 500 vagy 800 méterre, 5–12 percig). Koppints egy épületre, és megmutatja, mi van benne: ha 90 percen belül odamész és átkutatod, pontosan azt találod, hacsak valaki meg nem előz. Az akkumulátort a menedékben töltheted, és idővel kopik. Kiegészítők: éles kamera (a pontos tárgyakat látod, nem csak a fajtájukat), éjjellátó (éjjel is lát, és a portyázókat is mutatja), csendes rotor (a vörös zónában nem lövik le), GPS-jelölő (megjelöli a térképen a felderített házakat).',
        'Ha a portya végén kinyitás nélkül zárod be a ládát, egy üzenet is leírja, mit kaptál (a tartalma eddig is a készletedbe került). A barkácsolásért kapott XP (Mesterremek, Gyakorlat, Barkácsújság) mostantól a barkácsolás üzenetében is látszik. A fegyver lapján a „Neked” sebzés a fáradtságot is számolja (60-tól −15%, 85-től −30%), így ugyanazt mutatja, amit a harcban sebzel.',
        'A Fagyos Csend vége (jan. 7–14.): a Beváltóban a megmaradt pörgetéseidért ládát választhatsz (Ruhaláda, Túlélő, Műhely, Fegyveres, Deres). Ami jan. 14. után marad, pörgetésenként 500 Ft lesz. Az ország három legszebb fájának díszítői ingyenes ládákat és pénzt kapnak, az első fa pedig egész évben a térképen marad, és minden látogatót egyszer megajándékoz.',
        'Vörös zóna: minden kutatásnál esély van egy zóna-leletre, egy értékesebb tárgyra (lőszer, gyógyszer, antirad, katonai felszerelés), és a zóna üres-épület bónusza összeadódik a kéményseprővel és a nyúllábbal.',
        'Csere közben üzenni is tudtok egymásnak. Csak ti ketten látjátok, és a csere végén eltűnik.',
        'A térkép Felfedezett területek rétege most messzebb és kisebb nagyításon is látszik, akár egész Budapestre vagy az országra is.',
        'Egyszerre három különböző ételhatás is hathat. Az azonos fajta hatás frissül, a negyedik ételnél a legrégebbi lejár.',
        'Új harcrendszer: a 10. szinttől a helyek ellenségei a szintedhez igazodnak, a felszerelésedhez nem. Ahogy jobb fegyvert, páncélt vagy képességet szerzel, tényleg könnyebben elbánsz velük.',
        'Az XP a harc valódi nehézségét követi: a nálad sokkal gyengébb ellenfélért kevesebb jár, a keményebbért több, akár dupla. A sokkal erősebb ellenfélnél mindig van zsákmány.',
        'Új ellenfél: az Utánzó. A Csend után megjelent mutáns, amely lemásolja a fegyveredet, a páncélodat és az életedet. A 10. szinttől néha felbukkan, éjjel és a veszélyes helyeken gyakrabban. Vele mindig kemény a harc, de jól megéri.',
        'Hordós Vendel nyolc új megbízást ad: krumpli, három üveg, friss tej, csendes út harc nélkül, 9 mm-es lőszer, banditák, egy kocsmaasztal a műhelyből és egy lepecsételt csomag, amit egy távoli bankba kell vinni.',
        'A kacatok új haszna: vodkás és pálinkás kötés, molotov, vodka lepárlása, gyertyás fáklya, újságos tűzrakás, zacskós lebbencs és babgulyás, főtt zabkása.',
        'Januári szezonbérlet: 50 szint. Az első 10 gyorsan megy, a 20. szintig felszerelés-ládák, feljebb Rozsdás kiadású tárgyak, anyagok és pénz. Ingyen a 40. és 50. szinten Fagyos szett darab. A sétáért 50%-kal több szezonpont jár.',
        'Havi ranglista: az 1. helyezett teljes Rozsdás szettet kap, a 2. két, a 3. egy darabot.',
        'Bank: a számládon lévő pénz naponta 0,3% kamatot hoz (a bankban írják jóvá).',
        'Olcsóbb biztosítás (12 000 Ft / hét): halálkor a legjobb fegyvered marad meg.',
        'Edzés után 1 óráig (bérlettel 2 óráig) bemelegedve: +5% sebzés, lassabban fáradsz.',
        'A menedék állomásainak saját ablaka van: a műhely, a kohó, a szárító és a többi csak a saját receptjeit mutatja.'
    ] },
    { v: '0.1.257', date: '2026-12-29', title: 'Bútor a menedékben', items: [
        'Ha a menedékben nagy bútort barkácsolsz (például kanapét), kocsi nélkül is elkészül, és egyenesen a menedék raktárába kerül.'
    ] },
    { v: '0.1.255', date: '2026-12-27', title: 'Hiányzó képek, betörés javítás', items: [
        'Tárgyak rögzítése darabonként: ha két egyforma szerszámod, fegyvered vagy ruhád van, és az egyiket rögzíted, a másik szabad marad. A lőszer és a többi halmozható tárgy továbbra is fajtánként rögzül.',
        'Ha betörtek a menedékedbe, a térképen repedt lesz a menedéked egy piros jelzéssel, és belépéskor üzenetet kapsz róla, riasztó nélkül is.','Javítva: az 5.45x39mm-es lőszernek nem volt képe (köszönjük, KodSarkany).', 'Betörés: ha állsz a menedék mellett, a játék most 3 percig elfogadja az utolsó GPS-jelet, és megmondja, mennyi séta hiányzik még.', 'Az óra alatt látszik, mikor érkezik a csapatfutár (koppints rá a részletekért; köszönjük, Janianagy).', 'Saját képet kapott a Detonátor, a C4 plasztik töltet, a Házi robbanótöltet, a Lottószelvény, a Fegyverkovács kézikönyv és a Szabó- és bőrösmesterség könyv.'] },
    { v: '0.1.254', date: '2026-12-26', title: 'Csapatbolt: futár és elsőbbségi', items: ['A csapatboltból azonnal csak a csapat központjánál veheted ki a tárgyakat. A menedékedben is kérheted, de ott futár hozza: kilométerenként kb. 1 perc a menedéked és a központ között, legfeljebb 2 óra. Ha sürgős, elsőbbségivel azonnal megkapod 3 000 Ft-ért.', 'Amit a menedékedből ajánlasz fel, azt is a futár viszi be a csapatboltba ugyanennyi idő alatt. Az érdemet rögtön megkapod. A központnál felajánlva azonnal bekerül.', 'Új recept: Mentatea, 2 friss mentából, forró vízzel (Füvek és szerek → Teák és főzetek).'] },
    { v: '0.1.253', date: '2026-12-26', title: 'Több kidőlt fa az erdőben', items: ['Javítva: az erdei földutak, ösvények és kerékpárutak miatt a játék szinte sehol nem ismerte fel, hogy erdőben jársz. Mostantól erdőben a kidőlt fák a közeledben jelennek meg, és kétszer olyan gyakran jön új.'] },
    { v: '0.1.252', date: '2026-12-26', title: 'Karakterlap', items: ['A saját profilodon új, lenyitható Karakterlap: egy helyen látod a fegyvereid sebzését, a kritikus esélyt, a védelmet, a max életet és minden bónuszodat (képességek, könyvek, felszerelés, ételhatás, trófeafal). Egy sorra koppintva kiírja, honnan jön.'] },
    { v: '0.1.251', date: '2026-12-26', title: 'Sebzés a fegyver lapján', items: ['A fegyver lapján látszik a legkisebb és a legnagyobb sebzés, és egy külön sorban a te sebzésed a képességeiddel, az étel- és szerhatással, a finomítással és a kiegészítőkkel együtt, a kritikus találat esélyével.'] },
    { v: '0.1.249', date: '2026-12-26', title: 'Kevesebb biztonságos zóna', items: ['A bankok körül már nincs biztonságos zóna, és a pénzváltók sem számítanak banknak. Sűrű városrészben így nem lepik el a térképet a zöld körök. A kereskedők körüli zóna marad.'] },
    { v: '0.1.248', date: '2026-12-25', title: 'Menedék lerakása', items: ['A Menedékalapító Csomag lapján új gomb: Menedék lerakása. Utána csak tartsd hosszan az ujjad egy épületen a térképen, amelyik mellett állsz.'] },
    { v: '0.1.247', date: '2026-12-25', title: 'Valósághű fegyverek és lőszerek', items: ['Minden fegyver valódi nevet és valódi lőszert kapott, a sebzésük a lőszer erejéhez igazodik. A fegyvereid megmaradnak, csak a nevük és az erejük változhat.', 'Új lőszerek: .22 LR, 7.62x38R Nagant, .38 Special, 9x18 Makarov, .45 ACP, 7.62x25 Tokarev, 9x39, 7.92x33 Kurz, 12.7x108 és 5.45x39. Akinek olyan fegyvere van, ami új lőszert kapott, egyszer 30 töltényt kap ajándékba.', 'Lőszeres dobozok: ritkán egész dobozt találsz, amit a tárgy lapján (vagy Barkács, Szétszerelés) kibontasz.', 'Új fegyverek, ritkán, rendőrségen, katonai helyeken és vörös zónában: GL-17 és P-09 pisztoly, Rozsdás TT-33, MP5 és EVO 3 géppisztoly, AK-74 és B2 gépkarabély.', '15 fegyver új, a valóságnak megfelelő képet kapott.', 'Fegyverkovács: a sínre szerelhető modern kiegészítők (vöröspont, holo, ACOG, lézer, lámpa, markolatok) csak modern fegyverre mennek. Az AS Val és a VSS beépített hangtompítós: alapból csendes, a csőtorkolatra nem kell semmi.'] },
    { v: '0.1.246', date: '2026-12-25', title: 'Barkácsolás a menedékben', items: ['Javítva: a menedék munkapadjánál néha azt írta, hogy munkapad kell, pedig ott álltál. Otthon állva a telefon ritkábban frissíti a helyet, most ilyenkor is működik.', 'Ha tényleg túl messze vagy a menedékedtől, a játék ezt írja ki (és hány méterre vagy), nem azt, hogy építs munkapadot.', 'Új, valósághű képet kapott az AK-47, az SKS, az AS Val és az StG 44 (eddig rossz fegyver volt a képükön).'] },
    { v: '0.1.245', date: '2026-12-25', title: 'Rejtett kincs javítás', items: ['Hiba javítva: az Elásott Fémdobozban talált pénz véletlenül százszor annyit ért, mint amennyit kiírt. Most 5 000–25 000 Ft van benne.', 'A fémdoboz 4 óránként jöhet (Kincskereső Magazinnal 2,5 óránként), és kevesebb értéktárgy van benne.'] },
    { v: '0.1.244', date: '2026-12-24', title: 'Új, rajzolt keretek', items: ['A profilkeretek mostantól rajzolt keretek: rozsdás vas, terepminta, csont, mérgező, fagyott, szögesdrót, sugárzó, arany, hóvihar, jégszív és jégkristály. Már megszerzett kereteid is az új képpel jelennek meg, az avatarod körül és a térképen is.', 'Két új keret a ládákban: Fogaskerekes keret (epikus) és Tövises keret (ritka).'] },
    { v: '0.1.243', date: '2026-12-23', title: 'Javítások', items: ['A veteményes már nem ugrál: a növények csíkja és a hátralévő idő helyben frissül, nem rajzolódik újra az egész kert.', 'Az Összecsukható Ásóval is ki lehet ásni a lövészárkot és a rejtett kincset.', 'Erdőben (ahol nincs utca a közelben) kicsit több és gyakoribb a kidőlt fa, és a közeledben dől ki.', 'A menedék raktárában a hátizsák gombjai már nem csúsznak ki a képernyőről kis telefonon sem.'] },
    { v: '0.1.241', date: '2026-12-22', title: 'Közös portya és javítások', items: ['A kereskedők többet adnak a ritka alapanyagokért: Gabalyodott Rézkábel, Nyers Rézérc, Kevlárszövet.', 'Közös portya (Fruit Bácsi ötlete): a 100 m-en belüli party-társak portyája összekapcsolódik. Közös az idő, a fokozat és a visszaszámláló, és bármelyikőtök tevékenysége mindkettőtöknek számít. A portyaládát mindenki a saját ideje szerint kapja.', 'Portya: harc (és közös harc) közben nem fogy a portya ideje, és az értesítések a portya kártyája alatt jelennek meg, nem takarják.', 'Javítva: közös harcban és csapatharcban a segítő nem látta a saját kötszereit és gránátjait (0-t írt).', 'Javítva: a faág, a fémcső és a rádióalkatrész tévesen 5 900 Ft-ot ért, ezért a belőlük készült tárgyak (barkácsolt íj, gulyások, tűzrakás stb.) is túl drágán keltek el.'] },
    { v: '0.1.240', date: '2026-12-22', title: 'Több XP a sétáért', items: ['100 helyett 60 méterenként jár 1 XP (kb. 17 XP/km).', 'A Gyors léptek és a Vándor képesség is erősebb: szintenként +8% és +6%.', 'A portya összesítőjén a bezáró gomb a helyére került.'] },
    { v: '0.1.239', date: '2026-12-22', title: 'Portya', items: ['A portya a piros szakaszban is folytatható. Ha egy tevékenység azért nem számít, mert túl közel volt az előzőhöz, a játék most szól, hogy sétálj tovább.'] },
    { v: '0.1.238', date: '2026-12-22', title: 'Lövészárkok', items: ['Lövészárkok (benedek ötlete): erdőben és mezőn régi lövészárkok rejtőznek. Ásóval ásod ki őket. Fém, rozsdás lőszer (szétszedve lőpor), puskagránát (szétszedve trotil, abból kézigránát), régi sisak, bakancs, köpeny, és nagyon ritkán régi fegyver.', 'Új fegyverek: Mauser 98k, Luger P08, Gewehr 43, MP38, StG 44, MG 34, MP40, DP-28, SVT-40. Új lőszer: 7.92x57mm Mauser.', 'Korabeli kiegészítők a régi fegyverekhez: PU Céltávcső, Feltűzhető Szurony, Régi Lángrejtő, Nyeregdobtár.', 'Rejtett kincs a városban: ha fémkereső van rajtad (új kiegészítő, a műhelyben is elkészíthető), ritkán elásott fémdobozt találsz. Ásóval kiáshatod: pénz, érmék, ékszer.', 'A kiegészítőhelyek száma 6-ról 9-re nőtt.', 'Új magazinok (1 óráig hatnak): Hadtörténeti Magazin (ritkább leletek és régi fegyver a lövészárokban), Geológia Magazin (ritka ércek, Hullámkő), Kincskereső Magazin (gyakoribb rejtett kincs).', 'Az őr lőszert használ: az Őrhelyen a fegyveréhez illő lőszert adhatsz neki, betörésenként legfeljebb 10 lövést fogyaszt. Lőszer nélkül puskatussal, feleakkora sebzéssel harcol.', 'Enyhébb kifosztottság: a sokszor átkutatott épület 3 helyett 2 nap alatt áll helyre, és ritkábban üres.', 'A Zóna-lokátor ára a kereskedőknél 10 millióról 1 millió Ft-ra csökkent.', 'A lakótárs is megkapja a közös menedék trófeafalának bónuszát.', 'Őr toborzása: Kardos őrmester most világosan mondja, hogy a kért holmi az ő díja, az őrt utána külön kell felszerelni és ellátni.', 'Kevésbé zsúfolt térkép: a kidőlt fákból, növényekből, ércekből és lövészárkokból egyszerre legfeljebb 6 látszik a közeledben, arányosan elosztva.'] },
    { v: '0.1.237', date: '2026-12-22', title: 'Tárgyak rögzítése, térkép, javítások', items: ['Tárgyak rögzítése: a hátizsákban a RÖGZÍT gombbal (vagy a tárgy lapján) lakatot tehetsz a tárgyakra. A lakatos tárgyat a BEPAKOL nem teszi el, és amíg fel nem oldod, nem adhatod el, nem dobhatod el. Fruit Bácsi ötlete.', 'A térkép a karaktert a felső és alsó sávok közötti szabad rész közepére igazítja, nem a napló mellé.', 'Portya: a felbukkanó lelet a portya kártyájába került, nem takarja el a gombokat. Összecsukva a kártya bal oldalra húzódik, így látszik a lámpa és az olvasás csík.', 'Ládanyitás: a tárgy a saját ritkasága színében jelenik meg (pl. a 6B43 aranyban).', 'Képességfa: a középső képességhez csak a tanult oldal vonala világít, és nem jelenik meg „+” ott, ahol hiányzik az előfeltétel.'] },
    { v: '0.1.236', date: '2026-12-21', title: 'Javítások', items: ['A felszedett csapda megtartja, hány fogásra jó még.', 'Portya: sem a játék, sem a szerver újraindítása (éjféli frissítés) nem szakítja meg.', 'Portya: a felbukkanó lelet mindig megjelenik a térképen.', 'Harc: javítva, hogy néha elsötétült, elmosódott maradt a kép, és nem látszott az ellenfél.'] },
    { v: '0.1.235', date: '2026-12-21', title: 'Bányászat', items: ['Új: bányászat a 30. szinttől. Kőzetkibúvások és érctelérek a térképen, csákányokkal.', 'Új csákányok, új ércek, és új olvasztóreceptek kőszénnel.'] },
    { v: '0.1.234', date: '2026-12-21', title: 'Fejlesztés', items: ['A fejlesztés mostantól minden tárgynál egyformán, arányosan erősít: fegyver, ruha és táska is.', 'Új: szinthez kötött dolgok. Labor és Zóna-szerek 30., katonai fegyver összerakása 40., +4 és +5 fejlesztés 60. szinttől.', '50. szint fölött a házakban ritkábban és csak gyengébb fegyver akad: a jókat készítsd el, vagy keresd veszélyes helyeken.'] },
    { v: '0.1.233', date: '2026-12-21', title: 'Kert és kiegészítők', items: ['Kert: a magot és a trágyát a menedék raktárából is elveszi, nem kell a hátizsákban lennie.', 'A fegyverkiegészítőket szét lehet szedni (Szétszerelés).', 'Portya: a felbukkanó leleteket messzebbről is fel lehet venni, a sárga kör mutatja, meddig kell odamenni.'] },
    { v: '0.1.232', date: '2026-12-21', title: 'Portya', items: ['Új: Portya! Ha sétálva, egymás után kutatsz, harcolsz, gyűjtesz, egyre több XP jár, félóránként portyaláda, útközben felbukkanó leletek.', 'Betörni csak legalább egy hetes fiókkal, a menedékhez odasétálva lehet.'] },
    { v: '0.1.231', date: '2026-12-21', title: 'Szabályok', items: ['Új oldal a wikiben: Szabályok. Kérünk, olvasd el!', 'Szerencsekerék: ha olyat nyersz, ami már megvan, a naplóban is látszik, mennyi pénzt kaptál helyette.'] },
    { v: '0.1.228', date: '2026-12-21', title: 'A menedék őre', items: ['Új építmény: Őrhely. Kardos őrmestertől őrt vehetsz fel, aki megvédi a menedéket, amíg nem vagy a játékban.', 'Az őrt fel kell szerelni, és etetni-itatni kell. Ha veszít, a betörő elviheti a felszerelését.', 'Kereső a ranglistán: név szerint megkeresheted a játékosokat és a csapatokat. (Azurit ötlete)'] },
    { v: '0.1.227', date: '2026-12-21', title: 'Új csapatküldetések', items: ['Új heti csapatküldetések: vadászat, halászverseny, gyűjtögetés, favágás, közös konyha.', 'A közös harc célja nagyobb, a közös sétáé kisebb lett.'] },
    { v: '0.1.226', date: '2026-12-20', title: 'Javítások', items: ['A csapatcsevegés beíró mezője kis kijelzőn is mindig látszik.', 'Külföldön és hiányos környéken is betöltődnek az épületek.', 'A fejlesztett lőfegyverek (pl. Benelli) a saját hangjukon szólnak, nem ütésként.', 'Kiegyenlített hangerő: az ütés, a bunkósbot és a vereség halkabb, a puska, a penge, a gyógyulás és a mutáns hangosabb.'] },
    { v: '0.1.225', date: '2026-12-20', title: 'Javítások', items: ['A kert a raktárban lévő metszőollót és ásót is használja.', 'Jobban látszanak az értesítések számai.', 'A „messze otthonról” küldetés a lakótársaknál is a közös menedéktől számol.', 'A raktáras küldetés lakótársként is teljesíthető, és csak az kapja, akinek van menedéke.', 'A szerek tárgylapján látszik az időzített hatásuk is (pl. Csalánfőzet: gyorsabb gyógyulás).'] },
    { v: '0.1.224', date: '2026-12-19', title: 'Olvashatóbb füzet', items: ['A megbízások lépései és a hozandó tárgyak jól olvashatók a füzetben.'] },
    { v: '0.1.223', date: '2026-12-19', title: 'Rádió és navigáció', items: ['A tábori rádió és a navigáció is új külsőt kapott.', 'Jobban látszik a JELEK gomb.', 'A lakótárs is használhatja a közös menedék tárolóit (hűtő, szekrények…), és barkácsoláskor a közös raktár alapanyaga is számít.'] },
    { v: '0.1.222', date: '2026-12-19', title: 'Új kinézet', items: [
        'A GPS-figyelmeztetés egy kézi GPS kijelzőjén, a segítség-chat egy tábori rádión, a küldetések egy füzetben jelennek meg.',
        'A szereplők nagy portréval és saját névtáblával beszélnek hozzád.',
        'A naplóban színes cetlikkel szűrheted a küldetéseket (napi, heti, megbízás, esemény).',
        'A menedék ablaka (pl. a veteményes) már nem ugrál frissítéskor.',
        'A veteményes a raktárban lévő locsolókannát és vizet is használja.',
        'Lakótárs is építhet a közös menedéken, ha a tulajdonos megengedi (Lakók → Építhet).',
        'Névváltás után is megmarad a hozzáférés a menedékhez és a barátokhoz.',
        'Zsákmány-eseménynél ritkábban üres egy épület, de a talált tárgyak száma nem duplázódik.'
    ] },
    { v: '0.1.221', date: '2026-12-19', title: 'Zóna-lokátor', items: [
        'Új a kereskedőknél: Zóna-lokátor. Kiegészítőként a térkép szélén mutatja a legközelebbi kereskedőt, bankot, kórházat és a menedékedet.',
        'A jeleket a térképen a JELEK gombbal kapcsolhatod ki-be.'
    ] },
    { v: '0.1.220', date: '2026-12-19', title: 'Apró javítások', items: [
        'Kisebb lett az esemény jelzése a térképen.',
        'A jutalmaknál a ténylegesen kapott XP látszik (dupla XP-nél a duplája).'
    ] },
    { v: '0.1.219', date: '2026-12-19', title: 'SOS rádió', items: [
        'Új SOS rádió gomb a térképen: egy koppintással kérhetsz segítséget.'
    ] },
    { v: '0.1.218', date: '2026-12-18', title: 'Javítás', items: [
        'A menedék meghívóján rendes ELFOGADOM gomb van (eddig X-nek látszott).'
    ] },
    { v: '0.1.217', date: '2026-12-18', title: 'Apró javítások', items: [
        'Nagyobbak a felszerelt tárgyak, a fegyverkiegészítők a fegyver mellett látszanak.',
        'Barátot a listából is törölhetsz (✕ gomb).',
        'Beköltözéskor kiírja, melyik tárolóban maradt még tárgy.',
        'A vásárnapot Kálmán naponta csak egyszer hirdeti.'
    ] },
        { v: '0.1.215', date: '2026-12-18', title: 'Gyorsabb indulás', items: [
            'Ha bent a házban lassan jön a GPS-jel, a játék előbb egy közelítő hellyel indul, és amint megvan a pontos jel, odaugrik.',
            'Számítógépről megnyitva a játék szól, hogy telefonon játszható, és egy gombbal átküldheted a linket.'
        ] },
        { v: '0.1.214', date: '2026-12-18', title: 'Újraértékelés', items: [
            'Ha korábban 4 vagy kevesebb csillagot adtál, pár nap múlva a játék újra megkérdezi, változott-e a véleményed.'
        ] },
        { v: '0.1.213', date: '2026-12-18', title: 'Betörés a menedékekbe', items: [
            'Szombaton és vasárnap 11:00–18:00 között fel lehet törni mások menedékét: le kell bontani a falat, utána bármit elvihetsz, ami a táskádba fér.',
            'Új védelem: Riasztó, ami azonnal szól, ha betörnek hozzád. Új tárgyak: Házi Robbanótöltet, C4 Plasztik Töltet és Detonátor.'
        ] },
        { v: '0.1.212', date: '2026-12-18', title: 'Könnyebb indulás', items: [
            'Ha a Facebook vagy Instagram ablakában nyitod meg a játékot, már az elején szól, és Androidon egy gombbal átvált Chrome-ba, ahol működik a GPS.'
        ] },
        { v: '0.1.210', date: '2026-12-18', title: 'Tovább bírja a telefon', items: [
            'A játék kevesebbet fogyaszt: állva ritkábban kéri a GPS-t, és nem rajzolja újra feleslegesen a térképet.',
            'Ha fogy az akkumulátor, a játék szól, és felajánlja az Energiatakarékos módot. Tippek a wikiben (Mozgás, GPS és XP).'
        ] },
        { v: '0.1.209', date: '2026-12-18', title: 'Minden a helyén', items: [
            'Az új helyek jellegzetes holmit rejtenek: a kamrában befőtt, az ólban tojás és trágya, az üvegházban vetőmag, a lakókocsiban kempingfőző.',
            'Új tárgyak: Csalis Doboz (csónakház), Régi Laptop (irodaház, szétszedhető), Régi Katonai Térkép (bunker), és kúriák kincsei: Ezüst Gyertyatartó, Régi Festmény, Családi Pecsétgyűrű.'
        ] },
        { v: '0.1.208', date: '2026-12-18', title: 'Még több valós épület', items: [
            'Új helyek a térképen: panelház, hétvégi ház, lakókocsi, kastély, üvegház, csónakház, irodaház és bunker, mindegyik a maga zsákmányával.'
        ] },
        { v: '0.1.207', date: '2026-12-18', title: 'Új helyek: Fészer, Kamra, Ól, Pajta', items: [
            'Az udvari melléképületek mostantól külön jelennek meg a térképen, mindegyik a saját, jellegzetes zsákmányával. Pár napon belül mindenhol frissül.',
            'Több épület kapja meg a valódi típusát (pl. templom, iskola, trafóház, istálló), amelyek eddig romos háznak látszottak.'
        ] },
        { v: '0.1.206', date: '2026-12-18', title: 'Apró javítások', items: [
            'A tartósság egyetlen számmal látszik: a kopott tárgynál az, ameddig még javítható.',
            'A bevezető olvasása közben nem ugranak fel értesítések.'
        ] },
        { v: '0.1.205', date: '2026-12-17', title: 'Garázsok', items: [
            'A garázsok mostantól garázsként jelennek meg a térképen, nem romos házként. Pár napon belül mindenhol frissül.'
        ] },
        { v: '0.1.204', date: '2026-12-17', title: 'Javítás: avatarkeret', items: [
            'A választott avatarkeret és a rangjelzés újra látszik a bal felső sarokban.'
        ] },
        { v: '0.1.202', date: '2026-12-17', title: 'Új főellenség: A Vértehén', items: [
            'Új főellenség a vörös zónákban: A Vértehén. Vért szív, csak csapattal érdemes nekimenni.'
        ] },
        { v: '0.1.198', date: '2026-12-17', title: 'Trófeafal a raktárból', items: [
            'A trófeafalra, a vitrinbe és a ritkaságpolcra a menedék raktárában lévő darabokat is kiteheted, nem kell előbb a hátizsákodba venni őket.',
            'A raktárban, a rejtekhelyen és a csapatraktárban is látszik a tárgyak tartósságcsíkja. A még nem használt szerszámoknál (pl. csapszegvágó) is ott a teli csík, és az adatlapjukon a tartósság.'
        ] },
        { v: '0.1.193', date: '2026-12-17', title: 'Darabszám a rejtekhelyen', items: [
            'A rejtekhelyen és a rejtekházban is megadhatod, hány darabot teszel be vagy veszel ki (pl. 1000 lőszerből csak 100-at). Ami már ott van, ahhoz pakolja, nem foglal új helyet.'
        ] },
        { v: '0.1.192', date: '2026-12-17', title: 'Nem dob ki hetente', items: [
            'Aki rendszeresen játszik, többé nem kapja játék közben a „munkamenet lejárt” üzenetet: a belépésed minden játékkal megújul. Csak akkor kell újra belépned, ha egy hétig nem jártál a Zónában.'
        ] },
        { v: '0.1.188', date: '2026-12-17', title: 'Igazságosabb elhasználódás', items: [
            'A felszerelés elhasználódása mostantól aszerint számol, mennyit javítasz rajta, nem aszerint, hányszor. Mindegy, hogy sokszor keveset vagy ritkán sokat javítasz: a tárgy ugyanannyi ideig bírja. Eddig a sok kis javítás gyorsan elhasználta a ruhákat.',
            'Egyszeri jóváírás: a tárgyaid eddigi elhasználódását a felére csökkentettük, így sok, eddig már nem javítható darab újra javítható.',
            'A tárgy adatlapján százalékban látszik, mennyire használódott el, és meddig lehet még javítani.',
            'Az ERŐ csík új neve ENERGIA: ez mutatja, mennyire vagy kipihent (nem a harci erődet). A tárgyaknál is így szerepel, pl. Fekete Kávé: +40 Energia.',
            'Kocsma: a sör fáradtságcsökkentése óránként egyszer jár. Amíg az előző söröd hat, nem ihatsz újat (eddig minden sörrel újra levonta).',
            'Új: Tervrajzaim. A Barkács ablak tetején egy lenyitható listában látod az összes megtanult tervrajzodat és főzési receptedet, és hogy mit nyitnak meg.'
        ] },
        { v: '0.1.186', date: '2026-12-17', title: 'Új harcablak a főellenségnél és a közös harcban', items: [
            'A főellenség elleni harc és a közös harc (amikor egy partytársadnak segítesz) mostantól ugyanabban a teljes képernyős harcablakban zajlik, mint a sima harc: nagy kép az ellenfélről, életcsíkok, fegyverkártyák, látható találatok.',
            'Főellenségnél alul látszanak a társaid is, az avatarjukkal együtt: kinek mennyi élete van, ki lépett már, és ki van leterítve. A leterített társat innen egy gombbal felsegítheted.',
            'A főellenség elleni harcba most már bármelyik körben beállhatsz, amíg tart. Nem csak az első kettőben.'
        ] },
        { v: '0.1.185', date: '2026-12-17', title: 'Erősebb főellenségek', items: [
            'A vörös zónák főellenségei jóval erősebbek lettek: ezek csapatnak szóló ellenfelek. Egyedül szinte esélytelen, és ketten is kemény küzdelem. Vigyetek gyógyítót, és figyeljetek egymásra!'
        ] },
        { v: '0.1.184', date: '2026-12-17', title: 'Javítás: főellenség zsákmánya', items: [
            'A legyőzött főellenség zsákmányos zsákja eddig a főellenség képe alatt rejtőzött a térképen. Most a zsák van felül, így látszik, és rá lehet koppintani.'
        ] },
        { v: '0.1.180', date: '2026-12-16', title: 'Eldobott tárgyak, adatlap nyomva tartással', items: [
            'Ha eldobsz valamit, 10 percig ott marad a földön egy zsákban, ahol álltál. Ha véletlenül dobtad el, visszaveheted. Vigyázz: a közelben más is felveheti.',
            'Tárgy adatlapja bárhol: tartsd nyomva egy tárgy képét (Zsibárus, raktárak, csapatbolt, kereskedő), és megnyílik az adatlapja. Gépen jobb klikkel. A sima koppintás ugyanúgy pakol, mint eddig.',
            'A menedék építésénél a hozzávalóknál a valódi mennyiség látszik (pl. 5/2), így tudod, mennyi marad.'
        ] },
        { v: '0.1.179', date: '2026-12-16', title: 'Közös harc, koordináták, GPS', items: [
            'Közös harc: ha egy partytársad harcba kerül, és 50 m-en belül vagy, a SEGÍTEK gombbal beszállhatsz. Körönként egyszer támadhatsz a saját fegyvereddel, a végső csapás a társadé.',
            'XP a támadásaid arányában jár, a zsákmány a harcolóé. Aki bent van, de nem támad, nem kap semmit. Vigyázz: az ellenség téged is megüthet, és bele is halhatsz.',
            'Zónariasztás a rádióban: ha vörös zóna nyílik, az országos csatornán a koordinátája is elhangzik.',
            'A vörös zóna köre 5 km-en belül látszik a térképen. Távolabbról koordinátával jelölheted be, és akkor a köre a térképeden is megjelenik.',
            'Koordináta-jelölők: ha kiegészítőként nálad van a Topográfiai Térkép vagy az új GPS Készülék, a térkép gombjával (a rádió fölött) koordinátát írhatsz be, és a pont megjelenik a térképeden. Legfeljebb 6 jelölőd lehet.',
            'Új tárgy: GPS Készülék. Ritka zsákmány, de barkácsolható is: sufni tuningként a munkapadon zsebiránytűből, rádióroncsból és lemerült akksikból, vagy rendesen a műhelyben, nyomkövetőből.',
            'Nyomkövető-kód: minden Nyomkövetőnek van egy saját kódja. Akinek megadod, és GPS Készüléke van, bárhonnan lát téged a térképen (te nem őt). Ha leveszed a nyomkövetőt, senki nem lát, a követőidet pedig egyenként kitilthatod.'
        ] },
        { v: '0.1.178', date: '2026-12-15', title: 'Vörös zónák és főellenségek', items: [
            'Új: Vörös zónák. Naponta néhány vörös kör nyílik a játékosok környékén, nagyjából 8 órára. A körön belül gyakoribb a támadás az épületekben és az utcán, erősebbek a szörnyek, de jobb a zsákmány. Ha a közeledben nyílik, a telefonod is szól (Menü → „Miről kérsz értesítést?”).',
            'Minden zóna közepén egy főellenség vár: A Hangoló, A Kórus, A Lápanya, A Kordon-parancsnok vagy A Kolosszus. Koppints rá a térképen!',
            'Közös harc: a főellenség ellen körökben harcoltok. Mindenki lép egyet (20 másodperc), utána ő támad, minden harmadik körben a különleges képességével. A partytársaid a közelből beállhatnak az első két körben.',
            'Aki elesik, azt 2 körön belül egy társ kötszerrel vagy elsősegéllyel felsegítheti. Ha senki nem segít, a szokásos halál jön.',
            'Győzelemkor mindenki megkapja a jutalmat, aki legalább kétszer lépett, a zsákmány pedig egy közös zsákba kerül a főellenség helyén. Ritkán egyedi trófea is jár, ami a trófeafalra is kitehető.'
        ] },
        { v: '0.1.177', date: '2026-12-14', title: 'Party: együtt a Zónában', items: [
            'Új: Party. Egy közeli túlélőre koppintva (150 m-en belül) partyba hívhatod, legfeljebb 4-en lehettek. A térképen a társaidat élet-csíkkal látod, és szól a játék, ha valamelyikük harcba kerül.',
            'Közös kutatás: ha a partytársad ott áll melletted az épületnél, és átkutatjátok, több holmi kerül elő, és kevésbé fáradtok el. Csak külön telefonról játszva működik.',
            'Közös jelölők: hosszan nyomd a térképet partyban (Gyülekező, Veszély, Zsákmány, Nézd meg). 150 m-en belül minden társad megkapja, messzebbre csak az, akinél és nálad is van adó-vevő.',
            'Új tárgy: Nyomkövető. Ha a partyban neked és a társadnak is van (kiegészítőként), a térképen bárhonnan látjátok egymást. Rendőrségen, autós helyeken, néha boltban találsz, vagy a műhelyben elkészítheted.',
            'Új menedék-építmény: Egyszerű munkapad (Garázs, tervrajz nélkül: 2 rönk, 10 szög, 1 kenderkötél). A nagyobb munkák mostantól ezen készülnek: bútorok, fafeldolgozás (deszka, gerenda, gyalulás, faszén), menedék-alkatrészek (ajtó, viharzsalu, falpanel, karó, ládák), szerszámfelújítás, Rejtekház-csomag, táskák, sapkák és kesztyűk. A Barkácsasztalnál és a városi műhelyekben is elkészülnek.',
            'Pénztárca: a kapott pénz mostantól magától a tárcába kerül, így nem foglal helyet a hátizsákban. A tárca ablakában kikapcsolhatod.',
            'Lottó: vásárláskor kapsz egy szelvényt, amin látod a számaidat, és a húzás után mindenki értesítést kap az eredményről.',
            'Trófeafal: a kitett darabok erősebb bónuszt adnak, és ha egy sor teljes (minden darab kint van), még egy nagy bónusz jár mellé.'
        ] },
        { v: '0.1.176', date: '2026-12-14', title: 'Több lőpor, és mire jó a hüvely', items: [
            'Új: Lövészárok-öngyújtó (műhely): 2 üres hüvely + rongy + lámpaolaj + fémhulladék. Tüzet gyújt és meggyújtja a gyertyát, fáklyát, lámpát, így a gyufa megmarad. 60 gyújtás, utána lámpaolajjal újratöltheted.',
            'Új: Hüvelyvillantó (terepen is): 3 üres hüvely + drót, fogóval. Horgászcsali, ami nem fogy el, mint a giliszta, csak kopik (20 dobás). A csuka jobban szereti.',
            'Új recept a műhelyben: Fekete Lőpor. 2 faszén + 1 műtrágya + 1 gyufásdoboz = 3 lőpor. A műtrágya új tárgy, leginkább falun, tanyákon és barkácsboltokban akad.',
            'A régi lőpor-recept (vegyi oldószer + 2 újság) mostantól 2 lőport ad.',
            'A kereskedő ládáiban (Fegyver-, Szerszám-, Túlélő- és Felszerelésláda) mostantól újabb tárgyak is lehetnek: például AMD-65, PA-63, Vihar, Gepárd, távcső, adó-vevő, talicska, petróleumlámpa, katonai málhazsák. A láda „Mi lehet benne?” gombjával megnézheted a teljes listát.',
            'Tipp: a felesleges üres hüvelyekből sárgarezet önthetsz az olvasztóban (6 hüvely + 1 réztömb), abból pedig Sárgaréz Boxert kalapálhatsz a műhelyben.'
        ] },
        { v: '0.1.173', date: '2026-12-14', title: 'Könnyebb kezdés', items: [
            'Új túlélőknek: amíg nem kutattál át egy épületet, a térképen villogó gyűrű mutatja a legközelebbit, alul pedig egy sáv, hogy merre van és mit kell tenni. A sávra koppintva a térkép odaugrik.',
            'Ha nem engedélyezted a helymeghatározást, a játék lépésről lépésre megmutatja, hogyan kapcsolhatod vissza a te telefonodon (Android, Samsung, iPhone, kezdőképernyős app).',
            'A romlott ételt egy koppintással kidobhatod: a hátizsák fejlécében megjelenik a 🥩 Romlott gomb, ha van nálad (vagy a romlott étel lapján: Az összes romlottat kidobom).',
            'Értesítés-kategóriák: Menü → Miről kérsz értesítést? Külön ki- és bekapcsolhatod a napi emlékeztetőt, a csapat, az üzenetek, a barátok, a bank és kereskedés, a támadás és a lottó értesítéseit. (mefi80 ötlete)',
            'Wiki: tárgyak összehasonlítása. A tárgy adatlapján pipáld be az „Összehasonlításhoz” jelölőt (legfeljebb 6 tárgyat), és az alsó sávon az ÖSSZEHASONLÍTOM gombbal egymás mellett látod őket. A jobb érték zölddel kiemelve. (mefi80 ötlete)',
            'A játék egyszer, egy jó pillanatban megkérdezi, kérsz-e telefonos értesítést (futár, Zsibárus, napi bónusz). A Menüben bármikor be- vagy kikapcsolhatod.'
        ] },
        { v: '0.1.169', date: '2026-12-14', title: 'Rejtekház', items: [
            'Új: Rejtekház, egy második, kisebb hely a menedékedtől távol (legalább 1 km), például a nyaralóban, a munkahelyed mellett vagy a rokonoknál. Van benne egy ágy és egy 50 helyes raktár.',
            'Az ágy úgy működik, mint a menedék 1-es fekhelye: ha mellette pihensz, gyorsabban kipihened magad, és az életed is töltődik, kilépve is.',
            'Főzni, barkácsolni és építeni továbbra is csak a fő menedékben lehet. Egy rejtekházad lehet, 3 naponta áthelyezheted (üresen összepakolod, és máshol újra berendezed).',
            'Elkészítés: Barkács → Menedék → Rejtekház-csomag (6 deszka, 20 szög, 10 rongy, 2 ragasztószalag, 2 vászontekercs, 1 tolózár, 1 hálózsák, kalapáccsal). A csomagra koppintva: „Itt rendezem be a rejtekházat”.'
        ] },
        { v: '0.1.167', date: '2026-12-14', title: 'Futáros csere', items: [
            'Barátoddal és csapattársaddal mostantól messziről is cserélhetsz: a profilján a CSERE gombbal. Ugyanaz a csereablak, mint személyesen.',
            'A holmi futárral érkezik: 1 óra, és 50 km-enként még 1 óra (legfeljebb 6 óra). A futár díja a küldött holmi értékének 2%-a (legalább 100 Ft). A pénz azonnal a bankszámlára megy.',
            'A megérkezett csomagot bármelyik kereskedőnél (Zsibárus → Csomagjaim) vagy a menedékedben (📦 CSOMAGOK gomb) veheted át. Értesítést kapsz, amikor megérkezik.'
        ] },
        { v: '0.1.166', date: '2026-12-14', title: 'Csere és keresés az országos pulton', items: [
            'Zsibárus: mostantól cserélni is lehet. Kiteszel egy tárgyat, és megadod, mit kérsz érte (pl. 3 konzerv egy doboz lőszerért). Bárki elcserélheti veled bármelyik kereskedőnél, az ország másik végéből is. Cserénél nincs jutalék.',
            'Új keresem-tábla: kiírod, mire van szükséged, és mennyit fizetsz darabjáért. A pénzt Kálmán a bankszámládról félreteszi, aki hoz belőle, azonnal megkapja. Részletekben is teljesülhet.',
            'A Pult fülön új szűrő: „Nálam van, amit keresnek”. Egy pillantással látod, mivel köthetsz most üzletet.',
            'Új Csomagjaim fül: amit cseréből vagy a keresésedre kaptál, bármelyik kereskedőnél átveheted.',
            'Mostantól minden este 8-kor a Discordon előre szólunk, mi érkezik az éjféli frissítéssel.'
        ] },
        { v: '0.1.165', date: '2026-12-14', title: 'Zsebesebb ruhák', items: [
            'A ruhák (felső, nadrág, mellény, sapka, cipő) 20%-kal több helyet adnak, és mostantól teherbírást is: helyenként kb. 0,3 kg-ot.'
        ] },
        { v: '0.1.164', date: '2026-12-14', title: 'Kerítések, fény és felfedezés', items: [
            'Bekerített telepeken (gyár, raktár, rendezőpályaudvar, roncstelep, vízmű, trafó, katonai terület, téesz) nem kell bemenned: elég a kerítés mellett, kívül állnod, onnan átkutathatod a telep épületeit. A kerítést szaggatott vonal mutatja a térképen. Kérjük, soha ne mássz át kerítésen!',
            'A Csapszegvágóval „átjutsz a kerítésen”: bekerített helyen kevesebbszer üres a kutatás, és szerencsésebb a zsákmány.',
            'A fényforrás ki- és bekapcsolható: koppints éjjel az óra alatti holdas jelre (vagy a lámpa lapján). Lekapcsolva nem fogy. A lángot (gyertya, fáklya, petróleumlámpa) újragyújtani gyufával lehet.',
            'Új térképréteg: a felfedezett területeid (zöld) és a csapattársaidéi (kék), mellette a mai számláló (hányadik új terület a napi 20-ból). Új területnél a játék szól.',
            'A térkép környékenként egyszer újratöltődik, hogy a kerítések felkerüljenek.'
        ] },
        { v: '0.1.163', date: '2026-12-14', title: 'A menedék helyiségei és új tárolók', items: [
            'A menedék helyiségekre bomlott: Konyha, Nappali, Háló, Garázs, Pince, Kert és Ház körül, mindegyik saját képpel. Felül választod ki, hová mész, így sokkal áttekinthetőbb.',
            'Új tárolók, mindegyik 3 szinten bővíthető: Hűtő, Ruhásszekrény, Gyógyszeres szekrény, Fegyverszekrény, Szerszámosláda, Fatároló, Fészer és Szállítókonténer (akár 400 hely). Együtt majdnem 1 200 új hely.',
            'A Hűtőben háromszor lassabban romlik az étel, ha van Generátorod.',
            'Bútorok: Kanapé, Könyvespolc, Kredenc, Kamrapolc, Komód, Éjjeliszekrény, Szerszámfal, Fémpolc, Befőttespolc, Tárolóhordók, Ponyvás Tároló. Mindegyik külön tároló (15–35 hely). Barkácsolhatók (Fafeldolgozás), és ritkán megtalálhatók.',
            'Kézikocsi és Talicska: a nagy, nehéz holmit (Öreg Hűtő, Öltözőszekrény, Fegyverszekrény, Kanapé) csak akkor viheted el, ha nálad van egy. Barkácsolható (Fafeldolgozás, Kerék kell hozzá), a talicska meg is található. Ha nincs nálad, a zsákmány az épületben marad.',
            'A Raktár fülön új ÖSSZES nézet: minden tárolód tartalma egyben, kereshetően. Kis kép mutatja, melyik tárolóban van a tárgy.',
            'Megtalálható tárolók: Öreg Hűtő, Öltözőszekrény, Fegyverszekrény, Gyógyszeres Szekrényke, Fém Szerszámosláda, Konténer-papírok. Ezekkel az első szint anyag nélkül, gyorsan felállítható.',
            'A Raktár fülön felül választod ki a tárolót. A hátizsáknál a BEPAKOL egy gombnyomással a helyére tesz mindent: oda, ahol már van belőle, vagy a hozzá illő tárolóba (étel a hűtőbe, ruha a szekrénybe, fa a fatárolóba). Ami nem illik sehova, nálad marad.',
            'Új: KIPAKOL gomb. A kiválasztott tároló teljes tartalmát a hátizsákodba teszi, amennyi elfér.',
            'Szétszedésnél otthon a menedék tárolóiban lévő szerszám is számít, nem kell előbb kivenni.',
            'A barkácsolás, az építés és a fejlesztés minden tárolóból veszi az anyagot, ha otthon vagy. A kályha a fatárolóból is fogyasztja a tűzifát.',
            'Javítva: a csapat csevegése megnyitáskor alul marad, a legújabb üzeneteknél.'
        ] },
        { v: '0.1.162', date: '2026-12-13', title: 'Javítás', items: [
            'Az elásott rejtekládák és a csapatbázisok néha nem jelentek meg a térképen, ha lassan állt be a GPS. Most megvárják a térképet, és mindig kirajzolódnak.',
            'Küldetéscserénél már nem kaphatod meg az adventi ablakos küldetést, ha a mai ablakot már kinyitottad. Ha valakinek ma így járt, annak az a küldetés most teljesítettnek számít.',
            'Az iránynyíl nem ugrál és nem pörög körbe forduláskor, nyugodtabban követi az irányt.',
            'Javítva: a fejlesztett (+1, +2…) Csapszegvágóval is át lehet kutatni a kerítést.',
            'Ha egy harcot több mint 60 percig magára hagysz, automatikusan elmenekülsz belőle (nem marad napokig nyitva).',
            '„Vakharc” javítva: a harcjelenet néha sötét, elmosott maradt, miközben a gombok működtek (háttérbe tétel után vagy magától is). Most a kép minden kör után és visszatéréskor helyreáll.',
            'A ritkaságpolcon nem látszik többé az Ezüst Babacsörgő helye: ez egy személyre szóló, egyedi ajándék, nem lehet megtalálni. A polc így 8 darabból teljes.',
            'Fejlesztés: a menedékedben a raktárban lévő alapanyagok is számítanak, nem kell előbb kipakolni őket. Az ablak teteje a bezáró gombbal mindig látszik.',
            'A horgászhely nem kerül többé a házak közé: kerti tó, medence és díszmedence nem számít víznek, csak a valódi tavak, folyók és patakok.',
            'Új beállítás a Menüben: Energiatakarékos mód. Kíméli az akkumulátort: nincs hóesés, megállnak a térkép animációi, és kikapcsol az iránynyíl. Ha a zenét és a háttérhangot is kikapcsolod, a hangmotor is pihen.'
        ] },
        { v: '0.1.161', date: '2026-12-13', title: 'Pénzautomaták', items: [
            'A valódi pénzautomaták (ATM) megjelentek a térképen. Koppints rá: befizethetsz, pénzt vehetsz fel és utalhatsz, mint a bankban. A pénzfelvétel díja itt 2% (a bankban 1%).',
            'Néhány automata sérült (figyelmeztető jel van rajta). Feszítővassal vagy bontókalapáccsal feltörheted, a forrasztólámpa segít. Ha sikerül, pénzt találsz benne; ha nem, megszólal a riasztó, és megsérülsz. Naponta legfeljebb 3-at törhetsz fel.',
            'A térkép környékenként fokozatosan frissül, ezért az automaták nem mindenhol jelennek meg rögtön.'
        ] },
        { v: '0.1.159', date: '2026-12-13', title: 'Felpakolás és rendezés', items: [
            'Új FELPAKOL gomb a menedék raktáránál és a rejtekhelyen: minden, ami ott már megvan (pl. hüvely, szövet), egy koppintással a hátizsákodból a többi mellé kerül.',
            'A RENDEZ gomb most megkérdezi, mi szerint rendezzen: típus, név, érték, súly, darabszám vagy ritkaság. A választást megjegyzi. A hátizsákban, a raktárban, a rejtekhelyen és a kereskedő eladás-rácsában is működik.'
        ] },
        { v: '0.1.158', date: '2026-12-13', title: 'Térképkövetés, iPhone helyengedély', items: [
            'A térkép követi a karakteredet séta közben. Ha elhúzod a térképet, a követés kikapcsol, a célkereszt gombra koppintva újra bekapcsol (arany keret jelzi, ha be van kapcsolva). A nagyítás nem kapcsolja ki. Köszi az ötletet, Fruit Bácsi!',
            'iPhone-on a kezdőképernyőről indított játék minden indításkor újra kéri a helyzetet (ez az iPhone sajátossága). Egy kis sáv a ? mögött megmutatja, hogyan játszhatsz Safariban úgy, hogy ne kérdezzen többet.'
        ] },
        { v: '0.1.157', date: '2026-12-13', title: 'Pontosabb hatótáv-kör, bezárható jelölő', items: [
            'A térképen a kék hatótáv-kör mostantól pontosan akkora, amilyen messziről tényleg át tudsz kutatni egy épületet. Az épület bármelyik része számít, nem csak a jele: ha a ház fala a körön belül van, akkor is átkutathatod, ha a jele kint látszik.',
            'A megbízás helyét mutató jelölő a térképen az X-szel bezárható.'
        ] },
        { v: '0.1.156', date: '2026-12-12', title: 'Fejlesztés, kéziszerszámok, javítások', items: [
            'Az erősítés új neve: Fejlesztés. A tárgy lapján csak két kis gomb van (Kiegészítők, Fejlesztés), az összesítés csak akkor látszik, ha a tárgy fejlesztett vagy van rajta kiegészítő.',
            'Mostantól a kés, a balta, a macséta, a feszítővas és az ásó is fejleszthető. A fejlesztett változat ugyanúgy szerszám marad (favágás, nyúzás, kert, barkácsolás).',
            'A szettek leírásában nem sorolja fel külön a fejlesztett (+1…+5) változatokat, és a fejlesztett darab is beleszámít a szettbe.',
            'Javítva: ha egy fegyver lapja után másik tárgyra koppintottál (pl. egy ládára), alatta még a fegyver sebzése és a KIEGÉSZÍTŐK / FEJLESZTÉS gomb látszott.'
        ] },
        { v: '0.1.155', date: '2026-12-12', title: 'Erősítés a barkácsasztalnál, kiegészítők a fegyveren', items: [
            'Erősítés a barkácsasztalnál: a menedéked barkácsasztalánál vagy egy városi műhelyben bármelyik fegyvert, ruhát és táskát erősítheted, ami rajtad vagy a hátizsákodban van (Barkács → Műhely → ERŐSÍTÉS, vagy a tárgy lapján).',
            'Az erősítésnek esélye van: minél magasabb a szint, annál nehezebb. Ha nem sikerül, az anyag és a pénz elvész, de a tárgy nem romlik vissza. A magas szintek több anyagot kérnek.',
            'Növeli az esélyt: az új Fegyvermester és Szabómester képesség (Mesterember ág), két új könyv (Fegyverkovács Kézikönyv, Szabó- és Bőrösmesterség), és két új, elhasználódó szer: a Hullámkő és az Áldott Olaj.',
            'A kiegészítők mostantól a fegyveren maradnak: ha leveszed, eladod, elcseréled vagy a raktárba teszed a fegyvert, a kiegészítői vele mennek. A fegyverre koppintva a KIEGÉSZÍTŐK gombbal bárhol fel- és leszerelheted őket. Leszereléskor a kiegészítő kicsit kopik.',
            'A tárgy ikonján látszik az erősítés (arany +szám) és a felszerelt kiegészítők, a tárgy lapján pedig az is, mennyit ad az erősítés és egy-egy kiegészítő.',
            'A régi, fegyverhelyre szerelt kiegészítőid átkerültek a felvett fegyveredre, semmi nem veszett el.',
            'Kevesebb szöveg az ablakokban: a magyarázatok egy kis ? mögé kerültek (kereskedő, menedék, csapat, barátok, képességek, Barkács és a többi). Koppints rá, és ott helyben felugrik, újra koppintva eltűnik.'
        ] },
        { v: '0.1.153', date: '2026-12-12', title: 'Favágás és fafeldolgozás', items: [
            'Favágás: kidőlt fák jelennek meg a közeledben a térképen (erdőben, parkban több). Menj oda, koppints rá, és fejszével (Tűzoltó Balta, Kovácsolt Fejsze, Kőbalta) vagy láncfűrésszel feldarabolod: rönk, faág, néha fenyőgyanta, ritkán tölgyrönk. A szerszám kopik közben.',
            'Új Barkács kategória, Fafeldolgozás: rönkből hasított fa, gerenda és tűzifa; tölgyből gyalult deszka és fejszenyél; fűrészporból és gyantából gyújtós; tűzifából faszén (ragasztóhoz, orvosi szénhez, és az olvasztóban acélhoz, fémtömbhöz); gyantából és faszénből erős ragasztó. A fűrészpor gyújtósnak és a komposztba is jó.',
            'Új szerszámok: Gyalu, Vésőkészlet, Szorító, és ritka zsákmányként a Láncfűrész (+1 rönk fánként, fűrésznek is jó).',
            'Új tárgyak fából: Kőrisfa Íj (+50 sebzés), Gyantás Fáklya (60 percig ég), Fapolc (+20 raktárhely) és Faszekrény (+35 raktárhely). A kopott balta, fejsze és kalapács új nyéllel teljesen felújítható.',
            'Menedék, Kályha: tűzifával fűt, a fekhely mellett 30%-kal gyorsabb pihenés és gyógyulás. 2 óránként egy köteg tűzifát éget el a raktárból vagy a hátizsákodból.',
            'Menedék, kiállítóhelyek: a trófeákhoz Trófeafal, az értéktárgyakhoz Vitrin, a ritkaságokhoz Ritkaságpolc kell. Ezeket gyalult deszkából építheted meg.',
            'Olvasás: a könyv címkéjén látszik, hány százaléknál tartasz, és mennyi van még hátra.',
            'Tárgykereső: a Készletben és a menedék raktárában beírhatod, mit keresel (ékezet nélkül is jó, pl. reszelo). A találatok kiemelve látszanak, a többi elhalványul.',
            'Megbízások: a Küldetés ablakban a MUTASD A TÉRKÉPEN gombbal megnézheted, hol kaptad a megbízást, így oda tudsz menni a jutalomért.',
            'Összevont épületek: ha a listából kiválasztasz egy épületet és átkutatod, utána a lista magától visszajön, folytathatod a többivel.',
            'Az ételek és italok leírásában mostantól Étel, Víz és Erő szerepel (ahogy a csíkokon), nem Éhség és Szomjúság: +40 Étel azt jelenti, hogy az étel-csíkod nő.',
            'Készlet: új AUTO gomb. Bekapcsolva az utóbbi 15 percben szerzett tárgyak elöl vannak (a legújabb legelöl), a többi magától típus és név szerint rendeződik.',
            'Harc közben előkaphatsz egy fegyvert a hátizsákból (FEGYVER gomb). Ez egy kör, utána az ellenfél üt.',
            'A térképen halvány kék kör mutatja a saját hatótávodat: ezen belül kutathatsz át egy épületet.',
            'Súgó: kis ? gombok a fontos ablakokban (Készlet, Menedék, Barkács, Küldetések, Képességek, Kereskedő, Trófeák) és a térképen. A wiki megfelelő oldalát nyitják meg a játékon belül, VISSZA gombbal. A wikibe új oldalak kerültek: Trófeák, Favágás, A térkép jelei.',
            'Karácsonyfa: díszítés után a szerencsekerék már nem nyílik meg és nem pörög magától. Csak szól, hogy kaptál egy pörgetést, és akkor pörgetsz, amikor akarsz.',
            'Megéri a munka: amit barkácsolsz, a kereskedőnél többet ér, mint az alapanyagai külön (+30%, szerszámonként és műhelyben még több). Főleg a főtt ételek, a kovácsolt eszközök és a tárolók drágultak.',
            'Új játékosoknak: ha a játékot a Facebook, Messenger vagy Instagram beépített ablakában nyitod meg (ahol nem működik a GPS), a játék szól, és egy gombbal megnyithatod Chrome-ban. Az első indításkor pedig elmagyarázza, miért kell a helyzeted, mielőtt a telefon rákérdez.',
            'A képernyő legalján egy vékony csík mutatja az életet, az ételt, a vizet és az erőt. Ablakok fölött is látszik, így a hátizsákban pakolva is tudod, mennyire vagy szomjas.',
            'Napló a térképen: a NAPLÓ gombbal kinyitható, görgethető, és a hosszú üzenetek is végig olvashatók. A felugró üzenetek tovább maradnak kint, ha hosszúak, és koppintásra eltűnnek.'
        ] },
        { v: '0.1.152', date: '2026-12-12', title: 'Relikviák, trófeafal, erősítés, Gyűjtő', items: [
            'Mostantól a ritka és értékes tárgyaknak is van értelme, nem csak eladni lehet őket. Új gomb az alsó sorban: Trófeák (és a menedékedben is). A relikviát a Készletben koppintva is felveheted.',
            'Az alsó sor átrendezve: Csapat, Barkács, Küldetés, Készlet, Trófeák, Ranglista, Menü. A Menü gomb a jobb felső sarokból a sor végére került.',
            'Relikviák: a négy ritka relikvia egyikét viselheted. Mindegyik erős hatást ad, de ára is van (pl. a Gravi +8 kg teherbírást ad, de −10 max HP-t). Bármikor cserélheted; halálkor a hullazsákba kerül.',
            'Kiállítás a menedékben, három helyen: trófeafal (12 féle trófea, darabonként +1% sebzés), vitrin (16 féle értéktárgy, darabonként +1% XP) és polc (8 féle ritkaság, darabonként +2 max HP). Minden fajtából egy darab tehető ki, és ami kint van, az végleg ott marad. A még hiányzó darabok szürkén látszanak, így látod, mi van még hátra.',
            'Új trófeák: a ghoulok, a Fenevad, az Árnyék, a Ködlény, a Csontrágó, a Falkavezér, a Fészekanya és A Hangoló ritkán trófeát hagy maga után. A fácánból is lehet trófea.',
            'Erősítés: a felvett fegyvereidet, ruháidat és táskádat a menedékedben megerősítheted anyagokból és pénzből, +5-ig (pl. AK-47 +3). Fegyver: +8% sebzés, ruha: +1 védelem, táska: +1 hely és +2 kg szintenként. A szint a tárgyé: ha eladod, elcseréled vagy meghalsz, vele megy. A jobb tárgy erősítése drágább.',
            'A Gyűjtő: a kereskedőknél minden héten 3 kérése van (trófea, értéktárgy, ritkaság vagy bőr), és jól megfizeti őket: többet ad, mint a kereskedő. Ha mindhármat teljesíted, egy Túlélő Ládát is kapsz.',
            'Javítva: a lakótárs-meghívást most már a meghívó menedékére koppintva is el lehet fogadni a térképen (eddig csak a saját Menedék ablak LAKÓK fülén látszott).',
            'Javítva: a Csapszegvágó most már kopik, amikor a kerítésen át kutatsz vele (a kutatás közbeni mozgástér miatt eddig nem kopott).',
            'Kereskedő: eladáskor a legutóbb kijelölt tárgy kerül az eladási lista tetejére, így mindig látod, mit tettél hozzá.',
            'Csere: ha egy halomra koppintasz (pl. 25 érme), beírhatod, hányat adsz belőle, vagy a MIND gombbal az egészet. Nem kell darabonként kattintgatni.',
            'Több hely: a hátizsák alapból 18 helyes (eddig 15), és 70 kg-ot bírsz (eddig 60).',
            'A menedékbe két új, nagyobb tároló építhető a műhelyben (és ritkán találni is): Ponyvás Raktárláda (+40 hely) és Vasalt Konténerláda (+60 hely). Minden tárolóból fajtánként 3 építhető be (eddig 2).'
        ] },
        { v: '0.1.151', date: '2026-12-12', title: 'Karácsonyi segélygyűjtés', items: [
            'Új világesemény január 6-ig: karácsonyi segélygyűjtés. A városházán felajánlhatod a fölösleget: ételt, vizet, kötszert, rongyot, gyertyát, lőszert és még sok mást. Koppints a városházára, és válaszd a Gyűjtés gombot.',
            'Közös, országos cél: ha összegyűlik 6000 pont, minden adományozó, aki legalább 20 ponttal hozzájárult, átvehet egy Téli Ládát a városházán.',
            'A Zóna veszélyesebb lett: több kóborló szörny jár az utcákon (éjjel még több), gyakrabban és messzebbről rontanak rád, és az épületekben is többször vár ellenség. A kezdőket (3. szint alatt) továbbra sem támadják meg.',
            'Több gyengébb ellenség jön, és ezek gyakrabban rontanak rád: érdemes harcolni velük. Az erősebbek ritkábbak lettek.',
            'Új: iránymutató. A saját jelölődön egy kis sárga nyíl mutatja, merre nézel (a Discordon kértétek). Androidon magától működik; iPhone-on koppints egyszer a saját jelölődre, és engedélyezd az iránytűt. Ha nincs iránytű, séta közben a GPS-ből mutatja az irányt.',
            'Új: ha egy épületre koppintasz, de túl messze vagy, a térképen egy zöld szaggatott terület mutatja, honnan érheted el (szintén Discord-ötlet). 10 másodperc után eltűnik.',
            'Egy épületben mostantól egy tárgyat találsz (eddig néha kettőt-hármat). Plusz tárgy csak a Kincsvadász és a Hulladékgyűjtő képességgel, illetve az eseményekből jöhet. Az étel és az ital is ritkább lett: a Zónában a kaja kincs.',
            'Kicsit gyorsabban éhezel és szomjazol játék közben: a teli étel-csík kb. 2 óra 40 perc, a víz kb. 1 óra 45 perc alatt fogy el (eddig 3, illetve 2 óra). Offline továbbra sem fogynak.',
            'A menekülés is nehezebb: alapesetben 55% eséllyel sikerül (eddig 70%), fáradtan még kevesebbel. A mentősíp továbbra is biztos menekülést ad.',
            'A legnagyobb adományozók listája ott látható a gyűjtésnél. Ami a gyűjtésbe kerül, azt nem kapod vissza: a rászorulókhoz megy.'
        ] },
        { v: '0.1.150', date: '2026-12-12', title: 'Fair play', items: [
            'Emlékeztető a szabályzatból: egy ember – egy fiók. Ha a családban vagy a lakásban többen játszotok ugyanarról a wifiről, az rendben van; ha kérdés van, írjatok a Menü → Csevegés részben.'
        ] },
        { v: '0.1.148', date: '2026-12-12', title: 'Éjjellátó · apró javítások', items: [
            'A PNV-10T Éjjellátó Készülék végre tudja, amire való: ha a fejeden viseled, éjszaka is ugyanolyan messzire látsz, mint nappal, lámpa nélkül, és a lámpád sem fogy közben.',
            'Javítva: a Menü → Hiányzó épület gomb nem nyitotta meg az ablakot.',
            'Ha gyenge netnél vagy a Facebook böngészőjében a játék egy része nem töltődik be, most szól, és egy gombbal újratölthető. A belépés gomb sem „néma” többé, ha még töltődik az oldal.',
            'Javítva (még egyszer): a telefon feloldása után a régi, elavult GPS-jelek miatt néha még mindig megjelent a „nagyot ugrott a GPS-pozíciód” üzenet. Most a játék kiszűri a régi jeleket, és a feloldás vagy újracsatlakozás utáni első másodpercekben nem figyeli az ugrást.',
            'Javítva: a közös menedékbe szóló meghívás most azonnal megjelenik a meghívottnál, nem csak újraindítás után. Elfogadni úgy a legegyszerűbb, ha a menedéknél állva rákoppintasz a térképen: megnyílik a meghívás.',
            'Javítva: a Csapatboltban, a banknál, a kocsmában és a többi szolgáltatásnál, valamint a Városházi segély és a Hiányzó épület ablakban a bezáró X ugyanakkora, mint máshol, és nem lóg bele a görgetősáv.'
        ] },
        { v: '0.1.146', date: '2026-12-11', title: 'Városházi segély · Hiányzó épületek · javítások', items: [
            'Nincs rajta a házad a térképen? Új: Menü → Hiányzó épület. Állj oda, ahol az épület hiányzik, és jelezd nekünk: berajzoljuk a térképre, és értesítést kapsz, ha már ott van.',
            'Ugyanitt az 5. szinttől lerakhatod a saját házadat, ahol állsz, ha 30 méteren belül nincs épület a térképen. Ezt menedéknek foglalhatod, mint bármelyik házat. Fiókonként egy lehet, és nem kutatható át.',
            'Új: szintjutalom. Minden 5. szint után (5., 10., 15., 20. és így tovább) segélycsomag vár rád a városházán. Sétálj el a legközelebbi polgármesteri hivatalhoz, koppints rá, és válaszd a Segély gombot.',
            'Az 5. szinten kezdő segélycsomag jár (étel, víz, kötszer, fájdalomcsillapító), a 10. szinten egy bővebb csomag egy Túlélő Ládával.',
            'A 15. szinten Menedékalapító Csomagot kapsz. Ha már van menedéked, helyette két ládát.',
            'A 20. szinttől minden 5. szinten ládák és készpénz járnak, és a magasabb szinteken egyre több.',
            'Aki már magasabb szinten van, utólag mindegyik csomagot megkapja: egyenként veheted át őket a városházán. Minden jutalom csak egyszer jár: halál és újrakezdés után a már átvetteket nem kapod meg újra.',
            'Javítva: kis képernyőn és a Facebook beépített böngészőjében a regisztrációs ablak most már görgethető, így a regisztráció gomb is elérhető.',
            'Javítva: ha lezártad a telefont, elmentél valahova (például autóval), és ott újra megnyitottad a játékot, tévesen „nagyot ugrott a GPS-pozíciód” üzenetet kaptál, és 2 percig nem kutathattál. Ez már nem fordul elő.',
            'Wiki javítás: az étel és a víz csak játék közben fogy. Ha kilépsz, megállnak, offline nem éhezel és nem halsz meg.',
            'Javítva: a kereskedőnél eladáskor a hátizsák listája nem ugrik vissza a tetejére, ha lent kijelölsz egy tárgyat.',
            'Javítva: a bankban lottóvásárlás után rögtön frissül a készpénzed, nem kell újranyitni az ablakot.',
            'A Hibavadász jelvénybe a chatben vagy Discordon jelzett hibák is beleszámíthatnak, nem csak a hibajelentő gombbal küldöttek.'
        ] },
        { v: '0.1.145', date: '2026-12-11', title: 'Saját térkép · tisztességes játék', items: [
            'A térkép mostantól a saját szerverünkről jön: nincs többé „Account Limit Exceeded” felirat, akárhányan játszunk.',
            'Barkács: a „csak ami kész” szűrőnél nem nyílik ki magától minden csoport, és a lista sem ugrik el olvasás közben.',
            'A stáb mostantól észreveszi, ha valaki a saját másik fiókjával tölti fel magát pénzzel vagy tárgyakkal. A családok és lakótársak nyugodtan játszhatnak együtt: a játék senkit nem büntet magától, csak a stáb néz rá a gyanús esetekre.',
            'Az adatkezelési tájékoztató ennek megfelelően kiegészült.'
        ] },
        { v: '0.1.144', date: '2026-12-11', title: 'Zsibárus Kálmán: adj-vegyél a többi túlélővel', items: [
            'Új szereplő: Zsibárus Kálmán, a bizományos. Ott találod, ahol kereskedő van (a kereskedő ablakában a Zsibárus fülön).',
            'Bármit kitehetsz nála eladásra, a saját áradon: Kálmán elteszi, és bárki megveheti az országban, bármelyik Zsibárusnál. Ha elkel, a pénz a bankszámládra kerül, és értesítést kapsz.',
            'A pult rendezett: kategóriák (fegyver, ruházat, eszköz, élelem, gyógyszer, alapanyag), kereső, és tárgyanként csoportosítva látod, hány ajánlat van, összesen hány darab, és mennyibe kerül darabja, a legolcsóbb elöl.',
            'Az ajánlat 3 napig él; ami nem kelt el, bármelyik Zsibárusnál visszaveheted. Az ár legfeljebb a kereskedői érték ötszöröse lehet.',
            'Eladni csak bankszámlával lehet: a számla az első bankos látogatáskor nyílik meg (aki már használta a bankot, annak megvan). Vásárolni enélkül is tudsz.',
            'Kálmán jutalékot kér az eladásból. Minél többet adsz el nála, annál jobban ismer: több ajánlatod lehet egyszerre, és kisebb a jutalék.',
            'Vásárnap: minden héten egy meglepetésnapon fele annyi a jutalék. Aznap a rádió és a játék is szól róla.'
        ] },
        { v: '0.1.143', date: '2026-12-10', title: 'Színes tier-keretek · elfelejtett jelszó · Hibavadász', items: [
            'Elfelejtetted a jelszavad? A belépésnél koppints az „Elfelejtetted a jelszavad?” feliratra, add meg a felhasználóneved vagy az e-mail-címed, és a regisztrációkor megadott címre küldünk egy linket. Azzal új jelszót állíthatsz be (a link 1 óráig érvényes).',
            'Új: Menü → Jelszó módosítása. A mostani jelszavaddal bármikor újat állíthatsz be.',
            'Biztonság: jelszócsere után a többi eszközön (másik telefon, gép) újra be kell lépni.',
            'A tárgyak kerete mostantól mindenhol a tier-besorolásuk szerint színes, mint a ládanyitásnál: zöld (Tier 2), kék (Tier 3), lila (Tier 4), arany (Tier 5). A hátizsákban, a felszerelésnél, a raktárban és a műhely receptjeinél is első ránézésre látod, mennyire jó egy holmi.',
            'Új jelvény: Hibavadász. Ha egy hibajelentésedből javítás lesz, az beleszámít; 10 hasznos jelzés után a profilodon ott a jelvény, mellette a jelzéseid száma. Köszönjük, hogy segítetek jobbá tenni a játékot!',
            'Adomány a szereplőknek: most kiírja, hány forint értékű volt, amit odaadtál, és ha ez még nem ért bizalmi pontot, mennyi hiányzik a következőhöz.'
        ] },
        { v: '0.1.142', date: '2026-12-10', title: 'Közös menedék', items: [
            'Lakótársak: a menedékedbe beköltözhet a barátod, a párod vagy egy családtagod. Menedék → LAKÓK fül: írd be a nevét, és hívd meg.',
            'Minden lakótársnak külön pótágy kell: a lakótárs-fekhely három szintje egy, kettő, majd három lakótársnak ad helyet.',
            'A meghívást a menedéknél állva lehet elfogadni. A közös menedéket is csak az használhatja, aki ott áll mellette, messziről senki sem nyúlhat bele.',
            'Lakótársanként beállíthatod, mit szabad: tárgyat betenni, kivenni, pénzt betenni, kivenni, a műhelyeket használni, a kertben dolgozni. A fekhely mindenkinek jár, a lakótárs is gyorsabban pihen és gyógyul rajta.',
            'Új kassza a menedékben: pénzt tehetsz félre, és a lakótársak is hozzájárulhatnak. A naplóban látszik, ki mikor mit tett be vagy vett ki.',
            'Csapatbolt: felajánlani és kivenni most már a csapat központjánál is lehet, így akinek nincs menedéke, az is eléri. Lakótársként a közös menedékből is megy.',
            'Csapatfutár: akinek még nincs menedéke, és a csapat központja is messze van, az bárhonnan felajánlhat a csapatboltba. Amit kivesz, azt a futár kb. 1 óra múlva hozza el (ha nem fér el, a vésztárolóba). Ha lesz menedéke, onnantól otthon intézi.',
            'Egyszerre csak egy helyen lakhatsz: beköltözéskor a saját menedéked megszűnik, ezért előbb ürítsd ki a raktárát. Építeni, fejleszteni és költözni továbbra is csak a tulajdonos tud.'
        ] },
        { v: '0.1.141', date: '2026-12-10', title: 'Kerítésen át · javítások: erő, hullazsák, súlyok', items: [
            'Ha egy helyben állsz (főleg épületben), a GPS ugrálása többé nem számít sétának: nem fogy tőle az erőd, és közben rendesen pihensz.',
            'A hullazsákot messzebbről is felveheted (65 m-ről), így akkor is eléred, ha egy belső udvarban lévő épületnél van.',
            'Szétszerelés: a Szétesett Szekrény, a raklap, a törött szék és néhány más lom súlya javítva – már nem lesz nehezebb az, ami belőlük kijön.',
            'Kerítésen át: a Csapszegvágóval a bekerített ipari helyeket (raktár, gyár, roncstelep, vasútállomás, vízmű, trafóház) 40 méterrel messzebbről is átkutathatod, ha gyalog jöttél oda. Kerítésvágásonként kopik.',
            'Harc: letisztultabb fegyverkártyák a teljes fegyvernévvel, jól látható lőszerszámmal; harc közben elhallgatnak az állatok és az utca hangjai, és lövés előtt nem szól már a fölösleges csippanás.',
            'A wikiben a receptekben és a tárgylistákban minden tárgy mellett ott a képe is.'
        ] },
        { v: '0.1.140', date: '2026-12-09', title: 'Javítás a raktárból', items: [
            'Javítás a menedékben: a raktárban lévő szerszám és anyag (varrókészlet, rongy, ragasztószalag, gépolaj…) is számít, nem kell előbb kipakolni.'
        ] },
        { v: '0.1.139', date: '2026-12-09', title: 'Az ágy gyógyít', items: [
            'A menedék fekhelye mostantól az életedet is tölti, nem csak a fáradtságot: ha mellette pihensz, és nem éhezel, nem szomjazol, sokkal gyorsabban gyógyulsz.',
            'Ha a menedékednél lépsz ki a játékból, kilépve is gyógyulsz, mintha otthon aludnál. A terepen kilépve minden marad a régiben.',
            'A fekhely négy szinten fejleszthető: Fekhely, Matracos ágy, Vaságy, és végül a Plüssborítású franciaágy, a Zóna legkényelmesebb ágya. Minden szint gyorsabban pihentet és gyógyít.'
        ] },
        { v: '0.1.138', date: '2026-12-09', title: 'Teljesen új harcablak', items: [
            'Teljesen új, teljes képernyős harcablak: az ellenfél nagyban, felpattanó sebzésszámokkal, festett fémkeretes fegyverkártyákkal. Minden fegyver máshogy szól és látszik (pisztoly, sorozat, sörétes, mesterlövész, penge, ütő, ököl), a kritikus találat lelassít és ráközelít, az ellenfél támadása rázkódással és piros villanással jár. Gyógyítás, dobás (molotov lángjai, vakítógránát), kitérés, menekülés és a harc vége is saját animációt kapott. Kevés életnél szívdobogás és lüktető piros szél figyelmeztet. A játékosok elleni harc is ezt az ablakot használja.'
        ] },
        { v: '0.1.137', date: '2026-12-09', title: 'Hullazsák-nyíl · érthetőbb tervrajzok', items: [
            'Ha a hullazsákod nem látszik a térképen, a képernyő szélén egy nyíl mutat felé, és kiírja, milyen messze van és mennyi időd van még felvenni. Rákoppintva a térkép megmutatja a karakteredet és a zsákot együtt.',
            'A tárgyak „Hogyan szerezd meg” részében és a wikiben most látszik, melyik tervrajz kell egy recepthez (és hogy elolvastad-e már). Az Esővizes Hordóhoz ugyanaz a Tervrajz: Esővízgyűjtő kell, mint a menedékbeli építéshez.'
        ] },
        { v: '0.1.136', date: '2026-12-09', title: 'Új lottó · kereskedő 6 óránként · csapatbolt utánrendelés', items: [
            'Új lottó a bankban: 4 számot jelölsz meg 1 és 20 között (vagy gépi tippet kérsz), vasárnap 20:00-kor húzás. 2 találattal visszakapod a szelvény árát, 3 találattal 20 000 Ft-ot nyersz, a telitalálat viszi a főnyereményt. Ha senkinek nincs telitalálata, a főnyeremény a következő hétre gyűlik tovább. Az e heti, régi rendszerben vett szelvények árát mindenki visszakapta a bankszámlájára.',
            'Kereskedő: egy kereskedő 6 óránként újra vásárol tőled (40 000 Ft-ig), naponta összesen legfeljebb 120 000 Ft-ot adhatsz el. Így ott is, ahol csak egy kereskedő van, napközben többször eladhatsz.',
            'Csapatbolt: a vezető és a helyettes a csapatkasszából utánrendelhet a gyári kínálatból, tárgyanként. Az utánrendelt adagokra nincs fejenkénti heti korlát.',
            'Menedék: az építkezés azonnali befejezése drágább lett.',
            'Csapatbolt: a felajánlásért mostantól a tárgy értékének 80%-a jár érdemben (eddig 60%), és megszűnt a napi felső határ.',
            'Menedék raktára: ha egy halomra koppintasz, megkérdezi, mennyit teszel be vagy veszel ki, a darabszámot egyszerűen beírod. Húzással továbbra is az egész halom mozog.',
            'Harc: amíg az előző lépésed le nem játszódott, a gombok elhalványulnak, és nem fogadnak újabb koppintást. Így a gyors, többszöri koppintások nem torlódnak fel, és mindig látod, mi történt, mielőtt újra lépsz.'
        ] },
        { v: '0.1.135', date: '2026-12-08', title: 'Festett borítóképek a profilon', items: [
            'Profil: a régi szalagminták helyett festett borítóképek közül választhatsz (Romváros, Fagyos erdő, A Zóna, Duna-part, Tábortűz és még több). Akinek eddig minta volt, az a Romvárost kapja, de bármikor átállíthatja. A profilszerkesztő és a profiloldal statisztikái is áttekinthetőbbek lettek.'
        ] },
        { v: '0.1.134', date: '2026-12-08', title: 'Kereskedőnként külön keret · a fölösleg odaadása', items: [
            'Kereskedő: a napi felvásárlási keret mostantól kereskedőnként külön számít. Ha egynél elfogyott, a következő kereskedőnél újra eladhatsz. A gyűjthető hógömbök sem számítanak bele a keretbe, ahogy az ékszer sem.',
            'Szezonbérlet: kötszer, rongy, elem és gyertya helyett fejlesztéshez való anyag jár (gerenda, vaslemez, cső, rézdrót, cement, acéllemez), a Fagyos Csend alatt pedig karácsonyi díszek is, a nagy szinteken ritkábbak (Gázálarcos Mikulás, Sugárzó gömb). Aki már felvett szinteket, azokért utólag megkapja a díszeket.',
            'Barkácsolás: a saját menedékedben a raktárad holmija is számít (alapanyag, víz, gyufa, szerszám), nem kell előbb kipakolni.',
            'Új: a fölösleges holmidat odaadhatod bármelyik állandó szereplőnek (Vendel, Irma, Tódor, Ambrus, Szilvánusz atya). Pénz nem jár érte, de nő nála a bizalmad, szereplőnként naponta legfeljebb egy megbízásnyi. Az atyánál így az áldáshoz is közelebb kerülsz.',
            'Csapatbolt: amit te ajánlottál fel, azt annyi érdemért veheted vissza, amennyit kaptál érte. Így a felajánlások tárolóként is használhatók. A régebbi felajánlások ára nem változik.',
            'Átrendezett, áttekinthetőbb Menü: csoportokba szedve (Hírek és segítség, Extrák, Beállítások). A tetején és az Újdonságok alján egy gombnyomással eléred a Discordot és a Facebook-oldalt. Kérdezz bátran, segítünk!',
            'Javítva: belépés után a karácsonyfa néha csak percek múlva (vagy több újratöltés után) jelent meg a térképen.',
            'Javítva: a csapatboltban egy halom (például 50 lőszer) eddig csak egy darab értékének számított felajánláskor és kivételkor is. Mostantól a teljes halom értéke számít.'
        ] },
        { v: '0.1.133', date: '2026-12-08', title: 'Szezonbérlet · könnyebb kezdés · csapatbolt', items: [
            'Új túlélőknek: a 3. szintig 80 méterről is átkutathatsz egy épületet, így otthonról is elérsz néhány házat. A 4. szinttől újra 30 méteren belülre kell menni.',
            'Az Első lépések új sorrendben: előbb kutatsz, eszel, felöltözöl és barkácsolsz, a séta csak utána jön. A bevezető azt is kiírja, merre van a legközelebbi átkutatható épület.',
            'Az első 100 méter sétáért mostantól egy Túlélő Láda és 5 000 Ft is jár.',
            'Új: Szezonbérlet, a Ranglista ablak tetején. A havi szezonpontod (séta, kutatás, harc, küldetések) 30 szinten visz végig, és minden szinten jutalom jár, minden 5. szinten jobb: ládák, lőszer, gyógyszer, pénz, a 30. szinten Téli Láda. Az első szintek gyorsan jönnek, a későbbiek egyre több pontot kérnek. Minden hónapban újraindul, a halál nem nullázza. Ha jutalom vár, a Ranglista gombon szám jelzi.',
            'Új: Téli kiadás. Sok ismert ruha, táska és fegyver deres változatban: ugyanannyit tud, mint a sima, csak különleges a kinézete. Deres Ládából jönnek (a szezonbérlet nagy szintjein és a csapatboltban a 3. szinttől), és kis eséllyel a Téli Ládából.',
            'Szerencsekerék: most már ki van írva, hogy naponta legfeljebb 10-szer pörgethetsz. Ha több díszt akasztasz fel, a többi pörgetés megmarad, és másnap használhatod.',
            'A hullazsáknak saját képe lett: a térképen és a zsák ablakában is így látod.',
            'Ha gyenge a mobilnet, és nem töltődik be minden, a játék magától újratölt.',
            'A csapatbázis átalakult. Csapatközpont: bárhonnan eléred, itt van a csapatbolt, a képességfa és a fejlesztések. Gyülekezőhely: a csapat pontja a térképen a közös eseményekhez, ingyen kijelölhető.',
            'Új: Csapatbolt két füllel. A gyári kínálatból és a tagok felajánlásaiból érdemért vásárolhatsz. Érdem jár a felajánlásért, a kasszabefizetésért és a csapatküldetésekért, és ez adja a rangodat is a csapatban.',
            'A csapatműhely, a kohó, a gyengélkedő és a csapdakert megszűnt: mindez mindenkinek a saját menedékében van. Az árukat a csapatok visszakapták a kasszába, az anyagaik a felajánlások közé kerültek. Semmi nem veszett el.',
            'Kárpótlásul minden csapattag 100 érdemet kapott, és aki eddig pénzt fizetett be vagy tárgyat tett a közös raktárba, utólag azért is megkapta az érdemet. Akiknek volt bázisuk, azok kasszája +50 000 Ft-ot kapott.'
        ] },
        { v: '0.1.132', date: '2026-12-07', title: 'Keményebb Zóna · csapatműhely', items: [
            'Javítva: a csapatbázis műhelyében és kohójában eddig nem lehetett barkácsolni, mert hiányzott hozzá a gomb. Most a bázison a Csapatműhelyre (vagy a Kohóra) koppintva a BARKÁCSOLÁS ITT gombbal megnyílnak a műhelyes receptek, például a lőszer-újratöltés.',
            'A Zóna veszélyesebb lett: a felszerelés kevésbé véd a találatok ellen, nehezebb elmenekülni, és a tapasztalt túlélőkre hamarabb vadásznak az erősebb ellenfelek. Mindig legyen nálad kötszer, és gondold meg, mibe kezdesz bele!',
        ] },
        { v: '0.1.131', date: '2026-12-07', title: 'Pontosabb tervrajzok', items: [
            'Ha egy tervrajzból műhelyhez (vagy más épülethez) kötött receptet tanulsz, mint a villanógránát, a játék most megmondja, hol barkácsolhatod: egy ilyen épületnél, a menedékedben épített műhelyben, vagy a csapatbázisotok barkácsasztalánál.'
        ] },
        { v: '0.1.130', date: '2026-12-07', title: 'Fagyos szett', items: [
            'Megérkezett a Fagyos szett: tíz jégkék, deres darab (sisak, parka, mellény, nadrág, bakancs, kesztyű, hátizsák, pisztoly, karabély, csákány). Átkutatással nem található, a szerencsekerék legritkább nyereményei mostantól ezek a darabok.',
            'A Fagyos festékek utalványok lettek: a Gyűjteményben a Beváltom gombbal választhatsz érte egy Fagyos szett darabot.'
        ] },
        { v: '0.1.129', date: '2026-12-07', title: 'Hullazsák és áldás · bizalom a szereplőkkel · karácsonyfák a ranglistán', items: [
            'Hullazsák: ha meghalsz, a holmid már nem vész el azonnal. Minden, ami nálad volt, egy hullazsákba kerül 1–2 km-re onnan, ahol elestél. 5 órád van érte menni, és csak te látod a térképen. A viselt tárgyaid megkopnak, és a zsákot az őrzi, aki megölt: győzd le, és a holmid újra a tiéd.',
            'Szilvánusz atya áldása: ha nála eléred a 10. bizalmi szintet, megáld. Áldással a hullazsák közelebb marad (0,5–1 km), semmi nem kopik, és senki nem őrzi. A halállal az áldás is elfogy.',
            'Javítva: a csapat Tábori létszám fejlesztése hibát írt, és közben a szerver is leállhatott egy pillanatra.',
            'A ranglistán (E HÓNAP) új fül: Karácsonyfák. Itt látod a 10 legszebben díszített fát az országban. Budapesten kerületenként áll egy fa, melyik kerület nyer?',
            'Bizalom a szereplőkkel: minden teljesített megbízás bizalmi pontot ad (Vendelnél, Irmánál, Tódornál, Ambrusnál, Szilvánusznál és a vándoroknál is). A bizalom 0-tól 10. szintig nő.',
            'Minden szintlépés után a szereplő nagyobb megbízásokat ad: többet kér, de többet is fizet érte (10. szinten tízszer annyit kér, és kb. négyszer annyi XP-t és pénzt ad). 5. szinttől néha egy jobb tárgyat is ad ajándékba.',
            'Az ismétlődő megbízások változatosak lettek: a szereplők mindig mást kérnek (élelmet, kötszert, fémet, régi ruhát, bármilyen cipőt…), vagy feladatot adnak. Folyamatosan jönnek, nincs napi korlát: aki ráér, egy szereplőnél pár nap alatt is elérheti a 10. bizalmi szintet (kb. 85 megbízás). A nap sokadik megbízása kevesebb XP-t és pénzt ér, a bizalom viszont mindig teljes.',
            'A vándorok (Kincső, Barnabás, a Hamuvándor) a történetük után is visszatérnek egy-egy kéréssel. A bizalmad a beszélgetőablak tetején látszik.'
        ] },
        { v: '0.1.126', date: '2026-12-06', title: 'Gyorsabb szerver', items: [
            'Megtaláltuk és kijavítottuk, ami miatt a szerver időnként több másodpercre megakadt: ilyenkor a kutatás, a csere és minden gomb csak késve reagált. Az adatbázis is a saját szerverünkre költözött, így a játék most jóval gyorsabban válaszol.'
        ] },
        { v: '0.1.125', date: '2026-12-06', title: 'Barkácsolás: körbebarkácsolás ellen', items: [
            'A Bőkezű kéz, a Feltaláló és a Takarékos képesség már nem működik szétszedésnél, és azoknál a tárgyaknál sem, amelyeket össze lehet rakni és szét lehet szedni (pl. fegyver és alkatrészei, ruha és rongy). Így ezekkel nem lehet a semmiből anyagot termelni. A többi barkácsolásnál (étel, gyógyszer, lőszer, eszközök) minden ugyanúgy működik.'
        ] },
        { v: '0.1.123', date: '2026-12-06', title: 'Hiányzó épületek javítása', items: [
            'Ha a térképszolgáltató egyszer hiányos adatot küldött, egy-egy utcában napokig nem látszottak az épületek. Mostantól az ilyen helyeket a játék fél napon belül magától újra lekéri.'
        ] },
        { v: '0.1.122', date: '2026-12-06', title: 'Nagyobb kereskedői keret · gyógyítás harcban', items: [
            'A kereskedő napi kerete 25 000 Ft-ról 40 000 Ft-ra nőtt. A kincset (ékszer, trófea, relikvia) továbbra is korlátlanul megveszi.',
            'Harc: a gyógyszer továbbra sem vesz el kört, de körönként csak egyet vehetsz be. A kötszerhalom már nem ad végtelen életet, a jobb gyógyszernek viszont nagyobb értéke lett. Köszönjük az ötletet!',
            'Gyógyszerek átsorolva: a gyakori kötszerek és tabletták kicsit kevesebbet gyógyítanak és ritkábbak lettek (Steril Kötszer +40, Ibuprofen +20, Gézlap +20, Antibiotikum +25, Nyomókötés +50, Vérzéscsillapító Géz +55), a ritka nagyok (morfium, elsősegélycsomag) maradtak. Így a jobb gyógyszert érdemes megbecsülni.'
        ] },
        { v: '0.1.121', date: '2026-12-06', title: 'Egy település, egy karácsonyfa · rádiójelzés', items: [
            'A Fagyos Csend karácsonyfái: minden településen (városban, faluban) pontosan egy közös fa áll, a polgármesteri hivatal előtt, vagy ha az nincs a térképen, a főtéren. A városrészeknek nincs külön fája, így egy-egy város túlélői együtt díszítik a sajátjukat.',
            'Budapesten kerületenként áll egy fa, a kerületi polgármesteri hivatal előtt. Melyik kerület díszít a legszebben?',
            'Rádió: ha új adás jön a csatornádon, a rádió gombja a térképen számmal jelzi és pulzál. Mostantól azt is mutatja, ha amíg nem voltál a játékban írt valaki.'
        ] },
        { v: '0.1.120', date: '2026-12-05', title: 'Csirkés ételek és rendezett Barkács', items: [
            'Új csirkés ételek: Paprikás Csirke, Csirkepörkölt, Tyúkhúsleves, Rántott Csirke, Rácson Sült Csirke és Füstölt Csirke. A Sült Csirke mostantól egy csirkéből készül, és saját étel lett.',
            'Rendet raktunk a Barkácsban: minden étel a Konyhán van, alcsoportokban (Tűzön sütve, Rácson és füstölve, Fazékban, Bográcsban, Tészták és sütemények, Tartósítás, Konyhai eszközök). A vízforralás és -szűrés az Ivóvíz csoportba került, a fegyverkészítés, a füvek és a vadászat receptjei is alcsoportokat kaptak, a műhely és az olvasztó receptjei pedig a helyükre kerültek.',
            'Néhány recept nevét pontosítottuk, hogy azt ígérje, ami készül belőle (pl. Csőbunkó Betonacélból, Bőr Nyúlprémből).',
            'Menedék: ha otthon, épületen belül ugrál a GPS, a játék mostantól az utolsó néhány perc helyzetének közepét is figyelembe veszi. Így a menedék foglalása és használata (raktár, építés, pihenés) akkor is megy, ha egy-egy jel elugrik. Tipp: állj meg 1-2 percre, lehetőleg ablak mellett.',
            'Javítva: ha több, eltérő frissességű adag volt ugyanabból az ételből vagy italból (pl. egy hamarosan romló és két friss tea), a használat nem abból vont le, amelyikre koppintottál. Mostantól pontosan az fogy, amelyiket kiválasztod. Ha máshonnan fogy (pl. főzésnél), mindig a hamarabb romló adag megy el először.'
        ] },
        { v: '0.1.119', date: '2026-12-05', title: 'Gyorsabb játék, javítások a cserében', items: [
            'Javítva: a csereablakban az összeg beírása közben a mező újra és újra kiürült, és a billentyűzetet is nehéz volt bezárni. Mostantól nyugodtan beírhatod az összeget: akkor küldi el, ha a billentyűzeten a Kész gombra nyomsz, vagy máshova koppintasz.',
            'Ha csere közben valakinek rövid időre megszakad a kapcsolata (rossz térerő, képernyő lezárása), a csere egy percig megvárja, és visszatéréskor folytatható. Eddig azonnal bezárult.',
            'Gyorsabb lett a szerver válasza: séta közben a játék nem torlaszolja el a többi műveletet, így a kutatás és a többi gomb hamarabb reagál.',
            'Javítva: a menedékben építés közben a berendezés lapja másodpercenként újra felugrott. Mostantól nyugodtan nyitva marad, csak az idő számol vissza.',
            'Pontosabbak a megbízások leírásai: ahol csak bizonyos helyek vagy ellenfelek számítanak, most a feladat meg is mondja, melyek (például Fehérholló Irmánál csak gyógyszertár, kórház vagy pláza számít, raktár és ház nem).'
        ] },
        { v: '0.1.118', date: '2026-12-05', title: 'Javítások: csereablak és menedék', items: [
            'Javítva: csere közben, amikor a másik fél berakott vagy kivett valamit, a hátizsákod visszaugrott a tetejére, így nem lehetett nyugodtan keresgélni. Mostantól ott marad, ahol épp nézed.',
            'Javítva: a menedék raktárában telefonon nem lehetett görgetni, és a hátizsák alja nem látszott. Mostantól az egész ablak görgethető, a csempék nagyobbak (6 oszlop), és nem kell végiggörgetni a sok üres helyet.',
            'Új: a menedék raktárában RENDEZ gomb a raktárnál és a hátizsáknál is: típus és név szerint sorba rakja a tárgyakat.'
        ] },
        { v: '0.1.117', date: '2026-12-05', title: 'Csendesebb Zóna', items: [
            'Ritkábban szólnak a háttérhangok: az utcai zajok (szél, nyikorgás, kutyaugatás, varjú) nagyjából 1–2 percenként, a közeli állatok és kóborlók is ritkábban, és két hang között mindig van egy kis csend.'
        ] },
        { v: '0.1.115', date: '2026-12-05', title: 'Javítások: menü és csereablak', items: [
            'Javítva: kisebb képernyőn a Menü alja (Értesítések, Kijelentkezés) nem fért ki, és nem lehetett lejjebb görgetni. Mostantól a menü görgethető.',
            'Javítva: a csereablakban sok tárgynál a hátizsák csempéi laposra nyomódtak, és alig látszottak a tárgyak. Mostantól rendes négyzetek.'
        ] },
        { v: '0.1.114', date: '2026-12-05', title: 'A könyvek szétesnek', items: [
            'Az elolvasott könyv a régi, megsárgult lapok miatt szétesik, és eltűnik a készletből. A tudás megmarad, de a könyvet már nem adhatod tovább. Ha egy könyvet már ismersz, olvasás helyett add el vagy add oda valakinek.'
        ] },
        { v: '0.1.113', date: '2026-12-05', title: 'E-mail értesítések', items: [
            'Ha szeretnéd, e-mailben is szólunk, ha új esemény, frissítés vagy ajándék vár a Zónában (legfeljebb havonta 2–3 levél). Csak az kap levelet, aki ezt külön kéri: a játékban egyszer rákérdezünk, és a Menü → E-mail értesítések alatt bármikor fel- vagy leiratkozhatsz. Minden levél alján is van leiratkozó link.',
            'Frissült az adatkezelési tájékoztató: bekerült a hírlevél, és a levélküldő szolgáltató (Brevo).'
        ] },
        { v: '0.1.110', date: '2026-12-04', title: 'Szereplők és megbízások', items: [
            'Új: a Zónában túlélők adnak munkát. Hordós Vendel a kocsmákban, Fehérholló Irma doktornő a kórházakban és gyógyszertárakban, Vasmarok Tódor a kereskedőknél, Csendes Ambrus, az öreg vadász a tanyákon és piacokon, Harangos Szilvánusz atya a templomokban. Koppints a helyre, és válaszd a nevüket a körmenüben.',
            'Vándorok is felbukkannak a közeledben (sárga keretes portré a térképen): Szélfútta Kincső, Rozsdaszív Barnabás és a titokzatos Hamuvándor. Menj oda hozzájuk, segítséget kérnek.',
            'Minden szereplőnek saját története van: tárgyakat kérnek, harcra, vadászatra, sétára vagy messzi szállításra küldenek, és jól fizetnek érte, néha ritka holmival. A folyamatban lévő megbízásokat a Küldetés gomb alatt látod.'
        ] },
        { v: '0.1.108', date: '2026-12-04', title: 'Deszka a házakból is', items: [
            'Új: házakban, irodákban és kocsmákban törött széket és szétesett szekrényt, boltokban, garázsokban és raktárakban raklapot találhatsz. Kalapáccsal vagy feszítővassal szétszedve (Barkácsolás → Szétszerelés) deszka, szög, a szekrényből rétegelt lemez, a raklapból gerenda is lesz.',
            'Így a menedékhez akkor is juthatsz deszkához, ha nincs barkácsáruház vagy raktár a közeledben.'
        ] },
        { v: '0.1.107', date: '2026-12-04', title: 'Kiegyensúlyozottabb harcok', items: [
            'A 4. szinttől felfelé az ellenségeknek kevesebb élete van, és valamivel kisebbet ütnek. Eddig az erejük gyorsabban nőtt, mint a fegyvereké, ezért a harcok túl hosszúak voltak. Kihívás marad: egy erős ellenfélhez most is kellhet kötszer.',
            'Javítva: ha a kocsmai tippben megnevezett épületben ellenség támadt rád, a győzelem után a rejtett láda nem volt meg. Mostantól a harc után is a zsákmányban találod.',
            'Javítva: egyes érmés (kereskedős) boltoknál a zöld kör és a pénz ikon látszott, de a Kereskedő gomb nem jelent meg. Mostantól minden kereskedőnél ott van.'
        ] },
        { v: '0.1.105', date: '2026-12-04', title: 'Kiegészítők a karakteren', items: [
            'Új: 6 kiegészítő hely a karakteren (Karakter és felszerelés ablak, a figura jobb oldalán). Ide teheted a hasznos tárgyakat: rádió, adó-vevő, távcső, iránytű, térkép, mentősíp, hálózsák, termosz, merőkanál, evőeszköz, bádogbögre, álkulcs, szerencsetárgyak és a pénztárca.',
            'Ezek mostantól csak kiegészítőként hatnak, viszont nem foglalnak helyet a hátizsákban. Koppints a tárgyra a hátizsákban, és válaszd a „Kiegészítőnek” gombot; levenni a kiegészítőre koppintva tudod.',
            'Ami eddig nálad volt, azt a játék magától áttette a kiegészítő helyekre (legfeljebb 6-ot), így senki nem veszít el semmit.'
        ] },
        { v: '0.1.104', date: '2026-12-04', title: 'Zene és hangok', items: [
            'Hangja lett a Zónának: lágy alapzene, harcban feszült zene. Mellette néha egy-egy utcai hang: széllökés, nyikorgó kapu, lobogó ponyva, fémes csörrenés, varjú, távoli kutyaugatás, éjjel bagoly, viharban mennydörgés.',
            'Ami a térképeden van, a saját hangján szólal meg időnként: a malac és a vaddisznó röfög, a tyúk kotkodácsol, a liba gágog, a kecske mekeg, a tehén bőg, az őz riaszt, a róka vonyít, a fácán kakatol, a mutáns kopó vicsorog, a mutáns morog, a kutyafalka ugat, a bandita fütyül. Minél közelebb van, annál hangosabb, és abból az irányból hallod. Hamarosan a többi szörny is hangot kap.',
            'Séta közben hallod a lépteidet: hóban ropognak, esőben cuppognak. Az eső és a hó a valódi időjárást követi. Új hang van a zsákmányra és a barkácsolásra.',
            'Menü → Hangok és zene: a zene, az utca és állatok hangjai, és az effektek külön állíthatók vagy kikapcsolhatók. A hang az első érintésre indul.'
        ] },
        { v: '0.1.103', date: '2026-12-04', title: 'Kóborló ellenségek a térképen', items: [
            'Ellenségek kóborolnak a környékeden, a portréjuk jelzi őket a térképen (csak te látod őket). Koppints rá, ha elég közel vagy: közelharci fegyverrel 30 m, lőfegyverrel 75 m. Legyőzésükért több XP jár, és gyakran van náluk valami.',
            'A piros keretes vérszomjas: ha 30 m-en belülre mész, ő támad rád. Éjjel többen vannak, és vérszomjasabbak. Bank, kereskedő és a menedéked mellett, valamint a 3. szint alatt nem támadnak rád.'
        ] },
        { v: '0.1.102', date: '2026-12-04', title: 'Kereskedők a térképen', items: [
            'A kereskedők, bankok és kórházak a térképen soha nem bújnak el a csoportosított jelölők között: mindig külön látszanak, a többi hely fölött.',
            'Javítva: egyes érmés (kereskedős) boltokra koppintva nem jelent meg a Kereskedő gomb, csak az átkutatás. Mostantól minden kereskedőnél ott van.'
        ] },
        { v: '0.1.101', date: '2026-12-04', title: 'Hiányzol a Zónából, Toborzóhét', items: [
            'Aki legalább 5 napja nem járt a Zónában, visszatéréskor csomagot kap (láda, kötszer, víz, étel, készpénz; két hétnél hosszabb távollét után egy Fegyveres Láda is), és egy ablakban látja, mi minden jött a játékba, amióta utoljára itt járt.',
            'Toborzóhét december 5-től 14-ig: minden sikeres meghívásért dupla XP és pénz jár, mindkettőtöknek, a Téli Láda mellé.'
        ] },
        { v: '0.1.100', date: '2026-12-04', title: 'Fegyverkészítés', items: [
            'Fegyvert mostantól magad is összerakhatsz: az olvasztóban öntőformába öntöd a fémet, a műhelyben reszelővel és fúróval csövet, zártestet, tokot, elsütőt készítesz belőle, aztán összeszereled. A Rozsda pisztolyhoz nem kell tervrajz, a Fecskétől az AK-47-ig a többihez igen.',
            'A talált lőfegyvert szét is szedheted alkatrészekre (a tárgyra koppintva).',
            'Kiegészítők: a lőfegyveren most egyszerre több is lehet: irányzék, csőtorkolat, alsó sín, oldalsín és tár. Új: vöröspont-irányzék, holografikus irányzék, prizmás céltávcső, kompenzátor, sörétszűkítő, gyári hangtompító, előmarkolat, villaláb, lézeres célzó, fegyverlámpa, dobtár, gyorstöltő.',
            'Fejlesztett alkatrészek: egy műhelyben legfeljebb 3-at építhetsz a fegyveredbe (precíziós cső, versenyelsütő, edzett rugó, könnyített tus, és a ritka modern darabok).',
            'Minden részlet a wikiben: Fegyverkészítés.',
            'A térkép jelölőinek színei tompábbak, jobban illenek a Zónához.',
            'Új csereablak: két oldalon 12-12 hely (amit te adsz, és amit ő ad), alattuk a pénz és egy jelzőfény, ha a másik már jóváhagyta. A saját tárgyadra koppintva visszaveszed, a másikéra a leírását látod.'
        ] },
        { v: '0.1.99', date: '2026-12-03', title: 'Ételek és szerek finomhangolása', items: [
            'A főtt ételek hatása kétszer olyan sokáig tart (1–3 óra), így egy egész séta alatt kitart.',
            'Erősebb lett a Vérpipacs-szirup (+60 élet) és a K-7 injekció (+80 élet, a következő két ütés fél sebzés). Tovább hat a Csonttonik és a Ködcsepp.',
            'Néhány tárgy az erejéhez igazítva: a Rozsda házi sörétes pisztoly, a Hal és sült krumpli és a Sült mutáns hús kicsit gyengébb.'
        ] },
        { v: '0.1.97', date: '2026-12-03', title: 'Könyvek és olvasás', items: [
            'Könyvek: könyvtárakban, iskolákban, házakban, boltokban 19 szakkönyvet találhatsz (elsősegély, vadászat, horgászat, lakatosmesterség, kertészet, fegyverismeret…). Elolvasva kis, de végleges bónuszt adnak. A Zóna-kalauz három kötete együtt extra bónuszt ad.',
            'Nagyon ritka: a Tapasztalt túlélő jegyzetei +1 képességpontot ad (főleg ládákból).',
            'Magazinok: gyorsan elolvashatók, és 1 óráig adnak egy kis bónuszt.',
            'Az olvasás időbe telik, és közben egy helyben kell maradnod. A menedékedben feleannyi ideig tart.',
            'Fontos változás: halálkor mostantól minden tudás elvész, a tervrajzokból, a szakácskönyv-lapokból és a könyvekből tanultak is.'
        ] },
        { v: '0.1.96', date: '2026-12-03', title: 'Labor, harci szerek, függőség', items: [
            'Lepárló és labor: egyes kocsmákban, géptelepeken és gyárakban lepárló, egyes kórházakban, gyógyszertárakban és vegyvédelmi központokban labor van (kis jel a jelölőn). Tervrajzzal a menedékedbe is megépítheted őket.',
            'Új szerek: Hullámkivonat (+30% sebzés), Ködcsepp (messzebbre látsz éjjel), Liliombalzsam (nagy gyógyulás, elmulasztja a mellékhatást), és két titkos, tervrajzos szer a legerősebbek közül. A ködvirág, a hullámliliom és a hullámgomba mostantól ezekhez kell.',
            'Harci szerből naponta legfeljebb 3 használható.',
            'Függőség: aki túl sűrűn használ szert, sóvárogni kezd, aztán elvonási tünetei lesznek. Ellenszer a Keserű elixír, a kórházi méregtelenítés, vagy pár nap pihenés szerek nélkül. A HUD-on egy címke jelzi.',
            'Új képességág: Füvesember (12 képesség) a kertnek, a gyűjtésnek és a szereknek.',
            'Új heti küldetés: készíts teákat, főzeteket, szereket.'
        ] },
        { v: '0.1.95', date: '2026-12-03', title: 'Látványos kert, új térképjelölők, javítások', items: [
            'A veteményes lapján most a kertedet látod: az ágyások a hátsó udvaron állnak, a föld és a növény pedig az állapotuk szerint változik.',
            'A frissen vetett ágyásban magsorok vannak, megöntözve nedves lesz a föld, öntözés nélkül kiszárad és megreped. A növény öt szakaszban nő a csírától a bimbós bokorig, beérve felette lebeg a termés.',
            'Az üvegház ágyásai üvegtető alatt állnak, a táblácskán látod, mi nő az ágyásban. Koppints az ágyásra az ültetéshez vagy a betakarításhoz.',
            'Térkép: a jelölők színe mostantól a hely jellegét mutatja (élelem zöld, bolt türkiz, orvosi piros, katonai narancs, bank lila, hivatal kék…), így messziről is látod, mi van ott. A színek magyarázata a wikiben.',
            'Térkép: az egymásra lógó jelölők egy számozott körbe olvadnak. Koppints rá, és listából választhatod ki a helyet, zoomolás nélkül.',
            'Javítás: a kézben tartott fegyver is számít szerszámnak a barkácsolásnál (pl. a tűzoltó baltával karót hegyezhetsz).',
            'Javítás: a kis napelem szétszedve most tényleg ad elektronikát (rádióalkatrészt) és üvegszilánkot is.',
            'A téli szettek darabjai, a melegítők, a munkásoverál, a símaszk, a motoros dzseki és a vadászkabát is szétszedhetők.'
        ] },
        { v: '0.1.94', date: '2026-12-03', title: 'Kert a menedékben', items: [
            'Veteményes a menedékben (2, 4, majd 6 ágyás): magokat ültethetsz, a növény valós időben érik, akkor is, ha nem játszol. Öntözni kell, trágyával több termés jár.',
            'Üvegház (tervrajzzal): +2 ágyás, gyorsabb érés, és csak itt nő a ritka ködvirág és a két nap alatt érő hullámliliom.',
            'Komposztáló: romlott ételből és csontból trágya.',
            '14 féle mag: kamilla, csalán, menta, csendfű, krumpli, hagyma, paprika, paradicsom és a Zóna növényei (rozsdamoha, vérpipacs, hullámgomba, keserűgyökér, ködvirág, hullámliliom).',
            'Új szerek: Rozsdapor (jobb kitérés, utána gyorsabb éhezés), Vérpipacs-szirup (+40 élet, de álmosít), Csonttonik (több max élet, de gyorsabban szomjazol).',
            'Új eszközök: locsolókanna, mozsár, üvegfiola.'
        ] },
        { v: '0.1.93', date: '2026-12-03', title: 'Gyűjtés, teák és füstölő', items: [
            'Növényfoltok a térképen: a 2. szinttől parkokban, réteken, kertek közelében kamillát, csalánt, mentát és a Zóna furcsa növényét, a csendfüvet szedheted. Metszőollóval többet.',
            'Szárítás szárítóhálón bárhol, vagy jobb aránnyal a menedék új Szárítóján. A szárított növény nem romlik meg.',
            'Új Füvek és szerek fül a Barkácsban: kamillatea, csalánfőzet (gyorsabb gyógyulás), csendfű-tea (gyorsan pihentet, utána egy ideig rosszabbul látsz éjjel) és csendfű-füstölő (ritkábban támadnak a mutánsok, utána lassabban pihensz).',
            'Új küldetéssor a 2. szinttől: Az első gyűjtés. Új napi és heti küldetések is: szedj növényt, készíts teát.'
        ] },
        { v: '0.1.92', date: '2026-12-03', title: 'Főzés', items: [
            'Új Konyha fül a Barkács ablakban: magyar ételek, a lebbencslevestől a bográcsgulyásig. A jó étel egy ideig ételhatást is ad: több max életet, lassabb fáradást, gyorsabb gyógyulást vagy egy kicsit nagyobb sebzést. Az óra alatt látod, meddig tart.',
            '17 új alapanyag (liszt, hagyma, pirospaprika, bab, káposzta, alma, szilva…) a boltokban, tanyákon és konyhákban.',
            'Bográcsozás: bogrács, állvány és tűzrakás kell hozzá. Minden nálad lévő tányér +1 adag, merőkanállal 4 adagot is szedhetsz egy főzésből.',
            'Új eszközök: tepsi, húsdaráló, vágódeszka, tányérok, evőeszköz, bádogbögre. Evőeszközzel és bögrével tovább tart az ételhatás.',
            'Szakácskönyv-lapok: elolvasva egy új receptet tanulsz, köztük a Zóna saját receptjeit is (Mutánsgulyás, Kordon-babgulyás).',
            'Új napi és heti küldetés: főzz ételt.'
        ] },
        { v: '0.1.91', date: '2026-12-03', title: 'Új ellenségek, fegyverek, avatarok, vésztároló', items: [
            'Új küldetéssor az 5. szinttől: SAJÁT MENEDÉK. Lépésről lépésre végigvezet az első menedékeden, a Küldetés gomb alatt követheted. Minden lépés jutalmát magad veszed át, ha elfér nálad. Az első lépésért kalapács jár.',
            'A napi és heti küldetések jutalmát is kézzel veszed át: a kész küldetésnél megjelenik az ÁTVESZEM gomb, több jutalomnál egyszerre is átveheted. Ha elfelejted, nem vész el: nap- vagy hétváltáskor magától jóváíródik.',
            'Az avatarodat mostantól a profilban is lecserélheted (Profil → szerkesztés). Az első csere ingyenes, utána 10 000 Ft. 24 új avatar érkezett: 12 férfi és 12 női túlélő.',
            '14 új lőfegyver: többek között PA-63 pisztoly, AMD-65 gépkarabély, Gepárd nehézpuska, Héja rövidcsövű sörétes és Csákány .45 revolver. A gyengébbek tanyákon, házakban, rendőrségen, a legerősebbek csak katonai helyeken, nagyon ritkán.',
            '12 új, erős ellenség a tapasztalt túlélőknek: Hullámvadász, Kordonszökevény, Csontrágó, Szektás próféta, Páncélos ghoul, Fészekanya, Rozsdás vadász, Ködlény, Mocsári ghoul, Tüzes zsoldos, Kísérleti alany és Falkavezér. Csak akkor bukkannak fel, ha már elég erős vagy hozzájuk.',
            'Új: VÉSZTÁROLÓ a Készletben. Ha egy jutalom, láda vagy ajándék nem fér el nálad, nem vész el: legfeljebb 5 helyen 12 óráig megvár, onnan egy koppintással kiveheted. Betenni nem lehet bele.',
            'Az ellenségek most már veled együtt erősödnek. Ahogy fejlődsz, egyre gyakrabban jönnek Edzett, Veterán, Elit, sőt Rettegett ellenfelek: több életük van, nagyobbat ütnek, de több XP-t és pénzt is adnak.',
            'A tolózár gyakrabban akad: barkácsboltban, raktárban, szerszámos helyeken, és nagy ritkán romos házban is.',
            'Javítás: az értéktárgyak leírásában már nem szerepel, hogy a kereskedő „hamarosan” megveszi őket, mert már megveszi.'
        ] },
        { v: '0.1.90', date: '2026-12-02', title: 'iPhone-javítások', items: [
            'iPhone / Safari: a játék már nem nagyítható bele véletlenül két ujjal vagy dupla koppintással (a térkép nagyítása ugyanúgy működik), és nem ugrál az alsó sáv.',
            'iPhone-on egyszer megjelenik egy tipp: a „Főképernyőhöz adás” után a játék appként, teljes képernyőn fut, Safari-sávok nélkül.'
        ] },
        { v: '0.1.89', date: '2026-12-02', title: 'Téli ikon, javítások', items: [
            'A Fagyos Csend idejére a játék ikonja is téli ruhába öltözött.',
            'Javítás: a ranglista Csapatok fülén most már tényleg megnyílik a csapatok lapja.'
        ] },
        { v: '0.1.88', date: '2026-12-01', title: 'Tárgyinfó a közös raktárban, külön halom a romlandóknak', items: [
            'A közös raktárban egy tárgyra koppintva először egy lap ugrik fel a nevével, és a „MI EZ?” gombbal elolvashatod, mire jó és hol szerezhető. Csak a gombra kattintva veszed ki vagy teszed be.',
            'Romlandó tárgyak: ha egy friss darabot kapsz valamiből, ami már nálad van, az nem teszi lejáróssá az egész halmot. A különböző lejáratú darabok külön halomba kerülnek, így látod, melyik romlik meg hamarabb.'
        ] },
        { v: '0.1.87', date: '2026-12-01', title: 'Nagyobb csapatok', items: [
            'Új fejlesztés a Parancsnoki sátorban: Tábori létszám. A csapatkasszából 20, 25, majd 30 főre bővíthetitek a csapatot (500 000 / 1 200 000 / 2 400 000 Ft).'
        ] },
        { v: '0.1.86', date: '2026-12-01', title: 'Kevesebb kereskedő, átláthatóbb zónák', items: [
            'Az egymást fedő zöld körök már nem sötétednek össze: a kitöltés halványabb, az épületek alatta jól látszanak, a szél vékonyabb.',
            'A zöld köröket ki is kapcsolhatod: Menü → Biztonságos zónák mutatása. A védelem ettől még ugyanúgy működik.',
            'Kevesebb, ritkábban elhelyezett kereskedő: egymástól legalább 2 km-re vannak, így egy faluban 1, egy kisvárosban 2-3, nagyvárosban kerületenként néhány. Elsőként a piacok és a városházák kapnak kereskedőt.',
            'Kutatás közben nem kell megállnod: ha elkezdted az épület átkutatását, utána még 40 méterrel tovább sétálhatsz, a kutatás nem szakad meg.'
        ] },
        { v: '0.1.85', date: '2026-12-01', title: 'Rendezés a közös raktárban, csapatlap a ranglistán', items: [
            'A csapat közös raktárában új RENDEZÉS gomb van: típus és név szerint sorba rakja a tárgyakat, és összevonja az egyforma halmokat.',
            'A közös raktár ablakában a saját hátizsákodat is rendezheted.',
            'A ranglista Csapatok fülén bármelyik csapatra koppintva megnézheted a bemutatkozását, a tagjait és hogy hogyan lehet bekerülni. A dobogón is látszik, hány tagja van a csapatnak.'
        ] },
        { v: '0.1.84', date: '2026-12-01', title: 'Javítás', items: [
            'Ha a telefonod aludt, amíg a játék frissült, az oldal most már magától újratölt, így az új tárgyak (hógömbök, képeslapok) rendesen, névvel és képpel jelennek meg.',
            'iPhone / Safari: a játék már nem nagyít bele magától, amikor beírsz valamit (például belépéskor), és a teljes képernyőt kitölti.',
            'Könnyebbek lettek a szögek: egy marék Acél Szög 0,1 kg (eddig 0,4), az Edzett Acélszögek 0,15 kg (eddig 0,5).'
        ] },
        { v: '0.1.83', date: '2026-12-01', title: 'Darabszám a közös raktárnál', items: [
            'A csapat közös raktárában kiválaszthatod, mennyit teszel be vagy veszel ki egy halomból (például 50 lőszerből 20-at): −/+, FELE vagy MIND.',
            'Az egyforma tárgyak a közös raktárban egy halomba kerülnek, így kevesebb helyet foglalnak.',
            'Javítás: a profilokon most már látszik a felszerelés.'
        ] },
        { v: '0.1.82', date: '2026-12-01', title: 'Javítás', items: [
            'Javítottuk az adventi naptárat: minden ablak naponta egyszer nyitható.',
            'Rendbe tettük a „Hívd meg a barátaidat” kártyát a Küldetések ablakban.'
        ] },
        { v: '0.1.81', date: '2026-11-30', title: 'Megújult ranglista', items: [
            'A ranglista élén egy festett dobogón állnak a hónap legjobbjai: avatar a kerettel, név, cím és pont, a győztes fején koronával.',
            'A többieknél is látszik az avatar a keretével, a címe és a szintje; bárkire koppintva megnyílik a profilja.'
        ] },
        { v: '0.1.80', date: '2026-11-30', title: 'Új taglista a csapatban', items: [
            'A Tagok fülön mindenki saját kártyát kapott: avatar a keretével, a címe, a rangja (vezető, helyettes), a szintje, és hogy online van-e. Koppintásra nyílik a profilja a részletekkel.',
            'Felül egy pillantással látod, hányan vagytok, hányan vannak most online, és hányan segítettek a héten.',
            'Vékonyabb keret, nagyobb tárgyképek és szorosabb rács a készletben, a raktárakban és mindenhol, ahol tárgyhelyek vannak.'
        ] },
        { v: '0.1.79', date: '2026-11-30', title: 'Megújult csapatbázis és menedék', items: [
            'A Bázis fül most egy tábor: középen a tábortűz, körülötte az épületek. Koppints bármelyikre, és alulról felcsúszik a saját lapja a szinttel, az anyagokkal és az építés gombbal.',
            'A csapat-képességfa igazi fa lett: a csapatpontokból ágaznak ki a képességek, kerek jelvényekkel.',
            'A fejlesztések a Parancsnoki sátorban, a 24 órás csapatakciók a Rádióárbocnál vannak.',
            'A közös raktár gombja a csapat fejlécébe került, bármelyik fülről egy koppintással elérhető.',
            'Minden csapatépületnek saját belső képe van a lapja tetején.',
            'A saját menedéked is megújult: a MENEDÉK fülön felülről látod a házadat, és a berendezésre koppintva építheted és fejlesztheted a fekhelyet, a tűzhelyet, a műhelyt, a falakat és a többit.'
        ] },
        { v: '0.1.78', date: '2026-11-30', title: 'Felszerelés a profilokon', items: [
            'Mások profilján is látod, mi van rajtuk: a Profil fülön ugyanazon az alakon jelenik meg a felszerelésük, és koppintásra elolvashatod, melyik tárgy mire jó.',
            'Ha nem szeretnéd, hogy lássák, a Profil szerkesztésénél elrejtheted a sajátodat.'
        ] },
        { v: '0.1.77', date: '2026-11-30', title: 'Megújult adventi naptár', items: [
            'Az adventi naptárból december 18-ig összegyűjtheted a teljes Falusi téli szettet: kesztyű, sapka, nadrág, csizma és pulóver.',
            'Az advent szombatjain (december 5., 12. és 19.) Téli Láda vár az ablak mögött.',
            'Szenteste a meglepetés mellé egy Bundás Vadászkabát, a ritka Sarki Prémes Csuklya és egy Téli Láda is jár.',
            'A legendás „Fagyos Csend 2026” profilkeretet csak az kapja meg, aki mind a 24 ablakot kinyitja. A kihagyott napokat december 26-ig pótolhatod, naponta egyet.',
            'A kereteidet és a címeidet mostantól a profilodban is beállíthatod: Profil → Profil szerkesztése, egy koppintással felkerülnek.',
            'Nagyobb lett a biztonságos zóna a bankok és a kereskedők körül: 75 helyett 120 méteren belül nem lehet támadni.',
            'Új felszerelés-nézet: a Készletben egy alakon látod, mit viselsz. Minden tárgy a helyén van: sapka a fején, kabát a mellkasán, kesztyű a kezén, csizma a lábán, a fegyverek a vállán, a kezében és a combján.'
        ] },
        { v: '0.1.76', date: '2026-11-30', title: 'Hozd a barátaidat a Fagyos Csendbe!', items: [
            'Január 6-ig minden sikeres meghívásért (a barátod a linkeddel regisztrál és eléri az 5. szintet) mindkettőtöknek egy Téli Láda is jár a pénz és az XP mellé.',
            'Új címek a meghívásokért: 3 barát után „Hírnök”, 10 után a legendás „A Zóna Hangja”.',
            'Új plakát a Megosztás fülön: oszd meg a Fagyos Csendet a meghívó linkeddel, egyszer +300 XP és 30 000 Ft jár érte.',
            'A Küldetés ablakban új kártya visz egyenesen a meghívó linkedhez.'
        ] },
        { v: '0.1.75', date: '2026-11-30', title: 'Téli gyűjtemény: hógömbök és régi képeslapok', items: [
            'A Fagyos Csend alatt átkutatáskor hógömböket (12 féle) és régi karácsonyi képeslapokat (8 darab) találhatsz, mindegyiken egy magyar nevezetesség: Országház, Lánchíd, Egri vár, Hollókő, Tihany, Szent Korona és még sok más. Nyisd meg őket, és nagyban is láthatod a téli képüket!',
            'Tedd őket a gyűjtőlapodra: a Küldetés ablakban a Gyűjtemény kártya alatt látod a polcot.',
            'Jutalmak: 4, 8 és 12 hógömb után pénz, Téli Láda, „Hógömbgyűjtő” cím és a csak így megszerezhető „Jégkristály” profilkeret. A 8 képeslap után „Levélhordó” cím és egy rejtett napló.',
            'A képeslapokat egy apa írta haza a családjának, aki mindent megtesz, hogy a legszebb karácsonyuk legyen. Gyűjtsd össze mindet, és olvasd el a történetüket!'
        ] },
        { v: '0.1.74', date: '2026-11-30', title: 'Karácsonyfák a városházánál, jobban látható biztonságos zóna', items: [
            'December 6-tól minden település karácsonyfája a városháza vagy a polgármesteri hivatal előtt áll. Ahol ilyen nincs a térképen, ott a főtéren, és ha az sincs jelölve, a település közepén.',
            'A bank és a kereskedő körüli biztonságos zóna köre most a térképjelek fölött látszik, halványzöld belsővel.',
            'Javítva: a csapatkasszába beírt összeg már nem tűnik el, mielőtt befizetnéd. Új gyorsgombok: +10 e, +50 e, +100 e, Mind.',
            'A kereskedőnél és a lottónál már tetszőleges darabszámot vehetsz (− / + / Max).',
            'Új tárgyinfó: a barkácsablakban, az építéseknél, a csapatbázisnál és a ládák listájában koppints egy tárgy képére, és megmutatja, mi az, mire jó, és hol szerezheted meg (épületek, barkácsolás, láda, kereskedő, vadászat).',
            'A napi bónusz jutalmai mostantól minden héten változnak: Túlélő, Konyha, Műhely és Vadász hét, a Fagyos Csend alatt pedig téli jutalmak. A 7. napon gyakran láda jár.'
        ] },
        { v: '0.1.73', date: '2026-11-30', title: 'Meleg szettek, téli láda, új kereskedő ablak', items: [
            'Három meleg téli szett érkezett: Falusi, Vadász és Sarki expedíciós. Ha 3 darabot viselsz egy szettből, szettbónusz jár (több élet, lassabb fáradás), mind az 5-nél még nagyobb. Néhány darab varrható is.',
            'Téli Láda a kereskedőnél, csak a Fagyos Csend alatt: meleg ruhák, téli étel, díszek és a ritka téli szettek.',
            'A ládákban sokkal több féle tárgy lehet, a legnagyobb nyeremény viszont ritkább lett. Az ajándékcsomagokba is több tárgy került.',
            'Új kereskedő ablak: a teljes hátizsákod egy rácsban, minden tárgyon ott az ár. Jelöld ki, amit eladnál, és egy gombbal eladod.',
            'Szebb lett a csapat Bázis füle: kártyák, képek, az építéshez kellő anyagok képpel.',
            'A bank és a kereskedő körüli biztonságos zóna jobban látszik a térképen.'
        ] },
        { v: '0.1.72', date: '2026-11-30', title: 'Nagyobb csapattároló', items: [
            'A csapatbázis tárolója 5 szintes lett, és sokkal több helyet ad: +40, +80, +130, +190, végül +260 hely a közös raktárban.'
        ] },
        { v: '0.1.71', date: '2026-11-30', title: 'Csapatbázis és csapat-képességfa', items: [
            'A csapat saját bázist alapíthat a térképen (Csapat → Bázis fül). Mindenki látja a bázisokat, a sajátodat arany keret jelzi.',
            'A bázison építhettek csapattárolót (több hely a közös raktárban), műhelyt, kohót, gyengélkedőt (gyorsabb gyógyulás és pihenés) és csapdakertet (magától fog a közös raktárba). Az anyag a közös raktárból fogy.',
            'Csapat-képességfa: a heti csapatküldetésekért csapatpont jár, ebből minden tagnak szóló képességeket nyithattok (kevesebb üres épület, több XP, lassabb éhezés, lassabb fáradás, kedvezmény).',
            'A csapat fejlesztései és akciói is a Bázis fülre kerültek.'
        ] },
        { v: '0.1.70', date: '2026-11-30', title: 'Kevesebb romos ház az iparterületeken', items: [
            'Az iparterületeken, kereskedelmi övezetekben, vasúti területeken, tanyákon és katonai területeken álló épületek a környékhez illő épületek lettek: raktár, gyár, garázs, autóbontó, bolt, géptelep és így tovább. A lakóházak továbbra is romos házak.',
            'A térkép környékenként frissül: ahol jársz, ott a környék betöltésekor megjelennek az új épülettípusok.'
        ] },
        { v: '0.1.69', date: '2026-11-30', title: 'Új csapatfejlesztések és csapatakciók', items: [
            'A csapatkasszából tartós tagbónuszokat vehettek: több XP (Közös tapasztalat), kevesebb üres épület (Felderítő hálózat) és kedvezmény a szolgáltatásokból (Törzsvendég kártya).',
            'Csapatakciók 24 órára, minden tagnak: Lakoma (lassabban éhezel, szomjazol), Edzőtábor (+15% XP), Szerencsenap (kevesebb üres épület).',
            'A vezető vagy a helyettes veszi meg a Csapat oldalon; minden tag értesítést kap róla.'
        ] },
        { v: '0.1.68', date: '2026-11-30', title: 'Közös raktár a Csapat oldalon', items: [
            'A csapat közös raktárát a Csapat oldalon nyitod meg, és bárhonnan használhatod, nem kell a menedékedhez menned. Bármelyik tag betehet és kivehet. Harc közben nem érhető el.'
        ] },
        { v: '0.1.67', date: '2026-11-30', title: 'Biztonságos zónák a térképen, több kereskedő', items: [
            'A bankok és a kereskedők körüli biztonságos zónát zöld szaggatott kör mutatja a térképen.',
            'Kisebb településeken is van kereskedő: a városházák egy részén, és néhány boltban, áruházban, barkácsáruházban.'
        ] },
        { v: '0.1.66', date: '2026-11-30', title: 'Banki átutalás', items: [
            'A bankban bárkinek utalhatsz pénzt a számládról az ő számlájára, akkor is, ha messze van. A díja 2% (legalább 100 Ft), a címzett értesítést kap.',
            'Csere: a beírt készpénz nem vész el gépelés közben, és magától elmegy; látszik, mennyi pénz van nálad.'
        ] },
        { v: '0.1.64', date: '2026-11-30', title: 'Új barkács ablak', items: [
            'A receptek lenyíló csoportokban vannak; a játék megjegyzi, melyik csoportot nyitottad le.',
            'A hozzávalók, szerszámok, a tűz és a víz képekkel látszanak: zöld keret, ha megvan, piros, ha hiányzik, alatta hogy mennyi van és mennyi kell.',
            'Keresés a receptek között, és „Csak ami kész” szűrő. Ami elkészíthető, az mindig a csoport elejére kerül.',
            'Ha újdonság van, piros jelzés mutatja a Menü gombon, amíg meg nem nézed.'
        ] },
        { v: '0.1.62', date: '2026-11-29', title: 'Újdonságok', items: [
            'Menü → Újdonságok: itt mindig megtalálod, mi változott. Frissítés után belépéskor egyszer magától is felugrik.',
            'A wikiben is van Újdonságok oldal.'
        ] },
        { v: '0.1.61', date: '2026-11-29', title: 'Új ruhák, grillezés, füstölés, csapdák', items: [
            'Új ruhák: Melegítő Felső és Nadrág, Munkásoverál, Símaszk, Motoros Bőrdzseki, Vadászkabát.',
            'Grillrács: a nyers hús tűz fölött Grillezett Hús lesz (+45 éhség).',
            'Füstölőláda: sóval füstölt hús, ami nem romlik meg.',
            'Nyúlcsapda és Varsa: kihelyezed, pár óra múlva megnézed, mit fogott. Csak te látod a térképen.'
        ] },
        { v: '0.1.60', date: '2026-11-29', title: 'Szolgáltatások, tárolók, rejtekhely', items: [
            'Edzőtermi bérlet: egy napig 2 óra a pihenő az edzések között.',
            'Műhelyes: fegyverfinomítás (+5% sebzés fokonként, háromszor) és tárgyfelújítás teljes tartósságra.',
            'Kocsma: egy kör (kevesebb fáradás), és a hírszerző, aki egy ládát rejtő épületet súg.',
            'Motel és szálloda: teljes pihenés pénzért.',
            'Rádióhirdetés az országos csatornán.',
            'Biztosítás: halálkor a legértékesebb felvett tárgyad megmarad.',
            'Heti lottó a bankban, vasárnap 20:00-kor húzás.',
            'Tárolók a menedékbe: Tárolóláda, Fémszekrény, Páncélszekrény (több raktárhely).',
            'Rejtekhely Láda: bárhol elásod, csak te látod és nyitod ki.',
            'Csapatkassza fejlesztései: közös raktár és csapatbónusz.',
            'A Zóna ládákban ritka tárgyak is lehetnek (nagyon ritka fiók).'
        ] },
        { v: '0.1.59', date: '2026-11-29', title: 'Zóna ládák', items: [
            'Négy láda a kereskedőnél (Túlélő, Fegyveres, Ruha, Műhely): pörgetéssel nyílik.',
            'Csak ládából szerezhető tárgyak: Zóna Vadász Karabély, Aranyozott Macseta, Fosztogató Hátizsák és még öt.',
            'A ritka ládák épületekben is előkerülhetnek.'
        ] },
        { v: '0.1.58', date: '2026-11-29', title: 'Gazdaság, vérdíj', items: [
            'A kereskedő napi kerete 25 000 Ft, de a kincset (ékszer, trófea, relikvia) korlátlanul és jól megveszi.',
            'A megmunkált anyag és a vadtetem többet ér, a talált felszerelés kevesebbet.',
            'Vérdíj: pénzt tehetsz egy bandita fejére, aki legyőzi, megkapja.',
            'Banki pénzfelvétel díja 1%.',
            'A profilban működik a Csere gomb.'
        ] },
        { v: '0.1.57', date: '2026-11-29', title: 'Bankszéf, orvos, kereskedő árui', items: [
            'A kereskedő alapdolgokat is árul, napi korláttal.',
            'Bankszéf: a széfben lévő tárgy halál után is megmarad.',
            'Orvos a kórházakban: pénzért teljesen meggyógyít.',
            'A városi műhelyben a műhelyes pótolja a hiányzó javítóanyagot.',
            'Menedék: az építkezés pénzért gyorsítható, a raktár pénzért bővíthető.'
        ] },
        { v: '0.1.55', date: '2026-11-29', title: 'Pénztárca, könnyebb tárgyak, tetem', items: [
            'A pénz bankjegyekben és érmékben van nálad, és helyet foglal. A Pénztárcában mind elfér.',
            'Több teherbírás (60 kg alap), és minden tárgy könnyebb lett.',
            'A nem elférő vadtetem a földön marad, ott feldarabolhatod, és elviszed, ami elfér.'
        ] },
        { v: '0.1.53', date: '2026-11-29', title: 'Forint, bank, kereskedő, csere', items: [
            'A pénz mostantól forint, saját bankjegyekkel és érmékkel.',
            'Bank: a bankban tartott pénz halál után is megmarad.',
            'Kereskedő a piacokon és néhány más helyen: felvásárolja a fölösleget.',
            'Csere más túlélőkkel 50 méteren belül.',
            'A bank és a kereskedő körül biztonságos zóna van.'
        ] },
        { v: '0.1.52', title: 'Romlandó étel', items: [
            'A friss étel valós időben romlik; a keret színe mutatja, mennyire friss.',
            'Kevesebb étel az épületekben. A romlott étel halcsalinak jó.'
        ] },
        { v: '0.1.50', title: 'Szétszerelés', items: ['Minden felszerelést szét lehet szedni alapanyagokra.'] },
        { v: '0.1.49', title: 'Rádió', items: ['Tábori rádió: 40 csatorna, az 1-es országos. Csak rádióval hallasz és adhatsz.'] },
        { v: '0.1.48', title: 'Fémmunka', items: ['Új fémtárgyak és receptek az olvasztóban és a műhelyben.', 'A műhelyben kétszer annyit javítasz.'] },
        { v: '0.1.47', title: 'Műhelyek, olvasztók, edzés', items: ['Városi műhelyek és olvasztók a térképen.', 'Edzés az edzőtermekben: nő a teherbírás.'] },
        { v: '0.1.46', title: 'Felszerelés újrahangolva', items: ['Minden felszerelés átnézve, tierenként több változattal, 16 új darab.'] },
        { v: '0.1.45', title: 'Horgászat', items: ['Fárasztás a kapás után, egyedi súlyú halak, rekordok és ranglista.'] }
    ];
    const api = { CHANGELOG, latest: CHANGELOG[0].v };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') window.SurvivalChangelog = api;
})(this);
