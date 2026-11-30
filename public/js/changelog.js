// changelog.js – ÚJDONSÁGOK (v0.1.61). A játék (Menü → Újdonságok, és belépéskor egyszer az új tételek) és a wiki is ezt mutatja.
// Új verziónál: egy új bejegyzés a lista ELEJÉRE. Csak a játékosoknak szóló változások kerülnek ide.
(function (root) {
    const CHANGELOG = [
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
