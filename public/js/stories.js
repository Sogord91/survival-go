// stories.js – v0.2: MELLÉKSZÁLAK. Rövid, 2–3 lépéses történetek, amelyek egy talált tárggyal indulnak (levél, napló, fotó),
// és egy-egy túlélő sorsát mesélik el. A tárgyat elolvasod (Használ), és a történet a Küldetés gomb alatt folytatódik.
// Egyszerre egy mellékszál fut. A lépések a meglévő számlálókra épülnek (séta, kutatás, harc, barkácsolás).
(function (root) {
    const STORIES = {
        letter: { item: 'found_letter', TITLE: 'MEGSÁRGULT LEVÉL',
            intro: '„Fiam, ha ezt olvasod, mi már elmentünk a kitelepítéssel. A kamrában, a polc mögött hagytunk neked ennivalót. Ne gyere utánunk, a táborban nincs hely. Anyád.” A borítékon egy utcanév áll, de a ház száma elmosódott.',
            STEPS: [
                { key: 'walk', stat: 'walkedMeters', target: 1000, title: 'Keresd meg az utcát (sétálj 1 km-t)', xp: 60, hint: 'A levél szerint nincs messze. Járd be a környéket.' },
                { key: 'loot', stat: 'buildingsLooted', target: 4, title: 'Kutass át 4 házat a környéken', xp: 80, hint: 'Valamelyik kamrában ott lehet a polc.' },
                { key: 'end', stat: 'buildingsLooted', target: 1, title: 'Nézz be még egy házba', xp: 100, items: [{ key: 'crate_survival', count: 1 }, { key: 'canned_food', count: 3 }],
                  hint: 'Az utolsó ház kamrájában, egy polc mögött ott a csomag. A fiú sosem ért ide.' }
            ] },
        diary: { item: 'found_diary', TITLE: 'EGY KATONA NAPLÓJA',
            intro: '„3. nap a kordonnál. Azt mondták, csak egy hétig maradunk. A hadnagy éjjel elment a K-7 felé, és nem jött vissza. Holnap megyünk utána.” Az utolsó oldalakon vér és egy rögtönzött térkép.',
            STEPS: [
                { key: 'win', stat: 'combatsWon', target: 3, title: 'Győzz le 3 ellenséget', xp: 80, hint: 'A napló szerint a kordon mellett sok volt a fosztogató. Takarítsd ki az utat.' },
                { key: 'walk', stat: 'walkedMeters', target: 2000, title: 'Kövesd a térképet (sétálj 2 km-t)', xp: 100, hint: 'A rajz egy hosszú utat mutat. Indulj el.' },
                { key: 'end', stat: 'buildingsLooted', target: 3, title: 'Kutass át 3 épületet az út végén', xp: 150, items: [{ key: 'ammo_9mm', count: 20 }, { key: 'crate_weapon', count: 1 }],
                  hint: 'Egy fal tövében megtalálod a hadnagy hátizsákját. Ő nem jutott tovább.' }
            ] },
        photo: { item: 'found_photo', TITLE: 'A FÉNYKÉP HÁTULJA',
            intro: 'Egy fiatal pár mosolyog egy kert előtt. A hátulján ceruzával: „Ha valaha elválnánk, a diófánál várlak. Mindig.” Valaki nemrég fogta a kezében: a por le van törölve róla.',
            STEPS: [
                { key: 'walk', stat: 'walkedMeters', target: 1500, title: 'Keresd a diófás kertet (sétálj 1,5 km-t)', xp: 70, hint: 'Valahol a környéken. Figyeld a kerteket.' },
                { key: 'craft', stat: 'itemsCrafted', target: 1, title: 'Készíts egy kis ajándékot (barkácsolj bármit)', xp: 60, hint: 'Ha megtalálod, aki vár, ne menj üres kézzel.' },
                { key: 'end', stat: 'walkedMeters', target: 500, title: 'Menj vissza a diófához (még 500 m)', xp: 120, items: [{ key: 'crate_survival', count: 1 }, { key: 'medkit', count: 1 }],
                  hint: 'A fa alatt egy idős férfi ül. Évek óta minden nap kijön. Elmondod neki, amit tudsz, és ő megköszöni a maga módján.' }
            ] }
    };
    const BY_ITEM = Object.fromEntries(Object.entries(STORIES).map(([id, s]) => [s.item, id]));
    function of(sq) { return sq && STORIES[sq.id] ? STORIES[sq.id] : null; }
    function stepIndex(sq) { return sq && Number.isFinite(Number(sq.step)) ? Math.max(0, Math.floor(Number(sq.step))) : 0; }
    function active(sq) { const S = of(sq); return !!(S && sq.start && !sq.skip && stepIndex(sq) < S.STEPS.length); }
    // a küldetéssor-motornak egy Q-szerű objektum az aktuális történethez
    function asQ(sq) { const S = of(sq) || { STEPS: [], TITLE: '' }; return { MIN_LEVEL: 1, STEPS: S.STEPS, TITLE: S.TITLE, stepIndex, active: (x) => active(x), finished: (x) => !!(of(x) && stepIndex(x) >= of(x).STEPS.length) }; }
    const api = { STORIES, BY_ITEM, of, stepIndex, active, asQ };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') window.SurvivalStories = api;
})(this);
