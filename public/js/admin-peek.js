// admin-peek.js – ADMIN BETEKINTÉS (v0.1.229): a stáb a játékban úgy látja egy játékos táskáját, felszerelését, menedékét,
// küldetéseit, mintha a sajátja lenne. Csak nézés: ilyenkor a játék egyetlen műveletet sem küld a szervernek.
(function () {
    // ezek mehetnek betekintés közben is (a saját GPS-ed, kapcsolattartás, a betekintés vége)
    const ALLOW = new Set(['update_position', 'admin_peek', 'admin_peek_end', 'ping', 'heartbeat', 'client_ping', 'perf', 'session_end', 'blips_get']);
    let own = null;          // a saját karaktered adatai a betekintés előtt
    let ownHome = null;
    window.sgPeek = null;    // akinek a karakterét nézed
    const rawEmit = socket.emit.bind(socket);
    socket.emit = function (ev, ...args) {
        if (window.sgPeek && !ALLOW.has(ev)) {
            // a betöltő kérések (…_request, …_open, …_load stb.) csendben maradnak ki; a valódi műveletnél szól (3 mp-enként egyszer)
            if (!/(_request|_open|_load|_info|_get|_list|_state|_check)$/.test(ev) && Date.now() - (window._peekToast || 0) > 3000) {
                window._peekToast = Date.now();
                if (typeof showToast === 'function') showToast('Betekintés: csak nézés, ez most nem működik.');
            }
            return socket;
        }
        return rawEmit(ev, ...args);
    };

    function banner(name) {
        let b = document.getElementById('sg-peek-bar');
        if (!name) { if (b) b.remove(); return; }
        if (!b) {
            document.body.insertAdjacentHTML('beforeend', `<div id="sg-peek-bar" style="position:fixed;left:0;right:0;top:0;z-index:99999;display:flex;align-items:center;gap:10px;padding:6px 10px;padding-top:calc(6px + env(safe-area-inset-top));background:#8e2414;color:#fff;font:800 13px var(--sg-font,sans-serif);letter-spacing:.06em;box-shadow:0 2px 8px rgba(0,0,0,.5)">
                <span style="flex:1">BETEKINTÉS: <span id="sg-peek-name"></span> · csak nézés</span>
                <button onclick="adminPeekEnd()" style="padding:5px 10px;border:2px solid #fff;border-radius:6px;background:transparent;color:#fff;font:800 12px var(--sg-font,sans-serif)">KILÉPÉS</button></div>`);
            b = document.getElementById('sg-peek-bar');
        }
        document.getElementById('sg-peek-name').textContent = name;
    }

    window.adminPeek = function (name) {
        if (typeof closeAdminPanel === 'function') closeAdminPanel();
        rawEmit('admin_peek', { name });
    };
    window.adminPeekEnd = function () {
        if (!window.sgPeek) return;
        window.sgPeek = null; banner(null);
        // a saját adatok vissza (a szerver is elküldi a friss állapotot)
        if (own) { Object.keys(player).forEach(k => { if (!(k in own)) delete player[k]; }); Object.assign(player, own); own = null; }
        if (typeof sgHomeShelter !== 'undefined') { try { sgHomeShelter = ownHome; } catch (e) { /* */ } }
        document.querySelectorAll('[id$=-modal]').forEach(m => { if (m.id !== 'auth-modal') m.classList.add('hidden'); });
        rawEmit('admin_peek_end');
        if (typeof updateUI === 'function') updateUI();
    };

    // külön lapon megnyitott admin panelből: /?peek=Név – az első állapot után indul a betekintés
    let peekParam = null;
    try { peekParam = new URLSearchParams(location.search).get('peek'); } catch (e) { peekParam = null; }
    if (peekParam) {
        socket.on('player_state', function once() {
            if (!peekParam) return;
            const n = peekParam; peekParam = null;
            try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) { /* */ }
            setTimeout(() => rawEmit('admin_peek', { name: n }), 800);
        });
    }

    socket.on('admin_peek_state', (d) => {
        if (!d) return;
        if (d.error) { if (typeof showToast === 'function') showToast(d.error); return; }
        if (!window.sgPeek) { own = JSON.parse(JSON.stringify(player)); try { ownHome = typeof sgHomeShelter !== 'undefined' ? sgHomeShelter : null; } catch (e) { ownHome = null; } }
        window.sgPeek = d.name;
        Object.keys(player).forEach(k => { if (k !== 'username' && !(k in d.player)) delete player[k]; });
        Object.assign(player, d.player);
        try { sgHomeShelter = d.home || null; } catch (e) { /* */ }
        if (d.stats && typeof applyStats === 'function') applyStats(d.stats);
        if (typeof hideGameOver === 'function') hideGameOver();
        banner(d.name + (d.player.dead ? ' (halott)' : ''));
        if (typeof updateUI === 'function') updateUI();
        if (typeof showToast === 'function') showToast(`Betekintés: ${d.name}. Nyisd meg a táskát, a menedéket, a küldetéseket. Kilépés a piros sávon.`);
    });
})();
