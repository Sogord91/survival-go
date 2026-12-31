// leaderboard-ui.js
// RANGLISTA – kliens oldal (v0.1.20; v0.1.24: teljes lista, havi és összesített nézet). (js/season.js)
let lbBoard = 'xp';
let lbData = null;
let lbPeriod = 'month'; // 'month' = e havi szezon, 'all' = összesített (a játék kezdete óta, v0.1.24)
// v0.1.129: a Fagyos Csend alatt a havi ranglistán a 10 legszebben díszített karácsonyfa is szerepel
const LB_TREES = { key: 'trees', name: 'Karácsonyfák', icon: '🎄', img: 'xmas-tree', desc: 'A 10 legszebben díszített karácsonyfa az országban. Minden felakasztott dísz pontot ad a településednek (Budapesten a kerületednek).' };
const lbTreesOn = () => lbPeriod === 'month' && typeof SurvivalWinter !== 'undefined' && SurvivalWinter.active(Date.now());
const lbBoards = () => (lbPeriod === 'all' ? SurvivalSeason.ALL_BOARDS : SurvivalSeason.BOARDS.concat(lbTreesOn() ? [LB_TREES] : []));
let lbTrees = null;
socket.on('tree_top_lb', (list) => { lbTrees = list || []; if (lbBoard === 'trees') lbRender(false); });
function lbTreesHtml() {
    if (!lbTrees) return '<div class="sg-lb-empty">Betöltés…</div>';
    if (!lbTrees.length) return '<div class="sg-lb-empty">Még egyik fát sem díszítették. Akassz fel egy díszt elsőként!</div>';
    const stage = ['dísztelen', 'félig díszített', 'feldíszítve'];
    return lbTrees.map((t, i) => {
        const r = i + 1, rank = r <= 3 ? `<img src="/images/icons/${['podium-winner', 'podium-second', 'podium-third'][r - 1]}.webp" alt="">` : `<b>${r}</b>`;
        return `<div class="lb-row${r <= 3 ? ` p${r}` : ''}"><span class="lb-rank">${rank}</span>
            <span class="lb-av"><img src="/images/winter/tree_${Math.max(0, Math.min(2, t.stage || 0))}.webp" alt="" style="width:42px;height:42px;object-fit:contain"></span>
            <span class="lb-nm"><b>${escapeAttr(t.name)}</b><small>${stage[t.stage || 0]} · ${t.hung} dísz</small></span>
            <span class="lb-v">${Number(t.points).toLocaleString('hu-HU')} pont</span></div>`;
    }).join('');
}
function lbSetPeriod(p) {
    lbPeriod = p;
    if (!lbBoards().some(b => b.key === lbBoard)) lbBoard = 'xp';
    lbData = null; lbLoad(lbBoard);
}
function lbJumpMe() { const el = document.querySelector('#lb-body .lb-row.me:not(.pinned), #lb-body .lb-pod.me'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }

function openLeaderboard() {
    lbQ = '';
    document.getElementById('lb-modal').classList.remove('hidden');
    lbLoad(lbBoard);
}
function closeLeaderboard() { document.getElementById('lb-modal').classList.add('hidden'); }
function lbLoad(board) {
    lbBoard = board;
    if (board === 'trees') { lbTrees = null; lbRender(true); socket.emit('tree_top', { lb: true }); return; }
    lbRender(true);
    socket.emit('leaderboard', { board, period: lbPeriod });
}
function lbLeft(ms) {
    const d = Math.floor(ms / 86400000), h = Math.floor(ms / 3600000) % 24;
    return d >= 1 ? `még ${d} nap${h ? ` ${h} óra` : ''}` : `még ${Math.max(1, Math.floor(ms / 3600000))} óra`;
}
function lbValue(v, board) {
    const b = lbBoards().find(x => x.key === board);
    const n = board === 'meters' || board === 'fishG' ? String(v).replace('.', ',') : Number(v).toLocaleString('hu-HU');
    return `${n} <small>${b ? b.unit : ''}</small>`;
}
// v0.1.81: avatar a kerettel, rangjelvény, dobogó az első háromnak
function lbAv(r, size) {
    if (r.team && typeof teamEmblemHtml === 'function') return `<span class="lb-emb">${teamEmblemHtml(r.emblem, size)}</span>`;
    return typeof profAvatarHtml === 'function' ? profAvatarHtml({ avatar: r.avatar || 'avatar1.png', frame: r.frame, level: r.level, profile: {} }, size) : '';
}
function lbClick(r, mine) {
    if (r.team) return r.id ? ` onclick="lbTeamOpen('${String(r.id).replace(/[^a-z0-9_-]/gi, '')}')"` : '';
    return !mine && typeof openProfile === 'function' ? ` onclick="openProfile('${String(r.name).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}')"` : '';
}
// NYILVÁNOS CSAPATLAP (v0.1.85): koppintásra alulról felcsúszik
function lbTeamOpen(id) { socket.emit('team_public', { id }); }
function lbTeamClose() { const e = document.getElementById('lb-team'); if (e) e.remove(); }
socket.on('team_public', (d) => {
    lbTeamClose(); if (!d) return;
    if (d.error) { if (typeof showToast === 'function') showToast(d.error); return; }
    const t = d.team, Sh = window.SurvivalShop && SurvivalShop.BY_KEY, E = escapeAttr;
    const mode = { open: 'Nyitott: bárki beléphet', apply: 'Jelentkezős: a vezető dönt', invite: 'Zárt: csak meghívással' }[t.mode] || '';
    const rows = d.members.map(m => { const ti = Sh && m.title && Sh[m.title];
        return `<div class="tmm-card${m.online ? ' online' : ''}" onclick="lbTeamClose();openProfile('${E(m.name).replace(/'/g, "\\'")}')"><div class="tmm-head"><div class="tmm-av">${typeof profAvatarHtml === 'function' ? profAvatarHtml({ avatar: m.avatar, frame: m.frame, level: m.level, profile: {} }, 46) : ''}<i class="tmm-dot"></i></div>
            <div class="tmm-main"><div class="tmm-top"><b>${E(m.name)}</b>${m.role === 'owner' ? '<span class="tmm-role owner"><img src="/images/icons/crown.webp" alt="">VEZETŐ</span>' : m.role === 'officer' ? '<span class="tmm-role off"><img src="/images/icons/round-star.webp" alt="">HELYETTES</span>' : ''}</div>
            ${ti ? `<div class="tmm-title" style="color:${ti.color}">„${E(ti.name)}”</div>` : ''}<div class="tmm-sub">${m.level}. szint${m.online ? ' · <span class="g">online</span>' : ''}</div></div></div></div>`; }).join('');
    const join = t.mine ? '<div class="tb-note">Ez a te csapatod.</div>' : t.applied ? '<div class="tb-note">Már jelentkeztél ide.</div>' : t.full ? '<div class="tb-note">A csapat tele van.</div>'
        : t.mode === 'invite' ? '<div class="tb-note">Ide csak meghívással lehet bekerülni.</div>'
        : `<button class="bg-amber-600 tb-wide" onclick="lbTeamClose();document.getElementById('lb-modal').classList.add('hidden');openSocial('team')">${t.mode === 'open' ? 'BELÉPÉS' : 'JELENTKEZÉS'} A CSAPAT FÜLÖN</button>`;
    const el = document.createElement('div'); el.id = 'lb-team';
    el.innerHTML = `<div class="tbs-sheet-veil" onclick="lbTeamClose()"></div><div class="tbs-sheet"><div class="tbs-sheet-head"><span class="tbs-sheet-art">${typeof teamEmblemHtml === 'function' ? teamEmblemHtml(t.emblem, 56) : ''}</span><div><b>[${E(t.tag)}] ${E(t.name)}</b><small>${t.members} / ${t.max} tag · ${t.km} km közösen</small></div><button class="tbs-x" onclick="lbTeamClose()">✕</button></div>
        <div class="tbs-sheet-body">${t.desc ? `<div class="tbs-now"><small>BEMUTATKOZÁS</small>${E(t.desc)}</div>` : ''}<div class="tbs-nextb"><small>FELVÉTEL</small>${mode}${t.minLevel > 1 ? ` · ${t.minLevel}. szinttől` : ''}</div>
        <div class="tbs-sub">TAGOK</div>${rows}${join}</div></div>`;
    document.body.appendChild(el);
});
function lbRowHtml(r, board, mine) {
    const Sh = window.SurvivalShop && SurvivalShop.BY_KEY;
    const ti = Sh && r.title && Sh[r.title];
    const rw = lbData && lbData.rewarded && board === 'xp' ? SurvivalSeason.rewardFor(r.rank) : null;
    const rank = r.rank <= 3 ? `<img src="/images/icons/${['podium-winner', 'podium-second', 'podium-third'][r.rank - 1]}.webp" alt="">` : `<b>${r.rank}</b>`;
    return `<div class="lb-row${mine ? ' me' : ''}${r.rank <= 3 ? ` p${r.rank}` : ''}${rw ? ' lb-rw' : ''}"${lbClick(r, mine)}>
        <span class="lb-rank">${rank}</span>
        <span class="lb-av">${lbAv(r, 42)}</span>
        <span class="lb-nm"><b>${escapeAttr(r.name)}${r.early ? ' <i title="Korai túlélő">✦</i>' : ''}</b>
            <small>${r.team ? `${r.level} tag` : `${ti ? `<em style="color:${ti.color}">${escapeAttr(ti.name)}</em> · ` : ''}${r.level}. szint`}</small></span>
        <span class="lb-v">${lbValue(r.value, board)}</span></div>`;
}
// v0.1.81: a festett dobogón állnak (a kép: /images/ui/lb-podium.webp; a fokok teteje %-ban)
const LB_POD = { 1: [50, 45, 56], 2: [20, 64, 46], 3: [80, 66, 46] };
function lbPodiumHtml(top, board, d) {
    const Sh = window.SurvivalShop && SurvivalShop.BY_KEY;
    const col = (r, place) => {
        const [x, y, size] = LB_POD[place];
        if (!r) return '';
        const ti = Sh && r.title && Sh[r.title], mine = d.me && !d.me.shadow && d.me.name === r.name;
        return `<div class="lb-pod p${place}${mine ? ' me' : ''}" style="left:${x}%;top:${y}%"${lbClick(r, mine)}>
            ${place === 1 ? '<img class="lb-crown" src="/images/icons/crown.webp" alt="">' : ''}
            <div class="lb-pod-av">${lbAv(r, size)}</div>
            <div class="lb-pod-plate"><i>${place}.</i><div class="lb-pod-nm">${escapeAttr(r.name)}</div>${ti ? `<div class="lb-pod-ti" style="color:${ti.color}">${escapeAttr(ti.name)}</div>` : ''}
            ${r.team ? `<div class="lb-pod-ti" style="color:#c9c2a8">${r.level} tag</div>` : ''}<div class="lb-pod-v">${lbValue(r.value, board)}</div></div></div>`;
    };
    return `<div class="lb-podium">${col(top[1], 2)}${col(top[2], 3)}${col(top[0], 1)}</div>`;
}
let lbQ = '';
function lbListHtml(d) {
    const mine = (r) => d.me && !d.me.shadow && r.name === d.me.name;
    const q = lbQ.trim().toLowerCase();
    if (q) {
        const hits = d.top.filter(r => String(r.name || '').toLowerCase().includes(q));
        return hits.length ? hits.slice(0, 50).map(r => lbRowHtml(r, lbBoard, mine(r))).join('') + (hits.length > 50 ? `<div class="sg-lb-foot">${hits.length} találat, az első 50 látszik</div>` : '')
            : `<div class="sg-lb-empty">Nincs ilyen nevű ${lbBoard === 'teams' ? 'csapat' : 'játékos'} a listán.</div>`;
    }
    let h = lbPodiumHtml(d.top, lbBoard, d);
    h += d.top.slice(3).map(r => lbRowHtml(r, lbBoard, mine(r))).join('');
    if (d.me && !d.me.shadow && d.me.rank > d.top.length) h += `<div class="sg-lb-gap">⋯</div>` + lbRowHtml(d.me, lbBoard, true);
    return h;
}
function lbListRender() { const el = document.getElementById('lb-list'), d = lbData; if (el && d && d.top) el.innerHTML = lbListHtml(d); }
function lbRender(loading) {
    const body = document.getElementById('lb-body');
    if (!body || typeof SurvivalSeason === 'undefined') return;
    const S = SurvivalSeason, d = lbData && lbData.board === lbBoard && (lbData.period || 'month') === lbPeriod ? lbData : null;
    const b = lbBoards().find(x => x.key === lbBoard);
    let html = (lbPeriod === 'month' && typeof passBarHtml === 'function' ? passBarHtml() : '') + `<div class="sg-lb-period"><button class="${lbPeriod === 'month' ? 'on' : ''}" onclick="lbSetPeriod('month')">E HÓNAP</button><button class="${lbPeriod === 'all' ? 'on' : ''}" onclick="lbSetPeriod('all')">ÖSSZESÍTETT</button></div>`;
    html += `<div class="sg-lb-tabs">${lbBoards().map(x => `<button class="${x.key === lbBoard ? 'on' : ''}" onclick="lbLoad('${x.key}')">${x.img ? `<img class="sg-tab-ic" src="/images/icons/${x.img}.webp" alt="">` : x.icon}<span>${x.name}</span></button>`).join('')}</div>`;
    if (lbBoard !== 'trees') html += `<input id="lb-q" class="sg-lb-q" type="search" autocomplete="off" placeholder="${lbBoard === 'teams' ? 'Csapat keresése név szerint…' : 'Játékos keresése név szerint…'}" value="${escapeAttr(lbQ)}" oninput="lbQ=this.value;lbListRender()">`; // v0.1.228
    if (lbBoard === 'trees') { body.innerHTML = html + `<div class="sg-lb-desc">${escapeAttr(LB_TREES.desc)}</div>` + lbTreesHtml(); return; } // v0.1.129
    if (d && lbPeriod === 'all') html += `<div class="sg-lb-season"><div><b>ÖSSZESÍTETT</b> · a játék kezdete óta</div><div>${d.me && !d.me.shadow ? `<button class="sg-lb-me" onclick="lbJumpMe()"><img class="sg-lb-pin" src="/images/icons/position-marker.webp" alt="">${d.me.rank}. vagy</button>` : ''}</div></div>`;
    else if (d) {
        html += `<div class="sg-lb-season"><div><b>${d.monthName.toUpperCase()}</b> · ${d.rewarded ? 'SZEZON' : 'PRÓBASZEZON'}</div><div>${lbLeft(d.msLeft)}${d.me && !d.me.shadow && lbBoard !== 'teams' ? ` <button class="sg-lb-me" onclick="lbJumpMe()"><img class="sg-lb-pin" src="/images/icons/position-marker.webp" alt="">${d.me.rank}.</button>` : ''}</div></div>`;
        if (lbBoard === 'xp') {
            html += d.rewarded
                ? `<div class="sg-lb-reward"><div class="sg-lb-rh"><img class="sg-rust-emb" src="/images/premium/rust_emblem.webp" alt=""> ROZSDÁS SZETT · a hónap végén</div>${S.REWARDS.map(r => `<div><b>${r.from}–${r.to}.</b> ${escapeAttr(r.label)}</div>`).join('')}<small>Legalább ${S.MIN_XP_FOR_REWARD} szezonpont kell.</small></div>`
                : `<div class="sg-lb-reward"><div class="sg-lb-rh"><img class="sg-rust-emb" src="/images/premium/rust_emblem.webp" alt=""> ROZSDÁS SZETT · 2027 januárjától</div>December próbaszezon: ismerd meg a ranglistát! Januártól a hónap legjobbjai kapják a Rozsdás szettet (keret, cím, fegyverfesték).</div>`;
        }
    }
    html += `<div class="sg-lb-desc">${escapeAttr(b ? b.desc : '')}</div>`;
    if (!d) html += `<div class="sg-lb-empty">${loading ? 'Betöltés…' : ''}</div>`;
    else if (!d.top.length) html += `<div class="sg-lb-empty">Ebben a hónapban még senki nincs a listán. Légy te az első!</div>`;
    else {
        // a saját helyezés mindig látszik: a lista fölé ragad, görgetés közben is (v0.1.24)
        // stábtag: nem versenyez, de látja, hányadik lenne (a listában nem szerepel)
        if (d.me && d.me.shadow) html += `<div class="sg-lb-mine"><div class="sg-lb-mh"><img class="sg-lb-pin" src="/images/icons/position-marker.webp" alt="">A TE HELYED · ${d.me.rank}. lennél (stáb, nem versenyzel)</div>${lbRowHtml(d.me, lbBoard, true).replace('lb-row', 'lb-row pinned')}</div>`;
        else if (d.me) html += `<div class="sg-lb-mine" onclick="lbJumpMe()"><div class="sg-lb-mh"><img class="sg-lb-pin" src="/images/icons/position-marker.webp" alt="">${lbBoard === 'teams' ? 'A CSAPATOD' : 'A TE HELYED'} · ${d.me.rank}. / ${d.total}</div>${lbRowHtml(d.me, lbBoard, true).replace('lb-row', 'lb-row pinned')}</div>`;
        // v0.1.228: kereső név szerint (Azurit ötlete)
        html += `<div id="lb-list">${lbListHtml(d)}</div>`;
    }
    if (d && lbBoard === 'teams') {
        if (!d.me) html += `<div class="sg-lb-empty">${d.hasTeam ? 'A csapatod még nincs a listán: gyűjtsetek szezonpontot!' : 'Még nincs csapatod. <button class="sg-lb-join" onclick="closeLeaderboard();openSocial(\'team\')">CSAPATOT KERESEK</button>'}</div>`;
        html += `<div class="sg-lb-foot">${d.total} csapat a listán · a stáb pontja nem számít</div>`;
    } else {
        if (d && !d.me && !d.staff && lbPeriod === 'month') html += `<div class="sg-lb-empty">Még nem vagy a listán: indulj el, és gyűjts pontot!</div>`;
        if (d && d.staff) html += `<div class="sg-lb-empty">Stábtagként nem versenyzel: fent látod, hányadik lennél, de a listán nem szerepelsz.</div>`;
        if (d) html += `<div class="sg-lb-foot">${d.total} túlélő a listán · a stáb nem szerepel${lbPeriod === 'all' ? ' · a halál nem nullázza (a szint kivételével)' : ''}</div>`;
    }
    body.innerHTML = html;
}
socket.on('leaderboard', (d) => { if (d && (d.period || 'month') !== lbPeriod) return; lbData = d; if (d && d.board === lbBoard) lbRender(false); });
