// maprotate.js
// v0.2.3: A SIMA TÉRKÉP FORGATÁSA (Azurit kérése): két ujjal tekerve forog, mint a Google Térképen.
// – Amíg nincs elforgatva (északra néz), semmi nem változik: a Leaflet a megszokott módon húz és nagyít.
// – Tekerésnél (kb. 15° fölött) a térkép elfordul: a #map doboz átlónyira nő és a közepe körül elforog; a jelölők
//   visszafordulnak (állva maradnak), a saját irány-nyilad pedig a térképpel együtt fordul, így mindig jó irányba mutat.
// – Elforgatott térképen a húzást és a csípést ez a modul kezeli (a Leaflet nem tud a forgatásról).
// – Az iránytű-gomb (É) visszaállítja északra. A 2,5D nézetben ez a modul nem csinál semmit (ott saját forgatás van).
(function () {
    'use strict';
    let th = 0;                    // a térkép elfordulása (radián, az óramutatóval egyező irányban)
    let rotating = false, startA = 0, startTh = 0, startD = 0, startZ = 0, startC = null, passed = false;
    let one = null;                // egy ujjas húzás elforgatott térképen: az utolsó pont
    const TH_START = 0.26;         // ekkora tekerés után kezd forogni (ne forduljon el véletlenül csípés közben)
    const SNAP = 0.12;             // ha ennyire közel van az északhoz, északra áll

    const mapOk = () => typeof map !== 'undefined' && map && map.getContainer;
    const in25 = () => !!(window.sg25dOn && window.sg25dOn());
    const norm = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

    function css() {
        if (document.getElementById('sg-rot-css')) return;
        const s = document.createElement('style'); s.id = 'sg-rot-css';
        s.textContent = `
body.sg-rot .leaflet-marker-icon>*:not(.sg-heading){transform:rotate(calc(-1 * var(--sgr, 0rad)));transform-origin:50% 50%}
body.sg-rot #map .leaflet-control-container{display:none}
#sg-north{position:absolute;right:12px;width:44px;height:44px;border-radius:50%;background:#1d2118ee;border:2px solid #9a8a5c;color:#f0e0b0;font:700 13px/1 system-ui,sans-serif;display:none;align-items:center;justify-content:center;z-index:1250;box-shadow:0 2px 6px #000a;cursor:pointer;padding:0}
#sg-north i{position:absolute;top:3px;left:50%;width:0;height:0;margin-left:-5px;border:5px solid transparent;border-bottom:9px solid #e0533a;border-top:0}
body.sg-rot #sg-north{display:flex}
#sg-rot-attr{position:fixed;right:4px;font-size:9px;line-height:1.3;color:#cfc7ad;opacity:.75;z-index:1200;pointer-events:none;display:none}
body.sg-rot #sg-rot-attr{display:block}`;
        document.head.appendChild(s);
    }
    function ui() {
        if (document.getElementById('sg-north')) return;
        const b = document.createElement('button'); b.id = 'sg-north'; b.type = 'button'; b.title = 'Északra'; b.setAttribute('aria-label', 'Térkép északra');
        b.innerHTML = '<i></i><span>É</span>';
        b.addEventListener('click', (e) => { e.stopPropagation(); setTh(0); });
        const rc = document.getElementById('btn-recenter'), host = (rc && rc.parentElement) || document.body;
        host.appendChild(b);
        // a célkereszt fölé kerül
        const place = () => { const r = rc && rc.getBoundingClientRect(); if (r && r.height) { b.style.position = 'fixed'; b.style.top = (r.top + (r.height - 44) / 2) + 'px'; b.style.right = (window.innerWidth - r.left + 10) + 'px'; } else { b.style.position = 'fixed'; b.style.bottom = '260px'; } };
        place(); window.addEventListener('resize', place);
        const at = document.createElement('div'); at.id = 'sg-rot-attr'; at.textContent = '© OpenStreetMap, © OpenMapTiles, © Stadia Maps'; document.body.appendChild(at);
        const placeAt = () => { const nb = document.getElementById('nav-bar'); const r = nb && nb.getBoundingClientRect(); at.style.bottom = (r && r.height ? window.innerHeight - r.top + 2 : 64) + 'px'; };
        placeAt(); window.addEventListener('resize', placeAt);
    }
    // a doboz: elforgatva átlónyi méretű, hogy a sarkokban ne legyen üres rész
    function layout() {
        if (!mapOk()) return;
        const el = map.getContainer(), W = window.innerWidth, H = window.innerHeight;
        if (th) {
            const D = Math.ceil(Math.hypot(W, H)) + 4;
            el.style.inset = ''; Object.assign(el.style, { width: D + 'px', height: D + 'px', left: ((W - D) / 2) + 'px', top: ((H - D) / 2) + 'px', right: 'auto', bottom: 'auto', transform: `rotate(${th}rad)`, transformOrigin: '50% 50%' });
        } else {
            ['width', 'height', 'left', 'top', 'right', 'bottom', 'inset', 'transform', 'transformOrigin'].forEach(k => { el.style[k] = ''; });
        }
        document.body.style.setProperty('--sgr', th + 'rad');
    }
    function setTh(v) {
        if (!mapOk()) return;
        const was = th; v = norm(v); if (Math.abs(v) < SNAP && !rotating) v = 0;
        const c = map.getCenter(), z = map.getZoom();
        th = v; css(); ui();
        const changedSize = (!was) !== (!th);
        layout();
        document.body.classList.toggle('sg-rot', !!th);
        { const nb = document.getElementById('sg-north'); if (nb) nb.style.transform = `rotate(${th}rad)`; } // az É a valódi észak felé mutat
        if (changedSize) {
            map.invalidateSize({ pan: false }); map.setView(c, z, { animate: false });
            // elforgatott térképen a húzást / csípést mi kezeljük
            if (th) { if (map.dragging) map.dragging.disable(); if (map.touchZoom) map.touchZoom.disable(); }
            else if (!in25()) { if (map.dragging) map.dragging.enable(); if (map.touchZoom) map.touchZoom.enable(); }
        }
    }
    window.sgMapRotation = () => th;
    window.sgMapNorth = () => setTh(0);
    window.sgMapRotate = (rad) => setTh(rad);

    const inMap = e => { if (!mapOk()) return false; const el = map.getContainer(); return e.target === el || (e.target && el.contains(e.target)); };
    const onUi = e => !!(e.target && e.target.closest && e.target.closest('.leaflet-marker-icon,.leaflet-popup,.leaflet-control'));
    function tstart(e) {
        if (in25() || !inMap(e)) return;
        if (e.touches.length === 2) {
            const a = e.touches[0], b = e.touches[1];
            startA = Math.atan2(b.clientY - a.clientY, b.clientX - a.clientX); startD = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
            startTh = th; startZ = map.getZoom(); startC = map.getCenter(); rotating = true; passed = !!th; one = null;
        } else if (e.touches.length === 1 && th && !onUi(e)) { one = [e.touches[0].clientX, e.touches[0].clientY]; }
    }
    function tmove(e) {
        if (in25() || !mapOk()) return;
        if (rotating && e.touches.length === 2) {
            const a = e.touches[0], b = e.touches[1], an = Math.atan2(b.clientY - a.clientY, b.clientX - a.clientX), d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
            let da = norm(an - startA);
            if (!passed) { if (Math.abs(da) < TH_START) return; passed = true; startA = an; da = 0; startZ = map.getZoom(); startD = d; startC = map.getCenter(); if (map.touchZoom) map.touchZoom.disable(); if (map.dragging) map.dragging.disable(); }
            if (e.cancelable) e.preventDefault(); e.stopPropagation();
            setTh(startTh + da);
            if (startD > 10) { const z = Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(), startZ + Math.log2(d / startD))); map.setView(startC, z, { animate: false }); }
            return;
        }
        if (one && th && e.touches.length === 1) {
            const x = e.touches[0].clientX, y = e.touches[0].clientY, dx = x - one[0], dy = y - one[1]; one = [x, y];
            if (e.cancelable) e.preventDefault();
            // a képernyőn húzott irányt visszaforgatjuk a térkép saját irányába
            const c = Math.cos(-th), s = Math.sin(-th), rx = dx * c - dy * s, ry = dx * s + dy * c;
            map.panBy([-rx, -ry], { animate: false });
        }
    }
    function tend(e) {
        if (e.touches.length < 2 && rotating) { rotating = false; if (Math.abs(th) < SNAP) setTh(0); else if (th && !in25()) { if (map.dragging) map.dragging.disable(); if (map.touchZoom) map.touchZoom.disable(); } else if (!in25()) { if (map.touchZoom) map.touchZoom.enable(); if (map.dragging) map.dragging.enable(); } }
        if (!e.touches.length) one = null;
    }
    document.addEventListener('touchstart', tstart, { passive: true, capture: true });
    document.addEventListener('touchmove', tmove, { passive: false, capture: true });
    document.addEventListener('touchend', tend, { passive: true, capture: true });
    document.addEventListener('touchcancel', tend, { passive: true, capture: true });
    // asztali gépen: Shift + görgő forgat
    document.addEventListener('wheel', (e) => { if (!e.shiftKey || in25() || !inMap(e)) return; e.preventDefault(); setTh(th + e.deltaY * 0.003); }, { passive: false, capture: true });
    // 2,5D-re váltáskor északra áll (ott saját forgatás van), átméretezéskor újrarendez
    window.addEventListener('resize', () => { if (th) { layout(); if (mapOk()) map.invalidateSize({ pan: true }); } });
    setInterval(() => { if (th && in25()) setTh(0); }, 500);
})();
