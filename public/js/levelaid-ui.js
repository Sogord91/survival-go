// levelaid-ui.js – VÁROSHÁZI SEGÉLY ablak (v0.1.147). A szerver oldala: server.js aid_open / aid_claim
(function () {
    const E = (s) => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const J = (s) => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const item = (k) => (typeof itemDatabase !== 'undefined' && itemDatabase[k]) || null;
    const tile = (k) => { const it = item(k); return typeof tileIconHtml === 'function' && it ? tileIconHtml(it) : ''; };
    const ft = (u) => (window.SurvivalMoney ? SurvivalMoney.ftx(u) : u * 100 + ' Ft');
    let curB = null;
    function modal() {
        let m = document.getElementById('la-modal');
        if (!m) {
            m = document.createElement('div');
            m.id = 'la-modal';
            m.className = 'fixed inset-0 modal hidden flex items-center justify-center p-4 z-[3360]';
            m.innerHTML = '<div class="hud-panel w-full max-w-sm rounded-2xl p-5 flex flex-col max-h-[88vh] shadow-2xl clipped-panel border-amber-500/70 mk-card"><div id="la-body" class="flex flex-col min-h-0 overflow-y-auto"></div></div>';
            m.addEventListener('click', (e) => { if (e.target === m) laClose(); });
            document.body.appendChild(m);
        }
        return m;
    }
    window.laClose = function () { curB = null; const m = document.getElementById('la-modal'); if (m) m.classList.add('hidden'); };
    window.openLevelAid = function (b) {
        if (!b) return;
        curB = b;
        socket.emit('aid_open', { buildingId: b.id });
    };
    window.laClaim = function (id) { socket.emit('aid_claim', { buildingId: id }); };
    function render(v) {
        const m = modal();
        const rows = v.pack ? v.pack.items.filter(([k]) => item(k)).map(([k, n]) => `<div class="flex items-center gap-3 p-2 rounded-xl bg-black/30 border border-emerald-800/60">
            <div class="inv-tile shrink-0" style="width:2.75rem">${tile(k)}</div>
            <div class="flex-1 min-w-0"><div class="text-xs font-bold text-white truncate">${E(item(k).name)}</div><div class="text-[10px] text-emerald-400/80">${n} db</div></div></div>`).join('') : '';
        const body = v.pack
            ? `<div class="sg-tip text-[11px] text-emerald-200/90 mb-2">A Zóna túlélőit segítik itt: minden 5. szint után jár egy csomag.${v.pending.length > 1 ? ` Még <b>${v.pending.length}</b> csomag vár rád, egyenként veheted át őket.` : ''}</div>
               <div class="text-xs font-bold text-amber-200 mb-1">${E(v.pack.title)} <span class="text-emerald-400/80 font-normal">(${v.pack.level}. szint)</span></div>
               <div class="flex flex-col gap-2 mb-2">${rows}${v.pack.money ? `<div class="text-[11px] text-emerald-200/90 px-1">és ${E(ft(v.pack.money))} készpénz</div>` : ''}</div>
               ${v.pack.note ? `<div class="text-[11px] text-amber-200/80 mb-2">${E(v.pack.note)}</div>` : ''}
               <button class="w-full bg-emerald-800 hover:bg-emerald-700 border border-emerald-500/60 text-emerald-100 py-2.5 rounded-lg text-xs font-bold" onclick="laClaim('${J(v.buildingId)}')">Átveszem</button>`
            : `<div class="text-[11px] text-emerald-200/90 mb-2">Most nincs átvehető segélyed. A következő csomag a ${v.next}. szinten jár (most ${v.level}. szintű vagy).</div>`;
        document.getElementById('la-body').innerHTML = `<div class="flex justify-between items-start mb-2 border-b border-amber-500/30 pb-2">
            <div class="min-w-0"><h2 class="text-sm font-bold text-amber-300 tracking-wider">VÁROSHÁZI SEGÉLY</h2><div class="text-[11px] text-emerald-300/80 truncate">${E(v.name)}</div></div>
            <button onclick="laClose()" class="sg-hub-x shrink-0 ml-2" style="margin-right:6px" aria-label="Bezár">✕</button></div>
            ${body}${window.SurvivalDrive && SurvivalDrive.active(Date.now()) ? `<button class="w-full mt-3 bg-amber-800 hover:bg-amber-700 border border-amber-500/60 text-amber-100 py-2.5 rounded-lg text-xs font-bold" onclick="openDrive(curBRef())">KARÁCSONYI SEGÉLYGYŰJTÉS</button>` : ''}<div class="flex gap-2 mt-3"><button class="flex-1 bg-gray-800 text-white py-2.5 rounded-lg text-xs font-bold" onclick="laClose()">Bezár</button></div>`;
        m.classList.remove('hidden');
    }
    // ===== KARÁCSONYI SEGÉLYGYŰJTÉS (v0.1.151) =====
    window.openDrive = function (b) { if (!b) return; curB = b; socket.emit('drive_open', { buildingId: b.id }); };
    window.drvGive = function (id, key, all) { socket.emit('drive_give', { buildingId: id, key, all: !!all, count: all ? 0 : (window.SurvivalDrive ? SurvivalDrive.ACCEPT[key] : 1) }); };
    window.drvClaim = function (id) { socket.emit('drive_claim', { buildingId: id }); };
    function renderDrive(v) {
        const m = modal();
        const pct = Math.min(100, Math.round(v.total / v.goal * 100)), done = v.total >= v.goal;
        const rows = v.items.map(x => { const it = item(x.key); if (!it) return ''; const pts = Math.floor(x.have / x.per);
            return `<div class="flex items-center gap-2 p-2 rounded-xl bg-black/30 border border-emerald-800/60">
            <div class="inv-tile shrink-0" style="width:2.5rem">${tile(x.key)}</div>
            <div class="flex-1 min-w-0"><div class="text-xs font-bold text-white truncate">${E(it.name)}</div><div class="text-[10px] text-emerald-400/80">nálad: ${x.have} db · ${x.per > 1 ? x.per + ' db = 1 pont' : '1 db = 1 pont'}</div></div>
            <button class="bg-emerald-900 border border-emerald-600/60 text-emerald-100 px-2 py-1.5 rounded-lg text-[10px] font-bold" onclick="drvGive('${J(v.buildingId)}','${J(x.key)}')">${x.per}</button>
            <button class="bg-amber-800 border border-amber-500/60 text-amber-100 px-2 py-1.5 rounded-lg text-[10px] font-bold" onclick="drvGive('${J(v.buildingId)}','${J(x.key)}',true)">MIND (+${pts})</button></div>`; }).join('');
        const top = v.top.map((t, i) => `<div class="flex justify-between text-[11px] text-emerald-200/90"><span>${i + 1}. ${E(t.name)}</span><b>${t.pts}</b></div>`).join('');
        const reward = done
            ? (v.claimed ? '<div class="text-[11px] text-emerald-300 mb-2">A jutalmadat már átvetted. Köszönjük!</div>'
                : v.mine >= v.minPts ? `<button class="w-full bg-amber-700 border border-amber-400 text-amber-50 py-2.5 rounded-lg text-xs font-bold mb-2" onclick="drvClaim('${J(v.buildingId)}')">A CÉL ÖSSZEGYŰLT: TÉLI LÁDA ÁTVÉTELE</button>`
                : `<div class="text-[11px] text-amber-200/80 mb-2">A cél összegyűlt! A Téli Ládához legalább ${v.minPts} pontnyi saját adomány kell.</div>`)
            : `<div class="text-[11px] text-emerald-200/90 mb-2">Ha az ország összegyűjti a ${v.goal} pontot, minden adományozó (legalább ${v.minPts} ponttal) átvehet itt egy <b>Téli Ládát</b>.</div>`;
        document.getElementById('la-body').innerHTML = `<div class="flex justify-between items-start mb-2 border-b border-amber-500/30 pb-2">
            <div class="min-w-0"><h2 class="text-sm font-bold text-amber-300 tracking-wider">KARÁCSONYI SEGÉLYGYŰJTÉS</h2><div class="text-[11px] text-emerald-300/80">a Zóna rászorulóinak · január 6-ig</div></div>
            <button onclick="laClose()" class="sg-hub-x shrink-0 ml-2" style="margin-right:6px" aria-label="Bezár">✕</button></div>
            <div class="sg-tip text-[11px] text-emerald-200/90 mb-2">Ajánld fel a fölösleget: ételt, vizet, kötszert, rongyot, lőszert. Ami ide kerül, az a rászorulókhoz megy, nem kapod vissza.</div>
            <div class="mb-1 flex justify-between text-[11px] text-amber-200"><span>Országos cél</span><b>${v.total} / ${v.goal} pont</b></div>
            <div class="w-full h-3 rounded-full bg-black/50 border border-amber-700/60 mb-2 overflow-hidden"><div style="width:${pct}%;height:100%;background:linear-gradient(90deg,#8fa24a,#e9b949)"></div></div>
            <div class="text-[11px] text-emerald-200/90 mb-2">A te adományod: <b>${v.mine} pont</b></div>
            ${reward}
            ${v.on ? `<div class="mk-sub">MIT ADHATSZ?</div><div class="flex flex-col gap-2 mb-2">${rows || '<div class="text-[11px] text-emerald-300/70">Most nincs nálad olyan tárgy, amit itt elfogadnak (étel, víz, kötszer, rongy, lőszer...).</div>'}</div>` : '<div class="text-[11px] text-amber-200/80 mb-2">A gyűjtés most nem zajlik.</div>'}
            ${top ? `<div class="mk-sub">LEGNAGYOBB ADOMÁNYOZÓK</div><div class="flex flex-col gap-1 mb-2">${top}</div>` : ''}
            <div class="flex gap-2 mt-2"><button class="flex-1 bg-gray-800 text-white py-2.5 rounded-lg text-xs font-bold" onclick="openLevelAid(curBRef())">Vissza</button><button class="flex-1 bg-gray-800 text-white py-2.5 rounded-lg text-xs font-bold" onclick="laClose()">Bezár</button></div>`;
        m.classList.remove('hidden');
    }
    window.curBRef = () => curB;
    socket.on('drive_result', (d) => {
        if (!d) return;
        if (d.message) { if (typeof showToast === 'function') showToast(d.message); else if (typeof logMessage === 'function') logMessage(d.message); }
        if (d.drive) renderDrive(d.drive);
    });
    socket.on('aid_result', (d) => {
        if (!d) return;
        const msg = d.message;
        if (msg) { if (typeof showToast === 'function') showToast(msg); else if (typeof logMessage === 'function') logMessage(msg); }
        if (d.claimed && typeof playSound === 'function') playSound('win');
        if (d.view) render(d.view);
    });
})();
