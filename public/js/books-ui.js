// books-ui.js – KÖNYVEK (v0.1.97): olvasás indítása a tárgylapról, olvasásjelző és magazinjelző címke az óra alatt,
// az olvasás végén automatikus befejezés, és az elolvasott könyvek listája a Képességek lapon.
(function () {
    const B = () => window.SurvivalBooks;
    let finishSent = 0, farWarned = false;
    const dist = (a, b) => SurvivalBuildings.haversine(a.lat, a.lng, b.lat, b.lng);

    // a tárgylap gombja
    window.bookSheetAction = function (key, btn) {
        const b = B() && B().BOOKS[key]; if (!b) return '';
        const st = B().state(player);
        if (st.reading && st.reading.key === key) return btn('Olvasod… (abbahagyás)', 'bg-gray-800 hover:bg-gray-700', `closeItemSheet();bookCancel()`);
        if (b.kind === 'perk' && st.read.includes(key)) return btn('Már elolvastad', 'bg-slate-700 opacity-50', '');
        if (b.kind === 'sp' && st.sp >= B().SP_MAX) return btn('Ebből már nem tanulhatsz', 'bg-slate-700 opacity-50', '');
        const here = typeof playerMarker !== 'undefined' && playerMarker ? playerMarker.getLatLng() : null;
        const hsh = player.shelter || (typeof myShelter === 'function' ? myShelter() : null); // v0.1.142: a közös menedékben is
        const home = !!(hsh && here && dist(here, hsh) <= (SurvivalShelter.RANGE_METERS || 45));
        const mins = Math.max(1, Math.round(B().readMs(key, home) / 60000));
        return btn(`Elolvasom (${mins} perc)`, 'bg-emerald-700 hover:bg-emerald-600', `closeItemSheet();socket.emit('book_start',{key:'${key}'})`);
    };
    window.bookCancel = function () { if (confirm('Abbahagyod az olvasást? Később elölről kell kezdened.')) socket.emit('book_cancel'); };
    socket.on('book_result', (d) => {
        if (!d) return;
        if (d.message) { logMessage(d.message); if (typeof showToast === 'function') showToast(d.message); }
        finishSent = 0; farWarned = false;
        setTimeout(renderBookChips, 50);
    });

    function chip(id, text, show) {
        const el = document.getElementById(id); if (!el) return;
        if (!show) { el.classList.add('hidden'); return; }
        el.textContent = text; el.classList.remove('hidden');
    }
    // az óra alatti címkék egymás alá kerülnek (étel, szer, függőség, olvasás, magazin)
    function layout() {
        let row = 0;
        ['food-buff', 'herb-buff', 'addict-chip', 'book-chip', 'mag-chip', 'courier-chip', 'radio-chip', 'walk-chip', 'hearth-chip'].forEach(id => {
            const el = document.getElementById(id);
            if (el && !el.classList.contains('hidden')) { el.style.top = `calc(100% + ${30 + row * 22}px)`; row++; }
        });
    }
    function renderBookChips() {
        if (typeof player === 'undefined' || !player || !B()) return;
        const st = B().state(player), now = Date.now();
        const r = st.reading;
        if (r) {
            const left = r.until - now;
            const pct = r.at && r.until > r.at ? Math.max(0, Math.min(100, Math.round((now - r.at) / (r.until - r.at) * 100))) : 0;
            chip('book-chip', left > 0 ? `OLVASÁS ${pct}% · még ${Math.max(1, Math.ceil(left / 60000))} p` : 'OLVASÁS KÉSZ', true);
            const bc = document.getElementById('book-chip'); // v0.1.153: haladásjelző csík a címke hátterében
            if (bc) bc.style.background = `linear-gradient(90deg, rgba(160,135,60,.75) ${left > 0 ? pct : 100}%, rgba(20,20,14,.85) ${left > 0 ? pct : 100}%)`;
            if (left <= 0 && now - finishSent > 15000) { finishSent = now; socket.emit('book_finish'); }
            // elkalandozás figyelmeztetés
            if (typeof playerMarker !== 'undefined' && playerMarker) {
                const d = dist(playerMarker.getLatLng(), r);
                if (d > B().READ_RANGE && !farWarned) { farWarned = true; const m = `Túl messzire mentél olvasás közben (${Math.round(d)} m). Menj vissza, különben elveszted a fonalat!`; logMessage(m); if (typeof showToast === 'function') showToast(m); }
                if (d <= B().READ_RANGE) farWarned = false;
            }
        } else chip('book-chip', '', false);
        const m = st.mag && st.mag.until > now ? st.mag : null;
        chip('mag-chip', m ? `${Math.max(1, Math.ceil((m.until - now) / 60000))} p · ${String(B().BOOKS[m.key].name).toUpperCase()}` : '', !!m);
        // v0.1.255: csapatfutár – mikor érkezik a következő csomag
        const cq = Array.isArray(player.courier) ? player.courier.filter(c => c && c.at) : [];
        if (cq.length) { const next = Math.min(...cq.map(c => c.at)), mins = Math.ceil((next - now) / 60000); chip('courier-chip', `FUTÁR${cq.length > 1 ? ' (' + cq.length + ')' : ''} · ${mins > 0 ? (mins >= 60 ? Math.floor(mins / 60) + ' ó ' + (mins % 60) + ' p' : mins + ' p') : 'ÉRKEZIK'}`, true); }
        else chip('courier-chip', '', false);
        // v0.2: séta-számláló a rádió kilométeres lépéseinél, és a tűzhely, ha valami kész rajta
        const RQ = window.SurvivalRadioQuest, rq = player.radioQuest, rs = RQ && RQ.active(rq) ? RQ.STEPS[RQ.stepIndex(rq)] : null;
        chip('radio-chip', rs && rq.ready ? 'RÁDIÓ · JUTALOM' : 'RECSEG A RÁDIÓ', !!(rs && (rq.ready || rq.acc !== RQ.stepIndex(rq)))); // v0.2: a rádió hív
        if (rs && rs.meters && !rq.ready && rq.acc === RQ.stepIndex(rq)) { const m = Math.max(0, ((player.stats && player.stats.walkedMeters) || 0) - ((rq.base && rq.base.walkedMeters) || 0)); chip('walk-chip', `SÉTA ${(Math.min(m, rs.meters) / 1000).toFixed(2).replace('.', ',')} / ${rs.meters / 1000} KM`, true); }
        else chip('walk-chip', '', false);
        const hq = player.shelter && player.shelter.cook && Array.isArray(player.shelter.cook.q) ? player.shelter.cook.q : [];
        if (hq.length) { const rd = hq.filter(e => e.ready <= now).length, nx = Math.min(...hq.map(e => e.ready)), mm = Math.ceil((nx - now) / 60000); chip('hearth-chip', rd ? `TŰZHELY · ${rd} KÉSZ` : `TŰZHELY · ${mm} p`, true); }
        else chip('hearth-chip', '', false);
        layout();
    }
    window.renderBookChips = renderBookChips;
    window.bookChipInfo = function () {
        const r = B() && B().state(player).reading; if (!r) return;
        const left = Math.max(0, Math.ceil((r.until - Date.now()) / 60000));
        const msg = `${B().BOOKS[r.key].name}: még ${left} perc. Maradj ${B().READ_RANGE} méteren belül. Koppints a könyvre a Készletben, ha abba akarod hagyni.`;
        if (typeof showToast === 'function') showToast(msg); else logMessage(msg);
    };
    window.courierChipInfo = function () { // v0.1.255
        const cq = (player && Array.isArray(player.courier) ? player.courier : []).slice().sort((x, y) => x.at - y.at); if (!cq.length) return;
        const it = (k) => (typeof itemDatabase !== 'undefined' && itemDatabase[k] && itemDatabase[k].name) || k;
        const msg = 'Csapatfutár úton: ' + cq.map(c => `${c.count > 1 ? c.count + ' db ' : ''}${it(c.key)} (${Math.max(0, Math.ceil((c.at - Date.now()) / 60000))} p)`).join(', ') + '.';
        if (typeof showToast === 'function') showToast(msg); else logMessage(msg);
    };
    window.magChipInfo = function () {
        const m = B() && B().state(player).mag; if (!m) return;
        const b = B().BOOKS[m.key];
        const msg = `${b.name}: ${b.text} (még ${Math.max(1, Math.ceil((m.until - Date.now()) / 60000))} percig).`;
        if (typeof showToast === 'function') showToast(msg); else logMessage(msg);
    };
    // a Képességek lap alján: az elolvasott könyvek
    window.booksSkillHtml = function () {
        if (!B()) return '';
        const st = B().state(player);
        const read = st.read.map(k => `<li><b>${escapeAttr(B().BOOKS[k].name)}</b>: ${escapeAttr(B().BOOKS[k].text)}</li>`).join('');
        const series = Object.entries(B().SERIES).filter(([s]) => B().seriesDone(player, s)).map(([, s]) => `<li><b>${escapeAttr(s.name)} sorozat</b>: ${escapeAttr(s.text)}</li>`).join('');
        return `<div class="sg-sk-books"><h4>ELOLVASOTT KÖNYVEK</h4>${read || series ? `<ul>${read}${series}</ul>` : '<p>Még nem olvastál könyvet. Könyvtárakban, iskolákban, házakban és boltokban akadnak: a Készletben koppints rá, és olvasd el.</p>'}${st.sp ? `<p>Képességpont könyvből: ${st.sp} / ${B().SP_MAX}</p>` : ''}</div>`;
    };

    // a többi címke után rendezzük őket
    const orig = window.renderFoodBuff;
    if (typeof orig === 'function') window.renderFoodBuff = function () { orig(); renderBookChips(); };
    socket.on('player_state', () => setTimeout(renderBookChips, 20));
    setInterval(renderBookChips, 15000);
})();
