// help-ui.js – SEGÍTSÉG (v0.1.153): kis „?” gombok az ablakokban. Koppintásra a wiki megfelelő oldala nyílik
// a játékon belül (felül VISSZA gombbal), így nem kell apró betűs magyarázatokat olvasni az ablakokban.
(function () {
    const box = () => {
        let m = document.getElementById('sg-help');
        if (!m) {
            m = document.createElement('div'); m.id = 'sg-help';
            m.style.cssText = 'position:fixed;inset:0;z-index:99980;display:none;flex-direction:column;background:#11130d';
            m.innerHTML = '<div style="display:flex;align-items:center;gap:8px;padding:calc(env(safe-area-inset-top,0px) + 8px) 10px 8px;background:#1d2015;border-bottom:2px solid #59652f">'
                + '<button onclick="sgHelpClose()" style="padding:8px 14px;border-radius:8px;background:#59652f;color:#fff;font:800 12px var(--sg-font,sans-serif);letter-spacing:.06em;border:2px solid #8a9a4a">← VISSZA A JÁTÉKHOZ</button>'
                + '<span style="flex:1;color:#cfc9b6;font:700 11px var(--sg-font,sans-serif);text-align:right">SÚGÓ · WIKI</span></div>'
                + '<iframe id="sg-help-frame" style="flex:1;border:0;width:100%;background:#11130d" referrerpolicy="same-origin"></iframe>';
            document.body.appendChild(m);
        }
        return m;
    };
    window.sgHelp = function (slug) {
        const m = box(), f = document.getElementById('sg-help-frame');
        const hash = slug ? (slug.startsWith('#') ? slug : '#/oldal/' + slug) : '#/';
        f.src = '/wiki' + hash;
        m.style.display = 'flex';
    };
    window.sgHelpClose = function () { const m = document.getElementById('sg-help'); if (m) { m.style.display = 'none'; const f = document.getElementById('sg-help-frame'); if (f) f.src = 'about:blank'; } };
    // kis kerek „?” gomb (HTML szöveg), bárhová beilleszthető
    window.sgHelpBtn = function (slug, extra) {
        return `<button class="sg-help-q" title="Súgó" aria-label="Súgó" onclick="event.stopPropagation();sgHelp('${String(slug).replace(/[^a-z0-9#/-]/gi, '')}')" style="${extra || ''}">?</button>`;
    };
    // a statikus ablakfejlécekbe is (index.html: data-help="slug")
    function decorate() {
        document.querySelectorAll('[data-help]:not([data-help-done])').forEach(el => {
            el.setAttribute('data-help-done', '1');
            el.insertAdjacentHTML('beforeend', ' ' + window.sgHelpBtn(el.getAttribute('data-help')));
        });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', decorate); else decorate();
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape') window.sgHelpClose(); });
})();
