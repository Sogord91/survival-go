// items.js
// =====================================================================================
// TÁRGYSÉMA – minden tárgy ugyanezeket a mezőket használhatja (a szerver és a kliens is ezt a fájlt tölti be)
//   name        megjelenő név
//   type        food | drink | medicine        -> fogyasztható ("Használ"), ha van effects
//               weapon | helmet | torso | armor | legs | shoes | backpack -> felvehető ("Felvesz"), a type = a slot neve
//               material | tool | mod | ammo | valuable | collectible | artifact -> nem használható közvetlenül
//   icon        emoji, vagy kép útvonala (pl. '/images/items/canned_beans.webp')
//   desc        rövid leírás
//   weight      súly (kg / db)
//   stackable   true: egy slotban bármennyi lehet belőle; false: minden darab külön slot
//   tier        1-5 (ritkaság / erősség)
//   effects     fogyasztás hatása: { hunger, thirst, hp, fatigue } (pl. { thirst: 20, fatigue: -30 })
//   def, hpBonus, bonusSlots, maxWeightBonus, fatigueRate   felszerelés bónuszai (stats.js számolja)
//   recover     lőszernél: lövés után mi kapható vissza { key, chance } (alapból üres hüvely 60%-kal; false: semmi)
//   dmg, reqAmmo, slot                                      fegyver adatai; slot: weapon (elsődleges) | secondary (pisztoly) | melee (közelharci)
//   durability  szerszám tartóssága (ennyi használat után eltörik)
//   light       fényforrás (éjszaka teljes látótávolság): { fuel: tárgykulcs | null }; a durability = égési idő percben.
//               Éjszaka fogy. Ha lemerül: a fuel-ből (elem, lámpaolaj) automatikusan újratölt; fuel nélkül (fáklya) elég.
//   img         ikon az ikoncsomagból: /images/items/<img>.webp (ha még nincs feltöltve, az emoji látszik)
//   loot        hol található és milyen gyakran: { <loot-csoport>: súly } (a csoportokat a buildings.js sorolja épületekhez)
//               súly: 10 gyakori, 5 közepes, 2 ritka, 1 alatt nagyon ritka
//   lootCount   [min, max] darab egy találatkor (alapból 1)
// =====================================================================================

const ITEM_DB_RAW = {
    // --- ÉTEL ---
    'canned_food': { name: 'Babkonzerv', type: 'food', icon: '🥫', img: 'SURV-0164_canned_beans', desc: '+40 Étel', effects: { hunger: 40 }, weight: 0.4, stackable: true, loot: { grocery: 10, smallgoods: 6, household: 4, military: 3, kitchen: 3 } },
    'tuna_can': { name: 'Tonhalkonzerv', type: 'food', icon: '🐟', img: 'drawn_tuna_can', desc: '+45 Étel', effects: { hunger: 45 }, weight: 0.4, stackable: true, loot: { grocery: 8, smallgoods: 4, household: 2 } },
    'mre_ration': { name: 'Katonai MRE Adag', type: 'food', icon: '📦', img: 'SURV-0183_cured_meat_rations', desc: '+80 Étel, +25 Energia', effects: { hunger: 80, fatigue: -25 }, weight: 0.8, stackable: true, loot: { military: 8, police: 2 } },
    'energy_bar': { name: 'Energiaszelet', type: 'food', icon: '🍫', img: 'SURV-0185_survival_granola_bars', desc: '+25 Étel, +20 Energia', effects: { hunger: 25, fatigue: -20 }, weight: 0.1, stackable: true, loot: { smallgoods: 8, grocery: 5, sport: 6, office: 2 } },
    'canned_bacon': { name: 'Zónás Disznósajt Konzerv', type: 'food', icon: '🥩', img: 'SURV-0172_salted_pork_belly', desc: '+60 Étel, zsíros katonai falat', effects: { hunger: 60 }, weight: 0.5, stackable: true, loot: { grocery: 4, military: 3, household: 2 } },
    'mutant_steak': { name: 'Sült Mutáns Hús', type: 'food', icon: '🍖', img: 'SURV-0119_pan_seared_steak', desc: '+55 Étel', effects: { hunger: 55 }, weight: 0.6, stackable: true, loot: { kitchen: 3 } },
    'dry_galette': { name: 'Katonai Keksz', type: 'food', icon: '🍘', img: 'SURV-0200_graham_crackers', desc: '+20 Étel, száraz de tartós', effects: { hunger: 20 }, weight: 0.2, stackable: true, loot: { military: 6, grocery: 3 } },
    'canned_peaches': { name: 'Barackbefőtt Konzerv', type: 'food', icon: '🍑', img: 'SURV-0173_canned_peaches', desc: '+30 Étel, +10 Víz', effects: { hunger: 30, thirst: 10 }, weight: 0.5, stackable: true, loot: { grocery: 6, household: 2 } },
    'canned_beans_rice': { name: 'Babos Rizs Konzerv', type: 'food', icon: '🥫', img: 'SURV-0178_canned_beans_and_rice', desc: '+50 Étel', effects: { hunger: 50 }, weight: 0.5, stackable: true, loot: { grocery: 5, military: 2 } },
    'pemmican': { name: 'Pemmikán', type: 'food', icon: '🥓', img: 'SURV-0179_pemmican', desc: '+55 Étel', effects: { hunger: 55 }, weight: 0.3, stackable: true, loot: { military: 2, household: 0.5 } },
    'trail_mix': { name: 'Diós Müzlikeverék', type: 'food', icon: '🥜', img: 'SURV-0180_trail_mix_with_nuts', desc: '+25 Étel, +5 Energia', effects: { hunger: 25, fatigue: -5 }, weight: 0.2, stackable: true, loot: { smallgoods: 5, sport: 4 } },
    'salmon_jerky': { name: 'Szárított Lazac', type: 'food', icon: '🐟', img: 'SURV-0182_smoked_salmon_jerky', desc: '+35 Étel', effects: { hunger: 35 }, weight: 0.2, stackable: true, loot: { grocery: 3, smallgoods: 3 } },
    'soup_packets': { name: 'Zacskós Leves', type: 'food', icon: '🍜', img: 'SURV-0181_dehydrated_soup_packets', desc: '+30 Étel', effects: { hunger: 30 }, weight: 0.1, stackable: true, loot: { grocery: 6, household: 3, office: 2 } },
    'instant_oatmeal': { name: 'Instant Zabkása', type: 'food', icon: '🥣', img: 'SURV-0184_instant_oatmeal_with_dried_fruits', desc: '+30 Étel', effects: { hunger: 30 }, weight: 0.2, stackable: true, loot: { grocery: 5, household: 3 } },
    'bread_loaf': { name: 'Teljes Kiőrlésű Kenyér', type: 'food', icon: '🍞', img: 'SURV-0159_whole_wheat_bread', desc: '+35 Étel', effects: { hunger: 35 }, weight: 0.5, stackable: true, loot: { grocery: 7, kitchen: 4 } },
    'tortilla': { name: 'Tortilla Lap', type: 'food', icon: '🫓', img: 'SURV-0158_tortilla', desc: '+20 Étel', effects: { hunger: 20 }, weight: 0.1, stackable: true, loot: { grocery: 4, kitchen: 3 } },
    'ham_slices': { name: 'Sonkaszeletek', type: 'food', icon: '🥩', img: 'SURV-0169_cured_ham_slices', desc: '+30 Étel', effects: { hunger: 30 }, weight: 0.3, stackable: true, loot: { grocery: 4, kitchen: 3 } },
    'dried_fruit': { name: 'Aszalt Gyümölcs', type: 'food', icon: '🍇', img: 'SURV-0177_dried_fruit_mix', desc: '+20 Étel', effects: { hunger: 20 }, weight: 0.2, stackable: true, loot: { grocery: 4, smallgoods: 3 } },
    'potato': { name: 'Krumpli', type: 'food', icon: '🥔', img: 'SURV-0024_potato', desc: '+15 Étel', effects: { hunger: 15 }, weight: 0.3, stackable: true, loot: { grocery: 6, farm: 6, household: 2 } },
    'tomato': { name: 'Paradicsom', type: 'food', icon: '🍅', img: 'SURV-0028_tomato', desc: '+10 Étel, +5 Víz', effects: { hunger: 10, thirst: 5 }, weight: 0.2, stackable: true, loot: { grocery: 5, farm: 5 } },
    'carrot': { name: 'Sárgarépa', type: 'food', icon: '🥕', img: 'SURV-0017_carrot', desc: '+10 Étel', effects: { hunger: 10 }, weight: 0.15, stackable: true, loot: { grocery: 5, farm: 5 } },
    'cookies': { name: 'Mogyoróvajas Keksz', type: 'food', icon: '🍪', img: 'SURV-0197_peanut_butter_cookies', desc: '+15 Étel, +5 Energia', effects: { hunger: 15, fatigue: -5 }, weight: 0.15, stackable: true, loot: { smallgoods: 6, grocery: 4, office: 2 } },
    'muffin': { name: 'Csokis Muffin', type: 'food', icon: '🧁', img: 'SURV-0198_chocolate_chip_muffins', desc: '+20 Étel', effects: { hunger: 20 }, weight: 0.15, stackable: true, loot: { kitchen: 5, smallgoods: 3 } },
    'chili_pot': { name: 'Csilis Bab (adag)', type: 'food', icon: '🍲', img: 'SURV-0195_campfire_chili', desc: '+60 Étel', effects: { hunger: 60 }, weight: 0.6, stackable: true, loot: { kitchen: 4 } },
    'fish_and_chips': { name: 'Hal és Sült Krumpli', type: 'food', icon: '🍟', img: 'SURV-0137_fish_and_chips_box', desc: '+60 Étel', effects: { hunger: 60 }, weight: 0.4, stackable: true, loot: { kitchen: 5 } },
    'sausages': { name: 'Grillkolbász', type: 'food', icon: '🌭', img: 'SURV-0120_barbecue_sausages', desc: '+35 Étel', effects: { hunger: 35 }, weight: 0.3, stackable: true, loot: { kitchen: 4, grocery: 2 } },

    // --- ITAL ---
    'water_bottle': { name: 'Vizespalack', type: 'drink', icon: '💧', img: 'SURV-0248_spring_water_bottle', desc: '+50 Víz', effects: { thirst: 50 }, weight: 1.5, stackable: true, loot: { drinks: 10, grocery: 6, smallgoods: 6, sport: 6, household: 3, utility: 6, office: 2 } },
    'kvass': { name: 'Hűtött Kvasz', type: 'drink', icon: '🍺', img: 'SURV-0207_ceramic_stopper_bottle', desc: '+40 Víz, kicsit fáraszt (-2 Energia)', effects: { thirst: 40, fatigue: 2 }, weight: 0.5, stackable: true, loot: { drinks: 6 } },
    'vodka': { name: 'Zóna Vodka', type: 'drink', icon: '🥃', img: 'SURV-0208_glass_swing_top_bottle', desc: '+30 Víz, de elálmosít (-10 Energia)', effects: { thirst: 30, fatigue: 10 }, weight: 0.5, stackable: true, loot: { drinks: 4, household: 2 } },
    'energy_drink': { name: 'Monster Energiaital', type: 'drink', icon: '⚡', img: 'drawn_energy_drink', desc: '+20 Víz, +30 Energia', effects: { thirst: 20, fatigue: -30 }, weight: 0.3, stackable: true, loot: { drinks: 6, smallgoods: 6, sport: 4 } },
    'coffee': { name: 'Fekete Kávé', type: 'drink', icon: '☕', img: 'SURV-0278_roasted_chicory_coffee', desc: '+40 Energia', effects: { fatigue: -40 }, weight: 0.2, stackable: true, loot: { kitchen: 6, office: 5, grocery: 3 } },
    'moonshine': { name: 'Házi Főzésű Szesz (Pálinka)', type: 'drink', icon: '🧪', img: 'SURV-0216_corked_clay_bottle', desc: '+35 Víz, de nagyon elálmosít (-15 Energia)', effects: { thirst: 35, fatigue: 15 }, weight: 0.5, stackable: true, loot: { household: 2, farm: 3, drinks: 1 } },
    'dirty_water': { name: 'Szennyezett Csapvíz', type: 'drink', icon: '🚰', img: 'SURV-0242_murky_water_bottle', desc: '+25 Víz', effects: { thirst: 25 }, weight: 1, stackable: true, loot: { household: 4, utility: 4, industrial: 2 } },
    'mineral_water': { name: 'Ásványvíz', type: 'drink', icon: '💧', img: 'SURV-0244_mineral_water_flask', desc: '+45 Víz', effects: { thirst: 45 }, weight: 1, stackable: true, loot: { drinks: 8, grocery: 4, sport: 4 } },
    'distilled_water': { name: 'Desztillált Víz', type: 'drink', icon: '🧴', img: 'SURV-0250_distilled_water_flask', desc: '+70 Víz', effects: { thirst: 70 }, weight: 1, stackable: true, loot: { hospital: 3, hazmat: 2 } },
    'cranberry_juice': { name: 'Áfonyalé', type: 'drink', icon: '🧃', img: 'SURV-0290_cranberry_juice', desc: '+5 Étel, +35 Víz', effects: { hunger: 5, thirst: 35 }, weight: 0.6, stackable: true, loot: { drinks: 5, grocery: 4 } },
    'pineapple_juice': { name: 'Ananászlé', type: 'drink', icon: '🍍', img: 'SURV-0291_pineapple_juice', desc: '+5 Étel, +35 Víz', effects: { hunger: 5, thirst: 35 }, weight: 0.6, stackable: true, loot: { drinks: 4, grocery: 3 } },
    'coconut_water': { name: 'Kókuszvíz', type: 'drink', icon: '🥥', img: 'SURV-0292_coconut_water', desc: '+40 Víz', effects: { thirst: 40 }, weight: 0.5, stackable: true, loot: { drinks: 3, sport: 3 } },
    'hot_cocoa': { name: 'Forró Kakaó', type: 'drink', icon: '☕', img: 'SURV-0280_hot_cocoa_mug', desc: '+10 Étel, +15 Víz, +10 Energia', effects: { hunger: 10, thirst: 15, fatigue: -10 }, weight: 0.4, stackable: true, loot: { kitchen: 4, office: 3 } },
    'mint_tea': { name: 'Mentatea', type: 'drink', icon: '🍵', img: 'SURV-0277_mint_herbal_tea', desc: '+20 Víz, +5 Energia', effects: { thirst: 20, fatigue: -5 }, weight: 0.3, stackable: true, loot: { kitchen: 3, office: 3, household: 2 } },
    'honey_water': { name: 'Mézes Víz', type: 'drink', icon: '🍯', img: 'SURV-0285_warm_honey_water', desc: '+5 Étel, +25 Víz', effects: { hunger: 5, thirst: 25 }, weight: 0.5, stackable: true, loot: { household: 2, farm: 2 } },

    // --- GYÓGYSZER ---
    'rag_bandage': { name: 'Rongy Kötés', type: 'medicine', icon: '📜', img: 'SURV-0306_triangular_bandage', desc: '+15 Élet', effects: { hp: 15 }, weight: 0.1, stackable: true, loot: { household: 4, medical: 2 } },
    'bandage': { name: 'Steril Kötszer', type: 'medicine', icon: '🩹', img: 'SURV-0301_rolled_gauze_bandage', desc: '+40 Élet', effects: { hp: 40 }, weight: 0.2, stackable: true, loot: { medical: 6.2, hospital: 3.7, police: 1.2, fire: 2.5, military: 1.8, sport: 0.6 } },
    'painkillers': { name: 'Ibuprofen', type: 'medicine', icon: '💊', img: 'SURV-1372_medicine_storage_bottle', desc: '+20 Élet', effects: { hp: 20 }, weight: 0.1, stackable: true, loot: { medical: 7.1, hospital: 2.8, household: 1.4, office: 0.7 } },
    'morphine': { name: 'Morfin Injekció', type: 'medicine', icon: '💉', img: 'SURV-0338_oral_syringe', desc: '+70 Élet', effects: { hp: 70 }, weight: 0.2, stackable: true, loot: { hospital: 3, medical: 1, military: 2 } },
    'medkit': { name: 'Katonai Trauma Csomag', type: 'medicine', icon: '🧰', img: 'SURV-0383_trauma_response_bag', desc: '+100 Élet', effects: { hp: 100 }, weight: 1.2, stackable: false, loot: { hospital: 1.5, military: 1.5, fire: 1 } },
    'antibiotics': { name: 'Antibiotikum', type: 'medicine', icon: '💊', img: 'drawn_antibiotics', desc: '+25 Élet', effects: { hp: 25 }, weight: 0.1, stackable: true, loot: { medical: 6, hospital: 4 } },
    'antirad_pills': { name: 'Anti-Rad Sugárzás elleni Tabletta', type: 'medicine', icon: '☣️', img: 'drawn_antirad_pills', desc: 'Sugárzás ellen (a sugárzás egy későbbi frissítésben jön, addig nem használható)', weight: 0.1, stackable: true, loot: { hazmat: 4, military: 1, hospital: 1 } },
    'gauze_pad': { name: 'Steril Gézlap', type: 'medicine', icon: '🩹', img: 'SURV-0302_sterile_gauze_pad', desc: '+20 Élet', effects: { hp: 20 }, weight: 0.05, stackable: true, lootCount: [1, 3], loot: { medical: 8, hospital: 4, household: 3, office: 1 } },
    'band_aid': { name: 'Ragtapasz', type: 'medicine', icon: '🩹', img: 'SURV-0303_adhesive_bandage_strip', desc: '+8 Élet', effects: { hp: 8 }, weight: 0.02, stackable: true, lootCount: [1, 4], loot: { medical: 8, household: 5, office: 3, sport: 2, smallgoods: 2 } },
    'compression_bandage': { name: 'Nyomókötés', type: 'medicine', icon: '🩹', img: 'SURV-0304_compression_bandage', desc: '+50 Élet', effects: { hp: 50 }, weight: 0.15, stackable: true, loot: { medical: 2.7, hospital: 2.7, police: 1.3, fire: 1.3 } },
    'hemostatic_gauze': { name: 'Vérzéscsillapító Géz', type: 'medicine', icon: '🩸', img: 'SURV-0307_hemostatic_gauze', desc: '+55 Élet', effects: { hp: 55 }, weight: 0.1, stackable: true, loot: { hospital: 3, military: 2, police: 1 } },
    'antiseptic_wipes': { name: 'Fertőtlenítő Kendő', type: 'medicine', icon: '🧻', img: 'SURV-0321_antiseptic_wipes', desc: '+10 Élet', effects: { hp: 10 }, weight: 0.05, stackable: true, loot: { medical: 6, hospital: 4, household: 2, smallgoods: 2 } },
    'iodine': { name: 'Jódoldat', type: 'medicine', icon: '🧪', img: 'SURV-0322_iodine_dropper_bottle', desc: '+15 Élet', effects: { hp: 15 }, weight: 0.1, stackable: true, loot: { medical: 5, hospital: 3 } },
    'suture_kit': { name: 'Sebvarró Készlet', type: 'medicine', icon: '🪡', img: 'SURV-0352_suture_kit', desc: '+45 Élet', effects: { hp: 45 }, weight: 0.2, stackable: false, loot: { hospital: 3, military: 1.5 } },
    'tourniquet': { name: 'Szorítókötés (CAT)', type: 'medicine', icon: '🎗️', img: 'SURV-0346_windlass_tourniquet', desc: '+35 Élet', effects: { hp: 35 }, weight: 0.1, stackable: true, loot: { military: 3, police: 2, hospital: 2, fire: 1 } },
    'chest_seal': { name: 'Mellkasi Zárókötés', type: 'medicine', icon: '🩹', img: 'SURV-0347_chest_seal_pack', desc: '+50 Élet', effects: { hp: 50 }, weight: 0.1, stackable: true, loot: { military: 2, hospital: 2 } },
    'first_aid_pouch': { name: 'Elsősegély-tasak', type: 'medicine', icon: '👝', img: 'SURV-0381_compact_first_aid_pouch', desc: '+60 Élet', effects: { hp: 60 }, weight: 0.5, stackable: false, loot: { household: 1, office: 2, auto: 2, sport: 1 } },
    'hiker_med_kit': { name: 'Túra-elsősegélycsomag', type: 'medicine', icon: '🧰', img: 'SURV-0382_hiker_medical_kit', desc: '+75 Élet', effects: { hp: 75 }, weight: 0.8, stackable: false, loot: { sport: 1.5, medical: 1 } },
    'willow_tonic': { name: 'Fűzfakéreg Tinktúra', type: 'medicine', icon: '🌿', img: 'SURV-0391_willow_bark_tonic', desc: '+20 Élet', effects: { hp: 20 }, weight: 0.1, stackable: true, loot: { medical: 3, culture: 1 } },
    'honey_syrup': { name: 'Mézes Köhögés Elleni Szirup', type: 'medicine', icon: '🍯', img: 'SURV-0400_honey_throat_syrup', desc: '+5 Víz, +12 Élet', effects: { thirst: 5, hp: 12 }, weight: 0.2, stackable: true, loot: { medical: 4, household: 2 } },

    // --- FEGYVEREK ---
    'knife': { name: 'Katonai Harci Kés', type: 'weapon', slot: 'melee', tier: 1, icon: '🗡️', img: 'weapon_knife', desc: 'Tier 1 - Közelharci fegyver (+8 Sebzés)', dmg: 8, weight: 0.6, stackable: false, loot: { household: 3, kitchen: 3, military: 2 } },
    'wrench': { name: 'Szerelőkulcs', type: 'weapon', slot: 'melee', tier: 1, icon: '🔧', img: 'SURV-1056_adjustable_wrench', desc: 'Tier 1 - Nehéz szerszám (+10 Sebzés)', dmg: 10, weight: 1.5, stackable: false, loot: { auto: 6, hardware: 4, tools: 3, industrial: 3 } },
    'machete': { name: 'Dzsungel Macseta', type: 'weapon', slot: 'melee', tier: 1, icon: '🔪', img: 'SURV-1007_machete', desc: 'Tier 1 - Vágófegyver (+12 Sebzés)', dmg: 12, weight: 1.2, stackable: false, loot: { farm: 2, hardware: 1 } },
    'baseball_bat': { name: 'Szöges Baseball Ütő', type: 'weapon', slot: 'melee', tier: 1, icon: '🏏', img: 'weapon_baseball_bat', desc: 'Tier 1 - Klasszikus zónás zúzó (+14 Sebzés)', dmg: 14, weight: 2, stackable: false, loot: { sport: 3, household: 1 } },
    'crowbar': { name: 'Feszítővas', type: 'weapon', slot: 'melee', tier: 2, icon: '⛏️', img: 'SURV-1100_crowbar', desc: 'Tier 2 - Kiváló feszítésre (+15 Sebzés)', dmg: 15, weight: 2.5, stackable: false, loot: { hardware: 2, warehouse: 2, fire: 2, tools: 1 } },
    'pipe_pistol': { name: 'Házi Készítésű Csőfegyver', type: 'weapon', slot: 'secondary', tier: 2, icon: '🔫', img: 'weapon_pipe_pistol', desc: 'Tier 2 - Egyszerű lőfegyver (+30 Sebzés)', dmg: 30, reqAmmo: 'ammo_9mm', weight: 1.8, stackable: false, loot: { household: 0.3, scrap: 0.5 } },
    'revolver_nagant': { name: 'Nagant M1895 Revolver', type: 'weapon', slot: 'secondary', tier: 2, icon: '🔫', img: 'weapon_revolver_nagant', desc: 'Tier 2 - Régi katonai revolver (+35 Sebzés)', dmg: 35, reqAmmo: 'ammo_9mm', weight: 1, stackable: false, loot: { police: 1, valuables: 0.3 } },
    'double_barrel': { name: 'Duplacsövű Vadászpuska', type: 'weapon', slot: 'weapon', tier: 2, icon: '💥', img: 'weapon_double_barrel', desc: 'Tier 2 - Rövid csövű klasszikus (+65 Sebzés)', dmg: 65, reqAmmo: 'ammo_buckshot', weight: 3, stackable: false, loot: { farm: 1, police: 0.5 } },
    'spear': { name: 'Barkácsolt Lándzsa', type: 'weapon', slot: 'melee', tier: 2, icon: '🗡️', img: 'SURV-1635_leaf_blade_spear', desc: 'Tier 2 - Távoltartó eszköz (+18 Sebzés)', dmg: 18, weight: 1.6, stackable: false, loot: { farm: 0.5 } },
    'axe': { name: 'Tűzoltó Balta', type: 'weapon', slot: 'melee', tier: 3, icon: '🪓', img: 'new/fire_axe', desc: 'Tier 3 - Vágófegyver (+25 Sebzés)', dmg: 25, weight: 3, stackable: false, loot: { fire: 6, tools: 1, farm: 1 } },
    'makarov': { name: 'Makarov PM Pisztoly', type: 'weapon', slot: 'secondary', tier: 3, icon: '🔫', img: 'weapon_makarov', desc: 'Tier 3 - Megbízható pisztoly (+40 Sebzés)', dmg: 40, reqAmmo: 'ammo_9mm', weight: 1.2, stackable: false, loot: { police: 3, military: 2 } },
    'shotgun': { name: 'TOZ Sörétes Puska', type: 'weapon', slot: 'weapon', tier: 3, icon: '💥', img: 'weapon_shotgun', desc: 'Tier 3 - Sörétes puska (+75 Sebzés)', dmg: 75, reqAmmo: 'ammo_buckshot', weight: 3.2, stackable: false, loot: { police: 1.5, farm: 0.5 } },
    'sks_rifle': { name: 'SKS Félautomata Karabély', type: 'weapon', slot: 'weapon', tier: 3, icon: '🎯', img: 'new/sks', desc: 'Tier 3 - Pontos katonai puska (+85 Sebzés)', dmg: 85, reqAmmo: 'ammo_762', weight: 3.6, stackable: false, loot: { military: 1.5 } },
    'submachine_ppsh': { name: 'PPSh-41 Géppisztoly', type: 'weapon', slot: 'weapon', tier: 3, icon: '🔫', img: 'weapon_submachine_ppsh', desc: 'Tier 3 - Dobtáras klasszikus (+70 Sebzés)', dmg: 70, reqAmmo: 'ammo_9mm', weight: 3.5, stackable: false, loot: { military: 1 } },
    'sledgehammer': { name: 'Bontókalapács', type: 'weapon', slot: 'melee', tier: 4, icon: '🔨', img: 'SURV-1020_sledgehammer', desc: 'Tier 4 - Nehéz szerszám (+35 Sebzés)', dmg: 35, weight: 5, stackable: false, loot: { tools: 1.5, hardware: 1, industrial: 1 } },
    'bow': { name: 'Kompozit Vadász Íj', type: 'weapon', slot: 'weapon', tier: 4, icon: '🏹', img: 'SURV-1608_horn_composite_bow', desc: 'Tier 4 - Csendes, erős vadászíj (+45 Sebzés)', dmg: 45, reqAmmo: 'arrow', weight: 1.5, stackable: false, loot: { sport: 0.5, farm: 0.5 } },
    'improvised_bow': { name: 'Barkácsolt Íj', type: 'weapon', slot: 'weapon', tier: 1, icon: '🏹', img: 'SURV-1605_self_bow', desc: 'Tier 1 - Botból és kötélből hajlított íj (+22 Sebzés)', dmg: 22, reqAmmo: 'arrow', weight: 1, stackable: false },
    'sling': { name: 'Parittya', type: 'weapon', slot: 'secondary', tier: 1, icon: '🪢', img: 'SURV-1646_braided_shepherd_sling', desc: 'Tier 1 - Kődobó parittya, kődarab kell hozzá (+14 Sebzés)', dmg: 14, reqAmmo: 'stone', weight: 0.1, stackable: false },
    'stone_axe': { name: 'Kőbalta', type: 'weapon', slot: 'melee', tier: 1, icon: '🪓', img: 'SURV-1666_stone_hand_axe', desc: 'Tier 1 - Botra kötözött kő (+13 Sebzés)', dmg: 13, weight: 1.4, stackable: false },
    'nail_club': { name: 'Szöges Bot', type: 'weapon', slot: 'melee', tier: 1, icon: '🏏', img: 'SURV-1651_weighted_throwing_club', desc: 'Tier 1 - Szögekkel kivert bunkó (+11 Sebzés)', dmg: 11, weight: 1.2, stackable: false },
    'pipe_club': { name: 'Csőbunkó', type: 'weapon', slot: 'melee', tier: 2, icon: '🔩', img: 'weapon_pipe_club', desc: 'Tier 2 - Ragasztószalaggal markolatozott acélcső (+16 Sebzés)', dmg: 16, weight: 2.2, stackable: false },
    'hunting_rifle': { name: 'Mosin-Nagant Vadászpuska', type: 'weapon', slot: 'weapon', tier: 4, icon: '🎯', img: 'weapon_hunting_rifle', desc: 'Tier 4 - Nagy hatótáv (+95 Sebzés)', dmg: 95, reqAmmo: 'ammo_sniper', weight: 4, stackable: false, loot: { farm: 0.5, military: 0.5 } },
    'ak47': { name: 'AK-47 Gépkarabély', type: 'weapon', slot: 'weapon', tier: 4, icon: '🔥', img: 'new/ak47', desc: 'Tier 4 - Sorozatlövő fegyver (+110 Sebzés)', dmg: 110, reqAmmo: 'ammo_762', weight: 3.8, stackable: false, loot: { military: 1, police: 0.3 } },
    'm4a1_carbine': { name: 'M4A1 Taktikai Gépkarabély', type: 'weapon', slot: 'weapon', tier: 4, icon: '🔫', img: 'weapon_m4a1_carbine', desc: 'Tier 4 - Modern NATO puska (+115 Sebzés)', dmg: 115, reqAmmo: 'ammo_556', weight: 3.3, stackable: false, loot: { military: 0.5 } },
    'combat_shotgun': { name: 'Benelli M4 Harci Sörétes', type: 'weapon', slot: 'weapon', tier: 4, icon: '💥', img: 'weapon_combat_shotgun', desc: 'Tier 4 - Félautomata sörétes (+90 Sebzés)', dmg: 90, reqAmmo: 'ammo_buckshot', weight: 3.6, stackable: false, loot: { police: 0.5, military: 0.5 } },
    'val_rifle': { name: 'AS Val Speciális Rohampuska', type: 'weapon', slot: 'weapon', tier: 5, icon: '🎯', img: 'new/as_val', desc: 'Tier 5 - Beépített hangtompítós elit (+130 Sebzés)', dmg: 130, reqAmmo: 'ammo_9mm', weight: 3.2, stackable: false, loot: { military: 0.2 } },
    'vintorez_sniper': { name: 'VSS Vintorez Mesterlövész', type: 'weapon', slot: 'weapon', tier: 5, icon: '🎯', img: 'weapon_vintorez_sniper', desc: 'Tier 5 - Halálos csendes elit puska (+145 Sebzés)', dmg: 145, reqAmmo: 'ammo_sniper', weight: 3.5, stackable: false, loot: { military: 0.15 } },
    'rpk_machinegun': { name: 'RPK Golyószóró', type: 'weapon', slot: 'weapon', tier: 5, icon: '🔥', img: 'weapon_rpk_machinegun', desc: 'Tier 5 - Pusztító tűzerő (+160 Sebzés)', dmg: 160, reqAmmo: 'ammo_762', weight: 5.5, stackable: false, loot: { military: 0.15 } },
    'gauss_gun': { name: 'Izmeriteli / Gauss Puska', type: 'weapon', slot: 'weapon', tier: 5, icon: '⚡', img: 'weapon_gauss_gun', desc: 'Tier 5 - Anomál technológiás prototípus (+220 Sebzés)', dmg: 220, reqAmmo: 'ammo_sniper', weight: 5, stackable: false, loot: { hazmat: 0.05 } },

    // --- FEJFEDŐK ---
    'cap': { name: 'Baseball Sapka', type: 'helmet', tier: 1, icon: '🧢', img: 'SURV-1154_canvas_field_cap', desc: 'Tier 1 - Alap fejfedő (+1 Véd.)', def: 1, hpBonus: 2, weight: 0.2, stackable: false, loot: { household: 3, sport: 2 } },
    'beanie': { name: 'Kötött Símaszk / Sapka', type: 'helmet', tier: 2, icon: '🧶', img: 'SURV-1152_wool_beanie', desc: 'Tier 2 - Meleg fejfedő (+2 Véd.)', def: 2, hpBonus: 5, weight: 0.2, stackable: false, loot: { household: 2, smallgoods: 1 } },
    'ushanka': { name: 'Usanka Orosz Sapka', type: 'helmet', tier: 3, icon: '🎩', img: 'SURV-1153_fur_trapper_hat', desc: 'Tier 3 - Vastag sapka (+3 Véd.)', def: 3, hpBonus: 8, bonusSlots: 1, weight: 0.4, stackable: false, loot: { household: 1, military: 1 } },
    'motorcycle_helmet': { name: 'Bukósisak', type: 'helmet', tier: 3, icon: '🪖', img: 'SURV-1206_rescue_helmet', desc: 'Tier 3 - Kemény sisak (+5 Véd.)', def: 5, hpBonus: 10, weight: 2, stackable: false, loot: { auto: 2, household: 0.5 } },
    'gp5_mask': { name: 'GP-5 Gázálarc', type: 'helmet', tier: 4, icon: '🪖', img: 'SURV-1218_full_face_respirator', desc: 'Tier 4 - Vegyvédelmi álarc (+5 Véd.)', def: 5, hpBonus: 10, weight: 1.5, stackable: false, loot: { hazmat: 3, military: 1.5 } },
    'm50_gas_mask': { name: 'M50 Taktikai Gázálarc', type: 'helmet', tier: 4, icon: '🪖', img: 'SURV-1229_silicone_respirator_mask', desc: 'Tier 4 - Modern gázálarc (+8 Véd.)', def: 8, hpBonus: 12, weight: 1.8, stackable: false, loot: { hazmat: 1.5, military: 1 } },
    'tactical_helmet': { name: 'FAST Katonai Sisak', type: 'helmet', tier: 4, icon: '🪖', img: 'drawn_tactical_helmet', desc: 'Tier 4 - Golyóálló sisak (+18 Véd.)', def: 18, hpBonus: 25, weight: 2, stackable: false, loot: { military: 1, police: 1 } },
    'altyn_helmet': { name: 'Altyn Golyóálló Sisak', type: 'helmet', tier: 5, icon: '🪖', img: 'SURV-1212_face_shield_work_helmet', desc: 'Tier 5 - Nehéz plexis rohamsisak (+25 Véd., +32 Max HP)', def: 25, hpBonus: 32, weight: 4, stackable: false, loot: { military: 0.2 } },
    'night_vision': { name: 'PNV-10T Éjjellátó Készülék', type: 'helmet', tier: 5, icon: '🕶️', img: 'drawn_night_vision', desc: 'Tier 5 - Éjszakai portyázáshoz: viselve éjjel is nappali távolságra látsz, lámpa nélkül (+5 Véd.)', def: 5, hpBonus: 5, weight: 1, stackable: false, loot: { military: 0.3, police: 0.1 } },
    'earflap_cap': { name: 'Füles Téli Sapka', type: 'helmet', tier: 2, icon: '🧢', img: 'SURV-1159_ear_flap_winter_cap', desc: 'Tier 2 (+2 Véd., +4 Max HP)', def: 2, hpBonus: 4, bonusSlots: 1, weight: 0.3, stackable: false, loot: { household: 1.5, smallgoods: 1 } },
    'hard_hat': { name: 'Építési Védősisak', type: 'helmet', tier: 3, icon: '⛑️', img: 'SURV-1201_construction_hard_hat', desc: 'Tier 3 (+6 Véd., +8 Max HP)', def: 6, hpBonus: 8, weight: 0.5, stackable: false, loot: { industrial: 3, warehouse: 2, hardware: 1.5 } },
    'half_respirator': { name: 'Félálarc Szűrővel', type: 'helmet', tier: 3, icon: '😷', img: 'SURV-1217_half_face_respirator', desc: 'Tier 3 (+3 Véd., +5 Max HP)', def: 3, hpBonus: 5, weight: 0.4, stackable: false, loot: { industrial: 2, hazmat: 2, hardware: 1 } },
    'fire_helmet': { name: 'Tűzoltósisak', type: 'helmet', tier: 4, icon: '⛑️', img: 'SURV-1205_wildland_fire_helmet', desc: 'Tier 4 (+10 Véd., +15 Max HP)', def: 10, hpBonus: 15, weight: 1.2, stackable: false, loot: { fire: 4 } },

    // --- FELSŐ RUHÁZAT ---
    'tshirt': { name: 'Szakadt Póló', type: 'torso', tier: 1, icon: '👕', img: 'SURV-1101_canvas_work_shirt', desc: 'Tier 1 - Rongyos felső (+1 Véd.)', def: 1, hpBonus: 2, bonusSlots: 3, weight: 0.3, stackable: false, loot: { household: 4 } },
    'hoodie': { name: 'Kapucnis Pulóver', type: 'torso', tier: 2, icon: '🧥', img: 'SURV-1104_fleece_jacket', desc: 'Tier 2 - Kényelmes felső (+4 Véd.)', def: 4, hpBonus: 8, bonusSlots: 11, weight: 0.8, stackable: false, loot: { household: 2, sport: 1 } },
    'leather_jacket': { name: 'Klasszikus Bőrdzseki', type: 'torso', tier: 3, icon: '🧥', img: 'SURV-1106_leather_field_jacket', desc: 'Tier 3 - Vagány kabát (+8 Véd.)', def: 8, hpBonus: 12, bonusSlots: 9, weight: 2.5, stackable: false, loot: { household: 0.8, auto: 1 } },
    'military_jacket': { name: 'Flora Katonai Zubbony', type: 'torso', tier: 4, icon: '🧥', img: 'SURV-1105_waxed_canvas_jacket', desc: 'Tier 4 - Katonai felső (+16 Véd.)', def: 16, hpBonus: 28, bonusSlots: 24, weight: 3, stackable: false, loot: { military: 2 } },
    'gorka_jacket': { name: 'Gorka Taktikai Ruházat', type: 'torso', tier: 4, icon: '🧥', img: 'SURV-1110_hooded_rain_shell', desc: 'Tier 4 - Elit zubbony (+22 Véd.)', def: 22, hpBonus: 38, bonusSlots: 33, weight: 3.5, stackable: false, loot: { military: 1 } },
    'seva_suit': { name: 'SEVA Vegyvédelmi Ruházat', type: 'torso', tier: 5, icon: '☣️', img: 'SURV-1271_chemical_splash_suit', desc: 'Tier 5 - Teljes anomália védelem (+30 Véd., +45 Max HP)', def: 30, hpBonus: 45, bonusSlots: 14, weight: 4.5, stackable: false, loot: { hazmat: 0.5 } },
    'windbreaker': { name: 'Széldzseki', type: 'torso', tier: 2, icon: '🧥', img: 'SURV-1107_windbreaker_jacket', desc: 'Tier 2 (+3 Véd., +5 Max HP)', def: 3, hpBonus: 5, bonusSlots: 6, weight: 0.5, stackable: false, loot: { household: 2, sport: 2 } },
    'parka': { name: 'Bélelt Parka', type: 'torso', tier: 3, icon: '🧥', img: 'SURV-1108_insulated_parka', desc: 'Tier 3 (+7 Véd., +12 Max HP)', def: 7, hpBonus: 12, bonusSlots: 18, weight: 1.8, stackable: false, loot: { household: 0.8, military: 0.5 } },
    'firefighter_suit': { name: 'Tűzoltó Védőruha', type: 'torso', tier: 4, icon: '🧑‍🚒', img: 'SURV-1274_wildland_firefighting_suit', desc: 'Tier 4 (+18 Véd., +30 Max HP)', def: 18, hpBonus: 30, bonusSlots: 16, weight: 3.5, stackable: false, loot: { fire: 1.5 } },

    // --- NADRÁGOK ---
    'shorts': { name: 'Rövidnadrág', type: 'legs', tier: 1, icon: '🩳', img: 'SURV-1122_lightweight_trail_shorts', desc: 'Tier 1 - Alap nadrág (0 Véd.)', def: 0, hpBonus: 0, bonusSlots: 4, weight: 0.3, stackable: false, loot: { household: 3, sport: 3 } },
    'jeans': { name: 'Kopott Farmernadrág', type: 'legs', tier: 2, icon: '👖', img: 'SURV-1116_canvas_work_trousers', desc: 'Tier 2 - Erősebb nadrág (+4 Véd.)', def: 4, hpBonus: 8, bonusSlots: 6, weight: 0.8, stackable: false, loot: { household: 2 } },
    'tactical_pants': { name: 'Taktikai Zsebes Nadrág', type: 'legs', tier: 3, icon: '👖', img: 'SURV-1117_cargo_pants', desc: 'Tier 3 - Strapabíró nadrág (+8 Véd.)', def: 8, hpBonus: 15, bonusSlots: 21, weight: 1.2, stackable: false, loot: { military: 2, police: 1 } },
    'gorka_pants': { name: 'Gorka Taktikai Nadrág', type: 'legs', tier: 4, icon: '👖', img: 'SURV-1121_reinforced_knee_trousers', desc: 'Tier 4 - Elit nadrág (+14 Véd.)', def: 14, hpBonus: 25, bonusSlots: 17, weight: 1.6, stackable: false, loot: { military: 1 } },
    'wool_trousers': { name: 'Gyapjú Nadrág', type: 'legs', tier: 2, icon: '👖', img: 'SURV-1123_wool_field_trousers', desc: 'Tier 2 (+3 Véd., +5 Max HP)', def: 3, hpBonus: 5, bonusSlots: 5, weight: 0.8, stackable: false, loot: { household: 2 } },
    'leather_pants': { name: 'Bőrnadrág', type: 'legs', tier: 3, icon: '👖', img: 'SURV-1124_leather_work_pants', desc: 'Tier 3 (+6 Véd., +10 Max HP)', def: 6, hpBonus: 10, bonusSlots: 7, weight: 1.5, stackable: false, loot: { auto: 1.5, household: 0.5 } },

    // --- LÁBBELIK ---
    'slippers': { name: 'Gumis Strandpapucs', type: 'shoes', tier: 1, icon: '🩴', img: 'SURV-1137_lightweight_camp_sandals', desc: 'Tier 1 - Rossz lábbeli (+10% fáradtság)', def: 0, hpBonus: 0, fatigueRate: 1.1, weight: 0.3, stackable: false, loot: { household: 3, sport: 2 } },
    'sneakers': { name: 'Futócipő / Edzőcipő', type: 'shoes', tier: 2, icon: '👟', img: 'SURV-1130_trail_running_shoes', desc: 'Tier 2 - Könnyű cipő (+1 Véd., -10% fáradtság)', def: 1, hpBonus: 2, fatigueRate: 0.9, weight: 0.6, stackable: false, loot: { sport: 3, household: 1.5 } },
    'hiking_boots': { name: 'Túrabakancs', type: 'shoes', tier: 3, icon: '🥾', img: 'SURV-1126_leather_hiking_boots', desc: 'Tier 3 - Erős cipő (+3 Véd., -15% fáradtság)', def: 3, hpBonus: 5, fatigueRate: 0.85, bonusSlots: 1, weight: 1.4, stackable: false, loot: { sport: 1, household: 0.8, fire: 1 } },
    'combat_boots': { name: 'Katonai Harci Bakancs', type: 'shoes', tier: 4, icon: '🥾', img: 'SURV-1138_protective_gaiter_boots', desc: 'Tier 4 - Profi cipő (-30% fáradtság, +6 Véd.)', def: 6, hpBonus: 10, fatigueRate: 0.7, bonusSlots: 2, weight: 1.8, stackable: false, loot: { military: 1.5, police: 0.5 } },
    'canvas_shoes': { name: 'Vászoncipő', type: 'shoes', tier: 1, icon: '👟', img: 'SURV-1131_canvas_camp_shoes', desc: 'Tier 1 (+1 Max HP)', def: 0, hpBonus: 1, fatigueRate: 1, weight: 0.4, stackable: false, loot: { household: 3, sport: 1 } },
    'rubber_boots': { name: 'Gumicsizma', type: 'shoes', tier: 2, icon: '🥾', img: 'SURV-1127_rubber_rain_boots', desc: 'Tier 2 (+1 Véd., +2 Max HP, +5% fáradtság)', def: 1, hpBonus: 2, fatigueRate: 1.05, weight: 1.2, stackable: false, loot: { farm: 4, household: 1.5, fire: 1 } },
    'approach_shoes': { name: 'Túracipő', type: 'shoes', tier: 2, icon: '👟', img: 'SURV-1133_climbing_approach_shoes', desc: 'Tier 2 (+1 Véd., +2 Max HP, -15% fáradtság)', def: 1, hpBonus: 2, fatigueRate: 0.85, weight: 0.7, stackable: false, loot: { sport: 2 } },
    'steel_toe_boots': { name: 'Acélbetétes Munkavédelmi Bakancs', type: 'shoes', tier: 3, icon: '🥾', img: 'SURV-1129_steel_toe_work_boots', desc: 'Tier 3 (+4 Véd., +5 Max HP, -5% fáradtság)', def: 4, hpBonus: 5, fatigueRate: 0.95, weight: 1.6, stackable: false, loot: { industrial: 2, warehouse: 1.5, hardware: 1 } },
    'desert_boots': { name: 'Sivatagi Bakancs', type: 'shoes', tier: 3, icon: '🥾', img: 'SURV-1135_desert_walking_boots', desc: 'Tier 3 (+2 Véd., +4 Max HP, -20% fáradtság)', def: 2, hpBonus: 4, fatigueRate: 0.8, bonusSlots: 1, weight: 1, stackable: false, loot: { military: 1, sport: 0.8 } },

    // --- MELLÉNYEK ÉS PÁNCÉLOK ---
    'paca_vest': { name: 'PACA Puha Páncél', type: 'armor', tier: 3, icon: '🦺', img: 'SURV-1244_padded_logging_vest', desc: 'Tier 3 - Könnyű mellény (+15 Véd.)', def: 15, hpBonus: 20, bonusSlots: 8, weight: 4.5, stackable: false, loot: { police: 2, military: 1 } },
    'kevlar_vest': { name: 'Kevlár Mellény', type: 'armor', tier: 4, icon: '🦺', img: 'SURV-1262_chest_protector', desc: 'Tier 4 - Nehéz golyóálló (+25 Véd.)', def: 25, hpBonus: 35, bonusSlots: 12, weight: 6.5, stackable: false, loot: { police: 1, military: 1 } },
    '6b43_armor': { name: '6B43 Nehéz Harci Páncél', type: 'armor', tier: 4, icon: '🛡️', img: 'drawn_6b43_armor', desc: 'Tier 4 - Csúcsminőségű páncél (+45 Véd.)', def: 45, hpBonus: 60, bonusSlots: 28, weight: 12, stackable: false, loot: { military: 0.3 } },
    'exo_skeleton': { name: 'Exoskeleton Harci Páncél', type: 'armor', tier: 5, icon: '🦾', img: 'drawn_exo_skeleton', desc: 'Tier 5 - Nehéz gépiesített páncél (+60 Véd., +75 Max HP, +40 kg Súly)', def: 60, hpBonus: 75, maxWeightBonus: 40, bonusSlots: 40, weight: 25, stackable: false, loot: { military: 0.05 } },
    'hivis_vest': { name: 'Láthatósági Mellény', type: 'armor', tier: 1, icon: '🦺', img: 'SURV-1241_high_visibility_safety_vest', desc: 'Tier 1 (+2 Véd., +2 Max HP)', def: 2, hpBonus: 2, bonusSlots: 4, weight: 0.2, stackable: false, loot: { auto: 4, industrial: 3, fire: 2 } },
    'hunting_vest': { name: 'Megerősített Vadászmellény', type: 'armor', tier: 2, icon: '🦺', img: 'SURV-1251_reinforced_hunting_vest', desc: 'Tier 2 (+8 Véd., +12 Max HP)', def: 8, hpBonus: 12, bonusSlots: 26, weight: 1.5, stackable: false, loot: { farm: 1.5, sport: 0.5 } },

    // --- TÁSKÁK ---
    'fanny_pack': { name: 'Övtáska', type: 'backpack', tier: 1, icon: '👜', img: 'SURV-1321_belt_utility_pouch', desc: 'Tier 1 - Kicsi táska (+20 hely, +8 kg)', bonusSlots: 20, maxWeightBonus: 8, weight: 0.3, stackable: false, loot: { household: 2, smallgoods: 2, sport: 2 } },
    'school_backpack': { name: 'Iskolai Hátizsák', type: 'backpack', tier: 2, icon: '🎒', img: 'SURV-1304_canvas_rucksack', desc: 'Tier 2 - Közepes táska (+35 hely, +18 kg)', bonusSlots: 35, maxWeightBonus: 18, weight: 0.8, stackable: false, loot: { office: 3, household: 1 } },
    'daypack': { name: 'Túrahátizsák', type: 'backpack', tier: 3, icon: '🎒', img: 'SURV-1301_day_hiking_backpack', desc: 'Tier 3 - Nagy táska (+65 hely, +32 kg)', bonusSlots: 65, maxWeightBonus: 32, weight: 1.5, stackable: false, loot: { sport: 1, household: 0.5, office: 0.5 } },
    'tactical_backpack': { name: 'Katonai Assault Zsák', type: 'backpack', tier: 4, icon: '🎒', img: 'SURV-1320_modular_utility_backpack', desc: 'Tier 4 - Kommandós táska (+80 hely, +42 kg)', bonusSlots: 80, maxWeightBonus: 42, weight: 2, stackable: false, loot: { military: 1, police: 0.3 } },
    'attack_backpack': { name: 'Eberpack / Raid Zsák', type: 'backpack', tier: 5, icon: '🎒', img: 'SURV-1314_heavy_load_carrying_pack', desc: 'Tier 5 - Hatalmas zsák (+120 hely, +70 kg)', bonusSlots: 120, maxWeightBonus: 70, weight: 3, stackable: false, loot: { military: 0.2 } },
    'market_tote': { name: 'Vászon Bevásárlótáska', type: 'backpack', tier: 1, icon: '👜', img: 'SURV-1343_foldable_market_tote', desc: 'Tier 1 (+15 hely, +5 kg)', bonusSlots: 15, maxWeightBonus: 5, weight: 0.2, stackable: false, loot: { grocery: 3, household: 3, smallgoods: 2 } },
    'field_satchel': { name: 'Vászon Válltáska', type: 'backpack', tier: 2, icon: '👜', img: 'SURV-1336_canvas_field_satchel', desc: 'Tier 2 (+25 hely, +12 kg)', bonusSlots: 25, maxWeightBonus: 12, weight: 0.6, stackable: false, loot: { household: 1.5, office: 1.5 } },
    'medical_bag': { name: 'Orvosi Válltáska', type: 'backpack', tier: 2, icon: '👜', img: 'SURV-1338_medical_shoulder_bag', desc: 'Tier 2 (+30 hely, +14 kg)', bonusSlots: 30, maxWeightBonus: 14, weight: 0.8, stackable: false, loot: { hospital: 2, medical: 0.5 } },
    'leather_backpack': { name: 'Bőr Túrahátizsák', type: 'backpack', tier: 3, icon: '🎒', img: 'SURV-1305_leather_trail_backpack', desc: 'Tier 3 (+45 hely, +25 kg)', bonusSlots: 45, maxWeightBonus: 25, weight: 1.4, stackable: false, loot: { household: 0.5, sport: 0.8 } },
    'expedition_backpack': { name: 'Expedíciós Keretes Hátizsák', type: 'backpack', tier: 4, icon: '🎒', img: 'SURV-1302_expedition_frame_backpack', desc: 'Tier 4 (+100 hely, +55 kg)', bonusSlots: 100, maxWeightBonus: 55, weight: 2.8, stackable: false, loot: { sport: 0.3, military: 0.3 } },

    // --- RELIKVIÁK (eladásra, kereskedővel) ---
    'artifact_medusa': { name: 'Medúza Relikvia', type: 'artifact', icon: '🟢', img: 'SURV-2284_crystal_geode', desc: 'Relikvia. Koppints rá a Készletben, és viseld: erős hatás, de ára is van. Vagy add el egy kereskedőnek.', weight: 0.5, stackable: false, loot: { hazmat: 0.5, cemetery: 0.5, culture: 0.3 } },
    'artifact_flash': { name: 'Villám Relikvia', type: 'artifact', icon: '⚡', img: 'SURV-2289_meteorite_fragment', desc: 'Relikvia. Koppints rá a Készletben, és viseld: erős hatás, de ára is van. Vagy add el egy kereskedőnek.', weight: 0.4, stackable: false, loot: { hazmat: 0.4, utility: 0.3 } },
    'artifact_mama_beads': { name: 'Mama Gyöngye Relikvia', type: 'artifact', icon: '🔴', img: 'SURV-2280_amber_chunk', desc: 'Relikvia. Koppints rá a Készletben, és viseld: erős hatás, de ára is van. Vagy add el egy kereskedőnek.', weight: 0.8, stackable: false, loot: { hazmat: 0.3, cemetery: 0.3 } },
    'artifact_gravi': { name: 'Gravi Relikvia', type: 'artifact', icon: '🌀', img: 'SURV-2287_fossil_ammonite', desc: 'Relikvia. Koppints rá a Készletben, és viseld: erős hatás, de ára is van. Vagy add el egy kereskedőnek.', weight: 1.2, stackable: false, loot: { hazmat: 0.2, industrial: 0.1 } },

    // --- ÉRTÉKTÁRGYAK ---
    'gold_ring': { name: 'Aranygyűrű', type: 'valuable', icon: '💍', img: 'SURV-2282_gold_ring', desc: 'Csillogó nemesfém ékszer', weight: 0.05, stackable: true, loot: { valuables: 3, household: 0.5, cemetery: 1 } },
    'silver_necklace': { name: 'Ezüst Nyaklánc', type: 'valuable', icon: '📿', img: 'SURV-2283_silver_brooch', desc: 'Finom megmunkálású ezüst', weight: 0.1, stackable: true, loot: { valuables: 4, household: 0.8 } },
    'rolex_watch': { name: 'Luxus Karóra', type: 'valuable', icon: '⌚', img: 'SURV-2285_ornate_pocket_watch', desc: 'Megállt az idő, de sokat ér', weight: 0.2, stackable: false, loot: { valuables: 1.5, household: 0.2, office: 0.3 } },
    'diamond_gem': { name: 'Csiszolatlan Gyémánt', type: 'valuable', icon: '💎', img: 'SURV-2278_uncut_gemstone', desc: 'Extrém ritka drágakő a romok alól', weight: 0.02, stackable: true, loot: { valuables: 0.5 } },
    'gold_tooth': { name: 'Aranyfog', type: 'valuable', icon: '🦷', img: 'drawn_gold_tooth', desc: 'Kihúzott emlék egy banditától', weight: 0.01, stackable: true, loot: { cemetery: 3, valuables: 0.5 } },
    'copper_coins': { name: 'Rézérmék', type: 'valuable', icon: '🪙', img: 'SURV-2266_copper_coin_stack', desc: 'Régi érmék, jó cserealap', weight: 0.1, stackable: true, lootCount: [2, 6], loot: { valuables: 4, household: 2, culture: 1 } },
    'silver_coin': { name: 'Ezüst Érme', type: 'valuable', icon: '🪙', img: 'SURV-2267_silver_trade_coin', desc: 'Csillogó ezüst pénz', weight: 0.02, stackable: true, lootCount: [1, 3], loot: { valuables: 3, cemetery: 1, culture: 1 } },
    'pearl_strand': { name: 'Gyöngysor', type: 'valuable', icon: '📿', img: 'SURV-2279_pearl_strand', desc: 'Igazgyöngy nyaklánc', weight: 0.1, stackable: false, loot: { valuables: 1.5 } },
    'jade_pendant': { name: 'Jáde Medál', type: 'valuable', icon: '💚', img: 'SURV-2281_carved_jade_pendant', desc: 'Faragott zöld kő', weight: 0.05, stackable: false, loot: { valuables: 1, culture: 1 } },

    // --- GYŰJTHETŐ TÁRGYAK ---
    'prewar_photo': { name: 'Háború előtti Családi Fotó', type: 'collectible', icon: '🖼️', img: 'drawn_prewar_photo', desc: 'Megfacsarja a túlélő szívét', weight: 0.05, stackable: true, loot: { household: 2, cemetery: 1, culture: 1 } },
    'soviet_badge': { name: 'Lenin Úttörő Jelvény', type: 'collectible', icon: '⭐', img: 'drawn_soviet_badge', desc: 'Régi nosztalgikus kitüntetés', weight: 0.05, stackable: true, loot: { culture: 1, military: 0.5, office: 0.5 } },
    'vinyl_record': { name: 'Hanglemez (Zonális Blues)', type: 'collectible', icon: '💿', img: 'drawn_vinyl_record', desc: 'Még szólna, ha lenne lejátszó', weight: 0.3, stackable: true, loot: { household: 1, culture: 1.5 } },
    'antique_compass': { name: 'Régi Sárgaréz Tájoló', type: 'collectible', icon: '🧭', img: 'SURV-2101_brass_lensatic_compass', desc: 'Ereklye a múltból', weight: 0.4, stackable: false, loot: { culture: 0.5, household: 0.3 } },
    'old_passport': { name: 'Szovjet Útlevél', type: 'collectible', icon: '📘', img: 'SURV-1393_zippered_document_wallet', desc: 'Okmány egy nem létező országból', weight: 0.1, stackable: true, loot: { office: 1.5, police: 0.5, household: 0.5 } },
    // --- Karácsonyfadíszek (Fagyos Csend, v0.1.18): a településed fájára akaszthatók (dec. 6-tól); ornament.points: ennyit ér a fának ---
    'orn_capstar': { name: 'Kupakcsillag', type: 'collectible', img: 'orn_capstar', icon: '⭐', desc: 'Kalapált sörkupakokból. Karácsonyfadísz: a településed fájára akaszthatod.', ornament: { rarity: 'common', points: 1 }, weight: 0.05, stackable: true },
    'orn_canball': { name: 'Konzervgolyó', type: 'collectible', img: 'orn_canball', icon: '🔴', desc: 'Kifestett konzervdobozból. Karácsonyfadísz: a településed fájára akaszthatod.', ornament: { rarity: 'common', points: 1 }, weight: 0.05, stackable: true },
    'orn_bell': { name: 'Töltényhüvely-csengő', type: 'collectible', img: 'orn_bell', icon: '🔔', desc: 'Sárgaréz hüvelyből. Karácsonyfadísz: a településed fájára akaszthatod.', ornament: { rarity: 'common', points: 1 }, weight: 0.05, stackable: true },
    'orn_angel': { name: 'Drótangyal', type: 'collectible', img: 'orn_angel', icon: '👼', desc: 'Rézdrótból hajlítva. Ritka karácsonyfadísz.', ornament: { rarity: 'rare', points: 3 }, weight: 0.05, stackable: true },
    'orn_icicle': { name: 'Üvegszilánk-jégcsap', type: 'collectible', img: 'orn_icicle', icon: '🧊', desc: 'Zöld palackszilánkból. Ritka karácsonyfadísz.', ornament: { rarity: 'rare', points: 3 }, weight: 0.05, stackable: true },
    'orn_bulb': { name: 'Izzódísz', type: 'collectible', img: 'orn_bulb', icon: '💡', desc: 'Pirosra festett régi izzó. Ritka karácsonyfadísz.', ornament: { rarity: 'rare', points: 3 }, weight: 0.05, stackable: true },
    'orn_gasmask_santa': { name: 'Gázálarcos Mikulás', type: 'collectible', img: 'orn_gasmask_santa', icon: '🎅', desc: 'Fából faragott kis Mikulás, gázálarcban. Epikus karácsonyfadísz.', ornament: { rarity: 'epic', points: 8 }, weight: 0.08, stackable: true },
    'orn_radball': { name: 'Sugárzó gömb', type: 'collectible', img: 'orn_radball', icon: '🟢', desc: 'Üveggömb, benne halványan dereng egy zöld kristály. Legendás karácsonyfadísz.', ornament: { rarity: 'legendary', points: 20 }, weight: 0.08, stackable: true },
    'rubber_ducky': { name: 'Radioaktív Gumikacsa', type: 'collectible', icon: '🐤', img: 'drawn_rubber_ducky', desc: 'Zölden világít a sötétben', weight: 0.2, stackable: true, loot: { household: 0.5, hazmat: 0.3 } },
    'music_box': { name: 'Zenélődoboz', type: 'collectible', icon: '🎶', img: 'SURV-2294_mechanical_music_box', desc: 'Még mindig játssza a dallamát', weight: 0.6, stackable: false, loot: { household: 0.5, culture: 1 } },
    'brass_orrery': { name: 'Sárgaréz Planetárium', type: 'collectible', icon: '🪐', img: 'SURV-2290_handcrafted_brass_orrery', desc: 'Ritka gyűjtői darab', weight: 2, stackable: false, loot: { culture: 0.5, office: 0.3 } },

    // --- ALAPANYAGOK ---
    'empty_can': { name: 'Üres Konzervdoboz', type: 'material', icon: '🥫', img: 'SURV-0876_empty_tin_can', desc: 'Olvasztható fémforrás', weight: 0.18, stackable: true, loot: { household: 6, kitchen: 6, scrap: 4, warehouse: 3 } },
    'old_battery': { name: 'Lemerült Akksi', type: 'material', icon: '🪫', img: 'SURV-0998_lead_acid_battery', desc: 'Ólom és fém nyerhető belőle', weight: 1.5, stackable: true, loot: { auto: 5, scrap: 5, household: 1 } },
    'broken_toaster': { name: 'Törött Kenyérpirító', type: 'material', icon: '🔌', img: 'drawn_broken_toaster', desc: 'Sok fémhulladék és drót', weight: 1.8, stackable: false, loot: { household: 3, scrap: 2 } },
    'scrap_wire_bundle': { name: 'Gabalyodott Rézkábel', type: 'material', icon: '〰️', img: 'SURV-0853_insulated_electrical_wire_spool', desc: 'Olvasztásra váró vastag réz', weight: 0.9, stackable: true, loot: { industrial: 4, utility: 5, scrap: 3 } },
    // v0.1.108: bútorbontás – deszka ott is, ahol nincs barkácsáruház vagy raktár
    'broken_chair': { name: 'Törött Szék', type: 'material', icon: '🪑', img: 'new/broken_chair', desc: 'Kalapáccsal vagy feszítővassal deszkára és szögre bontható', weight: 3.35, stackable: true, loot: { household: 8, office: 3, drinks: 2 } },
    'broken_wardrobe': { name: 'Szétesett Szekrény', type: 'material', icon: '🗄️', img: 'new/broken_wardrobe', desc: 'Kalapáccsal vagy feszítővassal deszkára, lemezre és szögre bontható', weight: 8.22, stackable: true, loot: { household: 5, office: 2 } },
    'wooden_pallet': { name: 'Raklap', type: 'material', icon: '🟫', img: 'new/wooden_pallet', desc: 'Kalapáccsal vagy feszítővassal deszkára, gerendára és szögre bontható', weight: 8.36, stackable: true, loot: { grocery: 5, smallgoods: 4, auto: 4, warehouse: 3, hardware: 2, farm: 2 } },
    'radiator_chunk': { name: 'Ócska Alumínium Radiátor', type: 'material', icon: '🪟', img: 'SURV-0756_aluminum_plate', desc: 'Hatalmas fém / alu bázis', weight: 4.5, stackable: false, loot: { scrap: 3, industrial: 2, household: 1 } },
    'lead_pipes_scrap': { name: 'Ólomcső Darabok', type: 'material', icon: '🧪', img: 'SURV-0744_lead_rod', desc: 'Nehéz, olvasztható ólom', weight: 0.5, stackable: true, loot: { industrial: 3, utility: 3, scrap: 2 } },
    'raw_iron_ore': { name: 'Nyers Vasérc', type: 'material', icon: '🪨', img: 'SURV-0701_iron_ore', desc: 'Olvasztható vasérc darab', weight: 2, stackable: true, loot: { industrial: 2, warehouse: 1 } },
    'raw_copper_ore': { name: 'Nyers Rézérc', type: 'material', icon: '🧱', img: 'SURV-0702_copper_ore', desc: 'Vöröses rézérc rög', weight: 1.8, stackable: true, loot: { industrial: 1.5, utility: 0.5 } },
    'pure_metal_bar': { name: 'Tiszta Fémtömb', type: 'material', icon: '🧈', img: 'SURV-0725_steel_ingot', desc: 'Olvasztott, prémium fémrúd', weight: 3.5, stackable: true, loot: { industrial: 1, warehouse: 0.5 } },
    'heavy_nails': { name: 'Edzett Acélszögek', type: 'material', icon: '📌', img: 'SURV-0761_common_nail_bundle', desc: 'Erős rögzítéshez', weight: 0.15, stackable: true, lootCount: [2, 5], loot: { hardware: 5, warehouse: 2 } },
    'hinge_latch': { name: 'Ajtózsanér és Zár', type: 'material', icon: '🚪', img: 'SURV-0794_heavy_duty_hinge', desc: 'Bázisok lezárásához', weight: 0.7, stackable: true, loot: { hardware: 4, household: 1 } },
    'concrete_mix': { name: 'Száraz Cementes Zsák', type: 'material', icon: '🧱', img: 'SURV-0700_cement_powder_sack', desc: 'Betonozáshoz, erősítéshez', weight: 5, stackable: false, loot: { hardware: 2, warehouse: 2, industrial: 1 } },
    'steel_plate': { name: 'Vastag Acéllemez', type: 'material', icon: '🛡️', img: 'SURV-0752_steel_plate', desc: 'Páncélozási alapanyag', weight: 6, stackable: false, loot: { industrial: 2, warehouse: 1, scrap: 1 } },
    'ceramic_plates': { name: 'Kerámia Páncélzat Darab', type: 'material', icon: '🛡️', img: 'SURV-0629_ceramic_tile', desc: 'Mellény fejlesztéshez', weight: 1.5, stackable: true, loot: { police: 1, military: 1.5 } },
    'rag': { name: 'Szövet / Rongy', type: 'material', icon: '📜', img: 'SURV-0590_cotton_cloth_bundle', desc: 'Alapanyag ruhából', weight: 0.1, stackable: true, loot: { household: 8, kitchen: 3, auto: 3, scrap: 2, smallgoods: 1 } },
    'duct_tape': { name: 'Ezüst Ragasztószalag', type: 'material', icon: '🧻', img: 'SURV-2095_repair_patch_roll', desc: 'Szereléshez és craftoláshoz', weight: 0.2, stackable: true, loot: { hardware: 6, household: 3, auto: 2, office: 2 } },
    'alcohol': { name: 'Tiszta Alkohol', type: 'material', icon: '🧪', img: 'SURV-0944_denatured_alcohol_flask', desc: 'Fertőtlenítő alapanyag', weight: 0.4, stackable: true, loot: { medical: 3, hospital: 3, drinks: 1 } },
    'metal_scrap': { name: 'Fémhulladék', type: 'material', icon: '🔩', img: 'SURV-0893_riveted_metal_strap', desc: 'Fém alkatrész', weight: 0.5, stackable: true, loot: { scrap: 8, industrial: 5, warehouse: 3, auto: 3 } },
    'pipe': { name: 'Acél Fémcső', type: 'material', icon: '🔧', img: 'SURV-0841_pipe_elbow', desc: 'Csőfegyver alap', weight: 1.2, stackable: true, loot: { utility: 4, hardware: 3, industrial: 2, scrap: 2 } },
    'leather': { name: 'Kikezeletlen Bőr', type: 'material', icon: '🐂', img: 'SURV-0572_leather_scrap_bundle', desc: 'Megerősített anyag', weight: 0.8, stackable: true, loot: { farm: 3, household: 1, auto: 1 } },
    'stone': { name: 'Kődarab', type: 'material', icon: '🪨', img: 'SURV-0601_granite_rock', desc: 'Eszközökhöz, és ez a parittya lövedéke', recover: false, weight: 1.5, stackable: true, loot: { household: 2, farm: 2, cemetery: 3 } },
    'stick': { name: 'Faág / Bot', type: 'material', icon: '🪵', img: 'SURV-0522_straight_sapling_branch', desc: 'Fa alapanyag', weight: 0.6, stackable: true, loot: { household: 2, farm: 3, sport: 1 } },
    'gunpowder': { name: 'Lőpor', type: 'material', icon: '⬛', img: 'SURV-0984_activated_charcoal_powder', desc: 'Lőszer töltet', weight: 0.3, stackable: true, loot: { police: 1, military: 2, farm: 0.5 } },
    'nails': { name: 'Acél Szögek', type: 'material', icon: '📌', img: 'SURV-0763_finishing_nail_bundle', desc: 'Barkácsoláshoz', weight: 0.1, stackable: true, lootCount: [2, 6], loot: { hardware: 8, household: 2, warehouse: 2 } },
    'wire': { name: 'Dróttekercs', type: 'material', icon: '〰️', img: 'SURV-0777_steel_wire_coil', desc: 'Mechanikai alkatrész', weight: 0.2, stackable: true, loot: { hardware: 6, industrial: 2, utility: 3, auto: 2 } },
    'battery': { name: '9V Elem', type: 'material', icon: '🔋', img: 'SURV-0995_nine_volt_battery', desc: 'Elektronika', weight: 0.2, stackable: true, loot: { smallgoods: 5, household: 3, office: 3, hardware: 2 } },
    'radio_parts': { name: 'Régi Rádióalkatrész', type: 'material', icon: '📻', img: 'SURV-0858_resistor_pack', desc: 'Elektronikai alkatrész', weight: 0.3, stackable: true, loot: { household: 2, office: 2, police: 1, utility: 1 } },
    'rusty_bolts': { name: 'Rozsdás Csavarok', type: 'material', icon: '🔩', img: 'SURV-0769_hex_bolt_bundle', desc: 'Rögzítőelem barkácshoz', weight: 0.2, stackable: true, lootCount: [2, 5], loot: { scrap: 6, auto: 4, industrial: 4, household: 1 } },
    'broken_bulb': { name: 'Égett Villanykörte', type: 'material', icon: '💡', img: 'drawn_broken_bulb', desc: 'Törékeny üvegforrás', weight: 0.1, stackable: true, loot: { household: 4, office: 2, culture: 1 } },
    'old_newspaper': { name: 'Régi Újság / Papír', type: 'material', icon: '📰', img: 'drawn_old_newspaper', desc: 'Tűzgyújtáshoz való papír', weight: 0.1, stackable: true, loot: { household: 4, office: 4, smallgoods: 3, culture: 2 } },
    'glass_shards': { name: 'Üvegszilánk', type: 'material', icon: '🪞', img: 'drawn_glass_shards', desc: 'Éles darab csapdákhoz', weight: 0.2, stackable: true, loot: { household: 3, scrap: 2, culture: 1 } },
    'dirty_rag': { name: 'Lyukas Zokni / Rongy', type: 'material', icon: '🧦', img: 'SURV-0591_burlap_sackcloth', desc: 'Mosható szövetdarab', weight: 0.1, stackable: true, loot: { household: 5, scrap: 2 } },
    'hemp_rope': { name: 'Kenderkötél', type: 'material', icon: '🪢', img: 'SURV-0546_hemp_rope_coil', desc: 'Erős kötél mindenféle barkácshoz', weight: 0.8, stackable: true, loot: { hardware: 4, farm: 4, fire: 3, warehouse: 2, sport: 1 } },
    'cotton_cord': { name: 'Pamutzsinór', type: 'material', icon: '🧵', img: 'SURV-0558_cotton_cord', desc: 'Vékony zsinór kötözéshez', weight: 0.1, stackable: true, lootCount: [1, 2], loot: { household: 4, smallgoods: 2, hardware: 2 } },
    'canvas_roll': { name: 'Vászontekercs', type: 'material', icon: '🧶', img: 'SURV-0586_canvas_roll', desc: 'Strapabíró anyag táskákhoz, ruhákhoz', weight: 1, stackable: true, loot: { warehouse: 3, farm: 2, military: 1 } },
    'tanned_leather': { name: 'Cserzett Bőrtekercs', type: 'material', icon: '🟫', img: 'SURV-0571_tanned_leather_roll', desc: 'Kikészített bőr erős felszereléshez', weight: 1.2, stackable: true, loot: { farm: 2, warehouse: 1 } },
    'rebar': { name: 'Betonacél', type: 'material', icon: '🦯', img: 'SURV-0737_steel_rebar', desc: 'Hosszú acélrúd, építéshez és fegyverhez', weight: 2, stackable: true, loot: { industrial: 3, warehouse: 3, scrap: 2, hardware: 1 } },
    'iron_sheet': { name: 'Vaslemez', type: 'material', icon: '⬜', img: 'SURV-0751_iron_sheet', desc: 'Lemez páncélozáshoz és javításhoz', weight: 3, stackable: true, loot: { industrial: 2, scrap: 2, warehouse: 1, auto: 1 } },
    'steel_cable': { name: 'Sodronykötél', type: 'material', icon: '➰', img: 'SURV-0782_braided_steel_cable', desc: 'Fonott acélkábel', weight: 1.5, stackable: true, loot: { industrial: 2, utility: 2, auto: 1, fire: 1 } },
    'iron_chain': { name: 'Vaslánc', type: 'material', icon: '⛓️', img: 'SURV-0788_iron_chain', desc: 'Nehéz lánc rögzítéshez', weight: 2, stackable: true, loot: { hardware: 2, farm: 2, warehouse: 1, industrial: 1 } },
    'barbed_wire': { name: 'Szögesdrót', type: 'material', icon: '〰️', img: 'SURV-0780_barbed_wire_coil', desc: 'Akadályok és csapdák alapanyaga', weight: 2, stackable: true, loot: { military: 3, farm: 2, warehouse: 1 } },
    'ball_bearing': { name: 'Golyóscsapágy', type: 'material', icon: '⚙️', img: 'SURV-0827_ball_bearing', desc: 'Mechanikus alkatrész', weight: 0.53, stackable: true, loot: { industrial: 3, auto: 3, scrap: 2 } },
    'coil_spring': { name: 'Tekercsrugó', type: 'material', icon: '🌀', img: 'SURV-0825_coil_spring', desc: 'Rugó szerkezetekhez és csapdákhoz', weight: 0.2, stackable: true, loot: { auto: 3, industrial: 2, scrap: 2, household: 1 } },
    'electrical_switch': { name: 'Villanykapcsoló', type: 'material', icon: '🔘', img: 'SURV-0854_electrical_switch', desc: 'Elektronikai alkatrész', weight: 0.16, stackable: true, loot: { utility: 3, household: 2, hardware: 2 } },
    'empty_jar': { name: 'Üres Befőttesüveg', type: 'material', icon: '🫙', img: 'SURV-0877_empty_glass_jar', desc: 'Tároláshoz, tartósításhoz', weight: 0.3, stackable: true, loot: { household: 5, kitchen: 3, farm: 2 } },
    'plastic_bottle': { name: 'Üres PET-palack', type: 'material', icon: '🧴', img: 'SURV-0879_empty_plastic_bottle', desc: 'Vízgyűjtéshez, szűréshez', weight: 0.05, stackable: true, loot: { household: 5, smallgoods: 4, scrap: 3, sport: 2 } },
    'gasoline_can': { name: 'Benzineskanna', type: 'material', icon: '⛽', img: 'SURV-0948_gasoline_jerrycan', desc: 'Üzemanyag generátorhoz, járműhöz', weight: 4, stackable: false, loot: { auto: 5, farm: 3 } },
    'machine_oil': { name: 'Gépolaj', type: 'material', icon: '🛢️', img: 'SURV-0961_machine_oil_bottle', desc: 'Kenőanyag gépekhez és fegyverekhez', weight: 0.5, stackable: true, loot: { auto: 5, industrial: 3, hardware: 2, farm: 2 } },
    'lamp_oil': { name: 'Lámpaolaj', type: 'material', icon: '🫗', img: 'SURV-0937_lamp_oil_bottle', desc: 'Petróleumlámpa üzemanyaga (3 óra)', weight: 0.5, stackable: true, loot: { household: 1, farm: 2, auto: 1, culture: 0.5 } },
    'matchbox': { name: 'Gyufásdoboz', type: 'material', icon: '🔥', img: 'SURV-0918_strike_anywhere_matchbox', desc: 'Tűzgyújtáshoz', weight: 0.05, stackable: true, lootCount: [1, 2], loot: { smallgoods: 6, household: 5, kitchen: 3 } },
    'aa_batteries': { name: 'AA Elempár', type: 'material', icon: '🔋', img: 'SURV-0991_aa_battery_pair', desc: 'Lámpákhoz, rádióhoz', weight: 0.05, stackable: true, lootCount: [1, 2], loot: { smallgoods: 6, household: 4, office: 3, hardware: 3 } },
    'candle': { name: 'Gyertya', type: 'tool', durability: 20, light: { fuel: null }, icon: '🕯️', img: 'SURV-1546_beeswax_taper_candle', desc: 'Halvány fényforrás: 20 percig ég, utána elfogy', weight: 0.1, stackable: true, lootCount: [1, 3], loot: { culture: 6, household: 4, cemetery: 5 } },

    // --- SZERSZÁMOK ÉS FELSZERELÉS ---
    'screwdriver': { name: 'Csavarhúzó', type: 'tool', durability: 50, icon: '🪛', img: 'SURV-1060_screwdriver_set', desc: 'Finomszerelési eszköz', weight: 0.4, stackable: false, loot: { hardware: 5, tools: 4, household: 2, auto: 2 } },
    'toolbox': { name: 'Szerszámosláda', type: 'tool', durability: 80, icon: '🧰', img: 'SURV-1351_hard_shell_tool_case', desc: 'Bármelyik alapszerszámot pótolja (kalapács, fogó, csavarhúzó, dugókulcs, multitool)', weight: 4, stackable: false, loot: { tools: 1.5, auto: 1, industrial: 1 } },
    'sewing_kit': { name: 'Varrókészlet', type: 'tool', durability: 20, icon: '🧵', img: 'SURV-1200_clothing_repair_patch_set', desc: 'Ruhák és táskák foltozásához', weight: 0.5, stackable: false, loot: { household: 3, smallgoods: 1 } },
    'gun_cleaning_kit': { name: 'Fegyverpucoló Készlet', type: 'tool', durability: 30, icon: '🧽', img: 'SURV-1376_canvas_hand_tool_roll', desc: 'Megakadályozza a fegyver besülését', weight: 0.8, stackable: false, loot: { police: 2, military: 2 } },
    'geiger_counter': { name: 'Geiger-Müller Számláló', type: 'tool', icon: '☢️', img: 'drawn_geiger_counter', desc: 'Méri a sugárzást a zónában', weight: 0.7, stackable: false, loot: { hazmat: 2, utility: 0.5 } },
    'flare': { name: 'Jelzőfény / Fáklya', type: 'tool', durability: 15, light: { fuel: null }, icon: '🚨', img: 'SURV-2156_distress_flare', desc: 'Erős vörös fény: 15 percig ég, utána elfogy', weight: 0.4, stackable: true, loot: { auto: 2, fire: 3, military: 2, smallgoods: 1 } },
    'claw_hammer': { name: 'Kalapács', type: 'tool', durability: 40, icon: '🔨', img: 'SURV-1016_claw_hammer', desc: 'Alap szerszám barkácsoláshoz', weight: 0.7, stackable: false, loot: { hardware: 5, tools: 4, household: 2 } },
    'pliers': { name: 'Kombinált Fogó', type: 'tool', durability: 40, icon: '🗜️', img: 'SURV-1057_combination_pliers', desc: 'Drótvágás, hajlítás', weight: 0.3, stackable: false, loot: { hardware: 4, tools: 4, auto: 3, utility: 2 } },
    'socket_wrench': { name: 'Dugókulcs-készlet', type: 'tool', durability: 60, icon: '🔧', img: 'SURV-1061_socket_wrench', desc: 'Csavarok és anyák szereléséhez', weight: 1.2, stackable: false, loot: { auto: 3, tools: 2 } },
    'pipe_wrench': { name: 'Csőfogó', type: 'tool', durability: 60, icon: '🔧', img: 'SURV-1062_pipe_wrench', desc: 'Csövek és szelepek szereléséhez', weight: 1.5, stackable: false, loot: { utility: 3, hardware: 2 } },
    'bolt_cutters': { name: 'Csapszegvágó', type: 'tool', durability: 30, icon: '✂️', img: 'SURV-1012_bolt_cutters', desc: 'Láncok, lakatok és kerítések átvágásához. Bekerített ipari helyeket (raktár, gyár, roncstelep, vasút, vízmű, trafóház) 40 méterrel messzebbről is átkutathatsz vele, ha gyalog jöttél (nem a menedéked mellől). Kerítésvágásonként kopik.', weight: 2.5, stackable: false, loot: { hardware: 1.5, tools: 1, fire: 1, warehouse: 1 } },
    'tin_snips': { name: 'Lemezvágó Olló', type: 'tool', durability: 40, icon: '✂️', img: 'SURV-1011_tin_snips', desc: 'Fémlemezek vágásához', weight: 0.5, stackable: false, loot: { hardware: 3, tools: 2 } },
    'bow_saw': { name: 'Keretes Fűrész', type: 'tool', durability: 30, icon: '🪚', img: 'SURV-1003_bow_saw', desc: 'Fa vágásához', weight: 1, stackable: false, loot: { hardware: 2, farm: 2 } },
    'folding_shovel': { name: 'Összecsukható Ásó', type: 'weapon', slot: 'melee', tier: 1, dmg: 12, icon: '🪏', img: 'SURV-1033_compact_folding_shovel', desc: 'Tier 1 - Katonai gyalogsági ásó, élezett éllel (+12 Sebzés)', weight: 1.5, stackable: false, loot: { military: 2, auto: 1, sport: 0.5 } },
    'shovel': { name: 'Ásó', type: 'weapon', slot: 'melee', tier: 1, dmg: 14, icon: '🪏', img: 'SURV-1031_round_point_shovel', desc: 'Tier 1 - Nehéz, de nagyot üt (+14 Sebzés)', weight: 2, stackable: false, loot: { farm: 4, hardware: 2, cemetery: 3 } },
    'pickaxe': { name: 'Csákány', type: 'weapon', slot: 'melee', tier: 2, dmg: 18, icon: '⛏️', img: 'SURV-1037_pickaxe', desc: 'Tier 2 - Lassú, de nagyot üt (+18 Sebzés)', weight: 3, stackable: false, loot: { industrial: 1.5, farm: 1, hardware: 1 } },
    'multitool': { name: 'Zsebszerszám (Multitool)', type: 'tool', durability: 25, icon: '🛠️', img: 'SURV-1096_pocket_multi_tool', desc: 'Sok kis szerszám egyben', weight: 0.3, stackable: false, loot: { smallgoods: 1.5, sport: 1, auto: 1, military: 1 } },
    'grappling_hook': { name: 'Mászóhorog', type: 'tool', icon: '🪝', img: 'SURV-1089_grappling_hook', desc: 'Mászáshoz és kötélhez', weight: 1.5, stackable: false, loot: { fire: 1, sport: 0.5 } },
    'hand_riveter': { name: 'Popszegecselő', type: 'tool', durability: 40, icon: '🔩', img: 'SURV-1063_hand_riveter', desc: 'Lemezek összeszegecseléséhez', weight: 0.6, stackable: false, loot: { hardware: 2, auto: 1 } },
    'lockpick': { name: 'Álkulcs Készlet', type: 'tool', durability: 15, passive: true, icon: '🔑', img: 'SURV-2264_lock_pick_set', desc: 'Ha nálad van, a zárt szekrényeket is kinyitod: ritkábban üres az épület (kopik)', weight: 0.1, stackable: false, loot: { police: 1, household: 0.3 } },
    'flashlight': { name: 'Elemlámpa', type: 'tool', durability: 120, light: { fuel: 'aa_batteries' }, icon: '🔦', img: 'SURV-1526_aluminum_hand_flashlight', desc: 'Elemes fényforrás: 2 óra / elempár', weight: 0.3, stackable: false, loot: { household: 3, auto: 2, police: 2, fire: 2, smallgoods: 2 } },
    'torch': { name: 'Fáklya', type: 'tool', durability: 30, light: { fuel: null }, icon: '🔥', img: 'SURV-1542_oil_soaked_rag_torch', desc: 'Fényforrás, 30 percig ég, utána elfogy', weight: 0.4, stackable: false, loot: { household: 0.5, culture: 0.5 } },
    'headlamp': { name: 'Fejlámpa', type: 'tool', durability: 180, light: { fuel: 'aa_batteries' }, icon: '🔦', img: 'SURV-1533_headlamp', desc: 'Elemes fényforrás: 3 óra / elempár', weight: 0.15, stackable: false, loot: { sport: 2, hardware: 2, industrial: 1 } },
    'led_lantern': { name: 'Akkus LED Lámpás', type: 'tool', durability: 240, light: { fuel: 'aa_batteries' }, icon: '🏮', img: 'SURV-1519_rechargeable_led_lantern', desc: 'Elemes fényforrás: 4 óra / elempár', weight: 0.8, stackable: false, loot: { sport: 1, household: 1 } },
    'kerosene_lantern': { name: 'Petróleumlámpa', type: 'tool', durability: 180, light: { fuel: 'lamp_oil' }, icon: '🏮', img: 'SURV-1511_kerosene_hurricane_lantern', desc: 'Olajjal ég: 3 óra / palack lámpaolaj', weight: 1, stackable: false, loot: { farm: 2, household: 1, culture: 1 } },
    'binoculars': { name: 'Távcső', type: 'tool', passive: true, icon: '🔭', img: 'SURV-2116_field_binoculars', desc: 'Ha nálad van, a többi játékost 300 m-ről is látod (150 helyett)', weight: 0.7, stackable: false, loot: { military: 1.5, police: 1, sport: 0.5 } },
    'pocket_compass': { name: 'Zsebiránytű', type: 'tool', passive: true, icon: '🧭', img: 'SURV-2102_pocket_compass', desc: 'Ha nálad van: +10% XP gyaloglásért', weight: 0.1, stackable: false, loot: { military: 1.5, sport: 1, smallgoods: 0.5 } },
    'topo_map': { name: 'Topográfiai Térkép', type: 'tool', passive: true, icon: '🗺️', img: 'SURV-2126_topographic_map', desc: 'Kiegészítőként: +10% XP gyaloglásért, és koordinátákat jelölhetsz rajta (pl. a rádióból hallott vörös zónát); a pontok megjelennek a térképeden', weight: 0.1, stackable: true, loot: { office: 2, military: 1.5, smallgoods: 1 } },
    'rescue_whistle': { name: 'Mentősíp', type: 'tool', passive: true, icon: '📯', img: 'SURV-2152_rescue_whistle', desc: 'Ha nálad van, a menekülés mindig sikerül', weight: 0.02, stackable: true, loot: { sport: 2, fire: 1 } },
    'rescue_strobe': { name: 'Mentő Villogó', type: 'tool', durability: 90, light: { fuel: 'aa_batteries' }, icon: '🚨', img: 'SURV-2158_rescue_strobe', desc: 'Villogó fényforrás: 1,5 óra / elempár', weight: 0.2, stackable: false, loot: { fire: 1, military: 0.5 } },
    'thermos': { name: 'Termosz', type: 'tool', passive: true, icon: '🧉', img: 'SURV-0205_insulated_thermos_canteen', desc: 'Ha nálad van, az italok 25%-kal jobban oltják a szomjat', weight: 0.6, stackable: false, loot: { kitchen: 1.5, household: 1, office: 1 } },
    'straw_filter': { name: 'Szívószálas Vízszűrő', type: 'tool', durability: 15, icon: '🥤', img: 'SURV-0255_straw_water_filter', desc: 'Koszos víz szűréséhez (a betegség egy későbbi frissítésben jön)', weight: 0.1, stackable: false, loot: { sport: 1, hazmat: 1, military: 0.5 } },
    'power_bank': { name: 'Napelemes Powerbank', type: 'tool', durability: 10, passive: true, icon: '🔋', img: 'SURV-0999_solar_charged_power_bank', desc: 'Egy lemerült elemes lámpát teljesen feltölt. Koppints a lámpára és „Powerbankkal”, vagy húzd rá a powerbankot. 10 töltésre elég.', weight: 0.3, stackable: false, loot: { office: 2, smallgoods: 1.5, household: 1 } },
    'ferro_rod': { name: 'Tűzgyújtó Rúd', type: 'tool', durability: 40, icon: '✨', img: 'SURV-0920_ferrocerium_rod', desc: 'Gyufa helyett tüzet gyújt (40 használat)', weight: 0.1, stackable: false, loot: { sport: 1, military: 1, smallgoods: 0.5 } },

    // --- FEGYVER-MODOK ---
    'scope_lens': { name: 'Kopott Távcső Lencse', type: 'mod', icon: '🔭', img: 'SURV-2123_magnifying_lens', desc: 'Optika alap fegyverekre', weight: 0.3, stackable: true, loot: { police: 0.5, military: 1, culture: 0.3 } },
    'copper_wire': { name: 'Rézdrót Tekercs', type: 'mod', icon: '⚡', img: 'SURV-0776_copper_wire_coil', desc: 'Elektromos modokhoz', weight: 0.3, stackable: true, loot: { utility: 5, industrial: 3, hardware: 3 } },
    'chemical_solvent': { name: 'Vegyi Oldószer', type: 'mod', icon: '🧪', img: 'SURV-0987_isopropyl_alcohol_flask', desc: 'Tisztításhoz és robbanóanyaghoz', weight: 0.5, stackable: true, loot: { hardware: 3, industrial: 3, hospital: 1, hazmat: 2 } },
    'gear_wheel': { name: 'Acél Fogaskerék', type: 'mod', icon: '⚙️', img: 'SURV-0821_spur_gear', desc: 'Mechanikus tuning alkatrész', weight: 0.6, stackable: true, loot: { industrial: 3, auto: 2, scrap: 2 } },

    // --- MENEDÉK ÉPÍTÉSE (v0.1.12): a falakhoz, a barikádhoz, az ajtókhoz és a raktárhoz ---
    'split_timber': { name: 'Hasított Fa Köteg', type: 'material', icon: '🪵', img: 'SURV-2239_split_timber_supply_bundle', desc: 'Fűrésszel deszkára és gerendára vágható', weight: 4, stackable: true, lootCount: [1, 2], loot: { farm: 4, hardware: 2, warehouse: 2 } },
    'wall_planks': { name: 'Deszkacsomag', type: 'material', icon: '🪵', img: 'SURV-1913_wall_plank_bundle', desc: 'Falakhoz, ajtóhoz, ládához', weight: 3, stackable: true, loot: { hardware: 4, warehouse: 3, farm: 2, industrial: 1 } },
    'timber_beam': { name: 'Gerenda', type: 'material', icon: '🪵', img: 'SURV-1907_wall_stud', desc: 'A falak váza, karóhoz is jó', weight: 3, stackable: true, loot: { hardware: 3, warehouse: 2, farm: 2, industrial: 1 } },
    'palisade_stake': { name: 'Kihegyezett Karó', type: 'material', icon: '🪵', img: 'SURV-1918_palisade_stake', desc: 'Fa barikádhoz', weight: 1.5, stackable: true, loot: { farm: 1 } },
    'plywood_panel': { name: 'Rétegelt Lemez', type: 'material', icon: '🟫', img: 'SURV-1956_plywood_wall_panel', desc: 'Ablakok bedeszkázásához', weight: 3, stackable: true, loot: { hardware: 4, warehouse: 3, industrial: 1 } },
    'storm_shutter': { name: 'Viharzsalu', type: 'material', icon: '🪟', img: 'SURV-1954_hinged_storm_shutter', desc: 'Zárható ablaktábla a barikádhoz', weight: 3, stackable: true, loot: { hardware: 1 } },
    'plank_door': { name: 'Deszkaajtó', type: 'material', icon: '🚪', img: 'SURV-1946_plank_cabin_door', desc: 'A menedék deszkafalának ajtaja (Falak → Deszkafalak)', weight: 6, stackable: true },
    'corrugated_sheet': { name: 'Hullámlemez', type: 'material', icon: '⬜', img: 'SURV-1939_corrugated_metal_roofing', desc: 'Fém barikádhoz, falpanelhez', weight: 4, stackable: true, loot: { scrap: 4, industrial: 3, farm: 2, warehouse: 2, auto: 1 } },
    'corrugated_wall_panel': { name: 'Hullámlemez Falpanel', type: 'material', icon: '⬜', img: 'SURV-1962_corrugated_metal_wall_panel', desc: 'A fém falak eleme', weight: 6, stackable: true },
    'reinforced_door': { name: 'Megerősített Ajtó', type: 'material', icon: '🚪', img: 'SURV-1947_reinforced_shelter_door', desc: 'Lemezzel borított ajtó a fém falakhoz', weight: 12, stackable: true },
    'sliding_bolt': { name: 'Tolózár', type: 'material', icon: '🔩', img: 'SURV-1950_sliding_door_bolt', desc: 'Ajtók belső zárásához', weight: 0.4, stackable: true, loot: { hardware: 5, warehouse: 1, tools: 1 } }, // v0.1.91: gyakoribb (a menedékhez kell)
    'supply_crate': { name: 'Fa Ellátmányláda', type: 'material', icon: '📦', img: 'SURV-2201_wooden_supply_crate', desc: 'A menedék raktárának bővítéséhez', weight: 5, stackable: true, loot: { warehouse: 1, military: 0.5 } },
    'shelter_kit': { name: 'Menedékalapító Csomag', type: 'material', icon: '🏚', img: 'SURV-2240_shelter_material_bundle', desc: 'Ezzel tehetsz egy épületet a menedékeddé (elfogy)', weight: 6, stackable: true, loot: { warehouse: 0.5, military: 0.3 } },
    'iron_banded_chest': { name: 'Vasalt Láda', type: 'material', icon: '🧰', img: 'SURV-2202_iron_banded_chest', desc: 'Erős láda a raktár második bővítéséhez', weight: 8, stackable: true, loot: { military: 0.3 } },

    // --- LŐSZER ---
    'ammo_9mm': { name: '9x19mm Parabellum', type: 'ammo', icon: '🔸', img: 'drawn_ammo_9mm', desc: 'Pisztoly lőszer', ammoType: 'ammo_9mm', weight: 0.02, stackable: true, lootCount: [5, 15], loot: { police: 5, military: 3 } },
    'ammo_762': { name: '7.62x39mm Katonai Lőszer', type: 'ammo', icon: '🔸', img: 'drawn_ammo_762', desc: 'AK lőszer', ammoType: 'ammo_762', weight: 0.03, stackable: true, lootCount: [5, 15], loot: { military: 4, police: 0.5 } },
    'ammo_556': { name: '5.56x45mm NATO', type: 'ammo', icon: '🔸', img: 'drawn_ammo_556', desc: 'M4 lőszer', ammoType: 'ammo_556', weight: 0.03, stackable: true, lootCount: [5, 15], loot: { military: 1.5 } },
    'ammo_buckshot': { name: '12 Gauge Sörét', type: 'ammo', icon: '🔸', img: 'drawn_ammo_buckshot', desc: 'Sörétes töltény', ammoType: 'ammo_buckshot', weight: 0.05, stackable: true, lootCount: [4, 10], loot: { police: 2, farm: 2 } },
    'ammo_sniper': { name: '7.62x54mmR Mesterlövész', type: 'ammo', icon: '🔸', img: 'drawn_ammo_sniper', desc: 'SVD / Vadászpuska lőszer', ammoType: 'ammo_sniper', weight: 0.04, stackable: true, lootCount: [3, 8], loot: { military: 1, farm: 0.5 } },
    'arrow': { name: 'Nyílvessző', type: 'ammo', icon: '➶', img: 'SURV-1620_bodkin_arrow', desc: 'Íjhoz. Lövés után gyakran visszaszedhető', ammoType: 'arrow', recover: { key: 'arrow', chance: 0.5 }, weight: 0.05, stackable: true, lootCount: [3, 8], loot: { sport: 2, farm: 1 } },
    'empty_casing': { name: 'Üres Hüvely', type: 'material', icon: '🥉', img: 'drawn_empty_casing', desc: 'Lövés után összeszedett hüvely, újratöltéshez', weight: 0.01, stackable: true, lootCount: [3, 8], loot: { police: 2, military: 3 } },

    // ===== v0.1.35: MAGYAROS ÉLELEM, ITAL, ORVOSSÁG =====
    'teli_szalami': { name: 'Téli Szalámi Rúd', type: 'food', icon: '🥫', img: 'new/teli_szalami', desc: '+45 Étel. Sokáig eláll', effects: { hunger: 45 }, weight: 0.4, stackable: true, loot: { grocery: 2, smallgoods: 1.5, household: 1, kitchen: 1 } },
    'lecso_jar': { name: 'Lecsós Befőttesüveg', type: 'food', icon: '🥫', img: 'new/lecso_jar', desc: '+35 Étel, +10 Víz. Az üveg megmarad', effects: { hunger: 35, thirst: 10 }, leaves: 'empty_jar', weight: 0.7, stackable: true, loot: { household: 2, kitchen: 2, farm: 1.5 } },
    'pogacsa': { name: 'Tepertős Pogácsa', type: 'food', icon: '🥫', img: 'new/pogacsa', desc: '+20 Étel', effects: { hunger: 20 }, weight: 0.1, stackable: true, lootCount: [2, 5], loot: { grocery: 2, kitchen: 1.5, smallgoods: 1 } },
    'kolbasz': { name: 'Házi Füstölt Kolbász', type: 'food', icon: '🥫', img: 'new/kolbasz', desc: '+40 Étel', effects: { hunger: 40 }, weight: 0.4, stackable: true, loot: { farm: 3, household: 1, kitchen: 1 } },
    'paprika_string': { name: 'Szárított Paprikafüzér', type: 'food', icon: '🥫', img: 'new/paprika_string', desc: '+10 Étel, +5 Energia (csíp!)', effects: { hunger: 10, fatigue: -5 }, weight: 0.2, stackable: true, loot: { farm: 2.5, household: 1 } },
    'pickled_cucumber': { name: 'Kovászos Uborka', type: 'food', icon: '🥫', img: 'new/pickled_cucumber', desc: '+15 Étel, +15 Víz. Az üveg megmarad', effects: { hunger: 15, thirst: 15 }, leaves: 'empty_jar', weight: 0.8, stackable: true, loot: { household: 1.5, kitchen: 1.5, farm: 1 } },
    'lentil_can': { name: 'Lencsefőzelék Konzerv', type: 'food', icon: '🥫', img: 'new/lentil_can', desc: '+45 Étel. Újévkor szerencsét hoz', effects: { hunger: 45 }, leaves: 'empty_can', weight: 0.5, stackable: true, loot: { grocery: 2, smallgoods: 1, military: 0.5 } },
    'instant_noodles': { name: 'Instant Tészta', type: 'food', icon: '🥫', img: 'new/instant_noodles', desc: '+25 Étel', effects: { hunger: 25 }, weight: 0.1, stackable: true, loot: { grocery: 3, smallgoods: 3, office: 1 } },
    'bodza_syrup': { name: 'Házi Bodzaszörp', type: 'drink', icon: '🥃', img: 'new/bodza_syrup', desc: '+35 Víz', effects: { thirst: 35 }, weight: 0.6, stackable: true, loot: { household: 2, farm: 2, kitchen: 1 } },
    'iso_drink': { name: 'Nyúlcipő Izoital', type: 'drink', icon: '🥃', img: 'new/iso_drink', desc: '+40 Víz, +10 Energia', effects: { thirst: 40, fatigue: -10 }, weight: 0.5, stackable: true, loot: { sport: 3, smallgoods: 2, drinks: 2 } },
    'zona_keseru': { name: 'Zóna-Keserű', type: 'drink', icon: '🥃', img: 'new/zona_keseru', desc: '+10 Víz, +8 Élet. Gyógynövényes gyomorkeserű', effects: { thirst: 10, hp: 8 }, weight: 0.5, stackable: true, loot: { drinks: 2, household: 1, culture: 0.5 } },
    'forest_mushrooms': { name: 'Erdei Gomba', type: 'food', icon: '🥫', img: 'new/forest_mushrooms', desc: '+12 Étel. Nyersen is ehető (ezek legalábbis)', effects: { hunger: 12 }, weight: 0.2, stackable: true, loot: { farm: 1.5, cemetery: 1 } },
    'splint': { name: 'Sínrögzítő', type: 'medicine', icon: '🩹', img: 'new/splint', desc: '+30 Élet', effects: { hp: 30 }, weight: 0.3, stackable: true, loot: { medical: 2, hospital: 2, fire: 1.5, sport: 0.5 } },
    'vitamin_pills': { name: 'Vitamintabletta', type: 'medicine', icon: '💊', img: 'new/vitamin_pills', desc: '+10 Élet, +15 Energia', effects: { hp: 10, fatigue: -15 }, weight: 0.05, stackable: true, loot: { medical: 3, household: 1.5, sport: 1 } },
    'burn_ointment': { name: 'Égési Kenőcs', type: 'medicine', icon: '💊', img: 'new/burn_ointment', desc: '+25 Élet', effects: { hp: 25 }, weight: 0.1, stackable: true, loot: { medical: 2, hospital: 1.5, fire: 2 } },
    'adrenaline_shot': { name: 'Adrenalin Injekció', type: 'medicine', icon: '💊', img: 'new/adrenaline_shot', desc: '+40 Élet, +30 Energia', effects: { hp: 40, fatigue: -30 }, weight: 0.05, stackable: true, loot: { hospital: 0.6, military: 0.4, medical: 0.3 } },
    // ===== v0.1.35: ESZKÖZÖK, ALAPANYAGOK, ÉRTÉKEK, ÉRDEKESSÉGEK =====
    'whetstone': { name: 'Fenőkő', type: 'material', icon: '🪨', img: 'new/whetstone', desc: 'Pengék élezéséhez és barkácsoláshoz', weight: 0.3, stackable: true, loot: { hardware: 2, farm: 1.5, kitchen: 1 } },
    'blowtorch': { name: 'Forrasztólámpa', type: 'tool', icon: '🔥', img: 'new/blowtorch', desc: 'Műhelyben fém munkákhoz (kopik)', durability: 30, wear: true, weight: 0.8, stackable: false, loot: { hardware: 1, industrial: 1, auto: 0.6 } },
    'car_battery': { name: 'Autóakkumulátor', type: 'material', icon: '🔋', img: 'new/car_battery', desc: 'Nehéz, de értékes: szétszedve ólom, drót', weight: 12, stackable: false, loot: { auto: 3, industrial: 0.8 } },
    'solar_panel': { name: 'Kis Napelem', type: 'material', icon: '⚡', img: 'new/solar_panel', desc: 'Barkácsoláshoz: drótot és elektronikát ad', weight: 1.5, stackable: false, loot: { utility: 1, household: 0.4, sport: 0.4 } },
    'gas_canister': { name: 'Gázpalack (kicsi)', type: 'material', icon: '🛢', img: 'new/gas_canister', desc: 'Kempingfőzőhöz és barkácsoláshoz', weight: 0.4, stackable: true, loot: { sport: 2, household: 1, hardware: 1 } },
    'camping_stove': { name: 'Kempingfőző', type: 'tool', icon: '🔥', img: 'new/camping_stove', desc: 'Ha nálad van, főzéshez és forraláshoz nem kell tüzet gyújtani (kopik)', durability: 25, wear: true, weight: 0.9, stackable: false, loot: { sport: 1.2, household: 0.4 } },
    'sleeping_bag': { name: 'Nordvarg Hálózsák', type: 'tool', passive: true, icon: '🏕', img: 'new/sleeping_bag', desc: 'Ha nálad van, a szabadban is gyorsabban pihensz (1,5×)', weight: 1.6, stackable: false, loot: { sport: 1.5, military: 0.8, household: 0.4 } },
    'glue': { name: 'Pillanatragasztó', type: 'material', icon: '🧪', img: 'new/glue', desc: 'Barkácsoláshoz', weight: 0.05, stackable: true, loot: { office: 2, hardware: 2, household: 1.5 } },
    'zip_ties': { name: 'Gyorskötöző', type: 'material', icon: '🪢', img: 'new/zip_ties', desc: 'Barkácsoláshoz', weight: 0.05, stackable: true, lootCount: [2, 6], loot: { hardware: 2.5, utility: 2, police: 1, industrial: 1 } },
    'kevlar_fabric': { name: 'Kevlárszövet', type: 'material', icon: '🧵', img: 'new/kevlar_fabric', desc: 'Golyóálló ruhák és kesztyűk alapanyaga', weight: 0.4, stackable: true, loot: { military: 1, police: 0.8, industrial: 0.3 } },
    'gold_bar': { name: 'Kis Aranytömb', type: 'valuable', icon: '💎', img: 'new/gold_bar', desc: 'Nagy érték a kereskedőknél', weight: 0.25, stackable: true, loot: { valuables: 0.4, military: 0.05 } },
    'pocket_watch': { name: 'Antik Zsebóra', type: 'valuable', icon: '💎', img: 'new/pocket_watch', desc: 'Láncos, kattogó régiség', weight: 0.1, stackable: true, loot: { valuables: 2, culture: 1, cemetery: 0.5, household: 0.2 } },
    'war_medal': { name: 'Régi Kitüntetés', type: 'valuable', icon: '🎖', img: 'new/war_medal', desc: 'Egy rég elfeledett hős érme', weight: 0.05, stackable: true, loot: { culture: 1.5, cemetery: 1, military: 0.5, household: 0.2 } },
    'message_bottle': { name: 'Palackposta', type: 'curio', special: 'bottle', icon: '📜', img: 'new/message_bottle', desc: 'Egy üzenet valakitől a Zónából. Nyisd ki: néha egy kis ajándék is lapul benne', weight: 0.4, stackable: true, loot: { farm: 0.4, household: 0.3, culture: 0.4, cemetery: 0.4 } },
    'map_piece': { name: 'Kincses Térkép Darabja', type: 'curio', icon: '🗺', img: 'new/map_piece', desc: 'Négy darabból összeáll egy kincses térkép (Barkács → Eszközök)', weight: 0.02, stackable: true, loot: { culture: 0.6, cemetery: 0.6, household: 0.2, office: 0.2, military: 0.2 } },
    'treasure_map': { name: 'Kincses Térkép', type: 'curio', special: 'treasure', icon: '🗺', img: 'new/treasure_map', desc: 'Kövesd: egy régi túlélő rejtekhelye. Nyisd ki, és megtalálod, amit hagyott', weight: 0.05, stackable: true },
    // ===== v0.1.35: SZILVESZTER (csak dec. 31. – jan. 1. között esik) =====
    'firework_rocket': { name: 'Tűzijáték Rakéta', type: 'event', special: 'firework', icon: '💥', img: 'new/firework_rocket', desc: 'Lődd fel! A közelben (3 km) mindenki látja a térképen', weight: 0.3, stackable: true, eventLoot: { household: 1.5, smallgoods: 2, grocery: 1, sport: 1 } },
    'firework_battery': { name: 'Tűzijáték Telep', type: 'event', special: 'firework', big: true, icon: '💥', img: 'new/firework_battery', desc: 'Nagy, színes tűzijáték-sorozat. A közelben (3 km) mindenki látja', weight: 1.2, stackable: true, eventLoot: { smallgoods: 0.6, household: 0.3, warehouse: 0.5 } },
    'sparkler': { name: 'Csillagszóró', type: 'event', special: 'sparkler', icon: '✨', img: 'new/sparkler', desc: 'Gyújtsd meg: szikrázik, és egy kicsit jobb kedved lesz (+10 Energia)', weight: 0.02, stackable: true, eventLoot: { household: 2, smallgoods: 2, grocery: 1 } },
    'champagne': { name: 'Zónai Pezsgő', type: 'drink', icon: '🥃', img: 'new/champagne', desc: '+20 Víz, +15 Energia. Koccintásra!', effects: { thirst: 20, fatigue: -15 }, weight: 0.9, stackable: true, eventLoot: { drinks: 3, grocery: 1, household: 0.8 } },
    'lucky_pig': { name: 'Szerencsemalac Persely', type: 'curio', special: 'piggy', icon: '🥫', img: 'new/lucky_pig', desc: 'Újévi szerencsemalac. Törd fel: aprópénz és egy kis szerencse lapul benne', weight: 0.4, stackable: true, eventLoot: { household: 1.2, smallgoods: 1, grocery: 0.5 } },
    'chimney_sweep': { name: 'Kéményseprő Figura', type: 'curio', passive: true, icon: '🍀', img: 'new/chimney_sweep', desc: 'Szerencsehozó: ha nálad van, kicsivel több eséllyel találsz valamit', weight: 0.05, stackable: false, sellValue: 4, eventLoot: { household: 0.5, culture: 0.6, smallgoods: 0.3 } }, // v0.2.1: a fölösleg eladható
    'party_hat': { name: 'Szilveszteri Csákó', type: 'helmet', tier: 1, icon: '🎉', img: 'new/party_hat', desc: 'Szilveszteri emlék (+1 Véd.)', def: 1, hpBonus: 1, weight: 0.05, stackable: false, sellValue: 3, eventLoot: { household: 0.2, smallgoods: 0.2 } }, // v0.2.1: ritkábban esik, és eladható
    'party_horn': { name: 'Szilveszteri Duda', type: 'curio', special: 'horn', icon: '🎉', img: 'new/party_horn', desc: 'Fújd meg! (A közelben mindenki hallja)', weight: 0.02, stackable: true, eventLoot: { household: 1, smallgoods: 1.5 } },
    // ===== v0.1.41: TEMPLOM, MÚZEUM, TEMETŐ, STRAND =====
    'votive_candle': { name: 'Mécses', type: 'material', icon: '🕯', img: 'new/votive_candle', desc: 'Pici fény egy üvegben. Barkácsoláshoz (viasz, kanóc)', weight: 0.1, stackable: true, lootCount: [1, 3], loot: { church: 3, cemetery: 3 } },
    'church_cross': { name: 'Aranyozott Feszület', type: 'valuable', icon: '💎', img: 'new/church_cross', desc: 'Régi, aranyozott kereszt. Értékes a kereskedőknél', weight: 0.4, stackable: true, loot: { church: 1.5, museum: 0.3 } },
    'collection_box': { name: 'Templomi Persely', type: 'curio', special: 'coinbox', icon: '🪙', img: 'new/collection_box', desc: 'Lezárt fa persely. Feltörve aprópénz van benne', weight: 0.8, stackable: true, loot: { church: 1.2 } },
    'communion_wine': { name: 'Miseboros Palack', type: 'drink', icon: '🥃', img: 'new/communion_wine', desc: '+20 Víz, +5 Energia', effects: { thirst: 20, fatigue: -5 }, weight: 0.8, stackable: true, loot: { church: 2, kitchen: 0.2 } },
    'bayonet': { name: 'Régi Szurony', type: 'weapon', slot: 'melee', tier: 2, icon: '🗡', img: 'new/bayonet', desc: 'Tier 2 - Közelharci fegyver (+16 Sebzés). Múzeumi darab, de még éles', dmg: 16, weight: 0.4, stackable: false, loot: { museum: 2, military: 0.4 } },
    'knight_helmet': { name: 'Lovagi Sisak', type: 'helmet', tier: 3, icon: '🪖', img: 'new/knight_helmet', desc: 'Tier 3 (+9 Véd.). Nehéz, de régen is bevált', def: 9, hpBonus: 6, weight: 3.2, stackable: false, loot: { museum: 0.8 } },
    'ancient_coin': { name: 'Római Érme', type: 'valuable', icon: '🪙', img: 'new/ancient_coin', desc: 'Kopott ezüst érme egy császár arcával', weight: 0.01, stackable: true, loot: { museum: 2.5, cemetery: 0.4, farm: 0.1 } },
    'porcelain_vase': { name: 'Festett Porcelánváza', type: 'valuable', icon: '💎', img: 'new/porcelain_vase', desc: 'Kézzel festett, csodával határos módon egyben maradt', weight: 1.2, stackable: false, loot: { museum: 1.5, valuables: 0.3, household: 0.05 } },
    'grave_lantern': { name: 'Sírlámpás', type: 'tool', light: { fuel: 'votive_candle' }, icon: '🏮', img: 'new/grave_lantern', desc: 'Éjjeli fény: mécsessel ég (kb. 60 perc)', durability: 60, weight: 0.6, stackable: false, loot: { cemetery: 1.5, culture: 0.4 } },
    'rusty_cross': { name: 'Rozsdás Vaskereszt', type: 'material', icon: '⚙', img: 'new/rusty_cross', desc: 'Kidőlt sírkereszt. Szétszedve fémhulladék', weight: 3, stackable: false, loot: { cemetery: 2 } },
    'wreath': { name: 'Elszáradt Koszorú', type: 'material', icon: '🌿', img: 'new/wreath', desc: 'Drót és száraz ágak. Szétszedve drót és tűzifa', weight: 1.25, stackable: false, loot: { cemetery: 2 } },
    'beach_towel': { name: 'Strandtörölköző', type: 'material', icon: '🧻', img: 'new/beach_towel', desc: 'Nagy, puha anyag: kötszernek, rongynak jó', weight: 0.5, stackable: true, loot: { beach: 3, sport: 0.4, household: 0.4 } },
    'sunscreen': { name: 'Naptej', type: 'medicine', icon: '🧴', img: 'new/sunscreen', desc: '+5 Élet. Nyáron aranyat ér', effects: { hp: 5 }, weight: 0.2, stackable: true, loot: { beach: 3, sport: 0.5, smallgoods: 0.5, medical: 0.5 } },
    'inflatable_ring': { name: 'Úszógumi', type: 'curio', icon: '🏊', img: 'new/inflatable_ring', desc: 'Egy rég elmúlt nyár emléke. Szétszedve műanyag', weight: 0.3, stackable: false, loot: { beach: 2 } },
    'cooler_bag': { name: 'Hűtőtáska', type: 'backpack', tier: 1, icon: '🎒', img: 'new/cooler_bag', desc: 'Tier 1 (+8 hely, +4 kg). Vállon hordható', bonusSlots: 8, maxWeightBonus: 4, weight: 0.7, stackable: false, loot: { beach: 1.5, sport: 0.3, household: 0.3 } },
    'lifeguard_tube': { name: 'Mentőbója', type: 'curio', icon: '🏊', img: 'new/lifeguard_tube', desc: 'Piros-fehér mentőbója kötéllel. Szétszedve kötél', weight: 1, stackable: false, loot: { beach: 1.2 } },
    // ===== v0.1.41: FARM ÉS KONYHA (nyers hús, a vadászat alapjai) =====
    'raw_pork': { name: 'Nyers Disznóhús', type: 'food', icon: '🥩', img: 'new/raw_pork', desc: '+8 Étel, -4 Élet nyersen. Süsd meg! (Barkács)', effects: { hunger: 8, hp: -4 }, weight: 0.6, stackable: true, loot: { farm: 2, kitchen: 1 } },
    'raw_chicken': { name: 'Nyers Csirke', type: 'food', icon: '🍖', img: 'new/raw_chicken', desc: '+6 Étel, -5 Élet nyersen. Süsd meg, vagy főzz belőle paprikást, pörköltet, levest (Barkács → Konyha)', effects: { hunger: 6, hp: -5 }, weight: 0.5, stackable: true, loot: { farm: 2.5, kitchen: 1 } },
    'raw_mutant_meat': { name: 'Nyers Mutánshús', type: 'food', icon: '🥩', img: 'new/raw_mutant_meat', desc: '+5 Étel, -8 Élet nyersen. Megsütve már jobb', effects: { hunger: 5, hp: -8 }, weight: 0.7, stackable: true, loot: { farm: 1.5 } },
    'eggs': { name: 'Tojás', type: 'food', icon: '🥫', img: 'new/eggs', desc: '+5 Étel nyersen. Sütve sokkal jobb', effects: { hunger: 5 }, weight: 0.1, stackable: true, lootCount: [2, 6], loot: { farm: 3, kitchen: 0.8 } },
    'fresh_milk': { name: 'Kanna Tej', type: 'drink', icon: '🫙', img: 'new/fresh_milk', desc: '+20 Víz, +8 Étel', effects: { thirst: 20, hunger: 8 }, weight: 1, stackable: true, loot: { farm: 2 } },
    'lard': { name: 'Bödön Zsír', type: 'material', icon: '🫙', img: 'new/lard', desc: 'Sütéshez és tartósításhoz', weight: 0.5, stackable: true, loot: { farm: 1.5, kitchen: 1, household: 0.3 } },
    'salt': { name: 'Konyhasó', type: 'material', icon: '🫙', img: 'new/salt', desc: 'Hús tartósításához', weight: 0.5, stackable: true, loot: { kitchen: 2, grocery: 1.5, household: 0.6, farm: 0.5 } },
    'roast_pork': { name: 'Sült Hús', type: 'food', icon: '🍖', img: 'new/roast_pork', desc: '+40 Étel', effects: { hunger: 40 }, weight: 0.5, stackable: true },
    'fried_eggs': { name: 'Rántotta', type: 'food', icon: '🍲', img: 'new/fried_eggs', desc: '+28 Étel', effects: { hunger: 28 }, weight: 0.3, stackable: true },
    'cured_meat': { name: 'Sózott Szárított Hús', type: 'food', icon: '🥓', img: 'new/cured_meat', desc: '+35 Étel. Sokáig eláll', effects: { hunger: 35 }, weight: 0.3, stackable: true },
    // ===== v0.1.41: GYÓGYSZERTÁR ÉS KÓRHÁZ =====
    'strong_painkiller': { name: 'Erős Fájdalomcsillapító', type: 'medicine', icon: '💊', img: 'new/strong_painkiller', desc: '+30 Élet, +10 Energia', effects: { hp: 30, fatigue: -10 }, weight: 0.05, stackable: true, loot: { medical: 1.5, hospital: 1.5 } },
    'blood_bag': { name: 'Vérkonzerv', type: 'medicine', icon: '🩸', img: 'new/blood_bag', desc: '+60 Élet', effects: { hp: 60 }, weight: 0.5, stackable: true, loot: { hospital: 0.8 } },
    'saline_bag': { name: 'Infúziós Zacskó', type: 'medicine', icon: '💧', img: 'new/saline_bag', desc: '+25 Élet, +30 Víz', effects: { hp: 25, thirst: 30 }, weight: 0.6, stackable: true, loot: { hospital: 1.5, medical: 0.5 } },
    'charcoal_tablets': { name: 'Orvosi Szén', type: 'medicine', icon: '💊', img: 'new/charcoal_tablets', desc: '+12 Élet. Ha rossz volt a nyers hús', effects: { hp: 12 }, weight: 0.05, stackable: true, loot: { medical: 2, household: 0.3 } },
    'thermometer': { name: 'Higanyos Lázmérő', type: 'material', icon: '🧪', img: 'new/thermometer', desc: 'Szétszedve üveg és egy csepp higany', weight: 0.21, stackable: true, loot: { medical: 1.5, hospital: 1, household: 0.3 } },
    'stethoscope': { name: 'Sztetoszkóp', type: 'valuable', icon: '💎', img: 'new/stethoscope', desc: 'Orvosi eszköz, a kereskedők szívesen veszik', weight: 0.3, stackable: true, loot: { hospital: 1 } },
    // ===== v0.1.42: VADÁSZAT ÉS HORGÁSZAT =====
    'rabbit_carcass': { name: 'Nyúltetem', type: 'carcass', icon: '🥩', img: 'new/rabbit_carcass', desc: 'Koppints rá → Megnyúzom (kés kell): hús, bunda, csont, néha trófea', weight: 2, stackable: true },
    'pheasant_carcass': { name: 'Fácántetem', type: 'carcass', icon: '🥩', img: 'new/pheasant_carcass', desc: 'Koppints rá → Megkopasztom (kés kell): hús és toll', weight: 1.2, stackable: true },
    'fox_carcass': { name: 'Rókatetem', type: 'carcass', icon: '🥩', img: 'new/fox_carcass', desc: 'Koppints rá → Megnyúzom (kés kell): hús, bunda, csont, néha trófea', weight: 5, stackable: false },
    'deer_carcass': { name: 'Őztetem', type: 'carcass', icon: '🥩', img: 'new/deer_carcass', desc: 'Koppints rá → Megnyúzom (kés kell): hús, bunda, csont, néha trófea', weight: 16, stackable: false },
    'boar_carcass': { name: 'Vaddisznótetem', type: 'carcass', icon: '🥩', img: 'new/boar_carcass', desc: 'Koppints rá → Megnyúzom (kés kell): hús, bunda, csont, néha trófea', weight: 22, stackable: false },
    'hound_carcass': { name: 'Mutáns Kopó Teteme', type: 'carcass', icon: '🥩', img: 'new/hound_carcass', desc: 'Koppints rá → Megnyúzom (kés kell): hús, bunda, csont, néha trófea', weight: 9, stackable: false },
    'raw_game_meat': { name: 'Nyers Vadhús', type: 'food', icon: '🥩', img: 'new/raw_game_meat', desc: '+7 Étel, -4 Élet nyersen. Süsd meg! Csalinak is jó', effects: { hunger: 7, hp: -4 }, weight: 0.5, stackable: true },
    'bones': { name: 'Csont', type: 'material', icon: '🦷', img: 'new/bones', desc: 'Nyílhegy, horog, ragasztó főzhető belőle', weight: 0.3, stackable: true, loot: { cemetery: 0.6, farm: 0.4 } },
    'feather': { name: 'Toll', type: 'material', icon: '🪶', img: 'new/feather', desc: 'Nyílvesszőhöz kell', weight: 0.01, stackable: true, lootCount: [1, 4], loot: { farm: 1.5 } },
    'hunting_knife': { name: 'Vadászkés', type: 'weapon', slot: 'melee', tier: 2, icon: '🔪', img: 'new/hunting_knife', desc: 'Tier 2 - Közelharci fegyver (+18 Sebzés). Nyúzásnál +1 hús', dmg: 18, weight: 0.3, stackable: false, loot: { sport: 0.8, farm: 0.6, household: 0.3, military: 0.4 } },
    'chicken_carcass': { name: 'Tyúktetem', type: 'carcass', icon: '🥩', img: 'new/chicken_carcass', desc: 'Koppints rá → Megkopasztom (kés kell): hús és toll', weight: 1.5, stackable: true },
    'goose_carcass': { name: 'Libatetem', type: 'carcass', icon: '🥩', img: 'new/goose_carcass', desc: 'Koppints rá → Megkopasztom (kés kell): hús, toll, zsír', weight: 4, stackable: true },
    'goat_carcass': { name: 'Kecsketetem', type: 'carcass', icon: '🥩', img: 'new/goat_carcass', desc: 'Koppints rá → Megnyúzom (kés kell): hús, bőr, csont', weight: 12, stackable: false },
    'pig_carcass': { name: 'Disznótetem', type: 'carcass', icon: '🥩', img: 'new/pig_carcass', desc: 'Nehéz! Koppints rá → Megnyúzom: rengeteg hús, zsír, bőr', weight: 25, stackable: false },
    'cow_carcass': { name: 'Tehéntetem', type: 'carcass', icon: '🥩', img: 'new/cow_carcass', desc: 'Nagyon nehéz! Koppints rá → Megnyúzom: rengeteg marhahús, bőr, csont', weight: 35, stackable: false },
    'raw_beef': { name: 'Nyers Marhahús', type: 'food', icon: '🥩', img: 'new/raw_beef', desc: '+7 Étel, -4 Élet nyersen. Süsd meg! (Barkács → Vadászat)', effects: { hunger: 7, hp: -4 }, weight: 0.6, stackable: true, loot: { kitchen: 0.6, grocery: 0.4 } },
    'roast_beef': { name: 'Marhapörkölt', type: 'food', icon: '🍲', img: 'new/roast_beef', desc: '+50 Étel, +5 Élet. Igazi magyar ebéd', effects: { hunger: 50, hp: 5 }, weight: 0.6, stackable: true },
    'fishing_line': { name: 'Damil', type: 'material', icon: '🧵', img: 'new/fishing_line', desc: 'Horgászzsinór egy kis orsón', weight: 0.05, stackable: true, loot: { sport: 1.5, household: 0.5, hardware: 0.6, farm: 0.3 } },
    'fish_hook': { name: 'Horog', type: 'material', icon: '🪝', img: 'new/fish_hook', desc: 'Horgászbothoz', weight: 0.01, stackable: true, lootCount: [1, 3], loot: { sport: 1.5, household: 0.4, hardware: 0.5 } },
    'rabbit_fur': { name: 'Nyúlprém', type: 'material', icon: '🧶', img: 'new/rabbit_fur', desc: 'Puha prém. Kicserezve bőr lesz, a kereskedők is megveszik', weight: 0.2, stackable: true },
    'fox_fur': { name: 'Rókabunda', type: 'valuable', icon: '🦊', img: 'new/fox_fur', desc: 'Szép, vörös bunda. Értékes, vagy kicserezve bőr', weight: 0.6, stackable: true },
    'deer_hide': { name: 'Őzbőr', type: 'material', icon: '🧶', img: 'new/deer_hide', desc: 'Kicserezve jó minőségű bőr', weight: 1.5, stackable: true },
    'boar_hide': { name: 'Vaddisznóbőr', type: 'material', icon: '🧶', img: 'new/boar_hide', desc: 'Vastag, sörtés bőr. Kicserezve erős bőr', weight: 2.5, stackable: true },
    'hound_hide': { name: 'Mutáns Kopó Bőre', type: 'material', icon: '🧶', img: 'new/hound_hide', desc: 'Foltos, kemény bőr. Kicserezve bőr', weight: 1.2, stackable: true },
    'rabbit_foot': { name: 'Nyúláb Talizmán', type: 'trophy', passive: true, icon: '🍀', img: 'new/rabbit_foot', desc: 'Szerencsét hoz: ha nálad van, kicsit ritkábban üres az épület', weight: 0.02, stackable: false },
    'fox_trophy': { name: 'Rókafej Trófea', type: 'trophy', icon: '🦊', img: 'new/fox_trophy', desc: 'Kitömve a falra. A gyűjtők és a kereskedők szeretik', weight: 1, stackable: false },
    'deer_trophy': { name: 'Őzagancs Trófea', type: 'trophy', icon: '🦌', img: 'new/deer_trophy', desc: 'Szép agancs fatáblán. Büszke vadászok dísze', weight: 1.5, stackable: false },
    'boar_trophy': { name: 'Vadkan Agyar Trófea', type: 'trophy', icon: '🐗', img: 'new/boar_trophy', desc: 'Hatalmas agyarak fatáblán. Ritka, értékes', weight: 1.2, stackable: false },
    'hound_trophy': { name: 'Mutáns Kopó Koponya', type: 'trophy', icon: '💀', img: 'new/hound_trophy', desc: 'Torz, túl sok foggal. Hátborzongató trófea', weight: 1, stackable: false },
    // v0.1.152: szörny- és vadtrófeák (ritkán esnek; a falra tehetők).
    'pheasant_plume': { name: 'Fácántoll Dísz', type: 'trophy', icon: '🪶', img: 'new/pheasant_plume', desc: 'Színes fácántollak fatáblán. Szerény, de szép trófea', weight: 0.5, stackable: false },
    'ghoul_skull': { name: 'Ghoul Koponya', type: 'trophy', icon: '💀', img: 'new/ghoul_skull', desc: 'Megnyúlt, sugárzástól torz koponya. Ritkán marad belőlük ép', weight: 1.2, stackable: false },
    'beast_fang': { name: 'Fenevad Agyar', type: 'trophy', icon: '🦷', img: 'new/beast_fang', desc: 'Tenyérnyi agyar egy mutáns fenevad állkapcsából', weight: 0.8, stackable: false },
    'shade_mask': { name: 'Árnyék Maszk', type: 'trophy', icon: '🎭', img: 'new/shade_mask', desc: 'Hideg, sima arcmaszk. Senki sem tudja, mi volt alatta', weight: 0.6, stackable: false },
    'bonecrusher_jaw': { name: 'Csontrágó Állkapocs', type: 'trophy', icon: '💀', img: 'new/bonecrusher_jaw', desc: 'Óriási, csontokkal teli állkapocs. Nehéz és ijesztő', weight: 2, stackable: false },
    'alpha_pelt': { name: 'Falkavezér Bunda', type: 'trophy', icon: '🐺', img: 'new/alpha_pelt', desc: 'A falkavezér ezüstös bundája. Csak a legerősebbek szerzik meg', weight: 2, stackable: false },
    'nest_eye': { name: 'Fészekanya Szeme', type: 'trophy', icon: '👁️', img: 'new/nest_eye', desc: 'Befőttesüvegben ázó, ökölnyi szem. Kereskedők borzongva fizetnek érte', weight: 1.5, stackable: false },
    'colossus_skull': { name: 'A Kolosszus Koponyája', type: 'trophy', img: 'new/colossus_skull', icon: '💀', desc: 'Rozsdás vaslemezekkel összenőtt, hatalmas koponya. Kevesen mondhatják el, hogy látták', weight: 3, stackable: false }, // v0.1.178
    'choir_tongue': { name: 'A Kórus Nyelve', type: 'trophy', img: 'new/choir_tongue', icon: '👅', desc: 'Kiszáradt, összefonódott nyelvek egy zsinóron. Néha mintha dúdolna', weight: 0.3, stackable: false },
    'bog_heart': { name: 'A Lápanya Szíve', type: 'trophy', img: 'new/bog_heart', icon: '💚', desc: 'Mohával benőtt, halványan lüktető szív egy befőttesüvegben', weight: 1, stackable: false },
    'commander_insignia': { name: 'A Parancsnok Rangjelzése', type: 'trophy', img: 'new/commander_insignia', icon: '🎖️', desc: 'Vérfoltos vállap és vörös karszalag a régi kordon parancsnokától', weight: 0.2, stackable: false },
    'blood_bell': { name: 'A Vértehén Kolompja', type: 'trophy', icon: '🔔', img: 'new/blood_bell', desc: 'Rozsdás kolomp alvadt vérrel, a nyelve egy repedt vörös kristály. Ha megrázod, nem szól, csak lüktet', weight: 1, stackable: false }, // v0.1.202
    'tuner_crown': { name: 'A Hangoló Koronája', type: 'trophy', icon: '👑', img: 'new/tuner_crown', desc: 'Drótokból és antennákból font korona a vörös zónából. Halkan zúg', weight: 1, stackable: false },
    'fishing_rod': { name: 'Csuka Horgászbot', type: 'tool', icon: '🪝', img: 'new/fishing_rod', desc: 'Víz közelében horgászhatsz vele (csali kell). Kopik. Barkácsolható: bot, damil, horog', durability: 40, weight: 0.8, stackable: false, loot: { sport: 1.5, household: 0.4, farm: 0.4 } },
    'worms': { name: 'Giliszta', type: 'material', icon: '🐍', img: 'new/worms', desc: 'A legjobb csali', weight: 0.05, stackable: true, lootCount: [2, 6], loot: { farm: 2, household: 0.6, sport: 0.6 } },
    'fish_crucian': { name: 'Kárász', type: 'food', icon: '🐟', img: 'new/fish_crucian', desc: 'Kis hal, 0,15–0,9 kg. Nyersen kevés, sütve sokkal jobb', effects: { hunger: 8, hp: -2 }, weight: 0.3, kg: true, stackable: false },
    'fish_carp': { name: 'Ponty', type: 'food', icon: '🐟', img: 'new/fish_carp', desc: '0,8–14 kg. Minél nagyobb, annál több adag sült hal lesz belőle', effects: { hunger: 10, hp: -2 }, weight: 2, kg: true, stackable: false },
    'fish_pike': { name: 'Csuka', type: 'food', icon: '🐟', img: 'new/fish_pike', desc: 'Ragadozó, 0,8–12 kg. Erősen küzd. Sütve sok adag', effects: { hunger: 12, hp: -2 }, weight: 2, kg: true, stackable: false },
    'fish_catfish': { name: 'Harcsa', type: 'food', icon: '🐟', img: 'new/fish_catfish', desc: 'Ritka óriás, 3–35 kg! Nehéz kifárasztani és cipelni is', effects: { hunger: 15, hp: -2 }, weight: 8, kg: true, stackable: false },
    'grilled_fish': { name: 'Sült Hal', type: 'food', icon: '🐟', img: 'new/grilled_fish', desc: '+30 Étel, +5 Élet', effects: { hunger: 30, hp: 5 }, weight: 0.3, stackable: true },
    'old_boot': { name: 'Ócska Csizma', type: 'material', icon: '👞', img: 'new/old_boot', desc: 'Kifogtad... Szétszedve bőr', weight: 0.8, stackable: true },
    // ===== v0.1.35: ÚJ FEGYVEREK (fantázia márkák) =====
    'hussar_saber': { name: 'Rozsdás Huszárszablya', type: 'weapon', slot: 'melee', tier: 2, icon: '🔪', img: 'new/hussar_saber', desc: 'Tier 2 - Közelharci fegyver (+16 Sebzés)', dmg: 16, weight: 1.4, stackable: false, loot: { culture: 1, farm: 1 } },
    'butcher_cleaver': { name: 'Hentesbárd', type: 'weapon', slot: 'melee', tier: 2, icon: '🔪', img: 'new/butcher_cleaver', desc: 'Tier 2 - Közelharci fegyver (+15 Sebzés)', dmg: 15, weight: 1.1, stackable: false, loot: { kitchen: 1, grocery: 1 } },
    'ice_axe': { name: 'Jégcsákány', type: 'weapon', slot: 'melee', tier: 2, icon: '🔪', img: 'new/ice_axe', desc: 'Tier 2 - Közelharci fegyver (+14 Sebzés)', dmg: 14, weight: 0.9, stackable: false, loot: { sport: 1 } },
    'baton': { name: 'Teleszkópos Gumibot', type: 'weapon', slot: 'melee', tier: 1, icon: '🔪', img: 'new/baton', desc: 'Tier 1 - Közelharci fegyver (+9 Sebzés)', dmg: 9, weight: 0.6, stackable: false, loot: { police: 2 } },
    'demo_hammer': { name: '„Bontó Bence” Fejszekalapács', type: 'weapon', slot: 'melee', tier: 3, icon: '🔪', img: 'new/demo_hammer', desc: 'Tier 3 - Közelharci fegyver (+22 Sebzés)', dmg: 22, weight: 2.4, stackable: false, loot: { hardware: 0.6, industrial: 0.6 } },
    'chainsaw': { name: 'Láncfűrész', type: 'weapon', slot: 'melee', tier: 4, icon: '🔪', img: 'new/chainsaw', desc: 'Tier 4 - Közelharci fegyver (+30 Sebzés)', dmg: 30, weight: 5.5, stackable: false, loot: { industrial: 0.3, farm: 0.3 } },
    'varju9': { name: 'Varjú-9 Pisztoly', type: 'weapon', slot: 'secondary', tier: 2, icon: '🔫', img: 'new/varju9', desc: 'Tier 2 - Másodlagos fegyver (+32 Sebzés)', dmg: 32, reqAmmo: 'ammo_9mm', weight: 0.9, stackable: false, loot: { police: 1, household: 1 } },
    'kotro38': { name: 'Kotró .38 Revolver', type: 'weapon', slot: 'secondary', tier: 3, icon: '🔫', img: 'new/kotro38', desc: 'Tier 3 - Másodlagos fegyver (+42 Sebzés)', dmg: 42, reqAmmo: 'ammo_9mm', weight: 1.1, stackable: false, loot: { police: 0.6, culture: 0.6 } },
    'darazs_smg': { name: 'Darázs Géppisztoly', type: 'weapon', slot: 'secondary', tier: 3, icon: '🔫', img: 'new/darazs_smg', desc: 'Tier 3 - Másodlagos fegyver (+48 Sebzés)', dmg: 48, reqAmmo: 'ammo_9mm', weight: 2.2, stackable: false, loot: { military: 0.6 } },
    'hand_crossbow': { name: 'Pisztoly-számszeríj', type: 'weapon', slot: 'secondary', tier: 2, icon: '🔫', img: 'new/hand_crossbow', desc: 'Tier 2 - Másodlagos fegyver (+26 Sebzés)', dmg: 26, reqAmmo: 'arrow', weight: 1.0, stackable: false, loot: { sport: 1 } },
    'tisza_single': { name: 'Tisza Egylövetű Puska', type: 'weapon', slot: 'weapon', tier: 2, icon: '🔫', img: 'new/tisza_single', desc: 'Tier 2 - Elsődleges fegyver (+55 Sebzés)', dmg: 55, reqAmmo: 'ammo_buckshot', weight: 2.6, stackable: false, loot: { farm: 1 } },
    'crossbow': { name: 'Vadász Számszeríj', type: 'weapon', slot: 'weapon', tier: 3, icon: '🔫', img: 'new/crossbow', desc: 'Tier 3 - Elsődleges fegyver (+70 Sebzés)', dmg: 70, reqAmmo: 'arrow', weight: 3.0, stackable: false, loot: { sport: 0.6, farm: 0.6 } },
    'kalapacs12': { name: 'Kalapács-12 Pumpás Sörétes', type: 'weapon', slot: 'weapon', tier: 3, icon: '🔫', img: 'new/kalapacs12', desc: 'Tier 3 - Elsődleges fegyver (+80 Sebzés)', dmg: 80, reqAmmo: 'ammo_buckshot', weight: 3.3, stackable: false, loot: { police: 0.6 } },
    'ordogszeker': { name: 'Ördögszekér Rövid Gépkarabély', type: 'weapon', slot: 'weapon', tier: 4, icon: '🔫', img: 'new/ordogszeker', desc: 'Tier 4 - Elsődleges fegyver (+105 Sebzés)', dmg: 105, reqAmmo: 'ammo_556', weight: 3.1, stackable: false, loot: { military: 0.3 } },
    'vasvarju_dmr': { name: 'Vasvarjú Mesterlövész Karabély', type: 'weapon', slot: 'weapon', tier: 4, icon: '🔫', img: 'new/vasvarju_dmr', desc: 'Tier 4 - Elsődleges fegyver (+120 Sebzés)', dmg: 120, reqAmmo: 'ammo_762', weight: 4.3, stackable: false, loot: { military: 0.3 } },
    'medve_lmg': { name: 'Medve Golyószóró', type: 'weapon', slot: 'weapon', tier: 5, icon: '🔫', img: 'new/medve_lmg', desc: 'Tier 5 - Elsődleges fegyver (+140 Sebzés)', dmg: 140, reqAmmo: 'ammo_762', weight: 8.5, stackable: false, loot: { military: 0.08 } },
    'pa63': { name: 'PA-63 Pisztoly', type: 'weapon', slot: 'secondary', tier: 2, icon: '🔫', img: 'new/pa63', desc: 'Tier 2 - Másodlagos fegyver (+36 Sebzés). A régi magyar rendőrségi pisztoly. Könnyű, megbízható.', dmg: 36, reqAmmo: 'ammo_9mm', weight: 0.7, stackable: false, loot: { police: 0.8, household: 0.5, office: 0.3 } }, // v0.1.91
    'rozsda_pistol': { name: 'Rozsda Házi Sörétes Pisztoly', type: 'weapon', slot: 'secondary', tier: 1, icon: '🔫', img: 'new/rozsda_pistol', desc: 'Tier 1 - Másodlagos fegyver (+26 Sebzés). Csövekből és deszkából drótozták össze. Egy lövés, de az nagyot szól.', dmg: 26, reqAmmo: 'ammo_buckshot', weight: 1.2, stackable: false, loot: { scrap: 1, farm: 0.5, household: 0.3 } }, // v0.1.91
    'fecske_22': { name: 'Fecske Kispuska', type: 'weapon', slot: 'weapon', tier: 2, icon: '🔫', img: 'new/fecske_22', desc: 'Tier 2 - Elsődleges fegyver (+45 Sebzés). Könnyű, egylövetű kispuska. Kezdőnek jó választás.', dmg: 45, reqAmmo: 'ammo_9mm', weight: 2.0, stackable: false, loot: { farm: 0.8, sport: 0.8, household: 0.3 } }, // v0.1.91
    'csakany45': { name: 'Csákány .45 Revolver', type: 'weapon', slot: 'secondary', tier: 3, icon: '🔫', img: 'new/csakany45', desc: 'Tier 3 - Másodlagos fegyver (+46 Sebzés). Hosszú csövű, nehéz revolver. Lassú, de erős.', dmg: 46, reqAmmo: 'ammo_9mm', weight: 1.3, stackable: false, loot: { police: 0.5, valuables: 0.4, culture: 0.3 } }, // v0.1.91
    'heja_sawed': { name: 'Héja Rövidcsövű Sörétes', type: 'weapon', slot: 'secondary', tier: 3, icon: '🔫', img: 'new/heja_sawed', desc: 'Tier 3 - Másodlagos fegyver (+50 Sebzés). Lefűrészelt csövű duplacsövű. Közelről mindent elsöpör.', dmg: 50, reqAmmo: 'ammo_buckshot', weight: 2.0, stackable: false, loot: { farm: 0.6, auto: 0.4, household: 0.2 } }, // v0.1.91
    'szocske_smg': { name: 'Szöcske Géppisztoly', type: 'weapon', slot: 'secondary', tier: 3, icon: '🔫', img: 'new/szocske_smg', desc: 'Tier 3 - Másodlagos fegyver (+52 Sebzés). Kicsi, gyors tüzelésű géppisztoly.', dmg: 52, reqAmmo: 'ammo_9mm', weight: 2.4, stackable: false, loot: { police: 0.4, military: 0.5 } }, // v0.1.91
    'bivaly_shotgun': { name: 'Bivaly Félautomata Sörétes', type: 'weapon', slot: 'weapon', tier: 4, icon: '🔫', img: 'new/bivaly_shotgun', desc: 'Tier 4 - Elsődleges fegyver (+85 Sebzés). Félautomata sörétes, oldalt tartalék töltényekkel.', dmg: 85, reqAmmo: 'ammo_buckshot', weight: 3.6, stackable: false, loot: { police: 0.4, farm: 0.3, military: 0.3 } }, // v0.1.91
    'nagant_carbine': { name: 'Nagant Karabély', type: 'weapon', slot: 'weapon', tier: 3, icon: '🔫', img: 'new/nagant_carbine', desc: 'Tier 3 - Elsődleges fegyver (+88 Sebzés). Rövidített régi ismétlőkarabély. Pontos és strapabíró.', dmg: 88, reqAmmo: 'ammo_sniper', weight: 3.4, stackable: false, loot: { military: 0.6, farm: 0.3, museum: 0.4 } }, // v0.1.91
    'vador_rifle': { name: 'Vadőr Ismétlőpuska', type: 'weapon', slot: 'weapon', tier: 3, icon: '🔫', img: 'new/vador_rifle', desc: 'Tier 3 - Elsődleges fegyver (+92 Sebzés). Vadászpuska távcsővel. A vadőrök kedvence volt.', dmg: 92, reqAmmo: 'ammo_sniper', weight: 3.5, stackable: false, loot: { farm: 0.6, sport: 0.4 } }, // v0.1.91
    'amd65': { name: 'AMD-65 Gépkarabély', type: 'weapon', slot: 'weapon', tier: 4, icon: '🔫', img: 'new/amd65', desc: 'Tier 4 - Elsődleges fegyver (+112 Sebzés). A magyar hadsereg csukható tusás gépkarabélya, első markolattal.', dmg: 112, reqAmmo: 'ammo_762', weight: 3.6, stackable: false, loot: { military: 0.8, police: 0.3 } }, // v0.1.91
    'vihar_rifle': { name: 'Vihar Gépkarabély', type: 'weapon', slot: 'weapon', tier: 4, icon: '🔫', img: 'new/vihar_rifle', desc: 'Tier 4 - Elsődleges fegyver (+118 Sebzés). Modern, rövid gépkarabély piros pontos irányzékkal.', dmg: 118, reqAmmo: 'ammo_556', weight: 3.2, stackable: false, loot: { military: 0.5, police: 0.2 } }, // v0.1.91
    'zivatar_shotgun': { name: 'Zivatar Automata Sörétes', type: 'weapon', slot: 'weapon', tier: 5, icon: '🔫', img: 'new/zivatar_shotgun', desc: 'Tier 5 - Elsődleges fegyver (+125 Sebzés). Dobtáras automata sörétes. Ritka és nagyon veszélyes.', dmg: 125, reqAmmo: 'ammo_buckshot', weight: 5.5, stackable: false, loot: { military: 0.15, police: 0.1 } }, // v0.1.91
    'puszta_sniper': { name: 'Puszta Ostromlövész-puska', type: 'weapon', slot: 'weapon', tier: 5, icon: '🔫', img: 'new/puszta_sniper', desc: 'Tier 5 - Elsődleges fegyver (+150 Sebzés). Rongyba csavart mesterlövész-puska, nagy távcsővel és villaállvánnyal.', dmg: 150, reqAmmo: 'ammo_sniper', weight: 6.0, stackable: false, loot: { military: 0.1, hazmat: 0.05 } }, // v0.1.91
    'gepard_rifle': { name: 'Gepárd Nehézpuska', type: 'weapon', slot: 'weapon', tier: 5, icon: '🔫', img: 'new/gepard_rifle', desc: 'Tier 5 - Elsődleges fegyver (+190 Sebzés). A magyar Gepárd nehézpuska. Hatalmas és nehéz, de semmi nem áll meg előtte.', dmg: 190, reqAmmo: 'ammo_sniper', weight: 12.0, stackable: false, loot: { military: 0.04 } }, // v0.1.91
    // ===== v0.1.35: ÚJ RUHÁK ÉS TÁSKÁK (fantázia márkák; mindegyik ad zsebet) =====
    'rapid_polo': { name: 'Nyúlcipő Sportpóló', type: 'torso', tier: 1, icon: '🧥', img: 'new/rapid_polo', desc: 'Tier 1 (+1 Véd., +5 hely)', def: 1, hpBonus: 2, bonusSlots: 5, weight: 0.2, stackable: false, loot: { sport: 2, household: 2 } },
    'kodar_top': { name: 'Kodar Futófelső', type: 'torso', tier: 1, icon: '🧥', img: 'new/kodar_top', desc: 'Tier 1 (+2 Véd., +3 hely)', def: 2, hpBonus: 3, bonusSlots: 3, weight: 0.3, stackable: false, loot: { sport: 2 } },
    'szurkefarkas_hoodie': { name: 'Szürkefarkas Kapucnis Pulóver', type: 'torso', tier: 2, icon: '🧥', img: 'new/szurkefarkas_hoodie', desc: 'Tier 2 (+5 Véd., +11 hely)', def: 5, hpBonus: 9, bonusSlots: 11, weight: 0.9, stackable: false, loot: { household: 1, sport: 1 } },
    'borostyan_sweater': { name: 'Borostyán Kötött Pulóver', type: 'torso', tier: 2, icon: '🧥', img: 'new/borostyan_sweater', desc: 'Tier 2 (+4 Véd., +7 hely)', def: 4, hpBonus: 8, bonusSlots: 7, weight: 0.8, stackable: false, loot: { household: 1 } },
    'vadkan_softshell': { name: 'Vadkan Outdoor Softshell', type: 'torso', tier: 3, icon: '🧥', img: 'new/vadkan_softshell', desc: 'Tier 3 (+9 Véd., +14 hely)', def: 9, hpBonus: 16, bonusSlots: 14, weight: 1.0, stackable: false, loot: { sport: 0.6 } },
    'nordvarg_coat': { name: 'Nordvarg Bélelt Télikabát', type: 'torso', tier: 3, icon: '🧥', img: 'new/nordvarg_coat', desc: 'Tier 3 (+12 Véd., +22 hely)', def: 12, hpBonus: 22, bonusSlots: 22, weight: 2.2, stackable: false, loot: { sport: 0.6, household: 0.6 } },
    'rhino_combat': { name: 'Rhino Tactical Harci Zubbony', type: 'torso', tier: 4, icon: '🧥', img: 'new/rhino_combat', desc: 'Tier 4 (+20 Véd., +33 hely)', def: 20, hpBonus: 34, bonusSlots: 33, weight: 2.8, stackable: false, loot: { military: 0.3 } },
    'doki_coat': { name: 'Zóna-Doki Orvosi Köpeny', type: 'torso', tier: 2, icon: '🧥', img: 'new/doki_coat', desc: 'Tier 2 (+3 Véd., +9 hely)', def: 3, hpBonus: 6, bonusSlots: 9, weight: 0.7, stackable: false, loot: { hospital: 1 } },
    'sines_jacket': { name: 'Sínes Munkáskabát', type: 'torso', tier: 3, icon: '🧥', img: 'new/sines_jacket', desc: 'Tier 3 (+10 Véd., +16 hely)', def: 10, hpBonus: 18, bonusSlots: 16, weight: 1.8, stackable: false, loot: { industrial: 0.6, utility: 0.6 } },
    'nyulcipo_pants': { name: 'Nyúlcipő Melegítőnadrág', type: 'legs', tier: 1, icon: '👖', img: 'new/nyulcipo_pants', desc: 'Tier 1 (+1 Véd., +4 hely)', def: 1, hpBonus: 2, bonusSlots: 4, weight: 0.4, stackable: false, loot: { sport: 2, household: 2 } },
    'kodar_tights': { name: 'Kodar Futónadrág', type: 'legs', tier: 1, icon: '👖', img: 'new/kodar_tights', desc: 'Tier 1 (+1 Véd., +2 hely)', def: 1, hpBonus: 2, bonusSlots: 2, weight: 0.2, stackable: false, loot: { sport: 2 } },
    'szurkefarkas_cargo': { name: 'Szürkefarkas Cargo Nadrág', type: 'legs', tier: 2, icon: '👖', img: 'new/szurkefarkas_cargo', desc: 'Tier 2 (+5 Véd., +15 hely)', def: 5, hpBonus: 9, bonusSlots: 15, weight: 0.9, stackable: false, loot: { household: 1, warehouse: 1 } },
    'vadkan_hikers': { name: 'Vadkan Túranadrág', type: 'legs', tier: 3, icon: '👖', img: 'new/vadkan_hikers', desc: 'Tier 3 (+7 Véd., +12 hely)', def: 7, hpBonus: 12, bonusSlots: 12, weight: 0.7, stackable: false, loot: { sport: 0.6 } },
    'rhino_pants': { name: 'Rhino Tactical Harci Nadrág', type: 'legs', tier: 4, icon: '👖', img: 'new/rhino_pants', desc: 'Tier 4 (+10 Véd., +23 hely)', def: 10, hpBonus: 18, bonusSlots: 23, weight: 1.4, stackable: false, loot: { military: 0.3 } },
    'kertesz_overalls': { name: 'Kertész Kantáros Munkanadrág', type: 'legs', tier: 2, icon: '👖', img: 'new/kertesz_overalls', desc: 'Tier 2 (+6 Véd., +19 hely)', def: 6, hpBonus: 10, bonusSlots: 19, weight: 1.6, stackable: false, loot: { farm: 1, hardware: 1 } },
    'nordvarg_beanie': { name: 'Nordvarg Kötött Sapka', type: 'helmet', tier: 1, icon: '🪖', img: 'new/nordvarg_beanie', desc: 'Tier 1 (+1 Véd.)', def: 1, hpBonus: 3, weight: 0.1, stackable: false, loot: { household: 2, sport: 2 } },
    'kodar_bike_helmet': { name: 'Kodar Kerékpáros Sisak', type: 'helmet', tier: 2, icon: '🪖', img: 'new/kodar_bike_helmet', desc: 'Tier 2 (+5 Véd.)', def: 5, hpBonus: 8, weight: 0.4, stackable: false, loot: { sport: 1 } },
    'welding_mask': { name: 'Hegesztőpajzs', type: 'helmet', tier: 3, icon: '🪖', img: 'new/welding_mask', desc: 'Tier 3 (+9 Véd.)', def: 9, hpBonus: 12, weight: 1.1, stackable: false, loot: { industrial: 0.6, hardware: 0.6 } },
    'erdesz_helmet': { name: 'Erdész Sisak Arcvédővel', type: 'helmet', tier: 3, icon: '🪖', img: 'new/erdesz_helmet', desc: 'Tier 3 (+10 Véd.)', def: 10, hpBonus: 14, weight: 0.9, stackable: false, loot: { farm: 0.6, utility: 0.6 } },
    'rhino_helmet': { name: 'Rhino Tactical Rohamsisak', type: 'helmet', tier: 4, icon: '🪖', img: 'new/rhino_helmet', desc: 'Tier 4 (+17 Véd.)', def: 17, hpBonus: 24, weight: 1.8, stackable: false, loot: { military: 0.3 } },
    'nyulcipo_runners': { name: 'Nyúlcipő Futócipő', type: 'shoes', tier: 1, icon: '🥾', img: 'new/nyulcipo_runners', desc: 'Tier 1 (+1 Véd., -10% fáradtság)', def: 1, hpBonus: 2, fatigueRate: 0.9, weight: 0.4, stackable: false, loot: { sport: 2 } },
    'vadkan_boots': { name: 'Vadkan Túrabakancs', type: 'shoes', tier: 3, icon: '🥾', img: 'new/vadkan_boots', desc: 'Tier 3 (+4 Véd., +2 hely, -15% fáradtság)', def: 4, hpBonus: 8, fatigueRate: 0.85, bonusSlots: 2, weight: 1.3, stackable: false, loot: { sport: 0.6 } },
    'nordvarg_snowboots': { name: 'Nordvarg Hócsizma', type: 'shoes', tier: 3, icon: '🥾', img: 'new/nordvarg_snowboots', desc: 'Tier 3 (+4 Véd., +1 hely, -10% fáradtság)', def: 4, hpBonus: 9, fatigueRate: 0.9, bonusSlots: 1, weight: 1.6, stackable: false, loot: { sport: 0.6, household: 0.6 } },
    'rhino_boots': { name: 'Rhino Tactical Bakancs', type: 'shoes', tier: 4, icon: '🥾', img: 'new/rhino_boots', desc: 'Tier 4 (+6 Véd., +3 hely, -15% fáradtság)', def: 6, hpBonus: 11, fatigueRate: 0.85, bonusSlots: 3, weight: 1.5, stackable: false, loot: { military: 0.3 } },
    'sines_safety': { name: 'Sínes Munkavédelmi Bakancs', type: 'shoes', tier: 3, icon: '🥾', img: 'new/sines_safety', desc: 'Tier 3 (+7 Véd., +1 hely, -5% fáradtság)', def: 7, hpBonus: 10, fatigueRate: 0.95, bonusSlots: 1, weight: 1.9, stackable: false, loot: { industrial: 0.6 } },
    'csuka_vest': { name: 'Csuka Horgászmellény', type: 'armor', tier: 2, icon: '🦺', img: 'new/csuka_vest', desc: 'Tier 2 (+4 Véd., +19 hely)', def: 4, hpBonus: 8, bonusSlots: 19, weight: 0.9, stackable: false, loot: { sport: 1, farm: 1 } },
    'rhino_plate': { name: 'Rhino Könnyű Lemezmellény', type: 'armor', tier: 4, icon: '🦺', img: 'new/rhino_plate', desc: 'Tier 4 (+18 Véd., +22 hely)', def: 18, hpBonus: 26, bonusSlots: 22, weight: 4.8, stackable: false, loot: { military: 0.3, police: 0.3 } },
    'szurkefarkas_rig': { name: 'Szürkefarkas Taktikai Mellény', type: 'armor', tier: 3, icon: '🦺', img: 'new/szurkefarkas_rig', desc: 'Tier 3 (+8 Véd., +30 hely)', def: 8, hpBonus: 12, bonusSlots: 30, weight: 1.7, stackable: false, loot: { military: 0.6, warehouse: 0.6 } },
    'nyulcipo_gymbag': { name: 'Nyúlcipő Tornazsák', type: 'backpack', tier: 1, icon: '🎒', img: 'new/nyulcipo_gymbag', desc: 'Tier 1 (+20 hely, +11 kg)', bonusSlots: 20, maxWeightBonus: 11, weight: 0.3, stackable: false, loot: { sport: 2, household: 2 } },
    'kodar_courier': { name: 'Kodar Futártáska', type: 'backpack', tier: 2, icon: '🎒', img: 'new/kodar_courier', desc: 'Tier 2 (+45 hely, +25 kg)', bonusSlots: 45, maxWeightBonus: 25, weight: 0.9, stackable: false, loot: { office: 1, smallgoods: 1 } },
    'nordvarg_70l': { name: 'Nordvarg 70L Túrazsák', type: 'backpack', tier: 4, icon: '🎒', img: 'new/nordvarg_70l', desc: 'Tier 4 (+90 hely, +50 kg)', bonusSlots: 90, maxWeightBonus: 50, weight: 2.4, stackable: false, loot: { sport: 0.3 } },
    'rhino_3day': { name: 'Rhino 3 Napos Hadizsák', type: 'backpack', tier: 4, icon: '🎒', img: 'new/rhino_3day', desc: 'Tier 4 (+85 hely, +47 kg)', bonusSlots: 85, maxWeightBonus: 47, weight: 2.0, stackable: false, loot: { military: 0.3 } },
    // ===== v0.1.34: KESZTYŰK (új felszerelési hely) – a kutatást gyorsítják (searchFast) =====
    'work_gloves': { name: 'Munkakesztyű', type: 'gloves', tier: 1, icon: '🧤', img: 'new/work_gloves', desc: 'Tier 1 - Vastag vászonkesztyű (+1 Véd., 5%-kal gyorsabb kutatás)', def: 1, hpBonus: 2, searchFast: 0.05, weight: 0.2, stackable: false, loot: { hardware: 2, farm: 2, industrial: 1, household: 0.5 } },
    'fingerless_gloves': { name: 'Ujjatlan Bőrkesztyű', type: 'gloves', tier: 2, icon: '🧤', img: 'new/fingerless_gloves', desc: 'Tier 2 - Fürge ujjak (+2 Véd., 12%-kal gyorsabb kutatás)', def: 2, hpBonus: 4, searchFast: 0.12, weight: 0.2, stackable: false, loot: { household: 0.5, auto: 1, sport: 0.5 } },
    'winter_gloves': { name: 'Nordvarg Bélelt Kesztyű', type: 'gloves', tier: 2, icon: '🧤', img: 'new/winter_gloves', desc: 'Tier 2 - Meleg téli kesztyű (+3 Véd., +6 élet, 5%-kal kevesebb fáradás)', def: 3, hpBonus: 6, fatigueRate: 0.95, weight: 0.3, stackable: false, loot: { sport: 1, household: 0.5 } },
    'tactical_gloves': { name: 'Rhino Taktikai Kesztyű', type: 'gloves', tier: 3, icon: '🧤', img: 'new/tactical_gloves', desc: 'Tier 3 - Ütésvédett katonai kesztyű (+5 Véd., +8 élet, 8%-kal gyorsabb kutatás)', def: 5, hpBonus: 8, searchFast: 0.08, weight: 0.3, stackable: false, loot: { military: 1, police: 1 } },

    // ===== DOBHATÓ FEGYVEREK (harcban egyszer használatos) =====
    'molotov': { name: 'Molotov-koktél', type: 'throwable', icon: '🔥', img: 'new/molotov', desc: 'Harcban dobható: 45 sebzés, és az ellenfél még 2 körön át ég (10/kör). Hangos!', throwFx: { dmg: 45, burn: 10, burnRounds: 2, loud: true }, weight: 0.6, stackable: true, loot: { household: 0.3, auto: 0.5 } },
    'frag_grenade': { name: 'Repeszgránát', type: 'throwable', icon: '💥', img: 'new/frag_grenade', desc: 'Harcban dobható: 95 sebzés, a védelem felét átüti. Nagyon hangos!', throwFx: { dmg: 95, pierce: 0.5, loud: true }, weight: 0.5, stackable: true, loot: { military: 0.6 } },
    'smoke_grenade': { name: 'Füstgránát', type: 'throwable', icon: '💨', img: 'new/smoke_grenade', desc: 'Harcban dobható: a füstben biztosan elmenekülsz (PvP-ben is).', throwFx: { smoke: true }, weight: 0.4, stackable: true, loot: { military: 0.6, police: 0.6 } },
    'flashbang': { name: 'Villanógránát', type: 'throwable', icon: '⚡', img: 'new/flashbang', desc: 'Harcban dobható: 15 sebzés, az ellenfél kimarad a következő köréből.', throwFx: { dmg: 15, stun: true, loud: true }, weight: 0.4, stackable: true, loot: { police: 0.8, military: 0.3 } },

    // ===== FEGYVERKIEGÉSZÍTŐK (a Készletben a tárgy lapjáról szerelhető fel egy lőfegyverre) =====
    'silencer': { name: 'Barkácsolt Hangtompító', type: 'attachment', attach: 'silencer', icon: '🤫', img: 'new/silencer', desc: 'Lőfegyverre szerelve a lövéseidet nem hallják a környéken.', weight: 0.4, stackable: false, loot: { military: 0.2 } },
    'rifle_scope': { name: 'Céltávcső', type: 'attachment', attach: 'scope', icon: '🎯', img: 'new/rifle_scope', desc: 'Lőfegyverre szerelve: PvP-ben pontosabb első lövés, ellenfelek ellen +10% kritikus esély.', weight: 0.5, stackable: false, loot: { military: 0.3, farm: 0.2, police: 0.2 } },
    'ext_mag': { name: 'Bővített Tár', type: 'attachment', attach: 'mag', icon: '🔸', img: 'new/ext_mag', desc: 'Lőfegyverre szerelve: minden 3. lövés nem fogyaszt lőszert.', weight: 0.3, stackable: false, loot: { military: 0.3, police: 0.3 } },

    // ===== ÁLCÁZÁS (felső ruházat) – messzebbről nem látnak a térképen =====
    'camo_cloak': { name: 'Álcaponyó', type: 'torso', tier: 2, icon: '🌿', img: 'new/camo_cloak', desc: 'Tier 2 - Rejtőzködés: más játékosok csak 60 m-ről látnak a térképen (+3 Véd.)', camo: 60, def: 3, hpBonus: 5, bonusSlots: 4, weight: 0.8, stackable: false, loot: { military: 0.5, farm: 0.3, sport: 0.3 } },
    'ghillie_suit': { name: 'Ghillie Lesruha', type: 'torso', tier: 4, icon: '🌿', img: 'new/ghillie_suit', desc: 'Tier 4 - Mesterlövész lesruha: csak 30 m-ről látnak a térképen (+8 Véd.)', camo: 30, def: 8, hpBonus: 12, bonusSlots: 6, weight: 2.2, stackable: false, loot: { military: 0.2 } },

    // ===== RÁDIÓK (ha nálad vannak) =====
    // PÉNZTÁRCA (v0.1.53): ha nálad van, az összes készpénzed benne van (1 hely), és extra helyet is ad
    'wallet_cloth': { name: 'Vászon Pénztárca', type: 'tool', passive: true, wallet: { slots: 1 }, icon: '💰', img: 'new/wallet_cloth', desc: 'Ha nálad van, az összes pénzed belefér: a bankjegyek és érmék nem foglalnak külön helyet. +1 hely a hátizsákban.', weight: 0.05, stackable: false, loot: { household: 0.5, smallgoods: 0.4, office: 0.3 } },
    'wallet_leather': { name: 'Bőr Pénztárca', type: 'tool', passive: true, wallet: { slots: 2 }, icon: '💰', img: 'new/wallet_leather', desc: 'Strapabíró bőrtárca: az összes pénzed belefér, és +2 hely a hátizsákban.', weight: 0.12, stackable: false, loot: { valuables: 0.5, office: 0.3, household: 0.2, police: 0.2 } },
    'field_radio': { name: 'Tábori Rádió', type: 'tool', passive: true, icon: '📻', img: 'new/field_radio', desc: 'Ha nálad van, beszélhetsz a csapatod csatornáján, és saját, kódos csatornákat nyithatsz vagy csatlakozhatsz hozzájuk, bárhonnan. A lövéseket is 1,5 km-ről hallod (500 m helyett).', weight: 1.2, stackable: false, loot: { military: 0.6, utility: 0.5, household: 0.35, office: 0.2, police: 0.3 } },
    // v0.2: DRÓN – felderítés joystickkal; az akkumulátor szabja meg, meddig és milyen messzire repül (drone.js)
    'drone': { name: 'Felderítő drón', type: 'tool', icon: '🛸', img: 'new/drone', desc: 'Joystickkal repül a közeledben. Koppints egy épületre: megmutatja, mi van benne, és ha odamész, tényleg az lesz benne. Akkumulátor kell hozzá.', weight: 1.2, stackable: false, loot: { military: 0.05 } },
    'drone_battery': { name: 'Drón-akkumulátor', type: 'tool', icon: '🔋', img: 'new/drone_battery', desc: 'Kb. 5 perc repülés, legfeljebb 300 méterre. A menedékben töltheted fel. Sok töltés után kevesebbet bír.', weight: 0.3, stackable: false, durability: 300, drone: { m: 300 }, loot: { electronics: 0.3, police: 0.2 } },
    'drone_battery_big': { name: 'Barkácsolt nagy akkumulátor', type: 'tool', icon: '🔋', img: 'new/drone_battery_big', desc: 'Kb. 8 perc repülés, legfeljebb 500 méterre. A menedékben töltheted fel.', weight: 0.6, stackable: false, durability: 480, drone: { m: 500 } },
    'drone_battery_mil': { name: 'Katonai drón-akkumulátor', type: 'tool', icon: '🔋', img: 'new/drone_battery_mil', desc: 'Kb. 12 perc repülés, legfeljebb 800 méterre. Csak megtalálni lehet.', weight: 0.5, stackable: false, durability: 720, drone: { m: 800 }, loot: { military: 0.25 } },
    'drone_cam_hd': { name: 'Drón: éles kamera', type: 'tool', passive: true, icon: '📷', img: 'new/drone_cam_hd', desc: 'Ha nálad van, a drón a pontos tárgyakat is megmutatja, nem csak a fajtájukat.', weight: 0.2, stackable: false },
    'drone_nv': { name: 'Drón: éjjellátó', type: 'tool', passive: true, icon: '🌙', img: 'new/drone_nv', desc: 'Ha nálad van, a drón éjjel is felderít, és megmutatja a közeli portyázókat.', weight: 0.2, stackable: false, loot: { military: 0.1 } },
    'drone_rotor': { name: 'Drón: csendes rotor', type: 'tool', passive: true, icon: '🌀', img: 'new/drone_rotor', desc: 'Ha nálad van, a drónt nem veszik észre: a vörös zónában sem lövik le.', weight: 0.2, stackable: false },
    'drone_gps': { name: 'Drón: GPS-jelölő', type: 'tool', passive: true, icon: '📍', img: 'new/drone_gps', desc: 'Ha nálad van, a térkép megjelöli a drónnal átvizsgált épületeket, amíg a tartalmuk érvényes.', weight: 0.2, stackable: false },
    'walkie_talkie': { name: 'Adó-vevő', type: 'tool', passive: true, icon: '📡', img: 'new/walkie_talkie', desc: 'Ha nálad van, beszélhetsz a csapatod csatornáján, és saját, kódos csatornákat nyithatsz vagy csatlakozhatsz hozzájuk, bárhonnan. Ha egy csapattársadnak is van, a térképen 5 km-ről is látjátok egymást.', weight: 0.4, stackable: false, loot: { police: 0.8, utility: 0.5, sport: 0.3 } },

    // ===== TERVRAJZOK (elolvasva megtanulod: új recept vagy menedék-építmény) =====
    'bp_silencer': { name: 'Tervrajz: Hangtompító', type: 'blueprint', learn: 'silencer', icon: '📜', img: 'new/blueprint', desc: 'Elolvasva megtanulod a hangtompító barkácsolását.', weight: 0.05, stackable: true, loot: { military: 0.25, police: 0.1 } },
    'bp_scope': { name: 'Tervrajz: Céltávcső', type: 'blueprint', learn: 'rifle_scope', icon: '📜', img: 'new/blueprint', desc: 'Elolvasva megtanulod a céltávcső barkácsolását.', weight: 0.05, stackable: true, loot: { military: 0.2, culture: 0.1 } },
    'bp_ext_mag': { name: 'Tervrajz: Bővített Tár', type: 'blueprint', learn: 'ext_mag', icon: '📜', img: 'new/blueprint', desc: 'Elolvasva megtanulod a bővített tár barkácsolását.', weight: 0.05, stackable: true, loot: { military: 0.2, police: 0.15 } },
    'bp_grenade': { name: 'Tervrajz: Repeszgránát', type: 'blueprint', learn: 'frag_grenade', icon: '📜', img: 'new/blueprint', desc: 'Elolvasva megtanulod a repeszgránát barkácsolását.', weight: 0.05, stackable: true, loot: { military: 0.2 } },
    'bp_smoke': { name: 'Tervrajz: Füstgránát', type: 'blueprint', learn: 'smoke_grenade', icon: '📜', img: 'new/blueprint', desc: 'Elolvasva megtanulod a füstgránát barkácsolását.', weight: 0.05, stackable: true, loot: { military: 0.2, industrial: 0.1 } },
    'bp_flashbang': { name: 'Tervrajz: Villanógránát', type: 'blueprint', learn: 'flashbang', icon: '📜', img: 'new/blueprint', desc: 'Elolvasva megtanulod a villanógránát barkácsolását.', weight: 0.05, stackable: true, loot: { police: 0.25 } },
    'bp_rain': { name: 'Tervrajz: Esővízgyűjtő', type: 'blueprint', learn: 'shelter:rain', icon: '📜', img: 'new/blueprint_shelter', desc: 'Elolvasva megtanulod az Esővizes Hordó összerakását a műhelyben, és esővízgyűjtőt építhetsz a menedékedbe.', weight: 0.05, stackable: true, loot: { farm: 0.3, hardware: 0.2, household: 0.1 } },
    'bp_trap': { name: 'Tervrajz: Medvecsapda', type: 'blueprint', learn: 'shelter:trap', icon: '📜', img: 'new/blueprint_shelter', desc: 'Elolvasva a menedékedhez medvecsapdát építhetsz.', weight: 0.05, stackable: true, loot: { farm: 0.25, military: 0.1 } },
    'bp_workbench': { name: 'Tervrajz: Saját Barkácsasztal', type: 'blueprint', learn: 'shelter:workbench', icon: '📜', img: 'new/blueprint_shelter', desc: 'Ritka! Elolvasva a menedékedbe barkácsasztalt építhetsz, így otthon is készíthetsz műhelyes holmit.', weight: 0.05, stackable: true, loot: { industrial: 0.06, hardware: 0.05, auto: 0.04, warehouse: 0.03 } },
    'bp_smelter': { name: 'Tervrajz: Saját Olvasztókemence', type: 'blueprint', learn: 'shelter:smelter', icon: '📜', img: 'new/blueprint_shelter', desc: 'Nagyon ritka! Elolvasva a menedékedbe olvasztókemencét építhetsz.', weight: 0.05, stackable: true, loot: { industrial: 0.04, scrap: 0.03 } },
    'bp_generator': { name: 'Tervrajz: Generátor', type: 'blueprint', learn: 'shelter:generator', icon: '📜', img: 'new/blueprint_shelter', desc: 'Elolvasva a menedékedbe generátort építhetsz.', weight: 0.05, stackable: true, loot: { industrial: 0.25, auto: 0.15, utility: 0.2 } },

    // menedék-építmény alkatrészei
    'bear_trap_part': { name: 'Medvecsapda', type: 'material', icon: '⛓', img: 'new/bear_trap', desc: 'Menedékhez: a betolakodót megsebzi (tervrajz kell az építéshez).', weight: 3, stackable: true, loot: { farm: 0.3 } },
    'generator_part': { name: 'Rozsdás Áramfejlesztő', type: 'material', icon: '🔌', img: 'new/generator', desc: 'Menedékhez: generátor építéséhez (tervrajz kell).', weight: 12, stackable: true, loot: { industrial: 0.2, auto: 0.2, utility: 0.2 } },
    'rain_barrel': { name: 'Esővizes Hordó', type: 'material', icon: '🛢', img: 'new/rain_barrel', desc: 'A menedék esővízgyűjtőjéhez kell. Néha találni is, vagy összerakhatod a műhelyben, ha elolvastad a Tervrajz: Esővízgyűjtőt (ugyanaz a tervrajz kell hozzá, mint az építéshez).', weight: 6, stackable: true, loot: { farm: 0.5, hardware: 0.3, industrial: 0.2 } }
};

// KIEGÉSZÍTŐK A FEGYVEREN (v0.1.155): a felszerelt kiegészítők a fegyver kulcsában utaznak, így a fegyverrel együtt mennek
// eladáskor, cserénél, a raktárban és a hullazsákban is. Kulcs: <fegyver>[__p<n>]__x<kiegészítő>-<állapot>+<kiegészítő>-<állapot>…
// (állapot 1–10, a rögzítési helyek sorrendjében). Ezek a változatok nincsenek felsorolva: első kérésre jönnek létre (lásd ItemKeys).
const ATT_ORDER = ['optic', 'muzzle', 'under', 'rail', 'mag'];
const ATT_MAX_DUR = 10;
const ATT_VARIANTS = new Map();
function itemKeyParse(key) {
    const s = String(key || ''), i = s.indexOf('__x');
    if (i < 0) return { pre: s, atts: {} };
    const atts = {};
    s.slice(i + 3).split('+').forEach(seg => {
        const j = seg.lastIndexOf('-'); if (j <= 0) return;
        const k = seg.slice(0, j), d = Math.round(Number(seg.slice(j + 1)));
        const a = ITEM_DB_RAW[k]; if (!a || a.type !== 'attachment' || typeof a.attach !== 'string' || !(d >= 1 && d <= ATT_MAX_DUR)) return;
        atts[a.attach] = { k, d };
    });
    return { pre: s.slice(0, i), atts };
}
function itemKeyBuild(pre, atts) {
    const segs = ATT_ORDER.filter(m => atts && atts[m] && atts[m].k).map(m => `${atts[m].k}-${Math.max(1, Math.min(ATT_MAX_DUR, Math.round(atts[m].d || ATT_MAX_DUR)))}`);
    return segs.length ? `${pre}__x${segs.join('+')}` : pre;
}
function itemAttVariant(key) {
    if (ATT_VARIANTS.has(key)) return ATT_VARIANTS.get(key);
    const { pre, atts } = itemKeyParse(key), b = ITEM_DB_RAW[pre];
    let v;
    if (b && b.type === 'weapon' && b.reqAmmo && Object.keys(atts).length && itemKeyBuild(pre, atts) === key) {
        v = Object.assign({}, b);
        ['loot', 'eventLoot', '_pendingLoot', '_pendingEvent', 'crateOnly', 'shopPrice'].forEach(f => delete v[f]);
        const kg = Object.values(atts).reduce((t, a) => t + (Number(ITEM_DB_RAW[a.k].weight) || 0), 0);
        Object.assign(v, { attOf: pre, atts, baseKey: b.baseKey || pre, stackable: false, weight: Math.round((Number(b.weight || 0) + kg) * 100) / 100 });
    }
    if (ATT_VARIANTS.size > 20000) ATT_VARIANTS.clear();
    ATT_VARIANTS.set(key, v);
    return v;
}
const itemDatabase = new Proxy(ITEM_DB_RAW, {
    get(t, k) { const v = t[k]; if (v !== undefined || typeof k !== 'string' || k.indexOf('__x') < 0) return v; return itemAttVariant(k); },
    has(t, k) { return (k in t) || (typeof k === 'string' && k.indexOf('__x') >= 0 && !!itemAttVariant(k)); },
    getOwnPropertyDescriptor(t, k) {
        const d = Reflect.getOwnPropertyDescriptor(t, k); if (d || typeof k !== 'string' || k.indexOf('__x') < 0) return d;
        const v = itemAttVariant(k); return v ? { value: v, writable: true, enumerable: false, configurable: true } : undefined;
    }
});
// a tárgykulcsok segédfüggvényei (a szerver és a kliens is ezt használja)
const ItemKeys = {
    ATT_ORDER, ATT_MAX_DUR,
    parse: itemKeyParse, build: itemKeyBuild,
    // az alap fegyver (erősítés és kiegészítők nélkül)
    base(key) { const pre = itemKeyParse(key).pre, it = ITEM_DB_RAW[pre]; return (it && it.plusOf) || pre; },
    // a kulcs erősítési szint nélkül, a kiegészítőkkel (pl. új szinthez)
    withPre(key, newPre) { return itemKeyBuild(newPre, itemKeyParse(key).atts); },
    atts(key) { return itemKeyParse(key).atts; }
};
if (typeof window !== 'undefined') window.ItemKeys = ItemKeys;
if (typeof globalThis !== 'undefined') globalThis.ItemKeys = ItemKeys;



// --- ZSÁKMÁNY-HANGOLÁS (v0.1.39): romos házak ---
// Kevesebb szemét és halmozott apróság, több ital és étel, több közelharci fegyver, ritkán lőfegyver és töltény.
(function tuneHousehold() {
    const set = (key, group, w) => { const it = itemDatabase[key]; if (!it) return; it.loot = it.loot || {}; it.loot[group] = w; };
    const scale = (key, f) => { const it = itemDatabase[key]; if (it && it.loot && it.loot.household) it.loot.household = Math.round(it.loot.household * f * 10) / 10; };
    // szemét és alapanyag: kb. 38% -> 28%
    ['rag', 'dirty_rag', 'empty_can', 'empty_jar', 'plastic_bottle', 'broken_bulb', 'old_newspaper', 'glass_shards', 'broken_toaster'].forEach(k => scale(k, 0.5));
    ['cotton_cord', 'matchbox', 'aa_batteries', 'stone', 'stick'].forEach(k => scale(k, 0.75));
    // ital és étel
    ['water_bottle', 'dirty_water', 'mint_tea', 'honey_water', 'vodka', 'moonshine'].forEach(k => scale(k, 1.6));
    ['canned_food', 'tuna_can', 'canned_bacon', 'canned_peaches', 'soup_packets', 'instant_oatmeal', 'potato'].forEach(k => scale(k, 1.25));
    // közelharci fegyver
    set('knife', 'household', 4); set('baseball_bat', 'household', 1.5); set('crowbar', 'household', 1.2);
    set('axe', 'household', 1.2); set('machete', 'household', 0.6); set('shovel', 'household', 1); set('butcher_cleaver', 'household', 0.8);
    // ritkán lőfegyver a padláson / szekrényben, és néhány töltény
    set('pipe_pistol', 'household', 0.4); set('revolver_nagant', 'household', 0.25); set('double_barrel', 'household', 0.3); set('tisza_single', 'household', 0.3);
    set('ammo_9mm', 'household', 0.6); set('ammo_buckshot', 'household', 0.6);
    // menedéképítés: ritkán a házakban is akad hozzá olyasmi, ami egy háznál előfordulhat (padlás, fészer, garázs, kert) (v0.1.40)
    [['wall_planks', 0.6], ['timber_beam', 0.4], ['plywood_panel', 0.4], ['corrugated_sheet', 0.3], ['hinge_latch', 1.5],
     ['hemp_rope', 0.8], ['iron_chain', 0.3], ['pipe', 0.4], ['concrete_mix', 0.25], ['metal_scrap', 0.6], ['gasoline_can', 0.3], ['copper_wire', 0.5],
     ['palisade_stake', 0.4], ['plank_door', 0.15], ['storm_shutter', 0.2], ['supply_crate', 0.1], ['rain_barrel', 0.15], ['sliding_bolt', 0.3]].forEach(([k, w]) => set(k, 'household', w));
    // kész menedékelemek a hozzájuk illő helyeken
    set('plank_door', 'farm', 0.3); set('corrugated_wall_panel', 'scrap', 0.3); set('corrugated_wall_panel', 'industrial', 0.2);
    set('reinforced_door', 'industrial', 0.1); set('reinforced_door', 'military', 0.15); set('storm_shutter', 'warehouse', 0.3);
    // halmozott apróságok: egyszerre kevesebb
    const cnt = (key, a, b) => { if (itemDatabase[key]) itemDatabase[key].lootCount = [a, b]; };
    cnt('copper_coins', 1, 3); cnt('candle', 1, 2); cnt('aa_batteries', 1, 1); cnt('matchbox', 1, 1);
})();

// --- ÚJ FELSZERELÉSEK (v0.1.47): a ritkás szintek kitöltése ---
Object.assign(itemDatabase, {
    'flannel_shirt': { name: 'Flanel Ing', type: 'torso', tier: 1, icon: '👕', img: 'new/flannel_shirt', desc: 'Tier 1 - Kockás favágóing, sok zsebbel (+2 Véd.)', def: 2, hpBonus: 4, bonusSlots: 8, weight: 0.4, stackable: false, loot: { household: 2, farm: 1 } },
    'leather_apron': { name: 'Bőr Munkakötény', type: 'armor', tier: 1, icon: '🦺', img: 'new/leather_apron', desc: 'Tier 1 - Vastag kovácskötény, szerszámzsebekkel (+4 Véd.)', def: 4, hpBonus: 4, bonusSlots: 5, weight: 0.9, stackable: false, loot: { hardware: 1, industrial: 0.6, farm: 0.5, kitchen: 0.3 } },
    'work_pants': { name: 'Munkásnadrág', type: 'legs', tier: 2, icon: '👖', img: 'new/work_pants', desc: 'Tier 2 - Rengeteg zseb, gyenge védelem (+3 Véd.)', def: 3, hpBonus: 6, bonusSlots: 12, weight: 0.8, stackable: false, loot: { hardware: 1, industrial: 1, warehouse: 1 } },
    'camo_hunting_pants': { name: 'Terepmintás Vadásznadrág', type: 'legs', tier: 2, icon: '👖', img: 'new/camo_hunting_pants', desc: 'Tier 2 - Strapabíró vadásznadrág (+5 Véd.)', def: 5, hpBonus: 9, bonusSlots: 8, weight: 0.8, stackable: false, loot: { farm: 0.8, sport: 0.6 } },
    'security_vest': { name: 'Biztonsági Őr Mellény', type: 'armor', tier: 2, icon: '🦺', img: 'new/security_vest', desc: 'Tier 2 - Szúrásálló betétekkel (+9 Véd.)', def: 9, hpBonus: 12, bonusSlots: 10, weight: 2.5, stackable: false, loot: { warehouse: 0.6, office: 0.4, smallgoods: 0.3 } },
    'garden_gloves': { name: 'Kertészkesztyű', type: 'gloves', tier: 1, icon: '🧤', img: 'new/garden_gloves', desc: 'Tier 1 - Gumírozott, fürge ujjak (8%-kal gyorsabb kutatás)', def: 0, hpBonus: 1, searchFast: 0.08, weight: 0.1, stackable: false, loot: { farm: 2, household: 1.5 } },
    'moto_gloves': { name: 'Motoros Bőrkesztyű', type: 'gloves', tier: 3, icon: '🧤', img: 'new/moto_gloves', desc: 'Tier 3 - Bütyökvédős bőrkesztyű (+6 Véd., +10 élet)', def: 6, hpBonus: 10, searchFast: 0.04, weight: 0.3, stackable: false, loot: { auto: 1, household: 0.3 } },
    'hunter_backpack': { name: 'Vadász Hátizsák', type: 'backpack', tier: 3, icon: '🎒', img: 'new/hunter_backpack', desc: 'Tier 3 (+58 hely, +30 kg)', bonusSlots: 58, maxWeightBonus: 30, weight: 1.6, stackable: false, loot: { sport: 0.5, farm: 0.4 } },
    'police_tac_vest': { name: 'Rendőrségi Taktikai Mellény', type: 'armor', tier: 4, icon: '🦺', img: 'new/police_tac_vest', desc: 'Tier 4 - Golyóálló, sok tárzsebbel (+22 Véd.)', def: 22, hpBonus: 30, bonusSlots: 26, weight: 4.5, stackable: false, loot: { police: 0.6 } },
    'mountain_boots': { name: 'Hegymászó Bakancs', type: 'shoes', tier: 4, icon: '🥾', img: 'new/mountain_boots', desc: 'Tier 4 - Merev talp, kevés fáradás (+7 Véd.)', def: 7, hpBonus: 12, bonusSlots: 2, fatigueRate: 0.75, weight: 1.7, stackable: false, loot: { sport: 0.4 } },
    'kevlar_gloves': { name: 'Kevlár Vágásálló Kesztyű', type: 'gloves', tier: 4, icon: '🧤', img: 'new/kevlar_gloves', desc: 'Tier 4 - Vágásálló kevlárszövés (+9 Véd., +14 élet)', def: 9, hpBonus: 14, weight: 0.3, stackable: false, loot: { police: 0.4, military: 0.3, industrial: 0.2 } },
    'armored_pants': { name: 'Páncélozott Rohamnadrág', type: 'legs', tier: 5, icon: '👖', img: 'new/armored_pants', desc: 'Tier 5 - Térd- és combvédő lemezekkel (+20 Véd.)', def: 20, hpBonus: 32, bonusSlots: 26, weight: 4, stackable: false, loot: { military: 0.08 } },
    'kevlar_boots': { name: 'Kevlár Rohambakancs', type: 'shoes', tier: 5, icon: '🥾', img: 'new/kevlar_boots', desc: 'Tier 5 - Sípcsontvédős rohambakancs (+12 Véd.)', def: 12, hpBonus: 18, bonusSlots: 4, fatigueRate: 0.85, weight: 2.2, stackable: false, loot: { military: 0.08 } },
    'assault_jacket': { name: 'Páncélozott Rohamdzseki', type: 'torso', tier: 5, icon: '🧥', img: 'new/assault_jacket', desc: 'Tier 5 - Kerámialapos rohamfelső (+32 Véd.)', def: 32, hpBonus: 48, bonusSlots: 36, weight: 6, stackable: false, loot: { military: 0.06 } },
    'military_rucksack': { name: 'Katonai Málhazsák', type: 'backpack', tier: 5, icon: '🎒', img: 'new/military_rucksack', desc: 'Tier 5 - Keretes málhazsák hálózsákkal (+130 hely, +75 kg)', bonusSlots: 130, maxWeightBonus: 75, weight: 3.5, stackable: false, loot: { military: 0.08 } },
    'shearling_coat': { name: 'Bélelt Bőrkabát', type: 'torso', tier: 4, icon: '🧥', img: 'new/shearling_coat', desc: 'Tier 4 - Báránybundás bélés, sok életerő (+15 Véd.)', def: 15, hpBonus: 34, bonusSlots: 24, fatigueRate: 0.95, weight: 2.8, stackable: false, loot: { household: 0.3, farm: 0.2 } }
});

// --- ROMLANDÓ ÉTEL (v0.1.52) ---
// A friss étel valós időben romlik (shelfH óra alatt), utána Romlott étel lesz belőle: halcsalinak még jó.
// A konzerv, a szárított, füstölt, sózott étel és a palackos ital nem romlik.
(function perishables() {
    const H = {
        // nyers hús és hal: 1 nap
        raw_pork: 24, raw_chicken: 24, raw_mutant_meat: 24, raw_game_meat: 24, raw_beef: 24,
        fish_crucian: 24, fish_carp: 24, fish_pike: 24, fish_catfish: 24, fresh_milk: 24,
        // főtt, sült étel, friss ital: 2 nap
        roast_pork: 48, roast_beef: 48, fried_eggs: 48, grilled_fish: 48, mutant_steak: 48, chili_pot: 48, fish_and_chips: 48,
        sausages: 48, ham_slices: 48, forest_mushrooms: 48, coffee: 24, hot_cocoa: 24, mint_tea: 48,
        // pékáru, tojás, zöldség: 3–7 nap
        eggs: 72, bread_loaf: 72, tortilla: 96, muffin: 72, pogacsa: 72, tomato: 96, honey_water: 72,
        carrot: 168, kvass: 168, potato: 336, kolbasz: 336, cured_meat: 336
    };
    Object.entries(H).forEach(([k, h]) => { if (itemDatabase[k]) itemDatabase[k].shelfH = h; });
    itemDatabase.spoiled_food = { name: 'Romlott Étel', type: 'food', icon: '🥩', img: 'new/spoiled_food', desc: 'Megromlott. Megenni veszélyes, de halcsalinak még jó!', effects: { hunger: 2, hp: -12 }, weight: 0.3, stackable: true };
})();

// --- FÉMMUNKA (v0.1.48): az olvasztóban tömböt öntesz, a műhelyben abból lesz a jobb holmi ---
Object.assign(itemDatabase, {
    'copper_ingot': { name: 'Réztömb', type: 'material', icon: '🧱', img: 'new/copper_ingot', desc: 'Olvasztott réz. Rézspirálhoz, sárgarézhez', weight: 1, stackable: true },
    'lead_ingot': { name: 'Ólomtömb', type: 'material', icon: '🧱', img: 'new/lead_ingot', desc: 'Olvasztott ólom. A műhelyben sörétet önthetsz belőle', weight: 1.5, stackable: true },
    'aluminium_ingot': { name: 'Alumíniumtömb', type: 'material', icon: '🧱', img: 'new/aluminium_ingot', desc: 'Konzervdobozokból olvasztva. Könnyű lemezekhez', weight: 0.5, stackable: true },
    'steel_ingot': { name: 'Edzett Acéltömb', type: 'material', icon: '🧱', img: 'new/steel_ingot', desc: 'Olajban edzett acél. Kovácsolt pengékhez, sisakhoz', weight: 1.2, stackable: true },
    'brass_ingot': { name: 'Sárgaréztömb', type: 'material', icon: '🧱', img: 'new/brass_ingot', desc: 'Hüvelyekből és rézből olvasztva', weight: 1, stackable: true },
    'lead_shot': { name: 'Ólomsörét', type: 'material', icon: '🔸', img: 'new/lead_shot', desc: 'Öntött ólomgolyók. Vele több töltény lesz az újratöltésből', weight: 0.02, stackable: true },
    'copper_coil': { name: 'Rézspirál', type: 'material', icon: '🔌', img: 'new/copper_coil', desc: 'Tekercselt réz. Áramfejlesztőhöz', weight: 0.6, stackable: true },
    'aluminium_sheet': { name: 'Alumíniumlemez', type: 'material', icon: '🧱', img: 'new/aluminium_sheet', desc: 'Vékony, könnyű lemez páncélhoz', weight: 0.2, stackable: true },
    'forged_knife': { name: 'Kovácsolt Kés', type: 'weapon', slot: 'melee', tier: 3, icon: '🔪', img: 'new/forged_knife', desc: 'Tier 3 - Saját kovácsolású penge (+24 Sebzés). Nyúzásnál +1 hús', dmg: 24, weight: 0.5, stackable: false },
    'forged_axe': { name: 'Kovácsolt Fejsze', type: 'weapon', slot: 'melee', tier: 3, icon: '🪓', img: 'new/forged_axe', desc: 'Tier 3 - Harcra és favágásra (+27 Sebzés)', dmg: 27, weight: 1.8, stackable: false },
    'brass_knuckles': { name: 'Sárgaréz Boxer', type: 'weapon', slot: 'melee', tier: 2, icon: '👊', img: 'new/brass_knuckles', desc: 'Tier 2 - Könnyű, mindig kéznél (+15 Sebzés)', dmg: 15, weight: 0.3, stackable: false },
    'alu_plate_vest': { name: 'Könnyű Alumínium Lemezmellény', type: 'armor', tier: 3, icon: '🦺', img: 'new/alu_plate_vest', desc: 'Tier 3 - Szegecselt alulemezek, alig nehéz (+12 Véd.)', def: 12, hpBonus: 16, bonusSlots: 18, weight: 1.8, stackable: false },
    'repair_kit': { name: 'Szerelőkészlet', type: 'tool', durability: 5, icon: '🧰', img: 'new/repair_kit', desc: 'Bármit megjavít terepen is, nagyot (5 javítás)', weight: 1.5, stackable: false, loot: { hardware: 0.15, auto: 0.15 } },
    'forged_spear': { name: 'Kovácsolt Lándzsa', type: 'weapon', slot: 'melee', tier: 3, icon: '🗡️', img: 'new/forged_spear', desc: 'Tier 3 - Acélhegy hosszú nyélen (+28 Sebzés)', dmg: 28, weight: 2.2, stackable: false },
    'cast_iron_pot': { name: 'Öntöttvas Bogrács', type: 'tool', icon: '🍲', img: 'new/cast_iron_pot', desc: 'Főzéshez és vízforraláshoz. Nem kopik el, de nehéz', weight: 3, stackable: false, loot: { kitchen: 0.2, farm: 0.15 } },
    'forged_helmet': { name: 'Kovácsolt Acélsisak', type: 'helmet', tier: 3, icon: '🪖', img: 'new/forged_helmet', desc: 'Tier 3 - Szegecselt acél, bőrbéléssel (+9 Véd.)', def: 9, hpBonus: 12, weight: 1.4, stackable: false }
});

// --- FELSZERELÉS ÚJRAOSZTÁSA (v0.1.46) ---
// Minden szintnek (tier) saját sávja van, és a sávon belül a tárgyak különböznek: van, ami a védelemre
// és az életerőre megy (kevesebb zsebbel), és van, ami a helyre (gyengébb védelemmel). A magasabb szint
// mindig jobb sávban van, így egy T2-es nem ad több helyet, mint a T3-asok. Senkitől nem veszünk el semmit:
// csak emelés történt, és néhány túl erős tárgy feljebb lépett egy szintet (így a tartóssága is nő).
//   Felső:    T1 véd 1–3, hely 3–8 · T2 véd 3–6, hely 8–14 · T3 véd 7–12, hely 14–22 · T4 véd 14–22, hely 22–34
//   Nadrág:   T1 véd 0–2, hely 2–6 · T2 véd 2–5, hely 6–12 · T3 véd 5–9, hely 12–19 · T4 véd 10–15, hely 20–25
//   Mellény:  T1 véd 1–4, hely 4–10 · T2 véd 4–9, hely 10–20 · T3 véd 9–16, hely 18–30 · T4 véd 18–30, hely 12–30
//   Sisak:    T1 véd 1–2 · T2 véd 2–5 · T3 véd 5–10 · T4 véd 10–18 · T5 különleges
//   Cipő:     T1 véd 0–1 · T2 véd 1–3 · T3 véd 3–7 · T4 véd 7–10 (a fáradás a sávon belül változik)
//   Táska:    T1 8–20 hely · T2 25–45 · T3 50–70 · T4 80–100 · T5 120
// [tier, védelem, életerő, hely]
(function tuneGear() {
    const T = {
        // felsők
        tshirt: [1, 1, 2, 3], kodar_top: [1, 2, 3, 4], rapid_polo: [1, 2, 3, 6],
        camo_cloak: [2, 3, 5, 8], windbreaker: [2, 3, 6, 9], borostyan_sweater: [2, 5, 9, 8], doki_coat: [2, 3, 6, 12],
        hoodie: [2, 4, 8, 11], szurkefarkas_hoodie: [2, 5, 10, 13],
        leather_jacket: [3, 11, 18, 14], vadkan_softshell: [3, 8, 15, 18], sines_jacket: [3, 10, 18, 17], parka: [3, 7, 14, 20], nordvarg_coat: [3, 12, 22, 22],
        ghillie_suit: [4, 14, 25, 22], firefighter_suit: [4, 18, 30, 22], military_jacket: [4, 16, 28, 24], rhino_combat: [4, 20, 34, 33], gorka_jacket: [4, 22, 38, 33],
        seva_suit: [5, 30, 45, 26],
        // nadrágok
        kodar_tights: [1, 1, 2, 2], shorts: [1, 0, 1, 5], nyulcipo_pants: [1, 1, 3, 5],
        wool_trousers: [2, 3, 7, 7], jeans: [2, 4, 7, 9],
        leather_pants: [3, 9, 15, 13], szurkefarkas_cargo: [3, 5, 10, 15], vadkan_hikers: [3, 7, 13, 16], kertesz_overalls: [3, 7, 12, 19],
        tactical_pants: [4, 10, 18, 21], gorka_pants: [4, 14, 25, 22], rhino_pants: [4, 12, 20, 25],
        // mellények, páncélok
        hivis_vest: [1, 2, 3, 6], csuka_vest: [2, 4, 8, 19],
        hunting_vest: [3, 10, 14, 26], paca_vest: [3, 15, 20, 18], szurkefarkas_rig: [3, 9, 14, 30],
        kevlar_vest: [4, 25, 35, 14], rhino_plate: [4, 18, 26, 22],
        '6b43_armor': [5, 45, 60, 28],
        // sisakok, sapkák
        earflap_cap: [2, 3, 6, 1],
        ushanka: [3, 5, 9, 1], half_respirator: [3, 5, 8, 0], motorcycle_helmet: [3, 7, 12, 0], hard_hat: [3, 6, 10, 0], knight_helmet: [3, 10, 8, 0], welding_mask: [3, 8, 12, 0],
        gp5_mask: [4, 10, 15, 0], m50_gas_mask: [4, 11, 16, 0], fire_helmet: [4, 12, 18, 0],
        // cipők
        sneakers: [2, 2, 3, 0], rubber_boots: [2, 3, 4, 0], approach_shoes: [2, 1, 3, 0],
        steel_toe_boots: [3, 6, 8, 0], hiking_boots: [3, 4, 6, 1], desert_boots: [3, 3, 5, 1],
        combat_boots: [4, 8, 12, 2], rhino_boots: [4, 7, 13, 4]
    };
    const W = { leather_backpack: [3, 52, 28] }; // táska: [tier, hely, kg]
    const set = (it, tier, def, hp, slots) => { it.tier = tier; it.def = def; it.hpBonus = hp; it.bonusSlots = slots; };
    Object.entries(T).forEach(([k, v]) => { if (itemDatabase[k]) set(itemDatabase[k], v[0], v[1], v[2], v[3]); });
    Object.entries(W).forEach(([k, v]) => { const it = itemDatabase[k]; if (it) { it.tier = v[0]; it.bonusSlots = v[1]; it.maxWeightBonus = v[2]; } });
    // v0.1.55: a teherbírás a helyhez igazodik (helyenként 0,7 kg), hogy a hely is el tudjon fogyni, ne csak a súly
    Object.values(itemDatabase).forEach(it => { if (it.type === 'backpack' && it.bonusSlots) it.maxWeightBonus = Math.round(it.bonusSlots * 0.7); });
    // a leírás zárójeles része a valódi értékekből (a kesztyűknél egyedi szöveg van, azt nem bántjuk)
    const statText = (it) => {
        const p = [];
        if (it.def) p.push(`+${it.def} Véd.`);
        if (it.hpBonus) p.push(`+${it.hpBonus} Max HP`);
        if (it.bonusSlots) p.push(`+${it.bonusSlots} hely`);
        if (it.maxWeightBonus) p.push(`+${it.maxWeightBonus} kg`);
        if (it.fatigueRate && it.fatigueRate !== 1) p.push(`${it.fatigueRate < 1 ? '-' : '+'}${Math.round(Math.abs(1 - it.fatigueRate) * 100)}% fáradtság`);
        return p.length ? p.join(', ') : '0 Véd.';
    };
    Object.values(itemDatabase).forEach(it => {
        if (!['torso', 'legs', 'armor', 'helmet', 'shoes', 'backpack'].includes(it.type) || !it.tier || typeof it.desc !== 'string') return;
        let d = it.desc.replace(/^Tier \d/, `Tier ${it.tier}`);
        d = d.replace(/\(([^)]*(Véd|hely|fáradtság|Max HP)[^)]*)\)/, `(${statText(it)})`);
        it.desc = d;
    });
})();

// --- ÚJ TÁRGYAK (v0.1.61): ruhák, grillezés, füstölés, csapdák ---
(function () {
    const add = (key, def) => { itemDatabase[key] = def; };
    // ruhák
    add('tracksuit_top', { name: 'Melegítő Felső', type: 'torso', tier: 1, icon: '👕', img: 'new/tracksuit_top', desc: 'Tier 1 - Cipzáras melegítő (+2 Véd., +4 Max HP, +5 hely)', def: 2, hpBonus: 4, bonusSlots: 5, weight: 0.5, stackable: false, loot: { sport: 2, household: 1, school: 1 } });
    add('tracksuit_pants', { name: 'Melegítő Nadrág', type: 'legs', tier: 1, icon: '👖', img: 'new/tracksuit_pants', desc: 'Tier 1 - Kényelmes, zsebes (+1 Véd., +3 Max HP, +4 hely)', def: 1, hpBonus: 3, bonusSlots: 4, weight: 0.4, stackable: false, loot: { sport: 2, household: 1, school: 1 } });
    add('work_overalls', { name: 'Munkásoverál', type: 'legs', tier: 2, icon: '👖', img: 'new/work_overalls', desc: 'Tier 2 - Vastag vászon, sok zseb (+5 Véd., +8 Max HP, +14 hely)', def: 5, hpBonus: 8, bonusSlots: 14, weight: 1.1, stackable: false, loot: { hardware: 1, industrial: 1, auto: 1, farm: 0.6 } });
    add('balaclava', { name: 'Símaszk', type: 'helmet', tier: 2, icon: '🧢', img: 'new/balaclava', desc: 'Tier 2 - Kötött arcmaszk (+3 Véd., +6 Max HP)', def: 3, hpBonus: 6, weight: 0.1, stackable: false, loot: { sport: 1, police: 0.6, military: 0.6, household: 0.3 } });
    add('moto_jacket', { name: 'Motoros Bőrdzseki', type: 'torso', tier: 3, icon: '🧥', img: 'new/moto_jacket', desc: 'Tier 3 - Protektoros bőrdzseki (+11 Véd., +18 Max HP, +12 hely)', def: 11, hpBonus: 18, bonusSlots: 12, weight: 2.2, stackable: false, loot: { auto: 0.6, scrap: 0.6, household: 0.2 } });
    add('hunting_jacket', { name: 'Vadászkabát', type: 'torso', tier: 3, icon: '🧥', img: 'new/hunting_jacket', desc: 'Tier 3 - Viaszolt vászon, töltényzsebek (+9 Véd., +16 Max HP, +24 hely)', def: 9, hpBonus: 16, bonusSlots: 24, weight: 1.8, stackable: false, loot: { farm: 0.7, sport: 0.5 } });
    // grillezés, füstölés
    add('grill_grate', { name: 'Grillrács', type: 'tool', durability: 40, icon: '🍽', img: 'new/grill_grate', desc: 'Tűz fölé: a hús grillezve laktatóbb (Barkács → Vadászat)', weight: 0.8, stackable: false, loot: { kitchen: 1, household: 0.8, farm: 0.4 } });
    add('smoker_box', { name: 'Füstölőláda', type: 'tool', durability: 30, icon: '🔥', img: 'new/smoker_box', desc: 'A füstölt hús nem romlik meg (Barkács → Vadászat)', weight: 3, stackable: false, loot: { farm: 0.5, household: 0.2 } });
    add('grilled_steak', { name: 'Grillezett Hús', type: 'food', icon: '🥩', img: 'new/grilled_steak', desc: '+45 Étel. Rácson sütve, szaftos', effects: { hunger: 45 }, weight: 0.4, stackable: true, shelfH: 48 });
    add('smoked_meat', { name: 'Füstölt Hús', type: 'food', icon: '🥓', img: 'new/smoked_meat', desc: '+35 Étel. Füstölve: nem romlik meg', effects: { hunger: 35 }, weight: 0.3, stackable: true });
    // csapdák: kihelyezed a térképen, pár óra múlva megnézed, van-e benne valami
    add('rabbit_snare', { name: 'Nyúlcsapda', type: 'tool', trap: 'snare', icon: '🪤', img: 'new/rabbit_snare', desc: 'Helyezd ki bárhol (a tárgy lapján: Kihelyezem). 2 óra múlva nézd meg: nyúl vagy fácán lehet benne. 5-ször használható.', weight: 0.2, stackable: true, loot: { farm: 1, sport: 0.4, household: 0.3 } });
    add('fish_trap', { name: 'Varsa', type: 'tool', trap: 'fish', icon: '🐟', img: 'new/fish_trap', desc: 'Víz mellé helyezd ki. 3 óra múlva nézd meg: hal lehet benne. 5-ször használható.', weight: 1, stackable: true, loot: { farm: 0.6, sport: 0.4 } });
})();

// --- BÁNYÁSZAT (v0.1.235): csákányok (közelharci fegyverként is, fejleszthetők) és a bányászott anyagok ---
// mine: a csákány ereje (1–5): gyorsabb bányászás, több érc, és a nagyobbakkal a ritkább ércek is.
(function () {
    const add = (key, def) => { itemDatabase[key] = def; };
    add('rusty_pickaxe', { name: 'Rozsdás Csákány', type: 'weapon', slot: 'melee', tier: 1, mine: 1, icon: '⛏', img: 'new/rusty_pickaxe', desc: 'Tier 1 - Bányászathoz (kő, vasérc, szén). Harcban is jó (+12 Sebzés)', dmg: 12, durability: 60, weight: 2.4, stackable: false });
    if (itemDatabase.pickaxe) Object.assign(itemDatabase.pickaxe, { mine: 2, desc: 'Tier 2 - Bányászathoz (rézérc is). Harcban is jó (+18 Sebzés)' });
    add('forged_pickaxe', { name: 'Kovácsolt Csákány', type: 'weapon', slot: 'melee', tier: 3, mine: 3, icon: '⛏', img: 'new/forged_pickaxe', desc: 'Tier 3 - Edzett acélhegy: ólomérc és kvarc is (+26 Sebzés)', dmg: 26, durability: 135, weight: 2.6, stackable: false });
    add('military_pickaxe', { name: 'Katonai Feszítőcsákány', type: 'weapon', slot: 'melee', tier: 4, mine: 4, icon: '⛏', img: 'new/military_pickaxe', desc: 'Tier 4 - Utászcsákány: drágakő és Hullámkő is akadhat (+32 Sebzés)', dmg: 32, durability: 180, weight: 2.9, stackable: false, loot: { military: 0.15, industrial: 0.05 } });
    add('pneumatic_breaker', { name: 'Pneumatikus Fejtőkalapács', type: 'weapon', slot: 'melee', tier: 5, mine: 5, icon: '⛏', img: 'new/pneumatic_breaker', desc: 'Tier 5 - A leggyorsabb és legbőkezűbb bányászeszköz (+38 Sebzés)', dmg: 38, durability: 220, weight: 8.5, stackable: false, loot: { industrial: 0.04, military: 0.03 } });
    add('coal', { name: 'Kőszén', type: 'material', icon: '⚫', img: 'new/coal', desc: 'Bányászott szén: az olvasztóban érccel acél-, réz- és ólomtömb lesz belőle', weight: 0.6, stackable: true, sellValue: 3 });
    add('lead_ore', { name: 'Ólomérc', type: 'material', icon: '🪨', img: 'new/lead_ore', desc: 'Nehéz, szürke érc: ólomtömb lesz belőle (lőszerhez)', weight: 1.6, stackable: true, sellValue: 4 });
    add('quartz', { name: 'Kvarckristály', type: 'material', icon: '💎', img: 'new/quartz', desc: 'Áttetsző kristály: a kereskedők szívesen megveszik, az olvasztóban üveg lesz belőle', weight: 0.4, stackable: true, sellValue: 18 });
    add('uncut_gem', { name: 'Nyers Drágakő', type: 'valuable', icon: '💎', img: 'new/uncut_gem', desc: 'Csiszolatlan drágakő a mélyből. Jó pénzt ér.', weight: 0.1, stackable: true, sellValue: 120 });
})();

// --- LÖVÉSZÁRKOK (v0.1.238, benedek ötlete): fémkereső, a kiásott régi holmik és a második világháborús fegyverek ---
// READY: ezeknek már megvan a saját képe (new/<kulcs>.webp); a többi addig egy hasonló meglévő képet mutat.
(function () {
    const READY = new Set(['metal_detector', 'trench', 'rusty_ammo', 'old_ordnance', 'tnt', 'army_spoon', 'war_badge', 'stahlhelm', 'ssh40', 'old_army_boots', 'old_greatcoat', 'ammo_792', 'ammo_145', 'mauser_98k', 'luger_p08', 'gewehr43', 'mp38', 'stg44', 'mg34', 'mp40', 'dp28', 'svt40', 'mg42', 'ptrd41']);
    const PH = {
        metal_detector: 'new/gps_device', trench: 'new/mine_rock', rusty_ammo: 'drawn_ammo_sniper', old_ordnance: 'new/frag_grenade', tnt: 'new/frag_grenade',
        army_spoon: 'new/ladle_spoon', war_badge: 'drawn_soviet_badge', stahlhelm: 'new/forged_helmet', ssh40: 'new/forged_helmet',
        old_army_boots: 'SURV-1138_protective_gaiter_boots', old_greatcoat: 'new/nordvarg_coat', ammo_792: 'drawn_ammo_762', ammo_145: 'drawn_ammo_sniper',
        mauser_98k: 'new/nagant_carbine', luger_p08: 'weapon_makarov', gewehr43: 'new/sks', mp38: 'weapon_submachine_ppsh', mp40: 'weapon_submachine_ppsh',
        stg44: 'new/stg44', mg34: 'weapon_rpk_machinegun', mg42: 'weapon_rpk_machinegun', dp28: 'weapon_rpk_machinegun', svt40: 'new/sks', ptrd41: 'new/gepard_rifle',
        pu_scope: 'new/rifle_scope', field_bayonet: 'new/bayonet', flash_hider: 'new/compensator', saddle_drum: 'new/drum_mag'
    };
    const img = (k) => READY.has(k) ? 'new/' + k : PH[k];
    const add = (key, def) => { itemDatabase[key] = Object.assign({ img: img(key) }, def); };
    add('metal_detector', { name: 'Fémkereső', type: 'tool', passive: true, icon: '📡', desc: 'Kiegészítőként a karakteren: néha jelez, ha a városban valami fém van elásva. Ásóval áshatod ki: pénz, érmék, ékszer.', weight: 1.4, stackable: false, loot: { hardware: 0.3, sport: 0.15, military: 0.2, farm: 0.1 } });
    // a kiásott holmik
    add('rusty_ammo', { name: 'Rozsdás Éles Lőszer', type: 'material', icon: '🔸', desc: 'Évtizedekig a földben volt: fegyverbe már nem jó, de szétszedve lőpor és hüvely lesz belőle.', weight: 0.03, stackable: true, sellValue: 1 });
    add('old_ordnance', { name: 'Rozsdás Puskagránát', type: 'material', icon: '💣', desc: 'Régi, fel nem robbant töltet. Óvatosan szétszedve trotil lesz belőle.', weight: 0.6, stackable: true, sellValue: 15 });
    add('tnt', { name: 'Trotil', type: 'material', icon: '🧱', desc: 'Régi robbanóanyag. A műhelyben kézigránát készíthető belőle.', weight: 0.2, stackable: true, sellValue: 20, loot: { military: 0.05 } });
    add('army_spoon', { name: 'Régi Katonai Kanál', type: 'material', icon: '🥄', desc: 'Horpadt alumínium kanál a lövészárokból. Szétszedve fém, vagy eladhatod.', weight: 0.05, stackable: true, sellValue: 4 });
    add('war_badge', { name: 'Régi Katonai Kitüntetés', type: 'collectible', icon: '🎖', desc: 'Egy rég elfeledett katona érdemrendje. A gyűjtők jó pénzt adnak érte.', weight: 0.05, stackable: true, sellValue: 60 });
    add('stahlhelm', { name: 'M35 Acélsisak', type: 'helmet', tier: 3, icon: '🪖', desc: 'Tier 3 - Régi német rohamsisak a lövészárokból (+9 Véd., +12 Max HP)', def: 9, hpBonus: 12, weight: 1.3, stackable: false });
    add('ssh40', { name: 'SSh-40 Rohamsisak', type: 'helmet', tier: 3, icon: '🪖', desc: 'Tier 3 - Régi szovjet acélsisak a lövészárokból (+10 Véd., +10 Max HP)', def: 10, hpBonus: 10, weight: 1.35, stackable: false });
    add('old_army_boots', { name: 'Régi Katonai Bakancs', type: 'shoes', tier: 2, icon: '🥾', desc: 'Tier 2 - Kemény, szögezett talpú bakancs (+4 Véd., +5 Max HP, -5% fáradtság)', def: 4, hpBonus: 5, fatigueRate: 0.95, weight: 1.3, stackable: false });
    add('old_greatcoat', { name: 'Régi Katonaköpeny', type: 'torso', tier: 3, icon: '🧥', desc: 'Tier 3 - Vastag posztóköpeny (+12 Véd., +20 Max HP, +20 hely)', def: 12, hpBonus: 20, bonusSlots: 20, weight: 2.4, stackable: false });
    // lőszerek
    add('ammo_792', { name: '7.92x57mm Mauser', type: 'ammo', icon: '🔸', desc: 'Régi német puskalőszer (Mauser 98k, Gewehr 43, StG 44, MG 34, MG 42)', ammoType: 'ammo_792', weight: 0.03, stackable: true, lootCount: [5, 12], loot: { military: 0.6 } });
    add('ammo_145', { name: '14.5x114mm Páncéltörő', type: 'ammo', icon: '🔸', desc: 'Óriási páncéltörő lőszer a PTRD-hez', ammoType: 'ammo_145', weight: 0.2, stackable: true, lootCount: [2, 4], loot: { military: 0.04 } });
    // második világháborús fegyverek (a már meglévő PPSh-41 és Mosin-Nagant maradnak)
    const GUN = (key, name, slot, tier, dmg, ammo, w, txt) => add(key, { name, type: 'weapon', slot, tier, icon: slot === 'secondary' ? '🔫' : '🎯', desc: `Tier ${tier} - ${txt} (+${dmg} Sebzés)`, dmg, reqAmmo: ammo, weight: w, stackable: false, old: true });
    GUN('mauser_98k', 'Mauser 98k Puska', 'weapon', 3, 90, 'ammo_792', 4, 'Régi német ismétlőpuska');
    GUN('luger_p08', 'Luger P08 Pisztoly', 'secondary', 3, 44, 'ammo_9mm', 0.9, 'Régi német pisztoly');
    GUN('gewehr43', 'Gewehr 43 Félautomata', 'weapon', 3, 87, 'ammo_792', 4.3, 'Régi német félautomata puska');
    GUN('mp38', 'MP38 Géppisztoly', 'weapon', 3, 68, 'ammo_9mm', 4.1, 'Régi német géppisztoly');
    GUN('stg44', 'StG 44 Gépkarabély', 'weapon', 4, 110, 'ammo_792', 4.6, 'A világ első gépkarabélya');
    GUN('mg34', 'MG 34 Géppuska', 'weapon', 4, 118, 'ammo_792', 8, 'Régi német géppuska, nehéz');
    GUN('mp40', 'MP40 Géppisztoly', 'weapon', 4, 98, 'ammo_9mm', 4, 'A legismertebb régi géppisztoly');
    GUN('dp28', 'DP-28 Golyószóró', 'weapon', 4, 115, 'ammo_sniper', 7.5, 'Régi szovjet tányértáras golyószóró');
    GUN('svt40', 'SVT-40 Félautomata', 'weapon', 4, 108, 'ammo_sniper', 3.9, 'Régi szovjet félautomata puska');
    GUN('mg42', 'MG 42 Géppuska', 'weapon', 5, 165, 'ammo_792', 8.5, 'Hitler fűrésze: iszonyú tűzgyorsaság');
    GUN('ptrd41', 'PTRD-41 Páncéltörő Puska', 'weapon', 5, 200, 'ammo_145', 12, 'Óriási egylövetű páncéltörő puska');
})();

// --- TÁROLÓK ÉS REJTEKHELY (v0.1.60) ---
// A tárolót a menedékbe lehet beépíteni (a raktár nagyobb lesz), a rejtekhely ládát bárhol el lehet ásni.
(function () {
    const add = (key, def) => { itemDatabase[key] = def; };
    add('storage_crate', { name: 'Tárolóláda', type: 'tool', storage: 10, icon: '📦', img: 'new/storage_crate', desc: 'Építsd be a menedékedbe: +10 raktárhely (legfeljebb 3 darab).', weight: 6, stackable: false, loot: { warehouse: 0.3, household: 0.1 } });
    add('metal_locker', { name: 'Fémszekrény', type: 'tool', storage: 20, icon: '🗄', img: 'new/metal_locker', desc: 'Építsd be a menedékedbe: +20 raktárhely (legfeljebb 3 darab).', weight: 12, stackable: false, loot: { office: 0.1, industrial: 0.1, school: 0.1 } });
    add('gun_safe', { name: 'Páncélszekrény', type: 'tool', storage: 30, icon: '🔒', img: 'new/gun_safe', desc: 'Építsd be a menedékedbe: +30 raktárhely (legfeljebb 3 darab).', weight: 20, stackable: false, loot: { police: 0.05, valuables: 0.05, military: 0.05 } });
    // v0.1.152: nagyobb tárolók
    add('tarp_crate', { name: 'Ponyvás Raktárláda', type: 'tool', storage: 40, icon: '📦', img: 'SURV-2201_wooden_supply_crate', desc: 'Építsd be a menedékedbe: +40 raktárhely (legfeljebb 3 darab).', weight: 16, stackable: false, loot: { warehouse: 0.08, military: 0.05, farm: 0.04 } });
    add('army_chest', { name: 'Vasalt Konténerláda', type: 'tool', storage: 60, icon: '🧰', img: 'new/army_chest', desc: 'Építsd be a menedékedbe: +60 raktárhely (legfeljebb 3 darab).', weight: 25, stackable: false, loot: { military: 0.03, warehouse: 0.02 } });
    add('lotto_ticket', { name: 'Lottószelvény', type: 'tool', icon: '🎟', weight: 0, stackable: true, noSell: true, // v0.1.174
        desc: 'A Zóna Lottó szelvényed. Koppints rá, és megnézheted a számaidat, húzás után pedig azt is, hány találatod lett. Ha már nem kell, kidobhatod.' });
    add('safehouse_kit', { name: 'Rejtekház-csomag', type: 'tool', icon: '🏚', img: 'new/safehouse_kit', weight: 6, stackable: false,
        desc: 'Egy második, kisebb hely a menedékedtől távol (legalább 1 km): ágy pihenéshez és gyógyuláshoz, és egy 50 helyes raktár. Főzni, barkácsolni és építeni csak a menedékben lehet. Csak egy rejtekházad lehet, 3 naponta áthelyezheted.' });
    add('trench_lighter', { name: 'Lövészárok-öngyújtó', type: 'tool', durability: 60, icon: '🔥', img: 'new/trench_lighter', weight: 0.05, stackable: false, // v0.1.176
        desc: 'Hüvelyből készült öngyújtó: tüzet gyújt és meggyújtja a gyertyát, fáklyát, lámpát. Gyufa helyett ez megy először. 60 gyújtás, utána lámpaolajjal újratöltheted.' });
    add('casing_lure', { name: 'Hüvelyvillantó', type: 'tool', durability: 20, icon: '🎣', img: 'new/casing_lure', weight: 0.03, stackable: false,
        desc: 'Csillogó műcsali hüvelyből. Horgászatnál nem fogy el, mint a giliszta, csak kopik (20 dobás). A ragadozók, főleg a csuka, jobban szeretik.' });
    add('gps_tracker', { name: 'Nyomkövető', type: 'tool', passive: true, icon: '📍', img: 'new/gps_tracker', weight: 0.15, stackable: false, loot: { police: 0.5, auto: 0.4, smallgoods: 0.25, office: 0.15, military: 0.3 }, // v0.1.177
        desc: 'Kis GPS jeladó. Ha a partyban neked és a társadnak is van, a térképen bárhonnan látjátok egymást, az életerejével együtt. Van egy saját kódja is: akinek megadod, és GPS készüléke van, bárhonnan lát téged. Ha leveszed, senki nem lát. (Kiegészítőként a karakterre kell tenni.)' });
    add('zone_locator', { name: 'Zóna-lokátor', type: 'tool', passive: true, icon: '📡', img: 'new/zone_locator', weight: 0.4, stackable: false, sellValue: 1000, shopPrice: 10000, // v0.1.221; v0.1.238: 10 millió helyett 1 millió Ft
        desc: 'Kézi lokátor a kereskedőktől. Kiegészítőként a térkép szélén jelzi a legközelebbi kereskedő, bank, kórház és a menedéked irányát és távolságát.' });
    add('gps_device', { name: 'GPS Készülék', type: 'tool', passive: true, icon: '🛰', img: 'new/gps_device', weight: 0.3, stackable: false, loot: { military: 0.25, police: 0.15, auto: 0.15, sport: 0.1, office: 0.05 }, // v0.1.179
        desc: 'Kézi GPS. Koordinátát írhatsz be (pl. a rádióból), és a pont megjelenik a térképeden; ha vörös zónába esik, a zóna köre is. Mások nyomkövető-kódját is beírhatod: bárhonnan látod őket, amíg rajtuk van a nyomkövető. (Kiegészítőként a karakterre kell tenni.)' });
    add('fertilizer', { name: 'Műtrágya (salétrom)', type: 'material', icon: '🌱', img: 'new/fertilizer', weight: 1, stackable: true, loot: { farm: 3, hardware: 1.2, warehouse: 0.4 }, // v0.1.176
        desc: 'Salétromos műtrágya egy szakadt zsákban. Faszénnel és gyufával lőport lehet keverni belőle a műhelyben.' });
    add('hideout_box', { name: 'Rejtekhely Láda', type: 'tool', icon: '🕳', img: 'new/hideout_box', desc: 'Áss el bárhol: 12 helyes titkos rejtekhely, amit csak te látsz a térképen és csak te nyithatsz ki. Legfeljebb 3 lehet.', weight: 3, stackable: true, loot: { warehouse: 0.1, farm: 0.1 } });
})();

// --- MELEG SZETTEK (v0.1.73) ---
// Három téli szett, darabonként 5 ruhával (sapka, felső, nadrág, cipő, kesztyű). Ha 3 darabot viselsz egy szettből,
// szettbónusz jár, mind az 5-nél nagyobb (public/js/stats.js, SETS).
(function () {
    const add = (key, def) => { itemDatabase[key] = { stackable: false, ...def }; };
    // 1) Falusi téli szett – gyakori, háztartásokban
    const F = { set: 'falusi' };
    add('knit_wool_hat', { ...F, name: 'Kötött Gyapjúsapka', type: 'helmet', tier: 2, icon: '🧢', img: 'new/knit_wool_hat', desc: 'Tier 2 - Falusi téli szett (+3 Véd., +6 élet)', def: 3, hpBonus: 6, weight: 0.2, loot: { household: 1.2, smallgoods: 0.6 } });
    add('knit_sweater', { ...F, name: 'Vastag Kötött Pulóver', type: 'torso', tier: 2, icon: '👕', img: 'new/knit_sweater', desc: 'Tier 2 - Falusi téli szett (+5 Véd., +9 élet, +8 hely)', def: 5, hpBonus: 9, bonusSlots: 8, weight: 0.9, loot: { household: 1 } });
    add('lined_work_pants', { ...F, name: 'Bélelt Munkanadrág', type: 'legs', tier: 2, icon: '👖', img: 'new/lined_work_pants', desc: 'Tier 2 - Falusi téli szett (+4 Véd., +7 élet, +8 hely)', def: 4, hpBonus: 7, bonusSlots: 8, weight: 0.9, loot: { household: 0.8, farm: 0.6, hardware: 0.3 } });
    add('felt_boots', { ...F, name: 'Nemezcsizma', type: 'shoes', tier: 2, icon: '🥾', img: 'new/felt_boots', desc: 'Tier 2 - Falusi téli szett (+3 Véd., +6 élet, -3% fáradás)', def: 3, hpBonus: 6, fatigueRate: 0.97, weight: 1.1, loot: { household: 0.8, farm: 0.6 } });
    add('knit_mittens', { ...F, name: 'Kötött Egyujjas Kesztyű', type: 'gloves', tier: 1, icon: '🧤', img: 'new/knit_mittens', desc: 'Tier 1 - Falusi téli szett (+2 Véd., +4 élet)', def: 2, hpBonus: 4, weight: 0.2, loot: { household: 1.2, smallgoods: 0.5 } });
    // 2) Vadász téli szett – ritkább, vadász- és sportboltokban, tanyákon
    const V = { set: 'vadasz' };
    add('fur_hunter_hat', { ...V, name: 'Prémes Vadászsapka', type: 'helmet', tier: 3, icon: '🎩', img: 'new/fur_hunter_hat', desc: 'Tier 3 - Vadász téli szett (+5 Véd., +9 élet)', def: 5, hpBonus: 9, bonusSlots: 1, weight: 0.4, loot: { sport: 0.5, farm: 0.4 } });
    add('hunter_winter_coat', { ...V, name: 'Bundás Vadászkabát', type: 'torso', tier: 3, icon: '🧥', img: 'new/hunter_winter_coat', desc: 'Tier 3 - Vadász téli szett (+10 Véd., +18 élet, +24 hely)', def: 10, hpBonus: 18, bonusSlots: 24, weight: 2, loot: { sport: 0.4, farm: 0.4 } });
    add('insulated_hunter_pants', { ...V, name: 'Bélelt Vadásznadrág', type: 'legs', tier: 3, icon: '👖', img: 'new/insulated_hunter_pants', desc: 'Tier 3 - Vadász téli szett (+6 Véd., +10 élet, +10 hely)', def: 6, hpBonus: 10, bonusSlots: 10, weight: 1, loot: { sport: 0.4, farm: 0.4 } });
    add('hunter_snow_boots', { ...V, name: 'Vadász Hócsizma', type: 'shoes', tier: 3, icon: '🥾', img: 'new/hunter_snow_boots', desc: 'Tier 3 - Vadász téli szett (+5 Véd., +9 élet, -6% fáradás)', def: 5, hpBonus: 9, fatigueRate: 0.94, bonusSlots: 1, weight: 1.5, loot: { sport: 0.4, farm: 0.3 } });
    add('hunter_shooting_mitts', { ...V, name: 'Lövészkesztyű Ujjvédővel', type: 'gloves', tier: 3, icon: '🧤', img: 'new/hunter_shooting_mitts', desc: 'Tier 3 - Vadász téli szett (+4 Véd., +7 élet)', def: 4, hpBonus: 7, weight: 0.3, loot: { sport: 0.5, farm: 0.3 } });
    // 3) Sarki expedíciós szett – nagyon ritka: katonai helyeken, ládákban, a téli ládában
    const S = { set: 'sarki' };
    add('arctic_hood', { ...S, name: 'Sarki Prémes Csuklya', type: 'helmet', tier: 4, icon: '🪖', img: 'new/arctic_hood', desc: 'Tier 4 - Sarki expedíciós szett (+8 Véd., +14 élet)', def: 8, hpBonus: 14, bonusSlots: 1, weight: 0.4, loot: { military: 0.12, sport: 0.08 } });
    add('arctic_down_parka', { ...S, name: 'Expedíciós Pehelyparka', type: 'torso', tier: 4, icon: '🧥', img: 'new/arctic_down_parka', desc: 'Tier 4 - Sarki expedíciós szett (+14 Véd., +26 élet, +28 hely)', def: 14, hpBonus: 26, bonusSlots: 28, weight: 2.2, loot: { military: 0.1, sport: 0.06 } });
    add('arctic_bib_pants', { ...S, name: 'Sarki Kantáros Nadrág', type: 'legs', tier: 4, icon: '👖', img: 'new/arctic_bib_pants', desc: 'Tier 4 - Sarki expedíciós szett (+10 Véd., +18 élet, +14 hely)', def: 10, hpBonus: 18, bonusSlots: 14, weight: 1.4, loot: { military: 0.1, sport: 0.06 } });
    add('arctic_expedition_boots', { ...S, name: 'Expedíciós Bakancs', type: 'shoes', tier: 4, icon: '🥾', img: 'new/arctic_expedition_boots', desc: 'Tier 4 - Sarki expedíciós szett (+8 Véd., +14 élet, -10% fáradás)', def: 8, hpBonus: 14, fatigueRate: 0.9, bonusSlots: 2, weight: 1.8, loot: { military: 0.1, sport: 0.06 } });
    add('arctic_gauntlets', { ...S, name: 'Sarki Bélelt Kesztyű', type: 'gloves', tier: 4, icon: '🧤', img: 'new/arctic_gauntlets', desc: 'Tier 4 - Sarki expedíciós szett (+6 Véd., +10 élet, -3% fáradás)', def: 6, hpBonus: 10, fatigueRate: 0.97, weight: 0.4, loot: { military: 0.12, sport: 0.06 } });
})();

// --- TÉLI GYŰJTEMÉNYEK (v0.1.75): hógömbök és régi karácsonyi képeslapok (public/js/collect.js) ---
// Csak a Fagyos Csend alatt találhatók (nincs loot táblájuk: a szerver külön sorsolja őket). Nagy kép: images/collect/<kulcs>.webp
(function () {
    const add = (key, def) => { itemDatabase[key] = def; };
    const GL = { type: 'collectible', collect: 'globes', icon: '🔮', img: 'orn_bulb', weight: 0.4, stackable: true };
    const PC = { type: 'collectible', collect: 'postcards', icon: '✉', img: 'drawn_prewar_photo', weight: 0.02, stackable: true, sellValue: 20 };
    add('sg_parlament', { ...GL, img: 'new/sg_parlament', name: 'Hógömb – Országház', rarity: 'common', sellValue: 30, scene: "Az Országház a befagyott Duna partján. A kupolán vastag hó, egyetlen ablakban sem ég már fény.", desc: "Az Országház a befagyott Duna partján. A kupolán vastag hó, egyetlen ablakban sem ég már fény. Gyűjtemény: Hógömbök (gyakori). Nyisd meg, és nagyban is láthatod!" });
    add('sg_lanchid', { ...GL, img: 'new/sg_lanchid', name: 'Hógömb – Lánchíd', rarity: 'common', sellValue: 30, scene: "A Lánchíd a jégtáblák fölött. Az oroszlánokat belepte a hó, a hídon egy elhagyott villamos áll.", desc: "A Lánchíd a jégtáblák fölött. Az oroszlánokat belepte a hó, a hídon egy elhagyott villamos áll. Gyűjtemény: Hógömbök (gyakori). Nyisd meg, és nagyban is láthatod!" });
    add('sg_halaszbastya', { ...GL, img: 'new/sg_halaszbastya', name: 'Hógömb – Halászbástya', rarity: 'common', sellValue: 30, scene: "A Halászbástya fehér tornyai hóban, alattuk a csendes, sötét város.", desc: "A Halászbástya fehér tornyai hóban, alattuk a csendes, sötét város. Gyűjtemény: Hógömbök (gyakori). Nyisd meg, és nagyban is láthatod!" });
    add('sg_hosok', { ...GL, img: 'new/sg_hosok', name: 'Hógömb – Hősök tere', rarity: 'common', sellValue: 30, scene: "A Hősök tere szobrai hósipkában, a téren befagyott autók és egy kihunyt tábortűz.", desc: "A Hősök tere szobrai hósipkában, a téren befagyott autók és egy kihunyt tábortűz. Gyűjtemény: Hógömbök (gyakori). Nyisd meg, és nagyban is láthatod!" });
    add('sg_tihany', { ...GL, img: 'new/sg_tihany', name: 'Hógömb – Tihany és a Balaton', rarity: 'common', sellValue: 30, scene: "A tihanyi apátság a befagyott Balaton fölött. A jégen egy magányos vitorlás fagyott be.", desc: "A tihanyi apátság a befagyott Balaton fölött. A jégen egy magányos vitorlás fagyott be. Gyűjtemény: Hógömbök (gyakori). Nyisd meg, és nagyban is láthatod!" });
    add('sg_hortobagy', { ...GL, img: 'new/sg_hortobagy', name: 'Hógömb – Kilenclyukú híd', rarity: 'common', sellValue: 30, scene: "A hortobágyi Kilenclyukú híd a végtelen havas pusztán, a távolban egy kút gémje.", desc: "A hortobágyi Kilenclyukú híd a végtelen havas pusztán, a távolban egy kút gémje. Gyűjtemény: Hógömbök (gyakori). Nyisd meg, és nagyban is láthatod!" });
    add('sg_eger', { ...GL, img: 'new/sg_eger', name: 'Hógömb – Egri vár', rarity: 'rare', sellValue: 80, scene: "Az egri vár bástyái hóban, a falakon újra őrtüzek égnek.", desc: "Az egri vár bástyái hóban, a falakon újra őrtüzek égnek. Gyűjtemény: Hógömbök (ritka). Nyisd meg, és nagyban is láthatod!" });
    add('sg_esztergom', { ...GL, img: 'new/sg_esztergom', name: 'Hógömb – Esztergomi Bazilika', rarity: 'rare', sellValue: 80, scene: "Az Esztergomi Bazilika hatalmas kupolája a Duna-kanyar fölött, köd és hóesés.", desc: "Az Esztergomi Bazilika hatalmas kupolája a Duna-kanyar fölött, köd és hóesés. Gyűjtemény: Hógömbök (ritka). Nyisd meg, és nagyban is láthatod!" });
    add('sg_holloko', { ...GL, img: 'new/sg_holloko', name: 'Hógömb – Hollókő', rarity: 'rare', sellValue: 80, scene: "Hollókő ófalujának fehér házai és a vár a dombon, a kémények már nem füstölnek.", desc: "Hollókő ófalujának fehér házai és a vár a dombon, a kémények már nem füstölnek. Gyűjtemény: Hógömbök (ritka). Nyisd meg, és nagyban is láthatod!" });
    add('sg_debrecen', { ...GL, img: 'new/sg_debrecen', name: 'Hógömb – Debreceni Nagytemplom', rarity: 'rare', sellValue: 80, scene: "A Debreceni Nagytemplom két tornya a havas főtér fölött, előtte egy feldíszített fenyő.", desc: "A Debreceni Nagytemplom két tornya a havas főtér fölött, előtte egy feldíszített fenyő. Gyűjtemény: Hógömbök (ritka). Nyisd meg, és nagyban is láthatod!" });
    add('sg_visegrad', { ...GL, img: 'new/sg_visegrad', name: 'Hógömb – Visegrádi fellegvár', rarity: 'epic', sellValue: 300, scene: "A visegrádi fellegvár a Dunakanyar fölött, a hegyoldalt zúzmara fedi.", desc: "A visegrádi fellegvár a Dunakanyar fölött, a hegyoldalt zúzmara fedi. Gyűjtemény: Hógömbök (nagyon ritka). Nyisd meg, és nagyban is láthatod!" });
    add('sg_korona', { ...GL, img: 'new/sg_korona', name: 'Arany Hógömb – Szent Korona', rarity: 'legend', sellValue: 400, scene: "Aranyozott talpon a Szent Korona, körülötte lassan kavargó aranyszínű hópelyhek.", desc: "Aranyozott talpon a Szent Korona, körülötte lassan kavargó aranyszínű hópelyhek. Gyűjtemény: Hógömbök (legendás). Nyisd meg, és nagyban is láthatod!" });
    add('pc_1', { ...PC, img: 'new/pc_1', name: 'Képeslap – Sopron, Tűztorony', note: "Drága Évi, Marci, Lili és Bence! Megérkeztem, a szállás meleg, a munka jól fizet. Ebből lesz a legszebb karácsonyunk, ígérem! Puszi mindenkinek. – Apa", desc: "Régi karácsonyi képeslap (1/8), a hátoldalán kézzel írt üzenet. Nyisd meg, és elolvashatod!" });
    add('pc_2', { ...PC, img: 'new/pc_2', name: 'Képeslap – Aggteleki cseppkőbarlang', note: "Marci, most te vagy a ház embere! Segíts anyának behordani a fát, és vigyázz a kicsikre. Hazaviszem neked a piros szánkót, amit együtt néztünk ki. – Apa", desc: "Régi karácsonyi képeslap (2/8), a hátoldalán kézzel írt üzenet. Nyisd meg, és elolvashatod!" });
    add('pc_3', { ...PC, img: 'new/pc_3', name: 'Képeslap – Tokaji szőlőhegy', note: "Lili kincsem! Anya írta, hogy már egyedül húzod fel a csizmádat. Ügyes vagy! Esténként egy babaházat faragok neked, de psszt, ez titok! – Apa", desc: "Régi karácsonyi képeslap (3/8), a hátoldalán kézzel írt üzenet. Nyisd meg, és elolvashatod!" });
    add('pc_4', { ...PC, img: 'new/pc_4', name: 'Képeslap – Szegedi Dóm', note: "Bencének egy nagy puszi a pocakjára! Évi, hallom, hogy már feláll a kiságyban. Sajnálom, hogy nem láttam, de karácsonykor mindent bepótolok. – Apa", desc: "Régi karácsonyi képeslap (4/8), a hátoldalán kézzel írt üzenet. Nyisd meg, és elolvashatod!" });
    add('pc_5', { ...PC, img: 'new/pc_5', name: 'Képeslap – Pécsi Székesegyház', note: "Évikém, köszönöm, hogy otthon mindent ilyen szépen elintézel. Nélküled semmi sem menne. Félretettem a pénzt az új kályhára is: idén senki sem fázik! – Apa", desc: "Régi karácsonyi képeslap (5/8), a hátoldalán kézzel írt üzenet. Nyisd meg, és elolvashatod!" });
    add('pc_6', { ...PC, img: 'new/pc_6', name: 'Képeslap – Hévízi-tó', note: "Gyerekek! Írjatok levelet a Jézuskának, én is írtam neki. Azt kértem, hogy mind az öten együtt üljünk a fa alatt. Szerintem teljesíti! – Apa", desc: "Régi karácsonyi képeslap (6/8), a hátoldalán kézzel írt üzenet. Nyisd meg, és elolvashatod!" });
    add('pc_7', { ...PC, img: 'new/pc_7', name: 'Képeslap – Kecskeméti Városháza', note: "Évi, már csak pár nap! Megvan a fenyő is: a főnök megengedte, hogy hazavigyek egyet a hegyről. Süssétek meg a mézeskalácsot, én viszem a díszeket! – Apa", desc: "Régi karácsonyi képeslap (7/8), a hátoldalán kézzel írt üzenet. Nyisd meg, és elolvashatod!" });
    add('pc_8', { ...PC, img: 'new/pc_8', name: 'Képeslap – Budapest, karácsonyi vásár', note: "Boldog karácsonyt, drága családom! Mire ezt olvassátok, már úton vagyok hazafelé, tele ajándékkal. Gyújtsátok meg a gyertyát az ablakban, hogy messziről lássam! Szeretlek titeket. – Apa", desc: "Régi karácsonyi képeslap (8/8), a hátoldalán kézzel írt üzenet. Nyisd meg, és elolvashatod!" });
})();

// --- ZÓNA LÁDÁK (v0.1.59) ---
// Forintért a kereskedőnél vehető (ritkán épületben is található) ládák. A Készletben „Kinyitom”: pörgetés,
// többnyire alapdolgot ad, kis eséllyel jobbat, nagyon ritkán CSAK LÁDÁBÓL szerezhető tárgyat (crateOnly).
// A ládák tartalma: public/js/crates.js
(function () {
    const add = (key, def) => { itemDatabase[key] = def; };
    add('crate_survival', { name: 'Túlélő Láda', type: 'crate', icon: '📦', img: 'new/crate_survival', desc: 'Nyisd ki! Többnyire étel, ital és elsősegély, kis eséllyel ritka holmi, nagyon ritkán csak ládából szerezhető tárgy.', weight: 1, stackable: true, loot: { military: 0.15, warehouse: 0.15, police: 0.05 } });
    add('crate_weapon', { name: 'Fegyveres Láda', type: 'crate', icon: '📦', img: 'new/crate_weapon', desc: 'Nyisd ki! Többnyire lőszer és egyszerű fegyver, kis eséllyel jobb fegyver, nagyon ritkán csak ládából szerezhető fegyver.', weight: 2, stackable: true, loot: { military: 0.1, police: 0.05 } });
    add('crate_gear', { name: 'Ruhaláda', type: 'crate', icon: '📦', img: 'new/crate_gear', desc: 'Nyisd ki! Többnyire egyszerű ruha, kis eséllyel jobb darab, nagyon ritkán csak ládából szerezhető felszerelés.', weight: 1.5, stackable: true, loot: { warehouse: 0.15, sport: 0.05 } });
    add('crate_winter', { name: 'Téli Láda', type: 'crate', icon: '🎁', img: 'new/crate_winter', desc: 'Csak a Fagyos Csend alatt! Nyisd ki: meleg ruha, téli étel és ital, kis eséllyel a ritka téli szettek darabjai, nagyon ritkán csak ládából szerezhető tárgy.', weight: 1.5, stackable: true });
    add('crate_tools', { name: 'Műhelyláda', type: 'crate', icon: '📦', img: 'new/crate_tools', desc: 'Nyisd ki! Többnyire alapanyag, kis eséllyel szerszám vagy tervrajz, nagyon ritkán csak ládából szerezhető tárgy.', weight: 2, stackable: true, loot: { industrial: 0.12, hardware: 0.1, warehouse: 0.1 } });
    // csak ládából szerezhető tárgyak (nincs loot táblájuk)
    const X = { crateOnly: true, stackable: false };
    add('zx_karabely', { ...X, name: 'Zóna Vadász Karabély', type: 'weapon', slot: 'weapon', tier: 4, icon: '🎯', img: 'new/zx_karabely', desc: 'Tier 4 - Csak ládából: kézre álló, pontos karabély (+102 Sebzés)', dmg: 102, reqAmmo: 'ammo_762', weight: 3 });
    add('zx_macseta', { ...X, name: 'Aranyozott Macseta', type: 'weapon', slot: 'melee', tier: 3, icon: '🔪', img: 'new/zx_macseta', desc: 'Tier 3 - Csak ládából: díszes, de borotvaéles (+30 Sebzés)', dmg: 30, weight: 0.9 });
    add('zx_parka', { ...X, name: 'Zóna Vadász Parka', type: 'torso', tier: 4, icon: '🧥', img: 'new/zx_parka', desc: 'Tier 4 - Csak ládából (+15 Véd., +26 Max HP, +26 hely)', def: 15, hpBonus: 26, bonusSlots: 26, weight: 1.8 });
    add('zx_pack', { ...X, name: 'Fosztogató Hátizsák', type: 'backpack', tier: 4, icon: '🎒', img: 'new/zx_pack', desc: 'Tier 4 - Csak ládából (+95 hely, +67 kg)', bonusSlots: 95, maxWeightBonus: 67, weight: 2.2 });
    add('zx_sisak', { ...X, name: 'Fekete Holló Sisak', type: 'helmet', tier: 4, icon: '🪖', img: 'new/zx_sisak', desc: 'Tier 4 - Csak ládából (+20 Véd., +28 Max HP)', def: 20, hpBonus: 28, weight: 1.5 });
    add('zx_bakancs', { ...X, name: 'Zóna Futár Bakancs', type: 'shoes', tier: 4, icon: '🥾', img: 'new/zx_bakancs', desc: 'Tier 4 - Csak ládából (+8 Véd., +12 Max HP, +3 hely, -35% fáradtság)', def: 8, hpBonus: 12, bonusSlots: 3, fatigueRate: 0.65, weight: 1.2 });
    add('zx_kesztyu', { ...X, name: 'Mesterlövész Kesztyű', type: 'gloves', tier: 3, icon: '🧤', img: 'new/zx_kesztyu', desc: 'Tier 3 - Csak ládából: vékony, fogós kesztyű (+6 Véd., +10 élet, 12%-kal gyorsabb kutatás)', def: 6, hpBonus: 10, searchFast: 0.12, weight: 0.2 });
    add('zx_patko', { ...X, name: 'Szerencsepatkó', type: 'trophy', passive: true, icon: '🍀', img: 'new/zx_patko', desc: 'Csak ládából: ha nálad van, ritkábban üres az épület (mint a nyúláb, de a kettő nem adódik össze)', weight: 0.3 });
})();

// --- FAGYOS SZETT (v0.1.129): különleges kinézetű darabok, nem találhatók; kristályért, eventen, a szerencsekeréken és festék-utalványért járnak.
// Erősségük a 3-as tier szintje (a hátizsák a 4-esé), szettbónusz nincs: amit adnak, az a kinézet. Halálkor ugyanúgy a hullazsákba kerülnek.
(function () {
    const add = (key, def) => { itemDatabase[key] = def; };
    const F = { frost: true, stackable: false };
    add('fz_helmet', { ...F, name: 'Fagyos Rohamsisak', type: 'helmet', tier: 3, icon: '🪖', img: 'new/fz_helmet', desc: 'Fagyos szett: deres rohamsisak bundás állszíjjal (+7 Véd., +11 élet). Különleges darab, nem található.', def: 7, hpBonus: 11, weight: 1.1 });
    add('fz_parka', { ...F, name: 'Fagyos Parka', type: 'torso', tier: 3, icon: '🧥', img: 'new/fz_parka', desc: 'Fagyos szett: jégcsapos, prémes kapucnis parka (+11 Véd., +18 élet, +18 hely). Különleges darab, nem található.', def: 11, hpBonus: 18, bonusSlots: 18, weight: 1.5 });
    add('fz_vest', { ...F, name: 'Fagyos Harcmellény', type: 'armor', tier: 3, icon: '🦺', img: 'new/fz_vest', desc: 'Fagyos szett: zúzmarás lemezes harcmellény (+12 Véd., +16 élet, +22 hely). Különleges darab, nem található.', def: 12, hpBonus: 16, bonusSlots: 22, weight: 2.4 });
    add('fz_pants', { ...F, name: 'Fagyos Terepnadrág', type: 'legs', tier: 3, icon: '👖', img: 'new/fz_pants', desc: 'Fagyos szett: bélelt, deres terepnadrág (+7 Véd., +13 élet, +15 hely). Különleges darab, nem található.', def: 7, hpBonus: 13, bonusSlots: 15, weight: 0.9 });
    add('fz_boots', { ...F, name: 'Fagyos Bakancs', type: 'shoes', tier: 3, icon: '🥾', img: 'new/fz_boots', desc: 'Fagyos szett: prémes szárú téli bakancs (+5 Véd., +8 élet, 15%-kal lassabb fáradás). Különleges darab, nem található.', def: 5, hpBonus: 8, fatigueRate: 0.85, bonusSlots: 1, weight: 1.1 });
    add('fz_gloves', { ...F, name: 'Fagyos Kesztyű', type: 'gloves', tier: 3, icon: '🧤', img: 'new/fz_gloves', desc: 'Fagyos szett: bélelt taktikai kesztyű (+5 Véd., +8 élet, 6%-kal gyorsabb kutatás). Különleges darab, nem található.', def: 5, hpBonus: 8, searchFast: 0.06, weight: 0.22 });
    add('fz_backpack', { ...F, name: 'Fagyos Hátizsák', type: 'backpack', tier: 4, icon: '🎒', img: 'new/fz_backpack', desc: 'Fagyos szett: jégcsapos katonai hátizsák (+90 hely, +63 kg). Különleges darab, nem található.', bonusSlots: 90, maxWeightBonus: 63, weight: 1.6 });
    add('fz_pistol', { ...F, name: '„Dér” Pisztoly', type: 'weapon', slot: 'secondary', tier: 3, icon: '🔫', img: 'new/fz_pistol', desc: 'Fagyos szett: deres félautomata pisztoly, 9 mm-es lőszerrel (+40 Sebzés). Különleges darab, nem található.', dmg: 40, reqAmmo: 'ammo_9mm', weight: 0.9 });
    add('fz_carbine', { ...F, name: '„Zúzmara” Karabély', type: 'weapon', slot: 'weapon', tier: 3, icon: '🎯', img: 'new/fz_carbine', desc: 'Fagyos szett: zúzmarás tusú karabély, 7,62-es lőszerrel (+80 Sebzés). Különleges darab, nem található.', dmg: 80, reqAmmo: 'ammo_762', weight: 2.8 });
    add('fz_iceaxe', { ...F, name: 'Jégvágó Csákány', type: 'weapon', slot: 'melee', tier: 3, icon: '⛏️', img: 'new/fz_iceaxe', desc: 'Fagyos szett: jeges acélfejű csákány (+24 Sebzés). Különleges darab, nem található.', dmg: 24, weight: 1.6 });
})();

// --- VALÓSÁGHŰ FEGYVEREK ÉS LŐSZEREK (v0.1.247) ---
// Valódi típusnevek (a márkás civil fegyvereknél márkanév nélkül), valódi kaliberek, a kaliberhez igazított sebzés.
// A tárgykódok nem változnak: akinek megvan egy fegyver, annál megmarad, csak a neve, a lőszere és az ereje igazodik.
(function () {
    const DB = itemDatabase;
    // új lőszerek (darabos) – a meglévők (9×19, 7,62×39, 5,56, 7,62×54R, 7,92×57, 14,5, sörét) maradnak
    const AMMO = {
        ammo_22lr:   ['.22 LR Kispuska-lőszer', 'Apró peremgyújtású töltény (TOZ-8)', 0.005, [10, 25], { sport: 2, household: 0.8, farm: 1 }],
        ammo_762nag: ['7.62x38R Nagant', 'A Nagant revolver saját, zárt töltényű lőszere', 0.012, [4, 10], { household: 0.3, police: 0.3, military: 0.3, culture: 0.1 }],
        ammo_38spl:  ['.38 Special', 'Revolverlőszer (T-82 Revolver)', 0.015, [4, 12], { police: 1.2, household: 0.4, office: 0.1 }],
        ammo_918:    ['9x18mm Makarov', 'Keleti pisztolylőszer (PA-63, Makarov, PM-63)', 0.015, [5, 15], { police: 3, military: 2, household: 0.3 }],
        ammo_45acp:  ['.45 ACP', 'Nehéz pisztolylőszer (M1917 Revolver)', 0.02, [4, 10], { police: 0.4, household: 0.2, culture: 0.05 }],
        ammo_76225:  ['7.62x25mm Tokarev', 'Gyors, átütő pisztolylőszer (TT-33, PPSh-41)', 0.013, [5, 15], { military: 0.8, household: 0.15, police: 0.2 }],
        ammo_939:    ['9x39mm Különleges', 'Nehéz, hangsebesség alatti lőszer (AS Val, VSS)', 0.025, [4, 10], { military: 0.4 }],
        ammo_7933:   ['7.92x33mm Kurz', 'Régi német rövid puskalőszer (StG 44)', 0.022, [5, 12], { military: 0.25 }],
        ammo_127:    ['12.7x108mm Nehézlőszer', 'Hatalmas nehézgéppuska-lőszer (Gepárd M1)', 0.13, [2, 5], { military: 0.05 }],
        ammo_545:    ['5.45x39mm Katonai Lőszer', 'Az AK-74 lőszere', 0.025, [5, 15], { military: 2.5, police: 0.3 }]
    };
    Object.entries(AMMO).forEach(([k, [name, desc, weight, lootCount, loot]]) => {
        DB[k] = { name, type: 'ammo', icon: '🔸', img: 'new/' + k, desc, ammoType: k, weight, stackable: true, lootCount, loot };
    });
    DB.ammo_9mm.desc = 'Pisztoly- és géppisztoly-lőszer (P9M, GL-17, P-09, Luger, UZ-9, MP5, EVO 3, MP38, MP40)';
    DB.ammo_762.desc = 'AK-lőszer (AK-47, AKMS, AMD-65, SKS, RPK)';
    DB.ammo_556.desc = 'NATO-lőszer (M4A1, 416-os, 36C, B2 Gépkarabély)';
    DB.ammo_sniper.desc = 'Teljes erejű puskalőszer (Mosin, SVD, SVT-40, DP-28, PKM, SV-98)';
    DB.ammo_545.img = 'drawn_ammo_556'; // v0.1.255: amíg nincs saját képe, a hasonló 5.56-os képét kapja (eddig üres volt)
    if (DB.ammo_792) { DB.ammo_792.desc = 'Régi német puskalőszer (Mauser 98k, Gewehr 43, M48, MG 34, MG 42)'; DB.ammo_792.img = 'new/ammo_792l'; }

    // lőszeres dobozok: kibontva (Barkács → Szétszerelés, vagy a tárgy lapján) adnak egy doboznyi töltényt
    const BOX = {
        ammo_22lr: [50, 'box_22lr', 0.08], ammo_762nag: [14, 'box_762nag', 0.02], ammo_38spl: [25, 'box_38spl', 0.05], ammo_918: [25, 'box_918', 0.1],
        ammo_9mm: [25, 'box_919', 0.12], ammo_45acp: [25, 'box_45acp', 0.02], ammo_76225: [25, 'box_76225', 0.04], ammo_939: [20, 'box_939', 0.02],
        ammo_762: [20, 'box_762', 0.1], ammo_545: [20, 'box_556', 0.08], ammo_556: [20, 'box_556', 0.06], ammo_sniper: [20, 'box_54r', 0.05],
        ammo_792: [15, 'box_792', 0.03], ammo_7933: [15, 'box_7933', 0.012], ammo_127: [10, 'box_127', 0.003], ammo_145: [5, 'box_145', 0.002],
        ammo_buckshot: [10, 'box_buck', 0.08]
    };
    Object.entries(BOX).forEach(([ak, [n, img, share]]) => {
        const a = DB[ak]; if (!a) return;
        const loot = {};
        Object.entries(a.loot || {}).forEach(([b, w]) => { const v = Math.round(Number(w) * share * 1000) / 1000; if (v > 0) loot[b] = v; });
        DB['box_' + ak] = { name: `Lőszeres doboz (${a.name})`, type: 'material', icon: '📦', img: 'new/' + img, ammoBox: { key: ak, n },
            desc: `Bontatlan doboz: ${n} db ${a.name}. Kibontva (a tárgy lapján vagy Barkács → Szétszerelés) a töltények a hátizsákodba kerülnek.`,
            weight: Math.round((Number(a.weight) || 0.02) * n * 1.15 * 100) / 100, stackable: true, sellValue: Math.max(2, Math.round(n * 0.8)), loot };
    });

    // fegyverek: [név, lőszer, tier, sebzés, kép (vagy null), leírás]
    const REAL = {
        revolver_nagant: ['Nagant M1895 Revolver', 'ammo_762nag', 2, 33, 'new/rw_nagant_rev', 'Régi orosz katonai revolver, gázzáró dobbal'],
        kotro38:         ['T-82 Revolver', 'ammo_38spl', 2, 37, null, 'Klasszikus szolgálati revolver, biztonsági őrök fegyvere'],
        pa63:            ['PA-63 Pisztoly', 'ammo_918', 2, 36, null, 'Magyar szolgálati pisztoly, alumínium vázzal'],
        makarov:         ['Makarov PM Pisztoly', 'ammo_918', 3, 40, 'new/rw_makarov', 'Szovjet szolgálati pisztoly, megbízható acélszerkezet'],
        varju9:          ['P9M Pisztoly', 'ammo_9mm', 3, 42, 'new/rw_p9m', 'Magyar gyártású szolgálati pisztoly, a Hi-Power vonalán'],
        darazs_smg:      ['PM-63 Géppisztoly', 'ammo_918', 3, 46, 'new/rw_pm63', 'Lengyel kompakt géppisztoly, összecsukható tussal'],
        csakany45:       ['M1917 Revolver', 'ammo_45acp', 3, 47, null, 'Régi katonai .45-ös revolver, nagy megállító erővel'],
        szocske_smg:     ['UZ-9 Géppisztoly', 'ammo_9mm', 3, 52, null, 'Kompakt 9 mm-es géppisztoly, gyors tűzgyorsasággal'],
        heja_sawed:      ['Lefűrészelt IZh-43', 'ammo_buckshot', 3, 50, null, 'Rövidre vágott duplacsövű sörétes, közelre pusztító'],
        fecske_22:       ['TOZ-8 Kispuska', 'ammo_22lr', 2, 40, null, 'Szovjet .22-es sportpuska, csendes és pontos'],
        tisza_single:    ['IZh-18 Egylövetű Puska', 'ammo_buckshot', 2, 55, null, 'Egyszerű, megbízható egylövetű sörétes'],
        double_barrel:   ['Duplacsövű Vadászpuska', 'ammo_buckshot', 2, 65, 'new/rw_double_barrel', 'Klasszikus egymás melletti csövű vadászpuska'],
        mp38:            ['MP38 Géppisztoly', 'ammo_9mm', 3, 72, null, 'Régi német géppisztoly'],
        mp40:            ['MP40 Géppisztoly', 'ammo_9mm', 3, 74, null, 'A legismertebb régi német géppisztoly'],
        submachine_ppsh: ['PPSh-41 Géppisztoly', 'ammo_76225', 3, 80, 'new/rw_ppsh', 'Szovjet dobtáras géppisztoly, nagyon gyors tűzgyorsasággal'],
        kalapacs12:      ['MP-133 Pumpás Sörétes', 'ammo_buckshot', 3, 80, null, 'Orosz pumpás sörétes, strapabíró'],
        vador_rifle:     ['M48 Ismétlőpuska', 'ammo_792', 3, 92, 'new/rw_m48', 'Jugoszláv Mauser ismétlőpuska'],
        bivaly_shotgun:  ['S-12 Félautomata Sörétes', 'ammo_buckshot', 4, 95, 'new/rw_saiga12', 'AK-alapú, tárral töltött félautomata sörétes'],
        combat_shotgun:  ['M1014 Harci Sörétes', 'ammo_buckshot', 4, 100, 'new/rw_m1014', 'Katonai félautomata harci sörétes'],
        hunting_rifle:   ['Mosin-Nagant Mesterlövész-puska', 'ammo_sniper', 4, 95, 'new/rw_mosin_pu', 'Szovjet ismétlőpuska PU-irányzékkal'],
        zx_karabely:     ['Zóna Vadász AKMS', 'ammo_762', 4, 108, 'new/rw_akms', 'Csak Zóna-ládából: a Zóna Vadász szett behajtható tusú AKMS-e'],
        ordogszeker:     ['36C Rövid Gépkarabély', 'ammo_556', 4, 105, 'new/rw_g36c', 'Rövid, modern 5,56-os gépkarabély'],
        stg44:           ['StG 44 Gépkarabély', 'ammo_7933', 4, 108, null, 'Az első gépkarabély, rövid német lőszerrel'],
        val_rifle:       ['AS Val Speciális Rohampuska', 'ammo_939', 4, 115, null, 'Beépített hangtompítós orosz rohampuska, alapból csendes'],
        vintorez_sniper: ['VSS Vintorez Mesterlövész', 'ammo_939', 4, 115, 'new/rw_vss', 'Beépített hangtompítós orosz mesterlövész-puska, alapból csendes'],
        dp28:            ['DP-28 Golyószóró', 'ammo_sniper', 4, 120, null, 'Régi szovjet tányértáras golyószóró'],
        vihar_rifle:     ['416-os Gépkarabély', 'ammo_556', 4, 118, null, 'Modern 5,56-os katonai gépkarabély'],
        zivatar_shotgun: ['A-12 Automata Sörétes', 'ammo_buckshot', 5, 125, null, 'Dobtáras, sorozatlövő sörétes'],
        vasvarju_dmr:    ['SVD Dragunov', 'ammo_sniper', 5, 128, 'new/rw_svd', 'Szovjet félautomata mesterlövész-puska PSO-1 irányzékkal'],
        rpk_machinegun:  ['RPK Golyószóró', 'ammo_762', 5, 135, 'new/rw_rpk', 'AK-alapú könnyű golyószóró, hosszabb csővel'],
        mg34:            ['MG 34 Géppuska', 'ammo_792', 5, 145, null, 'Régi német géppuska, ugyanazzal a lőszerrel, mint az MG 42'],
        medve_lmg:       ['PKM Géppuska', 'ammo_sniper', 5, 150, 'new/rw_pkm', 'Szovjet általános géppuska, hevederrel'],
        puszta_sniper:   ['SV-98 Mesterlövész', 'ammo_sniper', 5, 150, null, 'Orosz precíziós ismétlő mesterlövész-puska'],
        gepard_rifle:    ['Gepárd M1 Nehézpuska', 'ammo_127', 5, 190, null, 'Magyar nehéz mesterlövész-puska, 12,7 mm-es lőszerrel']
    };
    // új fegyverek (ritkák, a valóságnak megfelelő helyeken)
    const NEWG = {
        gl17:       ['GL-17 Pisztoly', 'secondary', 'ammo_9mm', 3, 46, 'new/rw_gl17', 0.7, 'Polimer vázas modern szolgálati pisztoly', { police: 0.5, military: 0.2, household: 0.03 }],
        p09:        ['P-09 Pisztoly', 'secondary', 'ammo_9mm', 3, 48, 'new/rw_p09', 0.8, 'A rendőrség és a honvédség mai pisztolya', { police: 0.6, military: 0.3 }],
        tt33:       ['Rozsdás TT-33 Pisztoly', 'secondary', 'ammo_76225', 3, 48, 'new/rw_tt33', 0.85, 'Régi szovjet katonai pisztoly, rozsdás, de lő', { military: 0.15, household: 0.04, culture: 0.03 }],
        mp5:        ['MP5 Géppisztoly', 'weapon', 'ammo_9mm', 3, 78, 'new/rw_mp5', 2.5, 'A rendőrségi különleges egységek klasszikus géppisztolya', { police: 0.35, military: 0.1 }],
        evo3:       ['EVO 3 Géppisztoly', 'weapon', 'ammo_9mm', 3, 82, 'new/rw_evo3', 2.8, 'Modern 9 mm-es géppisztoly, a honvédség fegyvere', { military: 0.2, police: 0.2 }],
        ak74:       ['AK-74 Gépkarabély', 'weapon', 'ammo_545', 4, 112, 'new/rw_ak74', 3.3, 'A Kalasnyikov kisebb kaliberű, pontosabb utódja', { military: 0.4, police: 0.05 }],
        b2_carbine: ['B2 Gépkarabély', 'weapon', 'ammo_556', 4, 120, 'new/rw_b2', 3.0, 'A mai honvédségi gépkarabély', { military: 0.15 }]
    };
    Object.entries(NEWG).forEach(([k, [name, slot, ammo, tier, dmg, img, weight, txt, loot]]) => {
        DB[k] = { name, type: 'weapon', slot, tier, icon: slot === 'secondary' ? '🔫' : '🎯', img, desc: `Tier ${tier} - ${txt} (+${dmg} Sebzés)`, dmg, reqAmmo: ammo, weight, stackable: false, loot };
    });
    Object.entries(REAL).forEach(([k, [name, ammo, tier, dmg, img, txt]]) => {
        const d = DB[k]; if (!d) return;
        Object.assign(d, { name, reqAmmo: ammo, tier, dmg, desc: `Tier ${tier} - ${txt} (+${dmg} Sebzés)` });
        if (img) d.img = img;
    });
    if (DB.tt33) DB.tt33.old = true;
})();

// --- FELSZERELÉS KOPÁSA ---
// Minden felvehető tárgy (fegyver, ruha, páncél, cipő, táska) tartósságot kap a ritkasága (tier) szerint,
// ha nincs megadva külön "durability". Kopás: fegyver támadásonként 1, védőfelszerelés és táska minden kapott
// találatnál 1, a cipő ezen felül 5 km gyaloglásonként 1. 0-nál "tönkrement": rajta marad, de nem ad bónuszt.
// "wear: true" jelöli, hogy ez felszerelés-kopás (nem szerszám vagy lámpa).
// v0.1.37: másfélszer tartósabb minden (a régi táblázat: melee 40–150, ranged 80–250, gear 25–120)
const WEAR_TABLE = {
    melee:  [60, 90, 135, 180, 225],   // közelharci fegyver (ütés)
    ranged: [120, 180, 240, 300, 375], // lőfegyver, íj, parittya (lövés)
    gear:   [40, 60, 90, 135, 180]     // ruha, páncél, sisak, cipő, táska, kesztyű (kapott találat)
};
const GEAR_TYPES = ['helmet', 'torso', 'armor', 'legs', 'shoes', 'backpack', 'gloves'];
Object.keys(itemDatabase).forEach(key => {
    const item = itemDatabase[key];
    const isWeapon = item.type === 'weapon';
    if (!isWeapon && !GEAR_TYPES.includes(item.type)) return;
    item.wear = true;
    if (item.durability) return;
    item.wearAuto = true; // a táblázatból kapta (a szerver a régi mentéseket ehhez igazítja)
    const kind = isWeapon ? (item.slot === 'melee' ? 'melee' : 'ranged') : 'gear';
    const tier = Math.min(5, Math.max(1, Math.round(Number(item.tier) || 2)));
    item.durability = WEAR_TABLE[kind][tier - 1];
});

// --- FŐZÉS (v0.1.92): alapanyagok, konyhai eszközök, magyar ételek ételhatással ---
// buff: { min (perc), maxHp, regen, fatigue (lassabb fáradás), needs (lassabb éhezés), dmg (arányok), night (méter) }
// Egyszerre egy ételhatás él; az újabb felülírja. Evőeszközzel / bögrével tovább tart.
(function () {
    const add = (key, def) => { itemDatabase[key] = def; };
    const ING = (key, name, desc, loot, extra) => add(key, Object.assign({ name, type: 'material', icon: '🧺', img: 'new/' + key, desc, weight: 0.3, stackable: true, loot }, extra || {}));
    ING('flour', 'Liszt', 'Kenyérhez, tésztához, lángoshoz', { grocery: 3, kitchen: 2, farm: 1, smallgoods: 0.8 }, { weight: 1 });
    ING('yeast', 'Élesztő', 'Kelt tésztához: lángos, kenyér', { grocery: 1.5, kitchen: 1 }, { weight: 0.05, shelfH: 168 });
    ING('butter', 'Vaj', 'Sütéshez, rétestésztához', { grocery: 1.5, kitchen: 0.8, farm: 0.5 }, { weight: 0.25, shelfH: 168 });
    ING('sour_cream', 'Tejföl', 'Nélküle nem az igazi a gombapaprikás', { grocery: 1.5, farm: 1, kitchen: 0.5 }, { weight: 0.3, shelfH: 96 });
    ING('garlic', 'Fokhagyma', 'Lángosra, kolbászba', { grocery: 1.5, farm: 2, kitchen: 1 }, { weight: 0.1, shelfH: 720 });
    ING('ground_paprika', 'Őrölt Pirospaprika', 'A magyar konyha lelke: gulyásba, halászlébe', { grocery: 2, kitchen: 2, farm: 1, household: 0.5 }, { weight: 0.1 });
    ING('dry_beans', 'Száraz Bab', 'Babgulyáshoz. Sokáig eláll', { grocery: 2, farm: 2, kitchen: 1 }, { weight: 0.5 });
    ING('dry_lentils', 'Lencse', 'Levesbe, főzelékbe. Sokáig eláll', { grocery: 1.5, kitchen: 1 }, { weight: 0.5 });
    ING('sugar', 'Kristálycukor', 'Lekvárhoz, palacsintához, réteshez', { grocery: 2, kitchen: 1.5, smallgoods: 0.5 }, { weight: 0.5 });
    ING('rice', 'Rizs', 'Töltött káposztába', { grocery: 2, kitchen: 1 }, { weight: 0.5 });
    ING('soup_pasta', 'Levestészta', 'Lebbencslevesbe', { grocery: 2, kitchen: 1.5 }, { weight: 0.3 });
    const RAW = (key, name, desc, effects, loot, shelfH) => add(key, { name, type: 'food', icon: '🥬', img: 'new/' + key, desc, effects, weight: 0.3, stackable: true, loot, shelfH });
    RAW('onion', 'Vöröshagyma', '+3 Étel nyersen. Szinte minden ételbe kell', { hunger: 3 }, { grocery: 3, farm: 4, kitchen: 1.5, household: 0.5 }, 504);
    RAW('bell_pepper', 'Friss Paprika', '+6 Étel, +3 Víz. Lecsóba!', { hunger: 6, thirst: 3 }, { grocery: 2, farm: 3 }, 168);
    RAW('cabbage', 'Fejes Káposzta', '+8 Étel. Töltött káposztához', { hunger: 8 }, { farm: 3, grocery: 1.5 }, 336);
    RAW('apple', 'Alma', '+8 Étel, +4 Víz. Rétesbe is', { hunger: 8, thirst: 4 }, { farm: 3, grocery: 2, household: 0.5 }, 336);
    RAW('plums', 'Szilva', '+6 Étel, +4 Víz. Lekvárnak is jó', { hunger: 6, thirst: 4 }, { farm: 3, household: 0.3 }, 168);
    // eszközök
    const TOOL = (key, name, desc, loot, extra) => add(key, Object.assign({ name, type: 'tool', icon: '🍳', img: 'new/' + key, desc, weight: 0.5, stackable: false, loot }, extra || {}));
    TOOL('tripod', 'Bográcsállvány', 'Erre akasztod a bográcsot a tűz fölé. Bográcsos ételekhez kell', { farm: 0.6, hardware: 0.4, household: 0.2 }, { weight: 2.5 });
    TOOL('baking_tray', 'Tepsi', 'Rakott krumplihoz, réteshez, pogácsához', { kitchen: 1, household: 0.6 }, { weight: 0.8 });
    TOOL('cutting_board', 'Vágódeszka és Kés', 'Konyhai munkához', { kitchen: 1.2, household: 0.8 }, { weight: 0.6 });
    TOOL('meat_grinder', 'Húsdaráló', 'Kolbászhoz, töltött káposztához', { kitchen: 0.5, farm: 0.4, household: 0.3 }, { weight: 2 });
    TOOL('ladle_spoon', 'Merőkanál és Fakanál', 'Ha nálad van, a bográcsból 4 adagot is szedhetsz (nélküle legfeljebb 2-t)', { kitchen: 1.2, household: 0.8, farm: 0.5 }, { weight: 0.3 });
    // tálalás: nem fogynak, a bográcsos ételek adagjaihoz kellenek
    const SERVE = (key, name, loot) => TOOL(key, name, 'Tálaláshoz: bográcsos ételnél minden tányér +1 adag (nem fogy el)', loot, { serving: true, weight: 0.3, stackable: true });
    SERVE('enamel_plate', 'Zománcos Lapostányér', { kitchen: 2, household: 1.5 });
    SERVE('enamel_bowl', 'Zománcos Mélytányér', { kitchen: 2, household: 1.5, farm: 0.5 });
    SERVE('wooden_board', 'Fatál', { farm: 1, household: 0.8 });
    TOOL('cutlery_set', 'Evőeszközkészlet', 'Ha nálad van, az ételhatás 5%-kal tovább tart', { kitchen: 1.5, household: 1 }, { weight: 0.2, mealBonus: 0.05 });
    TOOL('tin_mug', 'Bádogbögre', 'Ha nálad van, az ételhatás 5%-kal tovább tart', { kitchen: 1, household: 1, military: 0.5 }, { weight: 0.2, mealBonus: 0.05 });
    add('campfire_kit', { name: 'Tűzrakás', type: 'material', icon: '🔥', img: 'new/campfire_kit', desc: 'Kövek és tűzifa: a bográcsos főzéshez kell (elég)', weight: 3, stackable: true });
    add('recipe_page', { name: 'Szakácskönyv-lap', type: 'blueprint', learn: 'cook:any', icon: '📜', img: 'new/recipe_page', desc: 'Elolvasva megtanulsz egy új receptet, amit még nem ismersz (Barkács → Konyha)', weight: 0.02, stackable: true, loot: { kitchen: 1.2, household: 0.6, culture: 0.3, grocery: 0.3 } });
    // a meglévő bogrács új képet kap, a pogácsa és a füstölőláda is
    if (itemDatabase.cast_iron_pot) { itemDatabase.cast_iron_pot.img = 'new/bogracs'; itemDatabase.cast_iron_pot.desc = 'Főzéshez és vízforraláshoz. Bográcsos ételhez állvány és tűzrakás is kell'; }
    if (itemDatabase.pogacsa) itemDatabase.pogacsa.img = 'new/pogacsa2';
    if (itemDatabase.smoker_box) itemDatabase.smoker_box.img = 'new/smoker_box2';
    // ételek
    const fx = (b) => {
        const t = [];
        if (b.maxHp) t.push(`+${Math.round(b.maxHp * 100)}% max élet`);
        if (b.regen) t.push(`${Math.round(b.regen * 100)}%-kal gyorsabb gyógyulás`);
        if (b.fatigue) t.push(`${Math.round(b.fatigue * 100)}%-kal lassabb fáradás`);
        if (b.needs) t.push(`${Math.round(b.needs * 100)}%-kal lassabb éhezés és szomjazás`);
        if (b.dmg) t.push(`+${Math.round(b.dmg * 100)}% sebzés`);
        if (b.night) t.push(`+${b.night} m éjjeli látás`);
        return t.length ? ` Ételhatás ${b.min} percig: ${t.join(', ')}.` : '';
    };
    // v0.1.99: az ételhatás kétszer olyan sokáig tart (legfeljebb 3 óra), hogy megérje a főzés
    const DISH = (key, name, desc, effects, buff, shelfH, img) => (buff = buff ? { ...buff, min: Math.min(180, buff.min * 2) } : buff, add(key, { name, type: 'food', icon: '🍲', img: 'new/' + (img || key), desc: desc + fx(buff || {}), effects, buff: buff || undefined, weight: 0.4, stackable: true, shelfH }));
    DISH('lebbencs_soup', 'Lebbencsleves', '+40 Étel, +25 Víz.', { hunger: 40, thirst: 25 }, { min: 60, needs: 0.1 }, 48);
    DISH('bogracs_gulyas', 'Bográcsgulyás', '+55 Étel, +15 Víz.', { hunger: 55, thirst: 15 }, { min: 60, maxHp: 0.1 }, 48);
    DISH('mutans_gulyas', 'Mutánsgulyás', '+45 Étel, +15 Víz. Zóna-recept: ha nincs marha, ez is megteszi.', { hunger: 45, thirst: 15 }, { min: 45, maxHp: 0.06, needs: 0.05 }, 48, 'bogracs_gulyas');
    DISH('halaszle', 'Halászlé', '+45 Étel, +20 Víz.', { hunger: 45, thirst: 20 }, { min: 60, regen: 0.1 }, 48);
    DISH('bab_gulyas', 'Babgulyás', '+50 Étel, +10 Víz.', { hunger: 50, thirst: 10 }, { min: 45, fatigue: 0.07 }, 48);
    DISH('lencsefozelek', 'Lencsefőzelék', '+40 Étel, +10 Víz. Laktató, sokáig eláll.', { hunger: 40, thirst: 10 }, { min: 45, regen: 0.06 }, 72); // v0.1.97: a lencsének is legyen haszna
    DISH('kordon_babgulyas', 'Kordon-babgulyás', '+45 Étel. Zóna-recept konzervből, ahogy a kordonon főzték.', { hunger: 45, thirst: 5 }, { min: 40, fatigue: 0.05 }, 72, 'bab_gulyas');
    DISH('lecso', 'Lecsó', '+35 Étel, +10 Víz.', { hunger: 35, thirst: 10 }, { min: 30, fatigue: 0.08 }, 48);
    DISH('paprikas_krumpli', 'Paprikás Krumpli', '+50 Étel.', { hunger: 50 }, { min: 60, needs: 0.05 }, 48);
    DISH('rakott_krumpli', 'Rakott Krumpli', '+55 Étel.', { hunger: 55 }, { min: 60, maxHp: 0.07 }, 48);
    DISH('toltott_kaposzta', 'Töltött Káposzta', '+60 Étel.', { hunger: 60 }, { min: 90, maxHp: 0.08 }, 72);
    DISH('vadporkolt', 'Vadpörkölt', '+55 Étel.', { hunger: 55 }, { min: 60, dmg: 0.05 }, 48);
    DISH('gombapaprikas', 'Gombapaprikás', '+35 Étel.', { hunger: 35 }, { min: 30, night: 20 }, 48);
    DISH('langos', 'Lángos', '+40 Étel. Fokhagymával, tejföllel.', { hunger: 40 }, { min: 30, regen: 0.05 }, 24);
    DISH('palacsinta', 'Palacsinta', '+15 Étel, +5 Energia.', { hunger: 15, fatigue: -5 }, null, 72);
    DISH('almas_retes', 'Almás Rétes', '+25 Étel, +15 Energia. Gyors energia.', { hunger: 25, fatigue: -15 }, null, 96);
    DISH('fustolt_kolbasz', 'Füstölt Kolbász', '+40 Étel. Füstölve: nem romlik meg.', { hunger: 40 }, null, undefined);
    DISH('szilvalekvar', 'Szilvalekvár', '+20 Étel, +5 Víz, +10 Energia. Nem romlik meg, az üveg megmarad.', { hunger: 20, thirst: 5, fatigue: -10 }, null, undefined);
    itemDatabase.szilvalekvar.leaves = 'empty_jar';
    // v0.1.120: csirkés ételek
    DISH('paprikas_csirke', 'Paprikás Csirke', '+55 Étel, +5 Víz.', { hunger: 55, thirst: 5 }, { min: 60, maxHp: 0.08 }, 48);
    DISH('csirkeporkolt', 'Csirkepörkölt', '+50 Étel.', { hunger: 50 }, { min: 45, dmg: 0.04 }, 48);
    DISH('tyukhusleves', 'Tyúkhúsleves', '+35 Étel, +30 Víz.', { hunger: 35, thirst: 30 }, { min: 60, regen: 0.12 }, 48);
    DISH('rantott_csirke', 'Rántott Csirke', '+50 Étel.', { hunger: 50 }, { min: 30, regen: 0.05 }, 24);
    add('sult_csirke', { name: 'Sült Csirke', type: 'food', icon: '🍗', img: 'new/sult_csirke', desc: '+35 Étel. Tűzön sütött csirke', effects: { hunger: 35 }, weight: 0.4, stackable: true, shelfH: 48 });
    add('grilled_chicken', { name: 'Rácson Sült Csirke', type: 'food', icon: '🍗', img: 'new/grilled_chicken', desc: '+40 Étel. Rácson sütve, ropogós bőrrel', effects: { hunger: 40 }, weight: 0.4, stackable: true, shelfH: 48 });
    add('smoked_chicken', { name: 'Füstölt Csirke', type: 'food', icon: '🍗', img: 'new/smoked_chicken', desc: '+30 Étel. Füstölve: nem romlik meg', effects: { hunger: 30 }, weight: 0.3, stackable: true });
    // a bolti / tanyai helyeken a kész étel is ritkán előfordul
    [['lebbencs_soup', { kitchen: 0.3 }], ['fustolt_kolbasz', { farm: 0.6, kitchen: 0.3 }], ['szilvalekvar', { farm: 0.5, household: 0.3 }], ['palacsinta', { kitchen: 0.3 }]]
        .forEach(([k, l]) => { itemDatabase[k].loot = l; });
})();

// --- ZÓNA-SZEREK 1. lépés (v0.1.93): gyűjtött növények, szárítás, teák ---
// herb: { min, ...hatás, after: { min, ...mellékhatás } } – a szerhatás külön él az ételhatástól; egyszerre egy szer hat.
(function () {
    const add = (key, def) => { itemDatabase[key] = def; };
    const HERB = (key, name, desc, shelfH) => add(key, { name, type: 'material', icon: '🌿', img: 'new/' + key, desc, weight: 0.1, stackable: true, shelfH, herbal: true });
    HERB('chamomile', 'Kamilla', 'Frissen szedett. Teának, füstölőnek. Szárítva nem romlik meg', 48);
    HERB('nettle', 'Csalán', 'Frissen szedett. Erősítő főzetbe', 48);
    HERB('mint', 'Menta', 'Frissen szedett. Ízesít, és enyhíti a mellékhatásokat', 48);
    HERB('silent_grass', 'Csendfű', 'Furcsa, ezüstös fű a Zónából, éjjel halványan világít. Szárítva pihentető szerek alapja', 48);
    HERB('dried_chamomile', 'Szárított Kamilla', 'Nem romlik meg. Teának, füstölőnek');
    HERB('dried_silent_grass', 'Szárított Csendfű', 'Nem romlik meg. Csendfű-teához, füstölőhöz');
    add('pruning_shears', { name: 'Metszőolló', type: 'tool', durability: 60, icon: '✂️', img: 'new/pruning_shears', desc: 'Ha nálad van, növényszedéskor +1 növényt kapsz (kopik)', weight: 0.3, stackable: false, loot: { hardware: 1.5, farm: 1, household: 0.4 } });
    add('drying_net', { name: 'Szárítóháló', type: 'tool', durability: 15, icon: '🕸️', img: 'new/drying_net', desc: 'Növények szárításához bárhol (Barkács → Füvek és szerek)', weight: 0.4, stackable: false, loot: { farm: 0.5, household: 0.2 } });
    const fxText = (b) => {
        const t = [];
        if (b.regen) t.push(`${b.regen > 0 ? Math.round(b.regen * 100) + '%-kal gyorsabb' : Math.round(-b.regen * 100) + '%-kal lassabb'} gyógyulás`);
        if (b.night) t.push(`${b.night > 0 ? '+' : ''}${b.night} m éjjeli látás`);
        if (b.calm) t.push(`${Math.round(b.calm * 100)}%-kal ritkábban támad ellenség`);
        if (b.rest) t.push(`${Math.round(-b.rest * 100)}%-kal lassabb pihenés`);
        return t.join(', ');
    };
    const DRUG = (key, name, base, effects, herb, extra) => {
        let desc = base;
        if (herb && herb.min && fxText(herb)) desc += ` Hatás ${herb.min} percig: ${fxText(herb)}.`;
        if (herb && herb.after) desc += ` Utána ${herb.after.min} percig: ${fxText(herb.after)}.`;
        add(key, Object.assign({ name, type: 'drink', icon: '🍵', img: 'new/' + key, desc, effects, herb: herb || undefined, herbal: true, weight: 0.3, stackable: true }, extra || {}));
    };
    DRUG('chamomile_tea', 'Kamillatea', '+15 Élet, +20 Víz, +5 Energia. Nyugtat.', { hp: 15, thirst: 20, fatigue: -5 }, null, { shelfH: 24 });
    DRUG('nettle_brew', 'Csalánfőzet', '+10 Víz. Erősítő főzet.', { thirst: 10 }, { min: 30, regen: 0.25 }, { shelfH: 72 });
    DRUG('silent_tea', 'Csendfű-tea', '+25 Energia, +10 Víz. Gyorsan pihentet.', { fatigue: -25, thirst: 10 }, { min: 1, after: { min: 30, night: -15 } }, { shelfH: 24 });
    DRUG('silent_incense', 'Csendfű-füstölő', '+5 Energia. Meggyújtva a füstje elriasztja a mutánsokat.', { fatigue: -5 }, { min: 15, calm: 0.5, after: { min: 30, rest: -0.3 } }, { type: 'medicine', icon: '🕯️', weight: 0.1 });
})();

// --- KERT (v0.1.94, Zóna-szerek 2. lépés): magok, új növények, kerti eszközök, új szerek ---
(function () {
    const add = (key, def) => { itemDatabase[key] = def; };
    const PLANT = (key, name, desc, shelfH, loot) => add(key, { name, type: 'material', icon: '🌿', img: 'new/' + key, desc, weight: 0.1, stackable: true, shelfH, herbal: true, loot });
    PLANT('rust_moss', 'Rozsdamoha', 'Rozsdás fémen nő a Zónában. Szárítva és porrá törve: Rozsdapor', 72, { scrap: 0.6, industrial: 0.4 });
    PLANT('blood_poppy', 'Vérpipacs', 'Mélyvörös mezei virág. Szirupot főznek belőle', 48);
    PLANT('wave_mushroom', 'Hullámgomba', 'Sötétben halványan világító gomba. Erős labor-szerek alapanyaga', 48);
    PLANT('bitter_root', 'Keserűgyökér', 'Keserű, csomós gyökér. Tonikba, és a függőség ellenszerébe', 336);
    PLANT('mist_flower', 'Ködvirág', 'Ritka! Csak üvegházban nő. A legerősebb szerek alapja', 72);
    PLANT('wave_lily', 'Hullámliliom', 'Nagyon ritka! Két nap alatt nő meg az üvegházban, és sötétben világít. A gyűjtők jó pénzt adnak érte', 168);
    PLANT('dried_rust_moss', 'Szárított Rozsdamoha', 'Nem romlik meg. Mozsárban porrá törhető');
    PLANT('dried_wave_mushroom', 'Szárított Hullámgomba', 'Nem romlik meg. Labor-szerekhez');
    const SEED = (key, name, desc, loot) => add(key, { name, type: 'material', icon: '🌱', img: 'new/' + key, desc: desc + ' Elültethető a menedék veteményesében (ásó kell).', weight: 0.05, stackable: true, seed: true, loot });
    SEED('seed_chamomile', 'Kamillamag', 'Érés: 4 óra.', { farm: 1, hardware: 0.6, household: 0.3 });
    SEED('seed_nettle', 'Csalánmag', 'Érés: 4 óra.', { farm: 0.8, hardware: 0.5 });
    SEED('seed_mint', 'Mentamag', 'Érés: 5 óra.', { farm: 0.8, hardware: 0.6, household: 0.3 });
    SEED('seed_silent', 'Csendfűmag', 'Érés: 6 óra.', { cemetery: 0.4, farm: 0.2 });
    SEED('seed_onion', 'Dughagyma', 'Érés: 6 óra.', { farm: 1.5, hardware: 0.8, grocery: 0.4 });
    SEED('seed_potato', 'Vetőburgonya', 'Érés: 8 óra.', { farm: 1.5, hardware: 0.6, grocery: 0.4 });
    SEED('seed_rust_moss', 'Rozsdamoha-spóra', 'Érés: 8 óra.', { scrap: 0.4, industrial: 0.3 });
    SEED('seed_pepper', 'Paprikamag', 'Érés: 10 óra.', { farm: 1.2, hardware: 0.8 });
    SEED('seed_tomato', 'Paradicsommag', 'Érés: 10 óra.', { farm: 1.2, hardware: 0.8 });
    SEED('seed_poppy', 'Vérpipacsmag', 'Érés: 10 óra.', { farm: 0.4, cemetery: 0.3 });
    SEED('seed_wave_mushroom', 'Hullámgomba-spóra', 'Érés: 12 óra.', { hazmat: 0.4, utility: 0.2, cemetery: 0.15 });
    SEED('seed_bitter_root', 'Keserűgyökér-dugvány', 'Érés: 16 óra.', { farm: 0.3, medical: 0.2 });
    SEED('seed_mist_flower', 'Ködvirágmag', 'Ritka! Érés: 24 óra, csak üvegházban.', { hazmat: 0.12, hospital: 0.05 });
    SEED('seed_wave_lily', 'Hullámliliom-hagyma', 'Nagyon ritka! Érés: 48 óra, csak üvegházban.', { hazmat: 0.03, military: 0.02 });
    add('watering_can', { name: 'Locsolókanna', type: 'tool', icon: '🚿', img: 'new/watering_can', desc: 'A veteményes öntözéséhez (2 ágyásonként 1 adag víz)', weight: 0.8, stackable: false, loot: { hardware: 1, farm: 1, household: 0.4 } });
    add('mortar_pestle', { name: 'Mozsár és Törő', type: 'tool', icon: '🪨', img: 'new/mortar_pestle', desc: 'Szárított növények porrá töréséhez', weight: 1.2, stackable: false, loot: { kitchen: 0.4, medical: 0.4, household: 0.2 } });
    add('glass_vial', { name: 'Üvegfiola', type: 'material', icon: '🧪', img: 'new/glass_vial', desc: 'Szirupokhoz, cseppekhez. Az elhasznált szer után megmarad', weight: 0.05, stackable: true, loot: { medical: 1.5, hospital: 1.5, school: 0.4 } });
    add('compost', { name: 'Trágya', type: 'material', icon: '🟤', img: 'new/compost', desc: 'Komposztálóban készül. Ültetéskor az ágyásba téve +1 termés', weight: 1, stackable: true, loot: { farm: 1 } });
    add('bp_greenhouse', { name: 'Tervrajz: Üvegház', type: 'blueprint', learn: 'shelter:greenhouse', icon: '📜', img: 'new/blueprint_shelter', desc: 'Ritka! Elolvasva a menedékedhez üvegházat építhetsz: +2 ágyás, gyorsabb érés, ritka növények.', weight: 0.05, stackable: true, loot: { farm: 0.15, hardware: 0.08, culture: 0.05 } });
    // szerek
    add('rust_powder', { name: 'Rozsdapor', type: 'medicine', icon: '🟠', img: 'new/rust_powder', desc: '+5 Energia. Hatás 20 percig: +15% esély kitérni az ütés elől. Utána 30 percig 30%-kal gyorsabban éhezel.', effects: { fatigue: -5 }, herb: { min: 20, dodge: 0.15, after: { min: 30, needs: -0.3 } }, herbal: true, weight: 0.05, stackable: true });
    add('poppy_syrup', { name: 'Vérpipacs-szirup', type: 'medicine', icon: '🩸', img: 'new/poppy_syrup', desc: '+60 Élet, de álmosít (−10 Energia). A fiola megmarad.', effects: { hp: 60, fatigue: 10 }, herbal: true, leaves: 'glass_vial', weight: 0.1, stackable: true });
    add('bone_tonic', { name: 'Csonttonik', type: 'drink', icon: '🦴', img: 'new/bone_tonic', desc: '+10 Víz. Hatás 90 percig: +15% max élet, de 15%-kal gyorsabban szomjazol.', effects: { thirst: 10 }, herb: { min: 90, maxHp: 0.15, needs: -0.15 }, herbal: true, weight: 0.3, stackable: true });
})();

// --- v0.1.209: ÚJ HELYEK JELLEGZETES TÁRGYAI és a meglévők a helyükre: minden a valóságban várható helyen esik ---
// A csoportok (shed, pantry, sty, barn, greenhouse, boathouse, caravan, manor, bunker) csak az adott új épülettípusban számítanak.
(function () {
    const add = (key, def) => { itemDatabase[key] = def; };
    add('bait_box', { name: 'Csalis Doboz', type: 'material', icon: '🪱', img: 'new/bait_box', desc: 'Etetőanyag és csonti egy dobozban. A legjobb csali: 25%-kal hamarabb jön vele a kapás', weight: 0.15, stackable: true, lootCount: [1, 2], loot: { boathouse: 12, sport: 0.4 } });
    add('silver_candlestick', { name: 'Ezüst Gyertyatartó', type: 'valuable', icon: '🕯', img: 'new/silver_candlestick', desc: 'Nehéz, háromágú ezüst gyertyatartó egy régi kúriából. A Gyűjtő jó pénzt ad érte', weight: 0.9, stackable: true, sellValue: 70, loot: { manor: 3, museum: 0.4 } });
    add('old_painting', { name: 'Régi Festmény', type: 'valuable', icon: '🖼', img: 'new/old_painting', desc: 'Megfakult olajfestmény aranyozott keretben: egy rég elfeledett család portréja', weight: 1.6, stackable: true, sellValue: 110, loot: { manor: 1.5, museum: 0.5 } });
    add('signet_ring', { name: 'Családi Pecsétgyűrű', type: 'valuable', icon: '💍', img: 'new/signet_ring', desc: 'Arany pecsétgyűrű címerrel. Ritka darab', weight: 0.02, stackable: true, sellValue: 160, loot: { manor: 0.6 } });
    add('old_laptop', { name: 'Régi Laptop', type: 'material', icon: '💻', img: 'new/old_laptop', desc: 'Már nem kapcsol be, de szétszedve hasznos elektronika van benne (Barkács → Szétszerelés)', weight: 2.2, stackable: true, loot: { office: 6, household: 0.1 } });
    add('mil_map', { name: 'Régi Katonai Térkép', type: 'curio', special: 'treasure_mil', icon: '🗺', img: 'new/mil_map', desc: 'Megsárgult katonai térkép, rajta egy bejelölt raktár. Nyisd ki, és megtalálod, amit ott hagytak', weight: 0.04, stackable: true, loot: { bunker: 2 } });
    // meglévő tárgyak a helyükön (csak az új típusokban hatnak, máshol nem változik semmi)
    const put = (key, group, w) => { const it = itemDatabase[key]; if (!it) return; it.loot = { ...(it.loot || {}), [group]: w }; };
    [['empty_jar', 7], ['lecso_jar', 6], ['szilvalekvar', 6], ['canned_peaches', 3], ['lard', 3], ['kolbasz', 1.5], ['potato', 3], ['onion', 3]].forEach(([k, w]) => put(k, 'pantry', w));
    [['eggs', 3], ['compost', 3], ['lard', 1], ['leather', 0.8], ['rubber_boots', 1], ['shovel', 0.8]].forEach(([k, w]) => put(k, 'sty', w));
    [['seed_tomato', 1.6], ['seed_pepper', 1.6], ['seed_onion', 1.6], ['seed_potato', 1.6], ['seed_chamomile', 1], ['seed_mint', 1], ['fertilizer', 1.2], ['compost', 1.5], ['tomato', 1.5]].forEach(([k, w]) => put(k, 'greenhouse', w));
    [['camping_stove', 9], ['gas_canister', 12], ['sleeping_bag', 2], ['canned_food', 4]].forEach(([k, w]) => put(k, 'caravan', w));
    [['fishing_rod', 5], ['hemp_rope', 4], ['worms', 6]].forEach(([k, w]) => put(k, 'boathouse', w));
    [['map_piece', 3], ['antirad_pills', 4], ['mre_ration', 3], ['dry_galette', 4], ['gp5_mask', 1]].forEach(([k, w]) => put(k, 'bunker', w));
    [['wood_log', 1.5], ['split_timber', 1.5], ['hemp_rope', 1], ['fertilizer', 0.8]].forEach(([k, w]) => put(k, 'barn', w));
    [['old_boot', 1], ['empty_jar', 1]].forEach(([k, w]) => put(k, 'shed', w));
})();

// --- v0.1.213: MENEDÉK-BETÖRÉS robbanóanyagai (csak falbontásra; harcban nem használhatók) ---
(function () {
    const add = (key, def) => { itemDatabase[key] = def; };
    add('c4_charge', { name: 'C4 Plasztik Töltet', type: 'material', icon: '🧨', desc: 'Katonai robbanóanyag. Detonátorral egy menedék falába rakva egy csapásra 500 szerkezeti pontot bont', weight: 0.6, stackable: true, loot: { military: 0.12, bunker: 1.2 } });
    add('detonator', { name: 'Detonátor', type: 'tool', icon: '📟', desc: 'A C4 töltet felrobbantásához kell. Kopik (5 robbantás)', durability: 5, wear: true, weight: 0.3, stackable: false, loot: { military: 0.25, bunker: 1, police: 0.1 } });
    add('pipe_bomb', { name: 'Házi Robbanótöltet', type: 'material', icon: '💣', desc: 'Barkácsolt töltet falbontáshoz: egy csapásra 200 szerkezeti pontot bont egy menedék falából', weight: 0.9, stackable: true });
})();

// --- LABOR ÉS FÜGGŐSÉG (v0.1.96, Zóna-szerek 3. lépés): lepárló, laborasztal, harci szerek, Keserű elixír ---
// combatDrug: harci szer (naponta legfeljebb 3); addict: függőségi pont (kicsi 5, közepes 12, nagy 25)
(function () {
    const add = (key, def) => { itemDatabase[key] = def; };
    add('syringe', { name: 'Fecskendő', type: 'material', icon: '💉', img: 'new/syringe', desc: 'Steril, egyszer használatos. Injekciókhoz a laborban', weight: 0.02, stackable: true, loot: { hospital: 1.2, medical: 0.5, military: 0.3, hazmat: 0.4 } });
    add('wave_extract', { name: 'Hullámkivonat', type: 'medicine', icon: '🧪', img: 'new/wave_extract', desc: 'Harci szer. Hatás 10 percig: +30% sebzés. Utána 20 percig 25%-kal gyorsabban fáradsz. A fiola megmarad.', effects: { fatigue: -5 }, herb: { min: 10, dmg: 0.30, after: { min: 20, fatigue: -0.25 } }, combatDrug: true, addict: 12, herbal: true, leaves: 'glass_vial', weight: 0.1, stackable: true });
    add('fog_drop', { name: 'Ködcsepp', type: 'medicine', icon: '💧', img: 'new/fog_drop', desc: 'Szemcsepp ködvirágból. Hatás 45 percig: +80 m éjjeli látás. Utána 30 percig 10%-kal gyengébben ütsz (fejfájás). A fiola megmarad.', effects: {}, herb: { min: 45, night: 80, after: { min: 30, dmg: -0.10 } }, addict: 5, herbal: true, leaves: 'glass_vial', weight: 0.05, stackable: true });
    add('iron_will', { name: 'Vasakarat Tabletta', type: 'medicine', icon: '💊', img: 'new/iron_will', desc: 'Harci szer. Hatás 15 percig: a fáradtság nem gyengít harcban. Utána 30 percig 40%-kal gyorsabban fáradsz.', effects: { fatigue: -10 }, herb: { min: 15, nofatigue: 1, after: { min: 30, fatigue: -0.4 } }, combatDrug: true, addict: 25, herbal: true, weight: 0.02, stackable: true });
    add('k7_injection', { name: 'K-7 Stimulánsinjekció', type: 'medicine', icon: '💉', img: 'new/k7_injection', desc: 'Harci szer, harc közben is beadható. +80 élet, és harcban az ellenség következő két ütése csak fél sebzést okoz. Utána 1 óráig felével lassabban gyógyulsz.', effects: { hp: 80 }, herb: { min: 1, after: { min: 60, regen: -0.5 } }, combatDrug: true, k7: true, addict: 25, herbal: true, weight: 0.05, stackable: true });
    add('bitter_elixir', { name: 'Keserű Elixír', type: 'drink', icon: '🧉', img: 'new/bitter_elixir', desc: 'A függőség ellenszere: megszünteti a sóvárgást és az elvonást, és sokat csökkent a függőségen. Utána 10 percig gyorsabban éhezel (keserű). A fiola megmarad.', effects: { thirst: 5 }, herb: { min: 1, after: { min: 10, needs: -0.3 } }, cure: 60, herbal: true, leaves: 'glass_vial', weight: 0.1, stackable: true });
    add('lily_balm', { name: 'Liliombalzsam', type: 'medicine', icon: '🌸', img: 'new/lily_balm', desc: 'Hullámliliomból. +100 élet, +40 Energia, és elmulasztja az épp ható szer mellékhatását. A fiola megmarad.', effects: { hp: 100, fatigue: -40 }, clearSide: true, addict: 12, herbal: true, leaves: 'glass_vial', weight: 0.1, stackable: true });
    add('bp_distiller', { name: 'Tervrajz: Lepárló', type: 'blueprint', learn: 'shelter:distiller', icon: '📜', img: 'new/blueprint_shelter', desc: 'Elolvasva a menedékedben lepárlót építhetsz (kivonatok, elixír). Lepárló a térképen is akad: kocsmákban, géptelepeken, gyárakban.', weight: 0.05, stackable: true, loot: { farm: 0.12, industrial: 0.1, drinks: 0.05 } });
    add('bp_lab', { name: 'Tervrajz: Laborasztal', type: 'blueprint', learn: 'shelter:lab', icon: '📜', img: 'new/blueprint_shelter', desc: 'Ritka! Elolvasva a menedékedben laborasztalt építhetsz (cseppek, tabletták, injekciók). Labor a térképen is akad: kórházakban, gyógyszertárakban.', weight: 0.05, stackable: true, loot: { hospital: 0.06, hazmat: 0.08, school: 0.02 } });
    add('bp_iron_will', { name: 'Tervrajz: Vasakarat Tabletta', type: 'blueprint', learn: 'iron_will', icon: '📜', img: 'new/blueprint', desc: 'Ritka! Elolvasva a laborban Vasakarat tablettát készíthetsz.', weight: 0.05, stackable: true, loot: { hospital: 0.05, hazmat: 0.06, military: 0.04 } });
    add('bp_k7', { name: 'Tervrajz: K-7 Injekció', type: 'blueprint', learn: 'k7_injection', icon: '📜', img: 'new/blueprint', desc: 'Nagyon ritka! A K-7 kutatóintézet receptje: elolvasva a laborban K-7 stimulánsinjekciót készíthetsz.', weight: 0.05, stackable: true, loot: { hospital: 0.03, hazmat: 0.05, military: 0.03 } });
    // a már meglévő szerek függősége (v0.1.96)
    const A = { silent_tea: 5, silent_incense: 5, poppy_syrup: 12, rust_powder: 12, bone_tonic: 5 };
    Object.entries(A).forEach(([k, n]) => { if (itemDatabase[k]) itemDatabase[k].addict = n; });
    itemDatabase.rust_powder.combatDrug = true;
    // a ritka növények mostantól hasznosak
    itemDatabase.mist_flower.desc = 'Ritka! Csak üvegházban nő. A legerősebb szerek alapja: Ködcsepp, K-7 injekció (laborban)';
    itemDatabase.wave_lily.desc = 'Nagyon ritka! Két nap alatt nő meg az üvegházban, és sötétben világít. Liliombalzsam készül belőle a laborban';
    itemDatabase.wave_mushroom.desc = 'Sötétben halványan világító gomba. Szárítva a lepárlóban Hullámkivonat lesz belőle';
    itemDatabase.dried_wave_mushroom.desc = 'Nem romlik meg. A lepárlóban Hullámkivonat készül belőle';
    itemDatabase.bitter_root.desc = 'Keserű, csomós gyökér. Tonikba, és a lepárlóban a függőség ellenszerébe (Keserű elixír)';
})();

// --- KÖNYVEK (v0.1.97): a könyvek adatai a books.js-ben vannak, itt lesznek belőlük tárgyak ---
(function () {
    const B = (typeof window !== 'undefined' && window.SurvivalBooks) || (typeof require === 'function' ? require('./books') : null);
    if (!B) return;
    Object.entries(B.BOOKS).forEach(([key, b]) => {
        const mag = b.kind === 'mag';
        const desc = mag ? `Magazin. Elolvasva (1 perc): ${b.text}. Utána újságpapír marad belőle.`
            : b.kind === 'sp' ? `Ritka! Elolvasva (${b.min} perc): ${b.text}. Olvasás után a könyv szétesik.`
            : `Könyv. Elolvasva (${b.min} perc) véglegesen: ${b.text}. Halálkor a tudás elvész. Olvasás után a könyv szétesik, ezért előtte érdemes eladni vagy odaadni, ha már tudod.`;
        itemDatabase[key] = { name: b.name, type: 'book', icon: mag ? '📰' : '📖', img: 'new/' + key, desc, weight: mag ? 0.1 : 0.4, stackable: true, book: true, loot: b.loot };
    });
})();

// --- FEGYVERKÉSZÍTÉS (v0.1.100): öntőforma, nyers öntvény, alkatrészek, finom alkatrészek, eszközök, fegyver-tervrajzok ---
(function () {
    const add = (key, def) => { itemDatabase[key] = def; };
    const PART = (key, name, desc, w, loot) => add(key, { name, type: 'material', icon: '🔩', img: 'new/' + key, desc: desc + ' Fegyverek összeszereléséhez a műhelyben.', weight: w, stackable: true, gunpart: true, loot });
    add('sand_mold', { name: 'Homok Öntőforma', type: 'tool', durability: 6, icon: '🧱', img: 'new/sand_mold', desc: 'Az olvasztóban ebbe öntöd a fémet. Hat öntés után szétesik', weight: 2, stackable: false });
    add('raw_casting', { name: 'Nyers Acélöntvény', type: 'material', icon: '🧱', img: 'new/raw_casting', desc: 'Öntőformából kivett, megmunkálatlan acél. A műhelyben reszelővel és fúróval alkatrész lesz belőle', weight: 1.2, stackable: true, loot: { industrial: 0.4, scrap: 0.2 } });
    add('file_set', { name: 'Reszelőkészlet', type: 'tool', durability: 30, icon: '🪚', img: 'new/file_set', desc: 'Fegyveralkatrészek megmunkálásához (kopik)', weight: 0.6, stackable: false, loot: { hardware: 0.8, tools: 0.6, auto: 0.3 } });
    add('hand_drill', { name: 'Kézi Fúró', type: 'tool', durability: 30, icon: '🪛', img: 'new/hand_drill', desc: 'Csövek és tokok kifúrásához (kopik)', weight: 1, stackable: false, loot: { hardware: 0.6, tools: 0.5, farm: 0.2 } });
    PART('gun_barrel_short', 'Rövid Fegyvercső', 'Pisztolyhoz, revolverhez, géppisztolyhoz.', 0.4, { police: 0.15, military: 0.15 });
    PART('gun_barrel_long', 'Hosszú Fegyvercső', 'Puskához, karabélyhoz.', 1, { military: 0.15, farm: 0.05 });
    PART('gun_barrel_shotgun', 'Sörétes Cső', 'Sörétes fegyverekhez.', 1, { farm: 0.1, police: 0.08 });
    PART('gun_bolt', 'Zártest', 'A puskák és karabélyok szíve.', 0.5, { military: 0.12 });
    PART('gun_receiver', 'Tokszerkezet', 'Ebbe épül minden alkatrész.', 1, { military: 0.1, police: 0.05 });
    PART('gun_trigger', 'Elsütőszerkezet', 'Ravasz, kakas, elsütőrugó.', 0.3, { police: 0.12, military: 0.12, hardware: 0.05 });
    PART('gun_spring', 'Fegyverrugó', 'Zár- és tárrugó.', 0.05, { hardware: 0.2, police: 0.1, military: 0.1 });
    PART('gun_mag', 'Fegyvertár', 'Géppisztolyhoz, karabélyhoz.', 0.3, { military: 0.15, police: 0.1 });
    PART('gun_stock', 'Tus és Markolat', 'Fából vagy bőrből.', 0.8, { farm: 0.1, sport: 0.08 });
    PART('gun_cylinder', 'Forgódob', 'Revolverhez.', 0.4, { police: 0.08 });
    // finom alkatrészek: a fegyverbe építve fejlesztik (legfeljebb 3 egy fegyveren)
    const G = (typeof window !== 'undefined' && window.SurvivalGunsmith) || (typeof require === 'function' ? require('./gunsmith') : null);
    const UP = (key, name, w) => add(key, { name, type: 'material', icon: '⚙️', img: 'new/' + key, desc: `Fejlesztett alkatrész. Egy műhelyben a felvett lőfegyveredbe építheted: ${G ? G.UPGRADES[key].text : ''}. Egy fegyveren legfeljebb 3 ilyen lehet.`, weight: w, stackable: true, gunUpgrade: true, loot: { military: 0.03 } });
    UP('gun_barrel_precise', 'Precíziós Cső', 0.8);
    UP('gun_trigger_match', 'Versenyelsütő', 0.2);
    UP('gun_spring_hard', 'Edzett Rugó', 0.05);
    UP('gun_stock_light', 'Könnyített Tus', 0.4);
    UP('gun_barrel_polygonal', 'Poligonális Cső', 0.7);
    UP('gun_bcg_nitride', 'Nitridált Zárcsoport', 0.4);
    UP('gun_buffer', 'Hátrasiklás-csillapító', 0.15);
    UP('gun_receiver_polymer', 'Polimer Tokszerkezet', 0.5);
    ['gun_barrel_polygonal', 'gun_bcg_nitride', 'gun_buffer', 'gun_receiver_polymer'].forEach(k => { itemDatabase[k].modern = true; itemDatabase[k].loot = { military: 0.015 }; });
    // kiegészítők: rögzítési helyenként egy (irányzék, csőtorkolat, alsó sín, oldalsín, tár)
    const KIND_HU = { pistol: 'pisztoly', revolver: 'revolver', smg: 'géppisztoly', shotgun: 'sörétes', rifle: 'puska', assault: 'gépkarabély' };
    const AT = (key, name, icon, w, loot, extra) => {
        const a = G && G.ATTACH[key];
        const old = itemDatabase[key] || {};
        add(key, Object.assign({}, old, { name, type: 'attachment', attach: a ? a.mount : true, icon, img: old.img || 'new/' + key, weight: w, stackable: false, durability: 10, // v0.1.155: leszereléskor 1-et kopik
            desc: a ? `${G.MOUNTS[a.mount]} kiegészítő. Lőfegyverre szerelve: ${a.text}. Ezekre jó: ${a.kinds.map(k => KIND_HU[k]).join(', ')}. Rögzítési helyenként egy kiegészítő lehet a fegyveren.` : old.desc,
            loot: loot || old.loot }, extra || {}));
    };
    AT('silencer', 'Barkácsolt Hangtompító', '🤫', 0.4);
    AT('rifle_scope', 'Céltávcső', '🎯', 0.5);
    AT('ext_mag', 'Bővített Tár', '🔸', 0.3);
    AT('suppressor_factory', 'Gyári Hangtompító', '🤫', 0.35, { military: 0.02, police: 0.01 }, { modern: true });
    AT('compensator', 'Kompenzátor', '🔩', 0.2, { military: 0.05, police: 0.04, sport: 0.03 });
    AT('shotgun_choke', 'Sörétszűkítő', '🔩', 0.15, { farm: 0.06, sport: 0.05 });
    AT('red_dot', 'Vöröspont-irányzék', '🔴', 0.25, { military: 0.05, police: 0.05, sport: 0.04 });
    AT('holo_sight', 'Holografikus Irányzék', '🔳', 0.3, { military: 0.02, police: 0.01 }, { modern: true });
    AT('acog_scope', 'Prizmás Céltávcső (4×)', '🎯', 0.5, { military: 0.012 }, { modern: true });
    AT('foregrip', 'Függőleges Előmarkolat', '✊', 0.15, { military: 0.06, police: 0.04, sport: 0.03 });
    AT('angled_grip', 'Szögletes Előmarkolat', '✊', 0.12, { military: 0.02 }, { modern: true });
    AT('bipod', 'Villaláb', '🦵', 0.4, { military: 0.04, farm: 0.03, sport: 0.03 });
    AT('laser_sight', 'Lézeres Célzó', '🔴', 0.12, { military: 0.03, police: 0.04 });
    AT('weapon_light', 'Fegyverlámpa', '🔦', 0.15, { police: 0.06, military: 0.04, hardware: 0.02 });
    AT('drum_mag', 'Dobtár', '🥁', 1.2, { military: 0.015 });
    AT('speed_loader', 'Gyorstöltő', '🔸', 0.1, { police: 0.06, sport: 0.04, farm: 0.02 });
    // v0.1.238: korabeli kiegészítők, csak a régi fegyverekre (a lövészárokból és a régi fegyvereket ismerő kereskedőtől)
    const OLDIMG = { pu_scope: 'new/pu_scope', field_bayonet: 'new/field_bayonet', flash_hider: 'new/flash_hider', saddle_drum: 'new/saddle_drum' };
    AT('pu_scope', 'PU Céltávcső', '🎯', 0.3, {}, { img: OLDIMG.pu_scope });
    AT('field_bayonet', 'Feltűzhető Szurony', '🗡', 0.35, {}, { img: OLDIMG.field_bayonet });
    AT('flash_hider', 'Régi Lángrejtő', '🔩', 0.2, {}, { img: OLDIMG.flash_hider });
    AT('saddle_drum', 'Nyeregdobtár', '🥁', 1.3, {}, { img: OLDIMG.saddle_drum });
    ['pu_scope', 'field_bayonet', 'flash_hider', 'saddle_drum'].forEach(k => { itemDatabase[k].desc = itemDatabase[k].desc.replace(/Ezekre jó: [^.]*\./, 'Csak a régi (második világháborús) fegyverekre jó.'); });
    // tervrajzok
    const BP = (key, learn, name, desc, loot) => add(key, { name: 'Tervrajz: ' + name, type: 'blueprint', learn, icon: '📜', img: 'new/blueprint', desc, weight: 0.05, stackable: true, loot });
    BP('bp_gun_fecske', 'gun:fecske_22', 'TOZ-8 Kispuska', 'Elolvasva a műhelyben összeszerelheted a TOZ-8 kispuskát.', { sport: 0.1, farm: 0.08, police: 0.05 });
    BP('bp_gun_tisza', 'gun:tisza_single', 'IZh-18 Egylövetű Puska', 'Elolvasva a műhelyben összeszerelheted az IZh-18 egylövetű puskát.', { farm: 0.1, sport: 0.06, police: 0.04 });
    BP('bp_gun_heja', 'gun:heja_sawed', 'Lefűrészelt IZh-43', 'Elolvasva a műhelyben összeszerelheted a lefűrészelt IZh-43-at.', { farm: 0.05, police: 0.04, auto: 0.03 });
    BP('bp_gun_csakany', 'gun:csakany45', 'M1917 Revolver', 'Ritka! Elolvasva a műhelyben összeszerelheted az M1917 revolvert.', { police: 0.03, culture: 0.02 });
    BP('bp_gun_szocske', 'gun:szocske_smg', 'UZ-9 Géppisztoly', 'Ritka! Elolvasva a műhelyben összeszerelheted az UZ-9 géppisztolyt.', { police: 0.02, military: 0.03 });
    BP('bp_gun_nagant', 'gun:nagant_carbine', 'Nagant Karabély', 'Ritka! Elolvasva a műhelyben összeszerelheted a Nagant karabélyt.', { military: 0.03, farm: 0.02 });
    BP('bp_gun_amd65', 'gun:amd65', 'AMD-65 Gépkarabély', 'Nagyon ritka! Elolvasva a műhelyben összeszerelheted az AMD-65-öt. Drága és nehéz, de a tiéd lesz.', { military: 0.015 });
    BP('bp_gun_ak47', 'gun:ak47', 'AK-47 Gépkarabély', 'Nagyon ritka! Elolvasva a műhelyben összeszerelheted az AK-47-et. Drága és nehéz, de a tiéd lesz.', { military: 0.012 });
    BP('bp_gun_optics', 'gun:optics', 'Fegyveroptika és Szerelékek', 'Elolvasva a műhelyben vöröspont-irányzékot, lézeres célzót, kompenzátort, sörétszűkítőt és gyorstöltőt készíthetsz.', { police: 0.04, sport: 0.04, military: 0.03 });
    BP('bp_gun_modern', 'gun:modern', 'Modern Fegyvertechnika', 'Nagyon ritka! Elolvasva modern belső alkatrészeket készíthetsz: poligonális csövet, nitridált zárcsoportot, hátrasiklás-csillapítót, polimer tokot.', { military: 0.01 });
    BP('bp_gun_precision', 'gun:precision', 'Precíziós Megmunkálás', 'Ritka! Elolvasva a műhelyben fejlesztett alkatrészeket készíthetsz: precíziós csövet, versenyelsütőt, edzett rugót, könnyített tust.', { military: 0.02, industrial: 0.02 });
})();

// --- KÖNNYEBB TÁRGYAK (v0.1.55) ---
// Minden tárgy negyedével könnyebb, az 5 kg fölöttiek 40%-kal. A hal (saját kilója van) és a vadtetem nem változik.
Object.values(itemDatabase).forEach(item => {
    if (item.kg || item.type === 'carcass' || !(Number(item.weight) > 0)) return;
    const w = Number(item.weight);
    item.weight = Math.max(0.01, Math.round(w * (w > 5 ? 0.6 : 0.75) * 100) / 100);
});

// Böngésző támogatás (ha még nem létezett, rátesszük a window-ra)
if (typeof window !== 'undefined') {
    if (!window.itemDatabase) {
        window.itemDatabase = itemDatabase;
    }
}

// KIEGÉSZÍTŐK (v0.1.105): ezek a tárgyak csak a karakterre téve hatnak (9 hely, v0.1.238), a leírásuk is ezt mondja
['field_radio', 'walkie_talkie', 'binoculars', 'pocket_compass', 'topo_map', 'rescue_whistle', 'sleeping_bag', 'thermos', 'ladle_spoon', 'cutlery_set', 'tin_mug',
    'lockpick', 'chimney_sweep', 'rabbit_foot', 'zx_patko', 'wallet_cloth', 'wallet_leather'].forEach(k => {
    const it = itemDatabase[k]; if (!it || !it.desc) return;
    if (/ha nálad van/i.test(it.desc)) it.desc = it.desc.replace(/ha nálad van[,:]?\s*/i, (m) => (it.desc.indexOf(m) === 0 ? 'Kiegészítőként a karakteren: ' : 'kiegészítőként a karakteren: '));
    else it.desc += ' (Kiegészítőként a karakterre kell tenni.)';
});

// KIADÁSOK (v0.1.133): ismert tárgyak különleges kinézettel. Ugyanaz az erő, mint az alaptárgyé, csak a képe és a neve más.
// Nem találhatók: Deres Ládából, Téli Ládából, a szezonbérletből és a csapatboltból jönnek. Halálkor ugyanúgy elvesznek.
// A szerszámként is használt tárgyak (kés, bozótvágó, fejsze, feszítővas, ásó) kimaradnak, mert azokat a receptek a saját nevükön keresik.
const ITEM_EDITIONS = {
    frost: { prefix: 'dr_', name: 'Deres', label: 'Téli kiadás', img: 'skin_frost', keys: ['baseball_bat', 'canvas_shoes', 'cap', 'fanny_pack', 'hivis_vest', 'improvised_bow', 'market_tote', 'nail_club', 'shorts', 'sling', 'slippers', 'tshirt',
        'approach_shoes', 'beanie', 'double_barrel', 'earflap_cap', 'field_satchel', 'hoodie', 'jeans', 'medical_bag', 'pipe_club', 'pipe_pistol', 'revolver_nagant', 'rubber_boots', 'school_backpack', 'sneakers', 'spear', 'windbreaker', 'wool_trousers',
        'daypack', 'desert_boots', 'half_respirator', 'hard_hat', 'hiking_boots', 'hunting_vest', 'leather_backpack', 'leather_jacket', 'leather_pants', 'makarov', 'motorcycle_helmet', 'paca_vest', 'parka', 'shotgun', 'sks_rifle', 'steel_toe_boots', 'submachine_ppsh', 'ushanka',
        'ak47', 'bow', 'combat_boots', 'combat_shotgun', 'expedition_backpack', 'fire_helmet', 'firefighter_suit', 'gorka_jacket', 'gorka_pants', 'gp5_mask', 'hunting_rifle', 'kevlar_vest', 'm4a1_carbine', 'm50_gas_mask', 'military_jacket', 'tactical_backpack', 'tactical_helmet', 'tactical_pants',
        '6b43_armor', 'altyn_helmet', 'attack_backpack', 'exo_skeleton', 'gauss_gun', 'night_vision', 'rpk_machinegun', 'seva_suit', 'val_rifle', 'vintorez_sniper',
        'pickaxe', 'sledgehammer', 'wrench'] }
};
// v0.2: ROZSDÁS KIADÁS – ugyanazok a darabok rozsdás kinézettel (szezonbérlet prémium sáv, ranglista, Rozsdás Láda)
ITEM_EDITIONS.rust = { prefix: 'rs_', name: 'Rozsdás', label: 'Rozsdás kiadás', img: 'skin_rust', keys: ITEM_EDITIONS.frost.keys.slice() };
Object.entries(ITEM_EDITIONS).forEach(([ed, E]) => {
    E.keys = E.keys.filter(k => itemDatabase[k]);
    E.keys.forEach(k => {
        const b = itemDatabase[k], v = Object.assign({}, b);
        delete v.loot; delete v.eventLoot; delete v._pendingLoot; delete v._pendingEvent; delete v.crateOnly;
        Object.assign(v, { name: `${E.name} ${b.name}`, img: `${E.img}/${k}`, edition: ed, baseKey: k, stackable: false,
            desc: `${E.label}: ${b.desc || ''} Ugyanannyit tud, mint a sima, csak a kinézete különleges. Nem található.` });
        itemDatabase[E.prefix + k] = v;
    });
});
itemDatabase.crate_deres = { name: 'Deres Láda', type: 'crate', icon: '🎁', img: 'new/crate_winter', edition: 'frost', stackable: true, weight: 1,
    desc: 'Nyisd ki! Egy Téli kiadású, deres tárgy van benne (ruha, táska vagy fegyver). Többnyire egyszerűbb darab, ritkán komoly felszerelés. A kereskedőnél nem kapható.' };
itemDatabase.crate_rozsdas = { name: 'Rozsdás Láda', type: 'crate', icon: '🎁', img: 'new/crate_gear', edition: 'rust', stackable: true, weight: 1,
    desc: 'Nyisd ki! Egy Rozsdás kiadású tárgy van benne (ruha, táska vagy fegyver). Többnyire egyszerűbb darab, ritkán komoly felszerelés. A kereskedőnél nem kapható.' }; // v0.2
if (typeof window !== 'undefined') window.ITEM_EDITIONS = ITEM_EDITIONS;

// FAVÁGÁS ÉS FAFELDOLGOZÁS (v0.1.153): kidőlt fák a térképen (fejszével), rönkből deszka, tűzifa, gyanta, bútor
(function () {
    const add = (key, def) => { itemDatabase[key] = Object.assign({ stackable: true }, def); };
    add('wood_log', { name: 'Rönk', type: 'material', icon: '🪵', img: 'new/wood_log', desc: 'Kidőlt fából vágott rönk. Fűrésszel hasított fa, gerenda; fejszével tűzifa lesz belőle', weight: 4 });
    add('oak_log', { name: 'Tölgyrönk', type: 'material', icon: '🪵', img: 'new/oak_log', desc: 'Ritka, tömör keményfa. Gyalult deszkát és fejszenyelet lehet készíteni belőle', weight: 5 });
    add('firewood', { name: 'Tűzifa Köteg', type: 'material', icon: '🔥', img: 'new/firewood', desc: 'Hasított tűzifa. A menedék kályhájába való, és faszenet égethetsz belőle', weight: 1.5 });
    add('sawdust', { name: 'Fűrészpor', type: 'material', icon: '🟫', img: 'new/sawdust', desc: 'Fűrészelésnél marad. Gyújtóst készíthetsz belőle', weight: 0.3 });
    add('pine_resin', { name: 'Fenyőgyanta', type: 'material', icon: '🍯', img: 'new/pine_resin', desc: 'Ragacsos gyanta a kidőlt fákról. Ragasztó, fáklya, gyújtós készül belőle', weight: 0.2 });
    add('planed_plank', { name: 'Gyalult Deszka', type: 'material', icon: '🪵', img: 'new/planed_plank', desc: 'Simára gyalult deszka. Bútorokhoz és íjhoz kell', weight: 1.2 });
    add('charcoal', { name: 'Faszén', type: 'material', icon: '⚫', img: 'new/charcoal', desc: 'Tűzifából égetve. A gyantaragasztóhoz kell, és a kereskedő is megveszi', weight: 0.8 });
    add('fire_starter', { name: 'Gyújtós', type: 'material', icon: '🔥', img: 'new/fire_starter', desc: 'Fűrészporból és gyantából préselt kocka. Faszénégetéshez és a kályha begyújtásához', weight: 0.1 });
    add('resin_glue', { name: 'Gyantaragasztó', type: 'material', icon: '🍯', img: 'new/resin_glue', desc: 'Gyantából és faszénből főzött erős ragasztó. Bútorokhoz, íjhoz, fejszenyélhez', weight: 0.3 });
    add('axe_handle', { name: 'Fejszenyél', type: 'material', icon: '🪓', img: 'new/axe_handle', desc: 'Tölgyből faragott nyél. Kopott fejszét, kalapácsot újíthatsz fel vele (Barkács → Fafeldolgozás)', weight: 0.6 });
    add('hand_plane', { name: 'Gyalu', type: 'tool', durability: 40, stackable: false, icon: '🪚', img: 'new/hand_plane', desc: 'Deszka simításához (gyalult deszka)', weight: 1.2, loot: { hardware: 1, tools: 1, household: 0.2 } });
    add('wood_chisel', { name: 'Vésőkészlet', type: 'tool', durability: 40, stackable: false, icon: '🔨', img: 'new/wood_chisel', desc: 'Faragáshoz és csapoláshoz: íj, nyél, bútor', weight: 0.8, loot: { hardware: 1, tools: 1 } });
    add('wood_clamp', { name: 'Szorító', type: 'tool', durability: 60, stackable: false, icon: '🗜', img: 'new/wood_clamp', desc: 'Ragasztáskor összefogja a darabokat. A bútorokhoz kell', weight: 1, loot: { hardware: 1, tools: 1, industrial: 0.4 } });
    add('chainsaw', { name: 'Láncfűrész', type: 'tool', durability: 40, stackable: false, icon: '🪚', img: 'new/chainsaw', desc: 'Ritka! Fát vágsz vele (+1 rönk egy fából) és fűrészként is használhatod', weight: 4, loot: { hardware: 0.08, farm: 0.06, warehouse: 0.04 } });
    add('wood_shelf', { name: 'Fapolc', type: 'tool', storage: 20, stackable: false, icon: '🪵', img: 'new/wood_shelf', desc: 'Építsd be a menedékedbe: +20 raktárhely (legfeljebb 3 darab).', weight: 4 });
    add('wood_cabinet', { name: 'Faszekrény', type: 'tool', storage: 35, stackable: false, icon: '🚪', img: 'new/wood_cabinet', desc: 'Építsd be a menedékedbe: +35 raktárhely (legfeljebb 3 darab).', weight: 8 });
    // v0.1.163: MEGTALÁLHATÓ TÁROLÓK – a menedékben az 1. szintet anyag helyett ezzel is felállíthatod
    add('old_fridge', { bulky: true, name: 'Öreg Hűtő', type: 'tool', stackable: false, icon: '📦', img: '../shelter/s-fridge', desc: 'Megtalált tároló: a menedékedben a(z) Hűtő első szintjét anyag nélkül felállíthatod belőle (Menedék → a helyiségben a Hűtő).', weight: 30, loot: { household: 0.03, kitchen: 0.04 } });
    add('locker_wardrobe', { bulky: true, name: 'Öltözőszekrény', type: 'tool', stackable: false, icon: '📦', img: '../shelter/s-wardrobe', desc: 'Megtalált tároló: a menedékedben a(z) Ruhásszekrény első szintjét anyag nélkül felállíthatod belőle (Menedék → a helyiségben a Ruhásszekrény).', weight: 18, loot: { school: 0.04, industrial: 0.04 } });
    add('gun_cabinet', { bulky: true, name: 'Lemezes Fegyverszekrény', type: 'tool', stackable: false, icon: '📦', img: '../shelter/s-gunlocker', desc: 'Megtalált tároló: a menedékedben a(z) Fegyverszekrény első szintjét anyag nélkül felállíthatod belőle (Menedék → a helyiségben a Fegyverszekrény).', weight: 22, loot: { police: 0.03, military: 0.03 } });
    add('medicine_cabinet', { name: 'Gyógyszeres Szekrényke', type: 'tool', stackable: false, icon: '📦', img: '../shelter/s-medcab', desc: 'Megtalált tároló: a menedékedben a(z) Gyógyszeres szekrény első szintjét anyag nélkül felállíthatod belőle (Menedék → a helyiségben a Gyógyszeres szekrény).', weight: 4, loot: { medical: 0.05, hospital: 0.04 } });
    add('steel_toolchest', { name: 'Fém Szerszámosláda', type: 'tool', stackable: false, icon: '📦', img: '../shelter/s-toolchest', desc: 'Megtalált tároló: a menedékedben a(z) Szerszámosláda első szintjét anyag nélkül felállíthatod belőle (Menedék → a helyiségben a Szerszámosláda).', weight: 8, loot: { hardware: 0.05, auto: 0.04, tools: 0.03 } });
    add('container_papers', { name: 'Konténer-papírok', type: 'tool', stackable: false, icon: '📦', img: '../shelter/s-container', desc: 'Megtalált tároló: a menedékedben a(z) Szállítókonténer első szintjét anyag nélkül felállíthatod belőle (Menedék → a helyiségben a Szállítókonténer).', weight: 0.1, loot: { industrial: 0.02, warehouse: 0.03 } });
    // v0.1.163: KÉZIKOCSI ÉS TALICSKA – a nagy, nehéz holmit (hűtő, szekrények, kanapé) csak ezzel viheted el; nálad kell legyen
    add('cart_wheel', { name: 'Kerék', type: 'material', icon: '⚙️', img: 'new/cart_wheel', desc: 'Régi kerék gumival. Kézikocsihoz, talicskához.', weight: 2, loot: { auto: 0.08, scrap: 0.08, farm: 0.05, hardware: 0.04 } });
    add('hand_cart', { name: 'Kézikocsi', type: 'tool', stackable: false, icon: '🛒', img: 'new/hand_cart', desc: 'Kétkerekű kézikocsi. Ha nálad van, a nagy, nehéz holmit (hűtő, szekrények, kanapé) is elviheted.', weight: 9, hauler: true });
    add('wheelbarrow', { name: 'Talicska', type: 'tool', stackable: false, icon: '🛒', img: 'new/wheelbarrow', desc: 'Egykerekű talicska. Ha nálad van, a nagy, nehéz holmit (hűtő, szekrények, kanapé) is elviheted.', weight: 7, hauler: true, loot: { farm: 0.04, hardware: 0.03 } });
    // v0.1.163: BÚTOROK – mindegyik külön tároló a menedékben (barkácsolható a Fafeldolgozásnál, ritkán megtalálható)
    add('storage_sofa', { bulky: true, name: 'Ágyneműtartós Kanapé', type: 'tool', stackable: false, icon: '🪑', img: '../shelter/s-storage_sofa', desc: 'Bútor a menedékbe (nappali): külön tároló, 30 hely. Menedék → Nappali → a bútorok sorában építsd be.', weight: 14, loot: { household: 0.02 } });
    add('bookshelf', { name: 'Könyvespolc', type: 'tool', stackable: false, icon: '🪑', img: '../shelter/s-bookshelf', desc: 'Bútor a menedékbe (nappali): külön tároló, 25 hely. Menedék → Nappali → a bútorok sorában építsd be.', weight: 8, loot: { school: 0.03, office: 0.03 } });
    add('sideboard', { name: 'Kredenc', type: 'tool', stackable: false, icon: '🪑', img: '../shelter/s-sideboard', desc: 'Bútor a menedékbe (konyha): külön tároló, 30 hely. Menedék → Konyha → a bútorok sorában építsd be.', weight: 12, loot: { household: 0.02, kitchen: 0.02 } });
    add('pantry_shelf', { name: 'Kamrapolc', type: 'tool', stackable: false, icon: '🪑', img: '../shelter/s-pantry_shelf', desc: 'Bútor a menedékbe (konyha): külön tároló, 35 hely. Menedék → Konyha → a bútorok sorában építsd be.', weight: 6, loot: { household: 0.03 } });
    add('dresser', { name: 'Komód', type: 'tool', stackable: false, icon: '🪑', img: '../shelter/s-dresser', desc: 'Bútor a menedékbe (háló): külön tároló, 30 hely. Menedék → Háló → a bútorok sorában építsd be.', weight: 10, loot: { household: 0.02 } });
    add('nightstand', { name: 'Éjjeliszekrény', type: 'tool', stackable: false, icon: '🪑', img: '../shelter/s-nightstand', desc: 'Bútor a menedékbe (háló): külön tároló, 15 hely. Menedék → Háló → a bútorok sorában építsd be.', weight: 4, loot: { household: 0.04 } });
    add('pegboard', { name: 'Szerszámfal', type: 'tool', stackable: false, icon: '🪑', img: '../shelter/s-pegboard', desc: 'Bútor a menedékbe (garázs): külön tároló, 20 hely. Menedék → Garázs → a bútorok sorában építsd be.', weight: 4, loot: { hardware: 0.04 } });
    add('metal_rack', { name: 'Fémpolc', type: 'tool', stackable: false, icon: '🪑', img: '../shelter/s-metal_rack', desc: 'Bútor a menedékbe (garázs): külön tároló, 35 hely. Menedék → Garázs → a bútorok sorában építsd be.', weight: 10, loot: { warehouse: 0.04, industrial: 0.03 } });
    add('jar_shelf', { name: 'Befőttespolc', type: 'tool', stackable: false, icon: '🪑', img: '../shelter/s-jar_shelf', desc: 'Bútor a menedékbe (pince): külön tároló, 35 hely. Menedék → Pince → a bútorok sorában építsd be.', weight: 6, loot: { farm: 0.03 } });
    add('storage_barrels', { name: 'Tárolóhordók', type: 'tool', stackable: false, icon: '🪑', img: '../shelter/s-storage_barrels', desc: 'Bútor a menedékbe (pince): külön tároló, 30 hely. Menedék → Pince → a bútorok sorában építsd be.', weight: 12, loot: { farm: 0.03, warehouse: 0.02 } });
    add('tarp_shelter', { name: 'Ponyvás Tároló', type: 'tool', stackable: false, icon: '🪑', img: '../shelter/s-tarp_shelter', desc: 'Bútor a menedékbe (ház körül): külön tároló, 25 hely. Menedék → Ház körül → a bútorok sorában építsd be.', weight: 9, loot: { warehouse: 0.02 } });
    // fényforrás: mint a fáklya, de tovább ég
    if (itemDatabase.torch) add('resin_torch', Object.assign({}, itemDatabase.torch, { name: 'Gyantás Fáklya', img: 'new/resin_torch', durability: 60, desc: 'Fényforrás, 60 percig ég (kétszer annyi, mint a sima fáklya)', loot: undefined, stackable: false }));
    if (itemDatabase.bow) add('ash_bow', Object.assign({}, itemDatabase.bow, { name: 'Kőrisfa Íj', img: 'new/ash_bow', tier: 4, dmg: 50, desc: 'Tier 4 - Kézzel faragott, erős vadászíj (+50 Sebzés)', loot: undefined, stackable: false }));
})();

// EMLÉKTÁRGY (v0.1.153): egyetlen darab létezik, csak Kuglifej kapja meg (server.js: KEEPSAKES). Nem adható el, nem cserélhető,
// nem dobható el, és halálkor sem vész el. A menedék Ritkaságpolcára kitehető.
itemDatabase.baby_rattle = { name: 'Ezüst Babacsörgő (egyedi)', unique: true, type: 'collectible', icon: '🍼', img: 'new/baby_rattle', bound: true, noSell: true, stackable: false, weight: 0.1,
    desc: 'EGYEDI: az egész Zónában csak egyetlen darab létezik belőle. A Zóna első napján született egy kislány, ez az ő csörgője. Egy apa féltett kincse: nem adható el, nem cserélhető, és halálkor sem vész el. A Ritkaságpolcra kitehető.' };

// ERŐSÍTÉS SZEREI (v0.1.155): a barkácsasztalnál, erősítéskor felhasználva növelik a siker esélyét (elhasználódnak)
itemDatabase.wave_stone = { name: 'Hullámkő', type: 'material', icon: '💠', img: 'new/wave_stone', weight: 0.2, stackable: true,
    desc: 'A Hullám nyomát őrző, halványan derengő kő. Fejlesztéskor a barkácsasztalnál felhasználva +10% esélyt ad a sikerre. Elhasználódik.',
    loot: { hazmat: 0.05, military: 0.015 } };
itemDatabase.blessed_oil = { name: 'Áldott Olaj', type: 'material', icon: '🫙', img: 'new/blessed_oil', weight: 0.2, stackable: true,
    desc: 'Szilvánusz atya áldását hordozó fegyverolaj. Fejlesztéskor a barkácsasztalnál felhasználva +10% esélyt ad a sikerre. Elhasználódik.',
    loot: { church: 0.05, cemetery: 0.015 } };

// RITKÍTÁS (v0.1.165): a túl gyakran eső holmik ~35%-ában inkább nem találsz semmit (lootKeep, buildings.js rollLoot) – így a kincsek
// esélye nem nő, csak kicsit több lesz az üres kutatás
(function () {
    const LESS = ['tshirt', 'shorts', 'cap', 'slippers', 'canvas_shoes', 'market_tote', 'fanny_pack', 'knife', 'wrench',
        'band_aid', 'gauze_pad', 'broken_chair', 'broken_wardrobe', 'candle', 'matchbox', 'aa_batteries', 'battery'];
    LESS.forEach(k => { if (itemDatabase[k]) itemDatabase[k].lootKeep = 0.65; });
    if (itemDatabase.band_aid) itemDatabase.band_aid.lootCount = [1, 3];
    // v0.1.170: barkácsszerszámok 20%-kal ritkábban (helyettük üres a kutatás)
    ['claw_hammer', 'screwdriver', 'pliers', 'multitool', 'socket_wrench', 'tin_snips', 'sewing_kit', 'file_set', 'hand_drill', 'wood_chisel', 'hand_plane', 'pipe_wrench', 'hacksaw', 'bow_saw', 'toolbox', 'gun_cleaning_kit', 'hand_riveter']
        .forEach(k => { if (itemDatabase[k] && itemDatabase[k].loot) itemDatabase[k].lootKeep = 0.8; });
    if (itemDatabase.gauze_pad) itemDatabase.gauze_pad.lootCount = [1, 2];
})();

// RUHÁK ZSEBEI (v0.1.165): a ruhák (felső, nadrág, mellény, sapka, cipő) +20% helyet adnak, és helyenként 0,3 kg teherbírást is
(function () {
    const CLOTH = ['torso', 'legs', 'armor', 'helmet', 'shoes'];
    Object.values(itemDatabase).forEach(it => {
        if (!it || !CLOTH.includes(it.type) || !(Number(it.bonusSlots) > 0) || it._pockets) return;
        const old = Number(it.bonusSlots);
        it.bonusSlots = Math.max(old + 1, Math.round(old * 1.2));
        const kg = Math.max(1, Math.round(it.bonusSlots * 0.3));
        it.maxWeightBonus = Number(it.maxWeightBonus || 0) + kg;
        it._pockets = true;
        if (typeof it.desc === 'string' && /\+\d+ hely/.test(it.desc)) {
            it.desc = it.desc.replace(/\+\d+ hely/, `+${it.bonusSlots} hely`);
            if (/\+\d+ kg/.test(it.desc)) it.desc = it.desc.replace(/\+\d+ kg/, `+${it.maxWeightBonus} kg`);
            else if (!/\+\d+ kg/.test(it.desc)) it.desc = it.desc.replace(`+${it.bonusSlots} hely`, `+${it.bonusSlots} hely, +${it.maxWeightBonus} kg`);
        } else if (typeof it.desc === 'string') it.desc = it.desc.replace(/\(([^)]*Véd\.[^)]*)\)/, (m, inner) => `(${inner}, +${it.bonusSlots} hely, +${it.maxWeightBonus} kg)`);
    });
})();

// ERŐSÍTETT TÁRGYAK (v0.1.152): minden fegyvernek, ruhának és táskának van +1..+5 változata (kulcs: <alap>__p<n>).
// A szint a tárgyé: vele megy, ha eladod, elcseréled vagy meghalsz. A menedékben lehet erősíteni (Trófeák → Erősítés).
// Kimaradnak a receptekben szerszámként keresett tárgyak és az éjjellátó (azt a nevén keresi a játék).
const PLUS_MAX = 5;
const PLUS_TYPES = ['weapon', 'helmet', 'torso', 'armor', 'legs', 'gloves', 'shoes', 'backpack'];
const PLUS_SKIP = ['night_vision']; // v0.1.156: a szerszámként is használt kéziszerszám-fegyverek is fejleszthetők (a szerszám-ellenőrzés a fejlesztett változatot is elfogadja)
Object.keys(itemDatabase).forEach(k => {
    const b = itemDatabase[k];
    if (!b || !PLUS_TYPES.includes(b.type) || b.plus || PLUS_SKIP.includes(b.baseKey || k)) return;
    for (let n = 1; n <= PLUS_MAX; n++) {
        const v = Object.assign({}, b);
        delete v.loot; delete v.eventLoot; delete v._pendingLoot; delete v._pendingEvent; delete v.crateOnly; delete v.shopPrice;
        Object.assign(v, { name: `${b.name} +${n}`, plus: n, plusOf: k, baseKey: b.baseKey || k, stackable: false,
            desc: `${b.desc || ''} Fejlesztve: +${n}.` });
        if (b.type === 'weapon') { if (Number(b.dmg) > 0) v.dmg = Math.max(Number(b.dmg) + n, Math.round(Number(b.dmg) * (1 + 0.10 * n))); }
        else if (b.type === 'backpack') { // v0.1.234: arányos – szintenként +10% hely és teherbírás (legalább +1 hely és +2 kg), +5-ön +50%
            const bs = Number(b.bonusSlots || 0), bw = Number(b.maxWeightBonus || 0);
            v.bonusSlots = bs + Math.max(n, Math.round(bs * 0.10 * n)); v.maxWeightBonus = bw + Math.max(2 * n, Math.round(bw * 0.10 * n)); }
        else { const d = Number(b.def || 0); v.def = d + Math.max(n, Math.round(d * 0.10 * n)); } // v0.1.234: ruha is arányos, +10% védelem / szint (legalább +1); a fegyver +10% sebzés / szint
        itemDatabase[`${k}__p${n}`] = v;
    }
});
if (typeof window !== 'undefined') window.ITEM_PLUS = { PLUS_MAX, PLUS_TYPES, PLUS_SKIP };

// Szerver (Node.js) támogatás
// v0.1.255: eddig kép nélküli tárgyak
['detonator', 'c4_charge', 'pipe_bomb', 'lotto_ticket'].forEach(k => { if (itemDatabase[k]) itemDatabase[k].img = 'new/' + k; });

// v0.2: MELLÉKSZÁLAK tárgyai (stories.js): elolvasva indul egy rövid történet
itemDatabase.found_letter = { name: 'Megsárgult Levél', type: 'collectible', story: 'letter', icon: '✉', img: 'new/recipe_page', desc: 'Egy anya levele a fiának. Olvasd el (Használ): rövid történet indul belőle.', weight: 0.02, stackable: false, loot: { household: 0.12, culture: 0.05, office: 0.05 } };
itemDatabase.found_diary = { name: 'Egy Katona Naplója', type: 'collectible', story: 'diary', icon: '📓', img: 'new/book_notes', desc: 'Egy kordonnál szolgáló katona naplója. Olvasd el (Használ): rövid történet indul belőle.', weight: 0.2, stackable: false, loot: { military: 0.3, police: 0.12, household: 0.03 } };
itemDatabase.found_photo = { name: 'Fénykép Üzenettel', type: 'collectible', story: 'photo', icon: '🖼', img: 'drawn_prewar_photo', desc: 'Egy régi fénykép, a hátulján ceruzás üzenet. Olvasd el (Használ): rövid történet indul belőle.', weight: 0.02, stackable: false, loot: { household: 0.1, cemetery: 0.15, culture: 0.05 } };
// v0.2: Hordós Vendel két megbízásának tárgyai
itemDatabase.tavern_table = { name: 'Kocsmaasztal', type: 'material', icon: '🪑', img: 'new/tavern_table', desc: 'Vastag lábú, tölgyfa kocsmaasztal. A műhelyben készül, Hordós Vendel kéri a kocsmájába.', weight: 14, stackable: false };
itemDatabase.sealed_package = { name: 'Lepecsételt Csomag', type: 'material', icon: '📦', img: 'new/sealed_package', desc: 'Hordós Vendel csomagja, viaszpecséttel. Ne bontsd fel: egy legalább 2 km-re lévő bankba kell vinned.', weight: 1, stackable: false, noSell: true, noTrade: true };
// v0.2: Főtt Zabkása (a zabkásából főzve: 1 órás fáradtság elleni hatás)
itemDatabase.oat_porridge = { name: 'Főtt Zabkása', type: 'food', icon: '🥣', img: (itemDatabase.instant_oatmeal || {}).img, desc: '+45 Étel. 1 órán át lassabban fáradsz', effects: { hunger: 45, thirst: 5 }, buff: { min: 60, fatigue: 0.06 }, weight: 0.3, stackable: true, shelfH: 48 };
// v0.2: a bogrács eddig szinte sosem esett (0,009%): konyhában, tanyán, barkácsboltban gyakrabban
if (itemDatabase.cast_iron_pot) itemDatabase.cast_iron_pot.loot = { kitchen: 1.2, farm: 0.8, household: 0.35, hardware: 0.5 };
// v0.2: KONYHAI ALAPANYAGOK – a magyar ételekhez kellő zöldség és kamra holmi eddig szinte csak boltban és tanyán volt.
// Most a lakóházak konyhájában és kamrájában is akad (a meglévő esélyeket nem csökkenti, csak ahol kevés volt, ott emel).
(function () {
    const KITCHEN = { // [ház, konyha, kamra]
        onion: [2.2, 2.5, 3], ground_paprika: [1.8, 2.5, 2], lard: [1.2, 1.5, 3], eggs: [1, 1.5, 1.5], flour: [1.4, 2.5, 2],
        sour_cream: [0.8, 1.5, 0.5], salt: [1.2, 2, 1.5], sugar: [1, 1.5, 1.5], tomato: [1.2, 1.5, 1], carrot: [1.2, 1.5, 1.5],
        garlic: [1.4, 1.5, 1.5], dry_beans: [1, 1.5, 2], bell_pepper: [1, 1.5, 1], cabbage: [0.6, 1, 1.5], soup_pasta: [1, 1.5, 1.5],
        rice: [1, 1.5, 1.5], dry_lentils: [0.8, 1, 1.5], butter: [0.6, 1, 0], yeast: [0.6, 1, 0.5], potato: [2.5, 2, 3]
    };
    Object.keys(KITCHEN).forEach(k => {
        const it = itemDatabase[k]; if (!it) return;
        const [h, c, p] = KITCHEN[k]; it.loot = it.loot || {};
        if (h) it.loot.household = Math.max(Number(it.loot.household) || 0, h);
        if (c) it.loot.kitchen = Math.max(Number(it.loot.kitchen) || 0, c);
        if (p) it.loot.pantry = Math.max(Number(it.loot.pantry) || 0, p);
    });
})();

if (typeof module !== 'undefined' && module.exports) {
    module.exports = itemDatabase;
}
