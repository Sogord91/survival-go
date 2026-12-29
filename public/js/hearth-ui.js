// hearth-ui.js – v0.2: A TŰZHELY ABLAKA (Menedék → Tűzhely → HASZNÁL)
// Begyújtás tüzelővel, több étel egyszerre a tűzön (mindegyiknek saját időzítő sávja), kivétel, sercegés hang.
// Szabályok: public/js/cooking.js · szerver: hearth_light, hearth_collect, craft_item (a tűzhelynél sorba kerül)
let hearthTimer = null;
const hE = (s) => (typeof escapeAttr === 'function' ? escapeAttr(String(s)) : String(s));
const hItem = (k) => (typeof itemDatabase !== 'undefined' && itemDatabase[k]) || null;
const hNow = () => (typeof shelterNow === 'function' ? shelterNow() : Date.now());
const hSh = () => (typeof player !== 'undefined' && player && player.shelter) || null;
const hFmt = (ms) => { const m = Math.max(0, Math.ceil(ms / 60000)); return m >= 60 ? `${Math.floor(m / 60)} ó ${m % 60} p` : `${m} p`; };
const hImg = (k) => { const it = hItem(k); return `/images/items/${(it && it.img) || k}.webp`; };

function hearthModal() {
    let m = document.getElementById('hearth-modal');
    if (m) return m;
    document.body.insertAdjacentHTML('beforeend', `<div id="hearth-modal" class="fixed inset-0 modal hidden flex items-center justify-center p-3 z-[3000]">
        <div class="hud-panel w-full max-w-md rounded-2xl p-4 flex flex-col max-h-[90vh] clipped-panel shadow-2xl">
            <div class="flex justify-between items-center mb-1"><h2 class="text-sm font-bold text-emerald-400 tracking-wider">TŰZHELY</h2>
            <button onclick="closeHearth()" class="text-emerald-500 text-lg font-bold">✕</button></div>
            <div id="hearth-body" class="overflow-y-auto pr-1 flex-1" style="min-height:0"></div></div></div>`);
    if (!document.getElementById('hearth-css')) document.head.insertAdjacentHTML('beforeend', `<style id="hearth-css">
        .ht-fire{display:flex;align-items:center;gap:10px;padding:10px;background:rgba(0,0,0,.3);border:1px solid rgba(21,23,15,.9);margin-bottom:8px}
        .ht-flame{width:44px;height:44px;border-radius:50%;background:radial-gradient(circle at 50% 70%,#ffd36b,#e0702a 45%,#5a2210 75%,transparent 76%);flex:none}
        .ht-flame.off{background:radial-gradient(circle,#3a3a33,#1c1d17 70%,transparent 71%)}
        .ht-flame.on{animation:htFlick 1.1s infinite alternate}
        @keyframes htFlick{0%{transform:scale(1);filter:brightness(1)}50%{transform:scale(1.06) translateY(-1px);filter:brightness(1.15)}100%{transform:scale(.97);filter:brightness(.92)}}
        .ht-fire b{display:block;font:800 15px var(--sg-font);color:var(--sg-thread)}.ht-fire span{font:500 13px var(--sg-font);color:#8f8a7a}
        .ht-h{font:800 12px var(--sg-font);letter-spacing:.14em;color:var(--sg-gold);margin:12px 2px 4px}
        .ht-row{display:flex;align-items:center;gap:8px;padding:6px;margin:4px 0;background:rgba(0,0,0,.28);border:1px solid rgba(21,23,15,.9)}
        .ht-row img{width:38px;height:38px;object-fit:contain;flex:none}.ht-row .t{flex:1;min-width:0}
        .ht-row .n{font:700 14px var(--sg-font);color:var(--sg-thread);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .ht-bar{position:relative;height:14px;margin-top:4px;background:#1b1c15;border:1px solid #0b0c08}
        .ht-bar i{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(90deg,#8f6a1c,#d9a53a);transition:width 1s linear}
        .ht-bar.done i{background:#59652f}.ht-bar span{position:absolute;inset:0;text-align:center;font:800 10px/14px var(--sg-font);color:#fff;letter-spacing:.06em}
        .ht-btn{padding:7px 10px;border:2px solid #0b0c08;border-radius:6px;background:#59652f;color:#fff;font:800 12px var(--sg-font);flex:none}
        .ht-btn.gold{background:linear-gradient(#c79a35,#8f6a1c);color:#1b1305}.ht-btn:disabled{opacity:.4}
        .ht-big{display:block;width:100%;margin-top:6px;padding:11px;border-radius:8px;border:2px solid #0b0c08;font:800 14px var(--sg-font);letter-spacing:.06em;background:linear-gradient(#c79a35,#8f6a1c);color:#1b1305}
        .ht-note{font:500 13px/1.35 var(--sg-font);color:#8f8a7a;margin:6px 2px}
    </style>`);
    return document.getElementById('hearth-modal');
}
function openHearth() { hearthModal().classList.remove('hidden'); hearthRender(); clearInterval(hearthTimer); hearthTimer = setInterval(hearthRender, 1000); }
function closeHearth() { const m = document.getElementById('hearth-modal'); if (m) m.classList.add('hidden'); clearInterval(hearthTimer); hearthTimer = null; hearthSizzle(false); }

// mennyi van egy tárgyból nálad és a menedék raktárában
function hHave(k) {
    const sh = hSh(), inv = ((player && player.inventory) || []).filter(s => s.key === k).reduce((a, s) => a + s.count, 0);
    const st = sh && window.SurvivalShelter && SurvivalShelter.allLists ? SurvivalShelter.allLists(sh).flat().filter(s => s && s.key === k).reduce((a, s) => a + s.count, 0) : 0;
    return inv + st;
}
function hearthRecipes() {
    const list = (typeof craftingRecipes !== 'undefined' ? craftingRecipes : []).filter(r => r.fire && !r.station && !r.event && (!r.bp || ((player && player.blueprints) || []).includes(r.bp)));
    const waters = (window.RecipeTools && RecipeTools.WATER_SOURCES) || [];
    const free = (C => C ? C.HEARTH_FREE_MATS : [])(window.SurvivalCooking);
    const okMats = (r) => Object.entries(r.req || {}).every(([k, n]) => free.includes(k) || hHave(k) >= n) && (!r.water || waters.some(k => hHave(k) >= r.water + ((r.req || {})[k] || 0)));
    const C = window.SurvivalCooking, opts = (e) => (window.RecipeTools ? RecipeTools.toolOptions(e) : (Array.isArray(e) ? e : [e]));
    const eq = Object.values((player && player.equipment) || {});
    const okTools = (r) => (r.tools || []).every(e => { const o = opts(e); return o.some(k => C.HEARTH_TOOLS.includes(k)) || o.some(k => hHave(k) > 0 || eq.includes(k)); });
    return list.filter(r => okMats(r) && okTools(r)).sort((a, b) => ((a.cat === 'Konyha') ? 0 : 1) - ((b.cat === 'Konyha') ? 0 : 1) || a.name.localeCompare(b.name, 'hu'));
}
function hearthRender() {
    const b = document.getElementById('hearth-body'); if (!b) return;
    const sh = hSh(), C = window.SurvivalCooking;
    if (!sh || !C) { b.innerHTML = '<p class="ht-note">Nincs menedéked.</p>'; return; }
    const now = hNow(), ck = sh.cook || {}, left = C.fireLeft(ck, now), q = ck.q || [];
    const near = typeof shelterNear === 'function' ? shelterNear(sh) : true;
    let h = `<div class="ht-fire"><div class="ht-flame ${left ? 'on' : 'off'}"></div><div style="flex:1"><b>${left ? 'Ég a tűz' : 'Hideg a tűzhely'}</b>
        <span>${left ? `Még ${hFmt(left)} ég. Közben bármikor feltehetsz rá ételt.` : 'Gyújtsd be tüzelővel: gyufa nem kell hozzá.'}</span></div></div>`;
    const fuels = C.FUEL.filter(([k, n]) => hHave(k) >= n);
    if (left < (C.FIRE_MAX_MIN - 30) * 60000) {
        h += fuels.length ? `<div style="display:flex;flex-wrap:wrap;gap:6px">${fuels.slice(0, 3).map(([k, n, min]) => `<button class="ht-btn gold" ${near ? '' : 'disabled'} onclick="socket.emit('hearth_light',{fuel:'${k}'})">${left ? 'MEGRAK' : 'BEGYÚJT'}: ${n > 1 ? n + ' ' : ''}${hE((hItem(k) || {}).name || k)} · ${min >= 60 ? (min / 60) + ' óra' : min + ' p'}</button>`).join('')}</div>`
            : `<div class="ht-note">Nincs tüzelőd. Jó hozzá: tűzifa (rönkből hasítva), faszén, raklap, deszka, rétegelt lemez vagy 3 faág.</div>`;
    }
    h += `<div class="ht-h">A TŰZÖN (${q.length}/${C.QUEUE_MAX})</div>`;
    if (!q.length) h += '<div class="ht-note">Üres. Tegyél fel valamit lent: több étel is főhet egyszerre, mindegyik a saját idejével.</div>';
    let ready = 0;
    q.forEach(e => {
        const tot = Math.max(1, e.ready - e.start), pct = Math.min(100, (now - e.start) / tot * 100), done = now >= e.ready; if (done) ready++;
        h += `<div class="ht-row"><img src="${hImg(e.res)}" alt="" onerror="this.src='/images/icons/cardboard-box.webp'"><div class="t"><div class="n">${hE((hItem(e.res) || {}).name || e.res)}${e.n > 1 ? ` ×${e.n}` : ''}</div>
            <div class="ht-bar${done ? ' done' : ''}"><i style="width:${pct}%"></i><span>${done ? 'KÉSZ' : hFmt(e.ready - now)}</span></div></div></div>`;
    });
    if (ready) h += `<button class="ht-big" ${near ? '' : 'disabled'} onclick="socket.emit('hearth_collect')">KIVESZEM, AMI KÉSZ (${ready})</button>`;
    if (!near) h += '<div class="ht-note">A menedékednél kell lenned, hogy főzz vagy kivedd az ételt. Távolról is látod, mi rotyog.</div>';
    const rs = left && q.length < C.QUEUE_MAX ? hearthRecipes() : [];
    if (left && q.length < C.QUEUE_MAX) {
        h += `<div class="ht-h">MIT TEGYEK FEL?</div>`;
        h += rs.length ? rs.slice(0, 30).map(r => `<div class="ht-row"><img src="${hImg(r.result || r.key)}" alt="" onerror="this.src='/images/icons/cardboard-box.webp'"><div class="t"><div class="n">${hE(r.name)}</div>
            <div class="ht-note" style="margin:1px 0">${C.cookMinutes(r)} perc · ${Object.entries(r.req || {}).filter(([k]) => !C.HEARTH_FREE_MATS.includes(k)).map(([k, n]) => `${n} ${hE((hItem(k) || {}).name || k)}`).join(', ')}${r.water ? `, ${r.water} víz` : ''}</div></div>
            <button class="ht-btn" ${near ? '' : 'disabled'} onclick="socket.emit('craft_item',{recipeKey:'${r.key}'})">FELTESZ</button></div>`).join('')
            : '<div class="ht-note">Nincs nálad (vagy a raktárban) olyan alapanyag, amiből most főzni tudnál. Hagyma, krumpli, pirospaprika, zsír a házak konyhájában és kamrájában akad.</div>';
    }
    b.innerHTML = h;
    hearthSizzle(!!left && q.some(e => now < e.ready));
}

// Sercegés: szűrt zaj halk pattogással, amíg nyitva az ablak és fő valami
let hzNodes = null;
function hearthSizzle(on) {
    try {
        if (!on) { if (hzNodes) { hzNodes.g.gain.setTargetAtTime(0, hzNodes.ctx.currentTime, 0.2); const n = hzNodes; hzNodes = null; setTimeout(() => { try { n.src.stop(); clearInterval(n.pop); } catch (e) { } }, 600); } return; }
        if (hzNodes) return;
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
        const ctx = (typeof audioCtx !== 'undefined' && audioCtx) || (window.__hzCtx = window.__hzCtx || new AC());
        const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (Math.random() < 0.985 ? 0.35 : 1);
        const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3200; bp.Q.value = 0.7;
        const g = ctx.createGain(); g.gain.value = 0;
        src.connect(bp); bp.connect(g); g.connect((window.sgSfxOut && window.sgSfxOut()) || ctx.destination);
        src.start(); g.gain.setTargetAtTime(0.05, ctx.currentTime, 0.4);
        const pop = setInterval(() => { if (!hzNodes) return; const t = ctx.currentTime; g.gain.setValueAtTime(0.05 + Math.random() * 0.06, t); g.gain.setTargetAtTime(0.05, t + 0.03, 0.05); }, 380);
        hzNodes = { ctx, src, g, pop };
    } catch (e) { hzNodes = null; }
}
if (typeof socket !== 'undefined' && socket) socket.on('craft_result', (d) => { if (d && d.success && d.queued) { if (typeof showToast === 'function') showToast(d.message); hearthRender(); } });
