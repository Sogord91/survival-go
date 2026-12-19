// NAVIGÁCIÓ (v0.1.179): koordináta-jelölők (Topográfiai Térkép / GPS készülék) és nyomkövető-kódok (GPS + Nyomkövető).
(function () {
    if (typeof socket === 'undefined' || !socket) return;
    const E = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const toast = (t) => { if (!t) return; if (typeof showToast === 'function') showToast(t); else if (typeof logMessage === 'function') logMessage(t); };
    let S = null, layers = {};
    const belt = () => (typeof player !== 'undefined' && player && Array.isArray(player.belt) ? player.belt.map(s => s && s.key) : []);
    const has = (k) => belt().includes(k);
    const any = () => has('topo_map') || has('gps_device') || has('gps_tracker');

    // ---------- lebegő gomb ----------
    function fab() {
        let b = document.getElementById('btn-navi');
        if (!b) {
            b = document.createElement('button');
            b.id = 'btn-navi'; b.className = 'sg-canvas sg-navi-fab hidden'; b.title = 'Navigáció';
            b.innerHTML = '<img src="/images/items/SURV-2126_topographic_map.webp" alt="" onerror="this.outerHTML=\'🧭\'">';
            b.onclick = () => window.naviOpen();
            (document.getElementById('map-ui') || document.body).appendChild(b);
        }
        b.classList.toggle('hidden', !any());
    }
    setInterval(() => { if (typeof player !== 'undefined' && player) fab(); }, 3000);

    // ---------- jelölők a térképen ----------
    function inZone(p) {
        const zs = typeof window.redZones === 'function' ? window.redZones() : [];
        return zs.some(z => window.SurvivalBuildings && SurvivalBuildings.haversine(p.lat, p.lng, z.lat, z.lng) <= (z.r || 0) + 300);
    }
    function draw() {
        if (typeof map === 'undefined' || !map || typeof L === 'undefined') return;
        const list = S && (S.hasMap || S.hasGps) ? S.pins : [];
        const want = new Set(list.map(p => p.id));
        Object.keys(layers).forEach(id => { if (!want.has(id)) { map.removeLayer(layers[id]); delete layers[id]; } });
        list.forEach(p => {
            const z = inZone(p);
            const icon = L.divIcon({ className: '', html: `<div class="sg-navi-pin${z ? ' zone' : ''}"><i></i>${p.label ? `<b>${E(p.label)}</b>` : ''}</div>`, iconSize: [80, 34], iconAnchor: [40, 14] });
            if (layers[p.id]) { layers[p.id].setIcon(icon); return; }
            layers[p.id] = L.marker([p.lat, p.lng], { icon, zIndexOffset: 700 }).addTo(map);
            layers[p.id].on('click', () => window.naviOpen());
        });
    }
    setInterval(draw, 5000);

    // ---------- ablak ----------
    function modal() {
        let m = document.getElementById('navi-modal');
        if (!m) {
            m = document.createElement('div'); m.id = 'navi-modal';
            m.className = 'fixed inset-0 modal hidden flex items-center justify-center p-3 z-[3360]';
            m.innerHTML = '<div class="hud-panel w-full max-w-sm rounded-2xl p-4 flex flex-col max-h-[92vh] shadow-2xl clipped-panel sg-dev-navi"><div id="navi-body" class="flex flex-col min-h-0 overflow-y-auto"></div></div>';
            m.addEventListener('click', (e) => { if (e.target === m) window.naviClose(); });
            document.body.appendChild(m);
        }
        return m;
    }
    window.naviClose = () => { const m = document.getElementById('navi-modal'); if (m) m.classList.add('hidden'); };
    window.naviOpen = () => { modal().classList.remove('hidden'); render(); socket.emit('navi_get'); };
    const fmt = (v) => Number(v).toFixed(4);
    function render() {
        const body = document.getElementById('navi-body'); if (!body) return;
        const s = S || { pins: [], followers: [], following: [] };
        const nav = s.hasMap || s.hasGps;
        let h = `<div class="flex justify-between items-start mb-2 pb-2" style="border-bottom:1px solid rgba(232,176,60,.4)"><h2 class="text-sm font-bold tracking-wider" style="color:#f0d68a">NAVIGÁCIÓ</h2><button onclick="naviClose()" class="text-gray-300 text-xl leading-none">✕</button></div>`;
        h += `<h3>KOORDINÁTÁK</h3><div class="sg-tip">Írd be a koordinátát (pl. a rádióból hallott vörös zónáét): a pont megjelenik a térképeden. Ha egy vörös zónába esik, a zóna köre is látszik, bárhonnan. Kizoomolva megtalálod. Kell hozzá: Topográfiai Térkép vagy GPS Készülék kiegészítőként.</div>`;
        if (!nav) h += `<p class="text-xs text-gray-400">Ehhez Topográfiai Térkép vagy GPS Készülék kell kiegészítőként a karakteren.</p>`;
        else {
            h += `<div class="flex gap-1 mb-1"><input id="navi-c" placeholder="46.9512, 18.9423" style="flex:1.4"><input id="navi-l" placeholder="Név" maxlength="24" style="flex:1"></div>
                  <button class="sg-navi-btn" style="width:100%" onclick="naviAdd()">JELÖLÉS A TÉRKÉPEN</button>`;
            h += s.pins.length ? s.pins.map(p => `<div class="sg-navi-row"><span style="flex:1">${p.label ? `<b>${E(p.label)}</b><br>` : ''}<span class="text-gray-400">${fmt(p.lat)}, ${fmt(p.lng)}</span>${inZone(p) ? ' <b style="color:#ef7a62">· VÖRÖS ZÓNA</b>' : ''}</span>
                    <button class="sg-navi-btn" onclick="naviGo(${p.lat},${p.lng})">ODA</button><button class="sg-navi-btn red" onclick="naviDel('${E(p.id)}')">✕</button></div>`).join('')
                : `<p class="text-xs text-gray-400 mt-1">Még nincs jelölőd (legfeljebb ${s.pinMax || 6}).</p>`;
        }
        h += `<h3>NYOMKÖVETŐ-KÓDOM</h3><div class="sg-tip">Amíg a Nyomkövető kiegészítőként rajtad van, akinek megadod ezt a kódot (és GPS Készüléke van), bárhonnan lát téged a térképen. Csak ő lát téged, te nem őt. Ha leveszed a nyomkövetőt, senki nem lát. A követőidet egyenként kitilthatod.</div>`;
        if (!s.hasTracker && !s.code) h += `<p class="text-xs text-gray-400">Ehhez Nyomkövető kell kiegészítőként a karakteren.</p>`;
        else {
            h += `<div class="sg-navi-code">${E(s.code || '…')}</div>`;
            if (!s.hasTracker) h += `<p class="text-xs mt-1" style="color:#ef9a8a">Most nincs rajtad a nyomkövető: senki nem lát.</p>`;
            const fl = s.followers || [];
            h += fl.length ? `<div class="text-[11px] text-gray-400 mt-2">Kik követnek:</div>` + fl.map(f => `<div class="sg-navi-row"><span style="flex:1">${E(f.name)}${f.banned ? ' <span class="text-gray-500">(kitiltva)</span>' : ''}</span>
                    ${f.banned ? `<button class="sg-navi-btn" onclick="naviBan('${E(f.name)}',false)">VISSZAENGED</button>` : `<button class="sg-navi-btn red" onclick="naviBan('${E(f.name)}',true)">KITILT</button>`}</div>`).join('')
                : `<p class="text-xs text-gray-400 mt-1">Még senki nem írta be a kódodat.</p>`;
        }
        h += `<h3>KÖVETETT KÓDOK</h3><div class="sg-tip">Írd be valaki nyomkövető-kódját: amíg rajta van a nyomkövető, bárhonnan látod őt a térképen (kék keret). Kell hozzá: GPS Készülék kiegészítőként.</div>`;
        if (!s.hasGps) h += `<p class="text-xs text-gray-400">Ehhez GPS Készülék kell kiegészítőként a karakteren.</p>`;
        else {
            h += `<div class="flex gap-1"><input id="navi-k" placeholder="K7Q-3FM" maxlength="8" style="flex:1;text-transform:uppercase;letter-spacing:.1em"><button class="sg-navi-btn" onclick="naviFollow()">KÖVETEM</button></div>`;
            const fw = s.following || [];
            h += fw.length ? fw.map(f => `<div class="sg-navi-row"><span style="flex:1"><b>${E(f.name)}</b><br><span class="text-gray-400">${!f.ok ? 'kizárt téged' : !f.online ? 'nem játszik most' : !f.tracker ? 'nincs rajta a nyomkövető' : 'látod a térképen'}</span></span>
                    <button class="sg-navi-btn red" onclick="naviUnfollow('${E(f.name)}')">✕</button></div>`).join('')
                : `<p class="text-xs text-gray-400 mt-1">Még nem követsz senkit (legfeljebb ${s.followMax || 10}).</p>`;
        }
        body.innerHTML = h;
        if (typeof window.sgTipify === 'function') window.sgTipify(body);
    }
    window.naviAdd = () => { const c = document.getElementById('navi-c'), l = document.getElementById('navi-l'); socket.emit('navi_pin_add', { text: c ? c.value : '', label: l ? l.value : '' }); };
    window.naviDel = (id) => socket.emit('navi_pin_del', { id });
    window.naviGo = (lat, lng) => { window.naviClose(); if (typeof map !== 'undefined' && map) { if (typeof setMapFollow === 'function') setMapFollow(false); map.setView([lat, lng], Math.min(map.getZoom(), 14)); } };
    window.naviFollow = () => { const k = document.getElementById('navi-k'); socket.emit('navi_follow', { code: k ? k.value : '' }); };
    window.naviUnfollow = (name) => socket.emit('navi_unfollow', { name });
    window.naviBan = (name, on) => { if (on && !confirm(`Kitiltod ${name}-t? Többé nem lát a nyomkövetőd alapján.`)) return; socket.emit('navi_ban', { name, on }); };

    socket.on('navi_state', (d) => { S = d; draw(); fab(); const m = document.getElementById('navi-modal'); if (m && !m.classList.contains('hidden')) render(); });
    socket.on('navi_result', (r) => { if (r && r.message) toast(r.message); });
    socket.on('navi_goto', (d) => { if (d) window.naviGo(d.lat, d.lng); });
    socket.on('redzones', () => setTimeout(draw, 100));
})();
