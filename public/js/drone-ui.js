// drone-ui.js
// v0.2: FELDERÍTŐ DRÓN – gomb a térképen (ha van drónod), akkumulátor-választó, joystickos repülés, épület átvizsgálása,
// eredményablak, GPS-jelölők (csak a GPS-jelölő kiegészítővel).
(function () {
    const SPEED = 12;          // m/s a joystick teljes kitérésénél
    let st = null, fl = null, joy = { x: 0, y: 0, on: false }, mk = null, ring = null, tick = null, sendT = 0, marks = [];
    const E = (s) => (typeof escapeAttr === 'function' ? escapeAttr(String(s)) : String(s));
    const toast = (t) => { if (typeof showToast === 'function') showToast(t); else if (typeof logMessage === 'function') logMessage(t); };
    const hasDrone = () => !!(typeof player !== 'undefined' && player && (player.inventory || []).some(s => s && s.key === 'drone'));
    const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

    const ICON = (sz, c) => `<svg width="${sz}" height="${sz}" viewBox="0 0 40 40" fill="none" stroke="${c || '#f0e6c4'}" stroke-width="2.4" stroke-linecap="round"><path d="M11 11L29 29M29 11L11 29"/><circle cx="9" cy="9" r="6"/><circle cx="31" cy="9" r="6"/><circle cx="9" cy="31" r="6"/><circle cx="31" cy="31" r="6"/><rect x="15" y="15" width="10" height="10" rx="3" fill="#2a2e20"/><circle cx="20" cy="20" r="2" fill="${c || '#f0e6c4'}" stroke="none"/></svg>`;
    (function css() {
        const s = document.createElement('style');
        s.textContent = `
#sg-drone-btn{position:fixed;right:12px;top:calc(env(safe-area-inset-top) + 200px);z-index:1200;width:52px;height:52px;border-radius:50%;background:radial-gradient(circle at 50% 38%,#3a3f2c,#1b1d15 80%);border:2.5px solid #d9c58a;color:#f0e6c4;font-size:24px;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 12px #0008}
#sg-drone-btn.hidden,#sg-drone-hud.hidden{display:none}
#sg-drone-hud{position:fixed;inset:0;z-index:1300;pointer-events:none;font-family:inherit}
#sg-drone-hud .bar{position:absolute;left:50%;transform:translateX(-50%);top:calc(env(safe-area-inset-top) + 12px);pointer-events:auto;display:flex;gap:10px;align-items:center;background:#15170fe8;border:2px solid #d9c58a;border-radius:10px;padding:8px 12px;color:#f0e6c4;font-weight:800;letter-spacing:1px;font-size:14px}
#sg-drone-hud .bar small{display:block;font-size:10px;color:#b8b096;letter-spacing:.5px;font-weight:600}
#sg-drone-hud .bar button{background:#5d2a1f;border:1px solid #000;color:#ffd9c9;font-weight:800;border-radius:6px;padding:7px 10px;font-size:12px}
#sg-drone-hud .tip{position:absolute;left:50%;transform:translateX(-50%);top:calc(env(safe-area-inset-top) + 70px);background:#15170fcc;color:#e8e0c4;padding:5px 10px;border-radius:6px;font-size:12px}
#sg-drone-joy{position:absolute;left:28px;bottom:calc(env(safe-area-inset-bottom) + 215px);width:130px;height:130px;border-radius:50%;background:#15170fa0;border:2.5px solid #e9e3cf99;pointer-events:auto;touch-action:none}
#sg-drone-joy i{position:absolute;left:50%;top:50%;width:54px;height:54px;margin:-27px;border-radius:50%;background:#4a5038;border:3px solid #15170f}
.sg-drone-mk{pointer-events:none}.sg-drone-mk img{position:absolute;left:0;top:0;width:64px;height:64px;object-fit:contain;filter:drop-shadow(0 2px 2px #000a);animation:sgdr 1.8s ease-in-out infinite}.sg-drone-mk .sh{position:absolute;left:16px;top:52px;width:32px;height:10px;border-radius:50%;background:rgba(0,0,0,.45);filter:blur(2px);animation:sgds 1.8s ease-in-out infinite}@keyframes sgdr{50%{transform:translateY(-5px)}}@keyframes sgds{50%{transform:scale(.8);opacity:.7}}
.sg-drone-pin{background:#1b1d15;border:2px solid #7fd0e6;border-radius:50%;width:22px;height:22px;display:flex;align-items:center;justify-content:center;font-size:12px}
.sg-drone-roam{width:12px;height:12px;border-radius:50%;background:#e2453a;box-shadow:0 0 8px #e2453a}
#sg-drone-modal{position:fixed;inset:0;z-index:3200;display:flex;align-items:center;justify-content:center;background:#0009;padding:14px}
#sg-drone-modal.hidden{display:none}
#sg-drone-modal .w{width:100%;max-width:420px;max-height:86vh;overflow-y:auto;background:#1b1d15;border:2px solid #d9c58a;border-radius:14px;padding:14px;color:#e9e3cf}
#sg-drone-modal h3{margin:0 0 6px;font-size:18px;letter-spacing:1px;color:#f0d68a}
#sg-drone-modal .n{font-size:12.5px;color:#b8b096;line-height:1.4;margin:6px 0}
#sg-drone-modal .row{display:flex;align-items:center;gap:10px;padding:8px;margin:6px 0;background:#0006;border:1px solid #d9c58a40;border-radius:9px}
#sg-drone-modal .row img{width:40px;height:40px;object-fit:contain}
#sg-drone-modal .bat{flex:1}.bat b{display:block;font-size:13px}.bat .l{height:6px;background:#ffffff22;border-radius:3px;margin-top:4px}.bat .l i{display:block;height:100%;background:#b5c25a;border-radius:3px}
#sg-drone-modal button.a{background:linear-gradient(#4f5a2e,#353d1c);border:1px solid #7a8a44;color:#eef6c8;border-radius:8px;font-weight:800;padding:9px 12px;font-size:12px}
#sg-drone-modal button.g{background:none;border:1px solid #4b513d;color:#cfc9b0;border-radius:8px;padding:9px 12px;font-size:12px;width:100%;margin-top:8px}
#sg-drone-modal .chip{display:inline-block;padding:5px 9px;margin:3px;border-radius:12px;background:#2a2e20;border:1px solid #d9c58a55;font-size:13px}`;
        document.head.appendChild(s);
    })();

    function el(id, cls) { let e = document.getElementById(id); if (!e) { e = document.createElement('div'); e.id = id; if (cls) e.className = cls; document.body.appendChild(e); } return e; }
    function modal(html) { const m = el('sg-drone-modal'); m.innerHTML = `<div class="w">${html}<button class="g" onclick="document.getElementById('sg-drone-modal').classList.add('hidden')">BEZÁR</button></div>`; m.classList.remove('hidden'); m.onclick = (e) => { if (e.target === m) m.classList.add('hidden'); }; }
    const itemImg = (it) => it.img ? `/images/items/${it.img}.webp` : '/images/icons/cardboard-box.webp';

    function button() {
        const b = el('sg-drone-btn'); if (!b.dataset.ok) { b.dataset.ok = 1; b.innerHTML = ICON(30); b.title = 'Drón'; b.onclick = () => (fl ? null : (socket.emit('drone_state'), want = true)); }
        b.classList.toggle('hidden', !hasDrone() || !!fl);
    }
    let want = false;
    function launchPanel() {
        if (!st) return;
        if (!st.has) return modal('<h3>DRÓN</h3><div class="n">Nincs nálad drón. A műhelyben barkácsolhatsz egyet.</div>');
        const rows = st.bats.length ? st.bats.map(b => `<div class="row"><div class="bat"><b>${E(b.name)}</b><small>${fmt(b.dur)} / ${fmt(b.cap)} · ${b.m} m</small><div class="l"><i style="width:${Math.round(100 * b.dur / Math.max(1, b.cap))}%"></i></div></div><button class="a" ${b.dur < 20 ? 'disabled style="opacity:.45"' : ''} onclick="sgDroneGo(${b.i})">FELSZÁLL</button></div>`).join('')
            : '<div class="n">Nincs nálad drón-akkumulátor. A műhelyben barkácsolhatsz, a katonai változatot csak megtalálni lehet.</div>';
        const up = [st.hd ? 'éles kamera' : null, st.nv ? 'éjjellátó' : null, st.quiet ? 'csendes rotor' : null, st.gps ? 'GPS-jelölő' : null].filter(Boolean);
        modal(`<h3>FELDERÍTŐ DRÓN</h3>
            <div class="n">Joystickkal repül. Koppints egy épületre: megmutatja, mi van benne, és ha 90 percen belül odamész és átkutatod, pontosan azt találod, hacsak valaki meg nem előz.</div>
            ${rows}
            <div class="n">Kiegészítők: ${up.length ? up.join(', ') : 'nincs'}.</div>
            <button class="a" style="width:100%" onclick="socket.emit('drone_charge')">AKKUMULÁTOROK TÖLTÉSE (a menedékben)</button>`);
    }
    // v0.2.1: ha a szerver nem válaszol, pár másodperc múlva a kliens magától leszáll (ne ragadjon repülésben)
    window.sgDroneLand = () => { socket.emit('drone_land'); setTimeout(() => { if (fl) { endFlight(); toast('A drón visszatért.'); socket.emit('drone_state'); } }, 4000); };
    window.sgDroneGo = (i) => { document.getElementById('sg-drone-modal').classList.add('hidden'); socket.emit('drone_launch', { i }); };

    function hud(on) {
        const h = el('sg-drone-hud');
        if (!on) { h.classList.add('hidden'); return; }
        h.classList.remove('hidden');
        if (!h.dataset.ok) {
            h.dataset.ok = 1;
            h.innerHTML = `<div class="bar"><span id="sg-dr-t">DRÓN</span><button onclick="sgDroneLand()">LESZÁLLÁS</button></div><div class="tip">Repülj egy épület fölé, és koppints rá.</div><div id="sg-drone-joy"><i></i></div>`;
            const J = h.querySelector('#sg-drone-joy'), K = J.querySelector('i');
            const set = (e) => { const r = J.getBoundingClientRect(); let x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2; const d = Math.hypot(x, y), R = 52; if (d > R) { x *= R / d; y *= R / d; } joy.x = x / R; joy.y = y / R; K.style.transform = `translate(${x}px,${y}px)`; };
            J.addEventListener('pointerdown', e => { joy.on = true; J.setPointerCapture(e.pointerId); set(e); });
            J.addEventListener('pointermove', e => { if (joy.on) set(e); });
            const end = () => { joy.on = false; joy.x = joy.y = 0; K.style.transform = ''; };
            ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => J.addEventListener(n, end));
        }
    }
    function startFlight(f) {
        fl = { lat: f.lat, lng: f.lng, left: f.left, m: f.m, at: performance.now(), home: f.home };
        if (typeof setMapFollow === 'function') setMapFollow(false);
        const icon = L.divIcon({ className: 'sg-drone-mk', html: '<i class="sh"></i><img src="/images/items/new/drone.webp" alt="">', iconSize: [64, 64], iconAnchor: [32, 40] }); // v0.2.1: festett drón
        window.sgDroneFocus = { lat: fl.lat, lng: fl.lng };
        mk = L.marker([fl.lat, fl.lng], { icon, zIndexOffset: 2000, interactive: false }).addTo(map);
        ring = L.circle(playerMarker ? playerMarker.getLatLng() : [fl.lat, fl.lng], { radius: fl.m, color: '#7fd0e6', weight: 2, dashArray: '6 6', fill: false, interactive: false }).addTo(map);
        hud(true); button();
        let last = performance.now();
        clearInterval(tick); tick = setInterval(() => {
            const now = performance.now(), dt = (now - last) / 1000; last = now;
            fl.left = Math.max(0, fl.left - dt);
            if (joy.x || joy.y) {
                const dx = joy.x * SPEED * dt, dy = -joy.y * SPEED * dt;
                const lat = fl.lat + dy / 111320, lng = fl.lng + dx / (111320 * Math.cos(fl.lat * Math.PI / 180));
                const home = playerMarker ? playerMarker.getLatLng() : fl.home;
                const d = map.distance([lat, lng], home);
                if (d <= fl.m) { fl.lat = lat; fl.lng = lng; }
                mk.setLatLng([fl.lat, fl.lng]); window.sgDroneFocus = { lat: fl.lat, lng: fl.lng }; if (!(window.sg25dOn && window.sg25dOn())) map.panTo([fl.lat, fl.lng], { animate: false });
                if (now - sendT > 400) { sendT = now; socket.emit('drone_move', { lat: fl.lat, lng: fl.lng }); }
            }
            if (ring && playerMarker) ring.setLatLng(playerMarker.getLatLng());
            const t = document.getElementById('sg-dr-t');
            if (t) { const d = playerMarker ? Math.round(map.distance([fl.lat, fl.lng], playerMarker.getLatLng())) : 0; t.innerHTML = `DRÓN ${fmt(fl.left)}<small>${d} / ${fl.m} m</small>`; }
            if (fl.left <= 0) socket.emit('drone_move', { lat: fl.lat, lng: fl.lng });
        }, 50);
        map.setView([fl.lat, fl.lng], Math.max(map.getZoom(), 17));
    }
    function endFlight() {
        clearInterval(tick); tick = null;
        if (mk) { map.removeLayer(mk); mk = null; } if (ring) { map.removeLayer(ring); ring = null; }
        fl = null; window.sgDroneFocus = null; hud(false); button();
        if (typeof recenterOnPlayer === 'function') recenterOnPlayer();
    }
    // GPS-jelölők a térképen (csak a kiegészítővel), amíg a tartalom érvényes
    function pin(r) {
        if (!r.gps || typeof L === 'undefined' || !map) return;
        const m = L.marker([r.lat, r.lng], { icon: L.divIcon({ className: '', html: `<div class="sg-drone-pin">${ICON(14, '#7fd0e6')}</div>`, iconSize: [22, 22], iconAnchor: [11, 30] }), zIndexOffset: 900, interactive: false }).addTo(map);
        marks.push({ m, until: r.until });
    }
    setInterval(() => { const now = Date.now(); marks = marks.filter(x => { if (x.until < now) { map.removeLayer(x.m); return false; } return true; }); }, 30000);
    function roamDots(list) {
        (list || []).forEach(r => { const m = L.marker([r.lat, r.lng], { icon: L.divIcon({ className: '', html: '<div class="sg-drone-roam"></div>', iconSize: [12, 12] }), interactive: false }).addTo(map); setTimeout(() => map.removeLayer(m), 60000); });
    }

    // repülés közben az épületre koppintás felderítés (a kutatás helyett)
    const hook = () => {
        if (typeof interactWithBuilding !== 'function') return setTimeout(hook, 1000);
        const orig = interactWithBuilding;
        window.interactWithBuilding = interactWithBuilding = function (b) { if (fl && b && b.id) { socket.emit('drone_scan', { id: b.id }); return; } return orig.apply(this, arguments); };
    }; hook();

    socket.on('drone_state', (s) => {
        st = s; button();
        if (s && s.flight && !fl) startFlight(s.flight);
        if (want && !fl) { want = false; launchPanel(); }
        else if (document.getElementById('sg-drone-modal') && !document.getElementById('sg-drone-modal').classList.contains('hidden') && !fl) launchPanel();
    });
    socket.on('drone_pos', (d) => { if (!fl || !d) return; fl.lat = d.lat; fl.lng = d.lng; if (mk) mk.setLatLng([d.lat, d.lng]); window.sgDroneFocus = { lat: d.lat, lng: d.lng }; if (d.edge) toast('Elérted a hatótáv szélét.'); });
    socket.on('drone_landed', (d) => {
        endFlight(); if (d && d.st) st = d.st;
        toast(d && d.why === 'shot' ? 'Lelőtték a drónt a vörös zónában! Az akkumulátor lemerült. Csendes rotorral nem vették volna észre.' : d && d.why === 'empty' ? 'Lemerült az akkumulátor, a drón visszatért.' : 'A drón visszatért.');
    });
    socket.on('drone_scan', (r) => {
        if (!r) return;
        if (r.far) return toast(`${r.name}: repülj közelebb a drónnal (még kb. ${Math.max(1, r.far - 45)} m).`);
        if (r.dark) return modal(`<h3>${E(r.name)}</h3><div class="n">Túl sötét van, a kamera nem lát be. Éjjellátóval éjjel is felderíthetsz.</div>`);
        if (r.looted) return modal(`<h3>${E(r.name)}</h3><div class="n">Ezt nemrég kifosztották, üres. Kb. ${r.mins} perc múlva töltődik fel újra.</div>`);
        const body = r.empty ? '<div class="n">Üresnek látszik. Itt már járt valaki.</div>'
            : r.hd ? r.items.map(x => `<div class="row"><img src="${itemImg(x)}" alt="" onerror="this.src='/images/icons/cardboard-box.webp'"><b>${E(x.name)}${x.count > 1 ? ' × ' + x.count : ''}</b></div>`).join('')
            : `<div class="n">A kamera csak a fajtáját látja. Éles kamerával a pontos tárgyakat is látnád.</div><div>${r.cats.map(c => `<span class="chip">${E(c)}</span>`).join('')}</div>`;
        modal(`<h3>${E(r.name)}</h3>${body}<div class="n">Ha kb. 90 percen belül odamész és átkutatod, pontosan ezt találod, hacsak valaki meg nem előz.${r.gps ? ' A GPS-jelölő megjelölte a térképen.' : ' Jegyezd meg, melyik ház volt!'}</div>`);
        pin(r); roamDots(r.roamers);
        if (r.roamers && r.roamers.length) toast(`Az éjjellátó ${r.roamers.length} portyázót lát a közelben.`);
    });
    socket.on('drone_result', (d) => { if (d && d.message) toast(d.message); });
    socket.on('player_state', () => setTimeout(button, 50));
    socket.on('connect', () => setTimeout(() => { if (hasDrone()) socket.emit('drone_state'); }, 4500));
})();
