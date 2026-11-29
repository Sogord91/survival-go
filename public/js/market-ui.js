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
    socket.on('wallet_result', (d) => { if (d && d.error) toast(d.error); });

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
            <div class="sg-pv-note">A számlán lévő pénz halál után is megmarad. 100 Ft-os lépésekben lehet mozgatni.</div>`);
    }
    window.mkBank = function (dir, all) {
        if (!view || view.kind !== 'bank') return;
        const ftv = Number((document.getElementById('mk-amt') || {}).value) || 0;
        const amount = M().toUnits(ftv);
        if (!all && amount < 1) { toast('Adj meg legalább 100 Ft-ot!'); return; }
        socket.emit('bank_move', { buildingId: view.data.buildingId, dir, amount, all: !!all });
    };
    socket.on('bank_view', (d) => {
        if (!view || view.kind !== 'bank') { if (d && d.error) toast(d.error); return; }
        if (d.error) { toast(d.error); return; }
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
                <div class="flex-1 min-w-0"><div class="text-xs font-bold text-white truncate">${E(it.name)}</div><div class="text-[10px] text-emerald-400/80 truncate">${it.price ? `${ft(it.price)} / db` : 'Ezt nem veszi meg'}${it.kg ? ` · ${kgTxt(it.kg)}` : ''}</div></div>
                ${it.price ? `<div class="flex flex-col gap-1 shrink-0"><button class="bg-emerald-800 hover:bg-emerald-700 border border-emerald-500/60 text-emerald-100 px-3 py-1.5 rounded-lg text-[11px] font-bold" onclick="mkSell(${it.idx},'${J(it.key)}',1)">Eladom</button>${it.count > 1 ? `<button class="bg-emerald-800 hover:bg-emerald-700 border border-emerald-500/60 text-emerald-100 px-3 py-1.5 rounded-lg text-[11px] font-bold" onclick="mkSell(${it.idx},'${J(it.key)}',${it.count})">Mind: ${ft(it.price * it.count)}</button>` : ''}</div>` : ''}
            </div>`).join('');
        show(`${head('💰', 'KERESKEDŐ', '', d.name)}
            <div class="text-[10px] text-emerald-400/80 font-mono mb-2">Készpénz: ${ft(d.cash)} · Mai keret: ${ft(d.left)} / ${ft(d.daily)}</div>
            <div class="flex flex-col gap-2 overflow-y-auto pr-1 mk-list">${list}</div>
            <div class="text-[10px] text-amber-300/80 mt-2 text-center">A kereskedő egyelőre csak felvásárol.</div>
            <div class="flex gap-2 mt-3 mk-acts"><button class="flex-1 bg-gray-800 text-white py-2.5 rounded-lg text-xs font-bold" onclick="mkClose()">Bezár</button></div>`);
    }
    window.mkSell = function (idx, key, count) {
        if (!view || view.kind !== 'trader') return;
        socket.emit('trader_sell', { buildingId: view.data.buildingId, idx, key, count });
    };
    socket.on('trader_view', (d) => {
        if (!view || view.kind !== 'trader') { if (d && d.error) toast(d.error); return; }
        if (d.error) { toast(d.error); return; }
        view.data = d; renderTrader(); toast(d.message);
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
        if (fresh) { pick = {}; pickMoney = 0; }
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
            <div class="mk-offer-g">${it || '<span class="mk-empty">semmi</span>'}</div>
            ${side.money ? `<div class="mk-offer-m">${cashHtml(side.money)}<b>${ft(side.money)}</b></div>` : ''}</div>`;
    }
    function renderTrade() {
        if (!trade) return;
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
            <div class="mk-row"><input id="mk-tmoney" type="number" inputmode="numeric" min="0" step="100" value="${pickMoney ? M().toFt(pickMoney) : ''}" placeholder="Készpénz (Ft)"><span>Ft</span><button class="shrink-0 bg-emerald-800 hover:bg-emerald-700 border border-emerald-500/60 text-emerald-100 px-3 py-1.5 rounded-lg text-[11px] font-bold" onclick="mkTradeSend()">Ajánlom</button></div>
            <div class="grid grid-cols-2 gap-2 mt-3 mk-acts">
                <button class="flex-1 ${mine.ready ? 'bg-amber-700' : 'bg-emerald-700'} text-white py-2.5 rounded-lg text-xs font-bold" onclick="socket.emit('trade_ready',{ready:${mine.ready ? 'false' : 'true'}})">${mine.ready ? 'Mégse kész' : 'Kész, mehet'}</button>
                <button class="flex-1 bg-red-800 text-white py-2.5 rounded-lg text-xs font-bold" onclick="socket.emit('trade_cancel')">Lemondom</button>
            </div>
            <div class="text-[10px] text-amber-300/80 mt-2 text-center">${other.ready ? `${E(other.name)} már jóváhagyta. ` : ''}Ha bármelyikőtök módosít az ajánlaton, mindkettőtöknek újra jóvá kell hagynia. Cserélni 50 méteren belül lehet.</div>`);
    }
    window.mkPick = function (i) {
        const inv = (player && player.inventory) || [], s = inv[i]; if (!s) return;
        const n = (pick[i] || 0) + 1;
        if (n > s.count) delete pick[i]; else pick[i] = n;
        mkTradeSend();
    };
    window.mkTradeSend = function () {
        if (!trade) return;
        const el = document.getElementById('mk-tmoney');
        if (el) pickMoney = M().toUnits(Number(el.value) || 0);
        socket.emit('trade_offer', { items: Object.entries(pick).map(([idx, count]) => ({ idx: Number(idx), count })), money: pickMoney });
    };
    // ha közben változik a hátizsák (pl. felvesz valamit), a kijelölés érvénytelenné válhat: újrarajzolunk
    window.marketPlayerUpdated = function () {
        if (view && view.kind === 'wallet') openWallet();
        if (trade && view && view.kind === 'trade') {
            const inv = (player && player.inventory) || [];
            Object.keys(pick).forEach(i => { if (!inv[i] || pick[i] > inv[i].count) delete pick[i]; });
            renderTrade();
        }
    };
})();
