// VÖRÖS ZÓNÁK (v0.1.178): a körök és a főellenség a térképen, a főellenség-harc ablaka.
(function () {
    if (typeof socket === 'undefined' || !socket) return;
    const E = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const toast = (t) => { if (!t) return; if (typeof showToast === 'function') showToast(t); else if (typeof logMessage === 'function') logMessage(t); };
    let zones = [], layers = {}, fight = null, timerInt = null, healPick = null;
    window.redZones = () => zones;

    // ---------- térkép ----------
    function draw() {
        if (typeof map === 'undefined' || !map || typeof L === 'undefined') return;
        const want = new Set(zones.map(z => z.id));
        Object.keys(layers).forEach(id => { if (!want.has(id)) { layers[id].forEach(l => map.removeLayer(l)); delete layers[id]; } });
        zones.forEach(z => {
            const pct = z.max ? Math.max(0, Math.min(100, Math.round(z.hp / z.max * 100))) : 100;
            const html = `<div class="sg-boss-mk${z.fight ? ' fight' : ''}${z.defeated ? ' dead' : ''}"><img src="/images/enemies/${E(z.boss)}.webp" alt="" onerror="this.style.visibility='hidden'">
                <span class="sg-boss-hp"><i style="width:${pct}%"></i></span><b>${E(z.defeated ? 'LEGYŐZVE' : z.fight ? 'HARC!' : (z.name || '').toUpperCase())}</b></div>`;
            const icon = L.divIcon({ className: 'sg-boss-wrap', html, iconSize: [58, 74], iconAnchor: [29, 36] });
            // v0.1.184: a legyőzött főellenség jelölője a zsákmányzsák ALÁ kerül (ugyanott vannak), hogy a zsák látszódjon és kattintható legyen
            const zi = z.defeated ? -300 : 800;
            if (layers[z.id]) { layers[z.id][1].setIcon(icon); layers[z.id][1].setZIndexOffset(zi); return; }
            const circle = L.circle([z.lat, z.lng], { radius: z.r, color: '#e0402e', weight: 2.5, opacity: 0.85, dashArray: '10 8', fill: true, fillColor: '#c0261a', fillOpacity: 0.13, interactive: false, className: 'sg-rz-ring' }).addTo(map);
            const mk = L.marker([z.lat, z.lng], { icon, zIndexOffset: zi }).addTo(map);
            mk.on('click', () => openInfo(z.id));
            layers[z.id] = [circle, mk];
        });
    }
    function left(ms) { const m = Math.max(0, Math.round(ms / 60000)); return m >= 60 ? `${Math.floor(m / 60)} óra ${m % 60} perc` : `${m} perc`; }
    function distTo(z) {
        const ll = (typeof playerMarker !== 'undefined' && playerMarker && playerMarker.getLatLng) ? playerMarker.getLatLng() : null;
        return ll && window.SurvivalBuildings ? Math.round(SurvivalBuildings.haversine(ll.lat, ll.lng, z.lat, z.lng)) : null;
    }
    function modal() {
        let m = document.getElementById('boss-modal');
        if (!m) {
            m = document.createElement('div'); m.id = 'boss-modal';
            m.className = 'fixed inset-0 modal hidden flex items-center justify-center p-3 z-[3360]';
            m.innerHTML = '<div class="hud-panel w-full max-w-sm rounded-2xl p-4 flex flex-col max-h-[92vh] shadow-2xl clipped-panel border-red-600/70 sg-boss-card"><div id="boss-body" class="flex flex-col min-h-0 overflow-y-auto"></div></div>';
            m.addEventListener('click', (e) => { if (e.target === m && !(fight && !fight.ended && !fight.left)) bossClose(); });
            document.body.appendChild(m);
        }
        return m;
    }
    window.bossClose = function () { const m = document.getElementById('boss-modal'); if (m) m.classList.add('hidden'); healPick = null; if (fight && (fight.ended || fight.left)) fight = null; };
    function openInfo(id) {
        const z = zones.find(x => x.id === id); if (!z) return;
        if (fight && fight.id === id && !fight.ended && !fight.left) { renderFight(); return; }
        const d = distTo(z);
        const m = modal(); m.classList.remove('hidden');
        const canStart = !z.defeated && (!z.fight || z.fight.open);
        document.getElementById('boss-body').innerHTML = `
            <div class="flex justify-between items-start mb-2 border-b border-red-500/40 pb-2"><h2 class="text-sm font-bold text-red-300 tracking-wider">VÖRÖS ZÓNA</h2><button onclick="bossClose()" class="text-red-400 text-lg font-bold">✕</button></div>
            <div class="sg-boss-head"><img src="/images/enemies/${E(z.boss)}.webp" alt=""><div><b>${E(z.name)}</b><small>${E(z.place ? z.place + ' közelében · ' : '')}még ${left(z.until - Date.now())}${d !== null ? ` · ${d >= 1000 ? (d / 1000).toFixed(1).replace('.', ',') + ' km' : d + ' m'}` : ''}</small>
                ${z.max ? `<span class="sg-boss-bar"><i style="width:${Math.round(z.hp / z.max * 100)}%"></i><em>${z.hp} / ${z.max}</em></span>` : ''}</div></div>
            <div class="sg-tip sg-pv-note">A körön belül gyakoribb a támadás az épületekben és az utcán, erősebbek a szörnyek, de jobb a zsákmány. A közepén álló főellenség ellen közös körökben harcoltok: mindenki lép egyet (20 mp), utána ő támad, minden harmadik körben a képességével. Aki elesik, 2 körön belül egy társ kötszerrel vagy elsősegéllyel felsegítheti, különben meghal. Egyedül szinte esélytelen. Jutalom: XP mindenkinek, aki legalább kétszer lépett, a zsákmány pedig egy közös zsákba kerül.</div>
            ${z.defeated ? '<div class="sg-pv-note">Ezt a főellenséget már legyőzték. A zóna hamarosan elhalványul.</div>'
                : z.fight ? `<div class="sg-pv-note">Harc folyik: ${z.fight.n} túlélő, ${z.fight.round}. kör.${z.fight.open ? ' Még beállhatsz (100 m-en belül)!' : ''}</div>` : ''}
            ${canStart ? `<button class="sg-boss-go" onclick="socket.emit('boss_attack',{id:'${E(z.id)}'})">${z.fight ? 'BEÁLLOK A HARCBA' : 'MEGTÁMADOM'}</button><div class="text-[10px] text-center text-gray-400 mt-1">${z.fight ? '100' : '60'} m-en belül</div>` : ''}`;
    }

    // ---------- harc ----------
    const me = () => (typeof player !== 'undefined' && player ? player.username : '');
    function healItems() {
        const inv = (player && player.inventory) || [], seen = new Set(), out = [];
        inv.forEach(s => { const it = window.itemDatabase && itemDatabase[s.key]; if (it && it.effects && it.effects.hp > 0 && !seen.has(s.key)) { seen.add(s.key); out.push({ key: s.key, it, n: inv.filter(x => x.key === s.key).reduce((a, x) => a + x.count, 0) }); } });
        return out.sort((a, b) => b.it.effects.hp - a.it.effects.hp);
    }
    function throwItems() {
        const inv = (player && player.inventory) || [], seen = new Set(), out = [];
        inv.forEach(s => { const it = window.itemDatabase && itemDatabase[s.key]; if (it && it.type === 'throwable' && it.throwFx && !it.throwFx.smoke && !seen.has(s.key)) { seen.add(s.key); out.push({ key: s.key, it }); } });
        return out;
    }
    window.bossAct = function (d) { socket.emit('boss_act', d); healPick = null; };
    window.bossHealPick = function (key) { healPick = key; renderFight(); };
    function renderFight() {
        if (!fight) return;
        const m = modal(); m.classList.remove('hidden');
        const f = fight, mine = f.me || {}, n = me();
        const eq = (player && player.equipment) || {};
        const wname = (slot) => { const k = eq[slot]; const it = k && window.itemDatabase && itemDatabase[k]; return it ? it.name : null; };
        const secs = Math.max(0, Math.round((f.deadline - Date.now()) / 1000));
        const over = f.ended || f.left;
        const pct = Math.max(0, Math.min(100, Math.round(f.hp / Math.max(1, f.max) * 100)));
        const players = f.players.map(x => `<div class="sg-bf-p${x.down ? ' down' : ''}${x.out ? ' out' : ''}${x.name === n ? ' me' : ''}"><b>${E(x.name)}</b>
            <span class="sg-bf-hp"><i style="width:${Math.max(0, Math.min(100, Math.round(x.hp / Math.max(1, x.max) * 100)))}%"></i></span>
            <small>${x.out ? 'kiesett' : x.down ? 'LETERÍTVE' : x.stunned ? 'kábult' : x.acted ? 'lépett' : 'vár'}${x.poison ? ' · mérgezett' : ''}</small>
            ${!over && x.down && !x.out && x.name !== n && !mine.down ? `<button onclick="bossHealPick('__revive:${E(x.name)}')">Felsegít</button>` : ''}</div>`).join('');
        let actions = '';
        if (!over && mine && !mine.down) {
            if (healPick) {
                const revive = healPick.startsWith('__revive:') ? healPick.slice(9) : null;
                const list = healItems();
                actions = `<div class="sg-bf-sub">${revive ? `Mivel segíted fel: ${E(revive)}?` : 'Kit gyógyítasz, és mivel?'}</div>
                    ${revive ? '' : `<div class="sg-bf-targets">${f.players.filter(x => !x.out && !x.down).map(x => `<button class="${healPick === 'self' && x.name === n ? 'on' : ''}" onclick="window.__bossHealTarget='${E(x.name)}';document.querySelectorAll('.sg-bf-targets button').forEach(b=>b.classList.remove('on'));this.classList.add('on')">${E(x.name === n ? 'Magam' : x.name)}</button>`).join('')}</div>`}
                    <div class="sg-bf-items">${list.map(h => `<button onclick="bossAct({type:'heal',item:'${E(h.key)}',target:${revive ? `'${E(revive)}'` : `(window.__bossHealTarget||'${E(n)}')`}})">${typeof itemIconHtml === 'function' ? itemIconHtml(h.it, 'w-7 h-7') : ''}<span>${E(h.it.name)} ×${h.n}<small>+${h.it.effects.hp} élet</small></span></button>`).join('') || '<div class="text-xs text-gray-400">Nincs nálad gyógyító.</div>'}</div>
                    <button class="sg-bf-back" onclick="bossHealPick(null)">Vissza</button>`;
            } else {
                const can = !mine.acted && !mine.stunned;
                const btn = (label, js, on) => `<button class="sg-bf-btn" ${on ? '' : 'disabled'} onclick="${js}">${label}</button>`;
                const tgt = f.add ? `<div class="sg-bf-targets"><button id="bf-t-boss" class="${window.__bossTarget !== 'add' ? 'on' : ''}" onclick="window.__bossTarget='boss';renderBoss()">${E(f.name)}</button><button class="${window.__bossTarget === 'add' ? 'on' : ''}" onclick="window.__bossTarget='add';renderBoss()">${E(f.add.name)}</button></div>` : '';
                const t = f.add && window.__bossTarget === 'add' ? 'add' : 'boss';
                actions = `${tgt}<div class="sg-bf-acts">
                    ${wname('weapon') ? btn(`Lövés<small>${E(wname('weapon'))}</small>`, `bossAct({type:'attack',slot:'weapon',target:'${t}'})`, can) : ''}
                    ${wname('secondary') ? btn(`Másodlagos<small>${E(wname('secondary'))}</small>`, `bossAct({type:'attack',slot:'secondary',target:'${t}'})`, can) : ''}
                    ${btn(`Közelharc<small>${E(wname('melee') || 'puszta kéz')}</small>`, `bossAct({type:'attack',slot:'melee',target:'${t}'})`, can)}
                    ${throwItems().map(x => btn(`Dobás<small>${E(x.it.name)}</small>`, `bossAct({type:'throw',item:'${E(x.key)}',target:'${t}'})`, can)).join('')}
                    ${btn(`Gyógyítás<small>${mine.healed ? 'ebben a körben volt' : 'magad vagy egy társ'}</small>`, `bossHealPick('self')`, !mine.healed)}
                    ${btn('Menekülés<small>kiszállsz, jutalom nélkül</small>', `bossAct({type:'flee'})`, true)}
                </div>${mine.acted ? '<div class="sg-bf-wait">Léptél. Várjátok meg a főellenséget…</div>' : mine.stunned ? '<div class="sg-bf-wait">Kábult vagy, ezt a kört kihagyod.</div>' : ''}`;
            }
        } else if (!over && mine && mine.down) actions = '<div class="sg-bf-wait down">Le vagy terítve! Egy társad kötszerrel vagy elsősegéllyel felsegíthet.</div>';
        const endTxt = f.died ? 'Meghaltál a harcban.' : f.ended === 'won' ? 'GYŐZELEM! A zsákmány egy zsákban van a főellenség helyén.' : f.ended === 'lost' ? 'A főellenség győzött.' : f.ended === 'fled' || f.left ? 'Kiszálltál a harcból.' : '';
        document.getElementById('boss-body').innerHTML = `
            <div class="flex justify-between items-start mb-2 border-b border-red-500/40 pb-2"><h2 class="text-sm font-bold text-red-300 tracking-wider">FŐELLENSÉG · ${f.round}. KÖR</h2>${over ? '<button onclick="bossClose()" class="text-red-400 text-lg font-bold">✕</button>' : `<span class="sg-bf-timer${secs <= 5 ? ' hot' : ''}">${secs} mp</span>`}</div>
            <div class="sg-boss-head"><img src="/images/enemies/${E(f.boss)}.webp" alt=""><div><b>${E(f.name)}</b>
                <span class="sg-boss-bar"><i style="width:${pct}%"></i><em>${f.hp} / ${f.max}</em></span>
                ${f.add ? `<small>${E(f.add.name)}: ${f.add.hp} / ${f.add.max}</small>` : ''}${f.fog ? '<small class="fog">Köd: nehéz célozni!</small>' : ''}</div></div>
            <div class="sg-bf-players">${players}</div>
            ${over ? `<div class="sg-bf-end ${f.ended === 'won' ? 'win' : ''}">${endTxt}</div><button class="sg-boss-go" onclick="bossClose()">Bezár</button>` : actions}
            <div class="sg-bf-log">${(f.log || []).slice().reverse().map(l => `<div class="${E(l.kind)}">${E(l.text)}</div>`).join('')}</div>`;
    }
    window.renderBoss = renderFight;

    socket.on('redzones', (list) => { zones = Array.isArray(list) ? list : []; draw(); });
    socket.on('redzone_msg', (d) => { if (!d || !d.text) return; toast(d.text); if (!d.error && navigator.vibrate) try { navigator.vibrate([100, 60, 100]); } catch (e) { /* */ } });
    socket.on('boss_invite', (d) => {
        if (!d) return;
        if (navigator.vibrate) try { navigator.vibrate([200, 80, 200, 80, 200]); } catch (e) { /* */ }
        const m = modal(); m.classList.remove('hidden');
        document.getElementById('boss-body').innerHTML = `<div class="flex justify-between items-start mb-2 border-b border-red-500/40 pb-2"><h2 class="text-sm font-bold text-red-300 tracking-wider">SEGÍTSÉG KELL!</h2><button onclick="bossClose()" class="text-red-400 text-lg font-bold">✕</button></div>
            <div class="sg-pv-note"><b>${E(d.from)}</b> megtámadta: <b>${E(d.boss)}</b> (${d.dist} m-re tőled). Az első két körben még beállhatsz.</div>
            <button class="sg-boss-go" onclick="socket.emit('boss_attack',{id:'${E(d.id)}'})">SEGÍTEK</button>`;
    });
    socket.on('boss_state', (st) => {
        if (!st) return;
        const was = fight;
        fight = st;
        if (st.left && st.died) fight.died = true;
        if (!was || was.round !== st.round) healPick = null;
        renderFight();
        clearInterval(timerInt);
        if (!st.ended && !st.left) timerInt = setInterval(() => { if (!fight || fight.ended || fight.left) { clearInterval(timerInt); return; } const el = document.querySelector('.sg-bf-timer'); if (el) { const s = Math.max(0, Math.round((fight.deadline - Date.now()) / 1000)); el.textContent = s + ' mp'; el.classList.toggle('hot', s <= 5); } }, 500);
        if (st.ended === 'won' && typeof playSound === 'function') try { playSound('loot'); } catch (e) { /* */ }
    });
    socket.on('connect', () => setTimeout(() => socket.emit('redzones_get'), 1200));
    const t = setInterval(() => { if (typeof map !== 'undefined' && map) { draw(); clearInterval(t); } }, 1500);
})();
