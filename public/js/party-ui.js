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
        <br>• Ha egy társad harcba kerül, szól a játék. <b>Közös harc:</b> ha 50 m-en belül vagy, a SEGÍTEK gombbal beszállhatsz. Körönként egyszer támadhatsz a saját fegyvereddel; XP a támadásaid arányában jár, a zsákmány a társadé. Az ellenség téged is megüthet, és bele is halhatsz.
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
                ${x.fight && x.name !== me && x.online && x.dist != null && x.dist <= 50 ? (coop && coop.fighter === x.name ? `<button class="sg-party-kick sg-party-help-btn" onclick="partyClose();coopShow()">HARC</button>` : `<button class="sg-party-kick sg-party-help-btn" onclick="coopJoin('${J(x.name)}')">SEGÍTEK</button>`) : ''}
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

    // ---------- KÖZÖS HARC (v0.1.179): a segítő ablaka ----------
    let coop = null, coopAsk = null;
    function coopModal() {
        let m = document.getElementById('coop-modal');
        if (!m) {
            m = document.createElement('div'); m.id = 'coop-modal';
            m.className = 'fixed inset-0 modal hidden flex items-center justify-center p-4 z-[3345]';
            m.innerHTML = '<div class="hud-panel w-full max-w-sm rounded-2xl p-4 flex flex-col max-h-[88vh] shadow-2xl clipped-panel border-red-600/70"><div id="coop-body" class="flex flex-col min-h-0 overflow-y-auto"></div></div>';
            document.body.appendChild(m);
        }
        return m;
    }
    window.coopJoin = function (name) { coopAsk = null; socket.emit('coop_join', { name }); };
    window.coopClose = function () { const m = document.getElementById('coop-modal'); if (m) m.classList.add('hidden'); coopAsk = null; };
    function healItems() {
        const inv = (player && player.inventory) || [], seen = new Set(), out = [];
        inv.forEach(s => { const it = window.itemDatabase && itemDatabase[s.key]; if (it && it.effects && it.effects.hp > 0 && !seen.has(s.key)) { seen.add(s.key); out.push({ key: s.key, it, n: inv.filter(x => x.key === s.key).reduce((a, x) => a + (x.count || 1), 0) }); } });
        return out.sort((a, b) => b.it.effects.hp - a.it.effects.hp).slice(0, 6);
    }
    function coopRender() {
        const m = coopModal(), b = document.getElementById('coop-body');
        if (coopAsk) {
            m.classList.remove('hidden');
            b.innerHTML = `${head('A TÁRSAD HARCOL')}<div class="sg-pv-note"><b>${E(coopAsk.name)}</b> harcba került: ${E(coopAsk.what || '')}. Ott vagy mellette, beszállhatsz.</div>
                <div class="sg-tip">Körönként egyszer támadhatsz a saját fegyvereddel. XP a támadásaid arányában jár, a zsákmány a társadé. Az ellenség téged is megüthet, és bele is halhatsz.</div>
                <div class="grid grid-cols-2 gap-2 mt-3"><button class="bg-red-700 text-white py-2.5 rounded-lg text-xs font-bold" onclick="coopJoin('${J(coopAsk.name)}')">SEGÍTEK</button><button class="bg-gray-800 text-white py-2.5 rounded-lg text-xs font-bold" onclick="coopClose()">Most nem</button></div>`;
            if (typeof window.sgTipify === 'function') window.sgTipify(b);
            return;
        }
        if (!coop) { m.classList.add('hidden'); return; }
        m.classList.remove('hidden');
        const c = coop, en = c.enemy || {}, pct = Math.max(0, Math.min(100, Math.round(en.hp / Math.max(1, en.maxHp) * 100)));
        const myPct = c.hp != null ? Math.max(0, Math.min(100, Math.round(c.hp / Math.max(1, c.maxHp || 100) * 100))) : null;
        const heals = healItems();
        b.innerHTML = `<div class="flex justify-between items-start mb-2 border-b border-red-500/40 pb-2"><h2 class="text-sm font-bold text-red-300 tracking-wider">KÖZÖS HARC</h2><button onclick="coopClose()" class="text-red-400 text-lg font-bold" title="Elrejt (bent maradsz)">▾</button></div>
            <div class="text-xs text-gray-300 mb-1">Besegítesz: <b>${E(c.fighter)}</b>${c.helpers.length > 1 ? ' · veled: ' + c.helpers.filter(x => x !== (player && player.username)).map(E).join(', ') : ''}</div>
            <div class="text-sm font-bold text-red-200">${E(en.name)}${en.lvl ? ` <small class="text-gray-400">${en.lvl}. szint</small>` : ''}</div>
            <span class="sg-party-hp" style="height:9px"><i style="width:${pct}%;background:#d9483b"></i></span><div class="text-[11px] text-gray-400 mb-2">${en.hp} / ${en.maxHp} élet · ${c.round}. kör</div>
            ${myPct != null ? `<div class="text-[11px] text-gray-300">Az életed: ${c.hp} / ${c.maxHp}</div><span class="sg-party-hp"><i style="width:${myPct}%"></i></span>` : ''}
            <div class="text-[11px] mt-2" style="min-height:60px;color:#d6cdb4">${(c.log || []).map(t => `<div>${E(t)}</div>`).join('')}</div>
            <button class="bg-red-700 text-white py-2.5 rounded-lg text-xs font-bold mt-2 ${c.acted ? 'opacity-50' : ''}" onclick="socket.emit('coop_attack',{slot:'weapon'})">${c.acted ? 'MÁR TÁMADTÁL – VÁRD A TÁRSAD LÉPÉSÉT' : 'TÁMADÁS'}</button>
            ${heals.length ? `<div class="text-[11px] text-gray-400 mt-2">Gyógyítás:</div><div class="flex flex-wrap gap-1">${heals.map(h => `<button class="bg-gray-800 text-white px-2 py-1.5 rounded text-[11px]" onclick="socket.emit('use_item',{itemKey:'${J(h.key)}'})">${E(h.it.name)} ×${h.n}</button>`).join('')}</div>` : ''}
            <div class="text-[11px] text-gray-400 mt-2">Eddig ${c.acts} támadás. XP csak a támadásaid arányában jár.</div>
            <button class="bg-gray-800 text-white py-2 rounded-lg text-xs font-bold mt-2" onclick="socket.emit('coop_leave')">KISZÁLLOK</button>`;
    }
    // ---------- v0.1.186: a közös harc a rendes, teljes képernyős harcablakban ----------
    let CB = null, cbKey = null, cbPrev = null, cbLog = [], cbPick = null;
    window.coopPick = function (w) { cbPick = w; coopBattle(); };
    window.coopBattleClose = function () { if (CB) CB.close(); cbKey = null; cbPrev = null; cbPick = null; };
    function coopBattle(endInfo) {
        if (!window.SGTeam || !window.SGBattle) return false;
        if (!CB) CB = SGTeam.make('coop-bt');
        const B = CB, E2 = SGTeam.E, n = player && player.username;
        if (endInfo) { // vége
            if (!cbKey) return false;
            const t = String(endInfo.text || ''), won = /^Győzelem|legyőzte/.test(t), died = !!endInfo.died || /végzett veled/.test(t);
            B.play([], died ? 'lost' : won ? 'won' : 'fled', { winTitle: won && /^Győzelem/.test(t) ? 'GYŐZELEM!' : 'VÉGE', winSub: t, loseTitle: 'ELESTÉL', loseSub: t, fledTitle: 'A HARC VÉGET ÉRT', fledSub: t, keep: true });
            B.setControls(`<div class="bt-note">${E2(t)}</div><button type="button" class="bt-big" onclick="coopBattleClose()">BEZÁR</button>`);
            B.setTurn('me', '');
            cbKey = null; cbPrev = null; cbPick = null;
            return true;
        }
        const c = coop; if (!c) return true;
        const en = c.enemy || {}, hpFoe = { hp: Math.max(0, en.hp), max: en.maxHp || 1 }, hpMe = { hp: c.hp != null ? c.hp : (player.hp || 0), max: c.maxHp || player.maxHp || 100 };
        const key = c.fighter + ':' + en.name;
        if (cbKey !== key) {
            cbKey = key; cbPrev = null; cbLog = (c.log || []).slice(); cbPick = null;
            const m = document.getElementById('coop-modal'); if (m) m.classList.add('hidden');
            const known = /^[a-z_]{1,32}$/.test(en.key || '');
            B.open({ foe: { name: en.name, lvl: en.lvl, key: en.key, img: known ? `/images/enemies/${en.key}.webp` : null }, me: { name: n, avatar: player && player.avatar },
                mode: 'pve', kicker: `KÖZÖS HARC · ${String(c.fighter).toUpperCase()}`, intro: 'BESZÁLLTÁL!', introCls: 'cool', introSfx: 'dodge', hpMe, hpFoe });
            (c.log || []).slice(-2).forEach(t => B.feed(t, ''));
        }
        // új naplósorok
        const cur = c.log || [], last = cbLog[cbLog.length - 1], at = last != null ? cur.lastIndexOf(last) : -1;
        const fresh = at >= 0 ? cur.slice(at + 1) : cur.filter(t => !cbLog.includes(t));
        cbLog = cur.slice();
        fresh.forEach(t => B.feed(t, t.indexOf(n) === 0 ? 'g' : /megütötte|−/.test(t) && t.indexOf(en.name) === 0 ? 'r' : ''));
        const mineLine = fresh.filter(t => t.indexOf(n) === 0).pop();
        const st = { foeHp: hpFoe.hp, meHp: hpMe.hp, myActedNow: !!(cbPrev && !cbPrev.acted && c.acted), crit: !!(mineLine && /KRITIKUS/.test(mineLine)),
            missed: !!(mineLine && /nem fogott/.test(mineLine)), weapon: mineLine && (mineLine.match(/\(([^)]+)\)/) || [])[1], dodged: fresh.some(t => t.indexOf(en.name) === 0 && t.indexOf(n) > 0 && /kitért/.test(t)) };
        const ev = SGTeam.diffEvents(cbPrev, st);
        cbPrev = { foeHp: hpFoe.hp, meHp: hpMe.hp, acted: !!c.acted };
        if (ev.length) B.play(ev, null);
        B.setHp(hpMe, hpFoe);
        const others = (c.helpers || []).filter(x => x !== n);
        let html = `<div class="bt-note">Besegítesz: <b>${E2(c.fighter)}</b>${others.length ? ' · veled: ' + others.map(E2).join(', ') : ''}. Eddig ${c.acts} támadás – XP a támadásaid arányában jár.</div>`;
        if (cbPick === 'heal') {
            html += `<div class="bt-lbl">MIVEL GYÓGYÍTASZ?</div>${SGTeam.pickList(SGTeam.healItems(), k => `socket.emit('use_item',{itemKey:'${k}'});coopPick(null)`)}
                <div class="bt-row"><button type="button" class="bt-b" onclick="coopPick(null)">VISSZA</button></div>`;
        } else {
            const meds = SGTeam.healItems().reduce((a, x) => a + x.n, 0);
            html += `<div class="bt-lbl">${c.acted ? 'MÁR TÁMADTÁL – VÁRD A TÁRSAD LÉPÉSÉT' : 'KOPPINTS A FEGYVERRE A TÁMADÁSHOZ'}</div>
                <div class="bt-w">${SGTeam.cards(slot => `socket.emit('coop_attack',{slot:'${slot}'})`, !!c.acted)}</div>
                <div class="bt-row"><button type="button" class="bt-b g${!meds ? ' off' : ''}" onclick="coopPick('heal')">GYÓGYÍT <em>${meds}</em></button>
                <button type="button" class="bt-b" onclick="socket.emit('coop_leave')">KISZÁLLOK</button></div>`;
        }
        B.setControls(html);
        B.setTurn(c.acted ? 'foe' : 'me', `${c.round}. KÖR · ${c.acted ? 'A TÁRSAD JÖN' : 'TE JÖSSZ'}`);
        return true;
    }
    socket.on('coop_state', (d) => { coop = d; coopAsk = null; if (!coopBattle()) coopRender(); if (typeof partyClose === 'function') { const pm = document.getElementById('party-modal'); if (pm && !pm.classList.contains('hidden')) partyClose(); } });
    socket.on('coop_end', (d) => { coop = null; if (!coopBattle(d || {})) { coopRender(); if (d && d.text) toast(d.text); } else coopRender(); });
    socket.on('coop_msg', (d) => { if (d && d.text) toast(d.text); });
    socket.on('coop_note', (d) => {
        if (!d || !d.text) return;
        if (player && player.combat && typeof combatLogAppend === 'function') combatLogAppend(d.text, 'text-sky-300'); // a harcolónak: a harcnaplóba
        else toast(d.text);
    });
    window.coopShow = function () { if (coop) { if (!coopBattle()) coopRender(); } else socket.emit('coop_view'); };
    socket.on('party_alert', (d) => {
        if (!d) return;
        toast(d.text);
        if (navigator.vibrate) try { navigator.vibrate([200, 80, 200, 80, 200]); } catch (e) { /* */ }
        // v0.1.179: ha a közelében vagy, beszállhatsz
        setTimeout(() => { const st = window.partyState, x = st && st.members.find(y => y.name === d.name);
            if (x && x.dist != null && x.dist <= 50 && !(player && player.combat) && !coop) { coopAsk = { name: d.name, what: String(d.text || '').replace(/^.*harcba került:\s*/, '').replace(/!$/, '') }; coopRender(); } }, 600);
        if (typeof playSound === 'function') try { playSound('hit'); } catch (e) { /* */ }
    });
    socket.on('connect', () => { setTimeout(() => socket.emit('party_get'), 1500); });
})();
