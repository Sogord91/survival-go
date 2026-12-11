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

    // v0.1.155: MAGYARÁZÓ SZÖVEGEK „?” MÖGÖTT. Ami az ablakokban magyarázat volt (class="sg-tip"), az egy kis „?” lett:
    // koppintásra ott helyben buborékban jön fel, újra koppintva eltűnik. Az állapotjelzések (pl. „Nincs nálad mag”) maradnak.
    const tipOpen = new Set();
    const tipCss = document.createElement('style');
    tipCss.textContent = `.sg-tip[data-tip] { display: flex !important; flex-direction: column; align-items: flex-end; background: none !important; border: 0 !important; box-shadow: none !important;
        padding: 0 !important; margin: 2px 0 !important; min-height: 0 !important; font-size: 13px; line-height: 1.35; text-align: left !important; }
      .sg-tip-q { display: inline-grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; border: 1.5px solid #c9a24a; background: rgba(0,0,0,.35); color: #f3c75a;
        font: 800 12px var(--sg-font, sans-serif); padding: 0; cursor: pointer; flex: none; }
      .sg-tip.open .sg-tip-q { background: #c9a24a; color: #1b1305; }
      .sg-tip-b { display: none; align-self: stretch; margin-top: 4px; padding: 8px 10px; border-radius: 10px; background: #2a2f1f; border: 1px solid #7a8650; color: #e9e3cf;
        font: 500 12.5px/1.4 var(--sg-font, sans-serif); letter-spacing: 0; text-transform: none; box-shadow: 0 6px 18px rgba(0,0,0,.5); }
      .sg-tip.open .sg-tip-b { display: block; }`;
    document.head.appendChild(tipCss);
    function tipify(root) {
        (root && root.querySelectorAll ? root : document).querySelectorAll('.sg-tip:not([data-tip])').forEach(el => {
            const html = el.innerHTML, key = el.textContent.trim().slice(0, 80);
            el.setAttribute('data-tip', '1');
            el.innerHTML = `<button type="button" class="sg-tip-q" aria-label="Segítség" title="Segítség">?</button><div class="sg-tip-b">${html}</div>`;
            if (tipOpen.has(key)) el.classList.add('open');
            el.querySelector('.sg-tip-q').addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); const on = el.classList.toggle('open'); if (on) tipOpen.add(key); else tipOpen.delete(key); });
        });
    }
    window.sgTipify = tipify;
    const start = () => { tipify(document); new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) { if (n.classList && n.classList.contains('sg-tip')) tipify(n.parentNode); else if (n.querySelector && n.querySelector('.sg-tip:not([data-tip])')) tipify(n); } }).observe(document.body, { childList: true, subtree: true }); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
