// password-ui.js – ELFELEJTETT JELSZÓ és JELSZÓCSERE (v0.1.143)
(function () {
    const box = (inner) => {
        let m = document.getElementById('pw-modal');
        if (!m) { m = document.createElement('div'); m.id = 'pw-modal'; m.className = 'fixed inset-0 modal hidden flex items-center justify-center p-4 z-[3700]'; document.body.appendChild(m); }
        m.innerHTML = `<div class="hud-panel w-full max-w-sm rounded-2xl p-5 shadow-2xl clipped-panel border-amber-500/70">${inner}</div>`;
        m.classList.remove('hidden');
        const f = m.querySelector('input'); if (f) setTimeout(() => f.focus(), 50);
    };
    const close = () => { const m = document.getElementById('pw-modal'); if (m) m.classList.add('hidden'); };
    window.closePw = close;
    const IN = 'w-full bg-slate-950 border border-emerald-700/80 rounded-lg p-2.5 text-emerald-100 text-sm mb-2';
    const BTN = 'w-full bg-emerald-700 text-white py-2.5 rounded-lg text-xs font-bold mb-2';
    const BACK = 'w-full bg-transparent text-emerald-300/80 py-2 rounded-lg text-xs font-bold';
    const msg = (t, ok) => { const e = document.getElementById('pw-msg'); if (e) { e.className = 'text-[12px] mb-2 ' + (ok ? 'text-emerald-300' : 'text-rose-300'); e.textContent = t; } };

    // elfelejtett jelszó (a belépőablakból, belépés nélkül)
    window.openPwForgot = function () {
        const pre = (document.getElementById('auth-username') || {}).value || '';
        box(`<h2 class="text-sm font-bold text-amber-300 tracking-wider mb-2">ELFELEJTETT JELSZÓ</h2>
            <p class="text-[12px] text-emerald-100/90 mb-3">Add meg a felhasználóneved vagy az e-mail-címed. A regisztrációkor megadott címre küldünk egy linket, amivel új jelszót állíthatsz be.</p>
            <input id="pw-who" class="${IN}" placeholder="Felhasználónév vagy e-mail" autocomplete="username" value="${String(pre).replace(/"/g, '&quot;')}">
            <div id="pw-msg"></div>
            <button id="pw-send" class="${BTN}" onclick="pwForgotSend()">LINK KÜLDÉSE</button>
            <button class="${BACK}" onclick="closePw()">Bezár</button>`);
    };
    window.pwForgotSend = async function () {
        const who = document.getElementById('pw-who').value.trim(), b = document.getElementById('pw-send');
        if (who.length < 3) return msg('Add meg a felhasználóneved vagy az e-mail-címed.');
        b.disabled = true;
        try {
            const r = await fetch('/api/password-forgot', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ who }) });
            const d = await r.json();
            msg(d.message || 'Hiba.', !!d.success);
            if (!d.success) b.disabled = false; else b.style.display = 'none';
        } catch (e) { msg('Hálózati hiba, próbáld újra.'); b.disabled = false; }
    };

    // jelszócsere a játékban
    window.openPwChange = function () {
        box(`<h2 class="text-sm font-bold text-amber-300 tracking-wider mb-2">JELSZÓ MÓDOSÍTÁSA</h2>
            <input id="pw-old" type="password" class="${IN}" placeholder="Mostani jelszó" autocomplete="current-password">
            <input id="pw-new1" type="password" class="${IN}" placeholder="Új jelszó" autocomplete="new-password">
            <input id="pw-new2" type="password" class="${IN}" placeholder="Új jelszó még egyszer" autocomplete="new-password">
            <div id="pw-msg"></div>
            <button id="pw-save" class="${BTN}" onclick="pwChangeSend()">MENTÉS</button>
            <button class="${BACK}" onclick="closePw()">Bezár</button>
            <p class="sg-tip text-[10px] text-emerald-300/60 mt-1">Nem emlékszel a mostanira? Lépj ki, és a belépésnél kérj új jelszót e-mailben.</p>`);
    };
    window.pwChangeSend = function () {
        const old = document.getElementById('pw-old').value, p1 = document.getElementById('pw-new1').value, p2 = document.getElementById('pw-new2').value;
        if (!old) return msg('Add meg a mostani jelszavad.');
        if (p1 !== p2) return msg('A két új jelszó nem egyezik.');
        document.getElementById('pw-save').disabled = true;
        socket.emit('password_change', { old, password: p1 });
    };
    socket.on('password_changed', (d) => {
        if (!d) return;
        const b = document.getElementById('pw-save'); if (b) b.disabled = false;
        if (d.success && d.token && typeof setAuthToken === 'function') setAuthToken(d.token);
        msg(d.message || '', !!d.success);
        if (d.success) { if (b) b.style.display = 'none'; setTimeout(close, 2500); }
    });
})();
