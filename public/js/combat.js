// combat.js – HARC A SZÖRNYEK, BANDITÁK ÉS ÁLLATOK ELLEN (kliens)
// v0.1.137: az új, teljes képernyős harcablak (js/battle.js) hajtja meg. A szerver lépésenként küldi az eseményeket
// (találat, kritikus, kitérés, gyógyítás, dobás, égés, menekülés), ezeket a battle.js animálja és hangosítja.

let shownCombatKey = null;
let combatEndWaited = false;
let combatAwaiting = false, combatAwaitTimer = null;
let BTL = null, combatLastFoe = '';
function combatBattle() {
    if (BTL) return BTL;
    const root = document.getElementById('combat-modal');
    if (!root || !window.SGBattle) return null;
    BTL = SGBattle.create(root);
    return BTL;
}
// a halál-képernyő ezt kérdezi: mennyi van még hátra a harc animációjából
window.combatAnimLeft = function () { return BTL && BTL.isOpen() ? BTL.busyMs() + (combatAwaiting ? 600 : 0) : 0; };

// a harcnapló színei (a régi Tailwind-osztályokból) → a feed színei
function combatCls(cls) {
    cls = cls || '';
    if (/red/.test(cls)) return 'r'; if (/emerald|green/.test(cls)) return 'g'; if (/sky|blue/.test(cls)) return 'b';
    if (/orange/.test(cls)) return 'o'; if (/yellow|amber/.test(cls)) return 'y'; return '';
}
function combatLogAppend(text, colorClass) {
    const B = combatBattle(); if (!B || !text) return;
    B.feed(String(text).replace(/^\[(Harc|Vadászat)\]\s*/, ''), combatCls(colorClass));
}

function combatKicker(c) {
    if (c.hunt) return 'VADÁSZAT · BECSERKÉSZTED';
    if (c.guard) return 'A HULLAZSÁKOD ŐRE';
    if (c.enemy && c.enemy.mimic) return 'UTÁNZÓ · A TE EREDET MÁSOLJA'; // v0.2
    const place = String(c.buildingName || '').trim();
    return `${place ? place.toUpperCase() : 'AZ UTCÁN'} · RÁD TÁMADT`;
}

function syncCombatUI() {
    const B = combatBattle();
    if (!B) return;
    const combat = player.combat;

    if (!combat || player.dead) {
        // a harc vége: előbb lejátsszuk az utolsó csapásokat (a combat_result a player_state után érkezik)
        if (shownCombatKey && B.isOpen()) {
            const left = B.busyMs();
            if (combatAwaiting || left > 0) { setTimeout(syncCombatUI, Math.max(200, left + 60)); return; }
            if (!combatEndWaited) { combatEndWaited = true; setTimeout(syncCombatUI, 300); return; }
        }
        combatEndWaited = false;
        if (B.isOpen()) B.close();
        const hm = document.getElementById('combat-heal-modal'); if (hm) hm.classList.add('hidden');
        shownCombatKey = null;
        return;
    }
    combatEndWaited = false;

    const enemy = combat.enemy || {};
    const key = `${combat.buildingId}:${combat.startedAt}`;
    const hpMe = { hp: player.hp ?? 100, max: player.maxHp || 100 }, hpFoe = { hp: Math.max(0, enemy.hp), max: enemy.maxHp || enemy.hp || 1 };
    // v0.1.236: „vakharc” – ha a harc még tart, de a jelenet már lezárult (elmosott, sötét kép a menekülés/vég után) vagy be van zárva,
    // a harcot tisztán újranyitjuk
    if (shownCombatKey === key && (!B.isOpen() || (B.ended && B.ended())) && B.busyMs() === 0 && !combatAwaiting) shownCombatKey = null;
    if (shownCombatKey !== key) {
        shownCombatKey = key;
        if (typeof closeItemSheet === 'function') try { closeItemSheet(); } catch (e) { /* */ } // v0.1.179: a harc előtt nyitva hagyott tárgylap ne zavarjon
        combatAwaiting = false; combatLastFoe = enemy.name || '';
        const known = /^[a-z_]{1,32}$/.test(enemy.key || '');
        B.open({
            foe: { name: enemy.name, lvl: enemy.lvl, key: enemy.key, img: known ? `/images/enemies/${enemy.key}.webp` : null, emoji: enemy.avatar },
            me: { name: player.username, avatar: player.avatar },
            mode: combat.hunt ? 'hunt' : combat.guard ? 'guard' : 'pve',
            kicker: combatKicker(combat),
            intro: combat.hunt ? 'BECSERKÉSZTED' : combat.guard ? 'ŐRZI A ZSÁKOD!' : 'RÁD TÁMADT!',
            introCls: combat.hunt ? 'cool' : 'bad',
            introSfx: combat.hunt ? 'dodge' : 'crit',
            hpMe, hpFoe
        });
        combatLogAppend(combat.hunt ? `Becserkészted: ${enemy.name}. Ejtsd el, vagy engedd el!` : `${enemy.name} támadt rád${combat.buildingName ? ' itt: ' + combat.buildingName : ''}. Harcolj vagy menekülj!`, 'text-amber-400');
    } else B.setHp(hpMe, hpFoe);
    renderCombatControls();
}

const COMBAT_SLOTS = ['weapon', 'secondary', 'melee'];

function attackButtonLabel(slot) {
    const parts = attackButtonParts(slot);
    return parts ? parts.name + (parts.ammo ? ' ' + parts.ammo : '') : '';
}

// A fegyverkártya adatai: név, kép, lőszer, típus
function attackButtonParts(slot) {
    const weapon = player.equipment && itemDatabase[player.equipment[slot]];
    if (!weapon) return slot === 'melee' ? { name: 'Puszta kéz', ammo: '', cat: 'ÖKÖL', fist: true } : null;
    let ammo = '', count = null;
    if (weapon.reqAmmo) {
        count = player.inventory.filter(s => s.key === weapon.reqAmmo).reduce((sum, s) => sum + s.count, 0);
        ammo = count > 0 ? `(${count})` : '(nincs lőszer)';
    }
    const c = window.SGBattle ? SGBattle.weaponCat(weapon.name) : '';
    const cat = { pistol: 'PISZTOLY', rifle: 'LŐFEGYVER', shotgun: 'SÖRÉTES', sniper: 'MESTERLÖVÉSZ', blade: 'PENGE', blunt: 'ZÚZÓ', fist: 'ÖKÖL' }[c] || 'FEGYVER';
    if (SurvivalStats.isBroken(player, slot)) return { name: weapon.name, img: weapon.img, ammo: '(tönkrement)', count, cat: 'TÖNKREMENT', broken: true };
    return { name: weapon.name, img: weapon.img, src: typeof itemSkinInfo === 'function' ? itemSkinInfo(weapon).src : null, ammo, count, cat };
}
function combatShortName(n) { n = String(n || ''); if (n.length <= 13) return n; const w = n.split(/\s+/); return w[0].length >= 4 ? w[0] : w.slice(0, 2).join(' '); }
function combatEsc(s) { return typeof escapeAttr === 'function' ? escapeAttr(String(s)) : String(s).replace(/[&<>"']/g, ''); }

function renderCombatControls() {
    const B = combatBattle(); if (!B || !player.combat) return;
    const c = player.combat;
    const cards = COMBAT_SLOTS.map(slot => {
        const p = attackButtonParts(slot); if (!p) return '';
        const src = p.src || (p.img ? '/images/items/' + p.img + '.webp' : '');
        const empty = p.count === 0;
        const badge = p.count !== null && p.count !== undefined ? `<em>${p.count}</em>` : '';
        const sub = p.broken ? 'TÖNKREMENT' : empty ? 'PUSKATUSSAL' : p.cat;
        return `<button type="button" class="bt-wc${empty || p.broken ? ' off' : ''}" data-slot="${slot}" onclick="combatAttack('${slot}')">${badge}${src ? `<img src="${combatEsc(src)}" alt="">` : '<img src="/images/ui/icon-gear.webp" alt="" style="opacity:.25">'}<b>${combatEsc(p.name)}</b><small>${sub}</small></button>`;
    }).join('');
    const meds = player.inventory.filter(s => { const it = itemDatabase[s.key]; return it && it.type === 'medicine' && SurvivalStats.isConsumable(it); }).reduce((a, s) => a + s.count, 0);
    const thr = player.inventory.filter(s => { const it = itemDatabase[s.key]; return it && it.type === 'throwable'; }).reduce((a, s) => a + s.count, 0);
    const healed = c.healedRound !== undefined && c.healedRound === c.round;
    B.setControls(`<div class="bt-lbl">KOPPINTS A FEGYVERRE A TÁMADÁSHOZ</div><div class="bt-w">${cards}</div>
        <div class="bt-row"><button type="button" class="bt-b g${!meds || healed ? ' off' : ''}" onclick="combatOpenBag('heal')">GYÓGYÍT <em>${meds}</em></button>
        <button type="button" class="bt-b o${!thr ? ' off' : ''}" onclick="combatOpenBag('throw')">DOBÁS <em>${thr}</em></button>
        ${(() => { const ws = player.inventory.filter(s => { const it = itemDatabase[s.key]; return it && it.type === 'weapon' && COMBAT_SLOTS.includes(SurvivalStats.equipSlot(it)); }).length; return ws && !c.hunt ? `<button type="button" class="bt-b" onclick="combatOpenBag('equip')">FEGYVER <em>${ws}</em></button>` : ''; })()}
        <button type="button" class="bt-b" onclick="combatRun()">${c.hunt ? 'ELENGEDEM' : 'MENEKÜLÉS'}</button></div>`);
    if (!combatBusy) B.setTurn('me', c.hunt ? 'TE LÉPSZ' : 'TE JÖSSZ');
}
// a gyógyszer / dobható lista (a régi ablak, szűrve)
function combatOpenBag(mode) {
    const m = document.getElementById('combat-heal-modal'); if (!m) return;
    m.dataset.mode = mode;
    if (typeof updateUI === 'function') updateUI();
    m.classList.remove('hidden');
}

// v0.1.136: egyszerre csak egy lépés – amíg a szerver nem válaszolt és az animáció le nem futott, a gombok nem fogadnak újabb parancsot
let combatBusy = false, combatBusyTimer = null;
function combatSetBusy(on, ms) {
    clearTimeout(combatBusyTimer);
    combatBusy = on;
    const B = combatBattle();
    if (B) { B.setBusy(on); if (player.combat) B.setTurn(on ? 'foe' : 'me', on ? (player.combat.hunt ? '…' : 'ELLENFÉL LÉP…') : (player.combat.hunt ? 'TE LÉPSZ' : 'TE JÖSSZ')); }
    if (on) combatBusyTimer = setTimeout(() => combatSetBusy(false), ms || 5000); // ha a válasz elveszne, 5 mp után újra lehet
}
function combatEmit(data) {
    if (!player.combat || typeof socket === 'undefined' || !socket || combatBusy) return;
    combatSetBusy(true);
    combatAwaiting = true; clearTimeout(combatAwaitTimer); combatAwaitTimer = setTimeout(() => { combatAwaiting = false; }, 6000);
    const B = combatBattle(); if (B) B.expect();
    socket.emit('combat_action', data);
}

// Egy lépés küldése a szervernek
function sendCombatAction(action, itemKey) {
    const data = { action };
    if (itemKey) data.itemKey = itemKey;
    combatEmit(data);
}

// Támadás a választott fegyverrel: weapon (elsődleges) | secondary (másodlagos) | melee (közelharci)
function combatAttack(slot) {
    if (combatBusy) return;
    const B = combatBattle(); if (B) B.press(`.bt-wc[data-slot="${slot}"]`);
    combatEmit({ action: 'attack', slot: COMBAT_SLOTS.includes(slot) ? slot : 'weapon' });
}
function combatRun() { sendCombatAction('flee'); }

// Gyógyítás harc közben: nem vesz el kört, de körönként csak egyszer (v0.1.122)
function useCombatMedicine(index) {
    const slot = player.inventory[index];
    if (!slot) return;
    sendCombatAction('heal', slot.key);
    document.getElementById('combat-heal-modal').classList.add('hidden');
}

// Dobható fegyver harcban (v0.1.34)
// Fegyver előkapása harc közben (v0.1.153): egy kör, utána az ellenfél üt
function useCombatEquip(index) {
    const slot = player.inventory[index];
    if (!slot) return;
    sendCombatAction('equip', slot.key);
    document.getElementById('combat-heal-modal').classList.add('hidden');
}
function useCombatThrowable(index) {
    const slot = player.inventory[index];
    if (!slot) return;
    sendCombatAction('throw', slot.key);
    document.getElementById('combat-heal-modal').classList.add('hidden');
}

// Egy esemény szövege a harcnaplóba
function describeCombatEvent(ev, enemyName) {
    if (ev.type === 'throw') return [`Eldobtad: ${ev.item} – ${ev.amount} sebzés${ev.burn ? ', lángra kapott!' : ''}${ev.stun ? ', elvakult!' : ''}`, 'text-orange-300 font-bold'];
    if (ev.type === 'burn') return [`${enemyName} ég: -${ev.amount} élet.`, 'text-orange-300'];
    if (ev.type === 'stunned') return [`${enemyName} elvakulva tántorog, nem tud támadni!`, 'text-sky-300'];
    if (ev.type === 'smoke') return [`Eldobtad: ${ev.item}. A füstben sikerült elmenekülnöd!`, 'text-emerald-300'];
    if (ev.actor === 'enemy' && ev.type === 'dodge') return [`Kitértél ${enemyName} ütése elől!`, 'text-sky-300'];
    if (ev.actor === 'enemy') return [`${enemyName} megsebzett: ${ev.amount} sebzés.${ev.lastStand ? ' Utolsó lehelet: 1 élettel túlélted!' : ''}`, 'text-red-400'];
    if (ev.type === 'notice') return [ev.text || '', 'text-orange-300 font-bold']; // kopás, tönkremenés
    switch (ev.type) {
        case 'hit': return [ev.noAmmo ? `Nincs lőszered, puskatussal ütsz: ${ev.amount} sebzés.` : `Találat! ${ev.weapon}: ${ev.amount} sebzés.${ev.recovered ? ` (+1 ${ev.recovered})` : ''}`, 'text-yellow-300'];
        case 'crit': return [`KRITIKUS TALÁLAT! ${ev.weapon}: ${ev.amount} sebzés.`, 'text-yellow-300 font-bold'];
        case 'heal': return [`Bevetted: ${ev.item} (+${ev.amount} élet). Ez nem vett el kört.`, 'text-emerald-400'];
        case 'equip': return [`Előkaptad: ${ev.item}.`, 'text-sky-300'];
        case 'flee': return [ev.whistle ? 'Belefújtál a mentősípba, a támadó megtorpant: sikerült elmenekülnöd!' : 'Sikerült elmenekülnöd!', 'text-emerald-300'];
        case 'flee_fail': return ['A menekülés nem sikerült!', 'text-red-400'];
        default: return ['', ''];
    }
}
// a szerver eseménye → a harcablak egységes eseménye
function combatNormalize(ev) {
    const a = ev.actor === 'enemy';
    switch (ev.type) {
        case 'hit': return a ? { who: 'foe', k: 'hit', n: ev.amount, hpMe: ev.hpAfter, laststand: !!ev.lastStand } : { who: 'me', k: 'hit', n: ev.amount, w: ev.weapon, noAmmo: !!ev.noAmmo, hpFoe: ev.hpAfter };
        case 'crit': return { who: 'me', k: 'crit', n: ev.amount, w: ev.weapon, hpFoe: ev.hpAfter };
        case 'dodge': return { who: 'foe', k: 'dodge' };
        case 'heal': return { who: 'me', k: 'heal', n: ev.amount, hpMe: ev.hpAfter };
        case 'throw': return { who: 'me', k: 'throw', n: ev.amount, item: ev.item, burn: ev.burn, stun: ev.stun, hpFoe: ev.hpAfter };
        case 'burn': return { who: 'me', k: 'burn', n: ev.amount, hpFoe: ev.hpAfter };
        case 'stunned': return { who: 'me', k: 'stun' };
        case 'smoke': return { who: 'me', k: 'smoke' };
        case 'flee': return { who: 'me', k: 'flee' };
        case 'flee_fail': return { who: 'me', k: 'flee_fail' };
        case 'equip': return null;
        default: return null;
    }
}

if (typeof socket !== 'undefined' && socket) {
    socket.on('combat_result', (data) => {
        combatAwaiting = false; clearTimeout(combatAwaitTimer);
        const B = combatBattle();
        if (!data.success) {
            combatSetBusy(false);
            if (B) B.flush();
            logMessage(data.message || "Ezt most nem lehet.");
            playSound('hit');
            return;
        }
        const enemyName = (data.enemy && data.enemy.name) || (player.combat && player.combat.enemy && player.combat.enemy.name) || combatLastFoe || 'Az ellenség';
        const events = data.events || [];
        const hunt = !!(player.combat ? player.combat.hunt : data.hunt);
        let animMs = 0;
        if (B) {
            const norm = events.map(combatNormalize).filter(Boolean);
            // a napló sorai az animációval együtt jelennek meg
            let t = 0;
            const lens = { hit: 1250, crit: 1700, heal: 1100, throw: 1500, burn: 1000, stunned: 1100, smoke: 1400, flee: 1000, flee_fail: 1100, dodge: 1750 };
            events.forEach(ev => { const [text, cls] = describeCombatEvent(ev, enemyName); if (text) setTimeout(() => combatLogAppend(text, cls), t + (ev.actor === 'enemy' ? 600 : 250)); if (combatNormalize(ev)) t += ev.actor === 'enemy' ? 1750 : (lens[ev.type] || 1000); });
            const sub = data.outcome === 'won' ? String(data.message || '').replace(/\s+/g, ' ').slice(0, 140) : data.outcome === 'lost' ? 'Az új túlélő indításakor a holmid hullazsákba kerül.' : '';
            animMs = B.play(norm, data.outcome, {
                winTitle: hunt ? 'ELEJTETTED!' : 'GYŐZELEM!', winSub: sub,
                loseTitle: 'ELESTÉL', loseSub: sub,
                fledTitle: hunt ? 'ELENGEDTED' : 'ELMENEKÜLTÉL'
            });
        }
        combatSetBusy(true, Math.max(150, (animMs || 0) - 150)); // a következő lépés csak az animáció végén

        if (data.outcome === 'won') {
            logMessage(data.message);
            // A talált holmi a Zsákmány ablakba kerül (amit nem teszel el, 30 percig az épületben marad)
            if (data.cache && data.cache.items && data.cache.items.length && typeof openLootWindow === 'function') {
                setTimeout(() => openLootWindow(data.buildingId, data.buildingName || 'Épület', data.cache), animMs + 100); // a győzelem után nyílik
            }
        } else if (data.outcome === 'fled' || data.outcome === 'lost') {
            logMessage(data.message);
        }
        // A harcablak és a játékos állapota a player_state üzenettel frissül
    });
}

// v0.1.236: őrszem – ha a harc tart, de a jelenet beragadt lezárt állapotban, rendbe tesszük
setInterval(() => { try { if (typeof player !== 'undefined' && player && player.combat && !player.dead && !document.hidden) { const B = combatBattle(); if (B && B.ended && (!B.isOpen() || B.ended()) && B.busyMs() === 0 && !combatAwaiting) syncCombatUI(); } } catch (e) { /* */ } }, 3000);
