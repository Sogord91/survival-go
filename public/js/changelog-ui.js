// changelog-ui.js – ÚJDONSÁGOK ablak (v0.1.61): Menü → Újdonságok; belépéskor egyszer felugrik, ha jött valami új
(function () {
    const E = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const KEY = 'sg_changelog_seen';
    const cmp = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; } return 0; };
    // v0.1.96: a verziók napok szerint egy listába olvadnak (egy éjféli frissítés = egy blokk), verziószámok nélkül;
    // a napon belül a témák (a bejegyzések címei) kis alcímek
    function dayLabel(date) { return date ? new Date(date + 'T12:00:00').toLocaleDateString('hu-HU', { month: 'long', day: 'numeric' }) : ''; }
    function groupsOf(list) {
        const out = [];
        list.forEach(e => { const g = out.find(x => x.date === e.date); if (g) g.entries.push(e); else out.push({ date: e.date, entries: [e] }); });
        return out;
    }
    function groupHtml(g, head) {
        return `<div class="cl-entry"><div class="cl-h"><b>${E(head || dayLabel(g.date))}</b></div>${g.entries.map(e => `<div class="cl-topic">${E(e.title)}</div><ul>${e.items.map(i => `<li>${E(i)}</li>`).join('')}</ul>`).join('')}</div>`;
    }
    window.openChangelog = function (onlyNew) {
        try { const C0 = window.SurvivalChangelog; if (C0 && !onlyNew) localStorage.setItem(KEY, C0.latest); } catch (e) { /* */ }
        setTimeout(() => { if (typeof renderMenuBadges === 'function') renderMenuBadges(); }, 0);
        const C = window.SurvivalChangelog; if (!C) return;
        let seen = null; try { seen = localStorage.getItem(KEY); } catch (e) { /* */ }
        const list = onlyNew && seen ? C.CHANGELOG.filter(e => cmp(e.v, seen) > 0) : C.CHANGELOG;
        let m = document.getElementById('cl-modal');
        if (!m) {
            m = document.createElement('div'); m.id = 'cl-modal';
            m.className = 'fixed inset-0 modal hidden flex items-center justify-center p-4 z-[3500]';
            m.addEventListener('click', (e) => { if (e.target === m) closeChangelog(); });
            document.body.appendChild(m);
        }
        m.innerHTML = `<div class="hud-panel w-full max-w-sm rounded-2xl p-5 flex flex-col max-h-[85vh] shadow-2xl clipped-panel border-amber-500/70" style="max-height:85vh;display:flex;flex-direction:column">
            <div class="flex justify-between items-start mb-2 border-b border-amber-500/30 pb-2"><div class="min-w-0"><h2 class="text-sm font-bold text-amber-300 tracking-wider">📰 ÚJDONSÁGOK</h2><div class="text-[11px] text-emerald-300/80">${onlyNew ? 'Ez változott, mióta legutóbb jártál itt' : 'Minden frissítés napok szerint, a legújabb elöl'}</div></div>
            <button onclick="closeChangelog()" class="text-emerald-500 hover:text-emerald-300 text-lg font-bold">✕</button></div>
            <div class="overflow-y-auto pr-1" style="overflow-y:auto;min-height:0;flex:1">${onlyNew ? groupHtml({ entries: list }, 'A legutóbbi frissítéssel jött') : groupsOf(list).map(g => groupHtml(g)).join('')}</div>
            <div class="sg-comm-note">Elakadtál, vagy kérdésed van? Nézd meg a Wikit, és kérdezz bátran a Discordon!</div>
            <div class="sg-comm"><a class="wk" href="/wiki" target="_blank" rel="noopener">Wiki<small>útmutatók</small></a><a class="dc" href="https://discord.gg/PN4w2VACfh" target="_blank" rel="noopener" onclick="socket.emit('social_visit',{key:'discord'})">Discord<small>kérdezz</small></a><a class="fb" href="https://www.facebook.com/profile.php?id=61596336031862" target="_blank" rel="noopener" onclick="socket.emit('social_visit',{key:'facebook'})">Facebook<small>kövess</small></a></div>
            <div class="flex gap-2 mt-3">${onlyNew ? '<button class="flex-1 bg-gray-800 text-white py-2.5 rounded-lg text-xs font-bold" onclick="openChangelog(false)">Mind</button>' : ''}<button class="flex-1 bg-emerald-700 text-white py-2.5 rounded-lg text-xs font-bold" onclick="closeChangelog()">Rendben</button></div></div>`;
        m.classList.remove('hidden');
    };
    // v0.1.197: TÁMOGATÁS – egy rövid lap arról, hogyan lehet támogatni (kapcsolatfelvétel, játékbeli előny nélkül)
    window.openSupportInfo = function () {
        let m = document.getElementById('sup-info-modal');
        if (!m) { m = document.createElement('div'); m.id = 'sup-info-modal'; m.className = 'fixed inset-0 modal hidden flex items-center justify-center p-4 z-[3000]'; document.body.appendChild(m);
            m.addEventListener('click', (e) => { if (e.target === m) m.classList.add('hidden'); }); }
        m.innerHTML = `<div class="hud-panel w-full max-w-sm rounded-2xl p-5 shadow-2xl clipped-panel border-amber-500/70">
            <div class="flex justify-between items-start mb-3 border-b border-amber-500/30 pb-2"><h2 class="text-sm font-bold text-amber-300 tracking-wider">☕ TÁMOGATÁS</h2>
            <button onclick="document.getElementById('sup-info-modal').classList.add('hidden')" class="text-emerald-500 hover:text-emerald-300 text-lg font-bold">✕</button></div>
            <div class="text-[13px] leading-relaxed text-emerald-100/90">
                <p class="mb-2">Ha tetszik a játék, és szeretnéd támogatni, <b class="text-amber-300">vedd fel velünk a kapcsolatot</b>:</p>
                <p class="mb-1">• a Discordon, a <b>#támogatás</b> csatornán, vagy</p>
                <p class="mb-3">• e-mailben: <a class="text-amber-300 underline" href="mailto:info@survivalgo.hu">info@survivalgo.hu</a></p>
                <p class="text-[12px] text-emerald-300/70">A támogatás önkéntes. Most nem jár érte előny a játékban, csak a hálánk és a Támogató rang a Discordon. Köszönjük, hogy itt vagy!</p>
            </div>
            <div class="sg-comm" style="margin-top:12px"><a class="dc" href="https://discord.gg/PN4w2VACfh" target="_blank" rel="noopener" onclick="socket.emit('social_visit',{key:'discord'})">Discord<small>#támogatás</small></a></div>
        </div>`;
        m.classList.remove('hidden');
    };
    window.closeChangelog = function () {
        const m = document.getElementById('cl-modal'); if (m) m.classList.add('hidden');
        try { localStorage.setItem(KEY, window.SurvivalChangelog.latest); } catch (e) { /* */ }
        if (typeof renderMenuBadges === 'function') renderMenuBadges();
    };
    // „HIÁNYZOL A ZÓNÁBÓL” (v0.1.101): a visszatérő csomag, és ami azóta jött, hogy utoljára itt jártál
    window.openComeback = function (d) {
        if (!d) return;
        window.__comebackShown = true;
        const C = window.SurvivalChangelog;
        const sinceDay = new Date(d.since).toLocaleDateString('sv-SE', { timeZone: 'Europe/Budapest' });
        const list = C ? C.CHANGELOG.filter(e => e.date && e.date > sinceDay) : [];
        const it = (o) => { const item = (typeof itemDatabase !== 'undefined' && itemDatabase[o.key]) || {}; const ic = typeof tileIconHtml === 'function' ? tileIconHtml(item) : ''; return `<div class="cb-it"><span class="cb-ic">${ic}</span><span>${E(o.name || item.name || o.key)}${o.count > 1 ? ` <b>×${o.count}</b>` : ''}${o.where === 'rescue' ? ' <small>(a hátizsákod tele volt: a mentett tárgyaid között vár)</small>' : ''}</span></div>`; };
        const money = window.SurvivalMoney ? window.SurvivalMoney.ftx(d.money) : d.money + ' egység';
        let m = document.getElementById('cb-modal');
        if (!m) {
            m = document.createElement('div'); m.id = 'cb-modal';
            m.className = 'fixed inset-0 modal hidden flex items-center justify-center p-4 z-[3600]';
            document.body.appendChild(m);
        }
        m.innerHTML = `<div class="hud-panel w-full max-w-sm rounded-2xl p-5 flex flex-col shadow-2xl clipped-panel border-amber-500/70" style="max-height:86vh;display:flex;flex-direction:column">
            <div class="mb-2 border-b border-amber-500/30 pb-2"><h2 class="text-sm font-bold text-amber-300 tracking-wider">HIÁNYZOL A ZÓNÁBÓL</h2>
            <div class="text-[12px] text-emerald-200/90">${d.days} napja nem jártál erre, túlélő. Jó, hogy visszajöttél! Ezt hoztuk neked:</div></div>
            <div style="overflow-y:auto;min-height:0;flex:1" class="pr-1">
                <div class="cb-pack">${d.items.map(it).join('')}<div class="cb-it"><span class="cb-ic cb-money"><img src="${window.SurvivalMoney ? window.SurvivalMoney.img(5000) : ''}" alt=""></span><span>${E(money)} készpénz</span></div></div>
                ${list.length ? `<div class="cb-sub">AMIÓTA NEM JÁRTÁL ITT</div>${groupsOf(list).map(g => groupHtml(g)).join('')}` : ''}
            </div>
            <button class="mt-3 bg-emerald-700 text-white py-2.5 rounded-lg text-xs font-bold" onclick="closeComeback()">Irány a Zóna</button></div>`;
        m.classList.remove('hidden');
        try { if (C) localStorage.setItem(KEY, C.latest); } catch (e) { /* */ }
        if (typeof renderMenuBadges === 'function') renderMenuBadges();
    };
    window.closeComeback = function () { const m = document.getElementById('cb-modal'); if (m) m.classList.add('hidden'); };
    socket.on('comeback', (d) => { try { closeChangelog(); } catch (e) { /* */ } openComeback(d); });
    // piros jelvény a Menü gombon és az Újdonságok soron, amíg meg nem nézi (v0.1.65)
    window.changelogUnread = function () {
        const C = window.SurvivalChangelog; if (!C) return 0;
        let seen = null; try { seen = localStorage.getItem(KEY); } catch (e) { return 0; }
        return seen && cmp(C.latest, seen) > 0 ? 1 : 0;
    };
    // belépés után egyszer: ha van új tétel azóta, hogy legutóbb megnézte (az első belépéskor nem ugrik fel)
    let shown = false;
    socket.on('player_state', () => {
        if (shown) return; shown = true;
        setTimeout(() => {
            const C = window.SurvivalChangelog; if (!C) return;
            let seen = null; try { seen = localStorage.getItem(KEY); } catch (e) { return; }
            if (!seen) { try { localStorage.setItem(KEY, C.latest); } catch (e) { /* */ } return; }
            if (typeof renderMenuBadges === 'function') renderMenuBadges();
            if (window.__comebackShown) return; // a visszatérő ablak már megmutatta az újdonságokat (v0.1.101)
            if (cmp(C.latest, seen) > 0) openChangelog(true);
        }, 4000);
    });
})();
