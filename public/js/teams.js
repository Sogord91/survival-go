// teams.js – CSAPATOK közös szabályai (v0.1.22), a szerver és a kliens is ezt használja.
// Címer (jelkép + szín + forma), heti csapatküldetések, szerepek, csatlakozási módok.
(function (root) {
    'use strict';

    const MAX = 15, MIN_LEVEL = 3;
    // Címer: előre megadott jelképekből (nincs képfeltöltés, így nincs mit moderálni)
    const ICONS = ['☢️', '🐺', '🦅', '🐻', '🦊', '🐍', '🦂', '🕷️', '💀', '🔥', '⚡', '❄️', '🌲', '⛰️', '🌙', '☀️', '⚔️', '🛡️', '🏹', '🔧', '🪓', '🎯', '👁️', '🦉', '🐗', '🦌', '🐝', '⚓', '👑', '🏴', '🍀', '💎'];
    const COLORS = ['#7d8f3a', '#4f7a3a', '#3a7a6e', '#3a5f8f', '#5a4a8f', '#8f3a5f', '#a33a2a', '#b8662a', '#c9a227', '#6b6b6b', '#2a2e20', '#8a6a4a'];
    const SHAPES = [{ key: 'shield', name: 'Pajzs' }, { key: 'circle', name: 'Kör' }, { key: 'hex', name: 'Hatszög' }, { key: 'diamond', name: 'Rombusz' }];
    const MODES = [
        { key: 'open', name: 'Nyitott', desc: 'Bárki azonnal beléphet, aki eléri a minimum szintet.' },
        { key: 'request', name: 'Jelentkezéssel', desc: 'Jelentkezni lehet, a vezető vagy a helyettes fogadja el.' },
        { key: 'invite', name: 'Zárt', desc: 'Csak meghívóval lehet belépni.' }
    ];
    const ROLES = { owner: '👑 Vezető', officer: '⭐ Helyettes', member: 'Tag' };

    // Heti csapatküldetések: mindig van közös séta + 2 a többi közül (csapatonként és hetente más).
    // A cél a tagok számával nő (legalább 2 főre számolva, legfeljebb 10 főig).
    const QUESTS = {
        walk: { icon: '🚶', title: 'Közös séta', unit: 'km', per: 18000, div: 1000, reward: { money: 150, xp: 250 }, desc: 'Gyalogoljatok együtt' },
        loot: { icon: '🏚️', title: 'Közös kutatás', unit: 'épület', per: 50, reward: { money: 100, xp: 150 }, desc: 'Kutassatok át épületeket' },
        win: { icon: '⚔️', title: 'Közös harc', unit: 'győzelem', per: 40, reward: { money: 100, xp: 150 }, desc: 'Győzzetek le ellenségeket' },
        cells: { icon: '🗺️', title: 'Közös felfedezés', unit: 'új terület', per: 30, reward: { money: 100, xp: 150 }, desc: 'Fedezzetek fel új területeket' },
        craft: { icon: '🔨', title: 'Közös műhely', unit: 'barkácsolás', per: 15, reward: { money: 100, xp: 150 }, desc: 'Barkácsoljatok tárgyakat' },
        quests: { icon: '📜', title: 'Szorgos csapat', unit: 'küldetés', per: 15, reward: { money: 100, xp: 150 }, desc: 'Teljesítsetek egyéni küldetéseket' },
        // v0.1.226: új csapatküldetések (2026.12.21-i héttől)
        hunt: { icon: '🦌', title: 'Közös vadászat', unit: 'vad', per: 4, reward: { money: 100, xp: 150 }, desc: 'Ejtsetek el vadat' },
        fish: { icon: '🐟', title: 'Halászverseny', unit: 'hal', per: 5, reward: { money: 100, xp: 150 }, desc: 'Fogjatok halat' },
        herb: { icon: '🌿', title: 'Gyűjtögetők', unit: 'növény', per: 12, reward: { money: 100, xp: 150 }, desc: 'Gyűjtsetek gyógynövényt' },
        tree: { icon: '🪓', title: 'Favágók', unit: 'fa', per: 6, reward: { money: 100, xp: 150 }, desc: 'Vágjatok ki fákat' },
        cook: { icon: '🍲', title: 'Közös konyha', unit: 'étel', per: 6, reward: { money: 100, xp: 150 }, desc: 'Főzzetek ételt a konyhában' }
    };
    const POOL_OLD = ['loot', 'win', 'cells', 'craft', 'quests'];
    const POOL = ['loot', 'win', 'cells', 'craft', 'quests', 'hunt', 'fish', 'herb', 'tree', 'cook'];
    const NEW_FROM = '2026-12-21'; // az új küldetések ettől a héttől sorsolódnak (a futó hét nem változik)
    const ALL_BONUS = { money: 200, xp: 300 };
    const BANK_QUEST = 50, BANK_ALL = 100; // ennyi kerül a csapatkasszába egy kész csapatküldetésért / mind a háromért

    function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
    function questKinds(teamId, week) {
        const pool = (String(week) >= NEW_FROM ? POOL : POOL_OLD).slice(); let h = hash(String(teamId) + '|' + String(week));
        const out = ['walk'];
        for (let i = 0; i < 2; i++) { const j = h % pool.length; out.push(pool.splice(j, 1)[0]); h = Math.floor(h / 7) + 13; }
        return out;
    }
    // a cél legalább 3 főre számol (egyedül nem fér bele egy hétbe), és minden taggal nő (15 főig)
    const MIN_SIZE = 3, MAX_SIZE = MAX;
    function target(kind, members) { const d = QUESTS[kind]; return d.per * Math.min(MAX_SIZE, Math.max(MIN_SIZE, members || 1)); }
    // csapatmunka: egy küldetés csak akkor teljesül, ha legalább ennyi különböző tag segített benne
    // 2 fő: mindkettő · 3–9 fő: 3 · 10–12 fő: 4 · 13–15 fő: 5 (a tagok harmada, legalább 3)
    function helpersNeeded(members) { return members <= 2 ? 2 : Math.max(3, Math.ceil(members / 3)); }

    function normEmblem(e) {
        const x = e && typeof e === 'object' ? e : {};
        return {
            icon: ICONS.includes(x.icon) ? x.icon : ICONS[0],
            color: COLORS.includes(x.color) ? x.color : COLORS[0],
            shape: SHAPES.some(s => s.key === x.shape) ? x.shape : 'shield'
        };
    }

    const api = { MAX, MIN_LEVEL, ICONS, COLORS, SHAPES, MODES, ROLES, QUESTS, POOL, ALL_BONUS, BANK_QUEST, BANK_ALL, MIN_SIZE, MAX_SIZE, questKinds, target, helpersNeeded, normEmblem, hash };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.SurvivalTeams = api;
})(typeof window !== 'undefined' ? window : globalThis);
