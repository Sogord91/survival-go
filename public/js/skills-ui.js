// skills-ui.js
// KÉPESSÉGFA – kliens oldal (v0.1.20). Egy ág látszik egyszerre (fülek), a sorokat elválasztó csík jelzi,
// hány pont kell az ágban a következő sorhoz. Nincsenek összekötő vonalak: középen egy "törzs" fut végig.
let skillBranch = 'harcos';
let skillSelected = null;
let skillPrice = null;     // { free, money, crystals } a szervertől
let skillCrystals = false; // fizethet-e kristállyal

function skillsState() { return (player && player.skills) || { ranks: {}, freeUsed: false, respecs: 0 }; }
function openSkills() {
    document.getElementById('skills-modal').classList.remove('hidden');
    socket.emit('skills_info');
    renderSkills();
    // a fa alulról nő: nyitáskor az ALAP sor (a gyökér) látszik
    const b = document.getElementById('skills-body'); if (b) b.scrollTop = 0;
}
function closeSkills() { document.getElementById('skills-modal').classList.add('hidden'); skillSelected = null; const pop = document.getElementById('skills-pop'); if (pop) pop.classList.add('hidden'); }
function skillTab(key) { skillBranch = key; skillSelected = null; renderSkills(); }
function skillPick(key) {
    skillSelected = key;
    const pop = document.getElementById('skills-pop');
    if (!pop || !player) return;
    pop.innerHTML = `<div class="sg-sk-popin">${skillDetailHtml(skillsState(), player.level || 1)}<button class="sg-sk-rb" style="width:100%;margin-top:8px" onclick="skillPopHide()">VISSZA A FÁHOZ</button></div>`;
    pop.classList.remove('hidden');
    renderSkills();
}
function skillPopHide() { skillSelected = null; const pop = document.getElementById('skills-pop'); if (pop) pop.classList.add('hidden'); renderSkills(); }
function skillLearn(key) { socket.emit('skill_learn', { key }); }

function skillNodeHtml(s, st, lvl) {
    const SK = SurvivalSkills;
    const rank = (st.ranks || {})[s.key] || 0;
    const open = SK.spent(st, s.branch) >= SK.TIERS[s.tier];
    const can = open && rank < s.max && SK.available(st, lvl) > 0 && !!SK.canLearn(st, lvl, s.key).ok; // v0.1.237: az előfeltétel is kell, különben ne mutasson „+”-t
    const cls = ['sg-sk-node', s.cap ? 'cap' : '', rank > 0 ? 'has' : '', rank >= s.max ? 'max' : '', open ? '' : 'locked', can ? 'can' : '', skillSelected === s.key ? 'sel' : ''].filter(Boolean).join(' ');
    // kerek "érem": a gyűrű annyira telik, ahány rangod van belőle
    const p = Math.round(rank / s.max * 100);
    const fx = s.desc(s.per * Math.max(1, rank));
    return `<button class="${cls}" data-sk="${s.key}" onclick="skillPick('${s.key}')">
        <span class="sg-sk-orb" style="--p:${p}%"><span class="sg-sk-ic">${open ? s.icon : '🔒'}</span>${s.max > 1 ? `<b class="sg-sk-rk">${rank}/${s.max}</b>` : ''}</span>
        <span class="sg-sk-nm">${escapeAttr(s.name)}</span>
        <span class="sg-sk-fx">${escapeAttr(fx)}</span></button>`;
}

function skillDetailHtml(st, lvl) {
    const SK = SurvivalSkills;
    const s = SK.BY_KEY[skillSelected];
    if (!s) return `<div class="sg-tip sg-sk-detail sg-sk-hint">Koppints egy képességre a részletekért.</div>`;
    const rank = (st.ranks || {})[s.key] || 0;
    const now = rank > 0 ? s.desc(s.per * rank) : 'Még nem tanultad.';
    const next = rank < s.max ? s.desc(s.per * (rank + 1)) : null;
    const c = SK.canLearn(st, lvl, s.key);
    return `<div class="sg-sk-detail">
        <div class="sg-sk-dh"><span>${s.icon} ${escapeAttr(s.name)}</span><span>${s.cap ? 'CSÚCSKÉPESSÉG' : `${rank} / ${s.max}`}</span></div>
        <div class="sg-sk-dl">Most: <b>${escapeAttr(now)}</b></div>
        ${next ? `<div class="sg-sk-dl">${rank ? 'Következő rang' : 'Felvéve'}: <b>${escapeAttr(next)}</b></div>` : '<div class="sg-sk-dl">✓ A csúcson van.</div>'}
        ${next ? (c.ok ? `<button class="sg-tu-big" onclick="skillLearn('${s.key}')">TANULÁS (1 PONT)</button>` : `<div class="sg-sk-why">${escapeAttr(c.error)}</div>`) : ''}
    </div>`;
}

function skillRespecHtml(st) {
    const SK = SurvivalSkills;
    if (!SK.spent(st)) return '';
    const pr = skillPrice;
    if (!pr) return '';
    if (pr.free) return `<div class="sg-sk-respec"><div>Újraosztás: az első <b>ingyenes</b>, bármikor felhasználhatod.</div>
        <button class="sg-sk-rb" onclick="skillRespec('free')">⟲ INGYENES ÚJRAOSZTÁS</button></div>`;
    return `<div class="sg-sk-respec"><div>Újraosztás (a szinteddel drágul):</div>
        <button class="sg-sk-rb" onclick="skillRespec('money')">⟲ ${ftx(pr.money)}</button>
        ${skillCrystals ? `<button class="sg-sk-rb" onclick="skillRespec('crystal')">⟲ 💎 ${pr.crystals} kristály</button>` : ''}</div>`;
}
function skillRespec(pay) {
    const pr = skillPrice || {};
    const what = pay === 'free' ? 'az ingyenes újraosztást' : pay === 'money' ? `${ftx(pr.money)}-ot` : `${pr.crystals} kristályt`;
    const box = document.getElementById('skills-confirm');
    box.innerHTML = `<div class="sg-sk-conf">Minden elosztott pontod visszakapod, és újra eloszthatod. Ez ${what} használja fel.
        <div style="display:flex;gap:8px;margin-top:8px"><button class="sg-sk-rb" onclick="skillConfirmNo()">MÉGSE</button>
        <button class="sg-sk-rb sg-sk-yes" onclick="skillConfirmYes('${pay}')">IGEN, ÚJRAOSZTOM</button></div></div>`;
    box.classList.remove('hidden');
}
function skillConfirmNo() { document.getElementById('skills-confirm').classList.add('hidden'); }
function skillConfirmYes(pay) { skillConfirmNo(); socket.emit('skill_respec', { pay }); }

function renderSkills() {
    const body = document.getElementById('skills-body');
    if (!body || typeof SurvivalSkills === 'undefined' || !player) return;
    const SK = SurvivalSkills, st = skillsState(), lvl = player.level || 1;
    const free = SK.available(st, lvl);
    const br = SK.BRANCHES.find(b => b.key === skillBranch) || SK.BRANCHES[0];
    let html = `<div class="sg-sk-top"><span>${lvl}. SZINT</span><span class="sg-sk-free${free > 0 ? ' on' : ''}">${free} SZABAD PONT</span></div>`;
    html += `<div class="sg-sk-tabs">${SK.BRANCHES.map(b => `<button class="${b.key === br.key ? 'on' : ''}" style="--c:${b.color}" onclick="skillTab('${b.key}')">${b.img ? `<img class="sg-tab-ic" src="/images/icons/${b.img}.webp" alt="">` : b.icon}<span>${b.name}</span><b>${SK.spent(st, b.key)}</b></button>`).join('')}</div>`;
    html += `<div class="sg-sk-desc">${escapeAttr(br.desc)} <b>Koppints egy képességre, és megnézheted, mit ad.</b></div>`;
    const inBranch = SK.spent(st, br.key);
    // Elágazó fa (v0.1.21.2): fent az ALAP, onnan két ösvény (bal / jobb) fut lefelé, legalul a csúcsképességek.
    // Így megnyitáskor rögtön az eleje látszik, a fülekkel együtt; a magasabb szinteket lefelé görgetve éred el.
    // A vonalakat a render után rajzoljuk (drawSkillLines), a valódi érem-pozíciók alapján.
    html += `<div class="sg-sk-tree" id="sk-tree" style="--c:${br.color}"><svg class="sg-sk-lines" id="sk-lines"></svg><div class="sg-sk-root" id="sk-root"></div>`;
    SK.TIERS.forEach((need, tier) => {
        const ORD = { a: 0, c: 1, b: 2 }; const list = SK.SKILLS.filter(s => s.branch === br.key && s.tier === tier).sort((x, y) => ORD[x.col] - ORD[y.col]); // v0.1.155: három egy sorban (bal, közép, jobb)
        const open = inBranch >= need;
        html += `<div class="sg-sk-sep${open ? ' open' : ''}"><span>${need === 0 ? 'ALAP · ITT KEZDŐDIK' : `${need} PONT ${open ? '✓' : `· még ${need - inBranch}`}`}</span></div>`;
        html += `<div class="sg-sk-row${list.length === 1 ? ' top' : list.length === 3 ? ' three' : ''}">${list.map(s => `<div class="sg-sk-limb ${s.col === 'c' ? 'mid' : s.col === 'a' ? 'l' : 'r'}">${skillNodeHtml(s, st, lvl)}</div>`).join('')}</div>`;
    });
    html += `</div>`;
    html += skillRespecHtml(st);
    html += `<div class="sg-tip sg-q-h" style="margin:10px 2px 4px">Szintenként 1 pont, minden 10. szinten +1${st.bonusPts ? `, és ${st.bonusPts} pont könyvből` : ''}. Halálkor a képességek és a könyvekből tanult tudás is elvész: az új túlélő elölről kezdi.</div>`;
    if (typeof booksSkillHtml === 'function') html += booksSkillHtml(); // elolvasott könyvek (v0.1.97)
    body.innerHTML = html;
    requestAnimationFrame(drawSkillLines);
}

// A fa vonalai: a gyökértől az alsó képességekig, és minden képességtől a ráépülőig (előfeltétel).
// Világít: már tanultad; halvány színes: most tanulható; szaggatott szürke: még zárva.
function drawSkillLines() {
    const tree = document.getElementById('sk-tree'), svg = document.getElementById('sk-lines');
    if (!tree || !svg || typeof SurvivalSkills === 'undefined') return;
    const SK = SurvivalSkills, st = skillsState(), lvl = (player && player.level) || 1, r = st.ranks || {};
    const box = tree.getBoundingClientRect();
    svg.setAttribute('width', box.width); svg.setAttribute('height', box.height);
    svg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
    const center = (key) => {
        const orb = tree.querySelector(`[data-sk="${key}"] .sg-sk-orb`);
        if (!orb) return null;
        const b = orb.getBoundingClientRect(), nb = orb.closest('.sg-sk-node').getBoundingClientRect();
        // top: az érem teteje (ide érkezik felülről a vonal); bottom: a felirat alja (innen indul lefelé, így nem húz át a szövegen)
        return { x: b.left - box.left + b.width / 2, top: b.top - box.top, bottom: nb.bottom - box.top + 2 };
    };
    const rootEl = document.getElementById('sk-root');
    const rb = rootEl ? rootEl.getBoundingClientRect() : null;
    const root = rb ? { x: rb.left - box.left + rb.width / 2, top: 0, bottom: rb.top - box.top + rb.height / 2 } : null;
    const state = (s) => (r[s.key] || 0) > 0 ? 'lit' : SK.canLearn(st, 9999, s.key).ok || SK.canLearn(st, lvl, s.key).ok ? 'avail' : 'off';
    const paths = [];
    const edge = (a, b, cls) => {
        if (!a || !b) return;
        const y1 = a.bottom, y2 = b.top; // fentről lefelé: a felső képesség felirata alól az alsó érem tetejébe
        const my = (y1 + y2) / 2;
        paths.push(`<path class="${cls}" d="M${a.x.toFixed(1)} ${y1.toFixed(1)} C ${a.x.toFixed(1)} ${my.toFixed(1)}, ${b.x.toFixed(1)} ${my.toFixed(1)}, ${b.x.toFixed(1)} ${y2.toFixed(1)}"/>`);
    };
    const branch = SK.SKILLS.filter(s => s.branch === skillBranch);
    branch.forEach(s => {
        const to = center(s.key), cls = state(s);
        if (s.tier === 0) edge(root, to, cls);
        (s.req || []).forEach(q => edge(center(q.key), to, cls));
        (s.reqAny || []).forEach(k => edge(center(k), to, (r[k] || 0) > 0 ? cls : 'off')); // v0.1.237: csak a tanult oldalról világít a vonal
    });
    svg.innerHTML = paths.join('');
}
window.addEventListener('resize', () => { const m = document.getElementById('skills-modal'); if (m && !m.classList.contains('hidden')) drawSkillLines(); });


socket.on('skills_info', (d) => { skillPrice = d && d.price; skillCrystals = !!(d && d.crystals); if (!document.getElementById('skills-modal').classList.contains('hidden')) renderSkills(); });
socket.on('skill_result', (d) => {
    if (d && d.message) logMessage((d.success ? '⭐ ' : '⚠️ ') + d.message);
    if (d && !d.success && typeof showToast === 'function') showToast(d.message);
    if (d && d.success && typeof playSound === 'function') playSound('win');
});
socket.on('player_state', () => {
    setTimeout(() => {
        const m = document.getElementById('skills-modal');
        if (m && !m.classList.contains('hidden')) { renderSkills(); const pop = document.getElementById('skills-pop'); if (skillSelected && pop && !pop.classList.contains('hidden')) skillPick(skillSelected); }
        const badge = document.getElementById('nav-skill-badge');
        if (badge && player && typeof SurvivalSkills !== 'undefined') {
            const n = SurvivalSkills.available(skillsState(), player.level || 1);
            badge.textContent = String(n);
            badge.classList.toggle('hidden', n <= 0);
        }
    }, 0);
});
