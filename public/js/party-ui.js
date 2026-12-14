// PARTY (v0.1.177): ideiglenes 2–4 fős csoport. Meghívás a játékos körmenüjéből (150 m-en belül),
// a térképen a társak élet-csíkkal látszanak; nyomkövetővel (mindkettőnél) bárhonnan.
// Közös jelölő: hosszan nyomd a térképet, vagy a party ablakban „ahol állok”.
(function () {
    if (typeof socket === 'undefined' || !socket) return;
    const E = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const J = (s) => String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/</g, '\\x3c');
    const toast = (t) => { if (!t) return; if (typeof showToast === 'function') showToast(t); else if (typeof logMessage === 'function') logMessage(t); };
    window.partyState = null;
    let open = false, pinLayer = {}, invFrom = null;
    const KIND_COL = { meet: '#6ee7b7', danger: '#ef6b5a', loot: '#f0d68a', look: '#8fc4ff' };

    function modal() {
        let m = document.getElementById('party-modal');
        if (!m) {
            m = document.createElement('div'); m.id = 'party-modal';
            m.className = 'fixed inset-0 modal hidden flex items-center justify-center p-4 z-[3340]';
            m.innerHTML = '<div class="hud-panel w-full max-w-sm rounded-2xl p-5 flex flex-col max-h-[88vh] shadow-2xl clipped-panel border-amber-500/70"><div id="party-body" class="flex flex-col min-h-0 overflow-y-auto"></div></div>';
            m.addEventListener('click', (e) => { if (e.target === m) partyClose(); });
            document.body.appendChild(m);
        }
        return m;
    }
    function head(title) {
        return `<div class="flex justify-between items-start mb-2 border-b border-amber-500/30 pb-2">
            <h2 class="text-sm font-bold text-amber-300 tracking-wider">${E(title)}</h2>
            <button onclick="partyClose()" class="text-emerald-500 hover:text-emerald-300 text-lg font-bold">✕</button></div>`;
    }
    window.partyClose = function () { open = false; invFrom = null; const m = document.getElementById('party-modal'); if (m) m.classList.add('hidden'); };
    window.partyHelp = function () {
        const h = document.getElementById('party-help'); if (h) h.classList.toggle('hidden');
    };
    const helpHtml = () => `<div class="sg-tip sg-party-help">A party ideiglenes csoport közös sétához (2–4 fő). Partyba a térképen egy közeli túlélőre koppintva hívhatsz (150 m-en belül).
        <br>• A társaidat a térképen élet-csíkkal látod. Messzebbről csak akkor, ha <b>mindkettőtöknél van Nyomkövető</b> (kiegészítőként), akkor viszont bárhonnan.
        <br>• Ha egy társad harcba kerül, szól a játék.
        <br>• <b>Közös kutatás:</b> ha ott álltok egymás mellett az épületnél, és az egyikőtök átkutatja, több holmi kerül elő, és kevésbé fáradtok el. Csak külön telefonról játszva működik.
        <br>• <b>Közös jelölő:</b> hosszan nyomd a térképet. 150 m-en belül minden társad megkapja, messzebbre csak az, akinél és nálad is van adó-vevő.
        <br>A party feloszlik, ha kiléptek, vagy fél óránál tovább offline vagytok.</div>`;

    function render() {
        if (!open) return;
        const m = modal(), b = document.getElementById('party-body'); m.classList.remove('hidden');
        if (invFrom) {
            b.innerHTML = `${head('PARTYMEGHÍVÓ')}${helpHtml()}<div class="sg-pv-note"><b>${E(invFrom)}</b> partyba hív. Együtt kutathattok, látjátok egymást a térképen, és közös jelölőket tehettek le.</div>
                <div class="grid grid-cols-2 gap-2 mt-3"><button class="bg-emerald-700 text-white py-2.5 rounded-lg text-xs font-bold" onclick="partyAnswer(true)">Belépek</button><button class="bg-gray-800 text-white py-2.5 rounded-lg text-xs font-bold" onclick="partyAnswer(false)">Nem</button></div>`;
            return;
        }
        const st = window.partyState;
        if (!st) { b.innerHTML = `${head('PARTY')}${helpHtml()}<div class="sg-pv-note">Nem vagy partyban. Koppints egy közeli túlélőre a térképen, és válaszd a <b>Party</b> gombot.</div>`; return; }
        const me = player && player.username, lead = st.leader === me;
        const rows = st.members.map(x => {
            const pct = x.hp != null ? Math.max(0, Math.min(100, Math.round(x.hp / Math.max(1, x.maxHp || 100) * 100))) : null;
            const where = x.name === me ? 'te' : !x.online ? 'offline' : x.dist != null ? (x.dist >= 1000 ? (x.dist / 1000).toFixed(1).replace('.', ',') + ' km' : x.dist + ' m') : 'messze (nyomkövető kell)';
            return `<div class="sg-party-row${x.fight ? ' fight' : ''}${!x.online ? ' off' : ''}">
                <img src="/images/avatars/${E(x.avatar || 'avatar1.png')}" onerror="this.src='/images/avatars/avatar1.png'">
                <div class="sg-party-mid"><b>${E(x.name)}</b>${st.leader === x.name ? ' <small class="lead">VEZETŐ</small>' : ''}${x.fight ? ' <small class="fgt">HARCBAN</small>' : ''}
                    <small>${x.level ? x.level + '. szint · ' : ''}${E(where)}${x.tracker ? ' · nyomkövető' : ''}${x.walkie ? ' · adó-vevő' : ''}</small>
                    ${pct != null ? `<span class="sg-party-hp"><i style="width:${pct}%"></i></span>` : ''}</div>
                ${lead && x.name !== me ? `<button class="sg-party-kick" onclick="socket.emit('party_kick',{name:'${J(x.name)}'})">Elküld</button>` : ''}
            </div>`;
        }).join('');
        const pins = (st.pins || []).map(p => `<div class="sg-party-pin"><i style="background:${KIND_COL[p.kind] || '#ccc'}"></i><span>${E((st.kinds || {})[p.kind] || p.kind)} · ${E(p.by === me ? 'te' : p.by)}</span>
            <button onclick="partyShowPin('${J(p.id)}')">Mutasd</button>${p.by === me || lead ? `<button onclick="socket.emit('party_unpin',{id:'${J(p.id)}'})">Levesz</button>` : ''}</div>`).join('');
        b.innerHTML = `${head(`PARTY (${st.members.length}/${st.max || 4})`)}${helpHtml()}
            <div class="sg-party-list">${rows}</div>
            <div class="sg-party-sub">KÖZÖS JELÖLŐK</div>
            ${pins || '<div class="sg-party-none">Még nincs jelölő. Hosszan nyomd a térképet, vagy tégy le egyet ott, ahol állsz:</div>'}
            <div class="sg-party-kinds">${Object.keys(st.kinds || {}).map(k => `<button onclick="partyPinHere('${J(k)}')"><i style="background:${KIND_COL[k]}"></i>${E(st.kinds[k])}</button>`).join('')}</div>
            <button class="sg-party-leave" onclick="socket.emit('party_leave')">Kilépek a partyból</button>`;
    }
    window.openParty = function () { open = true; render(); };
    window.partyAnswer = function (ok) { socket.emit('party_answer', { accept: !!ok }); invFrom = null; if (ok) render(); else partyClose(); };
    window.partyInvite = function (name) { socket.emit('party_invite', { name }); };
    window.partyPinHere = function (kind) {
        const ll = (typeof playerMarker !== 'undefined' && playerMarker && playerMarker.getLatLng) ? playerMarker.getLatLng() : null;
        if (!ll) { toast('Még nincs helyzeted a térképen.'); return; }
        socket.emit('party_pin', { kind, lat: ll.lat, lng: ll.lng });
    };
    window.partyShowPin = function (id) {
        const p = window.partyState && (window.partyState.pins || []).find(x => x.id === id);
        if (p && typeof map !== 'undefined' && map) { partyClose(); map.setView([p.lat, p.lng], Math.max(map.getZoom(), 17)); }
    };

    // HUD-gomb (csak partyban látszik)
    function chip() {
        let c = document.getElementById('btn-party');
        if (!c) {
            c = document.createElement('button'); c.id = 'btn-party'; c.className = 'sg-party-chip hidden';
            c.onclick = () => window.openParty();
            (document.getElementById('map-ui') || document.body).appendChild(c);
        }
        const st = window.partyState;
        c.classList.toggle('hidden', !st);
        if (st) {
            const fight = st.members.some(x => x.fight && x.name !== (player && player.username));
            c.classList.toggle('fight', fight);
            c.textContent = `PARTY ${st.members.length}/${st.max || 4}${fight ? ' · HARC!' : ''}`;
        }
    }

    // közös jelölők a térképen
    function drawPins() {
        if (typeof map === 'undefined' || !map || typeof L === 'undefined') return;
        const st = window.partyState, want = new Set(((st && st.pins) || []).map(p => p.id));
        Object.keys(pinLayer).forEach(id => { if (!want.has(id)) { map.removeLayer(pinLayer[id]); delete pinLayer[id]; } });
        ((st && st.pins) || []).forEach(p => {
            if (pinLayer[p.id]) return;
            const name = (st.kinds || {})[p.kind] || p.kind;
            const icon = L.divIcon({ className: 'sg-ppin-wrap', iconSize: [30, 40], iconAnchor: [15, 38],
                html: `<div class="sg-ppin" style="--c:${KIND_COL[p.kind] || '#ccc'}"><b>${E(name.toUpperCase())}</b><i></i><small>${E(p.by)}</small></div>` });
            const mk = L.marker([p.lat, p.lng], { icon, zIndexOffset: 500 }).addTo(map);
            mk.on('click', () => window.openParty());
            pinLayer[p.id] = mk;
        });
    }
    // hosszú nyomás a térképen: jelölő letétele
    function bindMap() {
        if (typeof map === 'undefined' || !map || map.__sgPartyPin) return !!(map && map.__sgPartyPin);
        map.__sgPartyPin = true;
        map.on('contextmenu', (e) => {
            const st = window.partyState; if (!st || !e || !e.latlng) return;
            const pt = e.containerPoint || { x: window.innerWidth / 2, y: window.innerHeight / 2 };
            const r = map.getContainer().getBoundingClientRect();
            const items = Object.keys(st.kinds || {}).map(k => ({ ic: '◉', t: st.kinds[k], js: `socket.emit('party_pin',{kind:'${J(k)}',lat:${e.latlng.lat},lng:${e.latlng.lng}})` }));
            if (typeof radialMenu === 'function') radialMenu({ img: '/images/icons/compass.webp', title: 'Közös jelölő', sub: 'a partynak' }, items, r.left + pt.x, r.top + pt.y);
        });
        return true;
    }
    const mapTimer = setInterval(() => { if (bindMap()) clearInterval(mapTimer); }, 1500);

    socket.on('party_state', (st) => {
        window.partyState = st || null;
        chip(); drawPins(); render();
    });
    socket.on('party_invite', (d) => {
        if (!d || !d.from) return;
        if (navigator.vibrate) try { navigator.vibrate([120, 60, 120]); } catch (e) { /* */ }
        invFrom = d.from; open = true; render();
    });
    socket.on('party_msg', (t) => toast(t));
    socket.on('party_alert', (d) => {
        if (!d) return;
        toast(d.text);
        if (navigator.vibrate) try { navigator.vibrate([200, 80, 200, 80, 200]); } catch (e) { /* */ }
        if (typeof playSound === 'function') try { playSound('hit'); } catch (e) { /* */ }
    });
    socket.on('connect', () => { setTimeout(() => socket.emit('party_get'), 1500); });
})();
