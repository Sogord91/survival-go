// collect.js – TÉLI GYŰJTEMÉNYEK (v0.1.75): Hógömbök és Régi karácsonyi képeslapok. A szerver és a kliens is ezt használja.
// - Csak a Fagyos Csend alatt (dec. 1. – jan. 6.) találhatók átkutatáskor. Utána a tárgyak megmaradnak, de újak nem jönnek.
// - A tárgyat a gyűjtőlapra teszed (a tárgy elfogy, a lapon megmarad). Az ismétlődőt megtarthatod, eladhatod, elcserélheted.
// - Mérföldkövek: hógömb 4 / 8 / 12, képeslap 4 / 8 (a 8. után megnyílik a rejtett napló).
// - Mindegyik magyar nevezetességet mutat; megnyitva nagy téli kép jelenik meg róla (images/collect/<kulcs>.webp).
(function (root) {
    const TIME_ZONE = 'Europe/Budapest';
    const START = '2026-12-01', END = '2027-01-06';
    const dayKey = (ms) => new Intl.DateTimeFormat('sv-SE', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
    function active(now, test) { if (test) return true; const k = dayKey(now); return k >= START && k <= END; }

    // w: súly a sorsolásban; places: ezekben a loot-csoportokban sokkal gyakoribb (×4), only: CSAK ezekben található
    const GLOBES = [
        { key: 'sg_parlament', w: 10, places: ['office', 'culture'] }, { key: 'sg_lanchid', w: 10 }, { key: 'sg_halaszbastya', w: 10, places: ['church', 'culture'] },
        { key: 'sg_hosok', w: 10, places: ['museum', 'culture'] }, { key: 'sg_tihany', w: 10, places: ['beach', 'church'] }, { key: 'sg_hortobagy', w: 10, places: ['farm'] },
        { key: 'sg_eger', w: 4, places: ['museum', 'military'] }, { key: 'sg_esztergom', w: 4, places: ['church'] },
        { key: 'sg_holloko', w: 4, places: ['household', 'farm'] }, { key: 'sg_debrecen', w: 4, places: ['church', 'school'] },
        { key: 'sg_visegrad', w: 1.2, places: ['museum', 'military'] }, { key: 'sg_korona', w: 0.6, places: ['valuables', 'museum', 'church'] }
    ];
    const POSTCARDS = ['pc_1', 'pc_2', 'pc_3', 'pc_4', 'pc_5', 'pc_6', 'pc_7', 'pc_8'].map(key => ({ key, w: 1, places: ['household', 'office', 'school'] }));
    const CHANCE = { globes: 0.05, postcards: 0.045 }; // átkutatásonként ennyi eséllyel akad egy (az esemény alatt)

    const COLLECTIONS = {
        globes: { name: 'Hógömbök', item: 'hógömb', list: GLOBES, milestones: [
            { n: 4, money: 500, xp: 200, text: '50 000 Ft' },
            { n: 8, items: [{ key: 'crate_winter', count: 1 }], cosmetic: 'title_globe26', xp: 400, text: 'Téli Láda és „Hógömbgyűjtő” cím' },
            { n: 12, cosmetic: 'frame_ice26', xp: 1000, announce: true, text: '„Jégkristály” profilkeret (csak így szerezhető meg)' }] },
        postcards: { name: 'Régi karácsonyi képeslapok', item: 'képeslap', list: POSTCARDS, milestones: [
            { n: 4, money: 200, xp: 150, text: '20 000 Ft' },
            { n: 8, money: 300, xp: 500, diary: true, cosmetic: 'title_postcard26', text: 'a rejtett napló, 30 000 Ft és „Levélhordó” cím' }] }
    };
    const COLLECTION_OF = {};
    Object.entries(COLLECTIONS).forEach(([c, d]) => d.list.forEach(e => { COLLECTION_OF[e.key] = c; }));

    // a rejtett napló (mind a 8 képeslap után)
    const DIARY = {
        title: 'Varga Péter jegyzetfüzete – 2023. december 24.',
        text: [
            'Reggel 6 óra. Becsomagoltam mindent: Marcinak a piros szánkót, Lilinek a babaházat, Bencének a fa csörgőt, Évinek pedig a gyűrűt, amit már tíz éve ígérek neki.',
            'A főnök azt mondta, este még lefut egy utolsó próba, utána mindenki hazamehet ünnepelni. Már csak órák kérdése.',
            'Délután 4. Kint gyönyörűen hull a hó. A fenyő a teherautón vár, a díszek a dobozban csilingelnek. Úgy érzem magam, mint gyerekkoromban.',
            'Este fél 12. A laborban pislákolnak a fények, a falakban zúg valami. Nem várok tovább: indulok haza.',
            'Ha valaki megtalálja ezt a füzetet: a családom vár rám a gyertyafénynél, és én hazaérek hozzájuk. Megígértem nekik.'
        ]
    };

    function rollFor(coll, groups, random) {
        const r = random || Math.random;
        const g = groups || [];
        const table = COLLECTIONS[coll].list.filter(e => !e.only || e.only.some(x => g.includes(x)))
            .map(e => [e.key, e.w * (e.places && e.places.some(x => g.includes(x)) ? 4 : 1)]);
        const total = table.reduce((a, [, w]) => a + w, 0);
        let x = r() * total;
        for (const [k, w] of table) { if (x < w) return k; x -= w; }
        return table[0][0];
    }
    // átkutatáskor: 0, 1 vagy (nagyon ritkán) 2 gyűjthető
    function rollLoot(groups, random) {
        const r = random || Math.random, out = [];
        if (r() < CHANCE.globes) out.push(rollFor('globes', groups, r));
        if (r() < CHANCE.postcards) out.push(rollFor('postcards', groups, r));
        return out;
    }
    function progress(cols, coll) { const have = (cols && Array.isArray(cols[coll])) ? cols[coll] : []; return { have, n: have.length, total: COLLECTIONS[coll].list.length }; }

    const api = { TIME_ZONE, START, END, active, dayKey, GLOBES, POSTCARDS, CHANCE, COLLECTIONS, COLLECTION_OF, DIARY, rollFor, rollLoot, progress };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') window.SurvivalCollect = api;
})(this);
