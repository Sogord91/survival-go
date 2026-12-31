// iteminfo.js – TÁRGYINFÓ ABLAK (v0.1.74)
// Bármelyik tárgyképre koppintva, amin data-ik="kulcs" van (barkács hozzávalók, bázis és menedék anyagai, ládák listája…),
// felugrik egy ablak: mi ez, mire jó, és HOL SZEREZHETŐ (épületek, barkácsolás, láda, kereskedő, vadászat, horgászat).
(function () {
    const E = (s) => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const DB = () => (typeof itemDatabase !== 'undefined' ? itemDatabase : {});
    const nm = (k) => (DB()[k] ? DB()[k].name : k);
    const icon = (it) => (typeof tileIconHtml === 'function' ? tileIconHtml(it) : '');
    const short = (t) => String(t).split(' / ')[0];

    // épülettípusok, ahol a tárgy előfordulhat (a loot-csoportjai szerint), a legjobb helyek elöl
    function lootPlaces(it) {
        const B = window.SurvivalBuildings; if (!B || !it || !it.loot) return [];
        const groups = it.loot, out = [];
        Object.entries(B.BUILDING_TYPES || {}).forEach(([type, def]) => {
            const w = (def.groups || []).reduce((a, g) => a + (Number(groups[g]) || 0), 0);
            if (w > 0) out.push({ type, w });
        });
        return out.sort((a, b) => b.w - a.w);
    }
    const freq = (w) => (w >= 3 ? 'gyakori' : w >= 1 ? 'előfordul' : w >= 0.3 ? 'ritka' : 'nagyon ritka');
    function sources(key) {
        const it = DB()[key] || {};
        const rows = [];
        // 1) épületek
        const places = lootPlaces(it);
        if (places.length) {
            const top = places.slice(0, 8);
            rows.push({ ic: 'house', t: 'Átkutatással', d: top.map(p => `${E(short(p.type))} <small>(${freq(p.w)})</small>`).join(', ') + (places.length > top.length ? ` és még ${places.length - top.length} helyen` : '') });
        }
        // 2) barkácsolás (szétszedés is)
        const recs = (window.craftingRecipes || []).filter(r => (r.result || r.key) === key);
        recs.slice(0, 4).forEach(r => {
            const st = r.station ? ` · ${E((window.SurvivalBuildings && SurvivalBuildings.STATION_LABELS && SurvivalBuildings.STATION_LABELS[r.station]) || 'műhelyben')}` : '';
            const mats = Object.entries(r.req || {}).map(([k, n]) => `<span class="ii-chip" data-ik="${E(k)}">${n}× ${E(nm(k))}</span>`).join(' ');
            rows.push({ ic: r.cat === 'Szétszerelés' ? 'recycle' : 'claw-hammer', t: r.cat === 'Szétszerelés' ? 'Szétszedéssel' : 'Barkácsolással', d: `${E(r.name)}${st}${r.bp ? (() => { const D = DB(), bk = Object.keys(D).find(k => D[k] && D[k].learn === r.bp); return ` · tervrajz kell${bk ? ': ' + E(D[bk].name.replace(/^Tervrajz:\s*/, '')) : ''}${bk && typeof player !== 'undefined' && player && (player.blueprints || []).includes(r.bp) ? ' (már elolvastad)' : ''}`; })() : ''}<div class="ii-mats">${mats}</div>` });
        });
        // 3) vadászat, háziállatok, horgászat
        const H = window.SurvivalHunting;
        if (H) {
            Object.values(H.ANIMALS || {}).forEach(a => {
                if (a.carcass === key) rows.push({ ic: 'bow-arrow', t: a.domestic ? 'Háziállat' : 'Vadászat', d: `${E(a.name)} elejtésével` });
                if (a.gather && a.gather.item === key) rows.push({ ic: 'chicken', t: 'Háziállattól', d: `${E(a.name)}: ${E(a.gather.verb)}` });
            });
            Object.entries(H.SKIN || {}).forEach(([c, s]) => {
                const hit = (s.meat && s.meat[0] === key) || s.pelt === key || (s.trophy && s.trophy[0] === key) || (s.extra && s.extra[key]) || (key === 'bones' && s.bones);
                if (hit) rows.push({ ic: 'kitchen-knives', t: 'Feldolgozással', d: `${E(nm(c))} feldolgozásakor (kés kell)` });
            });
            if (H.FISH && H.FISH[key]) rows.push({ ic: 'fish-cooked', t: 'Horgászattal', d: 'Víz mellett, horgászbottal és csalival' });
        }
        // 4) ládák
        const C = window.SurvivalCrates;
        if (C) {
            const inCr = [];
            Object.entries(C.CRATES).forEach(([ck, c]) => c.tiers.forEach(t => { if (t.items.some(i => i[0] === key)) inCr.push(`${E(nm(ck))} <small>(${E((C.TIER_NAMES[t.tier] || '').toLowerCase())})</small>`); }));
            if (inCr.length) rows.push({ ic: 'cardboard-box', t: 'Ládából', d: inCr.join(', ') });
            const sold = (C.CRATES[key] && !C.CRATES[key].noShop) || (C.BASIC_SHOP || []).some(([k]) => k === key);
            if (sold) rows.push({ ic: 'shop', t: 'Kereskedőnél', d: C.CRATES[key] && C.CRATES[key].season ? 'Csak az esemény idején kapható' : 'Megveheted (napi korláttal)' });
        }
        if (it.frost) rows.push({ ic: 'snowflake-1', t: 'Fagyos szett', d: 'Különleges kinézetű darab: nem található, csak a szerencsekeréken, eseményeken jutalomként vagy festék-utalványért szerezhető. Ugyanannyit ér, mint egy hasonló tárgy. Halálkor ugyanúgy a hullazsákba kerül.' });
        if (it.edition === 'rust') rows.push({ ic: 'snowflake-1', t: 'Rozsdás kiadás', d: key === 'crate_rozsdas' ? 'A szezonbérlet prémium sávjából szerezhető.' : 'Rozsdás kinézet, ugyanaz az erő, mint a sima darabé. A szezonbérletből és a havi ranglistáról szerezhető.' }); // v0.2
        if (it.edition === 'frost') rows.push({ ic: 'snowflake-1', t: 'Téli kiadás', d: key === 'crate_deres' ? 'A szezonbérletből és a csapatboltból szerezhető.' : 'Deres kinézet, ugyanaz az erő, mint a sima darabé. Deres Ládából, kis eséllyel Téli Ládából szerezhető.' });
        if (it.crateOnly) rows.push({ ic: 'cardboard-box', t: 'Csak ládából', d: 'Máshogy nem szerezhető meg, csak cserével attól, aki kihúzta.' });
        if (it.collect) rows.push({ ic: 'ornament', t: 'Fagyos Csend gyűjtemény', d: `Dec. 1. – jan. 6. között átkutatáskor${it.rarity ? ` (${{ common: 'gyakori', rare: 'ritka', epic: 'nagyon ritka', legend: 'legendás' }[it.rarity] || ''})` : ''}. Tedd a gyűjtőlapra!` });
        if (it.ornament) rows.push({ ic: 'xmas-tree', t: 'Fagyos Csend', d: 'Átkutatáskor az esemény alatt, adventi naptárból, szerencsekerékről, barkácsolva' });
        return rows;
    }

    function modal() {
        let m = document.getElementById('ii-modal');
        if (!m) {
            m = document.createElement('div');
            m.id = 'ii-modal';
            m.className = 'fixed inset-0 modal hidden flex items-center justify-center p-4';
            m.innerHTML = '<div class="hud-panel w-full max-w-sm rounded-2xl p-5 flex flex-col max-h-[86vh] shadow-2xl clipped-panel"><div id="ii-body" class="flex flex-col min-h-0 overflow-y-auto"></div></div>';
            m.addEventListener('click', (e) => { if (e.target === m) closeItemInfo(); });
            document.body.appendChild(m);
        }
        return m;
    }
    window.closeItemInfo = function () { const m = document.getElementById('ii-modal'); if (m) m.classList.add('hidden'); };
    window.openItemInfo = function (key) {
        const it = DB()[key]; if (!it) return;
        const have = typeof player !== 'undefined' && player && player.inventory ? player.inventory.filter(s => s.key === key).reduce((a, s) => a + s.count, 0) : 0;
        const stats = typeof itemStatLines === 'function' ? itemStatLines(it) : [];
        const uses = typeof itemUsesHtml === 'function' ? itemUsesHtml(key) : '';
        const src = sources(key);
        const setHtml = typeof itemSetHtml === 'function' ? itemSetHtml(it) : '';
        document.getElementById('ii-body') || modal();
        modal();
        document.getElementById('ii-body').innerHTML = `
            <div class="ii-head"><div class="inv-tile ii-ic">${icon(it)}</div><div class="ii-id"><h2>${E(it.name)}</h2><small>${have ? `Nálad: ${have} db` : 'Nincs nálad'}${it.weight ? ` · ${String(it.weight).replace('.', ',')} kg` : ''}</small></div>
                <button class="sg-hub-x" onclick="closeItemInfo()" aria-label="Bezár">✕</button></div>
            ${it.desc ? `<div class="ii-desc">${E(typeof itemFlavorText === 'function' ? itemFlavorText(it.desc) : it.desc)}</div>` : ''}
            ${stats.length ? `<div class="ii-stats">${stats.map(s => `<span>${E(s)}</span>`).join('')}</div>` : ''}
            ${setHtml}
            <div class="ii-h">HOL SZEREZHETŐ?</div>
            ${src.length ? src.map(r => `<div class="ii-row"><img src="/images/icons/${r.ic}.webp" alt=""><div><b>${E(r.t)}</b><div>${r.d}</div></div></div>`).join('') : '<div class="ii-desc">Különleges tárgy: eseményeken, jutalomként vagy cserével szerezhető.</div>'}
            ${uses ? `<div class="ii-uses">${uses}</div>` : ''}`;
        modal().classList.remove('hidden');
    };
    // v0.1.180: NYOMVA TARTÁS bármelyik tárgy képén (Zsibárus, raktárak, csapatbolt, kereskedő…) = adatlap; a koppintás ugyanúgy pakol, mint eddig
    (function () {
        const HOLD = 600, SLOP = 10;
        let lp = null, swallowUntil = 0;
        const keyAt = (t) => {
            if (!t || !t.closest) return null;
            const own = t.closest('[data-k]'); if (own) return own.getAttribute('data-k');
            const box = t.closest('.inv-tile, .ts-shop-row, .tr-t, button'); const k = box && box.querySelector('[data-k]');
            return k ? k.getAttribute('data-k') : null;
        };
        const stop = () => { if (lp) { clearTimeout(lp.timer); lp = null; } };
        const startLp = (target, x, y) => {
            stop(); const key = keyAt(target); if (!key || !DB()[key]) return;
            lp = { x, y, key, timer: setTimeout(() => {
                const k = lp && lp.key; lp = null; if (!k) return;
                if (window.SurvivalDrag && SurvivalDrag.cancel) SurvivalDrag.cancel();
                swallowUntil = Date.now() + 700;
                if (navigator.vibrate) try { navigator.vibrate(12); } catch (e) { /* */ }
                openItemInfo(k);
            }, HOLD) };
        };
        const moveLp = (x, y) => { if (lp && Math.hypot(x - lp.x, y - lp.y) > SLOP) stop(); };
        document.addEventListener('touchstart', (e) => { if (e.touches.length !== 1) return stop(); const t = e.touches[0]; startLp(e.target, t.clientX, t.clientY); }, { passive: true });
        document.addEventListener('touchmove', (e) => { const t = e.touches[0]; if (t) moveLp(t.clientX, t.clientY); }, { passive: true });
        document.addEventListener('touchend', stop, { passive: true });
        document.addEventListener('touchcancel', stop, { passive: true });
        // gépen: jobb klikk a tárgy képén
        document.addEventListener('contextmenu', (e) => { const k = keyAt(e.target); if (k && DB()[k]) { e.preventDefault(); openItemInfo(k); } });
        document.addEventListener('click', (e) => { if (Date.now() < swallowUntil) { e.stopPropagation(); e.preventDefault(); swallowUntil = 0; } }, true);
    })();
    // koppintás bármelyik data-ik tárgyképre (a lenyíló csoportok és gombok kattintása előtt kapjuk el)
    document.addEventListener('click', (e) => {
        const el = e.target && e.target.closest ? e.target.closest('[data-ik]') : null;
        if (!el) return;
        e.preventDefault(); e.stopPropagation();
        openItemInfo(el.getAttribute('data-ik'));
    }, true);
})();
