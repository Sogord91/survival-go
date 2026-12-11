// seasonpass-ui.js – SZEZONBÉRLET ablak (v0.1.132)
let passView = null;
(function () {
    const P = () => window.SurvivalPass;
    const E = (s) => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const money = (u) => (window.SurvivalMoney ? SurvivalMoney.ftx(u) : u * 100 + ' Ft');
    const iname = (k) => (typeof itemDatabase !== 'undefined' && itemDatabase[k] ? itemDatabase[k].name : k);
    const MONTHS = ['január', 'február', 'március', 'április', 'május', 'június', 'július', 'augusztus', 'szeptember', 'október', 'november', 'december'];

    function icon(r) {
        if (r.key) return '<img src="/images/premium/key.webp" alt="" style="width:100%;height:100%;object-fit:contain">'; // v0.1.134: láda kulcs
        const k = r.frost ? 'fz_parka' : (r.items && r.items[0] && r.items[0][0]);
        if (k && typeof itemDatabase !== 'undefined' && itemDatabase[k] && typeof tileIconHtml === 'function') return tileIconHtml(Object.assign({}, itemDatabase[k], { _key: k }));
        if (r.money) return `<img src="/images/money/${window.SurvivalMoney ? SurvivalMoney.noteFor(r.money) : 'coin'}.webp" alt="" style="width:100%;height:100%;object-fit:contain">`;
        return '';
    }
    function cell(track, lvl, r, s) {
        if (!r) return '<div class="sp-cell empty"></div>';
        const got = s[track].includes(lvl), reached = s.level >= lvl, locked = track === 'p' && !s.premium;
        const txt = P().rewardText(r, iname, money, typeof winterActive !== 'undefined' && winterActive);
        let btn = '';
        if (got) btn = '<span class="sp-got">FELVÉVE</span>';
        else if (locked) btn = '<span class="sp-lock">PRÉMIUM</span>';
        else if (reached) btn = `<button class="sp-claim" onclick="passClaim('${track}',${lvl})">FELVESZEM</button>`;
        return `<div class="sp-cell${got ? ' got' : ''}${locked ? ' locked' : ''}${track === 'f' && P().BIG && P().BIG(lvl) ? ' big' : ''}${reached && !got && !locked ? ' ready' : ''}" title="${E(txt)}"><div class="inv-tile sp-ic">${icon(r)}</div><div class="sp-txt">${E(txt)}</div>${btn}</div>`;
    }
    function render() {
        const s = passView; let m = document.getElementById('pass-modal');
        if (!m) { m = document.createElement('div'); m.id = 'pass-modal'; m.className = 'fixed inset-0 modal hidden flex items-center justify-center p-3 z-[3400]'; document.body.appendChild(m); }
        if (!s) { m.innerHTML = '<div class="hud-panel w-full max-w-md rounded-2xl p-4 clipped-panel border-amber-500/70"><div class="text-xs text-emerald-300">Betöltés…</div></div>'; m.classList.remove('hidden'); return; }
        const mon = MONTHS[Number(String(s.month).slice(5, 7)) - 1] || '';
        const next = s.level < P().LEVELS ? P().pointsFor(s.level + 1) : null, prev = P().pointsFor(s.level);
        const pct = next ? Math.round((s.xp - prev) / (next - prev) * 100) : 100;
        const days = s.endsInMs ? Math.max(0, Math.ceil(s.endsInMs / 86400000)) : null;
        const ready = ['f', 'p'].reduce((n, t) => n + Object.keys(t === 'f' ? P().FREE : P().PREMIUM).map(Number).filter(l => l <= s.level && !s[t].includes(l) && (t === 'f' || s.premium)).length, 0);
        let rows = '';
        for (let l = 1; l <= P().LEVELS; l++) {
            rows += `<div class="sp-row${s.level >= l ? ' on' : ''}"><div class="sp-lv">${l}</div>${cell('f', l, P().FREE[l], s)}${cell('p', l, P().PREMIUM[l], s)}</div>`;
        }
        const buy = s.premium ? '<div class="sp-prem on">Prémium sáv: megnyitva</div>'
            : s.shop ? `<button class="sp-buy" onclick="passBuy()">PRÉMIUM SÁV MEGNYITÁSA · ${s.price} kristály</button><div class="sg-tip sp-note">Minden szinten jutalom, a végén egy Fagyos szett darab. Az eddig elért szintek jutalmai is járnak.</div>`
            : '<div class="sp-prem">A prémium sáv hamarosan nyílik. Az ingyenes sáv jutalmai már most a tieid.</div>';
        m.innerHTML = `<div class="hud-panel w-full max-w-md rounded-2xl p-4 shadow-2xl clipped-panel border-amber-500/70 sp-box">
            <div class="sp-head"><div><b>SZEZONBÉRLET</b><small>${E(mon)}${days !== null ? ` · még ${days} nap` : ''}</small></div><button class="npc-x" onclick="passClose()">✕</button></div>
            <div class="sp-prog"><div class="sp-lvl">${s.level}. szint<small> / ${P().LEVELS}</small></div><div class="npc-bar"><i style="width:${pct}%"></i></div>
                <small>${next ? `${s.xp} / ${next} szezonpont a következő szintig` : 'Elérted a legmagasabb szintet!'} · szezonpontot ad a séta, a kutatás, a harc és a küldetések</small></div>
            ${buy}
            <div class="sp-cols"><span></span><span>INGYENES</span><span>PRÉMIUM</span></div>
            <div class="sp-list">${rows}</div>
            ${ready ? `<div class="sp-note">${ready} felvehető jutalom vár rád.</div>` : ''}
        </div>`;
        m.classList.remove('hidden');
    }
    const passReady = (d) => ['f', 'p'].reduce((a, t) => a + Object.keys(t === 'f' ? P().FREE : P().PREMIUM).map(Number).filter(l => l <= d.level && !d[t].includes(l) && (t === 'f' || d.premium)).length, 0);
    // a Ranglista ablak tetején: a bérlet sávja (v0.1.132)
    window.passBarHtml = function () {
        const d = passView; if (!d || !P() || !d.enabled) return '';
        const n = passReady(d), next = d.level < P().LEVELS ? P().pointsFor(d.level + 1) : null;
        return `<button class="sp-bar" onclick="openPass()"><div><b>SZEZONBÉRLET · ${d.level}. SZINT</b><small>${next ? `${d.xp.toLocaleString('hu-HU')} / ${next.toLocaleString('hu-HU')} pont a következő szintig` : 'Elérted a legmagasabb szintet!'}</small></div>${n ? `<span class="sp-bar-n">${n} jutalom</span>` : ''}</button>`;
    };
    window.openPass = function () { passView = passView || null; render(); socket.emit('pass_state'); if (typeof closeMenu === 'function') try { closeMenu(); } catch (e) { /* */ } };
    window.passClose = function () { const m = document.getElementById('pass-modal'); if (m) m.classList.add('hidden'); };
    window.passClaim = function (track, level) { socket.emit('pass_claim', { track, level }); };
    window.passBuy = function () { if (!passView) return; if (!confirm(`Megnyitod a prémium sávot ${passView.price} kristályért?`)) return; socket.emit('pass_buy'); };
    socket.on('pass_state', (d) => {
        passView = d;
        const badge = document.getElementById('pass-nav-badge'); // a Ranglista gombon: felvehető bérletjutalom
        if (badge && d) { const n = d.enabled ? passReady(d) : 0; badge.textContent = n; badge.classList.toggle('hidden', !n); }
        if (typeof lbRender === 'function' && document.getElementById('lb-body')) try { const lm = document.getElementById('lb-modal'); if (lm && !lm.classList.contains('hidden')) lbRender(); } catch (e) { /* */ }
        const m = document.getElementById('pass-modal'); if (m && !m.classList.contains('hidden')) render();
    });
    socket.on('pass_result', (d) => { if (!d) return; if (typeof showToast === 'function' && d.message) showToast(d.message); if (typeof logMessage === 'function' && d.message) logMessage(d.message); });
    socket.on('connect', () => setTimeout(() => socket.emit('pass_state'), 3000));
    setInterval(() => { if (typeof socket !== 'undefined' && socket.connected) socket.emit('pass_state'); }, 5 * 60000);
})();
