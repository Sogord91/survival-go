// main.js
// A socket a socket.js-ben jön létre (az töltődik be elsőnek), a belépési token kezelése is ott van.
let audioCtx = null;

function initAudio() {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
}

// --- A JÁTÉKOS TELJES ÁLLAPOTA A SZERVERTŐL ---
// A szerver minden művelet (és a túlélési tick) után elküldi a teljes, friss állapotot.
// A kliens semmit nem számol és nem ment, csak lecseréli a saját másolatát és kirajzolja.
socket.on('player_state', (data) => {
    if (!data || !data.player) return;
    if (window.sgPeek) return; // v0.1.229: admin betekintés közben a saját állapot nem írja felül a nézetet
    Object.assign(player, data.player);
    if (data.stats) applyStats(data.stats);

    // v0.1.141: harc közben nem csipog (a harcablak saját hangjai szólnak, ez a lövés előtt „pükkent”)
    if (data.critical && !player.combat && !(window.combatAnimLeft && window.combatAnimLeft() > 0)) playSound('hit');
    if (data.leveledUp) {
        logMessage(`🎉 SZINTLÉPÉS! Elérted a(z) ${player.level}. szintet a Zónában!`);
        playSound('win');
        // Új rang: előléptetés kártya (a rang 5 szintenként változik)
        if (shownRankIndex !== null && rankIndexForLevel(player.level) > shownRankIndex) showPromotion(player.level);
        if (window.SurvivalLevelAid && player.level % SurvivalLevelAid.STEP === 0) logMessage(`Segélycsomag vár rád a városházán (${player.level}. szintes jutalom). Keresd meg a legközelebbi polgármesteri hivatalt!`); // v0.1.147
    }
    (data.notices || []).forEach(n => logMessage('🔦 ' + n));
    (data.warnings || []).forEach(w => {
        if (w === 'hunger') logMessage('⚠️ Éhes vagy! Egyél valamit, mielőtt elfogy az energiád.');
        if (w === 'thirst') logMessage('⚠️ Szomjas vagy! Igyál valamit, mielőtt kiszáradsz.');
    });
    updateUI();
    if (typeof marketPlayerUpdated === 'function') marketPlayerUpdated(); // pénztárca / csere frissítése (v0.1.53)
    if (typeof collectPlayerUpdated === 'function') collectPlayerUpdated(); // gyűjtőlap (v0.1.75)
    if (typeof intelRefresh === 'function') intelRefresh(); // hírszerző tippje a térképen (v0.1.60)

    // A halál állapotát a szerver tartja nyilván: halott karakternél a halálképernyő látszik
    // (belépés után is), újrakezdés után eltűnik.
    if (player.dead) triggerGameOver();
    else hideGameOver();

    // Harcablak (a harc állapota a szervertől jön) és a menekülés utáni személyes zárak a térképen
    syncCombatUI();
    if (typeof refreshMapMarkers === 'function') refreshMapMarkers();
});

// Rövid szerverüzenet (pl. GPS-ugrás miatti figyelmeztetés)
socket.on('light_result', (d) => { if (d && d.message) { logMessage(d.message); if (typeof showToast === 'function') showToast(d.message); } if (typeof updateNightState === 'function') setTimeout(updateNightState, 100); }); // v0.1.164
socket.on('player_notice', (data) => {
    if (data && data.message) logMessage(data.message);
    if (data && data.message && /^Új területet/.test(data.message) && typeof exploreOn !== 'undefined' && exploreOn) setTimeout(() => socket.emit('explore_cells'), 500); // v0.1.164
});

socket.on('game_over', () => {
    triggerGameOver();
});

socket.on('respawn_result', (data) => {
    if (!data.success) {
        logMessage(data.message || "Nem sikerült új túlélőt indítani.");
        return;
    }
    logMessage(data.message);
    playSound('win');
    // v0.1.129: a hullazsák helye a térképen (csak te látod)
    if (data.corpse) { if (typeof showToast === 'function') showToast('A hullazsákod a térképen jelölve. 5 órád van felvenni.'); setTimeout(() => socket.emit('pvp_bags'), 800); }
});

// --- BIZTONSÁGOS CRAFT EREDMÉNY FOGADÁSA A SZERVERTŐL ---
if (typeof socket !== 'undefined' && socket) {
    socket.on('craft_result', (data) => {
        if (!data.success) {
            logMessage(data.message || "Nem sikerült a barkácsolás.");
            playSound('hit');
            return;
        }

        // Az új leltár a player_state üzenettel érkezik
        logMessage(data.message || "Sikeres barkácsolás!");
        playSound(window.sgSfx ? 'craft' : 'win');
    });
}

function playSound(type) {
    try {
        if ((type === 'loot' || type === 'craft') && window.sgSfx && window.sgSfx(type)) return; // v0.1.104: hangfájl vagy új effekt (sound.js)
        if (type === 'craft') type = 'win';
        initAudio();
        if (!audioCtx) return;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.connect(gain);
        gain.connect((window.sgSfxOut && window.sgSfxOut()) || audioCtx.destination); // v0.1.104: az effekt-hangerő szerint
        const now = audioCtx.currentTime;

        if (type === 'hit') {
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(180, now);
            osc.frequency.exponentialRampToValueAtTime(40, now + 0.15);
            gain.gain.setValueAtTime(0.3, now);
            gain.gain.linearRampToValueAtTime(0.01, now + 0.15);
            osc.start(now); osc.stop(now + 0.15);
        } else if (type === 'attack') {
            osc.type = 'square';
            osc.frequency.setValueAtTime(320, now);
            osc.frequency.exponentialRampToValueAtTime(120, now + 0.12);
            gain.gain.setValueAtTime(0.25, now);
            gain.gain.linearRampToValueAtTime(0.01, now + 0.12);
            osc.start(now); osc.stop(now + 0.12);
        } else if (type === 'win') {
            osc.type = 'sine';
            osc.frequency.setValueAtTime(440, now);
            osc.frequency.setValueAtTime(554.37, now + 0.1);
            osc.frequency.setValueAtTime(659.25, now + 0.2);
            gain.gain.setValueAtTime(0.2, now);
            gain.gain.linearRampToValueAtTime(0.01, now + 0.4);
            osc.start(now); osc.stop(now + 0.4);
        } else if (type === 'lose') {
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(200, now);
            osc.frequency.exponentialRampToValueAtTime(60, now + 0.5);
            gain.gain.setValueAtTime(0.3, now);
            gain.gain.linearRampToValueAtTime(0.01, now + 0.5);
            osc.start(now); osc.stop(now + 0.5);
        } else if (type === 'loot') {
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(600, now);
            osc.frequency.exponentialRampToValueAtTime(900, now + 0.15);
            gain.gain.setValueAtTime(0.2, now);
            gain.gain.linearRampToValueAtTime(0.01, now + 0.15);
            osc.start(now); osc.stop(now + 0.15);
        }
    } catch(e) { console.error('Audio error:', e); }
}


// Rövid értesítés a HUD alatt: egyszerre legfeljebb 3 látszik (a legújabb felül), mindegyik TOAST_MS ideig,
// így egy gyors új üzenet nem tünteti el azonnal az előzőt (pl. a zsákmányt)
const TOAST_MS = 6000;
const TOAST_MAX = 3;
function showToast(text) {
    const stack = document.getElementById('toast-stack');
    if (!stack) return;
    const intro = document.getElementById('intro-modal'); // v0.1.206: a bevezető alatt ne ugráljanak fel értesítések (a naplóba azért bekerülnek)
    if (intro && !intro.classList.contains('hidden')) return;
    const item = document.createElement('div');
    item.className = 'toast-item';
    item.textContent = text;
    stack.prepend(item);
    while (stack.children.length > TOAST_MAX) stack.lastElementChild.remove();
    setTimeout(() => {
        item.classList.add('leaving');
        setTimeout(() => item.remove(), 450);
    }, Math.max(TOAST_MS, Math.min(12000, String(text).length * 65))); // v0.1.153: a hosszabb üzenet tovább látszik
    item.onclick = () => item.remove(); // koppintásra eltűnik
}

// A Napló ablak tartalma: az utolsó üzenetek időponttal (csak a böngészőben, frissítéskor kiürül)
const JOURNAL_MAX = 60;
const journalEntries = [];
function renderJournal() {
    const list = document.getElementById('journal-list');
    if (!list) return;
    if (!journalEntries.length) { list.innerHTML = '<div class="text-[11px] text-gray-400">Még nem történt semmi.</div>'; return; }
    list.innerHTML = journalEntries.map(e =>
        `<div class="text-[11px] text-emerald-100 bg-black/30 border border-emerald-800/50 rounded-lg px-2 py-1.5"><span class="text-emerald-500/80 font-mono mr-1.5">${e.time}</span>${escapeAttr(e.text)}</div>`
    ).join('');
}

function logMessage(text) {
    const now = new Date();
    journalEntries.unshift({ text: String(text), time: String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0') });
    if (journalEntries.length > JOURNAL_MAX) journalEntries.length = JOURNAL_MAX;
    const journalModal = document.getElementById('journal-modal');
    if (journalModal && !journalModal.classList.contains('hidden')) renderJournal();

    const logBox = document.getElementById('game-log');
    if(logBox) {
        const div = document.createElement('div');
        div.textContent = text;
        logBox.appendChild(div);
        logBox.scrollTop = logBox.scrollHeight;
    }

    // A napló a térkép alján látszik; felül csak akkor jön értesítés, ha a napló épp nem látható
    // (nyitott ablak, tárgylap vagy átkutatás közben)
    if (!gameLogVisible()) showToast(text);
}

// v0.1.153: TÁRGYKERESŐ a hátizsákban és a menedék raktárában. Ékezet nélkül is talál (pl. "reszelo").
// A nem illő tárgyak elhalványulnak, az üres helyek eltűnnek, amíg van beírt szöveg.
let sgItemQuery = '';
const sgNorm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function sgSearchSet(v) { sgItemQuery = String(v || ''); document.querySelectorAll('.sg-item-search').forEach(el => { if (el.value !== sgItemQuery) el.value = sgItemQuery; }); sgSearchApply(); }
function sgSearchApply() {
    const q = sgNorm(sgItemQuery).trim();
    document.querySelectorAll('#inventory-grid, .sg-sh-grid').forEach(g => {
        g.querySelectorAll('.inv-tile').forEach(t => {
            if (t.classList.contains('empty')) { t.style.display = q ? 'none' : ''; return; }
            const hit = !q || sgNorm(t.getAttribute('title')).includes(q);
            t.style.opacity = hit ? '' : '0.15';
            t.style.outline = q && hit ? '2px solid #f5b83d' : '';
            t.style.order = q && hit ? '-1' : ''; // v0.1.190: a találatok előre kerülnek
        });
    });
}
function sgSearchHtml(extraStyle) {
    return `<input class="sg-item-search" type="search" placeholder="Keresés a tárgyak között…" value="${escapeAttr(sgItemQuery)}" oninput="sgSearchSet(this.value)" autocomplete="off" enterkeyhint="search" style="width:100%;margin:4px 0 6px;padding:7px 10px;border-radius:8px;background:rgba(0,0,0,.45);border:1px solid rgba(233,227,207,.3);color:#e9e3cf;font:600 12px var(--sg-font);${extraStyle || ''}">`;
}
// v0.1.153: a térkép alján a napló kinyitható (görgethető, teljes sorok); újra koppintva visszacsukódik
try { if (localStorage.getItem('sg_log_hidden') === '1') { const f = () => { document.body.classList.add('log-hidden'); const b = document.getElementById('log-toggle'); if (b) b.textContent = 'NAPLÓ ✕'; }; if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', f); else f(); } } catch (e) { /* nincs tároló */ }
function toggleGameLog() {
    const box = document.getElementById('game-log'), btn = document.getElementById('log-toggle');
    if (!box) return;
    // v0.2.2: három állapot: az utolsó sorok → lenyitva → elrejtve (KodSarkany kérése), és az elrejtés megmarad
    const hidden = document.body.classList.contains('log-hidden');
    const wasOpen = box.classList.contains('open');
    const next = hidden ? 'lines' : wasOpen ? 'hidden' : 'open';
    box.classList.toggle('open', next === 'open'); document.body.classList.toggle('log-open', next === 'open');
    document.body.classList.toggle('log-hidden', next === 'hidden');
    try { localStorage.setItem('sg_log_hidden', next === 'hidden' ? '1' : '0'); } catch (e) { /* nincs tároló */ }
    if (btn) btn.textContent = next === 'open' ? 'NAPLÓ ▾' : next === 'hidden' ? 'NAPLÓ ✕' : 'NAPLÓ ▴';
    if (next === 'hidden') return;
    // legfeljebb az utolsó 40 sor marad a térképen (a teljes lista a Napló ablakban)
    while (box.children.length > 40) box.firstElementChild.remove();
    box.scrollTop = box.scrollHeight;
}
function gameLogVisible() {
    const open = id => { const el = document.getElementById(id); return !!el && !el.classList.contains('hidden'); };
    if (open('search-panel') || open('item-sheet') || open('promotion-card')) return false;
    return ![...document.querySelectorAll('.modal')].some(m => !m.classList.contains('hidden'));
}

function updateHUD() {
    calculateStats();
    // Példa az updateHUD / updateUI függvény elejére:
    if (!document.getElementById('top-hud') || document.getElementById('game-hud-container').classList.contains('hud-hidden')) {
    return; // Kilép, ha még rejtve van a HUD
    }
    let currentWeight = player.weight || 0;

    const avatarFile = player.avatar;
    const avaBox = document.getElementById('hud-avatar');
    if (avaBox && avaBox.dataset.file !== String(avatarFile)) {
        avaBox.dataset.file = String(avatarFile);
        avaBox.innerHTML = `<img src="/images/avatars/${avatarFile}" alt="" onerror="this.src='/images/avatars/avatar1.png'">`;
    }
    document.getElementById('hud-name').textContent = player.username || player.name || "Túlélő";
    const badge = document.getElementById('hud-badge');
    if (badge) badge.classList.toggle('hidden', !player.earlySurvivor);
    if (typeof renderStaffHud === 'function') renderStaffHud();
    const level = player.level || 1;
    document.getElementById('hud-level').textContent = level;
    renderRank(level);
    // A szerver szabálya: a következő szinthez szint × 100 XP kell (server.js, szintlépés)
    const xpNow = Math.max(0, Math.floor(Number(player.xp) || 0));
    const xpNext = Math.max(1, level * 100);
    const xpPct = Math.min(1, xpNow / xpNext);
    document.getElementById('hud-xp').textContent = xpNow;
    const xpNextEl = document.getElementById('hud-xp-next');
    if (xpNextEl) xpNextEl.textContent = xpNext;
    const xpBar = document.getElementById('bar-xp');
    if (xpBar) xpBar.style.width = (xpPct * 100) + '%';
    const xpRing = document.getElementById('hud-xp-ring');
    if (xpRing) { const c = 2 * Math.PI * 28; xpRing.setAttribute('stroke-dasharray', `${(c * xpPct).toFixed(1)} ${c.toFixed(1)}`); }
    document.getElementById('hud-defense').textContent = player.defense || 0;
    const moneyEl = document.getElementById('hud-money');
    if (moneyEl) moneyEl.textContent = SurvivalMoney.fmt(SurvivalMoney.toFt(Math.max(0, Math.floor(Number(player.money) || 0)))); // forint (v0.1.53)

    const weightEl = document.getElementById('hud-weight');
    if (weightEl) {
        weightEl.textContent = `${Math.round(currentWeight * 10) / 10}/${player.maxWeight} kg`;
        weightEl.classList.toggle('sg-over', currentWeight > player.maxWeight);
    }
    updateWatch();

    // ?? : a 0 is valódi érték (a || 0-nál a 100-as alapértéket mutatta volna)
    const hp = player.hp ?? 100;
    const maxHp = player.maxHp || 100;
    const hunger = player.hunger ?? 100;
    const thirst = player.thirst ?? 100;
    const fatigue = player.fatigue ?? 0;

    let hpPercent = Math.max(0, Math.min(100, (hp / maxHp) * 100));
    // Felfelé kerekítünk, hogy élő karakter ne mutasson 0 HP-t
    document.getElementById('stat-hp').textContent = Math.max(0, Math.ceil(hp)) + '/' + maxHp;
    renderStatSegments('hp', hpPercent, hpPercent < 20);

    document.getElementById('stat-hunger').textContent = Math.max(0, Math.round(hunger)) + '%';
    renderStatSegments('hunger', hunger, hunger < 20);

    document.getElementById('stat-thirst').textContent = Math.max(0, Math.round(thirst)) + '%';
    renderStatSegments('thirst', thirst, thirst < 20);

    // A játék fáradtsággal számol (0 = kipihent), a kijelzés Energia: 100%-ról fogy, mint a többi csík
    const energy = Math.max(0, Math.min(100, 100 - fatigue));
    document.getElementById('stat-fatigue').textContent = Math.round(energy) + '%';
    // A szín a büntetési fokozatokat követi: zöld, 40% energia alatt narancs (gyengébb ütés), 15% alatt piros
    const fatigueRow = document.getElementById('stat-row-fatigue');
    if (fatigueRow) fatigueRow.style.setProperty('--c', fatigue >= 85 ? '#d6453a' : fatigue >= 60 ? '#e0a238' : '#b5c25a');
    renderStatSegments('fatigue', energy, fatigue >= 85);
}

// Állapotcsík: vékony, színes vonal (a régi 10 szegmenses helyett, v0.1.11)
function renderStatSegments(key, percent, critical) {
    const bar = document.getElementById('bar-' + key);
    if (!bar) return;
    const value = Math.max(0, Math.min(100, Number(percent) || 0));
    bar.style.width = value + '%';
    bar.dataset.value = String(Math.round(value));
    const row = document.getElementById('stat-row-' + key);
    if (row) row.classList.toggle('crit', !!critical);
    const mini = document.getElementById('mini-' + key); // v0.1.153: a képernyő alján lévő vékony csík is
    if (mini) { mini.style.width = value + '%'; if (key === 'fatigue' && row) mini.style.background = row.style.getPropertyValue('--c') || '#b5c25a'; }
}

// ===== RANGOK (v0.1.11): 5 szintenként új rang, hímzett felvarróval =====
// [név, ettől a szinttől, jelzés típusa, darabszám]
const RANKS = [
    ['Újonc', 1, 'blank', 0], ['Kadét', 5, 'chev', 1], ['Őrvezető', 10, 'chev', 2], ['Tizedes', 15, 'chev', 3],
    ['Őrmester', 20, 'rocker', 3], ['Törzsőrmester', 25, 'rocker', 4], ['Zászlós', 30, 'bar', 1],
    ['Hadnagy', 35, 'star', 1], ['Főhadnagy', 40, 'star', 2], ['Százados', 45, 'star', 3],
    ['Őrnagy', 50, 'bigstar', 1], ['Ezredes', 60, 'bigstar', 3], ['Zóna-parancsnok', 75, 'gold', 1]
];
function rankIndexForLevel(level) {
    let idx = 0;
    RANKS.forEach((r, i) => { if ((Number(level) || 1) >= r[1]) idx = i; });
    return idx;
}
function rankForLevel(level) { return RANKS[rankIndexForLevel(level)][0]; }

// A rang felvarrója SVG-ként (pajzs alakú, hímzett szegéllyel)
function rankPatchSvg(index) {
    const [, , type, n] = RANKS[index] || RANKS[0];
    const gold = type === 'gold';
    const officer = type === 'star' || type === 'bigstar';
    const bg = gold ? '#3b2f16' : officer ? '#2a2e3a' : '#3a3f2c';
    const th = gold ? '#e9c45a' : '#e9e3cf';
    const rim = gold ? '#7a5a1c' : '#15170f';
    const chev = y => `<path d="M15 ${y}L30 ${y + 9}L45 ${y}V${y + 6}L30 ${y + 15}L15 ${y + 6}Z" fill="${th}"/>`;
    const star = (cx, cy, r) => {
        let p = '';
        for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.42 : r; p += `${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)} `; }
        return `<polygon points="${p}" fill="${th}"/>`;
    };
    let body = '';
    if (type === 'blank') body = `<text x="30" y="40" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="11" fill="${th}" opacity=".6">ÚJ</text>`;
    if (type === 'chev') for (let i = 0; i < n; i++) body += chev(16 + i * 10 + (3 - n) * 5);
    if (type === 'rocker') {
        for (let i = 0; i < 3; i++) body += chev(12 + i * 9);
        body += `<path d="M15 44Q30 53 45 44V49Q30 58 15 49Z" fill="${th}"/>`;
        if (n > 3) body += `<path d="M19 50Q30 56 41 50V53Q30 59 19 53Z" fill="${th}"/>`;
    }
    if (type === 'bar') body = `<rect x="14" y="26" width="32" height="7" rx="1" fill="${th}"/><circle cx="30" cy="43" r="4" fill="none" stroke="${th}" stroke-width="2"/>`;
    if (type === 'star') (n === 1 ? [[30, 32]] : n === 2 ? [[21, 32], [39, 32]] : [[18, 36], [30, 24], [42, 36]]).forEach(([x, y]) => body += star(x, y, 7));
    if (type === 'bigstar') {
        body = `<path d="M12 46Q30 54 48 46" stroke="${th}" stroke-width="2" fill="none"/>`;
        (n === 1 ? [[30, 29]] : [[18, 34], [30, 22], [42, 34]]).forEach(([x, y]) => body += star(x, y, n === 1 ? 11 : 7.5));
    }
    if (type === 'gold') body = star(30, 27, 12) + `<path d="M12 42Q30 52 48 42M14 47Q30 56 46 47" stroke="${th}" stroke-width="2.4" fill="none"/>`;
    return `<svg viewBox="0 0 60 68" aria-hidden="true"><path d="M4 4H56V46Q56 60 30 66Q4 60 4 46Z" fill="${rim}"/><path d="M7 7H53V45Q53 57 30 62.5Q7 57 7 45Z" fill="${bg}"/>`
        + `<path d="M10 10H50V44Q50 54 30 59Q10 54 10 44Z" fill="none" stroke="${th}" stroke-opacity=".45" stroke-width="1" stroke-dasharray="1.5 1.8"/>${body}</svg>`;
}

let shownRankIndex = null; // a HUD-on látható rang (az előléptetés felismeréséhez)
function renderRank(level) {
    const idx = rankIndexForLevel(level);
    const nameEl = document.getElementById('hud-rank');
    if (nameEl) nameEl.textContent = RANKS[idx][0].toUpperCase();
    const patch = document.getElementById('hud-rank-patch');
    if (patch && patch.dataset.rank !== String(idx)) { patch.dataset.rank = String(idx); patch.innerHTML = rankPatchSvg(idx); patch.title = RANKS[idx][0]; }
    shownRankIndex = idx;
}

let promotionTimer = null;
function showPromotion(level) {
    const idx = rankIndexForLevel(level);
    const card = document.getElementById('promotion-card');
    if (!card) return;
    document.getElementById('promotion-patch').innerHTML = rankPatchSvg(idx);
    document.getElementById('promotion-name').textContent = RANKS[idx][0].toUpperCase();
    document.getElementById('promotion-text').textContent = `Elérted a(z) ${level}. szintet. Varrd fel büszkén!`;
    card.classList.remove('hidden');
    clearTimeout(promotionTimer);
    promotionTimer = setTimeout(hidePromotion, 5000);
}
function hidePromotion() {
    clearTimeout(promotionTimer);
    const card = document.getElementById('promotion-card');
    if (card) card.classList.add('hidden');
}

// ===== KARÓRA: valódi idő, nappal/éjszaka, dátum =====
const WATCH_DAYS = ['VA', 'HÉ', 'KE', 'SZE', 'CS', 'PÉ', 'SZO'];
function updateWatch() {
    const now = new Date();
    const clock = document.getElementById('hud-clock');
    if (clock) clock.textContent = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
    const date = document.getElementById('hud-date');
    if (date) date.innerHTML = `<span class="sg-wd">${WATCH_DAYS[now.getDay()]} </span>${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')}`;
    const dn = document.getElementById('hud-daynight');
    if (dn) {
        // A hold/nap jel CSS-sel rajzolva, hogy minden telefonon látszódjon (a ☾ karaktert nem minden betűtípus ismeri)
        const night = typeof nightState !== 'undefined' && nightState.night;
        dn.innerHTML = night ? 'ÉJ<i class="sg-ico sg-moon"></i>' : 'NAP<i class="sg-ico sg-sun"></i>';
    }
}
setInterval(updateWatch, 15000);

// SKINEK (v0.1.31): a festett tárgyfajta képe images/items/skin_<stílus>/<kulcs>.webp; ha nincs ilyen kép, színezéssel
const SG_SKIN_IMG = { rust: new Set(['6b43_armor', 'ak47', 'altyn_helmet', 'approach_shoes', 'attack_backpack', 'axe', 'baseball_bat', 'beanie', 'bow', 'canvas_shoes', 'cap', 'combat_boots', 'combat_shotgun', 'crowbar', 'daypack', 'desert_boots', 'double_barrel', 'earflap_cap', 'exo_skeleton', 'expedition_backpack', 'fanny_pack', 'field_satchel', 'fire_helmet', 'firefighter_suit', 'folding_shovel', 'gauss_gun', 'gorka_jacket', 'gorka_pants', 'gp5_mask', 'half_respirator', 'hard_hat', 'hiking_boots', 'hivis_vest', 'hoodie', 'hunting_rifle', 'hunting_vest', 'improvised_bow', 'jeans', 'kevlar_vest', 'knife', 'leather_backpack', 'leather_jacket', 'leather_pants', 'm4a1_carbine', 'm50_gas_mask', 'machete', 'makarov', 'market_tote', 'medical_bag', 'military_jacket', 'motorcycle_helmet', 'nail_club', 'night_vision', 'paca_vest', 'parka', 'pickaxe', 'pipe_club', 'pipe_pistol', 'revolver_nagant', 'rpk_machinegun', 'rubber_boots', 'school_backpack', 'seva_suit', 'shorts', 'shotgun', 'shovel', 'sks_rifle', 'sledgehammer', 'sling', 'slippers', 'sneakers', 'spear', 'steel_toe_boots', 'stone_axe', 'submachine_ppsh', 'tactical_backpack', 'tactical_helmet', 'tactical_pants', 'tshirt', 'ushanka', 'val_rifle', 'vintorez_sniper', 'windbreaker', 'wool_trousers', 'wrench']), frost: new Set(['6b43_armor', 'ak47', 'altyn_helmet', 'approach_shoes', 'attack_backpack', 'axe', 'baseball_bat', 'beanie', 'bow', 'canvas_shoes', 'cap', 'combat_boots', 'combat_shotgun', 'crowbar', 'daypack', 'desert_boots', 'double_barrel', 'earflap_cap', 'exo_skeleton', 'expedition_backpack', 'fanny_pack', 'field_satchel', 'fire_helmet', 'firefighter_suit', 'folding_shovel', 'gauss_gun', 'gorka_jacket', 'gorka_pants', 'gp5_mask', 'half_respirator', 'hard_hat', 'hiking_boots', 'hivis_vest', 'hoodie', 'hunting_rifle', 'hunting_vest', 'improvised_bow', 'jeans', 'kevlar_vest', 'knife', 'leather_backpack', 'leather_jacket', 'leather_pants', 'm4a1_carbine', 'm50_gas_mask', 'machete', 'makarov', 'market_tote', 'medical_bag', 'military_jacket', 'motorcycle_helmet', 'nail_club', 'night_vision', 'paca_vest', 'parka', 'pickaxe', 'pipe_club', 'pipe_pistol', 'revolver_nagant', 'rpk_machinegun', 'rubber_boots', 'school_backpack', 'seva_suit', 'shorts', 'shotgun', 'shovel', 'sks_rifle', 'sledgehammer', 'sling', 'slippers', 'sneakers', 'spear', 'steel_toe_boots', 'stone_axe', 'submachine_ppsh', 'tactical_backpack', 'tactical_helmet', 'tactical_pants', 'tshirt', 'ushanka', 'val_rifle', 'vintorez_sniper', 'windbreaker', 'wool_trousers', 'wrench']) };
let sgItemKeyOf = null;
function itemKeyOf(item) {
    if (!item) return null; if (item._key) return item._key;
    if (!sgItemKeyOf) { sgItemKeyOf = new Map(); Object.entries(itemDatabase).forEach(([k, v]) => sgItemKeyOf.set(v, k)); }
    return sgItemKeyOf.get(item) || null;
}
// a tárgy képe a játékos skinjével (vagy egy előnézeti stílussal: item._style)
// v0.1.144: a tárgy tier-besorolása (1-5) a keret színéhez: a hátizsákban, raktárban, műhelyben, piacon (CSS: .tr-t2…t5)
function tierCls(item) { const t = item && Number(item.tier); return t >= 2 && t <= 5 ? ` tr-t${t}` : ''; }
function itemSkinInfo(item) {
    const key = (item && item.plusOf) || (item && item.attOf && ((itemDatabase[item.attOf] || {}).plusOf || item.attOf)) || itemKeyOf(item), style = item && item._style ? item._style : (key && window.sgSkins ? window.sgSkins[key] : null);
    if (!style || !item || !item.img) return { src: item && item.img ? `/images/items/${item.img}.webp` : null, cls: '' };
    if (SG_SKIN_IMG[style] && SG_SKIN_IMG[style].has(key)) return { src: `/images/items/skin_${style}/${key}.webp`, cls: ` sg-skin-${style}` };
    return { src: `/images/items/${item.img}.webp`, cls: ` sg-skin-${style} sg-skin-tint` };
}
// A tárgy ikonja: ha van képe az ikoncsomagból (img), azt mutatjuk; ha a kép még nincs feltöltve
// vagy nem töltődik be, az emoji jelenik meg helyette.
// v0.1.180: a tárgy kulcsa a képen (data-k) – nyomva tartva bárhol megnyílik az adatlapja (iteminfo.js)
let sgKeyOfItem = null;
function itemKeyAttr(item) {
    if (!item || typeof itemDatabase === 'undefined') return '';
    if (!sgKeyOfItem || sgKeyOfItem.size < Object.keys(itemDatabase).length) { sgKeyOfItem = new Map(); Object.entries(itemDatabase).forEach(([k, v]) => sgKeyOfItem.set(v, k)); }
    let k = sgKeyOfItem.get(item);
    if (!k && item.name) { const hit = Object.entries(itemDatabase).find(([, v]) => v.name === item.name && v.img === item.img); if (hit) k = hit[0]; } // festett / másolt tárgy
    return k ? ` data-k="${escapeAttr(k)}"` : '';
}
function itemIconHtml(item, sizeClass) {
    const emoji = (item && item.icon) || '📦';
    if (item && item.img) {
        const alt = String(item.name || '').replace(/"/g, '&quot;');
        const sk = itemSkinInfo(item);
        return `<img src="${sk.src}"${itemKeyAttr(item)} class="${sizeClass} object-contain${sk.cls}${tierCls(item)}" alt="${alt}" onerror="this.onerror=null;this.src='/images/icons/cardboard-box.webp'">`;
    }
    if (emoji.includes('/') || emoji.includes('.png')) return `<img src="${emoji}"${itemKeyAttr(item)} class="${sizeClass} object-contain" alt="">`;
    return `<span class="text-xl"${itemKeyAttr(item)}>${emoji}</span>`;
}

function escapeAttr(text) {
    return String(text || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

// Ikon a rácsba: kép az ikoncsomagból, ha nincs (vagy nem töltődik be), az emoji
// v0.1.237: rögzített (lakatos) tárgyak – a BEPAKOL nem viszi el, nem adható el, nem dobható el
const SG_LOCK_SVG = '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><rect x="3" y="7" width="10" height="8" rx="1.5" fill="#d9c58a" stroke="#2a1d08" stroke-width="1"/><path d="M5.2 7V5a2.8 2.8 0 0 1 5.6 0v2" fill="none" stroke="#d9c58a" stroke-width="1.8"/><circle cx="8" cy="10.8" r="1.1" fill="#2a1d08"/></svg>';
// v0.1.256: a külön darabos tárgyaknál a lakat a darabon (slot.lk), a halmozhatóknál a fajtán
function sgIsLocked(key, slot) { const it = typeof itemDatabase !== 'undefined' && itemDatabase[key]; if (it && !it.stackable) return !!(slot && slot.lk); return !!(typeof player !== 'undefined' && player && Array.isArray(player.invLocks) && player.invLocks.includes(key)); }
function sgLockTag(key, slot) { return sgIsLocked(key, slot) ? `<span class="tile-lock" title="Rögzítve">${SG_LOCK_SVG}</span>` : ''; }
socket.on('inv_lock_result', (d) => { if (d && d.message) { if (typeof showToast === 'function') showToast(d.message); else logMessage(d.message); } });

function tileIconHtml(item) {
    const emoji = (item && item.icon) || '📦';
    if (item && item.img) {
        const sk = itemSkinInfo(item);
        return `<img src="${sk.src}"${itemKeyAttr(item)} class="${(sk.cls + tierCls(item)).trim()}" alt="${escapeAttr(item.name)}" onerror="this.onerror=null;this.src='/images/icons/cardboard-box.webp'">`;
    }
    return `<span class="tile-emoji"${itemKeyAttr(item)}>${emoji}</span>`;
}

// Kopáscsík a rács mezőjének alján (szerszám, lámpa)
function tileDurabilityHtml(slot, item) {
    if (!item || !item.durability || !slot) return '';
    // v0.1.198: a még nem használt szerszámnak nincs 'dur' értéke (= teljesen ép); eddig ilyenkor nem volt csík, most tele zöld
    const dur = slot.dur === undefined ? item.durability : slot.dur;
    if (item.wear && dur >= item.durability) return ''; // ép felszerelésnél nincs csík (kevesebb zaj a rácsban)
    const pct = Math.max(0, Math.min(100, (dur / item.durability) * 100));
    const color = pct > 50 ? '#10b981' : pct > 20 ? '#f59e0b' : '#ef4444';
    return `<div class="tile-dur"><div style="width:${pct}%;background:${color}"></div></div>`;
}

// A leírás szöveges része: a zárójeles számokat (pl. "(+4 Véd.)") elhagyjuk, mert a pontos
// értékeket az itemStatLines a tárgy adataiból számolja (így a kettő nem csúszhat szét)
const STAT_PAREN = /\s*\([^)]*(Véd|HP|Sebzés|hely|kg|fáradtság)[^)]*\)\s*$/i;
function itemFlavorText(desc) {
    const text = String(desc || '').replace(STAT_PAREN, '').replace(/\s*-\s*$/, '').trim();
    // csak számokból álló leírás (pl. "+40 Éhség, -20 Fáradtság"): a hatások úgyis látszanak
    if (text && text.split(',').every(part => /^\s*[+-]\d/.test(part))) return '';
    return text;
}

// A tárgy minden hatása a tárgy adataiból (ugyanazok az értékek, amikkel a szerver számol)
// v0.1.251: a fegyver sebzése a játékos saját bónuszaival (képességek, étel/szer hatás, finomítás, kiegészítők, kritikus) – ugyanaz a képlet, mint a harcban
function sgMyDamage(item, ref) {
    if (!item || typeof item.dmg !== 'number' || !item.slot || typeof player === 'undefined' || !player) return null;
    const slot = ref && ref.source === 'eq' && ref.slot ? ref.slot : (['weapon', 'secondary', 'melee'].includes(item.slot) ? item.slot : 'weapon');
    const worn = !!ref && (ref.source === 'eq' || (player.equipment && player.equipment[slot] === ref.key));
    let mult = 1;
    if (worn) {
        const rf = player.refine && player.refine[slot];
        const refMult = rf && rf.key === ref.key ? 1 + 0.05 * Math.max(0, Math.min(3, Number(rf.lvl) || 0)) : 1;
        mult = item.reqAmmo && window.SurvivalGunsmith ? SurvivalGunsmith.dmgMult(player, slot, refMult) : refMult;
    }
    const fx = window.SurvivalSkills ? SurvivalSkills.fxOf(player) : {};
    const gx = worn && item.reqAmmo && window.SurvivalGunsmith ? SurvivalGunsmith.fxOf(player, slot) : {};
    let k = 1 + ((item.reqAmmo ? fx.dmgRanged : fx.dmgMelee) || 0);
    const b = window.SurvivalStats && SurvivalStats.buffSum ? SurvivalStats.buffSum(player, 'dmg') : 0; if (b) k *= 1 + Math.max(-0.35, Math.min(0.35, b));
    // v0.1.263: a fáradtság is levon a harcban (60-tól −15%, 85-től −30%; csillapítóval / markolattal feleannyi) – ez is látszódjon
    const fat = Number(player.fatigue) || 0, fd0 = fat >= 85 ? 0.70 : fat >= 60 ? 0.85 : 1, fd = gx.steady ? 1 - (1 - fd0) / 2 : fd0;
    if (window.SurvivalStats && SurvivalStats.buffSum && SurvivalStats.buffSum(player, 'nofatigue') > 0) { /* Ébresztő: nincs fáradtság */ } else k *= fd;
    const tired = fd < 1 && !(window.SurvivalStats && SurvivalStats.buffSum && SurvivalStats.buffSum(player, 'nofatigue') > 0) ? Math.round((1 - fd) * 100) : 0;
    const base = Math.round(item.dmg * mult);
    const lo = Math.round(base * k), hi = Math.round((base + 4) * k);
    const cc = Math.round((0.10 + (fx.critChance || 0) + (gx.crit || 0)) * 100), cm = 1.5 + (fx.critDmg || 0);
    return { lo, hi, cc, cm, worn, tired, critLo: Math.round(lo * cm), critHi: Math.round(hi * cm) };
}

function itemStatLines(item) {
    if (!item) return [];
    const lines = [];
    const signed = n => (n > 0 ? '+' : '') + n;
    if (typeof item.dmg === 'number') lines.push(item.slot ? `Sebzés: ${item.dmg}–${item.dmg + 4}` : `Sebzés: ${item.dmg}`); // v0.1.251: a harcban +0…4 véletlen
    if (item.reqAmmo) lines.push(`Lőszer: ${(itemDatabase[item.reqAmmo] || {}).name || item.reqAmmo}`);
    if (item.def) lines.push(`${signed(item.def)} Védelem`);
    if (item.hpBonus) lines.push(`${signed(item.hpBonus)} Max HP`);
    if (item.bonusSlots) lines.push(`${signed(item.bonusSlots)} hely`);
    if (item.maxWeightBonus) lines.push(`${signed(item.maxWeightBonus)} kg teherbírás`);
    if (typeof item.fatigueRate === 'number' && item.fatigueRate !== 1) lines.push(`${signed(Math.round((item.fatigueRate - 1) * 100))}% fáradás`);
    const fx = item.effects || {};
    if (fx.hp) lines.push(`${signed(fx.hp)} Élet`);
    if (fx.hunger) lines.push(`${signed(fx.hunger)} Étel`);
    if (fx.thirst) lines.push(`${signed(fx.thirst)} Víz`);
    if (fx.fatigue) lines.push(`${signed(-fx.fatigue)} Energia`); // a fáradtság csökkenése = energia nő
    if (item.light) lines.push('Fényforrás');
    // v0.1.225: a szerek időzített hatása (eddig csak a leírásban volt)
    const pc = v => Math.round(Math.abs(v) * 100) + '%';
    const herbTxt = h => {
        const t = [];
        if (h.regen) t.push(`${pc(h.regen)}-kal ${h.regen > 0 ? 'gyorsabb' : 'lassabb'} gyógyulás`);
        if (h.maxHp) t.push(`${h.maxHp > 0 ? '+' : '-'}${pc(h.maxHp)} max élet`);
        if (h.dmg) t.push(`${h.dmg > 0 ? '+' : '-'}${pc(h.dmg)} sebzés`);
        if (h.dodge) t.push(`+${pc(h.dodge)} kitérés`);
        if (h.calm) t.push(`${pc(h.calm)}-kal ritkább támadás`);
        if (h.night) t.push(`${h.night > 0 ? '+' : ''}${h.night} m éjjeli látás`);
        if (h.nofatigue) t.push('a fáradtság nem gyengít harcban');
        if (h.needs) t.push(`${pc(h.needs)}-kal ${h.needs < 0 ? 'gyorsabb' : 'lassabb'} éhezés, szomjazás`);
        if (h.fatigue) t.push(`${pc(h.fatigue)}-kal ${h.fatigue < 0 ? 'gyorsabb' : 'lassabb'} fáradás`);
        if (h.rest) t.push(`${pc(h.rest)}-kal ${h.rest < 0 ? 'lassabb' : 'gyorsabb'} pihenés`);
        return t.join(', ');
    };
    if (item.herb) {
        const main = herbTxt(item.herb);
        if (main) lines.push(`${item.herb.min || 1} percig: ${main}`);
        if (item.herb.after) { const af = herbTxt(item.herb.after); if (af) lines.push(`Utána ${item.herb.after.min} percig: ${af}`); }
    }
    return lines;
}

// ===== ÖSSZEHASONLÍTÁS a felszerelt tárggyal =====
// A számszerű értékek, amiket két tárgy között összevetünk. "better": melyik irány a jobb.
const COMPARE_STATS = [
    { key: 'dmg', label: 'Sebzés', get: it => it.dmg },
    { key: 'def', label: 'Védelem', get: it => it.def },
    { key: 'hpBonus', label: 'Max HP', get: it => it.hpBonus },
    { key: 'bonusSlots', label: 'hely', get: it => it.bonusSlots },
    { key: 'maxWeightBonus', label: 'kg teherbírás', get: it => it.maxWeightBonus },
    // fáradás: a kisebb a jobb, százalékban mutatjuk
    { key: 'fatigueRate', label: '% fáradás', get: it => typeof it.fatigueRate === 'number' ? Math.round((it.fatigueRate - 1) * 100) : undefined, lowerIsBetter: true },
    { key: 'weight', label: 'kg súly', get: it => it.weight, lowerIsBetter: true, decimals: 2 }
];

// Különbségek: [{ label, diff, good }] - csak ami tényleg eltér
function itemCompareDiffs(item, other) {
    const out = [];
    for (const stat of COMPARE_STATS) {
        const a = Number(stat.get(item) || 0), b = Number(stat.get(other || {}) || 0);
        const factor = Math.pow(10, stat.decimals || 0);
        const diff = Math.round((a - b) * factor) / factor;
        if (!diff) continue;
        out.push({ label: stat.label, diff, good: stat.lowerIsBetter ? diff < 0 : diff > 0 });
    }
    return out;
}

const COMPARE_SLOT_NAMES = {
    helmet: 'Fej', torso: 'Felsőtest', armor: 'Mellény', legs: 'Láb', shoes: 'Cipő',
    backpack: 'Táska', weapon: 'Fő fegyver', secondary: 'Másodlagos fegyver', melee: 'Közelharci fegyver'
};

// A leltárban lévő felvehető tárgynál megmutatja, mi van most azon a helyen és mi változna
function itemCompareHtml(item, key) {
    const slot = SurvivalStats.equipSlot(item);
    if (!slot) return '';
    const equippedKey = (player.equipment || {})[slot];
    const slotName = COMPARE_SLOT_NAMES[slot] || slot;
    if (equippedKey === key) {
        return `<div class="text-[10px] text-emerald-400/80">Ugyanez van rajtad (${escapeAttr(slotName)}).</div>`;
    }
    const equipped = equippedKey ? (itemDatabase[equippedKey] || { name: equippedKey, icon: '📦' }) : null;
    // a tönkrement felvett tárgy nem ad bónuszt: ahhoz képest minden érték nyereség (a súlyt kivéve)
    const equippedBroken = !!equipped && SurvivalStats.isBroken(player, slot);
    const diffs = itemCompareDiffs(item, equippedBroken ? { weight: equipped.weight } : equipped);
    const chip = d => {
        const cls = d.good ? 'bg-emerald-900/70 border-emerald-500/70 text-emerald-200' : 'bg-red-950/70 border-red-600/70 text-red-200';
        const arrow = d.good ? '▲' : '▼';
        return `<span class="px-1.5 py-0.5 rounded border text-[10px] font-bold ${cls}">${arrow} ${d.diff > 0 ? '+' : ''}${d.diff} ${escapeAttr(d.label)}</span>`;
    };
    const head = equipped
        ? `<div class="flex items-center gap-2">
               <div class="inv-tile shrink-0" style="width:2.25rem">${tileIconHtml(equipped)}</div>
               <div class="min-w-0">
                   <div class="text-[9px] uppercase tracking-wide text-emerald-500/80">Most felszerelve · ${escapeAttr(slotName)}</div>
                   <div class="text-xs font-bold text-white truncate">${escapeAttr(equipped.name)}${equippedBroken ? ' <span class="text-red-400">(tönkrement)</span>' : ''}</div>
               </div>
           </div>`
        : `<div class="text-[10px] text-emerald-400/80">${escapeAttr(slotName)}: most üres</div>`;
    const body = diffs.length
        ? `<div class="text-[9px] uppercase tracking-wide text-gray-400 mt-1.5 mb-1">Ha felveszed</div><div class="flex flex-wrap gap-1">${diffs.map(chip).join('')}</div>`
        : `<div class="text-[10px] text-gray-400 mt-1.5">Nincs különbség az értékekben.</div>`;
    return head + body;
}

// ===== ZSÁKMÁNY ABLAK =====
// Kutatás (vagy győztes harc) után a talált holmi itt jelenik meg. Amit nem teszel el, az LOOT_CACHE_MINUTES
// percig az épületben marad (📦 a térképen); bárki elviheti, neked a visszatérés ingyenes.
// Bezáráskor / kilépéskor semmi nem vész el, minden ott marad.
let lootWindow = null; // { buildingId, buildingName, cache: { items, until, mine } }
let lootTimer = null;

function openLootWindow(buildingId, buildingName, cache) {
    if (!buildingId || !cache) return;
    lootWindow = { buildingId, buildingName, cache };
    renderLootWindow();
    document.getElementById('loot-modal').classList.remove('hidden');
    if (lootTimer) clearInterval(lootTimer);
    lootTimer = setInterval(() => { if (lootWindow) renderLootWindow(); }, 15000);
}

function closeLootWindow() {
    const modal = document.getElementById('loot-modal');
    if (modal) modal.classList.add('hidden');
    if (lootWindow && lootWindow.cache && lootWindow.cache.items.length) {
        logMessage(`📦 Otthagytad a zsákmány egy részét (${lootWindow.buildingName}). ${lootMinutesLeft()} percig még visszajöhetsz érte, de bárki elviheti!`);
    }
    lootWindow = null;
    if (lootTimer) { clearInterval(lootTimer); lootTimer = null; }
    if (typeof reopenClusterList === 'function') reopenClusterList(); // v0.1.153: vissza az összevont épületek listájához
}

function lootMinutesLeft() {
    if (!lootWindow) return 0;
    return Math.max(0, Math.ceil((lootWindow.cache.until - Date.now()) / 60000));
}

function renderLootWindow() {
    if (!lootWindow) return;
    const { cache, buildingName } = lootWindow;
    if (cache.until <= Date.now()) {
        logMessage(`📦 Lejárt az idő, a(z) ${buildingName} zsákmánya elveszett.`);
        lootWindow.cache.items = [];
        closeLootWindow();
        return;
    }
    document.getElementById('loot-building').textContent = buildingName + (cache.mine ? '' : ' · valaki itt hagyta');
    const weight = Math.round((player.weight || 0) * 10) / 10;
    document.getElementById('loot-capacity').textContent =
        `Hely: ${player.usedInv ?? player.inventory.length}/${player.maxInv || 10} · Súly: ${weight}/${player.maxWeight || 30} kg`;
    document.getElementById('loot-list').innerHTML = cache.items.map((it, index) => {
        const item = itemDatabase[it.key] || { name: it.key, icon: '📦', weight: 0 };
        const stats = itemStatLines(item).slice(0, 2).join(' · ');
        const w = Math.round((item.weight || 0) * it.count * 100) / 100;
        return `<div class="flex items-center gap-3 p-2 rounded-xl bg-black/30 border border-emerald-800/60">
            <div class="inv-tile shrink-0" style="width:2.75rem">${tileIconHtml(item)}${it.count > 1 ? `<span class="tile-count">×${it.count}</span>` : ''}</div>
            <div class="flex-1 min-w-0">
                <div class="text-xs font-bold text-white truncate">${escapeAttr(item.name)}</div>
                <div class="text-[10px] text-emerald-400/80 truncate">${w} kg${stats ? ' · ' + escapeAttr(stats) : ''}</div>
            </div>
            <button onclick="takeLoot(${index})" class="shrink-0 bg-emerald-800 hover:bg-emerald-700 border border-emerald-500/60 text-emerald-100 px-3 py-1.5 rounded-lg text-[11px] font-bold">Elteszem</button>
        </div>`;
    }).join('');
    const left = lootMinutesLeft();
    document.getElementById('loot-timer').textContent = `Amit itt hagysz, még ${left} percig vár rád az épületben, de bárki elviheti!`;
}

// index: egy tétel; null: mind
function takeLoot(index) {
    if (!lootWindow || typeof socket === 'undefined' || !socket) return;
    const data = { buildingId: lootWindow.buildingId };
    if (index === null) data.all = true; else data.index = index;
    socket.emit('cache_take', data);
}

if (typeof socket !== 'undefined' && socket) {
    // Kinyitás és elvétel válasza: a friss lista (ha elfogyott vagy lejárt, az ablak bezárul)
    socket.on('cache_result', (data) => {
        if (!data) return;
        if (data.message) logMessage(data.message);
        if (!data.success) {
            playSound('hit');
            if (data.gone && typeof buildingCaches !== 'undefined') {
                buildingCaches[data.buildingId] = 0;
                if (lootWindow && lootWindow.buildingId === data.buildingId) { lootWindow.cache.items = []; closeLootWindow(); }
                if (typeof refreshMapMarkers === 'function') refreshMapMarkers();
            }
            return;
        }
        if (data.message) playSound('loot');
        const cache = data.cache;
        if (!cache || !cache.items.length) {
            if (typeof buildingCaches !== 'undefined') buildingCaches[data.buildingId] = 0;
            if (lootWindow && lootWindow.buildingId === data.buildingId) { lootWindow.cache.items = []; closeLootWindow(); }
            if (typeof refreshMapMarkers === 'function') refreshMapMarkers();
            return;
        }
        openLootWindow(data.buildingId, data.buildingName || (lootWindow && lootWindow.buildingName) || 'Épület', cache);
    });
}

// ===== FELSZERELÉS JAVÍTÁSA (ugyanazok a szabályok, mint a szerveren: server.js, repair_item) =====
// Visszaadja, mi kell a javításhoz, és megvan-e: { text, ok, percent }
function repairRequirement(item) {
    // v0.1.178: ha a szokásos szerszám vagy anyag hiányzik, a szerelőkészlet is jó (a szerver is így javít)
    const r = repairRequirementBase(item);
    if (r.ok) return r;
    const home = !!(player.shelter && Array.isArray(player.shelter.stash) && typeof shelterNear === 'function' && shelterNear(player.shelter));
    const kit = (player.inventory || []).some(s => s.key === 'repair_kit' && s.count > 0) || (home && SurvivalShelter.allLists(player.shelter).flat().some(s => s && s.key === 'repair_kit' && s.count > 0));
    return kit ? { text: `${(itemDatabase.repair_kit || {}).name || 'Szerelőkészlet'} (+75%)`, ok: true, percent: 75 } : r;
}
function repairRequirementBase(item) {
    // v0.1.134: a saját menedékedben a raktár holmija is számít
    const home = !!(player.shelter && Array.isArray(player.shelter.stash) && typeof shelterNear === 'function' && shelterNear(player.shelter));
    const have = (key) => player.inventory.filter(s => s.key === key).reduce((sum, s) => sum + s.count, 0) + (home ? SurvivalShelter.allLists(player.shelter).flat().filter(s => s && s.key === key).reduce((sum, s) => sum + s.count, 0) : 0);
    const name = (key) => (itemDatabase[key] ? itemDatabase[key].name : key);
    const gear = ['helmet', 'torso', 'armor', 'legs', 'shoes', 'backpack', 'gloves'].includes(item.type);
    const firearm = item.type === 'weapon' && typeof item.reqAmmo === 'string' && item.reqAmmo.startsWith('ammo_');
    if (gear) return { text: `${name('sewing_kit')} + 1 ${name('rag')}`, ok: have('sewing_kit') > 0 && have('rag') > 0, percent: 50 };
    if (firearm) {
        if (have('gun_cleaning_kit') > 0) return { text: name('gun_cleaning_kit'), ok: true, percent: 50 };
        if (have('machine_oil') > 0 && have('rag') > 0) return { text: `1 ${name('machine_oil')} + 1 ${name('rag')}`, ok: true, percent: 25 };
        return { text: `${name('gun_cleaning_kit')} (+50%), vagy 1 ${name('machine_oil')} + 1 ${name('rag')} (+25%)`, ok: false, percent: 50 };
    }
    const tools = ['claw_hammer', 'pliers', 'multitool', 'toolbox'];
    return { text: `1 ${name('duct_tape')} + ${tools.map(name).join(' / ')}`, ok: have('duct_tape') > 0 && tools.some(k => have(k) > 0), percent: 40 };
}

// ===== "MIRE JÓ?" =====
// A tárgy lapján: mire használható (receptekből, javításból, fényből, lőszerből, passzív hatásból összerakva).
// Visszaad: [{ icon, label, text }]
function itemUses(key) {
    const item = itemDatabase[key];
    if (!item) return [];
    const name = (k) => (itemDatabase[k] ? itemDatabase[k].name : k);
    const list = (names, max = 5) => {
        const unique = [...new Set(names)];
        return unique.slice(0, max).join(', ') + (unique.length > max ? ` és még ${unique.length - max}` : '');
    };
    // a szilveszteri recepteket csak szilveszterkor áruljuk el (v0.1.36.2)
    const recipes = (window.craftingRecipes || []).filter(r => r.event !== 'newyear' || (typeof newYearActive !== 'undefined' && newYearActive));
    const toolOptions = (entry) => (window.RecipeTools ? RecipeTools.toolOptions(entry) : (Array.isArray(entry) ? entry : [entry]));
    const fire = (window.RecipeTools && RecipeTools.FIRE_STARTERS) || ['matchbox', 'ferro_rod'];
    const uses = [];
    const add = (icon, label, text) => uses.push({ icon, label, text });

    const hand = recipes.filter(r => !r.station);
    const station = recipes.filter(r => r.station);
    const asIngredient = hand.filter(r => r.req && r.req[key]);
    if (asIngredient.length) add('🔨', asIngredient.every(r => r.cat === 'Szétszerelés') ? 'Szétszedhető' : 'Alapanyag', list(asIngredient.map(r => r.name)));
    const asTool = hand.filter(r => (r.tools || []).some(entry => toolOptions(entry).includes(key)));
    if (asTool.length) add('🛠️', 'Szerszám (kopik)', list(asTool.map(r => r.name)));
    const waters = (window.RecipeTools && RecipeTools.WATER_SOURCES) || [];
    if (waters.includes(key)) {
        const waterRecipes = hand.filter(r => r.water);
        if (waterRecipes.length) add('💧', 'Víz receptekhez', list(waterRecipes.map(r => r.name)));
    }
    if (fire.includes(key)) {
        const fireRecipes = hand.filter(r => r.fire);
        if (fireRecipes.length) add('🔥', key === fire[0] ? 'Tűzgyújtás (elfogy)' : 'Tűzgyújtás (kopik)', list(fireRecipes.map(r => r.name)));
    }
    const atStation = station.filter(r => (r.req && r.req[key]) || (r.tools || []).some(entry => toolOptions(entry).includes(key)));
    const smelter = atStation.filter(r => r.station === 'smelter');
    const workshop = atStation.filter(r => r.station === 'workshop');
    if (smelter.length) add('🔥', 'Olvasztóban (város vagy menedék)', list(smelter.map(r => r.name)));
    if (workshop.length) add('🔨', 'Műhelyben (város vagy menedék)', list(workshop.map(r => r.name)));
    // Menedék építése (v0.1.12)
    if (window.SurvivalShelter) {
        const builds = [];
        Object.values(SurvivalShelter.STRUCTURES).forEach(def => def.levels.forEach(l => { if (l.req && l.req[key]) builds.push(l.name); }));
        if (builds.length) add('🏚', 'Menedék építése', list(builds));
        if (key === SurvivalShelter.CLAIM_ITEM) add('🏚', 'Menedék', 'ezzel teheted egy épületet a menedékeddé (elfogy)');
    }

    // Javítás (ugyanaz a szabály, mint a szerveren)
    if (key === 'sewing_kit') add('🔧', 'Javítás', 'ruha, páncél, sisak, cipő és táska (+50%, 1 ronggyal)');
    if (key === 'rag') add('🔧', 'Javítás', 'varrókészlettel ruha és páncél; gépolajjal lőfegyver');
    if (key === 'gun_cleaning_kit') add('🔧', 'Javítás', 'lőfegyverek (+50%)');
    if (key === 'machine_oil') add('🔧', 'Javítás', 'lőfegyver gyorsjavítása 1 ronggyal (+25%)');
    if (key === 'duct_tape') add('🔧', 'Javítás', 'közelharci fegyver, íj, parittya (+40%, kalapáccsal / fogóval)');
    if (['claw_hammer', 'pliers', 'multitool', 'toolbox'].includes(key)) add('🔧', 'Javítás', 'közelharci fegyver, íj, parittya (+40%, 1 ragasztószalaggal)');
    if (key === 'toolbox') add('🧰', 'Pótolja', list(((window.RecipeTools && RecipeTools.TOOLBOX_REPLACES) || []).map(name), 9));

    // Fény és üzemanyag
    if (item.light) add('💡', 'Fényforrás', 'éjszaka magától ég, ha a leltáradban van: messzebbre látsz és minden épületet látsz');
    const fuelFor = Object.keys(itemDatabase).filter(k => itemDatabase[k].light && itemDatabase[k].light.fuel === key);
    if (fuelFor.length) add('⛽', 'Üzemanyag', list(fuelFor.map(name)));
    if (key === 'power_bank') add('🔋', 'Töltés', list(Object.keys(itemDatabase).filter(k => itemDatabase[k].light && itemDatabase[k].light.fuel === 'aa_batteries').map(name)));

    // Lőszer
    if (item.type === 'ammo') {
        const weapons = Object.keys(itemDatabase).filter(k => itemDatabase[k].reqAmmo === key);
        if (weapons.length) add('🎯', 'Lőszer ehhez', list(weapons.map(name)));
    }
    if (SurvivalStats.isBeltItem && SurvivalStats.isBeltItem(key, item)) add('🎒', 'Kiegészítő', `a karakterre téve hat (${SurvivalStats.BELT_SIZE || 9} hely)`);
    if (key === 'repair_kit') add('🔧', 'Javítás', 'bármilyen kopott felszerelést nagyot javít, terepen is (a tárgy lapján: Javítás)');

    if (['valuable', 'collectible', 'artifact'].includes(item.type)) add('💰', 'Értéktárgy', 'a kereskedőnél jó pénzt kapsz érte');
    // Később jövő funkciók
    if (key === 'antirad_pills') add('☢️', 'Sugárzás ellen', 'a vörös (sugárzó) zónákkal érkezik (hamarosan)');

    if (uses.length === 0) {
        if (SurvivalStats.isConsumable(item)) add('🍽️', 'Fogyasztható', 'a hatását fent látod');
        else if (SurvivalStats.isEquippable(item)) add('🧥', 'Felvehető', 'a bónuszait fent látod');
    }
    return uses;
}

function itemUsesHtml(key) {
    const uses = itemUses(key);
    if (uses.length === 0) return '';
    return `<div class="text-[10px] font-bold tracking-wider text-amber-400 uppercase mb-1">Mire jó?</div>`
        + uses.map(u => `<div class="text-[10px] text-gray-300 leading-snug">${u.icon} <span class="font-bold text-amber-200">${escapeAttr(u.label)}:</span> ${escapeAttr(u.text)}</div>`).join('');
}

function repairItem(ref) {
    if (typeof socket === 'undefined' || !socket || !ref) return;
    const rd = ref.source === 'eq' ? { source: 'eq', slot: ref.slot } : { source: 'inv', index: ref.index };
    const at = typeof craftAtNear === 'function' ? craftAtNear() : null; // műhelyben kétszer annyit javít (v0.1.48)
    if (at) rd.buildingId = at.id;
    socket.emit('repair_item', rd);
}

// ===== TÁRGY LAP (alulról felcsúszó részletek és gombok) =====
let itemSheetRef = null; // { source: 'inv', index, key } vagy { source: 'eq', slot, key }

function openItemSheet(source, ref) {
    if (source === 'inv') {
        const slot = player.inventory[ref];
        if (!slot) return;
        itemSheetRef = { source, index: ref, key: slot.key };
    } else if (source === 'belt') { // kiegészítő (v0.1.105)
        const slot = SurvivalStats.beltList(player)[ref];
        if (!slot) return;
        itemSheetRef = { source, index: ref, key: slot.key };
    } else {
        const key = player.equipment && player.equipment[ref];
        if (!key) return; // üres felszerelési hely
        itemSheetRef = { source, slot: ref, key };
    }
    renderItemSheet();
    document.getElementById('item-sheet').classList.remove('hidden');
}

function closeItemSheet() {
    itemSheetRef = null;
    const sheet = document.getElementById('item-sheet');
    if (sheet) sheet.classList.add('hidden');
}

// Állapotváltozás után: ha a tárgy még ott van, frissül; ha elfogyott / levették, a lap bezárul
function refreshItemSheet() {
    if (!itemSheetRef) return;
    const current = itemSheetRef.source === 'inv'
        ? (player.inventory[itemSheetRef.index] || {}).key
        : itemSheetRef.source === 'belt' ? (SurvivalStats.beltList(player)[itemSheetRef.index] || {}).key
        : (player.equipment || {})[itemSheetRef.slot];
    if (current !== itemSheetRef.key) { closeItemSheet(); return; }
    renderItemSheet();
}

// meleg szettek (v0.1.73): melyik szett, hány darab van rajtad, mit ad 3 és 5 darab
function itemSetHtml(item) {
    const S = item && item.set && SurvivalStats.SETS && SurvivalStats.SETS[item.set]; if (!S) return '';
    const pieces = Object.entries(itemDatabase).filter(([, it]) => it.set === item.set && !it.plus && !it.attOf); // v0.1.156: a fejlesztett változatok nem külön darabok
    const eqB = Object.values(player.equipment || {}).filter(Boolean).map(k => (window.ItemKeys ? ItemKeys.base(k) : k));
    const eq = { ...eqB };
    const worn = pieces.filter(([k]) => eqB.includes(k)).length;
    return `<div class="sg-set"><b>${escapeAttr(S.name)} · ${worn} / ${pieces.length} rajtad</b>
        <div class="${worn >= 3 ? 'on' : ''}">3 darab: ${escapeAttr(SurvivalStats.SET_TEXT(S.half))}</div><div class="${worn >= 5 ? 'on' : ''}">5 darab: ${escapeAttr(SurvivalStats.SET_TEXT(S.full))}</div>
        <small>${pieces.map(([k, it]) => `<span class="${Object.values(eq).includes(k) ? 'on' : ''}">${escapeAttr(it.name)}</span>`).join(' · ')}</small></div>`;
}
function renderItemSheet() {
    const ref = itemSheetRef;
    if (!ref) return;
    const item = itemDatabase[ref.key] || { name: ref.key, icon: '📦', desc: '', weight: 0 };
    const slot = ref.source === 'inv' ? player.inventory[ref.index] : ref.source === 'belt' ? SurvivalStats.beltList(player)[ref.index] : { key: ref.key, count: 1 };
    const count = (slot && slot.count) || 1;
    document.getElementById('item-sheet-icon').innerHTML = tileIconHtml(item);
    document.getElementById('item-sheet-name').textContent = item.name + (item.bound && player.keepsakeName ? ` · „${player.keepsakeName}”` : '') + (count > 1 ? `  ×${count}` : '') + (item.kg && slot && slot.kg ? ` · ${sgKg(slot.kg)}` : '');
    document.getElementById('item-sheet-desc').textContent = itemFlavorText(item.desc);

    const weight = Math.round(SurvivalStats.slotWeight(slot || { count }, item) * 100) / 100;
    const GSm = window.SurvivalGunsmith, eqGun = ref.source === 'eq' && GSm && GSm.SLOTS.includes(ref.slot);
    const modNames = eqGun ? GSm.attachList(player, ref.slot).map(k => (itemDatabase[k] || {}).name).filter(Boolean) : [];
    const partNames = eqGun ? GSm.modsOf(player, ref.slot).map(k => (itemDatabase[k] || {}).name).filter(Boolean) : [];
    let realDmg = '';
    if (eqGun && item.reqAmmo && typeof item.dmg === 'number') { // finomítással, alkatrészekkel, kiegészítőkkel együtt (v0.1.100)
        const rf = player.refine && player.refine[ref.slot], rm = rf && rf.key === ref.key ? 1 + 0.05 * Math.min(3, Number(rf.lvl) || 0) : 1;
        const d = Math.round(item.dmg * GSm.dmgMult(player, ref.slot, rm)); if (d !== item.dmg) realDmg = ` · Valódi sebzés: ${d}`;
    }
    document.getElementById('item-sheet-meta').textContent = `Súly: ${weight} kg` + (ref.source === 'eq' ? ' · Felszerelve' : ref.source === 'belt' ? ' · Kiegészítőként rajtad: hat' : SurvivalStats.isBeltItem && SurvivalStats.isBeltItem(ref.key, item) ? ' · Csak kiegészítőként hat' : '') + realDmg + (modNames.length ? ` · Kiegészítők: ${modNames.join(', ')}` : '') + (partNames.length ? ` · Beépítve: ${partNames.join(', ')}` : '')
        + (item.type === 'blueprint' && (player.blueprints || []).includes(item.learn) ? ' · Már ismered' : '');
    // Tartósság: a leltárban a slot "dur" mezője, felvett tárgynál az equipmentDur
    const durSlot = ref.source === 'inv' || ref.source === 'belt' ? slot : { key: ref.key, dur: SurvivalStats.equipmentDur(player, ref.slot) ?? undefined, rep: (player.equipmentRep && player.equipmentRep[ref.slot]) || 0 };
    const broken = item.wear && durSlot && durSlot.dur !== undefined && durSlot.dur <= 0;
    const repairInfo = item.wear && durSlot && durSlot.dur !== undefined && durSlot.dur < item.durability ? repairRequirement(item) : null;
    // a tönkrement tárgy értékei áthúzva: most nem adnak semmit
    // hal: a saját súlya szerint (v0.1.45)
    const fishKg = item.kg && slot && slot.kg && window.SurvivalHunting ? slot.kg : 0;
    const statItem = fishKg ? { ...item, effects: { ...item.effects, hunger: SurvivalHunting.rawHunger(fishKg) } } : item;
    const freshMs = item.shelfH ? sgFreshLeft(slot) : null;
    document.getElementById('item-sheet-stats').innerHTML = itemStatLines(statItem).concat(fishKg ? [`Sütve: ${SurvivalHunting.portions(fishKg)} adag`] : []).concat(item.shelfH ? [freshMs !== null ? `Még friss: ${sgFreshText(freshMs)}` : `Romlandó (kb. ${item.shelfH >= 48 ? Math.round(item.shelfH / 24) + ' nap' : item.shelfH + ' óra'})`] : [])
        .map(line => broken
            ? `<span class="px-1.5 py-0.5 rounded bg-gray-900/80 border border-gray-700/60 text-[10px] font-bold text-gray-500 line-through">${escapeAttr(line)}</span>`
            : `<span class="px-1.5 py-0.5 rounded bg-emerald-950/80 border border-emerald-700/60 text-[10px] font-bold text-emerald-200">${escapeAttr(line)}</span>`).join('');
    { const md = !broken && sgMyDamage(item, ref); if (md) document.getElementById('item-sheet-stats').insertAdjacentHTML('beforeend', `<span class="px-1.5 py-0.5 rounded bg-amber-950/80 border border-amber-700/60 text-[10px] font-bold text-amber-200" title="A képességeiddel, az étel/szer hatásával${md.worn ? ', a finomítással és a kiegészítőkkel' : ''} együtt">Neked: ${md.lo}–${md.hi} · krit ${md.cc}% (${md.critLo}–${md.critHi})${md.tired ? ` · fáradt: −${md.tired}%` : ''}${md.worn ? '' : ' · felszerelve pontos'}</span>`); }
    document.getElementById('item-sheet-dur').innerHTML = durabilityHtml(durSlot, item)
        + (broken ? `<div class="text-[10px] font-bold text-red-400 mt-1">💥 Tönkrement: amíg meg nem javítod, nem ad bónuszt.</div>` : '')
        + (repairInfo ? `<div class="text-[9px] mt-0.5 ${repairInfo.ok ? 'text-sky-300/90' : 'text-red-400/90'}">🔧 Javítás (+${repairInfo.percent}%): ${escapeAttr(repairInfo.text)}</div>` : '')
        + (ref.source === 'inv' ? scrapInfoHtml(ref.key) : '')
        + itemSetHtml(item);
    const usesBox = document.getElementById('item-sheet-uses');
    if (usesBox) {
        const html = itemUsesHtml(ref.key);
        usesBox.innerHTML = html;
        usesBox.classList.toggle('hidden', !html);
    }
    const compare = document.getElementById('item-sheet-compare');
    if (compare) {
        const html = ref.source === 'inv' ? itemCompareHtml(item, ref.key) : '';
        compare.innerHTML = html;
        compare.classList.toggle('hidden', !html);
    }

    const btn = (label, cls, action) => `<button onclick="${action}" class="flex-1 ${cls} text-white py-2.5 rounded-lg text-xs font-bold">${label}</button>`;
    let actions = '';
    if (ref.source === 'inv') {
        if (SurvivalStats.isConsumable(item)) {
            actions += btn('Használ', 'bg-amber-600 hover:bg-amber-500', `itemSheetAction('use')`);
            const pinned = (player.quickbar || []).includes(ref.key);
            actions += btn(pinned ? '📌 Levesz' : '📌 Gyorssáv', 'bg-slate-700 hover:bg-slate-600', `itemSheetAction('pin')`);
        }
        else if (QB_SPECIAL.includes(item.special)) { // v0.1.264: tűzijáték, csillagszóró, duda a gyorssávra
            const pinned = (player.quickbar || []).includes(ref.key);
            actions += btn(pinned ? '📌 Levesz' : '📌 Gyorssáv', 'bg-slate-700 hover:bg-slate-600', `itemSheetAction('pin')`);
        }
        else if (SurvivalStats.isEquippable(item)) actions += btn('Felvesz', 'bg-emerald-700 hover:bg-emerald-600', `itemSheetAction('equip')`);
        // v0.1.34: tervrajz elolvasása, kiegészítő felszerelése lőfegyverre
        if (item.type === 'carcass') actions += btn(ref.key === 'pheasant_carcass' ? 'Megkopasztom' : 'Megnyúzom', 'bg-emerald-700 hover:bg-emerald-600', `socket.emit('skin_carcass',{key:'${ref.key}'});closeItemSheet()`);
        if (item.special) actions += btn({ firework: 'Fellövöm', sparkler: 'Meggyújtom', horn: 'Megfújom', bottle: 'Kinyitom', treasure: 'Követem', treasure_mil: 'Követem', piggy: 'Feltöröm', coinbox: 'Feltöröm' }[item.special] || 'Használ', 'bg-amber-600 hover:bg-amber-500', `socket.emit('special_use',{key:'${ref.key}'});closeItemSheet()`);
        if (item.storage) actions += btn('🏠 Beépítem a menedékbe', 'bg-emerald-700 hover:bg-emerald-600', `closeItemSheet();placeStorage('${ref.key}')`); // v0.1.60
        if (item.trap) actions += btn('🪤 Kihelyezem', 'bg-amber-700 hover:bg-amber-600', `closeItemSheet();socket.emit('trap_place',{key:'${ref.key}'})`); // v0.1.61
        if (ref.key === 'hideout_box') actions += btn('🕳 Elásom itt', 'bg-amber-700 hover:bg-amber-600', `closeItemSheet();buryHideout()`);
        if (ref.key === 'lotto_ticket') actions += btn('🎟 Megnézem a számaimat', 'bg-amber-700 hover:bg-amber-600', `closeItemSheet();socket.emit('lotto_ticket_view')`); // v0.1.174
        if (ref.key === 'spoiled_food') actions += btn('🗑 Az összes romlottat kidobom', 'bg-red-900 hover:bg-red-800', `closeItemSheet();discardSpoiled()`); // v0.1.173
        if (ref.key === 'safehouse_kit') actions += btn('🏚 Itt rendezem be a rejtekházat', 'bg-amber-700 hover:bg-amber-600', `closeItemSheet();placeSafehouse()`); // v0.1.169
        if (item.collect && window.SurvivalCollect) { // téli gyűjtemény (v0.1.75)
            const onSheet = ((player.collections || {})[item.collect] || []).includes(ref.key);
            actions += btn('🔮 Megnézem', 'bg-emerald-700 hover:bg-emerald-600', `closeItemSheet();viewCollectible('${ref.key}')`);
            actions += onSheet ? btn('Gyűjtőlap', 'bg-gray-800 hover:bg-gray-700', `closeItemSheet();openCollect()`) : btn('Gyűjtőlapra teszem', 'bg-sky-700 hover:bg-sky-600', `closeItemSheet();socket.emit('collect_add',{key:'${ref.key}'})`);
        }
        if (item.type === 'crate') actions += btn('📦 Kinyitom', 'bg-amber-700 hover:bg-amber-600', `closeItemSheet();openCrate('${ref.key}',${ref.index})`); // Zóna láda (v0.1.59)
        if (item.wallet) actions += btn('💰 Megnyitom', 'bg-amber-700 hover:bg-amber-600', `closeItemSheet();openWallet()`); // v0.1.53
        if (SurvivalStats.isBeltItem && SurvivalStats.isBeltItem(ref.key, item)) actions += btn('Kiegészítőnek', 'bg-emerald-700 hover:bg-emerald-600', `socket.emit('belt_put',{index:${ref.index}});closeItemSheet()`); // v0.1.105
        if (window.SurvivalRelics && SurvivalRelics.RELICS[ref.key]) actions += player.relic === ref.key ? btn('Leveszem', 'bg-gray-800 hover:bg-gray-700', `closeItemSheet();socket.emit('relic_equip',{key:null})`) : btn('Viselem (relikvia)', 'bg-amber-700 hover:bg-amber-600', `closeItemSheet();socket.emit('relic_equip',{key:'${ref.key}'})`); // v0.1.152
        if (window.SurvivalRelics && SurvivalRelics.WALL_ITEMS[ref.key] && typeof openRelics === 'function') actions += btn('Kiállítom (menedék)', 'bg-emerald-700 hover:bg-emerald-600', `closeItemSheet();openRelics('wall')`);
        if (item.type === 'book' && typeof bookSheetAction === 'function') actions += bookSheetAction(ref.key, btn); // könyv (v0.1.97)
        if (item.type === 'blueprint') actions += btn('Elolvasom', 'bg-emerald-700 hover:bg-emerald-600', `socket.emit('learn_blueprint',{key:'${ref.key}'});closeItemSheet()`);
        if (item.attach && window.SurvivalGunsmith) { // kiegészítő: csak a hozzá illő felvett lőfegyverre (v0.1.100)
            const G = window.SurvivalGunsmith;
            const guns = G.SLOTS.filter(sl => { const k = player.equipment && player.equipment[sl], w = k && itemDatabase[k]; return w && w.reqAmmo && G.fits(ref.key, G.kindOf(k, w), k); });
            if (!guns.length) actions += btn('Nincs hozzá illő lőfegyvered', 'bg-slate-700 opacity-50', '');
            guns.forEach(sl => {
                const w = itemDatabase[player.equipment[sl]];
                actions += btn(guns.length > 1 ? `Rá: ${escapeAttr(w.name).slice(0, 18)}` : 'Fegyverre szerelem', 'bg-emerald-700 hover:bg-emerald-600', `socket.emit('mod_attach',{target:{src:'eq',slot:'${sl}'},attIndex:${ref.index}});closeItemSheet()`);
            });
        }
        if (item.gunUpgrade && window.SurvivalGunsmith) { // fejlesztett alkatrész: beépítés műhelyben (v0.1.100)
            const G = window.SurvivalGunsmith;
            const guns = G.SLOTS.filter(sl => { const k = player.equipment && player.equipment[sl], w = k && itemDatabase[k]; return w && w.reqAmmo && G.kindOf(k, w); });
            if (!guns.length) actions += btn('Nincs felvett lőfegyvered', 'bg-slate-700 opacity-50', '');
            guns.forEach(sl => {
                const w = itemDatabase[player.equipment[sl]];
                actions += btn(guns.length > 1 ? `Beépítem: ${escapeAttr(w.name).slice(0, 14)}` : 'Beépítem (műhelyben)', 'bg-emerald-700 hover:bg-emerald-600', `gunPartInstall('${ref.key}','${sl}');closeItemSheet()`);
            });
        }
        if (repairInfo) actions += btn('Javít', `bg-sky-800 hover:bg-sky-700${repairInfo.ok ? '' : ' opacity-50'}`, `itemSheetAction('repair')`);
        // v0.1.164: fényforrás ki/be (a lekapcsolt fény nem fogy; lángot csak gyufával lehet újragyújtani)
        if (item.light && ref.source === 'inv') actions += btn(player.lightOff ? 'Fény bekapcsolása' : 'Fény lekapcsolása', 'bg-stone-700 hover:bg-stone-600', `socket.emit('light_toggle');closeItemSheet()`);
        // Lámpa: elem / olaj behelyezése vagy powerbankos töltés (kézzel, v0.1.19)
        const lampSlot = player.inventory[ref.index];
        if (item.light && item.light.fuel && lampSlot && lampSlot.dur !== undefined && lampSlot.dur < item.durability - 0.5) {
            const fuelCount = invCountClient(item.light.fuel), fuelName = (itemDatabase[item.light.fuel] || {}).name || 'töltet';
            actions += btn(`🔋 ${escapeAttr(fuelName)} be (${fuelCount})`, `bg-amber-700 hover:bg-amber-600${fuelCount ? '' : ' opacity-50'}`, `refuelLamp(${ref.index},'fuel')`);
            if (item.light.fuel === 'aa_batteries' && invCountClient('power_bank')) actions += btn('🔌 Powerbankkal', 'bg-sky-800 hover:bg-sky-700', `refuelLamp(${ref.index},'power_bank')`);
        }
        if (ref.key === 'shelter_kit' && ref.source === 'inv' && typeof startShelterClaim === 'function') actions += btn(player.shelter ? 'Menedékem' : 'Menedék lerakása', 'bg-green-800 hover:bg-green-700', player.shelter ? 'closeItemSheet();openShelterModal()' : 'closeItemSheet();startShelterClaim()'); // v0.1.248
        const lockSlot = ref.source === 'inv' ? player.inventory[ref.index] : null, locked = sgIsLocked(ref.key, lockSlot); // v0.1.237; v0.1.256: darabonként
        actions += btn(locked ? 'Feloldás' : 'Rögzítés', locked ? 'bg-amber-700 hover:bg-amber-600' : 'bg-stone-700 hover:bg-stone-600', `socket.emit('inv_lock',{key:'${ref.key}'${Number.isInteger(ref.index) ? `,index:${ref.index}` : ''}});closeItemSheet()`);
        if (!locked) scrapRecipesFor(ref.key).forEach(r => {
            const st = scrapStatus(r);
            actions += btn('🔧 Szétszed', `bg-amber-900 hover:bg-amber-800${st.ok ? '' : ' opacity-50'}`, `scrapItem('${r.key}')`);
        });
        if (item.bound) actions += btn('✎ Elnevezem', 'bg-amber-700 hover:bg-amber-600', `keepsakeRename()`);
        if (!item.bound && !locked) actions += btn(count > 1 ? 'Eldob 1 db' : 'Eldob', 'bg-red-900/80 hover:bg-red-800', `itemSheetAction('drop')`); // v0.1.153: az emléktárgy nem dobható el
    } else if (ref.source === 'belt') { // kiegészítő (v0.1.105)
        if (item.wallet) actions += btn('💰 Megnyitom', 'bg-amber-700 hover:bg-amber-600', `closeItemSheet();openWallet()`);
        actions += btn('Leveszem a hátizsákba', 'bg-red-900/80 hover:bg-red-800', `socket.emit('belt_take',{index:${ref.index}});closeItemSheet()`);
    } else {
        if (repairInfo) actions += btn('Javít', `bg-sky-800 hover:bg-sky-700${repairInfo.ok ? '' : ' opacity-50'}`, `itemSheetAction('repair')`);
        actions += btn('Levesz', 'bg-red-900/80 hover:bg-red-800', `itemSheetAction('unequip')`);
        const nMods = eqGun ? GSm.attachList(player, ref.slot).length + GSm.modsOf(player, ref.slot).length : 0;
        if (nMods) actions += btn(`Kiegészítők (${nMods})`, 'bg-slate-700 hover:bg-slate-600', `gunModsActions('${ref.slot}')`);
    }
    const actEl = document.getElementById('item-sheet-actions');
    actEl.classList.remove('flex-wrap');
    actEl.innerHTML = actions;
}
// a felvett lőfegyver kiegészítői és beépített alkatrészei egyenként leszerelhetők (v0.1.100)
function gunModsActions(slot) {
    const G = window.SurvivalGunsmith, el = document.getElementById('item-sheet-actions');
    if (!G || !el) return;
    const b = (label, action, cls) => `<button onclick="${action}" class="${cls || 'bg-slate-700 hover:bg-slate-600'} text-white py-2.5 px-3 rounded-lg text-xs font-bold" style="flex:1 1 45%">${label}</button>`;
    let html = '';
    Object.entries(G.attachMap(player, slot)).forEach(([mt, k]) => { const it = itemDatabase[k]; if (it) html += b(`${escapeAttr(it.name)} le`, `socket.emit('mod_detach',{slot:'${slot}',mount:'${mt}'});closeItemSheet()`); });
    G.modsOf(player, slot).forEach(k => { const it = itemDatabase[k]; if (it) html += b(`${escapeAttr(it.name)} ki (műhely)`, `gunPartRemove('${k}','${slot}');closeItemSheet()`); });
    html += b('Vissza', `openItemSheet('eq','${slot}')`, 'bg-emerald-800 hover:bg-emerald-700');
    el.classList.add('flex-wrap');
    el.innerHTML = html;
}

// fejlesztett alkatrész be- és kiszerelése: a menedék műhelyében vagy egy térképen lévő műhely mellett (v0.1.100)
function gunPartInstall(key, slot) { const at = typeof craftAtNear === 'function' ? craftAtNear() : null; socket.emit('gun_part_install', { key, slot, ...(at ? { buildingId: at.id } : {}) }); }
function gunPartRemove(key, slot) { const at = typeof craftAtNear === 'function' ? craftAtNear() : null; socket.emit('gun_part_remove', { key, slot, ...(at ? { buildingId: at.id } : {}) }); }
function refuelLamp(index, how) { socket.emit('refuel_light', { index, with: how }); }
socket.on('gear_result', (d) => { if (d && d.message) { logMessage((d.success ? '' : '⚠️ ') + d.message); if (!d.success && typeof showToast === 'function') showToast(d.message); else playSound('craft'); } });
socket.on('refuel_result', (d) => {
    if (d && d.message) logMessage((d.success ? '' : '⚠️ ') + d.message);
    if (d && d.success) { playSound('craft'); setTimeout(() => { if (itemSheetRef) openItemSheet(itemSheetRef.source, itemSheetRef.source === 'inv' ? itemSheetRef.index : itemSheetRef.slot); }, 0); }
});

function itemSheetAction(action) {
    const ref = itemSheetRef;
    if (!ref) return;
    if (action === 'use' || action === 'equip') inventoryAction(ref.index);
    else if (action === 'drop') dropItem(ref.index);
    else if (action === 'unequip') unequip(ref.slot);
    else if (action === 'repair') repairItem(ref);
    else if (action === 'pin') togglePin(ref.key);
    // Fogyasztás / felvétel / levétel után a lap bezárul; eldobásnál és javításnál nyitva marad
    if (action !== 'drop' && action !== 'repair' && action !== 'pin') closeItemSheet();
}

// A leltár gombja: a tárgy KULCSÁT küldjük a szervernek (nem a sorszámát)
function inventoryAction(index) {
    const slot = player.inventory[index];
    if (!slot) return;
    const item = itemDatabase[slot.key];
    if (SurvivalStats.isConsumable(item)) useItem(slot.key, index);
    else if (SurvivalStats.isEquippable(item)) equipItem(slot.key, SurvivalStats.equipSlot(item), index);
}

// ===== SZÉTSZEDÉS A TÁRGY LAPJÁN (v0.1.11) =====
// A "Szétszerelés" receptek nem a barkácslistában vannak, hanem a tárgy lapján egy gombbal.
const SCRAP_CAT = 'Szétszerelés';
function scrapRecipesFor(key) {
    return (window.craftingRecipes || []).filter(r => r.cat === SCRAP_CAT && !r.station && r.req && r.req[key]);
}
function scrapStatus(r) {
    // v0.1.163: otthon a menedék tárolóiban lévő szerszám és anyag is számít (mint a barkácsnál; a szerver is így nézi)
    const home = !!(player.shelter && Array.isArray(player.shelter.stash) && typeof shelterNear === 'function' && shelterNear(player.shelter));
    const pool = (player.inventory || []).concat(home ? SurvivalShelter.allLists(player.shelter).flat() : []);
    const have = (k) => pool.filter(s => s && (s.key === k || (window.ItemKeys && ItemKeys.base(s.key) === k))).reduce((n, s) => n + (s.count || 0), 0);
    const name = (k) => (itemDatabase[k] ? itemDatabase[k].name : k);
    const options = (entry) => (window.RecipeTools ? RecipeTools.toolOptions(entry) : (Array.isArray(entry) ? entry : [entry]));
    const missing = [];
    Object.entries(r.req).forEach(([k, q]) => { if (have(k) < q) missing.push(`${q} db ${name(k)}`); });
    (r.tools || []).forEach(entry => { const o = options(entry); if (!o.some(k => have(k) > 0 || Object.values(player.equipment || {}).includes(k))) missing.push(o.map(name).join(' / ')); });
    const result = itemDatabase[r.result || r.key] || {};
    return { ok: missing.length === 0, missing, gives: `${r.count || 1} db ${result.name || ''}` };
}
function scrapItem(recipeKey) {
    const r = (window.craftingRecipes || []).find(x => x.key === recipeKey);
    if (!r) return;
    const st = scrapStatus(r);
    if (!st.ok) { logMessage(`Szétszedéshez kell: ${st.missing.join(', ')}`); playSound('hit'); return; }
    const ref = itemSheetRef;
    if (typeof socket !== 'undefined' && socket) {
        socket.emit('craft_item', { recipeKey, ...(ref && ref.source === 'inv' ? { index: ref.index } : {}) });
    }
    closeItemSheet();
}
function scrapInfoHtml(key) {
    return scrapRecipesFor(key).map(r => {
        const st = scrapStatus(r);
        const tools = (r.tools || []).map(e => (window.RecipeTools ? RecipeTools.toolOptions(e) : [].concat(e)).map(k => (itemDatabase[k] || {}).name || k).join(' / ')).join(', ');
        const need = Object.entries(r.req).filter(([, q]) => q > 1).map(([k, q]) => `${q} db kell`).join('');
        return `<div class="text-[10px] mt-1 ${st.ok ? 'text-amber-200/90' : 'text-red-400/90'}">🔧 Szétszedve: <b>${escapeAttr(st.gives)}</b>${need ? ` (${escapeAttr(need)})` : ''}${tools ? ` · szerszám: ${escapeAttr(tools)}` : ''}</div>`;
    }).join('');
}

// ===== GYORSSÁV (v0.1.10) =====
// 3 hely a térkép alján: egy koppintással használod a kitűzött tárgyat (kötszer, víz, étel...).
const QUICKBAR_SIZE = 3;
const QB_SPECIAL = ['firework', 'sparkler', 'horn']; // v0.1.264: ezek is kitűzhetők a gyorssávra (a kártyájuk saját gombjával sülnek el)
function quickbarList() {
    const owned = (k) => (player.inventory || []).some(s => s.key === k && s.count > 0);
    const bar = Array.isArray(player.quickbar) ? player.quickbar.slice(0, QUICKBAR_SIZE).map(k => (k && owned(k) ? k : null)) : [];
    while (bar.length < QUICKBAR_SIZE) bar.push(null);
    return bar;
}

// Kitűzés: az első üres helyre (ha nincs, az elsőt cseréli); ha már kint van, leveszi
function togglePin(key) {
    if (typeof socket === 'undefined' || !socket) return;
    const bar = quickbarList();
    const at = bar.indexOf(key);
    if (at >= 0) { socket.emit('set_quickbar', { slot: at, key: null }); return; }
    const free = bar.indexOf(null);
    socket.emit('set_quickbar', { slot: free >= 0 ? free : 0, key });
}

function quickbarTap(i) {
    const key = quickbarList()[i];
    if (!key) {
        logMessage('📌 Tűzz ki ide egy tárgyat: Készlet → koppints a tárgyra → „📌 Gyorssáv”.');
        return;
    }
    if (player.combat) { logMessage('Harc közben a harci ablakból gyógyíthatsz.'); return; }
    const have = (player.inventory || []).filter(s => s.key === key).reduce((n, s) => n + (s.count || 0), 0);
    if (have < 1) { logMessage(`Elfogyott: ${(itemDatabase[key] || {}).name || key}`); playSound('hit'); return; }
    if (QB_SPECIAL.includes((itemDatabase[key] || {}).special)) { socket.emit('special_use', { key }); return; } // v0.1.264
    useItem(key);
}

function renderQuickbar() {
    const box = document.getElementById('quickbar');
    if (!box) return;
    const bar = quickbarList();
    box.innerHTML = bar.map((key, i) => {
        if (!key) return `<button class="qb-slot qb-empty" onclick="quickbarTap(${i})" aria-label="Üres gyorssáv hely">+</button>`;
        const item = itemDatabase[key] || { name: key, icon: '📦' };
        const have = (player.inventory || []).filter(s => s.key === key).reduce((n, s) => n + (s.count || 0), 0);
        return `<button class="qb-slot${have ? '' : ' qb-out'}" onclick="quickbarTap(${i})" title="${escapeAttr(item.name)}">${tileIconHtml(item)}<span class="qb-count">${have}</span></button>`;
    }).join('');
}

// ===== LELTÁR: RENDEZÉS ÉS KIDOBÁS MÓD =====
let dropMode = false;
let dropSelection = new Set();  // kijelölt leltárhelyek (index)
let dropConfirmArmed = false;   // a "Kidob" gombot kétszer kell megnyomni

// v0.1.153: AUTOMATIKUS RENDEZÉS a Készletben (csak a megjelenítés sorrendje; a tárgyak helye nem változik)
// Az utóbbi 15 percben szerzett tárgyak elöl (a legújabb legelöl), a többi típus és név szerint.
const INV_TYPE_ORDER = ['weapon', 'ammo', 'throwable', 'attachment', 'helmet', 'torso', 'armor', 'legs', 'shoes', 'gloves', 'backpack', 'blueprint', 'book',
    'medicine', 'food', 'drink', 'tool', 'event', 'curio', 'carcass', 'trophy', 'material', 'mod', 'valuable', 'collectible', 'artifact'];
let invAuto = false; try { invAuto = localStorage.getItem('sgInvAuto') === '1'; } catch (e) { invAuto = false; }
const invSeen = new Map(), invArrived = new Map();
function invDisplayOrder() {
    const inv = player.inventory || [], now = Date.now();
    const counts = new Map(); inv.forEach(s => counts.set(s.key, (counts.get(s.key) || 0) + s.count));
    const first = invSeen.size === 0;
    counts.forEach((n, k) => { if (!first && n > (invSeen.get(k) || 0)) invArrived.set(k, now); });
    invSeen.clear(); counts.forEach((n, k) => invSeen.set(k, n));
    const idx = inv.map((s, i) => i);
    const ab = document.getElementById('btn-inv-auto'); if (ab) ab.classList.toggle('on', invAuto);
    // az emléktárgy (pl. az Ezüst Babacsörgő) mindig a bal felső sarokban van
    const pin = (i) => (itemDatabase[inv[i].key] && itemDatabase[inv[i].key].bound ? 0 : 1);
    if (!invAuto) return idx.sort((a, b) => (pin(a) - pin(b)) || (a - b));
    const recent = (s) => { const t = invArrived.get(s.key) || 0; return now - t < 15 * 60000 ? t : 0; };
    const rank = (s) => { const it = itemDatabase[s.key]; const r = it ? INV_TYPE_ORDER.indexOf(it.type) : -1; return r < 0 ? INV_TYPE_ORDER.length : r; };
    const name = (s) => (itemDatabase[s.key] ? itemDatabase[s.key].name : s.key);
    return idx.sort((a, b) => { const A = inv[a], B = inv[b]; return (pin(a) - pin(b)) || (recent(B) - recent(A)) || (rank(A) - rank(B)) || name(A).localeCompare(name(B), 'hu') || (a - b); });
}
// v0.1.153: az emléktárgy elnevezése (pl. a kislány nevére)
function keepsakeRename() {
    const v = prompt('Hogy hívják? Adj nevet az emléktárgynak (legfeljebb 24 betű):', player.keepsakeName || '');
    if (v === null) return;
    socket.emit('keepsake_name', { name: v });
    closeItemSheet();
}
if (typeof socket !== 'undefined' && socket) socket.on('keepsake_result', (d) => { if (d && d.message) { logMessage(d.message); if (typeof showToast === 'function') showToast(d.message); } });
function toggleInvAuto() {
    invAuto = !invAuto; try { localStorage.setItem('sgInvAuto', invAuto ? '1' : '0'); } catch (e) { }
    const b = document.getElementById('btn-inv-auto'); if (b) b.classList.toggle('on', invAuto);
    if (typeof showToast === 'function') showToast(invAuto ? 'Automatikus rendezés bekapcsolva: az új tárgyak elöl, a többi típus szerint.' : 'Automatikus rendezés kikapcsolva.');
    updateUI();
}
// v0.1.159: rendezés több szempont szerint (a választás megmarad)
const SORT_LABELS = [['type', 'Típus'], ['name', 'Név (A–Z)'], ['value', 'Érték'], ['weight', 'Súly'], ['count', 'Darabszám'], ['tier', 'Ritkaság']];
function sortInventory(btn) { sgSortMenu('inv', btn); }
// helyben rendezés (pl. a kereskedő eladási rácsa: a sorrend csak a kijelzésé)
function sgSortLocal(list, where) {
    let mode = 'type'; try { mode = localStorage.getItem('sgSort_' + where) || 'type'; } catch (e) { }
    const it = (x) => itemDatabase[x.key] || {}, nm = (x) => x.name || it(x).name || x.key, cnt = (x) => x.count || 1;
    const TYPES = ['weapon', 'ammo', 'throwable', 'attachment', 'helmet', 'torso', 'armor', 'legs', 'shoes', 'gloves', 'backpack', 'blueprint', 'book', 'medical', 'food', 'drink', 'material', 'tool'];
    const k = { type: (x) => { const i = TYPES.indexOf(it(x).type); return i < 0 ? 99 : i; }, name: () => 0, value: (x) => -((x.price || 0) * cnt(x)), weight: (x) => -((Number(it(x).weight) || 0) * cnt(x)), count: (x) => -cnt(x), tier: (x) => -(Number(it(x).tier) || 0) - (it(x).plus || 0) * 0.1 }[mode] || (() => 0);
    return list.sort((a, b) => (k(a) - k(b)) || String(nm(a)).localeCompare(String(nm(b)), 'hu'));
}
function sgSortMenu(where, btn) {
    const memKey = where.startsWith('hide:') ? 'hide' : where; let last = 'type'; try { last = localStorage.getItem('sgSort_' + memKey) || 'type'; } catch (e) { }
    let m = document.getElementById('sg-sort-menu'); if (m) m.remove();
    m = document.createElement('div'); m.id = 'sg-sort-menu';
    m.style.cssText = 'position:fixed;z-index:7000;background:#1d2117;border:1.5px solid #c9a24a;border-radius:12px;padding:6px;display:grid;gap:4px;box-shadow:0 8px 24px #000c;min-width:170px';
    m.innerHTML = `<div style="font:800 11px var(--sg-font);letter-spacing:.14em;color:#a9a38c;padding:2px 6px">RENDEZÉS</div>` + SORT_LABELS.map(([k, l]) => `<button data-k="${k}" style="text-align:left;padding:8px 10px;border-radius:8px;border:1px solid ${k === last ? '#e8b03c' : '#3d4430'};background:${k === last ? '#2c3120' : '#151810'};color:#e9e3cf;font:700 14px var(--sg-font)">${l}</button>`).join('');
    document.body.appendChild(m);
    const r = btn && btn.getBoundingClientRect ? btn.getBoundingClientRect() : { left: 20, bottom: 120, top: 100 };
    const h = m.offsetHeight, w = m.offsetWidth;
    m.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left)) + 'px';
    m.style.top = (r.bottom + h + 8 < window.innerHeight ? r.bottom + 6 : Math.max(8, r.top - h - 6)) + 'px';
    m.querySelectorAll('button').forEach(b => b.onclick = (e) => {
        e.stopPropagation(); const mode = b.dataset.k; try { localStorage.setItem('sgSort_' + memKey, mode); } catch (er) { }
        m.remove();
        if (where === 'stash') socket.emit('shelter_sort', { mode, bin: typeof shelterBin !== 'undefined' ? shelterBin : 'stash' }); // v0.1.163
        else if (where.startsWith('hide:')) socket.emit('hideout_sort', { id: where.slice(5), mode });
        else if (where === 'trader') { if (typeof trRerender === 'function') trRerender(); }
        else { dropSelection = new Set(); dropConfirmArmed = false; socket.emit('sort_inventory', { mode }); }
    });
    setTimeout(() => document.addEventListener('click', function off(ev) { if (!m.contains(ev.target)) { m.remove(); document.removeEventListener('click', off, true); } }, true), 0);
}

function toggleDropMode(on) {
    dropMode = typeof on === 'boolean' ? on : !dropMode;
    dropSelection = new Set();
    dropConfirmArmed = false;
    if (dropMode) closeItemSheet();
    updateUI();
}

function toggleDropSelect(index) {
    if (!player.inventory[index]) return;
    if (dropSelection.has(index)) dropSelection.delete(index); else dropSelection.add(index);
    dropConfirmArmed = false;
    updateUI();
}

function renderDropBar() {
    const bar = document.getElementById('drop-bar');
    const modeBtn = document.getElementById('btn-inv-dropmode');
    if (modeBtn) modeBtn.classList.toggle('active', dropMode);
    if (!bar) return;
    bar.classList.toggle('hidden', !dropMode);
    if (!dropMode) return;
    // a már nem létező helyek kiesnek (pl. elhasznált tárgy)
    dropSelection.forEach(i => { if (!player.inventory[i]) dropSelection.delete(i); });
    const pieces = [...dropSelection].reduce((sum, i) => sum + (player.inventory[i] ? player.inventory[i].count : 0), 0);
    const info = document.getElementById('drop-bar-info');
    if (info) info.textContent = dropSelection.size ? `${dropSelection.size} hely kijelölve (${pieces} db)` : 'Koppints a kidobandó tárgyakra';
    const confirmBtn = document.getElementById('drop-bar-confirm');
    if (confirmBtn) {
        confirmBtn.textContent = dropConfirmArmed ? 'Biztos? Kidob!' : `Kidob${dropSelection.size ? ` (${dropSelection.size})` : ''}`;
        confirmBtn.classList.toggle('opacity-50', dropSelection.size === 0);
    }
}

function confirmDropSelection() {
    if (dropSelection.size === 0) return;
    if (!dropConfirmArmed) { dropConfirmArmed = true; renderDropBar(); return; }
    const slots = [...dropSelection].filter(i => player.inventory[i]).map(i => ({ index: i, key: player.inventory[i].key }));
    if (typeof socket !== 'undefined' && socket && slots.length) socket.emit('drop_items', { slots });
    dropSelection = new Set();
    dropConfirmArmed = false;
    renderDropBar();
}

// --- Húzás a Készletben: hátizsák <-> felszerelés, és a hátizsákon belüli áthelyezés ---
function inventoryDrop(tile, zone) {
    if (tile.dataset.src === 'inv') {
        const index = Number(tile.dataset.index);
        const slot = player.inventory[index];
        if (!slot) return;
        if (zone.dataset.slot) { // felszerelési helyre
            const item = itemDatabase[slot.key];
            const target = SurvivalStats.equipSlot(item);
            if (!target) { logMessage(`${item ? item.name : 'Ez'}: ezt nem lehet felvenni.`); playSound('hit'); return; }
            if (target !== zone.dataset.slot) { logMessage(`${item.name}: ez nem erre a helyre való.`); playSound('hit'); return; }
            equipItem(slot.key, target, index);
        } else if (zone.dataset.index !== undefined) { // másik helyre a hátizsákban
            const to = Number(zone.dataset.index);
            // elem / olaj / powerbank egy lemerült lámpára húzva: feltölti (v0.1.19)
            const target = player.inventory[to], tItem = target && itemDatabase[target.key];
            if (to !== index && tItem && tItem.light && tItem.light.fuel && (slot.key === tItem.light.fuel || (slot.key === 'power_bank' && tItem.light.fuel === 'aa_batteries'))) {
                refuelLamp(to, slot.key === 'power_bank' ? 'power_bank' : 'fuel');
                return;
            }
            if (to !== index) socket.emit('move_item', { from: index, to });
        }
    } else if (tile.dataset.slot && zone.dataset.index !== undefined) { // felszerelésből vissza a hátizsákba
        unequip(tile.dataset.slot);
    }
}
if (window.SurvivalDrag) SurvivalDrag.bind({
    tiles: '#equipment-modal .inv-tile[data-src], #equipment-modal .eq-tile[data-slot]:not(.empty)',
    zones: '#equipment-modal .inv-tile[data-index], #equipment-modal .eq-tile[data-slot]',
    canDrag: () => !dropMode,
    scrollers: () => [document.getElementById('inventory-grid')],
    onDrop: inventoryDrop
});

function updateUI() {
    updateHUD();
    renderQuickbar();
    if (!Array.isArray(player.inventory)) player.inventory = [];
    // v0.1.53: a hátizsákban lévő készpénz is helyet foglal (címletenként egyet); a pénztárcába tett nem
    const cashTiles = window.SurvivalStats ? SurvivalStats.cashParts(player, itemDatabase) : []; // a tárcában lévő pénz nem foglal helyet
    const used = player.inventory.length + cashTiles.length;
    document.getElementById('inv-count').textContent = used;
    if (typeof renderRescueBar === 'function') renderRescueBar(); // vésztároló (v0.1.91)
    document.getElementById('inv-max').textContent = player.maxInv || 10;

    // Készlet: ikonrács (soronként 5), az üres helyek is látszanak. Koppintásra alul felcsúszik a tárgy lapja.
    const invGrid = document.getElementById('inventory-grid');
    const capacity = Math.max(player.maxInv || 10, used);
    let invHtml = '';
    const invOrderAll = invDisplayOrder(); // v0.1.153: automatikus rendezés (új tárgy elöl), ha be van kapcsolva
    // az emléktárgy nem a rácsban, hanem a figura bal oldalán, a kiegészítőkkel szemben látszik
    const invOrder = invOrderAll.filter(i => !(itemDatabase[player.inventory[i].key] || {}).bound), hiddenN = invOrderAll.length - invOrder.length;
    for (let pos = 0; pos < capacity - hiddenN; pos++) {
        const index = pos < invOrder.length ? invOrder[pos] : pos + hiddenN;
        const slot = player.inventory[index];
        const cash = !slot && cashTiles[index - player.inventory.length];
        if (cash) { invHtml += `<button class="inv-tile sg-cash-tile" onclick="openWallet()" title="${cash[0]} Ft"><img src="/images/money/${cash[0]}.webp" alt="${cash[0]} Ft">${cash[1] > 1 ? `<span class="tile-count">×${cash[1]}</span>` : ''}</button>`; continue; }
        if (!slot) { invHtml += `<div class="inv-tile empty" data-index="${index}"></div>`; continue; }
        const item = itemDatabase[slot.key] || { name: slot.key, icon: '📦', desc: '', weight: 0 };
        const count = slot.count > 1 ? `<span class="tile-count">×${slot.count}</span>` : '';
        const brokenTile = item.wear && slot.dur !== undefined && slot.dur <= 0;
        const selected = dropMode && dropSelection.has(index);
        const click = dropMode ? `toggleDropSelect(${index})` : `openItemSheet('inv', ${index})`;
        invHtml += `<button class="inv-tile${brokenTile ? ' broken' : ''}${selected ? ' selected' : ''}" data-src="inv" data-index="${index}" onclick="${click}" title="${escapeAttr(item.name)}${brokenTile ? ' (tönkrement)' : ''}">${tileIconHtml(item)}${sgLockTag(slot.key, slot)}${count}${tileDurabilityHtml(slot, item)}${slot.kg && item.kg ? `<span class="sg-fish-kg">${sgKg(slot.kg)}</span>` : ''}${sgFreshTag(slot, item)}${brokenTile ? '<span class="tile-broken">💥</span>' : ''}${selected ? '<span class="tile-check">❌</span>' : ''}</button>`;
    }
    invGrid.innerHTML = invHtml;
    sgSearchApply();
    renderDropBar();
    refreshItemSheet();

    const combatHealList = document.getElementById('combat-heal-list');
    if (combatHealList) {
        combatHealList.innerHTML = '';
        // v0.1.137: az új harcablakból külön nyílik a gyógyszer (heal) és a dobható (throw) lista
        const chMode = (document.getElementById('combat-heal-modal') || {}).dataset ? document.getElementById('combat-heal-modal').dataset.mode || '' : '';
        const chT = document.getElementById('combat-heal-title'); if (chT) chT.textContent = chMode === 'heal' ? 'GYÓGYSZER' : chMode === 'throw' ? 'DOBHATÓ FEGYVER' : chMode === 'equip' ? 'FEGYVER ELŐKAPÁSA' : 'GYÓGYSZER ÉS DOBHATÓ';
        const healedNow = !!(player.combat && player.combat.healedRound !== undefined && player.combat.healedRound === player.combat.round); // v0.1.122: körönként egy gyógyítás
        if (healedNow && chMode !== 'throw') combatHealList.innerHTML += `<div class="text-[11px] text-amber-300 text-center py-1">Ebben a körben már gyógyultál. Támadás után újra vehetsz be gyógyszert.</div>`;
        if (chMode === 'equip') { // v0.1.153: fegyver előkapása harc közben (egy kör)
            combatHealList.innerHTML += `<div class="text-[11px] text-amber-300 text-center py-1">Az előkapás egy kör: utána az ellenfél üt.</div>`;
            player.inventory.forEach((slot, index) => {
                const item = itemDatabase[slot.key];
                if (!item || item.type !== 'weapon' || !COMBAT_SLOTS.includes(SurvivalStats.equipSlot(item))) return;
                combatHealList.innerHTML += `<div class="bg-gray-800 border border-sky-500/50 p-2 rounded-xl flex items-center justify-between"><div class="flex items-center gap-2">${itemIconHtml(item, 'w-7 h-7')}<div><div class="text-xs font-bold text-white">${item.name}</div><div class="text-[10px] text-sky-300">${item.dmg ? '+' + item.dmg + ' sebzés' : ''}${item.reqAmmo ? (() => { const n = player.inventory.reduce((t, x) => t + (x.key === item.reqAmmo ? x.count : 0), 0); return ` · <span style="color:${n ? '#a7f3d0' : '#fca5a5'}">${n ? n + ' db ' + escapeAttr((itemDatabase[item.reqAmmo] || {}).name || 'lőszer') : 'nincs hozzá lőszer'}</span>`; })() : ''}</div></div></div><button onclick="useCombatEquip(${index})" class="bg-sky-600 text-white px-2 py-1 rounded text-[10px] font-bold">Előveszem</button></div>`;
            });
        } else
        player.inventory.forEach((slot, index) => {
            const item = itemDatabase[slot.key];
            if (chMode !== 'throw' && item && item.type === 'medicine' && SurvivalStats.isConsumable(item)) {
                combatHealList.innerHTML += `
                    <div class="bg-gray-800 border border-emerald-500/50 p-2 rounded-xl flex items-center justify-between">
                        <div class="flex items-center gap-2">
                            ${itemIconHtml(item, 'w-7 h-7')}
                            <div>
                                <div class="text-xs font-bold text-white">${item.name} (x${slot.count})</div>
                                <div class="text-[10px] text-emerald-400">${item.desc}</div>
                            </div>
                        </div>
                        <button onclick="useCombatMedicine(${index})" ${healedNow ? 'disabled style="opacity:.4"' : ''} class="bg-emerald-600 hover:bg-emerald-500 text-white px-2 py-1 rounded text-[10px] font-bold">Bevesz</button>
                    </div>
                `;
            }
        });
        // dobható fegyverek (v0.1.34)
        player.inventory.forEach((slot, index) => {
            const item = itemDatabase[slot.key];
            if (chMode !== 'heal' && chMode !== 'equip' && item && item.type === 'throwable') combatHealList.innerHTML += `
                    <div class="bg-gray-800 border border-amber-500/50 p-2 rounded-xl flex items-center justify-between">
                        <div class="flex items-center gap-2">${itemIconHtml(item, 'w-7 h-7')}
                            <div><div class="text-xs font-bold text-white">${item.name} (x${slot.count})</div><div class="text-[10px] text-amber-300">${item.desc}</div></div></div>
                        <button onclick="useCombatThrowable(${index})" class="bg-amber-700 hover:bg-amber-600 text-white px-2 py-1 rounded text-[10px] font-bold">Eldob</button>
                    </div>`;
        });
        if (combatHealList.innerHTML === '') {
            combatHealList.innerHTML = `<div class="text-xs text-gray-500 text-center py-3">${chMode === 'heal' ? 'Nincs nálad orvosi szer!' : chMode === 'throw' ? 'Nincs nálad dobható fegyver!' : 'Nincs nálad orvosi szer vagy dobható fegyver!'}</div>`;
        }
    }

    // Felszerelés: csak ikon (a név és a "Levesz" gomb a tárgy lapján)
    SurvivalStats.EQUIPMENT_SLOTS.forEach(slot => {
        const el = document.getElementById('eq-' + slot);
        if (!el) return;
        const itemKey = player.equipment && player.equipment[slot];
        const item = itemKey ? itemDatabase[itemKey] : null;
        if (item) {
            el.classList.remove('empty');
            const dur = SurvivalStats.equipmentDur(player, slot);
            const broken = dur !== null && dur <= 0;
            el.classList.toggle('broken', broken);
            el.innerHTML = tileIconHtml(item) + (dur !== null ? tileDurabilityHtml({ dur }, item) : '') + (broken ? '<span class="tile-broken">💥</span>' : '');
            el.title = item.name + (broken ? ' (tönkrement)' : '');
        } else {
            el.classList.add('empty');
            el.classList.remove('broken');
            el.innerHTML = `<span class="tile-emoji">${el.dataset.empty || '▫️'}</span>`;
            el.title = slot === 'backpack' ? `Alap hátizsák (${player.maxInv || 10} hely)` : 'Üres';
        }
    });
    renderPassives();
    const summary = document.getElementById('eq-summary');
    if (summary) {
        const tk = SurvivalStats.trainingKg(player);
        summary.innerHTML = `<span>🛡️ ${player.defense || 0}</span><span>🎒 ${player.maxInv || 10}</span><span onclick="strengthInfo()" style="cursor:pointer" title="Erőnlét">💪 ${String(Math.round((player.weight || 0) * 10) / 10).replace('.', ',')}/${String(player.maxWeight || 35).replace('.', ',')} kg</span>`;
    }

    renderCraftList();
    if (lootWindow) renderLootWindow(); // a hely és a súly kijelzése frissül
}

// ===== KIEGÉSZÍTŐK (v0.1.105) =====
// A karakterre csatolt hasznos tárgyak (rádió, hálózsák, termosz, szerencsetárgyak, pénztárca…): legfeljebb 6.
// Csak innen hatnak, és nem foglalnak helyet a hátizsákban. A figura mellett jobb oldalt 6, bal oldalt felül 3 kis négyzet (v0.1.238: 9 hely).
function renderPassives() {
    const doll = document.getElementById('eq-doll');
    if (!doll) return;
    doll.querySelectorAll('.eq-pass').forEach(el => el.remove());
    const S = SurvivalStats, belt = S.beltList ? S.beltList(player) : [];
    if (!doll.querySelector('.eq-pass-lbl')) doll.appendChild(Object.assign(document.createElement('div'), { className: 'eq-pass-lbl', textContent: 'KIEGÉSZÍTŐK' }));
    for (let n = 0; n < (S.BELT_SIZE || 6); n++) {
        const s = belt[n], it = s && itemDatabase[s.key];
        const b = document.createElement('button');
        b.className = 'eq-pass' + (it ? '' : ' empty');
        b.style.left = n < 6 ? '86%' : '1.5%'; // v0.1.238: 9 hely – jobb oldalt 6, bal oldalt felül 3
        b.style.top = (4 + (n % 6) * 15.5) + '%'; // v0.1.217: nagyobb kiegészítő-helyek
        if (it) { b.title = it.name; b.innerHTML = tileIconHtml(it) + (s.dur !== undefined && it.durability ? tileDurabilityHtml(s, it) : ''); b.onclick = () => openItemSheet('belt', n); }
        else { b.title = 'Üres kiegészítő hely'; b.onclick = () => showToast('Üres kiegészítő hely. Koppints a hátizsákban egy hasznos tárgyra (rádió, hálózsák, termosz, iránytű, szerencsetárgy, pénztárca…), és válaszd a „Kiegészítőnek” gombot.'); }
        doll.appendChild(b);
    }
    // v0.1.153: EMLÉKTÁRGY a figura bal oldalán (a kiegészítőkkel szemben), csak annak, akinek van
    doll.querySelectorAll('.eq-keep, .eq-keep-lbl').forEach(el => el.remove());
    (player.inventory || []).forEach((s, i) => {
        const it = itemDatabase[s.key]; if (!it || !it.bound) return;
        doll.appendChild(Object.assign(document.createElement('div'), { className: 'eq-pass-lbl eq-keep-lbl', textContent: 'EMLÉK' }));
        const lbl = doll.querySelector('.eq-keep-lbl'); lbl.style.left = '1.5%'; lbl.style.right = 'auto';
        const b = document.createElement('button');
        b.className = 'eq-pass eq-keep'; b.style.left = '1.5%'; b.style.top = '8%';
        b.style.boxShadow = '0 0 8px rgba(245,184,61,.8)'; b.style.borderColor = '#f5b83d';
        b.title = it.name + (player.keepsakeName ? ` · „${player.keepsakeName}”` : ''); b.innerHTML = tileIconHtml(it); b.onclick = () => openItemSheet('inv', i);
        doll.appendChild(b);
    });
}

// ===== VÁROSI MŰHELY / OLVASZTÓ (v0.1.47) =====
// A térképen egy autószervizre, géptelepre, gyárra vagy autóbontóra koppintva a Műhely / Olvasztó
// menüponttal nyílik a Barkács ablak, csak az ott készíthető receptekkel.
let craftAt = null;      // az utoljára használt műhely-épület (amíg a közelében vagy, a sima Barkácsban is működik)
let craftStation = null; // ha a Műhely / Olvasztó gombbal nyílt: csak ezek a receptek látszanak
function craftAtNear() {
    if (!craftAt || typeof playerMarker === 'undefined' || !playerMarker) return null;
    const ll = playerMarker.getLatLng();
    return SurvivalBuildings.distanceToBuilding({ lat: ll.lat, lng: ll.lng }, craftAt) <= 45 ? craftAt : null;
}
function openStation(b, station) {
    craftAt = b; craftStation = { list: SurvivalBuildings.stationsAt(b) };
    const modal = document.getElementById('crafting-modal');
    if (modal) modal.classList.remove('hidden');
    renderCraftList();
}
// a csapatbázis műhelye / kohója (v0.1.133)
function openTeamStation(base, list) {
    craftStation = { team: true, base: { lat: base.lat, lng: base.lng }, list };
    const modal = document.getElementById('crafting-modal');
    if (modal) modal.classList.remove('hidden');
    renderCraftList();
}
const teamStationNear = () => {
    if (!craftStation || !craftStation.team || typeof playerMarker === 'undefined' || !playerMarker) return false;
    const ll = playerMarker.getLatLng();
    return SurvivalBuildings.haversine(ll.lat, ll.lng, craftStation.base.lat, craftStation.base.lng) <= 50;
};
// a menedék saját barkácsasztala / olvasztókemencéje (v0.1.48)
function openHomeStation(station) {
    const all = ['workshop', 'bench', 'smelter', 'dryer', 'compost', 'distiller', 'lab'].filter(s => SurvivalShelter.hasStation(typeof myShelter === 'function' ? myShelter() : player.shelter, s)); // v0.1.142: a közös menedékben is; v0.1.178: munkapad
    craftStation = { home: true, list: all.includes(station) ? [station] : all }; // v0.2: minden állomásnak saját ablaka (csak a saját receptjei)
    const modal = document.getElementById('crafting-modal');
    if (modal) modal.classList.remove('hidden');
    renderCraftList();
}
function stationWhere(station) {
    return SurvivalBuildings.stationTypes(station).map(t => t.split(' / ')[0].toLowerCase()).join(', ');
}

// Romlandó étel (v0.1.52): mennyi ideig friss még
function sgFreshLeft(slot) { return slot && Number(slot.exp) > 0 ? Number(slot.exp) - Date.now() : null; }
function sgFreshText(ms) {
    if (ms === null) return '';
    if (ms <= 0) return 'megromlott';
    const h = Math.floor(ms / 3600000);
    return h >= 48 ? `${Math.floor(h / 24)} nap` : h >= 1 ? `${h} óra` : `${Math.max(1, Math.ceil(ms / 60000))} perc`;
}
function sgFreshTag(slot, item) {
    if (!item || !item.shelfH) return '';
    const ms = sgFreshLeft(slot);
    if (ms === null) return '';
    const cls = ms < 6 * 3600000 ? 'bad' : ms < 24 * 3600000 ? 'mid' : 'ok';
    return `<span class="sg-fresh ${cls}" title="Még friss: ${sgFreshText(ms)}"></span>`; // v0.1.52: csak a keret színe; az idő a tárgy lapján
}

// Súly kiírása (hal): 0,35 kg / 4,7 kg
function sgKg(kg) { return window.SurvivalHunting ? SurvivalHunting.fmtKg(kg) : `${kg} kg`; }
// Erőnlét (v0.1.47): edzés az edzőtermekben nagyobb teherbírásért
function strengthInfo() {
    const T = SurvivalStats.TRAIN, tk = SurvivalStats.trainingKg(player);
    const f = (v) => String(v).replace('.', ',');
    const next = (player.strength && player.strength.next) || 0, left = next - Date.now();
    const mins = Math.ceil(left / 60000);
    const when = left > 0 ? `Újra edzhetsz kb. ${mins >= 60 ? Math.floor(mins / 60) + ' óra' + (mins % 60 ? ' ' + (mins % 60) + ' perc' : '') : mins + ' perc'} múlva.` : 'Most edzhetsz!';
    const msg = tk >= T.MAX
        ? `💪 Erőnlét: +${T.MAX} kg teherbírás, ennél erősebb már nem lehetsz.`
        : `💪 Erőnlét: +${f(tk)} kg teherbírás (legfeljebb +${T.MAX} kg). Edzeni egy edzőteremben vagy sportcsarnokban tudsz (koppints rá a térképen → Edzés). A következő edzés +${f(SurvivalStats.trainGain(tk))} kg-ot ad. ${when} Halálkor a fele megmarad.`;
    if (typeof showToast === 'function') showToast(msg); else logMessage(msg);
}

// Kopó tárgy (szerszám) tartóssága kis csíkkal
function durabilityHtml(slot, item) {
    if (!item || !item.durability || !slot) return '';
    if (slot.dur === undefined) slot = { ...slot, dur: item.durability }; // v0.1.198: a még nem használt tárgy teljesen ép
    const rp = item.wear && item.type !== 'tool' ? Number(slot.rep) || 0 : 0; // v0.1.188: elhasználódás (visszajavított mennyiség teljes tartósságban; 8 = vége)
    // v0.1.206: egy mérce – a kopott tárgynál a javítással még elérhető legnagyobb tartósság a viszonyítás (KodSarkany ötlete)
    const cap = rp ? Math.max(1, Math.round(item.durability * (1 - 0.08 * Math.min(8, rp)))) : item.durability;
    const pct = Math.max(0, Math.min(100, (slot.dur / (rp >= 7.999 ? item.durability : cap)) * 100));
    const color = pct > 50 ? 'bg-emerald-500' : pct > 20 ? 'bg-amber-500' : 'bg-red-500';
    const label = item.light ? `${Math.ceil(slot.dur)}/${item.durability} perc` : item.wear ? `Tartósság: ${slot.dur}/${rp >= 7.999 ? item.durability : cap}${rp >= 7.999 ? ' · nem javítható' : ''}` : `${slot.dur}/${item.durability}`;
    return `<div class="flex items-center gap-1 mt-0.5"><div class="w-16 h-1.5 bg-gray-900 rounded overflow-hidden"><div class="${color} h-full" style="width:${pct}%"></div></div><span class="text-[9px] text-gray-400">${label}</span></div>`;
}

// Barkács ablak állapota (v0.1.64): melyik csoport van lenyitva, és a „csak ami kész” szűrő (a böngésző megjegyzi)
function crStore() { try { return JSON.parse(localStorage.getItem('sg_craft_ui') || '{}'); } catch (e) { return {}; } }
function crSave(v) { try { localStorage.setItem('sg_craft_ui', JSON.stringify(v)); } catch (e) { /* */ } }
function crOpen(cat) { const s = crStore(); return !!(s.open && s.open[cat]); }
// v0.1.145: keresés / szűrés közben is megjegyezzük (csak erre a menetre), különben a frissítéskor minden újra kinyílt
const crTmpOpen = {};
function crRemember(cat, open) {
    if (((document.getElementById('cr-search') || {}).value || '').trim() || crOnlyReady()) { crTmpOpen[cat] = !!open; return; }
    const s = crStore(); s.open = s.open || {}; if (open) s.open[cat] = 1; else delete s.open[cat]; crSave(s); }
function crOnlyReady() { return !!crStore().only; }
function crToggleOnly() { const s = crStore(); s.only = !s.only; crSave(s); renderCraftList(); }
// Barkácsreceptek csoportonként: alapanyag és szerszám (zöld: megvan, piros: hiányzik).
// A műhelyes / olvasztós receptek (station) itt nem jelennek meg: azok majd az épület ablakában lesznek.
function renderCraftList() {
    const craftList = document.getElementById('crafting-list');
    if (!craftList) return;
    // v0.1.134: a saját menedékedben a raktár holmija is számít
    const home = !!(player.shelter && Array.isArray(player.shelter.stash) && typeof shelterNear === 'function' && shelterNear(player.shelter));
    const have = (key) => player.inventory.filter(s => s.key === key).reduce((sum, s) => sum + s.count, 0) + (home ? SurvivalShelter.allLists(player.shelter).flat().filter(s => s && s.key === key).reduce((sum, s) => sum + s.count, 0) : 0);
    const name = (key) => (itemDatabase[key] ? itemDatabase[key].name : key);
    const toolOptions = (entry) => (window.RecipeTools ? RecipeTools.toolOptions(entry) : (Array.isArray(entry) ? entry : [entry]));
    const fire = (window.RecipeTools && RecipeTools.FIRE_STARTERS) || ['matchbox', 'ferro_rod'];
    const fireOn = !!(player.campfire && player.campfire.until > Date.now()); // v0.2: égő tábortűz (a szerver a távolságot is nézi)
    const hasFire = (recipe) => !recipe.fire || fireOn || fire.some(k => have(k) > 0) || have('camping_stove') > 0;
    const waters = (window.RecipeTools && RecipeTools.WATER_SOURCES) || ['dirty_water'];
    const hasWater = (recipe) => !recipe.water || waters.some(k => have(k) >= recipe.water + (recipe.req[k] || 0));
    const baseK = (k) => (window.ItemKeys ? ItemKeys.base(k) : k); // v0.1.156: a fejlesztett (+1..+5) szerszám is jó
    const haveTool = (k) => have(k) > 0 || Object.values(player.equipment || {}).some(e => e && (e === k || baseK(e) === k)) || (player.inventory || []).some(s => s.key !== k && baseK(s.key) === k) || (SurvivalStats.beltHas && SurvivalStats.beltHas(player, k)); // v0.1.95: a kézben lévő is jó, v0.1.105: a kiegészítő is
    const hasTools = (recipe) => hasFire(recipe) && (recipe.tools || []).every(entry => toolOptions(entry).some(haveTool));
    const hasMaterials = (recipe) => Object.entries(recipe.req).every(([mat, qty]) => have(mat) >= qty);

    // v0.1.35: a menedék barkácsasztalánál / olvasztókemencéjénél készülő receptek is látszanak
    const stationName = (r) => (window.SurvivalShelter && SurvivalShelter.STATION_NAMES[r.station]) || 'Műhely';
    const at = craftAtNear();
    const atStation = (r) => {
        if (!r.station || !window.SurvivalShelter) return true;
        if (at && SurvivalBuildings.stationsAt(at).includes(r.station)) return true; // városi műhely / olvasztó
        if (craftStation && craftStation.team && craftStation.list.includes(r.station) && teamStationNear()) return true; // csapatbázis (v0.1.133)
        const sh = typeof myShelter === 'function' ? myShelter() : player.shelter; // v0.1.142: a közös menedék műhelye is
        if (!sh || (sh.shared && !(sh.perms && sh.perms.craft)) || !SurvivalShelter.hasStation(sh, r.station)) return false;
        const d = typeof shelterDistanceToMe === 'function' ? shelterDistanceToMe(sh) : null;
        return d !== null && d !== undefined && d <= SurvivalShelter.RANGE_METERS;
    };
    if (craftStation && !craftStation.home && !craftStation.team && !at) craftStation = null; // elmentél onnan: újra a kézi receptek látszanak
    const stationList = craftStation ? craftStation.list : null;
    const eventOn = (r) => !r.event || (r.event === 'newyear' ? (typeof newYearActive !== 'undefined' && newYearActive) : (typeof winterActive !== 'undefined' && winterActive));
    const recipes = craftingRecipes.filter(recipe => recipe.cat !== SCRAP_CAT && eventOn(recipe)
        && (stationList ? (recipe.station && stationList.includes(recipe.station)) : (!recipe.station || recipe.station === 'bench')) // v0.1.48: a Barkács fülön csak a kézi receptek; v0.1.178: + a munkapadosak, jelölve
        && (!recipe.bp || (player.blueprints || []).includes(recipe.bp))); // tervrajzos recept csak elolvasás után (v0.1.34) // a szétszedés a tárgy lapján van
    const categories = (window.CRAFT_CATEGORIES || []).slice();
    recipes.forEach(r => { if (!r.cat && r.station) r.cat = SurvivalBuildings.STATION_LABELS[r.station] || stationName(r); const c = r.cat || 'Egyéb'; if (!categories.includes(c)) categories.push(c); });

    // v0.1.64: lenyíló csoportok, képes hozzávalók, keresés és „csak ami kész” szűrő
    const q = ((document.getElementById('cr-search') || {}).value || '').trim().toLowerCase();
    const onlyReady = crOnlyReady();
    const onlyBtn = document.getElementById('cr-only'); if (onlyBtn) onlyBtn.classList.toggle('on', onlyReady);
    const ready = (r) => hasMaterials(r) && hasTools(r) && hasWater(r) && atStation(r);
    const match = (r) => !q || [r.name, r.desc, name(r.result || r.key), ...Object.keys(r.req).map(name)].some(t => String(t || '').toLowerCase().includes(q));
    const tile = (key, needTxt, ok, cls) => `<div class="cr-i${ok ? ' ok' : ''}${cls ? ' ' + cls : ''}" data-ik="${escapeAttr(key)}" title="${escapeAttr(name(key))}">${itemIconHtml(itemDatabase[key] || {}, '')}${needTxt ? `<b>${needTxt}</b>` : ''}</div>`;
    const recipeHtml = (recipe) => {
        const result = itemDatabase[recipe.result || recipe.key] || {};
        const ok = ready(recipe);
        const mats = Object.entries(recipe.req).map(([mat, qty]) => tile(mat, `${Math.min(have(mat), 999)}/${qty}`, have(mat) >= qty)).join('');
        const tools = (recipe.tools || []).map(entry => {
            const options = toolOptions(entry);
            const owned = options.find(haveTool);
            return tile(owned || options[0], options.length > 1 ? `+${options.length - 1}` : '', !!owned, 'tool');
        }).join('');
        const fireT = recipe.fire ? tile(fire.find(k => have(k) > 0) || (have('camping_stove') > 0 ? 'camping_stove' : fire[0]), 'tűz', hasFire(recipe), 'fire') : '';
        const waterT = recipe.water ? tile(waters.find(k => have(k) > 0) || waters[0], `${recipe.water} víz`, hasWater(recipe), 'water') : '';
        const extras = tools + fireT + waterT;
        const toolNames = (recipe.tools || []).map(entry => toolOptions(entry).map(name).join(' / ')).join(', ');
        return `<div class="cr-r${ok ? ' ok' : ''}">
            <div class="cr-res" data-ik="${escapeAttr(recipe.result || recipe.key)}">${itemIconHtml(result, '')}${recipe.count > 1 ? `<em>×${recipe.count}</em>` : ''}</div>
            <div class="min-w-0">
                <div class="cr-name">${escapeAttr(recipe.name)}</div>
                <div class="cr-desc">${escapeAttr(recipe.desc || '')}${recipe.extra ? ` · Mellé: ${Object.entries(recipe.extra).map(([k, n]) => `${n} ${escapeAttr(name(k))}`).join(', ')}` : ''}</div>
                <div class="cr-ing">${mats}${extras ? `<span class="cr-sep"></span>${extras}` : ''}</div>
                ${toolNames ? `<div class="cr-desc" style="margin-top:6px">Szerszám (kopik): ${escapeAttr(toolNames)}</div>` : ''}
                ${recipe.station ? `<div class="cr-where${atStation(recipe) ? ' ok' : ''}">${atStation(recipe) ? 'Itt elkészítheted' : recipe.station === 'bench' ? 'Munkapad kell: építs Egyszerű munkapadot a menedékben (Garázs), vagy városi műhelyben' : `${SurvivalBuildings.STATION_LABELS[recipe.station]} kell (${stationWhere(recipe.station)}) vagy saját ${stationName(recipe).toLowerCase()} a menedékben`}</div>` : ''}
            </div>
            <button class="cr-go" ${ok ? '' : 'disabled'} onclick="craftItem({ key: '${recipe.key}' })">Barkács</button>
        </div>`;
    };

    let html = '';
    if (stationList) html += `<div class="cr-note st">${stationList.map(s => SurvivalBuildings.STATION_LABELS[s]).join(' és ')}: <b>${escapeAttr(craftStation.home ? 'a menedékedben' : craftStation.team ? 'a csapatbázison' : ((at && at.name) || ''))}</b> <button class="underline" onclick="craftStation=null;renderCraftList()">Kézi receptek</button></div>`; // v0.1.155: a magyarázat a „?” mögött
    // v0.1.188: TERVRAJZAIM – a megtanult tervrajzok és főzési receptek egy helyen, és hogy mit nyitnak meg
    try {
        const known = [...new Set(player.blueprints || [])];
        if (known.length && !q && !onlyReady) {
            const bpItems = Object.entries(itemDatabase).filter(([, it]) => it && it.type === 'blueprint' && it.learn);
            const rows = known.map(k => {
                const bi = bpItems.find(([, it]) => it.learn === k);
                const rs = craftingRecipes.filter(r => r.bp === k);
                const title = bi ? String(bi[1].name).replace(/^Tervrajz:\s*/, '') : rs[0] ? rs[0].name : k;
                const icon = bi ? itemIconHtml(bi[1], '') : rs[0] ? itemIconHtml(itemDatabase[rs[0].result || rs[0].key] || {}, '') : '';
                const where = [...new Set(rs.map(r => r.station ? (SurvivalBuildings.STATION_LABELS[r.station] || stationName(r)) : 'kézzel'))].join(', ');
                return { cook: k.startsWith('cook:'), html: `<div class="cr-r ok" style="grid-template-columns:44px 1fr"><div class="cr-res">${icon}</div><div class="min-w-0"><div class="cr-name">${escapeAttr(title)}</div>
                    <div class="cr-desc">${rs.length ? 'Megnyitja: ' + escapeAttr(rs.map(r => r.name).join(', ')) + (where ? ` · ${escapeAttr(where)}` : '') : ''}</div></div></div>` };
            });
            const total = bpItems.length + ((window.RecipeTools && RecipeTools.COOK_BOOK) || []).length;
            const bp = rows.filter(r => !r.cook), ck = rows.filter(r => r.cook);
            html += `<details class="cr-cat"${crOpen('__bp') ? ' open' : ''} data-cat="__bp" ontoggle="crRemember(this.dataset.cat, this.open)">
                <summary>Tervrajzaim<span class="cr-cnt">${known.length}${total ? ' / ' + total : ''} megtanulva</span></summary>
                <div class="cr-body">${bp.map(r => r.html).join('')}${ck.length ? `<div class="cr-note" style="margin-top:6px">Főzési receptek</div>${ck.map(r => r.html).join('')}` : ''}</div></details>`;
        }
    } catch (e) { /* a lista nélkül is menjen a barkács */ }
    // v0.1.155: a kézi receptek magyarázata a „?” mögé került (wiki)
    let shown = 0;
    categories.forEach(cat => {
        const group = recipes.filter(r => (r.cat || 'Egyéb') === cat && match(r) && (!onlyReady || ready(r)));
        if (!group.length) return;
        shown += group.length;
        const nReady = group.filter(ready).length;
        group.sort((a, b) => (ready(b) ? 1 : 0) - (ready(a) ? 1 : 0)); // ami elkészíthető, előre
        const open = (q || onlyReady) ? crTmpOpen[cat] !== false : crOpen(cat);
        html += `<details class="cr-cat"${open ? ' open' : ''} data-cat="${escapeAttr(cat)}" ontoggle="crRemember(this.dataset.cat, this.open)">
            <summary>${escapeAttr(cat)}<span class="cr-cnt">${nReady ? `<b>${nReady} kész</b> · ` : ''}${group.length} recept</span></summary>
            <div class="cr-body">${crSubHtml(group, recipeHtml)}</div></details>`;
    });
    if (home) html = `<div class="cr-note st" style="text-align:center">Menedék · a raktárad is számít</div>` + html; // v0.1.155: rövid állapotjelzés
    if (!shown) html += `<div class="cr-empty">${q ? 'Nincs ilyen recept.' : onlyReady ? 'Most nincs olyan recept, amihez minden megvan.' : 'Nincs recept.'}</div>`;
    if (craftList.__html === html) return; // v0.1.145: ha semmi nem változott, nem rajzoljuk újra (nem ugrik el a lista)
    const sc = craftList.closest('.overflow-y-auto') || craftList.parentElement, top = sc ? sc.scrollTop : 0;
    craftList.innerHTML = html; craftList.__html = html;
    if (sc) sc.scrollTop = top;
}

// v0.1.120: alcsoportok (pl. Konyha → Tűzön sütve, Fazékban…) a recept listában; az alcsoport a recept első előfordulásának sorrendjében
function crSubHtml(group, recipeHtml) {
    if (!group.some(r => r.sub)) return group.map(recipeHtml).join('');
    const ord = (s) => { const r = group.find(g => (g.sub || '') === s); return r && r.subOrder !== undefined ? r.subOrder : 1000; };
    const subs = [...new Set(group.map(r => r.sub || ''))].sort((a, b) => ord(a) - ord(b));
    return subs.map(s => { const g = group.filter(r => (r.sub || '') === s); return g.length ? `<div class="cr-sub">${escapeAttr(s || 'Egyéb')}</div>${g.map(recipeHtml).join('')}` : ''; }).join('');
}

function triggerGameOver() {
    const modal = document.getElementById('gameover-modal');
    if (!modal.classList.contains('hidden')) return; // már látszik (ne szóljon újra a hang minden frissítésnél)
    // v0.1.137: előbb lefut a harc vége (az ütés és az „ELESTÉL” felirat), utána jön a halál-képernyő
    const left = typeof window.combatAnimLeft === 'function' ? window.combatAnimLeft() : 0;
    if (left > 0) { clearTimeout(triggerGameOver._t); triggerGameOver._t = setTimeout(triggerGameOver, left + 150); return; }
    document.getElementById('combat-modal').classList.add('hidden');
    document.getElementById('combat-heal-modal').classList.add('hidden');
    modal.classList.remove('hidden');
    playSound('lose');
}

function hideGameOver() {
    const modal = document.getElementById('gameover-modal');
    if (modal) modal.classList.add('hidden');
}

// "Új Túlélő Indítása": a szerver nullázza a karaktert (kezdőcsomaggal), az új állapot player_state-tel jön
function requestRespawn() {
    if (typeof socket !== 'undefined' && socket && socket.connected) socket.emit('respawn');
}

document.addEventListener('DOMContentLoaded', () => {
    
    const safeAddEvent = (id, event, callback) => {
        const el = document.getElementById(id);
        if (el) el.addEventListener(event, callback);
    };

    // Készlet (egyesített felszerelés és hátizsák ablak) nyitása
    safeAddEvent('btn-open-equipment', 'click', () => { 
        const modal = document.getElementById('equipment-modal');
        if (modal) modal.classList.remove('hidden'); 
        if (typeof updateUI === 'function') updateUI(); 
    });
    
    safeAddEvent('btn-close-equipment', 'click', () => { 
        const modal = document.getElementById('equipment-modal');
        if (modal) modal.classList.add('hidden'); 
        if (dropMode) toggleDropMode(false); // bezáráskor a Kidobás mód is kikapcsol
    });

    // Craft ablak
    safeAddEvent('btn-open-crafting', 'click', () => { 
        const modal = document.getElementById('crafting-modal');
        craftStation = null; // a sima Barkács gomb: minden recept
        if (modal) modal.classList.remove('hidden'); 
        if (typeof updateUI === 'function') updateUI(); 
    });
    
    safeAddEvent('btn-close-crafting', 'click', () => { 
        const modal = document.getElementById('crafting-modal');
        if (modal) modal.classList.add('hidden'); 
    });

    // Harc és beállítások
    safeAddEvent('btn-combat-run', 'click', typeof combatRun === 'function' ? combatRun : null);
    
    safeAddEvent('btn-combat-heal-open', 'click', () => { 
        if (typeof updateUI === 'function') updateUI(); 
        const modal = document.getElementById('combat-heal-modal');
        if (modal) modal.classList.remove('hidden'); 
    });
    
    safeAddEvent('btn-combat-heal-close', 'click', () => { 
        const modal = document.getElementById('combat-heal-modal');
        if (modal) modal.classList.add('hidden'); 
    });
    
    safeAddEvent('btn-open-journal', 'click', () => {
        // a Napló a Menüből nyílik (v0.1.11); a menü bezárul alatta
        const settings = document.getElementById('settings-modal');
        if (settings) settings.classList.add('hidden');
        renderJournal();
        const modal = document.getElementById('journal-modal');
        if (modal) modal.classList.remove('hidden');
    });
    // Ezek a következő nagy frissítésben jönnek, addig csak jelzik
    safeAddEvent('btn-open-skills', 'click', () => openSkills());
    safeAddEvent('btn-open-leaderboard', 'click', () => openLeaderboard());
    safeAddEvent('btn-open-chat', 'click', () => openSocial());
    safeAddEvent('btn-open-quests', 'click', () => openQuestModal());

    safeAddEvent('btn-open-settings', 'click', () => { 
        const modal = document.getElementById('settings-modal');
        if (modal) modal.classList.remove('hidden'); 
    });
    
    safeAddEvent('btn-close-settings', 'click', () => {
        const modal = document.getElementById('settings-modal');
        if (modal) modal.classList.add('hidden');
    });

    safeAddEvent('btn-gameover-reset', 'click', requestRespawn);

    // Térkép stílusa (a választást a böngésző megjegyzi)
    const mapStyleSelect = document.getElementById('map-style-select');
    if (mapStyleSelect) {
        mapStyleSelect.value = loadMapStyle();
        mapStyleSelect.addEventListener('change', () => applyMapStyle(mapStyleSelect.value));
    }

    safeAddEvent('btn-install', 'click', installApp);
    safeAddEvent('btn-push', 'click', togglePush);
    updateInstallButton();
    safeAddEvent('btn-logout', 'click', () => {
        if (typeof logout === 'function') logout();
    });

});

// v0.1.173: romlott étel kidobása egy koppintással (a hátizsák fejlécében, ha van nálad)
function discardSpoiled() {
    const n = ((typeof player !== 'undefined' && player.inventory) || []).reduce((a, s) => a + (s.key === 'spoiled_food' ? s.count : 0), 0);
    if (!n) return;
    if (!confirm(`Kidobod az összes romlott ételt (${n} db)? Halcsalinak vagy a komposztálóba még jó lehet.`)) return;
    socket.emit('discard_spoiled');
}
function spoiledBtnUpdate() {
    const b = document.getElementById('btn-inv-spoiled'); if (!b) return;
    const n = ((typeof player !== 'undefined' && player.inventory) || []).reduce((a, s) => a + (s.key === 'spoiled_food' ? s.count : 0), 0);
    b.classList.toggle('hidden', !n); b.textContent = `🥩 Romlott (${n})`;
}
socket.on('player_state', () => setTimeout(spoiledBtnUpdate, 0));
socket.on('discard_result', (d) => { if (d && d.message && typeof showToast === 'function') showToast(d.message); });

// v0.1.174: LOTTÓSZELVÉNY – a saját számaid, húzás után a találatokkal
socket.on('lotto_ticket', (d) => {
    if (!d) return;
    const ft = (u) => (window.SurvivalMoney ? SurvivalMoney.ftx(u) : u * 100 + ' Ft');
    const when = new Date(d.drawAt).toLocaleString('hu-HU', { timeZone: 'Europe/Budapest', month: 'long', day: 'numeric', weekday: 'long', hour: '2-digit', minute: '2-digit' });
    const win = new Set(d.nums || []);
    const rows = (d.tickets || []).map((t, i) => { const hits = d.drawn ? t.filter(x => win.has(x)).length : 0;
        return `<div class="sg-lt-row${d.drawn && hits >= 2 ? ' win' : ''}"><span class="n">${i + 1}.</span>${t.map(x => `<b class="${d.drawn && win.has(x) ? 'hit' : ''}">${x}</b>`).join('')}${d.drawn ? `<em>${hits} találat${hits === 2 ? ` · ${ft(d.p2)}` : hits === 3 ? ` · ${ft(d.p3)}` : hits >= 4 ? ' · FŐNYEREMÉNY' : ''}</em>` : ''}</div>`; }).join('');
    let m = document.getElementById('sg-lotto-ticket');
    if (!m) { m = document.createElement('div'); m.id = 'sg-lotto-ticket'; m.className = 'sg-gps-modal'; m.onclick = (e) => { if (e.target === m) m.remove(); }; document.body.appendChild(m); }
    m.innerHTML = `<div class="sg-gps-card sg-lt"><h3>🎟 Lottószelvény</h3>
        <p class="sg-gps-small" style="text-align:center">${d.drawn ? `Kihúzva. Nyerőszámok: <b style="color:#f0d68a">${(d.nums || []).join(', ')}</b>` : `Húzás: ${when}`}</p>
        ${rows || '<p>Ezen a szelvényen nincs szám.</p>'}
        ${d.drawn ? `<p style="text-align:center;margin-top:8px">${d.won ? `<b style="color:#9fd36a">Nyertél: ${ft(d.won)}</b> (a bankszámládon van)` : 'Ezúttal nem nyertél.'}</p>` : '<p class="sg-gps-small" style="text-align:center">A nyeremény magától a bankszámládra kerül.</p>'}
        <button class="sg-gps-go" onclick="document.getElementById('sg-lotto-ticket').remove()">BEZÁR</button></div>`;
});

// v0.1.253: az admin gyűjtőpontot rakott melléd – azonnal frissül a térkép
if (typeof socket !== 'undefined' && socket) socket.on('gather_refresh', (d) => {
    const k = d && d.kind;
    try { if (k === 'trench' && typeof trenchTick === 'function') trenchTick(); } catch (e) { }
    try { if (k === 'tree' && typeof treeTick === 'function') treeTick(); } catch (e) { }
    try { if (k === 'herb' && typeof herbTick === 'function') herbTick(); } catch (e) { }
});
