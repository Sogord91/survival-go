// radio-ui.js
// RÁDIÓ (v0.1.49): Tábori Rádió csatornákkal. Az 1-es csatorna országos, a többire bárki ráhangolhat.
let radioCh = 1, radioList = [], radioMore = false, radioBusy = false, radioUnread = 0, radioInfo = null;
try { radioCh = Math.max(1, Math.min(40, Number(localStorage.getItem('sg-radio-ch')) || 1)); } catch (e) { /* */ }
const rE = (s) => (typeof escapeAttr === 'function' ? escapeAttr(String(s)) : String(s));
const rJ = (s) => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
const radioHas = () => !!(player && window.SurvivalStats && SurvivalStats.beltHas(player, 'field_radio')); // v0.1.105: kiegészítőként
const radioOpen = () => { const m = document.getElementById('radio-modal'); return m && !m.classList.contains('hidden'); };
const pad2 = (n) => String(n).padStart(2, '0');

// v0.1.121: olvasatlan adások akkor is, ha közben nem voltál a játékban (csatornánként megjegyezzük, meddig olvastad)
const radioSeenKey = () => 'sg-radio-seen-' + radioCh;
function radioSeenGet() { try { return Number(localStorage.getItem(radioSeenKey())) || 0; } catch (e) { return 0; } }
function radioMarkSeen() {
    const last = radioList.length ? Number(radioList[radioList.length - 1].t) || 0 : 0;
    const v = Math.max(last, radioSeenGet(), radioList.length ? 0 : Date.now());
    try { localStorage.setItem(radioSeenKey(), String(v)); } catch (e) { /* */ }
    radioUnread = 0; radioButton();
}
function radioCountUnread() {
    const seen = radioSeenGet();
    if (!seen) { radioMarkSeen(); return; } // első alkalom: a régi adások nem számítanak újnak
    const me = player && player.username, blocks = new Set((radioInfo && radioInfo.blocks) || []);
    radioUnread = radioList.filter(m => Number(m.t) > seen && m.from !== me && !blocks.has(m.from)).length;
    radioButton();
}

// a lebegő gomb a térképen: csak ha van nálad rádió
function radioButton() {
    let b = document.getElementById('btn-radio');
    if (!b) {
        b = document.createElement('button');
        b.id = 'btn-radio'; b.className = 'sg-canvas sg-radio-fab hidden'; b.title = 'Rádió';
        b.innerHTML = `<img src="/images/icons/radio-tower.webp" alt=""><b id="radio-badge" class="nav-badge hidden">0</b>`;
        b.onclick = openRadio;
        (document.getElementById('map-ui') || document.body).appendChild(b);
    }
    b.classList.toggle('hidden', !radioHas());
    const bd = document.getElementById('radio-badge');
    if (bd) { bd.textContent = radioUnread > 9 ? '9+' : radioUnread; bd.classList.toggle('hidden', !radioUnread); }
    b.classList.toggle('unread', !!radioUnread); // v0.1.121: pulzáló gomb, ha új adás jött
    return b;
}
setInterval(() => { if (typeof player !== 'undefined' && player) radioButton(); }, 3000);

function openRadio() {
    if (!radioHas()) { if (typeof showToast === 'function') showToast('Ehhez Tábori Rádió kell. Katonai helyeken, áramszolgáltatónál találsz, vagy műhelyben készíthetsz.'); return; }
    let m = document.getElementById('radio-modal');
    if (!m) { m = document.createElement('div'); m.id = 'radio-modal'; m.className = 'hidden'; document.body.appendChild(m); }
    m.classList.remove('hidden');
    radioMarkSeen();
    radioRender();
    socket.emit('radio_tune', { ch: radioCh });
}
function closeRadio() { const m = document.getElementById('radio-modal'); if (m && !m.classList.contains('hidden')) radioMarkSeen(); if (m) m.classList.add('hidden'); radioPopHide(); }
function radioTune(ch) {
    ch = ((ch - 1 + 40) % 40) + 1;
    radioCh = ch; radioList = []; radioInfo = null;
    try { localStorage.setItem('sg-radio-ch', String(ch)); } catch (e) { /* */ }
    radioRender();
    socket.emit('radio_tune', { ch });
    if (typeof playSound === 'function') playSound('click');
}
function radioScanToggle() { const s = document.getElementById('radio-scan'); if (s) s.classList.toggle('hidden'); }

function radioListHtml() {
    if (!radioInfo) return '<div class="sg-rd-noise">… sssshhh … hangolás …</div>';
    const blocks = new Set(radioInfo.blocks || []), me = player && player.username;
    const vis = radioList.filter(m => !blocks.has(m.from));
    if (!vis.length) return `<div class="sg-rd-noise">Csend a ${pad2(radioCh)}. csatornán.${radioCh === 1 ? ' Köszönj az országnak!' : ' Add meg a csatornát a társaidnak, és itt beszélhettek.'}</div>`;
    const older = radioMore ? `<button class="sg-rd-older" onclick="radioOlder()"${radioBusy ? ' disabled' : ''}>${radioBusy ? 'BETÖLTÉS…' : '▲ KORÁBBI ADÁSOK'}</button>` : '';
    let lastDay = '';
    return older + vis.map(m => {
        const d = new Date(m.t), day = d.toLocaleDateString('hu-HU', { month: 'long', day: 'numeric' });
        const sep = day !== lastDay ? `<div class="sg-rd-day">— ${day} —</div>` : ''; lastDay = day;
        return `${sep}<div class="sg-rd-msg${m.from === me ? ' me' : ''}${m.staff ? ' staff' : ''}${m.ad ? ' ad' : ''}"><span class="t">${d.toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' })}</span> <a onclick="radioPop('${rJ(m.id)}','${rJ(m.from)}')">${rE(m.from)}${m.staff ? ' [STÁB]' : ''}${m.ad ? ' [HIRDETÉS]' : ''}:</a> ${rE(m.text)}</div>`;
    }).join('');
}
function radioRender() {
    const m = document.getElementById('radio-modal'); if (!m) return;
    const info = radioInfo || {}, glob = radioCh === 1;
    const scan = (info.scan || []).filter(x => x.ch !== radioCh);
    const canSend = !info.mute && ((player && player.level) || 1) >= (info.sendLevel || 3);
    m.innerHTML = `<div class="sg-radio" onclick="event.stopPropagation()">
        <div class="sg-rd-antenna"></div>
        <div class="sg-rd-top"><span class="sg-rd-brand">TR-49 · TÁBORI RÁDIÓ</span><button class="sg-rd-x" onclick="closeRadio()">✕</button></div>
        <div class="sg-rd-face">
            <button class="sg-rd-knob" onclick="radioTune(radioCh-1)" aria-label="Előző csatorna">◀</button>
            <div class="sg-rd-lcd" onclick="radioScanToggle()">
                <div class="sg-rd-ch"><small>CH</small>${pad2(radioCh)}</div>
                <div class="sg-rd-meta"><b>${glob ? 'ORSZÁGOS' : 'SZABAD CSATORNA'}</b><span>${radioInfo ? `${info.listeners || 0} hallgató` : 'hangolás…'}</span><span class="sg-rd-sig">${'▮'.repeat(Math.min(5, 1 + (info.listeners || 0)))}${'▯'.repeat(Math.max(0, 4 - (info.listeners || 0)))}</span></div>
            </div>
            <button class="sg-rd-knob" onclick="radioTune(radioCh+1)" aria-label="Következő csatorna">▶</button>
        </div>
        <div id="radio-scan" class="sg-rd-scan hidden">
            <div class="sg-rd-scan-h">KERESÉS · koppints egy csatornára</div>
            <div class="sg-rd-chips">${!glob ? `<button onclick="radioTune(1)">01 · ORSZÁGOS</button>` : ''}${scan.filter(x => x.ch !== 1).map(x => `<button onclick="radioTune(${x.ch})">${pad2(x.ch)} · ${x.listeners} hallgató</button>`).join('')}</div>
            <div class="sg-rd-goto"><input id="radio-goto" type="number" min="1" max="40" placeholder="1–40"><button onclick="const v=+document.getElementById('radio-goto').value;if(v>=1&&v<=40)radioTune(v)">HANGOL</button></div>
        </div>
        <div class="sg-rd-screen" id="radio-screen">${radioListHtml()}</div>
        <div class="sg-rd-grille"></div>
        <div class="sg-rd-ptt">${canSend
            ? `<input id="radio-say" maxlength="200" placeholder="${glob ? 'Adás az egész országnak…' : `Adás a ${pad2(radioCh)}. csatornára…`}" autocomplete="off" onkeydown="if(event.key==='Enter')radioSay()"><button class="sg-rd-tx" onclick="radioSay()">ADÁS</button><button class="sg-rd-tx" title="Kiemelt hirdetés az országos csatornán (5 000 Ft)" onclick="radioAdvert()">HIRDETÉS</button>`
            : `<div class="sg-rd-cant">${info.mute ? 'A stáb elnémított a rádión.' : `Adni a ${info.sendLevel || 3}. szinttől tudsz. Addig hallgathatod.`}</div>`}</div>
        <div class="sg-rd-foot">Akinél rádió van, mind hallja. Légy kedves: a sértő adást a stáb törli. A névre koppintva jelentheted vagy letilthatod.</div>
    </div>`;
    m.onclick = closeRadio;
    radioScroll();
}
function radioScroll() { requestAnimationFrame(() => { const c = document.getElementById('radio-screen'); if (c) c.scrollTop = c.scrollHeight; }); }
function radioSay() { const i = document.getElementById('radio-say'); const v = i && i.value.trim(); if (!v) return; socket.emit('radio_send', { text: v }); i.value = ''; i.focus(); }
function radioOlder() { if (radioBusy || !radioList.length) return; radioBusy = true; socket.emit('radio_more', { before: radioList[0].t }); radioRender(); }

// a névre koppintva
function radioPop(id, name) {
    const me = player && player.username, staff = radioInfo && radioInfo.staff;
    let p = document.getElementById('radio-pop');
    if (!p) { p = document.createElement('div'); p.id = 'radio-pop'; document.body.appendChild(p); }
    const b = (t, js, cls) => `<button class="${cls || ''}" onclick="${js};radioPopHide()">${t}</button>`;
    p.innerHTML = `<div class="sg-rd-pop-h">${rE(name)}</div>
        ${typeof openProfile === 'function' ? b('PROFIL', `openProfile('${rJ(name)}')`) : ''}
        ${name !== me && typeof openDm === 'function' ? b('PRIVÁT ÜZENET', `closeRadio();openDm('${rJ(name)}')`) : ''}
        ${name !== me ? b('JELENTÉS', `radioReport('${rJ(id)}')`, 'bad') : ''}
        ${name !== me ? b('LETILTÁS', `if(confirm('Letiltod: ${rJ(name)}? Nem látod az adásait és nem írhat neked.'))socket.emit('dm_block',{name:'${rJ(name)}',on:true}),radioInfo&&radioInfo.blocks.push('${rJ(name)}'),radioRender()`, 'bad') : ''}
        ${staff ? b('STÁB: TÖRLÉS', `socket.emit('radio_del',{id:'${rJ(id)}'})`, 'bad') : ''}
        ${staff && name !== me ? b('STÁB: NÉMÍTÁS 24 ÓRA', `socket.emit('radio_mute',{name:'${rJ(name)}',hours:24})`, 'bad') : ''}
        <button class="x" onclick="radioPopHide()">MÉGSE</button>`;
    p.classList.remove('hidden');
}
function radioPopHide() { const p = document.getElementById('radio-pop'); if (p) p.classList.add('hidden'); }
function radioReport(id) { const why = prompt('Mi a gond ezzel az adással? (nem kötelező)') ; if (why === null) return; socket.emit('radio_report', { id, reason: why }); }

socket.on('radio_state', (d) => {
    if (!d) return;
    if (d.noRadio) { radioInfo = null; closeRadio(); radioButton(); return; }
    if (d.ch !== radioCh) return;
    radioInfo = d; radioList = d.list || []; radioMore = !!d.more; radioBusy = false;
    if (radioOpen()) { radioRender(); radioMarkSeen(); } else radioCountUnread();
});
socket.on('radio_msg', (d) => {
    if (!d || d.ch !== radioCh) return;
    if (!radioList.some(m => m.id === d.msg.id)) radioList.push(d.msg);
    if (radioList.length > 200) radioList.splice(0, radioList.length - 200);
    if (radioInfo) radioInfo.listeners = d.listeners;
    if (radioOpen()) {
        const c = document.getElementById('radio-screen');
        const atBottom = !c || c.scrollHeight - c.scrollTop - c.clientHeight < 60;
        if (c) { c.innerHTML = radioListHtml(); if (atBottom || d.msg.from === (player && player.username)) radioScroll(); }
        radioMarkSeen();
    } else if (!(radioInfo && (radioInfo.blocks || []).includes(d.msg.from)) && d.msg.from !== (player && player.username)) { radioUnread++; radioButton(); }
});
socket.on('radio_older', (d) => {
    radioBusy = false;
    if (!d || d.ch !== radioCh) return;
    const have = new Set(radioList.map(m => m.id));
    radioList = (d.list || []).filter(m => !have.has(m.id)).concat(radioList); radioMore = !!d.more;
    const c = document.getElementById('radio-screen'); if (!c) return;
    const fromBottom = c.scrollHeight - c.scrollTop; c.innerHTML = radioListHtml(); c.scrollTop = c.scrollHeight - fromBottom;
});
socket.on('radio_del', (d) => { radioList = radioList.filter(m => m.id !== (d && d.id)); const c = document.getElementById('radio-screen'); if (c) c.innerHTML = radioListHtml(); });
socket.on('radio_result', (d) => { if (d && d.message) { if (typeof showToast === 'function') showToast(d.message); else logMessage(d.message); } });
// belépéskor ráhangolunk, hogy a jelvény akkor is jelezzen, ha az ablak zárva van
socket.on('connect', () => setTimeout(() => { if (radioHas()) socket.emit('radio_tune', { ch: radioCh }); }, 3000));

// rádióhirdetés rádió nélkül is: rövid értesítés (v0.1.60)
socket.on('radio_ad', (d) => { if (d && d.text && typeof showToast === 'function') showToast(`📢 ${d.from}: ${d.text}`); });
