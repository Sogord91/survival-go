// server.js
const { ftx } = require('./public/js/money.js'); // forint kijelzés (v0.1.53)
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const mongoose = require('mongoose');
const path = require('path');
const bcrypt = require('bcryptjs');
const config = require('./config');
const authToken = require('./auth-token');
const craftingRecipes = require('./public/js/recipes');
const { RecipeTools } = craftingRecipes;
// v0.1.125: KÖRBEBARKÁCSOLÁS ELLENI VÉDELEM. Ha egy recept terméke (legfeljebb 3 lépésben) visszaalakítható a saját
// alapanyagaivá (pl. összerak–szétszed: fegyver ↔ alkatrészek, ruha ↔ rongy), akkor arra a receptre NEM jár a
// Bőkezű kéz dupla adagja és a Takarékos visszajáró alapanyaga, különben a kettő körbe-körbe végtelen anyagot termelne.
// A szétszedés és az olvasztás maga sem kap ilyen bónuszt.
const NO_CRAFT_BONUS = (() => {
    const byInput = new Map(); // tárgy -> receptek, amik felhasználják
    craftingRecipes.forEach(r => Object.keys(r.req || {}).forEach(k => { if (!byInput.has(k)) byInput.set(k, []); byInput.get(k).push(r); }));
    const outs = (r) => [r.result || r.key].concat(Object.keys(r.extra || {}));
    const set = new Set();
    craftingRecipes.forEach(r => {
        if (r.cat === 'Szétszerelés' || r.cat === 'Olvasztás') { set.add(r.key); return; }
        const inputs = new Set(Object.keys(r.req || {}));
        let frontier = outs(r), seen = new Set(frontier);
        for (let depth = 0; depth < 3 && frontier.length; depth++) {
            const next = [];
            for (const item of frontier) for (const r2 of (byInput.get(item) || [])) for (const o of outs(r2)) {
                if (inputs.has(o)) { set.add(r.key); return; }
                if (!seen.has(o)) { seen.add(o); next.push(o); }
            }
            frontier = next;
        }
    });
    return set;
})();
const itemDatabase = require('./public/js/items');
const ItemKeys = globalThis.ItemKeys; // v0.1.155: tárgykulcsok (erősítés, kiegészítők a fegyveren)
const baseKeyOf = (k) => (k ? ItemKeys.base(k) : k); // v0.1.156: a fejlesztett (+1..+5) tárgy szerszámként ugyanaz, mint az alap
const plusKeys = (k) => [k, 1, 2, 3, 4, 5].map((n, i) => (i === 0 ? k : `${k}__p${n}`)).filter(x => itemDatabase[x]);
const countTool = (p, k) => plusKeys(k).reduce((t, x) => t + countItem(p, x), 0);
const SurvivalStats = require('./public/js/stats'); // közös számítások (a kliens is ezt használja)
const SurvivalBuildings = require('./public/js/buildings'); // közös épülettípusok és loot-sorsolás
const Combat = require('./combat-engine'); // körös harc szabályai
const SurvivalSun = require('./public/js/sun'); // napkelte / napnyugta (éjszaka)
const SurvivalTutorial = require('./public/js/tutorial'); // Első lépések (v0.1.11)
const SurvivalShelterQuest = require('./public/js/shelterquest');
const SurvivalLevelAid = require('./public/js/levelaid'); // v0.1.147: szintjutalom a városházán
const SurvivalRelics = require('./public/js/relics');     // v0.1.152: relikvia, trófeafal, erősítés, Gyűjtő
const SurvivalDrive = require('./public/js/drive');       // v0.1.151: karácsonyi segélygyűjtés a városházán
const DriveModel = mongoose.models.SurvivalDrive || mongoose.model('SurvivalDrive', new mongoose.Schema({ _id: String, pts: { type: Number, default: 0 }, items: { type: Number, default: 0 }, claimed: { type: Boolean, default: false }, t: Number }, { versionKey: false }));
const driveState = { total: 0, top: [], topAt: 0 };
DriveModel.aggregate([{ $group: { _id: null, s: { $sum: '$pts' } } }]).then(r => { driveState.total = (r[0] && r[0].s) || 0; }).catch(e => console.error('Segélygyűjtés betöltése:', e.message));
async function driveTop() {
    if (Date.now() - driveState.topAt < 30000) return driveState.top;
    driveState.top = (await DriveModel.find({ pts: { $gt: 0 } }).sort({ pts: -1 }).limit(10).lean()).map(d => ({ name: d._id, pts: d.pts }));
    driveState.topAt = Date.now();
    return driveState.top;
}
const SurvivalAvatars = require('./public/js/avatars');
const SurvivalGuard = require('./public/js/guard'); // v0.1.228: a menedék őre
const SurvivalHerbs = require('./public/js/herbs'); // gyűjtés (v0.1.93)
const SurvivalTrees = require('./public/js/trees'); // favágás (v0.1.153)
const SurvivalMining = require('./public/js/mining'); // bányászat (v0.1.235)
const SurvivalTrenches = require('./public/js/trenches'); // lövészárkok (v0.1.238)
const SurvivalGarden = require('./public/js/garden'); // kert (v0.1.94)
const SurvivalRadioQuest = require('./public/js/radioquest'); // v0.2: A rádió
const SurvivalStories = require('./public/js/stories'); // v0.2: mellékszálak
const SurvivalHerbQuest = require('./public/js/herbquest'); // Az első gyűjtés (v0.1.93) // választható avatarok, csere ára (v0.1.91) // Saját menedék küldetéssor (v0.1.91)
const SurvivalDaily = require('./public/js/daily'); // napi bónusz (v0.1.11)
const SurvivalCollect = require('./public/js/collect'); // téli gyűjtemények: hógömbök, képeslapok (v0.1.75)
const SurvivalQuests = require('./public/js/quests'); // napi és heti küldetések (v0.1.20)
const SurvivalSkills = require('./public/js/skills'); // képességfa (v0.1.20)
const SurvivalBooks = require('./public/js/books'); // könyvek (v0.1.97)
const SurvivalGunsmith = require('./public/js/gunsmith'); // fegyverkészítés, alkatrészek, kiegészítők (v0.1.100)
const SurvivalSeason = require('./public/js/season'); // ranglista, havi szezon (v0.1.20)
const SurvivalPass = require('./public/js/seasonpass'); // szezonbérlet (v0.1.132)
const SurvivalAdvent = require('./public/js/advent'); // adventi naptár – Fagyos Csend (v0.1.18)
const SurvivalShop = require('./public/js/shop'); // a kinézetek nevei az adventi üzenethez
const SurvivalWinter = require('./public/js/winter'); // karácsonyfák, díszek (v0.1.19)
const SurvivalNewYear = require('./public/js/newyear'); // szilveszter (v0.1.35)
const SurvivalHunting = require('./public/js/hunting'); // vadászat, horgászat (v0.1.42)
const SurvivalRoamers = require('./public/js/roamers'); // kóborló ellenségek a térképen (v0.1.103)
// a futó verzió azonosítója (a git commit); újraindítás után a kliensek ebből tudják, hogy újra kell tölteni
const BOOT_VERSION = (() => { try { return require('child_process').execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: __dirname, timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch (e) { return 'b' + Date.now(); } })();
const SurvivalWheel = require('./public/js/wheel');   // szerencsekerék (v0.1.19)
const SurvivalGifts = require('./public/js/gifts');   // hétvégi ajándékvadászat (v0.1.19)
const Admin = require('./admin'); // admin oldal, eseménynapló, bejelentések, eventek, tiltás (v0.1.13)
const Comeback = require('./comeback'); // „Hiányzol a Zónából”: visszatérő csomag és értesítés (v0.1.101)
const Premium = require('./premium'); // prémium credit, bolt, ládák (v0.1.16)
let adminHooks = null;
let analyticsHooks = null;         // játékelemzés (v0.1.98)           // a fájl végén áll össze (Admin.setup)
let pushHooks = null;            // telefonos értesítések (push.js, v0.1.19)
let socialHooks = null;          // barátok, csapatok, meghívás (social.js, v0.1.21)
let qrHooks = null;              // QR-matricák (qrstickers.js, v0.1.24)
let partnerHooks = null;         // partnerhelyek (partners.js, v0.1.51)
let pvpHooks = null;
let partyHooks = null; // v0.1.177: party
let redzoneHooks = null; // v0.1.178: vörös zónák
let raidHooks = null; // v0.1.213: menedék-betörés
let portyaHooks = null; // v0.1.232: portya
let naviHooks = null; // v0.1.179: koordináták, nyomkövető-kódok
let coopHooks = null; // v0.1.179: közös harc (partytárs besegít)
const PARTY_EXTRA_CHANCE = 0.5, PARTY_MAX_STACKS = 4; // közös kutatás: a második sorsolás tárgyai fele eséllyel, legfeljebb 4 féle
let marketHooks = null;
let npcHooks = null;           // NPC-k és megbízásaik (npcs-server.js, v0.1.110)
let servicesHooks = null;        // pénzes szolgáltatások, rejtekhelyek (services.js, v0.1.60)          // BANK, KERESKEDŐ, CSERE (market.js, v0.1.53)             // TÁMADÁS / PvP (pvp.js, v0.1.26)
let premiumHooks = null;         // a fájl végén áll össze (Premium.setup)
const SurvivalShelter = require('./public/js/shelter'); // menedék: építmények, raktár (v0.1.12)
const SurvivalCooking = require('./public/js/cooking'); // v0.2: tábortűz és tűzhely
const SurvivalTeamBase = require('./public/js/teambase'); // csapatbázis, csapat-képességfa (v0.1.71)

const app = express();
// v0.1.179: PÉNZNAPLÓ – minden kérésnél és socket-eseménynél megjegyezzük, melyik művelet fut (a pénzváltozás forrásához)
const { AsyncLocalStorage } = require('async_hooks');
const actionCtx = new AsyncLocalStorage();
app.use((req, res, next) => actionCtx.run({ act: 'web:' + String(req.path || '').replace(/\/[0-9a-f]{12,}|\/\d+/gi, '/:id').slice(0, 60) }, next));
const server = http.createServer(app);
const io = new Server(server);

// Middleware
app.use('/api/admin/partners', express.json({ limit: '2mb' })); // a partner logója és tárgyképei (v0.1.51)
app.use('/api/admin/deploy/preview', express.raw({ type: () => true, limit: '26mb' })); // a feltöltött frissítés zipje (v0.1.154)
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
// A főoldal a szkriptek címéhez verziószámot fűz (pl. js/map.js?v=ab12cd34). Minden új telepítésnél
// más a szám, így a böngészők biztosan az új fájlokat töltik le, nem a régit veszik elő a gyorsítótárból.
const fs = require('fs');
// Új tárgyak (v0.1.34): amíg a képük nincs feltöltve (public/images/items/<img>.webp), nem kerülnek a zsákmányba
Object.keys(itemDatabase).forEach(k => {
    const it = itemDatabase[k];
    if (it && it.img && it.img.startsWith('new/') && it.eventLoot && !fs.existsSync(path.join(__dirname, 'public', 'images', 'items', it.img + '.webp'))) { it._pendingEvent = it.eventLoot; delete it.eventLoot; }
    if (it && it.img && it.img.startsWith('new/') && it.loot && !fs.existsSync(path.join(__dirname, 'public', 'images', 'items', it.img + '.webp'))) { it._pendingLoot = it.loot; delete it.loot; }
});
const ASSET_VERSION = (process.env.RENDER_GIT_COMMIT || '').slice(0, 8) || Date.now().toString(36);
let indexHtmlCache = null;
function sendIndex(req, res) {
    if (!indexHtmlCache) {
        const raw = fs.readFileSync(path.join(__dirname, 'public', 'index.html'), 'utf8');
        indexHtmlCache = raw.replace(/(<script src="\/?js\/[^"?]+\.js)(")/g, `$1?v=${ASSET_VERSION}$2`)
            .replace('<head>', `<head><script>window.SG_ASSET='${ASSET_VERSION}';</script>`); // v0.1.84: az oldal tudja, melyik verzióval töltődött be
    }
    res.set('Cache-Control', 'no-cache');
    res.type('html').send(indexHtmlCache);
}
app.get(['/', '/index.html'], sendIndex);
// v0.1.145: saját alaptérkép (PMTiles) – a fájl a szerveren, a kódtól külön (a frissítés nem törli); a böngésző darabonként (Range) kéri
const TILES_DIR = process.env.TILES_DIR || '/var/lib/survival-go/tiles';
app.use('/tiles', express.static(TILES_DIR, { acceptRanges: true, maxAge: '7d', fallthrough: false }));
app.use(express.static(path.join(__dirname, 'public')));

// A Render (és a legtöbb tárhely) proxy mögött fut: a valódi IP-cím az X-Forwarded-For fejlécben van
app.set('trust proxy', 1);

// MongoDB Kapcsolat
// v0.1.123: tömörített forgalom az adatbázissal (zlib, a driverbe épített). A távoli Atlas felé a nagy játékosdokumentumok
// így töredék méretben utaznak; ha a szerver nem támogatja, a driver tömörítés nélkül folytatja.
mongoose.connect(config.MONGO_URI, { compressors: ['zlib'], zlibCompressionLevel: 3 }).then(() => {
    console.log("🔥 MongoDB sikeresen csatlakoztatva!");
    loadTraderSpots(); // v0.1.86
    loadServiceIdx(); // v0.1.221: térképszéli jelek
}).catch(err => {
    console.error("❌ MongoDB csatlakozási hiba:", err);
    process.exit(1); // adatbázis nélkül nincs értelme futni; a tárhely újraindítja a szervert
});

// Teljes körű Felhasználói Séma
const userSchema = new mongoose.Schema({
    username: { type: String, unique: true, required: true },
    usernameLower: { type: String, unique: true, sparse: true }, // a kis- és nagybetűtől független egyediséghez
    email: { type: String, required: true },
    password: { type: String, required: true },
    avatar: { type: String, default: 'avatar1.png' },
    earlySurvivor: { type: Boolean, default: false },
    bugHunter: { type: Number, default: 0 },          // v0.1.143: elfogadott (hasznos) hibajelentések száma – 10-től Hibavadász jelvény // "Korai túlélő" jelvény (végleges, a halál után is megmarad)
    privacyAcceptedAt: { type: Number, default: null }, // mikor fogadta el az adatkezelési tájékoztatót (v0.1.12)
    seenNotices: { type: [String], default: [] },      // az elolvasott bejelentések azonosítói (v0.1.13)
    bannedUntil: { type: Number, default: null },      // felfüggesztés vége (v0.1.13)
    banReason: { type: String, default: '' },
    role: { type: String, default: '' },
    // közösség (v0.1.21, social.js): meghívó kód, ki hívta meg, csapat, közösségi jutalmak
    refCode: { type: String, default: null },
    cbPush: { type: mongoose.Schema.Types.Mixed, default: null },
    newsletter: { type: mongoose.Schema.Types.Mixed, default: null }, // e-mail hírlevél hozzájárulás: { on, at, src } (v0.1.113)
    pwReset: { type: mongoose.Schema.Types.Mixed, default: null }, // v0.1.143: jelszó-visszaállító link { h, exp, at }
    pwAt: { type: Number, default: 0 },                              // v0.1.143: utolsó jelszócsere (mp) – a korábbi munkamenetek érvénytelenek
    nlAsked: { type: Number, default: 0 },                            // mikor kérdeztük meg a játékban (v0.1.113) // „Hiányzol a Zónából” értesítések állapota: { seen, n, at } (v0.1.101)
    refBy: { type: String, default: null },
    refRewarded: { type: Boolean, default: false },
    refDone: { type: Number, default: 0 },
    team: { type: String, default: null },
    teamInvites: { type: [String], default: [] },
    teamApps: { type: [String], default: [] },   // csapatjelentkezések (v0.1.22)
    profile: { type: mongoose.Schema.Types.Mixed, default: null }, // játékosprofil: szín, minta, jelvény, bemutatkozás (v0.1.25, profile.js)
    banditUntil: { type: Number, default: 0 },   // PvP: eddig bandita (v0.1.26, pvp.js)
    bounty: { type: Number, default: 0 },        // vérdíj a fején, egységben (v0.1.58, pvp.js): aki legyőzi, megkapja
    dmBlocks: { type: [String], default: [] },   // privát üzenet: letiltott játékosok (v0.1.25, dm.js)
    dmFriendsOnly: { type: Boolean, default: false }, // csak a barátok írhatnak
    radioMute: { type: Number, default: 0 },     // rádió: a stáb eddig némította (v0.1.49, radio.js)
    pushOff: { type: [String], default: [] },    // v0.1.173: kikapcsolt értesítés-kategóriák (push.js PUSH_CATS)
    qrClaimed: { type: [String], default: [] },  // beváltott QR-matricák (v0.1.24, qrstickers.js)
    qrFrom: { type: String, default: null },     // melyik matricáról regisztrált
    cacheNextAt: { type: Number, default: 0 }, // v0.1.245: mikor jöhet a következő rejtett kincs (újraindítás után is)
    qrDay: { type: mongoose.Schema.Types.Mixed, default: null }, // napi beváltási korlát
    qrEv: { type: mongoose.Schema.Types.Mixed, default: null },  // QR-event: ebben az eventben beváltott matricák (v0.1.26.3)
    socialClaimed: { type: [String], default: [] },
    shareDay: { type: String, default: null },
    premium: { type: mongoose.Schema.Types.Mixed, default: null }, // credit, megvett kinézetek, ládák (v0.1.16, premium.js)               // stáb rang (public/js/roles.js); a tulajdonos az ADMIN_USERS-ből jön (v0.1.14)
    playerData: {
        hp: { type: Number, default: 100 },
        maxHp: { type: Number, default: 100 },
        money: { type: Number, default: 100 },
        level: { type: Number, default: 1 },
        xp: { type: Number, default: 0 },
        fatigue: { type: Number, default: 0 },
        hunger: { type: Number, default: 100 },
        thirst: { type: Number, default: 100 },
        inventory: { type: Array, default: [] },
        equipment: { 
            weapon: { type: String, default: null },
            armor: { type: String, default: null },
            shoes: { type: String, default: null },
            helmet: { type: String, default: null },
            torso: { type: String, default: null },
            legs: { type: String, default: null },
            backpack: { type: String, default: null },
            secondary: { type: String, default: null },  // másodlagos fegyver (pisztoly)
            melee: { type: String, default: null },      // közelharci fegyver (kés, macseta...)
            gloves: { type: String, default: null }      // kesztyű (v0.1.34)
        },
        mods: { type: mongoose.Schema.Types.Mixed, default: {} },       // fegyverkiegészítők helyenként: { weapon: 'silencer', ... } (v0.1.34)
        blueprints: { type: [String], default: [] },                    // megtanult tervrajzok (v0.1.34)
        magShots: { type: mongoose.Schema.Types.Mixed, default: {} },   // bővített tár számláló
        newyear: { type: Number, default: 0 },                          // szilveszteri csomag ebben az évben már megvolt (v0.1.35)
        lastSeen: { type: Number, default: null }, // utolsó online pillanat (az offline pihenéshez)
        courier: { type: mongoose.Schema.Types.Mixed, default: [] }, // v0.1.142: csapatfutár – úton lévő csomagok [{ key, count, dur?, exp?, kg?, at }]
        residentOf: { type: String, default: null }, // v0.1.142: lakótársként kinek a menedékében lakik (ilyenkor nincs saját menedéke)
        safehouse: { type: mongoose.Schema.Types.Mixed, default: null }, // v0.1.169: rejtekház helye { lat, lng, t } (az ágyhoz)
        equipmentRep: { type: mongoose.Schema.Types.Mixed, default: {} }, // v0.1.170: a felvett tárgyak javításainak száma
        homeBed: { type: Number, default: 0 },     // v0.1.139: a fekhely szintje, ha legutóbb otthon (a menedéknél) volt – kilépve is gyógyul
        dead: { type: Boolean, default: false },   // halott karakter: csak az újrakezdés (respawn) engedélyezett
        equipmentDur: { type: mongoose.Schema.Types.Mixed, default: {} }, // a felvett tárgyak tartóssága: { slot: érték }
        walkMeters: { type: Number, default: 0 },  // gyaloglás a cipő legutóbbi kopása óta (méter)
        wearVersion: { type: Number, default: 0 }, // a kopási táblázat verziója (régi mentések arányos átszámításához)
        combat: { type: mongoose.Schema.Types.Mixed, default: null },     // folyamatban lévő harc (újracsatlakozás után is folytatódik)
        fishing: { type: mongoose.Schema.Types.Mixed, default: null },    // kivetett horog (v0.1.42)
        strength: { type: mongoose.Schema.Types.Mixed, default: null },   // Erőnlét: { kg, m } (v0.1.45)
        bank: { type: Number, default: 0 },                               // bankszámla egyenlege, belső egységben (1 = 100 Ft); halál után megmarad (v0.1.53)
        walletGift: { type: Number, default: 0 },
        ammoSwap: { type: Number, default: 0 },                           // v0.1.247: valódi kaliberek – egyszeri kezdő lőszer az átállított fegyverekhez                         // az egyszeri ajándék pénztárca megvolt (v0.1.53)
        collections: { type: mongoose.Schema.Types.Mixed, default: null }, // gyűjtőlapok: { globes: [kulcsok], postcards: [...], got: { globes: [4, 8] } } (v0.1.75)
        walletMoney: { type: Number, default: 0 },
        walletAuto: { type: Boolean, default: true },                     // v0.1.177: a kapott pénz magától a tárcába megy
        safe: { type: mongoose.Schema.Types.Mixed, default: null },
        bankInt: { type: Number, default: 0 },
        gymBuff: { type: mongoose.Schema.Types.Mixed, default: null },      // v0.2: edzés utáni bemelegedés { until, dmg, fatigue }                            // v0.2: utolsó kamatjóváírás ideje
        bankOpened: { type: Boolean, default: false },                    // v0.1.144: bankszámlát nyitott (a Zsibárusnál eladni csak így lehet)
        ownHouse: { type: String, default: null },
        relic: { type: String, default: null },
        keepsakeName: { type: String, default: null },                    // v0.1.153: az emléktárgy saját neve (a játékos adja)                           // v0.1.152: viselt relikvia (halálkor a hullazsákba kerül)
        invLocks: { type: [String], default: [] },   // v0.1.237: rögzített tárgyfajták (a BEPAKOL nem viszi el, nem adható el / dobható el)
        trapWear: { type: mongoose.Schema.Types.Mixed, default: null },   // v0.1.236: felszedett, már használt csapdák hátralévő fogásai { fish_trap: [3, 1], ... }
        reinforce: { type: mongoose.Schema.Types.Mixed, default: null },  // v0.1.152: felszerelés-helyek erősítése { weapon: 0-5, ... } (halálkor megmarad)
        collector: { type: mongoose.Schema.Types.Mixed, default: null },  // v0.1.152: a Gyűjtő heti kérései { week, done: [..], bonus }                        // v0.1.146: a lerakott Saját ház azonosítója (fiókonként egy)
        aidClaimed: { type: Number, default: 0 },                         // v0.1.147: a legmagasabb átvett szintjutalom (városházi segély); halál után megmarad
        gymPass: { type: Number, default: 0 },                            // edzőtermi bérlet eddig (v0.1.60)
        refine: { type: mongoose.Schema.Types.Mixed, default: null },     // fegyverfinomítás: { slot: { key, lvl } }
        gunmods: { type: mongoose.Schema.Types.Mixed, default: null },
        belt: { type: mongoose.Schema.Types.Mixed, default: null },       // kiegészítők: a karakterre csatolt hasznos tárgyak (v0.1.105)    // beépített fejlesztett alkatrészek: { slot: { key, parts } } (v0.1.100)
        pubUntil: { type: Number, default: 0 },                           // kocsmai ital hatása eddig
        motelAt: { type: Number, default: 0 },                            // utolsó motelszoba
        intel: { type: mongoose.Schema.Types.Mixed, default: null },      // hírszerző tippje: { buildingId, name, lat, lng, until }
        insuredUntil: { type: Number, default: 0 },                       // biztosítás eddig
        insuredKeep: { type: mongoose.Schema.Types.Mixed, default: null },// a biztosítás által megtartott tárgy (újrakezdéskor visszajár)       // bankszéf: { slots, items } – halál után is megmarad (v0.1.57)                        // ennyi pénz van a pénztárcában (egységben, v0.1.53)
        blessing: { type: Number, default: 0 },                            // v0.1.129: Szilvánusz atya áldása (a 10. bizalmi szinten; a halállal elfogy)
        deathInfo: { type: mongoose.Schema.Types.Mixed, default: null },  // v0.1.129: ki ölt meg (a hullazsák őre) és hol
        traderDay: { type: mongoose.Schema.Types.Mixed, default: null },
        atmDay: { type: mongoose.Schema.Types.Mixed, default: null },     // ATM feltörés: { d: nap, n: hány } (v0.1.161)  // kereskedő: { day, sold } a napi felvásárlási kerethez (v0.1.53)
        dangerUntil: { type: mongoose.Schema.Types.Mixed, default: {} },  // személyes zárak menekülés után: { épület-azonosító: lejárat }
        stats: { type: mongoose.Schema.Types.Mixed, default: {} },        // életre szóló statisztika (a halál után is megmarad; v0.1.10)
        lifeStartedAt: { type: Number, default: null },                   // a mostani túlélő mikor indult (a leghosszabb élethez)
        quickbar: { type: Array, default: [] },                           // gyorssáv: 3 kitűzött fogyasztható tárgy kulcsa (vagy null)
        tutorial: { type: mongoose.Schema.Types.Mixed, default: null },
        lottoWk: { type: String, default: null },                          // v0.1.174: a hátizsákban lévő lottószelvény hete
        lootHist: { type: mongoose.Schema.Types.Mixed, default: {} },      // v0.1.166: kifosztottság – { épületId: [időpontok] } az utóbbi 3 napból
        lightOff: { type: Boolean, default: false },                        // v0.1.164: kézzel lekapcsolt fényforrás   // Első lépések: { introSeen, done: { lépés: időpont }, finalClaimed }
        npc: { type: mongoose.Schema.Types.Mixed, default: null },        // NPC-megbízások (v0.1.110): { a, story, rep, rc }
        shelterQuest: { type: mongoose.Schema.Types.Mixed, default: null }, // Saját menedék küldetéssor: { start, step, lootBase, ready, skip } (v0.1.91)
        rescue: { type: Array, default: [] },
        avatarChanges: { type: Number, default: 0 },
        foodBuff: { type: mongoose.Schema.Types.Mixed, default: null },
        herbBuff: { type: mongoose.Schema.Types.Mixed, default: null },  // szerhatás és mellékhatás (v0.1.93)
        addiction: { type: mongoose.Schema.Types.Mixed, default: null }, // függőség: { pts, at } (v0.1.96)
        books: { type: mongoose.Schema.Types.Mixed, default: null },
        comebackAt: { type: Number, default: 0 },                         // mikor kapott utoljára visszatérő csomagot (v0.1.101)
        feedbackR: { type: Number, default: 0 },                           // v0.1.214: az utolsó értékelés (1–5)
        feedbackAt: { type: Number, default: 0 },                         // mikor válaszolt a "mennyire tetszik" kérdésre (v0.1.98)     // könyvek: { read, sp, mag, reading } (v0.1.97; halálkor elvész)
        drugDay: { type: mongoose.Schema.Types.Mixed, default: null },   // harci szerek aznap: { day, n } (v0.1.96)
        guard: { type: mongoose.Schema.Types.Mixed, default: null },     // v0.1.228: a menedék őre (public/js/guard.js)
        herbQuest: { type: mongoose.Schema.Types.Mixed, default: null }, // Az első gyűjtés küldetéssor (v0.1.93)  // ételhatás: { key, name, until, maxHp, regen, fatigue, needs, dmg, night } (v0.1.92)                     // hányszor cserélt avatart (az első ingyenes, v0.1.91)                             // vésztároló: [{ key, count, until, from }] legfeljebb 5, 12 óráig (v0.1.91)
        quests: { type: mongoose.Schema.Types.Mixed, default: null },
        skills: { type: mongoose.Schema.Types.Mixed, default: null },
        pass: { type: mongoose.Schema.Types.Mixed, default: null },       // szezonbérlet: { m, f, p } felvett szintek (v0.1.132; halálkor megmarad)
        season: { type: mongoose.Schema.Types.Mixed, default: null },     // havi szezon számlálói: { month, xp, meters, cells, quests } (v0.1.20; halálkor megmarad)     // képességfa: { ranks, freeUsed, respecs } (v0.1.20; halálkor elveszik)     // napi és heti küldetések, bejárt területek (v0.1.20)
        daily: { type: mongoose.Schema.Types.Mixed, default: null },      // napi bónusz: { lastDay: 'ÉÉÉÉ-HH-NN', streak }
        advent: { type: mongoose.Schema.Types.Mixed, default: null },     // adventi naptár: { opened: [napok], catchupDay, test } (v0.1.82: eddig hiányzott a sémából, ezért nem mentődött)
        winter: { type: mongoose.Schema.Types.Mixed, default: null },     // téli fa-díszítés állapota (v0.1.82: séma)
        gifts: { type: mongoose.Schema.Types.Mixed, default: null },      // utcai ajándékok napi számlálója (v0.1.82: séma)
        premiumSlots: { type: Number, default: 0 },                       // prémium: végleges +hely (v0.1.82: séma)
        shelter: { type: mongoose.Schema.Types.Mixed, default: null },    // menedék: hely, építmények, raktár (a halál után is megmarad; v0.1.12)
        campfire: { type: mongoose.Schema.Types.Mixed, default: null },   // v0.2: égő tábortűz { lat, lng, until }
        radioQuest: { type: mongoose.Schema.Types.Mixed, default: null }, // v0.2: A rádió küldetéssor
        sideQuest: { type: mongoose.Schema.Types.Mixed, default: null }   // v0.2: mellékszál { id, start, step, ready, base }
    }
});

const PlayerModel = mongoose.model('SurvivalUser', userSchema);

// Egy friss túlélő adatai (regisztrációkor és a halál utáni újrakezdéskor), kezdőcsomaggal
// earlyKit: a korai túlélők első csomagja (dupla készlet, elemlámpa, felszerelt válltáska)
function newPlayerData(earlyKit) {
    const kit = earlyKit ? config.EARLY_SURVIVOR_KIT : config.STARTER_KIT;
    return {
        hp: 100, maxHp: 100, money: 100, level: 1, xp: 0,
        fatigue: 0, hunger: 100, thirst: 100,
        inventory: kit.map(s => ({ key: s.key, count: s.count })),
        equipment: { weapon: null, armor: null, shoes: null, helmet: null, torso: null, legs: null,
            backpack: earlyKit ? config.EARLY_SURVIVOR_BACKPACK : null, secondary: null, melee: null, gloves: null },
        mods: {}, gunmods: null, belt: [], blueprints: [],
        equipmentDur: {},   // a felvett tárgyak teljes tartóssággal indulnak (normalizePlayer tölti ki)
        walkMeters: 0,
        lifeStartedAt: Date.now(),
        wearVersion: WEAR_VERSION,
        lastSeen: null,
        dead: false,
        blessing: 0,
        deathInfo: null,
        combat: null,
        dangerUntil: {}
    };
}

// --- FIÓKSZABÁLYOK ---
// Felhasználónév: 3-16 karakter, csak betűk (ékezetesek is) és számok. Jelszó: legalább 4 karakter.
const USERNAME_RE = new RegExp(`^[\\p{L}\\p{N}]{${config.USERNAME_MIN},${config.USERNAME_MAX}}$`, 'u');
function validateRegistration(username, email, password) {
    if (!USERNAME_RE.test(username)) return `A felhasználónév ${config.USERNAME_MIN}-${config.USERNAME_MAX} karakter lehet, csak betűkből és számokból.`;
    if (password.length < config.PASSWORD_MIN) return `A jelszó legalább ${config.PASSWORD_MIN} karakter legyen.`;
    if (password.length > config.PASSWORD_MAX) return `A jelszó legfeljebb ${config.PASSWORD_MAX} karakter lehet.`;
    if (email.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Adj meg egy érvényes e-mail címet.';
    return null;
}

// --- BELÉPÉSI PRÓBÁLKOZÁSOK KORLÁTOZÁSA (jelszó-találgatás ellen) ---
const loginFails = new Map(); // IP -> { count, firstAt }
function loginBlocked(ip) {
    const entry = loginFails.get(ip);
    if (!entry) return false;
    if (Date.now() - entry.firstAt > config.LOGIN_WINDOW_MINUTES * 60000) { loginFails.delete(ip); return false; }
    return entry.count >= config.LOGIN_MAX_FAILS;
}
function recordLoginFail(ip) {
    const entry = loginFails.get(ip);
    if (!entry || Date.now() - entry.firstAt > config.LOGIN_WINDOW_MINUTES * 60000) loginFails.set(ip, { count: 1, firstAt: Date.now() });
    else entry.count += 1;
    if (loginFails.size > 10000) loginFails.clear(); // memória-védelem
}

// --- ZÁRT TESZT: MEGHÍVÓKÓD ---
// A kód összevetése állandó idő alatt (ne lehessen az időzítésből kitalálni), kis- és nagybetűtől függetlenül
function registrationCodeOk(given) {
    const expected = config.REGISTRATION_CODE;
    if (!expected) return true;
    if (typeof given !== 'string') return false;
    const a = Buffer.from(given.trim().toLocaleLowerCase('hu'));
    const b = Buffer.from(expected.toLocaleLowerCase('hu'));
    return a.length === b.length && require('crypto').timingSafeEqual(a, b);
}
// --- WIKI (v0.1.15): a játék szabályai és az ellenfelek a wiki oldalnak (a vörös zóna titkos marad) ---
// HANGFÁJLOK listája (v0.1.104): public/audio/<név>.mp3, változatok <név>_2.mp3 … → { név: [fájlok] }
let audioListCache = null, audioListAt = 0;
app.get('/api/audio', (req, res) => {
    if (!audioListCache || Date.now() - audioListAt > 5 * 60000) {
        const out = {};
        try {
            fs.readdirSync(path.join(__dirname, 'public', 'audio')).filter(f => /^[a-z0-9_]+\.(mp3|ogg|m4a)$/i.test(f)).sort().forEach(f => {
                const name = f.replace(/\.(mp3|ogg|m4a)$/i, '').replace(/_\d+$/, '');
                (out[name] = out[name] || []).push(f);
            });
        } catch (e) { /* még nincs audio mappa */ }
        audioListCache = out; audioListAt = Date.now();
    }
    res.set('Cache-Control', 'public, max-age=300').json(audioListCache);
});
app.get('/api/wiki', (req, res) => {
    const C = config;
    res.set('Cache-Control', 'public, max-age=300');
    res.json({
        enemies: Object.entries(Combat.ENEMIES).filter(([, e]) => !e.redZoneOnly).map(([key, e]) => ({
            key, name: e.name, avatar: e.avatar, lvl: e.lvl, hp: e.hp, dmg: e.dmg, drops: e.drops, habitat: e.habitat || [],
            night: !!e.night, nightWeight: e.nightWeight || 1, animal: !!e.animal, mimic: !!e.mimic,
            xp: 15 + 10 * e.lvl, money: [5 * e.lvl, 5 * e.lvl + 10]
        })),
        // v0.1.178: a vörös zónák főellenségei (alapértékek: a létszámmal és a legerősebb résztvevő szintjével nőnek)
        bosses: redzoneHooks ? Object.entries(redzoneHooks.BOSSES).map(([key, b]) => ({ key, name: b.name, hp: b.hp, dmg: b.dmg, xp: b.xp, ability: b.ability,
            minions: b.minions.map(k => (Combat.ENEMIES[k] || {}).name || k), trophy: b.trophy && itemDatabase[b.trophy] ? itemDatabase[b.trophy].name : null })) : [],
        combat: { ...Combat.RULES },
        // partnerhelyek, amelyek a partnerrel egyeztetve megjelennek a wikiben (v0.1.51), és a tárgyaik
        partners: partnerHooks ? partnerHooks.wikiList() : [],
        partnerItems: partnerHooks ? Object.fromEntries(partnerHooks.wikiList().flatMap(x => x.items).map(k => [k, itemDatabase[k]])) : {},
        rules: {
            hungerFullMinutes: C.HUNGER_FULL_MINUTES, thirstFullMinutes: C.THIRST_FULL_MINUTES, starveOneMinutes: C.STARVE_ONE_MINUTES, starveBothMinutes: C.STARVE_BOTH_MINUTES,
            regenAbovePercent: C.REGEN_ABOVE_PERCENT, regenFullMinutes: C.REGEN_FULL_MINUTES, warnBelowPercent: C.WARN_BELOW_PERCENT,
            fatiguePerKm: Math.round(C.FATIGUE_PER_METER * 1000 * 10) / 10, fatigueLoot: C.FATIGUE_LOOT, fatigueCombat: C.FATIGUE_COMBAT,
            fatigueFullRestMinutes: C.FATIGUE_FULL_REST_MINUTES, restIdleMinutes: C.REST_IDLE_MINUTES,
            lootLockHours: C.LOOT_LOCK_HOURS, lootCacheMinutes: C.LOOT_CACHE_MINUTES, lootRangeMeters: C.LOOT_RANGE_METERS, newbieRange: C.NEWBIE_LOOT_RANGE_EXTRA, newbieMaxLevel: C.NEWBIE_MAX_LEVEL, fleeLockMinutes: C.FLEE_LOCK_MINUTES,
            combatWinEmptyFactor: C.COMBAT_WIN_EMPTY_FACTOR, lockpickEmptyFactor: C.LOCKPICK_EMPTY_FACTOR,
            viewMeters: C.PLAYER_VIEW_METERS, viewNightMeters: C.PLAYER_VIEW_NIGHT_METERS, viewBinocularsMeters: C.PLAYER_VIEW_BINOCULARS_METERS,
            moveXpMeters: C.MOVE_XP_METERS, moveMaxSpeedKmh: C.MOVE_MAX_SPEED_KMH, walkXpBonusPerItem: C.WALK_XP_BONUS_PER_ITEM,
            shoeWearMeters: C.SHOE_WEAR_METERS, repairGear: C.REPAIR_GEAR_FRACTION, repairFirearm: C.REPAIR_FIREARM_FRACTION, repairOther: C.REPAIR_OTHER_FRACTION,
            thermosBonus: C.THERMOS_DRINK_BONUS, repairMachineOil: C.MACHINE_OIL_REPAIR_FRACTION, jumpLootBlockSeconds: C.JUMP_LOOT_BLOCK_SECONDS,
            starterKit: C.STARTER_KIT, earlyKit: C.EARLY_SURVIVOR_KIT, earlyBackpack: C.EARLY_SURVIVOR_BACKPACK, earlyLimit: C.EARLY_SURVIVOR_LIMIT,
            base: SurvivalStats.BASE, train: SurvivalStats.TRAIN, hpPerLevel: SurvivalStats.HP_PER_LEVEL, overweightHardCap: SurvivalStats.OVERWEIGHT_HARD_CAP, overweightFactor: SurvivalStats.OVERWEIGHT_FACTOR,
            usernameMin: C.USERNAME_MIN, usernameMax: C.USERNAME_MAX
        },
        event: Admin.publicEvent(),
        premiumMode: Premium.mode()
    });
});
app.get('/wiki', (req, res) => res.sendFile(path.join(__dirname, 'public', 'wiki.html')));
app.get('/aszf', (req, res) => res.sendFile(path.join(__dirname, 'public', 'aszf.html')));

// A kliens ebből tudja, kell-e mutatni a meghívókód mezőt (magát a kódot soha nem küldjük ki)
// earlyLeft: hány "Korai túlélő" hely maradt (null, ha a korai túlélő időszak nincs bekapcsolva). 30 mp-ig gyorsítótárazva.
let earlyLeftCache = { at: 0, value: null };
async function earlyLeft() {
    if (!config.EARLY_SURVIVOR_OPEN) return null;
    if (Date.now() - earlyLeftCache.at < 30000) return earlyLeftCache.value;
    const taken = await PlayerModel.countDocuments({ earlySurvivor: true });
    earlyLeftCache = { at: Date.now(), value: Math.max(0, config.EARLY_SURVIVOR_LIMIT - taken) };
    return earlyLeftCache.value;
}
app.get('/api/registration', async (req, res) => {
    let left = null;
    try { left = await earlyLeft(); } catch (e) { /* nem baj, akkor nem mutatjuk */ }
    res.json({ codeRequired: !!config.REGISTRATION_CODE, earlyLeft: left, earlyLimit: config.EARLY_SURVIVOR_LIMIT });
});

// --- REGISZTRÁCIÓS VÉGPONT ---
app.post('/api/register', async (req, res) => {
    try {
        const { username, email, password, avatar, inviteCode, ageConfirmed, privacyAccepted, ref, qr, newsletter } = req.body || {};
        // Zárt teszt: meghívókód nélkül nem lehet regisztrálni (a találgatást a belépési korlát fogja meg)
        if (config.REGISTRATION_CODE) {
            const ip = req.ip || 'unknown';
            if (loginBlocked(ip)) {
                return res.status(429).json({ success: false, message: 'Túl sok sikertelen próbálkozás. Próbáld újra később!' });
            }
            if (!registrationCodeOk(inviteCode)) {
                recordLoginFail(ip);
                return res.status(403).json({ success: false, message: 'A Survival GO jelenleg zárt tesztben van, regisztrálni csak érvényes meghívókóddal lehet. Kövesd a Discordot, hamarosan mindenki előtt megnyílunk!' });
            }
        }
        if (typeof username !== 'string' || typeof email !== 'string' || typeof password !== 'string' || !username || !email || !password) {
            return res.status(400).json({ success: false, message: 'Minden mezőt ki kell tölteni!' });
        }
        // A játék 16 éven felülieknek szól (v0.1.11)
        if (ageConfirmed !== true) return res.status(400).json({ success: false, message: 'A regisztrációhoz igazolnod kell, hogy elmúltál 16 éves.' });
        if (privacyAccepted !== true) return res.status(400).json({ success: false, message: 'A regisztrációhoz el kell fogadnod az adatkezelési tájékoztatót.' });
        const invalid = validateRegistration(username, email, password);
        if (invalid) return res.status(400).json({ success: false, message: invalid });

        // "Peti" és "peti" ne lehessen két külön játékos (megszemélyesítés ellen)
        const usernameLower = username.toLocaleLowerCase('hu');
        const existingUser = await PlayerModel.findOne({ username }) || await PlayerModel.findOne({ usernameLower });
        if (existingUser) {
            return res.status(400).json({ success: false, message: 'Ez a felhasználónév már foglalt!' });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        // Korai túlélő: amíg be van kapcsolva, az első EARLY_SURVIVOR_LIMIT regisztráló kapja meg
        const early = config.EARLY_SURVIVOR_OPEN && (await PlayerModel.countDocuments({ earlySurvivor: true })) < config.EARLY_SURVIVOR_LIMIT;
        earlyLeftCache.at = 0; // a számláló frissüljön
        const newUser = new PlayerModel({
            username,
            usernameLower,
            email,
            password: hashedPassword,
            avatar: safeAvatar(avatar),
            earlySurvivor: early,
            privacyAcceptedAt: Date.now(),
            newsletter: newsletter === true ? { on: true, at: Date.now(), src: 'reg' } : null, // csak ha külön bejelölte (v0.1.113)
            nlAsked: Date.now(),
            playerData: newPlayerData(early)
        });

        await newUser.save();
        Admin.logEvent('register', username, { early, ref: ref ? String(ref).slice(0, 12) : undefined });
        if (ref && socialHooks) await socialHooks.onRegister(username, ref).catch(() => null); // "Hozd a barátod" (v0.1.21)
        if (qr && qrHooks) await qrHooks.onRegister(username, qr).catch(() => null); // QR-matricáról jött (v0.1.24)
        res.json({ success: true, message: early ? 'Sikeres regisztráció! 🎖️ Korai túlélő vagy: extra felszereléssel indulsz.' : 'Sikeres regisztráció!' });
    } catch (e) {
        console.error("Hiba regisztrációnál:", e);
        res.status(500).json({ success: false, message: 'Szerverhiba történt a regisztráció során.' });
    }
});

// --- MUNKAMENET (TOKEN) SEGÉDFÜGGVÉNYEK ---
function issueToken(username) {
    return authToken.sign({ username }, config.JWT_SECRET, config.TOKEN_TTL_SECONDS);
}

// A belépés és a munkamenet-visszaállítás ugyanazt a választ adja, hogy a kliens egy helyen kezelhesse.
function buildSessionPayload(user, token) {
    return {
        success: true,
        username: user.username,
        avatar: safeAvatar(user.avatar),
        earlySurvivor: !!user.earlySurvivor,
        staffRole: Admin.roleOf(user),
        isAdmin: !!Admin.roleOf(user),
        player: user.playerData,
        token
    };
}

// --- BEJELENTKEZÉSI VÉGPONT ---
app.post('/api/login', async (req, res) => {
    try {
        const ip = req.ip || 'unknown';
        if (loginBlocked(ip)) {
            return res.status(429).json({ success: false, message: `Túl sok sikertelen próbálkozás. Próbáld újra ${config.LOGIN_WINDOW_MINUTES} perc múlva!` });
        }
        const { username, password } = req.body || {};
        if (typeof username !== 'string' || typeof password !== 'string' || password.length > config.PASSWORD_MAX) {
            recordLoginFail(ip);
            return res.status(400).json({ success: false, message: 'Hibás felhasználónév vagy jelszó!' });
        }
        const user = await PlayerModel.findOne({ username });
        if (!user) {
            recordLoginFail(ip);
            return res.status(400).json({ success: false, message: 'Hibás felhasználónév vagy jelszó!' });
        }

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            recordLoginFail(ip);
            return res.status(400).json({ success: false, message: 'Hibás felhasználónév vagy jelszó!' });
        }
        loginFails.delete(ip);
        const ban = Admin.banInfo(user);
        if (ban) return res.status(403).json({ success: false, banned: true, message: ban.message });

        res.json(buildSessionPayload(user, issueToken(user.username)));
    } catch (e) {
        console.error("Hiba bejelentkezéskor:", e);
        res.status(500).json({ success: false, message: 'Szerverhiba történt a bejelentkezés során.' });
    }
});

// --- MUNKAMENET VISSZAÁLLÍTÁSA TOKENNEL (automatikus belépés oldalfrissítés után) ---
app.get('/api/session', async (req, res) => {
    try {
        const header = req.headers.authorization || '';
        const token = header.startsWith('Bearer ') ? header.slice(7) : '';

        let payload;
        try {
            payload = authToken.verify(token, config.JWT_SECRET);
        } catch (e) {
            return res.status(401).json({ success: false, code: e.code || 'TOKEN_INVALID', message: 'Érvénytelen vagy lejárt munkamenet.' });
        }
        if (typeof payload.username !== 'string') {
            return res.status(401).json({ success: false, code: 'TOKEN_INVALID', message: 'Érvénytelen vagy lejárt munkamenet.' });
        }

        const user = await PlayerModel.findOne({ username: payload.username });
        if (!user || (typeof pwHooks !== 'undefined' && !pwHooks.tokenStillValid(user, payload))) { // v0.1.143: jelszócsere után a régi munkamenet lejár
            return res.status(401).json({ success: false, code: 'TOKEN_INVALID', message: 'Érvénytelen vagy lejárt munkamenet.' });
        }
        const ban = Admin.banInfo(user);
        if (ban) return res.status(401).json({ success: false, code: 'BANNED', banned: true, message: ban.message });

        res.json(buildSessionPayload(user, token));
    } catch (e) {
        console.error("Hiba a munkamenet visszaállításakor:", e);
        res.status(500).json({ success: false, message: 'Szerverhiba történt a munkamenet visszaállítása során.' });
    }
});

// Az online játékosok (felhasználónév -> { socketId, username, avatar, lat, lng }).
// A kapcsolat létrejöttekor kerülnek be, a pozíció (lat/lng) az első update_position után töltődik ki.
const activePlayers = {};

// Csak a térképen megjeleníthető adatokat adjuk ki másoknak: socket azonosítót és
// még pozíció nélküli játékost nem.
// Csak a fehérlistás avatar fogadható el (a többi játékosnál HTML-be kerül, így nem lehet benne kód)
function safeAvatar(avatar) {
    return config.AVATARS.includes(avatar) ? avatar : config.AVATARS[0];
}

// A néző látótávolsága: nappal 150 m; éjszaka (a néző helyén) működő fényforrás nélkül 30 m
function viewRadius(viewer) {
    if (viewer.lat === null) return 0;
    const night = SurvivalSun.isNight(viewer.lat, viewer.lng, new Date(Date.now()));
    if (night && !viewer.hasLight) return Math.max(10, config.PLAYER_VIEW_NIGHT_METERS + (viewer.foodNight || 0)); // + étel- és szerhatás (v0.1.92–93)
    return viewer.hasBinoculars ? config.PLAYER_VIEW_BINOCULARS_METERS : config.PLAYER_VIEW_METERS;
}

// A néző közelében lévő többi játékos (név, avatar, szint, hely) – a pontos helyet csak a közelieknek adjuk ki
function nearbyPlayers(viewerName) {
    const viewer = activePlayers[viewerName];
    const result = {};
    if (!viewer || viewer.lat === null) return result;
    const radius = viewRadius(viewer);
    for (const name in activePlayers) {
        if (name === viewerName) continue;
        const p = activePlayers[name];
        if (p.lat === null) continue;
        const dist = SurvivalBuildings.haversine(viewer.lat, viewer.lng, p.lat, p.lng);
        const mate = viewer.teamId && viewer.teamId === p.teamId;
        const party = !!(partyHooks && partyHooks.sameParty(viewerName, name)); // v0.1.177
        const traced = !!(naviHooks && naviHooks.canSee(viewerName, name)); // v0.1.179: a nyomkövető kódját beírta, és GPS-e van
        if (dist > radius && !(mate && viewer.hasWalkie && p.hasWalkie && dist <= config.WALKIE_METERS) && !(party && viewer.hasTracker && p.hasTracker) && !traced) continue;
        if (!mate && !party && !traced && p.camo && dist > p.camo) continue; // álcaruha: csak közelről látszik (v0.1.34)
        result[name] = { username: p.username, avatar: p.avatar, level: p.level || 1, early: !!p.earlySurvivor, role: p.role || '', cosmetic: p.cosmetic || null, lat: p.lat, lng: p.lng,
            bandit: (p.banditUntil || 0) > Date.now() }; // PvP: a kezdeményező egy ideig bandita (v0.1.26)
        if (party) Object.assign(result[name], { party: true, hp: Math.round(p.hp || 0), maxHp: Math.round(p.maxHp || 100), fight: !!p.inCombat });
        if (traced && !party) result[name].traced = true; // v0.1.179
    }
    return result;
}

function sendNearby(name) {
    const entry = activePlayers[name];
    if (entry) io.to(entry.socketId).emit('players_update', nearbyPlayers(name));
}

// Akiket érint egy mozgás / kilépés: mindenki, aki a régi vagy az új hely közelében van
function notifyAround(points, exceptName) {
    const maxRadius = Math.max(config.PLAYER_VIEW_METERS, config.PLAYER_VIEW_BINOCULARS_METERS);
    const mover = exceptName && activePlayers[exceptName];
    for (const name in activePlayers) {
        if (name === exceptName) continue;
        const p = activePlayers[name];
        if (p.lat === null) continue;
        if (mover && mover.hasWalkie && p.hasWalkie && mover.teamId && mover.teamId === p.teamId) { sendNearby(name); continue; } // adó-vevős csapattárs
        if (mover && partyHooks && partyHooks.sameParty(exceptName, name)) { sendNearby(name); continue; } // v0.1.177: partytárs (a kilépésről is tudjon)
        if (points.some(pt => pt && SurvivalBuildings.haversine(pt.lat, pt.lng, p.lat, p.lng) <= maxRadius)) sendNearby(name);
    }
}

// ===================== JÁTÉKOS-ÁLLAPOT (A SZERVER AZ EGYETLEN IGAZSÁGFORRÁS) =====================
const { num } = SurvivalStats;
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const REST_PER_MS = 100 / (config.FATIGUE_FULL_REST_MINUTES * 60 * 1000); // fáradtság-csökkenés ezredmásodpercenként

// A mentett adatok egységes formára hozása (hiányzó vagy régi mezők kitöltése)
function normalizeCollections(c) { // v0.1.75
    if (!c || typeof c !== 'object') return null;
    const out = { got: {} };
    Object.keys(SurvivalCollect.COLLECTIONS).forEach(k => {
        const valid = new Set(SurvivalCollect.COLLECTIONS[k].list.map(e => e.key));
        out[k] = Array.isArray(c[k]) ? [...new Set(c[k].filter(x => valid.has(x)))] : [];
        out.got[k] = Array.isArray(c.got && c.got[k]) ? c.got[k].filter(n => Number.isFinite(n)) : [];
    });
    return out;
}
function normalizePlayer(raw) {
    const p = raw || {};
    migrateWear(p); // régi (gyorsabb) kopási táblázat szerinti tartósságok arányos átszámítása
    const eq = p.equipment || {};
    const equipment = {};
    SurvivalStats.EQUIPMENT_SLOTS.forEach(slot => {
        equipment[slot] = typeof eq[slot] === 'string' && eq[slot] ? eq[slot] : null;
    });
    const inventory = normalizeItemList(p.inventory);
    const out = normalizePlayerFields(p, equipment, inventory);
    out.belt = normalizeBelt(p.belt, out.inventory);
    migrateMods(out);
    return out;
}
// v0.1.155: a régi, helyhez kötött kiegészítők átkerülnek a fegyver kulcsába (onnantól a fegyverrel együtt utaznak)
function migrateMods(out) {
    if (!out || !out.mods || typeof out.mods !== 'object') return;
    ['weapon', 'secondary'].forEach(slot => {
        const map = SurvivalGunsmith.legacyMap(out, slot); if (!Object.keys(map).length) return;
        const key = out.equipment && out.equipment[slot], w = key && itemDatabase[key];
        if (w && w.type === 'weapon' && w.reqAmmo) {
            const P = ItemKeys.parse(key), atts = { ...P.atts };
            Object.entries(map).forEach(([m, k]) => { if (!atts[m]) atts[m] = { k, d: ItemKeys.ATT_MAX_DUR }; else out.inventory.push(newSlot(k)); });
            const nk = ItemKeys.build(P.pre, atts);
            if (itemDatabase[nk]) out.equipment[slot] = nk; else Object.values(map).forEach(k => out.inventory.push(newSlot(k)));
        } else Object.values(map).forEach(k => out.inventory.push(newSlot(k)));
        delete out.mods[slot];
    });
}
// KIEGÉSZÍTŐK (v0.1.105): legfeljebb 6, mindegyikből egy. A régi játékosoknál (még nincs öv) a nálad lévő hasznos
// tárgyak maguktól átkerülnek ide, hogy senki ne veszítsen el egy hatást sem.
function normalizeBelt(raw, inventory) {
    const S = SurvivalStats, out = [];
    if (Array.isArray(raw)) {
        raw.forEach(s => { if (s && typeof s.key === 'string' && S.isBeltItem(s.key, itemDatabase[s.key]) && !out.some(x => x.key === s.key) && out.length < S.BELT_SIZE) out.push(newSlot(s.key, s.dur)); });
        return out;
    }
    // első alkalom: átrakás a hátizsákból (a pénztárcából csak a legjobb)
    const wallets = inventory.filter(s => itemDatabase[s.key] && itemDatabase[s.key].wallet).sort((a, b) => (itemDatabase[b.key].wallet.slots || 0) - (itemDatabase[a.key].wallet.slots || 0));
    const order = (wallets.length ? [wallets[0].key] : []).concat(S.BELT_KEYS);
    order.forEach(key => {
        if (out.length >= S.BELT_SIZE || out.some(x => x.key === key)) return;
        const i = inventory.findIndex(s => s.key === key && s.count > 0);
        if (i < 0) return;
        const s = inventory[i];
        out.push(newSlot(key, s.dur));
        if (s.count > 1) s.count -= 1; else inventory.splice(i, 1);
    });
    return out;
}
function beltSlot(p, key) { return SurvivalStats.beltList(p).find(s => s.key === key) || null; }

// Egy tárgylista (leltár vagy menedék-raktár) egységes formára hozása
function normalizeItemList(list) {
    const inventory = [];
    (Array.isArray(list) ? list : [])
        .filter(s => s && typeof s.key === 'string' && Math.floor(num(s.count, 0)) > 0)
        .forEach(s => {
            const count = Math.floor(num(s.count, 0));
            const item = itemDatabase[s.key];
            if (item && !item.stackable) {
                // nem stackelhető: darabonként; a kopó tárgyak (szerszámok) megtartják a tartósságukat
                for (let i = 0; i < count; i++) { const ns = newSlot(s.key, s.dur); if (s.lk) ns.lk = 1; /* v0.1.256: darabonkénti lakat */ if (num(s.rep, 0) > 0) ns.rep = Math.min(REPAIR_WEAR.MAX, Math.round(num(s.rep, 0) * 1000) / 1000); if (item.kg && num(s.kg, 0) > 0) ns.kg = Math.round(num(s.kg, 0) * 100) / 100; if (item.shelfH && Number(s.exp) > 0) ns.exp = Number(s.exp); inventory.push(ns); }
            } else {
                const exp = item && item.shelfH && Number(s.exp) > 0 ? Number(s.exp) : 0; // romlandó étel lejárata (v0.1.52)
                const existing = inventory.find(x => x.key === s.key && sameBatch(x, exp));
                if (existing) { mergeExp(existing, existing.count, count, exp); existing.count += count; }
                else inventory.push(exp ? { key: s.key, count, exp } : { key: s.key, count });
                // stackelhető, de fogyó fény (gyertya, jelzőfény): a legfelső darab égési ideje megmarad
                const max = item && Number(item.durability);
                const d = Number(s.dur);
                if (max && s.dur !== undefined && s.dur !== null && Number.isFinite(d)) {
                    const slot = existing || inventory[inventory.length - 1];
                    slot.dur = Math.min(slot.dur === undefined ? max : slot.dur, Math.min(Math.max(d, 0), max));
                }
            }
        });
    return inventory;
}

// v0.2: a tűzhely állapota: { fireUntil, q: [{ k: recept, res: tárgy, n, start, ready }] }
function normalizeCook(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const q = (Array.isArray(raw.q) ? raw.q : []).filter(e => e && typeof e.res === 'string' && itemDatabase[e.res]).slice(0, SurvivalCooking.QUEUE_MAX)
        .map(e => ({ k: String(e.k || ''), res: e.res, n: Math.max(1, Math.min(20, Math.floor(num(e.n, 1)))), start: num(e.start, Date.now()), ready: num(e.ready, Date.now()) }));
    const fireUntil = Math.max(0, num(raw.fireUntil, 0));
    return q.length || fireUntil > Date.now() ? { fireUntil, q } : null;
}
// v0.1.256: TÁRGY RÖGZÍTÉSE – a nem halmozható (külön darabos) tárgyaknál a lakat az adott darabon van (slot.lk),
// a halmozhatóknál (lőszer, konzerv) továbbra is a fajtán (invLocks), mert azok úgyis egy halomba olvadnak.
function slotLocked(p, slot) {
    if (!slot) return false;
    const it = itemDatabase[slot.key];
    return it && !it.stackable ? !!slot.lk : (p.invLocks || []).includes(slot.key);
}
function migrateLocks(list, inventory) {
    const keys = Array.isArray(list) ? [...new Set(list.filter(k => typeof k === 'string' && k.length < 80))] : [];
    return keys.filter(k => {
        const it = itemDatabase[k];
        if (it && !it.stackable) { (inventory || []).forEach(s => { if (s && s.key === k) s.lk = 1; }); return false; }
        return true;
    }).slice(0, 80);
}
function normalizePlayerFields(p, equipment, inventory) {
    return {
        hp: num(p.hp, 100),
        maxHp: num(p.maxHp, 100),
        money: num(p.money, 100),
        level: Math.max(1, Math.floor(num(p.level, 1))),
        xp: num(p.xp, 0),
        fatigue: clamp(num(p.fatigue, 0), 0, 100),
        hunger: clamp(num(p.hunger, 100), 0, 100),
        thirst: clamp(num(p.thirst, 100), 0, 100),
        inventory,
        equipment,
        equipmentDur: normalizeEquipmentDur(equipment, p.equipmentDur),
        equipmentRep: (() => { const o = {}; Object.entries(p.equipmentRep || {}).forEach(([k, v]) => { if (equipment && equipment[k] && num(v, 0) > 0) o[k] = Math.min(REPAIR_WEAR.MAX, Math.round(num(v, 0) * 1000) / 1000); }); return o; })(), // v0.1.170
        walkMeters: Math.max(0, num(p.walkMeters, 0)),
        wearVersion: WEAR_VERSION,
        lastSeen: (p.lastSeen === null || p.lastSeen === undefined) ? null : num(p.lastSeen, null),
        homeBed: Math.max(0, Math.min(4, Math.floor(num(p.homeBed, 0)))),
        safehouse: p.safehouse && typeof p.safehouse.lat === 'number' && typeof p.safehouse.lng === 'number' ? { lat: p.safehouse.lat, lng: p.safehouse.lng, t: num(p.safehouse.t, 0) } : null, // v0.1.169
        residentOf: typeof p.residentOf === 'string' && p.residentOf ? p.residentOf.slice(0, 40) : null,
        courier: (Array.isArray(p.courier) ? p.courier : []).filter(c => c && itemDatabase[c.key] && num(c.count, 0) >= 1).slice(0, 20),
        dead: !!p.dead,
        combat: p.combat && typeof p.combat === 'object' && p.combat.enemy ? p.combat : null,
        dangerUntil: activeDangerLocks(p.dangerUntil),
        stats: normalizeStats(p.stats),
        quickbar: normalizeQuickbar(p.quickbar),
        tutorial: normalizeTutorial(p.tutorial),
        lightOff: !!p.lightOff, // v0.1.164
        lottoWk: typeof p.lottoWk === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.lottoWk) ? p.lottoWk : null, // v0.1.174
        lootHist: normalizeLootHist(p.lootHist), // v0.1.166
        shelterQuest: normalizeShelterQuest(p.shelterQuest),
        rescue: normalizeRescue(p.rescue),
        avatarChanges: Math.max(0, Math.floor(num(p.avatarChanges, 0))),
        foodBuff: SurvivalStats.foodBuffs(p).length ? SurvivalStats.foodBuffs(p) : null,
        herbBuff: SurvivalStats.herbBuff(p) ? p.herbBuff : null,
        addiction: SurvivalStats.addictionPts(p) > 0.5 ? { pts: Math.round(SurvivalStats.addictionPts(p) * 10) / 10, at: Date.now() } : null,
        books: normalizeBooks(p.books),
        feedbackAt: Math.max(0, num(p.feedbackAt, 0)),
        feedbackR: Math.max(0, Math.min(5, Math.round(num(p.feedbackR, 0)))), // v0.1.214
        comebackAt: Math.max(0, num(p.comebackAt, 0)),
        drugDay: p.drugDay && typeof p.drugDay === 'object' && typeof p.drugDay.day === 'string' ? { day: p.drugDay.day, n: clamp(Math.floor(num(p.drugDay.n, 0)), 0, 20) } : null,
        herbQuest: normalizeChainState(p.herbQuest),
        radioQuest: normalizeChainState(p.radioQuest), // v0.2
        sideQuest: p.sideQuest && SurvivalStories.STORIES[p.sideQuest.id] ? Object.assign(normalizeChainState(p.sideQuest) || {}, { id: p.sideQuest.id }) : null, // v0.2
        guard: SurvivalGuard.normalize(p.guard), // v0.1.228
        npc: npcHooks ? npcHooks.normalize(p.npc) : (p.npc && typeof p.npc === 'object' ? p.npc : null),
        daily: normalizeDaily(p.daily),
        quests: normalizeQuests(p.quests),
        season: normalizeSeason(p.season),
        pass: p.pass && typeof p.pass === 'object' ? SurvivalPass.fresh(p.pass, String(p.pass.m || '')) : null,
        skills: SurvivalSkills.fit(SurvivalSkills.normalize(p.skills), Math.max(1, Math.floor(num(p.level, 1)))),
        advent: normalizeAdvent(p.advent),
        winter: normalizeWinter(p.winter),
        gifts: (p.gifts && typeof p.gifts === 'object' && typeof p.gifts.day === 'string') ? { day: p.gifts.day, opened: clamp(Math.floor(num(p.gifts.opened, 0)), 0, 1000) } : { day: null, opened: 0 },
        premiumSlots: Math.max(0, Math.min(6, Math.floor(num(p.premiumSlots, 0)))), // prémium: végleges +hely (v0.1.16)
        shelter: normalizeShelter(p.shelter),
        // v0.1.34: fegyverkiegészítők, tervrajzok, bővített tár számláló
        mods: normalizeMods(p.mods),
        blueprints: Array.isArray(p.blueprints) ? [...new Set(p.blueprints.filter(x => typeof x === 'string'))].slice(0, 200) : [],
        magShots: (p.magShots && typeof p.magShots === 'object') ? p.magShots : {},
        fishing: (p.fishing && typeof p.fishing === 'object' && Number.isFinite(Number(p.fishing.until))) ? p.fishing : null,
        newyear: Math.floor(num(p.newyear, 0)),
        strength: normalizeStrength(p.strength),
        bank: Math.max(0, Math.floor(num(p.bank, 0))),
        bankOpened: !!p.bankOpened || num(p.bank, 0) > 0 || !!(p.safe && p.safe.slots > 0), // v0.1.144: akinek már volt pénze a bankban vagy széfje, annak megvan
        ownHouse: typeof p.ownHouse === 'string' ? p.ownHouse : null,
        relic: typeof p.relic === 'string' && SurvivalRelics.RELICS[p.relic] ? p.relic : null,
        keepsakeName: typeof p.keepsakeName === 'string' ? p.keepsakeName.slice(0, 24) : null,
        reinforce: normReinforce(p.reinforce),
        invLocks: migrateLocks(p.invLocks, inventory), // v0.1.256: a nem halmozható tárgyaknál a lakat darabonként (a tárgyhelyen), a régi fajta-lakat átkerül a darabokra
        trapWear: p.trapWear && typeof p.trapWear === 'object' ? Object.fromEntries(['fish_trap', 'rabbit_snare'].filter(k => Array.isArray(p.trapWear[k])).map(k => [k, p.trapWear[k].map(n => Math.max(1, Math.min(5, Math.floor(Number(n) || 0)))).filter(Boolean).slice(0, 20)])) : null,
        collector: p.collector && typeof p.collector === 'object' && typeof p.collector.week === 'string' ? { week: p.collector.week, done: (Array.isArray(p.collector.done) ? p.collector.done : []).slice(0, 3).map(Boolean), bonus: !!p.collector.bonus } : null,
        aidClaimed: Math.max(0, Math.floor(num(p.aidClaimed, 0))),
        walletGift: num(p.walletGift, 0),
        ammoSwap: num(p.ammoSwap, 0),
        collections: normalizeCollections(p.collections),
        walletMoney: Math.max(0, Math.floor(num(p.walletMoney, 0))),
        walletAuto: p.walletAuto !== false,
        gymPass: num(p.gymPass, 0), pubUntil: num(p.pubUntil, 0), motelAt: num(p.motelAt, 0), insuredUntil: num(p.insuredUntil, 0),
        // v0.2: tábortűz, edzés utáni bemelegedés, banki kamat
        campfire: p.campfire && typeof p.campfire === 'object' && num(p.campfire.until, 0) > Date.now() && Number.isFinite(Number(p.campfire.lat)) ? { lat: Number(p.campfire.lat), lng: Number(p.campfire.lng), until: num(p.campfire.until, 0) } : null,
        gymBuff: p.gymBuff && typeof p.gymBuff === 'object' && num(p.gymBuff.until, 0) > Date.now() ? { until: num(p.gymBuff.until, 0), dmg: clamp(num(p.gymBuff.dmg, 0), 0, 0.2), fatigue: clamp(num(p.gymBuff.fatigue, 0), 0, 0.2) } : null,
        bankInt: Math.max(0, num(p.bankInt, 0)),
        refine: p.refine && typeof p.refine === 'object' ? p.refine : null,
        gunmods: SurvivalGunsmith.normalize(p.gunmods),
        intel: p.intel && typeof p.intel === 'object' && num(p.intel.until, 0) > Date.now() ? p.intel : null,
        insuredKeep: p.insuredKeep && typeof p.insuredKeep === 'object' && itemDatabase[p.insuredKeep.key] ? p.insuredKeep : null,
        blessing: num(p.blessing, 0) > 0 ? 1 : 0,
        deathInfo: p.deathInfo && typeof p.deathInfo === 'object' ? p.deathInfo : null,
        safe: { slots: clamp(Math.floor(num(p.safe && p.safe.slots, 0)), 0, 20), items: normalizeItemList(p.safe && p.safe.items) },
        atmDay: p.atmDay && typeof p.atmDay === 'object' ? { d: String(p.atmDay.d || ''), n: Math.max(0, Math.floor(num(p.atmDay.n, 0))) } : null, // v0.1.161
        traderDay: p.traderDay && typeof p.traderDay === 'object' ? { day: String(p.traderDay.day || ''), sold: Math.max(0, num(p.traderDay.sold, 0)), by: p.traderDay.by && typeof p.traderDay.by === 'object' ? p.traderDay.by : {}, bought: p.traderDay.bought && typeof p.traderDay.bought === 'object' ? p.traderDay.bought : {} } : null,
        lifeStartedAt: (p.lifeStartedAt === null || p.lifeStartedAt === undefined) ? null : num(p.lifeStartedAt, null)
    };
}

function normalizeMods(m) {
    return SurvivalGunsmith.normalizeMods(m); // v0.1.100: helyenként több kiegészítő (irányzék, csőtorkolat, alsó sín, oldalsín, tár)
}
// a fegyverhely összes kiegészítője vissza a hátizsákba (fegyvercsere, levétel)
function modsBack(p, slot) { // v0.1.155: csak a régi, helyhez kötött kiegészítők; a fegyver kulcsában lévők vele maradnak
    Object.values(SurvivalGunsmith.legacyMap(p, slot)).forEach(k => pushItem(p, k, 1));
    if (p.mods) delete p.mods[slot];
}

// --- KOPÁSI TÁBLÁZAT VERZIÓJA ---
// A v0.1.8 első kiadása gyorsabb kopással ment ki; a v0.1.8.1 lassabb táblázata után a már megkopott tárgyak
// tartósságát arányosan átszámoljuk (pl. 9/18 -> 13/25), így senki nem jár rosszul.
// v0.1.37: minden felszerelés másfélszer tartósabb lett (3. verzió); a megkopott darabok aránya megmarad
// (pl. egy félig kopott pulóver 30/60 helyett 45/90 lesz), így a meglévő cuccok is tovább bírják.
const WEAR_VERSION = 4; // v0.1.188: 4 = az elhasználódás mennyiség szerint számol (a régi javításszámok felezve)
const WEAR_TABLE_V1 = { melee: [30, 45, 65, 85, 100], ranged: [60, 90, 120, 150, 180], gear: [18, 28, 42, 60, 80] };
const WEAR_TABLE_V2 = { melee: [40, 60, 90, 120, 150], ranged: [80, 120, 160, 200, 250], gear: [25, 40, 60, 90, 120] };
function oldWearMax(item, version) {
    if (!item.wearAuto) return item.durability; // egyedi tartósság: nem változott
    const kind = item.type === 'weapon' ? (item.slot === 'melee' ? 'melee' : 'ranged') : 'gear';
    const tier = Math.min(5, Math.max(1, Math.round(Number(item.tier) || 2)));
    return (version >= 2 ? WEAR_TABLE_V2 : WEAR_TABLE_V1)[kind][tier - 1];
}
function migrateWear(raw) {
    if (!raw || num(raw.wearVersion, 0) >= WEAR_VERSION) return;
    const version = num(raw.wearVersion, 0);
    // v0.1.188: a régi 'rep' a javítások SZÁMA volt; az új a visszajavított mennyiség. Mivel a régi javítások többnyire részlegesek voltak,
    // egyszeri jóváírásként a felét vesszük (így az eddig sokat, de keveset javítók tárgyai is újra javíthatók lesznek)
    if (version < 4) {
        const half = (s) => { if (s && Number(s.rep) > 0) s.rep = Math.round(Number(s.rep) / 2 * 1000) / 1000; };
        if (Array.isArray(raw.inventory)) raw.inventory.forEach(half);
        if (Array.isArray(raw.belt)) raw.belt.forEach(half);
        if (raw.shelter && Array.isArray(raw.shelter.stash)) raw.shelter.stash.forEach(half);
        if (raw.shelter && raw.shelter.bins) Object.values(raw.shelter.bins).forEach(l => { if (Array.isArray(l)) l.forEach(half); });
        if (raw.equipmentRep) Object.keys(raw.equipmentRep).forEach(k => { const v = Number(raw.equipmentRep[k]); if (v > 0) raw.equipmentRep[k] = Math.round(v / 2 * 1000) / 1000; });
    }
    if (version >= 3) return; // a tartósság-táblázat a 3-as óta nem változott
    const scale = (key, d) => {
        const item = itemDatabase[key];
        if (!item || !item.wear || d === undefined || d === null || !Number.isFinite(Number(d))) return d;
        const oldMax = oldWearMax(item, version);
        return Math.min(item.durability, Math.round(Number(d) / oldMax * item.durability));
    };
    if (Array.isArray(raw.inventory)) raw.inventory.forEach(s => { if (s && s.dur !== undefined) s.dur = scale(s.key, s.dur); });
    if (raw.shelter && Array.isArray(raw.shelter.stash)) raw.shelter.stash.forEach(s => { if (s && s.dur !== undefined) s.dur = scale(s.key, s.dur); });
    if (raw.shelter && raw.shelter.bins) Object.values(raw.shelter.bins).forEach(l => { if (Array.isArray(l)) l.forEach(s => { if (s && s.dur !== undefined) s.dur = scale(s.key, s.dur); }); });
    if (raw.equipmentDur && raw.equipment) {
        Object.keys(raw.equipmentDur).forEach(slot => { raw.equipmentDur[slot] = scale(raw.equipment[slot], raw.equipmentDur[slot]); });
    }
}

// A felvett kopó tárgyak tartóssága: hiányzó érték (régi mentés, új tárgy) = teljes; csak a felvett helyek maradnak
function normalizeEquipmentDur(equipment, raw) {
    const result = {};
    SurvivalStats.EQUIPMENT_SLOTS.forEach(slot => {
        const item = equipment[slot] && itemDatabase[equipment[slot]];
        if (!item || !item.durability) return;
        const d = raw && typeof raw === 'object' ? raw[slot] : undefined;
        result[slot] = (d === undefined || d === null || !Number.isFinite(Number(d)))
            ? item.durability
            : clamp(Number(d), 0, item.durability);
    });
    return result;
}

// A még érvényes személyes zárak (a lejártak kimaradnak)
function activeDangerLocks(raw) {
    const now = Date.now();
    const result = {};
    if (raw && typeof raw === 'object') {
        Object.keys(raw).forEach(id => { if (num(raw[id], 0) > now) result[id] = num(raw[id], 0); });
    }
    return result;
}

// Halott karakter semmilyen akciót nem végezhet (csak újrakezdhet)
const DEAD_MESSAGE = 'Meghaltál. Indíts új túlélőt!';
function aliveOnly(fn) {
    return (p) => (p.dead ? { save: false, error: DEAD_MESSAGE } : fn(p));
}

// Harc közben a tárgyakkal, a felszereléssel és a lootolással nem lehet mást csinálni (csak a harcablakból)
function freeOnly(fn) {
    return aliveOnly((p) => (p.combat ? { save: false, error: 'Harc közben ezt nem teheted!' } : fn(p)));
}

function playerStats(p) {
    return SurvivalStats.computeStats(p, itemDatabase);
}

// Mentés előtt: a max HP mindig a szintből és a felszerelésből jön, a HP nem lépheti túl.
// (Felszereléskor a HP NEM nő automatikusan, különben fel-le vevéssel lehetne gyógyulni.)
function finalizePlayer(p) {
    // Gyorssáv: ami elfogyott, lekerül róla (v0.1.10.2)
    if (Array.isArray(p.quickbar)) p.quickbar = p.quickbar.map(k => (k && countItem(p, k) > 0 ? k : null));
    const stats = playerStats(p);
    p.maxHp = stats.maxHp;
    p.hp = clamp(p.hp, 0, p.maxHp);
    p.fatigue = clamp(p.fatigue, 0, 100);
    p.hunger = clamp(p.hunger, 0, 100);
    p.thirst = clamp(p.thirst, 0, 100);
    if (p.walletAuto !== false && SurvivalStats.walletOf(p, itemDatabase)) p.walletMoney = Math.floor(num(p.money, 0)); // v0.1.177: automatikusan a tárcába
    p.walletMoney = SurvivalStats.walletMoney(p, itemDatabase); // a tárcában nem lehet több, mint amennyi pénzed van (v0.1.53)
    if (p.hp <= 0) { // bármi viszi 0-ra a HP-t (éhezés, harc), a karakter meghal
        if (!p.dead && p.stats) {
            p.stats.deaths += 1;
            if (p.lifeStartedAt) p.stats.longestLifeMs = Math.max(p.stats.longestLifeMs, Date.now() - p.lifeStartedAt);
        }
        if (!p.dead && servicesHooks) servicesHooks.insuranceOnDeath(p); // biztosítás: a legértékesebb felvett tárgy megmarad (v0.1.60)
        if (!p.dead) { // v0.1.129: ki ölt meg – ő őrzi majd a hullazsákot (éhhalálnál nincs őr)
            const c = p.combat, en = c && c.enemy;
            p.deathInfo = { at: Date.now(), pos: (c && c.deathPos) || null,
                enemy: en && en.key && Combat.ENEMIES[en.key] ? { key: en.key, name: en.name, avatar: en.avatar, lvl: en.lvl, hp: Math.max(1, Math.round(num(en.hp, 1))), maxHp: Math.max(1, Math.round(num(en.maxHp, 1))), dmg: Math.round(num(c.baseDmg, en.dmg)) } : null };
        }
        p.dead = true; p.combat = null;
    }
    return stats;
}

// A kliensnek küldött állapot (a belső mezők nélkül)
function publicPlayerData(p) {
    const { lastSeen, ...rest } = p;
    return rest;
}

// --- JÁTÉKOSONKÉNTI SOR ---
// Egy játékos összes művelete (tick, tárgyhasználat, loot, mozgás...) szigorúan egymás után fut,
// így nem írhatják felül egymás eredményét, és a gyors dupla kattintás sem duplikál tárgyat.
// fn(p) a friss adatokon dolgozik; ha { save: false }-t ad vissza, semmi nem mentődik.
// Visszatérés: { p, result } (vagy null, ha nincs ilyen játékos).
// v0.1.129: egy elfelejtett hibakezelés ne állítsa le az egész szervert (502 mindenkinek) – naplózzuk és megy tovább
process.on('unhandledRejection', (err) => { console.error('Kezeletlen hiba (unhandledRejection):', err && err.stack || err); try { if (adminHooks && adminHooks.logError) adminHooks.logError('unhandled', String(err && err.message || err)); } catch (e) { /* */ } });
const playerQueues = new Map();
// v0.1.229: GPS-CSALÁSFIGYELŐ – játékosonként gyűjtjük a nyers GPS-jelek jellemzőit, és 15 percenként (vagy kilépéskor)
// egy 'gps_stat' eseményként naplózzuk. A valódi telefon jele állva is remeg pár métert, a pontossága ingadozik, és küld
// tengerszint feletti magasságot; a helyutánzó alkalmazások jellemzően fix pontosságot, mozdulatlan (azonos) koordinátát és üres magasságot adnak.
const gpsStats = new Map();
const gpsFakeAlerted = new Map(); // v0.1.231: játékos -> utolsó riasztás ideje
// v0.1.232: BETÖRÉS-VÉDELEM – betörni csak valódinak látszó GPS-szel, ténylegesen odasétálva, legalább 7 napos fiókkal lehet
const gpsStreak = new Map();  // játékos -> folyamatos valódi GPS-jelsorozat { start, last, n } (3 perc kiesés = újrakezdődik)
const gpsFakeAt = new Map();  // játékos -> utolsó helyutánzó-minta ideje
const gpsJumpAt = new Map();  // játékos -> utolsó GPS-ugrás ideje
const lootBlockUntil = new Map(); // v0.1.250: GPS-ugrás utáni kutatási tiltás – az oldal újratöltése sem oldja fel
const acctBorn = new Map();   // játékos -> fiók létrehozásának ideje (gyorsítótár)
const raidBlockAlerted = new Map();
if (process.env.SG_TEST) global.__raidTrust = { gpsStreak, gpsFakeAt, gpsJumpAt, acctBorn, check: (...a) => raidTrust(...a) };
const fakeLike = (g) => g && g.n >= 10 && g.a1 / g.n >= 0.9 && g.st >= 5 && g.sm / g.st >= 0.9;
async function raidTrust(username, owner) {
    const now = Date.now();
    let born = acctBorn.get(username);
    if (born === undefined) {
        const u = await PlayerModel.findOne({ username }, { _id: 1 }).lean().catch(() => null);
        born = u && u._id && u._id.getTimestamp ? u._id.getTimestamp().getTime() : 0; acctBorn.set(username, born);
    }
    let why = null, msg = null;
    if (born && now - born < 7 * 86400000) { why = 'új fiók'; msg = 'Betörni csak legalább 7 napos fiókkal lehet.'; }
    else if (now - (gpsFakeAt.get(username) || 0) < 30 * 60000 || fakeLike(gpsStats.get(username))) why = 'helyutánzó minta';
    else if (now - (gpsJumpAt.get(username) || 0) < 30 * 60000) why = 'GPS-ugrás az utolsó 30 percben';
    else { // v0.1.255: álldogálva a telefon ritkán küld GPS-jelet – 3 percig elfogadjuk az utolsót, és megmondjuk, mi hiányzik
        const k = gpsStreak.get(username);
        if (!k || now - k.last > 3 * 60000) { why = 'nem sétált oda'; msg = 'Nem jött friss GPS-jel. Betöréshez sétálj oda a menedékhez úgy, hogy közben nyitva van a játék.'; }
        else if (now - k.start < 5 * 60000 || k.n < 20) { why = 'nem sétált oda'; const left = Math.max(1, Math.ceil((5 * 60000 - (now - k.start)) / 60000)); msg = `Betöréshez legalább 5 perce nyitott játékkal kell járnod (még kb. ${left} perc). Ha közben újratöltötted az oldalt vagy lezártad a telefont, ez újraindul.`; }
    }
    if (!why) return null;
    if (why !== 'nem sétált oda' && why !== 'új fiók') {
        Admin.logEvent('raid_block', username, { why, owner });
        if (now - (raidBlockAlerted.get(username) || 0) > 30 * 60000) {
            raidBlockAlerted.set(username, now);
            const body = `${username} betörni próbált (${owner}), de nem engedtem: ${why}.`;
            (Admin.staffWith ? Admin.staffWith('edit_player') : []).forEach(n => {
                if (pushHooks) pushHooks.notifyUser(n, { title: '⚠️ Gyanús betörés', body, url: '/', tag: 'raidblock-' + username }).catch(() => { });
                if (activePlayers[n] && activePlayers[n].socketId) io.to(activePlayers[n].socketId).emit('player_notice', { message: '⚠️ ' + body });
            });
        }
    }
    return msg || 'Most nem tudsz betörni. Próbáld később.';
}
function gpsStatNote(username, d, now) {
    let g = gpsStats.get(username);
    if (!g) { g = { t0: now, n: 0, a1: 0, accs: new Set(), x: 0, na: 0, ns: 0, st: 0, sm: 0, prev: null }; gpsStats.set(username, g); }
    g.n++;
    { const k = gpsStreak.get(username); if (!k || now - k.last > 3 * 60000) gpsStreak.set(username, { start: now, last: now, n: 1 }); else { k.last = now; k.n++; } } // v0.1.232
    const acc = Number(d.accuracy);
    if (Number.isFinite(acc)) { if (acc <= 1) g.a1++; if (g.accs.size < 50) g.accs.add(Math.round(acc * 10)); }
    const x = d.x && typeof d.x === 'object' ? d.x : null;
    if (x) { g.x++; if (!Number.isFinite(Number(x.alt)) || x.alt === null) g.na++; if (x.spd === null || x.spd === undefined) g.ns++; }
    if (g.prev && now - g.prev.t < 15000) {
        const dm = distanceMeters(g.prev, d);
        if (dm < 10) { g.st++; if (dm < 0.05) g.sm++; } // állás közben: pontosan ugyanaz a koordináta
    }
    g.prev = { lat: d.lat, lng: d.lng, t: now };
    if (g.n >= 200 || now - g.t0 > 15 * 60000) gpsStatFlush(username);
}
function gpsStatFlush(username) {
    const g = gpsStats.get(username); gpsStats.delete(username);
    if (!g || g.n < 5) return;
    Admin.logEvent('gps_stat', username, { n: g.n, a1: g.a1, av: g.accs.size, x: g.x, na: g.na, ns: g.ns, st: g.st, sm: g.sm });
    // v0.1.231: CSALÁS-RIASZTÁS (csak jelzés): szinte minden jel ≤ 1 m-es, és állva szinte mindig pontosan ugyanaz a koordináta
    // = helyutánzó alkalmazás jellegzetes mintája. Naplóba kerül, és a stáb (játékos-szerkesztési joggal) értesítést kap, játékosonként 2 óránként legfeljebb egyszer.
    if (g.n >= 10 && g.a1 / g.n >= 0.9 && g.st >= 8 && g.sm / g.st >= 0.9) {
        Admin.logEvent('gps_fake', username, { n: g.n, a1: g.a1, st: g.st, sm: g.sm }); gpsFakeAt.set(username, Date.now());
        const last = gpsFakeAlerted.get(username) || 0;
        if (Date.now() - last > 2 * 3600000) {
            gpsFakeAlerted.set(username, Date.now());
            const body = `${username}: helyutánzó minta (${g.a1}/${g.n} jel ≤ 1 m, ${g.sm}/${g.st} mozdulatlan). Nézd meg a Csalásfigyelőben.`;
            (Admin.staffWith ? Admin.staffWith('edit_player') : []).forEach(n => {
                if (pushHooks) pushHooks.notifyUser(n, { title: '⚠️ Csalásgyanú', body, url: '/', tag: 'cheat-' + username }).catch(() => { });
                if (activePlayers[n] && activePlayers[n].socketId) io.to(activePlayers[n].socketId).emit('player_notice', { message: '⚠️ Csalásgyanú: ' + body });
            });
        }
    }
}
const lastKnownPos = new Map(); // v0.1.228: játékos -> utolsó valódi GPS-hely (a kilépés után is megmarad, a kilépéses ugráshoz)
// v0.1.119: válaszidő-mérés (admin → Szerver): az utolsó 300 mérés fajtánként
const perfLog = { load: [], save: [], wait: [], total: [], size: [], tap: [], lag: [], phone: [], phoneMax: [] };
// v0.1.124: eseményhurok-késés (ha a szerver valami nehéz munkával van elfoglalva, minden kérés vár) – 500 ms-onként mérve
{ let last = Date.now(); setInterval(() => { const now = Date.now(); perfNote('lag', Math.max(0, now - last - 500)); last = now; }, 500).unref(); }
// v0.1.124: mekkora egy játékos mentett adata (KB), és mely mezők a legnagyobbak (minden 10. mentésből mintázva)
const perfFields = {}; let perfSaveN = 0;
function perfSample(p) {
    if ((perfSaveN++ % 10) !== 0) return;
    try {
        let total = 0;
        Object.keys(p).forEach(k => { const n = JSON.stringify(p[k] === undefined ? null : p[k]).length; total += n; perfFields[k] = Math.round(((perfFields[k] || n) * 0.8 + n * 0.2)); });
        perfNote('size', Math.round(total / 1024));
    } catch (e) { /* */ }
}
function perfBigFields() { return Object.entries(perfFields).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => ({ k, kb: Math.round(v / 102.4) / 10 })); }
function perfNote(kind, ms) { const a = perfLog[kind]; if (!a) return; a.push(ms); if (a.length > 300) a.shift(); }
function perfStats() {
    const out = {};
    Object.entries(perfLog).forEach(([k, a]) => { if (!a.length) { out[k] = null; return; } const s = [...a].sort((x, y) => x - y); out[k] = { n: s.length, avg: Math.round(s.reduce((x, y) => x + y, 0) / s.length), p90: s[Math.floor(s.length * 0.9)], max: s[s.length - 1] }; });
    out.fields = perfBigFields();
    out.osm = { ...osmStat, lastFail: overpassLastFail, queue: overpassQueue.length, running: overpassRunning }; // v0.1.215
    // v0.1.124: milyen kapcsolaton vannak a játékosok (websocket = gyors; polling = lassú, ha a proxy nem engedi a websocketet)
    try { const t = { websocket: 0, polling: 0 }; io.of('/').sockets.forEach(sk => { const n = sk.conn && sk.conn.transport && sk.conn.transport.name; if (n === 'websocket') t.websocket++; else t.polling++; }); out.transports = t; } catch (e) { /* */ }
    return out;
}
// v0.1.142: CSAPATFUTÁR – akinek nincs menedéke, és a csapat központja is messze van, annak a csapatbolt bárhonnan elérhető;
// a kivett tárgyat a futár COURIER_MS múlva hozza (a hátizsákba, ha nem fér el, a vésztárolóba)
const COURIER_MS = 60 * 60000, COURIER_FAR_M = 5000, COURIER_MAX = 10;
// v0.1.254: a csapatboltból azonnal csak a csapat központjánál lehet kivenni; máshol futár hozza (perc/km, felső határral – admin: csapatfutár),
// vagy elsőbbségivel azonnal, díjért (admin árlista: team_express, 100 Ft-os egységben)
const teamExpressFee = () => { try { return Admin.gamePrices().team_express.money; } catch (e) { return 30; } };
function deliverCourier(p, username) {
    if (!Array.isArray(p.courier) || !p.courier.length || p.dead) return false;
    const now = Date.now(), due = p.courier.filter(c => num(c.at, 0) <= now);
    if (!due.length) return false;
    p.courier = p.courier.filter(c => num(c.at, 0) > now);
    due.forEach(c => {
        let where = null;
        if ((c.kg || c.dur != null) && canAddItem(p, c.key, 1, c.kg).ok) { const { at, ...slot } = c; p.inventory.push(slot); where = 'bag'; }
        else where = giveItem(p, c.key, c.count, 'Csapatfutár', username);
        queueNotice(username, `Megérkezett a csapatfutár: ${c.count > 1 ? c.count + ' db ' : ''}${itemName(c.key)}${where === 'rescue' ? ' (nem fért el, a vésztárolóba került)' : ''}.`);
    });
    return true;
}
// v0.1.234: SZINTHEZ KÖTÖTT RENDSZEREK – hogy a magas szintnek is legyen értelme (a meglévő tárgyakat nem veszi el senkitől)
const LEVEL_GATES = { lab: 30, militaryCraft: 40, reinfHigh: 60 };
const lvlOf = (p) => Math.floor(num(p && p.level, 1));
// v0.1.232: TÁRGYNAPLÓ – minden mentésnél összevetjük, mi jött és mi ment (táska, öv, felszerelés, menedék, vésztároló).
// Az áthelyezés (pl. táska → menedék) nem változtat az összesen, így csak a valódi szerzés és elvesztés kerül a naplóba, a művelet nevével.
function itemTally(p) {
    const m = new Map(), add = (l) => { if (Array.isArray(l)) l.forEach(s => { if (s && s.key) m.set(s.key, (m.get(s.key) || 0) + Math.max(1, Math.floor(Number(s.count) || 1))); }); };
    add(p.inventory); add(p.belt); add(p.rescue);
    Object.values(p.equipment || {}).forEach(k => { if (typeof k === 'string' && k) m.set(k, (m.get(k) || 0) + 1); });
    if (p.shelter) { add(p.shelter.stash); Object.values(p.shelter.bins || {}).forEach(add); }
    return m;
}
function itemDiff(a, b) {
    const plus = [], minus = [];
    new Set([...a.keys(), ...b.keys()]).forEach(k => { const d = (b.get(k) || 0) - (a.get(k) || 0); if (d > 0) plus.push([k, d]); else if (d < 0) minus.push([k, -d]); });
    return { plus: plus.slice(0, 40), minus: minus.slice(0, 40) };
}
function withPlayer(username, fn) {
    const prev = playerQueues.get(username) || Promise.resolve();
    const queuedAt = Date.now();
    const run = prev.then(async () => {
        const t0 = Date.now();
        // v0.1.119: csak a playerData kell, nyers objektumként (gyorsabb, mint a teljes mongoose-dokumentum)
        const user = await PlayerModel.findOne({ username }, { playerData: 1 }).lean();
        const t1 = Date.now();
        if (!user) return null;
        const raw = user.playerData && typeof user.playerData.toObject === 'function'
            ? user.playerData.toObject()
            : user.playerData;
        const p = normalizePlayer(raw);
        Object.defineProperty(p, '__user', { value: username, enumerable: false, configurable: true }); // csapatbónuszokhoz (v0.1.69), nem mentődik
        const before = Admin.snapshotBefore(p);
        const cash0 = num(p.money, 0) + num(p.bank, 0); // v0.1.179: pénznapló
        let tally0 = null; try { tally0 = itemTally(p); } catch (err) { /* */ }
        const spoiled = spoilCheck(p); // v0.1.52: a lejárt friss étel megromlik
        const courierDone = deliverCourier(p, username); // v0.1.142: megérkezett a csapatfutár
        if (spoiled.length) queueNotice(username, `🥩 Megromlott: ${spoiled.join(', ')}. Halcsalinak még jó!`);
        // v0.1.53: a készpénz helyet foglal; a meglévő túlélők egyszer kapnak egy vászon pénztárcát
        const walletGift = !p.walletGift && !p.dead;
        if (walletGift) { p.walletGift = 1; p.inventory.push({ key: 'wallet_cloth', count: 1 }); p.walletMoney = Math.floor(num(p.money, 0)); queueNotice(username, '💰 Ajándék: Vászon Pénztárca, benne a pénzed! A pénz mostantól bankjegyekben és érmékben van nálad: a hátizsákban minden címlet külön helyet foglal, a tárcában viszont mind elfér. A kapott pénzt tedd a tárcába (koppints rá).'); }
        // v0.1.247: a lőszert váltó fegyverek gazdái egyszer kapnak 30 töltényt az új lőszerből
        let ammoSwap = false;
        if (!p.ammoSwap && !p.dead) {
            ammoSwap = true; p.ammoSwap = 1;
            const SW = ['fecske_22', 'revolver_nagant', 'kotro38', 'pa63', 'makarov', 'darazs_smg', 'csakany45', 'submachine_ppsh', 'val_rifle', 'vintorez_sniper', 'vasvarju_dmr', 'medve_lmg', 'stg44', 'gepard_rifle'];
            const owned = [...(p.inventory || []).map(s => s && s.key), ...Object.values(p.equipment || {})].filter(Boolean);
            const got = new Set();
            owned.forEach(k => { const it = itemDatabase[k]; const b = it && (it.baseKey || k); if (b && SW.includes(b) && it.reqAmmo && !got.has(it.reqAmmo)) got.add(it.reqAmmo); });
            got.forEach(ak => p.inventory.push({ key: ak, count: 30 }));
            if (got.size) queueNotice(username, `🎯 A fegyverek valódi lőszert kaptak. Ajándék kezdő lőszer: ${[...got].map(ak => '30 ' + itemDatabase[ak].name).join(', ')}.`);
        }
        const result = (await fn(p)) || {};
        let sqChanged = false;
        try { sqChanged = checkShelterQuest(p, username); } catch (err) { console.error('Hiba a menedék küldetésnél:', err); }
        if (result.save !== false || spoiled.length || walletGift || ammoSwap || sqChanged || courierDone) {
            finalizePlayer(p);
            perfSample(p);
            const update = { playerData: p };
            if (result.extraUpdate) Object.assign(update, result.extraUpdate);
            const t2 = Date.now();
            await PlayerModel.updateOne({ username }, update); // v0.1.123: updateOne, nem findOneAndUpdate (az a teljes régi dokumentumot is visszaküldte a hálózaton)
            perfNote('save', Date.now() - t2);
            Admin.onPlayerSaved(username, before, p);
            if (tally0) try { const df = itemDiff(tally0, itemTally(p)); if (df.plus.length || df.minus.length) { const c = actionCtx.getStore(); Admin.logEvent('items', username, { act: (c && c.act) || 'háttér', ...df }); } } catch (err) { /* csak napló */ }
            if (portyaHooks) { try { portyaHooks.onSaved(username, before, p); } catch (err) { /* */ } } // v0.1.232
            try { const dm = num(p.money, 0) + num(p.bank, 0) - cash0; if (dm) { const c = actionCtx.getStore(); Admin.noteMoney(username, (c && c.act) || 'háttér', dm); } } catch (err) { /* csak napló */ }
            if (p.shelter && p.shelter.residents && p.shelter.residents.length) pushHomeToResidents(username, p.shelter); // v0.1.142
            if (premiumHooks) premiumHooks.onPlayerSaved(username, before, p);
        }
        perfNote('load', t1 - t0); perfNote('wait', t0 - queuedAt); perfNote('total', Date.now() - queuedAt);
        return { p, result };
    });
    const tail = run.catch(() => {});
    playerQueues.set(username, tail);
    tail.then(() => { if (playerQueues.get(username) === tail) playerQueues.delete(username); });
    return run;
}

// ===================== GYORSSÁV (v0.1.10) =====================
const QUICKBAR_SIZE = 3;
function normalizeQuickbar(raw) {
    const list = Array.isArray(raw) ? raw : [];
    const out = [];
    for (let i = 0; i < QUICKBAR_SIZE; i++) {
        const k = list[i];
        out.push(typeof k === 'string' && itemDatabase[k] && (SurvivalStats.isConsumable(itemDatabase[k]) || ['firework', 'sparkler', 'horn'].includes(itemDatabase[k].special)) && !out.includes(k) ? k : null); // v0.1.265: a tűzijáték is megmarad
    }
    return out;
}

// ===================== STATISZTIKA (v0.1.10) =====================
// Egyelőre csak gyűjtjük (nincs kijelezve): később ebből lesznek az eredmények és a profil statisztikája.
const STAT_NUMBERS = ['hearthCooks', 'cachesFound', 'trenchesDug', 'oresMined', 'keepsakeGiven', 'keepsakeYear', 'treesChopped', 'booksRead', 'herbsGathered', 'herbsDried', 'herbBrews', 'herbUses', 'walkedMeters', 'buildingsLooted', 'itemsCrafted', 'combatsWon', 'killsTotal', 'deaths', 'longestLifeMs', 'xpTotal', 'pvpWins', 'pvpDeaths',
    'animalsHunted', 'carcassesSkinned', 'fishCaught', 'fishBestG']; // v0.1.45: a vadászat és a horgászat számlálói is megmaradnak
function normalizeStrength(raw) {
    const t = raw && typeof raw === 'object' ? raw : {};
    return { kg: clamp(Math.round(num(t.kg, 0) * 100) / 100, 0, SurvivalStats.TRAIN.MAX), next: Math.max(0, num(t.next, 0)) }; // next: mikor edzhet újra (v0.1.47)
}
function normalizeStats(raw) {
    const s = raw && typeof raw === 'object' ? raw : {};
    const out = {};
    STAT_NUMBERS.forEach(k => { out[k] = Math.max(0, Number(s[k]) || 0); });
    out.kills = {};
    if (s.kills && typeof s.kills === 'object') {
        Object.keys(s.kills).forEach(k => { const v = Number(s.kills[k]) || 0; if (v > 0) out.kills[k] = v; });
    }
    out.fishBest = {}; // fajonként a legnagyobb hal, grammban (v0.1.45)
    if (s.fishBest && typeof s.fishBest === 'object') Object.keys(s.fishBest).forEach(k => { const v = Math.floor(Number(s.fishBest[k]) || 0); if (v > 0 && itemDatabase[k]) out.fishBest[k] = v; });
    if (typeof s.fishBestKey === 'string' && itemDatabase[s.fishBestKey]) out.fishBestKey = s.fishBestKey;
    out.since = Number(s.since) || Date.now(); // mióta gyűjtjük
    return out;
}
// ===== ELSŐ LÉPÉSEK (v0.1.11) =====
function normalizeTutorial(raw) {
    const t = raw && typeof raw === 'object' ? raw : {};
    const done = {};
    SurvivalTutorial.STEPS.forEach(s => { if (t.done && Number.isFinite(Number(t.done[s.key]))) done[s.key] = Number(t.done[s.key]); });
    return { introSeen: !!t.introSeen, done, finalClaimed: !!t.finalClaimed };
}
function normalizeWinter(raw) {
    const w = raw && typeof raw === 'object' ? raw : {};
    const dk = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
    const out = { bank: clamp(Math.floor(num(w.bank, 0)), 0, 100000), day: dk(w.day), used: clamp(Math.floor(num(w.used, 0)), 0, 1000), freeDay: dk(w.freeDay), hung: clamp(Math.floor(num(w.hung, 0)), 0, 1e7) };
    // v0.2: a Fagyos Csend vége (winterend.js): ingyenes ládák, elszámolás, emlékfa-ajándék
    if (w.free) out.free = clamp(Math.floor(num(w.free, 0)), 0, 100);
    if (w.settled) out.settled = Math.floor(num(w.settled, 0));
    if (w.memGift) out.memGift = Math.floor(num(w.memGift, 0));
    return out;
}
function normalizeAdvent(raw) {
    const a = raw && typeof raw === 'object' ? raw : {};
    const opened = [...new Set((Array.isArray(a.opened) ? a.opened : []).map(d => Math.floor(num(d, 0))).filter(d => d >= 1 && d <= SurvivalAdvent.DAYS_TOTAL))].sort((x, y) => x - y);
    return {
        opened,
        catchupDay: typeof a.catchupDay === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(a.catchupDay) ? a.catchupDay : null,
        test: !!a.test // a stáb tesztnyitásai: az igazi kezdéskor törlődnek
    };
}
// ----- RANGLISTA (v0.1.20) -----
// Egy percig gyorsítótárazva; a stáb (Admin.isStaffName) nem kerül bele.
let boardCache = { t: 0, month: null, rows: null };
async function leaderboardRows(month) {
    const now = Date.now();
    if (boardCache.rows && boardCache.month === month && now - boardCache.t < 60000) return boardCache.rows;
    const users = await PlayerModel.find({}, LB_FIELDS).lean();
    const rows = users.filter(u => !Admin.isStaffName(u.username) && !(u.bannedUntil && u.bannedUntil > now)).map(u => lbRowOf(u, month));
    boardCache = { t: now, month, rows };
    return rows;
}
const LB_FIELDS = { username: 1, avatar: 1, premium: 1, earlySurvivor: 1, bannedUntil: 1, 'playerData.season': 1, 'playerData.level': 1, 'playerData.xp': 1, 'playerData.dead': 1, 'playerData.stats': 1, 'playerData.quests.cells': 1 };
// a stábtag nem versenyez, de a saját helyét látja: hányadik lenne (v0.1.26.9)
async function lbStaffRow(username, month) {
    const u = await PlayerModel.findOne({ username }, LB_FIELDS).lean();
    return u ? lbRowOf(u, month) : null;
}
function lbRowOf(u, month) {
        const pd = u.playerData || {};
        const se = pd.season && pd.season.month === month ? pd.season : {};
        const pr = u.premium || {}, st = pd.stats || {};
        return { name: u.username, xp: se.xp || 0, meters: se.meters || 0, cells: se.cells || 0, quests: se.quests || 0, pvp: se.pvp || 0, fishG: se.fishG || 0, level: pd.level || 1,
            frame: pr.frame || '', title: pr.title || '', early: !!u.earlySurvivor, avatar: u.avatar || 'avatar1.png',
            // összesített (v0.1.24): a játék kezdete óta, a halál sem nullázza
            all: { xp: Math.max(st.xpTotal || 0, SurvivalSeason.xpForLevel(pd.level) + (pd.xp || 0)), meters: st.walkedMeters || 0,
                cells: (pd.quests && Array.isArray(pd.quests.cells) ? pd.quests.cells.length : 0), loot: st.buildingsLooted || 0, wins: st.combatsWon || 0, pvp: st.pvpWins || 0, fishG: st.fishBestG || 0, level: pd.level || 1 } };
}
// hányadik lenne a listán (a stábtagnak): ennyien előzik meg + 1
function lbShadowRank(ranked, row, get) {
    let i = 0; while (i < ranked.length && ((get(ranked[i]) - get(row)) || (ranked[i].level - row.level) || row.name.localeCompare(ranked[i].name)) > 0) i++;
    return i;
}
function rankBoard(rows, key) {
    return rows.filter(r => (r[key] || 0) > 0).sort((a, b) => (b[key] - a[key]) || (b.xp - a.xp) || a.name.localeCompare(b.name));
}
// a teljes lista (v0.1.24): mindenki szerepel, a 0 pontosok is (a végén)
function rankAll(rows, get) {
    return rows.slice().sort((a, b) => (get(b) - get(a)) || (b.level - a.level) || a.name.localeCompare(b.name));
}
// Hónapváltás után a lezárt szezon jutalmai (Rozsdás szett). Egyszer fut hónaponként (SettingModel-ben jelölve).
const SeasonDoneModel = mongoose.models.SurvivalSeasonDone || mongoose.model('SurvivalSeasonDone', new mongoose.Schema({ _id: String, at: Number, winners: mongoose.Schema.Types.Mixed }));
async function seasonCloseIfNeeded() {
    const month = SurvivalSeason.prevMonth(SurvivalSeason.monthKey(Date.now()));
    if (!SurvivalSeason.rewarded(month)) return null;
    const done = await SeasonDoneModel.findById(month).lean();
    if (done) return null;
    boardCache = { t: 0, month: null, rows: null };
    const ranked = rankBoard(await leaderboardRows(month), 'xp').filter(r => r.xp >= SurvivalSeason.MIN_XP_FOR_REWARD);
    const winners = [];
    ranked.forEach((r, i) => { const rw = SurvivalSeason.rewardFor(i + 1); if (rw) winners.push({ rank: i + 1, name: r.name, xp: r.xp, items: rw.items, gear: rw.gear || [] }); });
    // előbb jelöljük lezártnak (ha két szerverfolyamat futna, se adjunk kétszer)
    try { await SeasonDoneModel.create({ _id: month, at: Date.now(), winners }); } catch (e) { return null; }
    for (const w of winners) {
        for (const key of w.items) {
            try {
                const def = SurvivalShop.BY_KEY[key];
                if (def && def.kind) await premiumHooks.grantCosmetic(w.name, key);
                else await premiumHooks.grantKey(w.name, key, `Szezonjutalom (${SurvivalSeason.monthName(month)}, ${w.rank}. hely)`);
            } catch (e) { console.error('Szezonjutalom hiba:', w.name, key, e.message); }
        }
        if (w.gear && w.gear.length) { // v0.2: Rozsdás felszerelés – a hátizsákba, ha nem fér, a menedék raktárába, végül a vésztárolóba
            try {
                await withPlayer(w.name, (p) => {
                    const where = w.gear.filter(k => itemDatabase[k]).map(k => addItem(p, k, 1).ok ? 'bag' : (p.shelter && stashPut(p.shelter, { key: k, count: 1 }) ? 'stash' : (rescueItem(p, k, 1, 'Szezonjutalom', w.name) ? 'rescue' : 'lost')));
                    if (p.markModified) p.markModified('shelter');
                    queueNotice(w.name, `Szezonjutalom (${SurvivalSeason.monthName(month)}, ${w.rank}. hely): ${w.gear.map(k => itemDatabase[k] ? itemDatabase[k].name : k).join(', ')}.${where.includes('stash') ? ' Ami nem fért el, a menedéked raktárába került.' : ''}${where.includes('rescue') ? ' Ami sehova nem fért, a vésztárolóban vár (12 óráig).' : ''}`);
                    return {};
                });
            } catch (e) { console.error('Szezonjutalom (felszerelés) hiba:', w.name, e.message); }
        }
        Admin.logEvent('season_reward', w.name, { month, rank: w.rank, xp: w.xp, items: w.items, gear: w.gear });
    }
    console.log(`🏆 Szezon lezárva: ${month}, ${winners.length} jutalmazott`);
    return { month, winners };
}

function normalizeSeason(raw) {
    if (!raw || typeof raw !== 'object' || typeof raw.month !== 'string' || !/^\d{4}-\d{2}$/.test(raw.month)) return null;
    const n = (v) => Math.max(0, Math.floor(num(v, 0)));
    return { month: raw.month, xp: n(raw.xp), meters: n(raw.meters), cells: n(raw.cells), quests: n(raw.quests), pvp: n(raw.pvp), fishG: n(raw.fishG) };
}
// Szezon-számláló növelése (hónapváltáskor nulláz)
function seasonAdd(p, key, amount) {
    if (!(amount > 0)) return;
    p.season = { ...SurvivalSeason.fresh(p.season, Date.now()) };
    p.season[key] = (p.season[key] || 0) + amount;
}
function normalizeQuests(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const list = (a) => (Array.isArray(a) ? a : []).filter(x => x && SurvivalQuests.DEFS[x.kind]).slice(0, 6).map(x => ({
        kind: x.kind, target: Math.max(1, num(x.target, 1)), progress: Math.max(0, num(x.progress, 0)), done: !!x.done,
        claimed: x.claimed === undefined ? !!x.done : !!x.claimed, // v0.1.91: a régi, kész küldetések jutalma már megvolt
        ...(x.dist ? { dist: num(x.dist, 1000) } : {}), ...(x.group && SurvivalQuests.LANDMARKS[x.group] ? { group: x.group } : {}) }));
    const dk = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
    const lootCells = {};
    Object.entries(raw.lootCells && typeof raw.lootCells === 'object' ? raw.lootCells : {}).slice(0, 60).forEach(([k, v]) => { if (/^-?\d+:-?\d+$/.test(k)) lootCells[k] = Math.max(0, num(v, 0)); });
    return {
        day: dk(raw.day), daily: list(raw.daily), rerolled: !!raw.rerolled, dailyBonus: !!raw.dailyBonus,
        dailyBonusClaimed: raw.dailyBonusClaimed === undefined ? !!raw.dailyBonus : !!raw.dailyBonusClaimed,
        weeklyBonusClaimed: raw.weeklyBonusClaimed === undefined ? !!raw.weeklyBonus : !!raw.weeklyBonusClaimed,
        spread: (Array.isArray(raw.spread) ? raw.spread : []).filter(x => Array.isArray(x) && x.length === 2 && x.every(Number.isFinite)).slice(-20),
        types: (Array.isArray(raw.types) ? raw.types : []).filter(x => typeof x === 'string').slice(-40),
        marks: (Array.isArray(raw.marks) ? raw.marks : []).filter(x => typeof x === 'string' && SurvivalQuests.LANDMARKS[x]),
        exploreXp: clamp(Math.floor(num(raw.exploreXp, 0)), 0, 1000),
        week: dk(raw.week), weekly: list(raw.weekly), weeklyBonus: !!raw.weeklyBonus,
        towns: (Array.isArray(raw.towns) ? raw.towns : []).filter(x => typeof x === 'string').slice(0, 30),
        cells: (Array.isArray(raw.cells) ? raw.cells : []).filter(x => typeof x === 'string' && /^-?\d+:-?\d+$/.test(x)).slice(-4000),
        lootCells
    };
}
// Küldetés-esemény: frissíti a napi/heti listát, jóváírja a jutalmat, és sorba teszi az üzeneteket (a sendPlayerState küldi ki)
const pendingNotices = new Map(); // username -> [szöveg]
const fishFights = new Map(); // username -> folyamatban lévő fárasztás (csak memóriában, néhány másodperc; v0.1.45)
function queueNotice(username, text) {
    if (!pendingNotices.has(username)) pendingNotices.set(username, []);
    pendingNotices.get(username).push(text);
}
// v0.1.238: a lakótárs is megkapja a közös menedék trófeafalának bónuszát (a tulajdonos falát a menedék-indexből vesszük)
function residentWall(owner) {
    const row = shelterIndex.get(owner); if (!row) return null;
    if (Array.isArray(row.wall)) return row.wall;
    if (!row.wallLoading) {
        row.wallLoading = true;
        PlayerModel.findOne({ username: owner }, { 'playerData.shelter.wall': 1 }).lean()
            .then(u => { const w = u && u.playerData && u.playerData.shelter && u.playerData.shelter.wall; row.wall = Array.isArray(w) ? w.slice() : []; })
            .catch(() => { row.wallLoading = false; });
    }
    return null;
}
const skillFx = (p) => { // képességek + könyvek (v0.1.97)
    if (p && !p.shelter && p.residentOf) { const w = residentWall(p.residentOf); if (w && w.length) return SurvivalSkills.fxOf(Object.assign(Object.create(p), { shelter: { wall: w } })); }
    return SurvivalSkills.fxOf(p);
};
const chance = (v) => v > 0 && Math.random() < v;
// Melyik decemberi esemény zajlik (a küldetések sorsolásához); test: a stáb bármikor kipróbálhatja
function questFlags(now, test) {
    const day = SurvivalAdvent.dayKey(now);
    const monday = Date.parse(SurvivalQuests.weekKey(now) + 'T12:00:00Z');
    const trees = SurvivalWinter.active(now, test);
    return {
        trees, winter: trees,
        advent: !!test || (day >= '2026-12-01' && day <= '2026-12-24'),
        gifts: SurvivalGifts.huntDay(now, test),
        giftWeek: !!test || SurvivalGifts.inSeason(monday + 5 * 86400000) || SurvivalGifts.inSeason(monday + 6 * 86400000)
    };
}
// Napváltáskor / hétváltáskor a kész, de át nem vett jutalmak nem vesznek el: automatikusan jóváírjuk őket (v0.1.91)
function questsFresh(p, username, flags) {
    const old = p.quests, now = Date.now();
    if (old && (old.day !== SurvivalQuests.dayKey(now) || old.week !== SurvivalQuests.weekKey(now))) {
        const dayGone = old.day !== SurvivalQuests.dayKey(now), weekGone = old.week !== SurvivalQuests.weekKey(now);
        let xp = 0, money = 0;
        SurvivalQuests.claimables(old).forEach(c => {
            if ((c.scope === 'daily' && !dayGone) || (c.scope === 'weekly' && !weekGone)) return;
            const r = claimQuestReward(p, old, c);
            if (r) { xp += r.xp; money += r.money; }
        });
        if (xp || money) queueNotice(username, `Az át nem vett küldetésjutalmakat jóváírtuk: +${xp} XP, +${ftx(money)}.`);
    }
    const qf = { ...(flags && typeof flags === 'object' ? flags : questFlags(Date.now(), false)), home: !!homeShelterOf(p, username) }; // v0.1.225
    p.quests = SurvivalQuests.refresh(p.quests, username, p.level, Date.now(), qf);
    // v0.1.162: ha cserével kapta meg az adventi küldetést, de a mai ablakot már kinyitotta, az számítson teljesítettnek (különben ma már nem lehetne)
    try {
        const adv = p.advent, t = SurvivalAdvent.todayNumber(now);
        if (adv && Array.isArray(adv.opened) && t && adv.opened.includes(t) && (p.quests.daily || []).some(x => x && x.kind === 'd_advent' && !x.done)) SurvivalQuests.event(p.quests, 'advent', {}, now);
    } catch (e) { /* nem gond */ }
    return p.quests;
}
function questEvent(p, username, kind, data, winter) {
    const q = questsFresh(p, username, winter);
    const d = { ...(data || {}) };
    if (kind === 'loot' || kind === 'tree') {
        // v0.1.225: a lakótársnak a közös menedék az otthona; menedék nélkül a hét elején rögzítjük (ne vándoroljon a távoli kutatással)
        const hs = homeShelterOf(p, username);
        if (hs && typeof hs.lat === 'number') d.home = SurvivalQuests.homeOf(q, hs);
        else {
            if (!q.homeFix || q.homeFix.w !== q.week) { const h0 = SurvivalQuests.homeOf(q, null); q.homeFix = h0 ? { w: q.week, lat: h0.lat, lng: h0.lng } : null; }
            d.home = q.homeFix ? { lat: q.homeFix.lat, lng: q.homeFix.lng } : null;
        }
    }
    const r = SurvivalQuests.event(q, kind, d, Date.now());
    try { if (npcHooks) npcHooks.onEvent(p, username, kind, data); } catch (err) { console.error('NPC esemény hiba:', err); } // NPC-megbízások (v0.1.110)
    let levels = 0;
    if (r.newCell) seasonAdd(p, 'cells', 1);
    if (r.newCell) { // v0.1.164: szóljon, ha új területet fedezett fel, és hogy hányadik ma (a napi XP-s keretből)
        const M = SurvivalQuests.EXPLORE_XP_DAILY_MAX, n = Math.min(M, q.exploreXp || 0);
        queueNotice(username, r.exploreXp ? `Új területet fedeztél fel! Ma ${n} / ${M} (+${Math.round(r.exploreXp * (1 + (skillFx(p).exploreXp || 0)))} XP).` : `Új területet fedeztél fel! (A mai ${M} XP-s felfedezést már megkaptad.)`);
    }
    if (r.completed.length) seasonAdd(p, 'quests', r.completed.length);
    if (socialHooks && !process.env.SG_NO_TEAMQ) { // heti csapatküldetések (teams.js, v0.1.22)
        if (kind === 'loot' || kind === 'win') socialHooks.onTeamEvent(username, kind, 1);
        if (kind === 'craft') socialHooks.onTeamEvent(username, 'craft', (data && data.count) || 1);
        if (r.newCell) socialHooks.onTeamEvent(username, 'cell', 1);
        if (kind === 'hunt' || kind === 'cook') socialHooks.onTeamEvent(username, kind, 1); // v0.1.226
        if (kind === 'fish' || kind === 'herb') socialHooks.onTeamEvent(username, kind, Math.max(1, Math.round(Number(data && data.count) || 1)));
        if (r.completed.length) socialHooks.onTeamEvent(username, 'quest', r.completed.length);
    }
    const fx = skillFx(p);
    if (r.exploreXp) levels += grantXp(p, Math.round(r.exploreXp * (1 + (fx.exploreXp || 0))));
    // v0.1.91: a jutalmat a játékos kézzel veszi át a Küldetés ablakban (quest_claim)
    r.completed.forEach(quest => {
        quest.claimed = false;
        const info = SurvivalQuests.describe(quest);
        const weekly = SurvivalQuests.DEFS[quest.kind].scope === 'weekly';
        queueNotice(username, `✅ ${weekly ? 'Heti' : 'Napi'} küldetés kész: ${info.title}! A jutalmat a Küldetés gomb alatt veheted át.`);
        Admin.logEvent('quest_done', username, { kind: quest.kind, scope: weekly ? 'weekly' : 'daily', target: quest.target, move: info.move });
    });
    r.bonus.forEach(b => {
        if (b.scope === 'daily') q.dailyBonusClaimed = false; else q.weeklyBonusClaimed = false;
        queueNotice(username, b.scope === 'daily' ? '🏆 Mind a 3 napi küldetés kész! A bónuszt a Küldetés gomb alatt veheted át.' : '🏆 Mind a 4 heti küldetés kész! A bónuszt a Küldetés gomb alatt veheted át.');
        Admin.logEvent('quest_bonus', username, { scope: b.scope });
    });
    return { levels, newCell: r.newCell };
}
// Egy kész küldetés (vagy bónusz) jutalmának jóváírása. c: { scope, index } vagy { scope, bonus: true }. Visszaad: { xp, money, levels, title } vagy null
function claimQuestReward(p, q, c) {
    const qb = 1 + (skillFx(p).questBonus || 0); // Megbízható (Felderítő)
    if (c.bonus) {
        const key = c.scope === 'weekly' ? 'weekly' : 'daily';
        if (!q[key + 'Bonus'] || q[key + 'BonusClaimed']) return null;
        q[key + 'BonusClaimed'] = true;
        const B = key === 'weekly' ? SurvivalQuests.WEEKLY_BONUS : SurvivalQuests.DAILY_BONUS;
        p.money += B.money;
        { const levels = grantXp(p, B.xp); return { xp: xpGot, money: B.money, levels, title: key === 'weekly' ? 'Heti bónusz' : 'Napi bónusz' }; }
    }
    const list = c.scope === 'weekly' ? q.weekly : q.daily, quest = list && list[c.index];
    if (!quest || !quest.done || quest.claimed) return null;
    quest.claimed = true;
    const base = SurvivalQuests.describe(quest);
    const xp = Math.round(base.xp * qb), money = Math.round(base.money * qb);
    p.money += money;
    { const levels = grantXp(p, xp); return { xp: xpGot, money, levels, title: base.title }; }
}

function normalizeDaily(raw) {
    const d = raw && typeof raw === 'object' ? raw : {};
    return {
        lastDay: typeof d.lastDay === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.lastDay) ? d.lastDay : null,
        streak: clamp(Math.floor(num(d.streak, 0)), 0, SurvivalDaily.REWARDS.length)
    };
}

// ===== EGYSZERI KÜLDETÉSSOROK (v0.1.91: Saját menedék, v0.1.93: Az első gyűjtés) =====
// A lépés teljesülését a szerver figyeli (minden mentés előtt), a jutalmat a játékos kézzel veszi át (csak ha elfér).
function normalizeChainState(raw) {
    if (!raw || typeof raw !== 'object') return null;
    if (raw.skip) return { skip: true };
    if (!raw.start) return null;
    const out = { start: num(raw.start, Date.now()), step: Math.max(0, Math.floor(num(raw.step, 0))), ready: !!raw.ready };
    if (raw.lootBase !== undefined) out.lootBase = Math.max(0, Math.floor(num(raw.lootBase, 0)));
    if (raw.base && typeof raw.base === 'object') { out.base = {}; Object.keys(raw.base).slice(0, 10).forEach(k => { out.base[k] = Math.max(0, Math.floor(num(raw.base[k], 0))); }); }
    if (raw.mark && typeof raw.mark === 'object' && typeof raw.mark.id === 'string' && Number.isFinite(Number(raw.mark.lat))) out.mark = { id: raw.mark.id, lat: Number(raw.mark.lat), lng: Number(raw.mark.lng), name: String(raw.mark.name || '').slice(0, 60), type: String(raw.mark.type || '').slice(0, 60) }; // v0.2: a rádiós jelölt épülete
    if (raw.found) out.found = true;
    // v0.2: rádióbeszélgetés – melyik lépést vállalta el, hányszor mondott nemet, mit kérdezett már
    if (Number.isFinite(Number(raw.acc))) out.acc = Math.floor(Number(raw.acc));
    if (Number(raw.no) > 0) out.no = Math.min(20, Math.floor(Number(raw.no)));
    if (Array.isArray(raw.asked)) out.asked = raw.asked.filter(n => Number.isInteger(n) && n >= 0 && n < 5).slice(0, 5);
    return out;
}
const normalizeShelterQuest = normalizeChainState;
const statOf = (p, k) => Math.floor(num(p.stats && p.stats[k], 0));
// v0.2: A RÁDIÓ – egy átkutatható épület a játékos körül minM–maxM méterre (a már betöltött cellákból). Ha nincs betöltve semmi, null.
const RADIO_MARK_SKIP = ['Bank / Pénzintézet'];
function radioMark(username, minM, maxM) {
    const e = activePlayers[username];
    if (!e || e.lat === null || typeof e.lat !== 'number') return null;
    const ring = Math.max(1, Math.ceil(maxM / 200));
    const cand = [];
    SurvivalBuildings.cellsAround(e.lat, e.lng, ring).forEach(id => {
        const c = cellCache.get(id); if (!c || !Array.isArray(c.buildings)) return;
        c.buildings.forEach(b => {
            if (!b || !b.id || typeof b.lat !== 'number' || RADIO_MARK_SKIP.includes(b.type)) return;
            const d = SurvivalBuildings.haversine(e.lat, e.lng, b.lat, b.lng);
            if (d >= minM && d <= maxM) cand.push(b);
        });
    });
    if (!cand.length) return null;
    const b = cand[Math.floor(Math.random() * cand.length)];
    return { id: b.id, lat: b.lat, lng: b.lng, name: b.name || String(b.type || 'épület').split(' / ')[0], type: b.type || '' };
}
const CHAINS = {
    shelter: {
        field: 'shelterQuest', Q: SurvivalShelterQuest, name: 'Saját menedék',
        skipIf: (p) => !!p.shelter || !!(p.radioQuest && p.radioQuest.start && !p.radioQuest.skip), // v0.2: a rádió vezet végig a menedéken
        init: (p) => ({ lootBase: statOf(p, 'buildingsLooted') }),
        startNote: 'Új küldetés: SAJÁT MENEDÉK. Szerezz egy saját menedéket a Zónában! A lépéseket a Küldetés gomb alatt találod.',
        done: (p, sq, step) => {
            const Q = SurvivalShelterQuest, has = (k, n) => countItem(p, k) >= (n || 1), key = step.key;
            if (key === 'loot') return statOf(p, 'buildingsLooted') - (sq.lootBase || 0) >= Q.LOOT_TARGET;
            if (key === 'mats') return !!p.shelter || has(SurvivalShelter.CLAIM_ITEM) || Object.entries(Q.MATS).every(([k, n]) => has(k, n));
            if (key === 'kit') return !!p.shelter || has(SurvivalShelter.CLAIM_ITEM);
            if (key === 'claim') return !!p.shelter;
            if (key === 'bed') return !!p.shelter && SurvivalShelter.level(p.shelter, 'bed') >= 1;
            return false;
        }
    },
    radio: { // v0.2: A RÁDIÓ – az Első lépések után indul
        field: 'radioQuest', Q: SurvivalRadioQuest, name: 'A rádió',
        ready: (p) => !!(p.tutorial && p.tutorial.finalClaimed),
        skipIf: (p) => (p.level || 1) >= SurvivalRadioQuest.FAREWELL_LEVEL,
        init: (p) => ({ base: { walkedMeters: statOf(p, 'walkedMeters'), hearthCooks: statOf(p, 'hearthCooks') } }),
        startNote: 'A rádió recsegni kezd: „Hallasz? Ha hallasz, figyelj rám.” Koppints fent a RECSEG A RÁDIÓ jelzésre, és hallgasd meg.',
        // v0.2: a jelölt épület kiválasztása (a játékos körül, a betöltött térképcellákból)
        prepare: (p, sq, step, username) => {
            if (sq.acc !== sq.step) return false; // v0.2: csak ha elvállalta
            if (!step.mark || sq.mark) return false;
            const m = radioMark(username, step.mark[0], step.mark[1]);
            if (!m) return false;
            sq.mark = m; return true;
        },
        done: (p, sq, step) => {
            const b = sq.base || {}, key = step.key;
            if (sq.acc !== sq.step) return false; // v0.2: a rádióban előbb el kell vállalni
            if (step.mark) return !!(sq.mark && sq.found);
            if (step.meters) return statOf(p, 'walkedMeters') - (b.walkedMeters || 0) >= step.meters;
            if (key === 'claim') return !!p.shelter;
            if (key === 'bed') return !!p.shelter && SurvivalShelter.level(p.shelter, 'bed') >= 1;
            if (key === 'hearth') return !!p.shelter && SurvivalShelter.level(p.shelter, 'hearth') >= 1;
            if (key === 'cook') return statOf(p, 'hearthCooks') - (b.hearthCooks || 0) >= 1;
            if (step.level) return (p.level || 1) >= step.level;
            return false;
        }
    },
    side: { // v0.2: mellékszál – a talált tárgy indítja (use_item), nem a szint
        field: 'sideQuest', Q: (p) => SurvivalStories.asQ(p && p.sideQuest), name: 'Mellékszál',
        ready: () => false, skipIf: () => false, init: () => ({}), startNote: '',
        done: (p, sq, step) => statOf(p, step.stat) - ((sq.base && sq.base[step.stat]) || 0) >= step.target
    },
    herbs: {
        field: 'herbQuest', Q: SurvivalHerbQuest, name: 'Az első gyűjtés',
        skipIf: () => false,
        init: (p) => ({ base: Object.fromEntries(Object.values(SurvivalHerbQuest.STAT).map(k => [k, statOf(p, k)])) }),
        startNote: 'Új küldetés: AZ ELSŐ GYŰJTÉS. A térképen növényfoltok jelentek meg: szedd le őket, szárítsd meg, és főzz belőlük teát! A lépéseket a Küldetés gomb alatt találod.',
        done: (p, sq, step) => { const k = SurvivalHerbQuest.STAT[step.key]; return statOf(p, k) - ((sq.base && sq.base[k]) || 0) >= (step.target || 1); }
    }
};
function checkChain(p, username, C) {
    const Q = typeof C.Q === 'function' ? C.Q(p) : C.Q; // v0.2: a mellékszálnál a történettől függ
    let sq = p[C.field];
    if (!sq) {
        if ((p.level || 1) < Q.MIN_LEVEL) return false;
        if (C.ready && !C.ready(p)) return false; // v0.2
        if (C.skipIf(p)) { p[C.field] = { skip: true }; return true; }
        p[C.field] = Object.assign({ start: Date.now(), step: 0, ready: false }, C.init(p));
        queueNotice(username, C.startNote);
        return true;
    }
    if (sq.skip || sq.ready || sq.step >= Q.STEPS.length) return false;
    if (C.prepare && C.prepare(p, sq, Q.STEPS[sq.step], username)) { queueNotice(username, `${C.name}: megjelöltem a térképen: ${sq.mark.name || 'egy épület'}.`); return true; } // v0.2
    if (!C.done(p, sq, Q.STEPS[sq.step])) return false;
    sq.ready = true;
    queueNotice(username, `${C.name}: ${Q.STEPS[sq.step].title} – kész! A jutalmat a Küldetés gomb alatt veheted át.`);
    return true;
}
function checkShelterQuest(p, username) {
    if (!p || p.dead) return false;
    let changed = false;
    Object.values(CHAINS).forEach(C => { if (checkChain(p, username, C)) changed = true; });
    return changed;
}
// A teljesített lépés jutalmának átvétele: ha a tárgy nem fér el, semmit nem ad (előbb helyet kell csinálni)
function claimChain(p, C) {
    const Q = typeof C.Q === 'function' ? C.Q(p) : C.Q, sq = p[C.field];
    if (!sq || sq.skip || sq.step >= Q.STEPS.length) return { save: false, error: 'Nincs átvehető jutalom.' };
    if (!sq.ready) return { save: false, error: 'Ez a lépés még nincs kész.' };
    const st = Q.STEPS[sq.step], items = st.items || [];
    if (items.length) {
        const trial = JSON.parse(JSON.stringify(p));
        for (const r of items) { const res = addItem(trial, r.key, r.count); if (!res.ok) return { save: false, error: `${CAPACITY_MESSAGES[res.reason] || 'Nincs hely.'} Csinálj helyet, és utána vedd át a jutalmat.` }; }
        items.forEach(r => addItem(p, r.key, r.count));
    }
    const levels = grantXp(p, st.xp);
    sq.step += 1; sq.ready = false; delete sq.mark; delete sq.found; delete sq.acc; delete sq.no; delete sq.asked; // v0.2
    if (C.field === 'sideQuest' && sq.step < Q.STEPS.length) { sq.base = {}; Q.STEPS.forEach(x => { sq.base[x.stat] = statOf(p, x.stat); }); } // v0.2: a mellékszál lépései egymás után számolnak
    const got = [`+${xpGot} XP`].concat(items.map(r => itemDatabase[r.key].name)).join(', ');
    const last = sq.step >= Q.STEPS.length;
    const say = !last && C.field === 'radioQuest' ? ' A rádió újra recseg: kapcsold be, és hallgasd meg a következő feladatot.' : ''; // v0.2: a rádió hangja
    return { leveledUp: levels > 0, message: last ? `${C.name}: kész! (${got})` : `Átvetted: ${got}. Következő: ${Q.STEPS[sq.step].title}.${say}` };
}
const claimShelterQuest = (p) => claimChain(p, CHAINS.shelter);

// v0.1.133: kezdő hatótáv – a 3. szintig messzebbről is átkutathatsz egy épületet
// v0.1.141: kerítésen át – bekerített ipari helynél a Csapszegvágóval messzebbről is átkutathatsz,
// de csak ha gyalog jöttél (az utóbbi 10 percben mozogtál), és nem a saját menedéked mellől (kanapéról ne lehessen).
// v0.1.153: KÁLYHA – ha a menedékben van kályha, és a fekhely mellett pihensz, STOVE_FUEL_HOURS óránként eléget
// egy Tűzifa Köteget (előbb a menedék raktárából, aztán a hátizsákból). Ha nincs tűzifa, kihűl.
// v0.1.153: EMLÉKTÁRGYAK – egyedi ajándék egy-egy játékosnak (kisbetűs név → tárgy). Ha nincs meg sehol (halál után sem), újra megkapja.
// Évfordulón (a fiókja létrejöttének napján, évente egyszer) egy ajándékláda is jár.
const KEEPSAKES = { kuglifej: { key: 'baby_rattle', crate: 'crate_survival',
    first: 'Gratulálunk a kislányodhoz! Különleges, hogy pont a Zóna első napján érkezett, így ő is egy kicsit a játék része. Ezt az Ezüst Babacsörgőt csak te kaptad meg, egyedi darab, az egész Zónában nincs belőle másik. Nem vész el, és a menedéked Ritkaságpolcára is kiteheted. A tárgy lapján el is nevezheted, például a kislányod nevére. Vigyázzatok egymásra! A Survival GO csapata',
    yearly: (n) => `Boldog ${n}. születésnapot a kislányodnak! Ő és a Zóna egyidősek. Fogadd ezt az ajándékládát tőlünk. A Survival GO csapata` } };
// a megadott hátizsák-hely emléktárgy-e (a legutóbb betöltött állapot szerint)
const lastInv = new Map();
function bindCheck(username, index) { const inv = lastInv.get(username); const s = inv && inv[index]; return !!(s && itemDatabase[s.key] && itemDatabase[s.key].bound); }
function ensureKeepsake(p, username) {
    const K = KEEPSAKES[String(username || '').toLowerCase()];
    if (!K || !itemDatabase[K.key]) return;
    if (!p.stats) p.stats = normalizeStats(null);
    const sh = p.shelter, owned = (p.inventory || []).some(s => s.key === K.key) || (sh && Array.isArray(sh.wall) && sh.wall.includes(K.key)) || (sh && Array.isArray(sh.stash) && shelterItems(sh).some(s => s && s.key === K.key));
    if (!owned && giveItem(p, K.key, 1, 'Emléktárgy', username)) {
        if (!p.stats.keepsakeGiven) { queueNotice(username, K.first); Admin.logEvent('keepsake', username, { key: K.key }); }
        p.stats.keepsakeGiven = 1;
    }
    // évforduló: a fiók létrejöttének napja (a MongoDB-azonosítóból), az első évtől kezdve
    try {
        const born = p._id && typeof p._id.getTimestamp === 'function' ? p._id.getTimestamp() : null;
        if (!born) return;
        const now = new Date(), y = now.getFullYear(), years = y - born.getFullYear();
        const ann = new Date(y, born.getMonth(), born.getDate());
        if (years >= 1 && now >= ann && num(p.stats.keepsakeYear, 0) < y && giveItem(p, K.crate, 1, 'Évforduló', username)) {
            p.stats.keepsakeYear = y; queueNotice(username, K.yearly(years)); Admin.logEvent('keepsake_year', username, { y });
        }
    } catch (e) { /* nem baj */ }
}
const stoveMem = new Map(); // lakótársak: meddig ég nekik a kályha (csak memóriában; a saját tűzifájukat égetik)
function stoveWarm(p, hs, now) {
    if (!hs || SurvivalShelter.level(hs, 'stove') < 1) return false;
    const own = hs === p.shelter, user = p.__user || p.username;
    if ((own ? num(hs.stoveUntil, 0) : num(stoveMem.get(user), 0)) > now) return true;
    let fed = false;
    if (own && Array.isArray(hs.stash) && stashCount(hs, 'firewood') > 0) { takeFromStash(hs, 'firewood', 1); fed = true; } // v0.1.163: a fatárolóból is
    if (!fed && countItem(p, 'firewood') > 0) { removeItem(p, 'firewood', 1); fed = true; }
    if (!fed) return false;
    const until = now + SurvivalShelter.STOVE_FUEL_HOURS * 3600000;
    if (own) { hs.stoveUntil = until; if (p.markModified) p.markModified('shelter'); } else stoveMem.set(user, until);
    return true;
}
function fenceBonus(p, entry, building) {
    if (!building || !SurvivalBuildings.isFenced(building.type)) return 0;
    if (building.site) return 0; // v0.1.164: ha ismert a telep kerítése, onnan mérünk (nem kell plusz táv)
    if (!(p.inventory || []).some(s => s && baseKeyOf(s.key) === 'bolt_cutters' && s.count > 0)) return 0;
    if (!entry || !entry.lastMovedAt || Date.now() - entry.lastMovedAt > 10 * 60000) return 0;
    const hs = homeShelterOf(p, p.__user); // v0.1.142: a közös menedék mellől sem
    if (hs && typeof hs.lat === 'number' && entry.lat !== null && distanceMeters(entry, hs) < 300) return 0;
    return SurvivalBuildings.FENCE_BONUS_M;
}
const newbieRange = (p) => (Math.floor(num(p && p.level, 1)) <= config.NEWBIE_MAX_LEVEL ? config.NEWBIE_LOOT_RANGE_EXTRA : 0);
// Egy lépés kipipálása (egyszer jár érte XP). A kliens a player_state-ből látja és jelzi.
function markTutorial(p, key) {
    if (!p.tutorial) p.tutorial = normalizeTutorial(null);
    if (p.tutorial.done[key]) return 0;
    const step = SurvivalTutorial.STEPS.find(s => s.key === key);
    if (!step) return 0;
    p.tutorial.done[key] = Date.now();
    // v0.1.133: az első 100 m sétáért tárgyjutalom is jár (hogy megérje kimenni)
    if (step.reward) { (step.reward.items || []).forEach(([k, n]) => { if (itemDatabase[k]) giveItem(p, k, n, 'Első lépések'); }); if (step.reward.money) p.money = Math.floor(num(p.money, 0)) + step.reward.money; }
    return grantXp(p, step.xp);
}

function bumpStat(p, key, amount) {
    if (!p.stats) p.stats = normalizeStats(null);
    p.stats[key] = (p.stats[key] || 0) + (amount === undefined ? 1 : amount);
}

// ===================== MENEDÉK (v0.1.12) =====================
// A játékos adataiban él (playerData.shelter), így a raktár mozgatása a leltárral együtt, egy mentéssel történik.
// A térképes megjelenítéshez egy kis külön gyűjtemény (SurvivalShelterIndex) tartja a helyet és a szinteket.
// v0.1.142: közös menedék – lakótárs-jogok (put: tárgyat betehet, take: kivehet, cin/cout: pénzt betehet/kivehet,
// craft: műhelyek (barkácsasztal, kemence, szárító...), garden: veteményes/üvegház). A fekhely minden lakótársnak jár.
const RES_PERMS = ['put', 'take', 'cin', 'cout', 'craft', 'garden', 'build']; // v0.1.223: build – építhet/fejleszthet a közös raktár anyagaiból
const RES_DEFAULT = { put: true, take: false, cin: false, cout: false, craft: true, garden: true, build: false };
const INVITE_TTL_MS = 7 * 86400000, SHELTER_LOG_MAX = 40;
function normalizeResidents(raw) {
    return (Array.isArray(raw) ? raw : []).filter(r => r && typeof r.u === 'string' && r.u).slice(0, SurvivalShelter.RESIDENT_MAX)
        .map(r => ({ u: r.u.slice(0, 40), at: num(r.at, Date.now()), perms: Object.fromEntries(RES_PERMS.map(k => [k, r.perms && typeof r.perms[k] === 'boolean' ? r.perms[k] : RES_DEFAULT[k]])) }));
}
function normReinforce(r) {
    const out = {};
    Object.keys(SurvivalRelics.REINF_SLOTS).forEach(k => { const n = Math.floor(num(r && r[k], 0)); if (n > 0) out[k] = Math.min(SurvivalRelics.REINF_MAX, n); });
    return out;
}
function normalizeShelter(raw) {
    if (!raw || typeof raw !== 'object' || typeof raw.lat !== 'number' || typeof raw.lng !== 'number') return null;
    const levels = {};
    SurvivalShelter.STRUCTURE_KEYS.forEach(k => {
        levels[k] = clamp(Math.floor(num(raw.levels && raw.levels[k], 0)), 0, SurvivalShelter.maxLevel(k));
    });
    let build = null;
    const b = raw.build;
    if (b && SurvivalShelter.STRUCTURES[b.key] && Number.isFinite(Number(b.until))) {
        const lvl = Math.floor(num(b.level, 0));
        if (lvl >= 1 && lvl <= SurvivalShelter.maxLevel(b.key)) build = { key: b.key, level: lvl, until: Number(b.until), startedAt: num(b.startedAt, 0) };
    }
    const shelter = {
        buildingId: typeof raw.buildingId === 'string' ? raw.buildingId : null,
        name: typeof raw.name === 'string' ? raw.name.slice(0, 80) : 'Menedék',
        lat: raw.lat, lng: raw.lng,
        bounds: SurvivalBuildings.cleanBounds(raw.bounds),
        claimedAt: num(raw.claimedAt, Date.now()),
        movedFree: !!raw.movedFree, // az ingyenes első költözést már felhasználta (v0.1.23)
        levels, build, rainAt: num(raw.rainAt, 0),
        space: clamp(Math.floor(num(raw.space, 0)), 0, SurvivalShelter.SPACE_PRICES.length), // pénzért vett raktárhely (v0.1.57)
        boxes: Object.fromEntries(Object.keys(SurvivalShelter.BOXES).map(k => [k, clamp(Math.floor(num(raw.boxes && raw.boxes[k], 0)), 0, SurvivalShelter.BOX_MAX)])), // beépített tárolók (v0.1.60)
        stash: normalizeItemList(raw.stash),
        bins: Object.fromEntries(SurvivalShelter.BIN_KEYS.map(k => [k, normalizeItemList(raw.bins && raw.bins[k])])), // v0.1.163: külön tárolók
        // v0.1.142: közös menedék – lakótársak (jogokkal), függő meghívások, kassza, napló
        residents: normalizeResidents(raw.residents),
        invites: (Array.isArray(raw.invites) ? raw.invites : []).filter(x => x && typeof x.u === 'string' && Date.now() - num(x.at, 0) < INVITE_TTL_MS).slice(0, 6).map(x => ({ u: x.u.slice(0, 40), at: num(x.at, 0) })),
        cash: Math.max(0, Math.floor(num(raw.cash, 0))),
        stoveUntil: Math.max(0, num(raw.stoveUntil, 0)), // v0.1.153: meddig ég még a kályha
        cook: normalizeCook(raw.cook), // v0.2: a tűzhely (meddig ég, mi fő rajta)
        dmg: Math.max(0, Math.floor(num(raw.dmg, 0))), // v0.1.213: betörésből maradt kár (szerkezeti pont)
        raidWk: typeof raw.raidWk === 'string' ? raw.raidWk.slice(0, 10) : null, // v0.1.213: melyik hétvégén törték fel
        raidNew: Math.max(0, num(raw.raidNew, 0)), // v0.1.256: feltört menedék, amit a tulajdonos még nem nézett meg
        raidLog: (Array.isArray(raw.raidLog) ? raw.raidLog : []).filter(x => x && typeof x.by === 'string').slice(-30).map(x => ({ t: num(x.t, 0), by: String(x.by).slice(0, 40), a: String(x.a || '').slice(0, 8),
            items: (Array.isArray(x.items) ? x.items : []).filter(i => Array.isArray(i) && typeof i[0] === 'string').slice(-60).map(i => [i[0].slice(0, 60), Math.max(1, Math.floor(num(i[1], 1)))]) })),
        fridgeAt: Math.max(0, num(raw.fridgeAt, 0)), // v0.1.163: a hűtő utolsó „óraállása”
        wall: (Array.isArray(raw.wall) ? raw.wall : []).filter((k, i, arr) => SurvivalRelics.WALL_ITEMS[k] && arr.indexOf(k) === i).slice(0, SurvivalRelics.WALL_MAX), // v0.1.152: trófeafal
        log: (Array.isArray(raw.log) ? raw.log : []).filter(x => x && typeof x.u === 'string').slice(-SHELTER_LOG_MAX).map(x => ({ t: num(x.t, 0), u: String(x.u).slice(0, 40), a: String(x.a || '').slice(0, 12), k: x.k ? String(x.k).slice(0, 60) : undefined, n: x.n ? Math.floor(num(x.n, 0)) : undefined })),
        // kert (v0.1.94): ágyások – { crop, plantedAt, wateredAt, fert }
        beds: (Array.isArray(raw.beds) ? raw.beds : []).slice(0, 8).map(b => (b && SurvivalGarden.CROPS[b.crop])
            ? { crop: b.crop, plantedAt: num(b.plantedAt, Date.now()), wateredAt: b.wateredAt ? num(b.wateredAt, 0) : 0, fert: !!b.fert } : null)
    };
    return SurvivalShelter.settle(shelter, Date.now());
}

const shelterIndexSchema = new mongoose.Schema({
    _id: { type: String },          // a tulajdonos felhasználóneve
    buildingId: String, name: String, lat: Number, lng: Number,
    levels: { type: mongoose.Schema.Types.Mixed, default: {} },
    build: { type: mongoose.Schema.Types.Mixed, default: null },
    bounds: { type: mongoose.Schema.Types.Mixed, default: null },    // v0.1.142: a lakótársak távolságához
    residents: { type: mongoose.Schema.Types.Mixed, default: [] },  // v0.1.142: [{ u, perms }]
    invites: { type: [String], default: [] },                       // v0.1.142: meghívott nevek
    dmg: { type: Number, default: 0 }, raidWk: { type: String, default: null }, // v0.1.213: betörés
    updatedAt: Number
});
const ShelterIndexModel = mongoose.model('SurvivalShelterIndex', shelterIndexSchema);
const shelterIndex = new Map(); // tulajdonos -> { owner, buildingId, name, lat, lng, levels, build }
ShelterIndexModel.find({}).then(rows => {
    rows.forEach(r => shelterIndex.set(r._id, { owner: r._id, buildingId: r.buildingId, name: r.name, lat: r.lat, lng: r.lng, levels: r.levels || {}, build: r.build || null,
        bounds: r.bounds || null, residents: Array.isArray(r.residents) ? r.residents : [], invites: Array.isArray(r.invites) ? r.invites : [], dmg: r.dmg || 0, raidWk: r.raidWk || null }));
    console.log(`🏚 Menedékek betöltve: ${rows.length}`);
}).catch(err => console.error('Hiba a menedékek betöltésekor:', err));

function updateShelterIndex(owner, shelter) {
    if (!shelter) {
        shelterIndex.delete(owner);
        return ShelterIndexModel.deleteOne({ _id: owner }).catch(err => console.error('Hiba a menedék törlésekor:', err));
    }
    const row = { owner, buildingId: shelter.buildingId, name: shelter.name, lat: shelter.lat, lng: shelter.lng, levels: shelter.levels, build: shelter.build,
        bounds: shelter.bounds || null, residents: (shelter.residents || []).map(r => ({ u: r.u, perms: r.perms })), invites: (shelter.invites || []).map(x => x.u), dmg: shelter.dmg || 0, raidWk: shelter.raidWk || null, wall: Array.isArray(shelter.wall) ? shelter.wall.slice() : [] };
    shelterIndex.set(owner, row);
    return ShelterIndexModel.updateOne({ _id: owner }, { $set: { buildingId: row.buildingId, name: row.name, lat: row.lat, lng: row.lng, levels: row.levels, build: row.build, bounds: row.bounds, residents: row.residents, invites: row.invites, dmg: row.dmg, raidWk: row.raidWk, updatedAt: Date.now() } }, { upsert: true })
        .catch(err => console.error('Hiba a menedék mentésekor:', err));
}

// v0.1.223: ÁTNEVEZÉS – a menedékhez kötött nevek átírása (eddig átnevezés után a lakótárs nem fért hozzá a közös menedékhez,
// a saját menedék pedig régi néven is ott maradt a listában). Többször lefuttatva sem árt.
async function renameShelterRefs(from, to) {
    if (!from || !to || from === to) return;
    if (await PlayerModel.exists({ username: from }).catch(() => true)) return; // a régi nevet azóta más vette fel: nem nyúlunk hozzá
    if (shelterIndex.has(from)) {
        shelterIndex.delete(from);
        await ShelterIndexModel.deleteOne({ _id: from }).catch(() => { });
        await withPlayer(to, (p) => { if (!p.shelter) return { save: false }; updateShelterIndex(to, p.shelter); return { save: false }; }).catch(() => { });
    }
    for (const row of Array.from(shelterIndex.values())) {
        if (!(row.residents || []).some(r => r.u === from) && !(row.invites || []).includes(from)) continue;
        await withPlayer(row.owner, (p) => {
            if (!p.shelter) return { save: false };
            (p.shelter.residents || []).forEach(r => { if (r.u === from) r.u = to; });
            (p.shelter.invites || []).forEach(x => { if (x.u === from) x.u = to; });
            (p.shelter.log || []).forEach(x => { if (x.u === from) x.u = to; });
            updateShelterIndex(row.owner, p.shelter);
            return {};
        }).catch(() => { });
    }
    const res = await PlayerModel.find({ 'playerData.residentOf': from }, { username: 1 }).lean().catch(() => []);
    for (const u of res) await withPlayer(u.username, (p) => { if (p.residentOf !== from) return { save: false }; p.residentOf = to; return {}; }).catch(() => { });
}
async function renameFriendsMarket(from, to) {
    if (!from || !to || from === to) return;
    if (await PlayerModel.exists({ username: from }).catch(() => true)) return;
    const FM = mongoose.models.SurvivalFriend;
    if (FM) {
        const list = await FM.find({ $or: [{ a: from }, { b: from }] }).lean();
        for (const d of list) {
            const a = d.a === from ? to : d.a, b = d.b === from ? to : d.b, id = [a, b].sort().join('|');
            await FM.updateOne({ _id: id }, { $set: { a, b, from: d.from === from ? to : d.from, status: d.status, t: d.t, gifts: d.gifts } }, { upsert: true });
            if (id !== d._id) await FM.deleteOne({ _id: d._id });
        }
    }
    const LM = mongoose.models.SurvivalListing, BM = mongoose.models.SurvivalBox;
    if (LM) { await LM.updateMany({ seller: from }, { seller: to }); await LM.updateMany({ buyer: from }, { buyer: to }); }
    if (BM) { await BM.updateMany({ owner: from }, { owner: to }); }
}
// induláskor a korábbi átnevezések javítása (az admin naplójából), hogy a már átnevezett játékosok is hozzáférjenek a menedékükhöz
if (!process.env.SG_TEST) setTimeout(async () => {
    try {
        const pairs = [];
        const ev = await Admin.models.EventModel.find({ type: 'admin', 'data.action': 'rename' }, { t: 1, data: 1 }).lean();
        ev.forEach(e => { if (e.data && e.data.target && e.data.newName) pairs.push([e.t || 0, e.data.target, e.data.newName]); });
        // a boltban vett névváltoztatás (a tranzakció megjegyzésében: „régi → új”)
        const tx = await Premium.models.TxModel.find({ reason: 'rename' }).lean().catch(() => []);
        tx.forEach(x => { const m = String(x.note || '').match(/^(.+?) → (.+)$/); if (m) pairs.push([x.t || x.at || 0, m[1], m[2]]); });
        pairs.sort((a, b) => a[0] - b[0]);
        for (const [, from, to] of pairs) { await renameShelterRefs(from, to); await renameFriendsMarket(from, to); }
        if (pairs.length) console.log(`🏚 Átnevezések utólagos javítása: ${pairs.length}`);
    } catch (e) { console.error('Átnevezés-javítás hiba:', e.message); }
}, 25000);

// A térképre: a környék menedékei (mindenki látja őket)
// v0.1.111: a stáb menedéke csak a tulajdonosának látszik (viewer: a néző neve)
function sheltersAround(lat, lng, radius, viewer) {
    const now = Date.now();
    const out = [];
    shelterIndex.forEach(row => {
        if (SurvivalBuildings.haversine(lat, lng, row.lat, row.lng) > radius) return;
        if (row.owner !== viewer && Admin.isStaffName(row.owner)) return;
        const settled = SurvivalShelter.settle({ levels: row.levels, build: row.build }, now);
        out.push({ owner: row.owner, name: row.name, lat: row.lat, lng: row.lng, levels: settled.levels,
            hp: Math.max(0, SurvivalShelter.structureHp(settled) - (row.dmg || 0)), maxHp: SurvivalShelter.structureHp(settled), building: !!settled.build }); // v0.1.213: a betörés kára
    });
    return out;
}

// Milyen messze van a játékos (friss GPS-pozíció) a saját menedékétől? { distance } vagy { error }
// v0.1.120: a menedéknél (épületen belül ugráló GPS) az utolsó 3 perc jelzéseinek mediánját is elfogadjuk
const FIX_WINDOW_MS = 3 * 60000;
function medianFix(entry) {
    const now = Date.now();
    const list = (entry && entry.fixes || []).filter(f => now - f.t <= FIX_WINDOW_MS);
    if (list.length < 3) return null;
    const med = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
    return { lat: med(list.map(f => f.lat)), lng: med(list.map(f => f.lng)), n: list.length };
}
function homeDistance(entry, building) {
    const d = SurvivalBuildings.distanceToBuilding(entry, building);
    const m = medianFix(entry);
    return m ? Math.min(d, SurvivalBuildings.distanceToBuilding(m, building)) : d;
}
function shelterDistance(entry, shelter) {
    if (!shelter) return { error: 'Még nincs menedéked.' };
    if (!entry || entry.lat === null || !entry.positionAt || Date.now() - entry.positionAt > config.POSITION_MAX_AGE_SECONDS * 1000) {
        return { error: 'Várd meg a friss GPS pozíciót!' };
    }
    return { distance: homeDistance(entry, shelter) };
}
function atShelter(entry, shelter) {
    const d = shelterDistance(entry, shelter);
    if (d.error) return d;
    if (d.distance > SurvivalShelter.RANGE_METERS) return { error: `Ehhez a menedékednél kell lenned! (${Math.round(d.distance)} m)` };
    return { ok: true };
}

// A raktár darabszáma egy tárgyból, és az építéshez: leltár + raktár együtt
// v0.1.163: a külön tárolókat (hűtő, szekrények, fészer...) is beleszámolja
function stashCount(shelter, key) {
    return shelter ? SurvivalShelter.allLists(shelter).reduce((sum, list) => sum + list.reduce((a, s) => a + (s && s.key === key ? s.count : 0), 0), 0) : 0;
}
function takeFromStash(shelter, key, count) {
    let left = count;
    const lists = [['stash', shelter.stash]].concat(SurvivalShelter.BIN_KEYS.map(k => [k, shelter.bins && shelter.bins[k]])).filter(x => Array.isArray(x[1]));
    for (const [name, list] of lists) {
        for (let i = list.length - 1; i >= 0 && left > 0; i--) {
            const slot = list[i];
            if (!slot || slot.key !== key) continue;
            const take = Math.min(slot.count, left);
            slot.count -= take;
            left -= take;
        }
        const kept = list.filter(s => s && s.count > 0);
        if (name === 'stash') shelter.stash = kept; else shelter.bins[name] = kept;
    }
}
// v0.1.163: melyik tárolóba/ból (csak a megépített külön tároló érvényes, különben a raktár)
function binOf(sh, bin) { return (typeof bin === 'string' && SurvivalShelter.BINS[bin] && SurvivalShelter.level(sh, bin) >= 1) ? bin : 'stash'; }
function binName(bin) { return bin === 'stash' ? 'Raktár' : ((SurvivalShelter.STRUCTURES[bin] || {}).name || 'Tároló'); }
// egy tárgyhely (vagy annak count darabja) betétele egy tárolóba; false, ha nem fér el
function binPut(sh, bin, slot, count) {
    const list = SurvivalShelter.binList(sh, bin), cap = SurvivalShelter.binSlots(sh, bin);
    if (isStackable(slot.key)) {
        const ex = list.find(s => s.key === slot.key && sameBatch(s, slot.exp));
        if (!ex && list.length >= cap) return false;
        if (ex) { mergeExp(ex, ex.count, count, slot.exp); ex.count += count; }
        else { const ns = slot.dur !== undefined ? { key: slot.key, count, dur: slot.dur } : { key: slot.key, count }; if (slot.exp) ns.exp = slot.exp; if (slot.kg) ns.kg = slot.kg; list.push(ns); }
        return true;
    }
    if (list.length >= cap) return false;
    list.push({ ...slot });
    return true;
}
// egy konkrét tárgyhely eltávolítása, akármelyik tárolóban van (eltört szerszám)
function dropShelterSlot(shelter, slot) {
    if (!shelter) return;
    shelter.stash = (shelter.stash || []).filter(s => s !== slot);
    if (shelter.bins) SurvivalShelter.BIN_KEYS.forEach(k => { if (Array.isArray(shelter.bins[k])) shelter.bins[k] = shelter.bins[k].filter(s => s !== slot); });
}
const shelterItems = (shelter) => SurvivalShelter.allLists(shelter).reduce((a, l) => a.concat(l), []);

// ===================== KÖZÖS MENEDÉK (v0.1.142) =====================
// A menedék a tulajdonos adataiban él; a lakótárs (p.residentOf) csak a menedéknél állva nyúlhat hozzá, a tulajdonos
// által megadott jogokkal. Az útválasztáshoz a memóriabeli index elég (melyik menedékben ki lakótárs).
function homeOwnerOf(username) {
    for (const row of shelterIndex.values()) if ((row.residents || []).some(r => r.u === username)) return row.owner;
    return null;
}
// A lakótárs menedéke (csak a helyhez és a szintekhez – a raktár a tulajdonosnál van): { owner, sh, perms } vagy null
function residentHome(username) {
    const owner = homeOwnerOf(username); if (!owner) return null;
    const row = shelterIndex.get(owner), me = (row.residents || []).find(r => r.u === username);
    const sh = SurvivalShelter.settle({ lat: row.lat, lng: row.lng, bounds: row.bounds, levels: row.levels || {}, build: row.build }, Date.now());
    return { owner, sh, perms: (me && me.perms) || {} };
}
// Ahol a játékos otthon van: a saját menedéke, vagy lakótársként a közös (a fekhelyhez, a műhelyekhez, a biztonsághoz)
function homeShelterOf(p, username) {
    if (p && p.shelter) return p.shelter;
    const h = residentHome(username);
    return h ? h.sh : null;
}
function residentAt(username, h) {
    const d = shelterDistance(activePlayers[username], h && h.sh);
    if (d.error) return d.error === 'Még nincs menedéked.' ? { error: 'Nem laksz menedékben.' } : d;
    if (d.distance > SurvivalShelter.RANGE_METERS) return { error: `Ehhez a közös menedéknél kell lenned! (${Math.round(d.distance)} m)` };
    return { ok: true };
}
// lakótárs a menedéke műhelyénél (craft joggal)
function residentStation(username, structKey) {
    const h = residentHome(username);
    return !!(h && h.perms.craft && SurvivalShelter.level(h.sh, structKey) >= 1 && residentAt(username, h).ok);
}
function shelterLog(sh, u, a, k, n) {
    sh.log = sh.log || [];
    sh.log.push({ t: Date.now(), u, a, ...(k ? { k } : {}), ...(n ? { n } : {}) });
    if (sh.log.length > SHELTER_LOG_MAX) sh.log.splice(0, sh.log.length - SHELTER_LOG_MAX);
}
// A lakótársnak küldött nézet (a meghívások nélkül)
function homeView(owner, sh, viewer) {
    const me = (sh.residents || []).find(r => r.u === viewer);
    const { invites, ...rest } = sh;
    return { ...rest, owner, shared: true, perms: me ? me.perms : {} };
}
// v0.1.148: a meghívott (ha nem lakótárs sehol) azonnal megkapja a friss meghívólistát
function pushInvitesTo(name) {
    const e = activePlayers[name]; if (!e || !e.socketId || homeOwnerOf(name)) return;
    const invites = [];
    shelterIndex.forEach(row => { if ((row.invites || []).includes(name)) invites.push({ owner: row.owner, name: row.name, buildingId: row.buildingId }); });
    io.to(e.socketId).emit('home_shelter', { home: null, invites });
}
function pushHomeToResidents(owner, sh) {
    (sh.residents || []).forEach(r => { const e = activePlayers[r.u]; if (e && e.socketId) io.to(e.socketId).emit('home_shelter', { home: homeView(owner, sh, r.u) }); });
}
// stackelt betétel egy raktárba (mint a shelter_deposit)
function stashPut(sh, slot) {
    const stash = sh.stash;
    if (isStackable(slot.key)) {
        const ex = stash.find(s => s.key === slot.key && sameBatch(s, slot.exp));
        if (!ex && stash.length >= SurvivalShelter.stashSlots(sh)) return false;
        if (ex) { mergeExp(ex, ex.count, slot.count, slot.exp); ex.count += slot.count; } else stash.push({ ...slot });
        return true;
    }
    if (stash.length >= SurvivalShelter.stashSlots(sh)) return false;
    stash.push({ ...slot });
    return true;
}

// A teljes, friss állapot elküldése a játékos aktív kapcsolatára
function sendPlayerState(username, p, extra) {
    const entry = activePlayers[username];
    if (!entry) return;
    if (Array.isArray(p.inventory)) lastInv.set(username, p.inventory.map(x => ({ key: x.key }))); // v0.1.153: emléktárgy-ellenőrzéshez
    entry.level = p.level;                                                  // a többiek ezt látják
    entry.hasLight = (p.equipment && p.equipment.helmet === 'night_vision') || (!p.lightOff && !!SurvivalStats.findUsableLight(p.inventory, itemDatabase)); // v0.1.164: lekapcsolt fény // éjszakai látótávolsághoz (v0.1.148: viselt éjjellátóval is)
    entry.foodNight = SurvivalStats.buffSum(p, 'night'); // étel- és szerhatás (v0.1.92–93)
    entry.hasBinoculars = hasItem(p, 'binoculars');                          // messzebbre látsz
    // v0.1.34: álca, rádió, adó-vevő (a térképes láthatósághoz és a lövések hallásához)
    const torso = p.equipment && itemDatabase[p.equipment.torso];
    entry.camo = torso && torso.camo && !SurvivalStats.isBroken(p, 'torso') ? torso.camo : 0;
    entry.hasRadio = hasItem(p, 'field_radio');
    entry.hasWalkie = hasItem(p, 'walkie_talkie');
    entry.hasTracker = hasItem(p, 'gps_tracker'); // v0.1.177: party-nyomkövető
    entry.hasGps = hasItem(p, 'gps_device'); entry.hasMap = hasItem(p, 'topo_map'); // v0.1.179: koordináták, nyomkövető-kód
    if (naviHooks) naviHooks.onEquip(username);
    entry.hp = num(p.hp, 0); entry.maxHp = num(playerStats(p).maxHp, 100); entry.inCombat = !!p.combat; // a party-társak látják
    entry.moreAnimals = !!skillFx(p).moreAnimals; // Vadőr (v0.1.43)
    if (socialHooks && (!entry.teamAt || Date.now() - entry.teamAt > 60000)) {
        entry.teamAt = Date.now();
        socialHooks.teams.myTeamId(username).then(t => { entry.teamId = t ? String(t) : null; }).catch(() => { });
    }
    entry.walkXpBonus = ['pocket_compass', 'topo_map'].filter(k => hasItem(p, k)).length * config.WALK_XP_BONUS_PER_ITEM + (skillFx(p).walkXp || 0);
    if (socialHooks && p.level >= socialHooks.REF_LEVEL) socialHooks.checkReferral(username, p.level).catch(() => { });
    const pub = publicPlayerData(p);
    pub.quests = SurvivalQuests.publicView(SurvivalQuests.refresh(p.quests, username, p.level, Date.now(), questFlags(Date.now(), false)));
    io.to(entry.socketId).emit('player_state', {
        player: pub,
        stats: playerStats(p),
        ...(extra || {})
    });
    const notes = pendingNotices.get(username);
    if (notes) { pendingNotices.delete(username); notes.forEach(message => io.to(entry.socketId).emit('player_notice', { message })); }
}

// --- LELTÁR SEGÉDFÜGGVÉNYEK (slot = kemény határ, súly = 150%-os plafon) ---
// Stackelhető tárgyból egy slotban bármennyi lehet; a nem stackelhető minden darabja külön slot.
// a tárgy neve (a horgászat, nyúzás, gyűjtés üzeneteihez is; v0.1.45)
// KÖNYVEK (v0.1.97): { read: [kulcs], sp: hány pontot adott könyv, mag: { key, until }, reading: { key, until, lat, lng, at } }
function normalizeBooks(b) {
    if (!b || typeof b !== 'object') return null;
    const st = SurvivalBooks.state({ books: b });
    const out = { read: [...new Set(st.read)].slice(0, 100), sp: st.sp };
    if (st.mag && st.mag.until > Date.now()) out.mag = st.mag;
    const r = st.reading;
    if (r && Number(r.until) > 0) out.reading = { key: r.key, until: Number(r.until), at: Number(r.at) || 0, lat: Number(r.lat), lng: Number(r.lng) };
    return out.read.length || out.sp || out.mag || out.reading ? out : null;
}
function itemName(key) { return itemDatabase[key] ? itemDatabase[key].name : key; }

function isStackable(key) {
    const item = itemDatabase[key];
    return !!(item && item.stackable);
}

function findSlot(p, key, exp) {
    if (exp === undefined) return p.inventory.find(s => s.key === key);
    return p.inventory.find(s => s.key === key && sameBatch(s, exp));
}
// v0.1.89: romlandó tárgyaknál csak a közel azonos lejáratúak kerülnek egy halomba (12 órán belül),
// a nem romló régi halom nem kap lejáratot attól, hogy egy friss darab hozzákerül
const BATCH_MS = 12 * 3600000;
function sameBatch(slot, exp) {
    const a = Number(slot && slot.exp) > 0 ? Number(slot.exp) : 0, b = Number(exp) > 0 ? Number(exp) : 0;
    if (!a && !b) return true;
    if (!a || !b) return false;
    return Math.abs(a - b) < BATCH_MS;
}

// Az adott tárgy összes darabja (a nem stackelhetők több slotban is lehetnek)
function countItem(p, key) {
    return p.inventory.reduce((sum, s) => sum + (s.key === key ? s.count : 0), 0);
}

// A kopó tárgyakból mindig a legjobban elhasznált darab megy előbb, bárhol van a hátizsákban (v0.1.19.1).
// A teljes (még nem kopott, dur nélküli) darab számít a legépebbnek.
const expOf = (s) => (Number(s && s.exp) > 0 ? Number(s.exp) : Infinity);
function wornness(s) {
    const item = itemDatabase[s.key];
    const max = item && Number(item.durability);
    if (!max) return 1;
    return s.dur === undefined || s.dur === null ? 1 : Number(s.dur) / max;
}
function mostWorn(p, key, extra) {
    const list = p.inventory.filter(s => s.key === key && s.count > 0 && (!extra || extra(s)));
    list.sort((a, b) => wornness(a) - wornness(b));
    return list[0] || null;
}

function removeItem(p, key, count) {
    if (countItem(p, key) < count) return false;
    let left = count;
    // a legkopottabb darabok fogynak el előbb (egyforma kopásnál a hátizsák végéről, mint eddig)
    const order = p.inventory.map((s, i) => i).filter(i => p.inventory[i].key === key)
        .sort((a, b) => (wornness(p.inventory[a]) - wornness(p.inventory[b])) || (expOf(p.inventory[a]) - expOf(p.inventory[b])) || (b - a)); // v0.1.120: a hamarabb romló étel fogy előbb
    for (const i of order) {
        if (left <= 0) break;
        const slot = p.inventory[i];
        const take = Math.min(slot.count, left);
        slot.count -= take;
        left -= take;
    }
    p.inventory = p.inventory.filter(s => s.count > 0);
    return true;
}

// Behelyezés kapacitás-ellenőrzés nélkül (csak a stackelhetőség szerint)
// Egy nem stackelhető tárgy új slotja; a kopó tárgyaknál (durability) a tartósság is (alapból teljes)
function newSlot(key, dur) {
    const item = itemDatabase[key];
    const max = item && Number(item.durability);
    if (!max) return { key, count: 1 };
    if (dur === undefined || dur === null) return { key, count: 1, dur: max }; // új tárgy: teljes
    const d = Number(dur);
    // a lemerült lámpa 0-n marad (a fény percben, törtszámmal fogy)
    return { key, count: 1, dur: Number.isFinite(d) ? Math.min(Math.max(d, 0), max) : max };
}

// --- FELSZERELÉS KOPÁSA ---
// A felvett tárgy kopása. Visszaad egy figyelmeztető szöveget, ha most lett kritikus vagy most ment tönkre.
function wearEquipment(p, slot, amount) {
    const key = p.equipment[slot];
    const item = key && itemDatabase[key];
    if (!item || !item.durability || !(slot in p.equipmentDur)) return null;
    const before = p.equipmentDur[slot];
    if (before <= 0) return null;
    if (chance(skillFx(p).wearSave)) return null; // Gondos kéz (Mesterember)
    if ((slot === 'weapon' || slot === 'secondary') && chance(SurvivalGunsmith.fxOf(p, slot).wearSave)) return null; // edzett rugó, modern alkatrészek (v0.1.100)
    const after = Math.max(0, before - amount);
    p.equipmentDur[slot] = after;
    if (after <= 0) return `💥 Tönkrement: ${item.name}! Rajtad maradt, de amíg meg nem javítod, nem ad semmilyen bónuszt.`;
    const warnAt = item.durability * config.WEAR_WARN_FRACTION;
    if (before > warnAt && after <= warnAt) return `⚠️ A(z) ${item.name} hamarosan tönkremegy (${after}/${item.durability}). Javítsd meg!`;
    return null;
}

// Egy kapott találat: minden felvett védőfelszerelés és a táska 1-et kopik
const GEAR_SLOTS = ['helmet', 'torso', 'armor', 'legs', 'shoes', 'backpack', 'gloves'];
// kesztyű: gyorsabb kutatás (ha nem ment tönkre)
function gloveSearch(p) {
    const g = p.equipment && p.equipment.gloves && itemDatabase[p.equipment.gloves];
    return g && !SurvivalStats.isBroken(p, 'gloves') ? (g.searchFast || 0) : 0;
}
function wearGearOnHit(p) {
    return GEAR_SLOTS.map(slot => wearEquipment(p, slot, 1)).filter(Boolean);
}

// ROMLANDÓ ÉTEL (v0.1.52): a friss étel slotja lejárati időt kap (exp). Összevonáskor a darabszámmal súlyozott átlag.
function shelfMs(key) { const it = itemDatabase[key]; return it && it.shelfH ? it.shelfH * 3600000 : 0; }
function mergeExp(slot, oldCount, addCount, exp) {
    if (!exp) return;
    const prev = Number(slot.exp) > 0 ? Number(slot.exp) : exp;
    slot.exp = Math.round((prev * oldCount + exp * addCount) / Math.max(1, oldCount + addCount));
}
// a lejárt friss ételből Romlott étel lesz (leltár és menedékraktár); visszaadja, mi romlott meg
function spoilCheck(p, now) {
    now = now || Date.now();
    const spoiled = [];
    const run = (list, cap) => {
        if (!Array.isArray(list)) return list;
        let rotten = 0;
        const out = list.filter(s => {
            if (!s || !shelfMs(s.key)) return true;
            if (!(Number(s.exp) > 0)) { s.exp = now + shelfMs(s.key); return true; } // régi tárgy: most kezd romlani
            if (now < s.exp) return true;
            rotten += s.count || 1; spoiled.push(`${s.count > 1 ? s.count + ' ' : ''}${itemName(s.key)}`);
            return false;
        });
        if (!rotten) return list;
        const ex = out.find(s => s.key === 'spoiled_food');
        if (ex) ex.count += rotten; else out.push({ key: 'spoiled_food', count: rotten });
        return out;
    };
    p.inventory = run(p.inventory);
    // v0.1.163: HŰTŐ – ha van Generátor, a benne lévő étel lejárata kitolódik, mintha harmadannyi idő telt volna el
    if (p.shelter) {
        const sh = p.shelter, fr = sh.bins && sh.bins.fridge;
        if (SurvivalShelter.fridgeCold(sh) && Array.isArray(fr) && fr.length) {
            const dt = Math.max(0, now - (num(sh.fridgeAt, 0) || now));
            if (dt > 0) fr.forEach(x => { if (x && Number(x.exp) > 0) x.exp = Math.round(Number(x.exp) + dt * (1 - 1 / SurvivalShelter.FRIDGE_SLOW)); });
        }
        sh.fridgeAt = now;
    }
    if (p.shelter && Array.isArray(p.shelter.stash)) p.shelter.stash = run(p.shelter.stash);
    if (p.shelter && p.shelter.bins) SurvivalShelter.BIN_KEYS.forEach(k => { if (Array.isArray(p.shelter.bins[k])) p.shelter.bins[k] = run(p.shelter.bins[k]); }); // v0.1.163
    return spoiled;
}

function pushItem(p, key, count, dur, opts) {
    const ms = shelfMs(key);
    const exp = ms ? (opts && opts.exp) || Date.now() + Math.round(ms * ((opts && opts.fresh) || 1)) : 0;
    if (isStackable(key)) {
        const slot = findSlot(p, key, exp);
        if (slot) { mergeExp(slot, slot.count, count, exp); slot.count += count; }
        else p.inventory.push(exp ? { key, count, exp } : { key, count });
        return;
    }
    for (let i = 0; i < count; i++) { const ns = newSlot(key, dur); if (opts && opts.rep > 0) ns.rep = opts.rep; p.inventory.push(ns); } // dur: a levett felszerelés kopottsága; rep: hányszor javították (v0.1.170)
}
// v0.1.170: ELHASZNÁLÓDÁS – minden javítás 8%-kal csökkenti a felszerelés legnagyobb tartósságát; 8 javítás után már nem javítható
// v0.1.188: a 'rep' már nem a javítások SZÁMA, hanem a visszajavított mennyiség teljes tartósságban mérve (0,1 = a tartósság tizedét javították vissza).
// Így mindegy, hogy valaki sokszor keveset vagy ritkán sokat javít: a tárgy összesen 8 teljes javításnyit bír.
const REPAIR_WEAR = { STEP: 0.08, MAX: 8 };
const TOOL_EXTRA_WEAR = 0.25; // v0.1.170: a barkácsszerszámok átlagosan 25%-kal gyorsabban kopnak (minden 4. használat 2-t koptat)
const repCap = (item, rep) => Math.max(1, Math.round(Number(item.durability || 0) * (1 - REPAIR_WEAR.STEP * Math.min(REPAIR_WEAR.MAX, rep || 0))));
const eqRep = (p, slot) => (p.equipmentRep && Number(p.equipmentRep[slot])) || 0;
function setEqRep(p, slot, rep) { p.equipmentRep = p.equipmentRep || {}; if (rep > 0) p.equipmentRep[slot] = rep; else delete p.equipmentRep[slot]; p.markModified && p.markModified('equipmentRep'); }

function slotsNeeded(p, key, count) {
    return isStackable(key) ? (findSlot(p, key) ? 0 : 1) : count;
}

// Felvehető-e a tárgy? { ok: true } vagy { ok: false, reason: 'unknown' | 'slots' | 'weight' }
function canAddItem(p, key, count, kg) {
    const item = itemDatabase[key];
    if (!item) return { ok: false, reason: 'unknown' };
    // v0.1.163: a nagy, nehéz holmit (hűtő, szekrények, kanapé) csak kézikocsival vagy talicskával viheted el
    if (item.bulky && !(p.inventory || []).some(s => s && itemDatabase[baseKeyOf(s.key)] && itemDatabase[baseKeyOf(s.key)].hauler)) return { ok: false, reason: 'cart' };
    const stats = playerStats(p);
    if (stats.used + slotsNeeded(p, key, count) > stats.slots) return { ok: false, reason: 'slots' }; // a készpénz címletei is helyet foglalnak (v0.1.53)
    const each = item.kg && num(kg, 0) > 0 ? num(kg, 0) : num(item.weight, 0); // a halnak saját súlya van (v0.1.45)
    if (stats.weight + each * count > stats.weightHardCap + 1e-9) return { ok: false, reason: 'weight' };
    return { ok: true };
}

function addItem(p, key, count, opts) {
    const check = canAddItem(p, key, count);
    if (!check.ok) return check;
    pushItem(p, key, count, undefined, opts); // opts: { fresh: 0..1 } a talált étel már nem teljesen friss, { exp } átvett lejárat
    return check;
}

// ===== VÉSZTÁROLÓ (v0.1.91) =====
// Ha egy jutalom vagy egy kapott tárgy nem fér el, nem vész el: legfeljebb 5 helyen 12 óráig megvárja a játékost.
// Betenni nem lehet (nem raktár), csak kivenni. Az azonos rakható tárgyak egy helyen vannak.
const RESCUE_SLOTS = 5, RESCUE_MS = 12 * 3600 * 1000;
function normalizeRescue(raw) {
    const now = Date.now();
    return (Array.isArray(raw) ? raw : []).filter(r => r && itemDatabase[r.key] && num(r.until, 0) > now).slice(0, RESCUE_SLOTS)
        .map(r => { const o = { key: r.key, count: Math.max(1, Math.floor(num(r.count, 1))), until: num(r.until, 0), from: String(r.from || '').slice(0, 60) };
            if (r.dur !== undefined && r.dur !== null) o.dur = num(r.dur, 0); if (r.exp) o.exp = num(r.exp, 0); return o; });
}
function rescueItem(p, key, count, from, username) {
    if (!itemDatabase[key] || count <= 0) return false;
    p.rescue = normalizeRescue(p.rescue);
    const same = isStackable(key) && !shelfMs(key) && p.rescue.find(r => r.key === key);
    if (same) { same.count += count; same.until = Date.now() + RESCUE_MS; }
    else {
        if (p.rescue.length >= RESCUE_SLOTS) return false;
        p.rescue.push({ key, count, until: Date.now() + RESCUE_MS, from: String(from || '').slice(0, 60) });
    }
    if (username) queueNotice(username, `Nem fért el: ${count > 1 ? count + ' ' : ''}${itemDatabase[key].name}. A VÉSZTÁROLÓBA került (Készlet), 12 óráig veheted ki.`);
    return true;
}
// Tárgy adása: a hátizsákba, ha nem fér el, a vésztárolóba. Visszaad: 'bag' | 'rescue' | null (egyik sem: a hívó dönt)
function giveItem(p, key, count, from, username) {
    if (addItem(p, key, count).ok) return 'bag';
    return rescueItem(p, key, count, from, username || p.__user) ? 'rescue' : null;
}

// Hal a saját súlyával (v0.1.45)
function addFish(p, key, kg) {
    const check = canAddItem(p, key, 1, kg);
    if (!check.ok) return check;
    p.inventory.push(shelfMs(key) ? { key, count: 1, kg, exp: Date.now() + shelfMs(key) } : { key, count: 1, kg });
    return check;
}
// MŰHELYES JAVÍTÁS (v0.1.57): a hiányzó anyag a felvásárlási ár kétszerese, a munkadíj a tárgy szintjétől függ
const WALK_SEASON_BONUS = 0.5; // v0.2: gyaloglásért +50% szezonpont (a szint XP-je nem változik)
const MarketValue = require('./market').valueOf;
const WORKSHOP_LABOR = (item) => 5 + 3 * Math.max(1, Math.min(5, Number(item && item.tier) || 1)); // 800–2000 Ft
// VADTETEM FELDARABOLÁSA (v0.1.55): a hús, bőr, csont, trófea listája; a kés kopik. A tetemet nem veszi el.
// A nyúzás a hátizsákban és a földön (a nem elférő tetem zsákjában) is ugyanígy megy.
function butcherCarcass(p, key) {
    const sk = SurvivalHunting.SKIN[key];
    if (!sk) return { error: 'Ezt nem lehet feldarabolni.' };
    // kés a hátizsákban, vagy a felvett közelharci fegyver (pl. a kezdő kés)
    const eqMelee = p.equipment && SurvivalHunting.SKIN_TOOLS.includes(baseKeyOf(p.equipment.melee)) && !SurvivalStats.isBroken(p, 'melee') ? { key: p.equipment.melee, equipped: true } : null;
    const knife = [].concat(...SurvivalHunting.SKIN_TOOLS.map(plusKeys)).map(k => mostWorn(p, k)).find(Boolean) || eqMelee;
    if (!knife) return { error: 'Kés kell hozzá (vadászkés, kés, bárd, bozótvágó vagy zsebszerszám).' };
    const fx = skillFx(p);
    let meat = sk.meat[1];
    if (['hunting_knife', 'forged_knife'].includes(baseKeyOf(knife.key))) meat += 1; // vadászkés, kovácsolt kés
    if (chance(fx.skinBonus)) meat += 1;               // Nyúzómester
    const out = [[sk.meat[0], meat]];
    if (sk.pelt) out.push([sk.pelt, 1]);
    if (sk.bones) out.push(['bones', sk.bones]);
    Object.entries(sk.extra || {}).forEach(([k, n]) => out.push([k, n]));
    let trophy = null;
    if (sk.trophy && Math.random() < sk.trophy[1] + (fx.trophyChance || 0)) { trophy = sk.trophy[0]; out.push([trophy, 1]); }
    // a kés kopik
    let wearNote = '';
    if (knife.equipped) { const n = !chance(fx.toolSave) && wearEquipment(p, 'melee', 1); if (n) wearNote = ' ' + n; }
    else if (knife.dur !== undefined && !chance(fx.toolSave)) { knife.dur -= 1; if (knife.dur <= 0) { p.inventory = p.inventory.filter(sl => sl !== knife); wearNote = ` Eltört: ${itemName(knife.key)}.`; } }
    const merged = []; out.forEach(([k, n]) => { const m = merged.find(x => x[0] === k); if (m) m[1] += n; else merged.push([k, n]); }); // pl. a tehén bőre egyben
    return { out: merged, trophy, wearNote };
}
// ami nem fér el: zsákban a játékos lába elé (30 percig ő és más is felveheti)
function dropAtPlayer(username, items, kind, opts) {
    const e = activePlayers[username];
    if (!e || e.lat === null || e.lat === undefined || !pvpHooks || !pvpHooks.dropBag) return false;
    items = items.map(it => (it.exp || !shelfMs(it.key) ? it : { ...it, exp: Date.now() + shelfMs(it.key) })); // a friss hús romlik a földön is
    pvpHooks.dropBag(username, 0, { lat: e.lat, lng: e.lng }, items, kind || 'hunt', opts).catch(err => console.error('Zsák hiba:', err.message));
    return true;
}
// v0.1.180: az eldobott tárgy 10 percig a földön marad egy zsákban (véletlen eldobás ellen; bárki felveheti a közelben)
const DROP_KEEP_MS = 10 * 60000;
// v0.1.180: eldobás naplózása (mit, és a földre került-e)
const logDrop = (who, items, onGround) => { try { Admin.logEvent('item_drop', who, { what: items.map(s => `${(itemDatabase[s.key] || {}).name || s.key}${s.count > 1 ? ' ×' + s.count : ''}`).join(', ').slice(0, 300), n: items.length, ground: !!onGround }); } catch (e) { /* */ } };
const groundCopy = (s, count) => ({ key: s.key, count, ...(s.dur !== undefined ? { dur: s.dur } : {}), ...(s.exp ? { exp: s.exp } : {}), ...(s.kg ? { kg: s.kg } : {}) });
// Súlyos tárgyból (hal) egy darab kivétele: index szerint, különben a legkönnyebb / legnehezebb; visszaadja a súlyát
function takeKgSlot(p, key, index, heaviest) {
    let i = Number.isInteger(index) && p.inventory[index] && p.inventory[index].key === key ? index : -1;
    if (i < 0) p.inventory.forEach((s, j) => {
        if (s.key !== key) return;
        if (i < 0) { i = j; return; }
        const a = SurvivalStats.slotWeight(s, itemDatabase[key]), b = SurvivalStats.slotWeight(p.inventory[i], itemDatabase[key]);
        if (heaviest ? a > b : a < b) i = j;
    });
    if (i < 0) return null;
    const kg = SurvivalStats.slotWeight({ ...p.inventory[i], count: 1 }, itemDatabase[key]);
    const slot = p.inventory[i];
    slot.count -= 1;
    if (slot.count <= 0) p.inventory.splice(i, 1);
    return kg;
}

// Belefér-e a jelenlegi leltár (csere vagy levétel után)? null, 'slots' vagy 'weight'
function capacityProblem(p) {
    const stats = playerStats(p);
    if (stats.used > stats.slots) return 'slots';
    if (stats.weight > stats.weightHardCap + 1e-9) return 'weight';
    return null;
}

// A fáradtságot a játékos "Energia"-ként látja (100-ról fogy), ezért annak előjele fordított
const EFFECT_LABELS = { hunger: 'Étel', thirst: 'Víz', hp: 'Élet', fatigue: 'Energia' };
function describeChanges(changes) {
    return Object.entries(changes)
        .map(([key, raw]) => {
            const value = key === 'fatigue' ? -raw : raw;
            return `${value > 0 ? '+' : ''}${Math.round(value)} ${EFFECT_LABELS[key]}`;
        })
        .join(', ');
}

const CAPACITY_MESSAGES = {
    slots: 'A hátizsákod tele van!',
    weight: 'Túl nehéz! Ennyit már nem bírsz el.',
    cart: 'Ez túl nagy ahhoz, hogy kézben vidd: Kézikocsi vagy Talicska kell hozzá (legyen nálad).',
    unknown: 'Ismeretlen tárgy!'
};

// A játékos csapatának bónuszai (v0.1.69): { xp, loot, needs, discount } százalékban. p.__user-t a withPlayer teszi rá (nem mentődik).
const NO_TEAM_PERKS = { xp: 0, loot: 0, needs: 0, discount: 0, fatigue: 0, base: null };
function teamPerks(who) {
    const u = typeof who === 'string' ? who : who && who.__user;
    try { return (u && socialHooks && socialHooks.teams && socialHooks.teams.perks) ? socialHooks.teams.perks(u) : NO_TEAM_PERKS; } catch (e) { return NO_TEAM_PERKS; }
}
const teamPrice = (who, cost) => Math.max(1, Math.round(cost * (1 - (teamPerks(who).discount || 0) / 100)));

// XP jóváírása (több szintlépés is lehet egyszerre). Szintlépéskor teljes gyógyulás.
let xpGot = 0; // v0.1.220: a legutóbbi grantXp ténylegesen jóváírt XP-je (eventszorzóval, csapatbónusszal) – az üzenetekben ezt írjuk ki
function grantXp(p, amount, raw) {
    // event (pl. dupla XP hétvége): az admin oldalon állítható szorzó; az admin ajándéka (raw) nem szorzódik
    if (!raw) amount = Math.round(amount * Admin.xpMultiplier() * (1 + (teamPerks(p).xp || 0) / 100)); // + csapat XP bónusz (v0.1.69)
    if (!raw && portyaHooks && p.__user) { const m = portyaHooks.xpMult(p.__user); if (m > 1) { const extra = Math.round(amount * (m - 1)); amount += extra; portyaHooks.noteBonus(p.__user, extra); } } // v0.1.232: portya
    xpGot = amount;
    if (!raw && p.stats) { // összes valaha szerzett XP (v0.1.24); a régieknél a jelenlegi szintből indul
        p.stats.xpTotal = Math.max(p.stats.xpTotal || 0, SurvivalSeason.xpForLevel(p.level) + (p.xp || 0)) + amount;
    }
    p.xp += amount;
    if (!raw) seasonAdd(p, 'xp', amount); // a szezonpont = a hónapban szerzett XP (az admin ajándéka nem számít)
    let levels = 0;
    while (p.xp >= p.level * 100) {
        p.xp -= p.level * 100;
        p.level += 1;
        levels += 1;
    }
    if (levels > 0) p.hp = playerStats(p).maxHp;
    return levels;
}

// Fáradtság növelése: a felszerelés (pl. harci bakancs) és a túlsúly szorzójával
function addFatigue(p, amount) {
    const stats = playerStats(p);
    const pub = num(p.pubUntil, 0) > Date.now() && amount > 0 ? 0.5 : 1; // kocsmai ital: fele annyi fáradás (v0.1.60)
    const team = amount > 0 ? 1 - (teamPerks(p).fatigue || 0) / 100 : 1; // Edzett csapat (csapat-képességfa, v0.1.71)
    p.fatigue = clamp(p.fatigue + amount * stats.fatigueRate * stats.overweightMultiplier * pub * team, 0, 100);
}

// Pihenés: 100%-ról 0-ra FATIGUE_FULL_REST_MINUTES alatt
function restFatigue(p, ms) {
    if (ms > 0) p.fatigue = clamp(p.fatigue - ms * REST_PER_MS * (1 + (skillFx(p).restPct || 0)) * Math.max(0.3, 1 + SurvivalStats.buffSum(p, 'rest')), 0, 100);
}

// Két GPS pont távolsága méterben (haversine)
function distanceMeters(a, b) {
    const R = 6371000;
    const toRad = d => d * Math.PI / 180;
    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
}

// --- TÚLÉLÉS: ms ezredmásodpercnyi online idő hatása ---
// Az éhség és a szomjúság időarányosan fogy. Ha valamelyik 0, a karakter a max HP-ja ARÁNYÁBAN sebződik
// (így a ~40 / ~20 perc mindenkire igaz, páncéltól függetlenül). Ha mindkettő 80% fölött van, lassan gyógyul.
function applySurvival(p, ms) {
    const minutes = Math.max(0, ms) / 60000;
    const maxHp = playerStats(p).maxHp;
    const bNeeds = SurvivalStats.buffSum(p, 'needs'), bRegen = SurvivalStats.buffSum(p, 'regen'); // étel- és szerhatás (v0.1.92–93)
    const needs = (1 - Math.min(0.5, skillFx(p).needSave || 0)) * (1 - (teamPerks(p).needs || 0) / 100) * (1 - Math.max(-0.3, Math.min(0.3, bNeeds))); // Takarékos szervezet (Túlélő) + csapat Lakoma (v0.1.69)
    p.hunger = clamp(p.hunger - needs * minutes * 100 / config.HUNGER_FULL_MINUTES, 0, 100);
    p.thirst = clamp(p.thirst - needs * minutes * 100 / config.THIRST_FULL_MINUTES, 0, 100);

    const emptyBars = (p.hunger <= 0 ? 1 : 0) + (p.thirst <= 0 ? 1 : 0);
    if (emptyBars > 0) {
        const starveMinutes = emptyBars === 2 ? config.STARVE_BOTH_MINUTES : config.STARVE_ONE_MINUTES;
        p.hp = clamp(p.hp - minutes * maxHp / starveMinutes, 0, maxHp);
    } else if (p.hunger > config.REGEN_ABOVE_PERCENT && p.thirst > config.REGEN_ABOVE_PERCENT) {
        p.hp = clamp(p.hp + Math.max(0.2, 1 + bRegen) * minutes * maxHp / config.REGEN_FULL_MINUTES, 0, maxHp);
    }
    // Sebgyógyulás (Túlélő): óránként +N élet, ha nem éhezel / szomjazol, és nem harcolsz
    const regen = skillFx(p).regen;
    if (regen && emptyBars === 0 && !p.combat && !p.dead && p.hp > 0) p.hp = clamp(p.hp + regen * minutes / 60, 0, maxHp);
    return { critical: emptyBars > 0 };
}

// Egyszeri figyelmeztetés, amikor az éhség / szomjúság a küszöb alá esik (újra, ha előtte fölé ment)
function collectWarnings(entry, p) {
    const warnings = [];
    entry.warned = entry.warned || {};
    ['hunger', 'thirst'].forEach(key => {
        if (p[key] < config.WARN_BELOW_PERCENT) {
            if (!entry.warned[key]) warnings.push(key);
            entry.warned[key] = true;
        } else {
            entry.warned[key] = false;
        }
    });
    return warnings;
}

// --- FÉNYFORRÁSOK FOGYÁSA (éjszaka, online) ---
// A fény percben fogy. A lemerült lámpába a játékos teszi be kézzel az elemet / olajat, vagy powerbankkal tölti fel
// (refuel_light) – automatikus csere nincs (v0.1.19). A fáklya, gyertya elég.
// Lámpa feltöltése: 'fuel' = elem / lámpaolaj (1 db), 'power_bank' = a powerbank 1 töltése (csak elemes lámpa)
function refuelLight(p, index, how) {
    const lamp = p.inventory[index];
    const item = lamp && itemDatabase[lamp.key];
    if (!item || !item.light || !item.light.fuel) return { error: 'Ezt nem lehet feltölteni.' };
    const full = item.durability;
    const cur = lamp.dur === undefined ? full : num(lamp.dur, 0);
    if (cur >= full - 0.5) return { error: `${item.name}: tele van.` };
    if (how === 'power_bank') {
        if (item.light.fuel !== 'aa_batteries') return { error: 'A powerbank csak elemes lámpát tud tölteni.' };
        const bank = mostWorn(p, 'power_bank', s => s.dur === undefined || s.dur > 0); // a legjobban lemerült powerbank előbb
        if (!bank) return { error: 'Nincs nálad feltöltött powerbank.' };
        lamp.dur = full;
        bank.dur = (bank.dur === undefined ? itemDatabase.power_bank.durability : bank.dur) - 1;
        let msg = `🔋 A powerbank feltöltötte: ${item.name}.`;
        if (bank.dur <= 0) { p.inventory = p.inventory.filter(s => s !== bank); msg += ` Elhasználódott: ${itemDatabase.power_bank.name}.`; }
        return { message: msg };
    }
    const fuel = itemDatabase[item.light.fuel];
    if (!removeItem(p, item.light.fuel, 1)) return { error: `Nincs nálad ${fuel ? fuel.name : 'töltet'}.` };
    lamp.dur = full;
    return { message: `${fuel.name} került ebbe: ${item.name}.` };
}

function burnLight(p, minutes) {
    const notices = [];
    let remaining = minutes;
    let guard = 0;
    while (remaining > 1e-9 && guard++ < 20) {
        const light = SurvivalStats.findUsableLight(p.inventory, itemDatabase);
        if (!light) {
            notices.push('Nincs működő fényforrásod, sötétben vagy.');
            break;
        }
        const { slot, item } = light;
        if (slot.dur === undefined) slot.dur = item.durability; // stackelt gyertya / jelzőfény: a legfelső darab még ép
        const use = Math.min(remaining, slot.dur);
        slot.dur = Math.round((slot.dur - use) * 1000) / 1000;
        remaining -= use;
        if (slot.dur <= 0) {
            if (!item.light.fuel) {
                // fogyó fény: a köteg következő darabja jön (gyertya, jelzőfény), az utolsó után eltűnik
                if (slot.count > 1) { slot.count -= 1; delete slot.dur; }
                else p.inventory = p.inventory.filter(s => s !== slot);
                notices.push(`Elégett: ${item.name}.`);
            } else {
                slot.dur = 0;
                const hasFuel = p.inventory.some(x => x.key === item.light.fuel) || (item.light.fuel === 'aa_batteries' && p.inventory.some(x => x.key === 'power_bank'));
                notices.push(`Lemerült: ${item.name}.${hasFuel ? ' Koppints rá a hátizsákban, és tegyél bele újat!' : ''}`);
            }
        }
    }
    // A "sötétben vagy" üzenet csak akkor kell, ha közben fogyott el az utolsó fény
    return notices.length === 1 && notices[0].startsWith('Nincs') && minutes === remaining ? [] : notices;
}

// --- SZERVER OLDALI TÚLÉLÉSI CIKLUS ---
// A tényleg eltelt időt számoljuk (nem fix lépést), így a tick késése nem torzítja az ütemet.
const TICK_MS = 40000;
// v0.1.162: MAGÁRA HAGYOTT HARC – 60 perc tétlenség után menekülésként zárul (belépéskor, és 5 percenként az online játékosoknál)
function staleCombatOff(p, username, now) {
    if (!p.combat || p.dead) return null;
    const c = p.combat, last = Number(c.lastAt || c.startedAt || 0);
    if (!last || now - last <= config.COMBAT_STALE_MINUTES * 60000) return null;
    p.combat = null;
    if (!c.guard && !c.roam && !c.hunt && c.buildingId) { if (!p.dangerUntil || typeof p.dangerUntil !== 'object') p.dangerUntil = {}; p.dangerUntil[c.buildingId] = now + config.FLEE_LOCK_MINUTES * 60000; }
    Admin.logEvent('combat_stale', username, { e: (c.enemy && c.enemy.key) || '', min: Math.round((now - last) / 60000) });
    return c;
}
async function staleCombatAfter(username, c) {
    const nm = (c.enemy && c.enemy.name) || 'az ellenfél';
    const ent = activePlayers[username]; if (ent && ent.socketId) io.to(ent.socketId).emit('player_notice', { message: `A harcot több mint ${config.COMBAT_STALE_MINUTES} perce magára hagytad, ezért elmenekültél: ${nm} ${c.guard ? 'ott maradt a zsákodnál' : 'lemaradt mögötted'}.` });
    try {
        if (c.guard && pvpHooks && pvpHooks.bagGuard) await pvpHooks.bagGuard(c.guard, c.enemy ? c.enemy.hp : null);
        else if (!c.roam && !c.hunt && c.buildingId && await releaseBuildingLock(c.buildingId, username, c.lockedUntil)) io.emit('building_looted_update', { id: c.buildingId, looted: false, lockedUntil: 0 });
    } catch (e) { /* nem gond */ }
}
setInterval(() => {
    const now = Date.now();
    for (const username in activePlayers) {
        let gone = null;
        withPlayer(username, (p) => { gone = staleCombatOff(p, username, now); return gone ? {} : { save: false }; })
            .then(r => { if (gone) { if (r && r.p) sendPlayerState(username, r.p); staleCombatAfter(username, gone); } }).catch(() => { });
    }
}, 5 * 60000);
setInterval(() => {
    const now = Date.now();
    for (const username in activePlayers) {
        const entry = activePlayers[username];
        const dt = now - (entry.lastTickAt || now);
        entry.lastTickAt = now;

        withPlayer(username, (p) => {
            if (p.dead) return { save: false, skip: true }; // halott karakterrel már nem történik semmi

            const { critical } = Admin.inAdminPanel(username) || Admin.isStaffName(username) ? { critical: false } : applySurvival(p, dt); // v0.1.154: admin panelben nem fogy az étel és a víz; v0.1.180: a stáb fiókjainál soha

            // v0.1.139: otthon van-e (a fekhelyes menedéknél) – kilépéskor ez dönti el, gyógyul-e offline
            let hs = homeShelterOf(p, username); // v0.1.142: lakótársként a közös menedék fekhelye
            // v0.1.169: a rejtekház ágya (1-es szintű fekhely), ha ott vagy és nem a menedékednél
            if (p.safehouse && entry.lat !== null && distanceMeters(entry, p.safehouse) <= 30 && !(hs && SurvivalShelter.level(hs, 'bed') >= 1 && homeDistance(entry, hs) <= SurvivalShelter.RANGE_METERS))
                hs = { lat: p.safehouse.lat, lng: p.safehouse.lng, levels: { bed: 1 }, safehouse: true };
            const bedLv = SurvivalShelter.level(hs, 'bed');
            p.homeBed = bedLv >= 1 && entry.lat !== null && (hs.safehouse ? distanceMeters(entry, hs) <= 30 : homeDistance(entry, hs) <= SurvivalShelter.RANGE_METERS) ? bedLv : 0;
            // Online pihenés: ha a játékos legalább REST_IDLE_MINUTES óta egy helyben van
            if (now - entry.lastMovedAt >= config.REST_IDLE_MINUTES * 60 * 1000) {
                // a menedék fekhelye mellett gyorsabban (v0.1.12)
                // (pihenéskor a telefon gyakran nem küld friss GPS-t, ezért az utolsó ismert hely számít)
                const onBed = SurvivalShelter.level(hs, 'bed') >= 1 && entry.lat !== null
                    && (hs.safehouse ? distanceMeters(entry, hs) <= 30 : homeDistance(entry, hs) <= SurvivalShelter.RANGE_METERS);
                const gen = onBed && SurvivalShelter.level(hs, 'generator') >= 1;
                const bag = !onBed && hasItem(p, 'sleeping_bag') ? 1.5 : 1; // hálózsák a szabadban (v0.1.35)
                const bedR = SurvivalShelter.bedRest(hs);
                const stove = onBed && stoveWarm(p, hs, now) ? SurvivalShelter.STOVE_REST : 1; // v0.1.153: fűtött kályha
                restFatigue(p, dt * stove * (gen ? Math.max(SurvivalShelter.GENERATOR_REST_MULTIPLIER, bedR * 1.5) : onBed ? bedR : bag));
                // v0.1.139: a fekhely az életet is tölti (elég, ha nem éhezel / szomjazol; a rendes gyógyulás fölött)
                if (onBed && !p.combat && !p.dead && p.hunger > 0 && p.thirst > 0) {
                    const maxHp = playerStats(p).maxHp, natural = p.hunger > config.REGEN_ABOVE_PERCENT && p.thirst > config.REGEN_ABOVE_PERCENT ? 1 : 0;
                    const extra = Math.max(0, SurvivalShelter.bedHeal(hs) * stove - natural);
                    if (extra > 0) p.hp = clamp(p.hp + extra * (dt / 60000) * maxHp / config.REGEN_FULL_MINUTES, 0, maxHp);
                }
            }
            // csapatbázis gyengélkedője (v0.1.71): a bázison gyorsabban gyógyulsz és pihensz (a többlet a rendes ütem felett)
            const tb = teamPerks(username).base;
            if (tb && tb.heal > 1 && entry.lat !== null && !p.combat && distanceMeters(entry, tb) <= SurvivalTeamBase.RANGE + 10) {
                const extra = tb.heal - 1, maxHp = playerStats(p).maxHp;
                if (p.hunger > 0 && p.thirst > 0) p.hp = clamp(p.hp + extra * (dt / 60000) * maxHp / config.REGEN_FULL_MINUTES, 0, maxHp);
                if (now - entry.lastMovedAt >= config.REST_IDLE_MINUTES * 60 * 1000) restFatigue(p, dt * extra);
            }

            // Éjszaka (a játékos helyén) ég a fényforrás
            let notices = [];
            if (entry.lat !== null && !p.lightOff && SurvivalSun.isNight(entry.lat, entry.lng, new Date(now)) && !(p.equipment && p.equipment.helmet === 'night_vision')) notices = burnLight(p, dt / 60000); // v0.1.164: lekapcsolva nem fogy // v0.1.148: éjjellátóval nem fogy a lámpa

            // esővízgyűjtő: 6 óránként egy palack víz a raktárba (v0.1.34)
            if (p.shelter && SurvivalShelter.level(p.shelter, 'rain') >= 1) {
                p.shelter.rainAt = p.shelter.rainAt || now;
                while (now - p.shelter.rainAt >= SurvivalShelter.RAIN_EVERY_MS) {
                    p.shelter.rainAt += SurvivalShelter.RAIN_EVERY_MS;
                    const stash = p.shelter.stash = p.shelter.stash || [];
                    const waiting = stash.filter(s => s.key === 'water_bottle').reduce((a, s) => a + s.count, 0);
                    if (waiting < SurvivalShelter.RAIN_MAX && stash.length < SurvivalShelter.stashSlots(p.shelter)) stash.push({ key: 'water_bottle', count: 1 });
                }
            }

            p.lastSeen = now;
            return { critical, warnings: collectWarnings(entry, p), notices };
        }).then(r => {
            if (!r || r.result.skip) return;
            sendPlayerState(username, r.p, { critical: r.result.critical, warnings: r.result.warnings, notices: r.result.notices });
            sendNearby(username); // időnként frissül a közeli játékosok listája (pl. ha leszáll az éj)
        }).catch(err => console.error("Hiba a szerver oldali túlélési tick során:", err));
    }
}, TICK_MS);

// ===================== ÉPÜLETEK: KÖZÖS (GLOBÁLIS) ÁLLAPOT =====================
// Minden épület egy dokumentum: a típusát és helyét a SZERVER kérdezi le az OSM-ből (a kliensnek nem hiszünk),
// a zár (lockedUntil) pedig mindenkire érvényes.
const buildingSchema = new mongoose.Schema({
    _id: { type: String },                 // pl. 'osm_n123456' vagy 'osm_w98765'
    type: { type: String },                // épülettípus (buildings.js)
    name: { type: String },
    lat: { type: Number },
    bounds: { type: mongoose.Schema.Types.Mixed, default: null }, // befoglaló téglalap (nagy létesítményeknél a széltől mérünk)
    site: { type: mongoose.Schema.Types.Mixed, default: null },   // v0.1.164: a bekerített telep körvonala (a kerítéstől mérünk)
    lng: { type: Number },
    lockedUntil: { type: Number, default: 0 },
    lastLootedBy: { type: String, default: null },
    cache: { type: mongoose.Schema.Types.Mixed, default: null }, // otthagyott zsákmány: { owner, items, until, visitors }
    fetchedAt: { type: Number },
    owner: { type: String, default: null } // v0.1.146: a játékos által lerakott „Saját ház” gazdája
});
const BuildingModel = mongoose.model('SurvivalBuilding', buildingSchema);
// ===== SAJÁT HÁZ (v0.1.146): ahol az OSM-ben nincs épület, a játékos lerakhatja a házát (csak menedéknek) =====
const OWN_HOUSE_TYPE = 'Saját ház';
const OWN_HOUSE_FREE_M = 30;     // ennyi méteren belül nem lehet más épület
const OWN_HOUSE_MAX_ACC = 35;    // ennél pontatlanabb GPS-sel nem lehet lerakni
const customHouses = new Map();  // id -> épület (mindig a memóriában, a környék betöltéséhez)
BuildingModel.find({ type: OWN_HOUSE_TYPE }).lean().then(list => list.forEach(d => {
    if (typeof d.lat === 'number') customHouses.set(d._id, { id: d._id, type: d.type, name: d.name, lat: d.lat, lng: d.lng, bounds: d.bounds || null, owner: d.owner || null });
})).catch(e => console.error('Saját házak betöltése:', e.message));
const ownHouseId = () => 'osm_n9' + String(Date.now()).slice(-10) + String(Math.floor(Math.random() * 10000)).padStart(4, '0'); // 15 jegy: valódi OSM pontnak nem lehet ilyen
function customHousesIn(cellId) { const out = []; customHouses.forEach(b => { if (SurvivalBuildings.cellOf(b.lat, b.lng) === cellId) out.push(b); }); return out; }

// ===== KARÁCSONYFÁK (v0.1.19): minden településen egy közös fa (OSM place pont) =====
const treeSchema = new mongoose.Schema({
    _id: { type: String },          // 'place_n123'
    name: String, place: String, lat: Number, lng: Number, cell: { type: String, index: true }, hall: String, square: Boolean, // hall: a városháza (vagy square = true esetén a főtér) neve, ahol a fa áll (v0.1.74)
    points: { type: Number, default: 0 }, hung: { type: Number, default: 0 },
    ornaments: { type: mongoose.Schema.Types.Mixed, default: {} },   // díszkulcs -> darab
    contributors: { type: mongoose.Schema.Types.Mixed, default: {} }, // név -> pont
    updatedAt: Number
});
const TreeModel = mongoose.models.SurvivalTree || mongoose.model('SurvivalTree', treeSchema);
const TREE_CELL_DEG = 0.2;
const treeCellOf = (lat, lng) => `${Math.floor(lat / TREE_CELL_DEG)}:${Math.floor(lng / TREE_CELL_DEG)}`;
const treeCells = new Map(); // cella -> { at, ids:[] } (memória: mikor kérdeztük le az OSM-et)
async function treeCellLoad(cell) {
    const c = treeCells.get(cell);
    if (c && (c.pending || Date.now() - c.at < 24 * 3600000)) return c.pending || null;
    const [a, b] = cell.split(':').map(Number);
    const S = a * TREE_CELL_DEG, W = b * TREE_CELL_DEG, N = S + TREE_CELL_DEG, E = W + TREE_CELL_DEG;
    const run = (async () => {
        try {
            const bbox = [S, W, N, E].map(v => v.toFixed(5)).join(',');
            // v0.1.74: a fa a település városházájánál / polgármesteri hivatalánál áll (ha van ilyen a térképen), különben a település pontján
            const M = 0.03, bbox2 = [S - M, W - M, N + M, E + M].map(v => v.toFixed(5)).join(',');
            const json = await overpassQuery(`[out:json][timeout:25];(node[place~"^(${SurvivalWinter.PLACE_TYPES.join('|')})$"][name](${bbox});nwr[amenity=townhall](${bbox2});nwr[place=square][name](${bbox2});way[highway=pedestrian][area=yes][name~"tér|Tér"](${bbox2}););out center;`, config.AREA_OVERPASS_TIMEOUT_MS);
            const places = json.elements.filter(el => el.type === 'node' && el.tags && SurvivalWinter.PLACE_TYPES.includes(el.tags.place) && el.tags.name
                && el.lat >= S && el.lat < N && el.lon >= W && el.lon < E);
            const halls = json.elements.filter(el => el.tags && el.tags.amenity === 'townhall').map(el => ({ lat: el.lat !== undefined ? el.lat : el.center && el.center.lat, lng: el.lon !== undefined ? el.lon : el.center && el.center.lon, name: el.tags.name || '' }))
                .filter(h => isFinite(h.lat) && isFinite(h.lng) && !/rendőr|bíróság|kormányablak|okmány/i.test(h.name));
            // főterek (ha nincs városháza): OSM place=square, vagy „tér” nevű sétálóövezet; a „Fő tér” / „Főtér” nevű az első
            const squares = json.elements.filter(el => el.tags && (el.tags.place === 'square' || el.tags.highway === 'pedestrian')).map(el => ({ lat: el.lat !== undefined ? el.lat : el.center && el.center.lat, lng: el.lon !== undefined ? el.lon : el.center && el.center.lon, name: el.tags.name || '', main: /^f[őo]\s?t[ée]r\b|^f[őo]t[ée]r/i.test(el.tags.name || '') }))
                .filter(q => isFinite(q.lat) && isFinite(q.lng));
            const HALL_R = { city: 3000, town: 1800, village: 1200, suburb: 1000, quarter: 800, neighbourhood: 600, hamlet: 600 };
            // a legközelebbi hely a listából, ami ehhez a településhez tartozik (nem egy másikhoz közelebb, pl. városrész és város)
            const nearestOf = (el, list, r, rank) => {
                let best = null, bd = Infinity;
                for (const h of list) {
                    const d = SurvivalBuildings.haversine(el.lat, el.lon, h.lat, h.lng); if (d > r) continue;
                    // v0.1.121: egy település fáját csak egy másik település (nem a saját városrésze) viheti el
                    const closer = places.some(o => o !== el && (!SurvivalWinter.isTree(el.tags.place) || SurvivalWinter.isTree(o.tags.place)) && SurvivalBuildings.haversine(o.lat, o.lon, h.lat, h.lng) < d);
                    const score = d - (rank ? rank(h) : 0);
                    if (!closer && score < bd) { best = h; bd = score; }
                }
                return best;
            };
            const spot = (el) => {
                const r = HALL_R[el.tags.place] || 1000;
                const hall = nearestOf(el, halls, r);
                if (hall) {
                    // a fa a hivatal előtt áll: 15 méterrel a település pontja felé, hogy a két jelölő ne takarja egymást
                    const d = SurvivalBuildings.haversine(el.lat, el.lon, hall.lat, hall.lng), k = d > 1 ? Math.min(1, 15 / d) : 0;
                    return { lat: hall.lat + (el.lat - hall.lat) * k, lng: hall.lng + (el.lon - hall.lng) * k, hall: hall.name || 'Városháza' };
                }
                // nincs városháza: a főtér (a „Fő tér” nevű előnyben, mintha 2 km-rel közelebb lenne)
                const sq = nearestOf(el, squares, r, (q) => (q.main ? 2000 : 0));
                if (sq) return { lat: sq.lat, lng: sq.lng, hall: sq.name || 'Főtér', square: true };
                return { lat: el.lat, lng: el.lon, hall: null };
            };
            if (places.length) await TreeModel.bulkWrite(places.map(el => { const sp = spot(el); return { updateOne: {
                filter: { _id: 'place_n' + el.id },
                update: { $set: { name: String(el.tags.name).slice(0, 60), place: el.tags.place, lat: sp.lat, lng: sp.lng, hall: sp.hall ? String(sp.hall).slice(0, 80) : null, square: !!sp.square, cell }, $setOnInsert: { points: 0, hung: 0, ornaments: {}, contributors: {}, updatedAt: Date.now() } },
                upsert: true } }; }));
            treeCells.set(cell, { at: Date.now() });
        } catch (e) { treeCells.set(cell, { at: Date.now() - 23 * 3600000 }); } // hiba: egy óra múlva újra próbáljuk
    })();
    treeCells.set(cell, { at: Date.now(), pending: run });
    await run;
}
async function treesNear(lat, lng, withSuburbs) { // withSuburbs: a városrészek is (település-küldetés); különben csak a fák

    const km = SurvivalWinter.NEAR_KM, dLat = km / 111, dLng = km / (111 * Math.cos(lat * Math.PI / 180));
    const cells = new Set();
    for (const y of [lat - dLat, lat, lat + dLat]) for (const x of [lng - dLng, lng, lng + dLng]) cells.add(treeCellOf(y, x));
    await Promise.all([...cells].map(treeCellLoad));
    const list = [];
    for (const cell of cells) list.push(...await TreeModel.find({ cell }).lean());
    return list.filter(t => (withSuburbs ? t.place !== 'district' : treeOk(t)) && SurvivalBuildings.distanceToBuilding({ lat, lng }, t) <= km * 1000);
}
// ===== BUDAPESTI KERÜLETI FÁK (v0.1.121): a 23 kerület mindegyikében egy fa a kerületi polgármesteri hivatal előtt =====
// A kerülethatárokat és a hivatalokat az OSM-ből kérdezzük le (indításkor; hiba esetén óránként újra). Amíg nincs meg legalább 20 kerület,
// a közös „Budapest” fa marad, utána az rejtve van (bpSplit).
const BP_NICK = { I: 'Budavár', III: 'Óbuda-Békásmegyer', IV: 'Újpest', V: 'Belváros-Lipótváros', VI: 'Terézváros', VII: 'Erzsébetváros', VIII: 'Józsefváros',
    IX: 'Ferencváros', X: 'Kőbánya', XI: 'Újbuda', XII: 'Hegyvidék', XIV: 'Zugló', XVII: 'Rákosmente', XVIII: 'Pestszentlőrinc-Pestszentimre', XIX: 'Kispest',
    XX: 'Pesterzsébet', XXI: 'Csepel', XXII: 'Budafok-Tétény', XXIII: 'Soroksár' };
const BP_ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI', 'XXII', 'XXIII'];
let bpSplit = false, bpTries = 0;
const isBudapestCityTree = (t) => t && t.place === 'city' && /^budapest$/i.test(String(t.name || '').trim());
// karácsonyfa-e (a városrész nem; a közös Budapest fa sem, ha már megvannak a kerületi fák)
const treeOk = (t) => !!t && SurvivalWinter.isTree(t.place) && !(bpSplit && isBudapestCityTree(t));
// v0.2: a Fagyos Csend vége (winterend.js)
// v0.2: FELDERÍTŐ DRÓN (drone.js)
const droneMod = require('./drone').setup({
    withPlayer: (u, fn) => withPlayer(u, fn), getBuilding: (id) => getBuilding(id), currentLock: (id) => currentLock(id),
    rollFor: (p, b, x) => rollBuildingLoot(b, 1, { ...skillFx(p), lucky: hasItem(p, 'chimney_sweep') || hasItem(p, 'rabbit_foot') || hasItem(p, 'zx_patko'), nyTest: !!(x && x.nyTest && x.nyTest()), teamLoot: (teamPerks(p).loot || 0) / 100, repeat: lootRepeat(p, b.id), level: lvlOf(p), rz: !!(redzoneHooks && redzoneHooks.buildingEffect(b)) }),
    activePlayers, itemDatabase, SurvivalSun, SurvivalBuildings, sendPlayerState: (...a) => sendPlayerState(...a), hasItem: (p, k) => hasItem(p, k),
    atOwnShelter: (u, p) => !!(p.shelter && atShelter(activePlayers[u], p.shelter).ok), inRedZone: (b) => !!(redzoneHooks && redzoneHooks.buildingEffect(b)),
    roamersNear: (u, lat, lng, r) => ((roamers.get(u) || {}).list || []).filter(x => distanceMeters({ lat, lng }, x) <= r).map(x => ({ lat: x.lat, lng: x.lng, key: x.key })),
    distM: (a, b, c, d) => distanceMeters({ lat: a, lng: b }, { lat: c, lng: d }), logEvent: (...a) => Admin.logEvent(...a) });
if (process.env.SG_TEST) global.__drone = droneMod;
const winterEnd = require('./winterend').setup({ mongoose, TreeModel, Admin, SurvivalWinter, withPlayer: (u, fn) => withPlayer(u, fn), addItem: (...a) => addItem(...a), itemDatabase,
    queueNotice: (...a) => queueNotice(...a), sendPlayerState: (...a) => sendPlayerState(...a), activePlayers, treeOk, distanceMeters: (a, b) => distanceMeters(a, b),
    discordPost: (title, text) => require('./deploy').discordPost(title, text, 'events') });
if (process.env.SG_TEST) global.__winterEnd = winterEnd;
async function bpDistrictsLoad() {
    try {
        // v0.1.124: egyszerűbb, könnyű lekérdezés (a területenkénti foreach/map_to_area a térképszervereken időtúllépésbe futott):
        // a kerületek középpontja + az összes városháza Budapesten; a hivatal a nevében lévő kerületszám, vagy a legközelebbi kerület szerint kerül a helyére
        const json = await overpassQuery(`[out:json][timeout:40];rel[boundary=administrative][admin_level=9](47.33,18.92,47.62,19.34);out tags bb;nwr[amenity=townhall](47.34,18.92,47.62,19.34);out tags bb;`, 45000); // v0.1.128: 'out bb' (befoglaló téglalap), nem kell geometriát számolnia // v0.1.126: névszűrő (regex) nélkül, a kerületszámot a kód olvassa ki a névből
        const els = (json && json.elements) || [];
        const districts = [], halls = [];
        const ll = (el) => el.lat !== undefined ? { lat: el.lat, lng: el.lon }
            : el.bounds ? { lat: (el.bounds.minlat + el.bounds.maxlat) / 2, lng: (el.bounds.minlon + el.bounds.maxlon) / 2 }
            : { lat: el.center && el.center.lat, lng: el.center && el.center.lon };
        for (const el of els) {
            if (el.type === 'relation') {
                const m = /\b([IVXL]+)\.\s*ker[üu]let/i.exec((el.tags && el.tags.name) || '');
                const roman = m && m[1].toUpperCase();
                const d = roman && BP_ROMAN.includes(roman) ? { roman, ...ll(el), halls: [] } : null;
                if (d && isFinite(d.lat) && isFinite(d.lng) && !districts.some(x => x.roman === roman)) districts.push(d);
            } else if (el.tags && el.tags.amenity === 'townhall') {
                const h = { ...ll(el), name: el.tags.name || '' };
                if (isFinite(h.lat) && isFinite(h.lng) && !/rendőr|bíróság|kormányablak|okmány|kormányhivatal/i.test(h.name)) halls.push(h);
            }
        }
        halls.forEach(h => {
            const m = /\b([IVXL]+)\.\s*ker/i.exec(h.name);
            let d = m && districts.find(x => x.roman === m[1].toUpperCase());
            if (!d) { // név alapján nem megy: a legközelebbi kerületközéppont, ha 3 km-en belül
                let best = null, bd = 3000;
                districts.forEach(x => { const dist = SurvivalBuildings.haversine(x.lat, x.lng, h.lat, h.lng); if (dist < bd) { bd = dist; best = x; } });
                d = best;
            }
            if (d) d.halls.push(h);
        });
        if (districts.length < 20) throw new Error('csak ' + districts.length + ' kerület');
        const ops = districts.map(d => {
            const score = (h) => (new RegExp('\\b' + d.roman + '\\.\\s*ker', 'i').test(h.name) ? 4 : 0) + (/polgármesteri|önkormányzat|városháza/i.test(h.name) ? 2 : 0)
                - (/főpolgármester/i.test(h.name) ? 3 : 0) - SurvivalBuildings.haversine(d.lat, d.lng, h.lat, h.lng) / 5000;
            const hall = d.halls.sort((a, b) => score(b) - score(a))[0];
            let lat = d.lat, lng = d.lng;
            if (hall) { const dd = SurvivalBuildings.haversine(hall.lat, hall.lng, d.lat, d.lng), k = dd > 1 ? Math.min(1, 15 / dd) : 0; lat = hall.lat + (d.lat - hall.lat) * k; lng = hall.lng + (d.lng - hall.lng) * k; }
            const name = `${d.roman}. kerület` + (BP_NICK[d.roman] ? ` – ${BP_NICK[d.roman]}` : '');
            return { updateOne: { filter: { _id: 'bpker_' + d.roman },
                update: { $set: { name, place: 'district', lat, lng, hall: hall ? (String(hall.name).slice(0, 80) || 'Polgármesteri Hivatal') : null, square: false, cell: treeCellOf(lat, lng) },
                    $setOnInsert: { points: 0, hung: 0, ornaments: {}, contributors: {}, updatedAt: Date.now() } }, upsert: true } };
        });
        await TreeModel.bulkWrite(ops);
        bpSplit = true;
        console.log(`🎄 Budapesti kerületi fák betöltve: ${districts.length} kerület`);
    } catch (e) {
        bpSplit = (await TreeModel.countDocuments({ place: 'district' }).catch(() => 0)) >= 20; // a korábban betöltöttek megmaradnak
        if (bpSplit) return; // v0.1.129: a kerületi fák már megvannak az adatbázisban, nincs mit újrapróbálni (és ne kerüljön a hibák közé)
        console.error('Kerületi fák betöltése sikertelen (később újra):', e.message, e.message === 'OSM_UNAVAILABLE' ? '(' + overpassLastFail + ')' : '');
        bpTries = (bpTries || 0) + 1;
        setTimeout(bpDistrictsLoad, bpTries < 4 ? 15 * 60000 : 3600000); // v0.1.127: az első pár próbálkozás 15 percenként
    }
}
mongoose.connection.once('open', async () => {
    bpSplit = (await TreeModel.countDocuments({ place: 'district' }).catch(() => 0)) >= 20;
    if (!bpSplit) setTimeout(bpDistrictsLoad, 20000); // v0.1.129: ha egyszer már betöltődtek, újraindításkor nem kérdezzük le újra (a kerülethatárok nem változnak)
});
// PvP: a település főtere (a karácsonyfa helye, OSM place pont) r méteren belül? – biztonságos zóna (v0.1.26.3)
async function pvpSquareAt(pos, r) {
    const dLat = r / 111320, dLng = r / (111320 * Math.cos(pos.lat * Math.PI / 180));
    const cells = new Set();
    for (const y of [pos.lat - dLat, pos.lat + dLat]) for (const x of [pos.lng - dLng, pos.lng + dLng]) cells.add(treeCellOf(y, x));
    await Promise.all([...cells].map(c => treeCellLoad(c).catch(() => { })));
    const list = await TreeModel.find({ cell: { $in: [...cells] } }, { name: 1, lat: 1, lng: 1 }).lean();
    let best = null, bd = Infinity;
    for (const t of list) { const d = SurvivalBuildings.haversine(pos.lat, pos.lng, t.lat, t.lng); if (d <= r && d < bd) { best = t; bd = d; } }
    return best;
}
function treePublic(t, username) {
    // a stáb (tesztelés) nem kerül a nyilvános toplistába
    const contrib = Object.entries(t.contributors || {}).filter(([name]) => !Admin.isStaffName(name)).sort((a, b) => b[1] - a[1]);
    return { id: t._id, name: t.name, place: t.place, lat: t.lat, lng: t.lng, hall: t.hall || null, square: !!t.square, points: t.points || 0, hung: t.hung || 0,
        stage: SurvivalWinter.stageOf(t.points || 0, t.place), goal: SurvivalWinter.nextGoal(t.points || 0, t.place),
        top: contrib.slice(0, 5).map(([name, pts]) => ({ name, pts })), mine: username ? ((t.contributors || {})[username] || 0) : 0, ornaments: t.ornaments || {} };
}

// ===== HÉTVÉGI AJÁNDÉKVADÁSZAT (v0.1.19): csomagok az utcákon (OSM utcapontok), a memóriában =====
const STREET_CELL_DEG = 0.02;
const streetCells = new Map(); // cella -> { at, pts: [[lat, lng]...], pending }
async function streetPoints(lat, lng) {
    const cell = `${Math.floor(lat / STREET_CELL_DEG)}:${Math.floor(lng / STREET_CELL_DEG)}`;
    const c = streetCells.get(cell);
    if (c && c.pts && Date.now() - c.at < 7 * 24 * 3600000) return c.pts;
    if (c && c.pending) return c.pending;
    const [a, b] = cell.split(':').map(Number);
    const S = a * STREET_CELL_DEG, W = b * STREET_CELL_DEG, N = S + STREET_CELL_DEG, E = W + STREET_CELL_DEG;
    const pending = (async () => {
        try {
            const bbox = [S, W, N, E].map(v => v.toFixed(5)).join(',');
            const json = await overpassQuery(`[out:json][timeout:20][bbox:${bbox}];way[highway~"^(${SurvivalGifts.STREET_TYPES.join('|')})$"][access!=private];out geom;`, config.AREA_OVERPASS_TIMEOUT_MS);
            const pts = [];
            json.elements.forEach(el => {
                if (el.type !== 'way' || !el.tags || !SurvivalGifts.STREET_TYPES.includes(el.tags.highway) || el.tags.access === 'private' || !Array.isArray(el.geometry)) return;
                const minor = /^(track|path|footway|cycleway)$/.test(el.tags.highway) ? 1 : 0; // v0.1.253: földút, ösvény, kerékpárút (az erdő felismeréséhez)
                el.geometry.forEach(g => { if (g && isFinite(g.lat) && isFinite(g.lon) && pts.length < 8000) pts.push([g.lat, g.lon, minor]); });
            });
            streetCells.set(cell, { at: Date.now(), pts });
            return pts;
        } catch (e) { streetCells.delete(cell); return []; }
    })();
    streetCells.set(cell, { at: Date.now(), pending });
    return pending;
}
// A játékos körüli ~500 m-es négyzetet lefedő cellák utcapontjai (a cellahatár közelében a szomszéd cella is kell)
async function streetPointsAround(lat, lng) {
    const dLat = 0.005, dLng = 0.0075, cells = new Map();
    for (const y of [lat - dLat, lat + dLat]) for (const x of [lng - dLng, lng + dLng]) cells.set(`${Math.floor(y / STREET_CELL_DEG)}:${Math.floor(x / STREET_CELL_DEG)}`, [y, x]);
    const lists = await Promise.all([...cells.values()].map(([y, x]) => streetPoints(y, x)));
    return [].concat(...lists);
}
const gifts = new Map(); // id -> { id, lat, lng, kind, expiresAt, openedBy: [], taken }
let giftSeq = 0;
function giftsCleanup(now) { for (const [id, g] of gifts) if (g.expiresAt <= now || g.taken) gifts.delete(id); }

// ===== VADÁSZAT ÉS HORGÁSZAT (v0.1.42): zöld területek és vizek az OSM-ből, cellánként a memóriában =====
const NATURE_CELL_DEG = 0.02;
const natureCells = new Map(); // cella -> { at, green: [[lat,lng]...], water: [[lat,lng]...], pending }
function naturePoints(lat, lng) {
    const cell = `${Math.floor(lat / NATURE_CELL_DEG)}:${Math.floor(lng / NATURE_CELL_DEG)}`;
    const c = natureCells.get(cell);
    if (c && c.green && Date.now() - c.at < 7 * 24 * 3600000) return Promise.resolve(c);
    if (c && c.pending) return c.pending;
    const [a, b] = cell.split(':').map(Number);
    const bbox = [a * NATURE_CELL_DEG, b * NATURE_CELL_DEG, (a + 1) * NATURE_CELL_DEG, (b + 1) * NATURE_CELL_DEG].map(v => v.toFixed(5)).join(',');
    const pending = (async () => {
        try {
            const q = `[out:json][timeout:25][bbox:${bbox}];(way[landuse~"^(forest|meadow|grass|farmland|orchard|vineyard)$"];way[natural~"^(wood|scrub|grassland|heath|wetland)$"];way[leisure~"^(park|nature_reserve)$"];)->.g;.g out center;`
                + `(way[natural=water];way[waterway~"^(river|stream|canal)$"];way[landuse=reservoir];relation[natural=water];);out geom;`;
            const json = await overpassQuery(q, config.AREA_OVERPASS_TIMEOUT_MS);
            const green = [], water = [];
            const addLine = (geom) => {
                if (!Array.isArray(geom)) return;
                for (let i = 0; i < geom.length && water.length < 20000; i++) {
                    const g = geom[i]; if (!g || !isFinite(g.lat) || !isFinite(g.lon)) continue;
                    const prev = geom[i - 1];
                    if (prev && isFinite(prev.lat)) { // hosszú szakaszoknál közbülső pontok, hogy a part végig horgászható legyen
                        const d = distanceMeters({ lat: prev.lat, lng: prev.lon }, { lat: g.lat, lng: g.lon });
                        for (let k = 1; k < Math.min(40, Math.floor(d / 30)); k++) { const t = k / Math.floor(d / 30); water.push([prev.lat + (g.lat - prev.lat) * t, prev.lon + (g.lon - prev.lon) * t]); }
                    }
                    water.push([g.lat, g.lon]);
                }
            };
            // v0.1.162: kerti tó, medence, díszmedence nem horgászhely (a házak között megjelenő horog): csak a legalább ~600 m²-es állóvíz számít
            const NOT_FISHY = /^(pool|basin|reflecting_pool|wastewater|fountain|swimming_pool|lock|moat)$/;
            const areaM2 = (geom) => {
                if (!Array.isArray(geom) || geom.length < 4) return 0;
                const lat0 = geom[0].lat, ky = 111320, kx = 111320 * Math.cos(lat0 * Math.PI / 180);
                let a = 0; for (let i = 0; i < geom.length - 1; i++) a += (geom[i].lon * kx) * (geom[i + 1].lat * ky) - (geom[i + 1].lon * kx) * (geom[i].lat * ky);
                return Math.abs(a) / 2;
            };
            json.elements.forEach(el => {
                if (el.center && el.tags && !el.tags.waterway && el.tags.natural !== 'water' && el.tags.landuse !== 'reservoir') { if (green.length < 4000) green.push([el.center.lat, el.center.lon]); return; }
                const t = el.tags || {};
                if (NOT_FISHY.test(t.water || '') || t.leisure === 'swimming_pool' || t.amenity === 'fountain' || t.access === 'private') return;
                if (el.type === 'way' && !t.waterway && areaM2(el.geometry) < 600) return;
                if (el.type === 'way') addLine(el.geometry);
                else if (el.type === 'relation' && Array.isArray(el.members)) el.members.forEach(m => addLine(m.geometry));
            });
            const res = { at: Date.now(), green, water };
            natureCells.set(cell, res);
            return res;
        } catch (e) { natureCells.delete(cell); return { green: [], water: [] }; }
    })();
    natureCells.set(cell, { at: Date.now(), pending });
    return pending;
}
async function naturePointsAround(lat, lng) {
    const dLat = 0.005, dLng = 0.0075, cells = new Map();
    for (const y of [lat - dLat, lat + dLat]) for (const x of [lng - dLng, lng + dLng]) cells.set(`${Math.floor(y / NATURE_CELL_DEG)}:${Math.floor(x / NATURE_CELL_DEG)}`, [y, x]);
    const lists = await Promise.all([...cells.values()].map(([y, x]) => naturePoints(y, x)));
    return { green: [].concat(...lists.map(l => l.green || [])), water: [].concat(...lists.map(l => l.water || [])) };
}
const animals = new Map(); // játékos -> [{ id, kind, lat, lng, expiresAt }]
const ENCOUNTER_MULT = 1.5; // v0.1.151: az épületekben 50%-kal gyakrabban van ellenség (legfeljebb 60% esély)
const roamers = new Map(); // kóborló ellenségek (v0.1.103): játékos -> { list: [{ id, key, lat, lng, aggro, expiresAt }], next, ambushAt }
let roamerSeq = 0;
// VALÓDI IDŐJÁRÁS a hangokhoz (v0.1.104): Open-Meteo, 0,1 fokos cellánként 15 percig megjegyezve
const weatherCache = new Map();
async function weatherAt(lat, lng) {
    const k = (Math.round(lat * 10) / 10).toFixed(1) + ',' + (Math.round(lng * 10) / 10).toFixed(1);
    const c = weatherCache.get(k);
    if (c && Date.now() - c.at < 15 * 60000) return c.w;
    const [la, lo] = k.split(',');
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${la}&longitude=${lo}&current=precipitation,snowfall,snow_depth,weather_code,wind_speed_10m`, { signal: AbortSignal.timeout(6000) });
    const j = await res.json();
    const cur = (j && j.current) || {};
    const code = Number(cur.weather_code) || 0;
    const w = { rain: Math.max(0, Number(cur.precipitation) || 0) + ([51, 53, 55, 61, 63, 65, 80, 81, 82].includes(code) && !(Number(cur.precipitation) > 0) ? 0.3 : 0),
        snow: (Number(cur.snowfall) || 0) > 0 || [71, 73, 75, 77, 85, 86].includes(code), storm: code >= 95, wind: Math.max(0, Number(cur.wind_speed_10m) || 0), snowDepth: Math.max(0, Number(cur.snow_depth) || 0), code };
    if (w.snow) w.rain = 0; // havazásnál nincs esőkopogás
    if (weatherCache.size > 2000) weatherCache.delete(weatherCache.keys().next().value);
    weatherCache.set(k, { at: Date.now(), w });
    return w;
}
if (process.env.SG_TEST) global.__roamers = roamers;
// a kóborló ellenfél harca: a kiválasztott ellenség a játékos erejéhez igazítva (mint az épületekben)
function createRoamCombat(p, r, night) {
    const base = Combat.ENEMIES[r.key];
    const threat = Combat.levelThreat(p) + (night ? 1 : 0); // v0.2: vegyes rendszer – a szinthez igazodik (éjjel kicsit erősebb)
    const groups = night ? SurvivalRoamers.R.GROUPS_NIGHT : SurvivalRoamers.R.GROUPS_DAY;
    const sc = Combat.scaleEnemy(base, threat, base.night ? base.lvl : Combat.habitatTop({ groups }));
    const rzFx = r.zone && redzoneHooks ? redzoneHooks.pointEffect(r.lat, r.lng) : null; // v0.1.178: a vörös zóna szörnye
    if (rzFx) return { buildingId: 'roam:' + r.id, buildingName: 'a vörös zónában', buildingType: 'Utca', roam: true, roamId: r.id, zone: rzFx.zone, enemy: { ...redzoneHooks.zoneEnemy(p, { ...rzFx, minions: [r.key] }) }, round: 1, startedAt: Date.now() };
    return { buildingId: 'roam:' + r.id, buildingName: 'az utcán', buildingType: 'Utca', roam: true, roamId: r.id,
        enemy: (e => Object.assign(e, Combat.xpTag(p, itemDatabase, e)))({ key: r.key, name: sc.name, avatar: base.avatar, lvl: sc.lvl, hp: sc.hp, maxHp: sc.hp, dmg: sc.dmg, rank: sc.rank || undefined }),
        round: 1, startedAt: Date.now() };
}
// ===== HULLAZSÁK (v0.1.129) =====
// Halál után a holmid (viselt és hátizsák) egy zsákba kerül 1–2 km-re (áldással 0,5–1 km), 5 óráig csak te veheted fel.
// A viselt tárgyak kopnak: 20% + 60% × (a gyilkosod maradék élete / max élete); éhhalálnál fix 30%; áldással semmi.
// A zsákot az az ellenfél őrzi, amelyik megölt (áldással nincs őr).
const CORPSE = { MS: 5 * 3600000, MIN: 1000, MAX: 2000, BLESS_MIN: 500, BLESS_MAX: 1000, WEAR_BASE: 0.2, WEAR_ENEMY: 0.6, WEAR_NO_ENEMY: 0.3, GUARD_DMG_MIN: 0.35, BIG_BUILDING_M: 60 };
const DIRS_TO = ['északra', 'északkeletre', 'keletre', 'délkeletre', 'délre', 'délnyugatra', 'nyugatra', 'északnyugatra'];
function dirTo(from, to) {
    const y = to.lng - from.lng, x = (to.lat - from.lat) / Math.cos(from.lat * Math.PI / 180);
    const deg = (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
    return DIRS_TO[Math.round(deg / 45) % 8];
}
// gyalog elérhető hely: egy (nem túl nagy) épület mellé, a kívánt távolságban; ha a környék nem tölthető be, a sima pont
async function corpseSpot(pos, min, max) {
    let fallback = null;
    for (let t = 0; t < 3; t++) {
        const ang = Math.random() * 2 * Math.PI, d = min + Math.random() * (max - min);
        const [lat, lng] = offsetPoint(pos.lat, pos.lng, d, ang);
        if (!fallback) fallback = { lat, lng };
        try {
            const r = await Promise.race([getCells(SurvivalBuildings.cellsAround(lat, lng, 1)), new Promise(res => setTimeout(() => res(null), 6000))]);
            if (!r || !r.cells) continue;
            let best = null, bd = Infinity;
            r.cells.forEach(list => (list || []).forEach(b => {
                if (!b || typeof b.lat !== 'number' || b.type === 'Partnerhely') return;
                if (b.bounds && distanceMeters({ lat: b.bounds.minlat, lng: b.bounds.minlon }, { lat: b.bounds.maxlat, lng: b.bounds.maxlon }) > CORPSE.BIG_BUILDING_M) return;
                const dd = distanceMeters(pos, b); if (dd < min * 0.9 || dd > max * 1.1) return;
                if (partnerHooks && partnerHooks.zoneAt && partnerHooks.zoneAt(b)) return;
                const k = distanceMeters({ lat, lng }, b); if (k < bd) { bd = k; best = b; }
            }));
            if (best) return { lat: best.lat, lng: best.lng };
        } catch (e) { /* a következő irányt próbáljuk */ }
    }
    return fallback;
}
// a halott karakter teljes holmija (a pvp.js dropAll mintájára); a viselt tárgyak kopásával
function corpseItems(p, wear) {
    const items = [];
    (p.inventory || []).forEach(s => items.push({ key: s.key, count: s.count, ...(s.dur !== undefined ? { dur: s.dur } : {}), ...(s.exp ? { exp: s.exp } : {}), ...(s.kg ? { kg: s.kg } : {}) }));
    Object.entries(p.equipment || {}).forEach(([slot, key]) => {
        if (!key || !itemDatabase[key]) return;
        let dur = p.equipmentDur && p.equipmentDur[slot];
        const max = Number(itemDatabase[key].durability) || 0;
        if (max && wear > 0) dur = Math.max(0, Math.floor(num(dur, max) * (1 - wear)));
        items.push({ key, count: 1, ...(dur !== undefined && dur !== null ? { dur } : {}) });
    });
    SurvivalGunsmith.allAttachments(p).forEach(key => { if (itemDatabase[key]) items.push({ key, count: 1 }); });
    if (p.relic && itemDatabase[p.relic]) items.push({ key: p.relic, count: 1 }); // v0.1.152: a viselt relikvia is a zsákba kerül
    SurvivalStats.beltList(p).forEach(s => { if (itemDatabase[s.key]) items.push({ key: s.key, count: 1, ...(s.dur !== undefined ? { dur: s.dur } : {}) }); });
    return items.filter(s => itemDatabase[s.key] && s.count > 0 && !itemDatabase[s.key].bound); // v0.1.153: az emléktárgy nem kerül a zsákba
}
const treeSpots = new Map(); // favágás (v0.1.153): játékos -> { list: [{ id, lat, lng, expiresAt }], next }
const mineSpots = new Map(); // bányászat (v0.1.235): játékos -> { list: [{ id, kind, lat, lng, expiresAt }], next }
let mineSeq = 0;
const trenchSpots = new Map(); // lövészárkok (v0.1.238): játékos -> { list: [{ id, lat, lng, expiresAt }], next }
let trenchSeq = 0;
let treeSeq = 0;
// v0.1.238: ARÁNYOS TÉRKÉP – a gyűjthető pontokból (kidőlt fa, növényfolt, érc, lövészárok) egyszerre legfeljebb GATHER_MAX
// látszik a közeledben, és fajtánként arányosan (egyik sem foglalhatja el a többi helyét), hogy ne legyen zsúfolt a térkép.
const GATHER_MAX = 6;
function gatherOk(username, here, type, lvl, own, extra) { // extra: ennyivel több jár ebből a fajtából (pl. erdőben a fából)
    const now = Date.now(), live = (m) => { const st = m.get(username); return st ? st.list.filter(x => x.expiresAt > now && distanceMeters(here, x) <= 700).length : 0; };
    const counts = { tree: live(treeSpots), herb: live(herbSpots), trench: live(trenchSpots), ore: lvl >= SurvivalMining.T.MIN_LEVEL ? live(mineSpots) : 0 };
    counts[type] = own;
    const types = ['tree', 'herb', 'trench'].concat(lvl >= SurvivalMining.T.MIN_LEVEL ? ['ore'] : []);
    const total = types.reduce((a, k) => a + counts[k], 0);
    if (total >= GATHER_MAX) return false;
    const base = Math.floor(GATHER_MAX / types.length);
    if (own < base + (extra || 0)) return true;                    // mindenkinek jár az arányos része
    return own < Math.ceil(GATHER_MAX / types.length) && types.every(k => k === type || counts[k] >= 1); // a maradék hely csak akkor, ha már mindegyikből van
}
const herbSpots = new Map(); // játékos -> { list: [{ id, kind, lat, lng, expiresAt }], next } (v0.1.93)
let herbSeq = 0;
let animalSeq = 0;
function offsetPoint(lat, lng, meters, angle) {
    return [lat + (meters * Math.cos(angle)) / 111320, lng + (meters * Math.sin(angle)) / (111320 * Math.cos(lat * Math.PI / 180))];
}

const buildingCache = new Map();    // memória-gyorsítótár: id -> { id, type, name, lat, lng, bounds }
const missingBuildings = new Map(); // nem létező OSM azonosítók -> lejárat (ne kérdezzük le újra és újra)
const buildingFetches = new Map();  // folyamatban lévő lekérdezések (két játékos ne kérdezze le kétszer)
const BUILDING_CACHE_LIMIT = 30000;

function osmError(code) {
    const err = new Error(code);
    err.code = code;
    return err;
}

function rememberBuilding(building) {
    if (buildingCache.size >= BUILDING_CACHE_LIMIT) buildingCache.delete(buildingCache.keys().next().value);
    buildingCache.set(building.id, building);
}

// Egy Overpass lekérdezés a tartalék szerverekkel. Ha egy szerver nem válaszol OVERPASS_TIMEOUT_MS alatt,
// hibát ad, vagy félbeszakadt választ küld ("remark": időtúllépés, memória), a következőt kérdezzük.
let overpassLastFail = ''; // v0.1.126: miért nem sikerült utoljára (a hibanaplóhoz)
const osmStat = { ok: 0, fail: 0, lastOkAt: 0, lastFailAt: 0, since: Date.now() }; // v0.1.215: a térképszerver állapota az admin panelhez
// v0.1.223: SAJÁT TÉRKÉPSZERVER (scripts/terkep-szerver.sh). 10 percenként megnézzük, kész-e (területek is) és friss-e
// (legfeljebb 3 napos). Ha igen, ezt kérdezzük elsőnek, és a cellák 1 nap után frissülnek; ha nem, marad a nyilvános.
let overpassLocalOk = false;
async function checkLocalOverpass() {
    const url = config.OVERPASS_LOCAL_URL; if (!url) return;
    let ok = false;
    try {
        const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 15000);
        const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: 'data=' + encodeURIComponent('[out:json][timeout:10];is_in(47.4979,19.0402);out ids;'), signal: ctl.signal });
        clearTimeout(t);
        if (res.ok) {
            const j = await res.json();
            const base = Date.parse(j && j.osm3s && j.osm3s.timestamp_osm_base || '');
            ok = Array.isArray(j.elements) && j.elements.some(e => e.type === 'area') && base > Date.now() - 3 * 86400000;
        }
    } catch (e) { ok = false; }
    if (ok !== overpassLocalOk) console.log(`[osm] saját térképszerver: ${ok ? 'BE (ezt használjuk elsőnek)' : 'KI (nyilvános szerverek)'}`);
    overpassLocalOk = ok; osmStat.local = ok;
}
if (config.OVERPASS_LOCAL_URL && !process.env.SG_TEST) { setTimeout(checkLocalOverpass, 5000); setInterval(checkLocalOverpass, 10 * 60 * 1000); }
// v0.1.210: egyszerre legfeljebb OVERPASS_PARALLEL lekérdezés fut; a többi sorban vár. A nyilvános OSM-szerverek
// egy géptől csak néhány párhuzamos kérést fogadnak, a többit elutasítják (ettől lett sok „nem sikerült betölteni”).
const OVERPASS_PARALLEL = 3;
let overpassRunning = 0; const overpassQueue = [];
async function overpassQuery(query, timeoutMs) {
    if (overpassRunning >= OVERPASS_PARALLEL) await new Promise(r => overpassQueue.push(r));
    overpassRunning++;
    try { return await overpassQueryRun(query, timeoutMs); }
    finally { overpassRunning--; const next = overpassQueue.shift(); if (next) next(); }
}
async function overpassQueryRun(query, timeoutMs) {
    const fails = []; let localEmpty = null;
    // v0.1.226: a saját térképszerveren csak Magyarország van – külföldi területnél (pl. Rotterdam) rögtön a nyilvánosat kérdezzük
    const bb = /\((-?\d+\.\d+),(-?\d+\.\d+),(-?\d+\.\d+),(-?\d+\.\d+)\)/.exec(query);
    const inHu = !bb || (Number(bb[3]) > 45.7 && Number(bb[1]) < 48.6 && Number(bb[4]) > 16.1 && Number(bb[2]) < 22.9);
    for (const url of (overpassLocalOk && inHu ? [config.OVERPASS_LOCAL_URL, ...config.OVERPASS_URLS] : config.OVERPASS_URLS)) {
        const host = url.replace(/^https?:\/\/([^/]+).*$/, '$1');
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs || config.OVERPASS_TIMEOUT_MS);
        try {
            const res = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'SurvivalGO/1.0 (survivalgo.hu)' },
                body: 'data=' + encodeURIComponent(query),
                signal: controller.signal
            });
            if (!res.ok) { fails.push(`${host} ${res.status}`); continue; }
            const txt = await res.text();
            let json = null;
            try { json = JSON.parse(txt); } catch (e) { const plain = txt.replace(/<head[\s\S]*?<\/head>/i, ' ').replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim(); const m = /(error|remark)[:\s]+(.{0,180})/i.exec(plain); fails.push(`${host} nem JSON: ${(m ? m[0] : plain.slice(0, 160))}`); continue; }
            if (!json || !Array.isArray(json.elements)) { fails.push(`${host} rossz válasz`); continue; }
            if (typeof json.remark === 'string' && /error|timed out|out of memory/i.test(json.remark)) { fails.push(`${host} ${json.remark.slice(0, 60)}`); continue; }
            // v0.1.225: ha a SAJÁT térképszerver üres választ ad (pl. határ mentén / külföldön, mert csak Magyarország van rajta,
            // vagy hiányos adatbázis), a nyilvánosokat is megkérdezzük – az üres választ csak végső esetben használjuk
            // v0.1.226: épület-lekérdezésnél az is „üres”, ha jött válasz (pl. övezetek), de egyetlen épület / bolt sem volt benne
            if (url === config.OVERPASS_LOCAL_URL && (json.elements.length === 0 || (query.includes('way[building]') && !json.elements.some(el => el.tags && (el.tags.building || el.tags.shop || el.tags.amenity))))) { localEmpty = json; osmStat.localEmpty = (osmStat.localEmpty || 0) + 1; continue; }
            osmStat.ok++; osmStat.lastOkAt = Date.now();
            return json;
        } catch (err) {
            // hálózati hiba / időtúllépés / hibás válasz: jöhet a következő szerver
            fails.push(`${host} ${err && err.name === 'AbortError' ? 'időtúllépés' : (err && err.message || 'hiba').slice(0, 40)}`);
        } finally {
            clearTimeout(timer);
        }
    }
    if (localEmpty) { osmStat.ok++; osmStat.lastOkAt = Date.now(); return localEmpty; }
    overpassLastFail = fails.join('; ');
    osmStat.fail++; osmStat.lastFailAt = Date.now();
    throw osmError('OSM_UNAVAILABLE');
}

// Egy OSM elemből a játék épülete (vagy null, ha nincs helye)
function buildingFromElement(el) {
    if (!el || (el.type !== 'node' && el.type !== 'way') || typeof el.id !== 'number') return null;
    const pos = SurvivalBuildings.elementPosition(el); // pont: saját koordináta, épület: a téglalap közepe
    if (!pos) return null;
    const type = SurvivalBuildings.classifyBuilding(el.tags);
    return {
        id: SurvivalBuildings.buildingId(el), type, name: SurvivalBuildings.displayName(type, el.tags),
        lat: pos.lat, lng: pos.lng, bounds: SurvivalBuildings.cleanBounds(el.bounds)
    };
}

// --- BOLT AZ ÉPÜLETBEN (v0.1.x) ---
// Az OSM-ben a bolt sokszor csak egy pont az épület körvonalán belül, maga az épület pedig "épület".
// Ilyenkor az épület is a bolt típusát kapja; 4+ bolt egy épületben: bevásárlóközpont. A pontok megmaradnak.
function shopPointsOf(elements) {
    const out = [];
    elements.forEach(el => {
        if (!el || el.type !== 'node' || typeof el.lat !== 'number' || typeof el.lon !== 'number' || !el.tags) return;
        const type = SurvivalBuildings.classifyBuilding(el.tags);
        if (SurvivalBuildings.isRetailType(type)) out.push({ lat: el.lat, lng: el.lon, type, name: el.tags.name });
    });
    return out;
}

// --- TERÜLETHASZNÁLAT (v0.1.70): az iparterületen álló „sima” épület gyár, raktár, garázs... lesz, nem romos ház ---
function landuseZones(elements) {
    const zones = [];
    const add = (lu, pts) => {
        if (!pts || pts.length < 3) return;
        let minlat = 90, maxlat = -90, minlon = 180, maxlon = -180;
        const poly = pts.map(g => { minlat = Math.min(minlat, g.lat); maxlat = Math.max(maxlat, g.lat); minlon = Math.min(minlon, g.lon); maxlon = Math.max(maxlon, g.lon); return [g.lat, g.lon]; });
        zones.push({ lu, poly, minlat, maxlat, minlon, maxlon });
    };
    elements.forEach(el => {
        const lu = el && el.tags && el.tags.landuse; if (!lu) return;
        if (el.type === 'way' && Array.isArray(el.geometry)) add(lu, el.geometry);
        else if (el.type === 'relation' && Array.isArray(el.members)) stitchRings(el.members.filter(m => m.role !== 'inner' && Array.isArray(m.geometry)).map(m => m.geometry)).forEach(g => add(lu, g)); // v0.1.178: összefűzve
    });
    return zones;
}
// v0.1.164: bekerített telepek (ipari, vasúti, katonai, mezőgazdasági terület, trafó, vízmű, börtön, repülőtér, lerakó)
const FENCE_LANDUSE = ['industrial', 'railway', 'military', 'farmyard', 'landfill', 'quarry'];
function fenceSites(elements) {
    const out = [];
    const add = (pts) => {
        if (!pts || pts.length < 4) return;
        let minlat = 90, maxlat = -90, minlon = 180, maxlon = -180;
        const all = pts.map(g => { minlat = Math.min(minlat, g.lat); maxlat = Math.max(maxlat, g.lat); minlon = Math.min(minlon, g.lon); maxlon = Math.max(maxlon, g.lon); return [g.lat, g.lon]; });
        const step = Math.max(1, Math.ceil(all.length / 60)); // egyszerűsített körvonal (legfeljebb ~60 pont)
        const poly = all.filter((p, i) => i % step === 0).map(([a, b]) => [Math.round(a * 1e6) / 1e6, Math.round(b * 1e6) / 1e6]);
        out.push({ poly, minlat, maxlat, minlon, maxlon, area: (maxlat - minlat) * (maxlon - minlon) });
    };
    elements.forEach(el => {
        const t = (el && el.tags) || {};
        const fence = FENCE_LANDUSE.includes(t.landuse) || t.military || t.aeroway === 'aerodrome' || t.amenity === 'prison' || ['substation', 'plant'].includes(t.power) || ['wastewater_plant', 'water_works'].includes(t.man_made);
        if (!fence) return;
        if (el.type === 'way' && Array.isArray(el.geometry)) add(el.geometry);
        else if (el.type === 'relation' && Array.isArray(el.members)) stitchRings(el.members.filter(m => m.role !== 'inner' && Array.isArray(m.geometry)).map(m => m.geometry)).forEach(add); // v0.1.178: a darabokból zárt gyűrű
    });
    // ugyanaz a telep kétszer is jöhet (bbox + is_in): az egyezőket kiszűrjük
    const seen = new Set();
    return out.filter(z => { const k = z.poly[0].join(',') + ':' + z.poly.length; if (seen.has(k)) return false; seen.add(k); return true; });
}
// v0.1.178: többrészes (multipolygon) kapcsolat külső vonalainak összefűzése zárt gyűrűkké
function stitchRings(parts) {
    const segs = parts.filter(g => g.length >= 2).map(g => g.slice()), rings = [];
    const same = (a, b) => Math.abs(a.lat - b.lat) < 1e-7 && Math.abs(a.lon - b.lon) < 1e-7;
    while (segs.length) {
        let ring = segs.shift();
        let guard = 0;
        while (!same(ring[0], ring[ring.length - 1]) && guard++ < 500) {
            const end = ring[ring.length - 1];
            const i = segs.findIndex(s => same(s[0], end) || same(s[s.length - 1], end));
            if (i < 0) break;
            const s = segs.splice(i, 1)[0];
            ring = ring.concat(same(s[0], end) ? s.slice(1) : s.slice().reverse().slice(1));
        }
        if (ring.length >= 4) rings.push(ring);
    }
    return rings;
}
// a bekerített típusú épülethez a legkisebb telep, amelyen áll (ha a telep érdemben nagyobb az épületnél)
function siteOf(b, sites) {
    if (!sites.length || !SurvivalBuildings.isFenced(b.type)) return;
    const hit = sites.filter(z => b.lat >= z.minlat && b.lat <= z.maxlat && b.lng >= z.minlon && b.lng <= z.maxlon && inPoly(b.lat, b.lng, z.poly)).sort((x, y) => x.area - y.area)[0];
    if (!hit) return;
    const st = SurvivalBuildings.cleanSite({ poly: hit.poly });
    if (!st) return;
    b.site = { poly: st.poly };
}
function inPoly(lat, lng, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [yi, xi] = poly[i], [yj, xj] = poly[j];
        if ((yi > lat) !== (yj > lat) && lng < (xj - xi) * (lat - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
}
function zoneTypeOf(b, el, zones) {
    if (!zones.length || !SurvivalBuildings.zoneEligible(b.type, el.tags)) return;
    const z = zones.find(z => b.lat >= z.minlat && b.lat <= z.maxlat && b.lng >= z.minlon && b.lng <= z.maxlon && inPoly(b.lat, b.lng, z.poly));
    if (!z) return;
    const t = SurvivalBuildings.zoneType(z.lu, b.id);
    if (!t) return;
    b.type = t;
    b.name = SurvivalBuildings.displayName(t, el.tags);
}

function adoptShopType(b, el, shops) {
    if (!b.bounds || shops.length === 0 || !SurvivalBuildings.canAdoptShop(b.type, el.tags)) return;
    const inside = shops.filter(s => s.lat >= b.bounds.minlat && s.lat <= b.bounds.maxlat && s.lng >= b.bounds.minlon && s.lng <= b.bounds.maxlon);
    const type = SurvivalBuildings.typeFromShops(inside.map(s => s.type));
    if (!type) return;
    b.type = type;
    const ownName = el.tags && typeof el.tags.name === 'string' && el.tags.name ? el.tags.name : null;
    const shopName = inside.length === 1 && typeof inside[0].name === 'string' && inside[0].name ? inside[0].name : null;
    b.name = SurvivalBuildings.displayName(type, { name: ownName || shopName });
}

// Egy épület lekérdezése az OSM-ből (csak ha a környék még nem töltődött be a térképrácsból).
// A pontoknak (node) a "body" kimenet adja a koordinátát, az épületeknek (way) a "bb" a befoglaló téglalapot.
async function fetchBuildingFromOsm(id) {
    const parsed = SurvivalBuildings.parseBuildingId(id);
    if (!parsed) throw osmError('NOT_FOUND');
    const out = parsed.osmType === 'node' ? 'out body;' : 'out tags bb;';
    const json = await overpassQuery(`[out:json][timeout:10];${parsed.osmType}(${parsed.osmId});${out}`);
    const building = buildingFromElement(json.elements[0]);
    if (!building || building.id !== id) throw osmError('NOT_FOUND');
    return building;
}

// ===================== TÉRKÉPRÁCS: ÉPÜLETEK CELLÁNKÉNT =====================
// A kliens a körülötte lévő cellákat kéri (area_request). A szerver cellánként tárolja az épületeket
// (memóriában és az adatbázisban), így egy környéket csak egyszer kell az OSM-től lekérdezni,
// utána mindenki azonnal megkapja. AREA_CELL_TTL_DAYS után újra lekérdezzük (változhat a térkép).
const cellSchema = new mongoose.Schema({
    _id: { type: String },     // cellaazonosító, pl. '26166_7333'
    ids: { type: [String], default: [] },
    fetchedAt: { type: Number },
    v: { type: Number, default: 1 } // a besorolás verziója (CELL_CLASSIFY_VERSION)
});
const CellModel = mongoose.model('SurvivalCell', cellSchema);

const cellCache = new Map();   // cellaazonosító -> { buildings: [...], fetchedAt }
if (process.env.SG_TEST) global.__cellCache = cellCache; // v0.2 teszt
const cellFetches = new Map(); // folyamatban lévő OSM-lekérdezések cellánként
const CELL_CACHE_LIMIT = 3000;
const CELL_FETCH_CHUNK = 9;    // egy Overpass lekérdezésben legfeljebb ennyi cella (kb. 600 x 600 m)

// Ha az épületek besorolása változik (pl. új bolttípusok), ezt emeljük: a régebbi cellákat újra lekérdezzük.
const CELL_CLASSIFY_VERSION = 8; // 8: garázs, melléképületek, sok új épülettípus (v0.1.205–208); // 7: a cellát tartalmazó nagy telepek (is_in) és a többrészes körvonalak (v0.1.178); // 6: bekerített telepek körvonala (v0.1.164); // 5: pénzautomaták (v0.1.161); 2: boltok, diszkontok, plázák; 3: bank és piac (v0.1.53); 4: területhasználat, pl. iparterület (v0.1.70)
// v0.1.123: az ÜRES cella csak 12 óráig friss. Ha a térképszerver épp hiányos választ adott, egy lakott utca
// ne maradjon napokig épület nélkül (Veresegyház-eset); a valóban üres mező/erdő 12 óránként egy olcsó újrakérdezés.
const EMPTY_CELL_TTL_MS = 12 * 60 * 60 * 1000;
function cellIsFresh(fetchedAt, now, v, empty) {
    if (v !== undefined && v !== CELL_CLASSIFY_VERSION) return false;
    const ttl = empty ? EMPTY_CELL_TTL_MS : (overpassLocalOk ? 1 : config.AREA_CELL_TTL_DAYS) * 24 * 60 * 60 * 1000; // v0.1.223: saját szerverrel naponta
    return typeof fetchedAt === 'number' && now - fetchedAt < ttl;
}

// ===== KERESKEDŐK KIJELÖLÉSE (v0.1.86) =====
// Egy épület akkor kereskedő, ha jelölt (piac, városháza, pláza, bolt…), és TRADER_SPACING_M-en belül még nincs másik kereskedő.
// A kijelölés megmarad (adatbázis), így a kereskedő nem vándorol. A fontosabb típus (piac) kerül előre egy betöltésen belül.
const traderSpotSchema = new mongoose.Schema({ _id: String, lat: Number, lng: Number, at: Number, admin: Boolean });
const TraderSpotModel = mongoose.model('SurvivalTraderSpot', traderSpotSchema);
const traderSpots = []; // { id, lat, lng }
let traderSpotsLoaded = false;
async function loadTraderSpots() {
    try { (await TraderSpotModel.find({}).lean()).forEach(d => { if (!SurvivalBuildings.TRADER_IDS.has(d._id)) { SurvivalBuildings.TRADER_IDS.add(d._id); traderSpots.push({ id: d._id, lat: d.lat, lng: d.lng, admin: d.admin !== false }); } }); } // a régi (jelölés nélküli) helyeket védettnek vesszük
    catch (e) { console.error('Kereskedők betöltése:', e.message); }
    traderSpotsLoaded = true;
}
// v0.1.221: TÉRKÉPSZÉLI JELEK – a legközelebbi bank és kórház (a kereskedők a traderSpots listában vannak)
const serviceIdx = { bank: new Map(), hospital: new Map() }; // id -> { lat, lng, name }
const svcKind = (type) => SurvivalBuildings.isBank(type) ? 'bank' : SurvivalBuildings.isHospital(type) ? 'hospital' : null;
function svcRemember(b) { const k = b && svcKind(b.type); if (k && typeof b.lat === 'number') serviceIdx[k].set(b.id, { lat: b.lat, lng: b.lng, name: b.name || '' }); }
async function loadServiceIdx() {
    try {
        const types = Object.keys(SurvivalBuildings.BUILDING_TYPES).filter(t => svcKind(t));
        (await BuildingModel.find({ type: { $in: types } }, { type: 1, lat: 1, lng: 1, name: 1 }).lean()).forEach(d => svcRemember({ id: d._id, type: d.type, lat: d.lat, lng: d.lng, name: d.name }));
    } catch (e) { console.error('Szolgáltató helyek betöltése:', e.message); }
}
const BLIP_MAX_M = 30000;
function nearestBlips(lat, lng) {
    const near = (list) => { let best = null, bd = BLIP_MAX_M; for (const t of list) { if (Math.abs(t.lat - lat) > 0.3 || Math.abs(t.lng - lng) > 0.45) continue; const d = SurvivalBuildings.haversine(lat, lng, t.lat, t.lng); if (d < bd) { bd = d; best = t; } } return best; };
    const out = [];
    const tr = near(traderSpots);
    if (tr) { const b = buildingCache.get(tr.id); out.push({ kind: 'trader', id: tr.id, lat: tr.lat, lng: tr.lng, name: (b && b.name) || '' }); }
    for (const k of ['bank', 'hospital']) { const best = near(Array.from(serviceIdx[k], ([id, v]) => ({ id, ...v }))); if (best) out.push({ kind: k, id: best.id, lat: best.lat, lng: best.lng, name: best.name }); }
    return out;
}
function assignTraders(buildings) {
    if (!traderSpotsLoaded) return;
    const rank = (b) => SurvivalBuildings.TRADER_RANK.indexOf(b.type);
    const cands = buildings.filter(b => SurvivalBuildings.isTraderCandidate(b) && !SurvivalBuildings.isBank(b.type) && !SurvivalBuildings.TRADER_IDS.has(b.id))
        .sort((a, b) => rank(a) - rank(b) || SurvivalBuildings.idHash(a.id) - SurvivalBuildings.idHash(b.id));
    const fresh = [];
    for (const b of cands) {
        if (traderSpots.some(t => Math.abs(t.lat - b.lat) < 0.02 && SurvivalBuildings.haversine(t.lat, t.lng, b.lat, b.lng) < SurvivalBuildings.TRADER_SPACING_M)) continue;
        const t = { id: b.id, lat: b.lat, lng: b.lng, admin: false }; traderSpots.push(t); SurvivalBuildings.TRADER_IDS.add(b.id); fresh.push(t);
    }
    if (fresh.length) TraderSpotModel.insertMany(fresh.map(t => ({ _id: t.id, lat: t.lat, lng: t.lng, at: Date.now(), admin: false })), { ordered: false }).catch(() => { });
}
// ADMIN (v0.1.105): egy környék térképadatainak ellenőrzése / újratöltése (ha egy helyen nem jelennek meg az épületek).
// check: hány cella és épület van tárolva; refresh: a tárolt cellák törlése, a következő belépéskor újra lekérdezzük az OSM-ből.
// v0.1.226: TÉRKÉPSZERVER-PRÓBA – ugyanarra a kis területre (kb. 400×400 m) hány épületet ad a saját és a nyilvános térképszerver
async function probeBuildings(lat, lng) {
    const d = 0.0018, bbox = [lat - d, lng - d * 1.5, lat + d, lng + d * 1.5].map(v => v.toFixed(6)).join(',');
    const q = `[out:json][timeout:20];way[building](${bbox});out count;`;
    const one = async (url) => {
        const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 25000);
        try {
            const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'SurvivalGO/1.0 (survivalgo.hu)' }, body: 'data=' + encodeURIComponent(q), signal: ctl.signal });
            if (!r.ok) return 'hiba ' + r.status;
            const j = await r.json(); const c = j.elements && j.elements[0] && j.elements[0].tags;
            return c ? Number(c.ways || c.total || 0) : 'rossz válasz';
        } catch (e) { return e && e.name === 'AbortError' ? 'időtúllépés' : 'nem elérhető'; } finally { clearTimeout(tm); }
    };
    const [local, pub] = await Promise.all([config.OVERPASS_LOCAL_URL ? one(config.OVERPASS_LOCAL_URL) : Promise.resolve('nincs beállítva'), one(config.OVERPASS_URLS[0])]);
    return { local, public: pub, localOk: !!overpassLocalOk };
}
async function adminAreaCells(lat, lng, km, refresh) {
    const ring = Math.max(1, Math.min(12, Math.round((Number(km) || 1) * 1000 / 200)));
    const ids = SurvivalBuildings.cellsAround(lat, lng, ring);
    const docs = await CellModel.find({ _id: { $in: ids } }, { ids: 1, fetchedAt: 1 }).lean();
    const buildings = docs.reduce((n, d) => n + ((d.ids || []).length), 0);
    const empty = docs.filter(d => !(d.ids || []).length).length;
    const oldest = docs.reduce((m, d) => Math.min(m, d.fetchedAt || Date.now()), Date.now());
    // v0.1.211: az újratöltés nem törli a tárolt épületeket, csak elavultnak jelöli őket. Így ha a térképszerver épp nem válaszol,
    // a régi épületek látszanak (eddig üres maradt a környék, amíg az OSM újra nem felelt).
    if (refresh) { ids.forEach(id => cellCache.delete(id)); await CellModel.updateMany({ _id: { $in: ids } }, { $set: { fetchedAt: 0 } }); }
    const probe = refresh ? await probeBuildings(lat, lng).catch(() => null) : null;
    return { probe, cells: ids.length, stored: docs.length, empty, buildings, oldestDays: docs.length ? Math.round((Date.now() - oldest) / 86400000 * 10) / 10 : null, refreshed: !!refresh };
}
// v0.1.223: ha az OSM-ben átrajzolták / átcímkézték a kereskedő épületét, a régi helye „szellem” lett: nem látszott, de 2 km-en
// belül nem engedett újat (pl. Algyő). Ha a cella friss adataiban már nincs ott az épület (vagy már nem bolt), töröljük a helyet.
function dropGhostTraders(cellId, buildings) {
    if (!traderSpotsLoaded || !buildings.length) return;
    const have = new Map(buildings.map(b => [b.id, b]));
    const ghosts = traderSpots.filter(t => SurvivalBuildings.cellOf(t.lat, t.lng) === cellId && (!have.has(t.id) || (!t.admin && !SurvivalBuildings.isTraderCandidate(have.get(t.id)))));
    if (!ghosts.length) return;
    for (const t of ghosts) { SurvivalBuildings.TRADER_IDS.delete(t.id); traderSpots.splice(traderSpots.indexOf(t), 1); }
    TraderSpotModel.deleteMany({ _id: { $in: ghosts.map(t => t.id) } }).catch(() => { });
    console.log(`[kereskedő] eltűnt épület, hely törölve: ${ghosts.map(t => t.id).join(', ')}`);
}
function rememberCell(cellId, buildings, fetchedAt) {
    dropGhostTraders(cellId, buildings);
    assignTraders(buildings);
    buildings.forEach(svcRemember); // v0.1.221
    if (cellCache.size >= CELL_CACHE_LIMIT) cellCache.delete(cellCache.keys().next().value);
    cellCache.set(cellId, { buildings, fetchedAt });
    buildings.forEach(rememberBuilding);
}

// Néhány (szomszédos) cella lekérdezése egyetlen Overpass hívással, a cellák közös befoglaló téglalapjában.
// Minden épület abba a cellába kerül, amelyikbe a középpontja esik.
async function fetchCellsFromOsm(cellIds, opts) {
    const parsed = cellIds.map(id => SurvivalBuildings.parseCellId(id));
    const s = Math.min(...parsed.map(c => c.south)), w = Math.min(...parsed.map(c => c.west));
    const n = Math.max(...parsed.map(c => c.north)), e = Math.max(...parsed.map(c => c.east));
    const bbox = [s, w, n, e].map(v => v.toFixed(6)).join(',');
    // v0.1.178: a bbox minden lekérdezésben külön (nem globálisan), hogy a cellákat TARTALMAZÓ nagy telepek is meglegyenek
    // (egy laktanya körvonalának sarkai gyakran messze esnek a cellától, így a bbox-szűrő kihagyta) – is_in: mely területeken áll a cella
    const B = `(${bbox})`;
    // v0.1.215: „könnyű” lekérdezés (ha a teljes nem sikerült): a cellát tartalmazó nagy telepek (is_in) nélkül – ez a legnehezebb rész
    const centers = opts && opts.light ? [] : cellIds.map(id => SurvivalBuildings.cellCenter ? SurvivalBuildings.cellCenter(id) : null).filter(Boolean).slice(0, 12);
    const fenceRe = FENCE_LANDUSE.join('|');
    const query = `[out:json][timeout:25];` +
        `(node[shop]${B};node[amenity]${B};node[tourism]${B};node[leisure]${B};node[building]${B};)->.n;` +
        `(way[building]${B};way[shop]${B};way[amenity]${B};)->.w;` +
        `(way[military]${B};way[aeroway=aerodrome]${B};way[amenity=prison]${B};way[power~"^(substation|plant)$"]${B};way[man_made~"^(wastewater_plant|water_works)$"]${B};way[landuse~"^(landfill|quarry)$"]${B};)->.f;` + // v0.1.164: bekerített telepek
        (centers.length ? `(${centers.map(c => `is_in(${c.lat.toFixed(6)},${c.lng.toFixed(6)});`).join('')})->.ia;` +
            `(way(pivot.ia)[landuse~"^(${fenceRe})$"];way(pivot.ia)[military];way(pivot.ia)[aeroway=aerodrome];way(pivot.ia)[amenity=prison];rel(pivot.ia)[landuse~"^(${fenceRe})$"];rel(pivot.ia)[military];)->.fa;` : '') +
        `(way[landuse~"^(${SurvivalBuildings.ZONE_LANDUSE.join('|')})$"]${B};relation[landuse~"^(${SurvivalBuildings.ZONE_LANDUSE.join('|')})$"]${B};)->.l;` +
        '.n out body;.w out tags bb;.l out geom;.f out geom;' + (centers.length ? '.fa out geom;' : '');
    const json = await overpassQuery(query, config.AREA_OVERPASS_TIMEOUT_MS);
    const sites = fenceSites(json.elements);        // v0.1.164: bekerített telepek körvonala

    const result = new Map(cellIds.map(id => [id, []]));
    const seen = new Set();
    const shopTypeAt = shopPointsOf(json.elements); // boltok pontként (sokszor egy épületen belül)
    const zones = landuseZones(json.elements);       // iparterület, kereskedelmi övezet... (v0.1.70)
    json.elements.forEach(el => {
        if (el.geometry || el.members) return;        // a területek körvonala (out geom) nem épület
        const b = buildingFromElement(el);
        if (!b || seen.has(b.id)) return;
        adoptShopType(b, el, shopTypeAt);
        zoneTypeOf(b, el, zones);
        siteOf(b, sites);
        const list = result.get(SurvivalBuildings.cellOf(b.lat, b.lng));
        if (!list) return; // a közös téglalap szélén, de nem a kért cellákban
        seen.add(b.id);
        list.push(b);
    });

    // Mentés: az épületek (a záruk megmarad) és a cellák épületlistája
    const now = Date.now();
    const all = [].concat(...result.values());
    if (all.length > 0) {
        await BuildingModel.bulkWrite(all.map(b => ({
            updateOne: {
                filter: { _id: b.id },
                update: { $set: { type: b.type, name: b.name, lat: b.lat, lng: b.lng, bounds: b.bounds, site: b.site || null, fetchedAt: now },
                          $setOnInsert: { lockedUntil: 0 } },
                upsert: true
            }
        })), { ordered: false });
    }
    await CellModel.bulkWrite([...result.entries()].map(([id, list]) => ({
        updateOne: { filter: { _id: id }, update: { $set: { ids: list.map(b => b.id), fetchedAt: now, v: opts && opts.light ? CELL_CLASSIFY_VERSION + 0.5 : CELL_CLASSIFY_VERSION } }, upsert: true } // v0.1.215: a könnyű lekérdezés később (fokozatosan) teljesre cserélődik
    })), { ordered: false });
    result.forEach((list, id) => rememberCell(id, list, now));
    return result;
}

// A kért cellák épületei: memóriából, adatbázisból, vagy (ha nincs, vagy elavult) az OSM-ből.
// Visszaad: { cells: Map(cellId -> épületek), failed: [cellId] }. Ha az OSM nem elérhető, de van
// régebbi tárolt változat, azt adjuk vissza (jobb, mint a semmi).
if (process.env.SG_TEST) global.__fetchCells = (ids) => fetchCellsFromOsm(ids);
// v0.1.210: ha új besorolás jön (CELL_CLASSIFY_VERSION), a régi, de még friss cellákat nem egyszerre kérjük le újra az OSM-től,
// hanem percenként legfeljebb UPGRADE_PER_MIN cellát; a többi addig a tárolt (régi besorolású) épületeket mutatja.
const UPGRADE_PER_MIN = 30;
let upgradeWindow = 0, upgradeUsed = 0;
function takeUpgradeSlot() {
    const m = Math.floor(Date.now() / 60000);
    if (m !== upgradeWindow) { upgradeWindow = m; upgradeUsed = 0; }
    if (upgradeUsed >= UPGRADE_PER_MIN) return false;
    upgradeUsed++; return true;
}
async function getCells(cellIds) {
    const now = Date.now();
    const cells = new Map();
    const stale = new Map();
    let missing = [];

    cellIds.forEach(id => {
        const c = cellCache.get(id);
        if (c && cellIsFresh(c.fetchedAt, now, undefined, !c.buildings.length)) cells.set(id, c.buildings);
        else { if (c) stale.set(id, c.buildings); missing.push(id); }
    });

    if (missing.length > 0) {
        const docs = await CellModel.find({ _id: { $in: missing } });
        if (docs.length > 0) {
            const ids = [].concat(...docs.map(d => d.ids || []));
            const stored = ids.length > 0 ? await BuildingModel.find({ _id: { $in: ids } }, '_id type name lat lng bounds site') : [];
            const byId = new Map(stored.map(d => [d._id, {
                id: d._id, type: d.type, name: d.name, lat: d.lat, lng: d.lng, bounds: SurvivalBuildings.cleanBounds(d.bounds), site: SurvivalBuildings.cleanSite(d.site) || undefined
            }]));
            docs.forEach(d => {
                const list = (d.ids || []).map(id => byId.get(id)).filter(b => b && typeof b.lat === 'number' && typeof b.name === 'string');
                if (cellIsFresh(d.fetchedAt, now, d.v || 1, !(d.ids || []).length)) {
                    rememberCell(d._id, list, d.fetchedAt);
                    cells.set(d._id, list);
                } else if (cellIsFresh(d.fetchedAt, now, undefined, !(d.ids || []).length) && !takeUpgradeSlot()) {
                    cells.set(d._id, list); // v0.1.210: csak a besorolás régebbi – fokozatosan frissítjük, hogy ne terheljük túl a térképszervert
                } else {
                    stale.set(d._id, list);
                }
            });
            missing = missing.filter(id => !cells.has(id));
        }
    }

    // Ami még hiányzik: OSM. A más kérés által már lekérdezés alatt álló cellákat megvárjuk.
    const waits = [];
    const toFetch = [];
    missing.forEach(id => (cellFetches.has(id) ? waits.push(id) : toFetch.push(id)));
    toFetch.sort();
    for (let i = 0; i < toFetch.length; i += CELL_FETCH_CHUNK) {
        const chunk = toFetch.slice(i, i + CELL_FETCH_CHUNK);
        // v0.1.215: ha a teljes lekérdezés nem sikerül (időtúllépés, túl nagy terület), egy könnyebbel újrapróbáljuk,
        // hogy ne maradjon épület nélküli folt a térképen
        const job = fetchCellsFromOsm(chunk).catch(err => { osmStat.light = (osmStat.light || 0) + 1; return fetchCellsFromOsm(chunk, { light: true }); });
        chunk.forEach(id => cellFetches.set(id, job));
        job.catch(() => {}).finally(() => chunk.forEach(id => { if (cellFetches.get(id) === job) cellFetches.delete(id); }));
        waits.push(...chunk);
    }

    const failed = [];
    await Promise.all(waits.map(async id => {
        try {
            const res = await cellFetches.get(id);
            if (res && res.has(id)) { cells.set(id, res.get(id)); return; }
        } catch (err) { /* OSM nem elérhető */ }
        const c = cellCache.get(id);
        if (c && cellIsFresh(c.fetchedAt, Date.now())) cells.set(id, c.buildings);
        else if (stale.has(id)) cells.set(id, stale.get(id));
        else failed.push(id);
    }));
    return { cells, failed };
}

// Az épületek közül az éppen zárva lévők (épület-azonosító -> lejárat)
async function activeLocks(ids, now, caches) {
    const locks = {};
    for (let i = 0; i < ids.length; i += 1000) {
        const docs = await BuildingModel.find({ _id: { $in: ids.slice(i, i + 1000) }, lockedUntil: { $gt: now } }, '_id lockedUntil cache');
        docs.forEach(d => {
            locks[d._id] = d.lockedUntil;
            if (caches && cacheActive(d.cache, now)) caches[d._id] = d.cache.until; // 📦 a térképen
        });
    }
    return locks;
}

// --- OTTHAGYOTT ZSÁKMÁNY (📦) ---
// Kutatáskor a talált holmi nem kerül egyből a leltárba: az épületben marad LOOT_CACHE_MINUTES percig,
// és a Zsákmány ablakban lehet elvenni. Bárki elviheti; a megtalálójának a visszatérés ingyenes,
// másnak egy kutatásnyi fáradtság. Lejárat után eltűnik, az épület a 4 órás zár végéig zárva marad.
function cacheActive(cache, now) {
    return !!(cache && Array.isArray(cache.items) && cache.items.length > 0 && Number(cache.until) > now);
}

// Épületenkénti sor: két játékos ne vihesse el ugyanazt a tárgyat egyszerre
const buildingQueues = new Map();
function withBuilding(id, fn) {
    const prev = buildingQueues.get(id) || Promise.resolve();
    const run = prev.then(fn);
    const tail = run.catch(() => {});
    buildingQueues.set(id, tail);
    tail.then(() => { if (buildingQueues.get(id) === tail) buildingQueues.delete(id); });
    return run;
}

async function setBuildingCache(id, cache) {
    await BuildingModel.updateOne({ _id: id }, { $set: { cache } }); // v0.1.123: nem kell visszaküldeni a dokumentumot
}

// A kliensnek küldött zsákmánylista (a tárgyak és a lejárat; a látogatók listája nem)
function publicCache(cache, username) {
    return { items: cache.items.map(it => ({ key: it.key, count: it.count })), until: cache.until, mine: cache.owner === username };
}

// Az épület adatai: memóriából, adatbázisból, vagy (első alkalommal) az OSM-ből
async function getBuilding(id) {
    if (buildingCache.has(id)) return buildingCache.get(id);
    if ((missingBuildings.get(id) || 0) > Date.now()) throw osmError('NOT_FOUND');
    if (buildingFetches.has(id)) return buildingFetches.get(id);

    const job = (async () => {
        const stored = await BuildingModel.findOne({ _id: id });
        let building;
        if (stored && stored.type && typeof stored.lat === 'number' && typeof stored.lng === 'number') {
            building = { id, type: stored.type, name: stored.name, lat: stored.lat, lng: stored.lng, bounds: SurvivalBuildings.cleanBounds(stored.bounds), site: SurvivalBuildings.cleanSite(stored.site) || undefined };
        } else {
            try {
                building = await fetchBuildingFromOsm(id);
            } catch (err) {
                if (err.code === 'NOT_FOUND') {
                    if (missingBuildings.size >= BUILDING_CACHE_LIMIT) missingBuildings.clear();
                    missingBuildings.set(id, Date.now() + 60 * 60 * 1000);
                }
                throw err;
            }
            await BuildingModel.updateOne(
                { _id: id },
                { $set: { type: building.type, name: building.name, lat: building.lat, lng: building.lng, bounds: building.bounds, fetchedAt: Date.now() },
                  $setOnInsert: { lockedUntil: 0 } },
                { upsert: true }
            );
        }
        rememberBuilding(building);
        return building;
    })();

    buildingFetches.set(id, job);
    try {
        return await job;
    } finally {
        buildingFetches.delete(id);
    }
}

// ATOMI zárolás: csak akkor sikerül, ha az épület épp nincs zárva. Ha ketten egyszerre próbálják,
// az adatbázis csak az egyiküknek engedi (a másik null-t kap).
async function lockBuilding(id, username, now, until) {
    const doc = await BuildingModel.findOneAndUpdate(
        { _id: id, $or: [{ lockedUntil: { $lte: now } }, { lockedUntil: null }] },
        { $set: { lockedUntil: until, lastLootedBy: username } },
        { returnDocument: 'after' }
    );
    return !!doc;
}

async function currentLock(id) {
    const doc = await BuildingModel.findOne({ _id: id }, { lockedUntil: 1 }).lean(); // v0.1.119: csak a zár kell
    return doc && typeof doc.lockedUntil === 'number' ? doc.lockedUntil : 0;
}

// ===================== HARC: SEGÉDFÜGGVÉNYEK =====================
// Menekülés után a globális zárat feloldjuk (csak ha még a mi zárunk), hogy mások lootolhassák az épületet.
async function releaseBuildingLock(id, username, lockedUntil) {
    const doc = await BuildingModel.findOneAndUpdate(
        { _id: id, lastLootedBy: username, lockedUntil },
        { $set: { lockedUntil: 0 } },
        { returnDocument: 'after' }
    );
    return !!doc;
}

// Egy épület átkutatása (loot-sorsolás és jóváírás). emptyFactor < 1: kisebb eséllyel üres (pl. győzelem után)
// A talált holmi (még nem kerül a leltárba: a Zsákmány ablakban lehet elvenni)
// Leltár sorrend: fegyver, lőszer, felszerelés, gyógyszer, étel, ital, eszköz, alapanyag, értéktárgy
const INVENTORY_TYPE_ORDER = ['weapon', 'ammo', 'throwable', 'attachment', 'helmet', 'torso', 'armor', 'legs', 'shoes', 'gloves', 'backpack', 'blueprint', 'book',
    'medicine', 'food', 'drink', 'tool', 'event', 'curio', 'carcass', 'trophy', 'material', 'mod', 'valuable', 'collectible', 'artifact'];
// v0.1.159: rendezési módok: típus (alap), név, érték, súly, darabszám, ritkaság (tier)
const SORT_MODES = ['type', 'name', 'value', 'weight', 'count', 'tier'];
function sortInventory(inventory, mode) {
    if (mode && mode !== 'type' && SORT_MODES.includes(mode)) {
        const it = (s) => itemDatabase[s.key] || {};
        const nm = (s) => it(s).name || s.key;
        const val = (s) => { try { return MarketValue(itemDatabase, s) * (s.count || 1); } catch (e) { return 0; } };
        const kg = (s) => (Number(it(s).weight) || 0) * (s.count || 1);
        const key = { name: (s) => 0, value: (s) => -val(s), weight: (s) => -kg(s), count: (s) => -(s.count || 1), tier: (s) => -(Number(it(s).tier) || 0) - (it(s).plus || 0) * 0.1 }[mode];
        return inventory.slice().sort((a, b) => (key(a) - key(b)) || nm(a).localeCompare(nm(b), 'hu') || ((b.dur ?? Infinity) - (a.dur ?? Infinity)));
    }
    const rank = (s) => {
        const item = itemDatabase[s.key];
        const i = item ? INVENTORY_TYPE_ORDER.indexOf(item.type) : -1;
        return i < 0 ? INVENTORY_TYPE_ORDER.length : i;
    };
    const label = (s) => (itemDatabase[s.key] ? itemDatabase[s.key].name : s.key);
    return inventory.slice().sort((a, b) => (rank(a) - rank(b))
        || label(a).localeCompare(label(b), 'hu')
        || ((b.dur ?? Infinity) - (a.dur ?? Infinity)));
}

function hasItem(p, key) {
    if (SurvivalStats.BELT_KEYS.includes(key)) return SurvivalStats.beltHas(p, key); // v0.1.105: a hasznos tárgyak csak kiegészítőként hatnak
    return p.inventory.some(s => s.key === key && s.count > 0);
}

// Álkulcs: ha nálad van, ritkábban üres az épület; minden kutatás 1-et koptat rajta. { factor, broke }
function useLockpick(p) {
    const slot = beltSlot(p, 'lockpick'); // v0.1.105: kiegészítőként
    if (!slot) return { factor: 1, broke: false };
    if (chance(skillFx(p).pickSave)) return { factor: config.LOCKPICK_EMPTY_FACTOR, broke: false }; // Lakatos
    slot.dur = (slot.dur === undefined ? itemDatabase.lockpick.durability : slot.dur) - 1;
    const broke = slot.dur <= 0;
    if (broke) p.belt = SurvivalStats.beltList(p).filter(s => s !== slot);
    return { factor: config.LOCKPICK_EMPTY_FACTOR, broke };
}

// KIFOSZTOTTSÁG (v0.1.166): ha ugyanazt az épületet 3 napon belül újra átkutatod, egyre gyengébb (neked, másnak nem):
// ismétlésenként +15% esély az üresre, és a jó holmi (fegyver, lőszer, T3+ felszerelés, értéktárgy) egyre ritkább. Pár nap alatt visszaáll.
const LOOT_HIST_MS = 2 * 24 * 3600000; // v0.1.238: 3 → 2 nap
function normalizeLootHist(h) {
    const out = {}, now = Date.now();
    if (!h || typeof h !== 'object') return out;
    Object.entries(h).forEach(([id, list]) => { if (typeof id !== 'string' || id.length > 80 || !Array.isArray(list)) return;
        const l = list.map(Number).filter(t => t > now - LOOT_HIST_MS && t <= now + 60000).slice(-6); if (l.length) out[id] = l; });
    const keys = Object.keys(out); if (keys.length > 300) keys.sort((a, b) => Math.max(...out[a]) - Math.max(...out[b])).slice(0, keys.length - 300).forEach(k => delete out[k]);
    return out;
}
function lootRepeat(p, id) { const l = p.lootHist && Array.isArray(p.lootHist[id]) ? p.lootHist[id] : []; return Math.min(4, l.filter(t => t > Date.now() - LOOT_HIST_MS).length); }
function noteLootHist(p, id) { if (!id) return; p.lootHist = normalizeLootHist(p.lootHist); (p.lootHist[id] = p.lootHist[id] || []).push(Date.now()); p.lootHist[id] = p.lootHist[id].slice(-6); }
const isGoodLoot = (it) => !!it && (it.type === 'weapon' || it.type === 'ammo' || Number(it.tier) >= 3 || ['valuable', 'artifact', 'blueprint', 'attachment', 'mod'].includes(it.type));

// v0.1.168: vidék vagy város? A környék (kb. 1 km-es négyzet) nem lakó épületei (bolt, iskola, templom, hivatal...) alapján.
// Ha a környék még nincs betöltve, semleges marad. Óránként újraszámolja.
const LAND = { RADIUS: 2, RURAL_MAX: 10, URBAN_MIN: 50 };
const landCache = new Map();
function landOf(b) {
    if (!b || typeof b.lat !== 'number' || !SurvivalBuildings.LAND_TYPES.includes(b.type)) return null;
    const cid = SurvivalBuildings.cellOf(b.lat, b.lng), c = landCache.get(cid);
    if (c && c.t > Date.now() - 3600000) return c.v;
    const ids = SurvivalBuildings.cellsAround(b.lat, b.lng, LAND.RADIUS);
    let n = 0;
    for (const id of ids) { const cell = cellCache.get(id); if (!cell) return null; n += (cell.buildings || []).filter(x => x && !SurvivalBuildings.LAND_CORE.includes(x.type)).length; }
    const v = n <= LAND.RURAL_MAX ? 'rural' : n >= LAND.URBAN_MIN ? 'urban' : null;
    if (landCache.size > 20000) landCache.clear();
    landCache.set(cid, { v, t: Date.now() });
    return v;
}

const HIGH_LVL_WEAPON = { level: 50, places: ['Rendőrség', 'Katonai bázis', 'Kormányzati Bunker / Óvóhely', 'Elhagyatott Katonai Ellenőrzőpont / Blokád', 'Katasztrófavédelmi / Vegyvédelmi Központ', 'Bunker'] };
// v0.1.260: VÖRÖS ZÓNA – a saját üres-épület bónusza összeadódik a többivel, és minden kutatásnál esély egy
// „zóna-leletre”: egy plusz tárgy a katonai / bunkerkészletből (lőszer, gyógyszer, antirad, katonai felszerelés…)
const RZ_LOOT = { EMPTY_SAVE: 0.12, FIND: 0.3, FROM: 'Kormányzati Bunker / Óvóhely', TYPES: ['medicine', 'weapon', 'helmet', 'torso', 'legs', 'shoes', 'armor', 'backpack', 'artifact', 'valuable', 'tool', 'mod', 'ammo'] };
if (process.env.SG_TEST) global.__rollLoot = (...a) => rollBuildingLoot(...a);
function rollBuildingLoot(building, emptyFactor, fx) {
    fx = fx || {};
    // event: zsákmány szorzó – v0.1.223: csak az esélyt növeli (kevesebb az üres épület), a darabszámot nem duplázza
    const mult = Admin.lootMultiplier();
    emptyFactor = emptyFactor * (1 - Math.min(0.7, (fx.emptySave || 0) + (fx.lucky ? 0.1 : 0) + (fx.rz ? RZ_LOOT.EMPTY_SAVE : 0) + (fx.teamLoot || 0))); // Éles szem (Felderítő), kéményseprő, csapat (v0.1.69), vörös zóna külön (v0.1.260)
    const land = landOf(building); // v0.1.168
    const roll = () => SurvivalBuildings.rollLoot(building.type, itemDatabase, Math.random, { emptyFactor: emptyFactor / mult, land });
    const rep = Math.max(0, Math.min(4, Number(fx.repeat) || 0)); // v0.1.166: kifosztottság
    let found = roll();
    if (rep && found.length && Math.random() < 0.10 * rep) found = []; // v0.1.238: ismétlésenként +10% (volt 15%) esély, hogy már nem maradt semmi
    found = found.filter(f => !rep || !isGoodLoot(itemDatabase[f.key]) || Math.random() < 1 / (1 + 0.4 * rep)); // a jó holmi egyre ritkább
    // v0.1.234: 50. szint fölött a hétköznapi épületekből már csak gyengébb fegyver esik (Tier 1–2), és az is ritkábban.
    // A jó fegyvert el kell készíteni, vagy veszélyes helyről (katonai, rendőrségi, bunker, vegyvédelmi, vörös zóna) szerezni.
    if ((fx.level || 0) >= HIGH_LVL_WEAPON.level && !fx.rz && !HIGH_LVL_WEAPON.places.includes(building.type))
        found = found.filter(f => { const it = itemDatabase[f.key]; return !it || it.type !== 'weapon' || ((it.tier || 1) <= 2 && Math.random() < 0.5); });
    // v0.1.41: a képességek legfeljebb 2 féle tárgyig visznek fel; 3 féle csak a ritka alapdobásból jöhet (az események külön)
    const MAX_KINDS = 2;
    if (chance(fx.extraLoot) && found.length < MAX_KINDS) { // Kincsvadász: +1 tárgy, ha van még hely
        const it = roll()[0];
        if (it) { const same = found.find(f => f.key === it.key); if (same) same.count += it.count; else found.push(it); }
    }
    if (chance(fx.scrapFind)) { // Hulladékgyűjtő: +1 alapanyag (a talált anyagokból, vagy egy rongy, ha van még hely)
        const mat = found.find(f => itemDatabase[f.key] && itemDatabase[f.key].type === 'material');
        if (mat) mat.count += 1; else if (found.length < MAX_KINDS) found.push({ key: 'rag', count: 1 });
    }
    // Szilveszter: szilveszteri tárgyak (v0.1.35)
    if (SurvivalNewYear.active(Date.now(), fx.nyTest) && Math.random() < 0.3) {
        const groups = SurvivalBuildings.typeInfo ? SurvivalBuildings.typeInfo(building.type).groups : [];
        const table = Object.keys(itemDatabase).filter(k => itemDatabase[k].eventLoot)
            .map(k => [k, groups.reduce((s, g) => s + (Number(itemDatabase[k].eventLoot[g]) || 0), 0) || 0.2]);
        if (table.length) found.push({ key: SurvivalBuildings.weightedPick(table, Math.random), count: 1 });
    }
    // Fagyos Csend: az esemény alatt dísz is akadhat
    if (SurvivalWinter.active(Date.now()) && Math.random() < SurvivalWinter.LOOT_CHANCE) found.push({ key: SurvivalWinter.rollLootOrnament(Math.random), count: 1 });
    // téli gyűjtemények (v0.1.75): hógömb, régi képeslap – dec. 1. és jan. 6. között
    if (SurvivalCollect.active(Date.now(), fx.nyTest)) {
        const groups = SurvivalBuildings.typeInfo ? (SurvivalBuildings.typeInfo(building.type).groups || []) : [];
        SurvivalCollect.rollLoot(groups, Math.random).forEach(key => { if (itemDatabase[key]) found.push({ key, count: 1 }); });
    }
    return found;
}

// --- SOCKET HITELESÍTÉS ---
// Csak érvényes tokennel lehet csatlakozni. A játékos kilétét ezután mindig a token adja
// (socket.data.username), a kliens által küldött felhasználónevet a szerver nem veszi figyelembe.
io.use(async (socket, next) => {
    const token = socket.handshake.auth && socket.handshake.auth.token;
    if (!token) return next(new Error('AUTH_REQUIRED'));

    let payload;
    try {
        payload = authToken.verify(token, config.JWT_SECRET);
    } catch (e) {
        return next(new Error(e.code === 'TOKEN_EXPIRED' ? 'AUTH_EXPIRED' : 'AUTH_INVALID'));
    }
    if (typeof payload.username !== 'string') return next(new Error('AUTH_INVALID'));

    try {
        const user = await PlayerModel.findOne({ username: payload.username }, 'username avatar earlySurvivor bannedUntil banReason role pwAt');
        if (!user || (typeof pwHooks !== 'undefined' && !pwHooks.tokenStillValid(user, payload))) return next(new Error('AUTH_INVALID')); // v0.1.143
        const ban = Admin.banInfo(user);
        if (ban) { const err = new Error('BANNED'); err.data = { message: ban.message }; return next(err); }
        socket.data.username = user.username;
        socket.data.avatar = safeAvatar(user.avatar);
        socket.data.earlySurvivor = !!user.earlySurvivor;
        socket.data.role = Admin.roleOf(user);
        socket.data.tokenIat = Number(payload.iat) || 0; // v0.1.192: a token megújításához
        try { // v0.1.145: kapcsolódó fiókok (titkosított hálózat- és böngészőlenyomat, csak az admin jelzéshez)
            const xff = String(socket.handshake.headers['x-forwarded-for'] || '').split(',')[0].trim();
            const au = socket.handshake.auth || {};
            Admin.noteAccess(user.username, xff || socket.handshake.address, au.dev, typeof au.hw === 'string' ? au.hw : '');
        } catch (e) { /* jelzés nélkül is megy */ }
        next();
    } catch (err) {
        console.error("Hiba a socket hitelesítés közben:", err);
        next(new Error('SERVER_ERROR'));
    }
});

io.on('connection', (socket) => {
    // v0.1.192: CSÚSZÓ MUNKAMENET – a token 7 napig érvényes, de eddig sosem újult meg, így a naponta játszókat is
    // hetente kidobta ('A munkamenet lejárt'). Ha a token 12 óránál régebbi, csatlakozáskor újat kap a kliens.
    try {
        if (socket.data.username && Date.now() / 1000 - (socket.data.tokenIat || 0) > 12 * 3600) socket.emit('auth_token', { token: issueToken(socket.data.username) });
    } catch (e) { /* a régi token marad */ }
    { const on0 = socket.on.bind(socket); socket.on = (ev, h) => on0(ev, typeof h === 'function' ? (...a) => actionCtx.run({ act: String(ev) }, () => h(...a)) : h); } // v0.1.179: pénznapló
    const username = socket.data.username;
    socket.emit('server_version', { v: BOOT_VERSION, a: ASSET_VERSION }); // a kliens ebből látja, ha éjjel frissült a játék (v0.1.36)
    console.log(`🔌 Új kliens csatlakozott: ${socket.id} (${username})`);
    if (pushHooks) pushHooks.attach(socket); // telefonos értesítés fel/leiratkozás (v0.1.19)
    if (socialHooks) socialHooks.attach(socket); // barátok, csapat, meghívás (v0.1.21)
    if (qrHooks) qrHooks.attach(socket); // QR-matricák beváltása (v0.1.24)
    if (partnerHooks) partnerHooks.attach(socket); // partnerhelyek és kuponok (v0.1.51)
    if (pvpHooks) pvpHooks.attach(socket); // támadás, zsákok (v0.1.26)
    if (partyHooks) partyHooks.attach(socket); // v0.1.177: party
    if (redzoneHooks) redzoneHooks.attach(socket); // v0.1.178: vörös zónák
    if (raidHooks) raidHooks.attach(socket, atShelter); // v0.1.213: menedék-betörés
    if (portyaHooks) portyaHooks.attach(socket); // v0.1.232: portya
    if (naviHooks) naviHooks.attach(socket); // v0.1.179: navigáció
    if (coopHooks) coopHooks.attach(socket); // v0.1.179: közös harc
    if (marketHooks) marketHooks.attach(socket, username); // bank, kereskedő, csere (v0.1.53)
    if (servicesHooks) servicesHooks.attach(socket, username);
    if (npcHooks) npcHooks.attach(socket, username); // NPC-k (v0.1.110)
    if (typeof pwHooks !== 'undefined' && pwHooks) pwHooks.attach(socket, username); // v0.1.143: jelszócsere
    if (typeof nlHooks !== 'undefined' && nlHooks) nlHooks.attach(socket, username); // e-mail hírlevél (v0.1.113) // szolgáltatások, rejtekhely (v0.1.60)

    // Egy fiókhoz egyszerre egy munkamenet tartozhat: az újabb kapcsolat kidobja a régit.
    // A játékos a csatlakozás pillanatától online, így minden válasz és státuszfrissítés eljut hozzá;
    // a pozíció (lat/lng) az első update_position után töltődik ki.
    const now = Date.now();
    const previous = activePlayers[username];
    activePlayers[username] = {
        socketId: socket.id,
        username,
        avatar: socket.data.avatar,
        earlySurvivor: !!socket.data.earlySurvivor,
        lat: null,
        lng: null,
        jumpGraceUntil: now + 90000, // v0.1.148: újracsatlakozás után az első jelek még ugrálhatnak
        since: now,            // v0.1.232: mióta van bent (admin térkép)
        anchor: null,          // az utolsó "valódi" mozgás helye (GPS-szórás szűréséhez)
        lastMovedAt: now,      // pihenéshez: mikor mozdult utoljára
        lastTickAt: now,
        xpMeters: 0,           // a még XP-re nem váltott megtett méterek
        dev: String((socket.handshake.auth && socket.handshake.auth.dev) || '').slice(0, 64) // v0.1.177: party-bónuszhoz (külön eszköz)
    };
    if (previous && previous.socketId !== socket.id) {
        const oldSocket = io.sockets.sockets.get(previous.socketId);
        if (oldSocket) {
            oldSocket.emit('session_replaced');
            oldSocket.disconnect(true);
        }
    }

    if (adminHooks) adminHooks.onConnect(socket, username); // bejelentések, event, hibajelentés, napló
    if (analyticsHooks) analyticsHooks.attach(socket, username); // munkamenet, készülék, hibák, visszajelzés (v0.1.98)
    if (premiumHooks) premiumHooks.onConnect(socket, username); // prémium bolt

    // Offline pihenés jóváírása, majd a friss állapot elküldése
    let comeback = null, staleFlee = null;
    withPlayer(username, (p) => {
        staleFlee = staleCombatOff(p, username, now); // v0.1.162
        // v0.1.101: „Hiányzol a Zónából” – aki legalább 5 napja nem járt itt, csomagot kap
        const cb = Comeback.packFor(p, now);
        if (cb) {
            cb.items.forEach(o => { o.where = giveItem(p, o.key, o.count, 'Visszatérő csomag', username); o.name = (itemDatabase[o.key] || {}).name || o.key; });
            p.money = (p.money || 0) + cb.money;
            p.comebackAt = now;
            comeback = cb;
            Admin.logEvent('comeback', username, { days: cb.days });
        }
        if (p.lastSeen !== null) restFatigue(p, now - p.lastSeen);
        // v0.1.139: otthon, a fekhelyen kilépve gyógyultál (mintha aludtál volna)
        if (p.lastSeen !== null && p.homeBed > 0 && !p.dead && !p.combat && p.hunger > 0 && p.thirst > 0) {
            const maxHp = playerStats(p).maxHp, mins = Math.max(0, now - p.lastSeen) / 60000, before = p.hp;
            p.hp = clamp(p.hp + SurvivalShelter.bedHealAt(p.homeBed) * mins * maxHp / config.REGEN_FULL_MINUTES, 0, maxHp);
            if (p.hp - before >= 1) Admin.logEvent('bed_heal', username, { hp: Math.round(p.hp - before), minutes: Math.round(mins), lvl: p.homeBed });
        }
        p.lastSeen = now;
        if (!p.dead) ensureKeepsake(p, username); // v0.1.153
    }).then(async r => {
        if (r) sendPlayerState(username, r.p); if (r && comeback) setTimeout(() => io.to(socket.id).emit('comeback', comeback), 1500);
        if (r && staleFlee) setTimeout(() => staleCombatAfter(username, staleFlee), 1200);
    })
      .catch(err => console.error("Hiba a játékos betöltésekor:", err));

    // Egységes válasz: hiba esetén csak üzenet, siker esetén előbb a teljes állapot, aztán az üzenet
    const reply = (evt) => (r) => {
        if (!r) return;
        const { p, result } = r;
        if (result.error) {
            io.to(socket.id).emit(evt, { success: false, message: result.error });
            return;
        }
        sendPlayerState(username, p, { leveledUp: !!result.leveledUp });
        io.to(socket.id).emit(evt, { success: true, message: result.message, ...(result.payload || {}) });
    };
    const logError = (label) => (err) => console.error(label, err);

    // --- BIZTONSÁGOS TÁRGY HASZNÁLAT ---
    // (A tárgyak hatásait a 4. csoportban kötjük az items.js adataihoz.)
    // ===== v0.1.34: TERVRAJZ, FEGYVERKIEGÉSZÍTŐ =====
    // ---- KÖNYVEK (v0.1.97): az olvasás időbe telik; közben a kezdőponttól 60 m-en belül kell maradni ----
    socket.on('book_start', (data) => {
        const key = data && typeof data.key === 'string' ? data.key : '';
        const e = freshPos();
        withPlayer(username, freeOnly((p) => {
            const b = SurvivalBooks.BOOKS[key];
            if (!b || countItem(p, key) < 1) return { save: false, error: 'Nincs ilyen könyved.' };
            const st = SurvivalBooks.state(p);
            if (st.reading && st.reading.key !== key) return { save: false, error: `Már olvasol: ${itemName(st.reading.key)}. Előbb fejezd be, vagy hagyd abba.` };
            if (b.kind === 'perk' && st.read.includes(key)) return { save: false, error: 'Ezt már elolvastad. Odaadhatod vagy eladhatod.' };
            if (b.kind === 'sp' && st.sp >= SurvivalBooks.SP_MAX) return { save: false, error: `Ebből az életből már ${SurvivalBooks.SP_MAX} ilyen könyvet elolvastál, többet nem tanulhatsz belőle.` };
            if (!e) return { save: false, error: 'Várd meg a friss GPS pozíciót!' };
            const home = p.shelter ? atShelter(activePlayers[username], p.shelter).ok : !!(residentHome(username) && residentAt(username, residentHome(username)).ok); // v0.1.142
            const ms = SurvivalBooks.readMs(key, home);
            p.books = { ...(normalizeBooks(p.books) || { read: [], sp: 0 }), reading: { key, until: Date.now() + ms, at: Date.now(), lat: e.lat, lng: e.lng } };
            const mins = Math.max(1, Math.round(ms / 60000));
            return { message: `Olvasni kezdted: ${b.name}. ${mins} perc${home ? ' (a menedékben gyorsabb)' : ''}. Közben ne kalandozz el ${SurvivalBooks.READ_RANGE} méternél messzebbre.` };
        })).then(reply('book_result')).catch(logError('Hiba az olvasásnál:'));
    });
    socket.on('book_cancel', () => {
        withPlayer(username, (p) => {
            const st = SurvivalBooks.state(p);
            if (!st.reading) return { save: false };
            p.books = { ...normalizeBooks(p.books) }; delete p.books.reading;
            return { message: 'Abbahagytad az olvasást.' };
        }).then(reply('book_result')).catch(logError('Hiba az olvasásnál:'));
    });
    socket.on('book_finish', () => {
        const e = freshPos();
        withPlayer(username, aliveOnly((p) => {
            const st = SurvivalBooks.state(p), r = st.reading;
            if (!r) return { save: false, error: 'Épp nem olvasol semmit.' };
            if (Date.now() < Number(r.until) - 3000) return { save: false, error: `Még olvasol: ${Math.max(1, Math.ceil((r.until - Date.now()) / 60000))} perc van hátra.` };
            const b = SurvivalBooks.BOOKS[r.key];
            const stop = (msg) => { p.books = { ...normalizeBooks(p.books) }; delete p.books.reading; return { message: msg }; };
            if (countItem(p, r.key) < 1) return stop('Elolvastad volna, de a könyv már nincs nálad.');
            if (!e) return { save: false, error: 'Várd meg a friss GPS pozíciót!' };
            if (distanceMeters(e, { lat: r.lat, lng: r.lng }) > SurvivalBooks.READ_RANGE + 15) return stop('Elkalandoztál olvasás közben, és elvesztetted a fonalat. Kezdd újra, és maradj egy helyben!');
            const books = normalizeBooks(p.books) || { read: [], sp: 0 };
            delete books.reading;
            let msg = '', xp = 0;
            if (b.kind === 'perk') {
                books.read = [...new Set([...books.read, r.key])];
                removeItem(p, r.key, 1); // v0.1.114: elolvasás után szétesik (nem lehet körbeadni)
                msg = `Elolvastad: ${b.name}. Mostantól: ${b.text}. A megsárgult lapok közben szétestek.`; xp = 15;
                const s = b.series && SurvivalBooks.SERIES[b.series];
                if (s && s.books.every(k => books.read.includes(k))) msg += ` A teljes ${s.name} sorozat a tiéd: ${s.text}!`;
            } else if (b.kind === 'sp') {
                books.sp = Math.min(SurvivalBooks.SP_MAX, (books.sp || 0) + 1);
                removeItem(p, r.key, 1); // v0.1.114: elolvasás után szétesik
                p.skills = { ...SurvivalSkills.normalize(p.skills), bonusPts: ((p.skills && p.skills.bonusPts) || 0) + 1 };
                msg = `Elolvastad: ${b.name}. Kaptál 1 képességpontot!`; xp = 25;
            } else {
                removeItem(p, r.key, 1);
                giveItem(p, 'old_newspaper', 1, b.name, username);
                books.mag = { key: r.key, until: Date.now() + SurvivalBooks.MAG_MIN * 60000 };
                msg = `Elolvastad: ${b.name}. ${b.text.charAt(0).toUpperCase() + b.text.slice(1)}.`; xp = 3;
            }
            p.books = books;
            bumpStat(p, 'booksRead');
            const levels = grantXp(p, xp);
            return { leveledUp: levels > 0, message: msg };
        })).then(reply('book_result')).catch(logError('Hiba az olvasásnál:'));
    });

    socket.on('learn_blueprint', (data) => {
        if (!data || typeof data.key !== 'string') return;
        withPlayer(username, freeOnly((p) => {
            const it = itemDatabase[data.key];
            if (!it || it.type !== 'blueprint' || countItem(p, data.key) < 1) return { save: false, error: 'Nincs ilyen tervrajzod.' };
            p.blueprints = p.blueprints || [];
            // Szakácskönyv-lap (v0.1.92): egy még nem ismert konyhai recept
            if (it.learn === 'cook:any') {
                const unknown = (RecipeTools.COOK_BOOK || []).filter(k => !p.blueprints.includes(k));
                if (!unknown.length) return { save: false, error: 'Már minden receptet ismersz. A lapot eladhatod vagy odaadhatod másnak.' };
                const learned = unknown[Math.floor(Math.random() * unknown.length)];
                removeItem(p, data.key, 1);
                p.blueprints.push(learned);
                const rec = craftingRecipes.find(r => r.bp === learned);
                return { message: `Új receptet tanultál: ${rec ? rec.name : learned}. Barkács → Konyha.` };
            }
            if (p.blueprints.includes(it.learn)) return { save: false, error: 'Ezt már ismered. A tervrajzot eladhatod vagy odaadhatod másnak.' };
            removeItem(p, data.key, 1);
            p.blueprints.push(it.learn);
            const STATION_IN = { workshop: ['műhelyben', 'műhelyt'], smelter: ['olvasztóban', 'olvasztót'], dryer: ['szárítóban', 'szárítót'], compost: ['komposztálóban', 'komposztálót'], distiller: ['lepárlóban', 'lepárlót'], lab: ['laborban', 'labort'] };
            // v0.1.131: ha a recept épülethez kötött (pl. műhely), azt is megmondjuk, hol készíthető
            const lrec = craftingRecipes.find(r => r.bp === it.learn), st = lrec && lrec.station;
            const where = st ? SurvivalBuildings.stationTypes(st).map(t => t.split(' / ')[0].toLowerCase()).slice(0, 4).join(', ') : '';
            const what = it.learn.startsWith('shelter:') ? 'Mostantól megépítheted a menedékedben.'
                : st ? `Mostantól barkácsolhatod, de csak ${(STATION_IN[st] || ['műhelyben'])[0]}: menj egy ilyen épülethez (${where}), vagy építs ${(STATION_IN[st] || [0, 'műhelyt'])[1]} a menedékedben${st === 'workshop' || st === 'smelter' ? ' (a csapatbázisotok ' + (st === 'workshop' ? 'barkácsasztala' : 'kohója') + ' is jó)' : ''}, és ott a Barkácsban megtalálod.`
                : 'Mostantól barkácsolhatod (Barkács).';
            return { message: `📜 Megtanultad: ${it.name.replace('Tervrajz: ', '')}. ${what}` };
        })).then(reply('gear_result')).catch(logError('Hiba (kiegészítő / tervrajz):'));
    });
    // KIEGÉSZÍTŐK (v0.1.105): hasznos tárgy a karakterre csatolva (legfeljebb 6, mindegyikből egy); csak innen hat
    socket.on('belt_put', (data) => {
        const idx = data && Number.isInteger(data.index) ? data.index : -1;
        withPlayer(username, freeOnly((p) => {
            const S = SurvivalStats, s = p.inventory[idx], it = s && itemDatabase[s.key];
            if (!s || !it || !S.isBeltItem(s.key, it)) return { save: false, error: 'Ezt nem lehet kiegészítőként a karakterre tenni.' };
            const belt = S.beltList(p);
            if (belt.some(x => x.key === s.key)) return { save: false, error: `Már rajtad van: ${it.name}. Kettő nem ad többet.` };
            if (it.wallet && belt.some(x => itemDatabase[x.key] && itemDatabase[x.key].wallet)) return { save: false, error: 'Már van rajtad pénztárca. Előbb vedd le azt.' };
            if (belt.length >= S.BELT_SIZE) return { save: false, error: `Legfeljebb ${S.BELT_SIZE} kiegészítő lehet rajtad. Előbb vegyél le egyet.` };
            belt.push(newSlot(s.key, s.dur));
            if (s.count > 1) s.count -= 1; else p.inventory.splice(idx, 1);
            p.belt = belt;
            return { message: `Kiegészítőként felvetted: ${it.name}. Mostantól hat, és nem foglal helyet a hátizsákban.` };
        })).then(reply('gear_result')).catch(logError('Hiba (kiegészítő fel):'));
    });
    socket.on('belt_take', (data) => {
        const i = data && Number.isInteger(data.index) ? data.index : -1;
        withPlayer(username, freeOnly((p) => {
            const belt = SurvivalStats.beltList(p), s = belt[i], it = s && itemDatabase[s.key];
            if (!s || !it) return { save: false, error: 'Nincs ilyen kiegészítő.' };
            const ok = canAddItem(p, s.key, 1);
            if (!ok.ok) return { save: false, error: 'Nincs hely a hátizsákodban.' };
            belt.splice(i, 1); p.belt = belt;
            p.inventory.push(newSlot(s.key, s.dur));
            return { message: `Levetted: ${it.name}. A hátizsákodba került, onnan nem hat.` };
        })).then(reply('gear_result')).catch(logError('Hiba (kiegészítő le):'));
    });
    // v0.1.155: KIEGÉSZÍTŐK A FEGYVEREN. A cél fegyver lehet felvett (src 'eq', slot) vagy a hátizsákban (src 'inv', index).
    // A kiegészítő a fegyver kulcsába kerül (állapotával együtt), így a fegyverrel együtt mozog. Leszereléskor 1-et kopik (10 a teljes).
    const gunTarget = (p, t) => {
        if (!t || typeof t !== 'object') return null;
        if (t.src === 'eq' && ['weapon', 'secondary'].includes(t.slot)) {
            const key = p.equipment[t.slot]; if (!key) return null;
            return { key, where: 'eq', set: (nk) => { p.equipment[t.slot] = nk; p.markModified && p.markModified('equipment'); } };
        }
        if (t.src === 'inv' && Number.isInteger(t.index)) {
            const slot = p.inventory[t.index]; if (!slot || !slot.key) return null;
            return { key: slot.key, where: 'inv', set: (nk) => { slot.key = nk; } };
        }
        return null;
    };
    socket.on('mod_attach', (data) => {
        if (!data) return;
        const target = data.target || (['weapon', 'secondary'].includes(data.slot) ? { src: 'eq', slot: data.slot } : null);
        withPlayer(username, freeOnly((p) => {
            const tg = gunTarget(p, target); if (!tg) return { save: false, error: 'Nincs ilyen fegyver.' };
            const w = itemDatabase[tg.key];
            if (!w || w.type !== 'weapon' || !w.reqAmmo) return { save: false, error: 'Kiegészítőt csak lőfegyverre szerelhetsz.' };
            // a kiegészítő: hátizsák-hely (attIndex) vagy kulcs szerint a legépebb darab
            let ai = Number.isInteger(data.attIndex) ? data.attIndex : -1;
            if (ai < 0 && typeof data.key === 'string') { let best = -1; p.inventory.forEach((s, i) => { if (s.key === data.key && (best < 0 || (s.dur || 10) > (p.inventory[best].dur || 10))) best = i; }); ai = best; }
            const as = p.inventory[ai], akey = as && as.key, it = akey && itemDatabase[akey], at = akey && SurvivalGunsmith.ATTACH[akey];
            if (!it || !it.attach || !at) return { save: false, error: 'Nincs ilyen kiegészítőd.' };
            const kind = SurvivalGunsmith.kindOf(ItemKeys.parse(tg.key).pre, itemDatabase[ItemKeys.parse(tg.key).pre]);
            if (!SurvivalGunsmith.fits(akey, kind, ItemKeys.parse(tg.key).pre)) return { save: false, error: `A(z) ${it.name} nem illik erre: ${w.name}.` };
            const P = ItemKeys.parse(tg.key), atts = { ...P.atts }, old = atts[at.mount];
            const d = Math.max(1, Math.min(ItemKeys.ATT_MAX_DUR, Math.round(as.dur === undefined || as.dur === null ? ItemKeys.ATT_MAX_DUR : as.dur)));
            atts[at.mount] = { k: akey, d };
            const nk = ItemKeys.build(P.pre, atts);
            if (!itemDatabase[nk]) return { save: false, error: 'Ezt nem lehet felszerelni.' };
            if (as.count > 1) as.count -= 1; else p.inventory.splice(ai, 1);
            let oldMsg = '';
            if (old) { // a régi kiegészítő lekerül, és közben kopik
                const od = old.d - 1;
                if (od > 0) { p.inventory.push(newSlot(old.k, od)); oldMsg = ` A(z) ${itemDatabase[old.k].name} visszakerült a hátizsákba.`; }
                else oldMsg = ` A(z) ${itemDatabase[old.k].name} leszereléskor tönkrement.`;
            }
            tg.set(nk);
            Admin.logEvent('mod_attach', username, { weapon: P.pre, att: akey });
            return { message: `Felszerelve: ${it.name} → ${w.name} (${SurvivalGunsmith.MOUNTS[at.mount].toLowerCase()}).${oldMsg}` };
        })).then(reply('gear_result')).catch(logError('Hiba (kiegészítő):'));
    });
    socket.on('mod_detach', (data) => {
        if (!data) return;
        const target = data.target || (['weapon', 'secondary'].includes(data.slot) ? { src: 'eq', slot: data.slot } : null);
        withPlayer(username, freeOnly((p) => {
            // a régi, helyhez kötött kiegészítők (amíg át nem kerültek a fegyverbe)
            if (target && target.src === 'eq' && Object.keys(SurvivalGunsmith.legacyMap(p, target.slot)).length) { modsBack(p, target.slot); return { message: 'Leszerelve.' }; }
            const tg = gunTarget(p, target); if (!tg) return { save: false, error: 'Nincs ilyen fegyver.' };
            const P = ItemKeys.parse(tg.key), atts = { ...P.atts };
            const mounts = data.mount ? [data.mount].filter(m => atts[m]) : Object.keys(atts);
            if (!mounts.length) return { save: false, error: 'Ezen nincs kiegészítő.' };
            const back = [], broke = [];
            for (const m of mounts) {
                const a = atts[m], nd = a.d - 1;
                if (nd > 0) { if (!canAddItem(p, a.k, 1).ok) break; p.inventory.push(newSlot(a.k, nd)); back.push(itemDatabase[a.k].name); }
                else broke.push(itemDatabase[a.k].name);
                delete atts[m];
            }
            if (!back.length && !broke.length) return { save: false, error: 'Nincs hely a hátizsákban.' };
            tg.set(ItemKeys.build(P.pre, atts));
            return { message: `${back.length ? `Leszerelve: ${back.join(', ')}.` : ''}${broke.length ? ` Tönkrement leszereléskor: ${broke.join(', ')}.` : ''}`.trim() };
        })).then(reply('gear_result')).catch(logError('Hiba (kiegészítő):'));
    });
    // FEJLESZTETT ALKATRÉSZ beépítése a felvett lőfegyverbe (v0.1.100): műhelyben, legfeljebb 3, a fegyverhez kötve
    socket.on('gun_part_install', (data) => {
        if (!data || typeof data.key !== 'string' || !['weapon', 'secondary'].includes(data.slot)) return;
        withPlayer(username, freeOnly(async (p) => {
            const G = SurvivalGunsmith, up = G.UPGRADES[data.key], wk = p.equipment[data.slot], w = itemDatabase[wk];
            if (!up || countItem(p, data.key) < 1) return { save: false, error: 'Nincs ilyen alkatrészed.' };
            if (!w || !w.reqAmmo || !G.kindOf(wk, w)) return { save: false, error: 'Alkatrészt csak felvett lőfegyverbe építhetsz.' };
            const se = await stationError(p, 'workshop', data.buildingId); if (se) return { save: false, error: se.replace('Ehhez', 'A beépítéshez') };
            p.gunmods = G.normalize(p.gunmods) || {};
            const cur = p.gunmods[data.slot] && p.gunmods[data.slot].key === wk ? p.gunmods[data.slot].parts : [];
            if (cur.includes(data.key)) return { save: false, error: 'Ilyen alkatrész már van ebben a fegyverben.' };
            if (cur.length >= G.MAX_PARTS) return { save: false, error: `Egy fegyverben legfeljebb ${G.MAX_PARTS} fejlesztett alkatrész lehet. Előbb szereld ki az egyiket.` };
            removeItem(p, data.key, 1);
            p.gunmods[data.slot] = { key: wk, parts: [...cur, data.key] }; p.markModified && p.markModified('gunmods');
            return { message: `Beépítve: ${itemDatabase[data.key].name} → ${w.name}. ${up.text[0].toUpperCase() + up.text.slice(1)}.` };
        })).then(reply('gear_result')).catch(logError('Hiba (alkatrész beépítése):'));
    });
    socket.on('gun_part_remove', (data) => {
        if (!data || typeof data.key !== 'string' || !['weapon', 'secondary'].includes(data.slot)) return;
        withPlayer(username, freeOnly(async (p) => {
            const G = SurvivalGunsmith, wk = p.equipment[data.slot];
            const cur = G.modsOf(p, data.slot);
            if (!cur.includes(data.key)) return { save: false, error: 'Ilyen alkatrész nincs ebben a fegyverben.' };
            const se = await stationError(p, 'workshop', data.buildingId); if (se) return { save: false, error: se.replace('Ehhez', 'A kiszereléshez') };
            if (!addItem(p, data.key, 1).ok) return { save: false, error: 'Nincs hely a hátizsákban.' };
            p.gunmods[data.slot] = { key: wk, parts: cur.filter(k => k !== data.key) }; p.markModified && p.markModified('gunmods');
            return { message: `Kiszerelve: ${itemDatabase[data.key].name}.` };
        })).then(reply('gear_result')).catch(logError('Hiba (alkatrész kiszerelése):'));
    });

    // ---- SZEREK (v0.1.96): napi harci szer korlát, függőség, gyengébb hatás elvonáskor ----
    const drugDayKey = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Budapest' });
    const drugLimit = (p) => SurvivalStats.ADDICT.COMBAT_PER_DAY + (skillFx(p).drugPerDay ? 1 : 0);
    const drugUsedToday = (p) => (p.drugDay && p.drugDay.day === drugDayKey() ? num(p.drugDay.n, 0) : 0);
    function drugCheck(p, item) {
        if (item && item.combatDrug && drugUsedToday(p) >= drugLimit(p)) return `Ma már ${drugLimit(p)} harci szert használtál, a szervezeted többet nem bír. Éjfél után újra.`;
        return null;
    }
    // a szer használata után: függőség, hatás (a Füvesember képességeivel), ellenszer
    function drugApply(p, key, item) {
        const fx = skillFx(p), now = Date.now();
        const withdraw = SurvivalStats.addictionLevel(p, now) === 'withdraw';
        let note = '';
        if (item.combatDrug) p.drugDay = { day: drugDayKey(), n: drugUsedToday(p) + 1 };
        if (item.herb) {
            const { min, after, ...b } = item.herb;
            const mainMs = Math.round((min || 0) * 60000 * (min > 1 ? 1 + (fx.drugLong || 0) : 1));
            if (withdraw && min > 1) Object.keys(b).forEach(k => { if (typeof b[k] === 'number' && b[k] > 0) b[k] = Math.round(b[k] * 0.7 * 100) / 100; });
            const until = now + mainMs;
            const hb = { key, name: item.name, until, ...b };
            if (after && after.min) { const { min: am, ...ab } = after; hb.after = { until: until + Math.round(am * 60000 * Math.max(0.4, 1 - (fx.sideShort || 0))), ...ab }; }
            p.herbBuff = hb;
            if (min > 1) note += ` Hatás ${Math.round(mainMs / 60000)} percig.`;
            if (withdraw && min > 1) note += ' Az elvonás miatt gyengébben hat.';
        }
        if (item.clearSide && p.herbBuff && p.herbBuff.after && key !== p.herbBuff.key) { delete p.herbBuff.after; note += ' A mellékhatás elmúlt.'; }
        if (item.cure) {
            const left = Math.max(0, SurvivalStats.addictionPts(p, now) - item.cure);
            p.addiction = left > 0.5 ? { pts: Math.min(left, SurvivalStats.ADDICT.CRAVE - 1), at: now } : null;
            note += ' A sóvárgás elmúlt.';
        }
        if (item.addict) {
            const add = item.addict * (1 - Math.min(0.6, fx.addictSave || 0)) * (fx.addictHalf ? 0.5 : 1);
            const before = SurvivalStats.addictionLevel(p, now);
            p.addiction = { pts: Math.min(SurvivalStats.ADDICT.MAX, SurvivalStats.addictionPts(p, now) + add), at: now };
            const lv = SurvivalStats.addictionLevel(p, now);
            if (lv && lv !== before) note += lv === 'withdraw' ? ' Vigyázz: elvonási tüneteid vannak! Pihenj szerek nélkül, vagy igyál Keserű elixírt.' : ' Kezdesz rászokni: sóvárogsz, ha nem hat szer.';
        }
        if (item.combatDrug) note += ` Ma még ${Math.max(0, drugLimit(p) - drugUsedToday(p))} harci szer.`;
        return note;
    }

    socket.on('use_item', (data) => {
        if (!data || typeof data.itemKey !== 'string') return;

        withPlayer(username, freeOnly((p) => {
            const itemConfig = itemDatabase[data.itemKey];
            if (!itemConfig) return { save: false, error: 'Ismeretlen tárgy!' };
            if (countItem(p, data.itemKey) < 1) return { save: false, error: 'Nincs ilyen tárgy a leltáradban!' };
            if (!SurvivalStats.isConsumable(itemConfig)) return { save: false, error: 'Ezt a tárgyat nem lehet így használni!' };
            if (itemConfig.story && SurvivalStories.STORIES[itemConfig.story]) { // v0.2: MELLÉKSZÁL – elolvasod, és indul a történet
                if (SurvivalStories.active(p.sideQuest)) return { save: false, error: `Előbb fejezd be a mostani történetet: ${SurvivalStories.of(p.sideQuest).TITLE}. A Küldetés gomb alatt találod.` };
                const S = SurvivalStories.STORIES[itemConfig.story], base = {};
                S.STEPS.forEach(st => { base[st.stat] = statOf(p, st.stat); });
                removeItem(p, data.itemKey, 1);
                p.sideQuest = { id: itemConfig.story, start: Date.now(), step: 0, ready: false, base };
                return { message: `${S.intro} Új mellékszál: ${S.TITLE}. A lépéseket a Küldetés gomb alatt találod.` };
            }
            const drugErr = drugCheck(p, itemConfig); if (drugErr) return { save: false, error: drugErr };
            if (itemConfig.cure && SurvivalStats.addictionPts(p) < 1) return { save: false, error: 'Most nincs rá szükséged: nincs függőséged.' };

            // A hatások az items.js "effects" mezőjéből jönnek (éhség, szomjúság, élet, fáradtság)
            // Termosz a leltárban: az italok jobban oltják a szomjat
            let effects = itemConfig.effects;
            // hal: a súlyától függ, mennyit ér nyersen (v0.1.45); a megjelölt darab, különben a legkisebb
            let fishIdx = null;
            if (itemConfig.kg) {
                fishIdx = Number.isInteger(data.index) && p.inventory[data.index] && p.inventory[data.index].key === data.itemKey ? data.index : null;
                if (fishIdx === null) p.inventory.forEach((s, i) => { if (s.key === data.itemKey && (fishIdx === null || SurvivalStats.slotWeight(s, itemConfig) < SurvivalStats.slotWeight(p.inventory[fishIdx], itemConfig))) fishIdx = i; });
                const kg = SurvivalStats.slotWeight({ ...p.inventory[fishIdx], count: 1 }, itemConfig);
                effects = { ...effects, hunger: SurvivalHunting.rawHunger(kg) };
            }
            if (itemConfig.type === 'drink' && effects && effects.thirst > 0 && hasItem(p, 'thermos')) {
                effects = { ...effects, thirst: Math.round(effects.thirst * (1 + config.THERMOS_DRINK_BONUS)) };
            }
            // Képességek: Elsősegély (több gyógyulás), Jó étvágy (az étel és ital többet ér)
            const ufx = skillFx(p);
            if (effects && (ufx.healPct || ufx.foodPct)) {
                effects = { ...effects };
                if (ufx.healPct && effects.hp > 0) effects.hp = Math.round(effects.hp * (1 + ufx.healPct));
                if (ufx.foodPct) ['hunger', 'thirst'].forEach(k => { if (effects[k] > 0) effects[k] = Math.round(effects[k] * (1 + ufx.foodPct)); });
            }
            const changes = SurvivalStats.applyEffects(p, effects, playerStats(p).maxHp);
            if (Object.keys(changes).length === 0 && !(itemConfig.buff && itemConfig.buff.min) && !(itemConfig.herb && itemConfig.herb.min > 1) && !itemConfig.cure && !itemConfig.clearSide) return { save: false, error: 'Most nincs rá szükséged.' };

            // v0.1.120: ha egy konkrét darabra koppintott (pl. a hamarabb romló teára), abból fogy
            const pick = Number.isInteger(data.index) && p.inventory[data.index] && p.inventory[data.index].key === data.itemKey ? p.inventory[data.index] : null;
            if (fishIdx !== null) takeKgSlot(p, data.itemKey, fishIdx);
            else if (pick && !pick.kg) { pick.count -= 1; p.inventory = p.inventory.filter(x => x.count > 0); }
            else removeItem(p, data.itemKey, 1);
            // ételhatás (v0.1.92): az újabb felülírja a régit; evőeszközzel, bögrével tovább tart
            let buffNote = '';
            if (itemConfig.buff && itemConfig.buff.min) {
                const extra = [...new Set(SurvivalStats.beltList(p).map(sl => sl.key))].reduce((m, k) => m + ((itemDatabase[k] && itemDatabase[k].mealBonus) || 0), 0);
                const ms = Math.round(itemConfig.buff.min * 60000 * (1 + Math.min(0.2, extra)));
                const { min, ...b } = itemConfig.buff;
                const before = SurvivalStats.foodBuffs(p).length;
                SurvivalStats.addFoodBuff(p, { key: data.itemKey, name: itemConfig.name, until: Date.now() + ms, ...b }); // v0.2: több ételhatás egyszerre
                if (p.markModified) p.markModified('foodBuff');
                const nowN = SurvivalStats.foodBuffs(p).length;
                buffNote = ` Ételhatás ${Math.round(ms / 60000)} percig.${nowN > 1 ? ` Egyszerre ${nowN} ételhatás hat (legfeljebb ${SurvivalStats.FOOD_MAX}).` : ''}${before >= SurvivalStats.FOOD_MAX && nowN === SurvivalStats.FOOD_MAX ? ' A legrégebbi ételhatás lejárt helyette.' : ''}`;
            }
            // szerhatás (v0.1.93): külön az ételhatástól; az újabb szer felülírja a régit (a mellékhatásával együtt)
            // v0.1.96: függőség, napi korlát, Füvesember képességek, ellenszer
            if (itemConfig.herb || itemConfig.cure || itemConfig.addict || itemConfig.clearSide) buffNote += drugApply(p, data.itemKey, itemConfig);
            if (itemConfig.herbal) bumpStat(p, 'herbUses');
            Admin.logEvent('use', username, { k: data.itemKey }); // elemzés (v0.1.98)
            if (itemConfig.leaves && itemDatabase[itemConfig.leaves]) giveItem(p, itemConfig.leaves, 1, itemConfig.name, username); // pl. az üveg megmarad (v0.1.35)
            markTutorial(p, 'use');
            questEvent(p, username, 'use', null, qFlags());
            const verb = itemConfig.type === 'food' ? 'Megetted' : itemConfig.type === 'drink' ? 'Megittad' : 'Használtad';
            const chText = Object.keys(changes).length ? ` (${describeChanges(changes)})` : '';
            return { message: `${verb}: ${itemConfig.name}${chText}${chText || buffNote ? "." : ""}${buffNote}` };
        })).then(reply('item_use_result')).catch(logError("Hiba tárgy használat során:"));
    });

    // --- BIZTONSÁGOS FELSZERELÉS (EQUIP) ---
    // A tárgy típusa adja a slotot (sisak csak a sisak helyére, fegyver csak a fegyver helyére).
    socket.on('equip_item', (data) => {
        if (!data || typeof data.itemKey !== 'string') return;
        if (data.slotType !== undefined && typeof data.slotType !== 'string') return;
        if (data.index !== undefined && !Number.isInteger(data.index)) return;

        withPlayer(username, freeOnly((p) => {
            const item = itemDatabase[data.itemKey];
            if (!SurvivalStats.isEquippable(item)) return { save: false, error: 'Ezt a tárgyat nem lehet felvenni.' };
            const slot = SurvivalStats.equipSlot(item);
            if (data.slotType !== undefined && data.slotType !== slot) return { save: false, error: 'Ez a tárgy nem erre a helyre való.' };

            // Melyik darabot vesszük fel: amelyikre a játékos koppintott (index), különben a legkevésbé kopottat.
            // A darab a tartósságát magával viszi.
            let invIndex = Number.isInteger(data.index) && p.inventory[data.index] && p.inventory[data.index].key === data.itemKey ? data.index : -1;
            if (invIndex < 0) {
                p.inventory.forEach((s, i) => {
                    if (s.key !== data.itemKey) return;
                    if (invIndex < 0 || (s.dur ?? Infinity) > (p.inventory[invIndex].dur ?? Infinity)) invIndex = i;
                });
            }
            if (invIndex < 0) return { save: false, error: 'A tárgy nincs a leltáradban!' };
            const taken = p.inventory[invIndex];
            if (taken.count > 1) taken.count -= 1; else p.inventory.splice(invIndex, 1);

            const currentEquipped = p.equipment[slot];
            if (currentEquipped) pushItem(p, currentEquipped, 1, p.equipmentDur[slot], { rep: eqRep(p, slot) });
            if (currentEquipped) modsBack(p, slot); // a régi fegyver kiegészítői a hátizsákba kerülnek (v0.1.34, v0.1.100: mind)
            p.equipment[slot] = data.itemKey;
            if (item.durability) p.equipmentDur[slot] = taken.dur === undefined ? item.durability : clamp(Number(taken.dur), 0, item.durability);
            else delete p.equipmentDur[slot];
            setEqRep(p, slot, num(taken.rep, 0)); // v0.1.170

            // Csere után is bele kell férnie (pl. kisebb hátizsákra cserélve)
            const problem = capacityProblem(p);
            if (problem === 'slots') return { save: false, error: 'A csere után nem férne el minden a hátizsákodban!' };
            if (problem === 'weight') return { save: false, error: 'A csere után túl nehéz lenne a csomagod!' };
            markTutorial(p, 'equip');
            return { message: `Felszerelve: ${item.name}` };
        })).then(reply('equip_result')).catch(logError("Hiba felszerelés során:"));
    });

    // --- FELSZERELÉS LEVÉTELE ---
    socket.on('unequip_item', (data) => {
        if (!data || typeof data.slotType !== 'string') return;
        if (!SurvivalStats.EQUIPMENT_SLOTS.includes(data.slotType)) return;

        withPlayer(username, freeOnly((p) => {
            const key = p.equipment[data.slotType];
            if (!key) return { save: false, error: 'Ezen a helyen nincs semmi.' };

            p.equipment[data.slotType] = null;
            pushItem(p, key, 1, p.equipmentDur[data.slotType], { rep: eqRep(p, data.slotType) }); // a levett tárgy megtartja a kopottságát (és a javításai számát)
            delete p.equipmentDur[data.slotType]; setEqRep(p, data.slotType, 0);
            modsBack(p, data.slotType); // a kiegészítők is le

            // A levétel után is bele kell férnie (pl. a hátizsák levétele csökkenti a helyet és a teherbírást)
            const stats = playerStats(p);
            if (stats.used > stats.slots) {
                return { save: false, error: `Nem veheted le! Túl sok tárgy van nálad (${stats.used}/${stats.slots}), pakolj ki előbb!` };
            }
            if (stats.weight > stats.weightHardCap + 1e-9) {
                return { save: false, error: 'Nem veheted le! Utána túl nehéz lenne a csomagod, pakolj ki előbb!' };
            }
            return { message: 'Tárgy levéve a slotról.' };
        })).then(reply('equip_result')).catch(logError("Hiba a levétel során:"));
    });

    // --- FELSZERELÉS JAVÍTÁSA (műhely nélkül, a meglévő készletekkel) ---
    // Ruha, páncél, táska: varrókészlet + 1 rongy (+50%). Lőfegyver: fegyverpucoló készlet (+50%).
    // Közelharci fegyver, íj, parittya: 1 ragasztószalag + kalapács / fogó / multitool (+40%).
    // A készletek (szerszámok) közben 1-et kopnak; ha elfogynak, eltörnek.
    socket.on('repair_item', (data) => {
        if (!data || !['eq', 'inv'].includes(data.source)) return;
        if (data.source === 'eq' && !SurvivalStats.EQUIPMENT_SLOTS.includes(data.slot)) return;
        if (data.source === 'inv' && !Number.isInteger(data.index)) return;

        withPlayer(username, freeOnly(async (p) => {
            // v0.1.48: műhelyben (városi vagy a menedék barkácsasztalánál) kétszer annyit javít
            let inWorkshop = !!(p.shelter && SurvivalShelter.level(p.shelter, 'workbench') >= 1 && atShelter(activePlayers[username], p.shelter).ok) || (!p.shelter && residentStation(username, 'workbench')); // v0.1.142
            let cityWorkshop = false; // v0.1.57: a városi műhelyben a műhelyes pénzért pótolja, ami hiányzik
            if (typeof data.buildingId === 'string' && SurvivalBuildings.parseBuildingId(data.buildingId)) {
                try {
                    const b = await getBuilding(data.buildingId), e = activePlayers[username];
                    cityWorkshop = SurvivalBuildings.stationsAt(b).includes('workshop') && e && e.lat !== null
                        && SurvivalBuildings.distanceToBuilding(e, b) <= config.LOOT_RANGE_METERS + (skillFx(p).lootRange || 0) + config.LOOT_RANGE_TOLERANCE_METERS;
                } catch (err) { cityWorkshop = false; }
                if (cityWorkshop) inWorkshop = true;
            }
            // A javítandó darab: felvett tárgy (equipmentDur) vagy a leltár egy slotja (dur)
            let key, current, setDur, rep, setRep;
            if (data.source === 'eq') {
                key = p.equipment[data.slot];
                if (!key) return { save: false, error: 'Ezen a helyen nincs semmi.' };
                current = p.equipmentDur[data.slot];
                setDur = (v) => { p.equipmentDur[data.slot] = v; };
                rep = eqRep(p, data.slot); setRep = (v) => setEqRep(p, data.slot, v);
            } else {
                const slot = p.inventory[data.index];
                if (!slot) return { save: false, error: 'Ez a tárgy már nincs nálad.' };
                key = slot.key;
                current = slot.dur;
                setDur = (v) => { slot.dur = v; };
                rep = num(slot.rep, 0); setRep = (v) => { slot.rep = v; };
            }
            const item = itemDatabase[key];
            if (!item || !item.wear || !item.durability) return { save: false, error: 'Ezt a tárgyat nem lehet javítani.' };
            // v0.1.170: elhasználódás – minden javítás után kisebb a legnagyobb tartósság
            const gearWear = !(item.type === 'tool'); // a szerszámokra nem vonatkozik
            if (gearWear && rep >= REPAIR_WEAR.MAX - 0.001) return { save: false, error: `${item.name}: annyit javították már, hogy elhasználódott, többé nem javítható. Ideje lecserélni, vagy szedd szét alapanyagnak!` };
            const max = gearWear ? repCap(item, rep) : item.durability;
            if (current === undefined || current >= max) return { save: false, error: gearWear && rep ? `Ez a tárgy nem szorul javításra (az elhasználódása miatt legfeljebb ${max} lehet).` : 'Ez a tárgy nem szorul javításra.' };

            const isGear = GEAR_SLOTS.includes(item.type);
            const isFirearm = item.type === 'weapon' && typeof item.reqAmmo === 'string' && item.reqAmmo.startsWith('ammo_');
            const itemName = (k) => (itemDatabase[k] ? itemDatabase[k].name : k);
            let toolKeys, materials, fraction;
            // Szerelőkészlet (v0.1.48): bármit, nagyot – de csak ha a szokásos szerszám vagy anyag hiányzik, hogy ne fogyjon feleslegesen
            // v0.1.139: a saját menedékedben a raktár holmija is számít (szerszám, rongy, ragasztószalag…), mint a barkácsolásnál
            const home = !!(p.shelter && Array.isArray(p.shelter.stash) && atShelter(activePlayers[username], p.shelter).ok);
            const cnt = (k) => countItem(p, k) + (home ? stashCount(p.shelter, k) : 0);
            const takeN = (k, n) => { const a = Math.min(countItem(p, k), n); if (a > 0) removeItem(p, k, a); if (n - a > 0 && home) takeFromStash(p.shelter, k, n - a); };
            const has = (k, n) => cnt(k) >= (n || 1);
            const normalOk = isGear ? has('sewing_kit') && has('rag')
                : isFirearm ? has('gun_cleaning_kit') || (has('machine_oil') && has('rag'))
                : ['claw_hammer', 'pliers', 'multitool', 'toolbox'].some(k => has(k)) && has('duct_tape');
            let workshopFee = 0, workshopTool = false, workshopNote = '';
            if (!normalOk && has('repair_kit')) { toolKeys = ['repair_kit']; materials = {}; fraction = 0.75; }
            else if (!normalOk && cityWorkshop) {
                // A műhelyes pótolja a hiányzó anyagot a dupla áráért, a szerszámát odaadja, és munkadíjat kér (v0.1.57, csak a wikiben)
                if (isGear) { toolKeys = ['sewing_kit']; materials = { rag: 1 }; fraction = config.REPAIR_GEAR_FRACTION; }
                else if (isFirearm) { toolKeys = ['gun_cleaning_kit']; materials = {}; fraction = config.REPAIR_FIREARM_FRACTION; }
                else { toolKeys = ['claw_hammer', 'pliers', 'multitool', 'toolbox']; materials = { duct_tape: 1 }; fraction = config.REPAIR_OTHER_FRACTION; }
                const missing = [];
                for (const [mat, qty] of Object.entries(materials)) {
                    const lack = Math.max(0, qty - cnt(mat));
                    if (lack) { workshopFee += 2 * lack * MarketValue(itemDatabase, { key: mat }); materials[mat] = qty - lack; missing.push(itemName(mat)); }
                }
                if (!toolKeys.some(k => has(k))) { workshopTool = true; toolKeys = []; missing.push(`${itemName(isGear ? 'sewing_kit' : isFirearm ? 'gun_cleaning_kit' : 'claw_hammer')} (kölcsön)`); }
                workshopFee += WORKSHOP_LABOR(item);
                workshopFee = teamPrice(username, workshopFee); // csapat Törzsvendég kártya (v0.1.69)
                if (Math.floor(p.money || 0) < workshopFee) return { save: false, error: `A műhelyes ${ftx(workshopFee)}-ért megcsinálná (${missing.join(', ')} + munkadíj), de nincs nálad ennyi pénz.` };
                p.money = Math.floor(p.money || 0) - workshopFee;
                Admin.logEvent('money', username, { kind: 'workshop_repair', amount: -workshopFee });
                workshopNote = ` A műhelyes pótolta: ${missing.join(', ')}. Fizettél: ${ftx(workshopFee)}.`;
            }
            else if (isGear) { toolKeys = ['sewing_kit']; materials = { rag: 1 }; fraction = config.REPAIR_GEAR_FRACTION; }
            else if (isFirearm && cnt('gun_cleaning_kit') === 0) {
                // Pucolókészlet nélkül: gépolaj + rongy gyorsjavítás (kisebb hatás, nem kell szerszám)
                if (cnt('machine_oil') < 1 || cnt('rag') < 1) {
                    return { save: false, error: `A javításhoz kell: ${itemName('gun_cleaning_kit')}, vagy 1 ${itemName('machine_oil')} + 1 ${itemName('rag')}.` };
                }
                toolKeys = []; materials = { machine_oil: 1, rag: 1 }; fraction = config.MACHINE_OIL_REPAIR_FRACTION;
            }
            else if (isFirearm) { toolKeys = ['gun_cleaning_kit']; materials = {}; fraction = config.REPAIR_FIREARM_FRACTION; }
            else { toolKeys = ['claw_hammer', 'pliers', 'multitool', 'toolbox']; materials = { duct_tape: 1 }; fraction = config.REPAIR_OTHER_FRACTION; }

            const stashArr = home ? shelterItems(p.shelter) : []; // v0.1.163: a tárolókból is
            const tools = p.inventory.filter(s => toolKeys.includes(s.key) && s.count > 0).map(s => ({ s, from: 'inv' }))
                .concat(stashArr.filter(s => s && toolKeys.includes(s.key) && s.count > 0).map(s => ({ s, from: 'stash' })))
                .map(t => Object.assign(t.s, { __from: t.from }))
                .sort((a, b) => ((a.key === 'toolbox') - (b.key === 'toolbox')) || ((a.dur ?? Infinity) - (b.dur ?? Infinity)));
            if (toolKeys.length > 0 && tools.length === 0) return { save: false, error: `A javításhoz kell: ${toolKeys.map(itemName).join(' vagy ')}.` };
            for (const [mat, qty] of Object.entries(materials)) {
                if (cnt(mat) < qty) return { save: false, error: `A javításhoz kell: ${qty}× ${itemName(mat)}.` };
            }

            for (const [mat, qty] of Object.entries(materials)) if (qty > 0) takeN(mat, qty);
            const after = Math.min(max, current + Math.ceil(max * fraction * (inWorkshop ? 2 : 1) * (1 + (skillFx(p).repairPct || 0)))); // Szerelő
            setDur(after);
            const rep2 = gearWear ? Math.min(REPAIR_WEAR.MAX, Math.round((rep + Math.max(0, after - current) / item.durability) * 1000) / 1000) : rep;
            if (gearWear) setRep(rep2);
            let message = `🔧 Megjavítottad: ${item.name} (${after}/${item.durability}).${inWorkshop ? ' A műhelyben alaposabban ment.' : ''}${workshopNote}${gearWear ? ` Elhasználódás: ${Math.round(rep2 / REPAIR_WEAR.MAX * 100)}%, a legnagyobb tartóssága ${repCap(item, rep2)}${rep2 >= REPAIR_WEAR.MAX - 0.001 ? ', és többé nem javítható' : ''}.` : ''}`;
            questEvent(p, username, 'repair', null, qFlags());
            const tool = tools[0];
            tools.forEach(t => { delete t.__from; });
            const toolFromStash = tool && stashArr.includes(tool);
            if (tool && tool.dur !== undefined) {
                tool.dur -= chance(TOOL_EXTRA_WEAR) ? 2 : 1; // v0.1.170
                if (tool.dur <= 0) {
                    if (toolFromStash) dropShelterSlot(p.shelter, tool); else p.inventory = p.inventory.filter(s => s !== tool);
                    message += ` Eltört: ${itemName(tool.key)}.`;
                }
            }
            return { message };
        })).then(reply('repair_result')).catch(logError("Hiba a javítás során:"));
    });

    // --- TÁRGY ELDOBÁSA (az eldobott tárgy eltűnik) ---
    // v0.1.173: az összes romlott étel kidobása egy koppintással
    socket.on('discard_spoiled', () => {
        withPlayer(username, freeOnly((p) => {
            const n = p.inventory.reduce((a, s) => a + (s && s.key === 'spoiled_food' ? s.count : 0), 0);
            if (!n) return { save: false, error: 'Nincs nálad romlott étel.' };
            p.inventory = p.inventory.filter(s => !(s && s.key === 'spoiled_food'));
            return { message: `Kidobtál ${n} db romlott ételt.` };
        })).then(reply('discard_result')).catch(logError('Hiba a romlott étel kidobásakor:'));
    });
    socket.on('drop_item', (data) => {
        if (!data || typeof data.itemKey !== 'string') return;
        const count = data.count === undefined ? 1 : Math.floor(Number(data.count));
        if (!Number.isFinite(count) || count < 1) return;

        if (itemDatabase[data.itemKey] && itemDatabase[data.itemKey].bound) return io.to(socket.id).emit('drop_result', { success: false, message: 'Ez egy emléktárgy, nem dobhatod el.' }); // v0.1.153
        let ground = null;
        withPlayer(username, freeOnly((p) => {
            const dropIt = itemDatabase[data.itemKey];
            if (dropIt && dropIt.stackable && (p.invLocks || []).includes(data.itemKey)) return { save: false, error: 'Az a tárgy rögzítve van (lakat). Előbb oldd fel a hátizsákban.' }; // v0.1.237
            if (Number.isInteger(data.index) && slotLocked(p, p.inventory[data.index])) return { save: false, error: 'Az a tárgy rögzítve van (lakat). Előbb oldd fel a hátizsákban.' }; // v0.1.256
            if (!Number.isInteger(data.index) && dropIt && !dropIt.stackable) { // v0.1.256: a lakatos darabokhoz nem nyúl
                const free = p.inventory.filter(s => s.key === data.itemKey && !s.lk);
                if (free.length < count) return { save: false, error: free.length ? `Csak ${free.length} nincs rögzítve ebből.` : 'Az a tárgy rögzítve van (lakat). Előbb oldd fel a hátizsákban.' };
                const gone = free.slice(0, count); p.inventory = p.inventory.filter(s => !gone.includes(s));
                ground = gone.map(s => groundCopy(s, 1));
                return { message: `Eldobtál ${count} db-ot: ${dropIt.name}` };
            }
            // Ha a kliens megmondja, melyik helyről (pl. a kopott zseblámpát, nem az újat), pontosan azt dobjuk el
            if (Number.isInteger(data.index)) {
                const slot = p.inventory[data.index];
                if (!slot || slot.key !== data.itemKey) return { save: false, error: 'A leltár közben megváltozott, próbáld újra!' };
                if (slot.count < count) return { save: false, error: 'Nincs ennyi ebből a tárgyból!' };
                slot.count -= count;
                p.inventory = p.inventory.filter(s => s.count > 0);
                ground = [groundCopy(slot, count)];
            } else if (!removeItem(p, data.itemKey, count)) return { save: false, error: 'Nincs ennyi ebből a tárgyból!' };
            else ground = [{ key: data.itemKey, count }];
            const item = itemDatabase[data.itemKey];
            return { message: `Eldobtál ${count} db-ot: ${item ? item.name : data.itemKey}` };
        })).then((r) => {
            if (r && r.result && !r.result.error && ground) { const onGround = dropAtPlayer(username, ground, 'drop', { ms: DROP_KEEP_MS }); if (onGround) r.result.message += '. 10 percig ott marad a földön egy zsákban, ha mégis kellene.'; logDrop(username, ground, onGround); }
            return r;
        }).then(reply('drop_result')).catch(logError("Hiba eldobás során:"));
    });

    // --- TÖBB TÁRGY ELDOBÁSA EGYSZERRE (Kidobás mód) ---
    // A kliens a kijelölt helyeket küldi: [{ index, key }]; minden hely teljes egészében (az egész köteg) eltűnik.
    // A kulcs ellenőrzése miatt egy közben megváltozott leltárnál nem dobunk el rossz tárgyat.
    socket.on('drop_items', (data) => {
        if (!data || !Array.isArray(data.slots) || data.slots.length === 0 || data.slots.length > 200) return;
        if (!data.slots.every(x => x && Number.isInteger(x.index) && typeof x.key === 'string')) return;
        let ground = null;
        withPlayer(username, freeOnly((p) => {
            const indices = [...new Set(data.slots.map(x => x.index))];
            if (indices.length !== data.slots.length) return { save: false, error: 'Hibás kijelölés.' };
            for (const x of data.slots) {
                const slot = p.inventory[x.index];
                if (!slot || slot.key !== x.key) return { save: false, error: 'A leltár közben megváltozott, jelöld ki újra!' };
                if (itemDatabase[slot.key] && itemDatabase[slot.key].bound) return { save: false, error: 'Az emléktárgyat nem dobhatod el.' };
                if (slotLocked(p, slot)) return { save: false, error: 'Kijelöltél egy rögzített (lakatos) tárgyat is. Előbb oldd fel.' }; // v0.1.237
            }
            const dropped = data.slots.map(x => p.inventory[x.index]);
            p.inventory = p.inventory.filter(s => !dropped.includes(s));
            const pieces = dropped.reduce((sum, s) => sum + s.count, 0);
            ground = dropped.map(s => groundCopy(s, s.count));
            return { message: `Kidobtál ${dropped.length} helyet (${pieces} db tárgy).`, payload: { dropped: dropped.length } };
        })).then((r) => {
            if (r && r.result && !r.result.error && ground && ground.length) { const onGround = dropAtPlayer(username, ground, 'drop', { ms: DROP_KEEP_MS }); if (onGround) r.result.message += ' 10 percig ott maradnak a földön egy zsákban, ha mégis kellene valami.'; logDrop(username, ground, onGround); }
            return r;
        }).then(reply('drop_result')).catch(logError("Hiba a több tárgy eldobása során:"));
    });

    // --- LELTÁR RENDEZÉSE (típus, majd név szerint) ---
    // --- ÁTHELYEZÉS A HÁTIZSÁKON BELÜL (húzással): két hely cseréje, vagy a lista végére üres helyre ---
    socket.on('move_item', (data) => {
        if (!data || !Number.isInteger(data.from) || !Number.isInteger(data.to)) return;
        if (data.from < 0 || data.to < 0 || data.from === data.to) return;

        withPlayer(username, freeOnly((p) => {
            const inv = p.inventory;
            if (data.from >= inv.length) return { save: false, error: 'Ez a hely már üres.' };
            if (data.to < inv.length) {
                const tmp = inv[data.from]; inv[data.from] = inv[data.to]; inv[data.to] = tmp;
            } else {
                inv.push(inv.splice(data.from, 1)[0]); // üres helyre: a végére kerül
            }
            return {};
        })).then(reply('move_result')).catch(logError("Hiba a tárgy áthelyezése során:"));
    });

    socket.on('sort_inventory', (data) => {
        const mode = data && SORT_MODES.includes(data.mode) ? data.mode : 'type';
        withPlayer(username, freeOnly((p) => {
            p.inventory = sortInventory(p.inventory, mode);
            return { message: 'Leltár rendezve.' };
        })).then(reply('sort_result')).catch(logError("Hiba a leltár rendezése során:"));
    });
    socket.on('shelter_sort', (data) => { // v0.1.118: a menedék raktárának rendezése (bárhonnan, csak a sorrend változik)
        const mode = data && SORT_MODES.includes(data.mode) ? data.mode : 'type';
        withPlayer(username, freeOnly((p) => {
            if (!p.shelter || !Array.isArray(p.shelter.stash)) return { save: false, error: 'Nincs menedéked.' };
            const bin = binOf(p.shelter, data && data.bin); // v0.1.163: a kiválasztott tároló
            if (bin === 'stash') p.shelter.stash = sortInventory(p.shelter.stash, mode);
            else p.shelter.bins[bin] = sortInventory(SurvivalShelter.binList(p.shelter, bin), mode);
            return { message: `${binName(bin)} rendezve.` };
        })).then(reply('sort_result')).catch(logError("Hiba a raktár rendezése során:"));
    });

    // --- POZÍCIÓ SZINKRON + MOZGÁS (fáradtság, XP) ---
    // v0.1.221: térképszéli jelek – a legközelebbi kereskedő, bank, kórház (legfeljebb 5 mp-enként)
    let blipAt = 0;
    socket.on('blips_get', (data) => {
        if (Date.now() - blipAt < 5000) return; blipAt = Date.now();
        const lat = Number(data && data.lat), lng = Number(data && data.lng);
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return;
        socket.emit('blips', { list: nearestBlips(lat, lng) });
    });
    socket.on('update_position', (data) => {
        if (!data || typeof data.lat !== 'number' || typeof data.lng !== 'number') return;
        if (!Number.isFinite(data.lat) || !Number.isFinite(data.lng)) return;
        if (Math.abs(data.lat) > 90 || Math.abs(data.lng) > 180) return;

        const entry = activePlayers[username];
        if (!entry || entry.socketId !== socket.id) return; // csak az aktív munkamenet mozgathatja a játékost

        const now = Date.now();
        const previousPosition = entry.lat === null ? null : { lat: entry.lat, lng: entry.lng };
        const previousAt = entry.positionAt;
        // v0.1.146: újracsatlakozáskor a kliens a régi, utolsó ismert helyét küldi (pl. a telefon lezárása előttit).
        // Ha a szerver már tud egy helyet, ezt figyelmen kívül hagyjuk; ha nem, átvesszük, de a következő valódi jel nem számít ugrásnak.
        const staleFix = data.stale === true || (typeof data.age === 'number' && data.age > 15000); // v0.1.148: a 15 mp-nél régebbi GPS-jel is régi
        if (staleFix && previousPosition) return;
        if (!staleFix) gpsStatNote(username, data, now); // v0.1.229: csalásfigyelő (pontosság, magasság, remegés)
        if (!staleFix && portyaHooks) portyaHooks.onPosition(username, data.lat, data.lng); // v0.1.232
        const afterStale = !!entry.staleFix;
        entry.staleFix = staleFix;
        if (staleFix || afterStale) entry.anchor = null; // a mozgás a valódi jeltől számít

        // GPS-ugrás (pl. hamisítás): pár száz méter szinte azonnal. Nem számít, és egy ideig nem lehet lootolni.
        let jumped = false;
        // v0.1.148: újracsatlakozás után 90 mp-ig, és amikor az oldal épp most került előtérbe (lezárt telefon), nem figyeljük az ugrást
        const grace = now < num(entry.jumpGraceUntil, 0) || data.resumed === true;
        // v0.1.228: KILÉPÉSES UGRÁS – a kilépés / újracsatlakozás nem takarhatja el a valószerűtlen helyváltást
        // (pl. 2 perc alatt 25 km). Az utolsó ismert helyhez mérünk, akkor is, ha közben bontott a kapcsolat.
        if (!staleFix && (!previousPosition || grace || afterStale)) {
            const lk = lastKnownPos.get(username);
            if (lk && now - lk.t < 6 * 3600000) {
                const jump = distanceMeters(lk, data), seconds = Math.max(1, (now - lk.t) / 1000), kmh = (jump / seconds) * 3.6;
                if (jump >= Math.max(config.JUMP_MIN_METERS, 400) && kmh >= config.JUMP_MIN_SPEED_KMH && !(Number(data.accuracy) > 150) && !(entry.relogJumpAt && now - entry.relogJumpAt < 60000)) { // v0.1.250: kis ugrás is számít újratöltés után (eddig csak 3 km felett)
                    entry.relogJumpAt = now;
                    Admin.logEvent('gps_jump', username, { m: Math.round(jump), kmh: Math.round(kmh), relog: true }); gpsJumpAt.set(username, now);
                    entry.lootBlockedUntil = now + config.JUMP_LOOT_BLOCK_SECONDS * 1000; lootBlockUntil.set(username, entry.lootBlockedUntil);
                    io.to(socket.id).emit('player_notice', { message: `⚠️ A GPS-pozíciód hirtelen nagyot ugrott. ${Math.round(config.JUMP_LOOT_BLOCK_SECONDS / 60)} percig nem kutathatsz át épületet.` });
                }
            }
        }
        if (previousPosition && previousAt && !afterStale && !grace) {
            const jump = distanceMeters(previousPosition, data);
            const seconds = Math.max(1, (now - previousAt) / 1000);
            if (jump >= config.JUMP_MIN_METERS && (jump / seconds) * 3.6 >= config.JUMP_MIN_SPEED_KMH) {
                jumped = true;
                Admin.logEvent('gps_jump', username, { m: Math.round(jump), kmh: Math.round((jump / seconds) * 3.6) }); // v0.1.225
                gpsJumpAt.set(username, now); gpsStreak.delete(username);
                entry.lootBlockedUntil = now + config.JUMP_LOOT_BLOCK_SECONDS * 1000; lootBlockUntil.set(username, entry.lootBlockedUntil);
                entry.anchor = null; // a mozgás az új helytől számít tovább
                io.to(socket.id).emit('player_notice', {
                    message: `⚠️ A GPS-pozíciód hirtelen nagyot ugrott. ${Math.round(config.JUMP_LOOT_BLOCK_SECONDS / 60)} percig nem kutathatsz át épületet.`
                });
            }
        }

        if (!staleFix) lastKnownPos.set(username, { lat: data.lat, lng: data.lng, t: now }); // v0.1.228
        entry.lat = data.lat;
        entry.lng = data.lng;
        entry.positionAt = now;
        // v0.1.120: az utolsó jelzések a menedékhez (mediánhoz); a nagyon pontatlanokat (200 m felett) kihagyjuk
        const acc0 = typeof data.accuracy === 'number' && Number.isFinite(data.accuracy) ? data.accuracy : 999;
        if (!staleFix) entry.acc = acc0; // v0.1.146: a Saját ház lerakásához
        if (acc0 <= 200) { (entry.fixes || (entry.fixes = [])).push({ lat: data.lat, lng: data.lng, t: now }); if (entry.fixes.length > 40) entry.fixes.shift(); }
        // Csak a közelben lévők kapnak értesítést (a régi és az új hely körül), és a mozgó játékos is a saját listáját
        sendNearby(username);
        notifyAround([previousPosition, { lat: data.lat, lng: data.lng }], username);

        // Mozgásnak csak a pontos GPS jel számít
        const accuracy = typeof data.accuracy === 'number' && Number.isFinite(data.accuracy) ? data.accuracy : Infinity;
        if (accuracy > config.MOVE_MAX_ACCURACY_METERS) return;

        if (jumped) return;
        // v0.1.141: egy helyben állva (főleg épületben) a GPS ide-oda ugrál – ez eddig mozgásnak számított: fárasztott, és nem hagyta pihenni.
        // Az utolsó 3 pontos jel mediánjával simítunk, és a küszöb legalább akkora, mint a jel pontatlansága.
        const mf = entry.moveFixes || (entry.moveFixes = []);
        mf.push({ lat: data.lat, lng: data.lng, t: now }); while (mf.length > 3) mf.shift();
        const fresh3 = mf.length === 3 && now - mf[0].t < 90000;
        const med = (arr) => arr.slice().sort((x, y) => x - y)[1];
        const here = fresh3 ? { lat: med(mf.map(f => f.lat)), lng: med(mf.map(f => f.lng)) } : { lat: data.lat, lng: data.lng };
        if (!entry.anchor) { entry.anchor = here; entry.anchorAt = now; return; }

        const moved = distanceMeters(entry.anchor, here);
        if (moved < Math.max(config.MOVE_JITTER_METERS, accuracy)) return; // GPS-szórás, nem valódi mozgás

        const speedKmh = (moved / Math.max(1, (now - entry.anchorAt) / 1000)) * 3.6;
        entry.anchor = here;
        entry.anchorAt = now;
        entry.lastMovedAt = now;
        if (speedKmh > config.MOVE_MAX_SPEED_KMH) return; // járművel: nem jár érte XP és nem fáraszt

        entry.xpMeters += moved * (1 + (entry.walkXpBonus || 0)); // iránytű / térkép: több XP
        const xp = Math.floor(entry.xpMeters / config.MOVE_XP_METERS);
        entry.xpMeters -= xp * config.MOVE_XP_METERS;

        // v0.1.119: ha már vár egy mozgás-mentés a sorban, csak hozzáadjuk (nem állítunk sorba újabbat, így a kutatás nem vár rájuk)
        const pend = entry.pendMove || (entry.pendMove = { moved: 0, xp: 0, here: null, queued: false });
        pend.moved += moved; pend.xp += xp; pend.here = here;
        if (pend.queued) return;
        pend.queued = true;
        const job = pend.job = {};
        withPlayer(username, aliveOnly((p) => {
            const moved = pend.moved, xp = pend.xp, here = pend.here;
            pend.moved = 0; pend.xp = 0; pend.queued = false;
            addFatigue(p, moved * config.FATIGUE_PER_METER);
            bumpStat(p, 'walkedMeters', moved);
            if (!p.lifeStartedAt) p.lifeStartedAt = Date.now();
            let levels = xp > 0 ? grantXp(p, xp) : 0;
            if (xp > 0) seasonAdd(p, 'xp', Math.round(xp * WALK_SEASON_BONUS)); // v0.2: a séta többet ér a szezonban (bérlet és ranglista)
            // Első lépések: "sétálj 100 métert" (v0.1.19)
            if (p.stats && p.stats.walkedMeters >= SurvivalTutorial.WALK_METERS) levels += markTutorial(p, 'walk');
            // Küldetések (v0.1.20): séta és új területek
            seasonAdd(p, 'meters', moved);
            if (socialHooks) socialHooks.onWalk(username, moved); // a csapat heti közös sétájához
            const qr = questEvent(p, username, 'move', { meters: moved, lat: here.lat, lng: here.lng, night: SurvivalSun.isNight(here.lat, here.lng, new Date(Date.now())) }, qFlags());
            levels += qr.levels;
            if (qr.newCell && p.quests.weekly.some(x => x.kind === 'w_towns' && !x.done)) townCheck(here);
            // A cipő a gyaloglástól is kopik (5 km-enként 1)
            const notices = [];
            if (p.equipment.shoes && !SurvivalStats.isBroken(p, 'shoes')) {
                p.walkMeters += moved;
                while (p.walkMeters >= config.SHOE_WEAR_METERS) {
                    p.walkMeters -= config.SHOE_WEAR_METERS;
                    const notice = wearEquipment(p, 'shoes', 1);
                    if (notice) notices.push(notice);
                }
            }
            return { leveledUp: levels > 0, notices };
        })).then(r => {
            if (!r) return;
            (r.result.notices || []).forEach(message => io.to(socket.id).emit('player_notice', { message }));
            sendPlayerState(username, r.p, { leveledUp: !!r.result.leveledUp });
        }).catch(logError("Hiba a mozgás feldolgozásakor:")).finally(() => { if (pend.job === job) pend.queued = false; });
    });

    // a recepthez / alkatrész beépítéséhez kellő munkahely (menedék, csapatbázis vagy a térképen lévő épület); hiba esetén a szöveg
    async function stationError(p, station, buildingId) {
        // v0.1.47: a térképen lévő műhelyben / olvasztóban (autószerviz, géptelep, gyár, autóbontó),
        // vagy – kiváltságként – a menedék saját barkácsasztalánál / olvasztókemencéjénél
        const st = SurvivalShelter.STATIONS[station], label = SurvivalBuildings.STATION_LABELS[station] || 'Műhely';
        let homeOk = (p.shelter && SurvivalShelter.hasStation(p.shelter, station) && atShelter(activePlayers[username], p.shelter).ok) || (!p.shelter && (residentStation(username, st) || (station === 'bench' && residentStation(username, 'workbench')))); // v0.1.142: lakótársként is; v0.1.178: munkapad (vagy barkácsasztal)
        // v0.1.71: a csapatbázis műhelye / kohója is jó
        if (!homeOk && socialHooks && socialHooks.teams && socialHooks.teams.baseStation) { try { homeOk = await socialHooks.teams.baseStation(username, station); } catch (err) { homeOk = false; } }
        // v0.1.246: ha a menedékben megvan a munkahely, csak a hely/GPS nem stimmel, azt mondjuk meg (ne azt, hogy építsen munkapadot)
        const homeHas = !homeOk && p.shelter && SurvivalShelter.hasStation(p.shelter, station);
        if (homeHas) { // otthon állva a telefon ritkábban küld GPS-t: a menedékben 15 percig az utolsó ismert hely is elég
            const e0 = activePlayers[username];
            if (e0 && e0.lat !== null && e0.positionAt && Date.now() - e0.positionAt <= 15 * 60000 && homeDistance(e0, p.shelter) <= SurvivalShelter.RANGE_METERS) return null;
        }
        const homeErr = homeHas ? `${(atShelter(activePlayers[username], p.shelter).error || 'Ehhez a menedékednél kell lenned!').replace(/!$/, '.')} ${/^[aáeéiíoóöőuúüű]/i.test(label) ? 'Az' : 'A'} ${label.toLowerCase()} megvan a menedékedben, de csak ott állva használhatod. Ha ott vagy, várj pár másodpercet a GPS-re, és próbáld újra.` : null;
        if (homeErr && !SurvivalBuildings.stationTypes(station).length) return homeErr;
        if (!homeOk && !SurvivalBuildings.stationTypes(station).length) return `Ehhez ${label.toLowerCase()} kell: a menedékedben építheted meg, és mellette állva készítheted (Menedék → ${label}).`; // v0.1.93: csak otthon (szárító)
        if (!homeOk) {
            const e = activePlayers[username];
            let b = null;
            if (typeof buildingId === 'string' && SurvivalBuildings.parseBuildingId(buildingId)) { try { b = await getBuilding(buildingId); } catch (err) { b = null; } }
            const where = SurvivalBuildings.stationTypes(station).map(t => t.split(' / ')[0].toLowerCase()).join(', ');
            if (homeErr && (!b || !SurvivalBuildings.stationsAt(b).includes(station))) return homeErr;
            if ((!b || !SurvivalBuildings.stationsAt(b).includes(station)) && station === 'bench') return `Ehhez munkapad kell: építs egy Egyszerű munkapadot a menedékedben (Garázs, tervrajz nem kell hozzá), és mellette állva elkészítheted. Városi műhelyben is megy (néhány ${where} épületben, kis kalapács jelzi).`; // v0.1.178
            if (!b || !SurvivalBuildings.stationsAt(b).includes(station)) return `Ehhez ${label.toLowerCase()} kell. Keress egyet a térképen: néhány ${where} épületben van (kis ${({ smelter: 'láng', lab: 'kémcső', distiller: 'üveg' })[station] || 'kalapács'} jelzi), és koppints rá.`;
            if (!e || e.lat === null || SurvivalBuildings.distanceToBuilding(e, b) > config.LOOT_RANGE_METERS + (skillFx(p).lootRange || 0) + config.LOOT_RANGE_TOLERANCE_METERS) return `Túl messze vagy a(z) ${label.toLowerCase()} épületétől. Menj közelebb!`;
        }
        return null;
    }

    // --- CRAFTOLÁS ---
    socket.on('craft_item', async (data) => {
        if (!data || typeof data.recipeKey !== 'string') return;
        // v0.1.223: LAKÓTÁRS – a közös menedéknél a közös raktár (és tárolók) alapanyaga is számít, ha kivehet és barkácsolhat.
        // A hiányzó alapanyagot előbb kivesszük a tulajdonos raktárából (foglalás), a barkácsolás ebből fogyaszt, a maradék visszakerül.
        let reserved = null, resLive = null, rh = null;
        try {
            const h = residentHome(username), rc = craftingRecipes.find(r => r.key === data.recipeKey);
            if (h && h.perms.craft && h.perms.take && rc && !rc.byKg) {
                const pre = await withPlayer(username, freeOnly((p) => {
                    if (p.shelter || residentAt(username, h).error) return { save: false, need: null };
                    const need = {};
                    for (const [k, q] of Object.entries(rc.req || {})) { const short = q - countItem(p, k); if (short > 0) need[k] = short; }
                    if (rc.water && !RecipeTools.WATER_SOURCES.some(k => countItem(p, k) >= rc.water + (rc.req[k] || 0))) need.__water = rc.water;
                    return { save: false, need };
                }));
                const need = pre && pre.result && pre.result.need;
                if (need && Object.keys(need).length) {
                    const got = {};
                    const r = await withPlayer(h.owner, (op) => {
                        const sh = op.shelter;
                        if (!sh || !sh.residents.some(x => x.u === username && x.perms.take && x.perms.craft)) return { save: false };
                        const plan = Object.entries(need).filter(([k]) => k !== '__water');
                        if (need.__water) { const wk = RecipeTools.WATER_SOURCES.find(k => stashCount(sh, k) >= need.__water + (need[k] || 0)); if (wk) plan.push([wk, need.__water]); }
                        const take = {}; plan.forEach(([k, n]) => { take[k] = (take[k] || 0) + n; });
                        const ok = Object.entries(take).filter(([k, n]) => stashCount(sh, k) >= n);
                        if (!ok.length) return { save: false };
                        for (const [k, n] of ok) { takeFromStash(sh, k, n); got[k] = n; shelterLog(sh, username, 'take', k, n); }
                        if (op.markModified) op.markModified('shelter');
                        return {};
                    });
                    if (r && !r.result.error && Object.keys(got).length) { reserved = got; rh = h; }
                }
            }
        } catch (e) { reserved = null; }
        const giveBack = async () => {
            if (!reserved) return;
            const left = Object.entries(resLive || reserved).filter(([, n]) => n > 0);
            if (!left.length) return;
            await withPlayer(rh.owner, (op) => { if (!op.shelter) return { save: false }; left.forEach(([k, n]) => { if (!stashPut(op.shelter, { key: k, count: n })) op.shelter.stash.push({ key: k, count: n }); }); if (op.markModified) op.markModified('shelter'); return {}; });
        };

        withPlayer(username, freeOnly(async (p) => {
            const out = await craftCore(p);
            if (!out || out.error || out.save === false) resLive = null; // nem sikerült: minden foglalt anyag visszajár
            return out;
        })).then(async (res) => { await giveBack().catch(logError('Közös raktár visszatöltés:')); return res; }).then(reply('craft_result')).catch(logError("Hiba a szerver oldali craftolás során:"));

        async function craftCore(p) {
            const recipe = craftingRecipes.find(r => r.key === data.recipeKey);
            if (!recipe) return { save: false, error: 'Ismeretlen recept!' };
            if (recipe.station === 'lab' && lvlOf(p) < LEVEL_GATES.lab) return { save: false, error: `A laborhoz és a Zóna-szerekhez ${LEVEL_GATES.lab}. szint kell.` }; // v0.1.234
            if (recipe.gunBuild && ((itemDatabase[recipe.result] || {}).tier || 1) >= 4 && lvlOf(p) < LEVEL_GATES.militaryCraft) return { save: false, error: `Katonai fegyvert ${LEVEL_GATES.militaryCraft}. szinttől tudsz összerakni.` };
            if (recipe.station) { const se = await stationError(p, recipe.station, data.buildingId); if (se) return { save: false, error: se }; }
            if (recipe.event === 'newyear' && !SurvivalNewYear.active(Date.now(), winterTest())) return { save: false, error: 'Ezt csak szilveszterkor (dec. 31. – jan. 1.) lehet barkácsolni.' };
            if (recipe.bp && !(p.blueprints || []).includes(recipe.bp)) return { save: false, error: recipe.bp.startsWith('cook:') ? 'Ezt a receptet még nem ismered: egy szakácskönyv-lapból tanulhatod meg.' : 'Ehhez előbb el kell olvasnod a tervrajzát.' };
            if (recipe.event === 'winter' && !SurvivalWinter.active(Date.now(), winterTest())) return { save: false, error: 'A díszeket csak a Fagyos Csend alatt (dec. 6. – jan. 6.) lehet barkácsolni.' };
            const itemName = (key) => (itemDatabase[key] ? itemDatabase[key].name : key);
            // v0.1.134: a saját menedékedben a raktár holmija is számít (alapanyag, víz, gyufa, szerszám) – nem kell előbb kipakolni
            const home = !!(p.shelter && Array.isArray(p.shelter.stash) && atShelter(activePlayers[username], p.shelter).ok);
            resLive = reserved ? { ...reserved } : null; // v0.1.223: a közös raktárból foglalt anyag
            const haveN = (k) => countItem(p, k) + (resLive && resLive[k] || 0) + (home && !(recipe.byKg && itemDatabase[k] && itemDatabase[k].kg) ? stashCount(p.shelter, k) : 0);
            const takeN = (k, n) => { const a = Math.min(countItem(p, k), n); if (a > 0) removeItem(p, k, a); let rest = n - a; if (rest > 0 && resLive && resLive[k]) { const r = Math.min(resLive[k], rest); resLive[k] -= r; rest -= r; } if (rest > 0 && home) takeFromStash(p.shelter, k, rest); };

            // v0.2: a saját tűzhelynél a tűzhely edénye és tüze is számít (bogrács, állvány, tepsi, tűzrakás nem kell)
            const ownHearth = !!(recipe.fire && p.shelter && SurvivalShelter.level(p.shelter, 'hearth') >= 1 && atShelter(activePlayers[username], p.shelter).ok);
            const reqList = Object.entries(recipe.req).filter(([k]) => !(ownHearth && SurvivalCooking.HEARTH_FREE_MATS.includes(k)));
            for (const [matKey, reqQty] of reqList) {
                if (haveN(matKey) < reqQty) {
                    return { save: false, error: `Nincs elég alapanyag: ${itemName(matKey)} (Kellene: ${reqQty})` };
                }
            }

            // Szétszedés a tárgy lapjáról: a kiválasztott leltárhely darabja fogy (pl. épp a tönkrement póló)
            let chosen = null;
            if (Number.isInteger(data.index) && recipe.cat === 'Szétszerelés') {
                const sl = p.inventory[data.index];
                if (sl && recipe.req[sl.key] && sl.count >= recipe.req[sl.key]) chosen = sl;
            }

            // Szerszámok: nem fogynak el, de kopnak. Több lehetőségnél a legkopottabbat használjuk el előbb,
            // a szerszámosládát (ami mindent pótol) csak akkor, ha nincs más.
            const usedTools = [];
            for (const entry of recipe.tools || []) {
                const options = RecipeTools.toolOptions(entry);
                if (ownHearth && options.some(k => SurvivalCooking.HEARTH_TOOLS.includes(k))) continue; // v0.2: a tűzhely edénye
                const candidates = p.inventory.concat(SurvivalStats.beltList(p), home ? shelterItems(p.shelter) : []).filter(s => (options.includes(s.key) || options.includes(baseKeyOf(s.key))) && s.count > 0 && !usedTools.includes(s) && s !== chosen); // a kiegészítők is (v0.1.105)
                // v0.1.95: a kézben (felszerelésben) lévő tárgy is számít szerszámnak (pl. a tűzoltó balta fegyverként)
                if (candidates.length === 0) {
                    const eqSlot = Object.keys(p.equipment || {}).find(sl => (options.includes(p.equipment[sl]) || options.includes(baseKeyOf(p.equipment[sl]))) && !usedTools.some(u => u.equipSlot === sl)
                        && !(itemDatabase[p.equipment[sl]] && itemDatabase[p.equipment[sl]].durability && (p.equipmentDur || {})[sl] <= 0));
                    if (eqSlot) { usedTools.push({ equipSlot: eqSlot, key: p.equipment[eqSlot] }); continue; }
                }
                if (candidates.length === 0) {
                    return { save: false, error: `Hiányzó szerszám: ${options.map(itemName).join(' vagy ')}` };
                }
                candidates.sort((a, b) => ((a.key === 'toolbox') - (b.key === 'toolbox')) || ((a.dur ?? Infinity) - (b.dur ?? Infinity)));
                usedTools.push(candidates[0]);
            }

            // Víz: bármilyen víz jó, a legolcsóbbat használjuk (szennyezett csapvíz előbb)
            let waterKey = null;
            if (recipe.water) {
                waterKey = RecipeTools.WATER_SOURCES.find(k => haveN(k) >= recipe.water + (recipe.req[k] || 0)) || null;
                if (!waterKey) return { save: false, error: `Víz kell hozzá: ${recipe.water} adag (bármilyen, a szennyezett is jó).` };
            }

            // Tűzgyújtás: gyufa (elfogy), ha nincs, a tűzgyújtó rúd (kopik)
            let fireMatch = false;
            // A menedék tűzhelyénél nem kell tüzet gyújtani (v0.1.12)
            const atHearth = recipe.fire && ((SurvivalShelter.level(p.shelter, 'hearth') >= 1 && atShelter(activePlayers[username], p.shelter).ok) || (!p.shelter && residentStation(username, 'hearth'))); // v0.1.142: lakótárs is
            // kempingfőző: nem kell tüzet gyújtani, a főző kopik 1-et (v0.1.35)
            const stove = recipe.fire && !atHearth && mostWorn(p, 'camping_stove', s => !usedTools.includes(s));
            if (stove) usedTools.push(stove);
            // v0.2: a már égő tábortűz mellett (15 perc, 60 m) nem kell újra tüzet gyújtani
            const me = activePlayers[username];
            const campfireOn = recipe.fire && !atHearth && !stove && p.campfire && Number(p.campfire.until) > Date.now() && me && me.lat !== null
                && SurvivalBuildings.haversine(me.lat, me.lng, p.campfire.lat, p.campfire.lng) <= SurvivalCooking.CAMPFIRE.RANGE_M;
            let litFire = false;
            // v0.2: a saját menedék tűzhelyén sorba kerül a főzés (saját idővel), ehhez égnie kell a tűzhelynek
            const hearthQueue = recipe.fire && atHearth && p.shelter && SurvivalShelter.level(p.shelter, 'hearth') >= 1 && atShelter(activePlayers[username], p.shelter).ok;
            if (hearthQueue) {
                const ck = p.shelter.cook || {};
                if (!SurvivalCooking.fireLeft(ck, Date.now())) return { save: false, error: 'A tűzhely nem ég. Előbb gyújtsd be (Menedék → Tűzhely → BEGYÚJT): tűzifa, faszén, raklap, deszka vagy 3 faág kell hozzá, gyufa nem.' };
                if ((ck.q || []).length >= SurvivalCooking.QUEUE_MAX) return { save: false, error: `A tűzhelyen egyszerre legfeljebb ${SurvivalCooking.QUEUE_MAX} étel fér el. Vedd ki, ami elkészült.` };
            }
            if (recipe.fire && !atHearth && !stove && !campfireOn) {
                litFire = true;
                const [match, rod, lighter] = RecipeTools.FIRE_STARTERS;
                const lighterSlot = lighter && mostWorn(p, lighter, s => !usedTools.includes(s) && !(s.dur <= 0)); // v0.1.176: hüvelyöngyújtó előbb (az üres nem jó)
                if (lighterSlot) usedTools.push(lighterSlot);
                else if (haveN(match) >= 1 + (recipe.req[match] || 0)) fireMatch = true;
                else {
                    const rodSlot = mostWorn(p, rod, s => !usedTools.includes(s));
                    if (!rodSlot) return { save: false, error: `Tüzet kell gyújtani: ${itemName(match)}, ${itemName(rod)} vagy ${itemName(lighter)} kell hozzá. Tipp: gyufa a házakban és a kisboltokban akad; a menedék tűzhelyén gyufa nélkül főzhetsz, és egy meggyújtott tűz 15 percig ég.` };
                    usedTools.push(rodSlot);
                }
            }

            // Előbb elvesszük az alapanyagokat (ez helyet szabadíthat fel), aztán megnézzük, elfér-e a termék.
            // Ha nem fér el, semmi nem mentődik (save: false), így az alapanyagok sem vesznek el.
            let kgUsed = 0; // sütés súly szerint (v0.1.45): a legnagyobb halak fogynak előbb
            for (const [matKey, reqQty] of reqList) {
                if (chosen && chosen.key === matKey) {
                    chosen.count -= reqQty;
                    if (chosen.count <= 0) p.inventory = p.inventory.filter(s => s !== chosen);
                } else if (recipe.byKg && itemDatabase[matKey] && itemDatabase[matKey].kg) {
                    for (let i = 0; i < reqQty; i++) kgUsed += takeKgSlot(p, matKey, i === 0 && Number.isInteger(data.index) ? data.index : null, true) || 0;
                } else takeN(matKey, reqQty);
            }
            if (fireMatch) takeN(RecipeTools.FIRE_STARTERS[0], 1);
            if (litFire && activePlayers[username] && activePlayers[username].lat !== null) p.campfire = { lat: activePlayers[username].lat, lng: activePlayers[username].lng, until: Date.now() + SurvivalCooking.CAMPFIRE.MIN * 60000 }; // v0.2
            if (waterKey) takeN(waterKey, recipe.water);
            const result = recipe.result || recipe.key;
            let count = recipe.byKg ? SurvivalHunting.portions(kgUsed) : (recipe.count || 1);
            // Bográcsos étel (v0.1.92): 1 adag + tányéronként 1, merőkanállal legfeljebb servings, nélküle 2
            let servingNote = '';
            if (recipe.servings) {
                const plates = p.inventory.filter(sl => itemDatabase[sl.key] && itemDatabase[sl.key].serving).reduce((n, sl) => n + sl.count, 0);
                const cap = hasItem(p, 'ladle_spoon') ? recipe.servings : Math.min(2, recipe.servings);
                count = Math.max(1, Math.min(cap, 1 + plates));
                if (count < recipe.servings) servingNote = ` (${count} adag: ${plates < recipe.servings - 1 ? 'több tányérral' : ''}${plates < recipe.servings - 1 && cap < recipe.servings ? ' és ' : ''}${cap < recipe.servings ? 'merőkanállal' : ''} többet szedhetsz)`;
            }
            // nyúzás vadászkéssel: +1 hús (v0.1.42)
            if (recipe.cat === 'Vadászat' && usedTools.some(sl => baseKeyOf(sl.key) === 'hunting_knife') && recipe.extra) count += 1;
            let queued = null, toStash = false;
            if (hearthQueue) { // v0.2: a tűzhelyre kerül, később veheted ki
                const ck = p.shelter.cook = p.shelter.cook || {}; ck.q = ck.q || [];
                queued = { k: recipe.key, res: result, n: count, start: Date.now(), ready: Date.now() + SurvivalCooking.cookMinutes(recipe) * 60000 };
                ck.q.push(queued); bumpStat(p, 'hearthCooks', 1);
                if (p.markModified) p.markModified('shelter');
            } else {
                let added = addItem(p, result, count);
                // v0.1.257: a menedékben készült nagy, nehéz holmi (kanapé, szekrény) kocsi nélkül a menedék raktárába kerül
                if (!added.ok && added.reason === 'cart' && p.shelter && atShelter(activePlayers[username], p.shelter).ok) {
                    for (let i = 0; i < count; i++) { if (!stashPut(p.shelter, newSlot(result))) { for (let j = 0; j < i; j++) takeFromStash(p.shelter, result, 1); return { save: false, error: 'Nincs hely a menedék raktárában ennek a nagy tárgynak.' }; } }
                    if (p.markModified) p.markModified('shelter');
                    added = { ok: true }; toStash = true;
                }
                if (!added.ok) return { save: false, error: CAPACITY_MESSAGES[added.reason] };
            }
            const putMore = (n) => queued ? (queued.n += n, true) : addItem(p, result, n).ok;
            // több termék egy receptből (pl. nyúzás: hús + bőr + csont)
            const extraGot = [], extraLost = [];
            Object.entries(recipe.extra || {}).forEach(([k, n]) => { if (!itemDatabase[k]) return; const w = giveItem(p, k, n, 'Barkácsolás'); if (w === 'bag') extraGot.push(`${n} ${itemName(k)}`); else if (!w) extraLost.push(itemName(k)); });
            const cfx = skillFx(p);
            // Takarékos (Mesterember): eséllyel 1 alapanyag visszajár (nem a szétszedett tárgy)
            let thrift = '';
            const bonusOk = !NO_CRAFT_BONUS.has(recipe.key); // v0.1.125: körbebarkácsolható receptre nincs dupla / visszajáró
            if (bonusOk && chance(cfx.matSave)) {
                const mats = Object.keys(recipe.req).filter(k => !(chosen && chosen.key === k) && itemDatabase[k] && !itemDatabase[k].durability);
                const back = mats[Math.floor(Math.random() * mats.length)];
                if (back && addItem(p, back, 1).ok) thrift = ` ♻️ Visszajárt: 1 ${itemName(back)}.`;
            }
            // Bőkezű kéz / Feltaláló: dupla adag (ha elfér)
            if (bonusOk && chance(cfx.craftDouble) && putMore(count)) count *= 2;
            else if (bonusOk && recipe.brew && chance(cfx.brewDouble) && putMore(count)) count *= 2; // Kotyvasztó (v0.1.96)
            // Óvatos kéz (v0.1.96): a laborban eséllyel nem fogy a fiola / fecskendő
            if (recipe.station === 'lab' && cfx.vialSave) ['glass_vial', 'syringe'].forEach(k => { if (recipe.req[k] && chance(cfx.vialSave)) giveItem(p, k, recipe.req[k], 'Labor', username); });

            // Kopás: minden kopó szerszámból 1 tartósság; 0-nál eltörik
            const broken = [], eqWear = [];
            usedTools.forEach(slot => {
                if (slot.equipSlot) { const w = wearEquipment(p, slot.equipSlot, 1); if (w) eqWear.push(w); return; }
                if (slot.dur === undefined) return;
                if (chance(cfx.toolSave)) return; // Szerszámkímélés
                slot.dur -= chance(TOOL_EXTRA_WEAR) ? 2 : 1; // v0.1.170: 25%-kal gyorsabban kopnak
                if (slot.dur <= 0 && slot.key === 'trench_lighter') { slot.dur = 0; eqWear.push('🔥 Kiürült a Lövészárok-öngyújtó: töltsd újra lámpaolajjal (Barkács → Eszközök és fény).'); return; } // v0.1.176: nem vész el
                if (slot.dur <= 0) {
                    p.inventory = p.inventory.filter(s => s !== slot);
                    p.belt = SurvivalStats.beltList(p).filter(s => s !== slot);
                    if (home) dropShelterSlot(p.shelter, slot);
                    broken.push(itemName(slot.key));
                }
            });

            bumpStat(p, 'itemsCrafted', count);
            Admin.logEvent('craft_r', username, { r: recipe.key, n: count }); // elemzés (v0.1.98)
            markTutorial(p, 'craft');
            questEvent(p, username, 'craft', { count, ornament: recipe.event === 'winter' }, qFlags());
            if (cfx.craftXp) grantXp(p, cfx.craftXp); // Mesterremek
            const baseCount = recipe.servings ? count : recipe.byKg ? SurvivalHunting.portions(kgUsed) : (recipe.count || 1);
            if (recipe.cat === 'Konyha' && itemDatabase[result] && itemDatabase[result].type === 'food') questEvent(p, username, 'cook', { count: 1 }, qFlags()); // v0.1.92
            if (recipe.dry) bumpStat(p, 'herbsDried', count); // v0.1.93
            if (recipe.brew) { bumpStat(p, 'herbBrews', count); questEvent(p, username, 'brew', { count: 1 }, qFlags()); }
            let message = `Sikeresen megbarkácsoltad: ${recipe.name}${count > 1 ? ` (${count} db)` : ''}!${count > baseCount ? ' ✨ Dupla adag!' : ''}${recipe.byKg ? ` (${SurvivalHunting.fmtKg(kgUsed)} halból)` : ''}${thrift}`;
            if (recipe.cat === 'Szétszerelés') { // v0.1.50: szétszedéskor azt írjuk, mit kaptál
                const src = Object.keys(recipe.req)[0];
                message = `Szétszedted: ${itemName(src)}. Kaptál: ${[`${count} ${itemName(result)}`].concat(extraGot).join(', ')}.${count > baseCount ? ' ✨ Dupla adag!' : ''}${thrift}`;
            } else if (extraGot.length) message += ` Mellé: ${extraGot.join(', ')}.`;
            if (extraLost.length) message += ` Nem fért el: ${extraLost.join(', ')}.`;
            if (servingNote) message += servingNote;
            if (broken.length > 0) message += ` Eltört: ${broken.join(', ')}.`;
            if (eqWear.length > 0) message += ' ' + eqWear.join(' ');
            if (reserved) message += ' (A közös raktárból is.)';
            if (cfx.craftXp) message += ` +${cfx.craftXp} XP.`; // v0.1.263: látszódjon a barkácsolásért kapott XP
            if (typeof toStash !== 'undefined' && toStash) message += ' Nagy tárgy: a menedék raktárába tettem, kocsi nélkül nem tudod magaddal vinni.';
            if (queued) message = `Feltetted a tűzhelyre: ${recipe.name}${count > 1 ? ` (${count} adag)` : ''}. Kb. ${SurvivalCooking.cookMinutes(recipe)} perc múlva kész, addig elmehetsz.${thrift}`; if (queued && cfx.craftXp) message += ` +${cfx.craftXp} XP.`; // v0.2.2: a tűzhelyen főzésért járó XP is látszódjon
            else if (litFire) message += ` A tüzed még ${SurvivalCooking.CAMPFIRE.MIN} percig ég: addig a közelében gyufa nélkül főzhetsz tovább.`;
            else if (campfireOn) message += ` (A tüzednél, még kb. ${Math.max(1, Math.ceil((p.campfire.until - Date.now()) / 60000))} percig ég.)`;
            return { message, payload: { broken, queued: !!queued } };
        }
    });

    // --- LOOTOLÁS (csalásbiztos) ---
    // A kliens csak az épület azonosítóját küldi. A szerver:
    //  1. ellenőrzi a fáradtságot, a helyet és a friss GPS pozíciót,
    //  2. maga kérdezi le az épületet az OSM-ből (típus, hely), és megnézi a távolságot,
    //  3. atomi művelettel lezárja az épületet mindenki számára (ha már zárva van, elutasít),
    //  4. sorsol: találkozás (az épülettípus veszélyessége szerint), majd a loot-tábla alapján 1-3 tárgy.
    let lastLootRequestAt = 0;
    // v0.1.225: GPS-ellenőrzés az adminnak – minden kutatásnál: milyen messze állt az épülettől, mennyire pontos a GPS,
    // és mennyit mozgott / mennyi idő telt el az előző kutatás óta (ebből látszik a valószínűtlen sebesség)
    let lastSearchPos = null;
    const gpsInfo = (building) => {
        const e = activePlayers[username]; if (!e || !Number.isFinite(e.lat)) return {};
        const o = { acc: Math.round(num(e.acc, 0)) };
        if (building && Number.isFinite(building.lat)) o.d = Math.round(distanceMeters(e, building));
        const t = Date.now();
        if (lastSearchPos) { o.mv = Math.round(distanceMeters(lastSearchPos, e)); o.sec = Math.round((t - lastSearchPos.t) / 1000); if (o.sec > 0 && o.mv > 0) o.kmh = Math.round(o.mv / o.sec * 3.6); }
        lastSearchPos = { lat: e.lat, lng: e.lng, t };
        return o;
    };
    const SEARCH_WALK_SLACK_M = 40; // v0.1.86
    let activeSearch = null; // folyamatban lévő átkutatás ezen a kapcsolaton: { buildingId, readyAt }

    // Közös ellenőrzés a kutatás kezdetéhez és befejezéséhez. Hibánál { error }, különben { entry, building, now }.
    async function lootPrecheck(p, buildingId) {
        if (redzoneHooks && redzoneHooks.inBossFight(username)) return { error: 'Most a főellenséggel harcolsz!' }; // v0.1.178
        if (p.fatigue >= 100) return { error: 'Teljesen kimerültél! Pihenned kell.' };
        const entry = activePlayers[username];
        const now = Date.now();
        if (entry && (lootBlockUntil.get(username) || 0) > num(entry.lootBlockedUntil, 0)) entry.lootBlockedUntil = lootBlockUntil.get(username); // v0.1.250
        if (entry && entry.lootBlockedUntil > now) {
            const seconds = Math.ceil((entry.lootBlockedUntil - now) / 1000);
            return { error: `A GPS-pozíciód nemrég hirtelen ugrott. Várj még ${seconds} másodpercet!` };
        }
        const dangerUntil = p.dangerUntil[buildingId];
        if (dangerUntil && dangerUntil > now) {
            const minutes = Math.max(1, Math.ceil((dangerUntil - now) / 60000));
            return { error: `Az ellenség még bent van, ahonnan elmenekültél. Gyere vissza később! (kb. ${minutes} perc)` };
        }
        if (!entry || entry.lat === null || !entry.positionAt || now - entry.positionAt > config.POSITION_MAX_AGE_SECONDS * 1000) {
            return { error: 'Várd meg a friss GPS pozíciót!' };
        }
        let building;
        try {
            building = await getBuilding(buildingId);
        } catch (err) {
            if (err.code === 'NOT_FOUND') return { error: 'Ez az épület nem található.' };
            return { error: 'Nem sikerült azonosítani az épületet. Próbáld újra egy kicsit később!' };
        }
        if (building.type === OWN_HOUSE_TYPE) return { error: 'Ez egy játékos saját háza: itt nincs mit átkutatni.' }; // v0.1.146
        if (SurvivalBuildings.isAtm(building.type)) return { error: 'Egy pénzautomatát nem lehet átkutatni. Koppints rá: pénzt vehetsz fel vagy fizethetsz be.' }; // v0.1.161
        // partnerhely (v0.1.51): csak amikor be van kapcsolva és szezon van; az alatta lévő OSM épület nem kutatható külön
        if (building.type === 'Partnerhely' && !(partnerHooks && partnerHooks.liveByBuilding(buildingId))) return { error: 'Ez a hely most zárva van.' };
        if (building.type !== 'Partnerhely' && partnerHooks && partnerHooks.isHidden(building)) return { error: 'Ez az épület nem található.' };
        const distance = SurvivalBuildings.distanceToBuilding(entry, building); // nagy létesítménynél a szélétől
        const range = config.LOOT_RANGE_METERS + (skillFx(p).lootRange || 0) // Hosszú kar (Felderítő)
            + (SurvivalBuildings.typeInfo(building.type).lootRangeBonus || 0)   // pl. pláza: messzebbről is
            + newbieRange(p);                                                     // v0.1.133: kezdő hatótáv
        const fence = fenceBonus(p, entry, building);                            // v0.1.141: Csapszegvágó, kerítésen át
        // v0.1.86: ha a kutatást itt elkezdte, a befejezéshez +SEARCH_WALK_SLACK_M mozgástér jár (nem kell megállni a csík alatt)
        const slack = activeSearch && activeSearch.buildingId === buildingId ? SEARCH_WALK_SLACK_M : 0;
        if (distance > range + fence + config.LOOT_RANGE_TOLERANCE_METERS + slack) {
            const hint = SurvivalBuildings.isFenced(building.type) && !fence && distance <= range + SurvivalBuildings.FENCE_BONUS_M + config.LOOT_RANGE_TOLERANCE_METERS + slack
                ? ((p.inventory || []).some(s => s && baseKeyOf(s.key) === 'bolt_cutters') ? ' A kerítésen át csak akkor jutsz be, ha gyalog jöttél ide, és nem a menedéked mellől.' : ' Egy Csapszegvágóval átjutnál a kerítésen.') : '';
            return { error: `Túl messze vagy az épülettől! (${Math.round(distance)} m - menj ${range} méteren belülre)${hint}` };
        }
        // v0.1.164: „átjutottál a kerítésen”: bekerített helyen, csapszegvágóval – jobb zsákmány (kevesebb üres, nagyobb szerencse), a vágó kopik
        const cutIn = SurvivalBuildings.isFenced(building.type) && (p.inventory || []).some(s => s && baseKeyOf(s.key) === 'bolt_cutters' && s.count > 0);
        return { entry, building, now, fenced: cutIn || distance > range + config.LOOT_RANGE_TOLERANCE_METERS + slack };
    }

    // --- ÁTKUTATÁS KEZDETE (v0.1.10) ---
    // Az átkutatás időbe telik (épülettípustól függően 15/30/60 mp). A kliens a csík végén küldi a loot_building-et;
    // a szerver csak akkor fogadja el, ha ugyanennél az épületnél elkezdte, és letelt az idő.
    socket.on('search_start', (data) => {
        if (!data || !SurvivalBuildings.parseBuildingId(data.buildingId)) return;
        const buildingId = data.buildingId;
        // v0.1.119: az épületet és a zárat már a sorban állás alatt, párhuzamosan lekérjük
        getBuilding(buildingId).catch(() => null);
        const lockP = currentLock(buildingId).catch(() => 0);
        withPlayer(username, freeOnly(async (p) => {
            const check = await lootPrecheck(p, buildingId);
            if (check.error) return { save: false, error: check.error, payload: { buildingId } };
            const isPartner = check.building.type === 'Partnerhely';
            const until = isPartner ? partnerHooks.userLock(username, buildingId) : await lockP;
            if (until > check.now) {
                const minutes = Math.max(1, Math.ceil((until - check.now) / 60000));
                const msg = isPartner ? `Ezt a helyet nemrég átkutattad. Gyere vissza később! (kb. ${minutes} perc)` : `Ezt az épületet nemrég kifosztották. Gyere vissza később! (kb. ${minutes} perc)`;
                return { save: false, error: msg, payload: { buildingId }, lockInfo: { [buildingId]: until } };
            }
            const seconds = Math.round(SurvivalBuildings.searchSeconds(check.building.type) * config.SEARCH_TIME_SCALE * (1 - Math.min(0.6, (skillFx(p).searchFast || 0) + gloveSearch(p))) * 10) / 10; // Gyakorlott kutató + kesztyű (v0.1.34)
            activeSearch = { buildingId, readyAt: check.now + seconds * 1000, fenced: !!check.fenced }; // v0.1.152: a kezdéskor dől el, hogy a kerítésen át kutat-e
            return { save: false, payload: { buildingId, seconds, buildingName: check.building.name } };
        })).then(r => {
            if (!r) return;
            if (r.result && r.result.lockInfo) socket.emit('building_status', { locks: r.result.lockInfo });
            socket.emit('search_started', r.result.error
                ? { success: false, message: r.result.error, buildingId }
                : { success: true, ...r.result.payload });
        }).catch(logError("Hiba az átkutatás indításakor:"));
    });

    socket.on('search_cancel', () => { activeSearch = null; });
    // v0.1.124: a játékos telefonján mért idő a koppintástól a visszaszámlálás indulásáig (hálózat + szerver együtt)
    // v0.1.124: a telefon akadása (ha a böngésző sokat dolgozik, pl. térképrajzolás, a koppintás is késik): percenként átlag és csúcs
    socket.on('perf_phone', (d) => { const a = Number(d && d.avg), m = Number(d && d.max); if (isFinite(a) && a >= 0 && a < 60000) perfNote('phone', Math.round(a)); if (isFinite(m) && m >= 0 && m < 60000) perfNote('phoneMax', Math.round(m)); });
    socket.on('perf_tap', (d) => { const ms = Number(d && d.ms); if (isFinite(ms) && ms >= 0 && ms < 60000) perfNote('tap', Math.round(ms)); });

    // --- PARTNERHELY: ami nem fért el (v0.1.51) ---
    // A helyszínen vehető el (ugyanaz a távolság, mint a kutatásnál), annyi, amennyi befér; a többi tovább vár.
    socket.on('partner_left_take', (data) => {
        if (!partnerHooks || !data || !SurvivalBuildings.parseBuildingId(data.buildingId)) return;
        const buildingId = data.buildingId;
        let remaining = null;
        withPlayer(username, freeOnly(async (p) => {
            const partner = partnerHooks.liveByBuilding(buildingId);
            if (!partner) return { save: false, error: 'Ez a hely most zárva van.' };
            let building;
            try { building = await getBuilding(buildingId); } catch (e) { return { save: false, error: 'Ez a hely nem található.' }; }
            const far = cacheReach(p, building);
            if (far) return { save: false, error: far };
            const items = await partnerHooks.leftGet(username, buildingId);
            if (!items.length) return { save: false, error: 'Itt nincs ott hagyott holmid.' };
            const taken = [];
            let problem = null;
            items.forEach(it => {
                while (it.count > 0 && !problem) {
                    const added = addItem(p, it.key, 1);
                    if (!added.ok) { problem = added.reason; break; }
                    it.count -= 1;
                    const prev = taken.find(t => t.key === it.key); if (prev) prev.count += 1; else taken.push({ key: it.key, count: 1 });
                }
            });
            if (!taken.length) return { save: false, error: (CAPACITY_MESSAGES[problem] || 'Nem fér el.') + ' A holmid továbbra is itt vár.' };
            remaining = items.filter(it => it.count > 0);
            await partnerHooks.leftSet(username, buildingId, remaining);
            const names = taken.map(t => `${t.count > 1 ? t.count + '× ' : ''}${(itemDatabase[t.key] || {}).name || t.key}`).join(', ');
            return { message: `Eltetted: ${names}.${remaining.length ? ' ' + CAPACITY_MESSAGES[problem] + ' A többi itt vár tovább.' : ''}`, payload: { buildingId } };
        })).then(r => {
            reply('partner_left_result')(r);
            if (r && !r.result.error) socket.emit('partner_left', { buildingId, items: remaining || [] });
        }).catch(logError('Hiba a partnerhelyen hagyott holmi elvételekor:'));
    });

    // --- GYORSSÁV: tárgy kitűzése / levétele ---
    // { slot: 0..2, key: tárgykulcs | null }. Csak fogyasztható tárgy tűzhető ki; egy tárgy csak egy helyen lehet.
    socket.on('set_quickbar', (data) => {
        if (!data || !Number.isInteger(data.slot) || data.slot < 0 || data.slot >= QUICKBAR_SIZE) return;
        const key = data.key === null ? null : data.key;
        const QB_SPECIAL = ['firework', 'sparkler', 'horn']; // v0.1.264: a tűzijáték, a csillagszóró és a duda is kitűzhető
        if (key !== null && (typeof key !== 'string' || !itemDatabase[key] || !(SurvivalStats.isConsumable(itemDatabase[key]) || QB_SPECIAL.includes(itemDatabase[key].special)))) return;
        withPlayer(username, (p) => {
            const bar = normalizeQuickbar(p.quickbar);
            if (key !== null) { const i = bar.indexOf(key); if (i >= 0) bar[i] = null; }
            bar[data.slot] = key;
            p.quickbar = bar;
            if (key) markTutorial(p, 'pin');
            return { message: key ? `Kitűzve a gyorssávra: ${itemDatabase[key].name}` : 'Levetted a gyorssávról.' };
        }).then(reply('quickbar_result')).catch(logError("Hiba a gyorssáv beállításakor:"));
    });

    socket.on('loot_building', (data) => {
        if (!data || !SurvivalBuildings.parseBuildingId(data.buildingId)) return;
        const buildingId = data.buildingId;
        const requestedAt = Date.now();
        if (pvpHooks && pvpHooks.inFight(username)) { io.to(socket.id).emit('loot_result', { success: false, message: '🔫 Harcban vagy egy túlélővel! Előbb fejezd be.' }); return; }
        if (requestedAt - lastLootRequestAt < config.LOOT_COOLDOWN_MS) {
            io.to(socket.id).emit('loot_result', { success: false, message: 'Lassabban! Egyszerre csak egy épületet kutathatsz át.' });
            return;
        }
        lastLootRequestAt = requestedAt;

        withPlayer(username, freeOnly(async (p) => {
            // (Teli táskával is lehet kutatni: a talált holmi az épületben marad, a Zsákmány ablakból lehet elvenni)
            // Átkutatási idő: csak az előbb elkezdett és letelt kutatást fogadjuk el
            if (config.SEARCH_TIME_SCALE > 0) {
                if (!activeSearch || activeSearch.buildingId !== buildingId) {
                    return { save: false, error: 'Előbb kezdd el az épület átkutatását!' };
                }
                if (Date.now() + config.SEARCH_GRACE_MS < activeSearch.readyAt) {
                    return { save: false, error: 'Még nem végeztél az átkutatással!' };
                }
            }
            const startedFenced = !!(activeSearch && activeSearch.buildingId === buildingId && activeSearch.fenced);
            const check = await lootPrecheck(p, buildingId);
            if (check.error) { activeSearch = null; return { save: false, error: check.error }; }
            activeSearch = null;
            if (startedFenced) check.fenced = true; // v0.1.152: eddig a kutatás közbeni mozgástér miatt a Csapszegvágó nem kopott
            const { building, now } = check;
            // v0.1.141: a kerítésen át kutatva a Csapszegvágó kopik
            let fenceNote = '';
            if (check.fenced) {
                const bc = p.inventory.filter(s => s && baseKeyOf(s.key) === 'bolt_cutters').sort((a, b) => (a.dur ?? 99) - (b.dur ?? 99))[0];
                if (bc) { if (bc.dur === undefined) bc.dur = (itemDatabase.bolt_cutters.durability || 30); bc.dur -= 1; fenceNote = ' Átvágtad a kerítést.'; if (bc.dur <= 0) { p.inventory = p.inventory.filter(s => s !== bc); fenceNote += ' A Csapszegvágó eltört.'; } }
            }

            const lockedUntil = now + config.LOOT_LOCK_HOURS * 60 * 60 * 1000;
            // partnerhely (v0.1.51): mindenki csak magának zárja le, így egyszerre bárki kutathat ott
            const isPartnerPlace = building.type === 'Partnerhely';
            if (isPartnerPlace && !(await partnerHooks.lockFor(username, buildingId, lockedUntil))) {
                const until = partnerHooks.userLock(username, buildingId);
                const minutes = Math.max(1, Math.ceil((until - now) / 60000));
                return { save: false, error: `Ezt a helyet nemrég átkutattad. Gyere vissza később! (kb. ${minutes} perc)`, lockInfo: { [buildingId]: until } };
            }
            if (!isPartnerPlace && !(await lockBuilding(buildingId, username, now, lockedUntil))) {
                const until = await currentLock(buildingId);
                const minutes = Math.max(1, Math.ceil((until - now) / 60000));
                return { save: false, error: `Ezt az épületet nemrég kifosztották. Gyere vissza később! (kb. ${minutes} perc)`, lockInfo: { [buildingId]: until } };
            }

            const info = SurvivalBuildings.typeInfo(building.type);
            // partnerhely (v0.1.51): a partner saját tárgyai és kuponja; a biztonságos zónában nincs mutánstámadás
            const partner = partnerHooks ? partnerHooks.liveByBuilding(buildingId) : null;
            const safeZone = partner || (partnerHooks && partnerHooks.zoneAt(building));
            // v0.1.172: AZ ELSŐ KUTATÁSOK – az első kutatáson nincs ellenség, és az első 3 sosem üres (hogy az első percben megérje)
            const firstFinds = num(p.stats && p.stats.buildingsLooted, 0) < 3;
            const firstEver = num(p.stats && p.stats.buildingsLooted, 0) < 1;
            const rzFx = (!safeZone && redzoneHooks) ? redzoneHooks.buildingEffect(building) : null; // v0.1.178: vörös zóna
            const encBase = rzFx ? Math.min(rzFx.enc.ENC_CAP, info.encounter * ENCOUNTER_MULT * rzFx.enc.ENC_MULT + rzFx.enc.ENC_ADD) : Math.min(0.6, info.encounter * ENCOUNTER_MULT);
            if (!safeZone && !firstEver && Math.random() < encBase * (1 - Math.min(0.6, skillFx(p).encounterSave || 0)) * (1 - Math.min(0.6, SurvivalStats.buffSum(p, 'calm')))) { // Csendes léptek, Csendfű-füstölő (v0.1.93)
                // Körös harc indul: a lootot csak győzelem után kapja meg (menekülésnél semmit)
                const night = SurvivalSun.isNight(building.lat, building.lng, new Date(Date.now())); // éjjel Árnyék is jöhet
                p.combat = Combat.createCombat(p, { id: buildingId, name: building.name, type: building.type }, info, undefined, { night, itemDatabase });
                try { if (npcHooks) npcHooks.onEvent(p, username, 'fight', {}); } catch (e) { /* v0.2: harc nélküli út megszakad */ }
                if (rzFx) { p.combat.enemy = redzoneHooks.zoneEnemy(p, rzFx); p.combat.zone = rzFx.zone; } // v0.1.178: a zóna szörnye
                p.combat.lockedUntil = lockedUntil;
                if (partyHooks) partyHooks.fightAlert(username, `${p.combat.enemy.name} (${building.name})`); // v0.1.177
                Admin.logEvent('search', username, { bt: building.type, enc: true, ...gpsInfo(building) }); // elemzés (v0.1.98)
                return {
                    lockedUntil,
                    message: `Veszély! ${p.combat.enemy.avatar} ${p.combat.enemy.name} támadt rád az épületben!`,
                    payload: { items: [], skipped: [], buildingId, lockedUntil, buildingName: building.name, encounter: { started: true } }
                };
            }

            const droneFound = partner ? null : droneMod.takeRoll(building.id); // v0.2: a drón már látta, mi van benne: pontosan azt kapod
            const pick = partner ? { factor: 1, broke: false } : useLockpick(p);
            const lootOpts = { ...skillFx(p), lucky: check.fenced || hasItem(p, 'chimney_sweep') || hasItem(p, 'rabbit_foot') || hasItem(p, 'zx_patko'), nyTest: winterTest(), teamLoot: (teamPerks(p).loot || 0) / 100, repeat: lootRepeat(p, building.id), level: lvlOf(p), rz: !!rzFx };
            const found = partner ? partnerHooks.rollLoot(partner, Admin.lootMultiplier())
                : droneFound || rollBuildingLoot(building, pick.factor * (check.fenced ? config.FENCE_EMPTY_FACTOR : 1), lootOpts);
            // v0.1.177: KÖZÖS KUTATÁS – ha egy jogosult partytárs is ott áll, több a zsákmány (egy második sorsolás fele) és fele a fáradtság
            const helpers = (!partner && partyHooks) ? await partyHooks.helpersAt(username, building, SurvivalBuildings.distanceToBuilding).catch(() => []) : [];
            let rzFind = null;
            if (rzFx && !partner && Math.random() < RZ_LOOT.FIND) { // v0.1.260: zóna-lelet
                let good = [];
                for (let i = 0; i < 4 && !good.length; i++) { // csak értékes fajta: nem étel, nem anyag
                    const pool = rollBuildingLoot({ id: 'rz-' + building.id, type: RZ_LOOT.FROM, name: building.name, lat: building.lat, lng: building.lng }, 0, { level: lootOpts.level, rz: true });
                    good = pool.filter(x => itemDatabase[x.key] && RZ_LOOT.TYPES.includes(itemDatabase[x.key].type));
                }
                const it = good.length ? good[Math.floor(Math.random() * good.length)] : null;
                if (it && itemDatabase[it.key] && found.length < PARTY_MAX_STACKS) { const prev = found.find(f => f.key === it.key); if (prev) prev.count += it.count; else found.push({ ...it }); rzFind = it; }
            }
            if (rzFind) { const e0 = activePlayers[username]; if (e0) io.to(e0.socketId).emit('server_notice', { text: `Zóna-lelet: ${itemDatabase[rzFind.key].name}${rzFind.count > 1 ? ` ×${rzFind.count}` : ''}. A vörös zónában értékesebb holmi is akad.` }); }
            if (rzFx && !partner && Math.random() < 0.5) { // v0.1.178: a vörös zónában több holmi
                rollBuildingLoot(building, pick.factor, lootOpts).forEach(it => { const prev = found.find(f => f.key === it.key); if (prev) prev.count += it.count; else if (found.length < PARTY_MAX_STACKS) found.push(it); });
            }
            if (helpers.length && !droneFound) {
                const extra = rollBuildingLoot(building, pick.factor * (check.fenced ? config.FENCE_EMPTY_FACTOR : 1), lootOpts);
                extra.forEach(it => {
                    if (Math.random() >= PARTY_EXTRA_CHANCE) return;
                    const prev = found.find(f => f.key === it.key);
                    if (prev) prev.count += it.count; else if (found.length < PARTY_MAX_STACKS) found.push(it);
                });
            }
            if (firstFinds && !partner && !droneFound && !found.length) { // v0.1.172: kezdőként biztosan találsz valami hasznosat
                const starter = [['canned_food', 1], ['water_bottle', 1], ['bandage', 1], ['crackers', 2], ['rag', 2]].filter(([k]) => itemDatabase[k]);
                const [k, n] = starter[Math.floor(Math.random() * starter.length)]; found.push({ key: k, count: n });
            }
            // hírszerző tippje (v0.1.60): a megjelölt épületben egy Zóna láda vár
            const intelCrate = servicesHooks ? servicesHooks.intelOnLoot(p, buildingId) : null;
            if (intelCrate) found.push({ key: intelCrate, count: 1 });
            let couponNote = '';
            if (partner) {
                partnerHooks.onLoot(partner, username).catch(logError('Partner statisztika hiba:'));
                const coupon = await partnerHooks.rollCoupon(partner, username).catch(e => { console.error('Kupon hiba:', e.message); return null; });
                if (coupon) {
                    couponNote = ` KUPONT TALÁLTÁL: ${coupon.text}! A Menü → Kuponjaim alatt találod, ${partner.name} pultjánál váltható be.`;
                    socket.emit('coupon_found', coupon);
                }
            }
            addFatigue(p, config.FATIGUE_LOOT * (helpers.length ? 0.5 : 1));
            if (helpers.length) helpers.forEach(h => { // a segítő is elfárad egy kicsit (a fele)
                withPlayer(h, (p2) => { if (p2.dead) return { save: false }; addFatigue(p2, config.FATIGUE_LOOT * 0.5); return {}; })
                    .then(r => { if (r && r.p) sendPlayerState(h, r.p); }).catch(logError('Party segítő hiba:'));
                const he = activePlayers[h]; if (he) io.to(he.socketId).emit('party_msg', `Közös kutatás: ${building.name} (${username} kutatta át, te segítettél). Amit a Zsákmány ablakban otthagy, azt az épületnél te is elveheted.`);
            });
            bumpStat(p, 'buildingsLooted');
            const repN = partner ? 0 : lootRepeat(p, building.id); // v0.1.166: kifosztottság
            if (!partner) noteLootHist(p, building.id);
            Admin.logEvent('search', username, { ...gpsInfo(building), bt: building.type, n: found.length, it: found.slice(0, 6).map(f => [f.key, f.count]) }); // elemzés (v0.1.98); v0.1.165: mit talált (zsákmány-statisztika)
            markTutorial(p, 'loot');
            if (p.radioQuest && p.radioQuest.mark && p.radioQuest.mark.id === building.id) p.radioQuest.found = true; // v0.2: megvan a rádiós táskája
            questEvent(p, username, 'loot', { lat: building.lat, lng: building.lng, type: building.type }, qFlags());
            const pickNote = fenceNote + (helpers.length ? ` Közös kutatás (${helpers.join(', ')}): több holmi, kevesebb fáradtság.` : '') + (pick.broke ? ` Eltört: ${itemDatabase.lockpick.name}.` : '') + couponNote
                + (repN ? ` Ezt a helyet nemrég már átkutattad (${repN}×), egyre kevesebb jó holmi maradt benne. Pár nap alatt újra feltöltődik.` : '');

            if (found.length === 0) {
                return {
                    lockedUntil, personal: isPartnerPlace,
                    message: `Ez a(z) ${building.name} üres volt.${pickNote}`,
                    payload: { items: [], buildingId, lockedUntil, buildingName: building.name, encounter: null, cache: null }
                };
            }
            // partnerhely: a holmi egyenesen a hátizsákba kerül (a közös Zsákmány ablak egy épületnél csak egy játékosé lehetne)
            if (isPartnerPlace) {
                const got = [], left = [];
                found.forEach(it => { for (let i = 0; i < it.count; i++) { const r = addItem(p, it.key, 1, { fresh: 0.5 + Math.random() * 0.5 }); const list = r.ok ? got : left; const prev = list.find(x => x.key === it.key); if (prev) prev.count += 1; else list.push({ key: it.key, count: 1 }); } });
                const names = (l) => l.map(t => `${t.count > 1 ? t.count + '× ' : ''}${(itemDatabase[t.key] || {}).name || t.key}`).join(', ');
                // ami nem fért el, az nem vész el: csak neki ott vár a helyen, amíg el nem viszi (a partner ablakából)
                if (left.length) await partnerHooks.leftAdd(username, buildingId, left);
                const msg = (got.length ? `Eltetted: ${names(got)}.` : '') + (left.length ? ` Nem fért el: ${names(left)}. Nem vész el: itt vár rád, csak neked. Ha lesz hely, koppints a logóra, és vedd el.` : '') + pickNote;
                return { lockedUntil, personal: true, message: msg.trim(), payload: { items: [], buildingId, lockedUntil, buildingName: building.name, encounter: null, cache: null } };
            }
            // A talált holmi az épületben vár (Zsákmány ablak); amit nem teszel el, az LOOT_CACHE_MINUTES percig ott marad
            const cache = { owner: username, items: found, until: now + config.LOOT_CACHE_MINUTES * 60000, visitors: [] };
            await setBuildingCache(buildingId, cache);
            return {
                lockedUntil,
                cacheUntil: cache.until,
                ...(pickNote ? { message: pickNote.trim() } : {}),
                payload: { items: found, buildingId, lockedUntil, buildingName: building.name, encounter: null, cache: publicCache(cache, username) }
            };
        })).then(r => {
            reply('loot_result')(r);
            if (!r) return;
            if (r.result.lockInfo) socket.emit('building_status', { locks: r.result.lockInfo });
            if (r.result.lockedUntil && !r.result.personal) { // a partnerhely zárja csak a játékosé (v0.1.51)
                io.emit('building_looted_update', { id: buildingId, looted: true, lockedUntil: r.result.lockedUntil, cacheUntil: r.result.cacheUntil || 0 });
            }
        }).catch(logError("Hiba a szerver oldali lootolás során:"));
    });

    // --- OTTHAGYOTT ZSÁKMÁNY: KINYITÁS ÉS ELVÉTEL ---
    // Az épületnél kell lenni (ugyanaz a távolság, mint a kutatásnál). A megtalálónak ingyenes;
    // másnak az első kinyitás egy kutatásnyi fáradtság (utána ennél a zsákmánynál már nem).
    function cacheReach(p, building) {
        const entry = activePlayers[username];
        const now = Date.now();
        if (!entry || entry.lat === null || !entry.positionAt || now - entry.positionAt > config.POSITION_MAX_AGE_SECONDS * 1000) {
            return 'Várd meg a friss GPS pozíciót!';
        }
        const distance = SurvivalBuildings.distanceToBuilding(entry, building);
        const range = config.LOOT_RANGE_METERS + (skillFx(p).lootRange || 0)
            + (SurvivalBuildings.typeInfo(building.type).lootRangeBonus || 0) + newbieRange(p)
            + fenceBonus(p, entry, building); // v0.1.141: a kerítésen át a zsákmányt is eléred
        if (distance > range + config.LOOT_RANGE_TOLERANCE_METERS) {
            return `Túl messze vagy az épülettől! (${Math.round(distance)} m - menj ${range} méteren belülre)`;
        }
        return null;
    }

    // action: 'open' (megnézés) | 'take' (index: egy tétel, all: mind)
    function handleCache(data, action) {
        if (!data || !SurvivalBuildings.parseBuildingId(data.buildingId)) return;
        if (action === 'take' && !data.all && !Number.isInteger(data.index)) return;
        const buildingId = data.buildingId;
        let emptied = false;
        let lockedUntil = 0;

        withBuilding(buildingId, async () => {
            const doc = await BuildingModel.findOne({ _id: buildingId });
            lockedUntil = (doc && doc.lockedUntil) || 0;
            const now = Date.now();
            const cache = doc && doc.cache;
            const r = await withPlayer(username, freeOnly(async (p) => {
                if (!cacheActive(cache, now)) return { save: false, error: 'Itt már nincs semmi. Valaki elvitte, vagy lejárt az idő.', payload: { buildingId, gone: true } };
                let building;
                try { building = await getBuilding(buildingId); } catch (e) { return { save: false, error: 'Ez az épület nem található.' }; }
                const far = cacheReach(p, building);
                if (far) return { save: false, error: far };

                // Idegen zsákmány: az első kinyitás fáraszt (a megtalálónak soha)
                const visitors = Array.isArray(cache.visitors) ? cache.visitors : [];
                let charged = false;
                if (cache.owner !== username && !visitors.includes(username)) {
                    if (p.fatigue >= 100) return { save: false, error: 'Teljesen kimerültél! Pihenned kell.' };
                    addFatigue(p, config.FATIGUE_LOOT);
                    cache.visitors = visitors.concat(username);
                    charged = true;
                }

                let message;
                if (action === 'take') {
                    const indexes = data.all ? cache.items.map((_, i) => i) : [data.index];
                    if (!data.all && !cache.items[data.index]) return { save: false, error: 'Ez a tárgy már nincs itt.' };
                    const taken = [];
                    let problem = null;
                    indexes.forEach(i => {
                        const it = cache.items[i];
                        // egyesével tesszük el, így ami elfér, az bekerül
                        while (it.count > 0) {
                            const added = addItem(p, it.key, 1);
                            if (!added.ok) { problem = added.reason; break; }
                            it.count -= 1;
                            const prev = taken.find(t => t.key === it.key);
                            if (prev) prev.count += 1; else taken.push({ key: it.key, count: 1 });
                        }
                    });
                    cache.items = cache.items.filter(it => it.count > 0);
                    const names = taken.map(t => `${t.count > 1 ? t.count + '× ' : ''}${(itemDatabase[t.key] || {}).name || t.key}`);
                    message = names.length ? `Eltetted: ${names.join(', ')}.` : '';
                    if (problem) message += (message ? ' ' : '') + CAPACITY_MESSAGES[problem] + ' A többi itt marad.';
                    if (!taken.length && !charged) return { save: false, error: CAPACITY_MESSAGES[problem] || 'Nem sikerült elvenni.' };
                }
                emptied = cache.items.length === 0;
                return { message, payload: { buildingId, buildingName: building.name, cache: publicCache(cache, username) } };
            }));
            // A változás csak akkor kerül az épületre, ha a játékos oldala is mentődött
            if (r && r.result && r.result.save !== false && !r.result.error) {
                await setBuildingCache(buildingId, emptied ? null : cache);
            }
            return r;
        }).then(r => {
            if (!r) return;
            if (r.result.error) {
                io.to(socket.id).emit('cache_result', { success: false, message: r.result.error, ...(r.result.payload || {}) });
                return;
            }
            sendPlayerState(username, r.p);
            io.to(socket.id).emit('cache_result', { success: true, message: r.result.message, ...(r.result.payload || {}) });
            if (emptied) io.emit('building_looted_update', { id: buildingId, looted: true, lockedUntil, cacheUntil: 0 });
        }).catch(logError("Hiba az otthagyott zsákmány kezelésekor:"));
    }
    socket.on('cache_open', (data) => handleCache(data, 'open'));
    socket.on('cache_take', (data) => handleCache(data, 'take'));

    // --- ÉPÜLETEK ZÁRÁLLAPOTA ---
    // A kliens a betöltött épületek azonosítóit küldi, a szerver visszaadja, melyik van épp zárva.
    let statusWindowStart = 0;
    let statusCalls = 0;
    socket.on('building_status', async (data) => {
        if (!data || !Array.isArray(data.ids)) return;
        const now = Date.now();
        if (now - statusWindowStart > 10000) { statusWindowStart = now; statusCalls = 0; }
        if (++statusCalls > 10) return; // legfeljebb 10 kérés / 10 mp

        const ids = data.ids.filter(id => SurvivalBuildings.parseBuildingId(id)).slice(0, 500);
        if (ids.length === 0) return;
        try {
            const caches = {};
            const locks = await activeLocks(ids, now, caches);
            socket.emit('building_status', { locks, caches });
        } catch (err) {
            console.error("Hiba az épületek állapotának lekérdezésekor:", err);
        }
    });

    // --- ÉPÜLETEK BETÖLTÉSE (térképrács) ---
    // A kliens a körülötte lévő cellákat kéri; a szerver a tárolt (vagy most lekérdezett) épületeket
    // és azok zárállapotát küldi vissza. Csak a játékos közelében lévő cellákat adjuk ki.
    let areaWindowStart = 0;
    let areaCellsInWindow = 0;
    socket.on('area_request', async (data) => {
        if (!data || !Array.isArray(data.cells)) return;
        const requested = [...new Set(data.cells.filter(id => SurvivalBuildings.parseCellId(id)))]
            .slice(0, config.AREA_MAX_CELLS_PER_REQUEST);
        if (requested.length === 0) return;

        const entry = activePlayers[username];
        if (!entry || entry.socketId !== socket.id) return;
        // A pozíció nélküli kérést (pl. közvetlenül csatlakozás után) a kliens kicsit később megismétli
        if (entry.lat === null) { socket.emit('area_data', { cells: {}, locks: {}, failed: [], retry: requested }); return; }

        const here = { lat: entry.lat, lng: entry.lng };
        const near = requested.filter(id => distanceMeters(here, SurvivalBuildings.cellCenter(id)) <= config.AREA_MAX_DISTANCE_METERS);
        const far = requested.filter(id => !near.includes(id));
        if (near.length === 0) { socket.emit('area_data', { cells: {}, locks: {}, failed: far }); return; }

        const now = Date.now();
        if (now - areaWindowStart > 10000) { areaWindowStart = now; areaCellsInWindow = 0; }
        if (areaCellsInWindow + near.length > config.AREA_MAX_CELLS_PER_10S) {
            socket.emit('area_data', { cells: {}, locks: {}, failed: [], retry: near });
            return;
        }
        areaCellsInWindow += near.length;

        try {
            const { cells, failed } = await getCells(near);
            const out = {};
            const ids = [];
            cells.forEach((list, id) => {
                // partnerhelyek (v0.1.51): a partner jelölője bekerül, az ugyanott lévő OSM épület / pont elrejtődik
                if (partnerHooks) list = partnerHooks.filterCell(id, list, SurvivalBuildings.cellOf);
                assignTraders(list); // v0.1.86: ha a cella még a kereskedők betöltése előtt került a gyorsítótárba
                { const own = customHousesIn(id); if (own.length) { const have = new Set(list.map(b => b.id)); list = list.concat(own.filter(b => !have.has(b.id))); } } // v0.1.146: saját házak
                out[id] = list.map(b => ({ id: b.id, type: b.type, name: b.name, lat: b.lat, lng: b.lng, bounds: b.bounds, site: b.site || undefined, trader: SurvivalBuildings.TRADER_IDS.has(b.id) || undefined }));
                list.forEach(b => ids.push(b.id));
            });
            const caches = {};
            const locks = await activeLocks(ids, Date.now(), caches);
            if (partnerHooks) Object.assign(locks, partnerHooks.userLocks(username, ids)); // a partnerhely egyéni zárja (v0.1.51)
            socket.emit('area_data', { cells: out, locks, caches, failed: failed.concat(far) });
        } catch (err) {
            console.error("Hiba a környék épületeinek betöltésekor:", err);
            socket.emit('area_data', { cells: {}, locks: {}, failed: near.concat(far) });
        }
    });

    // --- KÖRÖS HARC ---
    // A kliens csak a választott lépést küldi (támadás / gyógyítás / menekülés), mindent a szerver számol.
    // A válasz eseménylistája (events) a harcnapló és később az animációk alapja.
    let lastCombatAction = 0; // v0.1.136: a gyors egymás utáni koppintások ne fussanak le mind (a felület is vár, ez csak biztosíték)
    socket.on('combat_action', (data) => {
        if (!data || !['attack', 'heal', 'flee', 'throw', 'equip'].includes(data.action)) return;
        if (Date.now() - lastCombatAction < 250) return;
        lastCombatAction = Date.now();
        if ((data.action === 'heal' || data.action === 'throw' || data.action === 'equip') && typeof data.itemKey !== 'string') return;
        if (data.action === 'attack' && data.slot !== undefined && !Combat.WEAPON_SLOTS.includes(data.slot)) return;
        let release = null;
        let cacheNotice = null; // győzelem után: a térképen 📦 jelzi az otthagyható zsákmányt
        let guardSet = null;    // v0.1.129: a hullazsák őrének új élete (null: legyőzve)
        let coopSnap = null;    // v0.1.179: közös harc – a segítőknek

        withPlayer(username, aliveOnly(async (p) => {
            const combat = p.combat;
            if (!combat) return { save: false, error: 'Nem harcolsz.' };

            let step;
            combat.lastAt = Date.now(); // v0.1.162: utolsó lépés ideje (60 perc tétlenség után menekülés)
            if (data.action === 'attack') step = Combat.attack(p, combat, itemDatabase, Math.random, data.slot || 'weapon');
            else if (data.action === 'heal') {
                const hItem = itemDatabase[data.itemKey];
                const dErr = drugCheck(p, hItem); if (dErr) return { save: false, error: dErr };
                step = Combat.heal(p, combat, itemDatabase, data.itemKey);
                // v0.1.96: harc közben beadott szer (K-7, Liliombalzsam, Vérpipacs-szirup): függőség, hatás; a K-7 felezi a következő ütést
                if (!step.error && hItem && (hItem.herb || hItem.addict || hItem.clearSide)) {
                    const note = drugApply(p, data.itemKey, hItem);
                    if (hItem.k7) combat.k7 = 2; // a következő két ütés fél sebzés (v0.1.99)
                    if (hItem.leaves && itemDatabase[hItem.leaves]) giveItem(p, hItem.leaves, 1, hItem.name, username);
                    if (step.events && step.events[0] && note) step.events[0].note = note.trim();
                }
            }
            else if (data.action === 'equip') { // v0.1.153: fegyver előkapása harc közben: egy kör, utána az ellenfél jön
                const it = itemDatabase[data.itemKey];
                if (!it || it.type !== 'weapon') return { save: false, error: 'Harc közben csak fegyvert vehetsz elő.' };
                const wslot = SurvivalStats.equipSlot(it);
                if (!Combat.WEAPON_SLOTS.includes(wslot)) return { save: false, error: 'Ezt harc közben nem veheted elő.' };
                let idx = -1; p.inventory.forEach((sl, i) => { if (sl.key === data.itemKey && (idx < 0 || (sl.dur ?? Infinity) > (p.inventory[idx].dur ?? Infinity))) idx = i; });
                if (idx < 0) return { save: false, error: 'Nincs ilyen fegyvered.' };
                const taken = p.inventory[idx];
                if (taken.count > 1) taken.count -= 1; else p.inventory.splice(idx, 1);
                const cur = p.equipment[wslot];
                if (cur) { pushItem(p, cur, 1, p.equipmentDur[wslot], { rep: eqRep(p, wslot) }); modsBack(p, wslot); }
                p.equipment[wslot] = data.itemKey;
                if (it.durability) p.equipmentDur[wslot] = taken.dur === undefined ? it.durability : clamp(Number(taken.dur), 0, it.durability); else delete p.equipmentDur[wslot];
                setEqRep(p, wslot, num(taken.rep, 0)); // v0.1.170
                p.markModified && p.markModified('equipment');
                const events = [{ actor: 'player', type: 'equip', item: it.name }];
                const ph = Combat.enemyPhase(p, combat, itemDatabase, Math.random, events);
                combat.round += 1;
                step = { events, outcome: ph === 'won' ? 'won' : (p.hp <= 0 ? 'lost' : null) };
            }
            else if (data.action === 'throw') step = Combat.throwItem(p, combat, itemDatabase, data.itemKey, Math.random);
            else step = Combat.flee(p, combat, itemDatabase);
            if (step.error) return { save: false, error: step.error };

            // Lövés után visszaszedett hüvely / nyílvessző (ha elfér)
            if (step.recovered && addItem(p, step.recovered, 1).ok) {
                step.events[0].recovered = (itemDatabase[step.recovered] || {}).name || step.recovered;
                if (step.recovered === 'empty_casing') step.events[0].casing = true;
            }

            // Kopás: a használt fegyver támadásonként 1-et, a védőfelszerelés és a táska minden kapott találatnál 1-et
            const wearNotices = [];
            if (data.action === 'attack') {
                const usedSlot = data.slot || 'weapon';
                if (p.equipment[usedSlot]) wearNotices.push(wearEquipment(p, usedSlot, 1));
            }
            step.events.filter(ev => ev.actor === 'enemy' && ev.type === 'hit' && ev.amount > 0)
                .forEach(() => wearNotices.push(...wearGearOnHit(p)));
            wearNotices.filter(Boolean).forEach(text => step.events.push({ actor: 'system', type: 'notice', text }));

            const payload = { events: step.events, outcome: step.outcome || null, enemy: combat.enemy, buildingId: combat.buildingId };
            if (coopHooks && coopHooks.fights.has(username)) coopSnap = { key: `${combat.buildingId || ''}:${combat.startedAt || ''}`, enemy: { ...combat.enemy }, round: combat.round || 1,
                enemyActed: step.events.some(ev => ev.actor === 'enemy' && (ev.type === 'hit' || ev.type === 'dodge')) };
            // elemzés (v0.1.98): a harc végén ellenfél, kimenet, elvesztett élet, körök
            combat.dmgTaken = num(combat.dmgTaken, 0) + step.events.filter(ev => ev.actor === 'enemy' && ev.amount > 0).reduce((a, ev) => a + ev.amount, 0);
            if (step.outcome) Admin.logEvent('fight', username, { e: combat.enemy && combat.enemy.key, o: step.outcome, dmg: Math.round(combat.dmgTaken), r: combat.round || 0, lvl: p.level, hunt: !!combat.hunt, bt: combat.buildingType || null });
            const building = { id: combat.buildingId, name: combat.buildingName, type: combat.buildingType };

            if (combat.guard && step.outcome) { // v0.1.129: a hullazsákot őrző ellenfél
                const ePos = activePlayers[username];
                if (step.outcome === 'won') {
                    p.combat = null;
                    bumpStat(p, 'combatsWon'); bumpStat(p, 'killsTotal');
                    questEvent(p, username, 'win', { enemy: combat.enemy.key }, qFlags());
                    p.stats.kills[combat.enemy.key] = (p.stats.kills[combat.enemy.key] || 0) + 1;
                    addFatigue(p, config.FATIGUE_COMBAT);
                    const reward = Combat.rewards(combat);
                    p.money += reward.money;
                    const levels = grantXp(p, reward.xp);
                    guardSet = { id: combat.guard, hp: null };
                    Admin.logEvent('corpse_guard', username, { e: combat.enemy.key, o: 'won' });
                    Object.assign(payload, { items: [], xp: reward.xp, money: reward.money, buildingName: 'a hullazsákodnál', cache: null, roam: true, corpse: combat.guard });
                    return { leveledUp: levels > 0, message: `Legyőzted: ${combat.enemy.name}! +${xpGot} XP, +${ftx(reward.money)}. A hullazsákod most már szabad, vedd fel a holmidat!`, payload };
                }
                if (step.outcome === 'fled') {
                    p.combat = null;
                    addFatigue(p, config.FATIGUE_COMBAT);
                    guardSet = { id: combat.guard, hp: combat.enemy.hp };
                    return { message: `Elmenekültél. ${combat.enemy.name} ott maradt a zsákodnál (élete: ${Math.round(combat.enemy.hp)}/${combat.enemy.maxHp}).`, payload };
                }
                if (step.outcome === 'lost') {
                    guardSet = { id: combat.guard, hp: combat.enemy.hp };
                    if (ePos && ePos.lat !== null && ePos.lat !== undefined) combat.deathPos = { lat: ePos.lat, lng: ePos.lng };
                    return { message: `${combat.enemy.name} legyőzött. Meghaltál a Zónában. A régi zsákod a helyén marad, amíg le nem jár.`, payload };
                }
            }
            if (step.outcome === 'lost') { // v0.1.129: hol estél el (a hullazsák ettől 0,5–2 km-re kerül)
                const ePos = activePlayers[username];
                if (ePos && ePos.lat !== null && ePos.lat !== undefined) combat.deathPos = { lat: ePos.lat, lng: ePos.lng };
            }
            if (step.outcome === 'won' && combat.hunt) { // vadászat: a tetem a hátizsákba (v0.1.42)
                p.combat = null;
                bumpStat(p, 'combatsWon');
                bumpStat(p, 'animalsHunted');
                markTutorial(p, 'combat');
                questEvent(p, username, 'win', { enemy: combat.enemy.key, animal: true }, qFlags());
                const enemyKey = combat.enemy.key;
                p.stats.kills[enemyKey] = (p.stats.kills[enemyKey] || 0) + 1;
                addFatigue(p, config.FATIGUE_COMBAT);
                const reward = Combat.rewards(combat);
                reward.xp = Math.round(reward.xp * (1 + (skillFx(p).wildXp || 0))); // A vadon ura
                const levels = grantXp(p, reward.xp);
                questEvent(p, username, 'hunt', { enemy: combat.enemy.key }, qFlags());
                const carcass = (SurvivalHunting.ANIMALS[enemyKey] || {}).carcass;
                let msg = `Elejtetted: ${combat.enemy.name}! +${xpGot} XP.`;
                if (carcass && itemDatabase[carcass]) {
                    if (addItem(p, carcass, 1).ok) msg += ` A hátizsákodba tetted: ${itemDatabase[carcass].name}. Késsel megnyúzhatod (Barkács → Vadászat).`;
                    else { dropAtPlayer(username, [{ key: carcass, count: 1 }]); msg += ` A ${itemDatabase[carcass].name} nem fért el: ott maradt a földön (a térképen zsák jelzi, 30 percig). Koppints rá, és késsel ott helyben feldarabolhatod, majd elviheted, ami elfér.`; }
                }
                Object.assign(payload, { items: [], xp: reward.xp, money: 0, buildingName: 'a vadonban', cache: null, hunt: true });
                return { leveledUp: levels > 0, message: msg, payload };
            }
            if (step.outcome === 'won' && combat.roam) { // kóborló legyőzve az utcán (v0.1.103): nincs épület, a nála lévő holmi a zsákmány
                p.combat = null;
                bumpStat(p, 'combatsWon');
                bumpStat(p, 'killsTotal');
                markTutorial(p, 'combat');
                questEvent(p, username, 'win', { enemy: combat.enemy.key }, qFlags());
                const enemyKey = combat.enemy.key;
                p.stats.kills[enemyKey] = (p.stats.kills[enemyKey] || 0) + 1;
                addFatigue(p, config.FATIGUE_COMBAT);
                const reward = Combat.rewards(combat);
                const cfx = skillFx(p);
                if (cfx.combatMoney) reward.money = Math.round(reward.money * (1 + cfx.combatMoney));
                if (cfx.winHeal) p.hp = Math.min(playerStats(p).maxHp, p.hp + playerStats(p).maxHp * cfx.winHeal);
                p.money += reward.money;
                reward.xp = Math.round(reward.xp * (1 + SurvivalRoamers.R.XP_BONUS + (cfx.combatXp || 0)));
                const levels = grantXp(p, reward.xp);
                const base = Combat.ENEMIES[enemyKey] || {};
                const drop = (base.drops || []).length && Math.random() < (combat.zone || combat.enemy.big ? (combat.enemy.big ? 1 : 0.8) : SurvivalRoamers.R.DROP_CHANCE) ? base.drops[Math.floor(Math.random() * base.drops.length)] : null;
                const messages = [`Legyőzted: ${combat.enemy.name}! +${xpGot} XP, +${ftx(reward.money)}.${reward.xm && reward.xm < 0.7 ? ' Könnyű ellenfél volt, kevesebb XP járt érte.' : reward.xm >= 1.4 ? ' Kemény harc volt, több XP járt érte.' : ''}`];
                const found = drop && itemDatabase[drop] ? [{ key: drop, count: 1 }] : [];
                if (found.length) {
                    if (addItem(p, drop, 1).ok) messages.push(`Nála volt: ${itemDatabase[drop].name}. A hátizsákodba tetted.`);
                    else { dropAtPlayer(username, found); messages.push(`Nála volt: ${itemDatabase[drop].name}, de nem fért el: ott maradt a földön (a térképen zsák jelzi).`); }
                }
                if (reward.trophy && itemDatabase[reward.trophy]) { // v0.1.152: ritka szörnytrófea
                    if (addItem(p, reward.trophy, 1).ok) messages.push(`Trófeát szereztél: ${itemDatabase[reward.trophy].name}!`);
                    else { dropAtPlayer(username, [{ key: reward.trophy, count: 1 }]); messages.push(`Trófeát szereztél: ${itemDatabase[reward.trophy].name}, de nem fért el: ott maradt a földön.`); }
                }
                Object.assign(payload, { items: [], xp: reward.xp, money: reward.money, buildingName: 'az utcán', cache: null, roam: true });
                return { leveledUp: levels > 0, message: messages.join(' '), payload };
            }
            if (step.outcome === 'fled' && combat.roam) {
                p.combat = null;
                addFatigue(p, config.FATIGUE_COMBAT);
                markTutorial(p, 'combat');
                const st = roamers.get(username); if (st) st.ambushAt = Date.now();
                return { message: `Sikerült elmenekülnöd: ${combat.enemy.name} lemaradt mögötted.`, payload };
            }
            if (step.outcome === 'won') {
                p.combat = null;
                bumpStat(p, 'combatsWon');
                bumpStat(p, 'killsTotal');
                markTutorial(p, 'combat');
                questEvent(p, username, 'win', { enemy: combat.enemy.key }, qFlags());
                try { // a győzelem után átkutatott épület is számít
                    const b = await getBuilding(combat.buildingId);
                    if (b) questEvent(p, username, 'loot', { lat: b.lat, lng: b.lng, type: b.type }, qFlags());
                } catch (e) { /* nem baj, ha nincs meg */ }
                const enemyKey = (combat.enemy && (combat.enemy.key || combat.enemy.name)) || 'ismeretlen';
                p.stats.kills[enemyKey] = (p.stats.kills[enemyKey] || 0) + 1;
                addFatigue(p, config.FATIGUE_COMBAT + config.FATIGUE_LOOT);
                const reward = Combat.rewards(combat);
                const cfx = skillFx(p);
                if (cfx.combatMoney) reward.money = Math.round(reward.money * (1 + cfx.combatMoney)); // Hadizsákmány
                if (cfx.winHeal) p.hp = Math.min(playerStats(p).maxHp, p.hp + playerStats(p).maxHp * cfx.winHeal); // Harci láz
                p.money += reward.money;
                if (cfx.combatXp) reward.xp = Math.round(reward.xp * (1 + cfx.combatXp)); // Harci tapasztalat
                const levels = grantXp(p, reward.xp);
                const messages = [`Legyőzted: ${combat.enemy.name}! +${xpGot} XP, +${ftx(reward.money)}.${reward.xm && reward.xm < 0.7 ? ' Könnyű ellenfél volt, kevesebb XP járt érte.' : reward.xm >= 1.4 ? ' Kemény harc volt, több XP járt érte.' : ''}`];
                // Győzelem után átkutatod az épületet (kisebb eséllyel üres); az ellenfélnél lévő tárgy is a zsákmányba kerül.
                // Minden a Zsákmány ablakba megy, amit nem teszel el, az LOOT_CACHE_MINUTES percig az épületben marad.
                const pick = useLockpick(p);
                const found = rollBuildingLoot(building, config.COMBAT_WIN_EMPTY_FACTOR * pick.factor, { ...skillFx(p), lucky: !!combat.zone || hasItem(p, 'chimney_sweep') || hasItem(p, 'rabbit_foot') || hasItem(p, 'zx_patko'), nyTest: winterTest(), teamLoot: (teamPerks(p).loot || 0) / 100, repeat: lootRepeat(p, building.id), level: lvlOf(p), rz: !!combat.zone });
                if (combat.zone && Math.random() < 0.6) rollBuildingLoot(building, pick.factor, { ...skillFx(p), lucky: true }).forEach(it => { const prev = found.find(f => f.key === it.key); if (prev) prev.count += it.count; else if (found.length < 4) found.push(it); }); // v0.1.178: vörös zóna
                noteLootHist(p, building.id); // v0.1.166: kifosztottság
                if (pick.broke) messages.push(`Eltört: ${itemDatabase.lockpick.name}.`);
                // v0.1.107: a kocsmai tipp ládája harc után is megvan (eddig elveszett, ha ellenség támadt az épületben)
                const intelCrate = (servicesHooks && combat.buildingId) ? servicesHooks.intelOnLoot(p, combat.buildingId) : null;
                if (intelCrate) { found.unshift({ key: intelCrate, count: 1 }); messages.push(`Megvan a csapos által súgott láda: ${itemDatabase[intelCrate].name}.`); }
                if (reward.drop) {
                    found.unshift({ key: reward.drop, count: 1 });
                    messages.push(`Nála volt: ${itemDatabase[reward.drop].name}.`);
                }
                if (reward.trophy && itemDatabase[reward.trophy]) { // v0.1.152
                    found.unshift({ key: reward.trophy, count: 1 });
                    messages.push(`Trófeát szereztél: ${itemDatabase[reward.trophy].name}!`);
                }
                let cache = null;
                if (found.length === 0) messages.push('Az épületben nem találtál semmit.');
                else {
                    cache = { owner: username, items: found, until: Date.now() + config.LOOT_CACHE_MINUTES * 60000, visitors: [] };
                    await setBuildingCache(combat.buildingId, cache);
                    cacheNotice = { id: combat.buildingId, lockedUntil: combat.lockedUntil, cacheUntil: cache.until };
                }
                Object.assign(payload, { items: found, xp: reward.xp, money: reward.money, buildingName: combat.buildingName, cache: cache ? publicCache(cache, username) : null });
                return { leveledUp: levels > 0, message: messages.join(' '), payload };
            }

            if (step.outcome === 'fled' && combat.hunt) {
                p.combat = null;
                addFatigue(p, config.FATIGUE_COMBAT);
                return { message: `Elengedted: ${combat.enemy.name}. Az állat elszaladt.`, payload };
            }
            if (step.outcome === 'fled') {
                // Nincs loot; az épület csak NEKED zárul FLEE_LOCK_MINUTES percre, másoknak feloldjuk
                p.combat = null;
                addFatigue(p, config.FATIGUE_COMBAT);
                markTutorial(p, 'combat');
                p.dangerUntil[combat.buildingId] = Date.now() + config.FLEE_LOCK_MINUTES * 60000;
                release = { id: combat.buildingId, lockedUntil: combat.lockedUntil };
                return { message: `Sikerült elmenekülnöd! Ide ${config.FLEE_LOCK_MINUTES} percig nem érdemes visszamenni.`, payload };
            }

            if (step.outcome === 'lost') {
                // A finalizePlayer halottnak jelöli a karaktert és lezárja a harcot
                return { message: `${combat.enemy.name} legyőzött. Meghaltál a Zónában.`, payload };
            }
            return { payload };
        })).then(async (r) => {
            reply('combat_result')(r);
            if (coopSnap) { const pl = r && r.result && r.result.payload; coopHooks.afterRound(username, { ...coopSnap, outcome: pl && pl.outcome, xp: pl && pl.xp }).catch(e => console.error('Közös harc hiba:', e.message)); }
            if (guardSet && pvpHooks && pvpHooks.bagGuard) await pvpHooks.bagGuard(guardSet.id, guardSet.hp).catch(() => { });
            if (cacheNotice) io.emit('building_looted_update', { id: cacheNotice.id, looted: true, lockedUntil: cacheNotice.lockedUntil, cacheUntil: cacheNotice.cacheUntil });
            if (release && await releaseBuildingLock(release.id, username, release.lockedUntil)) {
                io.emit('building_looted_update', { id: release.id, looted: false, lockedUntil: 0 });
            }
        }).catch(logError("Hiba a harc során:"));
    });

    // ===== ELSŐ LÉPÉSEK (v0.1.11) =====
    socket.on('tutorial_intro_seen', () => {
        withPlayer(username, (p) => {
            if (p.tutorial.introSeen) return { save: false };
            p.tutorial.introSeen = true;
            return {};
        }).then(reply('tutorial_result')).catch(logError('Hiba a bevezetőnél:'));
    });
    // ===== KERT (v0.1.94): ültetés, öntözés, trágyázás, betakarítás – a menedéknél =====
    // v0.1.142: lakótárs a közös kertben (a mag, a szerszám és a termés az övé, az ágyás a tulajdonosé)
    const gEmit = (ok, message, p) => { if (p) sendPlayerState(username, p); io.to(socket.id).emit('garden_result', { success: ok, message }); };
    const residentGarden = async (h, kind, data) => {
        const G = SurvivalGarden;
        if (!h.perms.garden) return gEmit(false, 'A tulajdonos nem engedte, hogy a kertben dolgozz.');
        const ownerSh = async () => { const u = await PlayerModel.findOne({ username: h.owner }, { 'playerData.shelter': 1 }).lean(); return u && u.playerData && normalizeShelter(u.playerData.shelter); };
        const bedsOf = (sh) => { const n = G.bedCount(sh); sh.beds = Array.from({ length: n }, (_, i) => (sh.beds && sh.beds[i]) || null); return n; };
        const ownerStep = (fn) => withPlayer(h.owner, (p) => {
            if (!p.shelter || !p.shelter.residents.some(r => r.u === username && r.perms.garden)) return { save: false, error: 'Ehhez nincs jogod.' };
            const n = bedsOf(p.shelter); if (!n) return { save: false, error: 'Ebben a menedékben nincs veteményes.' };
            return fn(p.shelter, n);
        });
        if (kind === 'plant') {
            const i = Math.floor(num(data && data.bed, -1)), seed = data && typeof data.seed === 'string' ? data.seed : '', crop = G.BY_SEED[seed];
            let fert = false, speed = 1, seedFromStash = false, fertFromStash = false;
            const shT = await ownerSh().catch(() => null); // v0.1.225: a közös raktár szerszáma is jó
            const a = await withPlayer(username, freeOnly((p) => {
                const at = residentAt(username, h); if (at.error) return { save: false, error: at.error };
                if (!crop || countItem(p, seed) + (shT ? stashCount(shT, seed) : 0) < 1) return { save: false, error: 'Nincs ilyen magod (se nálad, se a menedék raktárában).' };
                if (!G.PLANT_TOOLS.some(k => countTool(p, k) > 0 || (shT && stashCount(shT, k) > 0))) return { save: false, error: 'Ásó kell az ültetéshez.' };
                if (countItem(p, seed) > 0) removeItem(p, seed, 1); else seedFromStash = true; // v0.1.233: a közös raktárból is
                fert = !!(data && data.fert) && countItem(p, 'compost') + (shT ? stashCount(shT, 'compost') : 0) > 0;
                if (fert) { if (countItem(p, 'compost') > 0) removeItem(p, 'compost', 1); else fertFromStash = true; }
                speed = Math.round(Math.max(0.6, 1 - (skillFx(p).growFast || 0)) * 100) / 100;
                return {};
            }));
            if (!a || a.result.error) return gEmit(false, a ? a.result.error : 'Hiba.');
            const b = await ownerStep((sh, n) => {
                if (i < 0 || i >= n) return { save: false, error: 'Nincs ilyen ágyás.' };
                if (sh.beds[i]) return { save: false, error: 'Ebben az ágyásban már nő valami.' };
                if (G.CROPS[crop].gh && !G.isGreenhouseBed(sh, i)) return { save: false, error: `${G.CROPS[crop].name} csak az üvegházban nő.` };
                if (seedFromStash && stashCount(sh, seed) < 1) return { save: false, error: 'Közben elfogyott a mag a raktárból.' };
                if (seedFromStash) takeFromStash(sh, seed, 1);
                if (fertFromStash) { if (stashCount(sh, 'compost') > 0) takeFromStash(sh, 'compost', 1); else fert = false; }
                sh.beds[i] = { crop, plantedAt: Date.now(), wateredAt: 0, fert, ...(speed < 1 ? { speed } : {}) };
                shelterLog(sh, username, 'plant', crop);
                return { message: `Elültetted: ${G.CROPS[crop].name}${fert ? ' (trágyával)' : ''}. Ne felejtsd el megöntözni! Érés: ${Math.round(G.growMs(sh, i, crop, speed) / 3600000 * 10) / 10} óra.` };
            });
            if (!b || b.result.error) { const x = await withPlayer(username, (p) => { if (!seedFromStash) pushItem(p, seed, 1); if (fert && !fertFromStash) pushItem(p, 'compost', 1); return {}; }); return gEmit(false, b ? b.result.error : 'Hiba.', x && x.p); }
            Admin.logEvent('garden', username, { a: 'plant', c: crop, owner: h.owner });
            return gEmit(true, b.result.message, a.p);
        }
        if (kind === 'water') {
            const sh0 = await ownerSh(); if (!sh0) return gEmit(false, 'Hiba.');
            const now = Date.now(); bedsOf(sh0);
            const dryN = sh0.beds.filter((b, i) => b && !b.wateredAt && ['growing', 'thirsty'].includes(G.bedState(sh0, i, now).state)).length;
            if (!dryN) return gEmit(false, 'Most nincs mit megöntözni.');
            let used = [];
            const a = await withPlayer(username, freeOnly((p) => {
                const at = residentAt(username, h); if (at.error) return { save: false, error: at.error };
                if (countItem(p, G.WATER_TOOL) < 1) return { save: false, error: 'Locsolókanna kell az öntözéshez.' };
                const need = chance(skillFx(p).waterSave) ? 0 : Math.ceil(dryN / 2);
                let left = need;
                for (const k of RecipeTools.WATER_SOURCES) { if (countItem(p, k) >= 0 && left > 0) { const c = Math.min(left, countItem(p, k)); if (c > 0) used.push([k, c]); left -= c; } }
                if (left > 0) return { save: false, error: `Víz kell: ${need} adag (bármilyen, a szennyezett is jó).` };
                used.forEach(([k, c]) => removeItem(p, k, c));
                return { need };
            }));
            if (!a || a.result.error) return gEmit(false, a ? a.result.error : 'Hiba.');
            const b = await ownerStep((sh) => {
                const t = Date.now();
                const dry = sh.beds.map((x, i) => (x && !x.wateredAt && ['growing', 'thirsty'].includes(G.bedState(sh, i, t).state) ? i : -1)).filter(i => i >= 0);
                if (!dry.length) return { save: false, error: 'Most nincs mit megöntözni.' };
                dry.forEach(i => { sh.beds[i].wateredAt = t; });
                shelterLog(sh, username, 'water', null, dry.length);
                return { message: `Megöntözted: ${dry.length} ágyás.` };
            });
            if (!b || b.result.error) { const x = await withPlayer(username, (p) => { used.forEach(([k, c]) => pushItem(p, k, c)); return {}; }); return gEmit(false, b ? b.result.error : 'Hiba.', x && x.p); }
            return gEmit(true, b.result.message, a.p);
        }
        // betakarítás
        const i = Math.floor(num(data && data.bed, -1));
        const pre = await withPlayer(username, freeOnly((p) => {
            const at = residentAt(username, h); if (at.error) return { save: false, error: at.error };
            return { save: false };
        }));
        if (!pre || pre.result.error) return gEmit(false, pre ? pre.result.error : 'Hiba.');
        const sh0 = await ownerSh(); const b0 = sh0 && sh0.beds && sh0.beds[i];
        if (b0 && G.bedState(sh0, i, Date.now()).state === 'ready' && !G.HARVEST_TOOLS.some(k => countTool(pre.p, k) > 0 || stashCount(sh0, k) > 0)) return gEmit(false, 'Metszőolló vagy ásó kell a betakarításhoz.');
        let got = null;
        const b = await ownerStep((sh) => {
            const bed = sh.beds[i]; if (!bed) return { save: false, error: 'Ez az ágyás üres.' };
            const st = G.bedState(sh, i, Date.now());
            if (st.state === 'withered') { sh.beds[i] = null; return { message: `A(z) ${G.CROPS[bed.crop].name} elszáradt, kitakarítottad az ágyást.` }; }
            if (st.state !== 'ready') return { save: false, error: 'Még nem érett be.' };
            got = bed; sh.beds[i] = null;
            shelterLog(sh, username, 'harvest', bed.crop);
            return {};
        });
        if (!b || b.result.error) return gEmit(false, b ? b.result.error : 'Hiba.');
        if (!got) return gEmit(true, b.result.message);
        const a = await withPlayer(username, (p) => {
            const c = G.CROPS[got.crop], hfx = skillFx(p);
            const cnt = c.count[0] + Math.floor(Math.random() * (c.count[1] - c.count[0] + 1)) + (got.fert ? 1 : 0) + (chance(hfx.harvestExtra) ? 1 : 0);
            const where = giveItem(p, c.item, cnt, 'Kert', username);
            let extra = '';
            if (Math.random() < c.seedChance + (hfx.seedChance || 0) && giveItem(p, c.seed, 1, 'Kert', username)) extra = ` és 1 ${itemName(c.seed)}`;
            bumpStat(p, 'herbsGathered', cnt);
            questEvent(p, username, 'herb', { count: cnt }, qFlags());
            grantXp(p, 5 + Math.round(c.hours));
            Admin.logEvent('garden', username, { a: 'harvest', c: got.crop, n: cnt, owner: h.owner });
            return { message: `Betakarítottad: ${cnt} ${itemName(c.item)}${extra}${where === 'rescue' ? ' (a vésztárolóba került)' : ''}.` };
        });
        gEmit(true, a ? a.result.message : 'Betakarítva.', a && a.p);
    };
    const gardenAct = (fn) => withPlayer(username, freeOnly((p) => {
        if (!p.shelter) return { save: false, error: 'Ehhez menedék kell.' };
        const at = atShelter(activePlayers[username], p.shelter);
        if (at.error) return { save: false, error: at.error };
        const n = SurvivalGarden.bedCount(p.shelter);
        if (!n) return { save: false, error: 'Előbb építs veteményest a menedékedben.' };
        p.shelter.beds = Array.from({ length: n }, (_, i) => (p.shelter.beds && p.shelter.beds[i]) || null);
        return fn(p, p.shelter, n);
    })).then(reply('garden_result')).catch(logError('Hiba a kertben:'));
    socket.on('garden_plant', (data) => {
        { const h = residentHome(username); if (h) return residentGarden(h, 'plant', data).catch(logError('Közös kert hiba:')); } // v0.1.142
        const i = Math.floor(num(data && data.bed, -1)), seed = data && typeof data.seed === 'string' ? data.seed : '';
        gardenAct((p, sh, n) => {
            const G = SurvivalGarden, crop = G.BY_SEED[seed];
            if (i < 0 || i >= n) return { save: false, error: 'Nincs ilyen ágyás.' };
            if (sh.beds[i]) return { save: false, error: 'Ebben az ágyásban már nő valami.' };
            // v0.1.233: a mag és a trágya a menedék raktárából (és tárolóiból) is jó, nem csak a hátizsákból
            if (!crop || countItem(p, seed) + stashCount(sh, seed) < 1) return { save: false, error: 'Nincs ilyen magod (se nálad, se a menedék raktárában).' };
            if (G.CROPS[crop].gh && !G.isGreenhouseBed(sh, i)) return { save: false, error: `${G.CROPS[crop].name} csak az üvegházban nő.` };
            if (!G.PLANT_TOOLS.some(k => countTool(p, k) > 0 || stashCount(sh, k) > 0)) return { save: false, error: 'Ásó kell az ültetéshez.' };
            if (countItem(p, seed) > 0) removeItem(p, seed, 1); else takeFromStash(sh, seed, 1);
            const fert = !!(data && data.fert) && countItem(p, 'compost') + stashCount(sh, 'compost') > 0;
            if (fert) { if (countItem(p, 'compost') > 0) removeItem(p, 'compost', 1); else takeFromStash(sh, 'compost', 1); }
            const speed = Math.round(Math.max(0.6, 1 - (skillFx(p).growFast || 0)) * 100) / 100; // Zöld kéz (v0.1.96)
            sh.beds[i] = { crop, plantedAt: Date.now(), wateredAt: 0, fert, ...(speed < 1 ? { speed } : {}) };
            Admin.logEvent('garden', username, { a: 'plant', c: crop });
            return { message: `Elültetted: ${G.CROPS[crop].name}${fert ? ' (trágyával)' : ''}. Ne felejtsd el megöntözni! Érés: ${Math.round(G.growMs(sh, i, crop, speed) / 3600000 * 10) / 10} óra.` };
        });
    });
    socket.on('garden_water', () => {
        { const h = residentHome(username); if (h) return residentGarden(h, 'water').catch(logError('Közös kert hiba:')); } // v0.1.142
        gardenAct((p, sh, n) => {
            const G = SurvivalGarden, now = Date.now();
            const dry = sh.beds.map((b, i) => (b && !b.wateredAt && ['growing', 'thirsty'].includes(G.bedState(sh, i, now).state) ? i : -1)).filter(i => i >= 0);
            if (!dry.length) return { save: false, error: 'Most nincs mit megöntözni.' };
            // v0.1.223: a menedék raktárában (és tárolóiban) lévő locsolókanna és víz is jó
            if (countItem(p, G.WATER_TOOL) + stashCount(sh, G.WATER_TOOL) < 1) return { save: false, error: 'Locsolókanna kell az öntözéshez (nálad vagy a menedék raktárában).' };
            const need = chance(skillFx(p).waterSave) ? 0 : Math.ceil(dry.length / 2); // Jó gazda (v0.1.96)
            const waters = RecipeTools.WATER_SOURCES;
            const have = waters.reduce((a, k) => a + countItem(p, k) + stashCount(sh, k), 0);
            if (have < need) return { save: false, error: `Víz kell: ${need} adag (bármilyen, a szennyezett is jó), nálad vagy a menedék raktárában.` };
            let left = need;
            for (const k of waters) { const c = Math.min(left, countItem(p, k)); if (c > 0) { removeItem(p, k, c); left -= c; } if (!left) break; }
            for (const k of waters) { if (!left) break; const c = Math.min(left, stashCount(sh, k)); if (c > 0) { takeFromStash(sh, k, c); left -= c; } }
            dry.forEach(i => { sh.beds[i].wateredAt = now; });
            return { message: `Megöntözted: ${dry.length} ágyás (${need ? need + ' adag víz' : 'víz nélkül, jó gazda módjára'}).`, payload: { action: 'water' } };
        });
    });
    socket.on('garden_harvest', (data) => {
        { const h = residentHome(username); if (h) return residentGarden(h, 'harvest', data).catch(logError('Közös kert hiba:')); } // v0.1.142
        const i = Math.floor(num(data && data.bed, -1));
        gardenAct((p, sh, n) => {
            const G = SurvivalGarden, b = sh.beds[i];
            if (!b) return { save: false, error: 'Ez az ágyás üres.' };
            const st = G.bedState(sh, i, Date.now());
            if (st.state === 'withered') { sh.beds[i] = null; return { message: `A(z) ${G.CROPS[b.crop].name} elszáradt, kitakarítottad az ágyást.` }; }
            if (st.state !== 'ready') return { save: false, error: 'Még nem érett be.' };
            if (!G.HARVEST_TOOLS.some(k => countTool(p, k) > 0 || stashCount(sh, k) > 0)) return { save: false, error: 'Metszőolló vagy ásó kell a betakarításhoz.' };
            const c = G.CROPS[b.crop];
            const hfx = skillFx(p);
            const cnt = c.count[0] + Math.floor(Math.random() * (c.count[1] - c.count[0] + 1)) + (b.fert ? 1 : 0) + (chance(hfx.harvestExtra) ? 1 : 0); // Bő termés (v0.1.96)
            const trial = JSON.parse(JSON.stringify(p));
            if (!addItem(trial, c.item, cnt).ok) return { save: false, error: 'Nincs hely a hátizsákban a termésnek.' };
            addItem(p, c.item, cnt);
            let extra = '';
            if (Math.random() < c.seedChance + (hfx.seedChance || 0) && giveItem(p, c.seed, 1, 'Kert')) extra = ` és 1 ${itemName(c.seed)}`; // Magőrző
            sh.beds[i] = null;
            Admin.logEvent('garden', username, { a: 'harvest', c: b.crop, n: cnt });
            bumpStat(p, 'herbsGathered', cnt);
            questEvent(p, username, 'herb', { count: cnt }, qFlags());
            const levels = grantXp(p, 5 + Math.round(c.hours));
            return { leveledUp: levels > 0, message: `Betakarítottad: ${cnt} ${itemName(c.item)}${extra}.` };
        });
    });
    // Avatarcsere a profilban (v0.1.91): az első ingyenes, utána pénzbe kerül
    socket.on('avatar_change', (data) => {
        const avatar = data && typeof data.avatar === 'string' ? data.avatar : '';
        if (!config.AVATARS.includes(avatar)) return;
        withPlayer(username, aliveOnly((p) => {
            if (socket.data.avatar === avatar) return { save: false, error: 'Ez már az avatarod.' };
            const price = p.avatarChanges >= 1 ? SurvivalAvatars.CHANGE_PRICE : 0;
            if (price && Math.floor(num(p.money, 0)) < price) return { save: false, error: `Az avatarcsere ${ftx(price)}. Ennyi pénz nincs nálad.` };
            p.money -= price;
            p.avatarChanges = (p.avatarChanges || 0) + 1;
            return { extraUpdate: { avatar }, message: `Új avatar beállítva${price ? ` (${ftx(price)})` : ' (első csere: ingyenes)'}.`, payload: { avatar } };
        })).then((r) => {
            if (r && !r.result.error) {
                socket.data.avatar = avatar;
                if (activePlayers[username]) activePlayers[username].avatar = avatar;
            }
            reply('avatar_result')(r);
        }).catch(logError('Hiba az avatarcserénél:'));
    });
    // Vésztároló (v0.1.91): egy tétel kivétele a hátizsákba (csak egészben, ha elfér)
    socket.on('rescue_take', (data) => {
        const i = Math.floor(Number(data && data.index));
        withPlayer(username, freeOnly((p) => {
            const r = p.rescue && p.rescue[i];
            if (!r) return { save: false, error: 'Ez már nincs a vésztárolóban.' };
            const check = canAddItem(p, r.key, r.count);
            if (!check.ok) return { save: false, error: `${CAPACITY_MESSAGES[check.reason] || 'Nincs hely.'} Csinálj helyet, és utána vedd ki.` };
            pushItem(p, r.key, r.count, r.dur, r.exp ? { exp: r.exp } : undefined);
            p.rescue.splice(i, 1);
            return { message: `Kivetted a vésztárolóból: ${r.count > 1 ? r.count + ' ' : ''}${itemDatabase[r.key].name}.` };
        })).then(reply('rescue_result')).catch(logError('Hiba a vésztárolónál:'));
    });
    // Saját menedék küldetéssor: a teljesített lépés jutalmának átvétele (v0.1.91)
    socket.on('shelter_quest_claim', () => {
        withPlayer(username, freeOnly((p) => claimShelterQuest(p))).then(reply('tutorial_result')).catch(logError('Hiba a menedék küldetés jutalmánál:'));
    });
    // v0.2: RÁDIÓBESZÉLGETÉS – a válaszgombok (ELVÁLLALOM / MOST NEM / kérdés)
    socket.on('radio_reply', (data) => {
        const a = data && typeof data.a === 'string' ? data.a : '';
        withPlayer(username, freeOnly((p) => {
            const sq = p.radioQuest, st = sq && SurvivalRadioQuest.STEPS[sq.step];
            if (!SurvivalRadioQuest.active(sq) || !st) return { save: false, error: 'A rádió most hallgat.' };
            const T = SurvivalRadioQuest.TALK[st.key] || {};
            if (a === 'yes') { if (sq.acc === sq.step) return { save: false }; sq.acc = sq.step; checkChain(p, username, CHAINS.radio); return { message: T.yes || 'Rendben.' }; }
            if (a === 'no') { sq.no = (sq.no || 0) + 1; return { message: T.no || 'Rendben.' }; }
            if (a === 'ask') {
                const i = Math.floor(Number(data.i)); if (!(T.ask || [])[i]) return { save: false };
                sq.asked = [...new Set([...(sq.asked || []), i])]; return { message: T.ask[i][1] };
            }
            return { save: false };
        })).then(reply('radio_result')).catch(logError('Rádió válasz:'));
    });
    // v0.2: A RÁDIÓ – másik jelölt épület (ha a jelölt le van zárva, vagy túl messze van)
    socket.on('radio_remark', () => {
        withPlayer(username, freeOnly((p) => {
            const sq = p.radioQuest, st = sq && SurvivalRadioQuest.STEPS[sq.step];
            if (!sq || sq.skip || sq.ready || !st || !st.mark) return { save: false, error: 'Most nincs jelölt hely.' };
            const m = radioMark(username, st.mark[0], st.mark[1]);
            if (!m) return { save: false, error: 'Nem találok most másik helyet a közeledben. Sétálj egy kicsit, és próbáld újra.' };
            sq.mark = m; sq.found = false;
            return { message: `Új hely a térképen: ${m.name}.` };
        })).then(reply('tutorial_result')).catch(logError('Rádió jelölés:'));
    });
    // v0.1.256: a tulajdonos megnézte a feltört menedékét: eltűnik a piros jelzés
    socket.on('shelter_raid_seen', () => {
        withPlayer(username, (p) => {
            if (!p.shelter || !p.shelter.raidNew) return { save: false };
            p.shelter.raidNew = 0; if (p.markModified) p.markModified('shelter');
            return {};
        }).catch(logError('Betörés megnézve:'));
    });
    socket.on('chain_claim', (data) => {
        const C = CHAINS[data && data.id];
        if (!C) return;
        withPlayer(username, freeOnly((p) => claimChain(p, C))).then(reply('tutorial_result')).catch(logError('Hiba a küldetéssor jutalmánál:'));
    });
    // A végső jutalom átvétele: csak ha minden lépés kész, és minden elfér a hátizsákban
    socket.on('tutorial_claim', () => {
        withPlayer(username, freeOnly((p) => {
            if (p.tutorial.finalClaimed) return { save: false, error: 'Ezt a jutalmat már átvetted.' };
            if (!SurvivalTutorial.allDone(p.tutorial)) return { save: false, error: 'Előbb teljesítsd az összes lépést!' };
            const trial = JSON.parse(JSON.stringify(p));
            for (const r of SurvivalTutorial.FINAL_REWARD) {
                const res = addItem(trial, r.key, r.count);
                if (!res.ok) return { save: false, error: `${CAPACITY_MESSAGES[res.reason]} Csinálj helyet a jutalomnak!` };
            }
            SurvivalTutorial.FINAL_REWARD.forEach(r => addItem(p, r.key, r.count));
            const levels = grantXp(p, SurvivalTutorial.FINAL_XP);
            p.tutorial.finalClaimed = true;
            return { leveledUp: levels > 0, message: `Teljesítetted az Első lépéseket! Megkaptad a túlélőcsomagot és +${xpGot} XP-t. Sok szerencsét a Zónában!` };
        })).then(reply('tutorial_result')).catch(logError('Hiba a bevezető jutalmánál:'));
    });

    // ===== NAPI BÓNUSZ (v0.1.11) =====
    // ----- Képességfa (v0.1.20) -----
    const crystalsOn = () => !!(premiumHooks && premiumHooks.enabledFor(socket.data.role));
    socket.on('skills_info', () => {
        withPlayer(username, (p) => ({ save: false, payload: { price: SurvivalSkills.respecPrice(p.skills, p.level, Admin.skillPrices()), crystals: crystalsOn() } }))
            .then(r => { if (r) io.to(socket.id).emit('skills_info', r.result.payload); }).catch(logError('Hiba a képességek lekérésekor:'));
    });
    socket.on('skill_learn', (data) => {
        const key = data && typeof data.key === 'string' ? data.key : '';
        withPlayer(username, freeOnly((p) => {
            p.skills = SurvivalSkills.normalize(p.skills);
            const r = SurvivalSkills.learn(p.skills, p.level, key);
            if (r.error) return { save: false, error: r.error };
            Admin.logEvent('skill_learn', username, { key, name: r.skill.name, branch: r.skill.branch, rank: r.rank, level: p.level });
            return { message: `${r.skill.name}: ${r.rank}. rang`, payload: { key, rank: r.rank } };
        })).then(reply('skill_result')).catch(logError('Hiba a képesség tanulásakor:'));
    });
    // Újraosztás: pay = 'free' (az első) | 'money' | 'crystal'
    socket.on('skill_respec', (data) => { skillRespec(data).catch(logError('Hiba a képességek újraosztásakor:')); });
    async function skillRespec(data) {
        const pay = data && ['free', 'money', 'crystal'].includes(data.pay) ? data.pay : '';
        const fail = (message) => io.to(socket.id).emit('skill_result', { success: false, message });
        if (!pay) return fail('Válaszd ki, hogyan fizetsz.');
        let price = 0;
        if (pay === 'crystal') {
            if (!crystalsOn()) return fail('A kristályos fizetés még nem elérhető.');
            const pre = await withPlayer(username, freeOnly((p) => {
                if (!SurvivalSkills.spent(p.skills)) return { save: false, error: 'Még nincs elosztott pontod.' };
                return { save: false, price: SurvivalSkills.respecPrice(p.skills, p.level, Admin.skillPrices()).crystals };
            }));
            if (!pre || pre.result.error) return reply('skill_result')(pre);
            price = pre.result.price;
            const paid = await premiumHooks.spendCredits(username, price, 'Képességek újraosztása');
            if (!paid || paid.error) return fail((paid && paid.error) || 'Nem sikerült a fizetés.');
        }
        const r = await withPlayer(username, freeOnly((p) => {
            p.skills = SurvivalSkills.normalize(p.skills);
            const spentPts = SurvivalSkills.spent(p.skills);
            if (!spentPts) return { save: false, error: 'Még nincs elosztott pontod.' };
            const pr = SurvivalSkills.respecPrice(p.skills, p.level, Admin.skillPrices());
            if (pay === 'free' && !pr.free) return { save: false, error: 'Az ingyenes újraosztást már felhasználtad.' };
            if (pay === 'money') {
                if (p.money < pr.money) return { save: false, error: `Ehhez ${ftx(pr.money)} kell, neked ${ftx(Math.floor(p.money))} van.` };
                p.money -= pr.money;
                price = pr.money;
            }
            const before = p.skills.ranks;
            p.skills = { ranks: {}, freeUsed: p.skills.freeUsed || pay === 'free', respecs: p.skills.respecs + 1, v: SurvivalSkills.VERSION, ...(p.skills.bonusPts ? { bonusPts: p.skills.bonusPts } : {}) }; // a könyvből kapott pont megmarad (v0.1.97)
            p.hp = Math.min(p.hp, playerStats(p).maxHp);
            Admin.logEvent('skill_respec', username, { pay, price, level: p.level, points: spentPts, before });
            return { message: `Képességek visszaállítva: ${spentPts} pont újra szabad.${pay === 'free' ? ' (ingyenes)' : ''}` };
        }));
        // ha a kristályt már levontuk, de a visszaállítás nem sikerült (pl. közben harcba kerültél), visszaadjuk
        if (pay === 'crystal' && (!r || r.result.error)) await premiumHooks.grantCredits(username, price, 'Visszatérítés: sikertelen újraosztás');
        reply('skill_result')(r);
        if (r && !r.result.error) io.to(socket.id).emit('skills_info', { price: SurvivalSkills.respecPrice(r.p.skills, r.p.level, Admin.skillPrices()), crystals: crystalsOn() });
   }

    // ----- Ranglista (v0.1.20) -----
    socket.on('leaderboard', (data) => {
        const allTime = !!(data && data.period === 'all');
        const list = allTime ? SurvivalSeason.ALL_BOARDS : SurvivalSeason.BOARDS;
        const board = data && list.some(b => b.key === data.board) ? data.board : 'xp';
        (async () => {
            const now = Date.now(), month = SurvivalSeason.monthKey(now);
            if (allTime) { // összesített: mindenki, a játék kezdete óta
                const rows = await leaderboardRows(month);
                const get = (r) => r.all[board] || 0;
                const ranked = rankAll(rows, get), meIdx = ranked.findIndex(r => r.name === username);
                const pick = (r, i) => ({ rank: i + 1, name: r.name, value: board === 'meters' || board === 'fishG' ? Math.round(get(r) / 100) / 10 : get(r), level: r.level, frame: r.frame, title: r.title, early: r.early, avatar: r.avatar });
                let me = meIdx >= 0 ? pick(ranked[meIdx], meIdx) : null;
                if (!me && Admin.isStaffName(username)) { const sr = await lbStaffRow(username, month); if (sr) me = { ...pick(sr, lbShadowRank(ranked, sr, get)), shadow: true }; }
                return io.to(socket.id).emit('leaderboard', { period: 'all', board, total: ranked.length, top: ranked.slice(0, 1000).map(pick),
                    me, staff: Admin.isStaffName(username) });
            }
            if (board === 'teams') { // csapatok: a tagok szezonpontjainak összege
                const teams = socialHooks ? await socialHooks.teamBoard(await leaderboardRows(month)) : [];
                const mi = teams.findIndex(t => t.memberNames.includes(username));
                const pick = (t, i) => ({ rank: i + 1, name: t.name, value: t.xp, level: t.members, team: true, emblem: t.emblem, id: String(t.id) });
                return io.to(socket.id).emit('leaderboard', { board, month, monthName: SurvivalSeason.monthName(month), rewarded: SurvivalSeason.rewarded(month), msLeft: SurvivalSeason.msLeft(now),
                    period: 'month', total: teams.length, top: teams.slice(0, 1000).map(pick), me: mi >= 0 ? pick(teams[mi], mi) : null, staff: false, hasTeam: !!(socialHooks && await socialHooks.teams.myTeamId(username)) });
            }
            // a teljes lista: aki még nem szerzett pontot a hónapban, az is szerepel (0-val, a végén)
            const getM = (r) => (board === 'level' ? r.level : r[board] || 0);
            const ranked = rankAll(await leaderboardRows(month), getM);
            const meIdx = ranked.findIndex(r => r.name === username);
            const pick = (r, i) => ({ rank: i + 1, name: r.name, value: SurvivalSeason.valueOf(r, board), level: r.level, frame: r.frame, title: r.title, early: r.early, avatar: r.avatar });
            let me = meIdx >= 0 ? pick(ranked[meIdx], meIdx) : null;
            if (!me && Admin.isStaffName(username)) { const sr = await lbStaffRow(username, month); if (sr) me = { ...pick(sr, lbShadowRank(ranked, sr, getM)), shadow: true }; }
            io.to(socket.id).emit('leaderboard', {
                period: 'month', board, month, monthName: SurvivalSeason.monthName(month), rewarded: SurvivalSeason.rewarded(month), msLeft: SurvivalSeason.msLeft(now),
                total: ranked.length, top: ranked.slice(0, 1000).map(pick),
                me, staff: Admin.isStaffName(username)
            });
        })().catch(logError('Hiba a ranglistánál:'));
    });

    // ----- Napi és heti küldetések (v0.1.20) -----
    // Küldetésjutalom átvétele (v0.1.91): { scope, index } | { scope, bonus: true } | { all: true }
    socket.on('quest_claim', (data) => {
        const d = data && typeof data === 'object' ? data : {};
        withPlayer(username, aliveOnly((p) => {
            const q = questsFresh(p, username, qFlags());
            const list = d.all ? SurvivalQuests.claimables(q)
                : [{ scope: d.scope === 'weekly' ? 'weekly' : 'daily', index: Math.floor(Number(d.index)), bonus: !!d.bonus }];
            let xp = 0, money = 0, levels = 0, n = 0;
            list.forEach(c => { const r = claimQuestReward(p, q, c); if (r) { xp += r.xp; money += r.money; levels += r.levels; n++; } });
            if (!n) return { save: false, error: 'Nincs átvehető jutalom.' };
            return { leveledUp: levels > 0, message: `Küldetésjutalom: +${xp} XP, +${ftx(money)}.` };
        })).then(reply('quest_result')).catch(logError('Hiba a küldetésjutalomnál:'));
    });
    socket.on('quest_reroll', (data) => {
        const index = data && Number.isInteger(data.index) ? data.index : -1;
        withPlayer(username, (p) => {
            const q = questsFresh(p, username, qFlags());
            const fromKind = q.daily && q.daily[index] ? q.daily[index].kind : null;
            const adv = p.advent || {}, today = SurvivalAdvent.todayNumber(Date.now());
            const skip = (Array.isArray(adv.opened) && today && adv.opened.includes(today)) ? ['d_advent'] : []; // v0.1.162: a mai ablak már nyitva
            const r = SurvivalQuests.reroll(q, index, username, p.level, { ...qFlags(), skip, home: !!homeShelterOf(p, username) });
            if (r.error) return { save: false, error: r.error };
            Admin.logEvent('quest_reroll', username, { index, from: fromKind, to: r.quest.kind });
            return { message: `Új küldetés: ${SurvivalQuests.describe(r.quest).title}` };
        }).then(reply('quest_result')).catch(logError('Hiba a küldetéscserénél:'));
    });
    // Új területre lépve: melyik településen / városrészben jár (a heti "járj N településen" küldetéshez)
    let townBusy = false;
    function townCheck(here) {
        if (townBusy) return;
        townBusy = true;
        (async () => {
            const places = await treesNear(here.lat, here.lng, true);
            let best = null, bestD = Infinity;
            places.forEach(t => { const d = SurvivalQuests.dist(here, t); if (d < bestD) { bestD = d; best = t; } });
            if (!best || bestD > 4000) return;
            if (activePlayers[username]) activePlayers[username].town = best.name; // elemzés: melyik településen játszanak (v0.1.98)
            const r = await withPlayer(username, aliveOnly((p) => { questEvent(p, username, 'town', { name: best.name }, qFlags()); return {}; }));
            if (r && r.p) sendPlayerState(username, r.p);
        })().catch(logError('Hiba a település keresésekor:')).finally(() => { townBusy = false; });
    }

    socket.on('daily_claim', () => {
        withPlayer(username, freeOnly((p) => {
            const st = SurvivalDaily.status(p.daily, Date.now());
            if (!st.available) return { save: false, error: 'A mai bónuszt már átvetted. Holnap jön a következő!' };
            const reward = SurvivalDaily.REWARDS[st.day - 1];
            const trial = JSON.parse(JSON.stringify(p));
            for (const r of reward.items) {
                const res = addItem(trial, r.key, r.count);
                if (!res.ok) return { save: false, error: `${CAPACITY_MESSAGES[res.reason]} Csinálj helyet a napi bónusznak!` };
            }
            reward.items.forEach(r => addItem(p, r.key, r.count));
            if (reward.money) p.money += reward.money;
            const levels = grantXp(p, reward.xp);
            p.daily = { lastDay: st.today, streak: st.day };
            const names = reward.items.map(r => `${r.count > 1 ? r.count + ' ' : ''}${itemDatabase[r.key].name}`).join(', ');
            return { leveledUp: levels > 0, message: `Napi bónusz (${st.day}. nap): ${names}, +${xpGot} XP${reward.money ? `, +${ftx(reward.money)}` : ''}.`, payload: { day: st.day } };
        })).then(reply('daily_result')).catch(logError('Hiba a napi bónusznál:'));
    });

    // Lámpa feltöltése kézzel: elem / olaj, vagy powerbank (v0.1.19)
    // v0.1.164: FÉNYFORRÁS KI/BE – a lekapcsolt fény nem fogy, de sötétben vagy. A lángot (gyertya, fáklya, petróleumlámpa,
    // mécses) újragyújtani csak gyufával lehet; az elemes lámpa szabadon kapcsolható.
    const matchUses = global.__sgMatchUses || (global.__sgMatchUses = new Map()); // szerver-szintű (újracsatlakozással sem nullázódik)
    const FLAME_LIGHTS = ['candle', 'torch', 'flare', 'kerosene_lantern', 'grave_lantern'];
    // v0.1.237: TÁRGY RÖGZÍTÉSE (lakat) – a tárgy fajtájára szól
    socket.on('inv_lock', (data) => {
        const key = data && typeof data.key === 'string' ? data.key : '';
        if (!key || !itemDatabase[key]) return;
        withPlayer(username, (p) => {
            if (!itemDatabase[key].stackable) { // v0.1.256: darabonként – a megjelölt darab (ha nincs index: az első, nem rögzített)
                const name = itemDatabase[key].name || key;
                let s = Number.isInteger(data.index) ? p.inventory[data.index] : null;
                if (s && s.key !== key) return { save: false, error: 'A leltár közben megváltozott, próbáld újra.' };
                if (!s) s = p.inventory.find(x => x.key === key && !x.lk) || p.inventory.find(x => x.key === key);
                if (!s) return { save: false, error: 'Ez a tárgy már nincs nálad.' };
                if (s.lk) { delete s.lk; return { message: `Feloldva: ${name}` }; }
                s.lk = 1; return { message: `Rögzítve: ${name} (csak ez a darab)` };
            }
            const L = Array.isArray(p.invLocks) ? p.invLocks.slice() : [];
            const i = L.indexOf(key), name = itemDatabase[key].name || key;
            if (i >= 0) { L.splice(i, 1); p.invLocks = L; return { message: `Feloldva: ${name}` }; }
            if (L.length >= 80) return { save: false, error: 'Legfeljebb 80 féle tárgyat rögzíthetsz.' };
            L.push(key); p.invLocks = L; return { message: `Rögzítve: ${name}` };
        }).then(reply('inv_lock_result')).catch(logError('Hiba a rögzítéskor:'));
    });
    socket.on('light_toggle', () => {
        withPlayer(username, aliveOnly((p) => {
            if (!p.lightOff) { p.lightOff = true; return { message: 'Lekapcsoltad a fényforrásodat. Nem fogy, de éjjel csak a közvetlen környezetedet látod.' }; }
            const light = SurvivalStats.findUsableLight(p.inventory, itemDatabase);
            if (!light) { p.lightOff = false; return { message: 'Nincs működő fényforrásod. Ha lesz, magától világít.' }; }
            const flame = FLAME_LIGHTS.includes(baseKeyOf(light.slot.key));
            let boxGone = false;
            const lighterSlot = flame && mostWorn(p, 'trench_lighter', s => !(s.dur <= 0)); // v0.1.176: öngyújtóval is (kopik 1-et)
            if (lighterSlot) {
                lighterSlot.dur = Math.max(0, (lighterSlot.dur === undefined ? itemDatabase.trench_lighter.durability : lighterSlot.dur) - 1);
                if (lighterSlot.dur <= 0) boxGone = 'lighter';
            } else if (flame) { // egy doboz gyufa 5 gyújtásra elég
                if (countItem(p, 'matchbox') < 1) return { save: false, error: `A(z) ${light.item.name} meggyújtásához gyufa vagy öngyújtó kell.` };
                const n = (matchUses.get(username) || 0) + 1;
                if (n >= 5) { removeItem(p, 'matchbox', 1); matchUses.set(username, 0); boxGone = true; } else matchUses.set(username, n);
            }
            p.lightOff = false;
            return { message: flame ? `Meggyújtottad: ${light.item.name}.${boxGone === 'lighter' ? ' Kifogyott az öngyújtó, töltsd újra lámpaolajjal!' : boxGone ? ' Kifogyott egy doboz gyufa.' : ''}` : `Felkapcsoltad: ${light.item.name}.` };
        })).then(reply('light_result')).catch(logError('Hiba a fény kapcsolásakor:'));
    });
    // v0.1.164: FELFEDEZETT TERÜLETEK a térképre – a sajátod és a csapattársaidé (a környéken), meg a mai számláló
    let exploreAt = 0;
    socket.on('explore_cells', async (dq) => {
        if (Date.now() - exploreAt < 1500) return; exploreAt = Date.now();
        try {
            const e = activePlayers[username]; if (!e) return;
            const u = await PlayerModel.findOne({ username }, { 'playerData.quests': 1, team: 1 }).lean();
            const q = (u && u.playerData && u.playerData.quests) || {};
            // v0.1.259: a térkép látott része szerint (nem csak a játékos körül), így messzebbre és kisebb nagyításon is látszik
            const vb = dq && [dq.s, dq.w, dq.n, dq.e].every(v => Number.isFinite(Number(v))) ? { s: Math.max(44, +dq.s), w: Math.max(14, +dq.w), n: Math.min(50, +dq.n), e: Math.min(25, +dq.e) } : null;
            const near = vb ? (c) => { const [a, b] = c.split(':').map(Number); const la = (a + 0.5) * SurvivalQuests.CELL_LAT, lo = (b + 0.5) * SurvivalQuests.CELL_LNG; return la >= vb.s && la <= vb.n && lo >= vb.w && lo <= vb.e; }
                : (c) => { if (e.lat == null) return true; const [a, b] = c.split(':').map(Number); return Math.abs((a + 0.5) * SurvivalQuests.CELL_LAT - e.lat) < 0.2 && Math.abs((b + 0.5) * SurvivalQuests.CELL_LNG - e.lng) < 0.3; };
            const mine = (q.cells || []).filter(near);
            let team = [];
            if (u && u.team && mongoose.models.SurvivalTeam) {
                const t = await mongoose.models.SurvivalTeam.findById(u.team, { members: 1 }).lean();
                const others = ((t && t.members) || []).filter(m => m !== username).slice(0, 40);
                if (others.length) {
                    const rows = await PlayerModel.find({ username: { $in: others } }, { 'playerData.quests.cells': 1 }).lean();
                    const set = new Set(mine), out = new Set();
                    rows.forEach(r => ((r.playerData && r.playerData.quests && r.playerData.quests.cells) || []).forEach(c => { if (!set.has(c) && near(c)) out.add(c); }));
                    team = [...out].slice(0, 12000);
                }
            }
            const today = q.day === SurvivalQuests.dayKey(Date.now()) ? Math.min(SurvivalQuests.EXPLORE_XP_DAILY_MAX, q.exploreXp || 0) : 0;
            io.to(socket.id).emit('explore_cells', { mine, team, capped: team.length >= 12000 || undefined, vb: vb || undefined, today, max: SurvivalQuests.EXPLORE_XP_DAILY_MAX, total: (q.cells || []).length, cellLat: SurvivalQuests.CELL_LAT, cellLng: SurvivalQuests.CELL_LNG });
        } catch (err) { console.error('Felfedezés hiba:', err.message); }
    });
    socket.on('refuel_light', (data) => {
        const index = Math.floor(num(data && data.index, -1));
        const how = data && data.with === 'power_bank' ? 'power_bank' : 'fuel';
        withPlayer(username, freeOnly((p) => {
            const r = refuelLight(p, index, how);
            if (r.error) return { save: false, error: r.error };
            return { message: r.message };
        })).then(reply('refuel_result')).catch(logError('Hiba a lámpa feltöltésénél:'));
    });

    // ===== ADVENTI NAPTÁR – FAGYOS CSEND (v0.1.18) =====
    // Dec. 1–24. naponta egy ablak; kihagyott ablak naponta egy pótolható dec. 26-ig. A szerver dönti el, mi nyitható.
    // ADVENT_TEST=on: a stáb előre kipróbálhatja (minden ablak nyitható); ezek a nyitások az igazi kezdéskor törlődnek.
    const adventTest = () => process.env.ADVENT_TEST === 'on' && !!socket.data.role;
    socket.emit('advent_config', { test: adventTest() });
    // ===== TÉLI GYŰJTEMÉNYEK (v0.1.75): a tárgy a gyűjtőlapra kerül, mérföldköveknél jutalom =====
    socket.on('collect_add', (data) => {
        const key = data && typeof data.key === 'string' ? data.key : '';
        const coll = SurvivalCollect.COLLECTION_OF[key];
        if (!coll) return;
        let cos = [], announce = null;
        withPlayer(username, aliveOnly((p) => {
            if (countItem(p, key) < 1) return { save: false, error: 'Nincs nálad ilyen.' };
            const c = normalizeCollections(p.collections) || normalizeCollections({});
            if (c[coll].includes(key)) return { save: false, error: 'Ez már rajta van a gyűjtőlapodon. Az ismétlődőt eladhatod vagy elcserélheted.' };
            removeItem(p, key, 1);
            c[coll].push(key);
            const def = SurvivalCollect.COLLECTIONS[coll], n = c[coll].length, got = [];
            def.milestones.forEach(m => {
                if (n < m.n || c.got[coll].includes(m.n)) return;
                c.got[coll].push(m.n);
                if (m.money) p.money = Math.floor(num(p.money, 0)) + m.money;
                if (m.xp) grantXp(p, m.xp);
                (m.items || []).forEach(it => {
                    if (giveItem(p, it.key, it.count, 'Gyűjtőlap', username)) return;
                    if (p.shelter && p.shelter.stash && p.shelter.stash.length < SurvivalShelter.stashSlots(p.shelter)) pushItem({ inventory: p.shelter.stash }, it.key, it.count);
                    else p.money = Math.floor(num(p.money, 0)) + 250; // nincs hely: a láda ára jár helyette
                });
                if (m.cosmetic) cos.push(m.cosmetic);
                if (m.announce) announce = `${username} összegyűjtötte mind a ${def.list.length} hógömböt! Gratulálunk, túlélő!`;
                got.push(`${m.n} ${def.item}: ${m.text}`);
            });
            p.collections = c;
            Admin.logEvent('collect', username, { coll, key, n, milestone: got.length ? got.join('; ') : null });
            return { message: `${itemDatabase[key].name} a gyűjtőlapon (${n}/${def.list.length}).${got.length ? ` Jutalom – ${got.join(' · ')}!` : ''}`, payload: { coll, key, n, total: def.list.length, milestone: got, diary: got.length && def.milestones.some(m => m.diary && c.got[coll].includes(m.n)) } };
        })).then(async (r) => {
            if (r && !r.result.error && premiumHooks && premiumHooks.grantCosmetic) {
                for (const k of cos) await premiumHooks.grantCosmetic(username, k).catch(logError('Hiba a gyűjtemény kinézeténél:'));
            }
            if (announce) io.emit('server_notice', { text: announce, big: true });
            reply('collect_result')(r);
        }).catch(logError('Hiba a gyűjtőlapnál:'));
    });

    socket.on('advent_open', (data) => {
        const day = Math.floor(num(data && data.day, 0));
        const test = adventTest();
        withPlayer(username, freeOnly((p) => {
            const now = Date.now();
            let adv = p.advent || { opened: [], catchupDay: null, test: false };
            if (adv.test && !test) adv = { opened: [], catchupDay: null, test: false }; // tesztnyitások nem számítanak
            const chk = SurvivalAdvent.canOpen(adv, day, now, { test });
            if (!chk.ok) return { save: false, error: chk.reason };
            const reward = SurvivalAdvent.DAYS[day - 1];
            // Ami nem fér el nálad (hely vagy súly), az a menedéked raktárába kerül. Ha az sincs / tele van, az ablak zárva marad,
            // de nem vész el: helyet csinálva ma kinyithatod, később pedig pótolhatod.
            const place = (target) => {
                const toStash = [];
                for (const r of reward.items) if (!addItem(target, r.key, r.count).ok) toStash.push(r);
                if (!toStash.length) return { ok: true, toStash };
                if (!target.shelter) return { ok: false, toStash };
                const box = { inventory: target.shelter.stash };
                toStash.forEach(r => pushItem(box, r.key, r.count));
                return { ok: target.shelter.stash.length <= SurvivalShelter.stashSlots(target.shelter), toStash };
            };
            const trial = JSON.parse(JSON.stringify(p));
            const test1 = place(trial);
            if (!test1.ok) return { save: false, error: p.shelter
                ? 'Nincs nálad elég hely (vagy túl nehéz lenne), és a menedéked raktára is tele van. Csinálj helyet, és nyisd ki újra – az ablak nem vész el!'
                : 'Nincs nálad elég hely, vagy túl nehéz lenne. Csinálj helyet, és nyisd ki újra – az ablak nem vész el!' };
            const placed = place(p);
            if (reward.money) p.money += reward.money;
            const levels = grantXp(p, reward.xp);
            p.advent = { opened: [...adv.opened, day].sort((x, y) => x - y), catchupDay: chk.catchup ? SurvivalAdvent.dayKey(now) : adv.catchupDay, test: test || adv.test };
            // teljes naptár: mind a 24 ablak nyitva → a legendás keret (v0.1.77)
            const complete = new Set(p.advent.opened).size >= SurvivalAdvent.DAYS_TOTAL;
            const cosKey = reward.cosmetic || (complete ? SurvivalAdvent.COMPLETE_COSMETIC : null);
            if (!chk.catchup) questEvent(p, username, 'advent', null, qFlags()); // napi küldetés: a mai ablak
            const names = reward.items.map(r => `${r.count > 1 ? r.count + ' ' : ''}${itemDatabase[r.key].name}`).join(', ');
            const stashNote = placed.toStash.length ? ` (Nem fért el nálad, a menedéked raktárába került: ${placed.toStash.map(r => itemDatabase[r.key].name).join(', ')}.)` : '';
            const cos = cosKey && SurvivalShop.BY_KEY[cosKey];
            return { leveledUp: levels > 0, message: `Adventi naptár, ${day}. ablak${chk.catchup ? ' (pótlás)' : ''}: ${names}${reward.money ? `, +${ftx(reward.money)}` : ''}, +${xpGot} XP${cos ? `, és a(z) „${cos.name}” ${cos.kind === 'frame' ? 'keret' : 'cím'}` : ''}!${complete && !reward.cosmetic ? ' Mind a 24 ablakot kinyitottad, gratulálunk!' : ''}${stashNote}`,
                payload: { day, items: reward.items, xp: reward.xp, money: reward.money || 0, cosmetic: cosKey, complete, toStash: placed.toStash.map(r => r.key) } };
        })).then(async (r) => {
            if (r && !r.result.error && r.result.payload && r.result.payload.cosmetic && premiumHooks && premiumHooks.grantCosmetic) {
                await premiumHooks.grantCosmetic(username, r.result.payload.cosmetic).catch(logError('Hiba az adventi kinézetnél:'));
            }
            reply('advent_result')(r);
        }).catch(logError('Hiba az adventi naptárnál:'));
    });

    // ===== FAGYOS CSEND: KARÁCSONYFÁK, DÍSZEK, SZERENCSEKERÉK (v0.1.19) =====
    // ADVENT_TEST=on mellett a stáb előre kipróbálhatja (a fák és a kerék is működik).
    function winterTest() { return adventTest(); }
    const winterOn = () => SurvivalWinter.active(Date.now(), winterTest());
    const qFlags = () => questFlags(Date.now(), winterTest()); // a küldetésekhez (v0.1.20)
    const freshPos = () => { const e = activePlayers[username]; return e && e.lat !== null && e.positionAt && Date.now() - e.positionAt <= config.POSITION_MAX_AGE_SECONDS * 1000 ? e : null; };
    socket.emit('winter_config', { active: winterOn(), test: winterTest() });
    // ===== SZILVESZTER, ÉRDEKESSÉGEK (v0.1.35) =====
    const nyTest = () => winterTest();
    socket.emit('newyear_config', { active: SurvivalNewYear.active(Date.now(), nyTest()), test: nyTest(), midnight: SurvivalNewYear.MIDNIGHT });
    // szilveszteri csomag: dec. 31. – jan. 1. között az első belépéskor
    if (SurvivalNewYear.active(Date.now(), nyTest())) setTimeout(() => {
        withPlayer(username, aliveOnly((p) => {
            if ((p.newyear || 0) >= SurvivalNewYear.YEAR) return { save: false, skip: true };
            p.newyear = SurvivalNewYear.YEAR;
            const lost = [];
            SurvivalNewYear.GIFT.forEach(g => {
                if (!itemDatabase[g.key]) return;
                if (giveItem(p, g.key, g.count, 'Szilveszteri csomag', username)) return;
                if (p.shelter && p.shelter.stash && p.shelter.stash.length < SurvivalShelter.stashSlots(p.shelter)) p.shelter.stash.push({ key: g.key, count: g.count });
                else lost.push(g.key);
            });
            return { message: `🎉 Szilveszteri csomag: ${SurvivalNewYear.GIFT.map(g => `${g.count > 1 ? g.count + ' ' : ''}${itemDatabase[g.key].name}`).join(', ')}! Éjfélkor nézz fel az égre!${lost.length ? ' (Ami nem fért el, a menedéked raktárában van.)' : ''}` };
        })).then(r => { if (r && r.result && !r.result.skip && !r.result.error) reply('newyear_gift')(r); }).catch(logError('Hiba a szilveszteri csomagnál:'));
    }, 4000);

    const BOTTLE_NOTES = [
        'Ha ezt olvasod, még van remény. Mi a hídnál vártunk, aztán tovább mentünk dél felé. – M.',
        'Ne menj be éjjel a kórházba. Komolyan. Nem viccelek.',
        'A pincében hagytam a lencsét. Ha megtalálod, egyél egy tányérral újévkor, az szerencsét hoz.',
        'Anya, ha megkapod: jól vagyok. Gyalogolok minden nap, a lábam már bírja.',
        'Három ház, piros kerítés, a kút mellett. Ott van, ami nekem már nem kell.',
        'Ma láttam egy rókát a főtéren. Szóval az élet megy tovább.',
        'Számoltam: 412 kilométer. Senki nem hiszi el, de a bakancsom tanúsítja.',
        'Aki a csapatát nem hagyja el, azt a Zóna sem hagyja el.'
    ];
    const BOTTLE_GIFTS = ['rag', 'bandage', 'copper_coins', 'silver_coin', 'pocket_watch', 'matchbox', 'aa_batteries', 'map_piece', 'energy_bar'];
    const TREASURE_MIL = [['mre_ration', 2], ['dry_galette', 3], ['antirad_pills', 2], ['gp5_mask', 1], ['tourniquet', 1], ['ammo_762', 15], ['ammo_9mm', 12], ['bandage', 3], ['knife', 1]]; // v0.1.209: régi katonai térkép
    const TREASURE = [['ammo_9mm', 12], ['bandage', 3], ['silver_coin', 2], ['gold_ring', 1], ['pocket_watch', 1], ['medkit', 1], ['ammo_762', 10], ['gold_bar', 1], ['canned_food', 3], ['energy_drink', 2], ['toolbox', 1], ['kevlar_fabric', 2]];
    socket.on('special_use', (data) => {
        if (!data || typeof data.key !== 'string') return;
        let fx = null;
        withPlayer(username, freeOnly((p) => {
            const it = itemDatabase[data.key];
            if (!it || !it.special || countItem(p, data.key) < 1) return { save: false, error: 'Nincs ilyen tárgyad.' };
            const e = activePlayers[username];
            if (it.special === 'firework' || it.special === 'horn') {
                if (!e || e.lat === null) return { save: false, error: 'Várd meg a GPS-t!' };
                removeItem(p, data.key, 1);
                fx = { kind: it.special, big: !!it.big, lat: e.lat, lng: e.lng };
                return { message: it.special === 'firework' ? `✨ Fellőtted: ${it.name}! A közelben mindenki látja.` : '🎉 Megfújtad a dudát!' };
            }
            if (it.special === 'sparkler') {
                removeItem(p, data.key, 1);
                SurvivalStats.applyEffects(p, { fatigue: -10 }, playerStats(p).maxHp);
                fx = { kind: 'sparkler', self: true };
                return { message: '✨ Szikrázik a csillagszóró. Egy pillanatra minden rendben van.' };
            }
            if (it.special === 'bottle') {
                removeItem(p, data.key, 1);
                const note = BOTTLE_NOTES[Math.floor(Math.random() * BOTTLE_NOTES.length)];
                let extra = '';
                if (Math.random() < 0.6) {
                    const g = BOTTLE_GIFTS[Math.floor(Math.random() * BOTTLE_GIFTS.length)];
                    if (itemDatabase[g] && giveItem(p, g, 1, 'Palackposta', username)) extra = ` A palackban volt még: ${itemDatabase[g].name}.`;
                }
                return { message: `📜 Palackposta: „${note}”${extra}` };
            }
            if (it.special === 'piggy' || it.special === 'coinbox') { // szerencsemalac persely (v0.1.35), templomi persely (v0.1.41)
                removeItem(p, data.key, 1);
                const money = 40 + Math.floor(Math.random() * 81);
                p.money = (p.money || 0) + money;
                const coin = Math.random() < 0.5 ? 'copper_coins' : 'silver_coin';
                const extra = itemDatabase[coin] && giveItem(p, coin, 1 + Math.floor(Math.random() * 2), 'Persely', username) ? `, és ${itemDatabase[coin].name}` : '';
                return { message: it.special === 'piggy' ? `🎉 Feltörted a szerencsemalacot: +${ftx(money)}${extra}. Boldog új évet!` : `🪙 Feltörted a perselyt: +${ftx(money)}${extra}.` };
            }
            if (it.special === 'treasure' || it.special === 'treasure_mil') {
                removeItem(p, data.key, 1);
                const got = [], pool = (it.special === 'treasure_mil' ? TREASURE_MIL : TREASURE).slice().sort(() => Math.random() - 0.5).slice(0, 3 + Math.floor(Math.random() * 3));
                pool.forEach(([k, n]) => { if (itemDatabase[k] && giveItem(p, k, n, 'Rejtekhely', username)) got.push(`${n > 1 ? n + ' ' : ''}${itemDatabase[k].name}`); });
                const money = 100 + Math.floor(Math.random() * 201);
                p.money = (p.money || 0) + money;
                return { message: `🗺 Megtaláltad a rejtekhelyet! ${got.join(', ') || 'Nem fért el semmi, csak a pénz'}, +${ftx(money)}.` };
            }
            return { save: false, error: 'Ezt nem lehet így használni.' };
        })).then((r) => {
            reply('special_result')(r);
            if (!fx || !r || (r.result && r.result.error)) return;
            if (fx.kind === 'sparkler') return socket.emit('sparkler', {});
            // v0.1.264: a tűzijáték az egész országban látszik (a távoliak kisebben, a látóhatáron); a duda csak a közelben hallatszik
            const range = fx.kind === 'firework' ? Infinity : 300, near = SurvivalNewYear.FIREWORK_RANGE_M;
            for (const name in activePlayers) {
                const o = activePlayers[name];
                if (!o || o.lat === null) continue;
                const dist = SurvivalBuildings.haversine(o.lat, o.lng, fx.lat, fx.lng);
                if (dist > range) continue;
                io.to(o.socketId).emit(fx.kind === 'firework' ? 'firework' : 'party_horn', { lat: fx.lat, lng: fx.lng, big: fx.big, by: username, me: name === username, far: dist > near, km: Math.round(dist / 1000) });
            }
        }).catch(logError('Hiba (különleges tárgy):'));
    });


    winterEnd.attach(socket, username); // v0.2: Beváltó és emlékfa
    droneMod.attach(socket, username, (ev, d) => io.to(socket.id).emit(ev, d), { nyTest: () => winterTest() }); // v0.2: drón
    socket.on('trees_near', async () => {
        if (!winterOn()) return socket.emit('trees_data', { active: false, trees: [] });
        const e = freshPos();
        if (!e) return;
        try { socket.emit('trees_data', { active: true, trees: (await treesNear(e.lat, e.lng)).map(t => treePublic(t, username)) }); }
        catch (err) { logError('Hiba a fák betöltésekor:')(err); }
    });
    socket.on('tree_info', async (data) => {
        const id = data && typeof data.treeId === 'string' ? data.treeId : '';
        const t = id && await TreeModel.findById(id).lean();
        if (treeOk(t)) socket.emit('tree_info', treePublic(t, username));
    });
    socket.on('tree_top', async (d) => {
        const all = (await TreeModel.find({ points: { $gt: 0 }, place: { $in: SurvivalWinter.TREE_TYPES } }).lean()).filter(treeOk);
        socket.emit(d && d.lb ? 'tree_top_lb' : 'tree_top', all.sort((a, b) => b.points - a.points).slice(0, 10).map(t => ({ id: t._id, name: t.name, points: t.points, hung: t.hung || 0, stage: SurvivalWinter.stageOf(t.points, t.place) })));
    });

    // Díszek felakasztása: a fa 60 m-es körzetében; pontot ad a fának, pörgetést neked
    socket.on('tree_hang', async (data) => {
        const id = data && typeof data.treeId === 'string' ? data.treeId : '';
        const key = data && typeof data.key === 'string' ? data.key : '';
        const count = Math.max(1, Math.min(50, Math.floor(num(data && data.count, 1))));
        const fail = (message) => io.to(socket.id).emit('tree_result', { success: false, message });
        if (!winterOn()) return fail('A karácsonyfák december 6-tól állnak.');
        const def = itemDatabase[key];
        if (!def || !def.ornament) return fail('Ez nem karácsonyfadísz.');
        const tree = id && await TreeModel.findById(id).lean();
        if (!treeOk(tree)) return fail('Nincs ilyen fa.');
        const e = freshPos();
        if (!e) return fail('Várd meg a friss GPS pozíciót!');
        const dist = SurvivalBuildings.distanceToBuilding(e, tree);
        if (dist > SurvivalWinter.RANGE_METERS + 15) return fail(`Ehhez a fánál kell lenned! (${Math.round(dist)} m)`);
        const pts = def.ornament.points * count;
        const r = await withPlayer(username, freeOnly((p) => {
            if (!removeItem(p, key, count)) return { save: false, error: `Nincs nálad ennyi: ${def.name}.` };
            p.winter = { ...(p.winter || {}), bank: num(p.winter && p.winter.bank, 0) + count, hung: num(p.winter && p.winter.hung, 0) + count };
            questEvent(p, username, 'tree', { lat: tree.lat, lng: tree.lng, count }, qFlags());
            return { message: `Felakasztottad: ${count > 1 ? count + ' ' : ''}${def.name} (+${pts} pont a(z) ${tree.name} fájának, +${count} pörgetés).`, payload: { treeId: id, key, count, points: pts } };
        }));
        if (!r || r.result.error) return reply('tree_result')(r);
        await TreeModel.updateOne({ _id: id }, { $inc: { points: pts, hung: count, [`ornaments.${key}`]: count, [`contributors.${username}`]: pts }, $set: { updatedAt: Date.now() } });
        Admin.logEvent('tree_hang', username, { tree: id, name: tree.name, key, count, points: pts });
        reply('tree_result')(r);
        const t2 = await TreeModel.findById(id).lean();
        if (t2) {
            const st = treePublic(t2, username);
            socket.emit('tree_info', st);
            if (st.stage > SurvivalWinter.stageOf(tree.points || 0, tree.place)) io.emit('server_notice', { text: `🎄 ${tree.name} fája ${st.stage === 2 ? 'teljesen fel van díszítve!' : 'már félig fel van díszítve!'} Köszönjük, túlélők!` });
        }
    });

    // ===== VADÁSZAT (v0.1.42) =====
    socket.on('animals_near', async () => {
        const e = freshPos();
        if (!e) return;
        const now = Date.now(), here = { lat: e.lat, lng: e.lng };
        let list = (animals.get(username) || []).filter(a => a.expiresAt > now && distanceMeters(here, a) <= SurvivalHunting.NEAR_METERS + 150);
        if (list.length < SurvivalHunting.PER_PLAYER) {
            try {
                const nat = await naturePointsAround(e.lat, e.lng);
                const night = SurvivalSun.isNight(e.lat, e.lng, new Date(now));
                const greens = nat.green.filter(pt => { const d = distanceMeters(here, { lat: pt[0], lng: pt[1] }); return d >= SurvivalHunting.MIN_SPAWN_METERS && d <= SurvivalHunting.NEAR_METERS; });
                const extra = activePlayers[username] && activePlayers[username].moreAnimals ? 1 : 0; // Vadőr
                const want = (greens.length ? SurvivalHunting.PER_PLAYER : 1) + extra; // beépített helyen ritkábban
                // háztáji állatok a házak között: az utcák mentén (v0.1.44)
                let streets = [];
                try { streets = (await streetPointsAround(e.lat, e.lng)).filter(pt => { const d = distanceMeters(here, { lat: pt[0], lng: pt[1] }); return d >= SurvivalHunting.MIN_SPAWN_METERS && d <= SurvivalHunting.NEAR_METERS - 40; }); } catch (err) { /* nem baj */ }
                const wantFull = (greens.length || streets.length ? SurvivalHunting.PER_PLAYER : 1) + extra;
                for (let i = list.length; i < wantFull; i++) {
                    let lat, lng, domestic = false;
                    if (streets.length && (!greens.length || Math.random() < SurvivalHunting.DOMESTIC_SHARE)) {
                        const s = streets[Math.floor(Math.random() * streets.length)]; [lat, lng] = offsetPoint(s[0], s[1], 12 + Math.random() * 25, Math.random() * Math.PI * 2); domestic = true;
                    } else if (greens.length) { const g = greens[Math.floor(Math.random() * greens.length)]; [lat, lng] = offsetPoint(g[0], g[1], Math.random() * 120, Math.random() * Math.PI * 2); }
                    else [lat, lng] = offsetPoint(e.lat, e.lng, SurvivalHunting.MIN_SPAWN_METERS + Math.random() * 250, Math.random() * Math.PI * 2);
                    list.push({ id: 'a' + (++animalSeq) + '_' + Math.floor(Math.random() * 1e6).toString(36), kind: SurvivalHunting.pickAnimal(Math.random, night, domestic), lat, lng,
                        expiresAt: now + SurvivalHunting.LIFETIME_MIN * 60000 * (0.6 + Math.random() * 0.8) });
                }
            } catch (err) { logError('Hiba az állatok elhelyezésekor:')(err); }
        }
        animals.set(username, list);
        socket.emit('animals_data', { animals: list.filter(a => distanceMeters(here, a) <= SurvivalHunting.NEAR_METERS).map(a => ({ id: a.id, kind: a.kind, lat: a.lat, lng: a.lng, gathered: !!a.gathered })) });
    });
    let weatherAskedAt = 0;
    socket.on('weather_now', async (d) => {
        if (!d || !Number.isFinite(d.lat) || !Number.isFinite(d.lng) || Date.now() - weatherAskedAt < 60000) return;
        weatherAskedAt = Date.now();
        try { socket.emit('weather_now', await weatherAt(d.lat, d.lng)); } catch (e) { socket.emit('weather_now', { error: true }); }
    });
    // ===== KÓBORLÓ ELLENSÉGEK (v0.1.103): csak neked látszanak; a vérszomjas rád támad, ha túl közel mész =====
    socket.on('roamers_near', async () => {
        const e = freshPos();
        if (!e) return;
        const RR = SurvivalRoamers.R, now = Date.now(), here = { lat: e.lat, lng: e.lng };
        const st = roamers.get(username) || { list: [], next: 0, ambushAt: 0 };
        st.list = st.list.filter(r => r.expiresAt > now && distanceMeters(here, r) <= RR.NEAR_METERS + 200);
        const night = SurvivalSun.isNight(e.lat, e.lng, new Date(now));
        let info = null;
        try { const r0 = await withPlayer(username, (p) => ({ save: false, threat: Combat.threatOf(p, itemDatabase), level: p.level || 1, busy: !!p.combat || !!p.dead || !!(redzoneHooks && redzoneHooks.inBossFight(username)) })); info = r0 && r0.result; } catch (err) { return; }
        if (!info) return;
        const rzHere = redzoneHooks ? redzoneHooks.pointEffect(e.lat, e.lng) : null; // v0.1.178: vörös zónában több és vérszomjasabb kóborló
        const want = Math.round((night ? RR.PER_PLAYER_NIGHT : RR.PER_PLAYER_DAY) * (rzHere ? rzHere.roamMult : 1));
        if (st.list.length < want && now >= (rzHere ? Math.min(st.next, now) : st.next)) {
            try {
                let streets = [];
                try { streets = (await streetPointsAround(e.lat, e.lng)).filter(pt => { const d = distanceMeters(here, { lat: pt[0], lng: pt[1] }); return d >= RR.MIN_SPAWN_METERS && d <= RR.NEAR_METERS - 40; }); } catch (err) { /* nincs utcaadat */ }
                const pool = Combat.enemyPoolFor({ groups: night ? RR.GROUPS_NIGHT : RR.GROUPS_DAY }, { night, playerLevel: Math.round(info.threat) });
                for (let i = st.list.length; i < want; i++) {
                    let lat, lng;
                    if (streets.length) { const s0 = streets[Math.floor(Math.random() * streets.length)]; [lat, lng] = offsetPoint(s0[0], s0[1], Math.random() * 20, Math.random() * Math.PI * 2); }
                    else [lat, lng] = offsetPoint(e.lat, e.lng, RR.MIN_SPAWN_METERS + Math.random() * (RR.NEAR_METERS - RR.MIN_SPAWN_METERS - 60), Math.random() * Math.PI * 2);
                    const total = pool.reduce((a, x) => a + x[1], 0); let rr = Math.random() * total, key = pool[0][0];
                    for (const [k, w] of pool) { rr -= w; if (rr <= 0) { key = k; break; } }
                    const rzAt = redzoneHooks ? redzoneHooks.pointEffect(lat, lng) : null;
                    if (rzAt) { key = rzAt.minions[Math.floor(Math.random() * rzAt.minions.length)]; st.list.push({ id: 'r' + (++roamerSeq) + '_' + Math.floor(Math.random() * 1e6).toString(36), key, lat, lng, zone: rzAt.zone, aggro: Math.random() < rzAt.roamAggro, expiresAt: now + RR.LIFETIME_MIN * 60000 }); continue; }
                    st.list.push({ id: 'r' + (++roamerSeq) + '_' + Math.floor(Math.random() * 1e6).toString(36), key, lat, lng,
                        aggro: Math.random() < Math.min(0.95, (night ? RR.AGGRO_NIGHT : RR.AGGRO_DAY) + ((Combat.ENEMIES[key] && Combat.ENEMIES[key].lvl < Math.round(info.threat)) ? 0.15 : 0)), expiresAt: now + RR.LIFETIME_MIN * 60000 * (0.7 + Math.random() * 0.6) });
                }
            } catch (err) { logError('Hiba a kóborlók elhelyezésekor:')(err); }
        }
        roamers.set(username, st);
        // rajtaütés: a vérszomjas kóborló közelébe értél
        const hot = st.list.find(r => r.aggro && distanceMeters(here, r) <= RR.AGGRO_METERS);
        if (hot && !info.busy && info.level >= RR.AGGRO_MIN_LEVEL && now - (st.ambushAt || 0) >= RR.AGGRO_COOLDOWN_MIN * 60000) {
            const safe = (p) => (p.shelter ? atShelter(activePlayers[username], p.shelter).ok : !!(residentHome(username) && residentAt(username, residentHome(username)).ok)); // v0.1.142: a közös menedéknél is
            const zone = await (async () => { try { return await marketHooks.serviceZoneAt(here); } catch (err) { return null; } })();
            if (!zone) {
                const r = await withPlayer(username, freeOnly((p) => {
                    if (p.combat || p.dead || safe(p)) return { save: false, skip: true };
                    p.combat = createRoamCombat(p, hot, night);
                    try { if (npcHooks) npcHooks.onEvent(p, username, 'fight', {}); } catch (e) { /* v0.2: harc nélküli út megszakad */ }
                    return { message: `Rajtaütés! ${p.combat.enemy.avatar} ${p.combat.enemy.name} rád támadt az utcán!` };
                }));
                if (r && r.result && !r.result.skip && !r.result.error) {
                    st.list = st.list.filter(x => x !== hot); st.ambushAt = now; st.next = now + SurvivalRoamers.R.RESPAWN_MIN * 60000;
                    Admin.logEvent('roam', username, { e: hot.key, ambush: true });
                    socket.emit('roamer_ambush', { name: r.p.combat.enemy.name });
                    sendPlayerState(username, r.p);
                }
            }
        }
        socket.emit('roamers_data', { roamers: st.list.filter(r => distanceMeters(here, r) <= RR.NEAR_METERS).map(r => ({ id: r.id, key: r.key, lat: r.lat, lng: r.lng, aggro: !!r.aggro,
            name: (Combat.ENEMIES[r.key] || {}).name, avatar: (Combat.ENEMIES[r.key] || {}).avatar })) });
    });
    socket.on('roamer_attack', (data) => {
        const id = data && typeof data.id === 'string' ? data.id : '';
        const fail = (message, extra) => socket.emit('roamer_result', { success: false, message, ...(extra || {}) });
        const st = roamers.get(username);
        const r = st && st.list.find(x => x.id === id && x.expiresAt > Date.now());
        if (!r) return fail('Ez a kóborló már továbbállt.', { gone: id });
        const e = freshPos();
        if (!e) return fail('Várd meg a friss GPS pozíciót!');
        withPlayer(username, freeOnly((p) => {
            if (p.combat) return { save: false, error: 'Épp harcolsz.' };
            const ranged = (SurvivalHunting.isRanged(itemDatabase[p.equipment.weapon]) && !SurvivalStats.isBroken(p, 'weapon'))
                || (SurvivalHunting.isRanged(itemDatabase[p.equipment.secondary]) && !SurvivalStats.isBroken(p, 'secondary'));
            const range = ranged ? SurvivalRoamers.R.RANGE_RANGED : SurvivalRoamers.R.RANGE_MELEE;
            const dist = distanceMeters(e, r);
            if (dist > range + 10) return { save: false, error: `Túl messze van (${Math.round(dist)} m). ${ranged ? 'Lőtávolság' : 'Közelharci fegyverrel'}: ${range} m.` };
            const night = SurvivalSun.isNight(e.lat, e.lng, new Date(Date.now()));
            p.combat = createRoamCombat(p, r, night);
            try { if (npcHooks) npcHooks.onEvent(p, username, 'fight', {}); } catch (e) { /* v0.2: harc nélküli út megszakad */ }
            st.list = st.list.filter(x => x !== r); st.next = Date.now() + SurvivalRoamers.R.RESPAWN_MIN * 60000;
            Admin.logEvent('roam', username, { e: r.key });
            return { message: `Rátámadtál: ${p.combat.enemy.name}!`, payload: { started: true, id } };
        })).then(reply('roamer_result')).catch(logError('Hiba a kóborló megtámadásakor:'));
    });
    // ===== SZEZONBÉRLET (v0.1.132) =====
    const passMonth = () => SurvivalSeason.monthKey(Date.now());
    // kapcsoló: SEASON_PASS=off|staff|on (v0.1.133: alapból on – mindenki látja; a prémium sáv a PREMIUM_SHOP kapcsolóját követi)
    const passOn = () => { const m = String(process.env.SEASON_PASS || 'on').toLowerCase(); return m === 'on' || (m === 'staff' && Admin.isStaffName(username)); };
    async function passState(p) {
        const month = passMonth(), st = SurvivalPass.fresh(p && p.pass, month), xp = SurvivalSeason.fresh(p && p.season, Date.now()).xp || 0;
        let owned = false, shop = false;
        try { if (premiumHooks) { owned = await premiumHooks.passOwned(username, month); shop = premiumHooks.enabledFor(socket.data.role); } } catch (e) { /* */ }
        return { enabled: passOn(), month, xp, level: SurvivalPass.levelOf(xp), f: st.f, p: st.p, premium: owned, shop, price: SurvivalPass.PREMIUM_PRICE, endsInMs: SurvivalSeason.msLeft ? SurvivalSeason.msLeft(Date.now()) : null };
    }
    socket.on('pass_state', async () => {
        try {
            // v0.1.134: aki a díszek bekerülése előtt már felvett szinteket, annak ezekért a szintekért utólag jár a dísz (egyszer)
            const r = await withPlayer(username, (p) => {
                const st = SurvivalPass.fresh(p.pass, passMonth());
                if (st.o || !SurvivalWinter.active(Date.now(), winterTest())) return { save: false };
                const list = [];
                st.f.forEach(l => ((SurvivalPass.FREE[l] || {}).orn || []).forEach(x => list.push(x)));
                st.p.forEach(l => ((SurvivalPass.PREMIUM[l] || {}).orn || []).forEach(x => list.push(x)));
                st.o = 1; p.pass = st;
                if (!list.length) return {};
                const got = [];
                for (const [k, n] of list) { if (!itemDatabase[k]) continue; const w = giveItem(p, k, n, 'Szezonbérlet', username); if (!w) return { save: false }; got.push(`${n > 1 ? n + ' ' : ''}${itemDatabase[k].name}${w === 'rescue' ? ' (vésztároló)' : ''}`); }
                Admin.logEvent('pass_orn_backfill', username, { n: list.length });
                return { message: `Szezonbérlet: a már felvett szintjeidért utólag járnak a díszek is: ${got.join(', ')}.` };
            });
            if (r && r.result && r.result.message) { socket.emit('pass_result', { success: true, message: r.result.message }); sendPlayerState(username, r.p); }
            socket.emit('pass_state', await passState(r && r.p));
        } catch (e) { logError('Szezonbérlet hiba:')(e); }
    });
    socket.on('pass_claim', async (data) => {
        if (!passOn()) return socket.emit('pass_result', { success: false, message: 'A szezonbérlet hamarosan érkezik.' });
        const track = data && data.track === 'p' ? 'p' : 'f', lvl = Math.floor(num(data && data.level, 0)), month = passMonth();
        let owned = false;
        if (track === 'p') { try { owned = premiumHooks ? await premiumHooks.passOwned(username, month) : false; } catch (e) { owned = false; } }
        const r = await withPlayer(username, aliveOnly((p) => {
            const reward = (track === 'p' ? SurvivalPass.PREMIUM : SurvivalPass.FREE)[lvl];
            if (!reward) return { save: false, error: 'Ezen a szinten nincs jutalom.' };
            if (track === 'p' && !owned) return { save: false, error: 'A prémium sáv még nincs megnyitva.' };
            const st = SurvivalPass.fresh(p.pass, month), xp = SurvivalSeason.fresh(p.season, Date.now()).xp || 0;
            if (SurvivalPass.levelOf(xp) < lvl) return { save: false, error: 'Ezt a szintet még nem érted el.' };
            if (st[track].includes(lvl)) return { save: false, error: 'Ezt a jutalmat már felvetted.' };
            const got = [];
            const list = (reward.items || []).concat(SurvivalWinter.active(Date.now(), winterTest()) ? (reward.orn || []) : []).filter(([k]) => itemDatabase[k]).map(([k, n]) => [k, n]); // díszek csak a Fagyos Csend alatt
            if (reward.frost) { const fk = SurvivalPass.FROST_POOL[Math.floor(Math.random() * SurvivalPass.FROST_POOL.length)]; if (itemDatabase[fk]) list.unshift([fk, 1]); }
            if (reward.rust) { const rk = SurvivalPass.RUST_POOL[Math.floor(Math.random() * SurvivalPass.RUST_POOL.length)]; if (itemDatabase[rk]) list.unshift([rk, 1]); } // v0.2
            for (const [k, n] of list) {
                const where = giveItem(p, k, n, 'Szezonbérlet', username);
                if (!where) return { save: false, error: 'Nincs elég hely se nálad, se a vésztárolóban. Csinálj helyet, és vedd fel újra!' };
                got.push(`${n > 1 ? n + ' ' : ''}${itemDatabase[k].name}${where === 'rescue' ? ' (vésztároló)' : ''}`);
            }
            if (reward.money) { p.money = Math.floor(num(p.money, 0)) + reward.money; got.push(ftx(reward.money)); }
            let levels = 0;
            if (reward.xp) { levels = grantXp(p, reward.xp); got.push(`+${xpGot} XP`); }
            if (reward.key) got.push('Láda kulcs (a Gyűjteményben)'); // v0.1.134: a mentés után írjuk jóvá
            st[track].push(lvl); p.pass = st;
            Admin.logEvent('pass_claim', username, { track, lvl });
            return { leveledUp: levels > 0, message: `Szezonbérlet, ${lvl}. szint${track === 'p' ? ' (prémium)' : ''}: ${got.join(', ')}.` };
        })).catch(e => { logError('Szezonbérlet hiba:')(e); return null; });
        if (r && r.result && !r.result.error) { const rw = (track === 'p' ? SurvivalPass.PREMIUM : SurvivalPass.FREE)[lvl]; if (rw && rw.key && premiumHooks) await premiumHooks.grantKey(username, rw.key, 'Szezonbérlet').catch(() => { }); }
        reply('pass_result')(r);
        if (r && r.p) socket.emit('pass_state', await passState(r.p));
    });
    socket.on('pass_buy', async () => {
        if (!premiumHooks || !premiumHooks.passBuy || !passOn()) return;
        const res = await premiumHooks.passBuy(username, socket.data.role, passMonth()).catch(() => ({ error: 'Most nem sikerült.' }));
        socket.emit('pass_result', res && res.error ? { success: false, message: res.error } : { success: true, message: 'Megnyitottad a prémium sávot! Az eddig elért szintek jutalmait is felveheted.' });
        try { const r = await withPlayer(username, () => ({ save: false })); socket.emit('pass_state', await passState(r && r.p)); } catch (e) { /* */ }
    });
    // ===== HULLAZSÁK ŐRE (v0.1.129): aki megölt, ott vár a zsákodnál – annyi élettel, amennyi a harc végén maradt neki =====
    socket.on('corpse_fight', async (data) => {
        const id = data && typeof data.id === 'string' ? data.id : '';
        const fail = (message) => socket.emit('roamer_result', { success: false, message });
        if (!pvpHooks || !pvpHooks.bagOpen) return;
        let o; try { o = await pvpHooks.bagOpen(username, id); } catch (e) { return fail('Hiba történt.'); }
        if (o.error) return fail(o.error);
        const g = o.bag.guard;
        if (!g || o.bag.kind !== 'corpse') return fail('Ezt a zsákot már senki nem őrzi.');
        withPlayer(username, freeOnly((p) => {
            // a sebzése az új (gyengébb) karakteredhez igazodik, az élete nem
            const threat = Combat.threatOf(p, itemDatabase);
            const f = Math.max(CORPSE.GUARD_DMG_MIN, Math.min(1, threat / Math.max(1, num(g.lvl, 1))));
            p.combat = { buildingId: 'corpse:' + id, buildingName: 'a hullazsákodnál', buildingType: 'Hulla', guard: id, baseDmg: g.dmg,
                enemy: { key: g.key, name: g.name, avatar: g.avatar, lvl: g.lvl, hp: g.hp, maxHp: g.maxHp, dmg: Math.max(1, Math.round(num(g.dmg, 1) * f)) },
                round: 1, startedAt: Date.now() };
            Admin.logEvent('corpse_guard', username, { e: g.key, o: 'start', hp: g.hp });
            return { message: `Rátámadtál a zsákodat őrző ellenfélre: ${g.name}!`, payload: { started: true } };
        })).then(reply('roamer_result')).catch(logError('Hiba a hullazsák őrénél:'));
    });
    // ===== GYŰJTÉS (v0.1.93): növényfoltok a térképen, csak neked =====
    socket.on('herbs_near', async () => {
        const e = freshPos();
        if (!e) return;
        const H = SurvivalHerbs, now = Date.now(), here = { lat: e.lat, lng: e.lng };
        const st = herbSpots.get(username) || { list: [], next: 0 };
        st.list = st.list.filter(h => h.expiresAt > now && distanceMeters(here, h) <= H.NEAR_METERS + 200);
        // az első alkalommal azonnal mind megjelenik, utána RESPAWN_MIN percenként nő egy új
        while (st.list.length < H.PER_PLAYER && now >= st.next && gatherOk(username, here, 'herb', num(e.level, 1), st.list.length)) {
            try {
                const nat = await naturePointsAround(e.lat, e.lng);
                const ok = (pt) => { const d = distanceMeters(here, { lat: pt[0], lng: pt[1] }); return d >= H.MIN_SPAWN_METERS && d <= H.NEAR_METERS - 50; };
                let pts = nat.green.filter(ok);
                if (!pts.length) { try { pts = (await streetPointsAround(e.lat, e.lng)).filter(ok); } catch (err) { pts = []; } }
                let lat, lng;
                if (pts.length) { const g = pts[Math.floor(Math.random() * pts.length)]; [lat, lng] = offsetPoint(g[0], g[1], Math.random() * 40, Math.random() * Math.PI * 2); }
                else [lat, lng] = offsetPoint(e.lat, e.lng, H.MIN_SPAWN_METERS + Math.random() * 250, Math.random() * Math.PI * 2);
                const night = SurvivalSun.isNight(e.lat, e.lng, new Date(now));
                st.list.push({ id: 'h' + (++herbSeq) + '_' + Math.floor(Math.random() * 1e6).toString(36), kind: H.pickHerb(Math.random, night), lat, lng, expiresAt: now + H.LIFETIME_MIN * 60000 });
                if (st.next) st.next = now + H.RESPAWN_MIN * 60000; // az első feltöltés után már csak lassan nő új
            } catch (err) { logError('Hiba a növényfoltoknál:')(err); break; }
        }
        if (!st.next) st.next = now + H.RESPAWN_MIN * 60000;
        herbSpots.set(username, st);
        socket.emit('herbs_data', { herbs: st.list.filter(h => distanceMeters(here, h) <= H.NEAR_METERS).map(h => ({ id: h.id, kind: h.kind, lat: h.lat, lng: h.lng })) });
    });
    socket.on('herb_gather', (data) => {
        const id = data && typeof data.id === 'string' ? data.id : '';
        const H = SurvivalHerbs, st = herbSpots.get(username);
        const fail = (message, gone) => socket.emit('herb_result', { success: false, message, gone: gone || null });
        const h = st && st.list.find(x => x.id === id && x.expiresAt > Date.now());
        if (!h) return fail('Ez a növényfolt már elhervadt.', id);
        const e = freshPos();
        if (!e) return fail('Várd meg a friss GPS pozíciót!');
        const dist = distanceMeters(e, h);
        if (dist > H.RANGE + 10) return fail(`Menj közelebb! (${Math.round(dist)} m – ${H.RANGE} m-en belül)`);
        withPlayer(username, freeOnly((p) => {
            const cfg = H.HERBS[h.kind];
            let n = cfg.count[0] + Math.floor(Math.random() * (cfg.count[1] - cfg.count[0] + 1));
            const shears = mostWorn(p, 'pruning_shears');
            let note = '';
            if (chance(skillFx(p).gatherExtra)) n += 1; // Gyűjtögető (v0.1.96)
            if (shears) { n += H.SHEARS_BONUS; shears.dur = (shears.dur === undefined ? itemDatabase.pruning_shears.durability : shears.dur) - 1; if (shears.dur <= 0) { p.inventory = p.inventory.filter(s => s !== shears); note = ' Eltört a metszőolló.'; } }
            if (!addItem(p, h.kind, n).ok) return { save: false, error: 'Nincs hely a hátizsákban.' };
            st.list = st.list.filter(x => x !== h);
            // v0.1.94: néha mag is akad
            const seedKey = SurvivalGarden.CROPS[h.kind] && SurvivalGarden.CROPS[h.kind].seed;
            if (seedKey && Math.random() < 0.12 + (skillFx(p).seedChance || 0) / 2 && giveItem(p, seedKey, 1, 'Gyűjtés')) note += ` Találtál egy magot is: ${itemName(seedKey)}!`;
            bumpStat(p, 'herbsGathered', n);
            questEvent(p, username, 'herb', { count: n }, qFlags());
            const levels = grantXp(p, 3 + n);
            return { leveledUp: levels > 0, message: `Leszedted: ${n} ${itemName(h.kind)}.${note}`, payload: { id } };
        })).then(r => { if (r && r.result && r.result.error) return fail(r.result.error); reply('herb_result')(r); }).catch(logError('Hiba a növényszedésnél:'));
    });
    // ===== BÁNYÁSZAT (v0.1.235): kőzetkibúvások és érctelérek a térképen, csak neked, 30. szinttől =====
    // Az utcák mentén jelennek meg (ld. portya-lelet: a telkek közepére esőt nem lehetett elérni).
    socket.on('mine_near', async () => {
        const e = freshPos(); if (!e) return;
        const M = SurvivalMining.T, now = Date.now(), here = { lat: e.lat, lng: e.lng };
        if (num(e.level, 1) < M.MIN_LEVEL) return socket.emit('mine_data', { spots: [] });
        const st = mineSpots.get(username) || { list: [], next: 0 };
        st.list = st.list.filter(t => t.expiresAt > now && distanceMeters(here, t) <= M.NEAR_METERS + 200);
        if (st.list.length < M.PER_PLAYER && now >= st.next) {
            let streets = [];
            try { streets = (await streetPointsAround(e.lat, e.lng)).filter(pt => { const d = distanceMeters(here, { lat: pt[0], lng: pt[1] }); return d >= M.MIN_SPAWN_METERS && d <= M.NEAR_METERS - 50; }); } catch (err) { /* nincs utcaadat */ }
            while (st.list.length < M.PER_PLAYER && gatherOk(username, here, 'ore', num(e.level, 1), st.list.length)) {
                let lat, lng;
                if (streets.length) { const g = streets[Math.floor(Math.random() * streets.length)]; [lat, lng] = offsetPoint(g[0], g[1], Math.random() * 8, Math.random() * Math.PI * 2); }
                else [lat, lng] = offsetPoint(e.lat, e.lng, M.MIN_SPAWN_METERS + Math.random() * 300, Math.random() * Math.PI * 2);
                st.list.push({ id: 'm' + (++mineSeq) + '_' + Math.floor(Math.random() * 1e6).toString(36), kind: Math.random() < M.VEIN_CHANCE ? 'vein' : 'rock', lat, lng, expiresAt: now + M.LIFETIME_MIN * 60000 });
                if (st.next) break; // az első alkalommal feltöltjük, utána egyesével jönnek
            }
            st.next = now + M.RESPAWN_MIN * 60000;
        }
        mineSpots.set(username, st);
        socket.emit('mine_data', { spots: st.list.filter(t => distanceMeters(here, t) <= M.NEAR_METERS).map(t => ({ id: t.id, kind: t.kind, lat: t.lat, lng: t.lng })) });
    });
    socket.on('mine_dig', (data) => {
        const id = data && typeof data.id === 'string' ? data.id : '';
        const M = SurvivalMining.T, st = mineSpots.get(username);
        const fail = (message, gone) => socket.emit('mine_result', { success: false, message, gone: gone || null });
        const t = st && st.list.find(x => x.id === id && x.expiresAt > Date.now());
        if (!t) return fail('Ez a lelőhely már kimerült.', id);
        const e = freshPos(); if (!e) return fail('Várd meg a friss GPS pozíciót!');
        const dist = distanceMeters(e, t);
        if (dist > M.RANGE + 10) return fail(`Menj közelebb! (${Math.round(dist)} m – ${M.RANGE} m-en belül)`);
        withPlayer(username, freeOnly((p) => {
            if (p.combat) return { save: false, error: 'Épp harcolsz.' };
            if (lvlOf(p) < M.MIN_LEVEL) return { save: false, error: `Bányászni ${M.MIN_LEVEL}. szinttől tudsz.` };
            // a legerősebb csákány (a hátizsákban vagy a kézben)
            let tool = null;
            const powerOf = (k) => Number((itemDatabase[k] || {}).mine) || 0;
            p.inventory.forEach(x => { const pw = powerOf(x.key); if (pw && (!tool || pw > tool.power || (pw === tool.power && wornness(x) < wornness(tool.slot || {})))) tool = { slot: x, key: x.key, power: pw }; });
            Object.keys(p.equipment || {}).forEach(sl => { const k = p.equipment[sl], pw = powerOf(k); if (pw && (!tool || pw > tool.power)) tool = { eq: sl, key: k, power: pw }; });
            if (!tool) return { save: false, error: 'Csákány kell a bányászáshoz (pl. Rozsdás Csákány, Barkács → Fegyverek).' };
            if (num(p.fatigue, 0) >= 100) return { save: false, error: 'Túl fáradt vagy a bányászáshoz. Pihenj egy kicsit!' };
            const plus = Number((itemDatabase[tool.key] || {}).plus) || 0;
            const drops = SurvivalMining.roll(t.kind, tool.power, plus, Math.random, skillFx(p).oreLuck || 0);
            if (chance(skillFx(p).gatherExtra) && drops.length) drops[0][1] += 1; // Gyűjtögető
            const got = []; let total = 0;
            drops.forEach(([k, n]) => { const w = giveItem(p, k, n, 'Bányászat', username); total += n; got.push(`${n} ${itemName(k)}${w === 'rescue' ? ' (vésztárolóba)' : w ? '' : ' (nem fért el)'}`); });
            let note = '';
            const max = Number((itemDatabase[tool.key] || {}).durability) || 0;
            if (tool.slot) { if (max) { tool.slot.dur = (tool.slot.dur === undefined ? max : tool.slot.dur) - 1; if (tool.slot.dur <= 0) { p.inventory = p.inventory.filter(x => x !== tool.slot); note = ` Eltört: ${itemName(tool.key)}.`; } } }
            else if (tool.eq && max) { p.equipmentDur = p.equipmentDur || {}; const cur = num(p.equipmentDur[tool.eq], max); p.equipmentDur[tool.eq] = Math.max(0, cur - 1); p.markModified && p.markModified('equipmentDur'); if (p.equipmentDur[tool.eq] <= 0) note = ` Kicsorbult: ${itemName(tool.key)} (javítsd).`; }
            addFatigue(p, config.FATIGUE_LOOT * 2);
            st.list = st.list.filter(x => x !== t);
            bumpStat(p, 'oresMined', total);
            const levels = grantXp(p, M.XP + Math.min(12, total) + (drops.some(d => ['uncut_gem', 'diamond_gem', 'wave_stone'].includes(d[0])) ? 15 : 0));
            Admin.logEvent('mine', username, { kind: t.kind, tool: tool.key, got: drops });
            const rare = drops.find(d => ['wave_stone', 'diamond_gem', 'uncut_gem'].includes(d[0]));
            return { leveledUp: levels > 0, message: `${SurvivalMining.KINDS[t.kind].name}: ${got.join(', ') || 'csak törmelék'}.${rare ? ` Szerencséd volt: ${itemName(rare[0])}!` : ''}${note}`, payload: { id } };
        })).then(r => { if (r && r.result && r.result.error) return fail(r.result.error); reply('mine_result')(r); }).catch(logError('Hiba a bányászatnál:'));
    });
    // ===== LÖVÉSZÁRKOK (v0.1.238, benedek ötlete): erdőben, mezőn – ásóval ásod ki =====
    socket.on('trench_near', async () => {
        const e = freshPos(); if (!e) return;
        const T = SurvivalTrenches.T, now = Date.now(), here = { lat: e.lat, lng: e.lng };
        const st = trenchSpots.get(username) || { list: [], next: 0 };
        st.list = st.list.filter(t => t.expiresAt > now && distanceMeters(here, t) <= T.NEAR_METERS + 200);
        if (st.list.length < T.PER_PLAYER && now >= st.next) {
            let pts = [];
            try { pts = (await naturePointsAround(e.lat, e.lng)).green.filter(pt => { const d = distanceMeters(here, { lat: pt[0], lng: pt[1] }); return d >= T.MIN_SPAWN_METERS && d <= T.NEAR_METERS - 50; }); } catch (err) { /* nincs adat: nincs árok */ }
            while (pts.length && st.list.length < T.PER_PLAYER && gatherOk(username, here, 'trench', num(e.level, 1), st.list.length)) {
                const g = pts[Math.floor(Math.random() * pts.length)];
                const [lat, lng] = offsetPoint(g[0], g[1], Math.random() * 15, Math.random() * Math.PI * 2);
                st.list.push({ id: 'a' + (++trenchSeq) + '_' + Math.floor(Math.random() * 1e6).toString(36), lat, lng, expiresAt: now + T.LIFETIME_MIN * 60000 });
                if (st.next) break; // az első alkalommal feltöltjük, utána egyesével jönnek
            }
            st.next = now + T.RESPAWN_MIN * 60000;
        }
        // rejtett kincs a városban: csak fémkeresővel, ritkán
        let det = false, cLuck = 0;
        let cNext = 0;
        try { await withPlayer(username, (p) => { det = SurvivalStats.beltHas(p, T.DETECTOR); cLuck = skillFx(p).cacheLuck || 0; cNext = num(p.cacheNextAt, 0); return { save: false }; }); } catch (err) { /* */ }
        const C = SurvivalTrenches.CACHE;
        st.cache = (st.cache && st.cache.expiresAt > now && distanceMeters(here, st.cache) <= T.NEAR_METERS + 200) ? st.cache : null;
        if (det && !st.cache && now >= Math.max(st.cacheNext || 0, cNext)) {
            st.cacheNext = now + C.RESPAWN_MIN * 60000 * (cLuck ? 0.6 : 1); // Kincskereső Magazin: gyakrabban
            { const at = st.cacheNext; withPlayer(username, (p) => { p.cacheNextAt = at; return {}; }).catch(() => { }); } // v0.1.245: újraindítás után is megmarad
            if (Math.random() < C.CHANCE + cLuck) {
                let pts = [];
                try { pts = (await streetPointsAround(e.lat, e.lng)).filter(pt => { const d = distanceMeters(here, { lat: pt[0], lng: pt[1] }); return d >= T.MIN_SPAWN_METERS && d <= T.NEAR_METERS - 100; }); } catch (err) { /* */ }
                if (pts.length) { const g = pts[Math.floor(Math.random() * pts.length)]; const [lat, lng] = offsetPoint(g[0], g[1], Math.random() * 8, Math.random() * Math.PI * 2); st.cache = { id: 'c' + (++trenchSeq) + '_' + Math.floor(Math.random() * 1e6).toString(36), lat, lng, expiresAt: now + C.LIFETIME_MIN * 60000, cache: true }; }
            }
        }
        trenchSpots.set(username, st);
        socket.emit('trench_data', { cache: det && st.cache && distanceMeters(here, st.cache) <= T.NEAR_METERS ? { id: st.cache.id, lat: st.cache.lat, lng: st.cache.lng } : null, spots: st.list.filter(t => distanceMeters(here, t) <= T.NEAR_METERS).map(t => ({ id: t.id, lat: t.lat, lng: t.lng })) });
    });
    socket.on('trench_dig', (data) => {
        const id = data && typeof data.id === 'string' ? data.id : '';
        const T = SurvivalTrenches.T, st = trenchSpots.get(username);
        const fail = (message, gone) => socket.emit('trench_result', { success: false, message, gone: gone || null });
        const t = st && (st.cache && st.cache.id === id && st.cache.expiresAt > Date.now() ? st.cache : st.list.find(x => x.id === id && x.expiresAt > Date.now()));
        if (!t) return fail('Ezt már kiásták.', id);
        const e = freshPos(); if (!e) return fail('Várd meg a friss GPS pozíciót!');
        const dist = distanceMeters(e, t);
        if (dist > T.RANGE + 10) return fail(`Menj közelebb! (${Math.round(dist)} m – ${T.RANGE} m-en belül)`);
        if (gpsSuspect && gpsSuspect(username)) return fail('A GPS-jeled most bizonytalan. Sétálj egy kicsit, és próbáld újra.');
        withPlayer(username, freeOnly((p) => {
            if (p.combat) return { save: false, error: 'Épp harcolsz.' };
            let tool = null;
            p.inventory.forEach(x => { if (T.SHOVELS.includes(ItemKeys.parse(x.key).pre) && (!tool || wornness(x) < wornness(tool.slot))) tool = { slot: x, key: x.key }; });
            Object.keys(p.equipment || {}).forEach(sl => { const k = p.equipment[sl]; if (!tool && k && T.SHOVELS.includes(ItemKeys.parse(k).pre)) tool = { eq: sl, key: k }; });
            if (!tool) return { save: false, error: 'Ásó kell az árok kiásásához.' };
            if (num(p.fatigue, 0) >= 100) return { save: false, error: 'Túl fáradt vagy az ásáshoz. Pihenj egy kicsit!' };
            if (t.cache) { // rejtett kincs: fémkereső kell hozzá
                if (!SurvivalStats.beltHas(p, T.DETECTOR)) return { save: false, error: 'Fémkereső kell hozzá (kiegészítőként a karakteren).' };
                const C = SurvivalTrenches.rollCache(Math.random), got = [];
                C.items.forEach(([k, n]) => { const w = giveItem(p, k, n, 'Rejtett kincs', username); got.push(`${n > 1 ? n + ' ' : ''}${itemName(k)}${w === 'rescue' ? ' (vésztárolóba)' : w ? '' : ' (nem fért el)'}`); });
                p.money = Math.floor(num(p.money, 0)) + C.money;
                const max = Number((itemDatabase[tool.key] || {}).durability) || 0;
                if (tool.slot && max) { tool.slot.dur = (tool.slot.dur === undefined ? max : tool.slot.dur) - 1; if (tool.slot.dur <= 0) p.inventory = p.inventory.filter(x => x !== tool.slot); }
                addFatigue(p, config.FATIGUE_LOOT);
                st.cache = null;
                bumpStat(p, 'cachesFound', 1);
                const levels = grantXp(p, 25);
                Admin.logEvent('cache', username, { got: C.items, money: C.money });
                return { leveledUp: levels > 0, message: `${SurvivalTrenches.CACHE.NAME}: ${ftx(C.money)}, ${got.join(', ')}.`, payload: { id } };
            }
            const drops = SurvivalTrenches.roll(Math.random, skillFx(p).trenchLuck || 0);
            if (chance(skillFx(p).gatherExtra) && drops.length) drops[0][1] += 1; // Gyűjtögető
            const got = [];
            drops.forEach(([k, n]) => { const w = giveItem(p, k, n, 'Lövészárok', username); got.push(`${n > 1 ? n + ' ' : ''}${itemName(k)}${w === 'rescue' ? ' (vésztárolóba)' : w ? '' : ' (nem fért el)'}`); });
            let note = '';
            const max = Number((itemDatabase[tool.key] || {}).durability) || 0;
            if (tool.slot && max) { tool.slot.dur = (tool.slot.dur === undefined ? max : tool.slot.dur) - 1; if (tool.slot.dur <= 0) { p.inventory = p.inventory.filter(x => x !== tool.slot); note = ` Eltört: ${itemName(tool.key)}.`; } }
            else if (tool.eq && max) { p.equipmentDur = p.equipmentDur || {}; p.equipmentDur[tool.eq] = Math.max(0, num(p.equipmentDur[tool.eq], max) - 1); p.markModified && p.markModified('equipmentDur'); }
            addFatigue(p, config.FATIGUE_LOOT * 2);
            st.list = st.list.filter(x => x !== t);
            bumpStat(p, 'trenchesDug', 1);
            const rare = drops.find(d => SurvivalTrenches.RARE_KEYS.includes(d[0]));
            const levels = grantXp(p, T.XP + (rare ? 15 : 0));
            Admin.logEvent('trench', username, { got: drops });
            return { leveledUp: levels > 0, message: `Régi lövészárok: ${got.join(', ')}.${rare ? ` Szerencséd volt: ${itemName(rare[0])}!` : ''}${note}`, payload: { id } };
        })).then(r => { if (r && r.result && r.result.error) return fail(r.result.error); reply('trench_result')(r); }).catch(logError('Hiba az ároknál:'));
    });
    // ===== FAVÁGÁS (v0.1.153): kidőlt fák a térképen, csak neked =====
    socket.on('logs_near', async () => {
        const e = freshPos();
        if (!e) return;
        const T = SurvivalTrees.T, now = Date.now(), here = { lat: e.lat, lng: e.lng };
        const st = treeSpots.get(username) || { list: [], next: 0 };
        st.list = st.list.filter(t => t.expiresAt > now && distanceMeters(here, t) <= T.NEAR_METERS + 200);
        // v0.1.243: ERDŐBEN (ha 150 m-en belül nincs utca, de zöld terület van a környéken) mértékkel több és gyakoribb kidőlt fa,
        // és a közeledben dől ki – eddig a nagy erdők közepén alig akadt, mert csak a zöld területek középpontjához kerülhetett
        let nat = { green: [] }, inWood = false;
        try { nat = await naturePointsAround(e.lat, e.lng); } catch (err) { /* ha a térképszerver nem válaszol, véletlen helyre dől ki */ }
        // v0.1.253: az erdei földút, ösvény és kerékpárút nem számít utcának (eddig emiatt szinte sehol nem ismerte fel az erdőt)
        try { inWood = nat.green.length > 0 && !(await streetPointsAround(e.lat, e.lng)).some(pt => !pt[2] && distanceMeters(here, { lat: pt[0], lng: pt[1] }) <= 150); } catch (err) { /* */ }
        if (inWood && st.next && st.next - now > T.RESPAWN_MIN * 30000) st.next = now + T.RESPAWN_MIN * 30000;
        while (st.list.length < T.PER_PLAYER && now >= st.next && gatherOk(username, here, 'tree', num(e.level, 1), st.list.length, inWood ? 1 : 0)) {
            try {
                const ok = (pt) => { const d = distanceMeters(here, { lat: pt[0], lng: pt[1] }); return d >= T.MIN_SPAWN_METERS && d <= T.NEAR_METERS - 50; };
                const pts = nat.green.filter(ok);
                let lat, lng;
                if (inWood) [lat, lng] = offsetPoint(e.lat, e.lng, 60 + Math.random() * 200, Math.random() * Math.PI * 2);
                else if (pts.length) { const g = pts[Math.floor(Math.random() * pts.length)]; [lat, lng] = offsetPoint(g[0], g[1], Math.random() * 30, Math.random() * Math.PI * 2); }
                else [lat, lng] = offsetPoint(e.lat, e.lng, T.MIN_SPAWN_METERS + Math.random() * 300, Math.random() * Math.PI * 2);
                st.list.push({ id: 't' + (++treeSeq) + '_' + Math.floor(Math.random() * 1e6).toString(36), lat, lng, expiresAt: now + T.LIFETIME_MIN * 60000 });
                // erdőben fele annyi idő alatt, park közelében normálisan, a városban lassabban dől ki új
                if (st.next) st.next = now + T.RESPAWN_MIN * 60000 * (inWood ? 0.5 : pts.length ? 1 : 2);
            } catch (err) { logError('Hiba a kidőlt fáknál:')(err); break; }
        }
        if (!st.next) st.next = now + T.RESPAWN_MIN * 60000 * (inWood ? 0.5 : 1);
        treeSpots.set(username, st);
        socket.emit('logs_data', { logs: st.list.filter(t => distanceMeters(here, t) <= T.NEAR_METERS).map(t => ({ id: t.id, lat: t.lat, lng: t.lng })) });
    });
    socket.on('log_chop', (data) => {
        const id = data && typeof data.id === 'string' ? data.id : '';
        const T = SurvivalTrees.T, st = treeSpots.get(username);
        const fail = (message, gone) => socket.emit('log_result', { success: false, message, gone: gone || null });
        const t = st && st.list.find(x => x.id === id && x.expiresAt > Date.now());
        if (!t) return fail('Ezt a fát már valaki elvitte.', id);
        const e = freshPos();
        if (!e) return fail('Várd meg a friss GPS pozíciót!');
        const dist = distanceMeters(e, t);
        if (dist > T.RANGE + 10) return fail(`Menj közelebb! (${Math.round(dist)} m – ${T.RANGE} m-en belül)`);
        withPlayer(username, freeOnly((p) => {
            if (p.combat) return { save: false, error: 'Épp harcolsz.' };
            const base = (k) => { const it = k && itemDatabase[k]; return it && it.plusOf ? it.plusOf : k; };
            // szerszám: a hátizsákban vagy a kézben (a láncfűrész az első)
            let tool = null;
            for (const k of T.TOOLS) {
                const s = p.inventory.filter(x => base(x.key) === k).sort((a, b) => wornness(a) - wornness(b))[0];
                if (s) { tool = { slot: s, key: s.key }; break; }
                const eqSlot = Object.keys(p.equipment || {}).find(sl => base(p.equipment[sl]) === k);
                if (eqSlot) { tool = { eq: eqSlot, key: p.equipment[eqSlot] }; break; }
            }
            if (!tool) return { save: false, error: 'Fejsze vagy láncfűrész kell a favágáshoz.' };
            if (num(p.fatigue, 0) >= 100) return { save: false, error: 'Túl fáradt vagy a favágáshoz. Pihenj egy kicsit!' };
            const chain = base(tool.key) === 'chainsaw';
            let logs = SurvivalTrees.pickN(Math.random, T.LOGS) + (chain ? 1 : 0);
            if (chance(skillFx(p).gatherExtra)) logs += 1; // Gyűjtögető
            const sticks = SurvivalTrees.pickN(Math.random, T.STICKS);
            const got = [];
            const give = (k, n) => { if (n <= 0) return; const w = giveItem(p, k, n, 'Favágás'); got.push(`${n} ${itemName(k)}${w === 'rescue' ? ' (vésztárolóba)' : w ? '' : ' (nem fért el)'}`); };
            const oak = Math.random() < T.OAK_CHANCE;
            if (oak) { give('oak_log', 1); logs -= 1; }
            give('wood_log', logs);
            give('stick', sticks);
            if (Math.random() < T.RESIN_CHANCE) give('pine_resin', 1);
            // a szerszám kopik
            let note = '';
            const max = Number((itemDatabase[tool.key] || {}).durability) || 0;
            if (tool.slot) {
                if (max) { tool.slot.dur = (tool.slot.dur === undefined ? max : tool.slot.dur) - 1; if (tool.slot.dur <= 0) { p.inventory = p.inventory.filter(x => x !== tool.slot); note = ` Eltört: ${itemName(tool.key)}.`; } }
            } else if (tool.eq) {
                p.equipmentDur = p.equipmentDur || {};
                const cur = num(p.equipmentDur[tool.eq], max || 0);
                if (max) { p.equipmentDur[tool.eq] = Math.max(0, cur - 1); p.markModified && p.markModified('equipmentDur'); if (p.equipmentDur[tool.eq] <= 0) note = ` Kicsorbult: ${itemName(tool.key)} (javítsd vagy újítsd fel).`; }
            }
            addFatigue(p, config.FATIGUE_LOOT * 2);
            st.list = st.list.filter(x => x !== t);
            bumpStat(p, 'treesChopped'); if (socialHooks && !process.env.SG_NO_TEAMQ) socialHooks.onTeamEvent(username, 'chop', 1); // v0.1.226: csapatküldetés
            const levels = grantXp(p, T.XP + logs);
            Admin.logEvent('tree_chop', username, { logs, oak });
            return { leveledUp: levels > 0, message: `Feldaraboltad a kidőlt fát: ${got.join(', ')}.${oak ? ' Szép tölgy volt!' : ''}${note}`, payload: { id } };
        })).then(r => { if (r && r.result && r.result.error) return fail(r.result.error); reply('log_result')(r); }).catch(logError('Hiba a favágásnál:'));
    });
    socket.on('hunt_start', (data) => {
        const id = data && typeof data.id === 'string' ? data.id : '';
        const fail = (message, extra) => socket.emit('hunt_result', { success: false, message, ...(extra || {}) });
        const list = animals.get(username) || [];
        const a = list.find(x => x.id === id && x.expiresAt > Date.now());
        if (!a) return fail('Ez az állat már továbbállt.', { gone: id });
        const e = freshPos();
        if (!e) return fail('Várd meg a friss GPS pozíciót!');
        withPlayer(username, freeOnly((p) => {
            if (p.combat) return { save: false, error: 'Épp harcolsz.' };
            const w = itemDatabase[p.equipment.weapon] || itemDatabase[p.equipment.secondary];
            const ranged = (SurvivalHunting.isRanged(itemDatabase[p.equipment.weapon]) && !SurvivalStats.isBroken(p, 'weapon'))
                || (SurvivalHunting.isRanged(itemDatabase[p.equipment.secondary]) && !SurvivalStats.isBroken(p, 'secondary'));
            const hfx = skillFx(p);
            const range = (ranged ? SurvivalHunting.RANGE_RANGED : SurvivalHunting.RANGE_MELEE) + (hfx.huntRange || 0); // Nyomolvasó
            const dist = distanceMeters(e, a);
            if (dist > range + 10) return { save: false, error: `Túl messze van (${Math.round(dist)} m). ${ranged ? 'Lőtávolság' : 'Közelharci fegyverrel'}: ${range} m. ${ranged ? '' : 'Íjjal, számszeríjjal vagy puskával messzebbről is mehet.'}` };
            const cfg = SurvivalHunting.ANIMALS[a.kind];
            const idx = list.indexOf(a);
            // óvatos állat: megugorhat (a hangtompító és az íj/számszeríj csendesebb)
            const quiet = SurvivalGunsmith.isQuiet(p) || (w && w.reqAmmo === 'arrow');
            if (Math.random() < cfg.skittish * (quiet ? 0.5 : 1) * (ranged ? 0.8 : 1) * (1 - Math.min(0.8, hfx.huntQuiet || 0))) {
                if (idx >= 0) list.splice(idx, 1);
                return { save: false, error: `${cfg.name} megneszelt, és elszaladt!`, gone: id };
            }
            if (idx >= 0) list.splice(idx, 1);
            p.combat = Combat.createHunt(a);
            return { message: `Becserkészted: ${cfg.name}!`, payload: { started: true, id } };
        })).then(r => {
            if (r && r.result && r.result.error) return socket.emit('hunt_result', { success: false, message: r.result.error, gone: r.result.gone || null });
            reply('hunt_result')(r);
        }).catch(logError('Hiba a vadászatnál:'));
    });

    // ===== HÁZTÁJI ÁLLAT: fejés, tojás, toll (v0.1.44) – állatonként egyszer =====
    socket.on('animal_gather', (data) => {
        const id = data && typeof data.id === 'string' ? data.id : '';
        const fail = (message) => socket.emit('gather_result', { success: false, message });
        const a = (animals.get(username) || []).find(x => x.id === id && x.expiresAt > Date.now());
        if (!a) return fail('Ez az állat már elkóborolt.');
        const cfg = SurvivalHunting.ANIMALS[a.kind];
        if (!cfg || !cfg.gather) return fail('Ettől az állattól nem lehet mit gyűjteni.');
        if (a.gathered) return fail('Ezt az állatot már megfejted / átnézted. Nézz meg egy másikat!');
        const e = freshPos();
        if (!e) return fail('Várd meg a friss GPS pozíciót!');
        const dist = distanceMeters(e, a);
        if (dist > SurvivalHunting.RANGE_MELEE + 10) return fail(`Menj oda közelebb! (${Math.round(dist)} m – ${SurvivalHunting.RANGE_MELEE} m-en belül)`);
        withPlayer(username, freeOnly((p) => {
            const [lo, hi] = cfg.gather.count;
            const n = lo + Math.floor(Math.random() * (hi - lo + 1));
            if (!addItem(p, cfg.gather.item, n).ok) return { save: false, error: 'Nincs hely a hátizsákban.' };
            a.gathered = true;
            grantXp(p, 5);
            return { message: `${cfg.gather.done}: ${n > 1 ? n + ' ' : ''}${itemName(cfg.gather.item)}.`, payload: { id } };
        })).then(reply('gather_result')).catch(logError('Hiba a gyűjtésnél:'));
    });

    // ===== NYÚZÁS (v0.1.43): koppints a tetemre → Megnyúzom =====
    socket.on('skin_carcass', (data) => {
        if (!data || typeof data.key !== 'string') return;
        withPlayer(username, freeOnly((p) => {
            if (!SurvivalHunting.SKIN[data.key] || countItem(p, data.key) < 1) return { save: false, error: 'Nincs ilyen tetemed.' };
            const cut = butcherCarcass(p, data.key);
            if (cut.error) return { save: false, error: cut.error };
            removeItem(p, data.key, 1);
            const { out, trophy, wearNote } = cut;
            // ami nem fér el, a földön marad (zsákban, 30 percig; v0.1.55)
            const got = [], lost = [], drop = [];
            out.forEach(([k, n]) => {
                if (!itemDatabase[k]) return;
                let left = n;
                while (left > 0 && addItem(p, k, 1).ok) left--;
                if (n - left > 0) got.push(`${n - left > 1 ? (n - left) + ' ' : ''}${itemName(k)}`);
                if (left > 0) { lost.push(`${left > 1 ? left + ' ' : ''}${itemName(k)}`); drop.push({ key: k, count: left }); }
            });
            if (drop.length) dropAtPlayer(username, drop);
            questEvent(p, username, 'skin', { trophy: !!trophy }, qFlags());
            bumpStat(p, 'carcassesSkinned');
            return { message: `${data.key === 'pheasant_carcass' ? 'Megkopasztottad' : 'Megnyúztad'}: ${got.join(', ')}.${trophy ? ' Trófea is lett belőle!' : ''}${lost.length ? ' Nem fért el, a földön hagytad (30 percig felveheted): ' + lost.join(', ') + '.' : ''}${wearNote}`, payload: { trophy } };
        })).then(reply('skin_result')).catch(logError('Hiba a nyúzásnál:'));
    });

    // ===== HORGÁSZAT (v0.1.42) =====
    const nearestWater = async (e) => {
        const nat = await naturePointsAround(e.lat, e.lng);
        let best = null, bd = Infinity;
        for (const pt of nat.water) { const d = distanceMeters(e, { lat: pt[0], lng: pt[1] }); if (d < bd) { bd = d; best = pt; } }
        return best ? { lat: best[0], lng: best[1], dist: bd } : null;
    };
    socket.on('fish_check', async () => {
        const e = freshPos();
        if (!e) return;
        try {
            const w = await nearestWater(e);
            socket.emit('fish_spot', w && w.dist <= 600 ? { lat: w.lat, lng: w.lng, dist: Math.round(w.dist), near: w.dist <= SurvivalHunting.WATER_RANGE } : { none: true });
        } catch (err) { logError('Hiba a víz keresésekor:')(err); }
    });
    socket.on('fish_start', async () => {
        const fail = (message) => socket.emit('fish_result', { success: false, message });
        const e = freshPos();
        if (!e) return fail('Várd meg a friss GPS pozíciót!');
        let w;
        try { w = await nearestWater(e); } catch (err) { return fail('Most nem találom a vizet a térképen, próbáld újra!'); }
        if (!w || w.dist > SurvivalHunting.WATER_RANGE + 10) return fail(`Menj közelebb a vízhez! ${w ? `(${Math.round(w.dist)} m)` : ''}`);
        withPlayer(username, freeOnly((p) => {
            if (p.combat) return { save: false, error: 'Épp harcolsz.' };
            if (p.fishing && p.fishing.until > Date.now() - SurvivalHunting.LATE_S * 1000) return { save: false, error: 'Már kivetettél!' };
            if (!hasItem(p, 'fishing_rod')) return { save: false, error: 'Horgászbot kell hozzá.' };
            const lure = mostWorn(p, 'casing_lure'); // v0.1.176: a villantó nem fogy el, csak kopik
            const bait = lure ? 'casing_lure' : SurvivalHunting.BAITS.find(k => countItem(p, k) > 0);
            if (!bait) return { save: false, error: 'Csali kell: giliszta, kenyér, tortilla, nyers vadhús vagy villantó.' };
            const ffx = skillFx(p);
            let kept = true;
            if (lure) {
                lure.dur = (lure.dur === undefined ? itemDatabase.casing_lure.durability : lure.dur) - 1;
                if (lure.dur <= 0) { p.inventory = p.inventory.filter(s => s !== lure); kept = false; }
            } else { kept = chance(ffx.baitSave); if (!kept) removeItem(p, bait, 1); } // Csalimester
            const wait = (SurvivalHunting.WAIT_MIN_S + Math.random() * (SurvivalHunting.WAIT_MAX_S - SurvivalHunting.WAIT_MIN_S)) * (1 - Math.min(0.6, ffx.fishFast || 0)) * (bait === 'bait_box' ? 0.75 : 1); // Türelmes horgász; v0.1.209: a csalis dobozzal 25%-kal hamarabb kap
            p.fishing = { until: Date.now() + wait * 1000, lat: e.lat, lng: e.lng, bait };
            return { message: `Kivetettél (csali: ${itemName(bait)}${lure ? (kept ? '' : ', és most elkopott') : kept ? ', és meg is maradt' : ''}). Várd a kapást!`, payload: { until: p.fishing.until, lateS: SurvivalHunting.LATE_S } };
        })).then(reply('fish_result')).catch(logError('Hiba a horgászatnál:'));
    });
    // Kihúzás a kapáskor: elkezdődik a fárasztás (v0.1.45). Minden körben a jó pillanatban kell húzni.
    const H = SurvivalHunting;
    const fightSend = (f, note) => {
        const lo = H.FIGHT_DELAY_MS[0], hi = H.FIGHT_DELAY_MS[1];
        const delay = Math.round(lo + Math.random() * (hi - lo));
        const width = Math.round(H.FIGHT_WINDOW_MS[f.size] * (1 + Math.min(0.5, (f.fast || 0) * 0.5)));
        const now = Date.now();
        f.openAt = now + delay; f.closeAt = f.openAt + width;
        clearTimeout(f.timer);
        f.timer = setTimeout(() => fightMiss(f, 'late'), delay + width + H.FIGHT_GRACE_LATE + 900);
        socket.emit('fish_fight', { round: f.round + 1, of: f.rounds, delayMs: delay, widthMs: width, size: f.size, sizeName: f.junk ? 'Valami nehéz akadt rá' : H.SIZE_NAMES[f.size], lives: H.FIGHT_LIVES - f.misses, note: note || '' });
    };
    const fightEnd = (f, fn) => {
        clearTimeout(f.timer);
        if (fishFights.get(username) !== f) return;
        fishFights.delete(username);
        withPlayer(username, aliveOnly((p) => {
            const ffx = skillFx(p);
            const rod = mostWorn(p, 'fishing_rod');
            let broke = '';
            if (rod && !chance(ffx.rodSave)) { rod.dur = (rod.dur === undefined ? itemDatabase.fishing_rod.durability : rod.dur) - 1; if (rod.dur <= 0) { p.inventory = p.inventory.filter(s => s !== rod); broke = ' Eltört a horgászbot!'; } }
            const r = fn(p, ffx);
            r.message += broke;
            return r;
        })).then(reply('fish_result')).catch(logError('Hiba a horgászatnál:'));
    };
    const fightMiss = (f, why) => {
        if (fishFights.get(username) !== f) return;
        f.misses += 1;
        if (f.misses >= H.FIGHT_LIVES) {
            const what = f.junk ? 'Leakadt, ami a horgon volt' : `${f.size >= 2 ? 'A nagy hal' : 'A hal'} elszakította a zsinórt és elúszott`;
            return fightEnd(f, () => ({ message: `${what}. A csali odaveszett.`, payload: { done: true, escaped: true } }));
        }
        fightSend(f, why === 'early' ? 'Túl korán rántottál! Még egy hiba, és elúszik.' : 'Elkésted! Ránt egyet a zsinóron. Még egy hiba, és elúszik.');
    };
    socket.on('fish_pull', () => {
        if (fishFights.has(username)) return;
        withPlayer(username, freeOnly((p) => {
            const f = p.fishing;
            if (!f) return { save: false, error: 'Nem vetettél ki.' };
            const now = Date.now();
            if (now < f.until) { p.fishing = null; return { message: 'Túl korán húztad ki: a hal elúszott, a csali odaveszett.', payload: { done: true } }; }
            p.fishing = null;
            const e = activePlayers[username];
            if (e && e.lat !== null && distanceMeters(e, f) > 80) return { message: 'Elmentél a víz mellől: a zsinór elszakadt.', payload: { done: true } };
            if (now > f.until + H.LATE_S * 1000) return { message: 'Túl későn húztad ki: a hal leakadt.', payload: { done: true } };
            const ffx = skillFx(p);
            let key = H.pickCatch(Math.random);
            if (key.startsWith('fish_') && !['fish_pike', 'fish_catfish'].includes(key) && chance(ffx.bigFish)) key = Math.random() < 0.3 ? 'fish_catfish' : 'fish_pike'; // Nagy fogás
            if (f.bait === 'casing_lure' && (key === 'fish_crucian' || key === 'fish_carp') && chance(0.25)) key = 'fish_pike'; // v0.1.176: a villantóra csuka jön
            const junk = !H.FISH[key];
            const kg = junk ? null : H.rollKg(key, Math.random, !!ffx.bigFish);
            const rounds = junk ? 1 : H.fightRounds(key, kg);
            const fight = { key, kg, junk, rounds, round: 0, misses: 0, size: junk ? 1 : H.sizeClass(rounds), fast: ffx.fishFast || 0, double: chance(ffx.fishDouble), wildXp: ffx.wildXp || 0, timer: null, sock: socket.id };
            fishFights.set(username, fight);
            return { message: '', payload: { fight: true } };
        })).then((res) => {
            const fight = fishFights.get(username);
            if (fight && fight.round === 0 && !fight.openAt) { if (res && res.p) sendPlayerState(username, res.p); return fightSend(fight); }
            reply('fish_result')(res);
        }).catch(logError('Hiba a horgászatnál:'));
    });
    socket.on('fish_reel', () => {
        const f = fishFights.get(username);
        if (!f || !f.openAt) return;
        const now = Date.now();
        if (now < f.openAt - H.FIGHT_GRACE_EARLY) return fightMiss(f, 'early');
        if (now > f.closeAt + H.FIGHT_GRACE_LATE) return fightMiss(f, 'late');
        f.round += 1; f.openAt = 0;
        if (f.round < f.rounds) return fightSend(f, f.rounds - f.round === 1 ? 'Már fárad! Még egy húzás!' : 'Jó húzás! Küzd tovább...');
        // partra került
        fightEnd(f, (p) => {
            const key = f.key, isFish = !f.junk;
            const n = isFish && f.double ? 2 : 1; // Halak ura: egy második (kisebb) hal is akadt
            const kgs = isFish ? [f.kg].concat(n > 1 ? [H.rollKg(key, Math.random, false)] : []) : [];
            grantXp(p, Math.round((isFish ? 8 + 4 * f.rounds : 4) * n * (1 + f.wildXp)));
            if (!isFish) {
                if (!addItem(p, key, 1).ok) return { message: `Kifogtad: ${itemName(key)}, de nem fért el, visszadobtad.`, payload: { done: true } };
                return { message: `Hát... Kifogtad: ${itemName(key)}!`, payload: { done: true, key } };
            }
            bumpStat(p, 'fishCaught', n);
            questEvent(p, username, 'fish', { count: n }, qFlags());
            // rekordok: fajonként és összesen, valamint a havi ranglista
            const g = Math.round(Math.max(...kgs) * 1000);
            const st = p.stats || (p.stats = normalizeStats(null));
            st.fishBest = st.fishBest || {};
            const speciesRecord = g > (st.fishBest[key] || 0);
            if (speciesRecord) st.fishBest[key] = g;
            const record = g > (st.fishBestG || 0);
            if (record) { st.fishBestG = g; st.fishBestKey = key; }
            p.season = { ...SurvivalSeason.fresh(p.season, Date.now()) };
            if (g > (p.season.fishG || 0)) p.season.fishG = g;
            const kept = [], lost = [];
            kgs.forEach(kg => (addFish(p, key, kg).ok ? kept : lost).push(kg));
            const nm = itemName(key), list = (a) => a.map(H.fmtKg).join(' + ');
            let message = kept.length ? `Megvan! ${nm}: ${list(kept)}!` : `${nm} (${list(lost)}): nem fért el nálad, visszaengedted.`;
            if (kept.length && lost.length) message += ` A másikat (${list(lost)}) visszaengedted, nem fért el.`;
            if (kept.length && record) message += ' Új egyéni rekord!';
            else if (kept.length && speciesRecord) message += ` Ez az eddigi legnagyobb ${{ fish_crucian: 'kárászod', fish_carp: 'pontyod', fish_pike: 'csukád', fish_catfish: 'harcsád' }[key] || 'halad'}!`;
            return { message, payload: { done: true, key, kg: f.kg, record: record || speciesRecord } };
        });
    });

    // ----- EDZÉS az edzőteremben (v0.1.47): Erőnlét = nagyobb teherbírás -----
    let activeTraining = null; // { buildingId, readyAt }
    const trainCheck = async (p, buildingId) => {
        const T = SurvivalStats.TRAIN, e = activePlayers[username], now = Date.now();
        if (SurvivalStats.trainingKg(p) >= T.MAX) return { error: `Erősebb már nem lehetsz: +${T.MAX} kg az Erőnlét csúcsa.` };
        const next = num(p.strength && p.strength.next, 0);
        if (next > now) { const m = Math.ceil((next - now) / 60000); return { error: `Az izmaidnak pihenniük kell. Újra edzhetsz kb. ${m >= 60 ? Math.floor(m / 60) + ' óra ' + (m % 60) + ' perc' : m + ' perc'} múlva.` }; }
        if (p.fatigue > T.NEED.fatigueMax) return { error: 'Túl fáradt vagy az edzéshez. Előbb pihenj!' };
        if (p.hunger < T.NEED.hunger || p.thirst < T.NEED.thirst) return { error: 'Éhesen és szomjasan nem megy az edzés. Egyél és igyál előtte!' };
        let b = null;
        try { b = await getBuilding(buildingId); } catch (err) { b = null; }
        if (!b || !SurvivalBuildings.isGym(b.type)) return { error: 'Edzeni egy edzőteremben vagy sportcsarnokban tudsz.' };
        if (!e || e.lat === null || SurvivalBuildings.distanceToBuilding(e, b) > config.LOOT_RANGE_METERS + (skillFx(p).lootRange || 0) + config.LOOT_RANGE_TOLERANCE_METERS) return { error: 'Menj közelebb az edzőteremhez!' };
        return { b };
    };
    // ===== RELIKVIA, TRÓFEAFAL, ERŐSÍTÉS (v0.1.152) =====
    const relicView = (p) => {
        const sh = p.shelter, at = sh ? atShelter(activePlayers[username], sh) : { error: 'Még nincs menedéked.' };
        const homeAt = !at.error ? true : (() => { const h = residentHome(username); return !!(h && !residentAt(username, h).error); })();
        return { relic: p.relic || null, wall: (sh && sh.wall) || [], hasShelter: !!sh, atShelter: !at.error, atHome: homeAt, built: sh ? { trophy_shelf: SurvivalShelter.level(sh, 'trophy_shelf'), vitrine: SurvivalShelter.level(sh, 'vitrine'), curio_shelf: SurvivalShelter.level(sh, 'curio_shelf') } : {},
            reinforce: normReinforce(p.reinforce), fx: SurvivalRelics.fx(p) };
    };
    socket.on('relic_view', () => {
        withPlayer(username, (p) => ({ save: false, payload: { relicView: relicView(p) } })).then(reply('relic_result')).catch(logError('Relikvia nézet:'));
    });
    socket.on('relic_equip', (data) => {
        const key = data && data.key;
        if (key !== null && !(typeof key === 'string' && SurvivalRelics.RELICS[key])) return;
        withPlayer(username, freeOnly((p) => {
            if (key === null) {
                if (!p.relic) return { save: false, error: 'Nincs rajtad relikvia.' };
                const r = addItem(p, p.relic, 1); if (!r.ok) return { save: false, error: 'Nincs hely a hátizsákodban a relikviának.' };
                const name = itemDatabase[p.relic].name; p.relic = null;
                return { message: `Levetted: ${name}.`, payload: { relicView: relicView(p) } };
            }
            if (!removeItem(p, key, 1)) return { save: false, error: 'Nincs nálad ez a relikvia.' };
            if (p.relic) { const r = addItem(p, p.relic, 1); if (!r.ok) return { save: false, error: 'Nincs hely a hátizsákodban az előző relikviának.' }; }
            p.relic = key;
            return { message: `Felvetted: ${itemDatabase[key].name}. ${SurvivalRelics.RELICS[key].plus}, de ${SurvivalRelics.RELICS[key].minus}.`, payload: { relicView: relicView(p) } };
        })).then(reply('relic_result')).catch(logError('Relikvia felvétel:'));
    });
    socket.on('wall_place', (data) => {
        const key = data && data.key;
        if (typeof key !== 'string' || !SurvivalRelics.WALL_ITEMS[key]) return;
        withPlayer(username, freeOnly((p) => {
            if (!p.shelter) return { save: false, error: 'Trófeafalat csak a saját menedékedben rakhatsz ki.' };
            const at = atShelter(activePlayers[username], p.shelter); if (at.error) return { save: false, error: at.error };
            const wall = Array.isArray(p.shelter.wall) ? p.shelter.wall : (p.shelter.wall = []);
            if (wall.includes(key)) return { save: false, error: 'Ebből már van kint egy.' };
            const need = SurvivalRelics.WALL_CAT[SurvivalRelics.WALL_ITEMS[key]]; // v0.1.153: kiállítóhely kell hozzá
            if (need && need.need && SurvivalShelter.level(p.shelter, need.need) < 1) return { save: false, error: `Ehhez előbb építs ${need.needAcc} a menedékedben (Menedék → ${need.needName}).` };
            if (wall.length >= SurvivalRelics.WALL_MAX) return { save: false, error: `A fal megtelt (${SurvivalRelics.WALL_MAX} hely).` };
            // v0.1.198: a menedék raktárából (és a tárolókból) is kirakható, nem csak a hátizsákból
            if (!removeItem(p, key, 1)) {
                if (stashCount(p.shelter, key) < 1) return { save: false, error: 'Nincs ilyen tárgyad sem a hátizsákodban, sem a menedék raktárában.' };
                takeFromStash(p.shelter, key, 1);
            }
            wall.push(key); p.markModified && p.markModified('shelter');
            { const r = shelterIndex.get(username); if (r) r.wall = wall.slice(); } // v0.1.238: a lakótársaknak is
            Admin.logEvent('wall_place', username, { key });
            const cat = SurvivalRelics.WALL_CAT[SurvivalRelics.WALL_ITEMS[key]];
            return { message: `Kitetted (${cat.place.toLowerCase()}): ${itemDatabase[key].name} (${cat.label}, véglegesen).`, payload: { relicView: relicView(p) } };
        })).then(reply('relic_result')).catch(logError('Trófeafal:'));
    });
    socket.on('keepsake_name', (data) => { // v0.1.153: az emléktárgy elnevezése
        const raw = String((data && data.name) || '').replace(/[<>"'`\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24);
        withPlayer(username, aliveOnly((p) => {
            if (!(p.inventory || []).some(s => itemDatabase[s.key] && itemDatabase[s.key].bound) && !(p.shelter && (p.shelter.wall || []).some(k => itemDatabase[k] && itemDatabase[k].bound))) return { save: false, error: 'Nincs emléktárgyad.' };
            p.keepsakeName = raw || null;
            return { message: raw ? `Elnevezted: „${raw}”.` : 'Levetted a nevét.' };
        })).then(reply('keepsake_result')).catch(logError('Emléktárgy neve:'));
    });
    // ===== ERŐSÍTÉS (v0.1.155): a barkácsasztalnál (menedék) vagy városi műhelyben, bármelyik fegyverre, ruhára, táskára =====
    // Forrás: felvett (src 'eq', slot) vagy hátizsák (src 'inv', index). Van esélye; ha nem sikerül, az anyag és a pénz elvész, a szint marad.
    const atWorkbench = async (p, buildingId) => {
        if (p.shelter && SurvivalShelter.level(p.shelter, 'workbench') >= 1 && atShelter(activePlayers[username], p.shelter).ok) return true;
        if (!p.shelter && residentStation(username, 'workbench')) return true;
        if (typeof buildingId === 'string' && SurvivalBuildings.parseBuildingId(buildingId)) {
            try {
                const b = await getBuilding(buildingId), e = activePlayers[username];
                return SurvivalBuildings.stationsAt(b).includes('workshop') && e && e.lat !== null
                    && SurvivalBuildings.distanceToBuilding(e, b) <= config.LOOT_RANGE_METERS + (skillFx(p).lootRange || 0) + config.LOOT_RANGE_TOLERANCE_METERS;
            } catch (err) { return false; }
        }
        return false;
    };
    // v0.1.158: KERESKEDŐ ÁTHELYEZÉSE (csak a tulajdonos): a kiválasztott épület lesz a kereskedő, a 2 km-en belüli régi megszűnik
    socket.on('admin_trader_move', async (data) => {
        try {
            if (socket.data.role !== 'owner') return socket.emit('admin_trader_result', { success: false, message: 'Ehhez tulajdonosi jog kell.' });
            const id = data && data.buildingId;
            if (typeof id !== 'string' || !SurvivalBuildings.parseBuildingId(id)) return;
            const b = await getBuilding(id);
            if (!b || !Number.isFinite(b.lat)) return socket.emit('admin_trader_result', { success: false, message: 'Nincs ilyen épület.' });
            const old = traderSpots.filter(t => t.id !== b.id && SurvivalBuildings.haversine(t.lat, t.lng, b.lat, b.lng) < SurvivalBuildings.TRADER_SPACING_M);
            for (const t of old) { SurvivalBuildings.TRADER_IDS.delete(t.id); traderSpots.splice(traderSpots.indexOf(t), 1); }
            if (old.length) await TraderSpotModel.deleteMany({ _id: { $in: old.map(t => t.id) } });
            if (!SurvivalBuildings.TRADER_IDS.has(b.id)) {
                traderSpots.push({ id: b.id, lat: b.lat, lng: b.lng, admin: true }); SurvivalBuildings.TRADER_IDS.add(b.id);
                await TraderSpotModel.updateOne({ _id: b.id }, { $set: { lat: b.lat, lng: b.lng, at: Date.now(), admin: true } }, { upsert: true });
            }
            io.emit('trader_moved', { add: b.id, remove: old.map(t => t.id) });
            Admin.logEvent('admin', username, { action: 'trader_move', to: b.id, from: old.map(t => t.id) });
            socket.emit('admin_trader_result', { success: true, message: `Kereskedő áthelyezve ide: ${b.name || b.type}${old.length ? ` (a régi megszűnt: ${old.length} db)` : ''}.` });
        } catch (e) { socket.emit('admin_trader_result', { success: false, message: 'Hiba: ' + e.message }); }
    });
    socket.on('reinforce_item', (data) => {
        if (!data || !data.target) return;
        withPlayer(username, freeOnly(async (p) => {
            const R = SurvivalRelics, t = data.target;
            let key = null, set = null;
            if (t.src === 'eq' && R.REINF_SLOTS[t.slot]) { key = p.equipment[t.slot]; set = (nk) => { p.equipment[t.slot] = nk; p.markModified && p.markModified('equipment'); }; }
            else if (t.src === 'inv' && Number.isInteger(t.index) && p.inventory[t.index]) { const sl = p.inventory[t.index]; key = sl.key; set = (nk) => { sl.key = nk; }; }
            const it = key && itemDatabase[key];
            if (!it || !R.groupOf(it) || !['weapon', 'helmet', 'torso', 'armor', 'legs', 'gloves', 'shoes', 'backpack'].includes(it.type)) return { save: false, error: 'Ezt a tárgyat nem lehet fejleszteni.' };
            if (!(await atWorkbench(p, data.buildingId))) return { save: false, error: 'Fejleszteni a menedéked barkácsasztalánál vagy egy városi műhelyben lehet.' };
            const lvl = it.plus || 0;
            if (lvl >= R.REINF_MAX) return { save: false, error: 'Ez már a legmagasabb szint.' };
            if (lvl + 1 >= 4 && lvlOf(p) < LEVEL_GATES.reinfHigh) return { save: false, error: `A +4 és +5 fejlesztéshez ${LEVEL_GATES.reinfHigh}. szint kell.` }; // v0.1.234
            const nk = R.nextKey(itemDatabase, key);
            if (!nk || !itemDatabase[nk]) return { save: false, error: 'Ezt a tárgyat nem lehet fejleszteni.' };
            const cost = R.reinfCostFor(it, lvl + 1);
            const boosts = {}; Object.keys(R.REINF_BOOSTS).forEach(k => { if (data.boosts && data.boosts[k]) boosts[k] = true; });
            const need = { ...cost.items }; Object.keys(boosts).forEach(k => { need[k] = (need[k] || 0) + 1; });
            // v0.1.162: a saját menedékedben a raktár alapanyaga is számít (előbb a táskából vesz)
            const home = !!(p.shelter && Array.isArray(p.shelter.stash) && atShelter(activePlayers[username], p.shelter).ok);
            const haveN = (k) => countItem(p, k) + (home ? stashCount(p.shelter, k) : 0);
            const takeN = (k, n) => { const a = Math.min(countItem(p, k), n); if (a > 0) removeItem(p, k, a); if (n - a > 0 && home) takeFromStash(p.shelter, k, n - a); };
            const miss = Object.entries(need).filter(([k, n]) => haveN(k) < n).map(([k, n]) => `${n - haveN(k)} ${(itemDatabase[k] && itemDatabase[k].name) || k}`);
            if (miss.length) return { save: false, error: 'Hiányzik: ' + miss.join(', ') };
            if (num(p.money, 0) < cost.money) return { save: false, error: `Nincs elég pénzed (${ftx(cost.money)} kell).` };
            const ch = R.reinfChance(it, lvl + 1, skillFx(p), boosts);
            Object.entries(need).forEach(([k, n]) => takeN(k, n));
            if (home && p.markModified) p.markModified('shelter');
            p.money = num(p.money, 0) - cost.money;
            const ok = Math.random() < ch.total;
            if (ok) set(nk);
            Admin.logEvent('reinforce', username, { key: ok ? nk : key, ok, lvl: lvl + 1, chance: Math.round(ch.total * 100), boosts: Object.keys(boosts) });
            return {
                message: ok ? `Sikerült! ${itemDatabase[nk].name}.` : `Nem sikerült (${Math.round(ch.total * 100)}% volt az esély). Az anyag és a pénz elveszett, a tárgy maradt ${it.name}.`,
                payload: { reinf: { ok, key: ok ? nk : key, target: t } }
            };
        })).then(reply('reinf_result')).catch(logError('Erősítés:'));
    });
    // a régi (helyből) hívás: a felvett tárgyra, ugyanazokkal a szabályokkal
    socket.on('reinforce', (data) => {
        const slot = data && data.slot; if (!SurvivalRelics.REINF_SLOTS[slot]) return;
        socket.emit('relic_result', { success: false, message: 'A fejlesztés átköltözött: a menedéked barkácsasztalánál vagy egy városi műhelyben tudsz fejleszteni (Barkács → Műhely → FEJLESZTÉS).' });
    });
    // ===== GYŰJTŐ (v0.1.152): heti 3 kérés a kereskedőknél =====
    const collectorCheck = async (buildingId) => {
        let b = null; try { b = await getBuilding(buildingId); } catch (e) { b = null; }
        if (!b || !SurvivalBuildings.traderAt(b)) return { error: 'A Gyűjtő a kereskedőknél található.' };
        return { b };
    };
    const collectorState = (p) => {
        const w = SurvivalRelics.collectorWeek(Date.now());
        if (!p.collector || p.collector.week !== w.week) p.collector = { week: w.week, done: [false, false, false], bonus: false };
        const list = w.list.map((r, i) => ({ ...r, money: Math.max(r.money, Math.round(2 * MarketValue(itemDatabase, { key: r.key }) * r.count)), have: countItem(p, r.key), done: !!p.collector.done[i] }));
        return { week: w.week, list, bonus: p.collector.bonus, bonusKey: SurvivalRelics.COLLECT_BONUS };
    };
    socket.on('collector_open', (data) => {
        if (!data || !SurvivalBuildings.parseBuildingId(data.buildingId)) return;
        withPlayer(username, aliveOnly(async (p) => {
            const c = await collectorCheck(data.buildingId); if (c.error) return { save: false, error: c.error };
            const far = aidNear(p, c.b); if (far) return { save: false, error: far.replace('városházához', 'kereskedőhöz') };
            const st0 = collectorState(p);
            if (p.collector.done.every(Boolean) && !p.collector.bonus && addItem(p, SurvivalRelics.COLLECT_BONUS, 1).ok) { // a korábban el nem fért heti bónuszláda
                p.collector.bonus = true;
                return { message: `Átvetted a heti bónuszt: ${itemDatabase[SurvivalRelics.COLLECT_BONUS].name}.`, payload: { collector: { ...collectorState(p), buildingId: c.b.id } } };
            }
            return { save: !!(p.collector && st0), payload: { collector: { ...st0, buildingId: c.b.id } } };
        })).then(reply('collector_result')).catch(logError('Gyűjtő:'));
    });
    socket.on('collector_give', (data) => {
        const idx = data && Math.floor(Number(data.idx));
        if (!data || !SurvivalBuildings.parseBuildingId(data.buildingId) || !(idx >= 0 && idx < 3)) return;
        withPlayer(username, freeOnly(async (p) => {
            const c = await collectorCheck(data.buildingId); if (c.error) return { save: false, error: c.error };
            const far = aidNear(p, c.b); if (far) return { save: false, error: far.replace('városházához', 'kereskedőhöz') };
            const st = collectorState(p), r = st.list[idx];
            if (r.done) return { save: false, error: 'Ezt a kérést már teljesítetted ezen a héten.' };
            if (!removeItem(p, r.key, r.count)) return { save: false, error: `Ehhez ${r.count} db ${itemDatabase[r.key].name} kell.` };
            p.collector.done[idx] = true; p.markModified && p.markModified('collector');
            p.money = num(p.money, 0) + r.money; grantXp(p, r.xp);
            let extra = '';
            if (p.collector.done.every(Boolean) && !p.collector.bonus) {
                const g = addItem(p, SurvivalRelics.COLLECT_BONUS, 1);
                if (g.ok) { p.collector.bonus = true; extra = ` Mindhárom kérést teljesítetted: jutalmul egy ${itemDatabase[SurvivalRelics.COLLECT_BONUS].name} is jár!`; }
                else extra = ' A heti bónuszláda nem fért el: szabadíts fel helyet, és nézz vissza.';
            }
            Admin.logEvent('collector', username, { key: r.key, count: r.count });
            return { message: `A Gyűjtő elvitte: ${r.count} db ${itemDatabase[r.key].name}. Kaptál ${ftx(r.money)}-ot és ${r.xp} XP-t.${extra}`, payload: { collector: { ...collectorState(p), buildingId: c.b.id } } };
        })).then(reply('collector_result')).catch(logError('Gyűjtő adás:'));
    });
    // ===== KARÁCSONYI SEGÉLYGYŰJTÉS (v0.1.151): a városházán felajánlott fölösleg eltűnik; közös cél, jutalom a ládát adók között =====
    const driveView = async (b, p) => {
        const me = await DriveModel.findById(username).lean();
        const items = Object.keys(SurvivalDrive.ACCEPT).map(k => ({ key: k, have: countItem(p, k), per: SurvivalDrive.ACCEPT[k] })).filter(x => x.have >= x.per);
        return { buildingId: b.id, on: SurvivalDrive.active(Date.now()), total: driveState.total, goal: SurvivalDrive.GOAL, minPts: SurvivalDrive.MIN_PTS,
            mine: (me && me.pts) || 0, claimed: !!(me && me.claimed), top: await driveTop(), items, until: SurvivalDrive.UNTIL };
    };
    socket.on('drive_open', (data) => {
        if (!data || !SurvivalBuildings.parseBuildingId(data.buildingId)) return;
        withPlayer(username, aliveOnly(async (p) => {
            const c = await aidCheck(data.buildingId); if (c.error) return { save: false, error: c.error };
            const far = aidNear(p, c.b); if (far) return { save: false, error: far };
            return { save: false, payload: { drive: await driveView(c.b, p) } };
        })).then(reply('drive_result')).catch(logError('Segélygyűjtés megnyitása:'));
    });
    socket.on('drive_give', (data) => {
        if (!data || !SurvivalBuildings.parseBuildingId(data.buildingId) || !SurvivalDrive.ACCEPT[data.key]) return;
        withPlayer(username, freeOnly(async (p) => {
            if (!SurvivalDrive.active(Date.now())) return { save: false, error: 'A segélygyűjtés most nem zajlik.' };
            const c = await aidCheck(data.buildingId); if (c.error) return { save: false, error: c.error };
            const far = aidNear(p, c.b); if (far) return { save: false, error: far };
            const per = SurvivalDrive.ACCEPT[data.key], have = countItem(p, data.key);
            let count = data.all ? have : Math.floor(Number(data.count) || per);
            count = Math.min(have, Math.floor(count / per) * per);
            if (count < per) return { save: false, error: `Ebből legalább ${per} darab kell egy ponthoz.` };
            const pts = SurvivalDrive.points(data.key, count);
            if (!removeItem(p, data.key, count)) return { save: false, error: 'Nincs nálad ennyi.' };
            await DriveModel.updateOne({ _id: username }, { $inc: { pts, items: count }, $set: { t: Date.now() } }, { upsert: true });
            driveState.total += pts; driveState.topAt = 0;
            Admin.logEvent('drive_give', username, { key: data.key, count, pts });
            const name = (itemDatabase[data.key] && itemDatabase[data.key].name) || data.key;
            return { message: `Köszönjük! Felajánlottál: ${count} db ${name} (+${pts} pont).`, payload: { drive: await driveView(c.b, p) } };
        })).then(reply('drive_result')).catch(logError('Segélygyűjtés adomány:'));
    });
    socket.on('drive_claim', (data) => {
        if (!data || !SurvivalBuildings.parseBuildingId(data.buildingId)) return;
        withPlayer(username, freeOnly(async (p) => {
            const c = await aidCheck(data.buildingId); if (c.error) return { save: false, error: c.error };
            const far = aidNear(p, c.b); if (far) return { save: false, error: far };
            if (driveState.total < SurvivalDrive.GOAL) return { save: false, error: 'A közös cél még nem gyűlt össze.' };
            const me = await DriveModel.findById(username).lean();
            if (!me || me.pts < SurvivalDrive.MIN_PTS) return { save: false, error: `A jutalomhoz legalább ${SurvivalDrive.MIN_PTS} pontnyi adomány kell.` };
            if (me.claimed) return { save: false, error: 'A jutalmadat már átvetted.' };
            const r = addItem(p, SurvivalDrive.REWARD, 1);
            if (!r.ok) return { save: false, error: 'Nem fér el a láda a hátizsákodban. Szabadíts fel helyet!' };
            const u = await DriveModel.updateOne({ _id: username, claimed: { $ne: true } }, { $set: { claimed: true } });
            if (!u.modifiedCount && u.modifiedCount !== undefined) return { save: false, error: 'A jutalmadat már átvetted.' };
            Admin.logEvent('drive_claim', username, {});
            return { message: 'Átvetted a segélygyűjtés jutalmát: egy Téli Ládát. Köszönjük, hogy segítettél!', payload: { drive: await driveView(c.b, p) } };
        })).then(reply('drive_result')).catch(logError('Segélygyűjtés jutalom:'));
    });
    // ===== SAJÁT HÁZ (v0.1.146): ahol a térképen nincs épület, a játékos lerakhatja a házát, és menedéknek foglalhatja =====
    socket.on('own_house_place', () => {
        withPlayer(username, freeOnly(async (p) => {
            if (num(p.level, 1) < SurvivalShelterQuest.MIN_LEVEL) return { save: false, error: `Saját házat a ${SurvivalShelterQuest.MIN_LEVEL}. szinttől rakhatsz le (mint a menedéket).` };
            if (p.ownHouse && customHouses.has(p.ownHouse)) return { save: false, error: 'Már leraktad a saját házadat. Fiókonként egy lehet.' };
            const e = activePlayers[username];
            if (!e || e.lat === null || !e.positionAt || Date.now() - e.positionAt > config.POSITION_MAX_AGE_SECONDS * 1000) return { save: false, error: 'Várd meg a friss GPS pozíciót!' };
            if (!(num(e.acc, 999) <= OWN_HOUSE_MAX_ACC)) return { save: false, error: `Túl pontatlan most a GPS (${Math.round(num(e.acc, 999))} m). Állj meg a házad előtt vagy ablak mellett 1-2 percre, és próbáld újra.` };
            const at = medianFix(e) || e, here = { lat: at.lat, lng: at.lng };
            let near = [];
            try { const { cells, failed } = await getCells(SurvivalBuildings.cellsAround(here.lat, here.lng, 1)); if (failed && failed.length) throw new Error('cells'); cells.forEach(list => { near = near.concat(list); }); }
            catch (err) { return { save: false, error: 'Most nem sikerült betölteni a környéket. Próbáld újra egy kicsit később!' }; }
            customHouses.forEach(b => near.push(b));
            const close = near.find(b => SurvivalBuildings.distanceToBuilding(here, b) <= OWN_HOUSE_FREE_M);
            if (close) return { save: false, error: `Itt van épület a térképen (${close.name || close.type}, ${Math.round(SurvivalBuildings.distanceToBuilding(here, close))} m). Saját házat csak ott rakhatsz le, ahol ${OWN_HOUSE_FREE_M} méteren belül nincs semmi. Ha ez a te házad, foglald el azt.` };
            const id = ownHouseId(), dLat = 6 / 111320, dLng = 6 / (111320 * Math.cos(here.lat * Math.PI / 180));
            const b = { id, type: OWN_HOUSE_TYPE, name: 'Saját ház', lat: here.lat, lng: here.lng, bounds: { minlat: here.lat - dLat, maxlat: here.lat + dLat, minlon: here.lng - dLng, maxlon: here.lng + dLng }, owner: username };
            await BuildingModel.updateOne({ _id: id }, { $set: { type: b.type, name: b.name, lat: b.lat, lng: b.lng, bounds: b.bounds, owner: username, fetchedAt: Date.now() }, $setOnInsert: { lockedUntil: 0 } }, { upsert: true });
            customHouses.set(id, b); rememberBuilding(b);
            p.ownHouse = id;
            Admin.logEvent('own_house', username, { lat: Math.round(b.lat * 1e5) / 1e5, lng: Math.round(b.lng * 1e5) / 1e5 });
            return { message: 'Leraktad a saját házadat. Most már menedéknek foglalhatod: nyomd hosszan a házat, és válaszd az elfoglalást.', payload: { house: { id, type: b.type, name: b.name, lat: b.lat, lng: b.lng, bounds: b.bounds } } };
        })).then(reply('own_house_result')).catch(logError('Hiba a saját ház lerakásakor:'));
    });
    socket.on('own_house_remove', () => {
        withPlayer(username, freeOnly(async (p) => {
            const id = p.ownHouse;
            if (!id || !customHouses.has(id)) { p.ownHouse = null; return { message: 'Nincs lerakott saját házad.', payload: { removed: id || null } }; }
            for (const [, row] of shelterIndex) if (row.buildingId === id) return { save: false, error: 'A saját házad menedék. Előbb költözz át egy másik épületbe, utána törölheted.' };
            await BuildingModel.deleteOne({ _id: id });
            customHouses.delete(id); buildingCache.delete(id);
            p.ownHouse = null;
            return { message: 'Törölted a saját házadat. Máshol újra lerakhatod.', payload: { removed: id } };
        })).then(reply('own_house_result')).catch(logError('Hiba a saját ház törlésekor:'));
    });
    // ===== HIÁNYZÓ ÉPÜLET JELZÉSE (v0.1.146): a stáb berajzolja az OSM-be, és az adminból frissíti a környéket =====
    let missingAt = 0;
    socket.on('missing_building', (data) => {
        if (!data || Date.now() - missingAt < 20000) return;
        missingAt = Date.now();
        const e = activePlayers[username];
        if (!e || e.lat === null) { socket.emit('missing_result', { success: false, message: 'Várd meg a GPS pozíciót!' }); return; }
        const kind = ['house', 'shop', 'other'].includes(data.kind) ? data.kind : 'other';
        Admin.reportMissing(username, { lat: e.lat, lng: e.lng, acc: num(e.acc, 999), kind, note: String(data.note || '').slice(0, 300) })
            .then(r => socket.emit('missing_result', r))
            .catch(err => { console.error('Hiányzó épület jelzése:', err.message); socket.emit('missing_result', { success: false, message: 'Most nem sikerült elküldeni, próbáld újra később.' }); });
    });
    // ===== VÁROSHÁZI SEGÉLY / SZINTJUTALOM (v0.1.147): minden 5. szinten egy csomag, a városházán kell átvenni =====
    const aidCheck = async (buildingId) => {
        let b = null;
        try { b = await getBuilding(buildingId); } catch (err) { b = null; }
        if (!b || !SurvivalLevelAid.isTownhall(b.type)) return { error: 'A segélyt a városházán (polgármesteri hivatalban) veheted át.' };
        return { b };
    };
    const aidNear = (p, b) => {
        const e = activePlayers[username];
        if (!e || e.lat === null || e.lat === undefined) return 'Várd meg a friss GPS pozíciót!';
        const d = SurvivalBuildings.distanceToBuilding(e, b);
        return d > config.LOOT_RANGE_METERS + (skillFx(p).lootRange || 0) + config.LOOT_RANGE_TOLERANCE_METERS ? `Menj közelebb a városházához! (${Math.round(d)} m)` : null;
    };
    const aidView = (p, b) => {
        const list = SurvivalLevelAid.pending(p.level, p.aidClaimed), has = !!homeShelterOf(p, username);
        const pack = list.length ? SurvivalLevelAid.packFor(list[0], has) : null;
        const nextL = (Math.floor(num(p.level, 1) / SurvivalLevelAid.STEP) + 1) * SurvivalLevelAid.STEP;
        return { buildingId: b.id, name: b.name || 'Városháza', pending: list, pack, next: list.length ? null : nextL, level: Math.floor(num(p.level, 1)) };
    };
    socket.on('aid_open', (data) => {
        if (!data || !SurvivalBuildings.parseBuildingId(data.buildingId)) return;
        withPlayer(username, aliveOnly(async (p) => {
            const c = await aidCheck(data.buildingId);
            if (c.error) return { save: false, error: c.error };
            const far = aidNear(p, c.b); if (far) return { save: false, error: far };
            return { save: false, payload: { view: aidView(p, c.b) } };
        })).then(reply('aid_result')).catch(logError('Hiba a segély megnyitásánál:'));
    });
    socket.on('aid_claim', (data) => {
        if (!data || !SurvivalBuildings.parseBuildingId(data.buildingId)) return;
        withPlayer(username, freeOnly(async (p) => {
            const c = await aidCheck(data.buildingId);
            if (c.error) return { save: false, error: c.error };
            const far = aidNear(p, c.b); if (far) return { save: false, error: far };
            const list = SurvivalLevelAid.pending(p.level, p.aidClaimed);
            if (!list.length) return { save: false, error: 'Most nincs átvehető segélyed.', payload: { view: aidView(p, c.b) } };
            const pack = SurvivalLevelAid.packFor(list[0], !!homeShelterOf(p, username));
            for (const [k, n] of pack.items) {
                if (!itemDatabase[k]) continue;
                const r = addItem(p, k, n);
                if (!r.ok) return { save: false, error: r.reason === 'weight' ? 'Túl nehéz lenne a csomag. Tegyél le valamit, és gyere vissza!' : 'Nem fér el a csomag a hátizsákodban. Szabadíts fel helyet, és gyere vissza!' };
            }
            p.money = Math.floor(num(p.money, 0)) + (pack.money || 0);
            p.aidClaimed = pack.level;
            Admin.logEvent('level_aid', username, { level: pack.level });
            const got = pack.items.filter(([k]) => itemDatabase[k]).map(([k, n]) => `${n > 1 ? n + ' ' : ''}${itemDatabase[k].name}`).join(', ');
            return { message: `Átvetted: ${pack.title} (${got}${pack.money ? ', ' + ftx(pack.money) : ''}).`, payload: { claimed: pack.level, view: aidView(p, c.b) } };
        })).then(reply('aid_result')).catch(logError('Hiba a segély átvételénél:'));
    });
    socket.on('train_start', (data) => {
        if (!data || !SurvivalBuildings.parseBuildingId(data.buildingId)) return;
        withPlayer(username, freeOnly(async (p) => {
            const c = await trainCheck(p, data.buildingId);
            if (c.error) return { save: false, error: c.error };
            const sec = SurvivalStats.TRAIN.SECONDS;
            activeTraining = { buildingId: data.buildingId, readyAt: Date.now() + sec * 1000 };
            return { save: false, message: `Edzés indul: ${c.b.name}. Maradj itt ${sec} másodpercig!`, payload: { started: true, seconds: sec, buildingId: data.buildingId, name: c.b.name } };
        })).then(reply('train_result')).catch(logError('Hiba az edzésnél:'));
    });
    socket.on('train_finish', () => {
        const t = activeTraining;
        if (!t) return;
        withPlayer(username, freeOnly(async (p) => {
            if (Date.now() + config.SEARCH_GRACE_MS < t.readyAt) return { save: false, error: 'Még nem végeztél az edzéssel!' };
            activeTraining = null;
            const c = await trainCheck(p, t.buildingId);
            if (c.error) return { save: false, error: c.error, payload: { done: true } };
            const T = SurvivalStats.TRAIN;
            const tr = normalizeStrength(p.strength);
            const gain = SurvivalStats.trainGain(tr.kg);
            tr.kg = Math.min(T.MAX, Math.round((tr.kg + gain) * 100) / 100);
            tr.next = Date.now() + (num(p.gymPass, 0) > Date.now() ? (servicesHooks ? servicesHooks.S.GYM_COOLDOWN_H : 2) : T.COOLDOWN_H) * 3600 * 1000; // bérlettel rövidebb (v0.1.60)
            p.strength = tr;
            addFatigue(p, T.COST.fatigue);
            p.hunger = clamp(p.hunger - T.COST.hunger, 0, 100);
            p.thirst = clamp(p.thirst - T.COST.thirst, 0, 100);
            grantXp(p, 15);
            const gymH = num(p.gymPass, 0) > Date.now() ? 2 : 1; // v0.2: bemelegedve
            p.gymBuff = { until: Date.now() + gymH * 3600000, dmg: 0.05, fatigue: 0.05 };
            const f = (v) => String(v).replace('.', ',');
            return { message: `💪 Jó edzés volt! +${f(gain)} kg teherbírás (Erőnlét: +${f(tr.kg)} kg). Legközelebb ${Math.round((tr.next - Date.now()) / 3600000)} óra múlva edzhetsz. ${gymH} óráig bemelegedve: +5% sebzés, lassabban fáradsz.`, payload: { done: true, gain, kg: tr.kg } };
        })).then(reply('train_result')).catch(logError('Hiba az edzésnél:'));
    });

    // ----- Hétvégi ajándékvadászat -----
    const giftsOn = () => SurvivalGifts.active(Date.now(), winterTest());
    socket.on('gifts_near', async () => {
        if (!giftsOn()) return socket.emit('gifts_data', { active: false, gifts: [] });
        const e = freshPos();
        if (!e) return;
        const now = Date.now();
        giftsCleanup(now);
        const here = { lat: e.lat, lng: e.lng };
        const near = () => [...gifts.values()].filter(g => distanceMeters(here, g) <= SurvivalGifts.NEAR_METERS);
        let mine = near().filter(g => !g.openedBy.includes(username));
        if (mine.length < SurvivalGifts.PER_PLAYER && gifts.size < 5000) {
            try {
                const pts = (await streetPointsAround(e.lat, e.lng)).filter(pt => { const d = distanceMeters(here, { lat: pt[0], lng: pt[1] }); return d >= SurvivalGifts.MIN_SPAWN_METERS && d <= SurvivalGifts.NEAR_METERS - 30; });
                for (let i = mine.length; i < SurvivalGifts.PER_PLAYER && pts.length; i++) {
                    const pt = pts[Math.floor(Math.random() * pts.length)];
                    const g = { id: 'g' + (++giftSeq) + '_' + Math.floor(Math.random() * 1e6).toString(36), lat: pt[0], lng: pt[1], kind: Math.random() < SurvivalGifts.GOLD_CHANCE ? 'gold' : 'small', expiresAt: now + SurvivalGifts.LIFETIME_MIN * 60000, openedBy: [], taken: false };
                    gifts.set(g.id, g);
                }
            } catch (err) { logError('Hiba az ajándékok elhelyezésekor:')(err); }
        }
        socket.emit('gifts_data', { active: true, gifts: near().map(g => ({ id: g.id, lat: g.lat, lng: g.lng, kind: g.kind, opened: g.openedBy.includes(username), expiresAt: g.expiresAt })) });
    });
    socket.on('gift_open', async (data) => {
        const id = data && typeof data.id === 'string' ? data.id : '';
        const fail = (message, extra) => io.to(socket.id).emit('gift_result', { success: false, message, ...(extra || {}) });
        if (!giftsOn()) return fail('Az ajándékvadászat most nem zajlik (hétvégén 9 és 19 óra között).');
        const g = gifts.get(id);
        if (!g || g.expiresAt <= Date.now()) return fail('Ez a csomag már eltűnt.', { id, gone: true });
        if (g.taken) return fail('Valaki megelőzött: az arany ládát már elvitték!', { id, gone: true });
        if (g.openedBy.includes(username)) return fail('Ezt a csomagot már kinyitottad.', { id });
        const e = freshPos();
        if (!e) return fail('Várd meg a friss GPS pozíciót!');
        const dist = distanceMeters(e, g);
        if (dist > SurvivalGifts.GIFT_RANGE + 15) return fail(`Sétálj oda a csomaghoz! (${Math.round(dist)} m – menj ${SurvivalGifts.GIFT_RANGE} m-en belülre)`);
        const contents = SurvivalGifts.rollContents(g.kind, Math.random);
        const r = await withPlayer(username, aliveOnly((p) => {
            const today = SurvivalGifts.dayKey(Date.now());
            const st = p.gifts && p.gifts.day === today ? p.gifts : { day: today, opened: 0 };
            if (st.opened >= SurvivalGifts.DAILY_MAX) return { save: false, error: `Ma már ${SurvivalGifts.DAILY_MAX} csomagot kinyitottál. Holnap folytathatod!` };
            if (g.taken || g.openedBy.includes(username)) return { save: false, error: 'Valaki megelőzött!' };
            const got = [];
            contents.forEach(c => {
                if (c.money) { p.money += c.money; got.push(`${ftx(c.money)}`); }
                if (c.xp) { grantXp(p, c.xp); got.push(`${c.xp} XP`); }
                (c.items || []).forEach(it => {
                    if (!giveItem(p, it.key, it.count, 'Csomag', username)) {
                        if (p.shelter && p.shelter.stash.length < SurvivalShelter.stashSlots(p.shelter)) pushItem({ inventory: p.shelter.stash }, it.key, it.count);
                        else { p.money += 25; got.push('(+2 500 Ft, mert nem fért el)'); return; }
                    }
                    got.push(`${it.count > 1 ? it.count + ' ' : ''}${itemDatabase[it.key].name}`);
                });
            });
            p.gifts = { day: today, opened: st.opened + 1 };
            questEvent(p, username, 'gift', null, qFlags());
            g.openedBy.push(username);
            if (g.kind === 'gold') g.taken = true;
            return { message: `${g.kind === 'gold' ? '🏆 ARANY LÁDA' : '🎁 Ajándékcsomag'}: ${got.join(', ')}!`, payload: { id, kind: g.kind, contents } };
        }));
        if (r && !r.result.error) Admin.logEvent('gift_open', username, { kind: g.kind });
        reply('gift_result')(r);
    });

    // Szerencsekerék: a nyereményt itt sorsoljuk; a kliens ide pörög
    socket.on('wheel_spin', async () => {
        const fail = (message) => io.to(socket.id).emit('wheel_result', { success: false, message });
        if (!winterOn()) return fail('A szerencsekerék december 6-tól pörög.');
        const prizeKey = SurvivalWheel.roll(Math.random);
        const prize = SurvivalWheel.BY_KEY[prizeKey];
        const r = await withPlayer(username, aliveOnly((p) => {
            const st = SurvivalWinter.spinStatus(p.winter, Date.now(), SurvivalWheel.DAILY_MAX);
            if (st.available <= 0) return { save: false, error: st.capReached ? `Ma már ${SurvivalWheel.DAILY_MAX}-szer pörgettél. A megmaradt ${st.bank} pörgetésed nem vész el, holnap folytathatod!` : 'Nincs pörgetésed. Akassz fel egy díszt egy karácsonyfára, és jár egy pörgetés!' };
            const w = { ...(p.winter || {}) };
            if (w.day !== st.today) { w.day = st.today; w.used = 0; }
            w.used = (w.used || 0) + 1;
            if (st.free) w.freeDay = st.today; else w.bank = Math.max(0, (w.bank || 0) - 1);
            p.winter = w;
            let note = '';
            let won = null; // v0.1.129: Fagyos szett darab (véletlen a listából)
            if (prize.kind === 'frost') won = prize.pool[Math.floor(Math.random() * prize.pool.length)];
            if (prize.kind === 'item' || won) {
                const pk = won || prize.item, pc = won ? 1 : prize.count;
                if (won) note = `: ${itemDatabase[won].name}`;
                const where = giveItem(p, pk, pc, 'Szerencsekerék');
                if (where === 'rescue') note += ' (nem fért el nálad, a vésztárolóba került)';
                else if (!where) {
                    if (p.shelter && p.shelter.stash.length < SurvivalShelter.stashSlots(p.shelter)) { pushItem({ inventory: p.shelter.stash }, pk, pc); note += ' (nem fért el nálad, a menedéked raktárába került)'; }
                    else if (won) { p.money += 500; note += ' (nem fért el sehol, helyette +50 000 Ft)'; }
                    else { p.money += 50; note = ' (nem fért el, helyette +5 000 Ft)'; }
                }
            } else if (prize.kind === 'xp') { grantXp(p, prize.amount); }
            else if (prize.kind === 'money') { p.money += prize.amount; }
            questEvent(p, username, 'spin', null, qFlags());
            return { message: `Szerencsekerék: ${prize.label}${note}!`, payload: { prize: prizeKey, note } };
        }));
        if (!r || r.result.error) return reply('wheel_result')(r);
        let dup = false;
        try {
            if (prize.kind === 'cosmetic' && premiumHooks) {
                const g = await premiumHooks.grantCosmetic(username, prize.cosmetic);
                if (g && g.dup) { dup = true; const d2 = await withPlayer(username, (p) => { p.money += SurvivalWheel.DUP_MONEY; return {}; }); if (d2 && d2.p) r.p = d2.p; }
            } else if (prize.kind === 'paint' && premiumHooks) await premiumHooks.grantKey(username, prize.paint, 'Szerencsekerék');
            else if (prize.kind === 'credits' && premiumHooks) {
                await premiumHooks.grantCredits(username, prize.amount, 'Ajándék (szerencsekerék jackpot)');
                io.emit('server_notice', { text: `💎 ${username} megütötte a JACKPOTOT a szerencsekeréken: ${prize.amount} kristály!`, big: true });
            }
        } catch (err) { logError('Hiba a kerék nyereményénél:')(err); }
        Admin.logEvent('wheel_spin', username, { prize: prizeKey, credits: prize.kind === 'credits' ? prize.amount : 0, dup });
        if (dup) { r.result.payload.dup = SurvivalWheel.DUP_MONEY; r.result.message += ` Ez már megvolt, ezért helyette +${String(SurvivalWheel.DUP_MONEY * 100).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} Ft-ot kaptál.`; } // v0.1.231: a naplóban is látszódjon
        reply('wheel_result')(r);
    });

    // ===================== MENEDÉK (v0.1.12) =====================
    // Elfoglalás: egy valódi épület a közelben. Költözni hetente egyszer lehet; a raktár és az építmények költöznek.
    socket.on('shelter_claim', (data) => {
        if (!data || !SurvivalBuildings.parseBuildingId(data.buildingId)) return;
        const buildingId = data.buildingId;
        // költözés ára (v0.1.23): az első ingyenes, utána pénz vagy kristály (admin oldalon állítható)
        const tryClaim = (crystalsPaid) => withPlayer(username, freeOnly(async (p) => {
            const now = Date.now();
            if (homeOwnerOf(username)) return { save: false, error: 'Lakótárs vagy egy közös menedékben. Saját menedékhez előbb költözz ki (Menedék → LAKÓK).' }; // v0.1.142
            if (p.shelter && p.shelter.buildingId === buildingId) return { save: false, error: 'Ez már a menedéked.' };
            if (p.shelter) {
                const nextMove = p.shelter.claimedAt + SurvivalShelter.MOVE_COOLDOWN_DAYS * 86400000;
                if (now < nextMove) {
                    const days = Math.ceil((nextMove - now) / 86400000);
                    return { save: false, error: `Csak hetente egyszer költözhetsz. Legközelebb ${days} nap múlva.` };
                }
                if (p.shelter.build && p.shelter.build.until > now) return { save: false, error: 'Építkezés közben nem költözhetsz.' };
            }
            for (const [owner, row] of shelterIndex) {
                if (owner !== username && row.buildingId === buildingId) return { save: false, error: 'Ezt az épületet már más választotta menedéknek.' };
            }
            const entry = activePlayers[username];
            if (!entry || entry.lat === null || !entry.positionAt || now - entry.positionAt > config.POSITION_MAX_AGE_SECONDS * 1000) {
                return { save: false, error: 'Várd meg a friss GPS pozíciót!' };
            }
            let building;
            try { building = await getBuilding(buildingId); }
            catch (err) { return { save: false, error: err.code === 'NOT_FOUND' ? 'Ez az épület nem található.' : 'Nem sikerült azonosítani az épületet. Próbáld újra később!' }; }
            // partnerhely (v0.1.51): a partner épülete és a biztonságos zónája nem lehet menedék (ott nincs PvP és rajtaütés)
            if (partnerHooks && (building.type === 'Partnerhely' || partnerHooks.isHidden(building) || partnerHooks.zoneAt(building))) {
                return { save: false, error: 'Egy partnerhely biztonságos zónájában nem lehet menedéked.' };
            }
            if (SurvivalBuildings.isAtm(building.type)) return { save: false, error: 'Egy pénzautomata nem lehet menedék.' }; // v0.1.161
            const distance = homeDistance(entry, building); // v0.1.120: ugráló GPS-nél az utolsó percek mediánja is számít
            if (distance > SurvivalShelter.RANGE_METERS) return { save: false, error: `Menj közelebb az épülethez! (${Math.round(distance)} m). Ha épületen belül vagy, és a GPS ugrál, állj meg 1-2 percre (ablak mellett a legjobb), és próbáld újra.` };
            // Az elfoglaláshoz kell egy Menedékalapító Csomag (elfogy)
            if (countItem(p, SurvivalShelter.CLAIM_ITEM) < 1) return { save: false, error: `Ehhez kell egy ${itemDatabase[SurvivalShelter.CLAIM_ITEM].name} a hátizsákodban.` };
            let paidNote = '';
            if (p.shelter) {
                const P = Admin.gamePrices().shelter_move, free = P.free && !p.shelter.movedFree;
                if (free) paidNote = ' (első költözés: ingyenes)';
                else if (data.pay === 'crystal') {
                    if (!crystalsPaid) return { save: false, needCrystals: P.crystals };
                    paidNote = ` (${P.crystals} 💎)`;
                } else if (P.money > 0) {
                    if (p.money < P.money) return { save: false, error: `A költözés ${ftx(P.money)}, neked ${ftx(p.money)} van.` };
                    p.money -= P.money; paidNote = ` (${ftx(P.money)})`;
                }
            }
            removeItem(p, SurvivalShelter.CLAIM_ITEM, 1);
            const moving = !!p.shelter;
            const old = p.shelter || { levels: {}, stash: [], build: null };
            p.shelter = normalizeShelter({ ...old, buildingId, name: building.name,
                lat: building.lat, lng: building.lng, bounds: building.bounds, claimedAt: now, movedFree: !!old.movedFree || moving });
            updateShelterIndex(username, p.shelter);
            return { message: moving ? `Átköltöztél: ${building.name}${paidNote}. A raktárad és az építményeid veled jöttek.` : `Mostantól ez a menedéked: ${building.name}.`, payload: { shelter: true } };
        }));
        (async () => {
            let r = await tryClaim(false);
            if (r && r.result && r.result.needCrystals) {
                const price = r.result.needCrystals;
                if (!crystalsOn() || !price) return reply('shelter_result')({ p: r.p, result: { error: 'Kristállyal most nem lehet fizetni.' } });
                const paid = await premiumHooks.spendCredits(username, price, 'Menedék költöztetése');
                if (!paid || paid.error) return reply('shelter_result')({ p: r.p, result: { error: (paid && paid.error) || 'Nem sikerült a fizetés.' } });
                r = await tryClaim(true);
                // ha közben mégsem sikerült (vagy ingyenes lett), visszaadjuk a kristályt
                if (!r || r.result.error || !/💎/.test(r.result.message || '')) await premiumHooks.grantCredits(username, price, 'Visszatérítés: sikertelen költözés');
            }
            reply('shelter_result')(r);
        })().catch(logError('Hiba a menedék elfoglalásakor:'));
    });

    // Betevés a raktárba: a leltár egy helyéről (stackelhetőnél count darab, alapból mind)
    // v0.1.159: FELPAKOLÁS – minden, ami a raktárban már megvan, a hátizsákból a többi mellé kerül (egy koppintással)
    // v0.1.163: minden tárolót néz – oda teszi, ahol már van ilyen; ha sehol, a hozzá illő megépített tárolóba (étel → hűtő, ruha → szekrény…)
    socket.on('shelter_stack_all', () => {
        if (residentHome(username)) return io.to(socket.id).emit('shelter_result', { success: false, message: 'A közös raktárba egyenként tudsz betenni.' });
        withPlayer(username, freeOnly((p) => {
            const at = atShelter(activePlayers[username], p.shelter);
            if (at.error) return { save: false, error: at.error };
            const sh = p.shelter, bins = ['stash'].concat(SurvivalShelter.BIN_KEYS.filter(k => SurvivalShelter.level(sh, k) >= 1));
            const holds = (bin, key) => SurvivalShelter.binList(sh, bin).some(s => s && s.key === key);
            let moved = 0, kinds = new Set(), full = false; const where = {};
            for (let i = p.inventory.length - 1; i >= 0; i--) {
                const slot = p.inventory[i];
                if (!slot || (itemDatabase[slot.key] || {}).bound || bindCheck(username, i) || slotLocked(p, slot)) continue; // v0.1.237: a rögzített marad
                const it = itemDatabase[slot.key];
                // sorrend: ahol már van ilyen, aztán a hozzá illő tároló (ha van már ilyen a raktárban is, az elsőbbséget kap)
                const order = bins.filter(b => holds(b, slot.key)).concat(bins.filter(b => b !== 'stash' && SurvivalShelter.BINS[b].fits(it, slot.key) && !holds(b, slot.key)));
                if (!order.length) continue;
                const n = slot.count || 1;
                const done = order.find(b => binPut(sh, b, slot, n));
                if (!done) { full = true; continue; }
                moved += n; kinds.add(slot.key); where[done] = (where[done] || 0) + n; p.inventory.splice(i, 1);
            }
            if (!moved) return { save: false, error: full ? 'Megteltek a tárolók!' : 'Nincs nálad olyan tárgy, ami a tárolókba illik vagy már ott van.' };
            if (p.markModified) p.markModified('shelter');
            questEvent(p, username, 'stash', { count: moved }, qFlags());
            Admin.logEvent('shelter_put', username, { stackAll: true, kinds: kinds.size, count: moved });
            const parts = Object.entries(where).map(([b, n]) => `${binName(b)}: ${n}`).join(', ');
            return { message: `Felpakolva: ${moved} db, ${kinds.size} féle tárgy (${parts}).${full ? ' Néhány nem fért el.' : ''}` };
        })).then(reply('shelter_result')).catch(logError('Hiba a felpakoláskor:'));
    });
    // v0.1.163: KIPAKOLÁS – a kiválasztott tároló tartalma a hátizsákba, amennyi elfér (a súly- és helykorlát szerint)
    socket.on('shelter_unpack', (data) => {
        if (residentHome(username)) return io.to(socket.id).emit('shelter_result', { success: false, message: 'A közös raktárból egyenként tudsz kivenni.' });
        withPlayer(username, freeOnly((p) => {
            const at = atShelter(activePlayers[username], p.shelter);
            if (at.error) return { save: false, error: at.error };
            const bin = binOf(p.shelter, data && data.bin), list = SurvivalShelter.binList(p.shelter, bin);
            if (!list.length) return { save: false, error: `Üres: ${binName(bin)}.` };
            let moved = 0, left = 0;
            for (let i = 0; i < list.length; i++) {
                const slot = list[i];
                if (!slot) continue;
                const n = isStackable(slot.key) ? slot.count : 1;
                if (!canAddItem(p, slot.key, n, slot.kg).ok) { left++; continue; }
                if (isStackable(slot.key)) pushItem(p, slot.key, n, undefined, slot.exp ? { exp: slot.exp } : undefined); else p.inventory.push({ ...slot });
                moved += n; list[i] = null;
            }
            const rest = list.filter(Boolean);
            if (bin === 'stash') p.shelter.stash = rest; else p.shelter.bins[bin] = rest;
            if (!moved) return { save: false, error: 'Semmi nem fér már a hátizsákodba.' };
            if (p.markModified) p.markModified('shelter');
            Admin.logEvent('shelter_take', username, { unpack: bin, count: moved });
            return { message: `Kipakoltad (${binName(bin)}): ${moved} db a hátizsákba.${left ? ` ${left} féle nem fért el, az bent maradt.` : ''}` };
        })).then(reply('shelter_result')).catch(logError('Hiba a kipakoláskor:'));
    });
    socket.on('shelter_deposit', (data) => {
        if (!data || !Number.isInteger(data.index)) return;
        if (activePlayers[username] && bindCheck(username, data.index)) return io.to(socket.id).emit('shelter_result', { success: false, message: 'Az emléktárgyat nem teheted a raktárba (a menedéked Ritkaságpolcára kiteheted).' }); // v0.1.153
        { const h = residentHome(username); if (h) return residentDeposit(h, data).catch(logError('Közös raktár hiba:')); } // v0.1.142
        withPlayer(username, freeOnly((p) => {
            const at = atShelter(activePlayers[username], p.shelter);
            if (at.error) return { save: false, error: at.error };
            const slot = p.inventory[data.index];
            if (!slot) return { save: false, error: 'Ez a tárgy már nincs nálad.' };
            if (slotLocked(p, slot)) return { save: false, error: 'Az a tárgy rögzítve van (lakat). Előbb oldd fel a hátizsákban.' }; // v0.1.237
            const count = Number.isInteger(data.count) && data.count > 0 ? Math.min(data.count, slot.count) : slot.count;
            let bin = binOf(p.shelter, data.bin); // v0.1.163: a kiválasztott tárolóba
            if (data.bin === 'auto') { // az ÖSSZES nézetből: ahol már van ilyen, vagy a hozzá illő tárolóba, különben a raktárba
                const sh = p.shelter, built = ['stash'].concat(SurvivalShelter.BIN_KEYS.filter(k => SurvivalShelter.level(sh, k) >= 1));
                const room = (b) => SurvivalShelter.binList(sh, b).length < SurvivalShelter.binSlots(sh, b) || SurvivalShelter.binList(sh, b).some(x => x.key === slot.key && isStackable(slot.key));
                bin = built.find(b => SurvivalShelter.binList(sh, b).some(x => x && x.key === slot.key) && room(b))
                    || built.find(b => b !== 'stash' && SurvivalShelter.BINS[b].fits(itemDatabase[slot.key], slot.key) && room(b)) || 'stash';
            }
            const name = itemDatabase[slot.key] ? itemDatabase[slot.key].name : slot.key;
            if (!binPut(p.shelter, bin, slot, isStackable(slot.key) ? count : 1)) return { save: false, error: `Megtelt: ${binName(bin)}!` };
            if (isStackable(slot.key)) { slot.count -= count; if (slot.count <= 0) p.inventory.splice(data.index, 1); }
            else p.inventory.splice(data.index, 1);
            if (bin !== 'stash' && p.markModified) p.markModified('shelter');
            questEvent(p, username, 'stash', { count }, qFlags());
            Admin.logEvent('shelter_put', username, { key: slot.key, count }); // v0.1.136: napló
            if (p.shelter.residents.length) shelterLog(p.shelter, username, 'put', slot.key, count); // v0.1.142
            return { message: `${bin === 'stash' ? 'Raktárba tetted' : binName(bin) + ': betetted'}: ${name}${count > 1 ? ` (${count} db)` : ''}.` };
        })).then(reply('shelter_result')).catch(logError('Hiba a raktárba tételkor:'));
    });

    // Kivétel a raktárból a hátizsákba (ha elfér)
    socket.on('shelter_withdraw', (data) => {
        if (!data || !Number.isInteger(data.index)) return;
        { const h = residentHome(username); if (h) return residentWithdraw(h, data).catch(logError('Közös raktár hiba:')); } // v0.1.142
        withPlayer(username, freeOnly((p) => {
            const at = atShelter(activePlayers[username], p.shelter);
            if (at.error) return { save: false, error: at.error };
            const bin = binOf(p.shelter, data.bin), list = SurvivalShelter.binList(p.shelter, bin); // v0.1.163
            const slot = list[data.index];
            if (!slot || (typeof data.key === 'string' && data.key !== slot.key)) return { save: false, error: 'Ez a tárgy már nincs a tárolóban.' };
            const count = Number.isInteger(data.count) && data.count > 0 ? Math.min(data.count, slot.count) : slot.count;
            const check = canAddItem(p, slot.key, isStackable(slot.key) ? count : 1, slot.kg);
            if (!check.ok) return { save: false, error: CAPACITY_MESSAGES[check.reason] };
            const name = itemDatabase[slot.key] ? itemDatabase[slot.key].name : slot.key;
            if (isStackable(slot.key)) {
                pushItem(p, slot.key, count, undefined, slot.exp ? { exp: slot.exp } : undefined);
                slot.count -= count;
                if (slot.count <= 0) list.splice(data.index, 1);
            } else {
                p.inventory.push({ ...slot });
                list.splice(data.index, 1);
            }
            if (bin !== 'stash' && p.markModified) p.markModified('shelter');
            Admin.logEvent('shelter_take', username, { key: slot.key, count }); // v0.1.136: napló
            if (p.shelter.residents.length) shelterLog(p.shelter, username, 'take', slot.key, count); // v0.1.142
            return { message: `Kivetted: ${name}${count > 1 ? ` (${count} db)` : ''}.` };
        })).then(reply('shelter_result')).catch(logError('Hiba a raktárból kivételkor:'));
    });

    // Építés / fejlesztés: az alapanyag a leltárból, ha ott nincs elég, a raktárból fogy. Valódi időben készül el.
    // ===== v0.1.57: PÉNZES SZOLGÁLTATÁSOK A MENEDÉKNÉL =====
    // Építkezés befejezése azonnal: 300 Ft / hátralévő perc
    socket.on('shelter_rush', () => {
        withPlayer(username, freeOnly((p) => {
            if (!p.shelter || !p.shelter.build || p.shelter.build.until <= Date.now()) return { save: false, error: 'Most nem folyik építkezés.' };
            const cost = SurvivalShelter.rushPrice(p.shelter.build, Date.now());
            if (Math.floor(p.money || 0) < cost) return { save: false, error: `A gyorsítás ${ftx(cost)}, nincs nálad ennyi pénz.` };
            p.money = Math.floor(p.money || 0) - cost;
            Admin.logEvent('money', username, { kind: 'shelter_rush', amount: -cost });
            const def = SurvivalShelter.STRUCTURES[p.shelter.build.key];
            p.shelter.build.until = Date.now();
            p.shelter = SurvivalShelter.settle(p.shelter, Date.now());
            updateShelterIndex(username, p.shelter);
            return { message: `Felbéreltél pár embert: elkészült (${def ? def.name : 'építmény'}). Fizettél: ${ftx(cost)}.` };
        })).then(reply('shelter_result')).catch(logError('Hiba a gyorsításnál:'));
    });
    // v0.2: A TŰZHELY – begyújtás tüzelővel (gyufa nélkül), és az elkészült ételek kivétele
    socket.on('hearth_light', (data) => {
        withPlayer(username, freeOnly((p) => {
            if (!p.shelter || SurvivalShelter.level(p.shelter, 'hearth') < 1) return { save: false, error: 'Még nincs tűzhelyed.' };
            const at = atShelter(activePlayers[username], p.shelter); if (at.error) return { save: false, error: at.error };
            const want = data && typeof data.fuel === 'string' ? data.fuel : null;
            const have = (k) => countItem(p, k) + stashCount(p.shelter, k);
            const fuel = SurvivalCooking.FUEL.find(([k, n]) => (!want || want === k) && have(k) >= n);
            if (!fuel) return { save: false, error: 'Nincs tüzelőd: tűzifa, faszén, raklap, deszka, rétegelt lemez vagy 3 faág kell.' };
            const [k, n, min] = fuel, now = Date.now();
            const ck = p.shelter.cook = p.shelter.cook || {};
            const left = SurvivalCooking.fireLeft(ck, now);
            if (left >= SurvivalCooking.FIRE_MAX_MIN * 60000 - 30 * 60000) return { save: false, error: 'A tűzhely már jól meg van rakva.' };
            const a = Math.min(countItem(p, k), n); if (a > 0) removeItem(p, k, a); if (n - a > 0) takeFromStash(p.shelter, k, n - a);
            ck.fireUntil = now + Math.min(SurvivalCooking.FIRE_MAX_MIN * 60000, left + min * 60000);
            if (p.markModified) p.markModified('shelter');
            const h = Math.floor((ck.fireUntil - now) / 3600000), m = Math.round((ck.fireUntil - now) % 3600000 / 60000);
            return { message: `${left ? 'Megraktad' : 'Begyújtottad'} a tűzhelyet (${n} ${(itemDatabase[k] || {}).name || k}). Még ${h ? h + ' óra ' : ''}${m} percig ég.` };
        })).then(reply('shelter_result')).catch(logError('Tűzhely begyújtás:'));
    });
    socket.on('hearth_collect', () => {
        withPlayer(username, freeOnly((p) => {
            const ck = p.shelter && p.shelter.cook;
            if (!ck || !(ck.q || []).length) return { save: false, error: 'Nincs semmi a tűzhelyen.' };
            const at = atShelter(activePlayers[username], p.shelter); if (at.error) return { save: false, error: at.error };
            const now = Date.now(), got = [], left = [];
            let full = false;
            ck.q.forEach(e => {
                if (Number(e.ready) > now || full) { left.push(e); return; }
                const r = addItem(p, e.res, e.n);
                if (r.ok) got.push(`${e.n > 1 ? e.n + ' ' : ''}${(itemDatabase[e.res] || {}).name || e.res}`);
                else if (stashPut(p.shelter, { key: e.res, count: e.n })) got.push(`${e.n > 1 ? e.n + ' ' : ''}${(itemDatabase[e.res] || {}).name || e.res} (a raktárba)`);
                else { full = true; left.push(e); }
            });
            if (!got.length) return { save: false, error: full ? 'Nincs hely se nálad, se a raktárban.' : 'Még semmi nem készült el.' };
            ck.q = left;
            if (p.markModified) p.markModified('shelter');
            return { message: `Levetted a tűzről: ${got.join(', ')}.${left.length ? ` Még ${left.length} rotyog.` : ''}` };
        })).then(reply('shelter_result')).catch(logError('Tűzhely kivétel:'));
    });
    // CSAPAT KÖZÖS RAKTÁRA (v0.1.60): bármelyik tag a saját menedékénél éri el
    // v0.1.142: a saját menedéknél, lakótársként a közös menedéknél, vagy a csapat központjánál (menedék nélkül is)
    const teamStashPlace = async (p) => {
        if (p && p.shelter && atShelter(activePlayers[username], p.shelter).ok) return true;
        const h = residentHome(username); if (h && residentAt(username, h).ok) return true;
        try { return !!(socialHooks && socialHooks.teams.atBase && await socialHooks.teams.atBase(username)); } catch (e) { return false; }
    };
    // csapatfutár jár-e: nincs menedéke (lakótársként sem), és a központ messze van (vagy nincs)
    const teamCourier = async (p) => {
        if (!p || p.shelter || residentHome(username) || !socialHooks || !socialHooks.teams.baseDistance) return false;
        try { const d = await socialHooks.teams.baseDistance(username); return d !== null && d > COURIER_FAR_M; } catch (e) { return false; }
    };
    // v0.1.254: futáridő (perc) – a menedék (lakótársként a közös menedék) és a központ távolsága; menedék nélkül a jelenlegi helyed
    const courierMinutes = async (p) => {
        let km = 0;
        try {
            const base = socialHooks && socialHooks.teams.baseLoc ? await socialHooks.teams.baseLoc(username) : null;
            const rh = residentHome(username), home = p && p.shelter && typeof p.shelter.lat === 'number' ? p.shelter : rh && rh.sh && typeof rh.sh.lat === 'number' ? rh.sh : activePlayers[username];
            if (base && home && typeof home.lat === 'number') km = distanceMeters(home, base) / 1000;
            else km = 60; // nincs központ: 1 óra
        } catch (e) { km = 60; }
        const C = (Admin.courierSettings && Admin.courierSettings()) || { perKm: 1, maxMin: 120 };
        let m = Math.max(5, Math.round(km * C.perKm));
        if (C.maxMin > 0) m = Math.min(m, C.maxMin);
        return m;
    };
    const courierText = (m) => m >= 60 ? `${Math.floor(m / 60)} óra${m % 60 ? ' ' + (m % 60) + ' perc' : ''}` : `${m} perc`;
    const teamAtBase = async () => { try { return !!(socialHooks && socialHooks.teams.atBase && await socialHooks.teams.atBase(username)); } catch (e) { return false; } };
    const TEAM_PLACE_ERR = 'A csapatboltba a menedékednél vagy a csapat központjánál tudsz felajánlani és onnan kivenni.';
    const teamStashSend = async () => {
        const id = socialHooks && await socialHooks.teams.myTeamId(username);
        const v = id ? await socialHooks.teams.stashView(id, username) : null;
        let home = false, courier = false, cmin = 60; const base = await teamAtBase();
        try { const u = await PlayerModel.findOne({ username }, { 'playerData.shelter': 1 }).lean(); const pp = { shelter: u && u.playerData && normalizeShelter(u.playerData.shelter) }; home = await teamStashPlace(pp); if (!home) courier = await teamCourier(pp); if (!base && (home || courier)) cmin = await courierMinutes(pp); } catch (e) { home = false; }
        io.to(socket.id).emit('team_stash', v ? { name: v.name, slots: v.slots, items: v.items.map((s, i) => ({ idx: i, key: s.key, count: s.count, kg: s.kg || 0, dur: s.dur, cost: s.cost })), merit: v.merit, shop: v.shop, inbound: v.inbound || [], home: home || courier, courier: !home && courier, base, expressFee: teamExpressFee(), courierMin: cmin, courierText: courierText(cmin) } : { error: 'Nem vagy csapatban.' });
    };
    socket.on('team_stash_open', () => { teamStashSend().catch(logError('Közös raktár hiba:')); });
    socket.on('team_stash_sort', () => { (async () => { // v0.1.85: a közös raktár rendezése
        const id = socialHooks && await socialHooks.teams.myTeamId(username); if (!id) return;
        const r = await socialHooks.teams.stashSort(id, sortInventory);
        if (r && r.error) io.to(socket.id).emit('team_stash', { error: r.error }); else await teamStashSend();
    })().catch(logError('Közös raktár rendezés hiba:')); });
    socket.on('team_stash_put', (data) => {
        (async () => {
            const id = socialHooks && await socialHooks.teams.myTeamId(username);
            if (!id) return io.to(socket.id).emit('team_stash', { error: 'Nem vagy csapatban.' });
            const v = await socialHooks.teams.stashView(id, username);
            if (!v || !v.slots) return io.to(socket.id).emit('team_stash', { error: 'A csapatnak még nincs csapatboltja (Csapat → Központ → Csapattároló, vagy Fejlesztések → Közös raktár).' });
            let moved = null;
            const pNow = (await withPlayer(username, () => ({ save: false }))).p;
            const placeOk = await teamStashPlace(pNow) || await teamCourier(pNow); // v0.1.142: a csapatfutár is viszi
            // v0.1.254: nem a központnál: a futár viszi be, ugyanannyi idő alatt, mint kifelé (az érdem azonnal jár)
            const putMin = placeOk && !(await teamAtBase()) ? await courierMinutes(pNow) : 0;
            const r = await withPlayer(username, freeOnly((p) => {
                if (!placeOk) return { save: false, error: TEAM_PLACE_ERR };
                const i = Number(data && data.idx), s = p.inventory[i];
                if (!Number.isInteger(i) || !s || s.key !== (data && data.key)) return { save: false, error: 'Ez a tárgy már nincs nálad.' };
                if (itemDatabase[s.key] && itemDatabase[s.key].bound) return { save: false, error: 'Az emléktárgyat nem adhatod oda.' }; // v0.1.153
                const n = Math.floor(Number(data && data.count)); // v0.1.83: darabszám
                if (n >= 1 && n < (s.count || 1) && !s.kg) { s.count -= n; moved = { ...s, count: n }; }
                else { p.inventory.splice(i, 1); moved = s; }
                return { message: `A közös raktárba tetted: ${moved.count > 1 ? moved.count + ' db ' : ''}${itemName(s.key)}.` };
            }));
            if (!r || r.result.error) return io.to(socket.id).emit('team_stash', { error: (r && r.result.error) || 'Hiba.' });
            const put = await socialHooks.teams.stashPut(id, moved, username, putMin ? Date.now() + putMin * 60000 : 0);
            const via = putMin ? ` A futár kb. ${courierText(putMin)} múlva viszi be a csapatboltba.` : '';
            if (!put.error) io.to(socket.id).emit('pvp_result', { success: true, message: (put.merit ? `Felajánlva: +${put.merit} érdem.` : put.fromShop ? 'Felajánlva. A héten a csapatboltból vett tárgyért nem jár érdem.' : 'Felajánlva. A mai felajánlás-érdem elfogyott (napi felső határ), ezért most nem jár érdem.') + via });
            if (!put.error) Admin.logEvent('team_stash_put', username, { key: moved.key, count: moved.count || 1, ...(putMin ? { min: putMin } : {}) }); // v0.1.119: napló
            if (put.error) { await withPlayer(username, (p) => { if (moved.kg || moved.dur != null) p.inventory.push(moved); else pushItem(p, moved.key, moved.count, moved.dur, moved.exp ? { exp: moved.exp } : undefined); return {}; }).then(x => x && sendPlayerState(username, x.p)); return io.to(socket.id).emit('team_stash', { error: put.error }); }
            sendPlayerState(username, r.p);
            await teamStashSend();
        })().catch(logError('Közös raktár hiba:'));
    });
    socket.on('team_stash_take', (data) => {
        (async () => {
            const id = socialHooks && await socialHooks.teams.myTeamId(username);
            if (!id) return io.to(socket.id).emit('team_stash', { error: 'Nem vagy csapatban.' });
            const chk = await withPlayer(username, freeOnly(() => ({ save: false })));
            if (!chk || chk.result.error) return io.to(socket.id).emit('team_stash', { error: chk ? chk.result.error : 'Hiba.' });
            // v0.1.254: azonnal csak a központnál; a menedéknél (és a menedék nélküli futárosoknál) futár, vagy elsőbbségivel azonnal, díjért
            let viaCourier = false, express = false, cmin = 0; const FEE = teamExpressFee();
            if (!(await teamAtBase())) {
                if (!(await teamStashPlace(chk.p)) && !(await teamCourier(chk.p))) return io.to(socket.id).emit('team_stash', { error: TEAM_PLACE_ERR });
                if (data && data.express) {
                    if ((chk.p.money || 0) < FEE) return io.to(socket.id).emit('team_stash', { error: `Az elsőbbségi kézbesítés ${ftx(FEE)}, ennyi készpénz nincs nálad.` });
                    express = true;
                } else {
                    if ((chk.p.courier || []).length >= COURIER_MAX) return io.to(socket.id).emit('team_stash', { error: `A futárnál már ${COURIER_MAX} csomag vár rád. Várd meg, amíg kihozza őket.` });
                    viaCourier = true; cmin = await courierMinutes(chk.p);
                }
            }
            const t = await socialHooks.teams.stashTake(id, Number(data && data.idx), String(data && data.key), Number(data && data.count) || 0, username);
            if (t.error) return io.to(socket.id).emit('team_stash', { error: t.error });
            const s = t.slot;
            const r = viaCourier ? await withPlayer(username, (p) => {
                p.courier = (p.courier || []).concat({ ...s, at: Date.now() + cmin * 60000 });
                return { message: `A csapatfutár elindult: ${s.count > 1 ? s.count + ' db ' : ''}${itemName(s.key)}${t.cost ? ` (−${t.cost} érdem)` : ''}. Kb. ${courierText(cmin)} múlva hozza el neked.` };
            }) : await withPlayer(username, (p) => {
                if (p.dead || p.combat) return { save: false, error: 'Harc közben ezt nem teheted!' };
                if (!canAddItem(p, s.key, s.count, s.kg).ok) return { save: false, error: 'Nem fér el a hátizsákodban.' };
                if (express && (p.money || 0) < FEE) return { save: false, error: `Az elsőbbségi kézbesítés ${ftx(FEE)}, ennyi készpénz nincs nálad.` };
                if (express) p.money -= FEE;
                if (s.kg) p.inventory.push({ ...s }); else pushItem(p, s.key, s.count, s.dur, s.exp || s.rep ? { exp: s.exp, rep: s.rep } : undefined);
                return { message: `${express ? 'Elsőbbségi kézbesítés' : 'Kivetted a csapatboltból'}: ${s.count > 1 ? s.count + ' db ' : ''}${itemName(s.key)}${t.cost ? ` (−${t.cost} érdem)` : ''}${express ? `, −${ftx(FEE)}` : ''}.` };
            });
            if (!r || r.result.error) { await socialHooks.teams.stashReturn(id, s, username, t.cost); return io.to(socket.id).emit('team_stash', { error: (r && r.result.error) || 'Hiba.' }); }
            Admin.logEvent('team_stash_take', username, { key: s.key, count: s.count || 1, ...(viaCourier ? { courier: 1 } : {}), ...(express ? { express: FEE } : {}), ...(viaCourier ? { min: cmin } : {}) }); // v0.1.119: napló
            sendPlayerState(username, r.p);
            if (viaCourier) io.to(socket.id).emit('pvp_result', { success: true, message: r.result.message }); // v0.1.142
            await teamStashSend();
        })().catch(logError('Közös raktár hiba:'));
    });

    // GYÁRI CSAPATBOLT (v0.1.133): érdemért; a tárgy a hátizsákba (ha nem fér el, a vésztárolóba) kerül
    // v0.1.136: utánrendelés a csapatboltba (vezető/helyettes, a kasszából)
    socket.on('team_shop_order', (data) => {
        (async () => {
            const key = String(data && data.key || ''), count = Math.floor(Number(data && data.count) || 0);
            const id = socialHooks && await socialHooks.teams.myTeamId(username);
            if (!id) return io.to(socket.id).emit('team_stash', { error: 'Nem vagy csapatban.' });
            const r = await socialHooks.teams.shopOrder(id, username, key, count);
            if (r.error) return io.to(socket.id).emit('team_stash', { error: r.error });
            Admin.logEvent('team_shop_order', username, { key, count });
            io.to(socket.id).emit('pvp_result', { success: true, message: r.message });
            teamStashSend().catch(() => { });
        })().catch(logError('Csapatbolt utánrendelés hiba:'));
    });
    socket.on('team_shop_buy', (data) => {
        (async () => {
            const key = String(data && data.key || '');
            const id = socialHooks && await socialHooks.teams.myTeamId(username);
            if (!id) return io.to(socket.id).emit('team_stash', { error: 'Nem vagy csapatban.' });
            const def = SurvivalTeamBase.SHOP.find(x => x.key === key); if (!def || !itemDatabase[key]) return;
            const pre = await withPlayer(username, freeOnly(() => ({ save: false })));
            if (!pre || pre.result.error) return io.to(socket.id).emit('team_stash', { error: pre ? pre.result.error : 'Hiba.' });
            const b = await socialHooks.teams.shopBuy(id, username, key);
            if (b.error) return io.to(socket.id).emit('team_stash', { error: b.error });
            const r = await withPlayer(username, (p) => { if (p.dead) return { save: false, error: 'Halottként nem vásárolhatsz.' }; const where = giveItem(p, key, def.n, 'Csapatbolt', username); if (!where) return { save: false, error: 'Nincs hely se nálad, se a vésztárolóban.' }; return { where }; });
            if (!r || r.result.error) { await socialHooks.teams.shopRefund(id, username, key); return io.to(socket.id).emit('team_stash', { error: (r && r.result.error) || 'Hiba.' }); }
            Admin.logEvent('team_shop_buy', username, { key, price: def.price });
            sendPlayerState(username, r.p);
            io.to(socket.id).emit('pvp_result', { success: true, message: `Megvetted: ${def.n > 1 ? def.n + ' db ' : ''}${itemName(key)} (−${def.price} érdem)${r.result.where === 'rescue' ? ', a vésztárolóba került' : ''}.` });
            await teamStashSend();
        })().catch(logError('Csapatbolt hiba:'));
    });
    // Tároló beépítése a menedékbe (v0.1.60)
    socket.on('shelter_place_storage', (data) => {
        const key = data && String(data.key);
        if (!SurvivalShelter.BOXES[key]) return;
        withPlayer(username, freeOnly((p) => {
            const at = atShelter(activePlayers[username], p.shelter);
            if (at.error) return { save: false, error: at.error };
            p.shelter.boxes = p.shelter.boxes || {};
            if ((p.shelter.boxes[key] || 0) >= SurvivalShelter.BOX_MAX) return { save: false, error: `Ebből már ${SurvivalShelter.BOX_MAX} van a menedékedben.` };
            if (!removeItem(p, key, 1)) return { save: false, error: 'Ez nincs nálad.' };
            p.shelter.boxes[key] = (p.shelter.boxes[key] || 0) + 1;
            return { message: `Beépítetted: ${itemDatabase[key].name}. A raktárad most ${SurvivalShelter.stashSlots(p.shelter)} helyes.` };
        })).then(reply('shelter_result')).catch(logError('Hiba a tároló beépítésekor:'));
    });
    // Raktárbővítés pénzért: +10 hely, egyre drágábban
    socket.on('shelter_buy_space', () => {
        withPlayer(username, freeOnly((p) => {
            const at = atShelter(activePlayers[username], p.shelter);
            if (at.error) return { save: false, error: at.error };
            const cost = SurvivalShelter.spacePrice(p.shelter);
            if (!cost) return { save: false, error: 'A raktárt pénzért már nem lehet tovább bővíteni.' };
            if (Math.floor(p.money || 0) < cost) return { save: false, error: `A bővítés ${ftx(cost)}, nincs nálad ennyi pénz.` };
            p.money = Math.floor(p.money || 0) - cost;
            Admin.logEvent('money', username, { kind: 'shelter_space', amount: -cost });
            p.shelter.space = (p.shelter.space || 0) + 1;
            return { message: `Bővítetted a raktárt: +${SurvivalShelter.SPACE_STEP} hely (${SurvivalShelter.stashSlots(p.shelter)} hely). Fizettél: ${ftx(cost)}.` };
        })).then(reply('shelter_result')).catch(logError('Hiba a raktárbővítésnél:'));
    });

    socket.on('shelter_build', (data) => {
        if (!data || typeof data.key !== 'string' || !SurvivalShelter.STRUCTURES[data.key]) return;
        // v0.1.223: lakótárs is építhet a közös menedéken, ha a tulajdonos megengedte – a közös raktár anyagaiból
        { const h = residentHome(username); if (h) {
            const err = (m) => io.to(socket.id).emit('shelter_result', { success: false, message: m });
            if (!h.perms.build) return err('A tulajdonos nem engedte, hogy építs vagy fejlessz.');
            const at = residentAt(username, h); if (at.error) return err(at.error);
            withPlayer(h.owner, (p) => {
                if (!p.shelter || !p.shelter.residents.some(r => r.u === username && r.perms.build)) return { save: false, error: 'Ehhez nincs jogod.' };
                const now = Date.now();
                if (data.key === 'lab' && SurvivalShelter.level(p.shelter, 'lab') < 1) { const me = activePlayers[username]; if (num(me && me.level, 1) < LEVEL_GATES.lab) return { save: false, error: `A laborasztalhoz ${LEVEL_GATES.lab}. szint kell.` }; } // v0.1.234
                const blocker = SurvivalShelter.buildBlocker(p.shelter, data.key, now, p.blueprints);
                if (blocker) return { save: false, error: blocker };
                const nextLevel = SurvivalShelter.level(p.shelter, data.key) + 1;
                const def = SurvivalShelter.STRUCTURES[data.key].levels[nextLevel];
                const itemName = (key) => (itemDatabase[key] ? itemDatabase[key].name : key);
                const haveAll = (req) => Object.entries(req || {}).every(([key, need]) => stashCount(p.shelter, key) >= need);
                const req = def.alt && haveAll(def.alt) ? def.alt : def.req;
                for (const [key, need] of Object.entries(req || {})) {
                    if (stashCount(p.shelter, key) < need) return { save: false, error: `Nincs elég alapanyag a közös raktárban: ${itemName(key)} (kellene: ${need}). Tedd be a raktárba, és próbáld újra.` };
                }
                for (const [key, need] of Object.entries(req || {})) takeFromStash(p.shelter, key, need);
                const minutes = (req === def.alt ? Math.min(def.minutes, 20) : def.minutes) * (config.SHELTER_TIME_SCALE ?? 1);
                p.shelter.build = { key: data.key, level: nextLevel, startedAt: now, until: now + Math.round(minutes * 60000) };
                shelterLog(p.shelter, username, 'build', data.key);
                updateShelterIndex(h.owner, p.shelter);
                const mm = Math.round(minutes / (config.SHELTER_TIME_SCALE ?? 1));
                return { message: `Elkezdted: ${def.name}. Kb. ${mm >= 60 ? `${Math.round(mm / 60)} óra` : `${mm} perc`} múlva kész.` };
            }).then(r => {
                if (!r) return;
                if (r.result.error) return err(r.result.error);
                if (activePlayers[h.owner]) sendPlayerState(h.owner, r.p);
                pushHomeToResidents(h.owner, r.p.shelter);
                io.to(socket.id).emit('shelter_result', { success: true, message: r.result.message });
            }).catch(logError('Közös építés hiba:'));
            return;
        } }
        withPlayer(username, freeOnly((p) => {
            const at = atShelter(activePlayers[username], p.shelter);
            if (at.error) return { save: false, error: at.error };
            const now = Date.now();
            if (data.key === 'lab' && SurvivalShelter.level(p.shelter, 'lab') < 1 && lvlOf(p) < LEVEL_GATES.lab) return { save: false, error: `A laborasztalhoz ${LEVEL_GATES.lab}. szint kell.` }; // v0.1.234
            const blocker = SurvivalShelter.buildBlocker(p.shelter, data.key, now, p.blueprints);
            if (blocker) return { save: false, error: blocker };
            const nextLevel = SurvivalShelter.level(p.shelter, data.key) + 1;
            const def = SurvivalShelter.STRUCTURES[data.key].levels[nextLevel];
            const itemName = (key) => (itemDatabase[key] ? itemDatabase[key].name : key);
            // v0.1.163: megtalált tároló – ha megvan a tárgy (nálad vagy a menedékben), az anyag helyett azt használja
            const haveAll = (req) => Object.entries(req || {}).every(([key, need]) => countItem(p, key) + stashCount(p.shelter, key) >= need);
            const req = def.alt && haveAll(def.alt) ? def.alt : def.req;
            for (const [key, need] of Object.entries(req || {})) {
                if (countItem(p, key) + stashCount(p.shelter, key) < need) return { save: false, error: `Nincs elég alapanyag: ${itemName(key)} (kellene: ${need})${def.alt ? ` – vagy egy megtalált ${Object.keys(def.alt).map(itemName).join(', ')}` : ''}` };
            }
            for (const [key, need] of Object.entries(req || {})) {
                const fromBag = Math.min(countItem(p, key), need);
                if (fromBag > 0) removeItem(p, key, fromBag);
                if (need - fromBag > 0) takeFromStash(p.shelter, key, need - fromBag);
            }
            const minutes = (req === def.alt ? Math.min(def.minutes, 20) : def.minutes) * (config.SHELTER_TIME_SCALE ?? 1); // v0.1.163: megtalált tárolót gyorsan felállítasz
            p.shelter.build = { key: data.key, level: nextLevel, startedAt: now, until: now + Math.round(minutes * 60000) };
            updateShelterIndex(username, p.shelter);
            const mm = Math.round(minutes / (config.SHELTER_TIME_SCALE ?? 1));
            return { message: `Elkezdted: ${def.name}. Kb. ${mm >= 60 ? `${Math.round(mm / 60)} óra` : `${mm} perc`} múlva kész.` };
        })).then(reply('shelter_result')).catch(logError('Hiba az építéskor:'));
    });

    // ===================== KÖZÖS MENEDÉK (v0.1.142) =====================
    const homeSend = async () => {
        const owner = homeOwnerOf(username);
        const invites = [];
        shelterIndex.forEach(row => { if ((row.invites || []).includes(username)) invites.push({ owner: row.owner, name: row.name, buildingId: row.buildingId }); });
        let home = null;
        if (owner) {
            const u = await PlayerModel.findOne({ username: owner }, { 'playerData.shelter': 1 }).lean();
            const sh = u && u.playerData && normalizeShelter(u.playerData.shelter);
            if (sh && sh.residents.some(r => r.u === username)) home = homeView(owner, sh, username);
        }
        io.to(socket.id).emit('home_shelter', { home, invites });
    };
    socket.on('home_request', () => { homeSend().catch(logError('Közös menedék hiba:')); });
    // v0.1.229: ADMIN BETEKINTÉS – a stáb (játékos-szerkesztési joggal) a játékban úgy látja egy játékos táskáját, felszerelését,
    // menedékét, küldetéseit, mintha a sajátja lenne. Csak nézés: a kliens ilyenkor nem küld műveletet, és a szerver sem változtat semmit.
    socket.on('admin_peek', async (data) => {
        try {
            const role = socket.data.role;
            if (!role || !require('./public/js/roles').can(role, 'edit_player')) return io.to(socket.id).emit('admin_peek_state', { error: 'Ehhez nincs jogod.' });
            const name = await findPlayerName(data && data.name);
            if (!name) return io.to(socket.id).emit('admin_peek_state', { error: 'Nincs ilyen játékos.' });
            const u = await PlayerModel.findOne({ username: name }, { playerData: 1 }).lean();
            if (!u || !u.playerData) return io.to(socket.id).emit('admin_peek_state', { error: 'Ennek a játékosnak még nincs karaktere.' });
            const p = normalizePlayer(u.playerData);
            const pub = publicPlayerData(p);
            try { pub.quests = SurvivalQuests.publicView(SurvivalQuests.refresh(p.quests, name, p.level, Date.now(), questFlags(Date.now(), false))); } catch (e) { /* */ }
            let home = null;
            const owner = homeOwnerOf(name);
            if (owner && owner !== name) {
                const o = await PlayerModel.findOne({ username: owner }, { 'playerData.shelter': 1 }).lean();
                const sh = o && o.playerData && normalizeShelter(o.playerData.shelter);
                if (sh && sh.residents.some(r => r.u === name)) home = homeView(owner, sh, name);
            }
            Admin.logEvent('admin_peek', username, { who: name });
            io.to(socket.id).emit('admin_peek_state', { name, player: { ...pub, username: name }, stats: playerStats(p), home });
        } catch (err) { console.error('Betekintés hiba:', err); io.to(socket.id).emit('admin_peek_state', { error: 'Hiba történt.' }); }
    });
    socket.on('admin_peek_end', async () => {
        const r = await withPlayer(username, () => ({ save: false })).catch(() => null);
        if (r && r.p) sendPlayerState(username, r.p);
        homeSend().catch(() => { });
    });
    const homeErr = (msg) => io.to(socket.id).emit('shelter_result', { success: false, message: msg });
    const homeOk = (msg, p) => { if (p) sendPlayerState(username, p); io.to(socket.id).emit('shelter_result', { success: true, message: msg }); homeSend().catch(() => { }); };
    const findPlayerName = async (name) => {
        name = String(name || '').trim().slice(0, 40); if (!name) return null;
        const ex = await PlayerModel.findOne({ username: name }, { username: 1 }).lean();
        if (ex) return ex.username;
        const re = new RegExp('^' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i');
        const ci = await PlayerModel.findOne({ username: re }, { username: 1 }).lean();
        return ci ? ci.username : null;
    };
    // meghívás (a tulajdonos; a szabad pótágyak száma szerint)
    socket.on('shelter_invite', (data) => {
        (async () => {
            const target = await findPlayerName(data && data.name);
            if (!target) return homeErr('Nincs ilyen nevű játékos.');
            if (target === username) return homeErr('Magadat nem hívhatod meg.');
            if (homeOwnerOf(target)) return homeErr(`${target} már lakótárs egy menedékben.`);
            const r = await withPlayer(username, aliveOnly((p) => {
                if (!p.shelter) return { save: false, error: 'Ehhez saját menedék kell.' };
                const sh = p.shelter, free = SurvivalShelter.residentSlots(sh) - sh.residents.length - sh.invites.length;
                if (sh.residents.some(r => r.u === target) || sh.invites.some(x => x.u === target)) return { save: false, error: `${target} már meghívott vagy lakótárs.` };
                if (free <= 0) return { save: false, error: SurvivalShelter.residentSlots(sh) ? 'Nincs szabad pótágy. Fejleszd a lakótárs-fekhelyet!' : 'Előbb építs lakótárs-fekhelyet a menedékedben (LAKÓK fül).' };
                sh.invites.push({ u: target, at: Date.now() });
                shelterLog(sh, username, 'invite', target);
                updateShelterIndex(username, sh);
                return { message: `Meghívtad ${target}-t a menedékedbe. Akkor költözhet be, ha elfogadja, és közben ott áll a menedékednél.` };
            }));
            if (!r || r.result.error) return homeErr(r ? r.result.error : 'Hiba.');
            queueNotice(target, `${username} meghívott a menedékébe lakótársnak. Menj oda, koppints a menedékére a térképen (vagy nyisd meg a Menedék ablakot), és fogadd el.`);
            pushInvitesTo(target); // v0.1.148: a meghívott azonnal lássa (eddig csak újracsatlakozás után)
            const te = activePlayers[target]; if (te) withPlayer(target, () => ({ save: false })).then(x => x && sendPlayerState(target, x.p));
            homeOk(r.result.message, r.p);
        })().catch(logError('Meghívás hiba:'));
    });
    socket.on('shelter_invite_cancel', (data) => {
        const name = String(data && data.name || '');
        withPlayer(username, (p) => {
            if (!p.shelter) return { save: false, error: 'Nincs menedéked.' };
            const n = p.shelter.invites.length;
            p.shelter.invites = p.shelter.invites.filter(x => x.u !== name);
            if (n === p.shelter.invites.length) return { save: false, error: 'Nincs ilyen meghívás.' };
            updateShelterIndex(username, p.shelter);
            return { message: `Visszavontad ${name} meghívását.` };
        }).then(r => { if (r && !r.result.error) pushInvitesTo(name); return r && (r.result.error ? homeErr(r.result.error) : homeOk(r.result.message, r.p)); }).catch(logError('Meghívás hiba:'));
    });
    // beköltözés: el kell fogadni, és közben a menedéknél kell állni. A saját menedék megszűnik (üres raktárral).
    socket.on('shelter_join', (data) => {
        (async () => {
            const owner = String(data && data.owner || '');
            const row = shelterIndex.get(owner);
            if (!row || !(row.invites || []).includes(username)) return homeErr('Ez a meghívás már nem él.');
            if (homeOwnerOf(username)) return homeErr('Már lakótárs vagy egy menedékben. Előbb költözz ki.');
            const pre = await withPlayer(username, freeOnly((p) => {
                if (p.shelter && p.shelter.residents.length) return { save: false, error: 'A menedékedben lakótársak élnek. Előbb ők költözzenek ki, vagy tedd ki őket.' };
                if (p.shelter && shelterItems(p.shelter).length) {
                    // v0.1.217: megmondjuk, melyik tárolóban maradt még valami; a már lebontott (nem látható) tárolóból a raktárba tesszük
                    const sh = p.shelter, S = SurvivalShelter; let moved = 0;
                    S.BIN_KEYS.forEach(k => { const l = sh.bins && sh.bins[k]; if (Array.isArray(l) && l.length && S.level(sh, k) < 1) { sh.stash = (sh.stash || []).concat(l.filter(Boolean)); sh.bins[k] = []; moved++; } });
                    if (moved) return { error: 'Egy lebontott tárolóban maradt néhány tárgy: áttettük a menedéked raktárába. Vedd ki onnan, és próbáld újra!' };
                    const where = [['stash', sh.stash]].concat(S.BIN_KEYS.map(k => [k, sh.bins && sh.bins[k]])).filter(([, l]) => Array.isArray(l) && l.length)
                        .map(([k, l]) => `${k === 'stash' ? 'Raktár' : ((S.STRUCTURES[k] && S.STRUCTURES[k].name) || k)} (${l.length})`);
                    return { save: false, error: `Előbb ürítsd ki a saját menedékedet, mert beköltözéskor megszűnik. Még van benne: ${where.join(', ')}.` };
                }
                if (p.shelter && p.shelter.cash) return { save: false, error: 'Előbb vedd ki a pénzt a saját menedéked kasszájából.' };
                if (p.shelter && p.shelter.build && p.shelter.build.until > Date.now()) return { save: false, error: 'Építkezés közben nem költözhetsz.' };
                return { save: false };
            }));
            if (!pre || pre.result.error) return homeErr(pre ? pre.result.error : 'Hiba.');
            const ro = await withPlayer(owner, (p) => {
                const sh = p.shelter;
                if (!sh || !sh.invites.some(x => x.u === username)) return { save: false, error: 'Ez a meghívás már nem él.' };
                if (sh.residents.length >= SurvivalShelter.residentSlots(sh)) return { save: false, error: 'Ebben a menedékben most nincs szabad pótágy.' };
                const at = shelterDistance(activePlayers[username], sh);
                if (at.error) return { save: false, error: at.error };
                if (at.distance > SurvivalShelter.RANGE_METERS) return { save: false, error: `A beköltözéshez a menedéknél kell állnod! (${Math.round(at.distance)} m)` };
                sh.invites = sh.invites.filter(x => x.u !== username);
                sh.residents.push({ u: username, at: Date.now(), perms: { ...RES_DEFAULT } });
                shelterLog(sh, username, 'join');
                updateShelterIndex(owner, sh);
                return {};
            });
            if (!ro || ro.result.error) return homeErr(ro ? ro.result.error : 'Hiba.');
            const me = await withPlayer(username, (p) => {
                if (p.shelter && (shelterItems(p.shelter).length || p.shelter.residents.length || p.shelter.cash)) return { save: false, error: 'A saját menedéked közben megváltozott. Próbáld újra!' };
                if (p.shelter) { updateShelterIndex(username, null); p.shelter = null; }
                p.residentOf = owner;
                return {};
            });
            if (!me || me.result.error) { // visszacsináljuk
                await withPlayer(owner, (p) => { if (!p.shelter) return { save: false }; p.shelter.residents = p.shelter.residents.filter(r => r.u !== username); updateShelterIndex(owner, p.shelter); return {}; });
                return homeErr(me ? me.result.error : 'Hiba.');
            }
            Admin.logEvent('shelter_join', username, { owner });
            queueNotice(owner, `${username} beköltözött a menedékedbe.`);
            homeOk(`Beköltöztél ${owner} menedékébe. A fekhely a tiéd is; a raktárt és a műhelyeket a tulajdonos által megengedett módon használhatod.`, me.p);
        })().catch(logError('Beköltözés hiba:'));
    });
    const dropResident = (owner, who, by) => withPlayer(owner, (p) => {
        if (!p.shelter || !p.shelter.residents.some(r => r.u === who)) return { save: false, error: 'Nem lakótárs.' };
        p.shelter.residents = p.shelter.residents.filter(r => r.u !== who);
        shelterLog(p.shelter, by, by === who ? 'leave' : 'kick', by === who ? null : who);
        updateShelterIndex(owner, p.shelter);
        return {};
    });
    socket.on('shelter_leave', () => {
        (async () => {
            const owner = homeOwnerOf(username);
            if (owner) await dropResident(owner, username, username);
            const r = await withPlayer(username, (p) => { p.residentOf = null; return {}; });
            if (owner) { Admin.logEvent('shelter_leave', username, { owner }); queueNotice(owner, `${username} kiköltözött a menedékedből.`); }
            homeOk('Kiköltöztél. Új menedéket a Menedékalapító Csomaggal foglalhatsz.', r && r.p);
        })().catch(logError('Kiköltözés hiba:'));
    });
    socket.on('shelter_kick', (data) => {
        (async () => {
            const who = String(data && data.name || '');
            const r = await dropResident(username, who, username);
            if (!r || r.result.error) return homeErr(r ? r.result.error : 'Hiba.');
            await withPlayer(who, (p) => { if (p.residentOf !== username) return { save: false }; p.residentOf = null; return {}; });
            Admin.logEvent('shelter_kick', username, { who });
            queueNotice(who, `${username} kitett a menedékéből. Ami a raktárban maradt, az ott marad.`);
            const e = activePlayers[who]; if (e && e.socketId) io.to(e.socketId).emit('home_shelter', { home: null, invites: [] });
            homeOk(`Kitetted ${who}-t a menedékedből.`, r.p);
        })().catch(logError('Kitétel hiba:'));
    });
    socket.on('shelter_perm', (data) => {
        const who = String(data && data.name || ''), perm = String(data && data.perm || '');
        if (!RES_PERMS.includes(perm)) return;
        withPlayer(username, (p) => {
            const r = p.shelter && p.shelter.residents.find(x => x.u === who);
            if (!r) return { save: false, error: 'Nem lakótárs.' };
            r.perms[perm] = !!(data && data.on);
            updateShelterIndex(username, p.shelter);
            return { message: 'Beállítva.' };
        }).then(r => { if (!r) return; if (r.result.error) homeErr(r.result.error); else sendPlayerState(username, r.p); }).catch(logError('Jog hiba:'));
    });
    // kassza: pénz be/ki (a tulajdonos mindig; a lakótárs a jogaival, a menedéknél)
    socket.on('shelter_cash', (data) => {
        const dir = data && data.dir === 'out' ? 'out' : 'in', amount = Math.floor(num(data && data.amount, 0));
        if (!(amount >= 1)) return homeErr('Adj meg egy összeget.');
        (async () => {
            const owner = homeOwnerOf(username);
            if (!owner) { // saját menedék
                const r = await withPlayer(username, freeOnly((p) => {
                    const at = atShelter(activePlayers[username], p.shelter); if (at.error) return { save: false, error: at.error };
                    if (dir === 'in') { if (Math.floor(p.money || 0) < amount) return { save: false, error: 'Nincs nálad ennyi pénz.' }; p.money -= amount; p.shelter.cash += amount; }
                    else { if (p.shelter.cash < amount) return { save: false, error: 'Nincs ennyi a kasszában.' }; p.shelter.cash -= amount; p.money += amount; }
                    shelterLog(p.shelter, username, dir === 'in' ? 'cin' : 'cout', null, amount);
                    return { message: dir === 'in' ? `A kasszába tettél: ${ftx(amount)}.` : `Kivettél a kasszából: ${ftx(amount)}.` };
                }));
                return r && (r.result.error ? homeErr(r.result.error) : homeOk(r.result.message, r.p));
            }
            const h = residentHome(username), perm = dir === 'in' ? 'cin' : 'cout';
            if (!h.perms[perm]) return homeErr(dir === 'in' ? 'A tulajdonos nem engedte, hogy pénzt tegyél a kasszába.' : 'A tulajdonos nem engedte, hogy pénzt vegyél ki a kasszából.');
            if (dir === 'in') {
                const a = await withPlayer(username, freeOnly((p) => { const at = residentAt(username, h); if (at.error) return { save: false, error: at.error }; if (Math.floor(p.money || 0) < amount) return { save: false, error: 'Nincs nálad ennyi pénz.' }; p.money -= amount; return {}; }));
                if (!a || a.result.error) return homeErr(a ? a.result.error : 'Hiba.');
                const b = await withPlayer(owner, (p) => { if (!p.shelter || !p.shelter.residents.some(r => r.u === username && r.perms.cin)) return { save: false, error: 'Már nem vagy lakótárs.' }; p.shelter.cash += amount; shelterLog(p.shelter, username, 'cin', null, amount); return {}; });
                if (!b || b.result.error) { const x = await withPlayer(username, (p) => { p.money += amount; return {}; }); if (x) sendPlayerState(username, x.p); return homeErr(b ? b.result.error : 'Hiba.'); }
                Admin.logEvent('money', username, { kind: 'home_cash_in', amount: -amount, owner });
                return homeOk(`A közös kasszába tettél: ${ftx(amount)}.`, a.p);
            }
            const pre = await withPlayer(username, freeOnly(() => { const at = residentAt(username, h); return at.error ? { save: false, error: at.error } : { save: false }; }));
            if (!pre || pre.result.error) return homeErr(pre ? pre.result.error : 'Hiba.');
            const b = await withPlayer(owner, (p) => { if (!p.shelter || !p.shelter.residents.some(r => r.u === username && r.perms.cout)) return { save: false, error: 'Ehhez nincs jogod.' }; if (p.shelter.cash < amount) return { save: false, error: 'Nincs ennyi a kasszában.' }; p.shelter.cash -= amount; shelterLog(p.shelter, username, 'cout', null, amount); return {}; });
            if (!b || b.result.error) return homeErr(b ? b.result.error : 'Hiba.');
            const a = await withPlayer(username, (p) => { p.money += amount; return {}; });
            Admin.logEvent('money', username, { kind: 'home_cash_out', amount, owner });
            homeOk(`Kivettél a közös kasszából: ${ftx(amount)}.`, a && a.p);
        })().catch(logError('Kassza hiba:'));
    });
    // lakótárs: tárgy be a közös raktárba / ki onnan (két játékos adata: előbb az egyiknél vesszük el, hiba esetén visszaadjuk)
    const residentDeposit = async (h, data) => {
        let moved = null, putBin = 'stash';
        const a = await withPlayer(username, freeOnly((p) => {
            const at = residentAt(username, h); if (at.error) return { save: false, error: at.error };
            if (!h.perms.put) return { save: false, error: 'A tulajdonos nem engedte, hogy tárgyat tegyél a raktárba.' };
            const slot = p.inventory[data.index]; if (!slot) return { save: false, error: 'Ez a tárgy már nincs nálad.' };
            const count = Number.isInteger(data.count) && data.count > 0 ? Math.min(data.count, slot.count) : slot.count;
            if (isStackable(slot.key) && count < slot.count) { slot.count -= count; moved = { ...slot, count }; }
            else { p.inventory.splice(data.index, 1); moved = { ...slot }; }
            return {};
        }));
        if (!a || a.result.error) return homeErr(a ? a.result.error : 'Hiba.');
        const b = await withPlayer(h.owner, (p) => {
            if (!p.shelter || !p.shelter.residents.some(r => r.u === username && r.perms.put)) return { save: false, error: 'Ehhez nincs jogod.' };
            // v0.1.223: a lakótárs is a külön tárolókba (hűtő, szekrény…) tehet; „auto”: ahol már van ilyen, vagy a hozzá illőbe
            const sh = p.shelter; let bin = binOf(sh, data.bin);
            if (data.bin === 'auto') {
                const built = ['stash'].concat(SurvivalShelter.BIN_KEYS.filter(k => SurvivalShelter.level(sh, k) >= 1));
                const room = (b) => SurvivalShelter.binList(sh, b).length < SurvivalShelter.binSlots(sh, b) || SurvivalShelter.binList(sh, b).some(x => x.key === moved.key && isStackable(moved.key));
                bin = built.find(b => SurvivalShelter.binList(sh, b).some(x => x && x.key === moved.key) && room(b)) || built.find(b => b !== 'stash' && SurvivalShelter.BINS[b].fits(itemDatabase[moved.key], moved.key) && room(b)) || 'stash';
            }
            if (bin === 'stash' ? !stashPut(sh, moved) : !binPut(sh, bin, moved, moved.count)) return { save: false, error: `Megtelt: ${binName(bin)}!` };
            if (bin !== 'stash' && p.markModified) p.markModified('shelter');
            putBin = bin;
            shelterLog(p.shelter, username, 'put', moved.key, moved.count);
            return {};
        });
        if (!b || b.result.error) {
            const x = await withPlayer(username, (p) => { if (moved.kg || moved.dur != null || !isStackable(moved.key)) p.inventory.push(moved); else pushItem(p, moved.key, moved.count, moved.dur, moved.exp ? { exp: moved.exp } : undefined); return {}; });
            if (x) sendPlayerState(username, x.p);
            return homeErr(b ? b.result.error : 'Hiba.');
        }
        Admin.logEvent('shelter_put', username, { key: moved.key, count: moved.count, owner: h.owner });
        // v0.1.225: a lakótársnak is számít a „Tegyél N tárgyat a menedéked raktárába” küldetés
        const qd = await withPlayer(username, (p) => { questEvent(p, username, 'stash', { count: moved.count }, qFlags()); return {}; }).catch(() => null);
        homeOk(`${putBin === 'stash' ? 'A közös raktárba tetted' : binName(putBin) + ': betetted'}: ${itemName(moved.key)}${moved.count > 1 ? ` (${moved.count} db)` : ''}.`, (qd && qd.p) || a.p);
    };
    const residentWithdraw = async (h, data) => {
        const pre = await withPlayer(username, freeOnly(() => { const at = residentAt(username, h); return at.error ? { save: false, error: at.error } : { save: false }; }));
        if (!pre || pre.result.error) return homeErr(pre ? pre.result.error : 'Hiba.');
        let moved = null;
        const b = await withPlayer(h.owner, (p) => {
            if (!p.shelter || !p.shelter.residents.some(r => r.u === username && r.perms.take)) return { save: false, error: 'A tulajdonos nem engedte, hogy tárgyat vegyél ki a raktárból.' };
            const bin = binOf(p.shelter, data.bin), list = SurvivalShelter.binList(p.shelter, bin); // v0.1.223: a külön tárolókból is
            const slot = list[data.index];
            if (!slot || (data.key && slot.key !== data.key)) return { save: false, error: 'Ez a tárgy már nincs a tárolóban.' };
            if (bin !== 'stash' && p.markModified) p.markModified('shelter');
            const count = Number.isInteger(data.count) && data.count > 0 ? Math.min(data.count, slot.count) : slot.count;
            if (!canAddItem(pre.p, slot.key, isStackable(slot.key) ? count : 1, slot.kg).ok) return { save: false, error: 'Nem fér el a hátizsákodban.' };
            if (isStackable(slot.key) && count < slot.count) { slot.count -= count; moved = { ...slot, count }; }
            else { list.splice(data.index, 1); moved = { ...slot }; }
            shelterLog(p.shelter, username, 'take', moved.key, moved.count);
            return {};
        });
        if (!b || b.result.error) return homeErr(b ? b.result.error : 'Hiba.');
        const a = await withPlayer(username, (p) => {
            if (!canAddItem(p, moved.key, isStackable(moved.key) ? moved.count : 1, moved.kg).ok) return { save: false, error: 'Nem fér el a hátizsákodban.' };
            if (moved.kg || moved.dur != null || !isStackable(moved.key)) p.inventory.push(moved); else pushItem(p, moved.key, moved.count, undefined, moved.exp ? { exp: moved.exp } : undefined);
            return {};
        });
        if (!a || a.result.error) {
            await withPlayer(h.owner, (p) => { if (!p.shelter) return { save: false }; p.shelter.stash.push(moved); return {}; });
            return homeErr(a ? a.result.error : 'Hiba.');
        }
        Admin.logEvent('shelter_take', username, { key: moved.key, count: moved.count, owner: h.owner });
        homeOk(`Kivetted a közös raktárból: ${itemName(moved.key)}${moved.count > 1 ? ` (${moved.count} db)` : ''}.`, a.p);
    };

    // A környék menedékei a térképre (mindenki látja őket)
    socket.on('shelters_request', (data) => {
        const entry = activePlayers[username];
        const lat = data && Number(data.lat), lng = data && Number(data.lng);
        const at = Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : (entry && entry.lat !== null ? entry : null);
        if (!at) return;
        io.to(socket.id).emit('shelters_list', { shelters: sheltersAround(at.lat, at.lng, config.SHELTER_VIEW_METERS || 3000, username), me: username });
    });

    // --- ÚJ TÚLÉLŐ INDÍTÁSA (csak halott karakterrel) ---
    // Minden elvész: szint, XP, pénz, leltár, felszerelés. A fiók (név, jelszó, avatar) megmarad.
    socket.on('respawn', () => {
        withPlayer(username, (p) => {
            if (!p.dead) return { save: false, error: 'A karaktered még él.' };
            let lifeSnap = null; try { lifeSnap = JSON.stringify(p); } catch (e) { /* */ } // v0.1.180: halálkori mentés (admin visszaállításhoz)
            const keepStats = p.stats; // a statisztika életre szól, az újrakezdés nem törli
            const keepTutorial = p.tutorial; // az Első lépések a fiókhoz tartozik
            const keepDaily = p.daily;
            const keepQuests = p.quests;     // a küldetések is (a halál nem nullázza a napi haladást)
            const keepSeason = p.season;     // a szezonpont is (a ranglista a hónapot méri, nem az életet)
            const keepPass = p.pass || null; // a szezonbérlet felvett jutalmai is (v0.1.132)
            const keepAdvent = p.advent;     // az adventi naptár ablakai is
            const keepWinter = p.winter;     // a téli pörgetések is
            const keepSlots = p.premiumSlots; // a megvett prémium hátizsák-hely is
            const keepShelter = p.shelter;   // a menedék és a raktára is megmarad (v0.1.12)
            // v0.1.97: halálkor minden tudás elvész: a tervrajzok, a receptek és a könyvek is
            const keepNewyear = p.newyear;       // a szilveszteri csomag halál után nem jár újra
            const keepBank = Math.max(0, Math.floor(num(p.bank, 0))); // a bankban tartott pénz megmarad (v0.1.53)
            const deadAt = activePlayers[username];
            // v0.1.129: a holmi hullazsákba kerül 1–2 km-re (áldással 0,5–1 km, kopás és őr nélkül)
            const di = p.deathInfo || {}, blessed = num(p.blessing, 0) > 0, enemy = !blessed && di.enemy && Combat.ENEMIES[di.enemy.key] ? di.enemy : null;
            const wear = blessed ? 0 : enemy ? CORPSE.WEAR_BASE + CORPSE.WEAR_ENEMY * Math.min(1, num(enemy.hp, 0) / Math.max(1, num(enemy.maxHp, 1))) : CORPSE.WEAR_NO_ENEMY;
            const herePos = deadAt && deadAt.lat !== null && deadAt.lat !== undefined ? { lat: deadAt.lat, lng: deadAt.lng } : null;
            const cash = { money: Math.max(0, Math.floor(num(p.money, 0))), pos: (di.pos && typeof di.pos.lat === 'number') ? di.pos : herePos, items: corpseItems(p, wear), blessed, enemy, wear };
            if (!cash.pos) { cash.money = 0; cash.items = []; }
            const keepTraderDay = p.traderDay || null; const keepAtmDay = p.atmDay || null; // v0.1.161
            const keepSafe = p.safe || null; // a bankszéf tartalma megmarad (v0.1.57)
            const keepCollections = p.collections || null; // a gyűjtőlapok megmaradnak (v0.1.75)
            const keepIns = { gymPass: num(p.gymPass, 0), insuredUntil: num(p.insuredUntil, 0), keep: p.insuredKeep || null }; // bérlet, biztosítás (v0.1.60)
            const keepStrength = { kg: Math.round(SurvivalStats.trainingKg(p) * SurvivalStats.TRAIN.KEEP_ON_DEATH * 100) / 100, next: 0 }; // az Erőnlét fele megmarad (v0.1.45)
            Object.assign(p, newPlayerData(), { lastSeen: Date.now(), stats: keepStats, tutorial: keepTutorial, daily: keepDaily, quests: keepQuests, season: keepSeason, advent: keepAdvent, winter: keepWinter, premiumSlots: keepSlots, pass: keepPass, shelter: keepShelter, blueprints: [], books: null, newyear: keepNewyear || 0, strength: keepStrength, bank: keepBank, bankOpened: !!p.bankOpened, aidClaimed: Math.max(0, Math.floor(num(p.aidClaimed, 0))), ownHouse: typeof p.ownHouse === 'string' ? p.ownHouse : null, relic: null, reinforce: null, collector: p.collector || null, traderDay: keepTraderDay, atmDay: keepAtmDay, safe: keepSafe, collections: keepCollections, walletGift: 1, gymPass: keepIns.gymPass, insuredUntil: keepIns.insuredUntil, insuredKeep: null, lifeStartedAt: Date.now() });
            ensureKeepsake(p, username); // v0.1.153: az emléktárgy újra a hátizsákba kerül
            if (keepIns.keep && itemDatabase[keepIns.keep.key]) pushItem(p, keepIns.keep.key, 1, keepIns.keep.dur); // a biztosított tárgy visszajár
            const entry = activePlayers[username];
            if (entry) { entry.warned = {}; entry.xpMeters = 0; entry.lastMovedAt = Date.now(); }
            const msg = keepBank > 0 ? `Új túlélő indult a Zónában. A bankszámládon ${ftx(keepBank)} vár. Sok szerencsét!` : 'Új túlélő indult a Zónában. Sok szerencsét!';
            return { message: msg, _cash: cash, _snap: lifeSnap };
        }).then(async (r) => {
            // a zsebben lévő készpénz zsákban marad ott, ahol elestél (v0.1.53)
            const res = r && r.result;
            const c = res && res._cash;
            if (c && (c.money > 0 || c.items.length) && pvpHooks && pvpHooks.corpseBag) {
                try {
                    const spot = await corpseSpot(c.pos, c.blessed ? CORPSE.BLESS_MIN : CORPSE.MIN, c.blessed ? CORPSE.BLESS_MAX : CORPSE.MAX);
                    const guard = c.enemy ? { key: c.enemy.key, name: c.enemy.name, avatar: c.enemy.avatar, lvl: c.enemy.lvl, hp: c.enemy.hp, maxHp: c.enemy.maxHp, dmg: c.enemy.dmg } : null;
                    const b = spot && await pvpHooks.corpseBag(username, c.items, c.money, spot, { ms: CORPSE.MS, guard, blessed: c.blessed });
                    if (b) {
                        const dist = distanceMeters(c.pos, spot), km = (Math.round(dist / 100) / 10).toLocaleString('hu-HU');
                        res.message += ` A holmid egy hullazsákban van, kb. ${km} km-re ${dirTo(c.pos, spot)} attól a helytől, ahol elestél. 5 órád van felvenni (a térképen jelölve).`
                            + (c.blessed ? ' Szilvánusz atya áldása megóvta: semmi nem kopott, és senki nem őrzi.' : guard ? ` Vigyázz: ${guard.name} őrzi, aki végzett veled. A viselt cuccaid megkoptak.` : ' A viselt cuccaid megkoptak.');
                        res.payload = Object.assign(res.payload || {}, { corpse: { id: b._id, lat: spot.lat, lng: spot.lng } });
                        Admin.logEvent('corpse_bag', username, { items: c.items.length, money: c.money, blessed: c.blessed, guard: guard ? guard.key : null, wear: Math.round(c.wear * 100), dist: Math.round(dist) });
                    }
                } catch (e) { console.error('Hullazsák hiba:', e.message); }
            }
            if (res && res._snap) { Admin.saveLife(username, res._snap, res.payload && res.payload.corpse ? res.payload.corpse.id : ''); }
            if (res) { delete res._cash; delete res._snap; }
            return r;
        }).then(reply('respawn_result')).catch(logError("Hiba az újrakezdés során:"));
    });

    socket.on('disconnect', () => {
        try { gpsStatFlush(username); } catch (e) { /* */ } // v0.1.229
        console.log(`🔌 Kliens levált: ${socket.id}`);
        try { const au = socket.handshake.auth || {}; const xff = String(socket.handshake.headers['x-forwarded-for'] || '').split(',')[0].trim(); Admin.noteLeave(username, xff || socket.handshake.address, au.dev, typeof au.hw === 'string' ? au.hw : ''); } catch (e) { /* csak jelzés */ }
        const ff = fishFights.get(username); // a félbehagyott fárasztás elvész (v0.1.45)
        if (ff && ff.sock === socket.id) { clearTimeout(ff.timer); fishFights.delete(username); }
        // Csak akkor töröljük, ha a bejegyzés még ehhez a kapcsolathoz tartozik
        // (a kidobott régi munkamenet ne törölje az újat).
        const leaving = activePlayers[username];
        if (leaving && leaving.socketId === socket.id) {
            delete activePlayers[username];
            if (partyHooks) partyHooks.onDisconnect(username); // v0.1.177
            // a közelben lévőknél eltűnik a jelölője
            if (leaving.lat !== null) notifyAround([{ lat: leaving.lat, lng: leaving.lng }], username);
            // az offline pihenés ettől az időponttól számít
            withPlayer(username, (p) => { p.lastSeen = Date.now(); })
                .catch(logError("Hiba a kilépés mentésekor:"));
        }
    });
});

// ===== E-MAIL HÍRLEVÉL (v0.1.113): csak a feliratkozottaknak =====
const nlHooks = require('./newsletter').setup({ app, PlayerModel, config, log: (ev, who, data) => { try { Admin.logEvent(ev, who, data); } catch (e) { /* */ } } });
// v0.1.143: elfelejtett jelszó (e-mailes link) és jelszócsere a játékban
const pwHooks = require('./password').setup({ app, PlayerModel, config, bcrypt, mailer: nlHooks, issueToken, log: (ev, who, data) => { try { Admin.logEvent(ev, who, data); } catch (e) { /* */ } } });
// ===== ADMIN (v0.1.13) =====
adminHooks = Admin.setup({
    app, io, PlayerModel, config, authToken, activePlayers, itemDatabase, bcrypt, enemies: Combat.ENEMIES,
    withPlayer, pushItem, grantXp, playerStats, sendPlayerState, adminAreaCells, newsletter: () => nlHooks, perfStats, queueNotice,
    portyaTier: (u) => (portyaHooks ? (portyaHooks.stateOf(u).tier || 0) : 0), gpsSuspect: (u) => gpsSuspect(u), // v0.1.232: admin térkép
    // v0.1.146: saját házak (admin lista, törlés) és a környék frissítése a játékosoknál (hiányzó épület berajzolása után)
    ownHouses: () => [...customHouses.values()].map(b => ({ id: b.id, owner: b.owner, lat: b.lat, lng: b.lng, shelter: [...shelterIndex.values()].some(r => r.buildingId === b.id) })),
    ownHouseDelete: async (id) => {
        const b = customHouses.get(id); if (!b) return { ok: false, message: 'Nincs ilyen saját ház.' };
        for (const [, row] of shelterIndex) if (row.buildingId === id) return { ok: false, message: 'Ez a ház valakinek a menedéke. Előbb neki kell átköltöznie.' };
        await BuildingModel.deleteOne({ _id: id }); customHouses.delete(id); buildingCache.delete(id);
        if (b.owner) await withPlayer(b.owner, (p) => { if (p.ownHouse === id) p.ownHouse = null; return {}; }).catch(() => null);
        io.emit('area_invalidate', { lat: b.lat, lng: b.lng, km: 0.3 });
        return { ok: true, owner: b.owner, message: `Törölve (${b.owner || '?'} háza).` };
    },
    areaInvalidate: (lat, lng, km) => io.emit('area_invalidate', { lat, lng, km }),
    // v0.1.253: GYŰJTŐPONT IDE – az admin egy lövészárkot, kidőlt fát vagy növényfoltot rak egy játékos mellé (teszt, segítség)
    spawnGather: (user, kind) => {
        const e = activePlayers[user], lk = lastKnownPos.get(user);
        const pos = e && e.lat !== null && e.lat !== undefined && e.positionAt && Date.now() - e.positionAt <= 10 * 60000 ? { lat: e.lat, lng: e.lng } : (lk && Date.now() - lk.t <= 10 * 60000 ? { lat: lk.lat, lng: lk.lng } : null);
        if (!pos) return { error: 'A játékosnak nincs friss helye (10 percen belül). Nyissa meg a játékot, és várja meg a GPS-t.' };
        const now = Date.now(), rnd = () => Math.floor(Math.random() * 1e6).toString(36);
        const [lat, lng] = offsetPoint(pos.lat, pos.lng, 8 + Math.random() * 7, Math.random() * Math.PI * 2);
        const slot = (m) => { const st = m.get(user) || { list: [], next: 0 }; m.set(user, st); return st; };
        let label;
        if (kind === 'trench') { slot(trenchSpots).list.push({ id: 'a' + (++trenchSeq) + '_' + rnd(), lat, lng, expiresAt: now + SurvivalTrenches.T.LIFETIME_MIN * 60000 }); label = 'Lövészárok'; }
        else if (kind === 'tree') { slot(treeSpots).list.push({ id: 't' + (++treeSeq) + '_' + rnd(), lat, lng, expiresAt: now + SurvivalTrees.T.LIFETIME_MIN * 60000 }); label = 'Kidőlt fa'; }
        else if (kind === 'herb') { const H = SurvivalHerbs; slot(herbSpots).list.push({ id: 'h' + (++herbSeq) + '_' + rnd(), kind: H.pickHerb(Math.random, SurvivalSun.isNight(pos.lat, pos.lng, new Date(now))), lat, lng, expiresAt: now + H.LIFETIME_MIN * 60000 }); label = 'Növényfolt'; }
        else return { error: 'Ismeretlen fajta.' };
        if (e && e.socketId) io.to(e.socketId).emit('gather_refresh', { kind });
        return { message: `${label} lerakva ${user} mellé (kb. 10 m-re).`, lat: Math.round(lat * 1e5) / 1e5, lng: Math.round(lng * 1e5) / 1e5 };
    },
    adminTreesLoad: async (lat, lng) => (await treesNear(lat, lng)).length, // karácsonyfák betöltése egy körzetben (v0.1.107)
    push: {
        notifyUser: (user, msg) => (pushHooks ? pushHooks.notifyUser(user, msg) : Promise.resolve(0)),
        notifyAll: (msg) => (pushHooks ? pushHooks.notifyAll(msg) : Promise.resolve({ tried: 0, ok: 0, total: 0 })),
        stats: () => (pushHooks ? pushHooks.stats() : Promise.resolve({ subs: 0, users: 0 }))
    },
    teams: () => (socialHooks ? socialHooks.teams : null), // csapatok admin nézete (v0.1.22)
    pvp: () => pvpHooks, // PvP beállítások és napló (v0.1.26)
    redzone: () => redzoneHooks, // v0.1.178
    qr: () => qrHooks, // QR-matricák (v0.1.24)
    partners: () => partnerHooks, // partnerhelyek (v0.1.51)
    usernameValid: (n) => USERNAME_RE.test(n),
    season: {
        close: seasonCloseIfNeeded,
        status: async () => {
            const month = SurvivalSeason.monthKey(Date.now());
            boardCache = { t: 0, month: null, rows: null };
            const top = rankBoard(await leaderboardRows(month), 'xp').slice(0, 10).map((r, i) => ({ rank: i + 1, name: r.name, xp: r.xp, km: SurvivalSeason.valueOf(r, 'meters'), cells: r.cells, quests: r.quests }));
            const closed = await SeasonDoneModel.find({}).sort({ _id: -1 }).limit(12).lean();
            return { month, monthName: SurvivalSeason.monthName(month), rewarded: SurvivalSeason.rewarded(month), top, closed };
        }
    },
    onRename: async (from, to) => {
        // minden lépés külön: ha az egyik nem sikerül, a többi még lefut
        const steps = [
            () => BuildingModel.updateMany({ lastLootedBy: from }, { lastLootedBy: to }),
            () => Premium.models.OrderModel.updateMany({ user: from }, { user: to }),
            () => Premium.models.TxModel.updateMany({ user: from }, { user: to }),
            () => (socialHooks ? socialHooks.teams.renameUser(from, to) : null),
            () => (socialHooks ? socialHooks.dm.renameUser(from, to) : null),
            () => renameShelterRefs(from, to), // v0.1.223: menedék (saját, lakótárs, meghívás)
            () => renameFriendsMarket(from, to) // v0.1.223: barátok, Zsibárus-pult, futárcsomagok
        ];
        for (const step of steps) { try { await step(); } catch (e) { console.error('Átnevezés lépés hiba:', e.message); } }
    },
    noTimers: !!process.env.SG_TEST
});
// JÁTÉKELEMZÉS (v0.1.98): az admin panel ELEMZÉS lapja, napi és heti összesítő a tulajdonosnak
analyticsHooks = require('./analytics').setup({
    route: adminHooks.route, EventModel: Admin.models.EventModel, PlayerModel, activePlayers, items: itemDatabase, enemies: Combat.ENEMIES, recipes: craftingRecipes,
    isStaffName: Admin.isStaffName, isAdminName: Admin.isAdminName, logEvent: Admin.logEvent, withPlayer,
    push: { notifyUser: (user, msg) => (pushHooks ? pushHooks.notifyUser(user, msg) : Promise.resolve(0)) },
    noTimers: !!process.env.SG_TEST
});
// „Hiányzol a Zónából” értesítések (v0.1.101)
const comebackHooks = Comeback.setup({ PlayerModel, logEvent: Admin.logEvent, noTimers: !!process.env.SG_TEST,
    push: { notifyUser: (user, msg) => (pushHooks ? pushHooks.notifyUser(user, msg) : Promise.resolve(0)) } });
if (process.env.SG_TEST) global.__comebackHooks = comebackHooks;
if (process.env.SG_TEST) global.__renameShelterRefs = renameShelterRefs; // v0.1.223 teszt
// Telefonos értesítések (v0.1.19). A napi emlékeztető szövege a mai naptól függ.
pushHooks = require('./push').setup({
    app, io, PlayerModel, activePlayers, SettingModel: Admin.models.SettingModel,
    reminderText: (now) => {
        const day = SurvivalAdvent.dayKey(now), md = day.slice(5);
        if (md >= '12-01' && md <= '12-24') return { title: '🎁 Kinyílt a mai adventi ablak', body: `A Fagyos Csend naptárában ma a ${Number(md.slice(3))}. ablak vár rád. Ne hagyd ki!`, url: '/' };
        if (SurvivalGifts.active(now, false)) return { title: '🎁 Ajándékvadászat a környékeden', body: 'Ma 19 óráig ajándékcsomagok rejtőznek az utcákon. Indulj el, és keresd meg őket!', url: '/' };
        return { title: '☀️ Új napi küldetések', body: 'Három új küldetés és a napi bónuszod vár. Indulj el, és fedezz fel új területeket!', url: '/' };
    }
});

socialHooks = require('./social').setup({
    PlayerModel, withPlayer, grantXp, addItem, pushItem, giveItem, itemDatabase, sendPlayerState, activePlayers, io, Admin, queueNotice,
    weekKey: SurvivalQuests.weekKey, seasonMonth: () => SurvivalSeason.monthKey(Date.now()),
    premium: () => premiumHooks, push: () => pushHooks,
    questEvent: (p, username, kind) => questEvent(p, username, kind, null, questFlags(Date.now(), false))
});

if (process.env.SG_TEST) { global.__socialHooks = socialHooks; global.__actives = activePlayers; } // a tesztekhez
qrHooks = require('./qrstickers').setup({ app, PlayerModel, Admin, reward: socialHooks.reward, activePlayers, haversine: SurvivalBuildings.haversine,
    emitTo: (n, ev, d) => { const e = activePlayers[n]; if (e) io.to(e.socketId).emit(ev, d); } });
partnerHooks = require('./partners').setup({ app, io, BuildingModel, Admin, itemDatabase, activePlayers, haversine: SurvivalBuildings.haversine,
    forgetBuilding: (id) => { buildingCache.delete(id); missingBuildings.delete(id); } });
pvpHooks = require('./pvp').setup({
    io, PlayerModel, activePlayers, Admin, itemDatabase, withPlayer, sendPlayerState, playerStats, grantXp, seasonAdd, pushItem, canAddItem,
    CombatEngine: Combat, SurvivalStats, Skills: SurvivalSkills, haversine: SurvivalBuildings.haversine, distanceToBuilding: SurvivalBuildings.distanceToBuilding,
    shelterRange: SurvivalShelter.RANGE_METERS, positionMaxAgeMs: config.POSITION_MAX_AGE_SECONDS * 1000,
    notify: (n, title, body) => { if (pushHooks && !activePlayers[n]) pushHooks.notifyUser(n, { title, body, url: '/', tag: 'pvp' }).catch(() => { }); },
    myTeamId: (n) => socialHooks.teams.myTeamId(n),
    squareAt: pvpSquareAt,
    onFight: (a, d) => { if (partyHooks) { partyHooks.fightAlert(d, `tűzharc ${a} ellen`); partyHooks.fightAlert(a, `tűzharc ${d} ellen`); } }, // v0.1.177
    partnerZoneAt: (pos) => (partnerHooks ? partnerHooks.zoneAt(pos) : null), // partnerhelyek zónája (v0.1.51)
    beforeDrop: (p) => (servicesHooks ? servicesHooks.insuranceOnDeath(p) : null), // biztosítás (v0.1.60)
    serviceZoneAt: async (pos) => { // bank és kereskedő körül (v0.1.53); ha a környék még nincs betöltve, előbb betöltjük (v0.1.55)
        if (!marketHooks || !pos || pos.lat === null || pos.lat === undefined) return null;
        const ids = SurvivalBuildings.cellsAround(pos.lat, pos.lng, 1);
        if (ids.some(id => !cellCache.has(id))) {
            try { await Promise.race([getCells(ids), new Promise(r => setTimeout(r, 4000))]); } catch (e) { /* ha nem érhető el, a meglévővel számolunk */ }
        }
        return marketHooks.serviceZoneAt(pos);
    },
    shelfMs: (key) => shelfMs(key),
    butcher: (name, key) => withPlayer(name, (p) => { if (p.dead || p.combat) return { save: false, error: 'Most ezt nem teheted.' }; const r = butcherCarcass(p, key); if (r.error) return { save: false, error: r.error }; questEvent(p, name, 'skin', { trophy: !!r.trophy }, questFlags(Date.now(), false)); bumpStat(p, 'carcassesSkinned'); return r; }), // tetem feldarabolása a földön (v0.1.55)
    random: process.env.SG_TEST ? () => (global.__pvpRandom ? global.__pvpRandom() : Math.random()) : Math.random
});
if (process.env.SG_TEST) global.__pvpHooks = pvpHooks;
// v0.1.177: PARTY (ideiglenes 2–4 fős csoport)
partyHooks = require('./party').setup({
    io, activePlayers, haversine: SurvivalBuildings.haversine, sendNearby, walkieMeters: config.WALKIE_METERS,
    linkBetween: Admin.linkBetween,
    notify: (n, title, body) => { if (pushHooks) pushHooks.notifyUser(n, { title, body, url: '/', tag: 'team' }).catch(() => { }); }
});
if (process.env.SG_TEST) global.__partyHooks = partyHooks;
// v0.1.179: NAVIGÁCIÓ (koordináta-jelölők, nyomkövető-kódok)
naviHooks = require('./navi').setup({ io, activePlayers, haversine: SurvivalBuildings.haversine, sendNearby,
    onPins: (n) => { if (redzoneHooks && redzoneHooks.sendTo) redzoneHooks.sendTo(n); } });
if (process.env.SG_TEST) global.__naviHooks = naviHooks;
// v0.1.179: KÖZÖS HARC – a partytárs besegíthet egy sima harcba
coopHooks = require('./coop').setup({ io, activePlayers, withPlayer, sendPlayerState, itemDatabase, Combat, wearEquipment, wearGearOnHit, addItem, grantXp, partyHooks,
    logEvent: (ev, who, data) => { try { Admin.logEvent(ev, who, data); } catch (e) { /* */ } } });
if (process.env.SG_TEST) global.__coopHooks = coopHooks;
// v0.1.213: MENEDÉK-BETÖRÉS
raidHooks = require('./raids').setup({
    io, activePlayers, withPlayer, sendPlayerState, itemDatabase, Shelter: SurvivalShelter, shelterIndex, updateShelterIndex,
    distanceToBuilding: SurvivalBuildings.distanceToBuilding, canAddItem, pushItem, isStackable, removeItem, countItem, addFatigue, wearEquipment,
    myTeamId: (n) => (socialHooks && socialHooks.teams ? socialHooks.teams.myTeamId(n) : null),
    isStaff: (n) => (Admin.isStaffName ? Admin.isStaffName(n) : false),
    inFight: (n) => !!((pvpHooks && pvpHooks.inFight(n)) || (redzoneHooks && redzoneHooks.inBossFight && redzoneHooks.inBossFight(n))),
    notifyPush: (n, title, body) => { if (pushHooks) pushHooks.notifyUser(n, { title, body, url: '/', tag: 'raid' }).catch(() => { }); },
    queueNotice, positionMaxAgeMs: config.POSITION_MAX_AGE_SECONDS * 1000,
    pvpStart: (a, d, o) => (pvpHooks ? pvpHooks.start(a, d, o) : { error: 'Most nem lehet.' }),
    raidTrust: (me, owner) => raidTrust(me, owner), // v0.1.232
    computeStats: (p) => SurvivalStats.computeStats(p, itemDatabase), weaponInfo: (p) => Combat.weaponInfo(p, itemDatabase, 'weapon'), Guard: SurvivalGuard, stashPut: (sh, slot) => stashPut(sh, slot),
    logEvent: (ev, who, data) => { try { Admin.logEvent(ev, who, data); } catch (e) { /* */ } }
});
if (process.env.SG_TEST) global.__raidHooks = raidHooks;
// v0.1.232: PORTYA
const gpsSuspect = (u) => { const now = Date.now(); return now - (gpsFakeAt.get(u) || 0) < 30 * 60000 || now - (gpsJumpAt.get(u) || 0) < 30 * 60000 || fakeLike(gpsStats.get(u)); };
portyaHooks = require('./portya').setup({
    io, activePlayers, withPlayer: (u, fn) => actionCtx.run({ act: 'portya' }, () => withPlayer(u, fn)), sendPlayerState, itemDatabase, giveItem, removeItem, countItem, grantXp, queueNotice, suspect: gpsSuspect, distance: distanceMeters, SettingModel: Admin.models && Admin.models.SettingModel, mates: (u) => (partyHooks && partyHooks.mates ? partyHooks.mates(u) : []),
    logEvent: (ev, who, data) => { try { Admin.logEvent(ev, who, data); } catch (e) { /* */ } }
});
if (process.env.SG_TEST) global.__portyaHooks = portyaHooks;
// v0.1.178: VÖRÖS ZÓNÁK
redzoneHooks = require('./redzone').setup({
    io, activePlayers, withPlayer, sendPlayerState, haversine: SurvivalBuildings.haversine, itemDatabase, Combat, SurvivalStats, grantXp, addFatigue, bumpStat,
    addItem, wearEquipment, wearGearOnHit, shelterIndex, SettingModel: Admin.models && Admin.models.SettingModel,
    isStaff: (n) => (Admin.isStaffName ? Admin.isStaffName(n) : false),
    logEvent: (ev, who, data) => { try { Admin.logEvent(ev, who, data); } catch (e) { /* */ } },
    notifyPush: (n, title, body) => { if (pushHooks) pushHooks.notifyUser(n, { title, body, url: '/', tag: 'zone' }).catch(() => { }); },
    discordPost: (title, text) => require('./deploy').discordPost(title, text, 'events'), // v0.1.256: események külön csatornába
    radioPost: (from, text) => (socialHooks && socialHooks.radio && socialHooks.radio.advert ? socialHooks.radio.advert(from, text, { toast: false }) : null), // v0.1.179
    zoneSeen: (n, z) => !!(naviHooks && naviHooks.pinSees(n, z)), // v0.1.179: koordinátával bejelölte
    placeName: async (lat, lng) => { // a legközelebbi település neve (Discordhoz, értesítéshez)
        try { // v0.1.179: előbb a már betöltött településlista (a fák adatbázisa), csak utána az Overpass
            const near = (await treesNear(lat, lng, true)).filter(t => t && t.name && /^(city|town|village)$/.test(String(t.place || '')))
                .map(t => ({ n: t.name, d: SurvivalBuildings.haversine(lat, lng, t.lat, t.lng) })).filter(x => Number.isFinite(x.d)).sort((a, b) => a.d - b.d)[0];
            if (near) return near.n;
        } catch (e) { /* jöhet az Overpass */ }
        try {
            const j = await overpassQuery(`[out:json][timeout:10];node(around:6000,${lat.toFixed(5)},${lng.toFixed(5)})[place~"^(city|town|village)$"];out 20;`, 12000);
            const pl = (j.elements || []).filter(e => e.tags && e.tags.name).map(e => ({ n: e.tags.name, d: SurvivalBuildings.haversine(lat, lng, e.lat, e.lon) })).sort((a, b) => a.d - b.d)[0];
            return pl ? pl.n : '';
        } catch (e) { return ''; }
    },
    partyMates: (n) => (partyHooks ? partyHooks.mates(n) : []),
    dropBag: (owner, pos, items) => { if (pvpHooks && pvpHooks.dropBag) pvpHooks.dropBag(owner, 0, pos, items, 'boss').catch(err => console.error('Zsák hiba:', err.message)); }
});
if (process.env.SG_TEST) global.__redzoneHooks = redzoneHooks;
marketHooks = require('./market').setup({
    npcEvent: (p, u, kind, data) => { try { return npcHooks ? npcHooks.onEvent(p, u, kind, data) : false; } catch (e) { return false; } }, // v0.2: bankba vitt csomag
    io, activePlayers, itemDatabase, withPlayer, sendPlayerState, getBuilding, SurvivalBuildings, canAddItem, pushItem, giveItem,
    maxHp: (p) => playerStats(p).maxHp,
    notify: (n, title, body) => { if (pushHooks) pushHooks.notifyUser(n, { title, body, url: '/', tag: 'bank' }).catch(() => { }); },
    cellBuildings: (id) => { const c = cellCache.get(id); return c ? c.buildings : null; },
    positionMaxAgeMs: config.POSITION_MAX_AGE_SECONDS * 1000,
    inFight: (n) => !!(pvpHooks && pvpHooks.inFight(n)),
    dropBag: (owner, money, pos, items, kind) => pvpHooks.dropBag(owner, money, pos, items, kind),
    announce: (text) => (socialHooks && socialHooks.radio && socialHooks.radio.advert ? socialHooks.radio.advert('Zóna Láda', text, { toast: true }) : null),
    announceAs: (title, text) => (socialHooks && socialHooks.radio && socialHooks.radio.advert ? socialHooks.radio.advert(title, text, { toast: true }) : null), // v0.1.144: Zsibárus vásárnap
    queueNotice,
    log: (ev, who, data) => { try { Admin.logEvent(ev, who, data); } catch (e) { /* napló nélkül is megy */ } },
    teamPrice,
    lockBuilding: (id, who, now, until) => lockBuilding(id, who, now, until), currentLock: (id) => currentLock(id), // v0.1.161: ATM feltörés
    playerStats: (p) => playerStats(p),
    // v0.1.167: távoli csere – barátok (elfogadott) vagy csapattársak
    linked: async (a, b) => {
        const us = await PlayerModel.find({ username: { $in: [a, b] } }, { username: 1, team: 1 }).lean();
        if (us.length === 2 && us[0].team && String(us[0].team) === String(us[1].team)) return true;
        const F = mongoose.models.SurvivalFriend; if (!F) return false;
        const f = await F.findOne({ _id: [a, b].sort().join('|') }).lean();
        return !!(f && f.status === 'ok');
    },
    atShelterOf: (p, name) => { if (!p.shelter) return 'Nincs menedéked. A csomagokat bármelyik kereskedőnél is átveheted (Zsibárus → Csomagjaim).'; const r = atShelter(activePlayers[name], p.shelter); return r.error || null; }
});
if (process.env.SG_TEST) global.__marketHooks = marketHooks;
servicesHooks = require('./services').setup({
    queueNotice, // v0.1.174: lottóeredmény a játékban is
    countItem: (p, k) => countItem(p, k), // v0.1.236: csapdák kopása
    io, activePlayers, itemDatabase, withPlayer, sendPlayerState, getBuilding, SurvivalBuildings, canAddItem, pushItem, removeItem,
    sortInventory: (inv, mode) => sortInventory(inv, mode), isStackable: (k) => isStackable(k), sortModes: SORT_MODES, // v0.1.159
    cellBuildings: (id) => { const c = cellCache.get(id); return c ? c.buildings : null; },
    positionMaxAgeMs: config.POSITION_MAX_AGE_SECONDS * 1000,
    notify: (n, title, body) => { if (pushHooks) pushHooks.notifyUser(n, { title, body, url: '/', tag: 'lotto' }).catch(() => { }); },
    shelfMs: (key) => shelfMs(key),
    nearestWater: async (e) => { const nat = await naturePointsAround(e.lat, e.lng); let best = null, bd = Infinity; for (const pt of nat.water) { const d = distanceMeters(e, { lat: pt[0], lng: pt[1] }); if (d < bd) { bd = d; best = pt; } } return best ? { lat: best[0], lng: best[1], dist: bd } : null; },
    dropBag: (owner, money, pos, items, kind) => pvpHooks.dropBag(owner, money, pos, items, kind),
    advert: (from, text, opts) => (socialHooks && socialHooks.radio && socialHooks.radio.advert ? socialHooks.radio.advert(from, text, opts) : Promise.resolve(null)),
    log: (ev, who, data) => { try { Admin.logEvent(ev, who, data); } catch (e) { /* napló nélkül is megy */ } },
    teamPrice
});
if (process.env.SG_TEST) global.__servicesHooks = servicesHooks;
npcHooks = require('./npcs-server').setup({ // NPC-k és megbízásaik (v0.1.110)
    withPlayer, getBuilding, activePlayers, itemDatabase, SurvivalBuildings, sendPlayerState, countItem, removeItem, addItem, giveItem, grantXp, queueNotice, distanceMeters,
    capacityMessages: CAPACITY_MESSAGES, positionMaxAgeMs: config.POSITION_MAX_AGE_SECONDS * 1000, streetPointsAround, offsetPoint,
    log: (ev, who, data) => { try { Admin.logEvent(ev, who, data); } catch (e) { /* napló nélkül is megy */ } },
    // v0.1.134: láda kulcs ajándékba (csak akinek a prémium rész elérhető); igaz, ha jóváírtuk
    giveKey: (u, key, note) => { const a = activePlayers[u]; if (!premiumHooks || !a || !premiumHooks.enabledFor(a.role)) return false; premiumHooks.grantKey(u, key, note).catch(() => { }); return true; }
});
if (process.env.SG_TEST) global.__npcHooks = npcHooks;

// Nyilvános fa-lista (bejelentkezés nélkül, megosztható): a stáb díszei nem számítanak bele
app.get('/api/public/trees', async (req, res) => {
    try {
        const all = (await TreeModel.find({ points: { $gt: 0 }, place: { $in: SurvivalWinter.TREE_TYPES } }).lean()).filter(treeOk);
        const rows = all.map(t => {
            const pts = Object.entries(t.contributors || {}).filter(([n]) => !Admin.isStaffName(n)).reduce((a, [, v]) => a + (Number(v) || 0), 0);
            const people = Object.keys(t.contributors || {}).filter(n => !Admin.isStaffName(n)).length;
            return { name: t.name, place: t.place, points: pts, people, stage: SurvivalWinter.stageOf(pts, t.place) };
        }).filter(t => t.points > 0).sort((a, b) => b.points - a.points);
        res.json({ success: true, active: SurvivalWinter.active(Date.now(), false), start: SurvivalWinter.START, end: SurvivalWinter.END, total: rows.length, points: rows.reduce((a, t) => a + t.points, 0), top: rows.slice(0, 50) });
    } catch (e) { res.status(500).json({ success: false }); }
});
app.get('/fak', (req, res) => res.sendFile(path.join(__dirname, 'public', 'fak.html')));

premiumHooks = Premium.setup({
    app, io, PlayerModel, activePlayers, adminHooks, withPlayer, sendPlayerState,
    usernameValid: (n) => USERNAME_RE.test(n), lootMultiplier: Admin.lootMultiplier,
    // v0.1.129: festék-utalvány beváltása – a tárgy a hátizsákba (ha nem fér el, a vésztárolóba)
    giveItemTo: async (name, key, from) => {
        const r = await withPlayer(name, (p) => { if (p.dead) return { save: false, error: 'Halottként nem válthatsz be semmit.' }; const where = giveItem(p, key, 1, from, name); if (!where) return { save: false, error: 'Nincs hely se nálad, se a vésztárolóban.' }; return { where }; });
        if (!r) return { error: 'Most nem sikerült.' };
        if (r.result && r.result.error) return { error: r.result.error };
        sendPlayerState(name, r.p);
        return { where: r.result.where };
    }
});

// Szezonzárás: indulás után és óránként megnézi, ki kell-e osztani az előző hónap jutalmait
// v0.1.150: EGYÜTT MOZGÓ fiókok mintavétele (3 percenként): 25 m-en belül egymáshoz, és mindketten legalább 60 m-t mozogtak
const coPrev = new Map();
function coMoveSample() {
    const now = Date.now(), list = [], spots = [];
    Object.values(activePlayers).forEach(e => {
        if (!e || e.lat === null || !e.positionAt || now - e.positionAt > 5 * 60000) return;
        spots.push({ u: e.username, lat: e.lat, lng: e.lng }); // v0.1.179: helyszínek a több fiók szűréséhez
        const prev = coPrev.get(e.username); coPrev.set(e.username, { lat: e.lat, lng: e.lng, t: now });
        const moved = prev && now - prev.t < 10 * 60000 ? distanceMeters(prev, e) : 0;
        if (moved >= 60) list.push({ u: e.username, lat: e.lat, lng: e.lng, moved });
    });
    const pairs = [];
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        if (distanceMeters(list[i], list[j]) <= 25) pairs.push({ a: list[i].u, b: list[j].u, km: Math.min(list[i].moved, list[j].moved) / 1000 });
    }
    if (pairs.length) Admin.noteCoMove(pairs);
    if (spots.length) Admin.noteSpots(spots);
    if (coPrev.size > 5000) coPrev.clear();
}
if (!process.env.SG_NO_TIMERS) {
    setInterval(coMoveSample, 3 * 60000);
    // v0.2: a Fagyos Csend vége (jan. 7.): dobogó, jutalmak, emlékfa
    setTimeout(() => winterEnd.closeIfNeeded().catch(e => console.error('Téli zárás hiba:', e.message)), 40000);
    setInterval(() => winterEnd.closeIfNeeded().catch(e => console.error('Téli zárás hiba:', e.message)), 3600000);
    setTimeout(() => seasonCloseIfNeeded().catch(e => console.error('Szezonzárás hiba:', e.message)), 30000);
    setInterval(() => seasonCloseIfNeeded().catch(e => console.error('Szezonzárás hiba:', e.message)), 3600000);
}

// ===== ÉJFÉLI FRISSÍTÉS (v0.1.36) =====
// A frissítés napközben csak a GitHubra kerül fel; a szerveren a cron éjfélkor húzza le és indítja újra
// (scripts/ejfeli-frissites.sh). Ha van várakozó frissítés, este szólunk a játékosoknak.
function checkPendingUpdate(cb) {
    const { execFile } = require('child_process');
    execFile('git', ['fetch', '-q', 'origin', 'main'], { cwd: __dirname, timeout: 30000 }, (err) => {
        if (err) return cb(0);
        execFile('git', ['rev-list', '--count', 'HEAD..origin/main'], { cwd: __dirname, timeout: 10000 }, (e2, out) => cb(e2 ? 0 : parseInt(out, 10) || 0));
    });
}
const updateWarned = new Set();
setInterval(() => {
    const hm = new Intl.DateTimeFormat('hu-HU', { timeZone: 'Europe/Budapest', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
    const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Budapest' }).format(new Date());
    const minutesLeft = { '23:30': 30, '23:50': 10, '23:58': 2 }[hm];
    if (!minutesLeft || updateWarned.has(day + hm)) return;
    updateWarned.add(day + hm);
    checkPendingUpdate((n) => { if (n > 0) io.emit('update_notice', { minutes: minutesLeft }); });
}, 20000);

// Szilveszter éjfél: mindenkinél indul a tűzijáték (v0.1.35)
(function scheduleNewYear() {
    const left = SurvivalNewYear.MIDNIGHT - Date.now();
    if (left > 0 && left < 2147483000) setTimeout(() => { io.emit('newyear_start'); console.log('🎆 Boldog új évet!'); }, left);
})();

server.listen(config.PORT, () => {
    console.log(`🚀 Survival GO fut.`);
});
