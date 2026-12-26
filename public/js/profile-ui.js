// profile-ui.js – JÁTÉKOSPROFIL és KÖRMENÜ (v0.1.25). Szerver: profile.js, szabályok: js/profile-rules.js.
// • openProfile(név): profilkártya (szalag, avatar kerettel, rang, cím, csapat, bemutatkozás, statisztika, gombok)
// • a saját profil szerkesztése: szín, minta, jelvény, bemutatkozás, kiemelt statisztikák, elrejtés
// • a térképen egy játékosra HOSSZAN nyomva körmenü: üzenet, profil, barát, csapat, (hamarosan) kereskedés, támadás
let profData = null, profEdit = null, profLoading = null;
const pE = (s) => (typeof escapeAttr === 'function' ? escapeAttr(String(s == null ? '' : s)) : String(s == null ? '' : s));
const pJ = (s) => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
const PR = () => window.SurvivalProfile;

function openProfile(name) {
    if (!name) return;
    radialClose();
    const pop = document.getElementById('social-pop'); if (pop) pop.classList.add('hidden');
    profLoading = name; profEdit = null;
    if (!profData || profData.name !== name) profData = null;
    document.getElementById('profile-modal').classList.remove('hidden');
    profRender();
    socket.emit('profile_get', { name });
}
function openMyProfile() { if (player && player.username) openProfile(player.username); }
function closeProfile() { document.getElementById('profile-modal').classList.add('hidden'); profEdit = null; }

function profAgo(t) {
    if (!t) return 'régen';
    const m = Math.floor((Date.now() - t) / 60000);
    if (m < 3) return 'most'; if (m < 60) return `${m} perce`;
    const h = Math.floor(m / 60); if (h < 24) return `${h} órája`;
    return `${Math.floor(h / 24)} napja`;
}
function profNum(v, unit) {
    const s = unit === 'km' || unit === 'kg' ? String(v || 0).replace('.', ',') : Number(v || 0).toLocaleString('hu-HU');
    return s;
}
function profAvatarHtml(d, size) {
    const Sh = window.SurvivalShop && SurvivalShop.BY_KEY, fr = Sh && d.frame && Sh[d.frame];
    const ring = fr ? fr.color : 'rgba(232,195,90,.85)';
    return `<div class="sg-pf-av${fr ? ` cos-${fr.key}${fr.img ? ' cos-img' : ''}` : ''}" style="width:${size}px;height:${size}px;--ring:${ring}"><img src="/images/avatars/${pE(d.avatar)}" alt="" onerror="this.src='/images/avatars/avatar1.png'">
        ${typeof rankPatchSvg === 'function' ? `<span class="sg-pf-rank">${rankPatchSvg(rankIndexForLevel(d.level))}</span>` : ''}
        ${(profEdit ? profEdit.badge : d.profile.badge) ? `<span class="sg-pf-badge">${profEdit ? profEdit.badge : d.profile.badge}</span>` : ''}</div>`;
}

function profRender() {
    const body = document.getElementById('profile-body'); if (!body) return;
    const d = profData;
    if (!d) { body.innerHTML = `<div class="sg-pf-load">👤 ${pE(profLoading || '')}<br><small>Profil betöltése…</small></div>`; return; }
    const S = PR(), look = profEdit || d.profile;
    const Sh = window.SurvivalShop && SurvivalShop.BY_KEY, ti = Sh && d.title && Sh[d.title];
    const r = window.SurvivalRoles && d.staff && SurvivalRoles.info(d.role);
    const rank = typeof rankForLevel === 'function' ? rankForLevel(d.level) : '';
    const cov = S.coverUrl ? S.coverUrl(look.pattern) : '';
    let h = `<div class="sg-pf-banner pt-${look.pattern}${cov ? ' cover' : ''}" style="--pc:${look.color}${cov ? `;background-image:url(${cov})` : ''}">
        <div class="sg-pf-status ${d.online ? 'on' : ''}">${d.online ? '● ONLINE' : `○ ${profAgo(d.lastSeen)}`}</div>
        ${profAvatarHtml(d, 92)}</div>
      <div class="sg-pf-id"><h2>${pE(d.name)}${d.early ? ' <i title="Korai túlélő">🎖️</i>' : ''}</h2>
        ${ti ? `<div class="sg-pf-title" style="color:${ti.color}">„${pE(ti.name)}”</div>` : ''}
        <div class="sg-pf-sub">${pE(rank)} · ${d.level}. szint${d.dead ? ' · 💀 elesett' : ''}${r ? ` · <b style="color:${r.color || '#e8c35a'}">🛡️ ${pE(r.name)}</b>` : ''}</div>
        <div class="sg-pf-chips">${d.team ? `<span class="sg-pf-chip">${typeof teamEmblemHtml === 'function' ? teamEmblemHtml(d.team.emblem, 20) : '🏕️'} [${pE(d.team.tag)}] ${pE(d.team.name)}</span>` : ''}
          ${d.bug ? `<span class="sg-pf-chip sg-pf-bug" title="Hibavadász: ${d.bug} hasznos hibajelentés, amiből javítás lett">HIBAVADÁSZ · ${d.bug}</span>` : ''}<span class="sg-pf-chip">👥 ${d.friends} barát</span>${d.joined ? `<span class="sg-pf-chip">📅 ${new Date(d.joined).toLocaleDateString('hu-HU', { year: 'numeric', month: 'short' })} óta</span>` : ''}</div></div>`;
    if (profEdit) h += profEditHtml(d);
    else {
        if (d.me) h += profCharSheetHtml(); // v0.1.252
        if (d.profile.bio) h += `<div class="sg-pf-bio">${pE(d.profile.bio).replace(/\n/g, '<br>')}</div>`;
        else if (d.me) h += `<div class="sg-pf-bio empty">Még nincs bemutatkozásod. Írj magadról pár sort a ✏️ szerkesztésnél!</div>`;
        if (d.stats) {
            // v0.1.136: rendezett statisztika – 3 kiemelt csempe, alatta egyforma kis csempék két oszlopban
            h += `<div class="sg-pf-show2">${look.show.map(k => { const s = S.SHOW.find(x => x.key === k); return s ? `<div><i>${s.icon}</i><b>${profNum(d.stats[k], s.unit)}<small>${s.unit}</small></b><span>${s.name}</span></div>` : ''; }).join('')}</div>`;
            const rest = S.SHOW.filter(s => !look.show.includes(s.key)).map(s => [s.icon, s.name, profNum(d.stats[s.key], s.unit), s.unit])
                .concat([['💀', 'Halálok', d.stats.deaths, ''], ['☠️', 'Legyőzött ellenség', Number(d.stats.kills).toLocaleString('hu-HU'), '']]);
            h += `<div class="sg-pf-sec">STATISZTIKÁK</div><div class="sg-pf-stats2">${rest.map(([ic, n, v, u]) => `<div><i>${ic}</i><span><b>${v}${u ? ` <small>${u}</small>` : ''}</b><em>${n}</em></span></div>`).join('')}</div>`;
        } else h += `<div class="sg-pf-bio empty">🔒 ${pE(d.name)} elrejtette a statisztikáit.</div>`;
        h += profGearHtml(d);
        h += d.me ? `<div class="sg-pf-actions one"><button class="ok" onclick="profStartEdit()">✏️ PROFIL SZERKESZTÉSE</button></div>` : profActionsHtml(d);
    }
    body.innerHTML = h;
}
// VÉRDÍJ (v0.1.58): pénz egy bandita fejére
function bountyPlace(name, cur) {
    const v = prompt(`Mennyi vérdíjat tűzöl ki ${name} fejére? (Ft, 1 000 – 1 000 000)${cur ? `\nMost ennyi van rajta: ${ftx(cur)}` : ''}`, '10000');
    if (v === null) return;
    const units = SurvivalMoney.toUnits(Number(String(v).replace(/\s/g, '')) || 0);
    if (units < 10) { if (typeof showToast === 'function') showToast('Legalább 1 000 Ft legyen.'); return; }
    socket.emit('bounty_place', { name, amount: units });
}
// FELSZERELÉS AZ ALAKON (v0.1.77): ugyanaz a nézet, mint a Készletben; koppintásra a tárgy leírása
const PROF_GEAR_POS = { helmet: [50.3, 12.3], torso: [50.3, 28.6], armor: [50.3, 43], legs: [50.3, 64], shoes: [50.3, 92.6],
    weapon: [30.5, 27], backpack: [69.5, 27], gloves: [32.2, 54.3], melee: [68.5, 54.3], secondary: [40, 78.5] };
const PROF_GEAR_EMPTY = { helmet: '🪖', torso: '👕', armor: '🦺', legs: '👖', shoes: '👞', weapon: '🔫', secondary: '🔫', melee: '🔪', backpack: '🎒', gloves: '🧤' };
function profGearHtml(d) {
    if (d.gear === undefined) return '';
    if (d.gear === null) return `<div class="sg-pf-sec">FELSZERELÉS</div><div class="sg-pf-bio empty">🔒 ${pE(d.name)} elrejtette a felszerelését.</div>`;
    const T = 14, R = 900 / 1003;
    const tiles = Object.entries(PROF_GEAR_POS).map(([slot, [x, y]]) => {
        const key = d.gear[slot], it = key && typeof itemDatabase !== 'undefined' ? itemDatabase[key] : null;
        const st = `position:absolute;left:${(x - T / 2).toFixed(2)}%;top:${(y - T * R / 2).toFixed(2)}%;width:${T}%`;
        return it ? `<button class="eq-tile" data-ik="${key}" style="${st}" title="${pE(it.name)}">${typeof tileIconHtml === 'function' ? tileIconHtml(it) : ''}</button>`
            : `<span class="eq-tile empty" style="${st}"><span class="tile-emoji">${PROF_GEAR_EMPTY[slot]}</span></span>`;
    }).join('');
    const n = Object.keys(d.gear).length;
    return `<div class="sg-pf-sec">FELSZERELÉS <small style="float:right;letter-spacing:0;font:600 10px var(--sg-font);color:#8f8a7a">${n ? 'koppints egy tárgyra a leírásához' : 'nincs rajta semmi'}</small></div>
        <div class="eq-doll sg-pf-gear"><div class="eq-doll-fig" aria-hidden="true"></div>${tiles}</div>`;
}
function profActionsHtml(d) {
    const n = pJ(d.name);
    const friendBtn = d.friend === 'ok' ? `<button disabled>✓ BARÁTOD</button>` : d.friend === 'out' ? `<button disabled>⏳ JELÖLVE</button>`
        : d.friend === 'in' ? `<button class="ok" onclick="socket.emit('friend_accept',{name:'${n}'});profReload()">✓ ELFOGADOM</button>` : `<button onclick="socket.emit('friend_request',{name:'${n}'});profReload()">➕ BARÁTNAK</button>`;
    return `<div class="sg-pf-actions">
        <button class="ok" onclick="closeProfile();openDm('${n}')">✉️ ÜZENET</button>${friendBtn}
        ${d.viewerTeam && !d.sameTeam && !d.team ? `<button onclick="socket.emit('team_invite',{name:'${n}'})">🏕️ CSAPATBA HÍVOM</button>` : d.sameTeam ? `<button disabled>🏕️ CSAPATTÁRS</button>` : ''}
        <button onclick="closeProfile();tradeRequest('${n}')">🤝 CSERE <small>50 m-en belül, barátnak futárral bárhonnan</small></button>
        ${d.bandit || d.bounty ? `<button class="danger" onclick="bountyPlace('${n}',${d.bounty || 0})">🎯 VÉRDÍJ <small>${d.bounty ? `most: ${ftx(d.bounty)}` : 'tűzz ki rá'}</small></button>` : ''}
        ${d.level >= 5 && !d.sameTeam && !d.staff ? `<button class="danger" onclick="closeProfile();pvpAttack('${n}',${d.level})">⚔️ TÁMADÁS <small>csak a közelben</small></button>` : `<button disabled>⚔️ TÁMADÁS <small>${d.level < 5 ? 'újoncot nem lehet' : 'nem lehet'}</small></button>`}
        <button class="more" onclick="profMore()">⋯</button></div>`;
}
function profReload() { setTimeout(() => { if (profData) socket.emit('profile_get', { name: profData.name }); }, 500); }
function profMore() {
    const d = profData; if (!d) return;
    const pop = document.getElementById('social-pop'); clearTimeout(window.__socialPopT);
    pop.innerHTML = `<b>${pE(d.name)}</b>
        <button class="bad" onclick="socket.emit('dm_block',{name:'${pJ(d.name)}',on:${d.blocked ? 'false' : 'true'}});document.getElementById('social-pop').classList.add('hidden');profReload()">${d.blocked ? '✓ TILTÁS FELOLDÁSA' : '🚫 LETILTOM (nem írhat nekem)'}</button>
        ${d.profile.bio ? `<button onclick="profReport()">🛡️ SÉRTŐ BEMUTATKOZÁS JELENTÉSE</button>` : ''}
        ${d.friend === 'ok' ? `<button onclick="if(confirm('Törlöd a barátaid közül?')){socket.emit('friend_remove',{name:'${pJ(d.name)}'});profReload()}document.getElementById('social-pop').classList.add('hidden')">✕ BARÁTSÁG TÖRLÉSE</button>` : ''}
        <button class="x" onclick="document.getElementById('social-pop').classList.add('hidden')">MÉGSE</button>`;
    pop.classList.remove('hidden');
}
function profReport() {
    document.getElementById('social-pop').classList.add('hidden');
    const why = prompt('Mi a gond a bemutatkozással?', ''); if (why === null) return;
    socket.emit('profile_report', { name: profData.name, reason: why });
}

// ---------- szerkesztés (saját profil) ----------
function profStartEdit() { profEdit = JSON.parse(JSON.stringify(profData.profile)); if (typeof socket !== 'undefined') socket.emit('premium_state'); profRender(); }
// keret és cím felvétele a profilból (v0.1.78): azonnal felkerül, a Gyűjteményem ablakkal közös
function profEquip(kind, key) {
    const bio = document.getElementById('pf-bio'); if (bio && profEdit) profEdit.bio = bio.value;
    socket.emit('premium_equip', { kind, key });
    if (profData) profData[kind] = key;
    const b = document.getElementById('profile-body'), y = b ? b.scrollTop : 0; profRender(); if (b) b.scrollTop = y;
}
function profCosmeticsHtml(card) {
    const Sh = window.SurvivalShop; if (!Sh || typeof premium === 'undefined') return '';
    const owned = (premium.owned || []).map(k => Sh.BY_KEY[k]).filter(Boolean);
    const frames = owned.filter(c => c.kind === 'frame'), titles = owned.filter(c => c.kind === 'title');
    const curF = premium.frame || '', curT = premium.title || '';
    const none = (kind, on) => `<button class="sg-pf-cos none${on ? ' on' : ''}" onclick="profEquip('${kind}','')"><i class="sg-pf-cos-ring" style="--cc:#555"></i><span>Nincs</span></button>`;
    const fHtml = frames.length
        ? `<div class="sg-pf-cosgrid">${none('frame', !curF)}${frames.map(c => `<button class="sg-pf-cos r-${c.rarity}${curF === c.key ? ' on' : ''}" onclick="profEquip('frame','${c.key}')"><i class="sg-pf-cos-ring cos-${c.key}${c.img ? ' cos-img' : ''}${c.glow ? ' glow' : ''}" style="--cc:${c.color}"></i><span>${pE(c.name)}</span></button>`).join('')}</div>`
        : '<div class="sg-pfe-empty"><b>Még nincs kereted</b><small>adventi naptár, szerencsekerék, ládák, szezonjutalom</small></div>';
    const tHtml = titles.length
        ? `<div class="sg-pf-titles"><button class="${!curT ? 'on' : ''}" onclick="profEquip('title','')">Nincs</button>${titles.map(c => `<button class="${curT === c.key ? 'on' : ''}" style="--cc:${c.color}" onclick="profEquip('title','${c.key}')">„${pE(c.name)}”</button>`).join('')}</div>`
        : '<div class="sg-pfe-empty"><b>Még nincs címed</b><small>események, gyűjtemények, meghívások</small></div>';
    if (card) return card('Keret és cím', `<div class="sg-pfe-sub">KERET AZ AVATARON</div>${fHtml}<div class="sg-pfe-sub">CÍM A NEVED ALATT</div>${tHtml}`, 'koppintásra azonnal felkerül');
    return `<label>KERET AZ AVATARON <small>(koppintásra azonnal felkerül)</small></label>${fHtml}
        <label>CÍM A NEVED ALATT</label>${tHtml}`;
}
// Avatarcsere (v0.1.91): a profilban csak egy kis sor, a választó külön ablakban nyílik
function profAvatarHtml2() {
    const A = window.SurvivalAvatars; if (!A || !player) return '';
    const cur = player.avatar || 'avatar1.png', paid = (player.avatarChanges || 0) >= 1;
    return `<div class="sg-pf-avarow"><img src="/images/avatars/${cur}" alt="">
        <span>${paid ? `Csere: ${ftx(A.CHANGE_PRICE)}` : 'Az első csere ingyenes'}</span>
        <button class="sg-claim" onclick="openAvatarPicker()">Csere</button></div>`;
}
function openAvatarPicker() {
    const A = window.SurvivalAvatars; if (!A || !player) return;
    let ov = document.getElementById('sg-ava-pick');
    if (!ov) { ov = document.createElement('div'); ov.id = 'sg-ava-pick'; ov.className = 'sg-ava-pick'; ov.onclick = (e) => { if (e.target === ov) closeAvatarPicker(); }; document.body.appendChild(ov); }
    const cur = player.avatar || 'avatar1.png', paid = (player.avatarChanges || 0) >= 1;
    const tile = (a) => `<button class="sg-pf-ava${a.file === cur ? ' on' : ''}" onclick="profAvatarPick('${a.file}')"><img src="/images/avatars/${a.file}" alt="" loading="lazy"></button>`;
    const grp = (g, t) => { const l = A.LIST.filter(a => a.g === g); return l.length ? `${t ? `<div class="sg-pf-avag">${t}</div>` : ''}<div class="sg-pf-avas">${l.map(tile).join('')}</div>` : ''; };
    ov.innerHTML = `<div class="sg-ava-box"><div class="sg-rsc-head" style="color:var(--sg-gold)"><span>AVATAR CSERE</span><button class="sg-claim" style="margin:0" onclick="closeAvatarPicker()">Bezár</button></div>
        <div class="sg-rsc-note">${paid ? `Egy csere ${ftx(A.CHANGE_PRICE)}.` : 'Az első csere ingyenes.'}</div>
        <div class="sg-ava-scroll">${grp('', '')}${grp('m', 'Férfi')}${grp('f', 'Nő')}</div></div>`;
    ov.classList.remove('hidden');
}
function closeAvatarPicker() { const ov = document.getElementById('sg-ava-pick'); if (ov) ov.classList.add('hidden'); }
function profAvatarPick(file) {
    if (!player || file === player.avatar) return;
    const A = window.SurvivalAvatars, paid = (player.avatarChanges || 0) >= 1;
    if (paid && !confirm(`Avatarcsere: ${ftx(A.CHANGE_PRICE)}. Biztosan cseréled?`)) return;
    socket.emit('avatar_change', { avatar: file });
}
socket.on('avatar_result', (d) => {
    if (d && d.message) logMessage(d.message);
    if (d && !d.success) { if (typeof showToast === 'function') showToast(d.message); return; }
    if (d && d.avatar) {
        player.avatar = d.avatar;
        if (profData && profData.me) profData.avatar = d.avatar;
        try { updateUI(); } catch (e) { }
        if (typeof refreshMyMarker === 'function') refreshMyMarker();
        closeAvatarPicker();
        const b = document.getElementById('profile-body'), y = b ? b.scrollTop : 0; if (profData) profRender(); if (b) b.scrollTop = y;
    }
});
function profPick(k, v) {
    const bio = document.getElementById('pf-bio'); if (bio) profEdit.bio = bio.value;
    if (k === 'show') {
        const i = profEdit.show.indexOf(v);
        if (i >= 0) { if (profEdit.show.length > 1) profEdit.show.splice(i, 1); } else { profEdit.show.push(v); if (profEdit.show.length > 3) profEdit.show.shift(); }
    } else profEdit[k] = v;
    const b = document.getElementById('profile-body'), y = b.scrollTop; profRender(); b.scrollTop = y;
}
// v0.1.135: ráncfelvarrt szerkesztő – kártyákba szedve, alul rögzített Mégse / Mentés
function profEditHtml() {
    const S = PR(), e = profEdit;
    const card = (title, body, note) => `<div class="sg-pfe-card"><div class="sg-pfe-h"><span>${title}</span>${note ? `<small>${note}</small>` : ''}</div>${body}</div>`;
    const sw = (key, on, t, d) => `<label class="sg-pfe-sw"><span><b>${t}</b><small>${d}</small></span><input type="checkbox" ${on ? 'checked' : ''} onchange="profEdit.${key}=this.checked"><i></i></label>`;
    return `<div class="sg-pf-edit sg-pfe">
        ${card('Avatar és jelvény', `${profAvatarHtml2()}<div class="sg-pf-avarow sg-pfe-badge"><span class="sg-pfe-bcur">${e.badge || '–'}</span><span>${e.badge ? 'Jelvény az avataron' : 'Nincs jelvény az avataron'}</span><button class="sg-claim" onclick="window.__pfeBadges=!window.__pfeBadges;profRender()">${window.__pfeBadges ? 'Bezár' : 'Választ'}</button></div>
            ${window.__pfeBadges ? `<div class="sg-tm-pick sg-pfe-bgrid"><div>${S.BADGES.map(b => `<button class="${e.badge === b ? 'on' : ''}" onclick="window.__pfeBadges=false;profPick('badge','${b}')">${b || '✕'}</button>`).join('')}</div></div>` : ''}`)}
        ${profCosmeticsHtml(card)}
        ${card('Borítókép', `<div class="sg-pf-covers">${S.PATTERNS.filter(p => p.img).map(p => `<button class="${e.pattern === p.key ? 'on' : ''}" style="background-image:url(${S.coverUrl(p.key)})" onclick="profPick('pattern','${p.key}')"><span>${p.name}</span></button>`).join('')}</div>`)}
        ${card('Bemutatkozás', `<textarea id="pf-bio" maxlength="${S.BIO_MAX}" rows="3" placeholder="Pl. Esti sétáló Érdről. Keress a csapatkeresőben: [MAFŐ]!">${pE(e.bio)}</textarea><div class="sg-tip sg-pfe-hint">Ne adj meg lakcímet, telefonszámot. A sértő szöveget a többiek jelenthetik.</div>`, `legfeljebb ${S.BIO_MAX} karakter`)}
        ${card('Kiemelt statisztikák', `<div class="sg-pf-pick3">${S.SHOW.map(s => `<button class="${e.show.includes(s.key) ? 'on' : ''}" onclick="profPick('show','${s.key}')">${s.icon} ${s.name}</button>`).join('')}</div>`, 'legfeljebb 3')}
        ${card('Láthatóság', sw('hideStats', e.hideStats, 'Statisztikáim elrejtése', 'Mások csak a nevedet, szintedet, csapatodat és a bemutatkozásodat látják.') + sw('hideGear', e.hideGear, 'Felszerelésem elrejtése', 'Mások nem látják, mi van rajtad.'))}
        <div class="sg-pfe-bar"><button onclick="profEdit=null;profRender()">MÉGSE</button><button class="ok" onclick="profSave()">MENTÉS</button></div></div>`;
}
function profSave() {
    const bio = document.getElementById('pf-bio'); if (bio) profEdit.bio = bio.value;
    socket.emit('profile_set', profEdit);
}

// ---------- KÖRMENÜ: koppintásra egy játékoson a térképen (v0.1.26.10) ----------
let radialFor = null;
function radialOpen(pData, x, y) {
    if (!pData || !pData.username || (player && pData.username === player.username)) return;
    radialFor = pData;
    const st = (typeof socialState !== 'undefined' && socialState) || {};
    const friend = window.sgFriendSet && sgFriendSet.has(pData.username), mate = window.sgTeamSet && sgTeamSet.has(pData.username);
    const n = pJ(pData.username);
    const items = [
        { ic: '✉️', t: 'Üzenet', js: `openDm('${n}')` },
        { ic: '👤', t: 'Profil', js: `openProfile('${n}')` },
        friend ? { ic: '✓', t: 'Barátod', off: true } : { ic: '➕', t: 'Barátnak', js: `socket.emit('friend_request',{name:'${n}'})` },
        st.team && !mate ? { ic: '🏕️', t: 'Csapatba', js: `socket.emit('team_invite',{name:'${n}'})` } : { ic: '🏕️', t: mate ? 'Csapattárs' : 'Csapat', off: true },
        (window.partyState && window.partyState.members.some(x => x.name === pData.username)) ? { ic: '◉', t: 'Partytárs', js: `openParty()` } : { ic: '◉', t: 'Party', js: `partyInvite('${n}')` }, // v0.1.177
        { ic: '🤝', t: 'Csere', js: `tradeRequest('${n}')` }, // v0.1.53: csere 50 m-en belül; v0.1.167: barátnak, csapattársnak futárral bárhonnan
        (player && (player.level || 1) >= 5 && (pData.level || 1) >= 5 && !mate && !pData.staff) ? { ic: '⚔️', t: 'Támadás', js: `pvpAttack('${n}',${Number(pData.level) || 1})`, danger: true } : { ic: '⚔️', t: (pData.level || 1) < 5 ? 'Újonc' : 'Támadás', off: true }
    ];
    const R = Math.min(96, Math.max(80, window.innerWidth * 0.22));
    const cx = Math.min(Math.max(x, R + 40), window.innerWidth - R - 40), cy = Math.min(Math.max(y, R + 60), window.innerHeight - R - 60);
    const el = document.getElementById('sg-radial');
    el.innerHTML = `<div class="sg-rd-center" style="left:${cx}px;top:${cy}px"><img src="/images/avatars/${pE(pData.avatar || 'avatar1.png')}" onerror="this.src='/images/avatars/avatar1.png'"><b>${pE(pData.username)}</b><small>${pData.level || 1}. szint${pData.bandit ? ' · BANDITA' : ''}</small></div>` +
        items.map((it, i) => {
            const a = -Math.PI / 2 + i * (2 * Math.PI / items.length);
            return `<button class="sg-rd-btn${it.off ? ' off' : ''}${it.danger ? ' danger' : ''}" style="left:${cx + Math.cos(a) * R}px;top:${cy + Math.sin(a) * R}px;animation-delay:${i * 25}ms" ${it.off ? 'disabled' : `onclick="radialClose();${it.js}"`}><i>${it.ic}</i><span>${it.t}</span>${it.soon ? '<em>hamarosan</em>' : ''}</button>`;
        }).join('');
    el.classList.remove('hidden');
    if (navigator.vibrate) try { navigator.vibrate(18); } catch (e) { /* */ }
}
// Általános körmenü (v0.1.44.1): center = { img, title, sub }, items = [{ ic, t, js, off, danger }]
function radialMenu(center, items, x, y) {
    const R = Math.min(96, Math.max(80, window.innerWidth * 0.22));
    const cx = Math.min(Math.max(x, R + 40), window.innerWidth - R - 40), cy = Math.min(Math.max(y, R + 60), window.innerHeight - R - 60);
    const el = document.getElementById('sg-radial');
    el.innerHTML = `<div class="sg-rd-center" style="left:${cx}px;top:${cy}px"><img src="${pE(center.img)}" onerror="this.style.visibility='hidden'"><b>${pE(center.title)}</b>${center.sub ? `<small>${pE(center.sub)}</small>` : ''}</div>` +
        items.map((it, i) => {
            const a = -Math.PI / 2 + i * (2 * Math.PI / items.length);
            return `<button class="sg-rd-btn${it.off ? ' off' : ''}${it.danger ? ' danger' : ''}" style="left:${cx + Math.cos(a) * R}px;top:${cy + Math.sin(a) * R}px;animation-delay:${i * 25}ms" ${it.off ? 'disabled' : `onclick="radialClose();${it.js}"`}><i>${it.ic}</i><span>${it.t}</span></button>`;
        }).join('');
    el.classList.remove('hidden');
    if (navigator.vibrate) try { navigator.vibrate(18); } catch (e) { /* */ }
}
function radialClose() { const el = document.getElementById('sg-radial'); if (el) { el.classList.add('hidden'); el.innerHTML = ''; } radialFor = null; }
// hosszú nyomás figyelése egy térképjelölőn (a map.js hívja minden más játékos jelölőjére)
function attachLongPress(marker, getData) {
    const bind = () => {
        const el = marker.getElement && marker.getElement(); if (!el || el.__sgLp) return; el.__sgLp = true;
        let timer = null, sx = 0, sy = 0, fired = false;
        const start = (e) => {
            const p = e.touches ? e.touches[0] : e; sx = p.clientX; sy = p.clientY; fired = false;
            clearTimeout(timer);
            timer = setTimeout(() => { fired = true; radialOpen(getData(), sx, sy); }, 450);
        };
        const move = (e) => { const p = e.touches ? e.touches[0] : e; if (Math.hypot(p.clientX - sx, p.clientY - sy) > 12) clearTimeout(timer); };
        const end = (e) => { clearTimeout(timer); if (fired) { e.preventDefault(); e.stopPropagation(); } };
        el.addEventListener('touchstart', start, { passive: true });
        el.addEventListener('touchmove', move, { passive: true });
        el.addEventListener('touchend', end);
        el.addEventListener('mousedown', start);
        el.addEventListener('mousemove', move);
        el.addEventListener('mouseup', end);
        el.addEventListener('contextmenu', (e) => { e.preventDefault(); clearTimeout(timer); fired = true; radialOpen(getData(), e.clientX, e.clientY); });
        el.addEventListener('click', (e) => { if (fired) { e.stopPropagation(); e.preventDefault(); fired = false; } }, true);
    };
    if (marker.getElement && marker.getElement()) bind(); else marker.on('add', bind);
}

// ---------- események ----------
socket.on('profile_data', (d) => {
    if (!d) return;
    if (!d.success) { if (typeof showToast === 'function') showToast('⚠️ ' + d.message); if (!profData) closeProfile(); return; }
    if (profLoading && d.name.toLowerCase() !== profLoading.toLowerCase() && (!profData || profData.name !== d.name)) return;
    profData = d; profLoading = d.name;
    if (!profEdit) profRender();
});
socket.on('premium_state', (d) => { // a keret/cím változása a profilban is látsszon (v0.1.78)
    if (!d || !profData || !profData.me) return;
    profData.frame = d.frame || ''; profData.title = d.title || '';
    if (profEdit && !document.getElementById('profile-modal').classList.contains('hidden')) {
        const bio = document.getElementById('pf-bio'); if (bio) profEdit.bio = bio.value;
        const b = document.getElementById('profile-body'), y = b.scrollTop; profRender(); b.scrollTop = y;
    }
});
socket.on('profile_saved', (d) => {
    if (!d) return;
    if (typeof showToast === 'function') showToast((d.success ? '' : '⚠️ ') + d.message);
    if (d.success && d.profile && profData && profData.me) { profData.profile = d.profile; profEdit = null; profRender(); }
});

// ===== KARAKTERLAP (v0.1.252): minden bónusz összesítve – képességek, könyvek, felszerelés, étel/szer, trófeafal, relikvia =====
const CS_ROWS = [
    // [kulcs, felirat, formátum, csoport]   formátum: pct = +x%, neg = −x%, m = +x m, n = +x, flag = van
    ['flee', 'Menekülés esélye', 'pct', 'harc'], ['firstStrike', 'Rajtaütés (első ütés ×1,5)', 'flag', 'harc'], ['combatXp', 'Harci XP', 'pct', 'harc'], ['combatMoney', 'Harci pénz', 'pct', 'harc'],
    ['winHeal', 'Gyógyulás győzelem után', 'pct', 'harc'], ['lastStand', 'Utolsó lehelet', 'flag', 'harc'], ['animalDmg', 'Sebzés állatok ellen', 'pct', 'harc'],
    ['fatigueSave', 'Lassabb fáradás', 'pct', 'tul'], ['needSave', 'Étel- és víztakarékosság', 'pct', 'tul'], ['healPct', 'Erősebb gyógyszer', 'pct', 'tul'], ['foodPct', 'Táplálóbb étel', 'pct', 'tul'],
    ['restPct', 'Gyorsabb pihenés', 'pct', 'tul'], ['regen', 'Sebgyógyulás', 'n', 'tul'], ['survivor', 'Túlélőművész', 'flag', 'tul'], ['addictSave', 'Lassabb függőség', 'pct', 'tul'],
    ['extraLoot', 'Extra zsákmány esély', 'pct', 'fel'], ['emptySave', 'Kevesebb üres épület', 'pct', 'fel'], ['searchFast', 'Gyorsabb kutatás', 'pct', 'fel'], ['lootRange', 'Kutatási hatótáv', 'm', 'fel'],
    ['walkXp', 'Séta XP', 'pct', 'fel'], ['exploreXp', 'Felfedezés XP', 'pct', 'fel'], ['questBonus', 'Küldetésjutalom', 'pct', 'fel'], ['encounterSave', 'Kevesebb támadás útközben', 'pct', 'fel'],
    ['fleeAlways', 'Árnyékjáró (mindig elmenekülsz)', 'flag', 'fel'], ['trenchLuck', 'Lövészárok szerencse', 'pct', 'fel'], ['oreLuck', 'Érc szerencse', 'pct', 'fel'], ['cacheLuck', 'Rejtett kincs szerencse', 'pct', 'fel'],
    ['craftDouble', 'Dupla barkács esély', 'pct', 'bark'], ['matSave', 'Anyagtakarékosság', 'pct', 'bark'], ['toolSave', 'Szerszámkímélés', 'pct', 'bark'], ['wearSave', 'Felszereléskímélés', 'pct', 'bark'],
    ['repairPct', 'Jobb javítás', 'pct', 'bark'], ['pickSave', 'Zárfeltörés kímélés', 'pct', 'bark'], ['scrapFind', 'Hulladékgyűjtés', 'pct', 'bark'], ['casing', 'Hüvely-visszanyerés', 'pct', 'bark'],
    ['reinfW', 'Fegyvererősítés', 'pct', 'bark'], ['reinfA', 'Páncélerősítés', 'pct', 'bark'], ['craftXp', 'Barkács XP', 'n', 'bark'],
    ['huntQuiet', 'Csendesebb vadászat', 'pct', 'vad'], ['huntRange', 'Vadászat hatótáv', 'm', 'vad'], ['moreAnimals', 'Több vad', 'flag', 'vad'], ['skinBonus', 'Több bőr és hús', 'pct', 'vad'],
    ['trophyChance', 'Trófea esély', 'pct', 'vad'], ['baitSave', 'Csalitakarékosság', 'pct', 'vad'], ['fishFast', 'Gyorsabb horgászat', 'pct', 'vad'], ['bigFish', 'Nagyobb hal', 'pct', 'vad'],
    ['fishDouble', 'Dupla fogás', 'pct', 'vad'], ['rodSave', 'Horgászbot kímélés', 'pct', 'vad'], ['wildXp', 'Vadon XP', 'pct', 'vad'],
    ['growFast', 'Gyorsabb növekedés', 'pct', 'kert'], ['harvestExtra', 'Bő termés', 'pct', 'kert'], ['seedChance', 'Mag visszanyerés', 'pct', 'kert'], ['gatherExtra', 'Több gyűjtött növény', 'pct', 'kert'],
    ['brewDouble', 'Dupla főzet', 'pct', 'kert'], ['drugLong', 'Tartósabb szerhatás', 'pct', 'kert'], ['drugPerDay', 'Több adag naponta', 'n', 'kert'], ['sideShort', 'Rövidebb mellékhatás', 'pct', 'kert'],
    ['waterSave', 'Víztakarékos kert', 'pct', 'kert'], ['vialSave', 'Fiolakímélés', 'pct', 'kert'], ['herbMaster', 'A Zóna patikusa', 'flag', 'kert']
];
const CS_GROUPS = { harc: 'HARC – EGYÉB', tul: 'TÚLÉLÉS', fel: 'FELFEDEZÉS', bark: 'BARKÁCS', vad: 'VADÁSZAT ÉS HORGÁSZAT', kert: 'KERT ÉS FŐZÉS' };
function csFmt(f, v) {
    if (f === 'flag') return 'van';
    if (f === 'pct') return `${v >= 0 ? '+' : ''}${Math.round(v * 100)}%`;
    if (f === 'm') return `+${Math.round(v)} m`;
    return `${v >= 0 ? '+' : ''}${Math.round(v * 10) / 10}`;
}
// honnan jön egy bónusz: képességenként, könyvek, trófeafal/relikvia
function csSources(key) {
    const out = [], Sk = window.SurvivalSkills;
    const ranks = (player.skills && player.skills.ranks) || {};
    if (Sk) Sk.SKILLS.filter(s => s.fx === key && ranks[s.key]).forEach(s => out.push(`${s.name} ${ranks[s.key]}/${s.max}`));
    const B = window.SurvivalBooks, R = window.SurvivalRelics;
    const bv = B ? (B.fx(player)[key] || 0) : 0, rv = R ? (R.fx(player)[key] || 0) : 0;
    const f = (CS_ROWS.find(r => r[0] === key) || [])[2] || 'n';
    if (bv) out.push(`könyvek és magazin ${csFmt(f, bv)}`);
    if (rv) out.push(`trófeafal / relikvia ${csFmt(f, rv)}`);
    return out.join(' · ') || '–';
}
function profCharSheetHtml() {
    if (typeof player === 'undefined' || !player || !window.SurvivalSkills) return '';
    const fx = SurvivalSkills.fxOf(player), st = SurvivalStats.computeStats(player, itemDatabase);
    const tile = (lbl, val, extra, wide) => `<div class="cs-t${wide ? ' w' : ''}"><small>${lbl}</small><b>${val}</b>${extra ? `<i>${extra}</i>` : ''}</div>`;
    const wpn = (slot, lbl) => {
        const k = player.equipment && player.equipment[slot], it = k && itemDatabase[k];
        if (!it || typeof sgMyDamage !== 'function') return '';
        const md = sgMyDamage(it, { source: 'eq', slot, key: k });
        return md ? tile(`${lbl} · ${pE(it.name)}`, `${md.lo}–${md.hi}`, `krit ${md.cc}% · ×${Math.round(md.cm * 10) / 10}`, slot === 'weapon') : '';
    };
    let h = `<details class="cs"><summary>KARAKTERLAP <small>minden bónusz összesítve</small></summary>`;
    h += `<div class="cs-sec">HARC</div><div class="cs-g">${wpn('weapon', 'Fő fegyver')}${wpn('secondary', 'Mellékfegyver')}${wpn('melee', 'Közelharc')}`;
    h += tile('Védelem', st.defense, fx.defense ? `+${fx.defense} képesség` : '') + tile('Max élet', st.maxHp, fx.maxHp ? `+${fx.maxHp} bónusz` : '');
    if (fx.dodge) h += tile('Kitérés', `${Math.round(Math.min(0.5, fx.dodge) * 100)}%`);
    if (fx.critDmg) h += tile('Kritikus sebzés', `×${Math.round((1.5 + fx.critDmg) * 10) / 10}`);
    h += `</div><div class="cs-g">${tile('Teherbírás', `${Math.round(st.maxWeight)} kg`)}${tile('Hátizsák hely', st.slots)}</div>`;
    Object.entries(CS_GROUPS).forEach(([g, name]) => {
        const rows = CS_ROWS.filter(r => r[3] === g && fx[r[0]]);
        if (!rows.length) return;
        h += `<div class="cs-sec">${name}</div>` + rows.map(([k, lbl, f]) => `<details class="cs-r"><summary><span>${lbl}</span><b>${csFmt(f, fx[k])}</b></summary><small>${pE(csSources(k))}</small></details>`).join('');
    });
    h += `<div class="cs-tip">Csak az látszik, amiben van bónuszod. Egy sorra koppintva megmutatja, honnan jön.</div></details>`;
    return h;
}
