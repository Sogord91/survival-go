// radio-ui.js
// RÁDIÓ (v0.1.49, v0.2 átírva): adó-vevő kinézetű ablak, három gombbal: ORSZÁGOS (mindenkinek), CSAPAT, SAJÁT (kódos csatornák).
// A csapat- és saját csatornákhoz adó-vevő vagy Tábori Rádió kell. A készülék képe: /images/ui/radio_{top,mid,bot,cap}.webp
let radioWant = 'p', radioKey = 'g', radioList = [], radioMore = false, radioBusy = false, radioInfo = null, radioView = 'chat', radioUnread = {};
try { radioKey = localStorage.getItem('sg-radio-key') || 'g'; } catch (e) { /* */ }
const rE = (s) => (typeof escapeAttr === 'function' ? escapeAttr(String(s)) : String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
const rJ = (s) => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
const radioDevice = () => !!(player && window.SurvivalStats && (SurvivalStats.beltHas(player, 'field_radio') || SurvivalStats.beltHas(player, 'walkie_talkie') || (player.inventory || []).some(s => s && (s.key === 'walkie_talkie' || s.key === 'field_radio'))));
const radioOpen = () => { const m = document.getElementById('radio-modal'); return m && !m.classList.contains('hidden'); };

(function radioCss() {
    if (document.getElementById('radio-css')) return;
    const st = document.createElement('style'); st.id = 'radio-css';
    st.textContent = `
#radio-modal{position:fixed;inset:0;z-index:3000;display:flex;align-items:center;justify-content:center;padding:8px;background:rgba(0,0,0,.72)}
#radio-modal.hidden{display:none}
.rw{--w:min(380px,96vw);--s:calc(var(--w) / 580);width:var(--w);height:min(calc(100dvh - 16px),880px);display:flex;flex-direction:column;position:relative;filter:drop-shadow(0 12px 24px #000c)}
.rw .p-top{height:calc(360 * var(--s));background:url(/images/ui/radio_top.webp) center/100% 100% no-repeat;flex:none}
.rw .p-mid{flex:1;min-height:40px;background:url(/images/ui/radio_mid.webp) center/100% 100% no-repeat}
.rw .p-bot{height:calc(340 * var(--s));background:url(/images/ui/radio_bot.webp) center/100% 100% no-repeat;flex:none;position:relative}
.rw .p-cap{height:calc(65 * var(--s));background:url(/images/ui/radio_cap.webp) center/100% 100% no-repeat;flex:none}
.rw .scr{position:absolute;left:calc(110 * var(--s));right:calc(84 * var(--s));top:calc(258 * var(--s));bottom:calc(299 * var(--s));display:flex;flex-direction:column;
  background:radial-gradient(ellipse at 30% 20%,#18201a 0,#0b0f0c 70%);border-radius:4px;overflow:hidden;color:#d9c98a;font-family:'DejaVu Sans Mono','Courier New',monospace;box-shadow:inset 0 0 18px #000}
.rw .scr:after{content:'';position:absolute;inset:0;pointer-events:none;background:repeating-linear-gradient(0deg,rgba(255,255,255,.025) 0 1px,transparent 1px 3px)}
.rw .lcd{background:#a8b783;color:#18200f;padding:6px 8px;border-bottom:2px solid #000;box-shadow:inset 0 0 10px #66753f;flex:none}
.rw .lcd .r1{display:flex;justify-content:space-between;font-size:10px;font-weight:bold;gap:6px}
.rw .lcd .r2{font-size:17px;font-weight:bold;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.2}
.rw .lcd .r3{font-size:10.5px;font-weight:bold;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rw .lcd button{background:none;border:none;color:#18200f;font:inherit;font-weight:bold;padding:0;cursor:pointer}
.rw .feed{flex:1;overflow-y:auto;padding:7px 8px;font-size:12px;line-height:1.38;-webkit-overflow-scrolling:touch}
.rw .feed .m{margin-bottom:6px;word-wrap:break-word}
.rw .feed .m .t{color:#6c6850;font-size:10px}
.rw .feed .m a{color:#f0b84a;font-weight:bold;cursor:pointer;text-decoration:none}
.rw .feed .m.me a{color:#b9d07a}.rw .feed .m.staff a{color:#8fd0e8}.rw .feed .m.ad{background:#2a2410;padding:3px 5px}
.rw .alb{flex:none;background:#2a1a12;border-bottom:1px solid #000;color:#e9c9a4;font-size:11px;position:relative;z-index:1}.rw .alb .hd{display:flex;align-items:center;gap:6px;padding:5px 8px;cursor:pointer;white-space:nowrap;overflow:hidden}.rw .alb .hd b{color:#ff8a5c;letter-spacing:1px;font-size:10px}.rw .alb .hd span{flex:1;overflow:hidden;text-overflow:ellipsis}.rw .alb .hd i{font-style:normal;background:#b0472f;color:#fff;font-size:9.5px;padding:0 4px;border-radius:2px;font-family:sans-serif}.rw .alb .hd em{font-style:normal;color:#bba86a}.rw .alb .all{max-height:140px;overflow-y:auto;padding:2px 8px 6px;font-size:10.5px;line-height:1.35}.rw .alb .all div{margin-top:4px}.rw .alb .all .t{color:#8a7a5a;font-size:9.5px}
.rw .feed .sys{color:#7f8a62;font-size:10.5px;text-align:center;margin:4px 0}
.rw .feed .day{color:#5f5c46;font-size:10px;text-align:center;margin:6px 0}
.rw .feed .noise{color:#6c6850;text-align:center;margin-top:30%;font-size:11.5px;padding:0 6px}
.rw .older{display:block;margin:0 auto 6px;background:none;border:1px dashed #5d5a44;color:#bba86a;font:inherit;font-size:10.5px;padding:3px 8px}
.rw .ptt{display:flex;gap:5px;padding:6px;border-top:1px solid #2c3228;flex:none;position:relative;z-index:1}
.rw .ptt input,.rw .fld input{flex:1;min-width:0;background:#060807;border:1px solid #3b4232;color:#e9dca4;font:inherit;font-size:13px;padding:7px}
.rw .ptt button,.rw .act{background:linear-gradient(#5d2a1f,#3a160f);border:1px solid #000;color:#ffd9c9;font:inherit;font-weight:bold;font-size:11px;letter-spacing:1px;padding:0 10px;cursor:pointer}
.rw .cant{font-size:10.5px;color:#9a8f68;padding:6px;text-align:center;flex:1}
.rw .ls{flex:1;overflow-y:auto;padding:4px 6px;position:relative;z-index:1}
.rw .ls .h{color:#c9a24a;font-size:10px;letter-spacing:2px;margin:8px 2px 3px}
.rw .ls .it{display:flex;justify-content:space-between;align-items:center;gap:6px;padding:7px 6px;border-bottom:1px dashed #2f3426;cursor:pointer;font-size:12px}
.rw .ls .it small{display:block;color:#7d785e;font-size:10px}
.rw .ls .it.on{background:#24261a;color:#ffe8a6}
.rw .ls .it.add{color:#c9a24a;border:none;display:block}
.rw .bd{background:#b0472f;color:#fff;font-size:10px;padding:1px 5px;border-radius:2px;font-family:sans-serif}
.rw .fld{padding:6px 8px;position:relative;z-index:1}.rw .fld label{display:block;font-size:10px;color:#9a8f68;letter-spacing:1px;margin-bottom:3px}
.rw .fld input{width:100%;box-sizing:border-box;letter-spacing:2px}
.rw .act{display:block;width:calc(100% - 16px);margin:8px;padding:9px;background:linear-gradient(#4f5a2e,#353d1c);color:#eef6c8}
.rw .act.red{background:linear-gradient(#5d2a1f,#3a160f);color:#ffd9c9}
.rw .act.ghost{background:none;border:1px solid #3b4232;color:#cfc29a}
.rw .tip{font-size:10.5px;color:#8a8466;padding:2px 10px 8px;line-height:1.4;position:relative;z-index:1}
.rw .btns{position:absolute;left:0;right:0;top:calc(183 * var(--s));height:calc(72 * var(--s))}
.rw .btns button{position:absolute;top:0;height:100%;background:none;border:none;color:#bfb99b;font-family:'DejaVu Sans',sans-serif;font-weight:bold;font-size:calc(15.5 * var(--s));letter-spacing:.5px;cursor:pointer;text-shadow:0 1px 0 #000;border-radius:6px}
.rw .btns button.on{color:#ffe08a;text-shadow:0 0 6px #e9b44a,0 1px 0 #000;background:rgba(255,200,90,.07)}
.rw .btns button i{position:absolute;top:-2px;right:6%;font-style:normal;background:#b0472f;color:#fff;font-size:10px;padding:0 4px;border-radius:2px;text-shadow:none}
.rw .b1{left:calc(111 * var(--s));width:calc(110 * var(--s))}.rw .b2{left:calc(245 * var(--s));width:calc(111 * var(--s))}.rw .b3{left:calc(381 * var(--s));width:calc(110 * var(--s))}
.rw .x{position:absolute;top:calc(150 * var(--s));left:calc(4 * var(--s));width:36px;height:36px;border-radius:50%;background:#1d201a;border:2px solid #4c5140;color:#d8d1b0;font-size:15px;cursor:pointer;z-index:2}
.rw .led{position:absolute;left:calc(127 * var(--s));top:calc(171 * var(--s));width:calc(28 * var(--s));height:calc(28 * var(--s));border-radius:50%;pointer-events:none;mix-blend-mode:screen;transition:background .2s}
.rw .led.tx{background:radial-gradient(circle,#ff6a4a 0,#ff3a1a 40%,transparent 70%)}
#radio-pop{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:3100;background:#1d211b;border:2px solid #4c5140;padding:10px;min-width:220px;display:flex;flex-direction:column;gap:6px;font-family:sans-serif}
#radio-pop.hidden{display:none}#radio-pop button{background:#2a2f25;border:1px solid #4c5140;color:#e6dfc2;padding:8px;font-weight:bold;cursor:pointer}
#radio-pop button.bad{color:#ffb4a4}#radio-pop .h{color:#e9c46a;font-weight:bold;text-align:center;margin-bottom:2px}`;
    document.head.appendChild(st);
})();

// ---- olvasatlanok: csatornánként megjegyezzük, meddig olvastad ----
const seenKey = (k) => 'sg-radio-seen-' + k;
function seenGet(k) { try { return Number(localStorage.getItem(seenKey(k))) || 0; } catch (e) { return 0; } }
function seenSet(k, t) { try { localStorage.setItem(seenKey(k), String(t || Date.now())); } catch (e) { /* */ } }
function radioMarkSeen() {
    if (!radioOpen() || radioView !== 'chat') return;
    const last = radioList.length ? Number(radioList[radioList.length - 1].t) || 0 : Date.now();
    seenSet(radioKey, Math.max(last, seenGet(radioKey))); radioUnread[radioKey] = 0; radioButton();
}
function radioUnreadFromChans() {
    ((radioInfo && radioInfo.chans) || []).forEach(c => {
        const s = seenGet(c.key);
        if (!s) { seenSet(c.key, c.last || Date.now()); return; } // első alkalom: a régi adások nem újak
        if (c.last > s && !(radioOpen() && radioView === 'chat' && radioKey === c.key)) radioUnread[c.key] = Math.max(radioUnread[c.key] || 0, 1);
    });
    radioButton();
}
const unreadTotal = () => Object.values(radioUnread).reduce((a, b) => a + (b || 0), 0);
const unreadKind = (kind) => ((radioInfo && radioInfo.chans) || []).filter(c => c.kind === kind).reduce((a, c) => a + (radioUnread[c.key] || 0), 0);

// a lebegő gomb a térképen: mindenkinek (az országos csatornát mindenki hallja)
function radioButton() {
    let b = document.getElementById('btn-radio');
    if (!b) {
        b = document.createElement('button');
        b.id = 'btn-radio'; b.className = 'sg-canvas sg-radio-fab'; b.title = 'Rádió';
        b.innerHTML = `<img src="/images/icons/radio-tower.webp" alt=""><b id="radio-badge" class="nav-badge hidden">0</b>`;
        b.onclick = openRadio;
        (document.getElementById('map-ui') || document.body).appendChild(b);
    }
    b.classList.toggle('hidden', !player);
    const n = unreadTotal(), bd = document.getElementById('radio-badge');
    if (bd) { bd.textContent = n > 9 ? '9+' : n; bd.classList.toggle('hidden', !n); }
}

function openRadio() {
    let m = document.getElementById('radio-modal');
    if (!m) { m = document.createElement('div'); m.id = 'radio-modal'; m.className = 'hidden'; document.body.appendChild(m); }
    m.classList.remove('hidden');
    if (radioKey.startsWith('p:') || radioKey.startsWith('t:')) { if (!radioDevice()) radioKey = 'g'; }
    radioView = 'chat';
    radioRender();
    socket.emit('radio_tune', { key: radioKey });
}
function closeRadio() { const m = document.getElementById('radio-modal'); if (m) m.classList.add('hidden'); radioPopHide(); }
function radioGo(key) {
    radioKey = key; radioList = []; radioMore = false; radioView = 'chat';
    try { localStorage.setItem('sg-radio-key', key); } catch (e) { /* */ }
    radioRender(); socket.emit('radio_tune', { key });
    if (typeof playSound === 'function') playSound('click');
}
function radioTab(kind) {
    const chans = (radioInfo && radioInfo.chans) || [];
    if (kind === 'g') return radioGo('g');
    if (kind === 't') {
        const t = chans.find(c => c.kind === 't');
        if (!t) { radioView = 'noteam'; return radioRender(); }
        if (!radioDevice()) { radioWant = 't'; radioView = 'nodev'; return radioRender(); }
        return radioGo(t.key);
    }
    if (!radioDevice()) { radioWant = 'p'; radioView = 'nodev'; return radioRender(); }
    radioView = 'list'; radioRender();
    if (typeof playSound === 'function') playSound('click');
}
const curKind = () => (radioView === 'list' || radioView === 'join' || radioView === 'create' || radioView === 'manage' ? 'p' : radioView === 'noteam' ? 't' : radioView === 'nodev' ? radioWant : radioKey === 'g' ? 'g' : radioKey.startsWith('t:') ? 't' : 'p');

// v0.2.1: zónariasztások: a legutóbbi egy sávban a kijelző alatt; rákoppintva lenyílik a mai összes
let radioAlOpen = false;
const radioIsAlert = m => !!(m && m.ad && m.from === 'Zónariasztás');
function alertBarHtml() {
    const al = radioList.filter(radioIsAlert); if (!al.length) return '';
    const hm = t => new Date(t).toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' });
    const place = m => { const x = /nyílt (.+?) közelében/.exec(m.text || ''); return x ? x[1] : 'a térképen'; };
    const last = al[al.length - 1];
    const list = radioAlOpen ? `<div class="all">${al.slice(-12).reverse().map(m => `<div><span class="t">${hm(m.t)}</span> ${rE(m.text)}</div>`).join('')}</div>` : '';
    return `<div class="alb${radioAlOpen ? ' open' : ''}"><div class="hd" onclick="radioAlOpen=!radioAlOpen;radioRender()"><b>VÖRÖS ZÓNA</b> <span>${rE(place(last))} · ${hm(last.t)}</span>${al.length > 1 ? `<i>${al.length}</i>` : ''}<em>${radioAlOpen ? '▴' : '▾'}</em></div>${list}</div>`;
}
function feedHtml() {
    if (!radioInfo || radioInfo.key !== radioKey) return '<div class="noise">… sssshhh … hangolás …</div>';
    const blocks = new Set(radioInfo.blocks || []), me = player && player.username;
    const vis = radioList.filter(m => (m.sys || !blocks.has(m.from)) && !radioIsAlert(m)); // v0.2.1: a zónariasztások külön sávba kerülnek, nem a beszélgetésbe
    if (!vis.length) return `<div class="noise">Csend a csatornán.${radioKey === 'g' ? ' Köszönj az országnak!' : ' Add meg a frekvenciát és a kódot a társaidnak, és itt beszélhettek.'}</div>`;
    const older = radioMore ? `<button class="older" onclick="radioOlder()"${radioBusy ? ' disabled' : ''}>${radioBusy ? 'BETÖLTÉS…' : '▲ KORÁBBI ADÁSOK'}</button>` : '';
    let lastDay = '';
    return older + vis.map(m => {
        if (m.sys) return `<div class="sys">— ${rE(m.text)} —</div>`;
        const d = new Date(m.t), day = d.toLocaleDateString('hu-HU', { month: 'long', day: 'numeric' });
        const sep = day !== lastDay ? `<div class="day">${day}</div>` : ''; lastDay = day;
        return `${sep}<div class="m${m.from === me ? ' me' : ''}${m.staff ? ' staff' : ''}${m.ad ? ' ad' : ''}"><span class="t">${d.toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' })}</span> <a onclick="radioPop('${rJ(m.id)}','${rJ(m.from)}')">${rE(m.from)}${m.staff ? ' (stáb)' : ''}:</a> ${rE(m.text)}</div>`;
    }).join('');
}
function screenHtml() {
    const info = radioInfo || {}, chans = info.chans || [];
    const lcd = (a, b, c, right) => `<div class="lcd"><div class="r1"><span>${a}</span><span>${right || ''}</span></div><div class="r2">${b}</div><div class="r3">${c}</div></div>`;
    if (radioView === 'noteam') return lcd('CSAPAT', 'NINCS CSAPATOD', 'NINCS JEL') + `<div class="tip" style="margin-top:12px">Ha csapatban vagy, itt csak a csapattársaiddal beszélhetsz, bárhonnan. Csapatot a Közösség menüben találsz vagy alapíthatsz.</div>`;
    if (radioView === 'nodev') return lcd('KÓDOLT CSATORNÁK', 'NINCS KÉSZÜLÉK', 'ADÓ-VEVŐ KELL') + `<div class="tip" style="margin-top:12px">A csapat- és a saját csatornákhoz adó-vevő vagy Tábori Rádió kell. Rendőrségen, áramszolgáltatónál, katonai helyeken találsz. Az országos csatornát készülék nélkül is hallod.</div>`;
    if (radioView === 'list') {
        const priv = chans.filter(c => c.kind === 'p');
        return lcd('SAJÁT CSATORNÁK', `${priv.length} CSATORNA`, 'KÓDOLT ADÁS', 'BÁRHONNAN') + `<div class="ls">
            ${priv.length ? priv.map(c => `<div class="it${c.key === radioKey ? ' on' : ''}" onclick="radioGo('${rJ(c.key)}')"><span>${rE(c.freq)} ${rE(c.name)}<small>${rE(c.sub)}</small></span>${radioUnread[c.key] ? `<span class="bd">${radioUnread[c.key]}</span>` : ''}</div>`).join('') : '<div class="tip" style="padding-top:8px">Még nincs saját csatornád. Hozz létre egyet, vagy csatlakozz egy társad csatornájához a frekvenciával és a kóddal.</div>'}
            <div class="it add" onclick="radioView='create';radioRender()">+ Új csatorna<small>nevet adsz, kódot választasz</small></div>
            <div class="it add" onclick="radioView='join';radioRender()">⌁ Csatlakozás kóddal<small>frekvencia és négyjegyű kód</small></div>
        </div><div class="tip">A saját csatornákat a stáb nem látja, csak ha valaki jelent egy üzenetet.</div>`;
    }
    if (radioView === 'join') return lcd('CSATLAKOZÁS', 'FREKVENCIA + KÓD', 'ÍRD BE…') + `
        <div class="fld"><label>FREKVENCIA (pl. 147.35)</label><input id="rj-f" inputmode="decimal" maxlength="6" placeholder="000.00" autocomplete="off"></div>
        <div class="fld"><label>NÉGYJEGYŰ KÓD</label><input id="rj-c" inputmode="numeric" maxlength="4" placeholder="••••" autocomplete="off"></div>
        <button class="act" onclick="socket.emit('radio_join',{freq:document.getElementById('rj-f').value,code:document.getElementById('rj-c').value})">CSATLAKOZOM</button>
        <button class="act ghost" onclick="radioView='list';radioRender()">◀ VISSZA</button>
        <div class="tip">A frekvenciát és a kódot a csatorna létrehozójától kapod.</div>`;
    if (radioView === 'create') return lcd('ÚJ CSATORNA', 'SAJÁT FREKVENCIA', 'A JÁTÉK AD FREKVENCIÁT') + `
        <div class="fld"><label>A CSATORNA NEVE</label><input id="rc-n" maxlength="24" placeholder="pl. Vecsei portyázók" autocomplete="off"></div>
        <div class="fld"><label>NÉGYJEGYŰ KÓD (te választod)</label><input id="rc-c" inputmode="numeric" maxlength="4" placeholder="••••" autocomplete="off"></div>
        <button class="act" onclick="socket.emit('radio_create',{name:document.getElementById('rc-n').value,code:document.getElementById('rc-c').value})">LÉTREHOZOM</button>
        <button class="act ghost" onclick="radioView='list';radioRender()">◀ VISSZA</button>
        <div class="tip">A frekvenciát és a kódot add meg a társaidnak. A kódot később lecserélheted, és ki is tehetsz valakit.</div>`;
    if (radioView === 'manage' && info.chan) {
        const c = info.chan;
        return lcd('CSATORNA', `${rE(c.freq)} MHz`, rE(c.name)) + `<div class="ls">
            ${c.isOwner ? `<div class="tip" style="padding:6px 2px">Kód: <b style="color:#ffe08a;letter-spacing:3px">${rE(c.code || '')}</b> · ezt és a frekvenciát add meg a társaidnak.</div>
            <div class="fld" style="padding:0 2px"><label>ÚJ KÓD</label><input id="rm-c" inputmode="numeric" maxlength="4" placeholder="••••"></div>
            <button class="act" style="width:100%;margin:6px 0" onclick="socket.emit('radio_code',{freq:'${rJ(c.freq)}',code:document.getElementById('rm-c').value})">KÓD CSERÉJE</button>` : ''}
            <div class="h">TAGOK (${c.members.length})</div>
            ${c.members.map(n => `<div class="it" style="cursor:default"><span>${rE(n)}${n === c.owner ? '<small>létrehozó</small>' : ''}</span>${c.isOwner && n !== c.owner ? `<button class="act red" style="width:auto;margin:0;padding:4px 8px" onclick="if(confirm('Kiteszed: ${rJ(n)}?'))socket.emit('radio_kick',{freq:'${rJ(c.freq)}',name:'${rJ(n)}'})">KITESZ</button>` : ''}</div>`).join('')}
            <button class="act red" style="width:100%;margin:10px 0 4px" onclick="if(confirm('${c.isOwner ? 'Megszünteted a csatornát? Mindenkinek eltűnik.' : 'Kilépsz a csatornáról?'}'))socket.emit('radio_leave',{freq:'${rJ(c.freq)}'})">${c.isOwner ? 'CSATORNA MEGSZÜNTETÉSE' : 'KILÉPÉS A CSATORNÁRÓL'}</button>
            <button class="act ghost" style="width:100%;margin:0" onclick="radioView='chat';radioRender()">◀ VISSZA</button></div>`;
    }
    // csevegés
    const lvlOk = ((player && player.level) || 1) >= (info.sendLevel || 3);
    const canSend = radioKey !== 'g' || (!info.mute && lvlOk);
    const ready = radioInfo && radioInfo.key === radioKey;
    const head = radioKey === 'g'
        ? lcd('CH 01 · NYÍLT ADÁS', 'ORSZÁGOS', `${ready ? info.listeners : '…'} HALLGATÓ`, '▮▮▮▮▯')
        : radioKey.startsWith('t:')
            ? lcd('CSAPATCSATORNA', rE(ready ? info.title : 'CSAPAT'), ready ? rE(info.sub) : 'hangolás…', 'KÓDOLT')
            : lcd(`<button onclick="radioView='list';radioRender()">◀ CSATORNÁK</button>`, ready && info.freq ? `${rE(info.freq)} MHz` : '…', ready ? rE(info.title) : 'hangolás…', ready && info.chan ? `<button onclick="radioView='manage';radioRender()">${info.chan.isOwner ? 'KEZELÉS ▸' : 'TAGOK ▸'}</button>` : '');
    return head + (radioKey === 'g' && ready ? alertBarHtml() : '') + `<div class="feed" id="radio-screen">${feedHtml()}</div>
        <div class="ptt">${canSend
            ? `<input id="radio-say" maxlength="200" placeholder="${radioKey === 'g' ? 'Adás az egész országnak…' : 'Adás a csatornára…'}" autocomplete="off" onkeydown="if(event.key==='Enter')radioSay()"><button onclick="radioSay()">ADÁS</button>`
            : `<div class="cant">${info.mute ? 'A stáb elnémított az országos csatornán.' : `Az országos csatornán a ${info.sendLevel || 3}. szinttől adhatsz. Addig hallgathatod.`}</div>`}</div>`;
}
function radioRender() {
    const m = document.getElementById('radio-modal'); if (!m) return;
    const k = curKind(), ug = unreadKind('g'), ut = unreadKind('t'), up = unreadKind('p');
    m.innerHTML = `<div class="rw" onclick="event.stopPropagation()">
        <div class="p-top"></div><div class="p-mid"></div>
        <div class="p-bot"><div class="btns">
            <button class="b1${k === 'g' ? ' on' : ''}" onclick="radioTab('g')">ORSZÁGOS${ug && k !== 'g' ? `<i>${ug}</i>` : ''}</button>
            <button class="b2${k === 't' ? ' on' : ''}" onclick="radioTab('t')">CSAPAT${ut && k !== 't' ? `<i>${ut}</i>` : ''}</button>
            <button class="b3${k === 'p' ? ' on' : ''}" onclick="radioTab('p')">SAJÁT${up && k !== 'p' ? `<i>${up}</i>` : ''}</button>
        </div></div>
        <div class="p-cap"></div>
        <div class="scr">${screenHtml()}</div>
        <div class="led" id="radio-led"></div>
        <button class="x" onclick="closeRadio()" aria-label="Bezár">✕</button>
    </div>`;
    m.onclick = closeRadio;
    radioScroll(); radioMarkSeen();
}
function radioScroll() { requestAnimationFrame(() => { const c = document.getElementById('radio-screen'); if (c) c.scrollTop = c.scrollHeight; }); }
function radioLed() { const l = document.getElementById('radio-led'); if (!l) return; l.classList.add('tx'); setTimeout(() => l.classList.remove('tx'), 350); }
function radioSay() { const i = document.getElementById('radio-say'); const v = i && i.value.trim(); if (!v) return; socket.emit('radio_send', { text: v }); i.value = ''; i.focus(); radioLed(); }
function radioOlder() { if (radioBusy || !radioList.length) return; radioBusy = true; socket.emit('radio_more', { before: radioList[0].t }); const c = document.getElementById('radio-screen'); if (c) c.innerHTML = feedHtml(); }

// a névre koppintva
function radioPop(id, name) {
    const me = player && player.username, staff = radioInfo && radioInfo.staff;
    let p = document.getElementById('radio-pop');
    if (!p) { p = document.createElement('div'); p.id = 'radio-pop'; document.body.appendChild(p); }
    const b = (t, js, cls) => `<button class="${cls || ''}" onclick="${js};radioPopHide()">${t}</button>`;
    p.innerHTML = `<div class="h">${rE(name)}</div>
        ${typeof openProfile === 'function' ? b('PROFIL', `openProfile('${rJ(name)}')`) : ''}
        ${name !== me && typeof openDm === 'function' ? b('PRIVÁT ÜZENET', `closeRadio();openDm('${rJ(name)}')`) : ''}
        ${name !== me ? b('JELENTÉS', `radioReport('${rJ(id)}')`, 'bad') : ''}
        ${name !== me ? b('LETILTÁS', `if(confirm('Letiltod: ${rJ(name)}? Nem látod az adásait és nem írhat neked.'))socket.emit('dm_block',{name:'${rJ(name)}',on:true}),radioInfo&&radioInfo.blocks.push('${rJ(name)}'),radioRender()`, 'bad') : ''}
        ${staff ? b('STÁB: TÖRLÉS', `socket.emit('radio_del',{id:'${rJ(id)}'})`, 'bad') : ''}
        ${staff && name !== me ? b('STÁB: NÉMÍTÁS 24 ÓRA', `socket.emit('radio_mute',{name:'${rJ(name)}',hours:24})`, 'bad') : ''}
        <button onclick="radioPopHide()">MÉGSE</button>`;
    p.classList.remove('hidden');
}
function radioPopHide() { const p = document.getElementById('radio-pop'); if (p) p.classList.add('hidden'); }
function radioReport(id) { const why = prompt('Mi a gond ezzel az adással? (nem kötelező)'); if (why === null) return; socket.emit('radio_report', { id, reason: why }); }

socket.on('radio_state', (d) => {
    if (!d) return;
    radioInfo = d;
    if (d.key !== radioKey) { radioKey = d.key; try { localStorage.setItem('sg-radio-key', d.key); } catch (e) { /* */ } }
    radioList = d.list || []; radioMore = !!d.more; radioBusy = false;
    if (radioOpen() && !['list', 'join', 'create', 'manage', 'noteam', 'nodev'].includes(radioView)) radioView = 'chat';
    if (radioOpen() && (radioView === 'join' || radioView === 'create') && d.key.startsWith('p:')) radioView = 'chat';
    if (radioOpen() && radioView === 'manage' && !d.chan) radioView = 'chat';
    radioUnreadFromChans();
    if (radioOpen()) radioRender();
});
socket.on('radio_msg', (d) => {
    if (!d || !d.msg) return;
    const me = player && player.username, mine = d.msg.from === me, al = radioIsAlert(d.msg);
    if (d.key !== radioKey) {
        if (!mine && !al && !(radioInfo && (radioInfo.blocks || []).includes(d.msg.from))) { radioUnread[d.key] = (radioUnread[d.key] || 0) + 1; radioButton(); if (radioOpen()) radioRender(); }
        return;
    }
    if (!radioList.some(m => m.id === d.msg.id)) radioList.push(d.msg);
    if (radioList.length > 200) radioList.splice(0, radioList.length - 200);
    if (radioInfo) radioInfo.listeners = d.listeners;
    if (al) { if (radioOpen() && radioView === 'chat') radioRender(); return; } // v0.2.1: a riasztás a sávba megy, nem számít olvasatlannak
    if (radioOpen() && radioView === 'chat') {
        const c = document.getElementById('radio-screen');
        const atBottom = !c || c.scrollHeight - c.scrollTop - c.clientHeight < 60;
        if (c) { c.innerHTML = feedHtml(); if (atBottom || mine) radioScroll(); }
        if (!mine) radioLed();
        radioMarkSeen();
    } else if (!mine && !(radioInfo && (radioInfo.blocks || []).includes(d.msg.from))) { radioUnread[d.key] = (radioUnread[d.key] || 0) + 1; radioButton(); }
});
socket.on('radio_info', (d) => { if (!d || d.key !== radioKey) return; radioList.push({ id: 's' + Date.now(), sys: true, text: d.text, t: Date.now() }); const c = document.getElementById('radio-screen'); if (c && radioView === 'chat') { c.innerHTML = feedHtml(); radioScroll(); } });
socket.on('radio_gone', (d) => {
    if (!d) return;
    if (typeof showToast === 'function') showToast(d.text); else logMessage(d.text);
    delete radioUnread[d.key]; radioButton();
    if (radioKey === d.key) { radioKey = 'g'; if (radioOpen()) radioGo('g'); }
    else if (radioOpen()) socket.emit('radio_tune', { key: radioKey });
});
socket.on('radio_older', (d) => {
    radioBusy = false;
    if (!d || d.key !== radioKey) return;
    const have = new Set(radioList.map(m => m.id));
    radioList = (d.list || []).filter(m => !have.has(m.id)).concat(radioList); radioMore = !!d.more;
    const c = document.getElementById('radio-screen'); if (!c) return;
    const fromBottom = c.scrollHeight - c.scrollTop; c.innerHTML = feedHtml(); c.scrollTop = c.scrollHeight - fromBottom;
});
socket.on('radio_del', (d) => { radioList = radioList.filter(m => m.id !== (d && d.id)); const c = document.getElementById('radio-screen'); if (c) c.innerHTML = feedHtml(); });
socket.on('radio_result', (d) => { if (d && d.message) { if (typeof showToast === 'function') showToast(d.message); else logMessage(d.message); } });
// belépéskor ráhangolunk, hogy a jelvény akkor is jelezzen, ha az ablak zárva van
socket.on('connect', () => setTimeout(() => { radioButton(); socket.emit('radio_tune', { key: radioKey }); }, 3000));
socket.on('player_state', () => { if (!document.getElementById('btn-radio') || document.getElementById('btn-radio').classList.contains('hidden')) radioButton(); });

// rádióhirdetés: rövid értesítés, ha nincs nyitva a rádió
socket.on('radio_ad', (d) => { if (d && d.text && !radioOpen() && typeof showToast === 'function') showToast(`${d.from}: ${d.text}`); });
