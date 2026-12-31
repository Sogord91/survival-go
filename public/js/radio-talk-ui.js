// radio-talk-ui.js – v0.2: RÁDIÓBESZÉLGETÉS. A rádiós elmondja a történetet és a feladatot, te visszakérdezhetsz,
// aztán ELVÁLLALOM vagy MOST NEM. Elvállalás után feljön a feladat (hova menj, mit csinálj). A régi beszélgetések visszanézhetők.
// Szöveg: public/js/radioquest.js (TALK) · szerver: radio_reply, chain_claim {id:'radio'}
// Ha van /images/ui/radio_frame.webp, az lesz a keret háttere (a kijelző helye a képen: RT_SCREEN).
// a walkie-talkie kijelzője a képen (százalékban), és az alsó panel helye (a térkép fölött)
// a képből csak a kijelzős sáv látszik (a kép magasságának 22–62%-a); ezen belül a kijelző helye
const RT_ART = { from: 0.22, to: 0.62 }, RT_LCD = { left: 28.6, top: 40, width: 33.6, height: 19 };
let rtShown = {}, rtTyping = null;
const rtE = (s) => (typeof escapeAttr === 'function' ? escapeAttr(String(s)) : String(s));
function rtModal() {
    let m = document.getElementById('rt-modal'); if (m) return m;
    document.body.insertAdjacentHTML('beforeend', `<div id="rt-modal" class="fixed inset-0 modal hidden" style="display:flex;align-items:center;justify-content:center;padding:10px;z-index:3100">
        <div id="rt-box" class="rt-box"><div class="rt-head"><span>ADÓ-VEVŐ</span><span class="rt-sig"><i></i><i></i><i></i><i></i></span><button onclick="closeRadioTalk()" aria-label="Bezár">✕</button></div>
        <div class="rt-art"><div id="rt-lcd" class="rt-lcd"><b>104,3 MHz</b><span class="rt-sig"><i></i><i></i><i></i><i></i></span><em id="rt-tx">KÉSZENLÉT</em></div></div>
        <div class="rt-low"><div id="rt-screen" class="rt-screen"></div><div id="rt-actions" class="rt-actions"></div></div></div></div>`);
    if (!document.getElementById('rt-css')) document.head.insertAdjacentHTML('beforeend', `<style id="rt-css">
        #rt-modal.hidden{display:none!important}
        .rt-box{position:relative;width:100%;max-width:430px;max-height:92vh;display:flex;flex-direction:column;background:#3f4430;border:3px solid #15170f;border-radius:16px;box-shadow:inset 0 0 0 2px #5a604a,0 10px 30px rgba(0,0,0,.6);padding:12px}
        .rt-low{display:flex;flex-direction:column;flex:1;min-height:0}
        .rt-lcd{display:none}
        .rt-art{display:none}
        .rt-head{display:flex;align-items:center;gap:8px;margin:0 4px 8px;font:800 12px var(--sg-mono, monospace);letter-spacing:.2em;color:#d9cfa8}
        .rt-head span:first-child{flex:1}.rt-head button{color:#d9cfa8;font:800 18px var(--sg-font);background:rgba(0,0,0,.35);border:0;border-radius:6px;padding:2px 9px}
        .rt-sig{display:flex;gap:2px;align-items:flex-end;height:14px}.rt-sig i{width:3px;background:#e3b04a}.rt-sig i:nth-child(1){height:5px}.rt-sig i:nth-child(2){height:8px}.rt-sig i:nth-child(3){height:11px}.rt-sig i:nth-child(4){height:14px;background:#5a604a}
        .rt-screen{flex:1;min-height:220px;overflow-y:auto;background:#0d120a;border:3px solid #15170f;border-radius:8px;padding:10px 12px;font:500 14px/1.55 var(--sg-mono, monospace);color:#e3b04a;box-shadow:inset 0 0 22px rgba(227,176,74,.08)}
        .rt-screen p{margin:6px 0}.rt-screen .me{color:#a7d66f;text-align:right}.rt-screen .sys{color:#6f7a5a;text-align:center;font-size:12px}.rt-screen .old{opacity:.5}
        .rt-box.img{padding:0 10px 10px;overflow:hidden}
        .rt-box.img .rt-art{display:block;position:relative;margin:0 -10px 8px;aspect-ratio:9/6.4;background:#15170f url(/images/ui/radio_frame.webp) no-repeat;background-size:100% auto;background-position:0 36.67%}
        .rt-box.img .rt-art:after{content:'';position:absolute;left:0;right:0;bottom:0;height:22%;background:linear-gradient(transparent,#3f4430)}
        .rt-box.img .rt-head{position:absolute;top:8px;left:10px;right:10px;margin:0;z-index:2;text-shadow:0 1px 3px #000}.rt-box.img .rt-head .rt-sig{display:none}
        .rt-box.img .rt-lcd .rt-sig{display:flex}.rt-box.img .rt-lcd{display:flex;position:absolute;left:31.3%;top:46.2%;width:26%;height:34%;transform:rotate(-15.3deg);transform-origin:50% 50%;flex-direction:column;align-items:center;justify-content:center;gap:6px;font:800 13px var(--sg-mono, monospace);color:#e3b04a;text-shadow:0 0 6px rgba(227,176,74,.5)}
        .rt-lcd em{font-style:normal;font-size:11px;letter-spacing:.2em;color:#8a8a6a}.rt-lcd em.on{color:#ff6a4a;animation:rtBlink 1s steps(2) infinite}
        .rt-box.img .rt-screen{min-height:150px;font-size:13.5px}
        .rt-screen p{margin:6px 0}.rt-screen .me{color:#a7d66f;text-align:right}.rt-screen .sys{color:#6f7a5a;text-align:center;font-size:12px}.rt-screen .old{opacity:.5}
        .rt-cur{display:inline-block;width:8px;height:14px;background:#e3b04a;vertical-align:-2px;margin-left:2px;animation:rtBlink 1s steps(2) infinite}
        @keyframes rtBlink{50%{opacity:0}}
        .rt-actions{display:flex;flex-direction:column;gap:7px;margin-top:10px}
        .rt-box.img .rt-actions{margin-top:7px}
        .rt-row{display:flex;gap:6px}
        .rt-b{flex:1;padding:11px 8px;border:2px solid var(--sg-dark, #15170f);border-radius:0;font:800 11px var(--sg-font);letter-spacing:.14em;text-transform:uppercase;background:var(--sg-pocket, #2a2c21);color:#c9c4b4}
        .rt-b.go{background:#59652f;color:var(--sg-thread, #e9e3cf)}
        .rt-b.q{padding:8px;background:transparent;border:1px solid rgba(214,180,106,.7);color:var(--sg-gold, #d6b46a);letter-spacing:.08em}
        .rt-task{background:#262a1d;border:2px solid var(--sg-dark, #15170f);box-shadow:inset 0 0 0 1px rgba(214,180,106,.45);padding:9px 11px;color:#e9e3cf;font:500 13px/1.4 var(--sg-font)}
        .rt-task b{display:block;font:800 11px var(--sg-font);letter-spacing:.14em;color:#f5c45a}.rt-task .t{font:800 15px var(--sg-font);margin:2px 0}
    </style>`);
    const img = new Image(); img.onload = () => { const b = document.getElementById('rt-box'); if (b) b.classList.add('img'); }; img.src = '/images/ui/radio_frame.webp';
    return document.getElementById('rt-modal');
}
function openRadioTalk() { rtModal().classList.remove('hidden'); rtCrackle(0.7); radioTalkRender(true); }
function closeRadioTalk() { const m = document.getElementById('rt-modal'); if (m) m.classList.add('hidden'); clearInterval(rtTyping); rtTyping = null; }
// a beszélgetés sorai az aktuális állapotból: [szöveg, kié ('r' rádió, 'me' te, 'sys'), régi-e]
function rtLines(sq) {
    const R = window.SurvivalRadioQuest, idx = R.stepIndex(sq), out = [];
    for (let i = 0; i < Math.min(idx, R.STEPS.length); i++) { const T = R.TALK[R.STEPS[i].key] || {}; (T.talk || []).forEach(t => out.push([t, 'r', 1])); if (T.done) out.push([T.done, 'r', 1]); out.push(['~ ~ ~', 'sys', 1]); }
    if (idx >= R.STEPS.length) return out;
    const st = R.STEPS[idx], T = R.TALK[st.key] || {};
    out.push([`~ ~ recsegés ~ ~ ${st.title}`, 'sys', 0]);
    (T.talk || []).forEach(t => out.push([t, 'r', 0]));
    (sq.asked || []).forEach(i => { const q = (T.ask || [])[i]; if (q) { out.push([q[0], 'me', 0]); out.push([q[1], 'r', 0]); } });
    if (sq.no > 0 && sq.acc !== idx) { out.push(['Most nem.', 'me', 0]); out.push([sq.no === 1 ? (T.no || 'Rendben.') : R.NO_MORE[Math.min(sq.no - 2, R.NO_MORE.length - 1)], 'r', 0]); }
    if (sq.acc === idx) { out.push(['Elvállalom.', 'me', 0]); if (T.yes) out.push([T.yes, 'r', 0]); }
    if (sq.ready && T.done) out.push([T.done, 'r', 0]);
    return out;
}
function radioTalkRender(fresh) {
    const scr = document.getElementById('rt-screen'), act = document.getElementById('rt-actions'); if (!scr || !act) return;
    const R = window.SurvivalRadioQuest, sq = typeof player !== 'undefined' && player ? player.radioQuest : null;
    if (!R || !sq || !sq.start || sq.skip) { scr.innerHTML = '<p class="sys">~ ~ csak zúgás ~ ~</p>'; act.innerHTML = ''; return; }
    const lines = rtLines(sq), idx = R.stepIndex(sq), key = idx + ':' + lines.length;
    const seen = rtShown[idx] === undefined ? (fresh ? lines.filter(l => l[2]).length : lines.length) : rtShown[idx];
    const html = (l) => l[1] === 'sys' ? `<p class="sys${l[2] ? ' old' : ''}">${rtE(l[0])}</p>` : `<p class="${l[1] === 'me' ? 'me' : ''}${l[2] ? ' old' : ''}">${l[1] === 'me' ? rtE(l[0]) + ' &lt;' : '&gt; ' + rtE(l[0])}</p>`;
    clearInterval(rtTyping); rtTyping = null;
    scr.innerHTML = lines.slice(0, seen).map(html).join('');
    let n = seen;
    const next = () => {
        const tx = document.getElementById('rt-tx'); if (tx) { const on = n < lines.length; tx.textContent = on ? 'ADÁS' : 'KÉSZENLÉT'; tx.classList.toggle('on', on); }
        if (n >= lines.length) { clearInterval(rtTyping); rtTyping = null; rtShown[idx] = lines.length; scr.insertAdjacentHTML('beforeend', '<span class="rt-cur"></span>'); scr.scrollTop = scr.scrollHeight; rtActions(sq, act); return; }
        const l = lines[n++]; scr.querySelectorAll('.rt-cur').forEach(c => c.remove()); scr.insertAdjacentHTML('beforeend', html(l)); scr.scrollTop = scr.scrollHeight; if (l[1] === 'r') rtCrackle(0.12);
    };
    act.innerHTML = '';
    if (n >= lines.length) next(); else { rtTyping = setInterval(next, 900); next(); }
    void key;
}
function rtActions(sq, act) {
    const R = window.SurvivalRadioQuest, idx = R.stepIndex(sq);
    if (idx >= R.STEPS.length) { act.innerHTML = '<div class="rt-row"><button class="rt-b" onclick="closeRadioTalk()">KIKAPCSOL</button></div>'; return; }
    const st = R.STEPS[idx], T = R.TALK[st.key] || {};
    if (sq.ready) { act.innerHTML = `<div class="rt-row"><button class="rt-b go" onclick="socket.emit('chain_claim',{id:'radio'})">ÁTVESZEM</button></div>`; return; }
    if (sq.acc !== idx) {
        const qs = (T.ask || []).map((q, i) => (sq.asked || []).includes(i) ? '' : `<div class="rt-row"><button class="rt-b q" onclick="socket.emit('radio_reply',{a:'ask',i:${i}})">${rtE(q[0]).toUpperCase()}</button></div>`).join('');
        act.innerHTML = `<div class="rt-row"><button class="rt-b go" onclick="socket.emit('radio_reply',{a:'yes'})">ELVÁLLALOM</button><button class="rt-b" onclick="socket.emit('radio_reply',{a:'no'});">MOST NEM</button></div>${qs}`;
        return;
    }
    // elvállalt feladat: hova, mit
    let extra = '';
    if (st.mark) { const mk = sq.mark, pos = typeof playerMarker !== 'undefined' && playerMarker ? playerMarker.getLatLng() : null; const d = mk && pos && typeof map !== 'undefined' ? Math.round(map.distance(pos, [mk.lat, mk.lng])) : null;
        extra = mk ? `${rtE(mk.name)}${d !== null ? ` · ${d} m` : ''}` : 'Keresem a helyet: sétálj pár lépést, amíg a térkép betölt.'; }
    else if (st.meters) { const m = Math.max(0, ((player.stats && player.stats.walkedMeters) || 0) - ((sq.base && sq.base.walkedMeters) || 0)); extra = `${(Math.min(m, st.meters) / 1000).toFixed(2).replace('.', ',')} / ${st.meters / 1000} km`; }
    else if (st.level) extra = `Most: ${player.level || 1}. szint`;
    const rw = [st.xp ? `+${st.xp} XP` : '', ...(st.items || []).map(it => (typeof itemDatabase !== 'undefined' && itemDatabase[it.key] ? itemDatabase[it.key].name : it.key) + (it.count > 1 ? ' ×' + it.count : ''))].filter(Boolean).join(', ');
    act.innerHTML = `<div class="rt-task"><b>FELADAT</b><div class="t">${rtE(st.title)}</div>${extra ? `<div>${extra}</div>` : ''}<div style="color:#a7a28f;margin-top:3px">${rtE(st.hint || '')}</div><div style="color:#a7a28f;margin-top:3px">Jutalom: ${rtE(rw)}</div></div>
        <div class="rt-row">${st.mark && sq.mark ? `<button class="rt-b go" onclick="closeRadioTalk();radioShowMark()">MUTASD A TÉRKÉPEN</button><button class="rt-b q" onclick="socket.emit('radio_remark')">MÁSIK HELY</button>` : `<button class="rt-b" onclick="closeRadioTalk()">RENDBEN</button>`}</div>`;
}
// rövid recsegés (szűrt zaj)
function rtCrackle(sec) {
    try {
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
        const ctx = window.__rtCtx = window.__rtCtx || new AC(); const len = Math.floor(ctx.sampleRate * sec), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (Math.random() < 0.97 ? 0.25 : 0.9) * (1 - i / len);
        const src = ctx.createBufferSource(); src.buffer = buf; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 0.8;
        const g = ctx.createGain(); g.gain.value = 0.08; src.connect(f); f.connect(g); g.connect(ctx.destination); src.start();
    } catch (e) { /* nincs hang */ }
}
if (typeof socket !== 'undefined' && socket) {
    socket.on('radio_result', (d) => { if (d && !d.success && d.message && typeof showToast === 'function') showToast(d.message); setTimeout(() => radioTalkRender(false), 150); });
    socket.on('tutorial_result', () => { const m = document.getElementById('rt-modal'); if (m && !m.classList.contains('hidden')) setTimeout(() => radioTalkRender(false), 200); });
}
