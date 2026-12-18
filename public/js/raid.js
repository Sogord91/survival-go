// raid.js – MENEDÉK-BETÖRÉS (v0.1.213): közös szabályok a kliensnek és a szervernek.
// • Csak szombaton és vasárnap 11:00–18:00 között (budapesti idő), a menedék mellett állva.
// • A betörő bontja a falat és a barikádot (szerkezeti pont). Kézzel lassú, bontószerszámmal gyorsabb, robbanóanyaggal egy csapásra sokat.
// • Ha a szerkezeti pont elfogy, a menedék egy ideig nyitva áll: aki bontott, bármit kivihet, ami a táskájába fér.
// • Riasztó nélkül a tulajdonos csak utólag, a naplóból tudja meg. Riasztóval azonnal értesítést kap (ő és a lakótársai is).
// • Egy menedék hétvégénként egyszer törhető fel; a csapattárs és a lakótárs nem törhet be.
// • A kár megmarad, amíg a tulajdonos anyagból meg nem javítja.
(function (root) {
    const TZ = 'Europe/Budapest';
    const WINDOW = { days: [6, 0], fromHour: 11, toHour: 18 };
    const HIT_MS = 8000;                 // ennyi időnként lehet ütni (bontani)
    const BREACH_MS = 10 * 60000;        // ennyi ideig áll nyitva a feltört menedék
    const MIN_LEVEL = 5;                 // mint a PvP-nél
    const HAND = 3;                      // puszta kézzel
    // bontószerszámok (a tárgy alapkulcsa → sebzés ütésenként); a tárgynak nálad kell lennie (táska vagy kézben)
    const TOOLS = { sledgehammer: 16, pickaxe: 14, axe: 12, crowbar: 10, bolt_cutters: 6, tin_snips: 6, shovel: 5 };
    // robbanóanyag: egyszer használatos, egy csapásra ennyit bont
    const BLASTS = { c4_charge: { dmg: 500, needs: 'detonator' }, pipe_bomb: { dmg: 200 }, frag_grenade: { dmg: 60 } };
    const REPAIR_STEP = 50;              // egy javítás ennyi szerkezeti pontot ad vissza
    // a javítás anyaga a fal szintje szerint (1: deszkafal, 2: fémfal)
    const REPAIR_REQ = { 1: { wall_planks: 1, nails: 2 }, 2: { corrugated_sheet: 1, rusty_bolts: 2 } };

    const DTF = (typeof Intl !== 'undefined') ? new Intl.DateTimeFormat('en-GB', { timeZone: TZ, weekday: 'short', hour: '2-digit', hour12: false }) : null;
    const WD = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    function budapestParts(ms) {
        if (!DTF) { const d = new Date(ms); return { day: d.getDay(), hour: d.getHours() }; }
        const parts = DTF.formatToParts(new Date(ms));
        const wd = (parts.find(p => p.type === 'weekday') || {}).value, h = (parts.find(p => p.type === 'hour') || {}).value;
        return { day: WD[wd], hour: Number(h) % 24 };
    }
    function isRaidTime(ms) { const t = budapestParts(ms || Date.now()); return WINDOW.days.includes(t.day) && t.hour >= WINDOW.fromHour && t.hour < WINDOW.toHour; }
    // a hétvége kulcsa (a szombat dátuma), hogy egy menedéket hétvégénként csak egyszer lehessen feltörni
    function weekendKey(ms) {
        const d = new Date(new Intl.DateTimeFormat('sv-SE', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms || Date.now())) + 'T12:00:00Z');
        const back = (d.getUTCDay() + 1) % 7; // szombat: 0, vasárnap: 1, …
        d.setUTCDate(d.getUTCDate() - back);
        return d.toISOString().slice(0, 10);
    }
    const baseKey = (k) => String(k || '').replace(/__p\d+$/, '').replace(/^dr_/, '');
    function toolDmg(key) { return TOOLS[baseKey(key)] || 0; }
    function maxHp(shelter, Shelter) { return Shelter.structureHp(shelter); }
    function curHp(shelter, Shelter) { return Math.max(0, maxHp(shelter, Shelter) - Math.max(0, Math.floor((shelter && shelter.dmg) || 0))); }
    function repairReq(shelter) { const w = (shelter && shelter.levels && shelter.levels.wall) || 0; return REPAIR_REQ[Math.min(2, Math.max(1, w))]; }

    const api = { WINDOW, HIT_MS, BREACH_MS, MIN_LEVEL, HAND, TOOLS, BLASTS, REPAIR_STEP, REPAIR_REQ, isRaidTime, weekendKey, baseKey, toolDmg, maxHp, curHp, repairReq };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') window.SurvivalRaid = api;
})(this);
