// radioquest.js – v0.2: A RÁDIÓ. Az Első lépések után az adó-vevőből egy ismeretlen hang vezet végig az első napokon:
// séta (nagyobb táska), menedék, fekhely, tűzhely, az első főzés, aztán a 7. szinten búcsúzik, és szól a frakciókról.
// Nem kötelező: a Küldetés gomb alatt bármikor folytatható. Ugyanúgy működik, mint a többi küldetéssor
// (a szerver figyeli a lépéseket, a jutalmat kézzel kell átvenni, ha elfér).
(function (root) {
    const MIN_LEVEL = 1;
    const FAREWELL_LEVEL = 7;
    const STEPS = [
        { key: 'bag1', mark: [60, 300], title: 'Keresd meg az elrejtett táskát', xp: 50, items: [{ key: 'rag', count: 3 }, { key: 'bandage', count: 1 }, { key: 'canned_food', count: 1 }, { key: 'water_bottle', count: 1 }],
          say: 'Hallasz? ...Jó. Ez a környék már ki van fosztva, a legtöbb házban nem sok maradt. De hagytam neked egy táskát a közelben. Megjelöltem a térképen. Menj oda, és kutasd át az épületet.',
          hint: 'A térképen sárga jelölő mutatja az épületet. Menj oda, és kutasd át. Útközben lehet, hogy ellenségbe botlasz: harcolj, vagy menekülj.' },
        { key: 'km1', meters: 1000, title: 'Gyalogolj 1 kilométert', xp: 60, items: [{ key: 'market_tote', count: 1 }],
          say: 'Megvan? Jó. A rongyból kötést is csinálhatsz, ha megsérülsz. Most ne állj egy helyben, a Zóna nem szereti, ha valaki megtelepszik az utcán. Sétálj egy kilométert. Hagytam neked valamit, amibe több minden belefér.',
          hint: 'A karaktered csak a valódi lépéseiddel halad. A számláló lent mutatja, mennyit mentél.' },
        { key: 'bag2', mark: [400, 900], title: 'Keresd meg a futár csomagját', xp: 70, items: [{ key: 'bandage', count: 2 }, { key: 'painkillers', count: 2 }, { key: 'wall_planks', count: 1 }, { key: 'firewood', count: 1 }],
          say: 'Egy futár nem ért haza tegnap. A csomagja még ott van, kicsit messzebb. Megjelöltem. Kötszer és hasznos holmi van benne. Ha ma már nem érsz oda, holnap is ott lesz.',
          hint: 'A sárga jelölő egy távolabbi épületet mutat. Kutasd át.' },
        { key: 'km2', meters: 2000, title: 'Gyalogolj összesen 2 kilométert', xp: 80, items: [{ key: 'shelter_kit', count: 1 }],
          say: 'Ügyes vagy. Most már tudod, hogy a lábad a legjobb fegyvered. Kell egy hely, ahol aludhatsz. Sétálj még, addig összekészítek neked egy menedékalapító csomagot.',
          hint: 'Közben kutass át épületeket: a menedékhez és a fekhelyhez deszka és rongy is kell majd.' },
        { key: 'claim', title: 'Foglalj el egy épületet menedéknek', xp: 80,
          say: 'Megvan a csomag. Válassz egy házat, ami közel van hozzád, akár a sajátodat. Ott leszel biztonságban.',
          hint: 'A térképen NYOMD HOSSZAN az épületet, amit a menedékednek szánsz, és válaszd az elfoglalást.' },
        { key: 'bed', title: 'Építs fekhelyet', xp: 80, items: [{ key: 'firewood', count: 2 }],
          say: 'Egy menedék ágy nélkül csak egy fal. Csinálj magadnak fekhelyet: két deszkacsomag és pár rongy kell hozzá.',
          hint: 'Nyisd meg a menedéket (hosszú nyomás rajta) → Fekhely → ÉPÍT. Mellette gyorsabban pihensz és gyógyulsz.' },
        { key: 'hearth', title: 'Építs tűzhelyet', xp: 100, items: [{ key: 'potato', count: 2 }, { key: 'onion', count: 2 }, { key: 'lard', count: 1 }],
          say: 'Hideg van, és éhes leszel. Építs tűzhelyet: egy lánc, egy cső és egy vaslemez. A láncot a vándorkereskedők is árulják, ha nem találsz.',
          hint: 'Menedék → Tűzhely → ÉPÍT. A tűzhelyen gyufa nélkül főzhetsz, és egyszerre több ételt is feltehetsz.' },
        { key: 'cook', title: 'Főzz valamit a tűzhelyen', xp: 100, items: [{ key: 'crate_survival', count: 1 }],
          say: 'Most gyújtsd be. A tűzifát a fekhely után adtam. Tegyél fel valamit, és amíg fő, nyugodtan elmehetsz. A tűz megvár.',
          hint: 'Menedék → Tűzhely → HASZNÁL → BEGYÚJT, aztán FELTESZ. Paprikás krumplihoz krumpli, hagyma, pirospaprika és zsír kell.' },
        { key: 'km5', meters: 5000, title: 'Gyalogolj összesen 5 kilométert', xp: 150, items: [{ key: 'crate_tools', count: 1 }],
          say: 'Hallottál már Hordós Vendelről? A kocsmákban találod. Sok mindent tud, és sok mindent kér. Járj sokat, keresd meg, és hallgasd, mit mond.',
          hint: 'A kocsmákban és csárdákban Hordós Vendel ad munkát. Közben a séta számít.' },
        { key: 'farewell', level: FAREWELL_LEVEL, title: `Érd el a ${FAREWELL_LEVEL}. szintet`, xp: 150,
          say: 'Már nem kell, hogy fogjam a kezed. Figyelj a rádióra: négy csoport kezdi kiépíteni a hatalmát a Zónában. Hamarosan neked is választanod kell, kihez állsz.',
          hint: 'A frakciók hamarosan érkeznek. Addig erősödj: szerezz jobb felszerelést, és építsd a menedéked.' },
        { key: 'km10', meters: 10000, title: 'Gyalogolj összesen 10 kilométert', xp: 250, items: [{ key: 'field_satchel', count: 1 }],
          say: '...ha ezt hallod, még mindig úton vagy. Jó. Akik megállnak, azokat a Zóna elnyeli. Tartsd meg ezt a táskát, és ne állj meg.',
          hint: 'Az utolsó lépés: tíz kilométer a rádió bekapcsolása óta.' }
    ];
    // v0.2: A RÁDIÓBESZÉLGETÉS lépésenként. talk: amit a rádiós mond; ask: amit visszakérdezhetsz [kérdés, válasz];
    // yes / no: a válasza az ELVÁLLALOM / MOST NEM gombra; done: amit mond, amikor átveszed a jutalmat.
    const TALK = {
        bag1: { talk: ['Hallasz? ...Jó. Ha ezt hallod, még élsz.', 'Ez a környék ki van fosztva, a legtöbb házban nem maradt semmi. De hagytam neked egy táskát a közelben, egy házban. Kötszer, étel, víz van benne.', 'Elhozod?'],
            ask: [['Ki vagy te?', 'Valaki, aki látta, mi történt a K-7-nél. Ennyi most elég.'], ['Miért segítesz nekem?', 'Mert egyedül senki nem éli túl a Csendet. És mert szükségem lesz rád.']],
            yes: 'Jó. Megjelöltem a házat a térképen. Vigyázz, az úton lehetnek fosztogatók.', no: 'Rendben. A táska megvár. Ha meggondoltad magad, kapcsold be a rádiót.', done: 'Megvan? Jó. A rongyból kötést is csinálhatsz, ha megsérülsz.' },
        km1: { talk: ['Most ne állj egy helyben. A Zóna nem szereti, ha valaki megtelepszik az utcán.', 'Sétálj egy kilométert. Ha megvan, kapsz tőlem valamit, amibe több minden belefér.'],
            ask: [['Miért pont egy kilométer?', 'Mert aki egy kilométert megtesz, az a másodikat is. A többiek az első saroknál feladják.']],
            yes: 'Akkor indulj. Figyelem, merre mész.', no: 'Pihenj, ha kell. De ne túl sokáig.', done: 'Nem rossz. Itt a táska, ebbe több fér. Tele lesz, meglátod.' },
        bag2: { talk: ['Egy futár tegnap nem ért haza. A csomagja még ott van, kicsit messzebb.', 'Kötszer és hasznos holmi van benne. Neki már nem kell.'],
            ask: [['Mi történt a futárral?', 'Árnyak. Éjjel jöttek. Ne kérdezd, mik azok, nem akarod tudni.'], ['Ismerted?', 'Mindenkit ismertem valaha. Most már csak hangok vannak.']],
            yes: 'Megjelöltem. Ha ma már nem érsz oda, holnap is ott lesz.', no: 'Értem. A csomag megvár, a futár már nem siet sehová.', done: 'Megvan a csomag. Jó, hogy legalább ez hazaért.' },
        km2: { talk: ['Ügyes vagy. Most már tudod, hogy a lábad a legjobb fegyvered.', 'Kell egy hely, ahol aludhatsz. Sétálj még, addig összekészítek neked egy menedékalapító csomagot.'],
            ask: [['Hol lakjak?', 'Ahol a legtöbbet jársz. Akár a saját házadban. Csak legyen ajtó, amit be lehet zárni.']],
            yes: 'Jó. Ha összesen két kilométert megtettél, jelentkezem a csomaggal.', no: 'Rendben. De az éjszakák hidegek. Ne várj sokáig.', done: 'Itt a csomag: deszka, szög, zár. Ezzel bármelyik házat a magadénak mondhatod.' },
        claim: { talk: ['Válassz egy házat, ami közel van hozzád. Akár a sajátodat.', 'Ott leszel biztonságban, ott tarthatod a holmidat.'],
            ask: [['Mi lesz, ha valaki betör?', 'Hétvégén előfordul. Ezért kell erős ajtó. Később őrt is állíthatsz.']],
            yes: 'A térképen nyomd hosszan a házat, és foglald el. Szólj, ha megvan.', no: 'Ahogy gondolod. A csomag nálad van, bármikor használhatod.', done: 'Most már van hová hazamenned. Ez több, mint amit a legtöbben elmondhatnak.' },
        bed: { talk: ['Egy menedék ágy nélkül csak egy fal.', 'Csinálj magadnak fekhelyet: két deszkacsomag és pár rongy kell hozzá.'],
            ask: [['Mire jó a fekhely?', 'Mellette gyorsabban pihensz és gyógyulsz. És nem a földön alszol, mint egy kutya.']],
            yes: 'Menedék, Fekhely, ÉPÍT. Hagyok neked tűzifát is, kelleni fog.', no: 'A föld is jó. Egy darabig.', done: 'Na, ez már egy otthon. Itt a tűzifa, hamarosan hasznát veszed.' },
        hearth: { talk: ['Hideg van, és éhes leszel.', 'Építs tűzhelyet: egy lánc, egy cső és egy vaslemez kell hozzá. A láncot a vándorkereskedők is árulják, ha nem találod.'],
            ask: [['Miért nem elég a tábortűz?', 'A tábortűz negyedóra alatt kialszik. A tűzhely órákig ég, és egyszerre több ételt is feltehetsz rá.']],
            yes: 'Jó. Ha kész, hagyok neked pár alapanyagot az első főzéshez.', no: 'Hideg ételt is lehet enni. De nem érdemes.', done: 'Kész a tűzhely. Itt egy kis krumpli, hagyma és zsír. Tudod, mit kell vele csinálni.' },
        cook: { talk: ['Most gyújtsd be a tűzhelyet a tűzifával, amit adtam.', 'Tegyél fel valamit. Amíg fő, nyugodtan elmehetsz, a tűz megvár.'],
            ask: [['Mit főzzek?', 'Paprikás krumplit. Krumpli, hagyma, pirospaprika, zsír. A nagyanyám is ezt főzte, amikor semmi más nem volt.']],
            yes: 'Menedék, Tűzhely, HASZNÁL. Begyújt, aztán feltesz. Jó étvágyat.', no: 'Éhesen nem lehet messzire menni. Gondold át.', done: 'Érzem az illatát innen is. Jó. Ezt a ládát egy katonától kaptam, neked jobban kell.' },
        km5: { talk: ['Hallottál már Hordós Vendelről? A kocsmákban találod.', 'Sok mindent tud, és sok mindent kér. Járj sokat, keresd meg, és hallgasd, mit mond.'],
            ask: [['Megbízhatok benne?', 'Vendelben? Annyira, mint bárkiben a Zónában. Fizet, ha megcsinálod, amit kér. Ez több, mint a semmi.']],
            yes: 'Ha összesen öt kilométert megtettél, szólok. Addig keresd Vendelt.', no: 'Ahogy akarod. De aki nem jár, az nem tud semmit.', done: 'Öt kilométer. Kezdesz idevalósi lenni. Ezeket a szerszámokat neked szántam.' },
        farewell: { talk: ['Már nem kell, hogy fogjam a kezed.', 'Figyelj a rádióra: négy csoport kezdi kiépíteni a hatalmát a Zónában. Hamarosan neked is választanod kell, kihez állsz.'],
            ask: [['Kik ezek?', 'Építők, farkasok, hívők és vándorok. Mindegyik mást akar. Egyik sem mondja meg az egészet.'], ['Te melyikhez tartozol?', '...Erről majd később. Ha addig életben maradsz.']],
            yes: 'Erősödj. Ha eléred a hetedik szintet, még egyszer jelentkezem.', no: 'Nem baj. A döntés úgyis utolér.', done: 'Ennyi volt tőlem. De a rádiót ne kapcsold ki. Sosem tudhatod, ki hív.' },
        km10: { talk: ['...ha ezt hallod, még mindig úton vagy.', 'Akik megállnak, azokat a Zóna elnyeli. Tíz kilométer a rádió bekapcsolása óta. Utána van még egy ajándékom.'],
            ask: [['Miért figyelsz még mindig?', 'Mert te még mész. És ameddig valaki megy, addig van remény.']],
            yes: 'Akkor menj. Én hallgatok.', no: 'A táska megvár. Mint mindig.', done: 'Tíz kilométer. Tartsd meg ezt a táskát, és ne állj meg.' }
    };
    // ha többször nemet mondasz: megjegyzéseket tesz, de nem adja fel
    const NO_MORE = ['Már megint? ...Rendben. Megvárlak.', 'Kezdek kételkedni benned. De nem adom fel.', 'Tudod, a Zónában a halogatók halnak meg először. Itt leszek, ha mégis.', 'Én türelmes vagyok. A Zóna nem az.'];
    const STAT = { cook: 'hearthCooks' };
    function stepIndex(sq) { return sq && Number.isFinite(Number(sq.step)) ? Math.max(0, Math.min(STEPS.length, Math.floor(Number(sq.step)))) : 0; }
    function active(sq) { return !!(sq && sq.start && !sq.skip && stepIndex(sq) < STEPS.length); }
    function finished(sq) { return !!(sq && sq.start && !sq.skip && stepIndex(sq) >= STEPS.length); }
    const api = { MIN_LEVEL, FAREWELL_LEVEL, STEPS, TALK, NO_MORE, STAT, stepIndex, active, finished, TITLE: 'A RÁDIÓ' };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') window.SurvivalRadioQuest = api;
})(this);
