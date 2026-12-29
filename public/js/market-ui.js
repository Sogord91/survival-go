// market-ui.js – PÉNZTÁRCA, BANK, KERESKEDŐ, CSERE (v0.1.53). A szerver oldala: market.js
(function () {
    const E = (s) => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const J = (s) => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const M = () => window.SurvivalMoney;
    const ft = (u) => M().ftx(u);
    const itemOf = (key) => (typeof itemDatabase !== 'undefined' && itemDatabase[key]) || null;
    const tile = (key, icon) => { const it = itemOf(key); return typeof tileIconHtml === 'function' && it ? tileIconHtml(it) : `<span class="tile-emoji">${icon || '📦'}</span>`; };
    const kgTxt = (kg) => kg ? `${String(Math.round(kg * 100) / 100).replace('.', ',')} kg` : '';
    let view = null; // { kind: 'wallet'|'bank'|'trader'|'trade', data }

    function modal() {
        let m = document.getElementById('mk-modal');
        if (!m) {
            m = document.createElement('div');
            m.id = 'mk-modal';
            m.className = 'fixed inset-0 modal hidden flex items-center justify-center p-4 z-[3350]';
            m.innerHTML = '<div class="hud-panel w-full max-w-sm rounded-2xl p-5 flex flex-col max-h-[88vh] shadow-2xl clipped-panel border-amber-500/70 mk-card"><div id="mk-body" class="flex flex-col min-h-0 overflow-y-auto"></div></div>';
            m.addEventListener('click', (e) => { if (e.target === m && (!view || view.kind !== 'trade')) mkClose(); });
            document.body.appendChild(m);
        }
        return m;
    }
    function show(html) { const m = modal(); if (!view || view.kind !== 'trader') m.classList.remove('tr-mode'); document.getElementById('mk-body').innerHTML = html; m.classList.remove('hidden'); }
    function head(icon, title, closeJs, sub) { // v0.1.55: ugyanolyan fejléc, mint a Zsákmány ablakban
        return `<div class="flex justify-between items-start mb-2 border-b border-amber-500/30 pb-2">
            <div class="min-w-0"><h2 class="text-sm font-bold text-amber-300 tracking-wider">${icon} ${E(title)}${typeof sgHelpBtn === 'function' ? sgHelpBtn('penz') : ''}</h2>${sub ? `<div class="text-[11px] text-emerald-300/80 truncate">${E(sub)}</div>` : ''}</div>
            <button onclick="${closeJs || 'mkClose()'}" class="text-emerald-500 hover:text-emerald-300 text-lg font-bold">✕</button></div>`;
    }
    window.mkClose = function () { view = null; const m = document.getElementById('mk-modal'); if (m) m.classList.add('hidden'); };

    function toast(msg) { if (!msg) return; if (typeof showToast === 'function') showToast(msg); else if (typeof logMessage === 'function') logMessage(msg); }

    // bankjegyek és érmék képei egy összeghez
    function cashHtml(units) {
        const parts = M().breakdown(units);
        if (!parts.length) return '<div class="mk-empty">Üres a zsebed.</div>';
        return `<div class="mk-cash">${parts.map(([v, n]) => {
            const coin = v < 500;
            return `<div class="mk-c ${coin ? 'coin' : 'note'}"><img src="${M().img(v)}" alt="${v} Ft">${n > 1 ? `<b>×${n}</b>` : ''}</div>`;
        }).join('')}</div>`;
    }

    // ---------- PÉNZTÁRCA (a HUD pénzére vagy egy bankjegyre koppintva) ----------
    // Rácsos ablak: fent a tárca tartalma, lent a hátizsákban lévő bankjegyek és érmék. Koppintásra átkerül.
    function cashGrid(parts, dir, minCells) {
        const cells = parts.map(([v, n]) => `<button class="inv-tile sg-cash-tile mk-cell" onclick="socket.emit('wallet_move',{dir:'${dir}',v:${v}})" title="${M().fmt(v)} Ft"><img src="${M().img(v)}" alt="${v} Ft">${n > 1 ? `<span class="tile-count">×${n}</span>` : ''}</button>`);
        while (cells.length < minCells) cells.push('<div class="inv-tile empty"></div>');
        return `<div class="mk-grid">${cells.join('')}</div>`;
    }
    window.openWallet = function () {
        const p = typeof player !== 'undefined' ? player : {};
        view = { kind: 'wallet' };
        const SS = window.SurvivalStats, w = SS.walletOf(p, itemDatabase);
        const inW = SS.walletMoney(p, itemDatabase), loose = Math.max(0, (p.money || 0) - inW);
        const wParts = SS.walletParts(p, itemDatabase), lParts = SS.cashParts(p, itemDatabase);
        show(`${head('💰', 'PÉNZTÁRCA', '', w ? w.name : 'Nincs nálad pénztárca')}
            ${w ? `<div class="mk-sub">A TÁRCÁBAN <b>${ft(inW)}</b> <small>nem foglal helyet · koppints, és a hátizsákba kerül</small></div>
            ${cashGrid(wParts, 'out', 5)}` : `<div class="sg-pv-note">Nincs nálad pénztárca, ezért minden bankjegy és érme <b>külön helyet foglal</b> a hátizsákban. Találhatsz vagy varrhatsz egyet (Barkács, Ruha és táska).</div>`}
            <div class="mk-sub">A HÁTIZSÁKBAN <b>${ft(loose)}</b> <small>${lParts.length} helyet foglal${w ? ' · koppints, és a tárcába kerül' : ''}</small></div>
            ${cashGrid(lParts, 'in', w ? 5 : 0)}
            ${w ? `<label class="sg-mchk mt-2"><input type="checkbox" ${p.walletAuto !== false ? 'checked' : ''} onchange="socket.emit('wallet_auto',{on:this.checked})"> A kapott pénz magától a tárcába kerüljön</label>` : ''}
            ${w ? `<div class="grid grid-cols-2 gap-2 mt-3 mk-acts"><button class="flex-1 bg-emerald-700 text-white py-2.5 rounded-lg text-xs font-bold" ${loose ? '' : 'disabled'} onclick="socket.emit('wallet_move',{dir:'in',all:true})">Mind a tárcába</button><button class="flex-1 bg-gray-800 text-white py-2.5 rounded-lg text-xs font-bold" ${inW ? '' : 'disabled'} onclick="socket.emit('wallet_move',{dir:'out',all:true})">Mind ki</button></div>` : ''}
            <div class="mk-sum bank"><span>BANKSZÁMLA</span><b>${ft(p.bank || 0)}</b></div>
            <div class="sg-tip sg-pv-note">A kapott pénz a tárcába kerül, ha be van kapcsolva fent, különben a hátizsákba; fizetésnél előbb a hátizsákból fogy. Halálkor a nálad lévő készpénz (tárcával együtt) <b>zsákban</b> marad ott, ahol elestél. A <b>bankban</b> tartott pénz megmarad. Bankot a térképen a ${typeof sgEmojiIcon === 'function' ? sgEmojiIcon('🏦', 'mk-inline') : ''} jel mutat.</div>
            <div class="flex gap-2 mt-3 mk-acts"><button class="flex-1 bg-gray-800 text-white py-2.5 rounded-lg text-xs font-bold" onclick="mkClose()">Bezár</button></div>`);
    };
    socket.on('wallet_result', (d) => { if (d) toast(d.error || d.message); });
    // ---------- ORVOS (v0.1.57) ----------
    window.doctorVisit = function (b) {
        const miss = Math.max(0, Math.ceil((player.maxHp || 100) - (player.hp || 0)));
        if (miss < 1) { toast('Az orvos szerint kutya bajod.'); return; }
        const cost = Math.max(5, miss); // 100 Ft / életpont (v0.1.58)
        if (!confirm(`Az orvos teljesen meggyógyít ${ft(cost)}-ért. Kéred?`)) return;
        socket.emit('doctor_heal', { buildingId: b.id });
    };

    // ---------- MÉREGTELENÍTÉS (v0.1.96) ----------
    window.doctorDetox = function (b) {
        const pts = window.SurvivalStats ? SurvivalStats.addictionPts(player) : 0;
        if (pts < 10) { toast('Az orvos szerint nincs szükséged méregtelenítésre.'); return; }
        const cost = 20 + Math.round(pts * 1.5);
        if (!confirm(`Az orvos kitisztít, és megszűnik a függőséged. Ára kb. ${ft(cost)}. Kéred?`)) return;
        socket.emit('doctor_detox', { buildingId: b.id });
    };

    // ---------- BANK ----------
    window.openBank = function (b) {
        if (!b) return;
        const atm = !!(window.SurvivalBuildings && SurvivalBuildings.isAtm && SurvivalBuildings.isAtm(b.type)); // v0.1.161
        view = { kind: 'bank', data: { atm, fee: atm ? 0.02 : 0.01, buildingId: b.id, name: atm ? 'Pénzautomata' : (b.name || 'Bank'), cash: (player && player.money) || 0, bank: (player && player.bank) || 0 } };
        renderBank();
        socket.emit('bank_open', { buildingId: b.id });
    };
    function renderBank() {
        const d = view.data;
        const pct = Math.round((d.fee || 0.01) * 100);
        show(`${d.atm ? head('🏧', 'PÉNZAUTOMATA', '', 'be- és kifizetés, utalás') : head('🏦', 'BANK', '', d.name)}
            <div class="mk-sum"><span>KÉSZPÉNZ</span><b id="mk-bank-cash">${ft(d.cash)}</b></div>
            <div class="mk-sum bank"><span>SZÁMLÁD</span><b>${ft(d.bank)}</b></div>
            <div class="mk-row"><input id="mk-amt" type="number" inputmode="numeric" min="100" step="100" placeholder="Összeg (Ft)"><span>Ft</span></div>
            <div class="mk-quick">${[1000, 5000, 10000, 50000].map(v => `<button onclick="document.getElementById('mk-amt').value=${v}">${M().fmt(v)}</button>`).join('')}</div>
            <div class="grid grid-cols-2 gap-2 mt-3 mk-acts">
                <button class="flex-1 bg-emerald-700 text-white py-2.5 rounded-lg text-xs font-bold" onclick="mkBank('in')">Befizetem</button>
                <button class="flex-1 bg-amber-700 text-white py-2.5 rounded-lg text-xs font-bold" onclick="mkBank('out')">Felveszem</button>
                <button class="flex-1 bg-gray-800 text-white py-2.5 rounded-lg text-xs font-bold" onclick="mkBank('in',true)">Mindet be</button>
                <button class="flex-1 bg-gray-800 text-white py-2.5 rounded-lg text-xs font-bold" onclick="mkBank('out',true)">Mindet ki</button>
            </div>
            <div class="sg-tip sg-pv-note">A számlán lévő pénz halál után is megmarad. 100 Ft-os lépésekben lehet mozgatni. Pénzfelvétel díja: ${pct}%, legalább 100 Ft.${d.atm ? ' A bankban olcsóbb (1%), és ott van széf, biztosítás és lottó is.' : ''}</div>
            <div class="mk-sub" style="margin-top:10px">ÁTUTALÁS <small>bárkinek, a számládról az övére · díj: 2%, legalább 100 Ft</small></div>
            <div class="mk-row"><input id="mk-tr-to" type="text" placeholder="Kinek? (túlélő neve)" autocomplete="off"></div>
            <div class="mk-row"><input id="mk-tr-amt" type="number" inputmode="numeric" min="100" step="100" placeholder="Összeg (Ft)"><span>Ft</span><button onclick="mkTransfer()">UTALOK</button></div>
            ${d.atm ? '' : safeHtml(d)}
            ${!d.atm && typeof bankExtrasHtml === 'function' ? bankExtrasHtml(d.buildingId) : ''}`);
    }
    // BANKSZÉF (v0.1.57): rekeszenként egy tárgy, halál után is megmarad
    function safeHtml(d) {
        const sf = d.safe; if (!sf) return '';
        const cells = sf.items.map(it => `<button class="inv-tile" onclick="socket.emit('safe_take',{buildingId:'${J(d.buildingId)}',idx:${it.idx},key:'${J(it.key)}'})" title="${E(it.name)} – kivesz">${tile(it.key, it.icon)}${it.count > 1 ? `<span class="tile-count">×${it.count}</span>` : ''}</button>`);
        for (let i = sf.items.length; i < sf.slots; i++) cells.push('<div class="inv-tile empty"></div>');
        const inv = (d.inv || []).map(it => `<button class="inv-tile" onclick="socket.emit('safe_put',{buildingId:'${J(d.buildingId)}',idx:${it.idx},key:'${J(it.key)}'})" title="${E(it.name)} – a széfbe">${tile(it.key, it.icon)}${it.count > 1 ? `<span class="tile-count">×${it.count}</span>` : ''}</button>`).join('');
        return `<div class="mk-sub" style="margin-top:10px">BANKSZÉF <b>${sf.items.length} / ${sf.slots}</b> <small>halál után is megmarad · koppints, és kiveszed</small></div>
            ${sf.slots ? `<div class="mk-grid">${cells.join('')}</div>` : '<div class="text-[11px] text-emerald-300/80 mb-2">Még nincs széfrekeszed.</div>'}
            ${sf.price ? `<button class="w-full bg-amber-700 text-white py-2 rounded-lg text-xs font-bold mb-2" onclick="socket.emit('safe_buy',{buildingId:'${J(d.buildingId)}'})">Új rekesz bérlése: ${ft(sf.price)}</button>` : ''}
            ${sf.slots ? `<div class="mk-sub">A HÁTIZSÁKOD <small>koppints, és a széfbe teszed</small></div><div class="mk-grid">${inv || '<span class="mk-empty">Üres.</span>'}</div>` : ''}`;
    }
    window.mkTransfer = function () {
        if (!view || view.kind !== 'bank') return;
        const to = ((document.getElementById('mk-tr-to') || {}).value || '').trim();
        const units = M().toUnits(Number((document.getElementById('mk-tr-amt') || {}).value) || 0);
        if (!to) { toast('Írd be, kinek utalsz!'); return; }
        if (units < 1) { toast('Legalább 100 Ft-ot utalj!'); return; }
        const fee = Math.max(1, Math.ceil(units * 0.02));
        if (!confirm(`Átutalsz ${to} számlájára ${ft(units)}-ot? A díj ${ft(fee)}, összesen ${ft(units + fee)} megy le a számládról.`)) return;
        socket.emit('bank_transfer', { buildingId: view.data.buildingId, to, amount: units });
    };
    window.mkBank = function (dir, all) {
        if (!view || view.kind !== 'bank') return;
        const ftv = Number((document.getElementById('mk-amt') || {}).value) || 0;
        const amount = M().toUnits(ftv);
        if (!all && amount < 1) { toast('Adj meg legalább 100 Ft-ot!'); return; }
        socket.emit('bank_move', { buildingId: view.data.buildingId, dir, amount, all: !!all });
    };
    socket.on('bank_view', (d) => {
        if (!view || view.kind !== 'bank') { if (d && d.error) toast(d.error); return; }
        if (d.error) { toast(d.error); if (d.buildingId) { view.data = d; renderBank(); } return; }
        view.data = d; renderBank(); toast(d.message);
    });

    // ---------- SÉRÜLT PÉNZAUTOMATA (v0.1.161) ----------
    window.atmCrack = function (b) {
        if (!b) return;
        if (!confirm('Feltöröd a sérült automatát?\n\nKell hozzá feszítővas vagy bontókalapács, a forrasztólámpa segít. Ha nem sikerül, megszólal a riasztó, és megsérülsz. Naponta legfeljebb 3 automatát törhetsz fel.')) return;
        socket.emit('atm_crack', { buildingId: b.id });
    };
    socket.on('atm_crack_result', (d) => {
        if (!d) return;
        if (d.locks && typeof savedBuildings !== 'undefined') {
            Object.entries(d.locks).forEach(([id, until]) => { const b = savedBuildings.find(x => x && x.id === id); if (b) b.lockedUntil = until; });
            if (typeof refreshMapMarkers === 'function') refreshMapMarkers();
        }
        if (d.error) { toast(d.error); return; }
        if (typeof playSound === 'function') playSound(d.ok ? 'loot' : 'hit');
        if (typeof logMessage === 'function') logMessage(d.message);
        toast(d.message);
    });

    // ---------- KERESKEDŐ (csak felvásárol) ----------
    // ---------- KERESKEDŐ (v0.1.73: új ablak) ----------
    // Egy rácsban a teljes hátizsák: koppintással kijelölöd, amit eladnál (minden csempén ott az ár), alul egy gombbal eladod.
    // A Vesz fülön ugyanígy rács: koppints a tárgyra, alul megveheted.
    let traderTab = 'sell', trOrder = []; // trOrder: a kijelölés sorrendje (v0.1.152)
    let trSel = {};          // inventory index -> darab
    let trBuyKey = null;     // a kijelölt bolti tárgy
    let trBuyN = 1;          // ennyit venne belőle (v0.1.74)
    window.openTrader = function (b) {
        if (!b) return;
        trSel = {}; trOrder = []; trBuyKey = null; traderTab = 'sell';
        delete modal().dataset.trTab; // v0.1.146: új megnyitás: a lista tetejéről
        view = { kind: 'trader', data: { buildingId: b.id, name: b.name || 'Kereskedő', items: null, left: 0, daily: 0, cash: 0 } };
        renderTrader();
        socket.emit('trader_open', { buildingId: b.id });
    };
    const trShort = (u) => { const f = u * 100; return f >= 1e6 ? (Math.round(f / 1e5) / 10).toString().replace('.', ',') + ' M' : f >= 1e4 ? Math.round(f / 1000) + ' e' : M().fmt(f); };
    function trSelTotal() {
        const d = view.data; let total = 0, pcs = 0;
        Object.entries(trSel).forEach(([i, n]) => { const it = (d.items || []).find(x => x.idx === Number(i)); if (it && it.price) { total += it.price * n; pcs += n; } });
        return { total, pcs, lines: Object.keys(trSel).length };
    }
    window.trRerender = function () { try { renderTrader(); } catch (e) { } };
    function renderTrader() {
        const d = view.data, buy = traderTab === 'buy', zs = traderTab === 'zsib';
        const usedPct = d.daily ? Math.max(0, Math.min(100, Math.round((d.daily - d.left) / d.daily * 100))) : 0;
        const headHtml = `<div class="tr-head">
                <div class="tr-portrait"><img src="${zs ? '/images/npcs/kalman.webp' : '/images/ui/trader.webp'}" onerror="this.onerror=null;this.src='/images/icons/shop.webp';this.classList.add('ic')" alt=""></div>
                <div class="tr-id"><h2>${zs ? 'ZSIBÁRUS' : 'KERESKEDŐ'}${typeof sgHelpBtn === 'function' ? sgHelpBtn('penz') : ''}</h2><small>${E(d.name)} · biztonságos zóna</small></div>
                <button class="sg-hub-x" onclick="mkClose()" aria-label="Bezár">✕</button></div>
            <div class="tr-stats">
                <div class="tr-stat"><img src="/images/icons/coins.webp" alt=""><div><small>NÁLAD</small><b>${ft(d.cash)}</b></div></div>
                <div class="tr-stat grow"><div><small>KERETED ENNÉL A KERESKEDŐNÉL</small><b>${ft(d.left)} <i>/ ${ft(d.daily)}</i></b><div class="sg-line"><i style="width:${100 - usedPct}%;--c:#c9a94a"></i></div><small style="display:block;margin-top:3px;letter-spacing:0;text-transform:none">${d.resetAt ? `újratöltődik ${new Date(d.resetAt).toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' })}-kor · ` : '6 óránként újratöltődik · '}ma még összesen ${ft(d.dayLeft != null ? d.dayLeft : d.left)}</small></div></div></div>
            <div class="sg-hub-tabs tr-tabs"><button class="${buy || zs ? '' : 'on'}" onclick="mkTraderTab('sell')"><img src="/images/icons/price-tag.webp" alt=""><span>Eladás</span></button><button class="${buy ? 'on' : ''}" onclick="mkTraderTab('buy')"><img src="/images/icons/shopping-cart.webp" alt=""><span>Vásárlás</span></button><button class="${zs ? 'on' : ''}" onclick="mkTraderTab('zsib')"><img src="/images/icons/shaking-hands.webp" alt=""><span>Zsibárus${zv && zv.fair ? ' · VÁSÁRNAP' : ''}</span></button></div>`;
        let body = '', foot = '';
        if (zs) { const z = zsibHtml(); body = z.body; foot = z.foot; }
        else if (!buy) {
            const items = d.items && typeof sgSortLocal === 'function' ? sgSortLocal(d.items.slice(), 'trader') : d.items; // v0.1.159: rendezés
            if (items === null) body = '<div class="mk-empty">Betöltés…</div>';
            else if (!items.length) body = '<div class="mk-empty">Nincs nálad semmi, amit eladhatnál.</div>';
            else {
                const sellable = items.filter(it => it.price);
                const cells = items.map(it => {
                    const sel = trSel[it.idx];
                    const durTxt = typeof it.dur === 'number' && itemOf(it.key) && itemOf(it.key).maxDur ? `<span class="tr-dur" style="width:${Math.max(4, Math.round(it.dur / itemOf(it.key).maxDur * 100))}%"></span>` : '';
                    return `<button class="inv-tile tr-t${sel ? ' selected' : ''}${it.price ? '' : ' no'}" onclick="trPick(${it.idx})" title="${E(it.name)}">${tile(it.key, it.icon)}${it.count > 1 ? `<span class="tile-count">${sel && sel < it.count ? `${sel}/` : '×'}${it.count}</span>` : ''}${it.kg ? `<span class="sg-fish-kg">${kgTxt(it.kg)}</span>` : ''}${durTxt}<span class="tr-price${it.treasure ? ' gold' : ''}">${it.price ? trShort(it.price) : '–'}</span>${sel ? '<span class="tr-check"></span>' : ''}</button>`;
                });
                const minCells = Math.max(10, Math.ceil(cells.length / 5) * 5);
                while (cells.length < minCells) cells.push('<div class="inv-tile empty"></div>');
                const allSel = sellable.length && sellable.every(it => trSel[it.idx] === it.count);
                body = `<div class="tr-sec"><span>HÁTIZSÁK <small>${items.length} tárgy · koppints, amit eladnál</small></span><span style="display:flex;gap:6px"><button class="tr-mini" onclick="sgSortMenu('trader', this)">⇅ RENDEZ</button><button class="tr-mini" onclick="trPickAll(${allSel ? 0 : 1})">${allSel ? 'SEMMIT' : 'MINDET'}</button></span></div>
                    <div class="tr-grid">${cells.join('')}</div>
                    <div class="tr-legend"><span class="tr-price">1 200</span> ár / darab · <span class="tr-price gold">kincs</span> nem számít a keretbe · <span class="tr-price">–</span> nem veszi meg</div>`;
                const sel = Object.entries(trSel).map(([i, n]) => ({ it: items.find(x => x.idx === Number(i)), n })).filter(x => x.it)
                    .sort((a, b) => trOrder.indexOf(b.it.idx) - trOrder.indexOf(a.it.idx)); // v0.1.152: a legutóbb kijelölt van legfelül
                const t = trSelTotal();
                foot = `<div class="tr-foot">${sel.length ? `<div class="tr-chips">${sel.map(({ it, n }) => `<div class="tr-chip"><span class="tr-chip-ic">${tile(it.key, it.icon)}</span><b>${E(it.name)}</b>${it.count > 1 ? `<input class="tr-num" type="number" min="1" max="${it.count}" value="${n}" inputmode="numeric" enterkeyhint="done" onfocus="this.select()" onchange="trQtySet(${it.idx},this.value)" onkeydown="if(event.key==='Enter')this.blur()"><small class="tr-of">/ ${it.count}</small>` : ''}<em>${ft(it.price * n)}</em><button class="tr-rm" onclick="trPick(${it.idx})">✕</button></div>`).join('')}</div>` : '<div class="sg-tip tr-hint">Jelöld ki a rácsban, amit eladnál. Amit eladsz, azt a kereskedő megtartja.</div>'}
                    <button class="tr-go bg-amber-600" ${t.pcs ? '' : 'disabled'} onclick="trSellNow()">ELADOM${t.pcs ? ` · ${ft(t.total)}` : ''}</button></div>`;
            }
        } else {
            const shop = d.shop;
            if (!shop) body = '<div class="mk-empty">Betöltés…</div>';
            else {
                const cells = shop.map(it => `<button class="inv-tile tr-t${trBuyKey === it.key ? ' selected' : ''}${it.left ? '' : ' no'}" onclick="trBuyPick('${J(it.key)}')" title="${E(it.name)}">${tile(it.key, it.icon)}<span class="tile-count">${it.left}/${it.limit}</span><span class="tr-price">${trShort(it.price)}</span></button>`);
                while (cells.length % 5) cells.push('<div class="inv-tile empty"></div>');
                body = `<div class="tr-sec"><span>KÍNÁLAT <small>alapdolgok és ládák · napi korláttal</small></span></div><div class="tr-grid">${cells.join('')}</div>`;
                const it = trBuyKey && shop.find(x => x.key === trBuyKey);
                const info = it && itemOf(it.key);
                foot = `<div class="tr-foot">${it ? `<div class="tr-buyinfo"><span class="tr-chip-ic big">${tile(it.key, it.icon)}</span><div><b>${E(it.name)}</b><small>${ft(it.price)} / db · ma még ${it.left} db${CK() && CK().CRATES[it.key] ? ` · <a href="#" onclick="event.preventDefault();crateOdds('${J(it.key)}')">mi lehet benne?</a>` : ''}</small>${info && info.desc ? `<p>${E(info.desc)}</p>` : ''}</div></div>
                    ${it.left > 1 ? `<div class="tr-qty"><span>Darab</span><input class="tr-num" type="number" min="1" max="${it.left}" value="${Math.min(trBuyN, it.left)}" inputmode="numeric" enterkeyhint="done" onfocus="this.select()" onchange="trBuySet(this.value)" onkeydown="if(event.key==='Enter')this.blur()"><small class="tr-of">/ ${it.left}</small></div>` : ''}
                    <button class="tr-go bg-amber-600" ${it.left ? '' : 'disabled'} onclick="mkBuy('${J(it.key)}',${Math.max(1, Math.min(trBuyN, it.left))})">${it.left ? `VESZEK ${Math.max(1, Math.min(trBuyN, it.left))} DB · ${ft(it.price * Math.max(1, Math.min(trBuyN, it.left)))}` : 'MÁRA ELFOGYOTT'}</button>`
                    : '<div class="sg-tip tr-hint">Koppints egy tárgyra a rácsban. A ládát a Készletben nyithatod ki.</div>'}</div>`;
            }
        }
        const m = modal(); m.classList.add('tr-mode');
        // v0.1.146: kijelöléskor ne ugorjon vissza a lista a tetejére (ugyanazon a fülön megtartjuk a görgetést)
        const sameTab = m.dataset.trTab === traderTab, qs = ['.tr-body', '.tr-grid', '#mk-body', '.mk-card'];
        const keep = sameTab ? qs.map(q => { const el = m.querySelector(q); return [q, el ? el.scrollTop : 0]; }) : [];
        show(`<div class="tr-win${zs ? ' zs' : ''}">${headHtml}<div class="tr-body">${body}</div>${foot}</div>`);
        m.dataset.trTab = traderTab;
        keep.forEach(([q, top]) => { if (!top) return; const el = m.querySelector(q); if (el) el.scrollTop = top; });
    }
    window.mkTraderTab = function (t) {
        traderTab = t === 'buy' ? 'buy' : t === 'zsib' ? 'zsib' : 'sell';
        if (traderTab === 'zsib' && view && view.kind === 'trader') { zv = null; socket.emit('zsib_open', { buildingId: view.data.buildingId }); }
        if (view && view.kind === 'trader') renderTrader();
    };

    // ---------- ZSIBÁRUS (v0.1.144): bizományos kereskedés játékosok között, országos pult ----------
    let zv = null, zTab = 'pult', zSel = null, zCount = 1, zPrice = 0, zQ = '';
    let zCat = 'all', zOpen = null;
    // v0.1.166: közös pult – zKind: mit mutat a pult (sell / swap / want / match), zMode: mit teszel ki (sell / swap / want)
    let zKind = 'sell', zMode = 'sell', zWantKey = null, zWantN = 1, zUnit = 0, zWq = '', zVals = null;
    const zHave = (key) => (zv && zv.inv || []).reduce((n, s) => n + (s.key === key && !s.kg ? s.count : 0), 0);
    window.zsKind = (k) => { zKind = k; zRender(); };
    window.zsMode = (m) => { zMode = m; zWantKey = null; zWq = ''; zRender(); };
    window.zsWq = (v) => { zWq = String(v || ''); const pos = document.activeElement && document.activeElement.selectionStart; zRender(); const el = document.querySelector('.zs-wq'); if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (e) { /* */ } } };
    window.zsWant = (k) => { zWantKey = k; zWq = ''; zWantN = 1; zUnit = 0; zRender(); };
    window.zsWantN = (v) => { zWantN = Math.max(1, Math.min(999, Math.floor(Number(v)) || 1)); zRender(); };
    window.zsUnit = (v) => { zUnit = Math.max(1, Math.round((Number(v) || 0) / 100)); zRender(); };
    // a kért tárgy kiválasztása: kereső a kérhető tárgyak között
    function zWantPicker() {
        if (zWantKey) { const it = itemOf(zWantKey) || {}; return `<div class="zs-row"><span class="tr-chip-ic">${tile(zWantKey)}</span><div class="zs-mid"><b>${E(it.name || zWantKey)}</b><small>a kereskedő ${ft((zVals && zVals[zWantKey]) || 0)}-ot adna egy darabért</small></div><button class="zs-buy ghost" onclick="zsWant(null)">MÁSIK</button></div>`; }
        const q = zWq.trim().toLowerCase();
        const keys = q.length >= 2 && zVals ? Object.keys(zVals).filter(k => { const it = itemOf(k); return it && it.name && it.name.toLowerCase().includes(q); }).slice(0, 12) : [];
        return `<input class="zs-q zs-wq" type="search" placeholder="Mit kérsz? Írd be, pl. konzerv, 9mm" value="${E(zWq)}" oninput="zsWq(this.value)">`
            + (keys.length ? `<div class="zs-list">${keys.map(k => `<button class="zs-grp" onclick="zsWant('${J(k)}')"><span class="tr-chip-ic">${tile(k)}</span><span class="zs-mid"><b>${E(itemOf(k).name)}</b><small>érték: ${ft(zVals[k])}</small></span></button>`).join('')}</div>`
                : `<div class="tr-hint">${q.length >= 2 ? 'Nincs ilyen kérhető tárgy.' : 'Írj be legalább 2 betűt.'}</div>`);
    }
    const ZCATS = [['all', 'Mind'], ['weapon', 'Fegyver'], ['gear', 'Ruházat'], ['tool', 'Eszköz'], ['food', 'Élelem'], ['med', 'Gyógyszer'], ['mat', 'Alapanyag'], ['other', 'Egyéb']];
    const zCatOf = (key) => { const t = (itemOf(key) || {}).type;
        return ['weapon', 'ammo', 'attachment', 'mod', 'throwable'].includes(t) ? 'weapon' : ['helmet', 'torso', 'legs', 'shoes', 'armor', 'backpack', 'gloves'].includes(t) ? 'gear'
            : t === 'tool' ? 'tool' : ['food', 'drink'].includes(t) ? 'food' : t === 'medicine' ? 'med' : t === 'material' ? 'mat' : 'other'; };
    window.zsCat = (c) => { zCat = c; zOpen = null; zRender(); };
    window.zsOpen = (k) => { zOpen = zOpen === k ? null : k; zRender(); };
    const zLeft = (t) => { const ms = t - Date.now(); if (ms <= 0) return 'lejárt'; const h = Math.floor(ms / 3600000); return h >= 24 ? `${Math.floor(h / 24)} nap ${h % 24} óra` : h >= 1 ? `${h} óra` : `${Math.max(1, Math.round(ms / 60000))} perc`; };
    function zsibHtml() {
        if (!zv) return { body: '<div class="mk-empty">Kálmán előveszi a pultot…</div>', foot: '' };
        const fee = Math.round(zv.fee * 1000) / 10;
        const top = `<div class="zs-top"><div><b>Zsibárus Kálmán</b><small>${E(zv.levelName)} · jutalék ${String(fee).replace('.', ',')}% · helyek ${zv.mine.length}/${zv.slots}${zv.fair ? ' <span class="zs-fair">VÁSÁRNAP: FÉL JUTALÉK</span>' : ''}</small></div></div>
            <div class="zs-tabs">${[['pult', 'Pult'], ['sell', 'Kiteszek'], ['mine', `Ajánlataim (${zv.mine.length})`], ['box', `Csomagjaim${zv.box && zv.box.length ? ` (${zv.box.length})` : ''}`]].map(([k, l]) => `<button class="${zTab === k ? 'on' : ''}" onclick="zsTab('${k}')">${l}</button>`).join('')}</div>`;
        let body = '', foot = '';
        const opn = zv.open || [];
        const isMatch = (l) => (l.kind === 'swap' || l.kind === 'want') && zHave(l.wantKey) >= (l.kind === 'swap' ? l.wantCount : 1);
        const kinds = `<div class="zs-cats zs-kinds">${[['sell', 'Eladó', opn.filter(l => l.kind === 'sell').length], ['swap', 'Csere', opn.filter(l => l.kind === 'swap').length], ['want', 'Keresik', opn.filter(l => l.kind === 'want').length], ['match', 'Nálam van, amit keresnek', opn.filter(isMatch).length]].map(([k, l, n]) => `<button class="${zKind === k ? 'on' : ''}" onclick="zsKind('${k}')">${l}<i>${n}</i></button>`).join('')}</div>`;
        if (zTab === 'pult' && zKind !== 'sell') {
            const q = zQ.trim().toLowerCase();
            const list = opn.filter(l => (zKind === 'match' ? isMatch(l) : l.kind === zKind) && (!q || (l.name || '').toLowerCase().includes(q) || (l.wantName || '').toLowerCase().includes(q) || l.seller.toLowerCase().includes(q)));
            const row = (l) => {
                const have = zHave(l.wantKey);
                if (l.kind === 'swap') {
                    const ok = have >= l.wantCount;
                    return `<div class="zs-row zs-swap"><span class="tr-chip-ic">${tile(l.key)}</span><div class="zs-mid"><b>${E(l.name)}${l.count > 1 ? ` ×${l.count}` : ''}</b><small>cserébe kéri: <b class="zs-want">${E(l.wantName)} ×${l.wantCount}</b> · nálad ${have} db<br>${E(l.seller)} · még ${zLeft(l.until)}${l.maxDur && typeof l.dur === 'number' ? ` · ${Math.round(l.dur / l.maxDur * 100)}% állapot` : ''}</small></div><span class="tr-chip-ic">${tile(l.wantKey)}</span><button class="zs-buy" ${ok ? '' : 'disabled'} onclick="zsFill('${J(l.id)}','swap','${J(l.wantName + ' ×' + l.wantCount)}','${J(l.name + (l.count > 1 ? ' ×' + l.count : ''))}')">CSERÉLEK</button></div>`;
                }
                const n = Math.min(have, l.left);
                return `<div class="zs-row zs-want-row"><span class="tr-chip-ic">${tile(l.wantKey)}</span><div class="zs-mid"><b>Keresik: ${E(l.wantName)}</b><small>még ${l.left} db kell · darabja <b class="zs-want">${ft(l.unit)}</b> · nálad ${have} db<br>${E(l.seller)} · még ${zLeft(l.until)}</small></div><button class="zs-buy" ${n ? '' : 'disabled'} onclick="zsFill('${J(l.id)}','want','${J(l.wantName)}','',${n},${l.unit})">${n ? `ELADOK ${n} DB · ${ft(n * l.unit)}` : 'NINCS NÁLAD'}</button></div>`;
            };
            body = `<input class="zs-q" type="search" placeholder="Keresés" value="${E(zQ)}" oninput="zsQ(this.value)">${kinds}`
                + (list.length ? `<div class="zs-list">${list.map(row).join('')}</div>` : `<div class="mk-empty">${zKind === 'match' ? 'Most senki nem keres olyat, ami nálad van.' : zKind === 'swap' ? 'Nincs cserére kitett holmi. Tegyél ki te elsőként (Kiteszek → Cserébe)!' : 'Most senki nem keres semmit. Te is kiírhatod, mi kell (Kiteszek → Keresek).'}</div>`);
            foot = `<div class="tr-foot"><div class="tr-hint">${zKind === 'want' || zKind === 'match' ? 'Ha eladsz a keresőnek, a pénz (jutalék után) a bankszámládra kerül. A kért holmi legalább félig jó állapotú kell legyen.' : 'Cserénél nincs jutalék. Amit adsz, a másik bármelyik kereskedőnél átveheti.'}</div></div>`;
        } else if (zTab === 'pult') {
            // v0.1.144: kategóriák, tárgyanként csoportosítva, a legolcsóbb darabár elöl
            const q = zQ.trim().toLowerCase();
            const all = zv.open.filter(l => l.kind === 'sell').map(l => ({ ...l, cat: zCatOf(l.key), unit: l.price / Math.max(1, l.count) }));
            const cnt = {}; all.forEach(l => { cnt[l.cat] = (cnt[l.cat] || 0) + 1; });
            const list = all.filter(l => (zCat === 'all' || l.cat === zCat) && (!q || l.name.toLowerCase().includes(q) || l.seller.toLowerCase().includes(q)));
            const groups = {}; list.forEach(l => { (groups[l.key] = groups[l.key] || { key: l.key, name: l.name, offers: [], pcs: 0 }).offers.push(l); groups[l.key].pcs += l.count; });
            const gl = Object.values(groups).map(g => { g.offers.sort((a, b) => a.unit - b.unit); g.min = g.offers[0].unit; g.max = g.offers[g.offers.length - 1].unit; return g; }).sort((a, b) => a.name.localeCompare(b.name, 'hu'));
            const openKey = gl.length === 1 ? gl[0].key : zOpen;
            const unitTxt = (u) => ft(Math.round(u * 100) / 100);
            const chips = `<div class="zs-cats">${ZCATS.filter(([k]) => k === 'all' || cnt[k]).map(([k, l]) => `<button class="${zCat === k ? 'on' : ''}" onclick="zsCat('${k}')">${l}<i>${k === 'all' ? all.length : cnt[k]}</i></button>`).join('')}</div>`;
            const rows = gl.map(g => {
                const isOpen = openKey === g.key;
                const price = g.min === g.max ? unitTxt(g.min) : `${unitTxt(g.min)} – ${unitTxt(g.max)}`;
                const head = `<button class="zs-grp${isOpen ? ' open' : ''}" onclick="zsOpen('${J(g.key)}')"><span class="tr-chip-ic">${tile(g.key)}</span><span class="zs-mid"><b>${E(g.name)}</b><small>${g.offers.length} ajánlat · összesen ${g.pcs} db</small></span><span class="zs-from"><small>darabja</small>${price}</span><span class="zs-car">${isOpen ? '▴' : '▾'}</span></button>`;
                const offers = isOpen ? `<div class="zs-offers">${g.offers.map(l => `<div class="zs-off"><div class="zs-mid"><b>${l.count} db${l.count > 1 ? ` · darabja ${unitTxt(l.unit)}` : ''}</b><small>${E(l.seller)} · még ${zLeft(l.until)}${l.maxDur && typeof l.dur === 'number' ? ` · ${Math.round(l.dur / l.maxDur * 100)}% állapot` : ''}</small></div><button class="zs-buy" onclick="zsBuy('${J(l.id)}','${J(l.name + (l.count > 1 ? ' ×' + l.count : ''))}',${l.price})">${ft(l.price)}</button></div>`).join('')}</div>` : '';
                return head + offers;
            }).join('');
            body = `<input class="zs-q" type="search" placeholder="Keresés, pl. tolózár" value="${E(zQ)}" oninput="zsQ(this.value)">${kinds}${chips}
                ${gl.length ? `<div class="zs-list">${rows}</div>` : `<div class="mk-empty">${zv.open.length ? 'Nincs ilyen ajánlat a pulton.' : 'A pult most üres. Legyél te az első, aki kitesz valamit!'}</div>`}`;
            foot = `<div class="tr-foot"><div class="tr-hint">Nálad: ${ft(zv.cash)} · bankban: ${ft(zv.bank)} (ha a készpénz nem elég, a bankból fizetsz)</div></div>`;
        } else if (zTab === 'sell' && zMode === 'want') {
            const modes = `<div class="zs-cats zs-kinds">${[['sell', 'Pénzért'], ['swap', 'Cserébe'], ['want', 'Keresek']].map(([k, l]) => `<button class="${zMode === k ? 'on' : ''}" onclick="zsMode('${k}')">${l}</button>`).join('')}</div>`;
            body = modes + (zv.bankOpened ? '' : `<div class="zs-warn">Kereséshez bankszámla kell: a pénzt Kálmán a bankszámládról tartja vissza, amíg meg nem jön, amit kérsz.</div>`)
                + `<div class="tr-sec"><span>MIT KERESEL? <small>bárki hozhatja az országból</small></span></div>` + zWantPicker();
            if (zWantKey) {
                const v = (zVals && zVals[zWantKey]) || 1, unit = Math.min(v * zv.cap, Math.max(1, zUnit || Math.round(v * 1.5))), total = unit * zWantN;
                foot = `<div class="tr-foot"><div class="zs-form"><label>Darab<input class="tr-num" type="number" min="1" max="999" value="${zWantN}" inputmode="numeric" onchange="zsWantN(this.value)"></label>
                    <label>Darabár (Ft)<input class="tr-num zs-price" type="number" min="100" step="100" max="${v * zv.cap * 100}" value="${unit * 100}" inputmode="numeric" onchange="zsUnit(this.value)"></label></div>
                    <div class="tr-hint">Összesen <b>${ft(total)}</b>, ezt Kálmán most félreteszi a bankszámládról (bankban: ${ft(zv.bank)}). Ha valaki hoz belőle, a holmit bármelyik kereskedőnél átveheted (Csomagjaim). Ha leveszed a tábláról, a maradék pénz visszajár.</div>
                    <button class="tr-go bg-amber-600" ${zv.mine.length >= zv.slots || !zv.bankOpened || total > zv.bank ? 'disabled' : ''} onclick="zsWantList(${unit})">${!zv.bankOpened ? 'ELŐBB NYISS BANKSZÁMLÁT' : zv.mine.length >= zv.slots ? 'NINCS SZABAD HELYED' : total > zv.bank ? 'NINCS ENNYI A BANKBAN' : `KIÍROM · ${ft(total)}`}</button></div>`;
            } else foot = `<div class="tr-foot"><div class="sg-tip tr-hint">Írd ki, mire van szükséged, és mennyit fizetsz darabjáért. Aki talál ilyet, eladhatja neked bármelyik kereskedőnél.</div></div>`;
        } else if (zTab === 'sell') {
            const modes = `<div class="zs-cats zs-kinds">${[['sell', 'Pénzért'], ['swap', 'Cserébe'], ['want', 'Keresek']].map(([k, l]) => `<button class="${zMode === k ? 'on' : ''}" onclick="zsMode('${k}')">${l}</button>`).join('')}</div>`;
            const cells = zv.inv.map(it => `<button class="inv-tile tr-t${zSel === it.idx ? ' selected' : ''}${it.value ? '' : ' no'}" onclick="zsPick(${it.idx})" title="${E(it.name)}">${tile(it.key)}${it.count > 1 ? `<span class="tile-count">×${it.count}</span>` : ''}</button>`);
            while (cells.length % 5 || cells.length < 10) cells.push('<div class="inv-tile empty"></div>');
            body = modes + (zv.bankOpened || zMode === 'swap' ? '' : `<div class="zs-warn">Kálmán: „Hová küldjem a pénzed?” Eladni csak bankszámlával lehet. Menj el egy bankba, és nyisd meg a bank ablakát: ezzel megnyílik a számlád. Vásárolni enélkül is tudsz.</div>`)
                + `<div class="tr-sec"><span>HÁTIZSÁK <small>koppints, amit kitennél a pultra</small></span></div><div class="tr-grid">${cells.join('')}</div>`;
            const it = zSel !== null && zv.inv.find(x => x.idx === zSel);
            if (it && zMode === 'swap') {
                foot = `<div class="tr-foot"><div class="tr-buyinfo"><span class="tr-chip-ic big">${tile(it.key)}</span><div><b>${E(it.name)}</b>${it.count > 1 ? `<div class="zs-form"><label>Ennyit adsz<input class="tr-num" type="number" min="1" max="${it.count}" value="${zCount}" inputmode="numeric" onchange="zsCount(this.value)"></label></div>` : ''}</div></div>
                    <div class="tr-sec"><span>MIT KÉRSZ CSERÉBE?</span></div>${zWantPicker()}
                    ${zWantKey ? `<div class="zs-form"><label>Ennyit kérsz<input class="tr-num" type="number" min="1" max="999" value="${zWantN}" inputmode="numeric" onchange="zsWantN(this.value)"></label></div>
                    <div class="tr-hint">Cserénél nincs jutalék. Ha valaki elcseréli, amit kaptál, bármelyik kereskedőnél átveheted (Csomagjaim). Az ajánlat ${zv.days} napig él.</div>
                    <button class="tr-go bg-amber-600" ${zv.mine.length >= zv.slots ? 'disabled' : ''} onclick="zsSwapList()">${zv.mine.length >= zv.slots ? 'NINCS SZABAD HELYED' : 'KITESZEM CSERÉRE'}</button>` : ''}</div>`;
            } else if (it) {
                const cap = it.value * zCount * zv.cap, p = Math.min(cap, Math.max(1, zPrice || Math.round(it.value * zCount * 2)));
                const net = p - Math.ceil(p * zv.fee);
                foot = `<div class="tr-foot"><div class="tr-buyinfo"><span class="tr-chip-ic big">${tile(it.key)}</span><div><b>${E(it.name)}</b><small>Legfeljebb ${ft(cap)} lehet az ára · a kereskedő ${ft(it.value * zCount)}-ot adna érte</small></div></div>
                    <div class="zs-form">${it.count > 1 ? `<label>Darab<input class="tr-num" type="number" min="1" max="${it.count}" value="${zCount}" inputmode="numeric" onchange="zsCount(this.value)"></label>` : ''}
                    <label>Ár (Ft)<input class="tr-num zs-price" type="number" min="100" step="100" max="${cap * 100}" value="${p * 100}" inputmode="numeric" onchange="zsPrice(this.value)"></label></div>
                    <div class="tr-hint">Ha elkel, a jutalék után <b>${ft(net)}</b> kerül a bankszámládra. Az ajánlat ${zv.days} napig él.</div>
                    <button class="tr-go bg-amber-600" ${zv.mine.length >= zv.slots || !zv.bankOpened ? 'disabled' : ''} onclick="zsList()">${!zv.bankOpened ? 'ELŐBB NYISS BANKSZÁMLÁT' : zv.mine.length >= zv.slots ? 'NINCS SZABAD HELYED' : `KITESZEM · ${ft(p)}`}</button></div>`;
            } else foot = `<div class="tr-foot"><div class="sg-tip tr-hint">${zMode === 'swap' ? 'Válaszd ki, mit adnál, aztán azt, mit kérsz érte. Bárki elcserélheti veled bármelyik kereskedőnél az országban.' : 'Amit kiteszel, Kálmán elteszi. Bármelyik Zsibárusnál (ahol kereskedő van) megveheti bárki az országban.'}</div></div>`;
        } else if (zTab === 'box') {
            const bx = zv.box || [];
            body = bx.length ? `<div class="zs-list">${bx.map(b => `<div class="zs-row"><span class="tr-chip-ic">${tile(b.key)}</span><div class="zs-mid"><b>${E(b.name)}${b.count > 1 ? ` ×${b.count}` : ''}</b><small>${E(b.from || '')}${b.note ? ` · ${E(b.note)}` : ''}${b.readyAt ? ` · <span style="color:#f0d68a">úton, még ${zLeft(b.readyAt)}</span>` : ''}</small></div>${b.readyAt ? '' : `<button class="zs-buy ghost" onclick="zsBoxTake('${J(b.id)}')">ÁTVESZEM</button>`}</div>`).join('')}</div>`
                : '<div class="mk-empty">Nincs átvehető csomagod.</div>';
            foot = `<div class="tr-foot"><div class="tr-hint">Amit cseréből, a keresésedre vagy futárral kaptál, itt vár rád: bármelyik kereskedőnél (vagy a menedékedben) átveheted. Nem jár le.</div>${bx.filter(b => !b.readyAt).length > 1 ? '<button class="tr-go bg-amber-600" onclick="zsBoxTake()">MINDET ÁTVESZEM</button>' : ''}</div>`;
        } else {
            const left = (l) => l.expired ? '<span style="color:#f0907a">lejárt, vedd vissza</span>' : `még ${zLeft(l.until)}`;
            body = zv.mine.length ? `<div class="zs-list">${zv.mine.map(l => l.kind === 'want'
                ? `<div class="zs-row"><span class="tr-chip-ic">${tile(l.wantKey)}</span><div class="zs-mid"><b>Keresed: ${E(l.wantName)}</b><small>még ${l.left} / ${l.wantCount} db · darabja ${ft(l.unit)} · ${left(l)}</small></div><button class="zs-buy ghost" onclick="zsWantBack('${J(l.id)}')">LEVESZEM</button></div>`
                : l.kind === 'swap'
                ? `<div class="zs-row"><span class="tr-chip-ic">${tile(l.key)}</span><div class="zs-mid"><b>${E(l.name)}${l.count > 1 ? ` ×${l.count}` : ''} → ${E(l.wantName)} ×${l.wantCount}</b><small>csere · ${left(l)}</small></div><button class="zs-buy ghost" onclick="zsBack('${J(l.id)}')">VISSZAVESZEM</button></div>`
                : `<div class="zs-row"><span class="tr-chip-ic">${tile(l.key)}</span><div class="zs-mid"><b>${E(l.name)}${l.count > 1 ? ` ×${l.count}` : ''}</b><small>${ft(l.price)} · ${left(l)}</small></div><button class="zs-buy ghost" onclick="zsBack('${J(l.id)}')">VISSZAVESZEM</button></div>`).join('')}</div>`
                : '<div class="mk-empty">Nincs kint ajánlatod.</div>';
            foot = `<div class="tr-foot"><div class="tr-hint">Hírneved: <b>${E(zv.levelName)}</b> (${zv.sold} eladás${zv.next ? `, a következő szint ${zv.next} eladásnál: több hely, kisebb jutalék` : ''}). Ha valami elkel, értesítést kapsz, és a pénz a bankszámládra kerül.</div></div>`;
        }
        return { body: top + body, foot };
    }
    const zRender = () => { if (view && view.kind === 'trader' && traderTab === 'zsib') renderTrader(); };
    window.zsTab = (t) => { zTab = t; zRender(); };
    window.zsQ = (v) => { zQ = String(v || ''); const pos = document.activeElement && document.activeElement.selectionStart; zRender(); const el = document.querySelector('.zs-q'); if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (e) { /* */ } } };
    window.zsPick = (idx) => { const it = zv && zv.inv.find(x => x.idx === idx); if (!it) return; if (!it.value) return toast('Ezt Kálmán nem vállalja bizományba.'); zSel = zSel === idx ? null : idx; zCount = it.count; zPrice = 0; zRender(); };
    window.zsCount = (v) => { const it = zv && zv.inv.find(x => x.idx === zSel); if (!it) return; zCount = Math.max(1, Math.min(it.count, Math.floor(Number(v)) || 1)); zPrice = 0; zRender(); };
    window.zsPrice = (v) => { zPrice = Math.max(1, Math.round((Number(v) || 0) / 100)); zRender(); };
    window.zsList = () => {
        const it = zv && zv.inv.find(x => x.idx === zSel); if (!it) return;
        const cap = it.value * zCount * zv.cap, p = Math.min(cap, Math.max(1, zPrice || Math.round(it.value * zCount * 2)));
        socket.emit('zsib_list', { buildingId: view.data.buildingId, idx: it.idx, key: it.key, count: zCount, price: p });
    };
    window.zsBuy = (id, name, price) => { if (!confirm(`Megveszed: ${name} – ${M().ftx(price)}?`)) return; socket.emit('zsib_buy', { buildingId: view.data.buildingId, id }); };
    window.zsBack = (id) => socket.emit('zsib_back', { buildingId: view.data.buildingId, id });
    window.zsWantBack = (id) => { if (!confirm('Leveszed a keresést a tábláról? A maradék pénz visszakerül a bankszámládra.')) return; socket.emit('zsib_want_back', { buildingId: view.data.buildingId, id }); };
    window.zsBoxTake = (id) => socket.emit('zsib_box_take', { buildingId: view.data.buildingId, id: id || null });
    window.zsSwapList = () => { const it = zv && zv.inv.find(x => x.idx === zSel); if (!it || !zWantKey) return; socket.emit('zsib_swap_list', { buildingId: view.data.buildingId, idx: it.idx, key: it.key, count: zCount, wantKey: zWantKey, wantCount: zWantN }); };
    window.zsWantList = (unit) => { if (!zWantKey) return; socket.emit('zsib_want_list', { buildingId: view.data.buildingId, wantKey: zWantKey, wantCount: zWantN, unit }); };
    window.zsFill = (id, kind, give, get, n, unit) => {
        if (kind === 'swap' ? !confirm(`Elcseréled? Odaadod: ${give}, kapsz: ${get}.`) : !confirm(`Eladod a keresőnek: ${n} db ${give}, ${M().ftx(n * unit)} (jutalék előtt)?`)) return;
        socket.emit('zsib_fill', { buildingId: view.data.buildingId, id, count: n || undefined });
    };
    socket.on('zsib_view', (d) => {
        if (!d) return;
        if (d.error) { toast(d.error); return; }
        if (d.vals) zVals = d.vals;
        zv = d; if (d.listed) { zSel = null; zWantKey = null; zTab = 'mine'; }
        if (zSel !== null && !d.inv.find(x => x.idx === zSel)) zSel = null;
        if (view && view.kind === 'trader') renderTrader();
        toast(d.message);
    });
    window.trPick = function (idx) {
        if (!view || view.kind !== 'trader') return;
        const it = (view.data.items || []).find(x => x.idx === idx); if (!it) return;
        if (!it.price) return toast('Ezt a kereskedő nem veszi meg.');
        trOrder = trOrder.filter(x => x !== idx);
        if (trSel[idx]) delete trSel[idx]; else { trSel[idx] = it.count; trOrder.push(idx); }
        renderTrader();
        const ch = document.querySelector('.tr-chips'); if (ch) ch.scrollTop = 0; // az új kijelölés látszódjon
    };
    window.trPickAll = function (on) {
        if (!view || view.kind !== 'trader') return;
        trSel = {};
        if (on) (view.data.items || []).forEach(it => { if (it.price) trSel[it.idx] = it.count; });
        renderTrader();
    };
    window.trQty = function (idx, dir) {
        const it = (view.data.items || []).find(x => x.idx === idx); if (!it || !trSel[idx]) return;
        trSel[idx] = Math.max(1, Math.min(it.count, trSel[idx] + dir));
        renderTrader();
    };
    // v0.1.136: a darabszám beírható (a − / + gombok helyett)
    window.trQtySet = function (idx, v) { const it = (view.data.items || []).find(x => x.idx === idx); if (!it || !trSel[idx]) return; trSel[idx] = Math.max(1, Math.min(it.count, Math.floor(Number(v)) || 1)); renderTrader(); };
    window.trBuySet = function (v) { const it = view && view.data && (view.data.shop || []).find(x => x.key === trBuyKey); if (!it) return; trBuyN = Math.max(1, Math.min(it.left, Math.floor(Number(v)) || 1)); renderTrader(); };
    window.trBuyPick = function (key) { trBuyKey = trBuyKey === key ? null : key; trBuyN = 1; renderTrader(); };
    window.trBuyStep = function (d) {
        const it = view && view.data && (view.data.shop || []).find(x => x.key === trBuyKey); if (!it) return;
        trBuyN = d === 99 ? it.left : Math.max(1, Math.min(it.left, trBuyN + d)); renderTrader();
    };
    window.trSellNow = function () {
        if (!view || view.kind !== 'trader') return;
        const list = Object.entries(trSel).map(([i, n]) => { const it = view.data.items.find(x => x.idx === Number(i)); return it ? { idx: it.idx, key: it.key, count: n } : null; }).filter(Boolean);
        if (!list.length) return;
        socket.emit('trader_sell_many', { buildingId: view.data.buildingId, list });
    };
    window.mkBuy = function (key, count) {
        if (!view || view.kind !== 'trader') return;
        socket.emit('trader_buy', { buildingId: view.data.buildingId, key, count });
    };
    window.mkSell = function (idx, key, count) {
        if (!view || view.kind !== 'trader') return;
        socket.emit('trader_sell', { buildingId: view.data.buildingId, idx, key, count });
    };
    socket.on('trader_view', (d) => {
        if (!view || view.kind !== 'trader') { if (d && d.error) toast(d.error); return; }
        if (d.error) { toast(d.error); return; }
        if (d.sold) { trSel = {}; trOrder = []; } // eladás után új helyek: a kijelölés törlődik
        else { // a meglévő kijelölés maradjon, ha a tárgy még ott van
            const keep = {}; Object.entries(trSel).forEach(([i, n]) => { const it = (d.items || []).find(x => x.idx === Number(i)); const old = (view.data.items || []).find(x => x.idx === Number(i)); if (it && old && it.key === old.key) keep[i] = Math.min(n, it.count); }); trSel = keep;
        }
        view.data = d; renderTrader(); toast(d.message);
    });

    // ---------- ZÓNA LÁDA (v0.1.59): pörgetés ----------
    const CK = () => window.SurvivalCrates;
    const imgOf = (key) => { const it = itemOf(key); return it && it.img ? `/images/items/${it.img}.webp` : '/images/icons/cardboard-box.webp'; };
    let crateBusy = false;
    window.openCrate = function (key, index) {
        if (crateBusy) return;
        const it = itemOf(key); if (!it) return;
        view = { kind: 'crate', data: { key, index } };
        show(`${head('📦', 'LÁDA', '', it.name)}
            <div class="ck-win"><div class="ck-mark"></div><div class="ck-strip" id="ck-strip"></div></div>
            <div class="ck-res" id="ck-res">Pörgetés…</div>
            <div class="flex gap-2 mt-3 mk-acts"><button class="flex-1 bg-gray-800 text-white py-2.5 rounded-lg text-xs font-bold" onclick="crateOdds('${J(key)}')">Mi lehet benne?</button><button class="flex-1 bg-gray-800 text-white py-2.5 rounded-lg text-xs font-bold" onclick="mkClose()">Bezár</button></div>`);
        crateBusy = true;
        setTimeout(() => { crateBusy = false; }, 8000);
        socket.emit('crate_open', { key, index });
    };
    window.crateOdds = function (key) {
        const it = itemOf(key) || { name: key };
        const rows = CK().odds(key).map(o => `<div class="ck-odds"><b>${E(o.name)} – ${String(o.pct).replace('.', ',')}%</b><br>${o.items.map(k => `<span class="ii-chip" data-ik="${E(k)}">${E((itemOf(k) || {}).name || k)}</span>`).join(' ')}</div>`).join('<div style="height:6px"></div>');
        view = { kind: 'odds' };
        show(`${head('📦', 'MI LEHET BENNE?', '', it.name)}${rows}
            <div class="flex gap-2 mt-3 mk-acts"><button class="flex-1 bg-gray-800 text-white py-2.5 rounded-lg text-xs font-bold" onclick="mkClose()">Bezár</button></div>`);
    };
    // v0.1.237: a láda színe a tárgy saját ritkasága szerint is (pl. a 6B43 Tier 5-ös, akkor is aranyban látszik, ha a „nagyon ritka” fiókból jött)
    const CK_RANK = ['common', 'rare', 'epic', 'legend'];
    const ckTier = (c) => { try { const it = itemDatabase[c.key]; const t = it && Number(it.tier); const byItem = t >= 5 ? 3 : t === 4 ? 2 : t === 3 ? 1 : 0; return CK_RANK[Math.max(CK_RANK.indexOf(c.tier), byItem)] || c.tier; } catch (e) { return c.tier; } };
    socket.on('crate_result', (d) => {
        crateBusy = false;
        if (!d) return;
        if (d.error) { toast(d.error); if (view && view.kind === 'crate') mkClose(); return; }
        const el = document.getElementById('ck-strip'), res = document.getElementById('ck-res');
        if (!el || !view || view.kind !== 'crate') { toast(d.message); return; }
        el.innerHTML = d.strip.map(c => `<div class="ck-cell ${ckTier(c)}"><img src="${imgOf(c.key)}" alt=""></div>`).join('');
        const cell = 82, win = el.parentElement.clientWidth, at = 36;
        const target = at * cell + cell / 2 - win / 2 + (Math.random() * 40 - 20);
        el.style.transition = 'none'; el.style.transform = 'translateX(0)';
        requestAnimationFrame(() => requestAnimationFrame(() => { el.style.transition = 'transform 4.2s cubic-bezier(.12,.75,.12,1)'; el.style.transform = `translateX(${-target}px)`; }));
        setTimeout(() => {
            if (!res) return;
            res.className = 'ck-res ' + ckTier(d.won);
            res.textContent = d.message;
            if (typeof playSound === 'function') try { playSound(d.won.tier === 'common' ? 'loot' : 'win'); } catch (e) { /* */ }
        }, 4300);
    });

    // ---------- CSERE JÁTÉKOSOK KÖZÖTT ----------
    let trade = null;            // a szerver állapota: { id, me, other }
    let pick = {};               // amit most ajánlok: idx -> darab
    let pickMoney = 0;
    window.tradeRequest = function (name) {
        socket.emit('trade_request', { to: name });
    };
    socket.on('trade_invite', (d) => {
        const from = d && d.from; if (!from) return;
        if (navigator.vibrate) try { navigator.vibrate([120, 60, 120]); } catch (e) { /* */ }
        view = { kind: 'invite', data: { from } };
        show(`${head('🤝', 'CSEREAJÁNLAT', `socket.emit('trade_decline',{from:'${J(from)}'});mkClose()`)}
            <div class="sg-pv-note"><b>${E(from)}</b> cserélni szeretne veled. Mindketten látjátok, mit ad a másik, és csak akkor cserél gazdát bármi, ha mindketten jóváhagyjátok.${d.remote ? `<br><b>Messziről, futárral</b> (${d.remote.km} km): a holmi kb. ${d.remote.hours} óra múlva érkezik, a díj a küldött holmi értékének 2%-a (legalább 100 Ft).` : ''}</div>
            <div class="grid grid-cols-2 gap-2 mt-3 mk-acts"><button class="flex-1 bg-emerald-700 text-white py-2.5 rounded-lg text-xs font-bold" onclick="socket.emit('trade_accept',{from:'${J(from)}'})">Elfogadom</button><button class="flex-1 bg-gray-800 text-white py-2.5 rounded-lg text-xs font-bold" onclick="socket.emit('trade_decline',{from:'${J(from)}'});mkClose()">Nem</button></div>`);
    });
    socket.on('trade_state', (d) => {
        const fresh = !trade || trade.id !== d.id;
        trade = d;
        if (fresh) { pick = {}; pickMoney = 0; typedMoney = null; qtyIdx = null; }
        view = { kind: 'trade' };
        renderTrade();
    });
    socket.on('trade_closed', (d) => {
        if (d && d.info) { toast(d.message); return; }
        const wasTrade = !!trade || (view && (view.kind === 'trade' || view.kind === 'invite'));
        trade = null; pick = {}; pickMoney = 0; qtyIdx = null;
        if (wasTrade && view && (view.kind === 'trade' || view.kind === 'invite')) mkClose();
        if (d && d.message) toast(d.message);
        if (d && d.done && typeof playSound === 'function') try { playSound('loot'); } catch (e) { /* */ }
    });
    socket.on('trade_error', (d) => toast(d && d.message));
    // v0.1.260: üzenet csere közben
    function tradeChatHtml() {
        const me = (typeof player !== 'undefined' && player && player.username) || '';
        const list = (trade && trade.chat) || [];
        return list.length ? list.map(m => `<div style="margin:2px 0"><b style="color:${m.from === me ? '#b9d07a' : '#f0b84a'}">${m.from === me ? 'Te' : E(m.from)}:</b> ${E(m.text)}</div>`).join('')
            : '<div style="color:#8f8a72">Itt írhattok egymásnak a csere közben. Csak ti ketten látjátok, és a csere végén eltűnik.</div>';
    }
    function tradeChatScroll() { const c = document.getElementById('tw-chat-list'); if (c) c.scrollTop = c.scrollHeight; }
    window.mkTradeSay = function () {
        const el = document.getElementById('tw-chat-in'); const v = el && el.value.trim(); if (!v) return;
        socket.emit('trade_say', { text: v }); el.value = ''; el.focus();
    };
    socket.on('trade_chat', (d) => {
        if (!trade || !d || d.id !== trade.id) return;
        const isNew = (d.chat || []).length > ((trade.chat || []).length);
        trade.chat = d.chat || [];
        const c = document.getElementById('tw-chat-list'); if (c) { c.innerHTML = tradeChatHtml(); tradeChatScroll(); }
        const last = trade.chat[trade.chat.length - 1], me = (typeof player !== 'undefined' && player && player.username) || '';
        if (isNew && last && last.from !== me && navigator.vibrate) try { navigator.vibrate(40); } catch (e) { /* */ }
    });

    // v0.1.100: CSEREABLAK két rácsos oldallal (bal: amit te adsz, jobb: amit ő ad), oldalanként 12 hely,
    // alattuk a pénz és a „kész” jelző. A saját tárgyadra koppintva visszaveszed, a másikéra a leírását látod.
    const TRADE_SLOTS = 12;
    function offerHtml(side, mine) {
        const cells = [];
        side.items.forEach(o => cells.push(`<div class="tw-slot full" onclick="${mine ? `mkUnpick(${Number(o.idx)})` : `mkTradeInfo('${J(o.key)}')`}" title="${E(o.name)}">${tile(o.key, o.icon)}${o.count > 1 ? `<span class="tile-count">${o.count}</span>` : ''}${o.kg ? `<span class="mk-kg">${kgTxt(o.kg)}</span>` : ''}</div>`));
        while (cells.length < TRADE_SLOTS) cells.push('<div class="tw-slot"></div>');
        const money = mine
            ? `<input id="mk-tmoney" type="number" inputmode="numeric" min="0" step="100" value="${E(typedMoney !== null ? typedMoney : (side.money ? M().toFt(side.money) : ''))}" placeholder="0" oninput="mkMoneyInput(this.value)" enterkeyhint="done" onkeydown="if(event.key==='Enter'){event.preventDefault();this.blur()}" onblur="mkTradeSend()">`
            : `<div class="tw-mval">${side.money ? M().toFt(side.money).toLocaleString('hu-HU') : '0'}</div>`;
        return `<div class="tw-side${side.ready ? ' ready' : ''}">
            <div class="tw-h"><b>${mine ? 'TE ADOD' : E(side.name).toUpperCase()}</b><i class="tw-lamp" title="${side.ready ? 'Jóváhagyta' : 'Még nem hagyta jóvá'}"></i></div>
            <div class="tw-grid">${cells.join('')}</div>
            <div class="tw-money"><img src="${M().img(5000)}" alt="">${money}<span>Ft</span></div>
            ${mine ? '<div class="tw-mine-cash" id="mk-my-money"></div>' : ''}</div>`;
    }
    window.mkTradeInfo = function (key) { const it = itemOf(key); if (!it) return; if (typeof openItemInfo === 'function') openItemInfo(key); else toast(`${it.name}: ${String(it.desc || '').slice(0, 160)}`); };
    window.mkUnpick = function (idx) { if (!trade) return; delete pick[idx]; mkTradeSend(); };
    // a felajánlott pénz bankjegyekkel és az összeggel (v0.1.66)
    function moneyBox(units) { return units > 0 ? `${cashHtml(units)}<b>${ft(units)}</b>` : ''; }
    function renderTrade() {
        if (!trade) return;
        // v0.1.118: gépelés közben a pénzmezőt nem rajzoljuk újra (a régi mező marad a helyén: nem ugrik a billentyűzet, nem vész el a fókusz)
        const oldIn = document.getElementById('mk-tmoney'), focused = !!(oldIn && document.activeElement === oldIn);
        const oldQ = document.getElementById('mk-tqty'), qFocused = !!(oldQ && document.activeElement === oldQ);
        const oldC = document.getElementById('tw-chat-in'), cFocused = !!(oldC && document.activeElement === oldC), cText = oldC ? oldC.value : ''; // v0.1.260
        // v0.1.117: frissítéskor ne ugorjon vissza a hátizsák (és az ablak) a tetejére
        const keep = ['.mk-pick', '#mk-body', '.mk-card'].map(q => { const el = document.querySelector('#mk-modal ' + q) || (q === '#mk-body' ? document.getElementById('mk-body') : null); return [q, el ? el.scrollTop : 0]; });
        const inv = (typeof player !== 'undefined' && player.inventory) || [];
        const mine = trade.me, other = trade.other;
        const grid = inv.map((s, i) => {
            const n = pick[i] || 0;
            return `<button class="inv-tile${n ? ' mk-picked' : ''}" onclick="mkPick(${i})" title="${E((itemOf(s.key) || {}).name || s.key)}">${tile(s.key)}${s.count > 1 ? `<span class="tile-count">${n ? `${n}/` : ''}${s.count}</span>` : ''}</button>`;
        }).join('');
        show(`${head('🤝', 'CSERE', "socket.emit('trade_cancel')", other.name)}
            <div class="tw-win">
                <div class="tw-sides">${offerHtml(mine, true)}${offerHtml(other, false)}</div>
                <div class="tw-acts">
                    <button class="tw-ok${mine.ready ? ' on' : ''}" onclick="socket.emit('trade_ready',{ready:${mine.ready ? 'false' : 'true'}})">${mine.ready ? 'Mégse kész' : 'Kész, mehet'}</button>
                    <button class="tw-no" onclick="socket.emit('trade_cancel')">Lemondom</button>
                </div>
                <div class="tw-chat" style="margin:6px 0;border:1px solid rgba(240,214,138,.3);border-radius:8px;background:rgba(0,0,0,.35);padding:6px">
                    <div id="tw-chat-list" style="max-height:92px;overflow-y:auto;font-size:12px;line-height:1.35">${tradeChatHtml()}</div>
                    <div style="display:flex;gap:6px;margin-top:6px"><input id="tw-chat-in" maxlength="200" placeholder="Üzenet ${E(other.name)} részére…" autocomplete="off" enterkeyhint="send" onkeydown="if(event.key==='Enter'){event.preventDefault();mkTradeSay()}" style="flex:1;min-width:0;background:#0d0f0c;border:1px solid #4b513d;color:#e9e3cf;border-radius:6px;padding:7px;font-size:13px"><button onclick="mkTradeSay()" style="background:#3f4a2a;border:1px solid #59652f;color:#e9e3cf;border-radius:6px;padding:0 12px;font-weight:800;font-size:12px">KÜLD</button></div>
                </div>
                ${trade.remote ? `<div class="tw-note" style="border:1px solid rgba(240,214,138,.45);border-radius:8px;padding:6px 8px;margin-bottom:6px"><b>Futáros csere</b> (${trade.remote.km} km): amit kapsz, kb. ${trade.remote.hours} óra múlva érkezik, és bármelyik kereskedőnél vagy a menedékedben átveheted (Csomagjaim). A futár díja a küldött holmi értékének 2%-a (legalább 100 Ft), a pénz azonnal a bankszámlára megy.</div>` : ''}
                <div class="tw-note">${other.ready ? `<b>${E(other.name)} már jóváhagyta.</b> ` : ''}A saját tárgyadra koppintva visszaveszed, a másikéra a leírását látod. Ha bárki módosít, újra jóvá kell hagyni. Nálad: ${ft((player && player.money) || 0)}.</div>
            </div>
            <div class="mk-sub">A HÁTIZSÁKOD <small>koppints arra, amit odaadnál</small></div>${qtyBar(inv)}
            <div class="sg-pv-grid mk-pick">${grid || '<span class="sg-pv-empty">Üres a hátizsákod.</span>'}</div>`);
        keep.forEach(([q, top]) => { if (!top) return; const el = q === '#mk-body' ? document.getElementById('mk-body') : document.querySelector('#mk-modal ' + q); if (el) el.scrollTop = top; });
        if (focused) { const el = document.getElementById('mk-tmoney'); if (el && el !== oldIn) el.replaceWith(oldIn); }
        if (qFocused) { const el = document.getElementById('mk-tqty'); if (el && el !== oldQ) el.replaceWith(oldQ); }
        if (cFocused) { const el = document.getElementById('tw-chat-in'); if (el && el !== oldC) el.replaceWith(oldC); }
        else if (cText) { const el = document.getElementById('tw-chat-in'); if (el) el.value = cText; }
        tradeChatScroll();
    }
    // v0.1.152: darabszám beírása (a halmokra koppintva jön fel, nem kell darabonként kattintani)
    let qtyIdx = null;
    function qtyBar(inv) {
        const s = qtyIdx !== null && inv[qtyIdx];
        if (!s || s.count < 2) { qtyIdx = null; return ''; }
        const n = pick[qtyIdx] || 0, name = (itemOf(s.key) || {}).name || s.key;
        const b = 'style="padding:8px 10px;border-radius:8px;font:800 12px var(--sg-font);background:#3f4a2a;color:#e9e3cf;border:2px solid #59652f"';
        return `<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:4px 0 8px;padding:8px;border-radius:10px;background:rgba(0,0,0,.4);border:1px solid rgba(245,184,61,.5)">
            <span class="tr-chip-ic" style="width:34px;height:34px">${tile(s.key)}</span>
            <b style="flex:1;min-width:90px;font:800 12px var(--sg-font);color:#fde68a">${E(name)}<small style="display:block;color:#a7a28f;font-weight:600">nálad ${s.count} db · hányat adsz?</small></b>
            <input id="mk-tqty" class="tr-num" type="number" min="0" max="${s.count}" value="${n || s.count}" inputmode="numeric" enterkeyhint="done" autocomplete="off" onfocus="this.select()" onkeydown="if(event.key==='Enter'){event.preventDefault();mkQtyOk()}" style="width:78px;color:#ffe39a;-webkit-text-fill-color:#ffe39a;caret-color:#ffe39a">
            <button ${b} onclick="document.getElementById('mk-tqty').value=${s.count};mkQtyOk()">MIND</button>
            <button ${b.replace('#3f4a2a', '#b45309').replace('#59652f', '#f5b83d')} onclick="mkQtyOk()">OK</button>
            ${n ? `<button ${b} onclick="document.getElementById('mk-tqty').value=0;mkQtyOk()">KIVESZ</button>` : ''}
            <button ${b} onclick="mkQtyClose()" title="Bezár">✕</button></div>`;
    }
    window.mkQtyOk = function () {
        const inv = (player && player.inventory) || [], s = qtyIdx !== null && inv[qtyIdx]; if (!s) return;
        const el = document.getElementById('mk-tqty'); const v = Math.max(0, Math.min(s.count, Math.floor(Number(el && el.value) || 0)));
        if (v) pick[qtyIdx] = v; else delete pick[qtyIdx];
        qtyIdx = null; if (el) el.blur();
        mkTradeSend();
        renderTrade(); // v0.1.176: a darabszám-sáv azonnal bezárul (ne ragadjon ott, amíg a szerver válaszol)
    };
    window.mkQtyClose = function () { qtyIdx = null; const el = document.getElementById('mk-tqty'); if (el) el.blur(); renderTrade(); };
    // v0.1.66: a beírt összeg nem vész el, ha közben frissül az ablak, és rövid szünet után magától elmegy
    let typedMoney = null, moneyTimer = null;
    window.mkMoneyInput = function (v) {
        typedMoney = v;
        // azonnal látszik a „TE ADOD” részen (bankjegyekkel és összeggel), a szerver rövid szünet után megerősíti
        const box = document.getElementById('mk-my-money');
        const units = Math.min(M().toUnits(Number(String(v).replace(/\s/g, '')) || 0), Math.floor((player && player.money) || 0));
        if (box) box.textContent = '';
        clearTimeout(moneyTimer); // v0.1.118: gépelés közben nem küldjük el (csak ha kilépsz a mezőből, vagy a billentyűzeten Kész/Enter)
    };
    window.mkPick = function (i) {
        const inv = (player && player.inventory) || [], s = inv[i]; if (!s) return;
        if (s.count > 1) { qtyIdx = qtyIdx === i ? null : i; renderTrade(); setTimeout(() => { const el = document.getElementById('mk-tqty'); if (el) { el.focus(); el.select(); } }, 30); return; } // v0.1.152: halomnál beírható a darabszám
        const n = (pick[i] || 0) + 1;
        if (n > s.count) delete pick[i]; else pick[i] = n;
        mkTradeSend();
    };
    window.mkTradeSend = function () {
        if (!trade) return;
        clearTimeout(moneyTimer);
        const el = document.getElementById('mk-tmoney');
        const raw = typedMoney !== null ? typedMoney : (el ? el.value : '');
        const ftv = Number(String(raw).replace(/\s/g, '')) || 0;
        const units = M().toUnits(ftv);
        if (ftv > 0 && units < 1) toast('Legalább 100 Ft-ot adhatsz (100 Ft-os lépésekben).');
        const cash = Math.floor((player && player.money) || 0);
        if (units > cash) toast(`Csak ${ft(cash)} van nálad, annyit ajánlasz.`);
        pickMoney = Math.min(units, cash);
        typedMoney = null;
        socket.emit('trade_offer', { items: Object.entries(pick).map(([idx, count]) => ({ idx: Number(idx), count })), money: pickMoney });
    };
    // ha közben változik a hátizsák (pl. felvesz valamit), a kijelölés érvénytelenné válhat: újrarajzolunk
    window.marketPlayerUpdated = function () {
        if (view && view.kind === 'bank' && player) { // v0.1.146: lottó, biztosítás után is frissül a készpénz (újranyitás nélkül)
            view.data.cash = player.money || 0;
            const el = document.getElementById('mk-bank-cash'); if (el) el.textContent = ft(view.data.cash);
        }
        if (view && view.kind === 'wallet') openWallet();
        if (trade && view && view.kind === 'trade') {
            const inv = (player && player.inventory) || [];
            Object.keys(pick).forEach(i => { if (!inv[i] || pick[i] > inv[i].count) delete pick[i]; });
            if (document.activeElement && (document.activeElement.id === 'mk-tmoney' || document.activeElement.id === 'mk-tqty')) return; // gépelés közben nem rajzoljuk újra
            renderTrade();
        }
    };
})();
