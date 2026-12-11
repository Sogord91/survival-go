// mapfix-ui.js – HIÁNYZÓ ÉPÜLET jelzése és SAJÁT HÁZ lerakása (v0.1.146). A szerver oldala: server.js missing_building / own_house_*
(function () {
    const E = (s) => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const toast = (m) => { if (!m) return; if (typeof showToast === 'function') showToast(m); else if (typeof logMessage === 'function') logMessage(m); };
    const MIN_LEVEL = (window.SurvivalShelterQuest && SurvivalShelterQuest.MIN_LEVEL) || 5;
    let kind = 'house';
    function modal() {
        let m = document.getElementById('mf-modal');
        if (!m) {
            m = document.createElement('div');
            m.id = 'mf-modal';
            m.className = 'fixed inset-0 modal hidden flex items-center justify-center p-4 z-[3360]';
            m.innerHTML = '<div class="hud-panel w-full max-w-sm rounded-2xl p-5 flex flex-col max-h-[88vh] shadow-2xl clipped-panel border-amber-500/70 mk-card"><div id="mf-body" class="flex flex-col min-h-0 overflow-y-auto"></div></div>';
            m.addEventListener('click', (e) => { if (e.target === m) mfClose(); });
            document.body.appendChild(m);
        }
        return m;
    }
    window.mfClose = function () { const m = document.getElementById('mf-modal'); if (m) m.classList.add('hidden'); };
    window.mfKind = function (k) { kind = k; render(); };
    const BTN = 'w-full bg-emerald-800 hover:bg-emerald-700 border border-emerald-500/60 text-emerald-100 py-2.5 rounded-lg text-xs font-bold';
    function render() {
        const lvl = (player && player.level) || 1, has = !!(player && player.ownHouse);
        const kinds = [['house', 'Lakóház'], ['shop', 'Bolt, üzlet'], ['other', 'Egyéb']].map(([k, t]) => `<button class="flex-1 py-2 rounded-lg text-[11px] font-bold border ${kind === k ? 'bg-amber-700/60 border-amber-400 text-amber-100' : 'bg-black/30 border-emerald-800 text-emerald-200'}" onclick="mfKind('${k}')">${t}</button>`).join('');
        const own = has
            ? `<div class="text-[11px] text-emerald-200/90 mb-2">Már leraktad a saját házadat. Ha rossz helyre került, törölheted (ha nem a menedéked), és újra lerakhatod.</div>
               <button class="w-full bg-gray-800 text-white py-2 rounded-lg text-[11px] font-bold" onclick="mfRemove()">Saját ház törlése</button>`
            : lvl < MIN_LEVEL
                ? `<div class="text-[11px] text-emerald-200/90">A ${MIN_LEVEL}. szinttől rakhatod le a saját házadat, akárcsak a menedéket.</div>`
                : `<div class="sg-tip text-[11px] text-emerald-200/90 mb-2">Ha a házad nincs rajta a térképen, állj meg előtte, és rakd le itt, ahol állsz. Utána menedéknek foglalhatod. Fiókonként egy lehet, és nem kutatható át. Csak ott megy, ahol ${30} méteren belül nincs épület a térképen.</div>
                   <button class="${BTN}" onclick="mfPlace()">Lakom itt: lerakom a házam</button>`;
        document.getElementById('mf-body').innerHTML = `<div class="flex justify-between items-start mb-2 border-b border-amber-500/30 pb-2">
            <div class="min-w-0"><h2 class="text-sm font-bold text-amber-300 tracking-wider">HIÁNYZÓ ÉPÜLET</h2><div class="text-[11px] text-emerald-300/80">a térképen nincs ott, ami a valóságban igen</div></div>
            <button onclick="mfClose()" class="sg-hub-x shrink-0 ml-2" style="margin-right:6px" aria-label="Bezár">✕</button></div>
            <div class="mk-sub">JELZÉS A STÁBNAK</div>
            <div class="sg-tip text-[11px] text-emerald-200/90 mb-2">Állj oda, ahol az épület hiányzik: a jelzés a mostani helyedről megy. A stáb berajzolja, és értesítést kapsz, ha már a térképen van.</div>
            <div class="flex gap-2 mb-2">${kinds}</div>
            <textarea id="mf-note" maxlength="300" rows="2" class="w-full bg-slate-950 border border-emerald-700/80 rounded-xl p-2 text-emerald-100 text-xs mb-2" placeholder="Megjegyzés (nem kötelező), pl. a sarkon még 3 ház"></textarea>
            <button class="${BTN} mb-3" onclick="mfSend()">Elküldöm</button>
            <div class="mk-sub">SAJÁT HÁZ</div>
            ${own}
            <div class="flex gap-2 mt-3"><button class="flex-1 bg-gray-800 text-white py-2.5 rounded-lg text-xs font-bold" onclick="mfClose()">Bezár</button></div>`;
    }
    window.openMissingBuilding = function () {
        if (typeof closeSettings === 'function') try { closeSettings(); } catch (e) { /* */ }
        const s = document.getElementById('settings-modal'); if (s) s.classList.add('hidden');
        kind = 'house'; const m = modal(); render(); m.classList.remove('hidden'); // v0.1.149: előbb az ablak, utána a tartalma
    };
    window.mfSend = function () {
        const el = document.getElementById('mf-note');
        socket.emit('missing_building', { kind, note: el ? el.value.trim() : '' });
    };
    window.mfPlace = function () { socket.emit('own_house_place'); };
    window.mfRemove = function () { if (confirm('Biztosan törlöd a saját házadat?')) socket.emit('own_house_remove'); };
    socket.on('missing_result', (d) => { if (!d) return; toast(d.message); if (d.success) mfClose(); });
    socket.on('own_house_result', (d) => {
        if (!d) return;
        toast(d.message);
        if (d.house && typeof savedBuildings !== 'undefined') {
            const h = d.house;
            if (!savedBuildings.some(b => b.id === h.id)) savedBuildings.push({ id: h.id, cell: SurvivalBuildings.cellOf(h.lat, h.lng), lat: h.lat, lng: h.lng, bounds: SurvivalBuildings.cleanBounds(h.bounds), type: h.type, name: h.name, lockedUntil: null, trader: false });
            if (typeof refreshMapMarkers === 'function') refreshMapMarkers();
            mfClose();
        }
        if (d.removed && typeof savedBuildings !== 'undefined') {
            savedBuildings = savedBuildings.filter(b => b.id !== d.removed);
            if (typeof refreshMapMarkers === 'function') refreshMapMarkers();
            mfClose();
        }
    });
})();
