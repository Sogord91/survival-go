// pvp-ui.js – TÁMADÁS (PvP, v0.1.26) a kliensen. Szerver: pvp.js.
// Harcablak (rád lőttek / támadás), lövés – gyógyítás – menekülés – megadás, a megadás tárgyválasztója,
// zsákok a térképen, lövéshang, a körmenü és a profil támadás gombja.
let pvpState = null, pvpPicked = [], pvpTick = null, pvpLastLogN = 0, pvpBagMarkers = {}, pvpBagView = null, pvpShotMarks = [];
const vE = (s) => (typeof escapeAttr === 'function' ? escapeAttr(String(s == null ? '' : s)) : String(s == null ? '' : s));
const vJ = (s) => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");

// ---------- támadás indítása ----------
function pvpAttack(name, level) {
    if (typeof radialClose === 'function') radialClose();
    if (player && (player.level || 1) < 5) { if (typeof showToast === 'function') showToast('⚠️ Támadni az 5. szinttől (Kadét) lehet.'); return; }
    if (!confirm(`Megtámadod ${name}-t${level ? ` (${level}. szint)` : ''}?\n\n• Az első lövésed ritkán talál, utána felváltva lőttök.\n• Ő visszalőhet, elmenekülhet vagy megadhatja magát.\n• 30 percig BANDITA leszel: a térképen mindenki látja.\n• Ha elesel, a cuccaid a földön maradnak.`)) return;
    socket.emit('pvp_attack', { name });
}

// ---------- harcablak (a zombiharc arénájával és a HUD vászon-stílusával) ----------
const pvpItem = (key) => (typeof itemDatabase !== 'undefined' && itemDatabase[key]) || null;
function pvpTile(key, fallback) { const it = pvpItem(key); return typeof tileIconHtml === 'function' && it ? tileIconHtml(it) : `<span class="tile-emoji">${fallback || '📦'}</span>`; }
function pvpHp(f, side) {
    const pct = Math.max(0, Math.min(100, (f.hp / (f.maxHp || 1)) * 100));
    return `<div class="sg-pv-hp ${side}"><div class="sg-k"><span>${side === 'me' ? 'ÉLETED' : 'ELLENFÉL'}</span><span>${Math.max(0, Math.round(f.hp))}/${f.maxHp}</span></div><div class="sg-line"><i style="width:${pct}%"></i></div></div>`;
}
// v0.1.137: az új harcablak (js/battle.js) – ugyanaz, mint a szörnyek elleni harcban
let PVB = null, pvpLastI = 0, pvpEndShown = null;
function pvpBattle() {
    if (PVB) return PVB;
    if (!window.SGBattle) return null;
    const m = document.getElementById('pvp-modal'); if (m) m.classList.add('hidden'); // a régi ablak már nem kell
    const r = document.createElement('div'); r.id = 'pvp-bt'; document.body.appendChild(r); // a body-ba, hogy a HUD rejtése ne takarja
    PVB = SGBattle.create(r);
    PVB.root.style.zIndex = 3400;
    return PVB;
}
// a szerver naplójának fx-adata → a harcablak egységes eseménye (a saját szemszögünkből)
function pvpNormalize(fx, s) {
    const me = s.me.name, mine = fx.by === me;
    switch (fx.k) {
        case 'hit': case 'miss': return mine ? { who: 'me', k: fx.c && fx.k === 'hit' ? 'crit' : fx.k, n: fx.n, w: fx.w, hpFoe: s.foe.hp } : { who: 'foe', k: fx.k, n: fx.n, w: fx.w, hpMe: s.me.hp };
        case 'heal': return mine ? { who: 'me', k: 'heal', n: fx.n, hpMe: s.me.hp } : { who: 'foe', k: 'heal', n: fx.n, hpFoe: s.foe.hp };
        case 'throw': return mine ? { who: 'me', k: 'throw', n: fx.n, item: fx.item, burn: fx.burn, stun: fx.stun, hpFoe: s.foe.hp } : { who: 'foe', k: 'throw', n: fx.n, item: fx.item, burn: fx.burn, stun: fx.stun, hpMe: s.me.hp };
        case 'burn': return fx.to === me ? { who: 'foe', k: 'burn', n: fx.n, hpMe: s.me.hp } : { who: 'me', k: 'burn', n: fx.n, hpFoe: s.foe.hp };
        case 'stun': return { who: mine ? 'me' : 'foe', k: 'stun' };
        case 'trap': return fx.to === me ? { who: 'me', k: 'trap', n: fx.n, hpMe: s.me.hp } : { who: 'me', k: 'burn', n: fx.n, hpFoe: s.foe.hp };
        case 'flee': case 'flee_fail': case 'smoke': return { who: mine ? 'me' : 'foe', k: fx.k };
        default: return null;
    }
}
function pvpFeedCls(kind) { return kind === 'hit' ? 'r' : kind === 'heal' ? 'g' : kind === 'miss' ? 'b' : kind === 'end' ? 'y' : 'o'; }
function pvpRender(prev) {
    const B = pvpBattle(); const s = pvpState; if (!B || !s) return;
    const ended = s.phase === 'ended';
    const fresh = prev !== undefined && (!prev || prev.id !== s.id); // pvpRender() paraméter nélkül: csak frissítés (pl. tárgyválasztás)
    if (fresh) {
        pvpLastI = 0; pvpEndShown = null;
        B.open({
            foe: { name: s.foe.name, lvl: s.foe.level, img: `/images/avatars/${s.foe.avatar || 'avatar1.png'}`, player: true, bandit: s.foe.bandit },
            me: { name: s.me.name, avatar: s.me.avatar }, mode: 'pvp',
            kicker: s.role === 'defender' ? 'JÁTÉKOS · RÁD LŐTT' : 'JÁTÉKOS · TÁMADÁS',
            intro: s.role === 'defender' ? 'RÁD LŐTTEK!' : 'TÁMADÁS!', introCls: 'bad', introSfx: 'gun_pistol',
            hpMe: { hp: s.me.hp, max: s.me.maxHp }, hpFoe: { hp: s.foe.hp, max: s.foe.maxHp }
        });
    }
    // új naplósorok: szöveg a feedbe, fx az animációba
    const fresh2 = (s.log || []).filter(l => (l.i || 0) > pvpLastI);
    const evs = [];
    fresh2.forEach(l => { B.feed(l.text.replace(/^[^\p{L}\d]+/u, ''), pvpFeedCls(l.kind)); if (l.fx) { const e = pvpNormalize(l.fx, s); if (e) evs.push(e); } });
    if (fresh2.length) pvpLastI = Math.max(...fresh2.map(l => l.i || 0));
    let outcome = null, opts = {};
    if (ended && pvpEndShown !== s.id) {
        pvpEndShown = s.id;
        const r = s.end && s.end.result, sub = s.end ? String(s.end.text || '').replace(/\s*🎒$/u, '') : '';
        if (r === 'won' || r === 'gotSurrender') { outcome = r === 'won' ? 'won' : null; opts = { winTitle: 'GYŐZELEM!', winSub: sub }; if (r === 'gotSurrender') setTimeout(() => B.showEnd('MEGADTA MAGÁT', sub, ''), B.busyMs() + 300); }
        else if (r === 'lost') { outcome = 'lost'; opts = { loseTitle: 'ELESTÉL', loseSub: sub }; }
        else if (r === 'escaped') { outcome = 'fled'; opts = { fledTitle: 'ELMENEKÜLTÉL', fledSub: sub }; }
        else setTimeout(() => B.showEnd({ fled: 'ELMENEKÜLT', surrendered: 'MEGADTAD MAGAD', draw: 'VÉGE' }[r] || 'VÉGE', sub, r === 'surrendered' ? 'bad' : 'cool'), B.busyMs() + 300);
    }
    if (evs.length || outcome) B.play(evs, outcome, Object.assign({ keep: true }, opts)); // PvP: a vége után a gombok (zsák, bezár) élnek
    B.setHp({ hp: s.me.hp, max: s.me.maxHp }, { hp: s.foe.hp, max: s.foe.maxHp });
    // gombok
    let h = '';
    if (ended) {
        h = `<div class="bt-row c2">${s.end && s.end.result === 'won' ? `<button type="button" class="bt-b olive" onclick="pvpClose();pvpOpenNearestBag()">ZSÁK MEGNYITÁSA</button>` : '<span></span>'}<button type="button" class="bt-b" onclick="pvpClose()">BEZÁR</button></div>`;
        B.setTurn('me', '');
    } else if (s.phase === 'pick') {
        if (s.role === 'attacker' && s.pick) h = pvpPickHtml(s);
        else h = `<div class="bt-note">Megadtad magad. ${vE(s.foe.name)} most választ a hátizsákodból: 3 tételt és a pénzed felét viheti. A viselt felszerelésed megmarad.</div>`;
        B.setTurn('foe', s.role === 'attacker' ? 'DÖNTS' : 'VÁRAKOZÁS', true);
    } else {
        const my = s.myTurn;
        const cards = (s.slots || []).slice(0, 3).map(w => {
            const it = pvpItem(w.key), src = it ? (typeof itemSkinInfo === 'function' ? itemSkinInfo(it).src : null) || (it.img ? `/images/items/${it.img}.webp` : '') : '';
            const badge = w.ammo !== null && w.ammo !== undefined ? `<em>${w.ammo}</em>` : '';
            return `<button type="button" class="bt-wc${w.noAmmo ? ' off' : ''}" data-slot="${vE(w.slot)}" onclick="pvpShoot('${vJ(w.slot || '')}')">${badge}${src ? `<img src="${vE(src)}" alt="">` : ''}<b>${vE(typeof combatShortName === 'function' ? combatShortName(w.name) : w.name)}</b><small>${w.noAmmo ? 'NINCS LŐSZER' : `${w.dmg} SEBZÉS`}</small></button>`;
        }).join('') || `<button type="button" class="bt-wc" onclick="pvpShoot('')"><b>PUSZTA KÉZ</b><small>ÖKÖL</small></button>`;
        const tiles = (list, act, fb) => list.slice(0, 4).map(x => `<button type="button" class="bt-b ${act === 'heal' ? 'g' : 'o'}" onclick="pvpAct('${act}',null,'${vJ(x.key)}')" title="${vE(x.name)}"><span class="inv-tile" style="width:30px;height:30px">${pvpTile(x.key, fb)}</span><em>${x.count}</em></button>`).join('');
        const heals = tiles(s.heals || [], 'heal', '💊'), throws = tiles(s.throws || [], 'throw', '💥');
        h = `<div class="bt-lbl">KOPPINTS A FEGYVERRE A LÖVÉSHEZ</div><div class="bt-w">${cards}</div>
            ${heals || throws ? `<div class="bt-row" style="grid-template-columns:repeat(${Math.min(4, (s.heals || []).slice(0, 4).length + (s.throws || []).slice(0, 4).length) || 1},1fr)">${heals}${throws}</div>` : ''}
            <div class="bt-row c2"><button type="button" class="bt-b" onclick="pvpAct('flee')">MENEKÜLÉS<small>${s.refused ? 'NAGYOBB ESÉLLYEL' : 'NAGY ESÉLLYEL'}</small></button>${s.canSurrender ? `<button type="button" class="bt-b red" onclick="pvpSurrender()">MEGADOM MAGAM</button>` : '<span></span>'}</div>`;
        B.setTurn(my ? 'me' : 'foe', my ? 'TE JÖSSZ' : `${s.foe.name} LÉP…`, true);
        B.setBusy(!my);
    }
    B.setControls(h);
    if (ended || s.phase === 'pick') B.setBusy(false);
    pvpClock();
}
function pvpShoot(slot) { if (PVB) PVB.press(`.bt-wc[data-slot="${slot}"]`); pvpAct('shoot', slot || undefined); }
function pvpClock() {
    clearInterval(pvpTick);
    const s = pvpState; if (!s) return;
    const dl = s.phase === 'pick' ? s.pickDeadline : s.deadline, total = s.phase === 'pick' ? 30000 : (s.turnMs || 20000);
    if (!dl || s.phase === 'ended') return;
    const upd = () => { const el = (PVB && PVB.clockEl()) || document.getElementById('pvp-clock'), sec = document.getElementById('pvp-secs'); if (!el) return; const left = Math.max(0, dl - Date.now()); el.style.width = (left / total * 100) + '%'; if (sec) sec.textContent = Math.ceil(left / 1000) + ' MP'; };
    upd(); pvpTick = setInterval(upd, 250);
}
function pvpAct(action, slot, item) { socket.emit('pvp_act', { action, slot, item }); if (PVB) PVB.setBusy(true); }
function pvpSurrender() { if (confirm('Megadod magad? A támadó elvisz 3 tételt a hátizsákodból és a pénzed felét. A viselt felszerelésed megmarad. (De vissza is utasíthatja!)')) pvpAct('surrender'); }
function pvpClose() { if (PVB) PVB.close(); clearInterval(pvpTick); pvpState = null; }

// --- a megadás tárgyválasztója (a támadónál) ---
function pvpPickHtml(s) {
    const max = s.pick.max || 3;
    const tiles = s.pick.items.map(it => `<button class="inv-tile${pvpPicked.includes(it.idx) ? ' selected' : ''}" onclick="pvpTogglePick(${it.idx})" title="${vE(it.name)}">${pvpTile(it.key, it.icon)}${it.count > 1 ? `<span class="tile-count">${it.count}</span>` : ''}${pvpPicked.includes(it.idx) ? '<span class="tile-check">✔</span>' : ''}</button>`).join('');
    const names = pvpPicked.map(i => (s.pick.items.find(x => x.idx === i) || {}).name).filter(Boolean).join(', ');
    return `<div class="sg-pv-note"><b>${vE(s.foe.name)} megadta magát.</b> Válassz legfeljebb ${max} tételt a hátizsákjából. A pénze felét (${ftx(s.pick.money)}) mindenképp viszed.</div>
        <div class="sg-pv-grid">${tiles || '<p class="sg-pv-empty">Üres a hátizsákja.</p>'}</div>
        <div class="sg-pv-chosen">${names ? vE(names) : 'Koppints a tárgyakra a kiválasztáshoz.'}</div>
        <div class="sg-pv-turn"><span>DÖNTS</span><div class="sg-search-bar"><i id="pvp-clock"></i></div><b id="pvp-secs"></b></div>
        <div class="sg-pv-acts c2"><button class="olive" onclick="pvpPickDone()">ELVISZEM<small>${pvpPicked.length} / ${max} TÉTEL + ${ftx(s.pick.money)}</small></button><button class="red" onclick="pvpRefuse()">NEM KEGYELMEZEK<small>TOVÁBB LŐSZ</small></button></div>`;
}
function pvpTogglePick(i) {
    const max = (pvpState && pvpState.pick && pvpState.pick.max) || 3;
    const k = pvpPicked.indexOf(i);
    if (k >= 0) pvpPicked.splice(k, 1); else if (pvpPicked.length < max) pvpPicked.push(i); else if (typeof showToast === 'function') showToast(`Legfeljebb ${max} tételt választhatsz.`);
    pvpRender();
}
function pvpPickDone() { socket.emit('pvp_pick', { idx: pvpPicked }); }
function pvpRefuse() { if (confirm('Nem kegyelmezel? Tovább lőhetsz, de még tovább maradsz bandita, és neki könnyebb lesz elmenekülni.')) socket.emit('pvp_pick', { refuse: true }); }

// ---------- zsákok ----------
function pvpBagIcon(b) {
    if (b.kind === 'corpse') return L.divIcon({ className: 'custom-icon', html: `<div class="sg-bag-mk corpse${b.guard ? ' guarded' : ''}" title="A hullazsákod"><img src="/images/ui/corpse-bag.webp" alt=""><i>${b.n}</i></div>`, iconSize: [74, 41], iconAnchor: [37, 21] });
    return L.divIcon({ className: 'custom-icon', html: `<div class="sg-bag-mk" title="${vE(b.owner)} zsákja"><img src="/images/ui/nav-backpack.svg" alt=""><i>${b.n}</i></div>`, iconSize: [36, 36], iconAnchor: [18, 18] });
}
function pvpShowBags(d) {
    if (typeof map === 'undefined' || !map || typeof L === 'undefined') return;
    const keep = new Set();
    ((d && d.bags) || []).forEach(b => {
        keep.add(b.id);
        if (pvpBagMarkers[b.id]) { pvpBagMarkers[b.id].setIcon(pvpBagIcon(b)); return; }
        pvpBagMarkers[b.id] = L.marker([b.lat, b.lng], { icon: pvpBagIcon(b), zIndexOffset: 500 }).addTo(map).on('click', () => socket.emit('bag_open', { id: b.id }));
    });
    Object.keys(pvpBagMarkers).forEach(id => { if (!keep.has(id)) { map.removeLayer(pvpBagMarkers[id]); delete pvpBagMarkers[id]; } });
    window.__pvpBags = (d && d.bags) || [];
    corpseArrowUpdate();
}
// v0.1.137: HULLAZSÁK-NYÍL – ha a saját hullazsákod nem fér bele a képbe, a térkép szélén nyíl mutat felé,
// mellette a távolság és a hátralévő idő. Rákoppintva a térkép megmutatja a karaktert és a zsákot együtt.
let corpseArrowEl = null;
function corpseBagMine() {
    const me = typeof player !== 'undefined' && player ? player.username : null;
    return (window.__pvpBags || []).find(b => b.kind === 'corpse' && b.owner === me && b.until > Date.now()) || null;
}
function corpseArrowFit() {
    const b = corpseBagMine(); if (!b || !map) return;
    const pts = [[b.lat, b.lng]]; if (typeof playerMarker !== 'undefined' && playerMarker) { const p = playerMarker.getLatLng(); pts.push([p.lat, p.lng]); }
    if (pts.length > 1) map.fitBounds(pts, { padding: [70, 70], maxZoom: 17, animate: true }); else map.setView(pts[0], 17, { animate: true });
}
function corpseArrowUpdate() {
    if (typeof map === 'undefined' || !map || typeof L === 'undefined') return;
    const b = corpseBagMine();
    if (!corpseArrowEl) {
        corpseArrowEl = document.createElement('div'); corpseArrowEl.id = 'corpse-arrow'; corpseArrowEl.className = 'sg-carrow'; corpseArrowEl.style.display = 'none';
        corpseArrowEl.innerHTML = '<i><svg viewBox="0 0 40 40" width="40" height="40" aria-hidden="true"><circle cx="20" cy="20" r="18" fill="rgba(20,16,10,.85)" stroke="#e8c35a" stroke-width="2"/><path d="M12 13 L31 20 L12 27 L16 20 Z" fill="#ffe39a"/></svg></i><b></b>';
        corpseArrowEl.onclick = (e) => { e.stopPropagation(); corpseArrowFit(); };
        map.getContainer().appendChild(corpseArrowEl);
        if (L.DomEvent) { L.DomEvent.disableClickPropagation(corpseArrowEl); L.DomEvent.disableScrollPropagation(corpseArrowEl); }
        map.on('move zoom resize', corpseArrowUpdate);
    }
    const sz = map.getSize(), pt = b ? map.latLngToContainerPoint([b.lat, b.lng]) : null;
    // a látható sáv: felül a fejléc, alul a gyorssáv és a gombok alatt nem rakjuk ki
    const bx = { l: 64, r: sz.x - 64, t: 118, btm: sz.y - 250 }; // oldalt annyi hely, hogy a felirat ne lógjon le
    if (!b || bx.btm - bx.t < 80 || (pt.x >= bx.l && pt.x <= bx.r && pt.y >= bx.t && pt.y <= bx.btm)) { corpseArrowEl.style.display = 'none'; return; }
    const cx = (bx.l + bx.r) / 2, cy = (bx.t + bx.btm) / 2, dx = pt.x - cx, dy = pt.y - cy;
    const k = Math.min(dx ? (bx.r - cx) / Math.abs(dx) : Infinity, dy ? (bx.btm - cy) / Math.abs(dy) : Infinity);
    const x = cx + dx * k, y = cy + dy * k, ang = Math.atan2(dy, dx) * 180 / Math.PI;
    let dist = b.dist;
    if (typeof playerMarker !== 'undefined' && playerMarker) dist = map.distance(playerMarker.getLatLng(), [b.lat, b.lng]);
    const km = dist >= 1000 ? (Math.round(dist / 100) / 10).toLocaleString('hu-HU') + ' km' : Math.round(dist / 10) * 10 + ' m';
    const left = Math.max(0, Math.floor((b.until - Date.now()) / 60000)), tl = left >= 60 ? `${Math.floor(left / 60)} ó ${left % 60} p` : `${left} p`;
    corpseArrowEl.style.left = x + 'px'; corpseArrowEl.style.top = y + 'px';
    corpseArrowEl.querySelector('i').style.transform = `rotate(${ang}deg)`;
    corpseArrowEl.querySelector('b').innerHTML = `HULLAZSÁK<br>${km} · ${tl}`;
    corpseArrowEl.classList.toggle('below', y < sz.y / 2);
    corpseArrowEl.style.display = 'flex';
}
setInterval(() => { try { corpseArrowUpdate(); } catch (e) { /* */ } }, 5000);
function pvpOpenNearestBag() {
    const list = (window.__pvpBags || []).slice().sort((a, b) => a.dist - b.dist);
    if (list[0]) socket.emit('bag_open', { id: list[0].id }); else { socket.emit('pvp_bags'); setTimeout(() => { const l = (window.__pvpBags || []).slice().sort((a, b) => a.dist - b.dist); if (l[0]) socket.emit('bag_open', { id: l[0].id }); }, 800); }
}
function pvpBagRender() {
    const m = document.getElementById('bag-modal'), b = document.getElementById('bag-body'), g = pvpBagView;
    if (!m || !b) return;
    if (!g) { m.classList.add('hidden'); return; }
    // v0.1.55: ugyanolyan ablak, mint a Zsákmány (épület átkutatása)
    const left = Math.max(0, Math.ceil((g.until - Date.now()) / 60000));
    const corpse = g.kind === 'corpse', guarded = corpse && g.guard;
    const sub = corpse ? (g.blessed ? 'A hullazsákod · áldás óvta' : 'A hullazsákod') : g.kind === 'hunt' ? 'Itt hagyott vadzsákmány' : g.kind === 'drop' ? `${vE(g.owner)} holmija` : `${vE(g.owner)} zsákja${g.killer ? ` · ${vE(g.killer)} győzte le` : ''}`;
    const weight = Math.round((player.weight || 0) * 10) / 10;
    const row = (icon, name, info, btn) => `<div class="flex items-center gap-3 p-2 rounded-xl bg-black/30 border border-emerald-800/60">
            <div class="inv-tile shrink-0" style="width:2.75rem">${icon}</div>
            <div class="flex-1 min-w-0"><div class="text-xs font-bold text-white truncate">${name}</div><div class="text-[10px] text-emerald-400/80 truncate">${info}</div></div>
            ${btn}</div>`;
    const take = (idx, label) => guarded ? '' : `<button onclick="socket.emit('bag_take',{id:'${vJ(g.id)}',idx:${idx}})" class="shrink-0 bg-emerald-800 hover:bg-emerald-700 border border-emerald-500/60 text-emerald-100 px-3 py-1.5 rounded-lg text-[11px] font-bold">${label || 'Elteszem'}</button>`;
    const rows = [];
    if (g.money) rows.push(row(`<img src="/images/money/${SurvivalMoney.noteFor(g.money)}.webp" alt="" style="width:100%;height:100%;object-fit:contain">`, 'Készpénz', ftx(g.money), take(-1)));
    g.items.forEach(it => {
        const item = pvpItem(it.key) || { name: it.name, weight: 0 };
        const w = Math.round((item.weight || 0) * it.count * 100) / 100;
        const carcass = item.type === 'carcass';
        rows.push(row(`${pvpTile(it.key, it.icon)}${it.count > 1 ? `<span class="tile-count">×${it.count}</span>` : ''}`, vE(item.name || it.name),
            carcass ? `${w} kg · késsel itt feldarabolhatod` : `${w} kg`,
            carcass ? `<div class="flex flex-col gap-1 shrink-0"><button onclick="socket.emit('bag_butcher',{id:'${vJ(g.id)}',idx:${it.idx}})" class="bg-amber-700 hover:bg-amber-600 border border-amber-400/60 text-amber-50 px-3 py-1.5 rounded-lg text-[11px] font-bold">Feldarabolom</button>${take(it.idx)}</div>` : take(it.idx)));
    });
    b.innerHTML = `<div class="flex justify-between items-start mb-2 border-b border-amber-500/30 pb-2">
            <div class="min-w-0 flex items-center gap-2">${corpse ? '<img src="/images/ui/corpse-bag.webp" alt="" style="width:74px;height:41px;object-fit:contain;flex-shrink:0">' : ''}<div class="min-w-0"><h2 class="text-sm font-bold text-amber-300 tracking-wider">${corpse ? 'HULLAZSÁK' : '🎒 ZSÁKMÁNY'}</h2><div class="text-[11px] text-emerald-300/80 truncate">${sub}</div></div></div>
            <button onclick="pvpBagView=null;pvpBagRender()" class="text-emerald-500 hover:text-emerald-300 text-lg font-bold">✕</button>
        </div>
        <div class="text-[10px] text-emerald-400/80 font-mono mb-2">Hely: ${player.usedInv ?? player.inventory.length}/${player.maxInv || 10} · Súly: ${weight}/${player.maxWeight || 30} kg</div>
        ${guarded ? `<div class="sg-corpse-guard"><img src="/images/enemies/${vE(g.guard.key)}.webp" alt="" onerror="this.style.display='none'"><div><b>${vE(g.guard.name)} őrzi a zsákod</b><small>Ő végzett veled. Élete: ${Math.round(g.guard.hp)} / ${Math.round(g.guard.maxHp)}. Győzd le, és a holmid újra a tiéd.</small></div></div>` : ''}
        <div class="flex flex-col gap-2 overflow-y-auto pr-1">${rows.join('') || '<div class="text-xs text-emerald-400/70">Üres.</div>'}</div>
        <div class="text-[10px] text-amber-300/80 mt-2 text-center">${corpse ? `Még kb. ${left >= 90 ? Math.round(left / 6) / 10 + ' óráig' : left + ' percig'} marad itt. Csak te veheted fel.` : `Még kb. ${left} percig marad itt, de bárki elviheti!`}</div>
        <div class="flex gap-2 mt-3">
            ${guarded ? `<button onclick="socket.emit('corpse_fight',{id:'${vJ(g.id)}'});pvpBagView=null;pvpBagRender()" class="flex-1 bg-red-800 hover:bg-red-700 border border-red-500/60 text-white py-2.5 rounded-lg text-xs font-bold">Megküzdök vele</button>` : `<button onclick="socket.emit('bag_take',{id:'${vJ(g.id)}',idx:'all'})" class="flex-1 bg-emerald-700 hover:bg-emerald-600 text-white py-2.5 rounded-lg text-xs font-bold">Mindet elteszem</button>`}
            <button onclick="pvpBagView=null;pvpBagRender()" class="flex-1 bg-gray-800 hover:bg-gray-700 text-gray-200 py-2.5 rounded-lg text-xs font-bold">Otthagyom</button>
        </div>`;
    m.classList.remove('hidden');
}

// ---------- lövéshang ----------
function pvpGunshot(g) {
    if (typeof showToast === 'function') showToast(`Lövéseket hallasz ${g.dir}, kb. ${g.dist} m-re!`);
    if (typeof playSound === 'function') try { playSound('hit'); } catch (e) { /* */ }
    if (typeof map === 'undefined' || !map || typeof L === 'undefined') return;
    const c = L.circle([g.lat, g.lng], { radius: 70, color: '#c2402f', weight: 2, dashArray: '6 5', fillColor: '#c2402f', fillOpacity: 0.12, className: 'sg-shot-ring' }).addTo(map);
    const mk = L.marker([g.lat, g.lng], { icon: L.divIcon({ className: 'custom-icon', html: '<div class="sg-shot-mk"><img src="/images/ui/pvp-crosshair.svg" alt=""></div>', iconSize: [30, 30], iconAnchor: [15, 15] }), interactive: false }).addTo(map);
    pvpShotMarks.push(c, mk);
    setTimeout(() => { [c, mk].forEach(x => { try { map.removeLayer(x); } catch (e) { /* */ } }); }, 60000);
}

// ---------- események ----------
socket.on('pvp_state', (d) => {
    if (!d) return;
    const fresh = !pvpState || pvpState.id !== d.id;
    if (fresh) { pvpPicked = []; pvpLastLogN = 0; if (d.role === 'defender' && navigator.vibrate) try { navigator.vibrate([200, 80, 200]); } catch (e) { /* */ } }
    pvpLastLogN = d.log.length;
    if (d.phase !== 'pick') pvpPicked = [];
    const prev = pvpState; pvpState = d; pvpRender(prev);
});
socket.on('pvp_result', (d) => { if (d && d.message && typeof showToast === 'function') showToast((d.success ? '' : '⚠️ ') + d.message); if (d && !d.success && PVB) PVB.setBusy(false); });
socket.on('pvp_gunshot', pvpGunshot);
socket.on('pvp_bags', pvpShowBags);
socket.on('bag_view', (g) => { pvpBagView = g; pvpBagRender(); });
socket.on('connect', () => setTimeout(() => socket.emit('pvp_bags'), 2500));
setInterval(() => { if (typeof socket !== 'undefined' && socket.connected && player && player.username) socket.emit('pvp_bags'); }, 30000);
