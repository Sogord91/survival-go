// partners-ui.js – PARTNERHELYEK ÉS KUPONOK (v0.1.51)
// A partner a térképen a saját logójával látszik, körülötte halvány kör (biztonságos zóna).
// Koppintásra egy kis ablak: leírás, nyitvatartás, átkutatás. A talált kuponok: Menü → Kuponjaim.
let SG_PARTNERS = new Map();   // virtuális épület-azonosító -> partner
let partnerZoneLayers = [];

(function () {
    const css = `
    .sg-poi-partner { padding: 0; overflow: hidden; background: #1d2015; }
    .sg-poi-partner img { width: 100%; height: 100%; object-fit: cover; border-radius: 50%; display: block; }
    .sg-poi-partner.sg-poi-dim img { filter: grayscale(.8) brightness(.6); }
    .sg-partner-card { width: min(360px, 92vw); padding: 18px 16px 14px; text-align: center; background: #262a1c; border: 2px solid var(--sg-gold, #d9c58a); box-shadow: 0 0 0 4px #15170f, 0 18px 40px rgba(0,0,0,.7); max-height: 88vh; overflow-y: auto; }
    .sg-partner-card .pl { width: 84px; height: 84px; object-fit: contain; border-radius: 14px; border: 2px solid var(--sg-gold, #d9c58a); background: #1d2015; }
    .sg-partner-card b.t { display: block; margin-top: 8px; font: 900 18px var(--sg-font, sans-serif); letter-spacing: .08em; color: var(--sg-gold, #d9c58a); }
    .sg-partner-card small { display: block; color: #8f8a7a; font: 600 12px var(--sg-font, sans-serif); }
    .sg-partner-card p { margin: 10px 0; font: 500 13px/1.45 var(--sg-font, sans-serif); color: #cfc9b6; }
    .sg-partner-card .zone { font-size: 12px; color: #9fd08a; }
    .sg-partner-btn { display: block; width: 100%; margin-top: 8px; padding: 11px; font: 800 13px var(--sg-font, sans-serif); letter-spacing: .1em; border: 1px solid #6a6f4c; background: #3a4028; color: #e8e3d0; border-radius: 10px; cursor: pointer; }
    .sg-partner-btn.go { background: #4f6b2c; border-color: #8fbf5a; }
    .sg-partner-btn.ghost { background: transparent; color: #8f8a7a; }
    .sg-coupon { margin-top: 10px; padding: 12px; border: 2px dashed var(--sg-gold, #d9c58a); border-radius: 12px; background: #1d2015; text-align: left; position: relative; }
    .sg-coupon.used, .sg-coupon.expired { opacity: .5; border-style: solid; border-color: #4a4f36; }
    .sg-coupon .head { display: flex; gap: 10px; align-items: center; }
    .sg-coupon .head img { width: 40px; height: 40px; object-fit: contain; border-radius: 8px; background: #262a1c; }
    .sg-coupon .head b { font: 800 14px var(--sg-font, sans-serif); color: #e8e3d0; }
    .sg-coupon .txt { margin: 8px 0 4px; font: 700 16px var(--sg-font, sans-serif); color: var(--sg-gold, #d9c58a); }
    .sg-coupon .code { font: 800 26px/1.1 ui-monospace, Menlo, Consolas, monospace; letter-spacing: .22em; text-align: center; margin: 8px 0; color: #fff; }
    .sg-coupon .live { text-align: center; font: 700 13px ui-monospace, Menlo, monospace; color: #9fd08a; }
    .sg-coupon .live i { display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: #6fc05a; margin-right: 6px; animation: sgCpPulse 1s infinite; }
    .sg-coupon .meta { font: 600 11px var(--sg-font, sans-serif); color: #8f8a7a; text-align: center; }
    .sg-coupon .stamp { position: absolute; right: 10px; top: 10px; font: 900 13px var(--sg-font, sans-serif); letter-spacing: .1em; color: #e0703a; border: 2px solid #e0703a; padding: 2px 6px; transform: rotate(8deg); }
    @keyframes sgCpPulse { 50% { opacity: .25; } }`;
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

    const modal = document.createElement('div');
    modal.id = 'partner-modal';
    modal.className = 'fixed inset-0 modal hidden flex items-center justify-center p-4 z-[3500]';
    modal.innerHTML = '<div class="sg-partner-card" id="partner-body"></div>';
    modal.addEventListener('click', (e) => { if (e.target === modal) partnerClose(); });
    document.body.appendChild(modal);
})();

function partnerEsc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function partnerClose() { const m = document.getElementById('partner-modal'); if (m) m.classList.add('hidden'); partnerStopClock(); partnerOpenBid = null; }
function partnerShow(html) { document.getElementById('partner-body').innerHTML = html; document.getElementById('partner-modal').classList.remove('hidden'); }

// ---------- adatok a szervertől ----------
socket.on('connect', () => setTimeout(() => socket.emit('partners_req'), 1200));
socket.on('partners_data', (d) => {
    if (!d) return;
    // a partner tárgyai a közös tárgyadatbázisba (név, kép, hatás)
    if (d.items && typeof itemDatabase !== 'undefined') {
        Object.assign(itemDatabase, d.items);
        if (typeof sgItemKeyOf !== 'undefined') sgItemKeyOf = null; // a tárgy -> kulcs térképet újra kell építeni
    }
    SG_PARTNERS = new Map((d.partners || []).map(p => [p.bid, p]));
    partnerDrawZones();
    // a már kirajzolt partnerhely-jelölők ikonja a logóra cserélődik
    if (typeof markerById !== 'undefined') markerById.forEach(obj => { if (obj.type === 'Partnerhely') obj.marker.setIcon(buildingMarkerIcon(obj, obj.state)); });
});

function partnerDrawZones() {
    if (typeof map === 'undefined' || !map || typeof L === 'undefined') { setTimeout(partnerDrawZones, 1500); return; }
    partnerZoneLayers.forEach(l => { try { map.removeLayer(l); } catch (e) { /* */ } });
    partnerZoneLayers = [];
    SG_PARTNERS.forEach(p => {
        const c = L.circle([p.lat, p.lng], { radius: p.r, color: '#e8c35a', weight: 1.5, dashArray: '4 6', fillColor: '#e8c35a', fillOpacity: 0.07, interactive: false }).addTo(map);
        partnerZoneLayers.push(c);
    });
}

// a map.js hívja: a partnerhely jelölője a partner logója
function partnerMarkerIcon(bData, state) {
    const p = SG_PARTNERS.get(bData.id);
    if (!p || !p.logo || typeof L === 'undefined') return null;
    const dim = state === 'locked' ? ' sg-poi-dim' : '';
    const html = `<div class="sg-poi sg-poi-partner${dim}" style="--ring:#e8c35a;width:42px;height:42px" data-noicon><img src="${partnerEsc(p.logo)}" alt=""></div>`;
    return L.divIcon({ className: 'custom-icon', html, iconSize: [42, 42], iconAnchor: [21, 21] });
}

// a map.js hívja koppintáskor: előbb a partner ablaka, onnan indul az átkutatás
function partnerOpen(b) {
    const p = SG_PARTNERS.get(b.id);
    if (!p) return false;
    const logo = p.logo ? `<img class="pl" src="${partnerEsc(p.logo)}" alt="">` : '';
    partnerShow(`${logo}<b class="t">${partnerEsc(p.name).toUpperCase()}</b>${p.city ? `<small>${partnerEsc(p.city)}</small>` : ''}
        ${p.desc ? `<p>${partnerEsc(p.desc)}</p>` : ''}
        ${p.hours ? `<p><b>Nyitvatartás:</b> ${partnerEsc(p.hours)}</p>` : ''}
        <p class="zone">Partnerhely: itt csak a hely saját ételei és italai találhatók${p.coupon ? ', és néha kupon is, ami a pultnál beváltható' : ''}. A ${p.r} méteres körön belül biztonságban vagy: nincs mutánstámadás és nincs PvP.</p>
        <div id="partner-left"></div>
        <button class="sg-partner-btn go" id="partner-go">ÁTKUTATOM</button>
        ${p.coupon ? '<button class="sg-partner-btn" onclick="partnerCoupons()">KUPONJAIM</button>' : ''}
        <button class="sg-partner-btn ghost" onclick="partnerClose()">BEZÁRÁS</button>`);
    partnerOpenBid = b.id;
    socket.emit('partner_left_req', { buildingId: b.id });
    document.getElementById('partner-go').onclick = () => {
        partnerClose();
        b._partnerGo = true;
        try { interactWithBuilding(b); } finally { b._partnerGo = false; }
    };
    return true;
}

// ---------- ami nem fért el: csak a játékosnak vár a helyen ----------
let partnerOpenBid = null;
socket.on('partner_left', (d) => {
    if (!d || d.buildingId !== partnerOpenBid) return;
    const box = document.getElementById('partner-left'); if (!box) return;
    const items = d.items || [];
    if (!items.length) { box.innerHTML = ''; return; }
    const name = (k) => (typeof itemDatabase !== 'undefined' && itemDatabase[k] && itemDatabase[k].name) || k;
    box.innerHTML = `<p class="zone" style="color:#e8c35a"><b>Itt vár rád (nem fért el):</b> ${items.map(it => `${it.count > 1 ? it.count + '× ' : ''}${partnerEsc(name(it.key))}`).join(', ')}</p>
        <button class="sg-partner-btn" onclick="socket.emit('partner_left_take', { buildingId: partnerOpenBid })">ELVESZEM</button>`;
});
socket.on('partner_left_result', (d) => {
    if (!d) return;
    if (typeof logMessage === 'function') logMessage(d.message || '');
    else if (typeof showToast === 'function') showToast(d.message || '');
});

// ---------- kuponok ----------
let partnerCouponList = [], partnerClockTimer = null, partnerClockSkew = 0;
function partnerStopClock() { if (partnerClockTimer) { clearInterval(partnerClockTimer); partnerClockTimer = null; } }
function partnerCoupons() {
    partnerShow('<b class="t">KUPONJAIM</b><p>Betöltés…</p>');
    socket.emit('coupons_req');
}
socket.on('coupons_data', (d) => {
    partnerCouponList = (d && d.coupons) || [];
    partnerClockSkew = d && d.now ? d.now - Date.now() : 0;
    const m = document.getElementById('partner-modal');
    if (!m || m.classList.contains('hidden')) return;
    partnerRenderCoupons();
});
function partnerRenderCoupons() {
    const now = Date.now() + partnerClockSkew;
    const fmt = (t) => new Date(t).toLocaleString('hu-HU', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    const list = partnerCouponList.map(c => {
        const state = c.used ? 'used' : c.exp <= now ? 'expired' : 'ok';
        const logo = c.logo ? `<img src="${partnerEsc(c.logo)}" alt="">` : '';
        return `<div class="sg-coupon ${state === 'ok' ? '' : state}">
            ${state === 'used' ? '<span class="stamp">BEVÁLTVA</span>' : state === 'expired' ? '<span class="stamp">LEJÁRT</span>' : ''}
            <div class="head">${logo}<b>${partnerEsc(c.partnerName)}</b></div>
            <div class="txt">${partnerEsc(c.text)}</div>
            ${state === 'ok' ? `<div class="code">${partnerEsc(c.code)}</div><div class="live"><i></i><span class="sg-cp-clock"></span></div>
              <div class="meta">Érvényes eddig: ${fmt(c.exp)} · Mutasd meg a pultnál, ott beírják a kódot.</div>`
              : `<div class="meta">${state === 'used' ? 'Beváltva: ' + fmt(c.used) : 'Lejárt: ' + fmt(c.exp)}</div>`}
        </div>`;
    }).join('');
    partnerShow(`<b class="t">KUPONJAIM</b>
        <p>A kuponokat partnerhelyeken találhatod. Nem cserélhetők és nem vesznek el, ha meghal a karaktered, de lejárnak.</p>
        ${list || '<p><i>Még nincs kuponod. Kutass át egy partnerhelyet!</i></p>'}
        <button class="sg-partner-btn ghost" onclick="partnerClose()">BEZÁRÁS</button>`);
    // élő óra: a képernyőkép így nem fogadható el
    partnerStopClock();
    const tick = () => { const t = new Date(Date.now() + partnerClockSkew).toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit', second: '2-digit' }); document.querySelectorAll('.sg-cp-clock').forEach(el => { el.textContent = t; }); };
    tick();
    if (document.querySelector('.sg-cp-clock')) partnerClockTimer = setInterval(tick, 1000);
}
socket.on('coupon_found', (c) => {
    if (typeof showToast === 'function' && c) showToast(`Kupont találtál: ${c.text}! Menü → Kuponjaim`);
});
socket.on('coupon_used', (d) => {
    if (typeof showToast === 'function' && d) showToast(`Kupon beváltva: ${d.partnerName}. Jó étvágyat!`);
    const m = document.getElementById('partner-modal');
    if (m && !m.classList.contains('hidden') && document.querySelector('.sg-coupon')) socket.emit('coupons_req');
});
