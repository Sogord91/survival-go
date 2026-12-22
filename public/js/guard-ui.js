// guard-ui.js – A MENEDÉK ŐRE (v0.1.228): az Őrhely ablaka (toborzás Kardos őrmesternél, felszerelés, ellátás, gyógyítás).
// Szabályok: public/js/guard.js · szerver: raids.js (guard_* események)
let guardView = null;   // { post, guard, now }
let guardPick = null;   // nyitott választó: { kind: 'weapon'|'armor'|'helmet'|'food'|'water'|'heal' }
const gE = (s) => (typeof escapeAttr === 'function' ? escapeAttr(String(s)) : String(s));
const gItem = (k) => (typeof itemDatabase !== 'undefined' && itemDatabase[k]) || null;

function guardModal() {
    let m = document.getElementById('guard-modal');
    if (m) return m;
    document.body.insertAdjacentHTML('beforeend', `<div id="guard-modal" class="fixed inset-0 modal hidden flex items-center justify-center p-3 z-[3000]">
        <div class="hud-panel w-full max-w-md rounded-2xl p-4 flex flex-col max-h-[90vh] clipped-panel shadow-2xl">
            <div class="flex justify-between items-center mb-1"><h2 class="text-sm font-bold text-emerald-400 tracking-wider">ŐRHELY</h2>
            <button onclick="closeGuard()" class="text-emerald-500 text-lg font-bold">✕</button></div>
            <div id="guard-body" class="overflow-y-auto pr-1 flex-1" style="min-height:0"></div></div></div>`);
    if (!document.getElementById('guard-css')) document.head.insertAdjacentHTML('beforeend', `<style id="guard-css">
        .gd-btn{display:block;width:100%;margin-top:8px;padding:11px;border-radius:8px;border:2px solid #0b0c08;font:800 14px var(--sg-font);letter-spacing:.06em;background:linear-gradient(#c79a35,#8f6a1c);color:#1b1305}
        .gd-btn.g{background:#59652f;color:#fff}.gd-btn.d{background:#2b3021;color:#9d9784}.gd-btn:disabled{opacity:.45}
        .gd-slots{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}.gd-slots .inv-tile{aspect-ratio:1;display:flex;align-items:center;justify-content:center;cursor:pointer;width:100%}
        .gd-slots .inv-tile img{width:80%;height:80%}.gd-lab{font:600 12px var(--sg-font);color:var(--sg-thread);text-align:center;margin-top:3px;line-height:1.15}
        .gd-note{font:500 13px/1.35 var(--sg-font);color:#8f8a7a;margin:6px 2px}
        .gd-pill{display:inline-block;padding:2px 8px;font:800 11px var(--sg-font);letter-spacing:.12em;border:1px solid}
        .gd-sup{display:grid;grid-template-columns:1fr 1fr 1fr;gap:5px}.gd-sup .sg-tm-q{display:flex;gap:5px;align-items:center;margin:0;padding:6px 5px;min-width:0}.gd-sup span{min-width:0;font-size:12px;line-height:1.1}
        .gd-sup img{width:32px;height:32px;object-fit:contain;flex:none}.gd-sup b{display:block;font:800 17px var(--sg-font);color:var(--sg-thread)}
        .gd-pick{display:flex;align-items:center;gap:8px;padding:6px;margin:4px 0;background:rgba(0,0,0,.28);border:1px solid rgba(21,23,15,.9)}
        .gd-pick img{width:36px;height:36px}.gd-pick span{flex:1;font:600 14px var(--sg-font);color:var(--sg-thread)}
        .gd-pick button{padding:6px 10px;border:2px solid #0b0c08;border-radius:6px;background:#59652f;color:#fff;font:800 12px var(--sg-font)}
        .gd-steps{font:500 13px/1.6 var(--sg-font);color:#8f8a7a}.gd-steps .on{color:var(--sg-gold);font-weight:800}.gd-steps .ok{color:#9fc25a}
        .gd-log{font:500 12.5px/1.4 var(--sg-font);color:#8f8a7a;margin:2px}
    </style>`);
    return m || document.getElementById('guard-modal');
}
function openGuard() { guardPick = null; guardModal().classList.remove('hidden'); document.getElementById('guard-body').innerHTML = '<p class="sg-so-muted">Betöltés…</p>'; socket.emit('guard_open'); }
function closeGuard() { const m = document.getElementById('guard-modal'); if (m) m.classList.add('hidden'); guardPick = null; }
socket.on('guard_state', (d) => { guardView = d; const m = document.getElementById('guard-modal'); if (m && !m.classList.contains('hidden')) guardRender(); });
socket.on('guard_result', (r) => { if (!r || !r.message) return; if (typeof showToast === 'function') showToast(r.message); if (typeof logMessage === 'function') logMessage(r.message); });

const gInvCount = (test) => ((player && player.inventory) || []).filter(s => test(gItem(s.key), s.key)).reduce((a, s) => a + (s.count || 1), 0);
const gFmtH = (ms) => { const h = Math.max(0, Math.ceil(ms / 3600000)); return h >= 1 ? `${h} óra` : 'kevesebb mint 1 óra'; };
const gBar = (pct, col, txt) => `<div class="sg-qs-bar"><i style="width:${Math.max(0, Math.min(100, pct))}%;background:${col}"></i><span>${txt}</span></div>`;

// v0.1.238: lőszer az őrnek – a fegyveréhez illő lőszert adhatod oda (10-esével vagy mindet)
function guardAmmoHtml(g) {
    const gw = g.gear && g.gear.weapon && gItem(g.gear.weapon.key), ak = gw && gw.reqAmmo;
    if (!ak) return '<div class="gd-note">Előbb adj az őrnek lőfegyvert, utána tudsz neki lőszert adni.</div>';
    const have = gInvCount((it, key) => key === ak), name = gE((gItem(ak) || {}).name || ak);
    if (!have) return `<div class="gd-note">Nincs nálad ${name}.</div>`;
    return `<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px"><button class="gd-btn" onclick="socket.emit('guard_ammo',{n:10})">+10 LŐSZER</button><button class="gd-btn" onclick="socket.emit('guard_ammo',{n:${have}})">MIND (${have})</button></div>`;
}
function guardRender() {
    const b = document.getElementById('guard-body'); if (!b || !guardView) return;
    const G = SurvivalGuard, g = guardView.guard || {}, now = Date.now();
    if (!G.active(g)) { b.innerHTML = guardRecruitHtml(g); return; }
    const wounded = G.wounded(g, now), st = G.stats(g, itemDatabase), days = G.daysLeft(g);
    const pill = wounded ? '<span class="gd-pill" style="color:#e5534b;border-color:#e5534b">SEBESÜLT</span>'
        : g.hungry >= 1 ? '<span class="gd-pill" style="color:#d9a53a;border-color:#d9a53a">ÉHES</span>'
            : '<span class="gd-pill" style="color:#9fc25a;border-color:#9fc25a">ÉBER</span>';
    const hpPct = wounded ? 22 : 100;
    let h = `<div class="sg-tm-q"><div class="sg-tm-head"><img src="/images/avatars/avatar12.png" style="width:62px;height:62px;border-radius:50%;border:2px solid ${wounded ? '#a8402e' : 'var(--sg-gold)'};object-fit:cover;${wounded ? 'filter:grayscale(.7)' : ''}" alt="">
        <div style="flex:1"><b>${gE(g.name)}, az őröd</b><small>${wounded ? 'Sebesült · most nem véd' : 'Szolgálatban · offline betöréskor ő véd'}</small>
        ${gBar(hpPct, wounded ? '#a8402e' : '#6f8a2e', wounded ? 'SEBESÜLT' : `${G.MAX_HP} / ${G.MAX_HP} ÉLET`)}</div></div>
        <div style="margin-top:8px">${pill} <span class="gd-note">${wounded ? `Magától felépül: ${gFmtH(g.woundUntil - now)} múlva` : `Sebzés ${st.dmg} · Védelem ${st.def}${g.hungry >= 1 ? ' · éhesen gyengébb' : ''}`}</span></div></div>`;
    // felszerelés
    h += '<div class="sg-so-h">FELSZERELÉS</div><div class="gd-slots">' + G.SLOTS.map(s => {
        const sl = g.gear && g.gear[s], it = sl && gItem(sl.key);
        return `<div><div class="inv-tile" onclick="guardPickOpen('${s}')">${it ? itemIconHtml(it, 'w-full h-full') : ''}</div><div class="gd-lab">${it ? gE(it.name) : `nincs ${G.SLOT_NAMES[s]}`}</div></div>`;
    }).join('') + '</div><div class="gd-note">Koppints egy helyre a felszereléshez. Ha az őr veszít, a teljes felszerelését elhagyja, és a betörő elviheti.</div>';
    if (guardPick && G.SLOTS.includes(guardPick.kind)) h += guardPickHtml(guardPick.kind);
    if (wounded) {
        h += '<div class="sg-so-h">GYÓGYÍTÁS</div><div class="gd-note">Elsősegély-tárgyakkal gyorsabban felépül (kötszer, gézlap, trauma csomag…).</div>';
        h += guardPick && guardPick.kind === 'heal' ? guardPickHtml('heal') : '<button class="gd-btn" onclick="guardPickOpen(\'heal\')">GYÓGYÍTÁS</button>';
    }
    // ellátás
    h += `<div class="sg-so-h">ELLÁTÁS · NAPONTA ${G.FOOD_PER_DAY} ÉTEL ÉS ${G.WATER_PER_DAY} VÍZ</div>
        <div class="gd-sup"><div class="sg-tm-q"><img src="/images/items/SURV-0164_canned_beans.webp" alt=""><span><b>${g.food}</b> étel</span></div>
        <div class="sg-tm-q"><img src="/images/items/SURV-0248_spring_water_bottle.webp" alt=""><span><b>${g.water}</b> ital</span></div>
        ${(() => { const gw = g.gear && g.gear.weapon && gItem(g.gear.weapon.key), ak = gw && gw.reqAmmo, ai = ak && gItem(ak); // v0.1.238: lőszer
            return `<div class="sg-tm-q"${ak ? '' : ' style="opacity:.5"'}>${ai ? itemIconHtml(ai, '') : '<img src="/images/items/drawn_ammo_9mm.webp" alt="">'}<span><b>${G.ammoOf(g, itemDatabase)}</b> lőszer</span></div>`; })()}</div>
        <div class="gd-note" style="${days < 1 ? 'color:#e5534b' : ''}">${days < 1 ? 'Holnapra már nincs elég ellátmány!' : `${days} napra elég.`} 1 nap ellátás nélkül gyengébben harcol, ${G.LEAVE_DAYS} nap után elhagyja a menedéket.</div>
        <div class="gd-note"${G.ammoOf(g, itemDatabase) < G.AMMO_PER_FIGHT ? ' style="color:#d9a53a"' : ''}>${(() => { const gw = g.gear && g.gear.weapon && gItem(g.gear.weapon.key); return gw && gw.reqAmmo ? `Lőszer: ${gE((gItem(gw.reqAmmo) || {}).name || gw.reqAmmo)}. Betörésenként legfeljebb ${G.AMMO_PER_FIGHT} lövés.` : 'Lőfegyver nélkül nem kell lőszer.'; })()} ${G.ammoOf(g, itemDatabase) < G.AMMO_PER_FIGHT ? 'Lőszer nélkül puskatussal, feleakkora sebzéssel harcol.' : ''}</div>`;
    if (guardPick && (guardPick.kind === 'food' || guardPick.kind === 'water')) h += guardPickHtml(guardPick.kind);
    else if (guardPick && guardPick.kind === 'ammo') h += guardAmmoHtml(g);
    else h += `<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px"><button class="gd-btn" onclick="guardPickOpen('food')">ÉTEL</button><button class="gd-btn" onclick="guardPickOpen('water')">ITAL</button><button class="gd-btn" onclick="guardPickOpen('ammo')">LŐSZER</button></div>`;
    if ((g.log || []).length) h += '<div class="sg-so-h">NAPLÓ</div>' + g.log.slice(-5).reverse().map(x => `<div class="gd-log">${new Date(x.t).toLocaleString('hu-HU', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })} · ${gE(x.text)}</div>`).join('');
    b.innerHTML = h;
}

function guardRecruitHtml(g) {
    const G = SurvivalGuard, step = g.recruit || 0, st = G.RECRUIT[step];
    let h = `<div class="sg-tm-q"><div class="sg-tm-head"><img src="/images/npcs/kardos.webp" style="width:64px;height:64px;border-radius:50%;border:2px solid var(--sg-gold);object-fit:cover;background:#2b3020" alt="">
        <div><b>Kardos őrmester</b><small>Kiszolgált katona. Csak annak ad embert, aki bizonyít.</small></div></div></div>
        <div class="sg-so-h">TOBORZÁS · ${Math.min(step + 1, G.RECRUIT.length)} / ${G.RECRUIT.length}</div>
        <div class="sg-tm-q"><div style="font:500 14px/1.4 var(--sg-font);color:var(--sg-thread)">„${gE(st.say)}”</div>
        <div class="gd-steps" style="margin-top:8px">${G.RECRUIT.map((x, i) => `<div class="${i < step ? 'ok' : i === step ? 'on' : ''}">${i < step ? '✓' : `${i + 1}.`} ${gE(x.title)}</div>`).join('')}</div></div>`;
    let ok = true, need = '';
    if (st.food) {
        const f = gInvCount(G.isFood), w = gInvCount(G.isWater);
        ok = f >= st.food && w >= st.water;
        need = `Nálad: ${f} / ${st.food} étel · ${w} / ${st.water} ital`;
    } else if (st.gun) {
        const inv = (player && player.inventory) || [];
        const gun = inv.some(s => gItem(s.key) && gItem(s.key).reqAmmo), vest = inv.some(s => { const it = gItem(s.key); return it && G.gearSlotOf(it) === 'armor' && (Number(it.def) || 0) >= st.vest; });
        ok = gun && vest; need = `Lőfegyver: ${gun ? 'megvan' : 'nincs'} · Mellény (min. ${st.vest} véd.): ${vest ? 'megvan' : 'nincs'}`;
    } else if (st.money) {
        ok = Math.floor((player && player.money) || 0) >= st.money; need = `Előleg: ${typeof ftx === 'function' ? ftx(st.money) : st.money}`;
    }
    h += `<div class="gd-note">${gE(need)}</div><button class="gd-btn" ${ok ? '' : 'disabled'} onclick="socket.emit('guard_recruit')">ÁTADOM</button>
        <div class="gd-note">A tárgyakat a táskádból adod át. Az őr csak offline betöréskor harcol: ha a játékban vagy, te véded a menedéket.</div>`;
    if ((g.log || []).length) h += '<div class="sg-so-h">NAPLÓ</div>' + g.log.slice(-3).reverse().map(x => `<div class="gd-log">${gE(x.text)}</div>`).join('');
    return h;
}

function guardPickOpen(kind) { guardPick = guardPick && guardPick.kind === kind ? null : { kind }; guardRender(); }
function guardPickHtml(kind) {
    const G = SurvivalGuard, inv = (player && player.inventory) || [], seen = new Set();
    const test = kind === 'food' ? (it) => G.isFood(it) : kind === 'water' ? (it, k) => G.isWater(it, k) : kind === 'heal' ? (it) => G.healHours(it) > 0 : (it) => G.gearSlotOf(it) === kind;
    const rows = inv.filter(s => { const it = gItem(s.key); if (!it || !test(it, s.key) || seen.has(s.key)) return false; if (s.dur !== undefined && s.dur <= 0) return false; seen.add(s.key); return true; });
    const cnt = (k) => inv.filter(s => s.key === k).reduce((a, s) => a + (s.count || 1), 0);
    const g = guardView.guard;
    let h = '<div class="sg-tm-q">';
    if (G.SLOTS.includes(kind) && g.gear && g.gear[kind]) h += `<div class="gd-pick">${itemIconHtml(gItem(g.gear[kind].key), 'w-9 h-9')}<span>${gE(gItem(g.gear[kind].key).name)} (rajta van)</span><button onclick="socket.emit('guard_unequip',{slot:'${kind}'})">LEVESZ</button></div>`;
    if (!rows.length) h += `<div class="gd-note">Nincs nálad megfelelő tárgy${kind === 'water' ? ' (szesz nem jó)' : ''}.</div>`;
    rows.forEach(s => {
        const it = gItem(s.key), k = gE(s.key);
        let btns;
        if (kind === 'food' || kind === 'water') btns = `<button onclick="socket.emit('guard_supply',{kind:'${kind}',key:'${k}',n:1})">+1</button><button onclick="socket.emit('guard_supply',{kind:'${kind}',key:'${k}',n:5})">+5</button>`;
        else if (kind === 'heal') btns = `<button onclick="socket.emit('guard_heal',{key:'${k}'})">-${G.healHours(it)} ÓRA</button>`;
        else btns = `<button onclick="socket.emit('guard_equip',{slot:'${kind}',key:'${k}'})">ODAAD</button>`;
        const extra = kind === 'weapon' ? ` · ${Number(it.dmg) || 0} sebzés` : (kind === 'armor' || kind === 'helmet') ? ` · ${Number(it.def) || 0} véd.` : '';
        h += `<div class="gd-pick">${itemIconHtml(it, 'w-9 h-9')}<span>${gE(it.name)} <small style="color:#8f8a7a">${cnt(s.key)} db${extra}</small></span>${btns}</div>`;
    });
    return h + `<button class="gd-btn d" style="margin-top:6px" onclick="guardPickOpen('${kind}')">BEZÁR</button></div>`;
}
// a táska változásakor (a szerver új állapotot küld) a választó is frissüljön
socket.on('player_state', () => { const m = document.getElementById('guard-modal'); if (m && !m.classList.contains('hidden') && guardPick) setTimeout(guardRender, 50); });
