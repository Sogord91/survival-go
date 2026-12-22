// gear-ui.js – ERŐSÍTÉS ÉS KIEGÉSZÍTŐK A TÁRGYON (v0.1.155)
// - A tárgy ikonján: arany +szint, alatta a felszerelt kiegészítők kis ikonjai (mindenhol, ahol tárgyikon van).
// - A tárgy lapján: a sebzés / védelem összetétele, KIEGÉSZÍTŐK és ERŐSÍTÉS gomb.
// - Kiegészítők ablak: öt rögzítési hely, asztal nélkül fel- és leszerelhető (leszereléskor a kiegészítő kopik).
// - Barkácsasztal → Fejlesztés: bármelyik fegyver, ruha, táska a felszerelésből vagy a hátizsákból, sikeresélyel.
// A magyarázat a „?” mögött (wiki: erosites), az ablakokban nincs apró betűs szöveg.
(function () {
    const E = (s) => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const K = () => window.ItemKeys, G = () => window.SurvivalGunsmith, R = () => window.SurvivalRelics;
    const DB = (k) => (typeof itemDatabase !== 'undefined' ? itemDatabase[k] : null);
    const img = (k) => { const it = DB(k); return it && it.img ? `/images/items/${it.img}.webp` : '/images/icons/cardboard-box.webp'; };
    const pc = (v) => Math.round(v * 100) + '%';
    const help = (slug) => (typeof sgHelpBtn === 'function' ? sgHelpBtn(slug) : '');
    const money = (u) => (typeof ftx === 'function' ? ftx(u) : u + ' Ft');

    // ---------- stílus ----------
    const css = `
    *:has(> .sg-plus), *:has(> .sg-atts) { position: relative; }
    .sg-plus { position: absolute; left: 2px; top: 2px; z-index: 2; background: linear-gradient(#f3c75a, #b8861f); color: #2a1d05; font: 900 10px/1.25 var(--sg-font, sans-serif); padding: 0 4px; border-radius: 4px; box-shadow: 0 1px 3px #000; pointer-events: none; }
    .sg-atts { position: absolute; left: 2px; bottom: 2px; z-index: 2; display: flex; gap: 1px; pointer-events: none; }
    .sg-atts i { width: 11px; height: 11px; border-radius: 3px; background: #0e100b; border: 1px solid #c9a24a; display: grid; place-items: center; }
    .sg-atts i img { width: 9px; height: 9px; object-fit: contain; }
    .sg-gw { position: fixed; inset: 0; z-index: 6000; background: rgba(0,0,0,.72); display: flex; align-items: flex-end; justify-content: center; }
    .sg-gw > div { width: 100%; max-width: 32rem; max-height: 85vh; max-height: calc(100dvh - 28px); overflow-y: auto; overscroll-behavior: contain; background: linear-gradient(#262b1d, #1a1d14); border-top: 2px solid #8a7a3a; border-radius: 16px 16px 0 0; padding: 12px 12px calc(16px + env(safe-area-inset-bottom)); color: #e9e3cf; font-family: var(--sg-font, sans-serif); }
    .sg-gw-h { display: flex; align-items: center; gap: 8px; margin: -12px -12px 10px; padding: 12px 12px 8px; position: sticky; top: -12px; z-index: 2; background: #262b1d; border-radius: 16px 16px 0 0; } /* v0.1.162: a fejléc (bezáró gomb) mindig látszik */ .sg-gw-h b { flex: 1; font: 800 17px var(--sg-font, sans-serif); letter-spacing: .12em; color: #f0e6c8; }
    .sg-gw-x { width: 34px; height: 34px; border-radius: 8px; border: 2px solid #6d6a5c; background: #1a1d14; color: #d9d2b8; font-weight: 800; }
    .sg-gw-card { background: #151810; border: 1px solid #3d4430; border-radius: 10px; padding: 10px; margin-bottom: 10px; }
    .sg-gw-t { font: 800 11px var(--sg-font, sans-serif); letter-spacing: .14em; color: #a9a38c; text-transform: uppercase; margin-bottom: 6px; }
    .sg-gw-gun { position: relative; display: grid; place-items: center; height: 96px; background: radial-gradient(#2f3424, #14170f); border-radius: 10px; margin-bottom: 8px; }
    .sg-gw-gun img { height: 88px; max-width: 90%; object-fit: contain; } .sg-gw-gun .sg-plus { font-size: 13px; left: 8px; top: 8px; }
    .sg-mt { display: flex; gap: 8px; align-items: center; background: #1c2016; border: 1px solid #3d4430; border-radius: 8px; padding: 6px; margin-bottom: 6px; }
    .sg-mt .ic { width: 46px; height: 46px; flex: none; border-radius: 6px; background: radial-gradient(#2f3424, #1e2218); border: 2px solid #55584a; display: grid; place-items: center; }
    .sg-mt .ic img { width: 84%; height: 84%; object-fit: contain; }
    .sg-mt .tx { flex: 1; min-width: 0; } .sg-mt small { display: block; color: #9d9784; font-size: 10px; letter-spacing: .1em; text-transform: uppercase; }
    .sg-mt span { font-size: 14px; font-weight: 700; } .sg-mt em { display: block; font-style: normal; color: #9fd36a; font-size: 12px; }
    .sg-mt.empty span { color: #8a8574; } .sg-mt .dur { color: #d9c58a; font-size: 11px; }
    .sg-gbtn { padding: 8px 10px; border-radius: 8px; background: #59652f; border: 2px solid #0b0c08; color: #fff; font: 800 12px var(--sg-font, sans-serif); letter-spacing: .05em; }
    .sg-gbtn.gold { background: linear-gradient(#c79a35, #8f6a1c); color: #1b1305; } .sg-gbtn.dim { background: #2b3021; color: #9d9784; } .sg-gbtn:disabled { opacity: .45; }
    .sg-pick { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 4px; }
    .sg-pick button { display: flex; gap: 6px; align-items: center; padding: 4px 8px 4px 4px; border-radius: 8px; background: #23281b; border: 1px solid #4a503a; color: #e9e3cf; font-size: 12px; text-align: left; }
    .sg-pick button img { width: 30px; height: 30px; object-fit: contain; } .sg-pick button em { display: block; font-style: normal; color: #9fd36a; font-size: 11px; }
    .sg-row { display: grid; grid-template-columns: 1fr auto; gap: 8px; padding: 4px 0; border-bottom: 1px solid #262a1e; font-size: 14px; } .sg-row:last-child { border: 0; }
    .sg-row b { color: #9fd36a; } .sg-row.tot { font-weight: 800; } .sg-row.tot b { color: #f3c75a; }
    .sg-rf-items { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; }
    .sg-rf-items button { position: relative; aspect-ratio: 1; border-radius: 6px; background: radial-gradient(#2f3424, #1e2218); border: 2px solid #55584a; padding: 0; }
    .sg-rf-items button img { width: 82%; height: 82%; object-fit: contain; } .sg-rf-items button.on { border-color: #e8b03c; box-shadow: 0 0 0 2px #e8b03c55; }
    .sg-rf-items button.eq::after { content: 'RAJTAD'; position: absolute; right: 2px; top: 1px; font: 800 7px var(--sg-font, sans-serif); color: #9fd36a; }
    .sg-rf-arrow { display: flex; align-items: center; justify-content: center; gap: 14px; margin: 4px 0 8px; } .sg-rf-arrow b { font-size: 24px; color: #e8b03c; }
    .sg-rf-arrow > div { position: relative; width: 72px; height: 72px; border-radius: 8px; background: radial-gradient(#2f3424, #1e2218); border: 2px solid #55584a; display: grid; place-items: center; }
    .sg-rf-arrow > div.to { border-color: #e8b03c; } .sg-rf-arrow img { width: 82%; height: 82%; object-fit: contain; }
    .sg-rf-cost { display: grid; grid-template-columns: repeat(auto-fill, minmax(58px, 1fr)); gap: 6px; }
    .sg-rf-cost > div { text-align: center; font-size: 12px; } .sg-rf-cost .ic { aspect-ratio: 1; border-radius: 6px; background: radial-gradient(#2f3424, #1e2218); border: 2px solid #55584a; display: grid; place-items: center; }
    .sg-rf-cost .ic img { width: 80%; height: 80%; object-fit: contain; } .sg-rf-cost .ok { color: #9fd36a; } .sg-rf-cost .no { color: #ef7a62; font-weight: 800; }
    .sg-rf-ch { height: 22px; background: #0e100b; border-radius: 11px; overflow: hidden; border: 1px solid #3d4430; position: relative; margin-bottom: 6px; }
    .sg-rf-ch u { position: absolute; top: 0; bottom: 0; left: 0; background: linear-gradient(90deg, #6f8a3a, #9fd36a); } .sg-rf-ch u.b { background: linear-gradient(90deg, #c79a35, #f3c75a); }
    .sg-rf-ch span { position: absolute; inset: 0; display: grid; place-items: center; font: 800 14px var(--sg-font, sans-serif); text-shadow: 0 1px 2px #000; }
    .sg-rf-bo { display: grid; grid-template-columns: 26px 1fr auto; gap: 8px; align-items: center; padding: 5px 0; border-bottom: 1px solid #262a1e; font-size: 13px; } .sg-rf-bo:last-child { border: 0; }
    .sg-rf-bo b { color: #9fd36a; } .sg-rf-bo.off { opacity: .55; } .sg-rf-bo img { width: 24px; height: 24px; object-fit: contain; }
    .sg-rf-bo label { display: contents; } .sg-rf-bo input { width: 20px; height: 20px; accent-color: #e8b03c; }
    .sg-gw-res { text-align: center; font: 800 16px var(--sg-font, sans-serif); padding: 8px; border-radius: 8px; margin-bottom: 10px; }
    .sg-gw-res.ok { background: #213016; color: #b6e07a; border: 1px solid #5f8a35; } .sg-gw-res.no { background: #301a16; color: #f09a82; border: 1px solid #8a3a2a; }
    .sg-gear-box { margin-top: 8px; padding: 8px; border-radius: 8px; background: rgba(0,0,0,.35); border: 1px solid #5a4d22; }
    .sg-gear-box .sg-row { font-size: 12px; padding: 3px 0; }
    .sg-gear-box.bare { background: none; border: 0; padding: 0; margin-top: 4px; }
    .sg-chips { display: flex; gap: 6px; margin-top: 4px; } .sg-gear-box:not(.bare) .sg-chips { margin-top: 6px; }
    .sg-chip { padding: 3px 10px; border-radius: 999px; border: 1.5px solid #6f8a3a; background: rgba(0,0,0,.3); color: #cfe3a8; font: 700 11.5px var(--sg-font, sans-serif); letter-spacing: .04em; }
    .sg-chip.gold { border-color: #c9a24a; color: #f3c75a; }
    `;
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

    // ---------- jelzések a tárgy ikonján ----------
    function badges(item) {
        if (!item) return '';
        let h = '';
        if (item.plus) h += `<span class="sg-plus">+${item.plus}</span>`;
        if (item.atts) { const a = Object.values(item.atts); if (a.length) h += `<span class="sg-atts">${a.map(x => `<i><img src="${img(x.k)}" alt=""></i>`).join('')}</span>`; }
        return h;
    }
    if (typeof tileIconHtml === 'function') {
        const orig = tileIconHtml;
        tileIconHtml = function (item) { return orig.apply(this, arguments) + badges(item); }; // eslint-disable-line no-global-assign
    }
    window.sgGearBadges = badges;

    // ---------- számolás ----------
    function gunInfo(key) { // { pre, atts, kind, dmgPct, crit, list }
        const g = G(), P = K().parse(key), pre = P.pre, w = DB(pre), kind = g && w ? g.kindOf(pre, w) : null;
        let dmg = 0, crit = 0; const list = [];
        Object.entries(P.atts).forEach(([m, a]) => { const A = g && g.ATTACH[a.k]; if (!A) return; dmg += A.dmg || 0; crit += A.crit || 0; list.push({ m, k: a.k, d: a.d, A }); });
        return { pre, atts: P.atts, kind, dmgPct: Math.min(g ? g.ATTACH_DMG_CAP : 0.15, dmg), crit: Math.min(0.2, crit), list };
    }
    function statOf(it) {
        if (!it) return null;
        if (it.type === 'weapon') return { label: 'Sebzés', v: Number(it.dmg) || 0 };
        if (it.type === 'backpack') return { label: 'Hely', v: Number(it.bonusSlots) || 0, extra: `+${Number(it.maxWeightBonus) || 0} kg` };
        return { label: 'Védelem', v: Number(it.def) || 0 };
    }

    // ---------- a tárgy lapja: összetétel, gombok ----------
    if (typeof renderItemSheet === 'function') {
        const orig = renderItemSheet;
        renderItemSheet = function () { // eslint-disable-line no-global-assign
            orig.apply(this, arguments);
            try { sheetExtra(); } catch (e) { console.warn(e); }
        };
    }
    function refKey(ref) { return ref.source === 'inv' ? (player.inventory[ref.index] || {}).key : ref.source === 'eq' ? player.equipment[ref.slot] : null; }
    function sheetExtra() {
        const old = document.getElementById('sg-gear-box'); if (old) old.remove(); // egy másik tárgy lapjáról ne maradjon itt
        const ref = typeof itemSheetRef !== 'undefined' ? itemSheetRef : null; if (!ref || (ref.source !== 'inv' && ref.source !== 'eq')) return;
        const key = refKey(ref), it = key && DB(key); if (!it) return;
        const reinforceable = ['weapon', 'helmet', 'torso', 'armor', 'legs', 'gloves', 'shoes', 'backpack'].includes(it.type) && R() && R().nextKey(itemDatabase, key) !== null || (it.plus || 0) >= 5;
        const isGun = it.type === 'weapon' && it.reqAmmo && G() && G().kindOf(K().parse(key).pre, DB(K().parse(key).pre));
        if (!reinforceable && !isGun) return;
        const meta = document.getElementById('item-sheet-meta'); if (!meta) return;
        let box = document.getElementById('sg-gear-box'); if (!box) { box = document.createElement('div'); box.id = 'sg-gear-box'; box.className = 'sg-gear-box'; meta.parentNode.insertBefore(box, meta.nextSibling); }
        const base = DB(K().base(key)), s0 = statOf(base), s1 = statOf(it);
        const gi = isGun ? gunInfo(key) : null, hasAtt = gi && gi.list.length;
        let rows = '';
        if (it.plus || hasAtt) { // csak akkor, ha van mit összeadni
            if (s0 && s1) rows += `<div class="sg-row"><span>${s1.label} (alap)</span><span>${s0.v}</span></div>`;
            if (it.plus && s0 && s1) rows += `<div class="sg-row"><span>Fejlesztés +${it.plus}</span><b>+${s1.v - s0.v}</b></div>`;
            if (hasAtt) gi.list.forEach(a => rows += `<div class="sg-row"><span>${E(DB(a.k).name)}</span><b>${[a.A.dmg ? '+' + pc(a.A.dmg) + ' sebz.' : '', a.A.crit ? '+' + pc(a.A.crit) + ' krit.' : '', a.A.quiet ? 'csendes' : '', a.A.ammoEvery ? `minden ${a.A.ammoEvery}. lövés ingyen` : '', a.A.flee ? (a.A.flee > 0 ? '+' : '') + pc(a.A.flee) + ' menekülés' : '', a.A.hit ? 'pontosabb PvP' : ''].filter(Boolean).join(' · ')}</b></div>`);
            if (s1) rows += `<div class="sg-row tot"><span>Összesen</span><b>${isGun ? Math.round(s1.v * (1 + gi.dmgPct)) + ' sebzés' + (gi.crit ? ' · ' + pc(gi.crit) + ' krit.' : '') : s1.v + (s1.extra ? ' · ' + s1.extra : '')}</b></div>`;
        }
        const tg = ref.source === 'eq' ? `{src:'eq',slot:'${ref.slot}'}` : `{src:'inv',index:${ref.index}}`;
        const btns = `<div class="sg-chips">${isGun ? `<button class="sg-chip" onclick="sgAttachOpen(${tg})">Kiegészítők${it.atts ? ` ${Object.keys(it.atts).length}/5` : ''}</button>` : ''}${reinforceable ? `<button class="sg-chip gold" onclick="sgReinfOpen(${tg})">Fejlesztés</button>` : ''}</div>`;
        box.className = rows ? 'sg-gear-box' : 'sg-gear-box bare';
        box.innerHTML = rows + btns;
    }
    // a régi „Kiegészítők” gomb a tárgy lapján is az új ablakot nyitja
    if (typeof gunModsActions === 'function') {
        const origG = gunModsActions;
        gunModsActions = function (slot) { // eslint-disable-line no-global-assign
            const g = G(); if (g && g.modsOf(player, slot).length) return origG.apply(this, arguments); // a beépített alkatrészek a régi módon
            sgAttachOpen({ src: 'eq', slot });
        };
    }

    // ---------- ablak ----------
    function win(id, title, helpSlug) {
        let w = document.getElementById(id);
        if (!w) { w = document.createElement('div'); w.id = id; w.className = 'sg-gw'; w.onclick = (e) => { if (e.target === w) w.remove(); }; document.body.appendChild(w); }
        w.innerHTML = `<div><div class="sg-gw-h"><b>${E(title)}</b>${help(helpSlug)}<button class="sg-gw-x" onclick="document.getElementById('${id}').remove()">✕</button></div><div class="sg-gw-b"></div></div>`;
        return w.querySelector('.sg-gw-b');
    }
    function targetKey(t) { return t.src === 'eq' ? player.equipment[t.slot] : (player.inventory[t.index] || {}).key; }

    // ---------- KIEGÉSZÍTŐK ----------
    let attT = null, attKey = null;
    window.sgAttachOpen = function (t) { attT = t; attKey = targetKey(t); if (typeof closeItemSheet === 'function') closeItemSheet(); renderAttach(); };
    function renderAttach() {
        if (!attT) return;
        // ha a tárgy helye elmozdult a hátizsákban, megkeressük a kulcsa alapján
        let key = targetKey(attT);
        if (attT.src === 'inv' && key !== attKey) { const i = player.inventory.findIndex(s => s.key === attKey); if (i >= 0) { attT = { src: 'inv', index: i }; key = attKey; } }
        const w = DB(key); if (!w) { const el = document.getElementById('sg-attach'); if (el) el.remove(); return; }
        attKey = key;
        const g = G(), gi = gunInfo(key), b = win('sg-attach', 'KIEGÉSZÍTŐK', 'erosites');
        const tg = JSON.stringify(attT).replace(/"/g, "'");
        let h = `<div class="sg-gw-card"><div class="sg-gw-gun"><img src="${img(K().parse(key).pre)}" alt="">${w.plus ? `<span class="sg-plus">+${w.plus}</span>` : ''}</div>
            <div style="text-align:center;font-weight:800;color:#f3c75a">${E(w.name)}</div></div>`;
        h += '<div class="sg-gw-card">';
        K().ATT_ORDER.forEach(m => {
            const a = gi.atts[m];
            if (a) {
                const A = g.ATTACH[a.k] || {};
                h += `<div class="sg-mt"><div class="ic"><img src="${img(a.k)}" alt=""></div><div class="tx"><small>${E(g.MOUNTS[m])}</small><span>${E(DB(a.k).name)}</span><em>${E(A.text || '')}</em><div class="dur">állapot ${a.d * 10}%</div></div>
                    <button class="sg-gbtn dim" onclick="socket.emit('mod_detach',{target:${tg},mount:'${m}'})">LE</button></div>`;
            } else {
                const fits = player.inventory.map((s, i) => ({ s, i })).filter(x => { const A = g.ATTACH[x.s.key]; return A && A.mount === m && g.fits(x.s.key, gi.kind, key); });
                h += `<div class="sg-mt empty"><div class="ic"></div><div class="tx"><small>${E(g.MOUNTS[m])}</small><span>üres</span>
                    ${fits.length ? `<div class="sg-pick">${fits.map(x => `<button onclick="socket.emit('mod_attach',{target:${tg},attIndex:${x.i}})"><img src="${img(x.s.key)}" alt=""><span>${E(DB(x.s.key).name)}<em>${E((g.ATTACH[x.s.key] || {}).text || '')}${x.s.dur !== undefined ? ` · ${Math.round(x.s.dur * 10)}%` : ''}</em></span></button>`).join('')}</div>` : ''}</div></div>`;
            }
        });
        h += '</div>';
        b.innerHTML = h;
    }

    // ---------- ERŐSÍTÉS (barkácsasztal / városi műhely) ----------
    let rfT = null, rfKey = null, rfBoost = {}, rfLast = null;
    window.sgReinfOpen = function (t) { rfT = t || null; rfKey = t ? targetKey(t) : null; rfLast = null; if (typeof closeItemSheet === 'function') closeItemSheet(); renderReinf(); };
    const REINF_TYPES = ['weapon', 'helmet', 'torso', 'armor', 'legs', 'gloves', 'shoes', 'backpack'];
    function candidates() {
        const out = [];
        Object.entries(player.equipment || {}).forEach(([slot, k]) => { const it = k && DB(k); if (it && REINF_TYPES.includes(it.type) && R().REINF_SLOTS[slot] && R().nextKey(itemDatabase, k)) out.push({ t: { src: 'eq', slot }, k, eq: true }); });
        (player.inventory || []).forEach((s, i) => { const it = DB(s.key); if (it && REINF_TYPES.includes(it.type) && R().nextKey(itemDatabase, s.key)) out.push({ t: { src: 'inv', index: i }, k: s.key }); });
        return out;
    }
    // v0.1.162: a menedékedben a raktárban lévő alapanyag is számít (mint a barkácsnál)
    const homeStash = () => (player.shelter && Array.isArray(player.shelter.stash) && typeof shelterNear === 'function' && shelterNear(player.shelter)) ? SurvivalShelter.allLists(player.shelter).flat() : [];
    const cnt = (k) => (typeof invCountClient === 'function' ? invCountClient(k) : (player.inventory || []).filter(s => s.key === k).reduce((t, s) => t + (s.count || 1), 0))
        + homeStash().filter(s => s && s.key === k).reduce((t, s) => t + (s.count || 1), 0);
    function renderReinf() {
        const list = candidates();
        if (rfT) { const k = targetKey(rfT); if (k !== rfKey) { const f = list.find(c => c.k === rfKey); rfT = f ? f.t : null; } }
        if (!rfT && list.length) rfT = list[0].t;
        const b = win('sg-reinf', 'FEJLESZTÉS', 'erosites');
        if (!list.length) { b.innerHTML = '<div class="sg-gw-card" style="text-align:center">Nincs nálad fejleszthető fegyver, ruha vagy táska.</div>'; return; }
        const key = targetKey(rfT), it = DB(key); rfKey = key;
        const nk = R().nextKey(itemDatabase, key), nit = DB(nk), n = (it.plus || 0) + 1;
        const cost = R().reinfCostFor(it, n), fx = window.SurvivalSkills ? SurvivalSkills.fxOf(player) : {};
        Object.keys(rfBoost).forEach(k => { if (!cnt(k)) delete rfBoost[k]; });
        const ch = R().reinfChance(it, n, fx, rfBoost), g = R().groupOf(it);
        const s0 = statOf(it), s1 = statOf(nit);
        const val = (k) => (window.SurvivalMarket && SurvivalMarket.baseValue ? SurvivalMarket.baseValue(itemDatabase, k) : null);
        let h = '';
        if (rfLast) h += `<div class="sg-gw-res ${rfLast.ok ? 'ok' : 'no'}">${E(rfLast.text)}</div>`;
        h += `<div class="sg-gw-card"><div class="sg-gw-t">Mit fejlesztesz?</div><div class="sg-rf-items">${list.map(c => `<button class="${JSON.stringify(c.t) === JSON.stringify(rfT) ? 'on' : ''}${c.eq ? ' eq' : ''}" onclick='sgReinfPick(${JSON.stringify(c.t)})'><img src="${img(K().parse(c.k).pre)}" alt="">${badges(DB(c.k))}</button>`).join('')}</div></div>`;
        h += `<div class="sg-gw-card"><div class="sg-rf-arrow"><div><img src="${img(K().parse(key).pre)}" alt="">${badges(it)}</div><b>➜</b><div class="to"><img src="${img(K().parse(key).pre)}" alt="">${badges(nit)}</div></div>
            <div style="text-align:center;font-weight:800;color:#f3c75a;margin-bottom:4px">${E(nit.name)}</div>
            ${s0 && s1 ? `<div class="sg-row"><span>${s0.label}</span><span>${s0.v} ➜ <b>${s1.v}</b>${s1.extra ? ` · ${E(s1.extra)}` : ''}</span></div>` : ''}
            ${val(key) && val(nk) ? `<div class="sg-row"><span>Érték</span><span>${money(val(key))} ➜ <b>${money(val(nk))}</b></span></div>` : ''}</div>`;
        const costTile = (k, need) => { const have = cnt(k); return `<div><div class="ic"><img src="${img(k)}" alt="" title="${E((DB(k) || {}).name || k)}"></div><span class="${have >= need ? 'ok' : 'no'}">${need} / ${have}</span></div>`; };
        h += `<div class="sg-gw-card"><div class="sg-gw-t">Kell hozzá (kell / van)</div><div class="sg-rf-cost">${Object.entries(cost.items).map(([k, v]) => costTile(k, v)).join('')}
            <div><div class="ic" style="font-weight:800;color:#f3c75a;font-size:12px">${money(cost.money)}</div><span class="${(player.money || 0) >= cost.money ? 'ok' : 'no'}">pénz</span></div></div></div>`;
        const skillName = g === 'weapon' ? 'Fegyvermester' : 'Szabómester', bookName = g === 'weapon' ? 'Fegyverkovács Kézikönyv' : 'Szabó- és Bőrösmesterség';
        const sk = window.SurvivalSkills ? (SurvivalSkills.effects(player.skills) || {})[g === 'weapon' ? 'reinfW' : 'reinfA'] || 0 : 0;
        const bk = (ch.skill || 0) - sk;
        h += `<div class="sg-gw-card"><div class="sg-gw-t">Siker esélye</div>
            <div class="sg-rf-ch"><u style="width:${ch.base * 100}%"></u><u class="b" style="left:${ch.base * 100}%;width:${Math.max(0, ch.total - ch.base) * 100}%"></u><span>${pc(ch.total)}</span></div>
            <div class="sg-rf-bo"><span></span><span>Alap esély (+${n}. szint)</span><span>${pc(ch.base)}</span></div>
            <div class="sg-rf-bo${sk ? '' : ' off'}"><span>${sk ? '✓' : ''}</span><span>${skillName} képesség</span>${sk ? `<b>+${pc(sk)}</b>` : '<span>–</span>'}</div>
            <div class="sg-rf-bo${bk > 0.001 ? '' : ' off'}"><span>${bk > 0.001 ? '✓' : ''}</span><span>Könyv: ${bookName}</span>${bk > 0.001 ? `<b>+${pc(bk)}</b>` : '<span>–</span>'}</div>
            ${Object.entries(R().REINF_BOOSTS).map(([k, v]) => { const have = cnt(k); return `<div class="sg-rf-bo${have ? '' : ' off'}"><label><input type="checkbox" ${rfBoost[k] ? 'checked' : ''} ${have ? '' : 'disabled'} onchange="sgReinfBoost('${k}',this.checked)"><span><img src="${img(k)}" alt="" style="vertical-align:middle"> ${E(DB(k).name)} · van ${have}</span><b>+${pc(v)}</b></label></div>`; }).join('')}
            </div>`;
        h += `<button class="sg-gbtn gold" style="width:100%;padding:12px;font-size:15px" onclick="sgReinfGo(this)">FEJLESZTÉS · ${pc(ch.total)}</button>`;
        b.innerHTML = h;
    }
    window.sgReinfPick = function (t) { rfT = t; rfKey = targetKey(t); rfLast = null; renderReinf(); };
    window.sgReinfBoost = function (k, on) { if (on) rfBoost[k] = true; else delete rfBoost[k]; renderReinf(); };
    window.sgReinfGo = function (btn) {
        if (!rfT) return;
        if (!btn.dataset.sure) { btn.dataset.sure = '1'; btn.textContent = 'BIZTOS? KOPPINTS ÚJRA'; setTimeout(() => { if (btn.isConnected) { delete btn.dataset.sure; renderReinf(); } }, 4000); return; }
        btn.disabled = true; btn.textContent = 'FEJLESZTÉS…';
        const at = typeof craftAtNear === 'function' ? craftAtNear() : null;
        socket.emit('reinforce_item', { target: rfT, boosts: rfBoost, ...(at ? { buildingId: at.id } : {}) });
    };

    // ---------- szerver válaszok ----------
    function onSocket() {
        if (typeof socket === 'undefined' || !socket || socket.__sgGear) return false;
        socket.__sgGear = true;
        socket.on('reinf_result', (d) => {
            if (!d) return;
            if (d.success && d.reinf) {
                rfLast = { ok: d.reinf.ok, text: d.message };
                if (d.reinf.ok) { rfKey = d.reinf.key; if (typeof playSound === 'function') playSound('levelup'); } else if (typeof playSound === 'function') playSound('hit');
            } else if (d.message) { rfLast = { ok: false, text: d.message }; }
            if (d.message && typeof logMessage === 'function') logMessage(d.message);
            setTimeout(() => { if (document.getElementById('sg-reinf')) renderReinf(); }, 150);
        });
        socket.on('gear_result', () => { setTimeout(() => { if (document.getElementById('sg-attach')) renderAttach(); }, 150); });
        socket.on('player_state', () => { setTimeout(() => { if (document.getElementById('sg-attach')) renderAttach(); if (document.getElementById('sg-reinf') && !rfLast) renderReinf(); }, 100); });
        return true;
    }
    if (!onSocket()) { const iv = setInterval(() => { if (onSocket()) clearInterval(iv); }, 1000); }

    // ---------- Barkács (műhely) ablak: ERŐSÍTÉS gomb ----------
    if (typeof renderCraftList === 'function') {
        const origC = renderCraftList;
        renderCraftList = function () { // eslint-disable-line no-global-assign
            const r = origC.apply(this, arguments);
            try {
                const list = document.getElementById('crafting-list');
                if (list && typeof craftStation !== 'undefined' && craftStation && craftStation.list && craftStation.list.includes('workshop') && !document.getElementById('sg-rf-entry')) {
                    const d = document.createElement('div'); d.id = 'sg-rf-entry'; d.style.cssText = 'margin:4px 0 8px';
                    d.innerHTML = '<button class="sg-gbtn gold" style="width:100%;padding:11px;font-size:14px" onclick="sgReinfOpen()">FEJLESZTÉS · fegyver, ruha, táska</button>';
                    list.parentNode.insertBefore(d, list);
                } else if ((!craftStation || !craftStation.list || !craftStation.list.includes('workshop')) && document.getElementById('sg-rf-entry')) document.getElementById('sg-rf-entry').remove();
            } catch (e) { }
            return r;
        };
    }
})();
