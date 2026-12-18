// analytics-ui.js – JÁTÉKELEMZÉS a kliensen (v0.1.98): készülékadatok, automatikus hibanapló és a "mennyire tetszik" kérdés.
// Név nélkül, összesítve kerül az admin panel ELEMZÉS lapjára. Semmilyen személyes adatot nem küld.
(function () {
    const ver = () => (window.SurvivalChangelog && window.SurvivalChangelog.latest) || '';
    // --- készülék és telepítés ---
    function sendInfo() {
        try {
            const pwa = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
            const pushState = typeof Notification !== 'undefined' ? Notification.permission : 'none';
            socket.emit('client_info', { ua: navigator.userAgent, pwa, push: pushState, w: window.innerWidth, v: ver(), brave: !!(navigator.brave) });
        } catch (e) { /* nem baj */ }
    }
    socket.on('connect', sendInfo);
    if (socket.connected) sendInfo();

    // --- automatikus hibanapló: a kezeletlen hibák beérkeznek az admin panelbe ---
    const seen = new Set();
    function report(msg, src, line, col, stack) {
        msg = String(msg || '').slice(0, 300);
        if (!msg || /ResizeObserver loop|tailwind|chrome-extension|moz-extension/i.test(msg + ' ' + (src || ''))) return;
        // v0.1.149: a Facebook / Instagram beépített böngészőjének saját hibái és a forrás nélküli „Script error.”: nem a játéké
        if (/^Script error\.?$|Java object is gone|_AutofillCallbackHandler|navigation_performance_logger/i.test(msg + ' ' + (src || ''))) return;
        if (/Unable to decode audio data|EncodingError/i.test(msg)) return; // régi telefonokon egy-egy hangfájl nem játszható le: nem baj
        const k = msg + '|' + line;
        if (seen.has(k) || seen.size > 10) return;
        seen.add(k);
        try { socket.emit('client_error', { msg, src: String(src || ''), line: line || 0, col: col || 0, stack: String(stack || '').slice(0, 600), v: ver() }); } catch (e) { /* */ }
    }
    window.addEventListener('error', (ev) => { if (ev && ev.message) report(ev.message, ev.filename, ev.lineno, ev.colno, ev.error && ev.error.stack); });
    window.addEventListener('unhandledrejection', (ev) => { const r = ev && ev.reason; report(r && r.message ? r.message : String(r), '', 0, 0, r && r.stack); });

    // --- "Mennyire tetszik a játék?" – egyszer, ha már a 4. szinten jár (45 nap múlva újra kérdezhet) ---
    let asked = false;
    function maybeAsk() {
        if (asked || typeof player === 'undefined' || !player || player.dead || player.combat) return;
        if ((player.level || 1) < 4) return;
        // v0.1.214: aki 4 vagy kevesebb csillagot adott, 10 nap múlva újra megkérdezzük (sokat fejlődik a játék); aki 5-öt, 60 nap múlva
        const again = player.feedbackR && player.feedbackR <= 4 ? 10 : player.feedbackR === 5 ? 60 : 45;
        if (player.feedbackAt && Date.now() - player.feedbackAt < again * 86400000) return;
        try { if (Number(localStorage.getItem('sg_fb_later')) > Date.now()) return; } catch (e) { /* */ }
        asked = true;
        setTimeout(openFeedback, 20000);
    }
    window.openFeedback = function () {
        if (document.getElementById('sg-fb')) return;
        let rating = 0;
        const el = document.createElement('div'); el.id = 'sg-fb';
        el.innerHTML = `<div class="fb-veil"></div><div class="fb-box">
            <div class="fb-h">${player && player.feedbackR ? 'VÁLTOZOTT A VÉLEMÉNYED?' : 'MENNYIRE TETSZIK A JÁTÉK?'}</div>
            <div class="fb-p">${player && player.feedbackR ? `Legutóbb ${player.feedbackR} csillagot adtál. Azóta sok minden változott a Zónában: most hányat adnál?` : 'Fejlesztjük a játékot, és számít a véleményed. Egy perc az egész.'}</div>
            <div class="fb-stars">${[1, 2, 3, 4, 5].map(i => `<button data-r="${i}">${i}</button>`).join('')}</div>
            <div class="fb-scale"><span>Nem tetszik</span><span>Nagyon tetszik</span></div>
            <textarea maxlength="1000" placeholder="Mi hiányzik? Mit csinálnál másképp? (nem kötelező)"></textarea>
            <div class="fb-acts"><button class="fb-later">Most nem</button><button class="fb-send" disabled>Elküldöm</button></div></div>`;
        document.body.appendChild(el);
        const send = el.querySelector('.fb-send');
        el.querySelectorAll('.fb-stars button').forEach(b => b.onclick = () => {
            rating = Number(b.dataset.r);
            el.querySelectorAll('.fb-stars button').forEach(x => x.classList.toggle('on', Number(x.dataset.r) <= rating));
            send.disabled = false;
        });
        const close = () => el.remove();
        el.querySelector('.fb-later').onclick = () => { try { localStorage.setItem('sg_fb_later', String(Date.now() + 3 * 86400000)); } catch (e) { /* */ } close(); };
        el.querySelector('.fb-veil').onclick = el.querySelector('.fb-later').onclick;
        send.onclick = () => {
            if (!rating) return;
            socket.emit('feedback', { rating, text: el.querySelector('textarea').value });
            if (player) { player.feedbackAt = Date.now(); player.feedbackR = rating; }
            close();
            const msg = 'Köszönjük a visszajelzést!';
            if (typeof showToast === 'function') showToast(msg); else if (typeof logMessage === 'function') logMessage(msg);
        };
    };
    socket.on('player_state', () => setTimeout(maybeAsk, 0));
})();
