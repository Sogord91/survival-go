// recipes.js
// BARKÁCSRECEPTEK (a szerver és a kliens is ezt tölti be)
//   key      a recept azonosítója (egyedi)
//   result   az elkészülő tárgy kulcsa (items.js); ha hiányzik, a key
//   count    hány darab készül (alapból 1)
//   req      alapanyagok: { tárgykulcs: darab } (elfogynak)
//   tools    szükséges szerszámok (NEM fogynak el, de kopnak: minden barkácsolás 1 tartósságot visz el).
//            Egy elem lehet egy kulcs, vagy egy lista, amiből bármelyik megfelel: ['pliers', 'multitool']
//   station  'workshop' | 'smelter': csak az adott épületben készíthető (műhely / olvasztó, egy későbbi frissítésben).
//            Ezek NEM jelennek meg a karakter craft ablakában; majd az épület ablakában lesznek elérhetők.
//   cat      csoport a craft ablakban (a sorrendet a CRAFT_CATEGORIES adja)
//   fire     true: tüzet kell gyújtani: 1 gyufásdoboz fogy el, VAGY a tűzgyújtó rúd kopik 1-et
//            (a gyufát használjuk előbb, a rudat csak ha nincs gyufa)
// A szerszámosláda (toolbox) bármelyik alapszerszámot pótolja (TOOLBOX_REPLACES), és ilyenkor ő kopik.
const TOOLBOX_REPLACES = ['claw_hammer', 'pliers', 'screwdriver', 'socket_wrench', 'multitool'];
const FIRE_STARTERS = ['matchbox', 'ferro_rod', 'trench_lighter']; // [fogyó, kopó...]; v0.1.176: az öngyújtó (ha van) megy először
// water: N -> N adag bármilyen víz kell; a sorrend a felhasználás sorrendje (a legolcsóbb előbb)
const WATER_SOURCES = ['dirty_water', 'water_bottle', 'mineral_water', 'distilled_water'];

// Egy "tools" bejegyzés összes elfogadható szerszáma (a szerszámosládával együtt)
function toolOptions(entry) {
    const options = Array.isArray(entry) ? entry.slice() : [entry];
    if (options.some(k => TOOLBOX_REPLACES.includes(k)) && !options.includes('toolbox')) options.push('toolbox');
    return options;
}
const CRAFT_CATEGORIES = ['Elsősegély', 'Víz és étel', 'Konyha', 'Füvek és szerek', 'Fegyverek', 'Fegyverkészítés', 'Lőszer', 'Harci eszközök', 'Eszközök és fény', 'Ruha és táska', 'Menedék', 'Vadászat', 'Alapanyag', 'Szilveszter', 'Szétszerelés', 'Fafeldolgozás'];

const craftingRecipes = [
    // --- ELSŐSEGÉLY ---
    { key: 'rag_bandage', cat: 'Elsősegély', name: 'Rongy Kötés', desc: 'Két rongyból gyors kötés', req: { rag: 2 } },
    { key: 'bandage', cat: 'Elsősegély', name: 'Steril Kötszer', desc: 'Rongykötés alkohollal fertőtlenítve', req: { rag_bandage: 2, alcohol: 1 } },
    { key: 'gauze_pad', cat: 'Elsősegély', name: 'Steril Gézlap', desc: 'Alkoholban kifőzött rongy', req: { rag: 1, alcohol: 1 } },
    { key: 'compression_bandage', cat: 'Elsősegély', name: 'Nyomókötés', desc: 'Gézlap és kötés szorosra ragasztva', req: { gauze_pad: 1, rag_bandage: 1, duct_tape: 1 } },
    { key: 'tourniquet', cat: 'Elsősegély', name: 'Szorítókötés', desc: 'Rongy, zsinór és egy bot a szorításhoz', req: { rag: 1, stick: 1, cotton_cord: 1 } },
    { key: 'willow_tonic', cat: 'Elsősegély', name: 'Fűzfakéreg Tinktúra', desc: 'Kéreg alkoholban áztatva, fájdalomra', req: { stick: 2, alcohol: 1, empty_jar: 1 } },

    // --- VÍZ ÉS ÉTEL ---
    { key: 'filter_water', cat: 'Víz és étel', result: 'water_bottle', name: 'Vízszűrés', desc: 'Szennyezett víz átszűrése palackba', req: { dirty_water: 1, plastic_bottle: 1 }, tools: ['straw_filter'] },
    { key: 'boil_water', cat: 'Víz és étel', result: 'water_bottle', name: 'Vízforralás', desc: 'Szennyezett víz felforralása konzervdobozban', req: { dirty_water: 1, plastic_bottle: 1 }, fire: true, tools: [['empty_can', 'cast_iron_pot']] },
    { key: 'distill_water', cat: 'Víz és étel', result: 'distilled_water', name: 'Lepárolt Víz', desc: 'Két adag koszos víz lepárlása befőttesüvegbe', req: { dirty_water: 2, empty_jar: 1 }, fire: true, tools: [['empty_can', 'cast_iron_pot']] },
    { key: 'chili_pot', cat: 'Víz és étel', count: 2, name: 'Csilis Bab', desc: 'Babkonzerv paradicsommal összefőzve (2 adag)', req: { canned_food: 2, tomato: 1 }, fire: true, tools: [['empty_can', 'cast_iron_pot']] },
    { key: 'fish_and_chips', cat: 'Víz és étel', name: 'Hal és Sült Krumpli', desc: 'Tonhal krumplival, tűzön sütve', req: { tuna_can: 1, potato: 2 }, fire: true, tools: [['empty_can', 'cast_iron_pot']] },

    // --- FEGYVEREK ---
    { key: 'improvised_bow', cat: 'Fegyverek', name: 'Barkácsolt Íj', desc: 'Hajlított bot kötélhúrral, nyílvessző kell hozzá', req: { stick: 2, hemp_rope: 1, duct_tape: 1 } },
    { key: 'sling', cat: 'Fegyverek', name: 'Parittya', desc: 'Kődarabokat lő, minden lövés egy követ visz el', req: { cotton_cord: 1, rag: 1 } },
    { key: 'stone_axe', cat: 'Fegyverek', name: 'Kőbalta', desc: 'Botra kötözött éles kő', req: { stick: 1, stone: 1, cotton_cord: 1 } },
    { key: 'nail_club', cat: 'Fegyverek', name: 'Szöges Bot', desc: 'Szögekkel kivert bunkó', req: { stick: 1, nails: 3 }, tools: ['claw_hammer'] },
    { key: 'pipe_club', cat: 'Fegyverek', name: 'Csőbunkó', desc: 'Acélcső ragasztószalagos markolattal', req: { pipe: 1, duct_tape: 1 } },
    { key: 'baseball_bat', cat: 'Fegyverek', name: 'Szöges Baseball Ütő', desc: 'Vastag bot szögesdróttal körbetekerve', req: { stick: 1, barbed_wire: 1, duct_tape: 1 }, tools: [['pliers', 'multitool']] },
    { key: 'rebar_club', cat: 'Fegyverek', result: 'pipe_club', name: 'Betonacél Bunkó', desc: 'Betonacél ragasztószalagos markolattal', req: { rebar: 1, duct_tape: 1 } },
    { key: 'composite_bow', station: 'workshop', cat: 'Fegyverek', result: 'bow', name: 'Kompozit Vadász Íj', desc: 'A barkácsolt íj bőrrel és acélhúrral megerősítve', req: { improvised_bow: 1, tanned_leather: 1, steel_cable: 1 }, tools: ['bow_saw'] },
    { key: 'spear', cat: 'Fegyverek', name: 'Barkácsolt Lándzsa', desc: 'Bot, ragasztószalag és egy éles fémdarab', req: { stick: 2, duct_tape: 1, metal_scrap: 1 }, tools: [['pliers', 'multitool', 'claw_hammer']] },

    // --- LŐSZER (lőfegyvernél 1 hüvely = 1 töltény) ---
    { key: 'arrow', cat: 'Lőszer', count: 3, name: 'Nyílvessző', desc: 'Botból, fémhegyből és rongytollból', req: { stick: 2, metal_scrap: 1, rag: 1 } },
    { key: 'reload_9mm', station: 'workshop', cat: 'Lőszer', result: 'ammo_9mm', count: 3, name: '9mm Újratöltés', desc: '3 hüvely + lőpor + ólom = 3 töltény', req: { empty_casing: 3, gunpowder: 1, lead_pipes_scrap: 1 }, tools: [['pliers', 'multitool']] },
    { key: 'reload_9mm_shot', station: 'workshop', cat: 'Lőszer', result: 'ammo_9mm', count: 5, name: '9mm Újratöltés (sörétből)', desc: '5 hüvely + lőpor + öntött ólom = 5 töltény', req: { empty_casing: 5, gunpowder: 1, lead_shot: 5 }, tools: [['pliers', 'multitool']] },
    { key: 'reload_762', station: 'workshop', cat: 'Lőszer', result: 'ammo_762', count: 3, name: '7.62 Újratöltés', desc: '3 hüvely + lőpor + ólom = 3 töltény', req: { empty_casing: 3, gunpowder: 1, lead_pipes_scrap: 1 }, tools: [['pliers', 'multitool']] },
    { key: 'reload_762_shot', station: 'workshop', cat: 'Lőszer', result: 'ammo_762', count: 5, name: '7.62 Újratöltés (sörétből)', desc: '5 hüvely + lőpor + öntött ólom = 5 töltény', req: { empty_casing: 5, gunpowder: 1, lead_shot: 5 }, tools: [['pliers', 'multitool']] },
    { key: 'reload_556', station: 'workshop', cat: 'Lőszer', result: 'ammo_556', count: 3, name: '5.56 Újratöltés', desc: '3 hüvely + lőpor + ólom = 3 töltény', req: { empty_casing: 3, gunpowder: 1, lead_pipes_scrap: 1 }, tools: [['pliers', 'multitool']] },
    { key: 'reload_556_shot', station: 'workshop', cat: 'Lőszer', result: 'ammo_556', count: 5, name: '5.56 Újratöltés (sörétből)', desc: '5 hüvely + lőpor + öntött ólom = 5 töltény', req: { empty_casing: 5, gunpowder: 1, lead_shot: 5 }, tools: [['pliers', 'multitool']] },
    { key: 'reload_buckshot', station: 'workshop', cat: 'Lőszer', result: 'ammo_buckshot', count: 3, name: 'Sörét Újratöltés', desc: '3 hüvely + lőpor + ólom = 3 töltény', req: { empty_casing: 3, gunpowder: 1, lead_pipes_scrap: 1 }, tools: [['pliers', 'multitool']] },
    { key: 'reload_buckshot_shot', station: 'workshop', cat: 'Lőszer', result: 'ammo_buckshot', count: 5, name: 'Sörét Újratöltés (sörétből)', desc: '5 hüvely + lőpor + öntött ólom = 5 töltény', req: { empty_casing: 5, gunpowder: 1, lead_shot: 5 }, tools: [['pliers', 'multitool']] },
    { key: 'reload_sniper', station: 'workshop', cat: 'Lőszer', result: 'ammo_sniper', count: 3, name: 'Mesterlövész Újratöltés', desc: '3 hüvely + lőpor + ólom = 3 töltény', req: { empty_casing: 3, gunpowder: 2, lead_pipes_scrap: 1 }, tools: [['pliers', 'multitool']] },
    { key: 'reload_sniper_shot', station: 'workshop', cat: 'Lőszer', result: 'ammo_sniper', count: 5, name: 'Mesterlövész Újratöltés (sörétből)', desc: '5 hüvely + lőpor + öntött ólom = 5 töltény', req: { empty_casing: 5, gunpowder: 2, lead_shot: 5 }, tools: [['pliers', 'multitool']] },

    // --- v0.1.42: VADÁSZAT – nyúzás késsel (vadászkéssel +1 hús), sütés, csontmunka ---
    { key: 'roast_game', result: 'roast_pork', cat: 'Vadászat', name: 'Sült Vadhús', desc: 'Nyers vadhús tűzön', req: { raw_game_meat: 2 }, fire: true, tools: [['empty_can', 'cast_iron_pot']] },
    { key: 'roast_beef', cat: 'Vadászat', count: 2, name: 'Marhapörkölt', desc: 'Marhahús paprikával, hagymával (ha van), bográcsban (2 adag)', req: { raw_beef: 2, paprika_string: 1 }, fire: true, tools: [['empty_can', 'cast_iron_pot']] },
    { key: 'roast_beef_plain', result: 'roast_pork', cat: 'Vadászat', name: 'Sült Marhahús', desc: 'Egyszerűen, tűzön', req: { raw_beef: 2 }, fire: true, tools: [['empty_can', 'cast_iron_pot']] },
    { key: 'grill_fish', result: 'grilled_fish', cat: 'Vadászat', name: 'Sült Kárász', desc: 'Két kárász tűzön. Az adag a halak súlyától függ', req: { fish_crucian: 2 }, fire: true, byKg: true },
    { key: 'grill_carp', result: 'grilled_fish', cat: 'Vadászat', name: 'Sült Ponty', desc: 'Kb. 1 kg halból lesz 1 adag (legfeljebb 8). A sült hal is megromlik 2 nap alatt', req: { fish_carp: 1 }, fire: true, byKg: true },
    { key: 'grill_pike', result: 'grilled_fish', cat: 'Vadászat', name: 'Sült Csuka', desc: 'Kb. 1 kg halból lesz 1 adag (legfeljebb 8). A sült hal is megromlik 2 nap alatt', req: { fish_pike: 1 }, fire: true, byKg: true },
    { key: 'grill_catfish', result: 'grilled_fish', cat: 'Vadászat', name: 'Sült Harcsa', desc: 'Kb. 1 kg halból lesz 1 adag (legfeljebb 8). A sült hal is megromlik 2 nap alatt', req: { fish_catfish: 1 }, fire: true, byKg: true },
    { key: 'grill_steak', result: 'grilled_steak', cat: 'Vadászat', name: 'Grillezett Marha', desc: 'Rácson, tűz fölött: laktatóbb, mint a sült', req: { raw_beef: 1 }, fire: true, tools: ['grill_grate'] }, // v0.1.61
    { key: 'grill_pork', result: 'grilled_steak', cat: 'Vadászat', name: 'Grillezett Disznóhús', desc: 'Rácson, tűz fölött', req: { raw_pork: 1 }, fire: true, tools: ['grill_grate'] },
    { key: 'grill_game', result: 'grilled_steak', cat: 'Vadászat', name: 'Grillezett Vadhús', desc: 'Rácson, tűz fölött', req: { raw_game_meat: 1 }, fire: true, tools: ['grill_grate'] },
    { key: 'smoke_game', result: 'smoked_meat', count: 2, cat: 'Vadászat', name: 'Füstölt Vadhús', desc: 'Sóval, füstölőládában: nem romlik meg (2 adag)', req: { raw_game_meat: 2, salt: 1 }, fire: true, tools: ['smoker_box'] },
    { key: 'smoke_beef', result: 'smoked_meat', count: 2, cat: 'Vadászat', name: 'Füstölt Marha', desc: 'Sóval, füstölőládában: nem romlik meg (2 adag)', req: { raw_beef: 2, salt: 1 }, fire: true, tools: ['smoker_box'] },
    { key: 'smoke_pork', result: 'smoked_meat', count: 2, cat: 'Vadászat', name: 'Füstölt Szalonna', desc: 'Sóval, füstölőládában: nem romlik meg (2 adag)', req: { raw_pork: 2, salt: 1 }, fire: true, tools: ['smoker_box'] },
    { key: 'grill_grate', cat: 'Vadászat', name: 'Grillrács', desc: 'Fémhulladékból és drótból', req: { metal_scrap: 4, copper_wire: 2 }, tools: [['pliers', 'multitool']] },
    { key: 'smoker_box', cat: 'Vadászat', name: 'Füstölőláda', desc: 'Deszkából, egy vaslemezzel', req: { wall_planks: 2, iron_sheet: 1, nails: 6 }, tools: ['claw_hammer'] },
    { key: 'rabbit_snare', cat: 'Vadászat', count: 2, name: 'Nyúlcsapda', desc: 'Dróthurok egy bothoz kötve (2 db)', req: { copper_wire: 2, stick: 1 }, tools: [['pliers', 'multitool']] },
    { key: 'fish_trap', cat: 'Vadászat', name: 'Varsa', desc: 'Botokból és zsinórból font halcsapda', req: { stick: 4, cotton_cord: 3 }, tools: [['hunting_knife', 'knife', 'multitool']] },
    { key: 'bone_arrows', result: 'arrow', cat: 'Vadászat', count: 3, name: 'Csonthegyű Nyílvessző', desc: 'Csonthegy, toll, egyenes bot', req: { bones: 1, feather: 2, stick: 2 }, tools: [['hunting_knife', 'knife', 'multitool']] },
    { key: 'fishing_rod', cat: 'Vadászat', name: 'Házi Horgászbot', desc: 'Egyenes bot, damil, horog', req: { stick: 1, fishing_line: 1, fish_hook: 1 }, tools: [['hunting_knife', 'knife', 'multitool']] },
    { key: 'hook_wire', result: 'fish_hook', count: 3, cat: 'Vadászat', name: 'Drótból Hajlított Horog', desc: 'Rézdrótból, fogóval (3 db)', req: { copper_wire: 1 }, tools: [['pliers', 'multitool']] },
    { key: 'hook_bone', result: 'fish_hook', count: 2, cat: 'Vadászat', name: 'Csonthorog', desc: 'Csontból faragva (2 db)', req: { bones: 1 }, tools: [['hunting_knife', 'knife', 'multitool']] },
    { key: 'line_cord', result: 'fishing_line', cat: 'Vadászat', name: 'Házi Zsinór', desc: 'Pamutzsinórból sodorva (gyengébb, de megteszi)', req: { cotton_cord: 2 } },
    { key: 'tan_rabbit', result: 'leather', cat: 'Vadászat', name: 'Prém Kicserzése', desc: 'Két nyúlprém sóval', req: { rabbit_fur: 2, salt: 1 } },
    { key: 'tan_fox', result: 'tanned_leather', cat: 'Vadászat', name: 'Rókabunda Kicserzése', desc: 'Sóval', req: { fox_fur: 1, salt: 1 } },
    { key: 'tan_deer', result: 'tanned_leather', count: 2, cat: 'Vadászat', station: 'workshop', name: 'Őzbőr Kicserzése', desc: 'Sóval és zsírral (2 db)', req: { deer_hide: 1, salt: 1, lard: 1 } },
    { key: 'tan_boar', result: 'tanned_leather', count: 3, cat: 'Vadászat', station: 'workshop', name: 'Vaddisznóbőr Kicserzése', desc: 'Sóval és zsírral (3 db)', req: { boar_hide: 1, salt: 2, lard: 1 } },
    { key: 'tan_hound', result: 'tanned_leather', cat: 'Vadászat', station: 'workshop', name: 'Kopóbőr Kicserzése', desc: 'Sóval', req: { hound_hide: 1, salt: 1 } },
    { key: 'scrap_old_boot', cat: 'Szétszerelés', result: 'leather', count: 1, name: 'Ócska Csizma Szétvágása', desc: 'Bőr', req: { old_boot: 1 }, tools: [['hunting_knife', 'knife', 'multitool']] },
    // --- v0.1.41: hússütés és tartósítás (tűz kell) ---
    { key: 'roast_pork', cat: 'Víz és étel', name: 'Sült Hús', desc: 'Nyers disznóhús vagy csirke tűzön, egy kis zsíron', req: { raw_pork: 1, lard: 1 }, fire: true, tools: [['empty_can', 'cast_iron_pot']] },
    { key: 'roast_chicken', result: 'sult_csirke', cat: 'Víz és étel', name: 'Sült Csirke', desc: 'Nyers csirke tűzön', req: { raw_chicken: 1 }, fire: true, tools: [['empty_can', 'cast_iron_pot']] }, // v0.1.120: saját étel, 1 csirkéből
    { key: 'roast_mutant', result: 'mutant_steak', cat: 'Víz és étel', name: 'Mutánshús Sütése', desc: 'Jól át kell sütni!', req: { raw_mutant_meat: 1 }, fire: true, tools: [['empty_can', 'cast_iron_pot']] },
    { key: 'fried_eggs', cat: 'Víz és étel', name: 'Rántotta', desc: 'Három tojás egy kis zsíron', req: { eggs: 3, lard: 1 }, fire: true, tools: [['empty_can', 'cast_iron_pot']] },
    { key: 'cured_meat', cat: 'Víz és étel', count: 2, name: 'Sózott Szárított Hús', desc: 'Besózva és megszárítva tovább eláll (2 adag)', req: { raw_pork: 2, salt: 1 }, fire: true },
    // --- v0.1.41: szétszedés ---
    { key: 'scrap_rusty_cross', cat: 'Szétszerelés', result: 'metal_scrap', count: 3, name: 'Vaskereszt Szétvágása', desc: 'Fémhulladék', req: { rusty_cross: 1 }, tools: [['bow_saw', 'tin_snips']] },
    { key: 'scrap_wreath', cat: 'Szétszerelés', result: 'stick', count: 2, name: 'Koszorú Szétszedése', desc: 'Ágak (és drót)', req: { wreath: 1 } },
    { key: 'scrap_towel', cat: 'Szétszerelés', result: 'rag', count: 3, name: 'Törölköző Szétvágása', desc: 'Rongy', req: { beach_towel: 1 }, tools: [['tin_snips', 'knife', 'multitool']] },
    { key: 'scrap_lifeguard', cat: 'Szétszerelés', result: 'hemp_rope', count: 1, name: 'Mentőbója Kötele', desc: 'Kötél', req: { lifeguard_tube: 1 }, tools: [['knife', 'multitool']] },
    { key: 'scrap_thermometer', cat: 'Szétszerelés', result: 'glass_shards', count: 1, name: 'Lázmérő Szétszedése', desc: 'Üvegszilánk', req: { thermometer: 1 } },
    // --- v0.1.35: kézben (bárhol) ---
    { key: 'wallet_cloth', cat: 'Ruha és táska', name: 'Vászon Pénztárca', desc: 'Rongyból varrt tárca: minden pénzed egy helyen, +1 hely', req: { rag: 2, cotton_cord: 1 }, tools: ['sewing_kit'] }, // v0.1.53
    { key: 'wallet_leather', cat: 'Ruha és táska', name: 'Bőr Pénztárca', desc: 'Cserzett bőrből: minden pénzed egy helyen, +2 hely', req: { tanned_leather: 1, cotton_cord: 1 }, tools: ['sewing_kit'] },
    { key: 'work_gloves', cat: 'Ruha és táska', name: 'Munkakesztyű', desc: 'Bőrből varrt kesztyű', req: { leather: 2, cotton_cord: 1 }, tools: ['sewing_kit'] },
    { key: 'fingerless_gloves', cat: 'Ruha és táska', name: 'Ujjatlan Bőrkesztyű', desc: 'Cserzett bőrből, levágott ujjakkal', req: { tanned_leather: 1 }, tools: ['sewing_kit'] },
    // --- v0.1.73: meleg szettek (a falusi szett és a vadász szett egyes darabjai varrhatók) ---
    { key: 'knit_mittens', cat: 'Ruha és táska', name: 'Kötött Egyujjas Kesztyű', desc: 'Falusi téli szett: rongyból, zsinórral kötve', req: { rag: 4, cotton_cord: 2 }, tools: ['sewing_kit'] },
    { key: 'knit_wool_hat', cat: 'Ruha és táska', name: 'Kötött Gyapjúsapka', desc: 'Falusi téli szett: nyúlprém bélés, rongy', req: { rag: 3, rabbit_fur: 1, cotton_cord: 1 }, tools: ['sewing_kit'] },
    { key: 'felt_boots', cat: 'Ruha és táska', name: 'Nemezcsizma', desc: 'Falusi téli szett: vastag nemez, bőrtalp', req: { rag: 6, leather: 2, cotton_cord: 2 }, tools: ['sewing_kit'] },
    { key: 'fur_hunter_hat', cat: 'Ruha és táska', name: 'Prémes Vadászsapka', desc: 'Vadász téli szett: rókaprém és cserzett bőr', req: { tanned_leather: 1, rabbit_fur: 2, cotton_cord: 1 }, tools: ['sewing_kit'] },
    { key: 'hunter_shooting_mitts', cat: 'Ruha és táska', name: 'Lövészkesztyű Ujjvédővel', desc: 'Vadász téli szett: cserzett bőr, prémbélés', req: { tanned_leather: 2, rabbit_fur: 1 }, tools: ['sewing_kit'] },
    { key: 'winter_gloves', cat: 'Ruha és táska', name: 'Bélelt Téli Kesztyű', desc: 'Bőr kesztyű rongybéléssel', req: { tanned_leather: 1, rag: 3 }, tools: ['sewing_kit'] },
    { key: 'camo_cloak', cat: 'Ruha és táska', name: 'Álcaponyó', desc: 'Vászon, rávarrt rongycsíkokkal', req: { canvas_roll: 2, rag: 4, hemp_rope: 1 }, tools: ['sewing_kit'] },
    { key: 'treasure_map', cat: 'Eszközök és fény', name: 'Kincses Térkép', desc: 'A négy darab összeillesztve', req: { map_piece: 4 } },
    { key: 'firework_rocket', cat: 'Szilveszter', event: 'newyear', name: 'Házi Tűzijáték Rakéta', desc: 'Lőpor egy papírhengerben, bottal', req: { gunpowder: 1, old_newspaper: 2, stick: 1 } },
    // --- v0.1.35: csak a menedék barkácsasztalánál ---
    // --- v0.1.47: a jobb holmik a városi műhelyben ---
    { key: 'leather_apron', cat: 'Ruha és táska', station: 'workshop', name: 'Bőr Munkakötény', desc: 'Cserzett bőrből, szegecselt zsebekkel', req: { tanned_leather: 2, cotton_cord: 1 }, tools: ['sewing_kit'] },
    { key: 'moto_gloves', cat: 'Ruha és táska', station: 'workshop', name: 'Motoros Bőrkesztyű', desc: 'Bőr, csavarokból bütyökvédő', req: { tanned_leather: 2, rusty_bolts: 4, glue: 1 }, tools: ['sewing_kit'] },
    { key: 'hunter_backpack', cat: 'Ruha és táska', station: 'workshop', name: 'Vadász Hátizsák', desc: 'Vászon és bőr, kötélhevederekkel', req: { canvas_roll: 3, tanned_leather: 2, hemp_rope: 2 }, tools: ['sewing_kit'] },
    { key: 'shearling_coat', cat: 'Ruha és táska', station: 'workshop', name: 'Bélelt Bőrkabát', desc: 'Cserzett bőr, nyúlprém béléssel', req: { tanned_leather: 4, rabbit_fur: 4, cotton_cord: 2 }, tools: ['sewing_kit'] },
    { key: 'kevlar_gloves', cat: 'Ruha és táska', station: 'workshop', name: 'Kevlár Vágásálló Kesztyű', desc: 'Kevlárszövet bőrtenyérrel', req: { kevlar_fabric: 2, tanned_leather: 1 }, tools: ['sewing_kit'] },
    { key: 'kevlar_boots', cat: 'Ruha és táska', station: 'workshop', name: 'Kevlár Rohambakancs', desc: 'Harci bakancs kevlárral és acél sípcsontvédővel', req: { combat_boots: 1, kevlar_fabric: 2, steel_plate: 1 }, tools: [['hand_riveter', 'sewing_kit']] },
    { key: 'armored_pants', cat: 'Ruha és táska', station: 'workshop', name: 'Páncélozott Rohamnadrág', desc: 'Taktikai nadrág acél térd- és combvédővel', req: { tactical_pants: 1, steel_plate: 3, kevlar_fabric: 2 }, tools: [['hand_riveter', 'sewing_kit']] },
    { key: 'assault_jacket', cat: 'Ruha és táska', station: 'workshop', name: 'Páncélozott Rohamdzseki', desc: 'Katonai zubbony kerámialapokkal és acélvállakkal', req: { military_jacket: 1, ceramic_plates: 4, steel_plate: 2, kevlar_fabric: 3 }, tools: [['hand_riveter', 'sewing_kit']] },
    { key: 'tactical_gloves', cat: 'Ruha és táska', station: 'workshop', name: 'Rhino Taktikai Kesztyű', desc: 'Kevlárbetét, ragasztott ütésvédő', req: { tanned_leather: 2, kevlar_fabric: 1, glue: 1 }, tools: ['sewing_kit'] },
    { key: 'ghillie_suit', cat: 'Ruha és táska', station: 'workshop', name: 'Ghillie Lesruha', desc: 'Az álcaponyó rongyerdővé bővítve', req: { camo_cloak: 1, rag: 8, hemp_rope: 2, zip_ties: 4 }, tools: ['sewing_kit'] },
    { key: 'szurkefarkas_rig', cat: 'Ruha és táska', station: 'workshop', name: 'Szürkefarkas Taktikai Mellény', desc: 'Vászon hevederekből, gyorskötözővel', req: { canvas_roll: 2, hemp_rope: 2, zip_ties: 4 }, tools: ['sewing_kit'] },
    { key: 'rhino_plate', cat: 'Ruha és táska', station: 'workshop', name: 'Rhino Könnyű Lemezmellény', desc: 'Acéllemez kevlárszövetbe varrva', req: { steel_plate: 2, kevlar_fabric: 2, canvas_roll: 1 }, tools: [['hand_riveter', 'sewing_kit']] },
    { key: 'hand_crossbow', cat: 'Fegyverek', station: 'workshop', name: 'Pisztoly-számszeríj', desc: 'Rugós ív, acélhúr', req: { stick: 2, coil_spring: 1, steel_cable: 1, duct_tape: 1 }, tools: [['pliers', 'multitool']] },
    { key: 'crossbow', cat: 'Fegyverek', station: 'workshop', name: 'Vadász Számszeríj', desc: 'Deszkatest, két rugó, céltávcsőlencse', req: { wall_planks: 1, steel_cable: 2, coil_spring: 2, rusty_bolts: 3, scope_lens: 1 }, tools: ['claw_hammer', ['pliers', 'multitool']] },
    { key: 'demo_hammer', cat: 'Fegyverek', station: 'workshop', name: '„Bontó Bence” Fejszekalapács', desc: 'Fémtömbből kovácsolt fej, gerendanyél', req: { pure_metal_bar: 2, timber_beam: 1, duct_tape: 2 }, tools: ['claw_hammer', ['blowtorch', 'pliers']] },
    { key: 'storage_crate', cat: 'Menedék', name: 'Tárolóláda', desc: 'A menedék raktárába: +10 hely', req: { wall_planks: 2, nails: 10 }, tools: ['claw_hammer'] }, // v0.1.60
    { key: 'metal_locker', cat: 'Menedék', station: 'workshop', name: 'Fémszekrény', desc: 'A menedék raktárába: +20 hely', req: { iron_sheet: 4, hinge_latch: 1, nails: 10 }, tools: ['claw_hammer'] },
    { key: 'gun_safe', cat: 'Menedék', station: 'workshop', name: 'Páncélszekrény', desc: 'A menedék raktárába: +30 hely', req: { steel_plate: 3, iron_sheet: 2, hinge_latch: 2 }, tools: ['claw_hammer'] },
    { key: 'tarp_crate', cat: 'Menedék', station: 'workshop', name: 'Ponyvás Raktárláda', desc: 'A menedék raktárába: +40 hely', req: { wall_planks: 6, timber_beam: 2, canvas_roll: 2, nails: 20 }, tools: ['claw_hammer'] }, // v0.1.152
    { key: 'army_chest', cat: 'Menedék', station: 'workshop', name: 'Vasalt Konténerláda', desc: 'A menedék raktárába: +60 hely', req: { steel_plate: 5, iron_sheet: 4, hinge_latch: 2, sliding_bolt: 1 }, tools: ['claw_hammer'] }, // v0.1.152
    { key: 'safehouse_kit', cat: 'Menedék', name: 'Rejtekház-csomag', desc: 'Második, kisebb hely: ágy + 50 helyes raktár', req: { wall_planks: 6, nails: 20, rag: 10, duct_tape: 2, canvas_roll: 2, sliding_bolt: 1, sleeping_bag: 1 }, tools: ['claw_hammer'] },
    { key: 'hideout_box', cat: 'Menedék', name: 'Rejtekhely Láda', desc: 'Elásható titkos láda (12 hely)', req: { wall_planks: 1, nails: 6, duct_tape: 1 }, tools: ['shovel'] },
    { key: 'bear_trap_part', cat: 'Menedék', station: 'workshop', bp: 'shelter:trap', name: 'Medvecsapda', desc: 'Fogazott acélpofák, erős rugó', req: { iron_sheet: 2, coil_spring: 2, iron_chain: 1 }, tools: ['claw_hammer'] },
    { key: 'rain_barrel', cat: 'Menedék', station: 'workshop', bp: 'shelter:rain', name: 'Esővizes Hordó', desc: 'Összeragasztott palackokból, csővel', req: { plastic_bottle: 6, duct_tape: 2, glue: 1, pipe: 1 } },
    { key: 'camping_stove', cat: 'Eszközök és fény', station: 'workshop', name: 'Kempingfőző', desc: 'Gázpalackra szerelt égőfej', req: { gas_canister: 1, iron_sheet: 1, pipe: 1 }, tools: [['pliers', 'multitool']] },
    { key: 'firework_battery', cat: 'Szilveszter', event: 'newyear', station: 'workshop', name: 'Tűzijáték Telep', desc: 'Öt rakéta egy dobozba kötve', req: { firework_rocket: 5, wall_planks: 1, cotton_cord: 1 } },
    // --- v0.1.35: szétszedés ---
    { key: 'scrap_car_battery', cat: 'Szétszerelés', result: 'wire', count: 3, name: 'Akkumulátor Szétszedése', desc: 'Drót és fémhulladék', req: { car_battery: 1 }, tools: [['pliers', 'socket_wrench']] },
    { key: 'scrap_solar', cat: 'Szétszerelés', result: 'copper_wire', count: 2, extra: { radio_parts: 1, glass_shards: 1 }, name: 'Napelem Szétszedése', desc: 'Rézdrót, elektronika és üveg', req: { solar_panel: 1 }, tools: ['screwdriver'] },
    // --- HARCI ESZKÖZÖK (v0.1.34) – a "bp" receptekhez előbb el kell olvasni a tervrajzot ---
    { key: 'molotov', cat: 'Harci eszközök', name: 'Molotov-koktél', desc: 'Szesz egy palackban, rongykanóccal', req: { alcohol: 1, plastic_bottle: 1, rag: 1 } },
    { key: 'pipe_bomb', cat: 'Harci eszközök', station: 'workshop', name: 'Házi Robbanótöltet', desc: 'Falbontáshoz (menedék-betörés)', req: { gas_canister: 1, fertilizer: 2, nails: 6, duct_tape: 2 }, tools: [['pliers', 'multitool']] }, // v0.1.213
    { key: 'detonator', cat: 'Harci eszközök', name: 'Detonátor', desc: 'A C4 töltethez', req: { radio_parts: 2, copper_wire: 1, aa_batteries: 1 }, tools: [['screwdriver', 'multitool']] }, // v0.1.213
    // v0.1.238: lövészárkok – trotilos gránát, fémkereső, régi lőszer, szétszedések
    { key: 'frag_grenade_tnt', result: 'frag_grenade', count: 2, cat: 'Harci eszközök', station: 'workshop', bp: 'frag_grenade', name: 'Repeszgránát Trotilból (2 db)', desc: 'A lövészárokból kiásott trotillal két gránát lesz', req: { tnt: 1, empty_can: 2, rusty_bolts: 4, duct_tape: 1 }, tools: [['pliers', 'multitool']] },
    { key: 'metal_detector', cat: 'Eszközök', station: 'workshop', name: 'Fémkereső', desc: 'Kiegészítőként a karakteren: rejtett kincseket találsz a városban', req: { radio_parts: 2, copper_wire: 2, metal_scrap: 3, aa_batteries: 2 }, tools: ['screwdriver'] },
    { key: 'reload_792', station: 'workshop', cat: 'Lőszer', result: 'ammo_792', count: 3, name: '7.92 Mauser Újratöltés', desc: '3 hüvely + lőpor + ólom = 3 töltény', req: { empty_casing: 3, gunpowder: 1, lead_pipes_scrap: 1 }, tools: [['pliers', 'multitool']] },
    { key: 'scrap_rusty_ammo', cat: 'Szétszerelés', result: 'gunpowder', count: 2, extra: { empty_casing: 3 }, name: 'Rozsdás Lőszer Szétszedése', desc: '4 rozsdás lőszerből lőpor és hüvely', req: { rusty_ammo: 4 }, tools: [['pliers', 'multitool']] },
    { key: 'scrap_old_ordnance', cat: 'Szétszerelés', result: 'tnt', count: 1, extra: { metal_scrap: 1 }, name: 'Puskagránát Szétszedése', desc: 'Óvatosan: trotil és fém', req: { old_ordnance: 1 }, tools: [['pliers', 'multitool']] },
    { key: 'scrap_army_spoon', cat: 'Szétszerelés', result: 'metal_scrap', count: 1, name: 'Kanál Szétszedése', desc: 'Egy kis fém', req: { army_spoon: 2 } },
    { key: 'frag_grenade', cat: 'Harci eszközök', station: 'workshop', bp: 'frag_grenade', name: 'Repeszgránát', desc: 'Konzervdoboz, lőpor és csavarok', req: { empty_can: 1, gunpowder: 2, rusty_bolts: 3, duct_tape: 1 }, tools: [['pliers', 'multitool']] },
    { key: 'smoke_grenade', cat: 'Harci eszközök', station: 'workshop', bp: 'smoke_grenade', name: 'Füstgránát', desc: 'Vegyszeres füstpatron', req: { empty_can: 1, chemical_solvent: 1, old_newspaper: 2, gunpowder: 1 } },
    { key: 'flashbang', cat: 'Harci eszközök', station: 'workshop', bp: 'flashbang', name: 'Villanógránát', desc: 'Lőpor, magnézium-kanóc, elemes gyújtás', req: { empty_can: 1, gunpowder: 1, aa_batteries: 1, copper_wire: 1 }, tools: [['pliers', 'multitool']] },
    { key: 'silencer', cat: 'Harci eszközök', station: 'workshop', bp: 'silencer', name: 'Barkácsolt Hangtompító', desc: 'Cső, rétegelt fémlemezek, ragasztószalag', req: { pipe: 1, iron_sheet: 1, rag: 2, duct_tape: 2 }, tools: [['pliers', 'multitool'], 'claw_hammer'] },
    { key: 'rifle_scope', cat: 'Harci eszközök', station: 'workshop', bp: 'rifle_scope', name: 'Céltávcső', desc: 'Lencse egy csőben, sínre szerelve', req: { scope_lens: 2, pipe: 1, rusty_bolts: 2, duct_tape: 1 }, tools: [['pliers', 'multitool']] },
    { key: 'ext_mag', cat: 'Harci eszközök', station: 'workshop', bp: 'ext_mag', name: 'Bővített Tár', desc: 'Toldott tárház erősebb rugóval', req: { iron_sheet: 1, coil_spring: 1, rusty_bolts: 2 }, tools: [['pliers', 'multitool'], 'claw_hammer'] },

    // --- ESZKÖZÖK ÉS FÉNY ---
    { key: 'torch', cat: 'Eszközök és fény', name: 'Fáklya', desc: 'Éjszakai fényforrás', req: { stick: 1, rag: 1, alcohol: 1 } },
    { key: 'oil_torch', cat: 'Eszközök és fény', result: 'torch', name: 'Olajos Fáklya', desc: 'Fáklya lámpaolajjal átitatva', req: { stick: 1, rag: 1, lamp_oil: 1 } },
    { key: 'straw_filter', cat: 'Eszközök és fény', name: 'Szívószálas Vízszűrő', desc: 'PET-palack, rongy és zúzott kő rétegekben', req: { plastic_bottle: 1, rag: 1, stone: 1 } },
    { key: 'sewing_kit', cat: 'Eszközök és fény', name: 'Varrókészlet', desc: 'Szögből reszelt tű és zsinór', req: { nails: 1, cotton_cord: 2 }, tools: [['pliers', 'multitool']] },
    { key: 'lockpick', cat: 'Eszközök és fény', name: 'Álkulcs Készlet', desc: 'Zárak feltöréséhez', req: { wire: 1, nails: 1 }, tools: [['pliers', 'multitool']] },

    // --- RUHA ÉS TÁSKA ---
    { key: 'beanie', cat: 'Ruha és táska', name: 'Kötött Sapka', desc: 'Zsinórból kötött meleg sapka', req: { cotton_cord: 3 }, tools: ['sewing_kit'] },
    { key: 'hunting_vest', station: 'workshop', cat: 'Ruha és táska', name: 'Vadászmellény', desc: 'Bőrrel megerősített vászonmellény', req: { tanned_leather: 1, canvas_roll: 1, cotton_cord: 1 }, tools: [['sewing_kit', 'hand_riveter']] },
    { key: 'leather_pants', station: 'workshop', cat: 'Ruha és táska', name: 'Bőrnadrág', desc: 'Cserzett bőrből varrt nadrág', req: { tanned_leather: 2, cotton_cord: 2 }, tools: ['sewing_kit'] },
    { key: 'fanny_pack', cat: 'Ruha és táska', name: 'Övtáska', desc: 'Kis rongytáska az övre', req: { rag: 2, cotton_cord: 1 }, tools: ['sewing_kit'] },
    { key: 'market_tote', cat: 'Ruha és táska', name: 'Vászon Bevásárlótáska', desc: 'Egyszerű varrt táska', req: { rag: 3, cotton_cord: 1 }, tools: ['sewing_kit'] },
    { key: 'field_satchel', cat: 'Ruha és táska', name: 'Vászon Válltáska', desc: 'Strapabíró vászontáska', req: { canvas_roll: 1, cotton_cord: 2 }, tools: ['sewing_kit'] },
    { key: 'leather_backpack', station: 'workshop', cat: 'Ruha és táska', name: 'Bőr Túrahátizsák', desc: 'Nagy, erős bőrhátizsák', req: { tanned_leather: 2, hemp_rope: 1, cotton_cord: 2 }, tools: ['sewing_kit'] },

    // --- ALAPANYAG ---
    { key: 'clean_rag', cat: 'Alapanyag', result: 'rag', count: 2, name: 'Rongymosás', desc: 'Koszos rongyból tiszta szövet', req: { dirty_rag: 2 }, water: 1 },
    { key: 'cotton_cord', cat: 'Alapanyag', name: 'Pamutzsinór', desc: 'Rongycsíkokból sodort zsinór', req: { rag: 2 } },
    { key: 'hemp_rope', cat: 'Alapanyag', name: 'Kenderkötél', desc: 'Zsinórokból font erős kötél', req: { cotton_cord: 3 } },
    { key: 'canvas_roll', cat: 'Alapanyag', name: 'Vászontekercs', desc: 'Rongyokból összevarrt erős anyag', req: { rag: 4, cotton_cord: 1 }, tools: ['sewing_kit'] },
    { key: 'twist_wire', cat: 'Alapanyag', result: 'wire', name: 'Drótsodrás', desc: 'Két rézdrótból egy erős dróttekercs', req: { copper_wire: 2 }, tools: [['pliers', 'multitool']] },
    { key: 'purify_alcohol', cat: 'Alapanyag', result: 'alcohol', name: 'Alkohol Tisztítása', desc: 'Két üveg pálinkából tiszta alkohol', req: { moonshine: 2 }, tools: ['straw_filter'] },

    // --- KARÁCSONY – Fagyos Csend (v0.1.19): díszek; csak az esemény alatt (dec. 6. – jan. 6.) barkácsolhatók ---
    { key: 'orn_capstar', cat: 'Karácsony', event: 'winter', name: 'Kupakcsillag', desc: 'Kalapált bádogból csillag a település fájára', req: { empty_can: 1, wire: 1 }, tools: ['pliers'] },
    { key: 'orn_canball', cat: 'Karácsony', event: 'winter', name: 'Konzervgolyó', desc: 'Két konzervdobozból festett gömb', req: { empty_can: 2 }, tools: ['pliers'] },
    { key: 'orn_bell', cat: 'Karácsony', event: 'winter', name: 'Töltényhüvely-csengő', desc: 'Üres hüvelyekből csengő', req: { empty_casing: 2, wire: 1 }, tools: ['pliers'] },
    { key: 'orn_angel', cat: 'Karácsony', event: 'winter', name: 'Drótangyal', desc: 'Rézdrótból hajlított angyal (ritka dísz)', req: { copper_wire: 3 }, tools: ['pliers'] },
    { key: 'orn_icicle', cat: 'Karácsony', event: 'winter', name: 'Üvegszilánk-jégcsap', desc: 'Palackszilánkból jégcsap (ritka dísz)', req: { glass_shards: 3, wire: 1 }, tools: ['pliers'] },
    { key: 'orn_bulb', cat: 'Karácsony', event: 'winter', name: 'Izzódísz', desc: 'Kiégett izzóból piros dísz (ritka dísz)', req: { broken_bulb: 2, wire: 1 }, tools: ['pliers'] },

    // --- MENEDÉK (v0.1.12): a falak, a barikád és a raktár elemei ---
    { key: 'shelter_kit', cat: 'Menedék', name: 'Menedékalapító Csomag', desc: 'Deszka, szög és zár: ezzel foglalhatsz el egy épületet', req: { wall_planks: 2, nails: 6, sliding_bolt: 1 }, tools: ['claw_hammer'] },
    { key: 'saw_planks', cat: 'Menedék', result: 'wall_planks', count: 2, name: 'Deszka Fűrészelése', desc: 'Hasított fából két deszkacsomag', req: { split_timber: 1 }, tools: [['bow_saw', 'chainsaw']] },
    { key: 'saw_beam', cat: 'Menedék', result: 'timber_beam', name: 'Gerenda Fűrészelése', desc: 'Hasított fából egy gerenda', req: { split_timber: 1 }, tools: [['bow_saw', 'chainsaw']] },
    // --- FAFELDOLGOZÁS (v0.1.153) ---
    { key: 'log_split', cat: 'Fafeldolgozás', result: 'split_timber', count: 2, extra: { sawdust: 1 }, name: 'Rönk Hasítása', desc: 'Egy rönkből két hasított fa köteg és fűrészpor', req: { wood_log: 1 }, tools: [['bow_saw', 'chainsaw']] },
    { key: 'log_beam', cat: 'Fafeldolgozás', result: 'timber_beam', count: 2, extra: { sawdust: 1 }, name: 'Gerenda Rönkből', desc: 'Egy rönkből két gerenda', req: { wood_log: 1 }, tools: [['bow_saw', 'chainsaw']] },
    { key: 'log_firewood', cat: 'Fafeldolgozás', result: 'firewood', count: 3, name: 'Tűzifa Hasítása', desc: 'Egy rönkből három köteg tűzifa', req: { wood_log: 1 }, tools: [['axe', 'forged_axe', 'stone_axe', 'chainsaw']] },
    { key: 'oak_planks', cat: 'Fafeldolgozás', result: 'planed_plank', count: 4, extra: { sawdust: 1 }, name: 'Gyalult Deszka (tölgyrönkből)', desc: 'Egy tölgyrönkből négy gyalult deszka', req: { oak_log: 1 }, tools: [['bow_saw', 'chainsaw'], 'hand_plane'] },
    { key: 'plane_planks', cat: 'Fafeldolgozás', result: 'planed_plank', count: 1, extra: { sawdust: 1 }, name: 'Gyalult Deszka (durva deszkából)', desc: 'Két durva deszkából egy gyalult deszka', req: { wall_planks: 2 }, tools: ['hand_plane'] },
    { key: 'fire_starter', cat: 'Fafeldolgozás', count: 3, name: 'Gyújtós', desc: 'Fűrészporból és gyantából három gyújtós', req: { sawdust: 2, pine_resin: 1 } },
    { key: 'charcoal', cat: 'Fafeldolgozás', count: 2, name: 'Faszénégetés', desc: 'Lassan, kevés levegővel égetett tűzifa', req: { firewood: 3, fire_starter: 1 } },
    { key: 'charcoal_meds', cat: 'Elsősegély', result: 'charcoal_tablets', count: 2, name: 'Orvosi Szén (faszénből)', desc: 'Porrá tört, kifőzött faszén: rossz gyomorra', req: { charcoal: 2, water_bottle: 1 } },
    { key: 'smelt_steel_charcoal', cat: 'Fafeldolgozás', result: 'steel_ingot', name: 'Acél Faszénnel', desc: 'Két fémtömb faszén parázsban edzve (gépolaj helyett)', req: { pure_metal_bar: 2, charcoal: 2 }, station: 'smelter' },
    { key: 'smelt_scrap_charcoal', cat: 'Fafeldolgozás', result: 'pure_metal_bar', name: 'Fémtömb Faszénnel', desc: 'Faszénnel forróbb a kemence: kevesebb fémhulladék kell', req: { metal_scrap: 4, charcoal: 1 }, station: 'smelter' },
    { key: 'resin_glue', cat: 'Fafeldolgozás', name: 'Gyantaragasztó', desc: 'Gyanta és faszén összefőzve: erős, vízálló ragasztó', req: { pine_resin: 2, charcoal: 1 } },
    { key: 'resin_torch', cat: 'Eszközök és fény', name: 'Gyantás Fáklya', desc: 'Gyantába mártott rongy egy boton: 60 percig ég', req: { stick: 1, rag: 1, pine_resin: 1 } },
    { key: 'axe_handle', cat: 'Fafeldolgozás', count: 2, name: 'Fejszenyél Faragása', desc: 'Tölgyrönkből két nyél', req: { oak_log: 1 }, tools: ['wood_chisel'] },
    { key: 'renew_axe', cat: 'Fafeldolgozás', result: 'axe', name: 'Tűzoltó Balta Felújítása', desc: 'Új nyél a kopott baltára: teljesen újjá válik', req: { axe: 1, axe_handle: 1, resin_glue: 1 }, tools: ['wood_chisel'] },
    { key: 'renew_forged_axe', cat: 'Fafeldolgozás', result: 'forged_axe', name: 'Kovácsolt Fejsze Felújítása', desc: 'Új nyél a kopott fejszére: teljesen újjá válik', req: { forged_axe: 1, axe_handle: 1, resin_glue: 1 }, tools: ['wood_chisel'] },
    { key: 'renew_sledgehammer', cat: 'Fafeldolgozás', result: 'sledgehammer', name: 'Kalapács Felújítása', desc: 'Új nyél a kopott kalapácsra: teljesen újjá válik', req: { sledgehammer: 1, axe_handle: 1, resin_glue: 1 }, tools: ['wood_chisel'] },
    { key: 'ash_bow', cat: 'Fegyverkészítés', name: 'Kőrisfa Íj', desc: 'Kézzel faragott, erős vadászíj (+50 sebzés)', req: { planed_plank: 2, resin_glue: 1, cotton_cord: 3, leather: 1 }, tools: ['wood_chisel', 'hand_plane'] },
    { key: 'wood_shelf', cat: 'Fafeldolgozás', name: 'Fapolc', desc: 'A menedék raktárába: +20 hely', req: { planed_plank: 3, nails: 10 }, tools: ['claw_hammer'] },
    { key: 'wood_cabinet', cat: 'Fafeldolgozás', name: 'Faszekrény', desc: 'A menedék raktárába: +35 hely', req: { planed_plank: 6, timber_beam: 2, resin_glue: 1, hinge_latch: 2 }, tools: ['claw_hammer', 'wood_chisel', 'wood_clamp'] },
    { key: 'hand_cart', cat: 'Fafeldolgozás', name: 'Kézikocsi', desc: 'A nagy, nehéz holmihoz (hűtő, szekrények, kanapé)', req: { wall_planks: 4, timber_beam: 2, cart_wheel: 2, rusty_bolts: 8 }, tools: ['claw_hammer'] },
    { key: 'wheelbarrow', cat: 'Fafeldolgozás', name: 'Talicska', desc: 'A nagy, nehéz holmihoz (hűtő, szekrények, kanapé)', req: { iron_sheet: 2, pipe: 2, cart_wheel: 1, rusty_bolts: 6 }, tools: ['claw_hammer'] },
    // v0.1.163: bútorok a menedékbe (mindegyik külön tároló)
    { key: 'storage_sofa', cat: 'Fafeldolgozás', name: 'Ágyneműtartós Kanapé', desc: 'Bútor a menedékbe: külön tároló', req: { planed_plank: 4, timber_beam: 2, rag: 8, coil_spring: 4, nails: 12 }, tools: ['claw_hammer'] },
    { key: 'bookshelf', cat: 'Fafeldolgozás', name: 'Könyvespolc', desc: 'Bútor a menedékbe: külön tároló', req: { planed_plank: 5, nails: 10 }, tools: ['claw_hammer'] },
    { key: 'sideboard', cat: 'Fafeldolgozás', name: 'Kredenc', desc: 'Bútor a menedékbe: külön tároló', req: { planed_plank: 6, glass_shards: 4, hinge_latch: 2, nails: 10 }, tools: ['claw_hammer'] },
    { key: 'pantry_shelf', cat: 'Fafeldolgozás', name: 'Kamrapolc', desc: 'Bútor a menedékbe: külön tároló', req: { wall_planks: 5, nails: 12 }, tools: ['claw_hammer'] },
    { key: 'dresser', cat: 'Fafeldolgozás', name: 'Komód', desc: 'Bútor a menedékbe: külön tároló', req: { planed_plank: 6, nails: 12, resin_glue: 1 }, tools: ['claw_hammer'] },
    { key: 'nightstand', cat: 'Fafeldolgozás', name: 'Éjjeliszekrény', desc: 'Bútor a menedékbe: külön tároló', req: { planed_plank: 2, nails: 6 }, tools: ['claw_hammer'] },
    { key: 'pegboard', cat: 'Fafeldolgozás', name: 'Szerszámfal', desc: 'Bútor a menedékbe: külön tároló', req: { wall_planks: 3, nails: 15 }, tools: ['claw_hammer'] },
    { key: 'metal_rack', cat: 'Fafeldolgozás', name: 'Fémpolc', desc: 'Bútor a menedékbe: külön tároló', req: { iron_sheet: 3, rusty_bolts: 12, pipe: 2 }, tools: ['claw_hammer'] },
    { key: 'jar_shelf', cat: 'Fafeldolgozás', name: 'Befőttespolc', desc: 'Bútor a menedékbe: külön tároló', req: { wall_planks: 4, timber_beam: 1, nails: 10 }, tools: ['claw_hammer'] },
    { key: 'storage_barrels', cat: 'Fafeldolgozás', name: 'Tárolóhordók', desc: 'Bútor a menedékbe: külön tároló', req: { wall_planks: 5, metal_scrap: 4, nails: 8 }, tools: ['claw_hammer'] },
    { key: 'tarp_shelter', cat: 'Fafeldolgozás', name: 'Ponyvás Tároló', desc: 'Bútor a menedékbe: külön tároló', req: { timber_beam: 3, rag: 6, hemp_rope: 2 }, tools: ['claw_hammer'] },
    { key: 'palisade_stake', cat: 'Menedék', count: 2, name: 'Kihegyezett Karó', desc: 'Egy gerendából két karó', req: { timber_beam: 1 }, tools: [['axe', 'forged_axe', 'machete', 'bow_saw']] },
    { key: 'storm_shutter', cat: 'Menedék', name: 'Viharzsalu', desc: 'Deszkából zsanéros ablaktábla', req: { wall_planks: 1, hinge_latch: 1, nails: 4 }, tools: ['claw_hammer'] },
    { key: 'plank_door', cat: 'Menedék', name: 'Deszkaajtó', desc: 'A menedék deszkafalának ajtaja, tolózárral (Falak → Deszkafalak)', req: { wall_planks: 2, timber_beam: 1, hinge_latch: 1, sliding_bolt: 1, nails: 6 }, tools: ['claw_hammer'] },
    { key: 'corrugated_wall_panel', cat: 'Menedék', name: 'Hullámlemez Falpanel', desc: 'Két hullámlemez gerendára csavarozva', req: { corrugated_sheet: 2, timber_beam: 1, rusty_bolts: 4 }, tools: [['socket_wrench', 'screwdriver']] },
    { key: 'reinforced_door', station: 'workshop', cat: 'Menedék', name: 'Megerősített Ajtó', desc: 'Deszkaajtó vaslemezzel borítva', req: { plank_door: 1, iron_sheet: 2, rusty_bolts: 6 }, tools: [['socket_wrench', 'screwdriver']] },
    { key: 'supply_crate', cat: 'Menedék', name: 'Fa Ellátmányláda', desc: 'Láda a raktár bővítéséhez', req: { wall_planks: 2, nails: 6 }, tools: ['claw_hammer'] },
    { key: 'iron_banded_chest', station: 'workshop', cat: 'Menedék', name: 'Vasalt Láda', desc: 'Ellátmányláda vaspántokkal és zárral', req: { supply_crate: 1, iron_sheet: 1, rusty_bolts: 4, hinge_latch: 1 }, tools: ['claw_hammer'] },

    // --- SZÉTSZERELÉS ---
    { key: 'scrap_toaster', cat: 'Szétszerelés', result: 'metal_scrap', count: 2, name: 'Kenyérpirító Szétszedése', desc: 'Fémhulladék a házából', req: { broken_toaster: 1 }, tools: ['screwdriver'] },
    // v0.1.108: bútorbontás
    { key: 'scrap_chair', cat: 'Szétszerelés', result: 'wall_planks', count: 1, extra: { nails: 2 }, name: 'Szék Szétszedése', desc: 'Deszka és szög', req: { broken_chair: 1 }, tools: [['claw_hammer', 'crowbar']] },
    { key: 'scrap_wardrobe', cat: 'Szétszerelés', result: 'wall_planks', count: 1, extra: { plywood_panel: 1, nails: 3 }, name: 'Szekrény Szétszedése', desc: 'Deszka, rétegelt lemez és szög', req: { broken_wardrobe: 1 }, tools: [['claw_hammer', 'crowbar']] },
    { key: 'scrap_pallet', cat: 'Szétszerelés', result: 'wall_planks', count: 1, extra: { timber_beam: 1, nails: 4 }, name: 'Raklap Szétszedése', desc: 'Deszka, gerenda és szög', req: { wooden_pallet: 1 }, tools: [['claw_hammer', 'crowbar']] },
    { key: 'scrap_radiator', cat: 'Szétszerelés', result: 'metal_scrap', count: 3, name: 'Radiátor Szétszedése', desc: 'Az alumíniumbordák fémhulladéknak', req: { radiator_chunk: 1 }, tools: [['pliers', 'socket_wrench', 'pipe_wrench']] },
    { key: 'strip_wire', cat: 'Szétszerelés', result: 'wire', name: 'Kábel Kibontása', desc: 'A gabalyból használható drót', req: { scrap_wire_bundle: 1 }, tools: [['pliers', 'multitool']] },
    { key: 'cut_tshirt', cat: 'Szétszerelés', result: 'rag', count: 2, name: 'Szakadt Póló Szétvágása', desc: 'Rongynak vágva', req: { tshirt: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'cut_shorts', cat: 'Szétszerelés', result: 'rag', count: 2, name: 'Rövidnadrág Szétvágása', desc: 'Rongynak vágva', req: { shorts: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'cut_cap', cat: 'Szétszerelés', result: 'rag', name: 'Baseball Sapka Szétvágása', desc: 'Rongynak vágva', req: { cap: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'cut_canvas_shoes', cat: 'Szétszerelés', result: 'rag', name: 'Vászoncipő Szétvágása', desc: 'Rongynak vágva', req: { canvas_shoes: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'cut_hivis_vest', cat: 'Szétszerelés', result: 'rag', name: 'Láthatósági Mellény Szétvágása', desc: 'Rongynak vágva', req: { hivis_vest: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'cut_hoodie', cat: 'Szétszerelés', result: 'rag', count: 3, name: 'Kapucnis Pulóver Szétvágása', desc: 'Rongynak vágva', req: { hoodie: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'cut_jeans', cat: 'Szétszerelés', result: 'rag', count: 3, name: 'Kopott Farmernadrág Szétvágása', desc: 'Rongynak vágva', req: { jeans: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'cut_windbreaker', cat: 'Szétszerelés', result: 'rag', count: 3, name: 'Széldzseki Szétvágása', desc: 'Rongynak vágva', req: { windbreaker: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'cut_wool_trousers', cat: 'Szétszerelés', result: 'rag', count: 3, name: 'Gyapjú Nadrág Szétvágása', desc: 'Rongynak vágva', req: { wool_trousers: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'cut_beanie', cat: 'Szétszerelés', result: 'rag', count: 2, name: 'Kötött Símaszk / Sapka Szétvágása', desc: 'Rongynak vágva', req: { beanie: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'cut_earflap_cap', cat: 'Szétszerelés', result: 'rag', count: 2, name: 'Füles Téli Sapka Szétvágása', desc: 'Rongynak vágva', req: { earflap_cap: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'cut_parka', cat: 'Szétszerelés', result: 'rag', count: 4, name: 'Bélelt Parka Szétvágása', desc: 'Rongynak vágva', req: { parka: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'cut_military_jacket', cat: 'Szétszerelés', result: 'canvas_roll', name: 'Flora Katonai Zubbony Szétvágása', desc: 'Az erős katonai vászon kivágva', req: { military_jacket: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'cut_gorka_jacket', cat: 'Szétszerelés', result: 'canvas_roll', name: 'Gorka Taktikai Ruházat Szétvágása', desc: 'Az erős katonai vászon kivágva', req: { gorka_jacket: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'cut_gorka_pants', cat: 'Szétszerelés', result: 'canvas_roll', name: 'Gorka Taktikai Nadrág Szétvágása', desc: 'Az erős katonai vászon kivágva', req: { gorka_pants: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'cut_tactical_pants', cat: 'Szétszerelés', result: 'canvas_roll', name: 'Taktikai Zsebes Nadrág Szétvágása', desc: 'Az erős katonai vászon kivágva', req: { tactical_pants: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'cut_leather_jacket', cat: 'Szétszerelés', result: 'tanned_leather', name: 'Klasszikus Bőrdzseki Szétvágása', desc: 'A bőr kivágva és kiterítve', req: { leather_jacket: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'cut_leather_pants', cat: 'Szétszerelés', result: 'tanned_leather', name: 'Bőrnadrág Szétvágása', desc: 'A bőr kivágva és kiterítve', req: { leather_pants: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'scrap_old_battery', cat: 'Szétszerelés', result: 'lead_pipes_scrap', count: 2, name: 'Akksi Bontása', desc: 'Az ólomlemezek kiszedése (lőszerhez)', req: { old_battery: 1 }, tools: [['screwdriver', 'pliers']] },
    { key: 'scrap_laptop', cat: 'Szétszerelés', result: 'radio_parts', count: 2, extra: { copper_wire: 1, aa_batteries: 1 }, name: 'Laptop Szétszedése', desc: 'Elektronika, rézdrót és egy elempár', req: { old_laptop: 1 }, tools: [['screwdriver', 'multitool']] }, // v0.1.209
    { key: 'scrap_radio', cat: 'Szétszerelés', result: 'copper_wire', name: 'Rádió Kibelezése', desc: 'Rézdrót a tekercsekből', req: { radio_parts: 1 }, tools: [['screwdriver', 'multitool']] },
    { key: 'scrap_switch', cat: 'Szétszerelés', result: 'copper_wire', name: 'Kapcsolók Bontása', desc: 'Rézérintkezők és vezetékek', req: { electrical_switch: 2 }, tools: [['screwdriver', 'multitool']] },
    { key: 'scrap_geiger', cat: 'Szétszerelés', result: 'radio_parts', count: 2, name: 'Geiger-számláló Bontása', desc: 'Elektronikai alkatrészek', req: { geiger_counter: 1 }, tools: [['screwdriver', 'multitool']] },
    { key: 'split_9v', cat: 'Szétszerelés', result: 'aa_batteries', name: '9V Elemek Bontása', desc: 'Két 9V-os elem cellái egy elempárnak', req: { battery: 2 }, tools: [['screwdriver', 'pliers', 'multitool']] },
    { key: 'scrap_bearing', cat: 'Szétszerelés', result: 'metal_scrap', name: 'Csapágy Szétverése', desc: 'Acélgolyók és gyűrű fémhulladéknak', req: { ball_bearing: 1 }, tools: [['claw_hammer', 'pliers']] },
    { key: 'scrap_hinge', cat: 'Szétszerelés', result: 'metal_scrap', name: 'Zsanér Bontása', desc: 'Fémhulladék a vasalatból', req: { hinge_latch: 1 }, tools: [['screwdriver', 'claw_hammer']] },
    { key: 'scrap_gear', cat: 'Szétszerelés', result: 'metal_scrap', name: 'Fogaskerék Bontása', desc: 'Acél fémhulladék', req: { gear_wheel: 1 }, tools: [['claw_hammer', 'socket_wrench']] },
    { key: 'scrap_grappling_hook', cat: 'Szétszerelés', result: 'metal_scrap', count: 2, name: 'Mászóhorog Bontása', desc: 'A karmok fémhulladéknak', req: { grappling_hook: 1 }, tools: [['claw_hammer', 'pliers']] },
    { key: 'scrap_chain', cat: 'Szétszerelés', result: 'metal_scrap', count: 2, name: 'Lánc Darabolása', desc: 'A láncszemek fémhulladéknak', req: { iron_chain: 1 }, tools: ['bolt_cutters'] },
    // --- v0.1.50: minden ruha, páncél, cipő, sisak és táska szétszedhető ---
    { key: 'strip_ushanka', cat: 'Szétszerelés', result: 'rabbit_fur', extra: { rag: 2 }, name: 'Usanka Orosz Sapka Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { ushanka: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_motorcycle_helmet', cat: 'Szétszerelés', result: 'rusty_bolts', count: 2, extra: { rag: 1 }, name: 'Bukósisak Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { motorcycle_helmet: 1 }, tools: [['screwdriver', 'multitool', 'socket_wrench', 'claw_hammer']] },
    { key: 'strip_gp5_mask', cat: 'Szétszerelés', result: 'rag', extra: { glass_shards: 1 }, name: 'GP-5 Gázálarc Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { gp5_mask: 1 }, tools: [['screwdriver', 'multitool', 'socket_wrench', 'claw_hammer']] },
    { key: 'strip_m50_gas_mask', cat: 'Szétszerelés', result: 'rag', extra: { glass_shards: 2, rusty_bolts: 1 }, name: 'M50 Taktikai Gázálarc Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { m50_gas_mask: 1 }, tools: [['screwdriver', 'multitool', 'socket_wrench', 'claw_hammer']] },
    { key: 'strip_tactical_helmet', cat: 'Szétszerelés', result: 'kevlar_fabric', extra: { rusty_bolts: 2 }, name: 'FAST Katonai Sisak Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { tactical_helmet: 1 }, tools: [['screwdriver', 'multitool', 'socket_wrench', 'claw_hammer']] },
    { key: 'strip_altyn_helmet', cat: 'Szétszerelés', result: 'steel_plate', count: 2, extra: { kevlar_fabric: 1, rusty_bolts: 2 }, name: 'Altyn Golyóálló Sisak Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { altyn_helmet: 1 }, tools: [['screwdriver', 'multitool', 'socket_wrench', 'claw_hammer']] },
    { key: 'strip_night_vision', cat: 'Szétszerelés', result: 'radio_parts', count: 2, extra: { glass_shards: 2, battery: 1 }, name: 'PNV-10T Éjjellátó Készülék Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { night_vision: 1 }, tools: [['screwdriver', 'multitool', 'socket_wrench', 'claw_hammer']] },
    { key: 'strip_hard_hat', cat: 'Szétszerelés', result: 'rusty_bolts', extra: { rag: 1 }, name: 'Építési Védősisak Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { hard_hat: 1 }, tools: [['screwdriver', 'multitool', 'socket_wrench', 'claw_hammer']] },
    { key: 'strip_half_respirator', cat: 'Szétszerelés', result: 'rag', extra: { rusty_bolts: 1 }, name: 'Félálarc Szűrővel Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { half_respirator: 1 }, tools: [['screwdriver', 'multitool', 'socket_wrench', 'claw_hammer']] },
    { key: 'strip_fire_helmet', cat: 'Szétszerelés', result: 'metal_scrap', count: 2, extra: { rag: 1 }, name: 'Tűzoltósisak Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { fire_helmet: 1 }, tools: [['screwdriver', 'multitool', 'socket_wrench', 'claw_hammer']] },
    { key: 'strip_party_hat', cat: 'Szétszerelés', result: 'rag', name: 'Szilveszteri Csákó Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { party_hat: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_knight_helmet', cat: 'Szétszerelés', result: 'steel_plate', extra: { metal_scrap: 2, rusty_bolts: 2 }, name: 'Lovagi Sisak Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { knight_helmet: 1 }, tools: [['screwdriver', 'multitool', 'socket_wrench', 'claw_hammer']] },
    { key: 'strip_nordvarg_beanie', cat: 'Szétszerelés', result: 'rag', count: 2, name: 'Nordvarg Kötött Sapka Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { nordvarg_beanie: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_kodar_bike_helmet', cat: 'Szétszerelés', result: 'rusty_bolts', extra: { rag: 1 }, name: 'Kodar Kerékpáros Sisak Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { kodar_bike_helmet: 1 }, tools: [['screwdriver', 'multitool', 'socket_wrench', 'claw_hammer']] },
    { key: 'strip_welding_mask', cat: 'Szétszerelés', result: 'metal_scrap', extra: { glass_shards: 1 }, name: 'Hegesztőpajzs Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { welding_mask: 1 }, tools: [['screwdriver', 'multitool', 'socket_wrench', 'claw_hammer']] },
    { key: 'strip_erdesz_helmet', cat: 'Szétszerelés', result: 'rusty_bolts', count: 2, extra: { wire: 1, rag: 1 }, name: 'Erdész Sisak Arcvédővel Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { erdesz_helmet: 1 }, tools: [['screwdriver', 'multitool', 'socket_wrench', 'claw_hammer']] },
    { key: 'strip_rhino_helmet', cat: 'Szétszerelés', result: 'kevlar_fabric', extra: { steel_plate: 1, rusty_bolts: 2 }, name: 'Rhino Tactical Rohamsisak Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { rhino_helmet: 1 }, tools: [['screwdriver', 'multitool', 'socket_wrench', 'claw_hammer']] },
    { key: 'strip_forged_helmet', cat: 'Szétszerelés', result: 'metal_scrap', count: 3, extra: { rusty_bolts: 4 }, name: 'Kovácsolt Acélsisak Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { forged_helmet: 1 }, tools: [['screwdriver', 'multitool', 'socket_wrench', 'claw_hammer']] },
    { key: 'strip_seva_suit', cat: 'Szétszerelés', result: 'rag', count: 4, extra: { kevlar_fabric: 1, glass_shards: 1 }, name: 'SEVA Vegyvédelmi Ruházat Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { seva_suit: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_firefighter_suit', cat: 'Szétszerelés', result: 'rag', count: 3, extra: { canvas_roll: 1 }, name: 'Tűzoltó Védőruha Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { firefighter_suit: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_rapid_polo', cat: 'Szétszerelés', result: 'rag', count: 2, name: 'Nyúlcipő Sportpóló Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { rapid_polo: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_kodar_top', cat: 'Szétszerelés', result: 'rag', count: 2, name: 'Kodar Futófelső Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { kodar_top: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    // --- v0.1.95: a melegítők, a munkaruhák és a téli szettek is szétszedhetők ---
    { key: 'strip_tracksuit_top', cat: 'Szétszerelés', result: 'rag', count: 3, name: 'Melegítő Felső Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { tracksuit_top: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_tracksuit_pants', cat: 'Szétszerelés', result: 'rag', count: 3, name: 'Melegítő Nadrág Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { tracksuit_pants: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_work_overalls', cat: 'Szétszerelés', result: 'canvas_roll', extra: { rag: 2 }, name: 'Munkásoverál Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { work_overalls: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_balaclava', cat: 'Szétszerelés', result: 'rag', count: 2, name: 'Símaszk Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { balaclava: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_moto_jacket', cat: 'Szétszerelés', result: 'tanned_leather', count: 2, extra: { rusty_bolts: 1 }, name: 'Motoros Bőrdzseki Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { moto_jacket: 1 }, tools: [['hunting_knife', 'forged_knife', 'knife', 'multitool', 'tin_snips']] },
    { key: 'strip_hunting_jacket', cat: 'Szétszerelés', result: 'canvas_roll', extra: { rag: 2 }, name: 'Vadászkabát Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { hunting_jacket: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_knit_wool_hat', cat: 'Szétszerelés', result: 'rag', count: 2, extra: { cotton_cord: 1 }, name: 'Kötött Gyapjúsapka Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { knit_wool_hat: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_knit_sweater', cat: 'Szétszerelés', result: 'rag', count: 4, extra: { cotton_cord: 1 }, name: 'Vastag Kötött Pulóver Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { knit_sweater: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_lined_work_pants', cat: 'Szétszerelés', result: 'rag', count: 4, extra: { cotton_cord: 1 }, name: 'Bélelt Munkanadrág Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { lined_work_pants: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_felt_boots', cat: 'Szétszerelés', result: 'rag', count: 3, extra: { leather: 1 }, name: 'Nemezcsizma Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { felt_boots: 1 }, tools: [['hunting_knife', 'forged_knife', 'knife', 'multitool', 'tin_snips']] },
    { key: 'strip_knit_mittens', cat: 'Szétszerelés', result: 'rag', count: 2, extra: { cotton_cord: 1 }, name: 'Kötött Egyujjas Kesztyű Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { knit_mittens: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_fur_hunter_hat', cat: 'Szétszerelés', result: 'rabbit_fur', extra: { rag: 1 }, name: 'Prémes Vadászsapka Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { fur_hunter_hat: 1 }, tools: [['hunting_knife', 'forged_knife', 'knife', 'multitool', 'tin_snips']] },
    { key: 'strip_hunter_winter_coat', cat: 'Szétszerelés', result: 'rabbit_fur', count: 2, extra: { canvas_roll: 1, cotton_cord: 1 }, name: 'Bundás Vadászkabát Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { hunter_winter_coat: 1 }, tools: [['hunting_knife', 'forged_knife', 'knife', 'multitool', 'tin_snips']] },
    { key: 'strip_insulated_hunter_pants', cat: 'Szétszerelés', result: 'canvas_roll', extra: { rag: 2 }, name: 'Bélelt Vadásznadrág Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { insulated_hunter_pants: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_hunter_snow_boots', cat: 'Szétszerelés', result: 'tanned_leather', extra: { rabbit_fur: 1 }, name: 'Vadász Hócsizma Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { hunter_snow_boots: 1 }, tools: [['hunting_knife', 'forged_knife', 'knife', 'multitool', 'tin_snips']] },
    { key: 'strip_hunter_shooting_mitts', cat: 'Szétszerelés', result: 'tanned_leather', name: 'Lövészkesztyű Ujjvédővel Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { hunter_shooting_mitts: 1 }, tools: [['hunting_knife', 'forged_knife', 'knife', 'multitool', 'tin_snips']] },
    { key: 'strip_arctic_hood', cat: 'Szétszerelés', result: 'rabbit_fur', count: 2, extra: { rag: 1 }, name: 'Sarki Prémes Csuklya Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { arctic_hood: 1 }, tools: [['hunting_knife', 'forged_knife', 'knife', 'multitool', 'tin_snips']] },
    { key: 'strip_arctic_down_parka', cat: 'Szétszerelés', result: 'canvas_roll', count: 2, extra: { rag: 3, cotton_cord: 1 }, name: 'Expedíciós Pehelyparka Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { arctic_down_parka: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_arctic_bib_pants', cat: 'Szétszerelés', result: 'canvas_roll', count: 2, extra: { rag: 2 }, name: 'Sarki Kantáros Nadrág Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { arctic_bib_pants: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_arctic_expedition_boots', cat: 'Szétszerelés', result: 'tanned_leather', count: 2, extra: { cotton_cord: 1, rusty_bolts: 1 }, name: 'Expedíciós Bakancs Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { arctic_expedition_boots: 1 }, tools: [['hunting_knife', 'forged_knife', 'knife', 'multitool', 'tin_snips']] },
    { key: 'strip_arctic_gauntlets', cat: 'Szétszerelés', result: 'tanned_leather', extra: { rabbit_fur: 1 }, name: 'Sarki Bélelt Kesztyű Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { arctic_gauntlets: 1 }, tools: [['hunting_knife', 'forged_knife', 'knife', 'multitool', 'tin_snips']] },
    { key: 'strip_szurkefarkas_hoodie', cat: 'Szétszerelés', result: 'rag', count: 3, extra: { cotton_cord: 1 }, name: 'Szürkefarkas Kapucnis Pulóver Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { szurkefarkas_hoodie: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_borostyan_sweater', cat: 'Szétszerelés', result: 'rag', count: 3, extra: { cotton_cord: 1 }, name: 'Borostyán Kötött Pulóver Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { borostyan_sweater: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_vadkan_softshell', cat: 'Szétszerelés', result: 'rag', count: 3, extra: { canvas_roll: 1 }, name: 'Vadkan Outdoor Softshell Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { vadkan_softshell: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_nordvarg_coat', cat: 'Szétszerelés', result: 'rag', count: 4, extra: { cotton_cord: 1 }, name: 'Nordvarg Bélelt Télikabát Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { nordvarg_coat: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_rhino_combat', cat: 'Szétszerelés', result: 'canvas_roll', extra: { kevlar_fabric: 1, rag: 2 }, name: 'Rhino Tactical Harci Zubbony Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { rhino_combat: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_doki_coat', cat: 'Szétszerelés', result: 'rag', count: 3, name: 'Zóna-Doki Orvosi Köpeny Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { doki_coat: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_sines_jacket', cat: 'Szétszerelés', result: 'canvas_roll', extra: { rag: 2 }, name: 'Sínes Munkáskabát Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { sines_jacket: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_camo_cloak', cat: 'Szétszerelés', result: 'rag', count: 3, name: 'Álcaponyó Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { camo_cloak: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_ghillie_suit', cat: 'Szétszerelés', result: 'rag', count: 4, extra: { hemp_rope: 2 }, name: 'Ghillie Lesruha Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { ghillie_suit: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_flannel_shirt', cat: 'Szétszerelés', result: 'rag', count: 2, name: 'Flanel Ing Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { flannel_shirt: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_assault_jacket', cat: 'Szétszerelés', result: 'ceramic_plates', count: 2, extra: { steel_plate: 1, kevlar_fabric: 2 }, name: 'Páncélozott Rohamdzseki Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { assault_jacket: 1 }, tools: [['screwdriver', 'multitool', 'socket_wrench', 'claw_hammer']] },
    { key: 'strip_shearling_coat', cat: 'Szétszerelés', result: 'tanned_leather', count: 2, extra: { rabbit_fur: 2 }, name: 'Bélelt Bőrkabát Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { shearling_coat: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_nyulcipo_pants', cat: 'Szétszerelés', result: 'rag', count: 2, name: 'Nyúlcipő Melegítőnadrág Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { nyulcipo_pants: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_kodar_tights', cat: 'Szétszerelés', result: 'rag', name: 'Kodar Futónadrág Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { kodar_tights: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_szurkefarkas_cargo', cat: 'Szétszerelés', result: 'rag', count: 3, extra: { canvas_roll: 1 }, name: 'Szürkefarkas Cargo Nadrág Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { szurkefarkas_cargo: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_vadkan_hikers', cat: 'Szétszerelés', result: 'rag', count: 3, name: 'Vadkan Túranadrág Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { vadkan_hikers: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_rhino_pants', cat: 'Szétszerelés', result: 'canvas_roll', extra: { kevlar_fabric: 1, rag: 1 }, name: 'Rhino Tactical Harci Nadrág Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { rhino_pants: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_kertesz_overalls', cat: 'Szétszerelés', result: 'canvas_roll', extra: { rag: 2, rusty_bolts: 1 }, name: 'Kertész Kantáros Munkanadrág Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { kertesz_overalls: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_work_pants', cat: 'Szétszerelés', result: 'canvas_roll', extra: { rag: 2 }, name: 'Munkásnadrág Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { work_pants: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_camo_hunting_pants', cat: 'Szétszerelés', result: 'rag', count: 3, name: 'Terepmintás Vadásznadrág Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { camo_hunting_pants: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_armored_pants', cat: 'Szétszerelés', result: 'steel_plate', count: 2, extra: { kevlar_fabric: 1, rusty_bolts: 2 }, name: 'Páncélozott Rohamnadrág Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { armored_pants: 1 }, tools: [['screwdriver', 'multitool', 'socket_wrench', 'claw_hammer']] },
    { key: 'strip_slippers', cat: 'Szétszerelés', result: 'rag', name: 'Gumis Strandpapucs Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { slippers: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_sneakers', cat: 'Szétszerelés', result: 'rag', extra: { cotton_cord: 1 }, name: 'Futócipő / Edzőcipő Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { sneakers: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_hiking_boots', cat: 'Szétszerelés', result: 'tanned_leather', extra: { cotton_cord: 1 }, name: 'Túrabakancs Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { hiking_boots: 1 }, tools: [['hunting_knife', 'forged_knife', 'knife', 'multitool', 'tin_snips']] },
    { key: 'strip_combat_boots', cat: 'Szétszerelés', result: 'tanned_leather', extra: { cotton_cord: 1, rusty_bolts: 1 }, name: 'Katonai Harci Bakancs Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { combat_boots: 1 }, tools: [['hunting_knife', 'forged_knife', 'knife', 'multitool', 'tin_snips']] },
    { key: 'strip_rubber_boots', cat: 'Szétszerelés', result: 'rag', name: 'Gumicsizma Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { rubber_boots: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_approach_shoes', cat: 'Szétszerelés', result: 'rag', extra: { cotton_cord: 1 }, name: 'Túracipő Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { approach_shoes: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_steel_toe_boots', cat: 'Szétszerelés', result: 'tanned_leather', extra: { metal_scrap: 1 }, name: 'Acélbetétes Munkavédelmi Bakancs Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { steel_toe_boots: 1 }, tools: [['hunting_knife', 'forged_knife', 'knife', 'multitool', 'tin_snips']] },
    { key: 'strip_desert_boots', cat: 'Szétszerelés', result: 'tanned_leather', name: 'Sivatagi Bakancs Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { desert_boots: 1 }, tools: [['hunting_knife', 'forged_knife', 'knife', 'multitool', 'tin_snips']] },
    { key: 'strip_nyulcipo_runners', cat: 'Szétszerelés', result: 'rag', extra: { cotton_cord: 1 }, name: 'Nyúlcipő Futócipő Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { nyulcipo_runners: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_vadkan_boots', cat: 'Szétszerelés', result: 'tanned_leather', extra: { cotton_cord: 1 }, name: 'Vadkan Túrabakancs Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { vadkan_boots: 1 }, tools: [['hunting_knife', 'forged_knife', 'knife', 'multitool', 'tin_snips']] },
    { key: 'strip_nordvarg_snowboots', cat: 'Szétszerelés', result: 'rag', count: 2, extra: { cotton_cord: 1 }, name: 'Nordvarg Hócsizma Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { nordvarg_snowboots: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_rhino_boots', cat: 'Szétszerelés', result: 'tanned_leather', extra: { kevlar_fabric: 1 }, name: 'Rhino Tactical Bakancs Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { rhino_boots: 1 }, tools: [['hunting_knife', 'forged_knife', 'knife', 'multitool', 'tin_snips']] },
    { key: 'strip_sines_safety', cat: 'Szétszerelés', result: 'tanned_leather', extra: { metal_scrap: 1 }, name: 'Sínes Munkavédelmi Bakancs Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { sines_safety: 1 }, tools: [['hunting_knife', 'forged_knife', 'knife', 'multitool', 'tin_snips']] },
    { key: 'strip_mountain_boots', cat: 'Szétszerelés', result: 'tanned_leather', extra: { cotton_cord: 2 }, name: 'Hegymászó Bakancs Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { mountain_boots: 1 }, tools: [['hunting_knife', 'forged_knife', 'knife', 'multitool', 'tin_snips']] },
    { key: 'strip_kevlar_boots', cat: 'Szétszerelés', result: 'kevlar_fabric', extra: { steel_plate: 1, tanned_leather: 1 }, name: 'Kevlár Rohambakancs Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { kevlar_boots: 1 }, tools: [['screwdriver', 'multitool', 'socket_wrench', 'claw_hammer']] },
    { key: 'strip_paca_vest', cat: 'Szétszerelés', result: 'kevlar_fabric', count: 2, name: 'PACA Puha Páncél Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { paca_vest: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_kevlar_vest', cat: 'Szétszerelés', result: 'kevlar_fabric', count: 3, extra: { ceramic_plates: 1 }, name: 'Kevlár Mellény Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { kevlar_vest: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_6b43_armor', cat: 'Szétszerelés', result: 'ceramic_plates', count: 3, extra: { steel_plate: 2, kevlar_fabric: 2 }, name: '6B43 Nehéz Harci Páncél Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { '6b43_armor': 1 }, tools: [['screwdriver', 'multitool', 'socket_wrench', 'claw_hammer']] },
    { key: 'strip_exo_skeleton', cat: 'Szétszerelés', result: 'steel_plate', count: 3, extra: { coil_spring: 2, battery: 1, radio_parts: 1 }, name: 'Exoskeleton Harci Páncél Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { exo_skeleton: 1 }, tools: [['screwdriver', 'multitool', 'socket_wrench', 'claw_hammer']] },
    { key: 'strip_hunting_vest', cat: 'Szétszerelés', result: 'canvas_roll', extra: { tanned_leather: 1 }, name: 'Megerősített Vadászmellény Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { hunting_vest: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_csuka_vest', cat: 'Szétszerelés', result: 'rag', count: 2, extra: { cotton_cord: 1 }, name: 'Csuka Horgászmellény Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { csuka_vest: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_rhino_plate', cat: 'Szétszerelés', result: 'steel_plate', extra: { kevlar_fabric: 1, rag: 1 }, name: 'Rhino Könnyű Lemezmellény Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { rhino_plate: 1 }, tools: [['screwdriver', 'multitool', 'socket_wrench', 'claw_hammer']] },
    { key: 'strip_szurkefarkas_rig', cat: 'Szétszerelés', result: 'canvas_roll', count: 2, extra: { rusty_bolts: 1 }, name: 'Szürkefarkas Taktikai Mellény Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { szurkefarkas_rig: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_leather_apron', cat: 'Szétszerelés', result: 'tanned_leather', extra: { rusty_bolts: 1 }, name: 'Bőr Munkakötény Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { leather_apron: 1 }, tools: [['hunting_knife', 'forged_knife', 'knife', 'multitool', 'tin_snips']] },
    { key: 'strip_security_vest', cat: 'Szétszerelés', result: 'kevlar_fabric', extra: { rag: 2 }, name: 'Biztonsági Őr Mellény Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { security_vest: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_police_tac_vest', cat: 'Szétszerelés', result: 'kevlar_fabric', count: 2, extra: { ceramic_plates: 1, canvas_roll: 1 }, name: 'Rendőrségi Taktikai Mellény Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { police_tac_vest: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_alu_plate_vest', cat: 'Szétszerelés', result: 'aluminium_sheet', count: 3, extra: { canvas_roll: 1 }, name: 'Könnyű Alumínium Lemezmellény Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { alu_plate_vest: 1 }, tools: [['screwdriver', 'multitool', 'socket_wrench', 'claw_hammer']] },
    { key: 'strip_fanny_pack', cat: 'Szétszerelés', result: 'rag', extra: { cotton_cord: 1 }, name: 'Övtáska Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { fanny_pack: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_school_backpack', cat: 'Szétszerelés', result: 'canvas_roll', extra: { rag: 1 }, name: 'Iskolai Hátizsák Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { school_backpack: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_daypack', cat: 'Szétszerelés', result: 'canvas_roll', count: 2, extra: { cotton_cord: 1 }, name: 'Túrahátizsák Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { daypack: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_tactical_backpack', cat: 'Szétszerelés', result: 'canvas_roll', count: 2, extra: { hemp_rope: 1 }, name: 'Katonai Assault Zsák Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { tactical_backpack: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_attack_backpack', cat: 'Szétszerelés', result: 'canvas_roll', count: 3, extra: { hemp_rope: 1, rusty_bolts: 1 }, name: 'Eberpack / Raid Zsák Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { attack_backpack: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_market_tote', cat: 'Szétszerelés', result: 'canvas_roll', name: 'Vászon Bevásárlótáska Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { market_tote: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_field_satchel', cat: 'Szétszerelés', result: 'canvas_roll', extra: { cotton_cord: 1 }, name: 'Vászon Válltáska Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { field_satchel: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_medical_bag', cat: 'Szétszerelés', result: 'canvas_roll', extra: { rag: 2 }, name: 'Orvosi Válltáska Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { medical_bag: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_leather_backpack', cat: 'Szétszerelés', result: 'tanned_leather', count: 2, extra: { cotton_cord: 1 }, name: 'Bőr Túrahátizsák Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { leather_backpack: 1 }, tools: [['hunting_knife', 'forged_knife', 'knife', 'multitool', 'tin_snips']] },
    { key: 'strip_expedition_backpack', cat: 'Szétszerelés', result: 'canvas_roll', count: 2, extra: { metal_scrap: 2 }, name: 'Expedíciós Keretes Hátizsák Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { expedition_backpack: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_cooler_bag', cat: 'Szétszerelés', result: 'rag', name: 'Hűtőtáska Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { cooler_bag: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_nyulcipo_gymbag', cat: 'Szétszerelés', result: 'rag', extra: { cotton_cord: 1 }, name: 'Nyúlcipő Tornazsák Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { nyulcipo_gymbag: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_kodar_courier', cat: 'Szétszerelés', result: 'canvas_roll', extra: { cotton_cord: 1 }, name: 'Kodar Futártáska Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { kodar_courier: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_nordvarg_70l', cat: 'Szétszerelés', result: 'canvas_roll', count: 2, extra: { hemp_rope: 1 }, name: 'Nordvarg 70L Túrazsák Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { nordvarg_70l: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_rhino_3day', cat: 'Szétszerelés', result: 'canvas_roll', count: 3, extra: { hemp_rope: 1 }, name: 'Rhino 3 Napos Hadizsák Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { rhino_3day: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_hunter_backpack', cat: 'Szétszerelés', result: 'canvas_roll', count: 2, extra: { tanned_leather: 1 }, name: 'Vadász Hátizsák Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { hunter_backpack: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_military_rucksack', cat: 'Szétszerelés', result: 'canvas_roll', count: 3, extra: { metal_scrap: 2, hemp_rope: 1 }, name: 'Katonai Málhazsák Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { military_rucksack: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_work_gloves', cat: 'Szétszerelés', result: 'rag', name: 'Munkakesztyű Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { work_gloves: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_fingerless_gloves', cat: 'Szétszerelés', result: 'leather', name: 'Ujjatlan Bőrkesztyű Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { fingerless_gloves: 1 }, tools: [['hunting_knife', 'forged_knife', 'knife', 'multitool', 'tin_snips']] },
    { key: 'strip_winter_gloves', cat: 'Szétszerelés', result: 'rag', count: 2, name: 'Nordvarg Bélelt Kesztyű Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { winter_gloves: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_tactical_gloves', cat: 'Szétszerelés', result: 'rag', extra: { leather: 1 }, name: 'Rhino Taktikai Kesztyű Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { tactical_gloves: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_garden_gloves', cat: 'Szétszerelés', result: 'rag', name: 'Kertészkesztyű Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { garden_gloves: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'strip_moto_gloves', cat: 'Szétszerelés', result: 'leather', extra: { rusty_bolts: 2 }, name: 'Motoros Bőrkesztyű Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { moto_gloves: 1 }, tools: [['hunting_knife', 'forged_knife', 'knife', 'multitool', 'tin_snips']] },
    { key: 'strip_kevlar_gloves', cat: 'Szétszerelés', result: 'kevlar_fabric', name: 'Kevlár Vágásálló Kesztyű Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { kevlar_gloves: 1 }, tools: [['multitool', 'sewing_kit', 'tin_snips']] },
    { key: 'cut_steel_cable', cat: 'Szétszerelés', result: 'wire', count: 2, name: 'Sodronykötél Bontása', desc: 'A fonatból dróttekercsek', req: { steel_cable: 1 }, tools: ['bolt_cutters'] },
    { key: 'cut_cans', cat: 'Szétszerelés', result: 'metal_scrap', name: 'Konzervdobozok Vágása', desc: 'Három üres dobozból fémlemez', req: { empty_can: 3 }, tools: ['tin_snips'] },
    { key: 'smash_bulb', cat: 'Szétszerelés', result: 'glass_shards', name: 'Villanykörte Törése', desc: 'Két égett körte üvege', req: { broken_bulb: 2 } },
    { key: 'smash_lens', cat: 'Szétszerelés', result: 'glass_shards', name: 'Lencse Törése', desc: 'Csiszolt üvegszilánk', req: { scope_lens: 1 } },
    { key: 'drain_gasoline', cat: 'Szétszerelés', result: 'lamp_oil', count: 2, name: 'Benzin Lefejtése', desc: 'A kannából két palack lámpába való üzemanyag', req: { gasoline_can: 1 } },

    // --- OLVASZTÓBAN / MŰHELYBEN (egy későbbi frissítésben, az épület ablakában) ---
    // --- v0.1.48: olvasztó és műhely – fémmunka ---
    { key: 'smelt_wire_bundle', result: 'copper_wire', count: 3, name: 'Rézkábel Olvasztása', desc: 'Gabalyodott kábelből tiszta rézdrót', req: { scrap_wire_bundle: 2 }, station: 'smelter' },
    { key: 'cast_rebar', result: 'rebar', name: 'Betonacél Öntése', desc: 'Két fémtömbből egy hosszú rúd', req: { pure_metal_bar: 2 }, station: 'smelter' },
    { key: 'roll_iron_sheet', result: 'iron_sheet', count: 2, name: 'Lemez Hengerlése', desc: 'Fémtömbből vékony vaslemez', req: { pure_metal_bar: 1 }, tools: ['claw_hammer'], station: 'workshop' },
    { key: 'forge_nails', result: 'nails', count: 20, name: 'Szögek Kovácsolása', desc: 'Egy fémtömbből egy marék szög', req: { pure_metal_bar: 1 }, tools: ['claw_hammer'], station: 'workshop' },
    { key: 'forge_heavy_nails', result: 'heavy_nails', count: 10, name: 'Edzett Szögek', desc: 'Fémtömbből, edzve', req: { pure_metal_bar: 1, machine_oil: 1 }, tools: ['claw_hammer'], station: 'workshop' },
    { key: 'wind_spring', result: 'coil_spring', count: 2, name: 'Rugó Tekercselése', desc: 'Drótból, edzve', req: { wire: 2, machine_oil: 1 }, tools: [['pliers', 'multitool']], station: 'workshop' },
    { key: 'braid_cable', result: 'steel_cable', name: 'Sodronykötél Fonása', desc: 'Három drót összefonva', req: { wire: 3 }, tools: [['pliers', 'multitool']], station: 'workshop' },
    { key: 'build_generator', result: 'generator_part', name: 'Áramfejlesztő Összeszerelése', desc: 'Tekercs rézdrótból, lemezházban', req: { copper_wire: 6, iron_sheet: 2, pipe: 2, coil_spring: 1, rusty_bolts: 4 }, tools: [['socket_wrench', 'screwdriver'], ['pliers', 'multitool']], station: 'workshop' },
    // olvasztó: tömbök
    { key: 'smelt_copper', result: 'copper_ingot', name: 'Réz Öntése', desc: 'Rézdrótból réztömb', req: { copper_wire: 4 }, station: 'smelter' },
    { key: 'smelt_copper_bundle', result: 'copper_ingot', name: 'Kábelréz Öntése', desc: 'Gabalyodott kábelből réztömb', req: { scrap_wire_bundle: 2 }, station: 'smelter' },
    { key: 'smelt_lead', result: 'lead_ingot', name: 'Ólom Öntése', desc: 'Ólomcsövekből ólomtömb', req: { lead_pipes_scrap: 2 }, station: 'smelter' },
    { key: 'smelt_alu', result: 'aluminium_ingot', name: 'Alumínium Öntése', desc: 'Hat konzervdobozból egy tömb', req: { empty_can: 6 }, station: 'smelter' },
    { key: 'smelt_steel', result: 'steel_ingot', name: 'Acél Edzése', desc: 'Két fémtömb, olajban edzve', req: { pure_metal_bar: 2, machine_oil: 1 }, station: 'smelter' },
    { key: 'smelt_brass', result: 'brass_ingot', name: 'Sárgaréz Öntése', desc: 'Üres hüvelyek rézzel', req: { empty_casing: 6, copper_ingot: 1 }, station: 'smelter' },
    { key: 'cast_iron_pot', name: 'Öntöttvas Bogrács', desc: 'Három fémtömbből öntve', req: { pure_metal_bar: 3 }, station: 'smelter' },
    // műhely: a tömbökből
    { key: 'cast_shot', result: 'lead_shot', count: 20, name: 'Sörétöntés', desc: 'Egy ólomtömbből 20 golyó', req: { lead_ingot: 1 }, station: 'workshop' },
    { key: 'wind_copper_coil', result: 'copper_coil', count: 2, name: 'Rézspirál Tekercselése', desc: 'Réztömbből húzott, tekercselt drót', req: { copper_ingot: 1 }, tools: [['pliers', 'multitool']], station: 'workshop' },
    { key: 'roll_alu', result: 'aluminium_sheet', count: 2, name: 'Alulemez Kalapálása', desc: 'Egy tömbből két lemez', req: { aluminium_ingot: 1 }, tools: ['claw_hammer'], station: 'workshop' },
    { key: 'forged_knife', cat: 'Fegyverek', name: 'Kovácsolt Kés', desc: 'Acélpenge bőrrel tekert nyéllel', req: { steel_ingot: 1, tanned_leather: 1, whetstone: 1 }, tools: ['claw_hammer'], station: 'workshop' },
    { key: 'forged_axe', cat: 'Fegyverek', name: 'Kovácsolt Fejsze', desc: 'Acélfej gerendából faragott nyélen', req: { steel_ingot: 2, timber_beam: 1 }, tools: ['claw_hammer'], station: 'workshop' },
    { key: 'forged_spear', cat: 'Fegyverek', name: 'Kovácsolt Lándzsa', desc: 'Acélhegy kötéllel a nyélre kötve', req: { steel_ingot: 1, stick: 2, hemp_rope: 1 }, tools: ['claw_hammer'], station: 'workshop' },
    { key: 'brass_knuckles', cat: 'Fegyverek', name: 'Sárgaréz Boxer', desc: 'Sárgarézből kalapálva', req: { brass_ingot: 1 }, tools: ['claw_hammer'], station: 'workshop' },
    { key: 'forged_helmet', cat: 'Ruha és táska', name: 'Kovácsolt Acélsisak', desc: 'Acéllemezek, szegecsek, bőrbélés', req: { steel_ingot: 2, tanned_leather: 1, rusty_bolts: 6 }, tools: ['claw_hammer'], station: 'workshop' },
    { key: 'alu_plate_vest', cat: 'Ruha és táska', name: 'Könnyű Alumínium Lemezmellény', desc: 'Alulemezek vászonra szegecselve', req: { aluminium_sheet: 4, canvas_roll: 1, rusty_bolts: 6 }, tools: [['hand_riveter', 'sewing_kit']], station: 'workshop' },
    { key: 'repair_kit', cat: 'Eszközök és fény', name: 'Szerelőkészlet', desc: 'Acélszerszámok, szalag, ragasztó egy dobozban', req: { steel_ingot: 1, duct_tape: 2, rag: 2, glue: 1, rusty_bolts: 4 }, tools: [['pliers', 'multitool']], station: 'workshop' },
    { key: 'field_radio', cat: 'Eszközök és fény', name: 'Tábori Rádió', desc: 'Rádióalkatrészekből, rézspirállal, lemezházban. Ezzel rádiózhatsz', req: { radio_parts: 2, copper_coil: 1, battery: 1, iron_sheet: 1 }, tools: [['screwdriver', 'multitool'], ['pliers', 'multitool']], station: 'workshop' },
    { key: 'build_generator_coil', result: 'generator_part', name: 'Áramfejlesztő (rézspirállal)', desc: 'Kész rézspirálokból gyorsabb', req: { copper_coil: 2, iron_sheet: 2, pipe: 2, coil_spring: 1, rusty_bolts: 4 }, tools: [['socket_wrench', 'screwdriver'], ['pliers', 'multitool']], station: 'workshop' },
    { key: 'pure_metal_bar', name: 'Tiszta Fémtömb', desc: 'Fémhulladék beolvasztása', req: { metal_scrap: 5 }, station: 'smelter' },
    { key: 'smelt_nails', result: 'pure_metal_bar', name: 'Szögek Beolvasztása', desc: 'Edzett acélszögekből fémtömb', req: { heavy_nails: 5 }, station: 'smelter' },
    { key: 'smelt_iron_ore', result: 'iron_sheet', name: 'Vasérc Olvasztása', desc: 'Nyers vasércből vaslemez', req: { raw_iron_ore: 2 }, station: 'smelter' },
    // v0.1.235: bányászat – érc + kőszén az olvasztóban
    { key: 'smelt_steel_coal', result: 'steel_ingot', name: 'Acél Olvasztása Szénnel', desc: 'Vasérc kőszénnel: acéltömb', req: { raw_iron_ore: 3, coal: 2 }, station: 'smelter' },
    { key: 'smelt_copper_ingot', result: 'copper_ingot', name: 'Réztömb Olvasztása', desc: 'Rézérc kőszénnel: réztömb', req: { raw_copper_ore: 2, coal: 1 }, station: 'smelter' },
    { key: 'smelt_lead_ingot', result: 'lead_ingot', name: 'Ólomtömb Olvasztása', desc: 'Ólomérc kőszénnel: ólomtömb (lőszerhez)', req: { lead_ore: 2, coal: 1 }, station: 'smelter' },
    { key: 'smelt_quartz', result: 'glass_shards', count: 4, name: 'Kvarc Olvasztása', desc: 'Kvarcból üveg', req: { quartz: 1, coal: 1 }, station: 'smelter' },
    { key: 'rusty_pickaxe', cat: 'Fegyverek', name: 'Rozsdás Csákány', desc: 'Fémhulladékból kalapált csákányfej nyélen (bányászathoz, 30. szinttől)', req: { metal_scrap: 3, stick: 1, duct_tape: 1 }, tools: [['claw_hammer', 'sledgehammer', 'demo_hammer']] },
    { key: 'forged_pickaxe', cat: 'Fegyverek', name: 'Kovácsolt Csákány', desc: 'Edzett acélhegy gerendából faragott nyélen', req: { steel_ingot: 2, timber_beam: 1 }, tools: ['claw_hammer'], station: 'workshop' },
    { key: 'smelt_copper_ore', result: 'copper_wire', count: 2, name: 'Rézérc Olvasztása', desc: 'Nyers rézércből rézdrót', req: { raw_copper_ore: 1 }, station: 'smelter' },
    { key: 'smelt_glass', result: 'empty_jar', name: 'Üvegolvasztás', desc: 'Üvegszilánkokból befőttesüveg', req: { glass_shards: 3 }, station: 'smelter' },
    { key: 'forge_sheet', result: 'steel_plate', name: 'Lemez Kovácsolása', desc: 'Két vaslemez összekovácsolva', req: { iron_sheet: 2 }, tools: ['claw_hammer'], station: 'workshop' },
    { key: 'plated_vest', result: 'hunting_vest', name: 'Lemezelt Vadászmellény', desc: 'Acéllemezzel bélelt vászonmellény', req: { steel_plate: 1, canvas_roll: 1, hemp_rope: 1 }, tools: [['hand_riveter', 'sewing_kit']], station: 'workshop' },
    { key: 'cast_ceramic', result: 'ceramic_plates', count: 2, name: 'Kerámialap Öntése', desc: 'Cementből öntött páncéllapok', req: { concrete_mix: 1, dirty_water: 1 }, station: 'workshop' },
    { key: 'steel_plate', name: 'Vastag Acéllemez', desc: 'Fémtömbökből kovácsolt lemez', req: { pure_metal_bar: 2 }, tools: ['claw_hammer'], station: 'workshop' },
    { key: 'pipe_pistol', name: 'Házi Készítésű Csőfegyver', desc: 'Egyszerű egylövetű pisztoly', req: { pipe: 1, coil_spring: 1, duct_tape: 2, rusty_bolts: 2 }, tools: [['pliers', 'multitool'], 'claw_hammer'], station: 'workshop' },
    { key: 'kevlar_vest', name: 'Kevlár Mellény', desc: 'Kerámialapokkal megerősített mellény', req: { ceramic_plates: 4, canvas_roll: 2, duct_tape: 2 }, tools: ['sewing_kit'], station: 'workshop' },
    { key: 'gunpowder', count: 2, name: 'Lőpor', desc: 'Vegyszerekből kevert lőpor (2 adag)', req: { chemical_solvent: 1, old_newspaper: 2 }, station: 'workshop' },
    { key: 'trench_lighter', cat: 'Eszközök és fény', name: 'Lövészárok-öngyújtó', desc: 'Két hüvelyből, kanóccal: a régi katonák öngyújtója', req: { empty_casing: 2, rag: 1, lamp_oil: 1, metal_scrap: 1 }, tools: [['pliers', 'multitool']], station: 'workshop' }, // v0.1.176
    { key: 'trench_lighter_refill', cat: 'Eszközök és fény', result: 'trench_lighter', name: 'Öngyújtó Feltöltése', desc: 'Új kanóc és lámpaolaj: újra teljes', req: { trench_lighter: 1, lamp_oil: 1, rag: 1 } },
    { key: 'casing_lure', cat: 'Vadászat', name: 'Hüvelyvillantó', desc: 'Kalapált hüvelyekből csillogó műcsali', req: { empty_casing: 3, wire: 1 }, tools: [['pliers', 'multitool']] },
    { key: 'gps_device_diy', result: 'gps_device', cat: 'Eszközök és fény', name: 'Sufni GPS', desc: 'Zsebiránytű, rádióroncs és lemerült akksik, ragasztószalaggal összetekerve. Nem szép, de mutatja az utat.', req: { pocket_compass: 1, radio_parts: 1, old_battery: 2, scrap_wire_bundle: 1, duct_tape: 2 }, tools: [['screwdriver', 'multitool']], station: 'bench' }, // v0.1.179
    { key: 'gps_device', cat: 'Eszközök és fény', name: 'GPS Készülék', desc: 'Kézi GPS: koordináták és nyomkövető-kódok', req: { gps_tracker: 1, radio_parts: 2, battery: 2, glass_shards: 1, copper_wire: 2 }, tools: [['screwdriver', 'multitool']], station: 'workshop' }, // v0.1.179
    { key: 'gps_tracker', cat: 'Eszközök és fény', name: 'Nyomkövető', desc: 'Rádióalkatrészből és elemből összerakott jeladó', req: { radio_parts: 2, battery: 1, copper_wire: 1, duct_tape: 1 }, tools: [['screwdriver', 'multitool']], station: 'workshop' }, // v0.1.177
    { key: 'black_powder', cat: 'Lőszer', result: 'gunpowder', count: 3, name: 'Fekete Lőpor', desc: 'A régi, házi módszer: faszén, salétromos műtrágya és gyufafej-kén összetörve (3 adag)', req: { charcoal: 2, fertilizer: 1, matchbox: 1 }, station: 'workshop' }, // v0.1.176
    { key: 'tan_leather', result: 'tanned_leather', name: 'Bőrcserzés', desc: 'Nyers bőr kikészítése', req: { leather: 2, alcohol: 1 }, station: 'workshop' },
    { key: 'moonshine', name: 'Pálinkafőzés', desc: 'Krumpliból főzött szesz', req: { potato: 4, dirty_water: 1, empty_jar: 1 }, station: 'workshop' }
];

// --- KONYHA (v0.1.92) ---
// Bográcsos étel (servings): bogrács + állvány + tűzrakás. Az adagok száma: 1 + a nálad lévő tányérok / tálak,
// merőkanállal legfeljebb servings, nélküle legfeljebb 2. A "bp: cook:<kulcs>" receptet egy szakácskönyv-lapból tanulod meg.
(function () {
    const POT = 'cast_iron_pot', BOG = ['cast_iron_pot', 'tripod'];
    const C = (key, name, desc, req, opt) => craftingRecipes.push(Object.assign({ key, cat: 'Konyha', name, desc, req, fire: true }, opt || {}));
    // alapreceptek (mindenki ismeri)
    C('lebbencs_soup', 'Lebbencsleves', 'Tészta, krumpli, paprika, víz', { soup_pasta: 1, potato: 2, ground_paprika: 1 }, { water: 1, count: 2, tools: [POT] });
    C('bab_gulyas', 'Babgulyás', 'Bab kolbásszal, hagymával (2 adag)', { dry_beans: 2, sausages: 1, onion: 1, ground_paprika: 1 }, { water: 1, count: 2, tools: [POT] });
    C('lencsefozelek', 'Lencsefőzelék', 'Lencse hagymával, zsíros rántással (2 adag)', { dry_lentils: 2, onion: 1, flour: 1, lard: 1 }, { water: 1, count: 2, tools: [POT] });
    C('kordon_babgulyas', 'Kordon-babgulyás', 'Zóna-recept: babgulyás konzervből (2 adag)', { dry_beans: 2, canned_food: 1, onion: 1 }, { water: 1, count: 2, tools: [POT] });
    C('lecso', 'Lecsó', 'Paprika, paradicsom, hagyma, tojás zsíron (2 adag)', { bell_pepper: 2, tomato: 2, onion: 1, eggs: 1, lard: 1 }, { count: 2, tools: [POT] });
    C('paprikas_krumpli', 'Paprikás Krumpli', 'Krumpli kolbásszal, paprikával (2 adag)', { potato: 3, onion: 1, ground_paprika: 1, sausages: 1 }, { water: 1, count: 2, tools: [POT] });
    C('gombapaprikas', 'Gombapaprikás', 'Erdei gomba tejföllel (2 adag)', { forest_mushrooms: 3, onion: 1, sour_cream: 1, ground_paprika: 1 }, { count: 2, tools: [POT] });
    C('pogacsa_bake', 'Tepertős Pogácsa', 'Liszt, zsír, só, élesztő, tepsiben sütve (6 db)', { flour: 1, lard: 1, salt: 1, yeast: 1 }, { result: 'pogacsa', count: 6, tools: ['baking_tray'] });
    C('palacsinta', 'Palacsinta', 'Liszt, tojás, tej, cukor (4 db)', { flour: 1, eggs: 2, fresh_milk: 1, sugar: 1 }, { count: 4, tools: [POT] });
    C('szilvalekvar', 'Szilvalekvár', 'Szilva cukorral befőttesüvegbe főzve', { plums: 4, sugar: 1, empty_jar: 1 }, { count: 1, tools: [POT] });
    // szakácskönyv-lapos receptek
    C('bogracs_gulyas', 'Bográcsgulyás', 'Bográcsban, tűz fölött. Adagonként egy tányér kell', { raw_beef: 2, potato: 2, onion: 1, carrot: 1, ground_paprika: 1, campfire_kit: 1 }, { water: 1, servings: 4, tools: BOG, bp: 'cook:bogracs_gulyas' });
    C('mutans_gulyas', 'Mutánsgulyás', 'Zóna-recept bográcsban: mutánshúsból, ha nincs más', { raw_mutant_meat: 3, potato: 2, onion: 1, ground_paprika: 1, campfire_kit: 1 }, { water: 1, servings: 4, tools: BOG, bp: 'cook:mutans_gulyas' });
    C('halaszle', 'Halászlé', 'Bográcsban, sok paprikával. Adagonként egy tányér kell', { fish_carp: 1, fish_crucian: 1, onion: 1, ground_paprika: 1, campfire_kit: 1 }, { water: 1, servings: 4, tools: BOG, bp: 'cook:halaszle' });
    C('vadporkolt', 'Vadpörkölt', 'Vadhúsból bográcsban. Adagonként egy tányér kell', { raw_game_meat: 3, onion: 1, ground_paprika: 1, lard: 1, campfire_kit: 1 }, { servings: 4, tools: BOG, bp: 'cook:vadporkolt' });
    C('rakott_krumpli', 'Rakott Krumpli', 'Tepsiben: krumpli, tojás, kolbász, tejföl (3 adag)', { potato: 3, eggs: 2, sausages: 1, sour_cream: 1 }, { count: 3, tools: ['baking_tray'], bp: 'cook:rakott_krumpli' });
    C('toltott_kaposzta', 'Töltött Káposzta', 'Darált hús rizzsel káposztalevélben (3 adag)', { cabbage: 1, raw_pork: 2, rice: 1, onion: 1, sour_cream: 1 }, { water: 1, count: 3, tools: [POT, 'meat_grinder'], bp: 'cook:toltott_kaposzta' });
    C('langos', 'Lángos', 'Kelt tészta zsírban sütve, fokhagymával, tejföllel (2 db)', { flour: 1, yeast: 1, lard: 1, sour_cream: 1, garlic: 1 }, { count: 2, tools: [POT], bp: 'cook:langos' });
    C('almas_retes', 'Almás Rétes', 'Tepsiben sütve (4 szelet)', { flour: 1, apple: 2, sugar: 1, butter: 1 }, { count: 4, tools: ['baking_tray'], bp: 'cook:almas_retes' });
    C('fustolt_kolbasz', 'Füstölt Kolbász', 'Darált disznóhús fűszerekkel, füstölve (3 db)', { raw_pork: 2, salt: 1, ground_paprika: 1, garlic: 1 }, { count: 3, tools: ['smoker_box', 'meat_grinder'], bp: 'cook:fustolt_kolbasz' });
    // v0.1.120: csirkés ételek
    C('paprikas_csirke', 'Paprikás Csirke', 'Csirke hagymával, pirospaprikával, tejföllel (3 adag)', { raw_chicken: 3, onion: 1, ground_paprika: 1, lard: 1, sour_cream: 1 }, { water: 1, count: 3, tools: [POT] });
    C('csirkeporkolt', 'Csirkepörkölt', 'Csirke hagymán, paprikán, tejföl nélkül (2 adag)', { raw_chicken: 2, onion: 1, ground_paprika: 1, lard: 1 }, { water: 1, count: 2, tools: [POT] });
    C('tyukhusleves', 'Tyúkhúsleves', 'Csirke répával, krumplival, sóval: a betegnek is jót tesz (3 adag)', { raw_chicken: 2, carrot: 2, potato: 1, salt: 1 }, { water: 2, count: 3, tools: [POT] });
    C('rantott_csirke', 'Rántott Csirke', 'Lisztbe, tojásba forgatva, zsírban kisütve', { raw_chicken: 1, flour: 1, eggs: 1, lard: 1 }, { tools: [['empty_can', POT]] });
    craftingRecipes.push({ key: 'grill_chicken', result: 'grilled_chicken', cat: 'Vadászat', name: 'Rácson Sült Csirke', desc: 'Rácson, tűz fölött', req: { raw_chicken: 1 }, fire: true, tools: ['grill_grate'] });
    craftingRecipes.push({ key: 'smoke_chicken', result: 'smoked_chicken', count: 2, cat: 'Vadászat', name: 'Füstölt Csirke', desc: 'Sóval, füstölőládában: nem romlik meg (2 adag)', req: { raw_chicken: 2, salt: 1 }, fire: true, tools: ['smoker_box'] });
    // kellékek
    craftingRecipes.push({ key: 'campfire_kit', cat: 'Konyha', name: 'Tűzrakás', desc: 'Kövekből és ágakból, a bográcsos főzéshez', req: { stone: 3, stick: 4 } });
    craftingRecipes.push({ key: 'tripod', cat: 'Konyha', name: 'Bográcsállvány', desc: 'Három betonvas és egy lánc', req: { rebar: 3, iron_chain: 1 }, tools: ['claw_hammer'] });
    craftingRecipes.push({ key: 'wooden_board', cat: 'Konyha', name: 'Fatál', desc: 'Deszkából faragva', req: { wall_planks: 1 }, tools: [['hunting_knife', 'knife', 'forged_knife']] });
})();
// --- FÜVEK ÉS SZEREK (v0.1.93) ---
// dry: szárítás (szárítóhálóval bárhol, a menedék szárítóján jobb aránnyal); brew: tea, főzet, füstölő
(function () {
    const F = (r) => craftingRecipes.push(Object.assign({ cat: 'Füvek és szerek' }, r));
    const CUP = [['tin_mug', 'cast_iron_pot', 'empty_can']];
    F({ key: 'dry_chamomile', result: 'dried_chamomile', name: 'Kamilla szárítása', desc: 'Szárítóhálón: 3 friss csokorból 1 szárított', req: { chamomile: 3 }, tools: ['drying_net'], dry: true });
    F({ key: 'dry_silent', result: 'dried_silent_grass', name: 'Csendfű szárítása', desc: 'Szárítóhálón: 3 friss csokorból 1 szárított', req: { silent_grass: 3 }, tools: ['drying_net'], dry: true });
    F({ key: 'rack_chamomile', result: 'dried_chamomile', name: 'Kamilla a szárítón', desc: 'A menedék szárítóján: 2 friss csokorból 1 szárított', req: { chamomile: 2 }, station: 'dryer', dry: true });
    F({ key: 'rack_silent', result: 'dried_silent_grass', name: 'Csendfű a szárítón', desc: 'A menedék szárítóján: 2 friss csokorból 1 szárított', req: { silent_grass: 2 }, station: 'dryer', dry: true });
    F({ key: 'chamomile_tea', name: 'Kamillatea', desc: 'Szárított kamillából, forró vízzel', req: { dried_chamomile: 1 }, water: 1, fire: true, tools: CUP, brew: true });
    F({ key: 'chamomile_tea_fresh', result: 'chamomile_tea', name: 'Kamillatea friss virágból', desc: 'Frissen szedett kamillából (több kell)', req: { chamomile: 3 }, water: 1, fire: true, tools: CUP, brew: true });
    F({ key: 'nettle_brew', count: 2, name: 'Csalánfőzet', desc: 'Csalán mentával, bográcsban főzve (2 adag)', req: { nettle: 3, mint: 1 }, water: 1, fire: true, tools: ['cast_iron_pot'], brew: true });
    F({ key: 'mint_tea', name: 'Mentatea', desc: 'Friss mentából, forró vízzel', req: { mint: 2 }, water: 1, fire: true, tools: CUP, brew: true }); // v0.1.254: eddig csak találni lehetett
    F({ key: 'silent_tea', name: 'Csendfű-tea', desc: 'Szárított csendfűből, mentával', req: { dried_silent_grass: 1, mint: 1 }, water: 1, fire: true, tools: CUP, brew: true });
    F({ key: 'silent_incense', count: 2, name: 'Csendfű-füstölő', desc: 'Szárított csendfű és kamilla zsinórral összekötve (2 db)', req: { dried_silent_grass: 1, dried_chamomile: 1, cotton_cord: 1 }, brew: true });
    F({ key: 'drying_net', name: 'Szárítóháló', desc: 'Zsinórból és ágakból', req: { cotton_cord: 3, stick: 2 } });
})();

// --- KERT ÉS ÚJ SZEREK (v0.1.94) ---
(function () {
    const F = (r) => craftingRecipes.push(Object.assign({ cat: 'Füvek és szerek' }, r));
    F({ key: 'dry_rust', result: 'dried_rust_moss', name: 'Rozsdamoha szárítása', desc: 'Szárítóhálón: 3 friss csomóból 1 szárított', req: { rust_moss: 3 }, tools: ['drying_net'], dry: true });
    F({ key: 'dry_wave', result: 'dried_wave_mushroom', name: 'Hullámgomba szárítása', desc: 'Szárítóhálón: 3 friss gombából 1 szárított', req: { wave_mushroom: 3 }, tools: ['drying_net'], dry: true });
    F({ key: 'rack_rust', result: 'dried_rust_moss', name: 'Rozsdamoha a szárítón', desc: 'A menedék szárítóján: 2 friss csomóból 1 szárított', req: { rust_moss: 2 }, station: 'dryer', dry: true });
    F({ key: 'rack_wave', result: 'dried_wave_mushroom', name: 'Hullámgomba a szárítón', desc: 'A menedék szárítóján: 2 friss gombából 1 szárított', req: { wave_mushroom: 2 }, station: 'dryer', dry: true });
    F({ key: 'rust_powder', count: 2, name: 'Rozsdapor', desc: 'Szárított rozsdamoha mozsárban porrá törve (2 adag)', req: { dried_rust_moss: 2 }, tools: ['mortar_pestle'], brew: true });
    F({ key: 'poppy_syrup', name: 'Vérpipacs-szirup', desc: 'Vérpipacs cukorral besűrítve, fiolába', req: { blood_poppy: 3, sugar: 1, glass_vial: 1 }, water: 1, fire: true, tools: ['cast_iron_pot'], brew: true });
    F({ key: 'bone_tonic', count: 2, name: 'Csonttonik', desc: 'Csontlé keserűgyökérrel (2 adag)', req: { bones: 2, bitter_root: 1 }, water: 1, fire: true, tools: ['cast_iron_pot'], brew: true });
    F({ key: 'mortar_pestle', name: 'Mozsár és Törő', desc: 'Kőből kifaragva', req: { stone: 3 }, tools: ['claw_hammer'] });
    F({ key: 'compost_scraps', result: 'compost', count: 2, name: 'Komposztálás (ételmaradék)', desc: 'A menedék komposztálójában: romlott ételből trágya', req: { spoiled_food: 3 }, station: 'compost' });
    F({ key: 'compost_sawdust', result: 'compost', name: 'Komposztálás (fűrészpor)', desc: 'A menedék komposztálójában: fűrészpor és ételmaradék', req: { sawdust: 3, spoiled_food: 1 }, station: 'compost' });
    F({ key: 'compost_bones', result: 'compost', name: 'Komposztálás (csont)', desc: 'A menedék komposztálójában: csontlisztből trágya', req: { bones: 3 }, station: 'compost' });
    craftingRecipes.push({ key: 'glass_vial', count: 3, name: 'Üvegfiola', desc: 'Üvegcserépből olvasztva (3 db)', req: { glass_shards: 2 }, station: 'smelter' });
    craftingRecipes.push({ key: 'watering_can', name: 'Locsolókanna', desc: 'Vaslemezből, csővel', req: { iron_sheet: 1, pipe: 1 }, station: 'workshop', tools: ['claw_hammer'] });
})();

// --- LABOR ÉS FÜGGŐSÉG (v0.1.96): lepárló (distiller) és laborasztal (lab) – a menedékben vagy a térképen ---
(function () {
    const F = (r) => craftingRecipes.push(Object.assign({ cat: 'Füvek és szerek', brew: true }, r));
    F({ key: 'wave_extract', name: 'Hullámkivonat', desc: 'Szárított hullámgomba vodkában lepárolva, fiolába', req: { dried_wave_mushroom: 3, vodka: 1, glass_vial: 1 }, station: 'distiller' });
    F({ key: 'wave_extract_alc', result: 'wave_extract', count: 2, name: 'Hullámkivonat tiszta szesszel', desc: 'Tiszta alkohollal erősebb a főzet (2 adag)', req: { dried_wave_mushroom: 4, alcohol: 1, glass_vial: 2 }, station: 'distiller' });
    F({ key: 'wave_extract_moon', result: 'wave_extract', name: 'Hullámkivonat pálinkával', desc: 'Szárított hullámgomba házi pálinkában lepárolva', req: { dried_wave_mushroom: 3, moonshine: 1, glass_vial: 1 }, station: 'distiller' });
    F({ key: 'bitter_elixir', count: 2, name: 'Keserű Elixír', desc: 'Keserűgyökér, kamilla és menta lepárolva (2 adag)', req: { bitter_root: 2, dried_chamomile: 1, mint: 1, glass_vial: 2 }, water: 1, station: 'distiller' });
    F({ key: 'fog_drop', count: 2, name: 'Ködcsepp', desc: 'Ködvirágból szűrt szemcsepp (2 adag)', req: { mist_flower: 1, glass_vial: 2 }, water: 1, station: 'lab' });
    F({ key: 'iron_will', count: 2, name: 'Vasakarat Tabletta', desc: 'Rozsdapor és vérpipacs-szirup tablettává préselve (2 db)', req: { rust_powder: 1, poppy_syrup: 1 }, station: 'lab', bp: 'iron_will' });
    F({ key: 'k7_injection', name: 'K-7 Stimulánsinjekció', desc: 'Hullámkivonat és ködvirág, fecskendőbe', req: { wave_extract: 1, mist_flower: 1, syringe: 1 }, station: 'lab', bp: 'k7_injection' });
    F({ key: 'lily_balm', count: 2, name: 'Liliombalzsam', desc: 'Hullámliliom mentával, fiolába (2 adag)', req: { wave_lily: 1, mint: 1, glass_vial: 2 }, water: 1, station: 'lab' });
})();

// --- FEGYVERKÉSZÍTÉS (v0.1.100): öntés az olvasztóban, megmunkálás és összeszerelés a műhelyben, szétszedés ---
(function () {
    const C = 'Fegyverkészítés';
    const D = (typeof window !== 'undefined' && window.itemDatabase) || (typeof require === 'function' ? require('./items') : null);
    const G = (typeof window !== 'undefined' && window.SurvivalGunsmith) || (typeof require === 'function' ? require('./gunsmith') : null);
    const R = (r) => craftingRecipes.push(Object.assign({ cat: C, station: 'workshop' }, r));
    const FILE = 'file_set', DRILL = 'hand_drill', GRIP = ['pliers', 'multitool'], SCREW = ['screwdriver', 'multitool', 'socket_wrench'];
    // öntőforma és öntés
    R({ key: 'sand_mold', name: 'Homok Öntőforma', desc: 'Zúzott kő deszkakeretbe döngölve (6 öntésre jó)', req: { stone: 3, wall_planks: 1 }, tools: ['claw_hammer'] });
    R({ key: 'cast_steel', result: 'raw_casting', name: 'Acél Öntése', desc: 'Egy acéltömb megolvasztva, formába öntve', req: { steel_ingot: 1 }, tools: ['sand_mold'], station: 'smelter' });
    R({ key: 'cast_alu', result: 'raw_casting', name: 'Alumínium Öntése', desc: 'Két alumíniumtömbből gyengébb, de jó öntvény', req: { aluminium_ingot: 2 }, tools: ['sand_mold'], station: 'smelter' });
    R({ key: 'file_set', name: 'Reszelőkészlet', desc: 'Edzett acélból reszelők, rongyba csavarva', req: { steel_ingot: 1, rag: 1 }, tools: ['claw_hammer'], station: 'smelter' });
    // alkatrészek megmunkálása
    R({ key: 'gun_barrel_short', name: 'Rövid Fegyvercső', desc: 'Öntvényből kifúrva, simára reszelve', req: { raw_casting: 1 }, tools: [FILE, DRILL] });
    R({ key: 'gun_barrel_long', name: 'Hosszú Fegyvercső', desc: 'Két öntvény összehegesztve, kifúrva', req: { raw_casting: 2 }, tools: [FILE, DRILL] });
    R({ key: 'gun_barrel_shotgun', name: 'Sörétes Cső', desc: 'Vastag falú, széles furatú cső', req: { raw_casting: 2 }, tools: [DRILL] });
    R({ key: 'gun_bolt', name: 'Zártest', desc: 'Öntvényből reszelve, rugóval', req: { raw_casting: 1, coil_spring: 1 }, tools: [FILE] });
    R({ key: 'gun_receiver', name: 'Tokszerkezet', desc: 'A fegyver váza, csavarokkal', req: { raw_casting: 2, rusty_bolts: 2 }, tools: [FILE, DRILL] });
    R({ key: 'gun_trigger', name: 'Elsütőszerkezet', desc: 'Ravasz, kakas és rugó', req: { raw_casting: 1, coil_spring: 1, rusty_bolts: 1 }, tools: [FILE] });
    R({ key: 'gun_spring', count: 2, name: 'Fegyverrugó', desc: 'Sodronykötél szálaiból tekerve (2 db)', req: { steel_cable: 1 }, tools: [GRIP] });
    R({ key: 'gun_mag', name: 'Fegyvertár', desc: 'Hajlított vaslemez, rugóval', req: { iron_sheet: 1, gun_spring: 1 }, tools: [GRIP, FILE] });
    R({ key: 'gun_stock', name: 'Tus és Markolat', desc: 'Gerendából faragva', req: { timber_beam: 1 }, tools: ['bow_saw', FILE] });
    R({ key: 'gun_cylinder', name: 'Forgódob', desc: 'Hat furat egy öntvényben', req: { raw_casting: 2 }, tools: [FILE, DRILL] });
    // kiegészítők (tervrajz nélkül)
    R({ key: 'weapon_light', name: 'Fegyverlámpa', desc: 'Elemlámpa a csőre szerelve', req: { flashlight: 1, duct_tape: 1, rusty_bolts: 1 }, tools: [SCREW] });
    R({ key: 'foregrip', name: 'Függőleges Előmarkolat', desc: 'Faragott fogantyú bilinccsel', req: { stick: 2, duct_tape: 1, rusty_bolts: 1 }, tools: [FILE] });
    R({ key: 'bipod', name: 'Villaláb', desc: 'Két rugós csőláb', req: { pipe: 2, coil_spring: 1, rusty_bolts: 2 }, tools: [GRIP] });
    // Fegyveroptika és Szerelékek tervrajz
    R({ key: 'red_dot', bp: 'gun:optics', name: 'Vöröspont-irányzék', desc: 'Lencse, LED és elem alumíniumházban', req: { scope_lens: 1, battery: 1, radio_parts: 1, aluminium_ingot: 1 }, tools: [SCREW, FILE] });
    R({ key: 'laser_sight', bp: 'gun:optics', name: 'Lézeres Célzó', desc: 'Rádióalkatrészből, lencsével', req: { radio_parts: 1, aa_batteries: 1, scope_lens: 1, duct_tape: 1 }, tools: [SCREW] });
    R({ key: 'compensator', bp: 'gun:optics', name: 'Kompenzátor', desc: 'Oldalfuratos csővég', req: { raw_casting: 1 }, tools: [FILE, DRILL] });
    R({ key: 'shotgun_choke', bp: 'gun:optics', name: 'Sörétszűkítő', desc: 'Szűkülő csővég sörétes fegyverre', req: { raw_casting: 1 }, tools: [DRILL] });
    R({ key: 'speed_loader', bp: 'gun:optics', name: 'Gyorstöltő', desc: 'Revolverhez és sörétes fegyverhez', req: { iron_sheet: 1, gun_spring: 1 }, tools: [GRIP] });
    // Precíziós Megmunkálás tervrajz
    R({ key: 'gun_barrel_precise', bp: 'gun:precision', name: 'Precíziós Cső', desc: 'Tiszta fémből, olajban csiszolva', req: { gun_barrel_long: 1, pure_metal_bar: 1, machine_oil: 1 }, tools: [FILE, DRILL] });
    R({ key: 'gun_trigger_match', bp: 'gun:precision', name: 'Versenyelsütő', desc: 'Finomra hangolt ravasz', req: { gun_trigger: 1, pure_metal_bar: 1, gun_spring: 1 }, tools: [FILE] });
    R({ key: 'gun_spring_hard', bp: 'gun:precision', name: 'Edzett Rugó', desc: 'Két rugó olajban edzve', req: { gun_spring: 2, machine_oil: 1 }, station: 'smelter' });
    R({ key: 'gun_stock_light', bp: 'gun:precision', name: 'Könnyített Tus', desc: 'Alumíniumvázas, kifúrt tus', req: { gun_stock: 1, aluminium_ingot: 1 }, tools: [FILE, DRILL] });
    R({ key: 'drum_mag', bp: 'gun:precision', name: 'Dobtár', desc: 'Nagy, nehéz tár géppisztolyhoz és gépkarabélyhoz', req: { gun_mag: 1, iron_sheet: 2, gun_spring: 2 }, tools: [GRIP, FILE] });
    // Modern Fegyvertechnika tervrajz
    R({ key: 'gun_barrel_polygonal', bp: 'gun:modern', name: 'Poligonális Cső', desc: 'Sokszögű huzagolás edzett acélból', req: { gun_barrel_short: 1, steel_ingot: 2, machine_oil: 1 }, tools: [FILE, DRILL] });
    R({ key: 'gun_bcg_nitride', bp: 'gun:modern', name: 'Nitridált Zárcsoport', desc: 'Zártest edzett, kopásálló bevonattal', req: { gun_bolt: 1, pure_metal_bar: 1, machine_oil: 2 }, station: 'smelter' });
    R({ key: 'gun_buffer', bp: 'gun:modern', name: 'Hátrasiklás-csillapító', desc: 'Rugók és bőrbetét alumíniumcsőben', req: { gun_spring: 2, aluminium_ingot: 1, leather: 1 }, tools: [FILE] });
    R({ key: 'gun_receiver_polymer', bp: 'gun:modern', name: 'Polimer Tokszerkezet', desc: 'Megolvasztott műanyag, ragasztva', req: { plastic_bottle: 8, glue: 2, gun_spring: 1 }, station: 'smelter' });
    // összeszerelés
    const A = (weapon, bp, req, desc) => R(Object.assign({ key: 'gs_' + weapon, result: weapon, name: (D && D[weapon] && D[weapon].name) || weapon, desc, req, tools: [FILE, SCREW], gunBuild: true }, bp ? { bp } : {}));
    A('rozsda_pistol', null, { gun_barrel_shotgun: 1, gun_trigger: 1, gun_stock: 1 }, 'Sörétes cső, elsütő, markolat');
    A('fecske_22', 'gun:fecske_22', { gun_barrel_long: 1, gun_bolt: 1, gun_stock: 1 }, 'Kispuska saját alkatrészekből');
    A('tisza_single', 'gun:tisza_single', { gun_barrel_shotgun: 1, gun_bolt: 1, gun_trigger: 1, gun_stock: 1 }, 'Egylövetű sörétes puska');
    A('heja_sawed', 'gun:heja_sawed', { gun_barrel_shotgun: 2, gun_receiver: 1, gun_trigger: 1, gun_stock: 1 }, 'Kétcsövű, rövid sörétes');
    A('csakany45', 'gun:csakany45', { gun_barrel_short: 1, gun_cylinder: 1, gun_receiver: 1, gun_trigger: 1, gun_stock: 1 }, 'Nehéz revolver');
    A('szocske_smg', 'gun:szocske_smg', { gun_barrel_short: 1, gun_bolt: 1, gun_receiver: 1, gun_mag: 1, gun_trigger: 1, gun_spring: 1 }, 'Gyors tüzelésű géppisztoly');
    A('nagant_carbine', 'gun:nagant_carbine', { gun_barrel_long: 1, gun_bolt: 1, gun_receiver: 1, gun_trigger: 1, gun_stock: 1 }, 'Ismétlő karabély');
    A('amd65', 'gun:amd65', { gun_barrel_long: 1, gun_bolt: 1, gun_receiver: 1, gun_mag: 2, gun_trigger: 1, gun_spring: 2, gun_stock: 1, pure_metal_bar: 2 }, 'Gépkarabély, minden alkatrész kell hozzá');
    A('ak47', 'gun:ak47', { gun_barrel_long: 1, gun_bolt: 1, gun_receiver: 1, gun_mag: 2, gun_trigger: 1, gun_spring: 2, gun_stock: 1, pure_metal_bar: 2 }, 'Gépkarabély, minden alkatrész kell hozzá');
    // v0.1.233: a fegyverkiegészítők szétszedése (játékosötlet): az alapanyagaik egy része visszajön
    [['silencer', 'pipe', 1, { metal_scrap: 1 }], ['suppressor_factory', 'pipe', 1, { metal_scrap: 2 }], ['rifle_scope', 'scope_lens', 1, { rusty_bolts: 1 }],
     ['acog_scope', 'scope_lens', 2, { rusty_bolts: 1 }], ['red_dot', 'scope_lens', 1, { radio_parts: 1 }], ['holo_sight', 'scope_lens', 1, { radio_parts: 1 }],
     ['laser_sight', 'radio_parts', 1, { glass_shards: 1 }], ['weapon_light', 'flashlight', 1, {}], ['ext_mag', 'coil_spring', 1, { metal_scrap: 1 }],
     ['drum_mag', 'gun_spring', 1, { iron_sheet: 1 }], ['compensator', 'metal_scrap', 2, {}], ['shotgun_choke', 'metal_scrap', 2, {}],
     ['speed_loader', 'metal_scrap', 2, {}], ['foregrip', 'stick', 1, { rusty_bolts: 1 }], ['angled_grip', 'metal_scrap', 1, { rusty_bolts: 1 }], ['bipod', 'pipe', 1, { coil_spring: 1 }]
    ].forEach(([k, res, n, extra]) => { if (D && !D[k]) return; craftingRecipes.push({ key: 'att_strip_' + k, cat: 'Szétszerelés', result: res, count: n, extra, name: ((D && D[k]) ? D[k].name : k) + ' Szétszedése', desc: 'Szétbontva hasznos anyagokra', req: { [k]: 1 }, tools: [SCREW] }); });
    // szétszedés: a talált lőfegyverből kopott alkatrészek
    if (D && G) Object.keys(D).forEach(k => {
        const parts = G.stripParts(k, D[k]);
        if (!parts) return;
        const extra = {}; parts.slice(1).forEach(x => { extra[x] = (extra[x] || 0) + 1; });
        craftingRecipes.push({ key: 'gs_strip_' + k, cat: 'Szétszerelés', result: parts[0], extra, name: D[k].name + ' Szétszedése', desc: 'Alkatrészekre bontva', req: { [k]: 1 }, tools: [SCREW], gunStrip: true });
    });
})();

// a szakácskönyv-lapból tanulható receptek (a sorrend nem számít)
const COOK_BOOK = craftingRecipes.filter(r => r.bp && r.bp.startsWith('cook:')).map(r => r.bp);

// Böngésző támogatás (ha még nem létezett, rátesszük a window-ra)
// --- RENDRAKÁS (v0.1.120): minden recept a helyén, a Konyhán és a Fegyverkészítésen belül alcsoportokkal ---
// cat: csoport, sub: alcsoport a csoporton belül (a craft ablakban kis fejléc)
(function () {
    const G = {}, SUBS = [];
    const put = (cat, sub, keys) => { if (sub && !SUBS.includes(sub)) SUBS.push(sub); keys.split(/\s+/).filter(Boolean).forEach(k => { G[k] = { cat, sub }; }); };
    put('Ivóvíz', null, 'filter_water boil_water distill_water');
    put('Konyha', 'Tűzön sütve', 'roast_pork roast_chicken roast_mutant roast_game roast_beef_plain rantott_csirke fried_eggs fish_and_chips chili_pot grill_fish grill_carp grill_pike grill_catfish');
    put('Konyha', 'Rácson és füstölve', 'grill_steak grill_pork grill_game grill_chicken smoke_game smoke_beef smoke_pork smoke_chicken fustolt_kolbasz');
    put('Konyha', 'Fazékban', 'paprikas_csirke csirkeporkolt tyukhusleves roast_beef lebbencs_soup bab_gulyas kordon_babgulyas lencsefozelek lecso paprikas_krumpli gombapaprikas');
    put('Konyha', 'Bográcsban', 'bogracs_gulyas mutans_gulyas halaszle vadporkolt');
    put('Konyha', 'Tészták és sütemények', 'pogacsa_bake palacsinta langos almas_retes rakott_krumpli toltott_kaposzta');
    put('Konyha', 'Tartósítás', 'cured_meat szilvalekvar');
    put('Konyha', 'Konyhai eszközök', 'campfire_kit tripod wooden_board grill_grate smoker_box');
    put('Vadászat', 'Csapdák és horgászat', 'rabbit_snare fish_trap fishing_rod hook_wire hook_bone line_cord');
    put('Vadászat', 'Bőrök', 'tan_rabbit tan_fox tan_deer tan_boar tan_hound tan_leather');
    put('Lőszer', null, 'bone_arrows gunpowder cast_shot');
    put('Fegyverek', null, 'pipe_pistol');
    put('Fegyverkészítés', 'Öntés és szerszámok', 'sand_mold cast_steel cast_alu file_set');
    put('Fegyverkészítés', 'Alkatrészek', 'gun_barrel_short gun_barrel_long gun_barrel_shotgun gun_bolt gun_receiver gun_trigger gun_spring gun_mag gun_stock gun_cylinder');
    put('Fegyverkészítés', 'Kiegészítők', 'silencer rifle_scope ext_mag weapon_light foregrip bipod red_dot laser_sight compensator shotgun_choke speed_loader drum_mag');
    put('Fegyverkészítés', 'Fejlesztések', 'gun_barrel_precise gun_trigger_match gun_stock_light gun_barrel_polygonal gun_buffer gun_spring_hard gun_bcg_nitride gun_receiver_polymer');
    put('Füvek és szerek', 'Szárítás', 'dry_chamomile dry_silent dry_rust dry_wave rack_chamomile rack_silent rack_rust rack_wave');
    put('Füvek és szerek', 'Teák és főzetek', 'chamomile_tea chamomile_tea_fresh mint_tea nettle_brew silent_tea poppy_syrup bone_tonic');
    put('Füvek és szerek', 'Kivonatok és szerek', 'silent_incense rust_powder wave_extract wave_extract_alc wave_extract_moon bitter_elixir fog_drop iron_will k7_injection lily_balm');
    put('Füvek és szerek', 'Komposzt és eszközök', 'compost_scraps compost_bones drying_net mortar_pestle');
    put('Ruha és táska', null, 'plated_vest kevlar_vest');
    put('Menedék', null, 'build_generator build_generator_coil watering_can');
    put('Alapanyag', null, 'moonshine cast_ceramic');
    put('Fémmegmunkálás', null, 'roll_iron_sheet forge_nails forge_heavy_nails wind_spring braid_cable wind_copper_coil roll_alu forge_sheet steel_plate');
    // pontosabb nevek, ahol a név mást ígért, mint ami készül
    const NAME = { rebar_club: ['Csőbunkó Betonacélból', 'Betonacélból, ragasztószalaggal'], tan_rabbit: ['Bőr Nyúlprémből', 'Két nyúlprémből egy kikezeletlen bőr'], cast_alu: ['Öntvény Alumíniumból', 'Alumíniumból is önthető fegyveralkatrész'],
        roast_game: ['Sült Vadhús', 'Nyers vadhús tűzön (Sült Hús lesz belőle)'], roast_beef_plain: ['Sült Marhahús', 'Nyers marhahús tűzön (Sült Hús lesz belőle)'] };
    craftingRecipes.forEach(r => {
        if (r.cat === 'Szétszerelés') return;
        const g = G[r.key];
        if (g) { r.cat = g.cat; if (g.sub) { r.sub = g.sub; r.subOrder = SUBS.indexOf(g.sub); } else delete r.sub; }
        else if (/^gs_/.test(r.key) && r.cat === 'Fegyverkészítés') { r.sub = 'Összeszerelés'; r.subOrder = 99; }
        else if (!r.cat && r.station === 'smelter') r.cat = 'Olvasztás';
        if (NAME[r.key]) { r.name = NAME[r.key][0]; r.desc = NAME[r.key][1]; }
    });
    // v0.1.178: a nagyobb munkák a menedék műhelyébe kerültek (bútor, fafeldolgozás, menedék-alkatrész, táska, kesztyű, sapka);
    // Egyszerű munkapadon (vagy Barkácsasztalnál, városi műhelyben) készülnek; a Barkács fülön is látszanak, jelölve
    const TO_WORKSHOP = ('log_split log_beam oak_planks plane_planks charcoal renew_axe renew_forged_axe renew_sledgehammer '
        + 'wood_shelf wood_cabinet hand_cart wheelbarrow storage_sofa bookshelf sideboard pantry_shelf dresser nightstand pegboard metal_rack jar_shelf storage_barrels tarp_shelter '
        + 'safehouse_kit saw_planks saw_beam palisade_stake storm_shutter plank_door corrugated_wall_panel supply_crate storage_crate '
        + 'fanny_pack field_satchel market_tote work_gloves fingerless_gloves knit_mittens knit_wool_hat fur_hunter_hat hunter_shooting_mitts winter_gloves beanie').split(' ');
    craftingRecipes.forEach(r => { if (TO_WORKSHOP.includes(r.key) && !r.station) { r.station = 'bench'; } });
    CRAFT_CATEGORIES.splice(0, CRAFT_CATEGORIES.length, 'Elsősegély', 'Ivóvíz', 'Konyha', 'Füvek és szerek', 'Vadászat', 'Fegyverek', 'Fegyverkészítés', 'Lőszer', 'Harci eszközök',
        'Eszközök és fény', 'Ruha és táska', 'Menedék', 'Alapanyag', 'Fémmegmunkálás', 'Olvasztás', 'Karácsony', 'Szilveszter', 'Szétszerelés');
})();

if (typeof window !== 'undefined') {
    if (!window.craftingRecipes) {
        window.craftingRecipes = craftingRecipes;
        window.CRAFT_CATEGORIES = CRAFT_CATEGORIES;
        window.RecipeTools = { TOOLBOX_REPLACES, FIRE_STARTERS, WATER_SOURCES, toolOptions, COOK_BOOK };
    }
}

// v0.1.247: lőszeres dobozok kibontása (a doboz darabszáma az items.js-ben, itt ugyanaz)
[['ammo_22lr', 50, '.22 LR'], ['ammo_762nag', 14, '7.62x38R'], ['ammo_38spl', 25, '.38 Special'], ['ammo_918', 25, '9x18'], ['ammo_9mm', 25, '9x19'],
 ['ammo_45acp', 25, '.45 ACP'], ['ammo_76225', 25, '7.62x25'], ['ammo_939', 20, '9x39'], ['ammo_762', 20, '7.62x39'], ['ammo_545', 20, '5.45x39'],
 ['ammo_556', 20, '5.56x45'], ['ammo_sniper', 20, '7.62x54R'], ['ammo_792', 15, '7.92x57'], ['ammo_7933', 15, '7.92x33'], ['ammo_127', 10, '12.7x108'],
 ['ammo_145', 5, '14.5x114'], ['ammo_buckshot', 10, '12-es sörét']].forEach(([ak, n, label]) => {
    craftingRecipes.push({ key: 'unbox_' + ak, cat: 'Szétszerelés', result: ak, count: n, name: `Lőszeres doboz kibontása (${label})`, desc: `${n} töltény a dobozból`, req: { ['box_' + ak]: 1 } });
});

// v0.2: A KACATOK ÚJ HASZNA – a sokat talált, eddig szinte haszontalan holmi (vodka, pálinka, zacskós leves, zabkása, gyertya, újság)
craftingRecipes.push(
    // v0.2: drón és kiegészítői
    { key: 'drone', station: 'workshop', cat: 'Eszköz', result: 'drone', name: 'Felderítő drón', desc: 'Joystickkal repülő felderítő drón', req: { radio_parts: 3, copper_wire: 2, plastic_bottle: 4, duct_tape: 2, scope_lens: 1 }, tools: ['screwdriver'] },
    { key: 'drone_battery', station: 'workshop', cat: 'Eszköz', result: 'drone_battery', name: 'Drón-akkumulátor', desc: '5 perc, 300 m', req: { aa_batteries: 4, copper_wire: 1, duct_tape: 1 }, tools: ['screwdriver'] },
    { key: 'drone_battery_big', station: 'workshop', cat: 'Eszköz', result: 'drone_battery_big', name: 'Barkácsolt nagy akkumulátor', desc: '8 perc, 500 m', req: { old_battery: 2, copper_coil: 1, electrical_switch: 1, duct_tape: 1, aa_batteries: 2 }, tools: ['screwdriver'] },
    { key: 'drone_cam_hd', station: 'workshop', cat: 'Eszköz', result: 'drone_cam_hd', name: 'Drón: éles kamera', desc: 'Pontos tárgyakat mutat', req: { scope_lens: 2, radio_parts: 1, copper_wire: 1 }, tools: ['screwdriver'] },
    { key: 'drone_nv', station: 'workshop', cat: 'Eszköz', result: 'drone_nv', name: 'Drón: éjjellátó', desc: 'Éjjel is felderít', req: { scope_lens: 1, radio_parts: 2, battery: 2, copper_coil: 1 }, tools: ['screwdriver'] },
    { key: 'drone_rotor', station: 'workshop', cat: 'Eszköz', result: 'drone_rotor', name: 'Drón: csendes rotor', desc: 'Nem veszik észre', req: { plastic_bottle: 6, duct_tape: 2, copper_coil: 1 }, tools: ['screwdriver'] },
    { key: 'drone_gps', station: 'workshop', cat: 'Eszköz', result: 'drone_gps', name: 'Drón: GPS-jelölő', desc: 'Megjelöli az átvizsgált épületeket', req: { radio_parts: 2, copper_wire: 2, electrical_switch: 1, aa_batteries: 2 }, tools: ['screwdriver'] },
    { key: 'tavern_table', station: 'workshop', cat: 'Menedék', result: 'tavern_table', name: 'Kocsmaasztal', desc: 'Vastag tölgyfa asztal Hordós Vendel kocsmájába', req: { wall_planks: 3, timber_beam: 2, nails: 10 }, tools: ['claw_hammer'] },
    { key: 'purify_vodka', cat: 'Alapanyag', result: 'alcohol', name: 'Vodka Lepárlása', desc: 'Két üveg vodkából tiszta alkohol (fertőtlenítéshez, kötszerhez, fáklyához)', req: { vodka: 2 }, fire: true },
    { key: 'vodka_bandage', cat: 'Elsősegély', result: 'bandage', count: 2, name: 'Vodkás Kötés', desc: 'Rongycsíkok vodkával fertőtlenítve. Csíp, de segít', req: { rag: 3, vodka: 1 } },
    { key: 'moonshine_bandage', cat: 'Elsősegély', result: 'bandage', count: 2, name: 'Pálinkás Kötés', desc: 'Rongycsíkok pálinkával fertőtlenítve', req: { rag: 3, moonshine: 1 } },
    { key: 'vodka_molotov', cat: 'Harci eszközök', result: 'molotov', name: 'Vodkás Molotov', desc: 'Az üveg már megvan, csak egy rongykanóc kell bele', req: { vodka: 1, rag: 1 } },
    { key: 'moonshine_molotov', cat: 'Harci eszközök', result: 'molotov', name: 'Pálinkás Molotov', desc: 'Kár érte, de jól ég', req: { moonshine: 1, rag: 1 } },
    { key: 'candle_torch', cat: 'Eszközök és fény', result: 'torch', name: 'Gyertyás Fáklya', desc: 'Olvasztott gyertyaviasszal átitatott rongy egy boton', req: { candle: 2, stick: 1, rag: 1 }, fire: true },
    { key: 'paper_kindling', cat: 'Konyha', result: 'campfire_kit', name: 'Újságos Tűzrakás', desc: 'Kövek, pár ág és összegyűrt újságpapír gyújtósnak', req: { stone: 3, stick: 2, old_newspaper: 2 }, sub: 'Konyhai eszközök', subOrder: 6 },
    { key: 'soup_lebbencs', cat: 'Konyha', result: 'lebbencs_soup', name: 'Zacskós Lebbencs', desc: 'Két zacskós levesből, krumplival és pirospaprikával feljavítva. Igazi lebbencs lesz belőle', req: { soup_packets: 2, potato: 1, ground_paprika: 1 }, water: 1, fire: true, tools: [['cast_iron_pot', 'tin_mug', 'empty_can']] },
    { key: 'soup_gulyas', cat: 'Konyha', result: 'kordon_babgulyas', name: 'Zacskós Babgulyás', desc: 'Zacskós leves, egy konzerv és hagyma. A Kordon-babgulyás szegény rokona, de ugyanúgy erőt ad', req: { soup_packets: 2, canned_food: 1, onion: 1 }, water: 1, fire: true, tools: [['cast_iron_pot', 'empty_can']] },
    { key: 'oat_porridge', cat: 'Konyha', result: 'oat_porridge', name: 'Főtt Zabkása', desc: 'Instant zabkása forró vízzel és cukorral. Laktató, és frissebb tőle a láb', req: { instant_oatmeal: 2, sugar: 1 }, water: 1, fire: true, tools: [['cast_iron_pot', 'tin_mug', 'empty_can']] },
    { key: 'milk_porridge', cat: 'Konyha', result: 'oat_porridge', count: 2, name: 'Tejbezabkása', desc: 'Zabkása friss tejjel főzve: két adag', req: { instant_oatmeal: 2, fresh_milk: 1 }, fire: true, tools: [['cast_iron_pot', 'empty_can']] }
);

// Szerver (Node.js) támogatás
if (typeof module !== 'undefined' && module.exports) {
    module.exports = craftingRecipes;
    module.exports.RecipeTools = { TOOLBOX_REPLACES, FIRE_STARTERS, WATER_SOURCES, toolOptions, COOK_BOOK };
}
