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
    function show(html) { const m = modal(); document.getElementById('mk-body').innerHTML = html; m.classList.remove('hidden'); }
    function head(icon, title, closeJs, sub) { // v0.1.55: ugyanolyan fejléc, mint a Zsákmány ablakban
        return `<div class="flex justify-between items-start mb-2 border-b border-amber-500/30 pb-2">
            <div class="min-w-0"><h2 class="text-sm font-bold text-amber-300 tracking-wider">${icon} ${E(title)}</h2>${sub ? `<div class="text-[11px] text-emerald-300/80 truncate">${E(sub)}</div>` : ''}</div>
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
            ${w ? `<div class="grid grid-cols-2 gap-2 mt-3 mk-acts"><button class="flex-1 bg-emerald-700 text-white py-2.5 rounded-lg text-xs font-bold" ${loose ? '' : 'disabled'} onclick="socket.emit('wallet_move',{dir:'in',all:true})">Mind a tárcába</button><button class="flex-1 bg-gray-800 text-white py-2.5 rounded-lg text-xs font-bold" ${inW ? '' : 'disabled'} onclick="socket.emit('wallet_move',{dir:'out',all:true})">Mind ki</button></div>` : ''}
            <div class="mk-sum bank"><span>BANKSZÁMLA</span><b>${ft(p.bank || 0)}</b></div>
            <div class="sg-pv-note">A kapott pénz a hátizsákba kerül; fizetésnél előbb onnan fogy. Halálkor a nálad lévő készpénz (tárcával együtt) <b>zsákban</b> marad ott, ahol elestél. A <b>bankban</b> tartott pénz megmarad. Bankot a térképen a ${typeof sgEmojiIcon === 'function' ? sgEmojiIcon('🏦', 'mk-inline') : ''} jel mutat.</div>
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

    // ---------- BANK ----------
    window.openBank = function (b) {
        if (!b) return;
        view = { kind: 'bank', data: { buildingId: b.id, name: b.name || 'Bank', cash: (player && player.money) || 0, bank: (player && player.bank) || 0 } };
        renderBank();
        socket.emit('bank_open', { buildingId: b.id });
    };
    function renderBank() {
        const d = view.data;
        show(`${head('🏦', 'BANK', '', d.name)}
            <div class="mk-sum"><span>KÉSZPÉNZ</span><b>${ft(d.cash)}</b></div>
            <div class="mk-sum bank"><span>SZÁMLÁD</span><b>${ft(d.bank)}</b></div>
            <div class="mk-row"><input id="mk-amt" type="number" inputmode="numeric" min="100" step="100" placeholder="Összeg (Ft)"><span>Ft</span></div>
            <div class="mk-quick">${[1000, 5000, 10000, 50000].map(v => `<button onclick="document.getElementById('mk-amt').value=${v}">${M().fmt(v)}</button>`).join('')}</div>
            <div class="grid grid-cols-2 gap-2 mt-3 mk-acts">
                <button class="flex-1 bg-emerald-700 text-white py-2.5 rounded-lg text-xs font-bold" onclick="mkBank('in')">Befizetem</button>
                <button class="flex-1 bg-amber-700 text-white py-2.5 rounded-lg text-xs font-bold" onclick="mkBank('out')">Felveszem</button>
                <button class="flex-1 bg-gray-800 text-white py-2.5 rounded-lg text-xs font-bold" onclick="mkBank('in',true)">Mindet be</button>
                <button class="flex-1 bg-gray-800 text-white py-2.5 rounded-lg text-xs font-bold" onclick="mkBank('out',true)">Mindet ki</button>
            </div>
            <div class="sg-pv-note">A számlán lévő pénz halál után is megmarad. 100 Ft-os lépésekben lehet mozgatni.</div>
            <div class="mk-sub" style="margin-top:10px">ÁTUTALÁS <small>bárkinek, a számládról az övére · díj: 2%, legalább 100 Ft</small></div>
            <div class="mk-row"><input id="mk-tr-to" type="text" placeholder="Kinek? (túlélő neve)" autocomplete="off"></div>
            <div class="mk-row"><input id="mk-tr-amt" type="number" inputmode="numeric" min="100" step="100" placeholder="Összeg (Ft)"><span>Ft</span><button onclick="mkTransfer()">UTALOK</button></div>
            ${safeHtml(d)}
            ${typeof bankExtrasHtml === 'function' ? bankExtrasHtml(d.buildingId) : ''}`);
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

    // ---------- KERESKEDŐ (csak felvásárol) ----------
    window.openTrader = function (b) {
        if (!b) return;
        view = { kind: 'trader', data: { buildingId: b.id, name: b.name || 'Kereskedő', items: null, left: 0, daily: 0, cash: 0 } };
        renderTrader();
        socket.emit('trader_open', { buildingId: b.id });
    };
    function renderTrader() {
        const d = view.data;
        const list = d.items === null ? '<div class="mk-empty">Betöltés…</div>'
            : !d.items.length ? '<div class="mk-empty">Nincs nálad semmi, amit eladhatnál.</div>'
            : d.items.map(it => `<div class="flex items-center gap-3 p-2 rounded-xl bg-black/30 border border-emerald-800/60${it.price ? '' : ' opacity-50'}">
                <div class="inv-tile shrink-0" style="width:2.75rem">${tile(it.key, it.icon)}${it.count > 1 ? `<span class="tile-count">×${it.count}</span>` : ''}</div>
                <div class="flex-1 min-w-0"><div class="text-xs font-bold text-white truncate">${E(it.name)}</div><div class="text-[10px] text-emerald-400/80 truncate">${it.price ? `${ft(it.price)} / db` : 'Ezt nem veszi meg'}${it.kg ? ` · ${kgTxt(it.kg)}` : ''}${it.treasure ? ' · kincs, nem számít a keretbe' : ''}</div></div>
                ${it.price ? `<div class="flex flex-col gap-1 shrink-0"><button class="bg-emerald-800 hover:bg-emerald-700 border border-emerald-500/60 text-emerald-100 px-3 py-1.5 rounded-lg text-[11px] font-bold" onclick="mkSell(${it.idx},'${J(it.key)}',1)">Eladom</button>${it.count > 1 ? `<button class="bg-emerald-800 hover:bg-emerald-700 border border-emerald-500/60 text-emerald-100 px-3 py-1.5 rounded-lg text-[11px] font-bold" onclick="mkSell(${it.idx},'${J(it.key)}',${it.count})">Mind: ${ft(it.price * it.count)}</button>` : ''}</div>` : ''}
            </div>`).join('');
        const buy = traderTab === 'buy';
        const shop = !d.shop ? '<div class="mk-empty">Betöltés…</div>' : d.shop.map(it => `<div class="flex items-center gap-3 p-2 rounded-xl bg-black/30 border border-emerald-800/60${it.left ? '' : ' opacity-50'}">
                <div class="inv-tile shrink-0" style="width:2.75rem">${tile(it.key, it.icon)}</div>
                <div class="flex-1 min-w-0"><div class="text-xs font-bold text-white truncate">${E(it.name)}</div><div class="text-[10px] text-emerald-400/80 truncate">${ft(it.price)} / db · ma még ${it.left} db${CK() && CK().CRATES[it.key] ? ` · <a href="#" onclick="event.preventDefault();crateOdds('${J(it.key)}')" style="color:#e9c45a">mi lehet benne?</a>` : ''}</div></div>
                ${it.left ? `<div class="flex flex-col gap-1 shrink-0"><button class="bg-emerald-800 hover:bg-emerald-700 border border-emerald-500/60 text-emerald-100 px-3 py-1.5 rounded-lg text-[11px] font-bold" onclick="mkBuy('${J(it.key)}',1)">Veszek</button>${it.left > 1 ? `<button class="bg-emerald-800 hover:bg-emerald-700 border border-emerald-500/60 text-emerald-100 px-3 py-1.5 rounded-lg text-[11px] font-bold" onclick="mkBuy('${J(it.key)}',${Math.min(5, it.left)})">${Math.min(5, it.left)} db</button>` : ''}</div>` : ''}
            </div>`).join('');
        show(`${head('💰', 'KERESKEDŐ', '', d.name)}
            <div class="grid grid-cols-2 gap-2 mb-2"><button class="flex-1 ${buy ? 'bg-gray-800 opacity-60' : 'bg-emerald-700'} text-white py-2 rounded-lg text-xs font-bold" onclick="mkTraderTab('sell')">Eladás</button><button class="flex-1 ${buy ? 'bg-emerald-700' : 'bg-gray-800 opacity-60'} text-white py-2 rounded-lg text-xs font-bold" onclick="mkTraderTab('buy')">Vásárlás</button></div>
            <div class="text-[10px] text-emerald-400/80 font-mono mb-2">Készpénz: ${ft(d.cash)}${buy ? '' : ` · Mai keret: ${ft(d.left)} / ${ft(d.daily)}`}</div>
            <div class="flex flex-col gap-2 overflow-y-auto pr-1 mk-list">${buy ? shop : list}</div>
            <div class="text-[10px] text-amber-300/80 mt-2 text-center">${buy ? 'Csak alapdolgokat és ládákat árul, fejenként napi korláttal. A ládát a Készletben nyithatod ki.' : 'Amit eladsz, azt a kereskedő megtartja.'}</div>
            <div class="flex gap-2 mt-3 mk-acts"><button class="flex-1 bg-gray-800 text-white py-2.5 rounded-lg text-xs font-bold" onclick="mkClose()">Bezár</button></div>`);
    }
    let traderTab = 'sell';
    window.mkTraderTab = function (t) { traderTab = t === 'buy' ? 'buy' : 'sell'; if (view && view.kind === 'trader') renderTrader(); };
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
        const rows = CK().odds(key).map(o => `<div class="ck-odds"><b>${E(o.name)} – ${String(o.pct).replace('.', ',')}%</b><br>${o.items.map(k => E((itemOf(k) || {}).name || k)).join(', ')}</div>`).join('<div style="height:6px"></div>');
        view = { kind: 'odds' };
        show(`${head('📦', 'MI LEHET BENNE?', '', it.name)}${rows}
            <div class="flex gap-2 mt-3 mk-acts"><button class="flex-1 bg-gray-800 text-white py-2.5 rounded-lg text-xs font-bold" onclick="mkClose()">Bezár</button></div>`);
    };
    socket.on('crate_result', (d) => {
        crateBusy = false;
        if (!d) return;
        if (d.error) { toast(d.error); if (view && view.kind === 'crate') mkClose(); return; }
        const el = document.getElementById('ck-strip'), res = document.getElementById('ck-res');
        if (!el || !view || view.kind !== 'crate') { toast(d.message); return; }
        el.innerHTML = d.strip.map(c => `<div class="ck-cell ${c.tier}"><img src="${imgOf(c.key)}" alt=""></div>`).join('');
        const cell = 82, win = el.parentElement.clientWidth, at = 36;
        const target = at * cell + cell / 2 - win / 2 + (Math.random() * 40 - 20);
        el.style.transition = 'none'; el.style.transform = 'translateX(0)';
        requestAnimationFrame(() => requestAnimationFrame(() => { el.style.transition = 'transform 4.2s cubic-bezier(.12,.75,.12,1)'; el.style.transform = `translateX(${-target}px)`; }));
        setTimeout(() => {
            if (!res) return;
            res.className = 'ck-res ' + d.won.tier;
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
            <div class="sg-pv-note"><b>${E(from)}</b> cserélni szeretne veled. Mindketten látjátok, mit ad a másik, és csak akkor cserél gazdát bármi, ha mindketten jóváhagyjátok.</div>
            <div class="grid grid-cols-2 gap-2 mt-3 mk-acts"><button class="flex-1 bg-emerald-700 text-white py-2.5 rounded-lg text-xs font-bold" onclick="socket.emit('trade_accept',{from:'${J(from)}'})">Elfogadom</button><button class="flex-1 bg-gray-800 text-white py-2.5 rounded-lg text-xs font-bold" onclick="socket.emit('trade_decline',{from:'${J(from)}'});mkClose()">Nem</button></div>`);
    });
    socket.on('trade_state', (d) => {
        const fresh = !trade || trade.id !== d.id;
        trade = d;
        if (fresh) { pick = {}; pickMoney = 0; typedMoney = null; }
        view = { kind: 'trade' };
        renderTrade();
    });
    socket.on('trade_closed', (d) => {
        if (d && d.info) { toast(d.message); return; }
        const wasTrade = !!trade || (view && (view.kind === 'trade' || view.kind === 'invite'));
        trade = null; pick = {}; pickMoney = 0;
        if (wasTrade && view && (view.kind === 'trade' || view.kind === 'invite')) mkClose();
        if (d && d.message) toast(d.message);
        if (d && d.done && typeof playSound === 'function') try { playSound('loot'); } catch (e) { /* */ }
    });
    socket.on('trade_error', (d) => toast(d && d.message));

    function offerHtml(side, mine) {
        const it = side.items.map(o => `<div class="inv-tile" title="${E(o.name)}">${tile(o.key, o.icon)}${o.count > 1 ? `<span class="tile-count">${o.count}</span>` : ''}${o.kg ? `<span class="mk-kg">${kgTxt(o.kg)}</span>` : ''}</div>`).join('');
        return `<div class="mk-offer${side.ready ? ' ready' : ''}"><div class="mk-offer-h"><b>${mine ? 'TE ADOD' : E(side.name).toUpperCase() + ' ADJA'}</b>${side.ready ? '<em>KÉSZ</em>' : ''}</div>
            <div class="mk-offer-g">${it || (side.money ? '' : '<span class="mk-empty">semmi</span>')}</div>
            <div class="mk-offer-m"${mine ? ' id="mk-my-money"' : ''}>${moneyBox(side.money)}</div></div>`;
    }
    // a felajánlott pénz bankjegyekkel és az összeggel (v0.1.66)
    function moneyBox(units) { return units > 0 ? `${cashHtml(units)}<b>${ft(units)}</b>` : ''; }
    function renderTrade() {
        if (!trade) return;
        const focused = document.activeElement && document.activeElement.id === 'mk-tmoney';
        const inv = (typeof player !== 'undefined' && player.inventory) || [];
        const mine = trade.me, other = trade.other;
        const grid = inv.map((s, i) => {
            const n = pick[i] || 0;
            return `<button class="inv-tile${n ? ' mk-picked' : ''}" onclick="mkPick(${i})" title="${E((itemOf(s.key) || {}).name || s.key)}">${tile(s.key)}${s.count > 1 ? `<span class="tile-count">${n ? `${n}/` : ''}${s.count}</span>` : ''}</button>`;
        }).join('');
        show(`${head('🤝', 'CSERE', "socket.emit('trade_cancel')", other.name)}
            <div class="mk-trade">${offerHtml(mine, true)}${offerHtml(other, false)}</div>
            <div class="mk-sub">A HÁTIZSÁKOD <small>koppints arra, amit odaadnál (többször: több darab)</small></div>
            <div class="sg-pv-grid mk-pick">${grid || '<span class="sg-pv-empty">Üres a hátizsákod.</span>'}</div>
            <div class="mk-sub">KÉSZPÉNZ <small>nálad: ${ft((player && player.money) || 0)} · beírás után magától elküldi</small></div>
            <div class="mk-row"><input id="mk-tmoney" type="number" inputmode="numeric" min="0" step="100" value="${E(typedMoney !== null ? typedMoney : (pickMoney ? M().toFt(pickMoney) : ''))}" placeholder="Készpénz (Ft)" oninput="mkMoneyInput(this.value)" onkeydown="if(event.key==='Enter'){this.blur();mkTradeSend()}" onblur="mkTradeSend()"><span>Ft</span><button class="shrink-0 bg-emerald-800 hover:bg-emerald-700 border border-emerald-500/60 text-emerald-100 px-3 py-1.5 rounded-lg text-[11px] font-bold" onclick="mkTradeSend()">Ajánlom</button></div>
            <div class="grid grid-cols-2 gap-2 mt-3 mk-acts">
                <button class="flex-1 ${mine.ready ? 'bg-amber-700' : 'bg-emerald-700'} text-white py-2.5 rounded-lg text-xs font-bold" onclick="socket.emit('trade_ready',{ready:${mine.ready ? 'false' : 'true'}})">${mine.ready ? 'Mégse kész' : 'Kész, mehet'}</button>
                <button class="flex-1 bg-red-800 text-white py-2.5 rounded-lg text-xs font-bold" onclick="socket.emit('trade_cancel')">Lemondom</button>
            </div>
            <div class="text-[10px] text-amber-300/80 mt-2 text-center">${other.ready ? `${E(other.name)} már jóváhagyta. ` : ''}Ha bármelyikőtök módosít az ajánlaton, mindkettőtöknek újra jóvá kell hagynia. Cserélni 50 méteren belül lehet.</div>`);
        if (focused) { const el = document.getElementById('mk-tmoney'); if (el) { el.focus(); try { const v = el.value; el.value = ''; el.value = v; } catch (e) { /* */ } } }
    }
    // v0.1.66: a beírt összeg nem vész el, ha közben frissül az ablak, és rövid szünet után magától elmegy
    let typedMoney = null, moneyTimer = null;
    window.mkMoneyInput = function (v) {
        typedMoney = v;
        // azonnal látszik a „TE ADOD” részen (bankjegyekkel és összeggel), a szerver rövid szünet után megerősíti
        const box = document.getElementById('mk-my-money');
        const units = Math.min(M().toUnits(Number(String(v).replace(/\s/g, '')) || 0), Math.floor((player && player.money) || 0));
        if (box) { box.innerHTML = moneyBox(units); const g = box.previousElementSibling; const em = g && g.querySelector('.mk-empty'); if (em) em.style.display = units > 0 ? 'none' : ''; }
        clearTimeout(moneyTimer);
        moneyTimer = setTimeout(() => mkTradeSend(), 800);
    };
    window.mkPick = function (i) {
        const inv = (player && player.inventory) || [], s = inv[i]; if (!s) return;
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
        if (view && view.kind === 'wallet') openWallet();
        if (trade && view && view.kind === 'trade') {
            const inv = (player && player.inventory) || [];
            Object.keys(pick).forEach(i => { if (!inv[i] || pick[i] > inv[i].count) delete pick[i]; });
            if (document.activeElement && document.activeElement.id === 'mk-tmoney') return; // gépelés közben nem rajzoljuk újra
            renderTrade();
        }
    };
})();
