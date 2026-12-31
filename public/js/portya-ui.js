// v0.1.232: PORTYA – kijelző a térkép tetején, felbukkanó leletek alul, összesítő a végén
(function () {
    let st = { on: false }, skew = 0, evMarker = null, evId = null, timer = null, mini = false; let evBusy = null;
    try { mini = localStorage.getItem('sg_portya_mini') !== '0'; } catch (e) { /* */ }
    const css = `
    .pt-frame { border-style: solid; border-color: transparent; border-width: 22px 18px 18px 18px; border-image: url(/images/ui/frame_canvas.webp) 66 55 50 55 fill stretch; color: #efe6c8; font-family: var(--sg-font, sans-serif); }
    #pt-card { position: fixed; z-index: 1100; left: 50%; transform: translateX(-50%); top: calc(var(--sg-safe-t, 0px) + 92px); width: min(94vw, 380px); padding: 2px 4px; cursor: pointer; filter: drop-shadow(0 6px 12px rgba(0,0,0,.55)); }
    #pt-card.mini { width: min(80vw, 290px); white-space: nowrap; border-width: 11px 10px 10px 10px; padding: 0 4px; }
    #pt-card.mini .pt-bar { height: 3px; margin-top: 2px; }
    #pt-card.mini .pt-bars i { width: 9px; height: 4px; }
    #pt-card .pt-tm { white-space: nowrap; font: 700 12px var(--sg-font, sans-serif); color: #d9d2b8; }
    #pt-card.warn .pt-tm { color: #ef6b5a; }
    #pt-card .pt-h { display: flex; align-items: center; gap: 8px; }
    #pt-card .pt-t { font: 800 16px Georgia, serif; letter-spacing: .12em; color: #e8c867; text-transform: uppercase; }
    #pt-card.warn .pt-t { color: #ef6b5a; }
    #pt-card .pt-bars { margin-left: auto; display: flex; gap: 3px; }
    #pt-card .pt-bars i { width: 15px; height: 6px; background: rgba(0,0,0,.45); border: 1px solid rgba(0,0,0,.5); }
    #pt-card .pt-bars i.on { background: #d6b04a; }
    #pt-card .pt-row { display: flex; justify-content: space-between; gap: 8px; margin-top: 3px; font: 600 12.5px/1.3 var(--sg-font, sans-serif); color: #d9d2b8; }
    #pt-card .pt-row b { color: #ef6b5a; }
    #pt-card .pt-bar { height: 5px; margin-top: 5px; background: rgba(0,0,0,.45); }
    #pt-card .pt-bar i { display: block; height: 100%; background: #8fbf4a; transition: width .9s linear; }
    #pt-card.warn .pt-bar i { background: #e5534b; }
    #pt-card .pt-hint { margin-top: 4px; font: 500 11.5px/1.3 var(--sg-font, sans-serif); color: #b9b29a; }
    #pt-card.mini .pt-row, #pt-card.mini .pt-hint { display: none; }
    #pt-card.mini .pt-t { font-size: 12px; letter-spacing: .08em; }
    /* v0.1.236: összecsukva bal oldalra húzódik, a fejléc alá, hogy az óra alatti jelzők (lámpa, olvasás, ételhatás) látsszanak */
    #pt-card.mini { left: 10px; transform: none; width: calc(100vw - 184px); min-width: 168px; max-width: 260px; white-space: nowrap; }
    #pt-card.mini .pt-tm { font-size: 11px; }
    #pt-card.mini .pt-bars { display: none; }
    #pt-card .pt-mates { margin-top: 4px; padding: 2px 6px; border: 1px solid rgba(111,160,210,.55); background: rgba(40,70,100,.35); color: #b9d6f0; font: 800 10px var(--sg-font, sans-serif); letter-spacing: .1em; text-align: center; border-radius: 3px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    #pt-card.mini .pt-mates { margin-top: 3px; font-size: 9px; }
    #pt-card.mini .pt-h { justify-content: space-between; }
    #pt-card.mini .pt-ev > div { display: none; }
    #pt-card.mini .pt-ev .pt-btn { flex: 1; padding: 5px 4px; font-size: 10px; letter-spacing: .04em; }
    /* v0.1.236: a lelet a portya kártyájába került (eddig lent takarta az iránytűt, a jelmagyarázatot és a gyorsgombokat) */
    #pt-card .pt-ev { display: flex; gap: 8px; align-items: center; margin-top: 5px; padding-top: 5px; border-top: 1px solid rgba(240,214,138,.22); white-space: nowrap; }
    #pt-card .pt-ev img { width: 34px; height: 34px; object-fit: contain; flex: none; }
    #pt-card .pt-ev .pt-et { font: 800 13px Georgia, serif; color: #f2ecd6; overflow: hidden; text-overflow: ellipsis; }
    #pt-card .pt-ev .pt-es { font: 600 10.5px/1.25 var(--sg-font, sans-serif); color: #c9c2a8; overflow: hidden; text-overflow: ellipsis; }
    #pt-card .pt-ev .pt-btn { width: auto; flex: none; padding: 6px 9px; font-size: 11px; letter-spacing: .08em; }
    #pt-card.mini .pt-ev { margin-top: 3px; padding-top: 3px; }
    #pt-card.mini .pt-ev img { width: 26px; height: 26px; }
    #pt-card.mini .pt-ev .pt-btn { padding: 4px 7px; font-size: 10px; }
    .pt-btn { display: block; width: 100%; padding: 8px 6px; border: 1px solid #3a2a0c; border-radius: 4px; background: linear-gradient(#e0c171, #a8823a 60%, #7a5a22); color: #2a1d08; font: 800 14px var(--sg-font, sans-serif); letter-spacing: .1em; box-shadow: inset 0 1px 0 rgba(255,255,255,.45), 0 2px 5px rgba(0,0,0,.6); }
    .pt-btn:disabled { filter: grayscale(.8) brightness(.7); }
    .pt-x { position: absolute; right: 4px; top: 4px; z-index: 2; width: 32px; height: 32px; line-height: 30px; text-align: center; padding: 0; background: rgba(14,16,11,.85); border: 1px solid #a8844a; border-radius: 4px; color: #f0d68a; font: 700 16px var(--sg-font, sans-serif); }
    .pt-evpin { width: 38px; height: 38px; border-radius: 50%; border: 3px solid #d6b04a; background: rgba(20,22,14,.9) center/78% no-repeat; box-shadow: 0 0 0 6px rgba(214,176,74,.25), 0 2px 6px rgba(0,0,0,.7); animation: ptpulse 1.6s infinite; }
    @keyframes ptpulse { 50% { box-shadow: 0 0 0 11px rgba(214,176,74,.08), 0 2px 6px rgba(0,0,0,.7); } }
    #pt-end { position: fixed; inset: 0; z-index: 5200; background: rgba(0,0,0,.66); display: flex; align-items: center; justify-content: center; padding: 14px; }
    #pt-end .pt-frame { position: relative; width: min(94vw, 390px); max-height: 90vh; overflow-y: auto; padding: 6px 8px; }
    #pt-end h2 { margin: 0 34px 10px 0; padding: 6px 16px; display: inline-block; border: 0; border-image: url(/images/hud/plate.webp) 40 46 fill / 8px 11px round; font: 800 15px var(--sg-font, sans-serif); letter-spacing: .16em; color: #efe6c8; }
    #pt-end .pt-l { display: flex; justify-content: space-between; padding: 7px 2px; border-bottom: 1px solid rgba(240,214,138,.16); font: 600 14px var(--sg-font, sans-serif); color: #d9d2b8; }
    #pt-end .pt-l b { color: #f2ecd6; font-size: 15px; }
    #pt-end .pt-bh { margin: 12px 0 6px; font: 800 12px var(--sg-font, sans-serif); letter-spacing: .14em; color: #d6b04a; }
    #pt-end .pt-box { display: flex; gap: 10px; align-items: center; padding: 8px; background: rgba(0,0,0,.3); border: 1px solid rgba(0,0,0,.4); }
    #pt-end .pt-box > img { width: 74px; height: 74px; object-fit: contain; }
    #pt-end .pt-items { display: grid; grid-template-columns: repeat(auto-fill, minmax(64px, 1fr)); gap: 6px; margin-top: 8px; }
    #pt-end .pt-items div { position: relative; padding: 4px; text-align: center; background: rgba(0,0,0,.32); border: 1px solid rgba(240,214,138,.2); font: 600 10px/1.2 var(--sg-font, sans-serif); color: #d9d2b8; animation: ptin .35s both; }
    #pt-end .pt-items img { width: 44px; height: 44px; object-fit: contain; display: block; margin: 0 auto 2px; }
    #pt-end .pt-items s { position: absolute; right: 3px; top: 2px; text-decoration: none; font-weight: 800; color: #f0d68a; }
    @keyframes ptin { from { opacity: 0; transform: scale(.6); } }
    #pt-end .pt-foot { margin-top: 8px; font: 500 12px var(--sg-font, sans-serif); color: #a9a28a; }`;
    const styleEl = document.createElement('style'); styleEl.textContent = css; document.head.appendChild(styleEl);

    const now = () => Date.now() + skew;
    const fmt = (ms) => { ms = Math.max(0, ms); const s = Math.floor(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
    const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const myPos = () => { try { return playerMarker ? playerMarker.getLatLng() : null; } catch (e) { return null; } };
    const distM = (a, b) => { const R = 6371000, r = Math.PI / 180, dLa = (b.lat - a.lat) * r, dLo = (b.lng - a.lng) * r; const x = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
    const dirOf = (a, b) => { const y = b.lat - a.lat, x = (b.lng - a.lng) * Math.cos(a.lat * Math.PI / 180); const d = (Math.atan2(x, y) * 180 / Math.PI + 360) % 360; return ['északra', 'északkeletre', 'keletre', 'délkeletre', 'délre', 'délnyugatra', 'nyugatra', 'északnyugatra'][Math.round(d / 45) % 8]; };

    function el(id, cls) { let e = document.getElementById(id); if (!e) { e = document.createElement('div'); e.id = id; if (cls) e.className = cls; document.body.appendChild(e); } return e; }
    function drop(id) { const e = document.getElementById(id); if (e) e.remove(); }

    function render() {
        if (!st.on) { try { const ec = document.getElementById('event-chip'); if (ec) ec.style.top = ''; const ts = document.getElementById('toast-stack'); if (ts) ts.style.top = ''; } catch (e) { /* */ } drop('pt-card'); clearEv(); if (timer) { clearInterval(timer); timer = null; } return; }
        const t = now(), card = el('pt-card', 'pt-frame');
        card.onclick = () => { mini = !mini; try { localStorage.setItem('sg_portya_mini', mini ? '1' : '0'); } catch (e) { /* */ } render(); };
        const warn = t > st.actUntil;
        card.classList.toggle('warn', warn); card.classList.toggle('mini', mini);
        const bars = [1, 2, 3, 4, 5].map(i => `<i class="${i <= st.tier ? 'on' : ''}"></i>`).join('');
        const el_ = fmt(t - st.start);
        const pct = warn ? Math.max(0, (st.endAt - t) / (st.endAt - st.actUntil)) * 100 : Math.min(100, Math.max(0, (st.actUntil - t) / (5 * 60000)) * 100);
        const right = warn ? `<b>${fmt(st.endAt - t)} múlva megszakad!</b>` : (st.boxAt ? `láda ${fmt(st.boxAt - t)} múlva` : '');
        const mid = st.tier ? `${el_} perc · +${st.xp}% XP` : `${el_} perc · ${st.nextTierAt ? fmt(st.nextTierAt - t) + ' múlva +' + st.nextXp + '% XP' : ''}`;
        const hint = (st.mates || []).length && !warn ? `Közös portya: bármelyikőtök tevékenysége számít. Maradjatok 100 m-en belül.` : warn ? `Még folytathatod: sétálj legalább ${40} m-t, és kutass át egy épületet, harcolj vagy gyűjts valamit, különben a portya véget ér.`
            : `Tedd a következőt ${fmt(st.actUntil - t)}-en belül (kutatás, harc, gyűjtés), és sétálj tovább.`;
        card.innerHTML = `<div class="pt-h"><span class="pt-t">PORTYA${st.tier ? ' ' + st.roman : ''}</span>${mini ? `<span class="pt-tm">${warn ? fmt(st.endAt - t) + ' múlva vége' : (st.tier ? '+' + st.xp + '% XP · ' : '') + fmt(st.actUntil - t)}</span>` : ''}<span class="pt-bars">${bars}</span></div>
            <div class="pt-row"><span>${mid}</span><span>${right}</span></div>
            <div class="pt-bar"><i style="width:${pct}%"></i></div><div class="pt-hint">${hint}</div>
            ${(st.mates || []).length ? `<div class="pt-mates">KÖZÖS PORTYA · ${st.mates.map(esc).join(', ')}</div>` : ''}`;
        renderEv(t);
        // v0.1.236: a 2× XP-hez hasonló eseménycímke a kártya alá kerül, ne takarja el
        try { const ec = document.getElementById('event-chip'); if (ec) ec.style.top = mini ? Math.round(card.getBoundingClientRect().bottom + 6) + 'px' : ''; } catch (e) { /* */ }
        try { const ts = document.getElementById('toast-stack'); if (ts) ts.style.top = Math.round(card.getBoundingClientRect().bottom + 8) + 'px'; } catch (e) { /* */ } // v0.1.241: az értesítések a portya alá kerülnek, ne takarják
    }

    function clearEv() { if (evMarker) { try { evMarker.remove(); } catch (e) { /* */ } evMarker = null; } evId = null; }
    function renderEv(t) {
        const ev = st.ev;
        const card = document.getElementById('pt-card'); if (!card) return;
        if (!ev || t > ev.until) { clearEv(); return; }
        if (evId !== ev.id || !evMarker) { // v0.1.236: ha a térkép még nem állt készen, a következő másodpercben újra próbálja
            clearEv(); evId = ev.id;
            try {
                const icon = L.divIcon({ className: '', html: `<div class="pt-evpin" style="background-image:url('${ev.img}')"></div>`, iconSize: [38, 38], iconAnchor: [19, 19] });
                evMarker = L.layerGroup([
                    L.circle([ev.lat, ev.lng], { radius: ev.r || 60, color: '#d6b04a', weight: 1.5, dashArray: '5 6', fillColor: '#d6b04a', fillOpacity: 0.08, interactive: false }), // v0.1.233: eddig kell odaérni
                    L.marker([ev.lat, ev.lng], { icon, zIndexOffset: 900 })]).addTo(map);
            } catch (e) { /* */ }
        }
        const me = myPos(), d = me ? Math.round(distM(me, ev)) : null, near = d !== null && d <= (ev.r || 60) - 3;
        const where = d === null ? '' : near ? 'itt van melletted' : `${d} m-re ${dirOf(me, ev)}`;
        const busy = evBusy === ev.id;
        const box = document.createElement('div'); box.className = 'pt-ev';
        box.innerHTML = `<img src="${ev.img}" alt=""><div style="flex:1;min-width:0"><div class="pt-et">${esc(ev.title)}</div>
            <div class="pt-es">${[where, ev.note ? esc(ev.note) : '', 'még ' + fmt(ev.until - t)].filter(Boolean).join(' · ')}</div></div>
            <button class="pt-btn" ${busy ? 'disabled' : ''}>${near ? esc(ev.btn) : 'ODAMEGYEK' + (mini && d !== null ? ` (${d} m)` : '')}</button>`;
        card.appendChild(box);
        box.querySelector('.pt-btn').onclick = (e) => {
            e.stopPropagation();
            if (near) { e.target.disabled = true; evBusy = ev.id; socket.emit('portya_ev', { id: ev.id }); }
            else { try { map.setView([ev.lat, ev.lng], Math.max(map.getZoom(), 17)); } catch (err) { /* */ } }
        };
    }

    function showEnd(s) {
        drop('pt-end');
        const w = document.createElement('div'); w.id = 'pt-end';
        const items = (s.box || []).map((b, i) => `<div style="animation-delay:${i * 0.12}s"><img src="${esc(b.img)}" onerror="this.src='/images/icons/cardboard-box.webp'" alt="">${b.count > 1 ? `<s>${b.count}</s>` : ''}${esc(b.name)}</div>`).join('');
        const anyRescue = (s.box || []).some(b => b.rescue);
        w.innerHTML = `<div class="pt-frame"><button class="pt-x" id="pt-end-x">✕</button><h2>PORTYA VÉGE</h2>
            <div class="pt-l"><span>Idő</span><b>${s.min} perc</b></div>
            <div class="pt-l"><span>Legmagasabb fokozat</span><b>${esc(s.tier)}</b></div>
            <div class="pt-l"><span>Megtett út</span><b>${String(s.km).replace('.', ',')} km</b></div>
            <div class="pt-l"><span>Tevékenység</span><b>${s.acts}</b></div>
            <div class="pt-l"><span>Felbukkanó leletek</span><b>${esc(s.ev)}</b></div>
            <div class="pt-l"><span>Portya-bónusz XP</span><b>+${s.xp} XP</b></div>
            ${s.boxes ? `<div class="pt-bh">PORTYALÁDA${s.boxes > 1 ? ' × ' + s.boxes : ''}</div>
            <div class="pt-box"><img src="/images/items/SURV-2202_iron_banded_chest.webp" alt=""><div style="font:500 13px/1.35 var(--sg-font,sans-serif);color:#c9c2a8">Ellátmány, lőszer, alapanyag, kis eséllyel egy jobb fegyver.</div></div>
            <div id="pt-items" class="pt-items" style="display:none">${items}</div>
            <button class="pt-btn" id="pt-open" style="margin-top:10px">LÁDA KINYITÁSA</button>
            ${anyRescue ? '<div class="pt-foot" id="pt-resc" style="display:none">Ami nem fért el, a vésztárolóba került.</div>' : ''}` : ''}
            <div class="pt-foot">${s.left ? `Ma még ${s.left} portyaláda szerezhető.` : 'Mára több portyaláda nem szerezhető.'} Fél óra folyamatos portyáért jár egy.</div></div>`;
        document.body.appendChild(w);
        // v0.1.263: a láda tartalma már a portya végén a készletbe kerül; ha kinyitás nélkül zárod be, itt is leírjuk, mit kaptál
        let opened = false;
        const close = () => {
            w.remove();
            if (!opened && (s.box || []).length) {
                const msg = 'A portyaláda tartalma a készletedbe került: ' + s.box.map(b => (b.count > 1 ? b.count + ' ' : '') + b.name).join(', ') + '.' + (anyRescue ? ' Ami nem fért el, a vésztárolóba került.' : '');
                if (typeof showToast === 'function') showToast(msg); if (typeof logMessage === 'function') logMessage(msg);
            }
        };
        w.querySelector('#pt-end-x').onclick = close;
        w.onclick = (e) => { if (e.target === w) close(); };
        const ob = w.querySelector('#pt-open');
        if (ob) ob.onclick = () => { opened = true; w.querySelector('#pt-items').style.display = ''; const r = w.querySelector('#pt-resc'); if (r) r.style.display = ''; ob.textContent = 'BEZÁR'; ob.onclick = close; };
    }

    function wire() {
        if (typeof socket === 'undefined' || !socket) return setTimeout(wire, 500);
        socket.on('portya_state', (s) => {
            st = s || { on: false };
            if (st.on && st.now) skew = st.now - Date.now();
            render();
            if (st.on && !timer) timer = setInterval(render, 1000);
        });
        socket.on('portya_end', showEnd);
        socket.on('portya_ev_result', (r) => {
            evBusy = null; const b = document.querySelector('#pt-card .pt-ev .pt-btn'); if (b) b.disabled = false;
            if (typeof showToast === 'function') showToast(r.message, !r.success);
            else if (typeof logMessage === 'function') logMessage(r.message);
        });
        socket.on('connect', () => socket.emit('portya_sync'));
        if (socket.connected) socket.emit('portya_sync');
    }
    wire();
})();
