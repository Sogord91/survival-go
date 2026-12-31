// winterend-ui.js
// v0.2: A FAGYOS CSEND VÉGE – Beváltó ablak (jan. 7–14.: ládák a megmaradt pörgetésekért, ingyenes ládák a dobogós fák díszítőinek)
// és az emlékfa a térképen („Az Ország Fája 2026”: egyszer ajándékot ad a látogatónak).
let wexState = null, memorial = null, memorialMarker = null;
const wE = (s) => (typeof escapeAttr === 'function' ? escapeAttr(String(s)) : String(s));

function wexModal() {
    let m = document.getElementById('wex-modal');
    if (!m) {
        m = document.createElement('div');
        m.id = 'wex-modal';
        m.className = 'fixed inset-0 modal hidden flex items-center justify-center p-3 z-[3150]';
        m.onclick = (e) => { if (e.target === m) m.classList.add('hidden'); };
        m.innerHTML = `<div class="hud-panel w-full max-w-md rounded-2xl p-4 clipped-panel shadow-2xl sg-adv-panel flex flex-col" style="max-height:92vh">
            <div class="sg-fc-banner"><div><div class="sg-adv-h" id="wex-h">❄ FAGYOS CSEND · BEVÁLTÓ</div><div class="sg-adv-sub" id="wex-sub"></div></div>
            <button onclick="document.getElementById('wex-modal').classList.add('hidden')" class="sg-fc-x">✕</button></div>
            <div id="wex-body" style="overflow-y:auto"></div></div>`;
        document.body.appendChild(m);
        const st = document.createElement('style'); st.textContent = '#wex-modal .wex-ic img{width:44px!important;height:44px!important;object-fit:contain}'; document.head.appendChild(st);
    }
    return m;
}
const wexDate = (k) => { const [, mo, d] = String(k).split('-'); return `${['', 'jan.', 'febr.', 'márc.', 'ápr.', 'máj.', 'jún.', 'júl.', 'aug.', 'szept.', 'okt.', 'nov.', 'dec.'][Number(mo)]} ${Number(d)}.`; };
function podiumHtml(pod) {
    if (!pod || !pod.length) return '';
    return `<div class="sg-tr-sec" style="margin-top:12px"><b style="color:#f0d68a;letter-spacing:1px">AZ ORSZÁG LEGSZEBB FÁI</b>
        ${pod.map(t => `<div style="display:flex;justify-content:space-between;padding:6px 2px;border-bottom:1px dashed rgba(240,214,138,.25)"><span><b>${t.rank}.</b> ${wE(t.name)}</span><span>${t.points} pont</span></div>`).join('')}
        <small style="display:block;color:#a7a28f;margin-top:4px">A dobogós fák díszítői (legalább 5 ponttal) 3 / 2 / 1 ingyenes ládát és pénzt kaptak. Az első fa egész évben a térképen marad.</small></div>`;
}
function renderWex() {
    const s = wexState; if (!s) return;
    const m = wexModal();
    document.getElementById('wex-sub').textContent = s.open ? `NYITVA ${wexDate(s.to)} ESTIG` : 'ZÁRVA';
    const body = document.getElementById('wex-body');
    const row = (c) => {
        const can = s.spins >= c.cost;
        return `<div style="display:flex;align-items:center;gap:8px;padding:8px;margin:6px 0;border-radius:10px;background:rgba(0,0,0,.35);border:1px solid rgba(240,214,138,.25)">
            <span class="wex-ic" style="width:44px;height:44px;flex:none;display:block;overflow:hidden">${typeof itemIconHtml === 'function' && typeof itemDatabase !== 'undefined' && itemDatabase[c.key] ? itemIconHtml(itemDatabase[c.key], 'w-11 h-11') : ''}</span>
            <b style="flex:1;font-size:13px">${wE(c.name)}<small style="display:block;color:#a7a28f;font-weight:600">${c.cost} pörgetés</small></b>
            ${s.free ? `<button style="background:linear-gradient(#6a5422,#4a3a14);border:1px solid #c9a24a;color:#eef6c8;border-radius:8px;font:800 11px var(--sg-font,sans-serif);letter-spacing:.5px;padding:8px 9px" onclick="socket.emit('winter_exchange',{key:'${c.key}',free:true})">INGYEN</button>` : ''}
            <button style="background:linear-gradient(#4f5a2e,#353d1c);border:1px solid #7a8a44;color:#eef6c8;border-radius:8px;font:800 11px var(--sg-font,sans-serif);letter-spacing:.5px;padding:8px 9px;${can ? '' : 'opacity:.4'}" ${can && s.open ? '' : 'disabled'} onclick="socket.emit('winter_exchange',{key:'${c.key}'})">BEVÁLTOM</button></div>`;
    };
    body.innerHTML = s.open ? `
        <div class="sg-pv-note">Véget ért a Fagyos Csend. A megmaradt pörgetéseidért ládát választhatsz. Ami ${wexDate(s.to)} után is megmarad, az magától pénz lesz: pörgetésenként ${(s.ft * 100).toLocaleString('hu-HU')} Ft.</div>
        <div style="display:flex;gap:8px;margin:10px 0"><div class="sg-tr-sec" style="flex:1;text-align:center"><b style="font-size:20px;color:#f0d68a">${s.spins}</b><small style="display:block">pörgetés</small></div>
        ${s.free ? `<div class="sg-tr-sec" style="flex:1;text-align:center"><b style="font-size:20px;color:#b9d07a">${s.free}</b><small style="display:block">ingyenes láda</small></div>` : ''}</div>
        ${s.crates.map(row).join('')}
        <small style="display:block;color:#a7a28f;margin-top:6px">A fel nem akasztott díszek nálad maradnak: jövő decemberben felakaszthatod őket.</small>
        ${podiumHtml(s.podium)}`
        : `<div class="sg-pv-note">A Beváltó ${wexDate(s.from)} és ${wexDate(s.to)} között van nyitva.</div>${podiumHtml(s.podium)}`;
    m.classList.remove('hidden');
}
function openWinterExchange() { socket.emit('winter_ex_state'); wexWant = true; }
let wexWant = false;
socket.on('winter_ex_state', (s) => {
    wexState = s;
    if (!s) return;
    const has = s.open && (s.spins > 0 || s.free > 0);
    let shown = ''; try { shown = localStorage.getItem('sg-wex-day') || ''; } catch (e) { /* */ }
    const today = new Date().toISOString().slice(0, 10);
    const m = document.getElementById('wex-modal');
    if (wexWant || (m && !m.classList.contains('hidden')) || (has && shown !== today)) {
        wexWant = false;
        try { localStorage.setItem('sg-wex-day', today); } catch (e) { /* */ }
        renderWex();
    }
});
socket.on('winter_ex_result', (d) => { if (d && d.message) { if (typeof showToast === 'function') showToast(d.message); else logMessage(d.message); } });

// ---- emlékfa a térképen ----
function drawMemorial(tries) {
    if (!memorial) { if (memorialMarker && typeof map !== 'undefined' && map) { map.removeLayer(memorialMarker); memorialMarker = null; } return; }
    if (typeof map === 'undefined' || !map || typeof L === 'undefined') { if ((tries || 0) < 30) setTimeout(() => drawMemorial((tries || 0) + 1), 1000); return; }
    if (memorialMarker) return;
    const html = `<div class="sg-tree-mk st2"><img class="sg-tree-mk-img" src="/images/winter/tree_2.webp" alt="" onerror="this.outerHTML='<span class=&quot;sg-tree-mk-img sg-tree-emoji st2&quot;>🎄</span>'"><span>Az Ország Fája ${memorial.year}</span></div>`;
    memorialMarker = L.marker([memorial.lat, memorial.lng], { icon: L.divIcon({ className: 'sg-tree-icon', html, iconSize: [64, 74], iconAnchor: [32, 66] }), zIndexOffset: 420 }).addTo(map);
    memorialMarker.on('click', openMemorial);
}
function openMemorial() {
    if (!memorial) return;
    const m = wexModal();
    document.getElementById('wex-h').textContent = `❄ AZ ORSZÁG FÁJA ${memorial.year}`;
    document.getElementById('wex-sub').textContent = memorial.name.toUpperCase();
    const got = player && player.winter && player.winter.memGift === memorial.year;
    const mine = player && (memorial.top || []).some(x => x.name === player.username);
    document.getElementById('wex-body').innerHTML = `
        <div style="text-align:center;margin:6px 0"><img src="/images/winter/tree_2.webp" alt="" style="height:110px" onerror="this.style.display='none'"></div>
        <div class="sg-pv-note">A ${memorial.year}-es Fagyos Csend alatt ennek a fának gyűjtötték a legtöbb díszt az országban (${memorial.points} pont). Egész évben itt áll.</div>
        <div class="sg-tr-sec" style="margin-top:10px"><b style="color:#f0d68a;letter-spacing:1px">A LEGTÖBBET DÍSZÍTŐK</b>
        ${(memorial.top || []).map((x, i) => `<div style="display:flex;justify-content:space-between;padding:4px 2px"><span>${i + 1}. ${wE(x.name)}</span><span>${x.points} pont</span></div>`).join('')}</div>
        ${got ? '<div class="sg-pv-note" style="margin-top:10px">Ettől a fától már kaptál ajándékot.</div>'
            : mine ? '<div class="sg-pv-note" style="margin-top:10px">Te is díszítetted ezt a fát: a jutalmadat már megkaptad. Az ajándék a látogatóknak jár.</div>'
            : `<button style="background:linear-gradient(#4f5a2e,#353d1c);border:1px solid #7a8a44;color:#eef6c8;border-radius:8px;font:800 11px var(--sg-font,sans-serif);letter-spacing:.5px;padding:8px 9px;width:100%;margin-top:10px;padding:11px;font-size:13px" onclick="socket.emit('memorial_gift')">AJÁNDÉK A FÁTÓL <small style="display:block;font-weight:600">fejenként egyszer, ${memorial.range || 60} m-en belül</small></button>`}`;
    m.classList.remove('hidden');
}
socket.on('memorial', (d) => { memorial = d || null; drawMemorial(0); });
socket.on('connect', () => setTimeout(() => { socket.emit('memorial_get'); socket.emit('winter_ex_state'); }, 4000));
