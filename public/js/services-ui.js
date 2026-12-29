// services-ui.js – PÉNZES SZOLGÁLTATÁSOK, REJTEKHELY, TÁROLÓK (v0.1.60). A szerver oldala: services.js
(function () {
    const E = (s) => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const J = (s) => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const ft = (u) => window.SurvivalMoney.ftx(u);
    const item = (k) => (typeof itemDatabase !== 'undefined' && itemDatabase[k]) || null;
    const tile = (k) => { const it = item(k); return typeof tileIconHtml === 'function' && it ? tileIconHtml(it) : '<span class="tile-emoji">📦</span>'; };
    const toast = (m) => { if (!m) return; if (typeof showToast === 'function') showToast(m); else if (typeof logMessage === 'function') logMessage(m); };
    const BTN = 'flex-1 bg-gray-800 text-white py-2.5 rounded-lg text-xs font-bold';
    const ROWBTN = 'shrink-0 bg-emerald-800 hover:bg-emerald-700 border border-emerald-500/60 text-emerald-100 px-3 py-1.5 rounded-lg text-[11px] font-bold';
    // az árak (egységben, a szerverrel egyezően: services.js S)
    const P = { GYM: 150, PUB: 20, MOTEL: 50, INTEL: 100, AD: 50, INS: 120, LOTTO: 10, REFINE: [100, 250, 500], REFINE_REQ: [{ metal_scrap: 3, machine_oil: 1 }, { metal_scrap: 6, machine_oil: 1, duct_tape: 1 }, { metal_scrap: 10, machine_oil: 2, steel_plate: 1 }] };

    function modal() {
        let m = document.getElementById('sv-modal');
        if (!m) {
            m = document.createElement('div');
            m.id = 'sv-modal';
            m.className = 'fixed inset-0 modal hidden flex items-center justify-center p-4 z-[3360]';
            m.innerHTML = '<div class="hud-panel w-full max-w-sm rounded-2xl p-5 flex flex-col max-h-[88vh] shadow-2xl clipped-panel border-amber-500/70 mk-card"><div id="sv-body" class="flex flex-col min-h-0 overflow-y-auto"></div></div>';
            m.addEventListener('click', (e) => { if (e.target === m) svClose(); });
            document.body.appendChild(m);
        }
        return m;
    }
    let cur = null;
    function show(kind, html) { cur = kind; const m = modal(); document.getElementById('sv-body').innerHTML = html; m.classList.remove('hidden'); }
    window.svClose = function () { cur = null; const m = document.getElementById('sv-modal'); if (m) m.classList.add('hidden'); };
    const head = (icon, title, sub) => `<div class="flex justify-between items-start mb-2 border-b border-amber-500/30 pb-2">
        <div class="min-w-0"><h2 class="text-sm font-bold text-amber-300 tracking-wider">${icon} ${E(title)}</h2>${sub ? `<div class="text-[11px] text-emerald-300/80 truncate">${E(sub)}</div>` : ''}</div>
        <button onclick="svClose()" class="sg-hub-x shrink-0 ml-2" style="margin-right:6px" aria-label="Bezár">✕</button></div>`;
    const row = (k, title, info, btn) => `<div class="flex items-center gap-3 p-2 rounded-xl bg-black/30 border border-emerald-800/60">
        ${k ? `<div class="inv-tile shrink-0" style="width:2.75rem">${tile(k)}</div>` : ''}
        <div class="flex-1 min-w-0"><div class="text-xs font-bold text-white truncate">${title}</div><div class="text-[10px] text-emerald-400/80">${info}</div></div>${btn || ''}</div>`;
    const offer = (icon, title, info, label, js) => row(null, `${icon} ${title}`, info, `<button class="${ROWBTN}" onclick="${js}">${label}</button>`);
    const close = `<div class="flex gap-2 mt-3"><button class="${BTN}" onclick="svClose()">Bezár</button></div>`;
    const bid = (b) => J(b.id);
    const left = (until) => { const ms = until - Date.now(); return ms > 3600000 ? `${Math.round(ms / 3600000)} óra` : `${Math.max(1, Math.round(ms / 60000))} perc`; };

    socket.on('service_result', (d) => { if (!d) return; toast(d.error || d.message); if (d.intel) showIntel(d.intel); if (cur === 'workshop' && window.__svB) openWorkshopServices(window.__svB); });

    // ---------- EDZŐTEREM ----------
    window.openGym = function (b) {
        const on = (player.gymPass || 0) > Date.now();
        show('gym', `${head('💪', 'EDZŐTEREM', b.name || '')}
            <div class="flex flex-col gap-2">
            ${offer('💪', 'Edzés', 'Egy perc itt, a teherbírásod nő.', 'Edzek', `svClose();trainStart(window.__svB)`)}
            ${offer('🎫', 'Napi bérlet', on ? `Érvényes még ${left(player.gymPass)}: 2 óra pihenő az edzések között.` : `24 órán át 2 óra pihenő a 4 helyett · ${ft(P.GYM)}`, on ? 'Hosszabbít' : 'Megveszem', `socket.emit('gym_pass',{buildingId:'${bid(b)}'})`)}
            </div>${close}`);
        window.__svB = b;
    };

    // ---------- MŰHELYES (finomítás, felújítás) ----------
    window.openWorkshopServices = function (b) {
        window.__svB = b;
        const eq = player.equipment || {}, ref = player.refine || {};
        const guns = ['weapon', 'secondary', 'melee'].filter(s => eq[s] && item(eq[s]));
        const refineRows = guns.map(s => {
            const k = eq[s], lvl = ref[s] && ref[s].key === k ? ref[s].lvl : 0;
            if (lvl >= 3) return row(k, E(item(k).name), 'Már a legjobban be van állítva (+15%).');
            const req = Object.entries(P.REFINE_REQ[lvl]).map(([rk, n]) => `${n}× ${E((item(rk) || {}).name || rk)}`).join(', ');
            return row(k, E(item(k).name) + (lvl ? ` (+${lvl * 5}%)` : ''), `+5% sebzés · ${ft(P.REFINE[lvl])} + ${req}`, `<button class="${ROWBTN}" onclick="socket.emit('weapon_refine',{buildingId:'${bid(b)}',slot:'${s}'})">Finomít</button>`);
        }).join('') || '<div class="text-[11px] text-emerald-300/80">Nincs felvett fegyvered.</div>';
        const worn = [];
        Object.entries(eq).forEach(([s, k]) => { const it = k && item(k); const d = player.equipmentDur && player.equipmentDur[s]; if (it && it.durability && d !== undefined && d !== null && d < it.durability) worn.push({ k, d, max: it.durability, js: `socket.emit('item_renovate',{buildingId:'${bid(b)}',source:'eq',slot:'${s}'})` }); });
        (player.inventory || []).forEach((sl, i) => { const it = item(sl.key); if (it && it.durability && it.wear && sl.dur !== undefined && sl.dur < it.durability) worn.push({ k: sl.key, d: sl.dur, max: it.durability, js: `socket.emit('item_renovate',{buildingId:'${bid(b)}',source:'inv',index:${i}})` }); });
        const renoRows = worn.slice(0, 20).map(w => row(w.k, E(item(w.k).name), `${Math.round(w.d)}/${w.max} → ${w.max}/${w.max}`, `<button class="${ROWBTN}" onclick="${w.js}">Felújít</button>`)).join('') || '<div class="text-[11px] text-emerald-300/80">Nincs kopott felszerelésed.</div>';
        show('workshop', `${head('🔨', 'MŰHELYES', b.name || '')}
            <div class="mk-sub">FEGYVERFINOMÍTÁS <small>fokonként +5% sebzés, legfeljebb háromszor</small></div>
            <div class="flex flex-col gap-2 mb-2">${refineRows}</div>
            <div class="mk-sub">FELÚJÍTÁS <small>teljes tartósság, a tárgy értékének feléért</small></div>
            <div class="flex flex-col gap-2 overflow-y-auto pr-1 mk-list">${renoRows}</div>${close}`);
    };

    // ---------- KOCSMA ----------
    window.openPub = function (b) {
        window.__svB = b;
        const on = (player.pubUntil || 0) > Date.now();
        show('pub', `${head('🍺', 'KOCSMA', b.name || '')}
            <div class="flex flex-col gap-2">
            ${offer('🍺', 'Egy kör', on ? `Még ${left(player.pubUntil)}-ig hat: fele annyit fáradsz.` : `+10% energia most, és 1 óráig fele annyit fáradsz · ${ft(P.PUB)}`, 'Kérek', `socket.emit('pub_drink',{buildingId:'${bid(b)}'})`)}
            ${offer('🕵', 'Hírszerző', `A csapos súg egy közeli ritka épületet, ahol 24 óráig egy Zóna láda vár · ${ft(P.INTEL)}`, 'Fizetek', `socket.emit('pub_intel',{buildingId:'${bid(b)}'})`)}
            </div>${close}`);
    };
    // ---------- MOTEL ----------
    window.openMotel = function (b) {
        window.__svB = b;
        const wait = (player.motelAt || 0) + 6 * 3600000 - Date.now();
        show('motel', `${head('🛏', 'SZOBA', b.name || '')}
            <div class="flex flex-col gap-2">
            ${offer('🛏', 'Egy éjszaka', wait > 0 ? `Még nem vagy álmos (${left(Date.now() + wait)} múlva).` : `Teljesen kipihened magad · ${ft(P.MOTEL)}`, 'Kiveszem', `socket.emit('motel_rest',{buildingId:'${bid(b)}'})`)}
            </div>${close}`);
    };

    // ---------- HÍRSZERZŐ TIPP A TÉRKÉPEN ----------
    let intelLayer = null;
    function showIntel(it) {
        if (typeof map === 'undefined' || !map || typeof L === 'undefined' || !it || !it.lat) return;
        if (intelLayer) { try { map.removeLayer(intelLayer); } catch (e) { /* */ } }
        intelLayer = L.circle([it.lat, it.lng], { radius: 60, color: '#e9c45a', weight: 3, dashArray: '6 6', fillColor: '#e9c45a', fillOpacity: 0.15, interactive: false }).addTo(map);
    }
    window.intelRefresh = function () {
        const it = player && player.intel;
        if (it && it.until > Date.now()) showIntel(it);
        else if (intelLayer && typeof map !== 'undefined') { try { map.removeLayer(intelLayer); } catch (e) { /* */ } intelLayer = null; }
    };

    // ---------- RÁDIÓHIRDETÉS ----------
    window.radioAdvert = function () {
        const t = prompt(`Rádióhirdetés az országos csatornán (${ft(P.AD)}). Mit hirdetsz?`, '');
        if (t && t.trim().length >= 3) socket.emit('radio_ad', { text: t.trim() });
    };

    // ---------- BANK: biztosítás, lottó ----------
    let lotto = null, lottoB = '', lottoSel = [];
    window.lottoN = 1; // gépi szelvények száma (v0.1.74, v0.1.136)
    const lotRefresh = () => { const el = document.getElementById('sv-lotto'); if (el) el.innerHTML = lottoHtml(); };
    window.svLotto = function (v) {
        const max = lotto ? Math.max(1, lotto.max - lotto.mine) : 50;
        lottoN = Math.max(1, Math.min(max, Math.floor(Number(v)) || 1));
        const g = document.getElementById('sv-lq-go');
        if (g) g.textContent = lotto && lotto.v === 2 ? `${lottoN} GÉPI SZELVÉNY · ${ft(P.LOTTO * lottoN)}` : `${lottoN} szelvény · ${ft(P.LOTTO * lottoN)}`;
    };
    // v0.1.136: számhúzásos lottó – 4 szám a 20-ból
    window.lotPick = function (n) {
        const k = (lotto && lotto.pick) || 4;
        if (lottoSel.includes(n)) lottoSel = lottoSel.filter(x => x !== n); else if (lottoSel.length < k) lottoSel.push(n);
        lotRefresh();
    };
    window.lotQuick = function () {
        const k = (lotto && lotto.pick) || 4, m = (lotto && lotto.nums) || 20; lottoSel = [];
        while (lottoSel.length < k) { const x = 1 + Math.floor(Math.random() * m); if (!lottoSel.includes(x)) lottoSel.push(x); }
        lotRefresh();
    };
    window.lotSend = function () {
        if (!lotto || lottoSel.length !== lotto.pick) return;
        socket.emit('lotto_buy', { buildingId: lottoB, picks: [lottoSel.slice().sort((a, b) => a - b)] }); lottoSel = [];
    };
    window.lotBulkOld = function () { socket.emit('lotto_buy', { buildingId: lottoB, count: lottoN }); };
    window.lotBulk = function () { socket.emit('lotto_buy', { buildingId: lottoB, quick: lottoN }); };
    socket.on('lotto_state', (d) => { lotto = d; lotRefresh(); });
    const balls = (nums, hit) => nums.map(n => `<i class="lt-ball${hit && hit.includes(n) ? ' hit' : ''}">${n}</i>`).join('');
    function lottoHtml() {
        if (!lotto) return '<div class="text-[11px] text-emerald-300/80">Betöltés…</div>';
        const when = new Date(lotto.drawAt).toLocaleString('hu-HU', { timeZone: 'Europe/Budapest', weekday: 'long', hour: '2-digit', minute: '2-digit' });
        if (lotto.v !== 2) return `<div class="text-[11px] text-emerald-300/90 mb-1">Nyeremény most: <b style="color:#e9c45a">${ft(lotto.pot)}</b> · ${lotto.total} szelvény · húzás: ${E(when)}<br>A te szelvényeid: <b>${lotto.mine}</b> / ${lotto.max}</div>
            <div class="sv-lq"><span>Szelvény</span><input id="sv-lq-n" class="tr-num" type="number" inputmode="numeric" min="1" value="${lottoN}" oninput="svLotto(this.value)" onfocus="this.select()" onblur="this.value=lottoN"></div>
            <button id="sv-lq-go" class="w-full bg-amber-700 text-white py-2 rounded-lg text-xs font-bold" onclick="lotBulkOld()">${lottoN} szelvény · ${ft(P.LOTTO * lottoN)}</button>`;
        const left = Math.max(0, lotto.max - lotto.mine), k = lotto.pick;
        const L = lotto.last;
        const lastH = L && L.nums ? `<div class="lt-last"><small>MÚLT HETI NYERŐSZÁMOK</small><div class="lt-balls">${balls(L.nums)}</div>
                <small>${L.h4 ? `Telitalálat: ${E(L.winners.join(', '))} (${ft(L.jackpot)})` : 'Telitalálat nem volt, a főnyeremény továbbment.'} · 3 találat: ${L.h3} · 2 találat: ${L.h2}</small>
                ${!L.mine && L.played ? `<b class="lt-won" style="color:#c8bfa6">Te nem nyertél: ${L.played.n} szelvényed volt, a legjobb ${L.played.best} találatos.</b>` : ''}
                ${L.mine ? `<b class="lt-won">Te nyertél: ${ft(L.mine.won)} (${[L.mine.h4 ? `${L.mine.h4}× telitalálat` : '', L.mine.h3 ? `${L.mine.h3}× 3 találat` : '', L.mine.h2 ? `${L.mine.h2}× 2 találat` : ''].filter(Boolean).join(', ')})</b>` : ''}</div>` : '';
        const grid = Array.from({ length: lotto.nums }, (_, i) => i + 1).map(n => `<button class="lt-n${lottoSel.includes(n) ? ' on' : ''}" onclick="lotPick(${n})">${n}</button>`).join('');
        const mine = (lotto.tickets || []);
        const mineH = mine.length ? `<div class="lt-mine"><small>A TE SZELVÉNYEID (${mine.length} / ${lotto.max})</small>${mine.slice(-12).reverse().map(t => `<div class="lt-tk">${t.join(' · ')}</div>`).join('')}${mine.length > 12 ? `<small>és még ${mine.length - 12} szelvény</small>` : ''}</div>` : '';
        return `<div class="lt-jp"><small>FŐNYEREMÉNY</small><b>${ft(lotto.pot)}</b><small>húzás: ${E(when)} · a héten ${lotto.total} szelvény</small></div>
            <div class="lt-rules">Jelölj meg ${k} számot 1 és ${lotto.nums} között. <b>2 találat:</b> ${ft(lotto.p2)} vissza · <b>3 találat:</b> ${ft(lotto.p3)} · <b>${k} találat:</b> a főnyeremény. Ha senki nem talál el mindet, a főnyeremény a következő hétre nő.</div>
            ${left ? `<div class="lt-grid">${grid}</div>
            <div class="lt-go"><button class="q" onclick="lotQuick()">GÉPI TIPP</button><button class="ok" ${lottoSel.length === k ? '' : 'disabled'} onclick="lotSend()">${lottoSel.length === k ? `FELADOM · ${ft(P.LOTTO)}` : `MÉG ${k - lottoSel.length} SZÁM`}</button></div>
            <div class="sv-lq"><span>Több gépi szelvény</span><input id="sv-lq-n" class="tr-num" type="number" inputmode="numeric" min="1" max="${left}" value="${Math.min(lottoN, left)}" oninput="svLotto(this.value)" onfocus="this.select()" onblur="this.value=lottoN"></div>
            <button id="sv-lq-go" class="lt-bulk" onclick="lotBulk()">${Math.min(lottoN, left)} GÉPI SZELVÉNY · ${ft(P.LOTTO * Math.min(lottoN, left))}</button>`
            : `<div class="lt-rules"><b>Ezen a héten már feladtad mind a ${lotto.max} szelvényt.</b></div>`}
            ${mineH}${lastH}`;
    }
    window.bankExtrasHtml = function (b) {
        lottoB = b; socket.emit('lotto_state');
        const ins = (player.insuredUntil || 0) > Date.now();
        return `<div class="mk-sub" style="margin-top:10px">BIZTOSÍTÁS</div>
            ${offer('🛡', ins ? `Érvényes még ${left(player.insuredUntil)}` : 'Heti biztosítás', `Ha meghalsz, a legjobb fegyvered megmarad (ha nincs fegyvered, a legértékesebb felvett tárgyad) · ${ft(P.INS)} / hét`, ins ? 'Hosszabbít' : 'Megkötöm', `socket.emit('insurance_buy',{buildingId:'${J(b)}'})`)}
            <div class="mk-sub" style="margin-top:10px">ZÓNA LOTTÓ <small>4 szám a 20-ból, hetente</small></div>
            <div id="sv-lotto">${lottoHtml()}</div>`;
    };

    // ---------- TÁROLÓ BEÉPÍTÉSE, REJTEKHELY ELÁSÁSA (a tárgy lapjáról) ----------
    window.placeStorage = function (key) { socket.emit('shelter_place_storage', { key }); };
    window.placeSafehouse = function () { // v0.1.169
        if (!confirm('Itt rendezed be a rejtekházadat? Legalább 1 km-re kell lennie a menedékedtől, és csak 3 nap múlva helyezheted át.')) return;
        const n = prompt('Adj nevet a rejtekháznak (csak te látod), pl. Nyaraló:', 'Rejtekház');
        if (n === null) return;
        socket.emit('safehouse_place', { name: n.trim() });
    };
    window.buryHideout = function () {
        const n = prompt('Adj nevet a rejtekhelynek (csak te látod):', '');
        if (n === null) return;
        socket.emit('hideout_place', { name: n.trim() });
    };

    // ---------- VÁLASZTÓ ABLAK (v0.1.136): a böngésző „írd be: 1 vagy 2” ablaka helyett rendes gombok ----------
    // opts: { title, text, options: [{ label, sub, value, off }], onPick(value) }
    window.sgChoose = function (opts) {
        const old = document.getElementById('sg-choose'); if (old) old.remove();
        const d = document.createElement('div'); d.id = 'sg-choose'; d.className = 'ts-pick-veil';
        d.innerHTML = `<div class="ts-pick"><div class="ts-pick-h"><div><b>${E(opts.title || '')}</b>${opts.text ? `<small>${E(opts.text)}</small>` : ''}</div></div>
            <div class="sg-ch-opts">${(opts.options || []).map((o, i) => `<button class="sg-ch-o${o.off ? ' off' : ''}" data-i="${i}"${o.off ? ' disabled' : ''}><b>${E(o.label)}</b>${o.sub ? `<small>${E(o.sub)}</small>` : ''}</button>`).join('')}</div>
            <div class="ts-pick-go one"><button class="x">MÉGSE</button></div></div>`;
        d.addEventListener('click', (e) => {
            const b = e.target.closest('button');
            if (e.target === d || (b && b.classList.contains('x'))) { d.remove(); return; }
            if (b && b.dataset.i != null && !b.disabled) { const o = opts.options[Number(b.dataset.i)]; d.remove(); if (opts.onPick) opts.onPick(o.value); }
        });
        document.body.appendChild(d);
    };

    // ---------- DARABSZÁM VÁLASZTÓ (v0.1.83): halomnál megkérdezi, mennyit ----------
    // v0.1.196: tartósságcsík a rejtekhely és a csapatraktár csempéin is
    window.sgDurH = (x) => (x && typeof tileDurabilityHtml === 'function' && window.itemDatabase && itemDatabase[x.key] ? tileDurabilityHtml(x, itemDatabase[x.key]) : '');
    window.tsPick = function (mode, idx, key, max, unit) { // unit: darabár érdemben (kivételnél, v0.1.136)
        // v0.1.136: a menedék raktára is ezt használja (sh_put / sh_take)
        const hd = mode === 'hide_put' || mode === 'hide_take'; // v0.1.193: rejtekhely
        if (hd) mode = mode === 'hide_put' ? 'sh_put' : 'sh_take';
        const sh = mode === 'sh_put' || mode === 'sh_take', od = mode === 'order'; // order: csapatbolt utánrendelés (Ft a kasszából)
        const bank = od ? ((tsLast && tsLast.shop && tsLast.shop.bank) || 0) : 0;
        const ev = hd ? (mode === 'sh_put' ? 'hideout_put' : 'hideout_take') : od ? 'team_shop_order' : sh ? (mode === 'sh_put' ? 'shelter_deposit' : 'shelter_withdraw') : (mode === 'put' ? 'team_stash_put' : 'team_stash_take');
        const ask = hd ? (mode === 'sh_put' ? 'Mennyit rejtesz el?' : 'Mennyit veszel ki?') : sh ? (mode === 'sh_put' ? 'Mennyit teszel a raktárba?' : 'Mennyit veszel ki?') : (mode === 'put' ? 'Mennyit ajánlasz fel a csapatnak?' : 'Mennyit veszel ki?');
        const far = mode === 'take' && tsLast && !tsLast.base; // v0.1.254: nem a központnál: futár vagy elsőbbségi
        const fee = far ? ft(tsLast.expressFee || 30) : '';
        const go = far ? 'FUTÁRRAL' : od ? 'MEGRENDELEM' : sh ? (mode === 'sh_put' ? (hd ? 'ELREJTEM' : 'BETESZEM') : 'KIVESZEM') : (mode === 'put' ? 'FELAJÁNLOM' : 'KIVESZEM');
        const cost = (k) => od ? ` · ${ft(unit * k)}` : (unit ? ` · ${Math.ceil(unit * k)} ÉRDEM` : '');
        let n = od ? Math.min(max, Math.max(1, Math.floor(bank / unit) || 1)) : max; // v0.1.88: egy darabnál is felugrik a lap (név, leírás), és csak a gombra veszi ki / teszi be
        const old = document.getElementById('ts-pick'); if (old) old.remove();
        const d = document.createElement('div'); d.id = 'ts-pick'; d.className = 'ts-pick-veil';
        const draw = () => {
            d.innerHTML = `<div class="ts-pick"><div class="ts-pick-h"><span class="ts-pick-ic">${tile(key)}</span><div><b>${E((item(key) || {}).name || key)}</b><small>${od ? `Hány adagot rendelsz utána? Adagonként ${ft(unit)} a csapatkasszából (a kasszában: ${ft(bank)}). A héten még legfeljebb ${max} adag.` : max > 1 ? `${ask} (van: ${max})` : (mode === 'put' ? 'Felajánlod a csapatnak?' : 'Kiveszed a csapatboltból (érdemért)?')}</small></div></div>
                ${max > 1 || od ? `<div class="ts-pick-row one"><input type="number" min="1" max="${max}" value="${n}" inputmode="numeric" enterkeyhint="done"><span>/ ${max} db</span></div>` : ''}
                <button class="ts-pick-info">ⓘ MI EZ? (leírás, hol szerezhető)</button>
                ${far ? `<small class="ts-far">Nem a csapat központjánál vagy: futár hozza kb. ${tsLast.courierText || '1 óra'} múlva, vagy elsőbbségivel azonnal megkapod (${fee}).</small>` : ''}
                <div class="ts-pick-go"><button class="x">MÉGSE</button><button class="ok">${go} (${n})${cost(n)}</button></div>${far ? `<div class="ts-pick-go one"><button class="ok exp">ELSŐBBSÉGI, AZONNAL · ${fee}</button></div>` : ''}</div>`;
        };
        // v0.1.136: a darabszám változásakor csak a szám és a gomb felirata frissül (az ablak nem ugrik fel újra)
        const set = (v) => { n = Math.max(1, Math.min(max, Math.floor(Number(v)) || 1));
            const inp = d.querySelector('.ts-pick-row input'); if (inp && document.activeElement !== inp) inp.value = n;
            const ok = d.querySelector('.ts-pick-go .ok:not(.exp)'); if (ok) ok.textContent = `${go} (${n})${cost(n)}`; };
        d.addEventListener('click', (e) => {
            const b = e.target.closest('button');
            if (e.target === d || (b && b.classList.contains('x'))) { d.remove(); return; }
            if (b && b.classList.contains('ts-pick-info')) { if (typeof openItemInfo === 'function') openItemInfo(key); return; }
            if (!b) return;
            if (b.dataset.d) set(n + Number(b.dataset.d));
            else if (b.dataset.s) set(b.dataset.s);
            else if (b.classList.contains('ok')) { socket.emit(ev, hd ? { id: window.__hideId, idx, key, count: n } : od ? { key, count: n } : sh ? { index: idx, count: n, bin: typeof shelterActBin !== 'undefined' ? shelterActBin : (typeof shelterBin !== 'undefined' ? shelterBin : 'stash'), key } : { idx, key, count: n, express: b.classList.contains('exp') }); d.remove(); }
        });
        d.addEventListener('change', (e) => { if (e.target.tagName === 'INPUT') { set(e.target.value); e.target.value = n; } });
        d.addEventListener('input', (e) => { if (e.target.tagName === 'INPUT' && e.target.value !== '') set(e.target.value); });
        // v0.1.136: csak egy számmező – rákoppint, beírja, kész (Enter = OK)
        d.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); set(e.target.value); d.querySelector('.ts-pick-go .ok').click(); } });
        draw(); document.body.appendChild(d);
        { const inp = d.querySelector('.ts-pick-row input'); if (inp) { inp.addEventListener('focus', () => inp.select()); setTimeout(() => { inp.focus(); inp.select(); }, 60); } }
    };

    // ---------- CSAPATBOLT (v0.1.133): két fül – gyári kínálat (A) és a tagok felajánlásai (B), érdemért ----------
    let tsTab = 'a', tsLast = null;
    window.tsSetTab = function (t) { tsTab = t; if (tsLast) renderTeamShop(tsLast); };
    // v0.1.136: utánrendelés a kasszából (vezető/helyettes)
    window.tsOrder = function (key, max, unit) { if (max > 0) tsPick('order', 0, key, max, unit); };
    window.tsBuy = function (key, price) { const it = item(key); if (!confirm(`Megveszed ${price} érdemért: ${(it && it.name) || key}?`)) return; socket.emit('team_shop_buy', { key }); };
    function renderTeamShop(v) {
        tsLast = v;
        const m = v.merit || { p: 0, total: 0, rank: '' }, sh = v.shop || { items: [], level: 1 };
        const top = `<div class="ts-merit"><div><b>${m.p} érdem</b><small>${E(m.rank || '')} · összesen ${m.total} ${m.cap ? ` · ma felajánlásért ${m.today || 0}/${m.cap}` : ''}</small></div></div>
            <div class="ts-tabs"><button class="${tsTab === 'a' ? 'on' : ''}" onclick="tsSetTab('a')">GYÁRI KÍNÁLAT</button><button class="${tsTab === 'b' ? 'on' : ''}" onclick="tsSetTab('b')">FELAJÁNLÁSOK</button></div>`;
        let body = '';
        if (tsTab === 'a') {
            body = `<div class="mk-sub ts-sub">CSAPATBOLT ${sh.level}. SZINT <small>hetente újratöltődik · a készlet a csapaté, a korlát fejenként értendő</small></div>
                <div class="sg-tip ts-note">Érdemet kapsz, ha tárgyat ajánlasz fel a csapatnak, ha pénzt fizetsz be a kasszába, és ha teljesítitek a heti csapatküldetéseket.</div>
                <div class="ts-shop">${sh.items.map(x => { const it = item(x.key) || {}; const can = x.left > 0 && x.mine < x.per && m.p >= x.price;
                    const can2 = x.left > 0 && m.p >= x.price && (x.mine < x.per || x.extra > 0);
                    return `<div class="ts-shop-row"><span class="ts-shop-ic">${tile(x.key)}</span><div><b>${x.n > 1 ? x.n + ' ' : ''}${E(it.name || x.key)}</b><small>készlet: ${x.left}${x.extra ? ` (ebből ${x.extra} utánrendelt, korlát nélkül)` : ''} · tőled a héten: ${x.mine}/${x.per}</small>${sh.leader && x.ordMax > 0 ? `<button class="ts-order" onclick="tsOrder('${J(x.key)}',${x.ordMax},${x.unit})">+ UTÁNRENDELÉS · ${ft(x.unit)} / adag</button>` : ''}</div>
                    <button ${can2 ? '' : 'disabled'} onclick="tsBuy('${J(x.key)}',${x.price})">${x.price} ÉRDEM</button></div>`; }).join('') || '<span class="mk-empty">A héten nincs kínálat.</span>'}</div>`;
        } else {
            const cells = v.items.map(it => `<button class="inv-tile" onclick="tsPick('take',${it.idx},'${J(it.key)}',${it.count || 1},${(it.cost / (it.count || 1)).toFixed(3)})" title="${E((item(it.key) || {}).name || it.key)} – ${it.count > 1 ? `${Math.ceil(it.cost / it.count)} érdem / db, mind: ${it.cost}` : `${it.cost} érdem`}${it.own ? ' (a saját felajánlásod)' : ''}">${tile(it.key)}${sgDurH(it)}${it.count > 1 ? `<span class="tile-count">×${it.count}</span>` : ''}<span class="ts-cost">${it.count > 1 ? `${Math.ceil(it.cost / it.count)}/db` : it.cost}</span></button>`);
            for (let i = v.items.length; i < v.slots; i++) cells.push('<div class="inv-tile empty"></div>');
            const inv = (player.inventory || []).map((s2, i) => `<button class="inv-tile" onclick="tsPick('put',${i},'${J(s2.key)}',${s2.kg ? 1 : (s2.count || 1)})" title="${E((item(s2.key) || {}).name || s2.key)} – felajánl">${tile(s2.key)}${sgDurH(s2)}${s2.count > 1 ? `<span class="tile-count">×${s2.count}</span>` : ''}</button>`).join('');
            body = v.slots ? `${v.courier ? `<div class="ts-warn">Csapatfutár: nincs menedéked, és a csapat központja is messze van, ezért innen is felajánlhatsz. Amit kiveszel, azt a futár kb. ${v.courierText || '1 óra'} múlva hozza el, vagy elsőbbségivel azonnal megkapod.</div>` : ''}${v.home ? (v.base || v.courier ? '' : `<div class="ts-warn">Azonnal csak a csapat központjánál veheted ki. Innen futár hozza kb. ${v.courierText || '1 óra'} múlva, vagy elsőbbségivel azonnal (${ft(v.expressFee || 30)}). Amit innen felajánlasz, azt is a futár viszi be ugyanennyi idő alatt (az érdemet rögtön megkapod). A futáridő a menedéked és a központ távolságától függ.</div>`) : '<div class="ts-warn">Felajánlani a menedékednél (lakótársként a közös menedéknél is) vagy a csapat központjánál tudsz, kivenni ugyanitt (a központnál azonnal, máshol futárral). Innen csak megnézheted, mi van a boltban.</div>'}
                ${(v.inbound || []).length ? `<div class="ts-warn">Úton a csapatboltba (futár): ${v.inbound.map(x => `${x.count > 1 ? x.count + ' db ' : ''}${E((item(x.key) || {}).name || x.key)} (${Math.max(1, Math.ceil((x.at - Date.now()) / 60000))} perc)`).join(', ')}</div>` : ''}
                <div class="mk-sub ts-sub">A TAGOK FELAJÁNLÁSAI <b>${v.items.length + (v.inbound || []).length} / ${v.slots}</b> <small>a szám a tárgyon: darabonként ennyi érdem kivenni (kivételkor kiírja az összeget). A saját felajánlásodat annyiért veheted vissza, amennyit kaptál érte.</small>${v.items.length > 1 ? `<button class="ts-sort" onclick="socket.emit('team_stash_sort')">⇅ RENDEZÉS</button>` : ''}</div><div class="mk-grid">${cells.join('')}</div>
                <div class="mk-sub ts-sub">A HÁTIZSÁKOD <small>koppints egy tárgyra a felajánláshoz: az értéke 80%-át kapod érdemben</small>${(player.inventory || []).length > 1 ? `<button class="ts-sort" onclick="socket.emit('sort_inventory');setTimeout(()=>socket.emit('team_stash_open'),400)">⇅ RENDEZÉS</button>` : ''}</div><div class="mk-grid">${inv || '<span class="mk-empty">Üres.</span>'}</div>`
                : '<div class="text-[11px] text-emerald-300/80">A csapatnak még nincs helye a felajánlásoknak. A vezető vagy a helyettes a Központban építhet Csapattárolót, vagy a Fejlesztéseknél veheti meg a Közös raktárat.</div>';
        }
        show('tstash', `${head('📦', 'CSAPATBOLT', v.name)}${top}${body}${close}`);
    }
    socket.on('team_stash', (v) => {
        if (!v) return;
        if (v.error) { toast(v.error); return; }
        renderTeamShop(v);
    });

    // ---------- CSAPDÁK A TÉRKÉPEN (v0.1.61) ----------
    const trapMarkers = {};
    let trapList = [];
    function trapIcon(t) {
        const ready = Date.now() >= t.readyAt;
        return L.divIcon({ className: 'custom-icon', html: `<div class="sg-poi${ready ? ' sg-poi-glow' : ''}" style="--ring:${ready ? '#8fd14a' : '#6b6b5a'}" data-noicon>${typeof sgEmojiIcon === 'function' ? sgEmojiIcon(t.kind === 'fish' ? '🐟' : '🪤', 'sg-poi-img') : ''}</div>`, iconSize: [30, 30], iconAnchor: [15, 15] });
    }
    socket.on('traps', (d) => {
        trapList = (d && d.list) || [];
        if (typeof map === 'undefined' || !map || typeof L === 'undefined') return;
        const keep = new Set();
        trapList.forEach(t => {
            keep.add(t.id);
            if (trapMarkers[t.id]) { trapMarkers[t.id].setIcon(trapIcon(t)); return; }
            trapMarkers[t.id] = L.marker([t.lat, t.lng], { icon: trapIcon(t), zIndexOffset: 390 }).addTo(map).on('click', () => openTrap(t.id));
        });
        Object.keys(trapMarkers).forEach(id => { if (!keep.has(id)) { map.removeLayer(trapMarkers[id]); delete trapMarkers[id]; } });
        if (cur === 'trap' && window.__svTrap) openTrap(window.__svTrap);
    });
    setInterval(() => { trapList.forEach(t => { if (trapMarkers[t.id]) trapMarkers[t.id].setIcon(trapIcon(t)); }); }, 60000);
    socket.on('connect', () => setTimeout(() => socket.emit('traps'), 3500));
    window.openTrap = function (id) {
        const t = trapList.find(x => x.id === id); if (!t) { svClose(); return; }
        window.__svTrap = id;
        const ready = Date.now() >= t.readyAt;
        const k = t.kind === 'fish' ? 'fish_trap' : 'rabbit_snare';
        show('trap', `${head(t.kind === 'fish' ? '🐟' : '🪤', 'CSAPDA', (item(k) || {}).name || '')}
            ${row(k, ready ? 'Megnézheted!' : 'Még vár', ready ? 'Lehet, hogy fogott valamit.' : `Kb. ${Math.ceil((t.readyAt - Date.now()) / 60000)} perc múlva nézd meg.`, '')}
            <div class="text-[10px] text-amber-300/80 mt-2 text-center">Még ${t.uses} fogásig bírja. Csak te látod a térképen, 25 m-ről érheted el.</div>
            <div class="flex gap-2 mt-3"><button class="flex-1 bg-emerald-700 text-white py-2.5 rounded-lg text-xs font-bold" onclick="socket.emit('trap_check',{id:'${J(id)}'})">Megnézem</button><button class="${BTN}" onclick="socket.emit('trap_pickup',{id:'${J(id)}'});svClose()">Felszedem</button></div>${close}`);
    };

    // ---------- CSAPATBÁZISOK A TÉRKÉPEN (v0.1.71): mindenki látja; a sajátodé arany keretes, körülötte a 40 m-es bázisterület ----------
    const baseMarkers = {};
    // v0.1.162: ha a térkép még nincs kész (lassan áll be a GPS), ne vesszen el a lista: kivárja, és kirajzolja, amint van térkép
    const whenMap = (retry) => { if (typeof map !== 'undefined' && map && typeof L !== 'undefined') return true; setTimeout(retry, 1500); return false; };
    socket.on('team_bases', function onBases(d) {
        if (!whenMap(() => onBases(d))) return;
        const keep = new Set();
        ((d && d.list) || []).forEach(b => {
            keep.add(b.id);
            const emb = typeof teamEmblemHtml === 'function' ? teamEmblemHtml(b.emblem, b.mine ? 40 : 32) : '';
            const icon = L.divIcon({ className: 'custom-icon', html: `<div class="sg-tbase${b.mine ? ' mine' : ''}">${emb}<span>${E(b.tag)}</span></div>`, iconSize: [60, 58], iconAnchor: [30, 26] });
            const old = baseMarkers[b.id];
            if (old) { map.removeLayer(old.m); if (old.c) map.removeLayer(old.c); }
            const m = L.marker([b.lat, b.lng], { icon, zIndexOffset: 420 }).addTo(map).on('click', () => {
                if (b.mine) { if (typeof teamSub !== 'undefined') teamSub = 'base'; if (typeof openSocial === 'function') openSocial('team'); }
                else toast(`A(z) [${b.tag}] ${b.name} csapat gyülekezőhelye.`);
            });
            const c = b.mine ? L.circle([b.lat, b.lng], { radius: (window.SurvivalTeamBase || {}).RANGE || 40, color: '#e9c45a', weight: 2, dashArray: '4 6', fillColor: '#e9c45a', fillOpacity: 0.07, interactive: false }).addTo(map) : null;
            baseMarkers[b.id] = { m, c };
        });
        Object.keys(baseMarkers).forEach(id => { if (!keep.has(id)) { map.removeLayer(baseMarkers[id].m); if (baseMarkers[id].c) map.removeLayer(baseMarkers[id].c); delete baseMarkers[id]; } });
    });
    socket.on('connect', () => setTimeout(() => socket.emit('team_bases'), 4000));

    // ---------- REJTEKHELYEK A TÉRKÉPEN ----------
    const hideMarkers = {};
    socket.on('hideouts', function onHide(d) {
        if (!whenMap(() => onHide(d))) return; // korábban, ha 3 mp alatt nem állt be a GPS, a rejtekhelyek nem jelentek meg
        const keep = new Set();
        ((d && d.list) || []).forEach(h => {
            keep.add(h.id);
            const icon = L.divIcon({ className: 'custom-icon', html: `<div class="sg-poi" style="--ring:${h.kind === 'house' ? '#c9a24a' : '#8a6a3a'}" data-noicon>${h.kind === 'house' ? '<img class="gi gi-img sg-poi-img" src="/images/icons/safehouse.webp" alt="">' : typeof sgEmojiIcon === 'function' ? sgEmojiIcon('🗝', 'sg-poi-img') : ''}<span class="sg-poi-badge" style="font:700 10px var(--sg-font);color:#fff">${h.n}</span></div>`, iconSize: [33, 33], iconAnchor: [16, 16] });
            if (hideMarkers[h.id]) { hideMarkers[h.id].setIcon(icon); return; }
            hideMarkers[h.id] = L.marker([h.lat, h.lng], { icon, zIndexOffset: 400 }).addTo(map).on('click', () => socket.emit('hideout_open', { id: h.id }));
        });
        Object.keys(hideMarkers).forEach(id => { if (!keep.has(id)) { map.removeLayer(hideMarkers[id]); delete hideMarkers[id]; } });
    });
    socket.on('connect', () => setTimeout(() => socket.emit('hideouts'), 3000));
    socket.on('hideout_view', (h) => {
        if (!h) { if (cur === 'hide') svClose(); return; }
        if (h.error) { toast(h.error); return; }
        window.__hideId = h.id; // v0.1.193: a darabszám-választóhoz
        const cells = h.items.map(it => `<button class="inv-tile" onclick="${it.count > 1 && !it.kg ? `tsPick('hide_take',${it.idx},'${J(it.key)}',${it.count})` : `socket.emit('hideout_take',{id:'${J(h.id)}',idx:${it.idx},key:'${J(it.key)}'})`}" title="${E(it.name)} – kivesz">${tile(it.key)}${sgDurH(it)}${it.count > 1 ? `<span class="tile-count">×${it.count}</span>` : ''}</button>`);
        for (let i = h.items.length; i < h.slots; i++) cells.push('<div class="inv-tile empty"></div>');
        const inv = (player.inventory || []).map((s, i) => `<button class="inv-tile" onclick="${s.count > 1 && !s.kg ? `tsPick('hide_put',${i},'${J(s.key)}',${s.count})` : `socket.emit('hideout_put',{id:'${J(h.id)}',idx:${i},key:'${J(s.key)}'})`}" title="${E((item(s.key) || {}).name || s.key)} – elrejt">${tile(s.key)}${sgDurH(s)}${s.count > 1 ? `<span class="tile-count">×${s.count}</span>` : ''}</button>`).join('');
        const house = h.kind === 'house'; // v0.1.169: rejtekház
        show('hide', `${head(house ? '🏚' : '🗝', house ? 'REJTEKHÁZ' : 'REJTEKHELY', h.name)}
            ${house ? '<div class="sg-tip" style="font-size:12px;margin-bottom:6px">Van itt egy ágyad: ha a közelében pihensz (egy helyben maradsz), fáradtságod csökken és az életed töltődik, ahogy a menedék 1-es fekhelyén. Kilépve is gyógyulsz itt.</div>' : ''}
            <div class="mk-sub">${house ? 'A REJTEKHÁZBAN' : 'A REJTEKHELYEN'} <b>${h.items.length} / ${h.slots}</b> ${(player.inventory || []).some(x => h.items.some(y => y.key === x.key)) ? `<button class="sg-sh-sort" onclick="socket.emit('hideout_stack_all',{id:'${J(h.id)}'})">⇣ FELPAKOL</button>` : ''} ${h.items.length > 1 ? `<button class="sg-sh-sort" onclick="sgSortMenu('hide:${J(h.id)}', this)">⇅ RENDEZ</button>` : ''}</div>
            <div class="mk-grid">${cells.join('')}</div>
            <div class="mk-sub">A HÁTIZSÁKOD ${(player.inventory || []).length > 1 ? `<button class="sg-sh-sort" onclick="sortInventory(this)">⇅ RENDEZ</button>` : ''}</div>
            <div class="mk-grid">${inv || '<span class="mk-empty">Üres.</span>'}</div>
            <div class="text-[10px] text-amber-300/80 mt-2 text-center">Csak te látod és nyithatod ki. Halál után is megmarad.</div>
            <div class="flex gap-2 mt-3"><button class="${BTN}" ${h.items.length || (house && h.moveAt > Date.now()) ? 'disabled' : ''} onclick="if(confirm('${house ? 'Összepakolod a rejtekházat? (Üresnek kell lennie, a csomag visszajár.)' : 'Kiásod a ládát? (Üresnek kell lennie.)'}'))socket.emit('hideout_dig',{id:'${J(h.id)}'})">${house ? (h.moveAt > Date.now() ? `Áthelyezhető: ${new Date(h.moveAt).toLocaleDateString('hu-HU', { month: 'short', day: 'numeric' })}` : 'Összepakolom') : 'Kiásom'}</button><button class="${BTN}" onclick="svClose()">Bezár</button></div>`);
    });
})();
