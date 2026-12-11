// newsletter-ui.js – E-MAIL ÉRTESÍTÉSEK (v0.1.113): feliratkozás csak kifejezett hozzájárulással.
// A régi játékosokat a játékban egyszer megkérdezzük; utána a Menü → E-mail értesítések alatt bármikor ki-be kapcsolható.
(function () {
    let st = null;
    const box = (inner) => {
        let m = document.getElementById('nl-modal');
        if (!m) { m = document.createElement('div'); m.id = 'nl-modal'; m.className = 'fixed inset-0 modal hidden flex items-center justify-center p-4 z-[3600]'; document.body.appendChild(m); }
        m.innerHTML = `<div class="hud-panel w-full max-w-sm rounded-2xl p-5 shadow-2xl clipped-panel border-amber-500/70">${inner}</div>`;
        m.classList.remove('hidden');
    };
    window.closeNewsletter = function () { const m = document.getElementById('nl-modal'); if (m) m.classList.add('hidden'); };
    window.nlSet = function (on, src) { socket.emit('newsletter_set', { on, src }); closeNewsletter(); };
    const TEXT = 'Időnként (legfeljebb havonta 2–3 alkalommal) e-mailben szólunk, ha új esemény, frissítés vagy ajándék vár a Zónában. Csak a regisztrációnál megadott címedre küldjük, másnak nem adjuk ki (csak a levélküldő szolgáltató kezeli), és minden levél alján egy kattintással leiratkozhatsz.';
    // egyszeri kérdés a régi játékosoknak
    function ask() {
        box(`<h2 class="text-sm font-bold text-amber-300 tracking-wider mb-2">KÉRSZ E-MAILT A ZÓNÁBÓL?</h2>
            <p class="text-[12px] text-emerald-100/90 mb-3">${TEXT}</p>
            <button class="w-full bg-emerald-700 text-white py-2.5 rounded-lg text-xs font-bold mb-2" onclick="nlSet(true,'ask')">Igen, kérem</button>
            <button class="w-full bg-transparent border border-emerald-700/70 text-emerald-200 py-2 rounded-lg text-xs font-bold" onclick="nlSet(false,'ask')">Nem, köszönöm</button>
            <p class="sg-tip text-[10px] text-emerald-300/60 mt-2">Később a Menü → E-mail értesítések alatt meggondolhatod magad.</p>`);
    }
    window.openNewsletter = function () {
        const on = !!(st && st.on);
        box(`<h2 class="text-sm font-bold text-amber-300 tracking-wider mb-2">E-MAIL ÉRTESÍTÉSEK</h2>
            <p class="text-[12px] text-emerald-100/90 mb-3">${TEXT}</p>
            <p class="text-[12px] mb-3">Most: <b class="${on ? 'text-emerald-300' : 'text-amber-300'}">${on ? 'feliratkozva' : 'nem kérsz e-mailt'}</b></p>
            ${on ? `<button class="w-full bg-transparent border border-emerald-700/70 text-emerald-200 py-2.5 rounded-lg text-xs font-bold mb-2" onclick="nlSet(false,'menu')">Leiratkozom</button>`
                 : `<button class="w-full bg-emerald-700 text-white py-2.5 rounded-lg text-xs font-bold mb-2" onclick="nlSet(true,'menu')">Feliratkozom</button>`}
            <button class="w-full bg-transparent text-emerald-300/80 py-2 rounded-lg text-xs font-bold" onclick="closeNewsletter()">Bezár</button>`);
    };
    socket.on('newsletter_state', (d) => {
        if (!d) return;
        if (d.error) { if (typeof showToast === 'function') showToast(d.error); return; }
        const first = st === null;
        st = { on: !!d.on, asked: !!d.asked };
        if (d.saved && typeof showToast === 'function') showToast(d.on ? 'Feliratkoztál az e-mail értesítésekre. Köszönjük!' : 'Nem küldünk e-mailt.');
        // a kérdés egyszer jön, nem a belépés pillanatában, és nem harc vagy másik ablak közben
        if (first && !st.asked) setTimeout(function tryAsk() {
            if (st.asked) return;
            const busy = (typeof player !== 'undefined' && player && (player.combat || player.dead)) || document.querySelector('.modal:not(.hidden)');
            if (busy) return setTimeout(tryAsk, 30000);
            ask();
        }, 45000);
    });
})();
