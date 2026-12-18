// raid-ui.js – MENEDÉK-BETÖRÉS a kliensen (v0.1.213): idegen menedék lapja (bontás, robbantás, belépés),
// a feltört menedék tárolói, a saját menedék kára, javítása és naplója, és a riasztó értesítése.
let raidCur = null;   // az épp nézett idegen menedék tulajdonosa
let raidState = {};   // tulajdonos -> állapot a szervertől
const raidEsc = (x) => String(x == null ? '' : x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const raidName = (k) => (itemDatabase[k] ? itemDatabase[k].name : k);

// ---- idegen menedék lapja ----
function raidForeignHtml(sh) {
    raidCur = sh.owner;
    socket.emit('raid_info', { owner: sh.owner });
    return `<div id="raid-box">${raidBoxInner(sh.owner, { hp: sh.hp, max: sh.maxHp || sh.hp, time: SurvivalRaid.isRaidTime(Date.now()) })}</div>`;
}
function raidBlasts() {
    const inv = (player && player.inventory) || [];
    return Object.keys(SurvivalRaid.BLASTS).filter(k => inv.some(s => s.key === k && s.count > 0));
}
function raidBoxInner(owner, st) {
    const max = Math.max(1, st.max || 1), pct = Math.round(100 * Math.max(0, st.hp || 0) / max);
    const bar = `<div style="margin:8px 0 4px;height:8px;border-radius:6px;background:#2a2d20;overflow:hidden"><div style="height:100%;width:${pct}%;background:${pct > 50 ? '#8aa83e' : pct > 20 ? '#d49a2a' : '#c0392b'}"></div></div>
        <div class="mono" style="font-size:12px;color:#c9c2a8">SZERKEZETI PONT: ${Math.max(0, st.hp || 0)} / ${max}</div>`;
    if (!st.time) return `${bar}<div class="sg-tip sg-sh-note">Betörni szombaton és vasárnap 11:00–18:00 között lehet. A falat és a barikádot kell lebontani hozzá, utána bármit kivihetsz, ami a táskádba fér.</div>`;
    if (st.done) return `${bar}<div class="sg-tip sg-sh-note">Ezt a menedéket ezen a hétvégén már feltörték.</div>`;
    if (st.open) return `${bar}<div class="sg-sh-note" style="color:#f5c45a"><b>A fal leomlott!</b> Még ${Math.max(0, Math.ceil((st.openUntil - Date.now()) / 60000))} percig bemehetsz.</div>
        <button class="sg-sh-btn" style="width:100%;margin-top:8px;background:#7a1f12" onclick="socket.emit('raid_view',{owner:'${raidEsc(owner)}'})">BEMEGYEK</button>`;
    const blasts = raidBlasts().map(k => `<button class="sg-sh-btn" style="flex:1;min-width:120px" onclick="raidBlast('${k}')">💥 ${raidEsc(raidName(k))}</button>`).join('');
    return `${bar}<div class="sg-sh-note">Állj a menedék mellé, és bontsd le a falat. Bontószerszámmal (bontókalapács, csákány, balta, feszítővas) gyorsabb, robbanóanyaggal egy csapásra sokat bont.${st.alarm ? ' <b>Riasztó van felszerelve:</b> a tulajdonos azonnal értesül.' : ''}</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px"><button id="raid-hit-btn" class="sg-sh-btn" style="flex:2;min-width:140px;background:#7a1f12" onclick="raidHit()">🔨 BONTÁS</button>${blasts}</div>`;
}
function raidRender() { const el = document.getElementById('raid-box'); if (el && raidCur && raidState[raidCur]) el.innerHTML = raidBoxInner(raidCur, raidState[raidCur]); }
let raidCool = 0;
function raidHit() {
    if (!raidCur) return;
    if (Date.now() < raidCool) return;
    raidCool = Date.now() + SurvivalRaid.HIT_MS;
    socket.emit('raid_hit', { owner: raidCur });
    const b = document.getElementById('raid-hit-btn');
    if (b) { b.disabled = true; let left = Math.ceil(SurvivalRaid.HIT_MS / 1000); b.textContent = `🔨 ${left}`; const iv = setInterval(() => { left--; const bb = document.getElementById('raid-hit-btn'); if (!bb) return clearInterval(iv); if (left <= 0) { clearInterval(iv); bb.disabled = false; bb.textContent = '🔨 BONTÁS'; } else bb.textContent = `🔨 ${left}`; }, 1000); }
}
function raidBlast(k) {
    if (!raidCur) return;
    if (!confirm(`Felrobbantod: ${raidName(k)}? Elfogy.`)) return;
    socket.emit('raid_blast', { owner: raidCur, item: k });
}
socket.on('raid_state', (st) => { if (!st || !st.owner) return; raidState[st.owner] = st; raidRender(); });
socket.on('raid_result', (r) => {
    if (!r) return;
    if (r.message) { if (typeof showToast === 'function') showToast(r.message); if (typeof logMessage === 'function') logMessage(r.message); }
    if (r.state && r.state.owner) { raidState[r.state.owner] = r.state; raidRender(); }
});

// ---- a feltört menedék tárolói ----
let raidLoot = null;
socket.on('raid_loot', (d) => { raidLoot = d; raidLootRender(); });
function raidLootRender() {
    const d = raidLoot; if (!d) return;
    let m = document.getElementById('raid-loot-modal');
    if (!m) { m = document.createElement('div'); m.id = 'raid-loot-modal'; document.body.appendChild(m); }
    m.style.cssText = 'position:fixed;inset:0;z-index:3500;display:flex;align-items:center;justify-content:center;padding:14px;background:rgba(6,8,4,.88)';
    const left = Math.max(0, Math.ceil((d.until - Date.now()) / 60000));
    const sect = Object.entries(d.lists || {}).filter(([, l]) => l.length).map(([bin, l]) => `<div class="sg-sh-sect"><span>${raidEsc(bin === 'stash' ? 'RAKTÁR' : String(d.bins[bin] || bin).toUpperCase())}</span><span></span></div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(64px,1fr));gap:6px">${l.map((s, i) => {
            const it = itemDatabase[s.key] || { name: s.key, icon: '📦' };
            return `<button title="${raidEsc(it.name)}" onclick="raidTake('${bin}',${i},'${raidEsc(s.key)}')" style="position:relative;background:#22261a;border:1px solid #4a5230;border-radius:8px;padding:4px;aspect-ratio:1">${typeof itemIconHtml === 'function' ? itemIconHtml(it, 'w-full h-full') : raidEsc(it.icon)}${s.count > 1 ? `<span style="position:absolute;right:4px;bottom:2px;font:700 11px monospace;color:#fff;text-shadow:0 1px 2px #000">${s.count}</span>` : ''}</button>`;
        }).join('')}</div>`).join('') || '<p style="color:#c9c2a8">Üres. Valaki már mindent elvitt.</p>';
    m.innerHTML = `<div style="max-width:520px;width:100%;max-height:86vh;overflow:auto;background:#1d2015;border:2px solid #7a1f12;border-radius:16px;padding:16px;color:#e9e3cf">
        <div style="display:flex;justify-content:space-between;align-items:center"><b style="font:800 17px var(--sg-font,sans-serif);color:#f5c45a">${raidEsc(d.owner)} MENEDÉKE</b><button onclick="raidLootClose()" style="font-size:22px;color:#e9e3cf">✕</button></div>
        <p style="margin:6px 0 10px;font-size:13px;color:#c9c2a8">Koppints egy tárgyra, és viszed (amennyi elfér nálad). Még ${left} percig vagy bent.</p>${sect}</div>`;
}
function raidLootClose() { raidLoot = null; const m = document.getElementById('raid-loot-modal'); if (m) m.remove(); }
function raidTake(bin, i, key) { if (raidLoot) socket.emit('raid_take', { owner: raidLoot.owner, bin, index: i, key }); }

// ---- a saját menedék: kár, javítás, napló ----
function raidOwnHtml(sh, near) {
    const max = SurvivalShelter.structureHp(sh), cur = SurvivalRaid.curHp(sh, SurvivalShelter), dmg = Math.max(0, max - cur);
    const req = SurvivalRaid.repairReq(sh);
    const log = (sh.raidLog || []).slice(-8).reverse().map(x => {
        const when = new Date(x.t).toLocaleString('hu-HU', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
        const items = (x.items || []).map(([k, n]) => `${n > 1 ? n + ' ' : ''}${raidEsc(raidName(k))}`).join(', ');
        return `<div style="font-size:12px;padding:4px 0;border-bottom:1px solid #2f3324"><span class="mono" style="color:#a7a28f">${when}</span> <b>${raidEsc(x.by)}</b> ${x.a === 'breach' ? 'feltörte a menedékedet' : `betört, és elvitte: ${items || '–'}`}</div>`;
    }).join('');
    return `<div class="sg-sh-note"><b>BETÖRÉS:</b> szombaton és vasárnap 11:00–18:00 között betörhetnek hozzád: a falat és a barikádot kell lebontaniuk, utána bármit elvihetnek a raktárból, ami a táskájukba fér. Hétvégénként egyszer törhetik fel a menedékedet. A <b>Riasztó</b> azonnal szól, ha betörnek.</div>
        ${dmg ? `<div class="sg-sh-note" style="color:#f0a35a"><b>SÉRÜLÉS:</b> ${dmg} pont hiányzik. Egy javítás +${SurvivalRaid.REPAIR_STEP} pontot ad, kell hozzá: ${Object.entries(req).map(([k, n]) => `${n} ${raidEsc(raidName(k))}`).join(', ')}.</div>
            <button class="sg-sh-btn" style="width:100%;margin:6px 0" ${near ? '' : 'disabled'} onclick="socket.emit('raid_repair')">🔧 JAVÍTÁS${near ? '' : ' (menj a menedékhez)'}</button>` : ''}
        ${Date.now() - raidAlertAt < 5 * 60000 ? `<button class="sg-sh-btn" style="width:100%;margin:6px 0;background:#7a1f12" onclick="socket.emit('raid_defend')">⚔ VÉDEKEZEM: megtámadom a betörőt</button>` : ''}
        ${log ? `<div class="sg-sh-sect"><span>BETÖRÉSEK NAPLÓJA</span><span></span></div>${log}` : ''}`;
}

// ---- riasztó: ha betörnek ----
let raidAlertAt = 0;
function raidBanner(text) {
    let b = document.getElementById('raid-banner');
    if (!b) { b = document.createElement('div'); b.id = 'raid-banner'; document.body.appendChild(b); }
    b.style.cssText = 'position:fixed;left:10px;right:10px;top:calc(var(--sg-safe-t, 0px) + 10px);z-index:3400;background:#7a1f12;border:2px solid #f5b83d;border-radius:12px;padding:10px 12px;color:#fff;box-shadow:0 6px 20px #000a;font:600 14px var(--sg-font,sans-serif)';
    b.innerHTML = `<div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><b>🚨 ${raidEsc(text)}</b><button onclick="document.getElementById('raid-banner').remove()" style="color:#fff;font-size:18px">✕</button></div>
        <div style="display:flex;gap:6px;margin-top:8px"><button class="sg-sh-btn" style="flex:1;background:#b45309" onclick="socket.emit('raid_defend')">⚔ VÉDEKEZEM</button><button class="sg-sh-btn" style="flex:1" onclick="document.getElementById('raid-banner').remove();if(typeof openShelterModal==='function')openShelterModal()">MENEDÉK</button></div>
        <div style="font-size:11px;opacity:.85;margin-top:6px">A VÉDEKEZEM a menedékednél állva megtámadja a betörőt. Közben a raktárból is kimenekítheted a holmidat.</div>`;
    clearTimeout(raidBanner.t); raidBanner.t = setTimeout(() => { const x = document.getElementById('raid-banner'); if (x) x.remove(); }, 3 * 60000);
}
socket.on('raid_alert', (d) => {
    if (!d) return;
    raidAlertAt = Date.now();
    if (!/Feltörték/.test(d.text)) raidBanner(d.text);
    if (typeof showToast === 'function') showToast('🚨 ' + d.text);
    if (typeof logMessage === 'function') logMessage('🚨 ' + d.text);
    if (typeof playSound === 'function') { try { playSound('alarm'); } catch (e) { } }
    try { if (navigator.vibrate) navigator.vibrate([300, 150, 300, 150, 600]); } catch (e) { }
});

// ---- ha megépült a riasztó: kérjük meg, hogy kapcsolja be az értesítéseket (különben nem ér semmit, ha nincs a játékban) ----
let raidAlarmPrev = null;
socket.on('player_state', (data) => {
    const p = data && data.player; if (!p) return;
    const lv = (p.shelter && p.shelter.levels && p.shelter.levels.alarm) || 0;
    if (raidAlarmPrev === 0 && lv >= 1) setTimeout(raidAlarmPushAsk, 1500);
    raidAlarmPrev = lv;
});
async function raidAlarmPushAsk() {
    try {
        if (typeof pushCurrent === 'function' && await pushCurrent()) { if (typeof showToast === 'function') showToast('🚨 A riasztó kész: ha betörnek hozzád, értesítést kapsz.'); return; }
        const d = document.createElement('div'); d.className = 'sg-push-ask'; d.id = 'sg-push-ask';
        const can = typeof pushSupported === 'function' && pushSupported() && window.Notification && Notification.permission !== 'denied';
        d.innerHTML = `<b>🚨 Kész a riasztó!</b><span>${can ? 'Csak akkor tud szólni, ha a telefonodon be vannak kapcsolva a Survival GO értesítései. Kapcsold be most!' : 'Az értesítések le vannak tiltva ebben a böngészőben. Engedélyezd a telefon beállításaiban (Értesítések → Survival GO / böngésző), különben a riasztó nem tud szólni.'}</span>
            <div>${can ? '<button class="yes">BEKAPCSOLOM</button>' : ''}<button class="no">${can ? 'KÉSŐBB' : 'RENDBEN'}</button></div>`;
        const y = d.querySelector('.yes'); if (y) y.onclick = () => { d.remove(); if (typeof pushEnable === 'function') pushEnable(); };
        d.querySelector('.no').onclick = () => d.remove();
        document.body.appendChild(d);
    } catch (e) { /* */ }
}
