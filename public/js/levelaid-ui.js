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
            ? `<div class="text-[11px] text-emerald-200/90 mb-2">A Zóna túlélőit segítik itt: minden 5. szint után jár egy csomag.${v.pending.length > 1 ? ` Még <b>${v.pending.length}</b> csomag vár rád, egyenként veheted át őket.` : ''}</div>
               <div class="text-xs font-bold text-amber-200 mb-1">${E(v.pack.title)} <span class="text-emerald-400/80 font-normal">(${v.pack.level}. szint)</span></div>
               <div class="flex flex-col gap-2 mb-2">${rows}${v.pack.money ? `<div class="text-[11px] text-emerald-200/90 px-1">és ${E(ft(v.pack.money))} készpénz</div>` : ''}</div>
               ${v.pack.note ? `<div class="text-[11px] text-amber-200/80 mb-2">${E(v.pack.note)}</div>` : ''}
               <button class="w-full bg-emerald-800 hover:bg-emerald-700 border border-emerald-500/60 text-emerald-100 py-2.5 rounded-lg text-xs font-bold" onclick="laClaim('${J(v.buildingId)}')">Átveszem</button>`
            : `<div class="text-[11px] text-emerald-200/90 mb-2">Most nincs átvehető segélyed. A következő csomag a ${v.next}. szinten jár (most ${v.level}. szintű vagy).</div>`;
        document.getElementById('la-body').innerHTML = `<div class="flex justify-between items-start mb-2 border-b border-amber-500/30 pb-2">
            <div class="min-w-0"><h2 class="text-sm font-bold text-amber-300 tracking-wider">VÁROSHÁZI SEGÉLY</h2><div class="text-[11px] text-emerald-300/80 truncate">${E(v.name)}</div></div>
            <button onclick="laClose()" class="sg-hub-x shrink-0 ml-2" style="margin-right:6px" aria-label="Bezár">✕</button></div>
            ${body}<div class="flex gap-2 mt-3"><button class="flex-1 bg-gray-800 text-white py-2.5 rounded-lg text-xs font-bold" onclick="laClose()">Bezár</button></div>`;
        m.classList.remove('hidden');
    }
    socket.on('aid_result', (d) => {
        if (!d) return;
        const msg = d.message;
        if (msg) { if (typeof showToast === 'function') showToast(msg); else if (typeof logMessage === 'function') logMessage(msg); }
        if (d.claimed && typeof playSound === 'function') playSound('win');
        if (d.view) render(d.view);
    });
})();
