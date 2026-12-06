// teams-ui.js
// CSAPAT fül a Közösség ablakban (v0.1.22): címer, csapatkereső, jelentkezés, heti csapatküldetések,
// tagok aktivitása, csevegés, hirdetőtábla, vezetői kezelőfelület. A szabályok: js/teams.js (SurvivalTeams).
let teamSub = 'home';            // csapattagként: home · members · chat · manage
let teamOutSub = 'find';         // csapat nélkül: find · create
let teamSearchQ = '', teamSearchList = null, teamSearchT = null;
let teamChat = [], teamChatLoaded = false;
let teamDraft = null;            // címer-szerkesztő piszkozata
let teamCreateDraft = { icon: '🐺', color: '#7d8f3a', shape: 'shield' };
window.sgTeamSet = new Set();

const tE = (s) => (typeof escapeAttr === 'function' ? escapeAttr(String(s == null ? '' : s)) : String(s == null ? '' : s));
const tJ = (s) => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
const TM = () => window.SurvivalTeams;

function teamEmblemHtml(e, size) {
    const em = TM() ? TM().normEmblem(e) : (e || { icon: '☢️', color: '#7d8f3a', shape: 'shield' });
    const s = size || 44;
    return `<span class="sg-tm-emb sh-${em.shape}" style="--ec:${em.color};width:${s}px;height:${s}px;font-size:${Math.round(s * 0.5)}px"><i>${em.icon}</i></span>`;
}
function teamAgo(t) {
    if (!t) return 'még nem játszott';
    const m = Math.floor((Date.now() - t) / 60000);
    if (m < 2) return 'most';
    if (m < 60) return `${m} perce`;
    const h = Math.floor(m / 60); if (h < 24) return `${h} órája`;
    const d = Math.floor(h / 24); return `${d} napja`;
}
function teamChatUnread(st) {
    const t = st && st.team; if (!t || !t.chatLast) return 0;
    let read = 0; try { read = Number(localStorage.getItem('sg-tchat-read') || 0); } catch (e) { /* */ }
    return t.chatLast > read ? 1 : 0;
}
function teamMarkRead() {
    const last = teamChat.length ? teamChat[teamChat.length - 1].t : (socialState && socialState.team && socialState.team.chatLast) || 0;
    try { localStorage.setItem('sg-tchat-read', String(last || Date.now())); } catch (e) { /* */ }
    if (typeof socialBadge === 'function') socialBadge();
}
function teamAlerts(st) { // a fülön és a menügombon látszó szám
    const t = st && st.team;
    return ((t && t.requests) || []).length + ((st && st.teamInvites) || []).length + teamChatUnread(st);
}

// ---------- árak (v0.1.23): első alkalom ingyenes, utána a csapatkasszából vagy kristállyal ----------
function teamPrice(key) { const r = (socialState && socialState.teamRules) || {}; return (r.prices && r.prices[key]) || (window.SurvivalPrices ? SurvivalPrices.ITEMS[key] : null); }
function teamFreeLeft(key) { const t = socialState && socialState.team, p = teamPrice(key); return !!(p && p.free && !(t && t.free && t.free[key])); }
function teamPriceText(key) {
    const p = teamPrice(key); if (!p) return '';
    if (teamFreeLeft(key)) return '🎁 első alkalommal ingyenes';
    return `${ftx(p.money)} a kasszából`;
}
// mentés gomb(ok): ha kell fizetni és be van kapcsolva a kristály, két gomb (kassza / kristály)
function teamPayButtons(keys, call, label) {
    const r = (socialState && socialState.teamRules) || {};
    const paid = keys.filter(k => !teamFreeLeft(k));
    const money = paid.reduce((a, k) => a + ((teamPrice(k) || {}).money || 0), 0), cr = paid.reduce((a, k) => a + ((teamPrice(k) || {}).crystals || 0), 0);
    const sub = paid.length ? `${ftx(money)} a kasszából` : '🎁 ingyen (első alkalom)';
    let h = `<button class="ok wide" onclick="${call.replace('PAY', 'bank')}">${label} <small>· ${sub}</small></button>`;
    if (paid.length && r.crystals && cr) h += `<button class="wide sg-tm-cr" onclick="${call.replace('PAY', 'crystal')}">${label} <small>· ${cr} 💎</small></button>`;
    return h;
}

// ---------- fő belépési pont: a social-ui.js hívja ----------
function teamHtml(st) {
    return st.team ? teamInHtml(st) : teamOutHtml(st);
}

// ---------- CSAPAT NÉLKÜL ----------
function teamOutHtml(st) {
    const r = st.teamRules || {};
    let h = '';
    if ((st.teamInvites || []).length) h += `<div class="sg-so-h">CSAPATMEGHÍVÓK</div>` + st.teamInvites.map(i => `<div class="sg-so-row">${teamEmblemHtml(i.emblem, 34)}<div class="sg-so-who"><b>[${tE(i.tag)}] ${tE(i.name)}</b><small>${i.members} / ${i.max} tag</small></div><button class="ok" onclick="socket.emit('team_join',{id:'${tJ(i.id)}'})">BELÉPEK</button><button onclick="socket.emit('team_decline',{id:'${tJ(i.id)}'})">✕</button></div>`).join('');
    if ((st.teamApps || []).length) h += `<div class="sg-so-h">JELENTKEZÉSEIM</div>` + st.teamApps.map(i => `<div class="sg-so-row">${teamEmblemHtml(i.emblem, 34)}<div class="sg-so-who"><b>[${tE(i.tag)}] ${tE(i.name)}</b><small>várja, hogy elfogadják</small></div><button onclick="socket.emit('team_unapply',{id:'${tJ(i.id)}'})">VISSZAVONOM</button></div>`).join('');
    h += `<div class="sg-tm-sub">${[['find', '🔎 CSAPATKERESŐ'], ['create', '🏕️ ALAPÍTÁS']].map(([k, n]) => `<button class="${teamOutSub === k ? 'on' : ''}" onclick="teamOutSet('${k}')">${n}</button>`).join('')}</div>`;
    if (teamOutSub === 'find') {
        h += `<div class="sg-so-add"><input id="tm-q" maxlength="24" placeholder="Csapat neve vagy rövidítése…" autocomplete="off" value="${tE(teamSearchQ)}" oninput="teamSearchInput(this.value)"></div>`;
        h += `<div id="tm-list">${teamSearchHtml(st)}</div>`;
        if (teamSearchList === null) setTimeout(() => socket.emit('team_search', { q: teamSearchQ }), 0);
    } else {
        const d = teamCreateDraft;
        h += `<div class="sg-so-card"><div class="sg-tm-head">${teamEmblemHtml(d, 64)}<div><b>Alapíts csapatot!</b><small>Legfeljebb ${r.max || 15} fő · a ${r.minLevel || 3}. szinttől</small></div></div>
            <input id="so-team-name" maxlength="24" placeholder="Csapat neve (pl. Érdi Farkasok)"><input id="so-team-tag" maxlength="4" placeholder="Rövidítés (2–4 betű, pl. ÉRD)" style="text-transform:uppercase">
            ${teamEmblemPicker(d, 'teamCreatePick')}
            <button class="ok wide" onclick="socialCreateTeam()">CSAPAT ALAPÍTÁSA${(teamPrice('team_create') || {}).money ? ` <small>· ${ftx((teamPrice('team_create').money))}</small>` : ''}</button>
            ${(teamPrice('team_create') || {}).money ? `<small class="sg-so-muted">Az alapítás ${ftx(teamPrice('team_create').money)} a saját pénzedből (neked ${ftx(((player && player.money) || 0))} van).</small>` : ''}
            <small class="sg-so-muted">Minden héten 3 közös csapatküldetés (köztük mindig egy közös séta). Mindegyikért jutalom jár annak, aki a héten segített, mind a háromért még +${r.allBonus ? r.allBonus.xp : 300} XP és ${ftx(r.allBonus ? r.allBonus.money : 200)}. A csapatok havi ranglistán is versenyeznek.</small></div>`;
    }
    return h;
}
function teamOutSet(k) { teamOutSub = k; renderSocial(); const b = document.getElementById('social-body'); if (b) b.scrollTop = 0; }
function teamSearchHtml(st) {
    if (teamSearchList === null) return `<p class="sg-so-muted">Keresés…</p>`;
    if (!teamSearchList.length) return `<p class="sg-so-muted">${teamSearchQ ? 'Nincs ilyen csapat. Alapíts egyet!' : 'Még nincs csapat. Légy te az első: alapíts egyet!'}</p>`;
    const lv = (player && player.level) || 1;
    return teamSearchList.map(t => {
        const mode = TM() ? TM().MODES.find(m => m.key === t.mode) : null;
        const low = lv < t.minLevel;
        let btn;
        if (t.applied) btn = `<button onclick="socket.emit('team_unapply',{id:'${tJ(t.id)}'})">VISSZAVONOM</button>`;
        else if (t.full) btn = `<small class="sg-so-muted">tele</small>`;
        else if (t.mode === 'invite') btn = `<small class="sg-so-muted">🔒 zárt</small>`;
        else if (low) btn = `<small class="sg-so-muted">${t.minLevel}. szinttől</small>`;
        else btn = `<button class="ok" onclick="teamApply('${tJ(t.id)}','${t.mode}')">${t.mode === 'open' ? 'BELÉPEK' : 'JELENTKEZEM'}</button>`;
        return `<div class="sg-tm-find">${teamEmblemHtml(t.emblem, 42)}<div class="sg-so-who"><b>[${tE(t.tag)}] ${tE(t.name)}</b>
            <small>${t.members} / ${t.max} tag · ${mode ? mode.name.toLowerCase() : ''}${t.minLevel > 1 ? ` · ${t.minLevel}. szinttől` : ''} · ${t.km} km közösen</small>
            ${t.desc ? `<em>${tE(t.desc)}</em>` : ''}</div>${btn}</div>`;
    }).join('');
}
function teamSearchInput(v) {
    teamSearchQ = v; clearTimeout(teamSearchT);
    teamSearchT = setTimeout(() => socket.emit('team_search', { q: v.trim() }), 250);
}
function teamApply(id, mode) {
    if (mode === 'open') return socket.emit('team_apply', { id });
    const msg = prompt('Írj pár szót magadról a vezetőnek (nem kötelező):', '');
    if (msg === null) return;
    socket.emit('team_apply', { id, msg });
}
function teamKeepInputs(ids, fn) {
    const vals = ids.map(id => { const e = document.getElementById(id); return e ? e.value : null; });
    fn();
    ids.forEach((id, i) => { const e = document.getElementById(id); if (e && vals[i] !== null) e.value = vals[i]; });
}
function teamCreatePick(k, v) { teamCreateDraft[k] = v; teamKeepInputs(['so-team-name', 'so-team-tag'], renderSocial); }
function socialCreateTeam() {
    socket.emit('team_create', { name: (document.getElementById('so-team-name') || {}).value || '', tag: (document.getElementById('so-team-tag') || {}).value || '', emblem: teamCreateDraft });
}

// címer-választó: jelkép, szín, forma
function teamEmblemPicker(d, fn) {
    const S = TM(); if (!S) return '';
    return `<div class="sg-tm-pick"><small>JELKÉP</small><div>${S.ICONS.map(i => `<button class="${d.icon === i ? 'on' : ''}" onclick="${fn}('icon','${i}')">${i}</button>`).join('')}</div>
        <small>SZÍN</small><div>${S.COLORS.map(c => `<button class="col${d.color === c ? ' on' : ''}" style="background:${c}" onclick="${fn}('color','${c}')"></button>`).join('')}</div>
        <small>FORMA</small><div>${S.SHAPES.map(s => `<button class="shp${d.shape === s.key ? ' on' : ''}" onclick="${fn}('shape','${s.key}')">${teamEmblemHtml({ ...d, shape: s.key }, 30)}</button>`).join('')}</div></div>`;
}

// ---------- CSAPATTAGKÉNT ----------
function teamInHtml(st) {
    const t = st.team, lead = t.role === 'owner' || t.role === 'officer';
    const unread = teamChatUnread(st), reqs = (t.requests || []).length;
    const subs = [['home', '🏕️', 'Csapat'], ['base', '🏰', 'Bázis'], ['members', '👥', 'Tagok'], ['chat', '💬', 'Csevegés', unread], ['manage', '⚙️', lead ? 'Kezelés' : 'Meghívás', reqs]];
    let h = `<div class="sg-tm-head big">${teamEmblemHtml(t.emblem, 64)}<div><b>[${tE(t.tag)}] ${tE(t.name)}</b><small>${t.members.length} / ${t.max} tag · ${t.points} szezonpont a hónapban · ${TM() ? TM().ROLES[t.role] : ''}</small>${t.desc ? `<em>${tE(t.desc)}</em>` : ''}</div></div>`;
    if (t.stashSlots) h += `<button class="tbs-stashbtn" onclick="socket.emit('team_stash_open')"><img src="/images/icons/toolbox.webp" alt=""><span><b>KÖZÖS RAKTÁR</b><small>${t.stashCount || 0} / ${t.stashSlots} hely · bárki használhatja</small></span><em>›</em></button>`;
    h += `<div class="sg-tm-sub five">${subs.map(([k, ic, n, b]) => `<button class="${teamSub === k ? 'on' : ''}" onclick="teamSubSet('${k}')"><span>${ic}</span>${n}${b ? `<i class="sg-tm-dot">${b > 1 ? b : ''}</i>` : ''}</button>`).join('')}</div>`;
    if (teamSub === 'members') h += teamMembersHtml(st);
    else if (teamSub === 'chat') h += teamChatHtml(st);
    else if (teamSub === 'manage') h += lead ? teamManageHtml(st) : teamInviteHtml(st);
    else if (teamSub === 'base') h += teamBaseHtml(st);
    else h += teamHomeHtml(st);
    return h;
}
function teamSubSet(k) {
    teamSub = k; tbSheet = null;
    if (k === 'chat') { socket.emit('team_chat_load'); teamMarkRead(); }
    if (k === 'manage' && socialState && socialState.team) teamDraft = { ...socialState.team.emblem };
    renderSocial();
    const b = document.getElementById('social-body'); if (b) b.scrollTop = 0;
    if (k === 'chat') teamChatScroll();
}
function teamHomeHtml(st) {
    const t = st.team, r = st.teamRules || {}, lead = t.role === 'owner' || t.role === 'officer';
    let h = '';
    if (t.board) h += `<div class="sg-tm-board"><b>📌 HIRDETŐTÁBLA</b><p>${tE(t.board.text)}</p><small>${tE(t.board.by)} · ${teamAgo(t.board.t)}</small></div>`;
    h += `<div class="sg-so-h">HETI CSAPATKÜLDETÉSEK</div>`;
    h += t.quests.map(q => {
        const pct = Math.min(100, Math.round(q.progress / q.target * 100));
        const fmt = (v) => (q.div > 1 ? (v / q.div).toFixed(1).replace('.', ',').replace(',0', '') : String(v));
        const canRe = lead && q.kind !== 'walk' && !q.done && (t.rerolls || 0) < (t.rerollMax || 3);
        return `<div class="sg-tm-q${q.done ? ' done' : ''}"><div class="sg-tm-qh"><span>${q.icon}</span><b>${tE(q.title)}</b><small>${q.done ? '✓ KÉSZ' : `+${q.reward.xp} XP · ${ftx(q.reward.money)}`}</small>${canRe ? `<button class="sg-tm-re" onclick="teamReroll('${q.kind}')" title="Másik küldetést kérek">🔄</button>` : ''}</div>
            <div class="sg-qs-bar"><i style="width:${pct}%"></i><span>${fmt(q.progress)} / ${fmt(q.target)} ${tE(q.unit)}</span></div>
            <small class="sg-so-muted">${tE(q.desc)}! · <b class="${(q.helpers || 0) >= (q.need || 2) ? 'ok' : ''}">👥 ${Math.min(q.helpers || 0, q.need || 2)} / ${q.need || 2} segítő</b>${!q.done && q.progress >= q.target && (q.helpers || 0) < (q.need || 2) ? ' – még kell segítő!' : ''}</small></div>`;
    }).join('');
    h += `<div class="sg-tm-note">${t.allDone ? '🏆 Mind a 3 kész ezen a héten! Hétfőn újak jönnek.' : `🏆 Mind a háromért: még +${r.allBonus ? r.allBonus.xp : 300} XP és ${ftx(r.allBonus ? r.allBonus.money : 200)}.`}<br>Egy küldetés csak akkor teljesül, ha legalább ${(t.quests[0] && t.quests[0].need) || 3} különböző tag segít benne. A jutalmat az kapja, aki a héten bármivel hozzájárult. Hétfőn új küldetések jönnek.</div>`;
    const s = t.stats || {};
    h += `<div class="sg-tm-stats"><div><b>${String(Math.round(s.km || 0))}</b><small>km közösen</small></div><div><b>${s.quests || 0}</b><small>csapatküldetés</small></div><div><b>${(s.weeks || 0) + 1}</b><small>hét együtt</small></div></div>`;
    h += teamBankHtml(st);
    if ((t.log || []).length) h += `<div class="sg-so-h">CSAPATNAPLÓ</div><div class="sg-tm-log">${t.log.slice(0, 10).map(l => `<div><small>${teamAgo(l.t)}</small> ${tE(l.text)}</div>`).join('')}</div>`;
    return h;
}
function teamBankHtml(st) {
    const t = st.team, r = st.teamRules || {};
    const log = (t.bankLog || []).slice(0, 8).map(l => `<div><small>${teamAgo(l.t)}</small> <b class="${l.amount >= 0 ? 'in' : 'out'}">${l.amount >= 0 ? '+' : ''}${ftx(l.amount)}</b> ${tE(l.what)}${l.who ? ` · ${tE(l.who)}` : ''}</div>`).join('');
    return `<div class="sg-so-h">🏦 CSAPATKASSZA</div><div class="sg-tm-bank"><div class="sg-tm-bal"><b>${ftx(t.bank || 0)}</b><small>a csapat közös pénze</small></div>
        <div class="sg-so-add"><input id="tm-dep" type="number" inputmode="numeric" min="${(r.depositMin || 10) * 100}" step="1000" placeholder="Összeg (Ft)"><button class="ok" onclick="teamDeposit()">BEFIZETEK</button></div>
        <div class="sg-tm-quick">${[10000, 50000, 100000].map(v => `<button onclick="teamDepAdd(${v})">+${(v / 1000)} e</button>`).join('')}<button onclick="teamDepAdd(-1)">MIND</button><button onclick="teamDepAdd(0)">TÖRÖL</button></div>
        <small class="sg-so-muted">Bárki befizethet, kivenni nem lehet: a vezetők a csapatra költik (új címer, átnevezés, másik küldetés). Minden kész csapatküldetésért +${ftx(r.bankQuest || 50)}, mind a háromért még +${ftx(r.bankAll || 100)} kerül a kasszába.</small>
        ${log ? `<div class="sg-tm-blog">${log}</div>` : ''}</div><div class="sg-tm-note">A kasszából bázist építhettek, fejleszthettek és csapatakciót indíthattok: <button class="ok" onclick="teamSubSet('base')">🏰 BÁZIS ÉS FEJLESZTÉSEK</button></div>`;
}
// CSAPATBÁZIS ÉS KÉPESSÉGFA (v0.1.71): külön fül – bázis, épületek, csapatpontok, kasszás fejlesztések, csapatakciók
function teamBaseDist(b) {
    const pos = typeof playerMarker !== 'undefined' && playerMarker ? playerMarker.getLatLng() : null;
    if (!pos || !b) return null;
    const R = 6371000, r = (x) => x * Math.PI / 180;
    const h = Math.sin(r(b.lat - pos.lat) / 2) ** 2 + Math.cos(r(pos.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - pos.lng) / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
}
function teamBaseShow() {
    const t = socialState && socialState.team; if (!t || !t.base || typeof map === 'undefined') return;
    closeSocial(); map.setView([t.base.lat, t.base.lng], Math.max(map.getZoom(), 17));
}
// v0.1.73: kártyás, festett ikonos kinézet (a többi HUD-ablakhoz igazítva)
const TB_IC = { storage: 'cardboard-box', workbench: 'claw-hammer', smelter: 'flame', infirmary: 'hospital-cross', traps: 'hook',
    scout: 'magnifying-glass', learn: 'medal', survive: 'cauldron', tough: 'biceps', bargain: 'price-tag',
    stash: 'toolbox', bonus: 'round-star', xp: 'medal', loot: 'telescope', discount: 'price-tag', members: 'two-shadows', feast: 'meal', camp: 'weight-lifting-up', luck: 'clover' };
const tbIc = (k) => `<img src="/images/icons/${TB_IC[k] || k}.webp" alt="">`;
const tbPips = (lvl, max) => max > 1 ? `<span class="tb-pips">${Array.from({ length: max }, (_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('')}</span>` : '';
const tbH = (ic, title, extra) => `<div class="tb-h"><span class="tb-h-ic">${tbIc(ic)}</span><b>${title}</b>${extra ? `<em>${extra}</em>` : ''}</div>`;
function tbMat(k, n, have) {
    const it = typeof itemDatabase !== 'undefined' && itemDatabase[k];
    return `<div class="tb-mat ${have >= n ? 'ok' : 'miss'}" data-ik="${tE(k)}" title="${tE(it ? it.name : k)}"><div class="inv-tile">${it && typeof tileIconHtml === 'function' ? tileIconHtml(it) : ''}</div><span>${have}/${n}</span></div>`;
}
// ===== TÁBOR-TÉRKÉP (v0.1.79): festett tér, körülötte az épületek; koppintásra alulról felcsúszó lap =====
// A képek helye: /images/team/camp-bg.webp (háttér) és /images/team/b-<kulcs>.webp (épületek). Ha nincs kép, ikon jelenik meg.
const TBS_SPOTS = { // a háttérkép telkeinek közepe (%)
    command:   { x: 66.3, y: 27.2, short: 'Parancsnokság', name: 'Parancsnoki sátor', sub: 'Fejlesztések', ic: 'camping-tent' },
    training:  { x: 35.4, y: 28.1, short: 'Kiképzés', name: 'Kiképzőtér', sub: 'Képességfa', ic: 'pine-tree' },
    radio:     { x: 84.1, y: 37.1, short: 'Rádió', name: 'Rádióárboc', sub: 'Csapatakciók', ic: 'radio-tower' },
    storage:   { x: 18.2, y: 38.5, short: 'Tároló', name: 'Csapattároló', sub: 'Közös raktár', ic: 'cardboard-box' },
    workbench: { x: 85.4, y: 56.6, short: 'Műhely', name: 'Csapatműhely', ic: 'claw-hammer' },
    infirmary: { x: 17.0, y: 58.4, short: 'Gyengélkedő', name: 'Gyengélkedő', ic: 'hospital-cross' },
    traps:     { x: 42.4, y: 74.7, short: 'Csapdák', name: 'Csapdakert', ic: 'hook' },
    smelter:   { x: 69.6, y: 72.5, short: 'Kohó', name: 'Csapatkohó', ic: 'flame' }
};
let tbSheet = null, tbSkillSel = null;
function tbCraft(k) {
    const t = (typeof socialState !== 'undefined' && socialState && socialState.team) || null, b = t && t.base;
    if (!b || typeof playerMarker === 'undefined' || !playerMarker) return;
    const ll = playerMarker.getLatLng(), R = window.SurvivalTeamBase.RANGE || 40;
    const d = SurvivalBuildings.haversine(ll.lat, ll.lng, b.lat, b.lng);
    if (d > R + 10) { if (typeof showToast === 'function') showToast(`Menj a csapatbázishoz! (${Math.round(d)} m)`); return; }
    const lv = (s) => ((b.levels || {})[s] || 0) >= 1;
    if (typeof openTeamStation === 'function') openTeamStation(b, ['workshop'].concat(lv('smelter') ? ['smelter'] : []));
}
function tbOpen(k) { tbSheet = k; if (k === 'training' && !tbSkillSel) tbSkillSel = Object.keys(window.SurvivalTeamBase.SKILLS)[0]; renderSocial(); }
function tbClose() { tbSheet = null; renderSocial(); }
function tbSprite(k) {
    const sp = TBS_SPOTS[k];
    return `<img class="tbs-img" src="/images/team/b-${k}.webp" alt="" onerror="this.outerHTML='<span class=&quot;tbs-ph&quot;><img src=&quot;/images/icons/${sp.ic}.webp&quot; alt=&quot;&quot;></span>'">`;
}
function tbStructState(t, k) {
    const TB = window.SurvivalTeamBase, b = t.base, s = TB.STRUCT[k];
    const lvl = TB.level(b, k), next = s.levels[lvl], have = t.stashHave || {};
    const blocked = Object.entries(s.requires || {}).find(([rk, n]) => TB.level(b, rk) < n);
    const enough = next && Object.entries(next.req).every(([rk, n]) => (have[rk] || 0) >= n);
    return { lvl, max: s.levels.length, next, blocked, can: !!(next && !blocked && t.bank >= next.price && enough) };
}
function teamBaseHtml(st) {
    const t = st.team, TB = window.SurvivalTeamBase; if (!TB) return '';
    const lead = t.role === 'owner' || t.role === 'officer', b = t.base;
    let h = '';
    // a tér
    const spots = Object.entries(TBS_SPOTS).map(([k, sp]) => {
        let cls = '', pips = '', badge = '';
        if (TB.STRUCT[k]) {
            const x = b ? tbStructState(t, k) : { lvl: 0, max: TB.STRUCT[k].levels.length };
            cls = x.lvl ? ' built' : ' ghost';
            pips = tbPips(x.lvl, x.max);
            if (b && lead && x.can) badge = '<i class="tbs-badge">ÉPÍTHETŐ</i>';
        } else if (k === 'training') {
            const free = Object.entries(TB.SKILLS).some(([sk, s2]) => TB.skillLevel(t.skills, sk) < s2.max && (t.tp || 0) >= TB.SKILL_COST[TB.skillLevel(t.skills, sk)]);
            cls = ' built'; if (lead && free) badge = `<i class="tbs-badge">${t.tp} PONT</i>`;
        } else if (k === 'radio') {
            const on = Object.values(t.boosts || {}).some(v => v > Date.now()); cls = ' built' + (on ? ' live' : '');
            if (on) badge = '<i class="tbs-badge live">AKTÍV</i>';
        } else cls = ' built';
        return `<button class="tbs-spot${cls}${tbSheet === k ? ' sel' : ''}" style="left:${sp.x}%;top:${sp.y}%" onclick="tbOpen('${k}')" ${b ? '' : 'disabled'}>
            ${tbSprite(k)}<span class="tbs-name">${sp.short || sp.name}${pips}</span>${badge}</button>`;
    }).join('');
    h += `<div class="tbs-scene${b ? '' : ' empty'}"><div class="tbs-bg"></div>
        <div class="tbs-fire"></div>
        ${spots}`;
    if (!b) h += `<div class="tbs-veil"><b>MÉG NINCS BÁZISOTOK</b><small>Saját hely a térképen: csapattároló, műhely, kohó, gyengélkedő és csapdakert. Oda kerül, ahol most állsz (más csapattól legalább ${TB.MIN_DIST} m).</small>
        ${lead ? `<button class="bg-amber-600 tb-wide" onclick="if(confirm('Ide alapítjátok a csapatbázist ${ftx(TB.FOUND)}-ért a kasszából?'))socket.emit('team_base_found')">BÁZIS ALAPÍTÁSA ITT<small>${ftx(TB.FOUND)} a kasszából</small></button>` : '<div class="tb-note">A bázist a vezető vagy a helyettes alapíthatja.</div>'}</div>`;
    h += `</div>`;
    if (b) {
        const d = teamBaseDist(b), at = d !== null && d <= TB.RANGE;
        const moveOk = Date.now() - (b.movedAt || b.at) >= TB.MOVE_DAYS * 86400000;
        h += `<div class="tbs-bar${at ? ' here' : ''}"><span><b>${at ? 'A BÁZISON VAGY' : d !== null ? `${d >= 1000 ? (d / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(d) + ' m'} a bázistól` : 'CSAPATBÁZIS'}</b><small>Kassza: ${ftx(t.bank || 0)} · ${t.tp || 0} csapatpont</small></span>
            <button class="bg-emerald-800 tb-sm" onclick="teamBaseShow()">TÉRKÉPEN</button></div>`;
        h += `<div class="tb-note">Koppints egy épületre. A műhely és a kohó a bázison áll a barkácsoláshoz, a csapdakert fogása magától a közös raktárba kerül.</div>`;
        if (lead) h += `<div class="tb-row"><span>Költöztetés ide, ahol most állsz<small>${ftx(TB.MOVE)} · ${TB.MOVE_DAYS} naponta${moveOk ? '' : ` · legközelebb ${new Date((b.movedAt || b.at) + TB.MOVE_DAYS * 86400000).toLocaleDateString('hu-HU')}`}</small></span><button class="bg-emerald-800 tb-sm" ${moveOk ? '' : 'disabled'} onclick="if(confirm('Ide költöztetitek a bázist ${ftx(TB.MOVE)}-ért? Az épületek megmaradnak.'))socket.emit('team_base_move')">KÖLTÖZÉS</button></div>`;
    }
    if (b && tbSheet) h += tbSheetHtml(t, tbSheet);
    return h;
}
// a felcsúszó lap
function tbSheetHtml(t, k) {
    const sp = TBS_SPOTS[k]; if (!sp) return '';
    let body = '';
    if (window.SurvivalTeamBase.STRUCT[k]) body = tbStructBody(t, k);
    else if (k === 'training') body = tbSkillTreeHtml(t);
    else if (k === 'command') body = teamUpgradesHtml(t);
    else if (k === 'radio') body = teamBoostsHtml(t);
    return `<div class="tbs-sheet-veil" onclick="tbClose()"></div><div class="tbs-sheet"><div class="tbs-banner" style="background-image:url(/images/team/i-${k}.webp)"></div><div class="tbs-sheet-head"><span class="tbs-sheet-art">${tbSprite(k)}</span><div><b>${sp.name}</b>${sp.sub ? `<small>${sp.sub}</small>` : ''}</div><button class="tbs-x" onclick="tbClose()">✕</button></div>
        <div class="tbs-sheet-body">${body}</div></div>`;
}
function tbStructBody(t, k) {
    const TB = window.SurvivalTeamBase, s = TB.STRUCT[k], lead = t.role === 'owner' || t.role === 'officer', have = t.stashHave || {};
    const x = tbStructState(t, k), cur = x.lvl ? s.levels[x.lvl - 1] : null, next = x.next;
    let h = `<div class="tbs-lvl">${x.lvl ? `${x.lvl}. szint` : 'Még nincs megépítve'}${tbPips(x.lvl, x.max)}</div>`;
    if (cur) h += `<div class="tbs-now"><small>MOST</small>${tE(cur.desc)}</div>`;
    if (next) {
        h += `<div class="tbs-nextb"><small>${x.lvl ? 'KÖVETKEZŐ SZINT' : 'HA MEGÉPÍTITEK'}</small>${tE(next.desc)}</div>`;
        if (x.blocked) h += `<div class="tb-lock">Előbb kell: ${tE(TB.STRUCT[x.blocked[0]].name)}</div>`;
        h += `<div class="tbs-sub">ANYAGOK A KÖZÖS RAKTÁRBÓL</div><div class="tb-req">${Object.entries(next.req).map(([rk, n]) => tbMat(rk, n, have[rk] || 0)).join('')}</div>`;
        h += lead ? `<button class="bg-amber-600 tb-wide" ${x.can ? '' : 'disabled'} onclick="if(confirm('Megépítitek: ${tE(s.name)}? Az anyag a közös raktárból fogy, ${ftx(next.price)} a kasszából.'))socket.emit('team_base_build',{key:'${k}'})">${x.lvl ? 'FEJLESZTÉS' : 'ÉPÍTÉS'}<small>${ftx(next.price)} a kasszából · kassza: ${ftx(t.bank || 0)}</small></button>`
            : `<div class="tb-note">${ftx(next.price)} a kasszából. Építeni a vezető vagy a helyettes tud, de az anyagot bárki beteheti a közös raktárba.</div>`;
    } else h += `<div class="tbs-max">KÉSZ, ELÉRTÉTEK A LEGMAGASABB SZINTET</div>`;
    // v0.1.133: a csapatműhely / kohó barkácsablaka (eddig nem volt gomb hozzá, csak a szerver fogadta el)
    if ((k === 'workbench' || k === 'smelter') && x.lvl >= 1) h += `<button class="bg-emerald-800 tb-wide" onclick="tbCraft('${k}')">BARKÁCSOLÁS ITT<small>${k === 'workbench' ? 'műhelyes receptek: lőszer-újratöltés, fegyverek, alkatrészek…' : 'olvasztós és műhelyes receptek'} · a bázison kell állnod</small></button>`;
    if (k === 'storage' && t.stashSlots) h += `<button class="bg-emerald-800 tb-wide" onclick="tbClose();socket.emit('team_stash_open')">KÖZÖS RAKTÁR MEGNYITÁSA<small>${t.stashCount || 0} / ${t.stashSlots} hely</small></button>`;
    return h;
}
// KÉPESSÉGFA: igazi fa – gyökér (a csapat) és öt ág, kerek jelvényekkel
function tbSkillTreeHtml(t) {
    const TB = window.SurvivalTeamBase, lead = t.role === 'owner' || t.role === 'officer';
    const keys = Object.keys(TB.SKILLS), N = keys.length;
    const pos = keys.map((k, i) => { const a = Math.PI * (1.08 - 0.16 - i * (0.76 / (N - 1))); return [50 + 40 * Math.cos(a), 74 - 58 * Math.sin(a)]; });
    const lines = keys.map((k, i) => { const lvl = TB.skillLevel(t.skills, k); const [x, y] = pos[i];
        return `<path class="tbt-branch${lvl ? ' on' : ''}" d="M 50 90 Q 50 ${(90 + y) / 2 + 8} ${x} ${y}"/>`; }).join('');
    const nodes = keys.map((k, i) => {
        const s = TB.SKILLS[k], lvl = TB.skillLevel(t.skills, k), [x, y] = pos[i];
        const ring = Array.from({ length: s.max }, (_, j) => `<i class="${j < lvl ? 'on' : ''}"></i>`).join('');
        return `<button class="tbt-node${lvl ? ' on' : ''}${lvl >= s.max ? ' max' : ''}${tbSkillSel === k ? ' sel' : ''}" style="left:${x}%;top:${y}%" onclick="tbSkillSel='${k}';renderSocial()">
            <span class="tbt-medal">${tbIc(k)}</span><span class="tbt-pips">${ring}</span><span class="tbt-name">${tE(s.name)}</span></button>`;
    }).join('');
    let h = `<div class="tbt-tree"><svg viewBox="0 0 100 100" preserveAspectRatio="none">${lines}</svg>${nodes}
        <div class="tbt-root"><b>${t.tp || 0}</b><small>csapatpont</small></div></div>`;
    const k = tbSkillSel && TB.SKILLS[tbSkillSel] ? tbSkillSel : keys[0], s = TB.SKILLS[k], lvl = TB.skillLevel(t.skills, k), cost = TB.SKILL_COST[lvl];
    h += `<div class="tbt-detail"><div class="tbt-dh"><span class="tb-ic sm">${tbIc(k)}</span><b>${tE(s.name)}</b>${tbPips(lvl, s.max)}</div>
        <div class="tbs-now"><small>MOST</small>${lvl ? tE(s.text(lvl * s.per)) : 'még nincs'}</div>
        ${lvl < s.max ? `<div class="tbs-nextb"><small>KÖVETKEZŐ SZINT</small>${tE(s.text((lvl + 1) * s.per))}</div>
        ${lead ? `<button class="bg-amber-600 tb-wide" ${(t.tp || 0) >= cost ? '' : 'disabled'} onclick="socket.emit('team_skill',{key:'${k}'})">MEGNYITÁS<small>${cost} csapatpont · van: ${t.tp || 0}</small></button>` : `<div class="tb-note">${cost} csapatpont. A vezető vagy a helyettes nyithatja meg.</div>`}`
        : '<div class="tbs-max">MAXIMÁLIS SZINT</div>'}</div>`;
    h += `<div class="tb-note">Csapatpont: minden kész heti csapatküldetés +${TB.TP_QUEST}, mind a három +${TB.TP_ALL}. A képességek minden tagnak járnak, bárhol vannak.</div>`;
    return h;
}
// FEJLESZTÉSEK (a parancsnoki sátorban): nagy, képes kártyák
function teamUpgradesHtml(t) {
    const u = t.upgrades || { stash: 0, bonus: 0 }, U = t.upg; if (!U) return '';
    const lead = t.role === 'owner' || t.role === 'officer';
    const DEF = [
        ['stash', 'Közös raktár', (l) => `${U.stash[l - 1].slots} hely a közös raktárban`],
        ['bonus', 'Csapatbónusz', (l) => `+${U.bonus[l - 1].pct}% jutalom a csapatküldetésekből`],
        ['xp', 'Közös tapasztalat', (l) => `+${U.xp[l - 1].pct}% XP minden tagnak`],
        ['loot', 'Felderítő hálózat', (l) => `${U.loot[l - 1].pct}%-kal kevesebb üres épület`],
        ['discount', 'Törzsvendég kártya', (l) => `${U.discount[l - 1].pct}% kedvezmény a szolgáltatásokból`],
        ['members', 'Tábori létszám', (l) => `legfeljebb ${U.members[l - 1].max} tag (alapból ${t.baseMax || 15})`]
    ].filter(([k]) => U[k]);
    const cards = DEF.map(([k, name, fx]) => {
        const lvl = u[k] || 0, next = U[k][lvl];
        return `<div class="tbu-card${lvl ? ' on' : ''}"><span class="tbu-medal">${tbIc(k)}</span><div class="tbu-main"><b>${name}</b>${tbPips(lvl, U[k].length)}
            <div class="tbu-fx">${lvl ? fx(lvl) : '<span class="tb-dim">még nincs</span>'}</div>${next ? `<div class="tbu-next">Köv.: ${fx(lvl + 1)}</div>` : ''}</div>
            ${next ? (lead ? `<button class="bg-amber-600 tbu-btn" ${t.bank >= next.price ? '' : 'disabled'} onclick="if(confirm('${name}: fejlesztitek ${ftx(next.price)}-ért a kasszából?'))socket.emit('team_upgrade',{kind:'${k}'})">${ftx(next.price)}</button>` : `<span class="tbu-price">${ftx(next.price)}</span>`) : '<span class="tb-tag">MAX</span>'}</div>`;
    }).join('');
    return `<div class="tbs-lvl">Kassza: ${ftx(t.bank || 0)}</div>${cards}
        ${lead ? '' : '<div class="tb-note">A fejlesztést a vezető vagy a helyettes veheti meg a kasszából. Neked is jár, amit a csapat megvett.</div>'}`;
}
// CSAPATAKCIÓK (a rádióárbocnál): 24 órás bónuszok
function teamBoostsHtml(t) {
    const B = t.boostDefs || {}, bs = t.boosts || {}, now = Date.now(), lead = t.role === 'owner' || t.role === 'officer';
    const left = (ms) => { const h = Math.floor(ms / 3600000), m = Math.floor(ms % 3600000 / 60000); return h ? `${h} ó ${m} p` : `${m} p`; };
    const cards = Object.entries(B).map(([k, b]) => {
        const on = (bs[k] || 0) > now;
        return `<div class="tbu-card${on ? ' on live' : ''}"><span class="tbu-medal">${tbIc(k)}</span><div class="tbu-main"><b>${tE(b.name)}</b>${on ? `<span class="tb-tag live">MÉG ${left(bs[k] - now)}</span>` : ''}
            <div class="tbu-fx">${tE(b.desc)}, ${b.hours} órára</div></div>
            ${lead ? `<button class="bg-amber-600 tbu-btn" ${t.bank >= b.price ? '' : 'disabled'} onclick="if(confirm('${tE(b.name)} ${ftx(b.price)}-ért a kasszából?${on ? ' (meghosszabbítja)' : ''}'))socket.emit('team_boost',{kind:'${k}'})">${on ? 'HOSSZABBÍT' : 'INDÍT'}<small>${ftx(b.price)}</small></button>` : `<span class="tbu-price">${ftx(b.price)}</span>`}</div>`;
    }).join('');
    return `<div class="tbs-lvl">Kassza: ${ftx(t.bank || 0)}</div>${cards || '<div class="tb-note">Most nincs elérhető akció.</div>'}
        ${lead ? '' : '<div class="tb-note">Az akciót a vezető vagy a helyettes indíthatja. Minden tagnak jár.</div>'}`;
}
// gyorsgombok a befizetéshez (v0.1.74): +10 e / +50 e / +100 e Ft, MIND = az összes készpénzed, TÖRÖL
function teamDepAdd(v) {
    const i = document.getElementById('tm-dep'); if (!i) return;
    const cash = Math.floor(((player && player.money) || 0)) * 100;
    if (v === 0) i.value = ''; else if (v < 0) i.value = cash; else i.value = Math.min(cash, (Number(i.value) || 0) + v);
}
function teamDeposit() {
    const i = document.getElementById('tm-dep'); const v = SurvivalMoney.toUnits(Number(i && i.value) || 0); // Ft-ban írja be (v0.1.53)
    if (v <= 0) return;
    if (player && v > player.money) { if (typeof showToast === 'function') showToast(`⚠️ Csak ${ftx(player.money)}-od van.`); return; }
    if (confirm(`Befizetsz ${ftx(v)}-ot a csapatkasszába? Kivenni nem lehet.`)) { socket.emit('team_deposit', { amount: v }); i.value = ''; }
}
function teamReroll(kind) {
    const q = socialState.team.quests.find(x => x.kind === kind); if (!q) return;
    const r = socialState.teamRules || {}, p = teamPrice('team_reroll') || {};
    const free = teamFreeLeft('team_reroll');
    let pay = 'bank';
    if (!free && r.crystals && p.crystals) {
        const c = prompt(`Másik küldetés a(z) „${q.title}” helyett.\nFizetés: 1 = ${ftx(p.money)} a kasszából, 2 = ${p.crystals} 💎`, '1');
        if (c === null) return; pay = String(c).trim() === '2' ? 'crystal' : 'bank';
    } else if (!confirm(`Másik küldetést kértek a(z) „${q.title}” helyett? Az új nulláról indul.\nÁra: ${free ? 'első alkalommal ingyenes' : `${ftx(p.money)} a csapatkasszából`}.`)) return;
    socket.emit('team_reroll', { kind, pay });
}
// TAGOK (v0.1.80): kártyák avatarral, kerettel, címmel és ranggal; a statisztika a profilon van
function teamMembersHtml(st) {
    const t = st.team, me = player && player.username;
    const lead = t.role === 'owner' || t.role === 'officer';
    const Sh = window.SurvivalShop && SurvivalShop.BY_KEY;
    const online = t.members.filter(m => m.online).length, active = t.members.filter(m => m.week && m.week.active).length;
    let h = `<div class="tmm-sum"><div><b>${t.members.length}<small>/${t.max || ''}</small></b><span>tag</span></div><div class="on"><b>${online}</b><span>online most</span></div><div class="act"><b>${active}</b><span>segített a héten</span></div></div>`;
    h += t.members.map((m, i) => {
        const w = m.week || {};
        const idle = !m.online && m.lastSeen && Date.now() - m.lastSeen > 7 * 86400000;
        const ti = Sh && m.title && Sh[m.title];
        const av = typeof profAvatarHtml === 'function' ? profAvatarHtml({ avatar: m.avatar || 'avatar1.png', frame: m.frame, level: m.level, profile: {} }, 56) : '';
        const role = m.role === 'owner' ? '<span class="tmm-role owner"><img src="/images/icons/crown.webp" alt="">VEZETŐ</span>' : m.role === 'officer' ? '<span class="tmm-role off"><img src="/images/icons/round-star.webp" alt="">HELYETTES</span>' : '';
        return `<div class="tmm-card${m.online ? ' online' : ''}${idle ? ' idle' : ''}${m.name === me ? ' me' : ''}">
            <div class="tmm-head" onclick="openProfile('${tJ(m.name)}')">
                <div class="tmm-av">${av}<i class="tmm-dot"></i></div>
                <div class="tmm-main"><div class="tmm-top"><b>${tE(m.name)}</b>${m.name === me ? '<em>TE</em>' : ''}${role}</div>
                    ${ti ? `<div class="tmm-title" style="color:${ti.color}">„${tE(ti.name)}”</div>` : ''}
                    <div class="tmm-sub">${m.level}. szint · ${m.online ? '<span class="g">online</span>' : `${idle ? '<img class="tmm-warn" src="/images/icons/hazard-sign.webp" alt="" onerror="this.remove()">' : ''}${teamAgo(m.lastSeen)}`}${m.dead ? ' · <span class="r">halott</span>' : ''}${w.active ? ' · <span class="g">segített a héten</span>' : ''}</div></div>
                ${lead && m.name !== me ? `<button class="tmm-more" onclick="event.stopPropagation();teamMemberMenu('${tJ(m.name)}','${m.role}')">⋯</button>` : ''}</div>
</div>`;
    }).join('');
    h += `<p class="sg-so-muted" style="margin-top:6px">Koppints egy tagra a profiljáért. Akit sárgán látsz, több mint egy hete nem játszott.</p>`;
    h += t.role === 'owner'
        ? `<button class="sg-so-leave" onclick="teamLeaveOwner()">KILÉPÉS A CSAPATBÓL</button>`
        : `<button class="sg-so-leave" onclick="if(confirm('Biztosan kilépsz a csapatból?'))socket.emit('team_leave')">KILÉPÉS A CSAPATBÓL</button>`;
    return h;
}
function teamLeaveOwner() {
    const t = socialState && socialState.team;
    if (t && t.members.length > 1) { if (confirm('Te vagy a vezető. Ha kilépsz, a helyettes (vagy a legrégebbi tag) lesz az új vezető. Kilépsz?')) socket.emit('team_leave'); }
    else if (confirm('Egyedül vagy a csapatban: ha kilépsz, a csapat megszűnik. Biztos?')) socket.emit('team_leave');
}
function teamMemberMenu(name, role) {
    const t = socialState && socialState.team; if (!t) return;
    const pop = document.getElementById('social-pop');
    const owner = t.role === 'owner';
    const canKick = owner || (t.role === 'officer' && role === 'member');
    const btn = (label, js, cls) => `<button class="${cls || ''}" onclick="${js};teamPopHide()">${label}</button>`;
    clearTimeout(window.__socialPopT);
    pop.innerHTML = `<b>${tE(name)}</b><small>${TM() ? TM().ROLES[role] : role}</small>
        ${owner && role === 'member' ? btn('⭐ HELYETTES LEGYEN', `socket.emit('team_role',{name:'${tJ(name)}',role:'officer'})`) : ''}
        ${owner && role === 'officer' ? btn('↓ SIMA TAG LEGYEN', `socket.emit('team_role',{name:'${tJ(name)}',role:'member'})`) : ''}
        ${owner ? btn('👑 VEZETÉS ÁTADÁSA', `if(confirm('Átadod a vezetést neki: ${tJ(name)}? Te helyettes leszel.'))socket.emit('team_role',{name:'${tJ(name)}',role:'owner'})`) : ''}
        ${canKick ? btn('✕ ELKÜLDÖM A CSAPATBÓL', `if(confirm('Elküldöd a csapatból: ${tJ(name)}?'))socket.emit('team_kick',{name:'${tJ(name)}'})`, 'bad') : ''}
        <button class="x" onclick="teamPopHide()">MÉGSE</button>`;
    pop.classList.remove('hidden');
}
function teamPopHide() { const p = document.getElementById('social-pop'); if (p) p.classList.add('hidden'); }

// --- csevegés ---
function teamChatListHtml() {
    const me = player && player.username;
    if (!teamChatLoaded) return '<p class="sg-so-muted">Betöltés…</p>';
    if (!teamChat.length) return '<p class="sg-so-muted">Még nincs üzenet. Köszönj a csapatnak! 👋</p>';
    let lastDay = '';
    const older = teamChatMore ? `<button class="sg-tm-older" onclick="teamChatOlder()"${teamChatBusy ? ' disabled' : ''}>${teamChatBusy ? 'BETÖLTÉS…' : '▲ RÉGEBBI ÜZENETEK'}</button>` : (teamChat.length > 50 ? '<div class="sg-tm-day">A csevegés eleje</div>' : '');
    return older + teamChat.map(m => {
        const day = new Date(m.t).toLocaleDateString('hu-HU', { month: 'long', day: 'numeric' });
        const sep = day !== lastDay ? `<div class="sg-tm-day">${day}</div>` : ''; lastDay = day;
        return `${sep}<div class="sg-tm-msg${m.from === me ? ' me' : ''}"><small>${tE(m.from)} · ${new Date(m.t).toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' })}</small><p>${tE(m.text)}</p></div>`;
    }).join('');
}
function teamChatHtml() {
    return `<div class="sg-tm-chat" id="tm-chat">${teamChatListHtml()}</div>
        <div class="sg-so-add"><input id="tm-say" maxlength="200" placeholder="Üzenet a csapatnak…" autocomplete="off" onkeydown="if(event.key==='Enter')teamSay()"><button class="ok" onclick="teamSay()">KÜLD</button></div>
        <small class="sg-so-muted">Csak a csapattagok látják. Légy kedves – a stáb a sértő üzeneteket törli.</small>`;
}
// régebbi üzenetek betöltése (v0.1.26.5): a lista teteje marad a helyén
let teamChatMore = false, teamChatBusy = false;
function teamChatOlder() {
    if (teamChatBusy || !teamChat.length) return;
    teamChatBusy = true; const c = document.getElementById('tm-chat'); if (c) c.innerHTML = teamChatListHtml();
    socket.emit('team_chat_more', { before: teamChat[0].t });
}
socket.on('team_chat_older', (d) => {
    teamChatBusy = false;
    const have = new Set(teamChat.map(m => m.id));
    const add = ((d && d.list) || []).filter(m => !have.has(m.id));
    teamChat = add.concat(teamChat); teamChatMore = !!(d && d.more);
    const c = document.getElementById('tm-chat'); if (!c) return;
    const fromBottom = c.scrollHeight - c.scrollTop;
    c.innerHTML = teamChatListHtml();
    c.scrollTop = c.scrollHeight - fromBottom;
});
function teamSay() { const i = document.getElementById('tm-say'); const v = i && i.value.trim(); if (!v) return; socket.emit('team_chat_send', { text: v }); i.value = ''; }
function teamChatScroll() { requestAnimationFrame(() => { const c = document.getElementById('tm-chat'); if (c) c.scrollTop = c.scrollHeight; }); }

// --- meghívás (sima tagnak) ---
function teamInviteHtml(st) {
    const t = st.team;
    if (t.mode === 'invite') return `<p class="sg-so-muted">Ez zárt csapat: csak a vezető és a helyettes hívhat meg új tagot. Szólj nekik a csevegésben!</p>`;
    return `<div class="sg-so-h">MEGHÍVÁS</div><div class="sg-so-add"><input id="so-team-inv" maxlength="24" placeholder="Játékos neve…"><button onclick="socialTeamInvite()">MEGHÍVOM</button></div>
        ${(st.friends || []).filter(f => f.status === 'ok' && !t.members.some(m => m.name === f.name)).slice(0, 8).map(f => `<button class="sg-so-chip" onclick="socket.emit('team_invite',{name:'${tJ(f.name)}'})">+ ${tE(f.name)}</button>`).join('')}
        <p class="sg-so-muted" style="margin-top:8px">A barátaid közül egy koppintással hívhatsz. Aki nincs még csapatban, a csapatkeresőben is rátok találhat.</p>`;
}
function socialTeamInvite() { const i = document.getElementById('so-team-inv'); if (i && i.value.trim()) socket.emit('team_invite', { name: i.value.trim() }); }

// --- vezetői kezelőfelület ---
function teamManageHtml(st) {
    const t = st.team, owner = t.role === 'owner', S = TM();
    let h = '';
    h += `<div class="sg-tm-note">🏦 Csapatkassza: <b>${ftx(t.bank || 0)}</b> · 🔄 Másik csapatküldetés a Csapat fülön (${teamPriceText('team_reroll')}, hetente legfeljebb ${t.rerollMax || 3}×).</div>`;
    h += `<div class="sg-so-h">JELENTKEZŐK (${(t.requests || []).length})</div>`;
    h += (t.requests || []).length ? t.requests.map(r => `<div class="sg-tm-req"><div class="sg-so-who"><b>${tE(r.name)}</b><small>${r.level}. szint · ${teamAgo(r.t)}</small>${r.msg ? `<em>„${tE(r.msg)}”</em>` : ''}</div>
        <button class="ok" onclick="socket.emit('team_accept',{name:'${tJ(r.name)}'})">FELVESZEM</button><button onclick="socket.emit('team_reject',{name:'${tJ(r.name)}'})">✕</button></div>`).join('')
        : `<p class="sg-so-muted">Most nincs jelentkező. ${t.mode === 'open' ? 'Nyitott csapat vagytok: aki akar, azonnal belép.' : t.mode === 'invite' ? 'Zárt csapat vagytok: csak meghívóval lehet belépni.' : 'A csapatkeresőben bárki jelentkezhet.'}</p>`;
    h += `<div class="sg-so-h">HIRDETŐTÁBLA</div><div class="sg-so-card"><textarea id="tm-board" maxlength="200" rows="2" placeholder="Pl. Vasárnap 10-kor közös séta a parkban!">${tE(t.board ? t.board.text : '')}</textarea>
        <div class="sg-tm-btns"><button class="ok" onclick="socket.emit('team_board',{text:document.getElementById('tm-board').value})">📌 KITŰZÖM</button>${t.board ? `<button onclick="socket.emit('team_board',{text:''})">TÖRLÉS</button>` : ''}</div>
        <small class="sg-so-muted">Minden tag értesítést kap róla.</small></div>`;
    h += teamInviteHtml(st);
    const d = teamDraft || { ...t.emblem };
    h += `<div class="sg-so-h">CÍMER ÉS LEÍRÁS</div><div class="sg-so-card"><div class="sg-tm-head">${teamEmblemHtml(d, 64)}<div><b>[${tE(t.tag)}] ${tE(t.name)}</b><small>előnézet</small></div></div>
        ${teamEmblemPicker(d, 'teamDraftPick')}
        <textarea id="tm-desc" maxlength="140" rows="2" placeholder="Rövid leírás a csapatkeresőbe (pl. Érdi esti sétálók, bárkit várunk!)">${tE(t.desc)}</textarea>
        ${teamPayButtons(['team_emblem'], "teamSaveLook('PAY')", 'MENTÉS')}
        <small class="sg-so-muted">Új címer: ${teamPriceText('team_emblem')}. A leírás módosítása ingyenes.</small></div>`;
    if (owner && S) {
        h += `<div class="sg-so-h">CSATLAKOZÁS</div><div class="sg-so-card">${S.MODES.map(m => `<label class="sg-tm-radio"><input type="radio" name="tm-mode" value="${m.key}" ${t.mode === m.key ? 'checked' : ''}><span><b>${m.name}</b><small>${m.desc}</small></span></label>`).join('')}
            <label class="sg-tm-lv">Minimum szint: <input id="tm-minlv" type="number" min="1" max="99" value="${t.minLevel}"></label>
            <button class="ok wide" onclick="teamSaveJoin()">MENTÉS</button></div>`;
        h += `<div class="sg-so-h">NÉV ÉS RÖVIDÍTÉS</div><div class="sg-so-card"><input id="tm-name" maxlength="24" value="${tE(t.name)}"><input id="tm-tag" maxlength="4" value="${tE(t.tag)}" style="text-transform:uppercase">
            ${teamPayButtons(['team_name'], "teamSaveName('PAY')", 'ÁTNEVEZÉS')}
            <small class="sg-so-muted">Új név: ${teamPriceText('team_name')} · új rövidítés: ${teamPriceText('team_tag')}.</small></div>
            <button class="sg-so-leave" onclick="if(confirm('Biztosan feloszlatod a csapatot? Minden tag kikerül, és ez nem vonható vissza.'))socket.emit('team_disband')">CSAPAT FELOSZLATÁSA</button>`;
    } else h += `<p class="sg-so-muted">Helyettesként felvehetsz és elküldhetsz tagot, kitűzhetsz a hirdetőtáblára, és módosíthatod a címert. A nevet, a csatlakozás módját és a minimum szintet a vezető állítja.</p>`;
    return h;
}
function teamDraftPick(k, v) {
    teamDraft = teamDraft || { ...socialState.team.emblem }; teamDraft[k] = v;
    teamKeepInputs(['tm-desc', 'tm-board', 'tm-name', 'tm-tag', 'tm-minlv', 'so-team-inv'], renderSocial);
}
function teamSaveLook(pay) { socket.emit('team_settings', { emblem: teamDraft || socialState.team.emblem, desc: (document.getElementById('tm-desc') || {}).value || '', pay }); }
function teamSaveJoin() {
    const m = document.querySelector('input[name="tm-mode"]:checked');
    socket.emit('team_settings', { mode: m ? m.value : undefined, minLevel: Number((document.getElementById('tm-minlv') || {}).value || 1) });
}
function teamSaveName(pay) { socket.emit('team_settings', { name: (document.getElementById('tm-name') || {}).value || '', tag: (document.getElementById('tm-tag') || {}).value || '', pay }); }

// ---------- események ----------
socket.on('team_search_result', (d) => {
    if (!d || d.q.trim() !== teamSearchQ.trim()) return;
    teamSearchList = d.teams || [];
    const el = document.getElementById('tm-list'); if (el) el.innerHTML = teamSearchHtml(socialState);
});
socket.on('team_chat', (d) => {
    if (!d) return;
    if (d.all) { teamChat = d.list || []; teamChatLoaded = true; teamChatMore = !!d.more; teamChatBusy = false; }
    else if (d.msg) {
        teamChat.push(d.msg); if (teamChat.length > 2000) { teamChat = teamChat.slice(-2000); teamChatMore = true; }
        if (socialState && socialState.team) socialState.team.chatLast = d.msg.t;
    }
    const m = document.getElementById('social-modal');
    const open = m && !m.classList.contains('hidden') && socialTab === 'team' && teamSub === 'chat';
    if (open) {
        teamMarkRead();
        const c = document.getElementById('tm-chat'); // csak a lista frissül, a beírt szöveg megmarad
        if (c) { c.innerHTML = teamChatListHtml(); teamChatScroll(); }
    } else if (d.msg && d.msg.from !== (player && player.username)) {
        if (typeof socialBadge === 'function') socialBadge();
        if (m && !m.classList.contains('hidden') && socialTab === 'team') renderSocial();
    }
});
// a social_state után: csapattagok halmaza a térképhez; a kereső frissítése belépés / kilépés után
let teamPrevId;
function teamAfterState(d) {
    const t = d && d.team;
    const id = t ? t.id : null;
    if (teamPrevId !== undefined && teamPrevId !== id) { teamSearchList = null; teamSub = 'home'; }
    teamPrevId = id;
    window.sgTeamSet = new Set(t ? t.members.map(m => m.name).filter(n => n !== (player && player.username)) : []);
    if (!t) { teamChatLoaded = false; teamChat = []; }
    if (t && teamSub === 'chat' && !teamChatLoaded) socket.emit('team_chat_load');
}
