// relics-ui.js – RELIKVIA, TRÓFEAFAL, ERŐSÍTÉS és a GYŰJTŐ ablaka (v0.1.152). Szerver: server.js relic_* / wall_place / reinforce / collector_*
(function () {
    const E = (s) => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const J = (s) => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const R = () => window.SurvivalRelics;
    const item = (k) => (typeof itemDatabase !== 'undefined' && itemDatabase[k]) || null;
    const tile = (k) => { const it = item(k); return typeof tileIconHtml === 'function' && it ? tileIconHtml(it) : ''; };
    const ft = (u) => (window.SurvivalMoney ? SurvivalMoney.ftx(u) : u * 100 + ' Ft');
    const have = (k) => ((typeof player !== 'undefined' && player && player.inventory) || []).reduce((a, s) => a + (s.key === k ? s.count : 0), 0);
    // v0.1.198: a trófeafalhoz a menedék raktárában lévő darabok is számítanak
    const haveW = (k) => have(k) + (typeof stashCountClient === 'function' && typeof myShelter === 'function' ? stashCountClient(myShelter(), k) : 0);
    let tab = 'wall', last = null, colB = null, rfSel = 'weapon';
    function modal() {
        let m = document.getElementById('rl-modal');
        if (!m) {
            m = document.createElement('div');
            m.id = 'rl-modal';
            m.className = 'fixed inset-0 modal hidden flex items-center justify-center p-4 z-[3360]';
            m.innerHTML = '<div class="hud-panel w-full max-w-md rounded-2xl p-5 flex flex-col max-h-[88vh] shadow-2xl clipped-panel border-amber-500/70 mk-card"><div id="rl-body" class="flex flex-col min-h-0 overflow-y-auto"></div></div>';
            m.addEventListener('click', (e) => { if (e.target === m) rlClose(); });
            document.body.appendChild(m);
        }
        return m;
    }
    const head = (title, sub) => `<div class="flex justify-between items-start mb-2 border-b border-amber-500/30 pb-2">
        <div class="min-w-0"><h2 class="text-sm font-bold text-amber-300 tracking-wider">${title}${typeof sgHelpBtn === 'function' ? sgHelpBtn('trofeak') : ''}</h2><div class="text-[11px] text-emerald-300/80">${sub}</div></div>
        <button onclick="rlClose()" class="sg-hub-x shrink-0 ml-2" style="margin-right:6px" aria-label="Bezár">✕</button></div>`;
    const card = (k, line, btn) => `<div class="flex items-center gap-2 p-2 rounded-xl bg-black/30 border border-emerald-800/60">
        <div class="inv-tile shrink-0" style="width:2.5rem">${tile(k)}</div>
        <div class="flex-1 min-w-0"><div class="text-xs font-bold text-white truncate">${E((item(k) || {}).name || k)}</div><div class="text-[10px] text-emerald-300/80">${line}</div></div>${btn || ''}</div>`;
    const BTN = 'bg-emerald-900 border border-emerald-600/60 text-emerald-100 px-2 py-1.5 rounded-lg text-[10px] font-bold shrink-0';
    window.rlClose = function () { const m = document.getElementById('rl-modal'); if (m) m.classList.add('hidden'); };
    window.openRelics = function (t) {
        if (t === 'reinf') { if (typeof sgReinfOpen === 'function') sgReinfOpen(); return; } // v0.1.155
        if (t) tab = t;
        if (tab === 'reinf') tab = 'wall';
        modal(); socket.emit('relic_view');
    };
    window.rlTab = function (t) { tab = t; if (last) render(last); };
    window.rlEquip = function (k) { socket.emit('relic_equip', { key: k }); };
    window.rlWall = function (k) { if (confirm(`Véglegesen kiteszed: ${(item(k) || {}).name}? Utána nem veheted le.`)) socket.emit('wall_place', { key: k }); };
    window.rlSel = function (s) { rfSel = s; if (last) render(last); };
    window.rlReinf = function (s) { if (typeof sgReinfOpen === 'function') sgReinfOpen({ src: 'eq', slot: s }); }; // v0.1.155: a barkácsasztal ablaka
    function render(v) {
        last = v;
        const m = modal(), Rr = R();
        const tabs = [['wall', 'KIÁLLÍTÁS'], ['relic', 'RELIKVIA']] /* v0.1.155: az erősítés a barkácsasztalnál van */.map(([k, t]) => `<button class="flex-1 py-2 rounded-lg text-[11px] font-bold border ${tab === k ? 'bg-amber-700/60 border-amber-400 text-amber-100' : 'bg-black/30 border-emerald-800 text-emerald-200'}" onclick="rlTab('${k}')">${t}</button>`).join('');
        let body = '';
        if (tab === 'relic') {
            const cur = v.relic ? card(v.relic, `${E(Rr.RELICS[v.relic].plus)} · <span class="text-red-300">${E(Rr.RELICS[v.relic].minus)}</span>`, `<button class="${BTN}" onclick="rlEquip(null)">LEVESZ</button>`) : '<div class="text-[11px] text-emerald-300/70 mb-1">Most nincs rajtad relikvia.</div>';
            const bag = Object.keys(Rr.RELICS).filter(k => have(k) > 0).map(k => card(k, `${E(Rr.RELICS[k].plus)} · <span class="text-red-300">${E(Rr.RELICS[k].minus)}</span>`, `<button class="${BTN}" onclick="rlEquip('${J(k)}')">FELVESZ</button>`)).join('');
            const all = Object.entries(Rr.RELICS).map(([k, r]) => `<div class="text-[10px] text-emerald-200/80"><b class="text-amber-200">${E((item(k) || {}).name || r.name)}:</b> ${E(r.plus)}, de ${E(r.minus)}</div>`).join('');
            body = `
                <div class="mk-sub">VISELT RELIKVIA</div><div class="flex flex-col gap-2 mb-2">${cur}</div>
                ${bag ? `<div class="mk-sub">A HÁTIZSÁKODBAN</div><div class="flex flex-col gap-2 mb-2">${bag}</div>` : ''}
                <div class="mk-sub">MIND A NÉGY RELIKVIA</div><div class="flex flex-col gap-1 mb-1">${all}</div>`;
        } else if (tab === 'wall') {
            const wall = v.wall || [];
            const shelves = Object.entries(Rr.WALL_CAT).map(([c, d]) => {
                // v0.1.162: az egyedi (személyre szóló) tárgy, pl. az Ezüst Babacsörgő, csak annál látszik, akinek megvan – a többieknél ne legyen elérhetetlen üres hely
                const all = Object.keys(Rr.WALL_ITEMS).filter(k => Rr.WALL_ITEMS[k] === c && (!(item(k) || {}).unique || wall.includes(k) || haveW(k) > 0));
                const on = all.filter(k => wall.includes(k));
                const locked = d.need && !((v.built || {})[d.need] >= 1);
                const slots = all.map(k => {
                    const placed = wall.includes(k), mine = !placed && haveW(k) > 0;
                    return `<div class="inv-tile" style="width:100%;aspect-ratio:1;position:relative;${placed ? '' : 'opacity:.28;filter:grayscale(1)'}${mine ? ';opacity:.75;filter:none;outline:2px dashed #f59e0b' : ''}" title="${E((item(k) || {}).name || k)}${(item(k) || {}).bound && player.keepsakeName ? E(' · „' + player.keepsakeName + '”') : ''}" ${mine && v.atShelter ? `onclick="rlWall('${J(k)}')"` : ''}>${tile(k)}</div>`;
                }).join('');
                if (locked) return `<div class="mb-3" style="padding:10px;border-radius:12px;background:rgba(0,0,0,.35);border:1px dashed rgba(245,184,61,.4)"><div class="mk-sub">${d.place} <span style="color:#9ca3af">· zárva</span></div><div class="text-[11px] text-amber-200/80">Építs ${E(d.needAcc)} a menedékedben (Menedék → ${E(d.needName)}), és utána ide teheted a ${E(d.mine)} (${E(d.label)} darabonként).</div></div>`;
                const setN = Rr.setItems ? Rr.setItems(c).length : all.length, setHave = Rr.setItems ? Rr.setItems(c).filter(k => wall.includes(k)).length : on.length, full = Rr.setComplete && Rr.setComplete(wall, c); // v0.1.174: teljes sor
                return `<div class="mb-3"><div class="flex justify-between items-baseline"><div class="mk-sub">${d.place}</div><div class="text-[10px] text-amber-200">${on.length} / ${all.length} · ${on.length ? `most ${E(d.label.replace(/\d+/, n => String(n * on.length)))}` : `${E(d.label)} / db`}${d.setLabel ? `<br><span style="color:${full ? '#9fd36a' : '#a8a390'}">${full ? 'Teljes sor: ' : `Teljes sor (${setHave}/${setN}): `}${E(d.setLabel)}${full ? ' ✓' : ''}</span>` : ''}</div></div>
                    <div style="display:grid;grid-template-columns:repeat(6,1fr);gap:6px">${slots}</div></div>`;
            }).join('');
            body = `
                ${!v.hasShelter ? '<div class="text-[11px] text-amber-200/80 mb-2">Ehhez saját menedék kell.</div>' : !v.atShelter ? '<div class="text-[11px] text-amber-200/80 mb-2">Kitenni a menedékednél állva tudsz.</div>' : ''}
                ${shelves}`;
        } else {
            const SL = Rr.REINF_SLOTS, keys = Object.keys(SL);
            if (!SL[rfSel]) rfSel = keys[0];
            const eq = (typeof player !== 'undefined' && player && player.equipment) || {};
            const pips = (n, big) => Array.from({ length: Rr.REINF_MAX }, (_, i) => `<i style="flex:1;height:${big ? 7 : 5}px;border-radius:2px;background:${i < n ? '#f5b83d' : 'rgba(255,255,255,.12)'};box-shadow:${i < n ? '0 0 4px rgba(245,184,61,.6)' : 'none'}"></i>`).join('');
            const plusOf = (s) => { const it = eq[s] && item(eq[s]); return it ? (it.plus || 0) : 0; };
            // összesítés: amit a felvett tárgyak erősítése ad
            const tot = { dmg: 0, def: 0, kg: 0, slots: 0 };
            keys.forEach(s => { const n = plusOf(s), g = SL[s].group; if (!n) return; if (g === 'weapon') tot.dmg = Math.max(tot.dmg, n * 8); else if (g === 'pack') { tot.kg += 2 * n; tot.slots += n; } else tot.def += n; });
            const box = (lbl, val, on) => `<div style="flex:1;text-align:center;padding:6px 2px;border-radius:10px;background:rgba(0,0,0,.35);border:1px solid ${on ? 'rgba(245,184,61,.55)' : 'rgba(6,95,70,.6)'}"><div style="font:800 15px var(--sg-font);color:${on ? '#fcd34d' : '#6b7d6f'}">${val}</div><div style="font:700 8.5px var(--sg-font);letter-spacing:.08em;color:#a7f3d0cc">${lbl}</div></div>`;
            const summary = `<div class="flex gap-2 mb-3">${box('SEBZÉS', '+' + tot.dmg + '%', tot.dmg)}${box('VÉDELEM', '+' + tot.def, tot.def)}${box('TEHERBÍRÁS', '+' + tot.kg + ' kg', tot.kg)}${box('HELY', '+' + tot.slots, tot.slots)}</div>`;
            const grid = keys.map(s => {
                const k = eq[s], it = k && item(k), n = it ? (it.plus || 0) : 0, sel = s === rfSel;
                return `<button onclick="rlSel('${s}')" style="position:relative;padding:6px 3px 7px;border-radius:12px;background:${sel ? 'rgba(180,83,9,.35)' : 'rgba(0,0,0,.32)'};border:2px solid ${sel ? '#f5b83d' : n >= Rr.REINF_MAX ? 'rgba(245,184,61,.5)' : 'rgba(6,95,70,.7)'};display:flex;flex-direction:column;align-items:center;gap:4px;min-width:0">
                    <div class="inv-tile" style="width:40px;height:40px;${it ? '' : 'opacity:.25'}">${it ? tile(k) : ''}</div>
                    ${n ? `<b style="position:absolute;top:3px;right:4px;font:900 11px var(--sg-font);color:#fcd34d;text-shadow:0 1px 2px #000">+${n}</b>` : ''}
                    <div style="font:800 8px var(--sg-font);letter-spacing:-.02em;color:${sel ? '#fde68a' : it ? '#e5e7eb' : '#6b7280'};white-space:nowrap;max-width:100%;overflow:hidden">${E(SL[s].name)}</div>
                    <div style="display:flex;gap:2px;width:100%;padding:0 3px">${pips(n)}</div></button>`;
            }).join('');
            // a kiválasztott hely tárgya
            const d = SL[rfSel], k = eq[rfSel], it = k && item(k), lvl = it ? (it.plus || 0) : 0;
            let detail, title = E(d.name);
            if (!it) detail = `<div style="text-align:center;padding:14px 4px;font:600 11px var(--sg-font);color:#9ca3af">Ezen a helyen nincs felvett tárgy. Vedd fel, amit erősíteni szeretnél.</div>`;
            else {
                title = E(it.name);
                const nk = Rr.nextKey(itemDatabase, k), nx = nk && item(nk);
                const statOf = (x) => d.group === 'weapon' ? `${x.dmg || 0} sebzés` : d.group === 'pack' ? `${x.bonusSlots || 0} hely, ${x.maxWeightBonus || 0} kg` : `${x.def || 0} védelem`;
                if (lvl >= Rr.REINF_MAX) detail = `<div style="text-align:center;padding:10px 0;font:800 12px var(--sg-font);color:#fcd34d">MAXIMÁLIS SZINT · ${E(statOf(it))}</div>`;
                else if (!nx) detail = `<div style="text-align:center;padding:14px 4px;font:600 11px var(--sg-font);color:#9ca3af">Ezt a tárgyat nem lehet megerősíteni (szerszámként is használod).</div>`;
                else {
                    const cost = Rr.reinfCostFor ? Rr.reinfCostFor(it, lvl + 1) : Rr.reinfCost(rfSel, lvl + 1, it.tier);
                    let ok = true;
                    const mats = Object.entries(cost.items).map(([mk, n]) => {
                        const h = have(mk), good = h >= n; if (!good) ok = false;
                        return `<div style="display:flex;flex-direction:column;align-items:center;gap:2px;width:62px">
                            <div class="inv-tile" style="width:42px;height:42px;${good ? '' : 'outline:2px solid rgba(248,113,113,.7)'}">${tile(mk)}</div>
                            <div style="font:800 10px var(--sg-font);color:${good ? '#6ee7b7' : '#fca5a5'}">${Math.min(h, 999)} / ${n}</div>
                            <div style="font:600 8.5px var(--sg-font);color:#d1d5db;text-align:center;line-height:1.1;max-height:2.2em;overflow:hidden">${E((item(mk) || {}).name || mk)}</div></div>`;
                    }).join('');
                    const money = (typeof player !== 'undefined' && player && player.money) || 0, mOk = money >= cost.money; if (!mOk) ok = false;
                    const why = !ok ? 'Nincs meg minden hozzá.' : '';
                    detail = `<div style="display:flex;align-items:center;justify-content:center;gap:10px;margin:2px 0 8px">
                            <div style="text-align:center"><div style="font:700 9px var(--sg-font);color:#9ca3af">MOST${lvl ? ' (+' + lvl + ')' : ''}</div><div style="font:800 12px var(--sg-font);color:#e5e7eb">${E(statOf(it))}</div></div>
                            <div style="font:800 16px var(--sg-font);color:#f5b83d">→</div>
                            <div style="text-align:center"><div style="font:700 9px var(--sg-font);color:#fcd34d">+${lvl + 1}</div><div style="font:800 12px var(--sg-font);color:#fcd34d">${E(statOf(nx))}</div></div></div>
                        <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin-bottom:6px">${mats}
                            <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;min-width:62px;padding:0 4px"><div style="white-space:nowrap;font:800 13px var(--sg-font);color:${mOk ? '#6ee7b7' : '#fca5a5'}">${E(ft(cost.money))}</div><div style="font:600 8.5px var(--sg-font);color:#d1d5db">pénz</div></div></div>
                        ${why ? `<div style="text-align:center;font:600 10.5px var(--sg-font);color:#fcd34dcc;margin-bottom:6px">${why}</div>` : ''}
                        <button onclick="rlReinf('${rfSel}')" style="width:100%;padding:10px;border-radius:10px;font:800 12px var(--sg-font);letter-spacing:.08em;${ok ? 'background:#b45309;color:#fff;border:2px solid #f5b83d' : 'background:#374151;color:#9ca3af;border:2px solid #4b5563'}">FEJLESZTÉS (+${lvl + 1}) · ESÉLY</button>`;
                }
            }
            body = `<div class="sg-tip text-[11px] text-emerald-200/90 mb-2">Fejleszteni a barkácsasztalnál vagy városi műhelyben lehet.</div>
                ${summary}
                <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:5px;margin-bottom:10px">${grid}</div>
                <div style="padding:10px;border-radius:14px;background:rgba(0,0,0,.4);border:1px solid rgba(245,184,61,.45)">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px"><div style="font:800 13px var(--sg-font);color:#fde68a;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${title}</div><div style="display:flex;gap:3px;width:100px;flex-shrink:0">${pips(lvl, true)}</div></div>
                    ${detail}</div>`;
        }
        document.getElementById('rl-body').innerHTML = head('TRÓFEÁK', 'trófeafal · vitrin · polc · relikvia') + `<div class="flex gap-2 mb-3">${tabs}</div>` + body +
            '<div class="flex gap-2 mt-2"><button class="flex-1 bg-gray-800 text-white py-2.5 rounded-lg text-xs font-bold" onclick="rlClose()">Bezár</button></div>';
        m.classList.remove('hidden');
    }
    // ===== GYŰJTŐ =====
    window.openCollector = function (b) { if (!b) return; colB = b; socket.emit('collector_open', { buildingId: b.id }); };
    window.colGive = function (id, i) { socket.emit('collector_give', { buildingId: id, idx: i }); };
    function renderCollector(c) {
        const m = modal();
        const rows = c.list.map((r, i) => card(r.key, `${r.count} db kell (nálad: ${r.have}) · jutalom: ${E(ft(r.money))} + ${r.xp} XP`,
            r.done ? '<span class="text-[10px] text-emerald-300 font-bold shrink-0">KÉSZ</span>' : r.have >= r.count ? `<button class="${BTN}" onclick="colGive('${J(c.buildingId)}', ${i})">ODAADOM</button>` : '')).join('');
        const done = c.list.filter(r => r.done).length;
        document.getElementById('rl-body').innerHTML = head('A GYŰJTŐ', 'minden héten új kérések') +
            `<div class="text-[11px] text-emerald-200/90 mb-2">„Régi dolgokat keresek, túlélő. Jól megfizetem.” A kérések hétfőnként változnak, és mindenkinek ugyanazok. Ha mindhármat teljesíted, kapsz egy ${E((item(c.bonusKey) || {}).name || 'ládát')} is.</div>
            <div class="text-[11px] text-amber-200 mb-2">Ezen a héten: ${done} / 3 teljesítve${c.bonus ? ' · a bónuszládát már megkaptad' : ''}</div>
            <div class="flex flex-col gap-2 mb-2">${rows}</div>
            <div class="flex gap-2 mt-2"><button class="flex-1 bg-gray-800 text-white py-2.5 rounded-lg text-xs font-bold" onclick="rlClose()">Bezár</button></div>`;
        m.classList.remove('hidden');
    }
    const say = (d) => { if (d && d.message) { if (typeof showToast === 'function') showToast(d.message); else if (typeof logMessage === 'function') logMessage(d.message); } };
    socket.on('relic_result', (d) => { if (!d) return; say(d); if (d.relicView) { if (typeof player !== 'undefined' && player) { player.relic = d.relicView.relic; if (player.shelter) player.shelter.wall = d.relicView.wall; } setTimeout(() => render(d.relicView), 0); } });
    socket.on('collector_result', (d) => { if (!d) return; say(d); if (d.collector) renderCollector(d.collector); });
})();
