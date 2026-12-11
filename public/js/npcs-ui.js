// npcs-ui.js – NPC-K (v0.1.110): beszélgetőablak, vándorok a térképen, megbízások a Küldetés ablakban.
// Az állandó szereplők a helyükhöz tartozó épületre koppintva érhetők el (körmenü), a vándorok a térképen látszanak.
(function () {
    const N = () => window.SurvivalNpcs;
    const E = (s) => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const iname = (k) => (typeof itemDatabase !== 'undefined' && itemDatabase[k] ? itemDatabase[k].name : k);
    const st = () => (player && player.npc) || { a: {}, story: {}, rep: {}, rc: {}, tr: {} };
    const portrait = (k, cls) => `<img class="${cls}" src="/images/npcs/${k}.webp" alt="" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'${cls} emo',textContent:'${N().NPCS[k].icon}'}))">`;
    let cur = null; // { npc, where: { buildingId } | { wid } }
    let don = null; // v0.1.134: adomány nézet – { sel: { idx: true } }

    // ugyanaz, mint a szerveren (offerFor)
    function offerFor(k) {
        const S = st(), story = N().STORY[k] || [], si = (S.story && S.story[k]) || 0;
        if (S.a && S.a[k]) return null;
        if (si < story.length) return (player.level || 1) >= (story[si].lvl || 1) ? { ref: { r: 0, i: si } } : { lvl: story[si].lvl };
        if (!N().WISH[k] && !(N().REPEAT[k] || []).length) return null;
        const at = (S.rep && S.rep[k]) || 0;
        if (Date.now() < at) return { wait: at - Date.now() };
        const dc = (S.dc && S.dc[k]) || {}, today = N().dayKey(Date.now()), done = dc.d === today ? dc.n : 0;
        const kk = N().trustLevel((S.tr && S.tr[k]) || 0), ref = { r: 1, g: 1, i: (S.rc && S.rc[k]) || 0, d: done };
        if (kk) ref.k = kk;
        return { ref };
    }
    // v0.1.129: Szilvánusz atya áldása (a legmagasabb bizalmi szinten)
    function blessHtml(k) {
        const B = N().BLESS; if (!B || k !== B.npc) return '';
        if (player && player.blessing > 0) return '<div class="npc-bless on">Áldás rajtad: ha meghalsz, a holmid 0,5–1 km-re marad, nem kopik, és senki nem őrzi.</div>';
        return `<div class="npc-bless">A ${B.level}. bizalmi szinten megáld: ha meghalsz, a holmid közelebb marad, nem kopik, és senki nem őrzi. Megbízással és a fölösleges holmid odaadásával is gyűjtheted a bizalmat.</div>`;
    }
    // v0.1.129: bizalmi sáv a párbeszéd tetején (csak az állandó szereplőknél)
    function trustHtml(k) {
        if (!N().trustInfo) return '';
        const t = N().trustInfo((st().tr || {})[k] || 0);
        const pct = t.next ? Math.round((t.pts - t.min) / (t.next - t.min) * 100) : 100;
        const T = N().TRUST, g = T.gift(t.k);
        return `<div class="npc-trust"><div class="npc-trust-h"><b>Bizalom: ${E(t.name)}</b><span>${t.next ? `${t.pts - t.min} / ${t.next - t.min} pont` : 'legmagasabb szint'}</span></div><div class="npc-bar"><i style="width:${pct}%"></i></div><small>Minden teljesített megbízás +${T.PER} bizalmi pont. Szintlépés után nagyobb megbízásokat ad, és többet is fizet${g ? `; ajándék esélye: ${Math.round(g * 100)}%` : ''}.</small>${blessHtml(k)}</div>`;
    }
    const cnt = (k) => (player.inventory || []).reduce((n, s) => n + ((k.slice(0, 4) === 'any:' ? (typeof itemDatabase !== 'undefined' && itemDatabase[s.key] && itemDatabase[s.key].type === k.slice(4)) : s.key === k) ? s.count : 0), 0);
    const hrs = (ms) => { const h = Math.ceil(ms / 3600000); return h <= 1 ? 'egy óra múlva' : `${h} óra múlva`; };

    function rewardHtml(q) {
        const R = q.reward || {}, parts = [];
        if (R.xp) parts.push(`+${R.xp} XP`);
        if (R.money) parts.push(window.SurvivalMoney ? SurvivalMoney.ftx(R.money) : R.money * 100 + ' Ft');
        Object.entries(R.items || {}).forEach(([k, n]) => parts.push(`${n > 1 ? n + ' ' : ''}${iname(k)}`));
        const dn = q.daily !== undefined && q.daily < 1 ? `<div class="npc-note">Ma már sokat segítettél neki: ez a megbízás ${Math.round(q.daily * 100)}%-os XP-t és pénzt ér (a bizalom teljes).</div>` : '';
        return `<div class="npc-rw"><b>JUTALOM</b> ${E(parts.join(' · '))}</div>${dn}`;
    }
    function stepsHtml(k, q, a) {
        return q.steps.map((s, i) => {
            const done = a && i < a.s, now = a && i === a.s;
            let extra = '';
            if (now && s.t === 'ev') { const p = Math.min(s.n, a.n || 0); extra = `<div class="npc-bar"><i style="width:${Math.round(p / s.n * 100)}%"></i><span>${s.kind === 'move' ? `${(p / 1000).toFixed(1)} / ${(s.n / 1000).toFixed(1)} km` : `${p} / ${s.n}`}</span></div>`; }
            if (now && s.t === 'bring') extra = `<div class="npc-have">${Object.entries(s.items).map(([key, n]) => `<span class="${cnt(key) >= n ? 'ok' : ''}">${E(N().anyName(key) || iname(key))}: ${Math.min(n, cnt(key))} / ${n}</span>`).join('')}</div>`;
            return `<div class="npc-st${done ? ' done' : ''}${now ? ' now' : ''}"><span>${done ? '✓' : i + 1}</span><div>${E(N().stepText(s, iname))}${extra}</div></div>`;
        }).join('');
    }

    // v0.1.134: adomány bármelyik állandó szereplőnek
    function donateHtml() {
        const D = N().DONATE, S = st(), today = N().dayKey(Date.now());
        const k = cur.npc, dv = S.dv && S.dv[k] && S.dv[k].d === today ? S.dv[k] : { v: 0, p: 0 };
        const ok = (sl) => { const it = typeof itemDatabase !== 'undefined' && itemDatabase[sl.key]; return it && it.type !== 'event' && !it.ornament; };
        const inv = (player.inventory || []).map((sl, i) => ({ sl, i })).filter(x => x.sl && ok(x.sl));
        const n = Object.keys(don.sel).filter(i => player.inventory[i]).length;
        const ft = (v) => window.SurvivalMoney ? SurvivalMoney.ftx(v) : v * 100 + ' Ft';
        const left = Math.max(0, D.DAY_PTS * D.PER - dv.v);
        const cells = inv.map(({ sl, i }) => `<button class="inv-tile${don.sel[i] ? ' selected' : ''}" onclick="npcDonPick(${i})" title="${E(iname(sl.key))}">${tileIconHtml(Object.assign({ _key: sl.key }, itemDatabase[sl.key]))}${sl.count > 1 ? `<span class="tile-count">×${sl.count}</span>` : ''}</button>`).join('');
        return `<div class="sg-tip npc-note">Bármilyen fölösleges holmit odaadhatsz ${E(D.who[k] || '')}. Pénzt nem kapsz érte, de nő nála a bizalmad: ${ft(D.PER)} értékenként 1 pont, naponta legfeljebb ${D.DAY_PTS} (ennyit egy megbízás ad).</div>
            <div class="npc-rw"><b>MA</b> ${dv.p} / ${D.DAY_PTS} bizalmi pont${dv.p < D.DAY_PTS ? ` · a teljeshez még kb. ${ft(left)} értékű adomány kell` : ' · a mai bizalmat megkaptad'}</div>
            <div class="grid grid-cols-6 gap-1 mt-2" style="max-height:38vh;overflow:auto">${cells || '<span class="npc-note">Nincs nálad adományozható holmi.</span>'}</div>
            <div class="npc-note">Koppints a tárgyakra (az egész halmot adod oda). Kijelölve: ${n}</div>`;
    }
    window.npcDonPick = function (i) { if (!don) return; if (don.sel[i]) delete don.sel[i]; else don.sel[i] = true; render(); };
    window.npcDonOpen = function () { don = { sel: {} }; render(); };
    window.npcDonBack = function () { don = null; render(); };
    window.npcDonSend = function () {
        if (!cur || !don) return;
        const list = Object.keys(don.sel).map(Number).filter(i => player.inventory[i]).map(i => ({ idx: i, key: player.inventory[i].key, count: player.inventory[i].count || 1 }));
        if (!list.length) return;
        don.sel = {};
        socket.emit('npc_donate', Object.assign({ npc: cur.npc, list }, cur.where));
    };

    function render() {
        if (!cur || !N()) return;
        if (don && N().DONATE.npcs.includes(cur.npc)) {
            const k = cur.npc, n = N().NPCS[k];
            let m = document.getElementById('npc-modal');
            if (!m) { m = document.createElement('div'); m.id = 'npc-modal'; m.className = 'fixed inset-0 modal hidden flex items-center justify-center p-4 z-[3500]'; document.body.appendChild(m); }
            m.innerHTML = `<div class="hud-panel w-full max-w-sm rounded-2xl p-4 shadow-2xl clipped-panel border-amber-500/70 npc-box">
                <div class="npc-head">${portrait(k, 'npc-pic')}<div><div class="npc-name">${E(n.name)}</div><div class="npc-role">adomány ${E(N().DONATE.who[k] || '')}</div></div><button class="npc-x" onclick="npcClose()">✕</button></div>
                ${trustHtml(k)}${donateHtml()}
                <div class="npc-btns"><button class="npc-btn main" onclick="npcDonSend()">Adományozom</button><button class="npc-btn ghost" onclick="npcDonBack()">Vissza</button></div></div>`;
            m.classList.remove('hidden');
            return;
        }
        const k = cur.npc, n = N().NPCS[k], S = st(), a = S.a && S.a[k];
        let say = n.hello, body = '', btns = '';
        const go = (ev, label, cls) => `<button class="npc-btn ${cls || ''}" onclick="npcSend('${ev}')">${label}</button>`;
        if (a) {
            const q = N().questOf(k, a), step = q.steps[a.s], ready = a.s >= q.steps.length;
            say = ready ? `Na? Megcsináltad, amit kértem? (${q.title})` : step.t === 'bring' ? q.say : step.t === 'visit' ? `Még mindig itt vagy? Indulj, ${E(N().NPCS[step.npc].place)} keresd.` : 'Szólj, ha végeztél. A Zóna nem vár.';
            body = `<div class="npc-qt">${E(q.title)}</div>${stepsHtml(k, q, a)}${rewardHtml(q)}`;
            if (ready) btns += go('npc_turnin', 'Átveszem a jutalmat', 'main');
            else if (step.t === 'bring') btns += go('npc_turnin', 'Átadom', 'main');
            btns += go('npc_abandon', 'Feladom', 'ghost');
        } else {
            const off = offerFor(k);
            if (off && off.ref) {
                const q = N().questOf(k, off.ref);
                say = q.say;
                body = `<div class="npc-qt">${E(q.title)}${off.ref.r ? ' <small>(ismétlődő)</small>' : ''}</div>${stepsHtml(k, q, null)}${rewardHtml(q)}${off.ref.r && N().TRUST.gift(off.ref.k || 0) ? `<div class="npc-note">Bizalmi ajándék esélye: ${Math.round(N().TRUST.gift(off.ref.k) * 100)}%</div>` : ''}`;
                btns += go('npc_accept', 'Elvállalom', 'main');
            } else if (off && off.lvl) say = `${n.hello} ...Bár te még elég zöldfülűnek tűnsz. Gyere vissza, ha megedződtél. (${off.lvl}. szinttől)`;
            else if (off && off.wait) say = off.daily ? 'Mára ennyi volt, köszönöm a sok segítséget. Holnap gyere vissza!' : `Most nincs több dolgom neked. Gyere vissza ${hrs(off.wait)}.`;
            else say = n.wander ? 'Köszönök mindent. Talán még összefutunk.' : 'Most nincs dolgom neked.';
        }
        if (N().DONATE && N().DONATE.npcs.includes(k) && !n.wander) btns += go('', 'Odaadom a fölösleget', '').replace("npcSend('')", 'npcDonOpen()');
        // máshonnan ide küldött megbízások
        const here = Object.entries(S.a || {}).filter(([kk, aa]) => { const q = N().questOf(kk, aa), s = q && q.steps[aa.s]; return s && s.t === 'visit' && s.npc === k; });
        const sent = here.length ? `<div class="npc-note">Ide küldtek: ${here.map(([kk, aa]) => E(N().questOf(kk, aa).title)).join(', ')}. Ha elég messze vagy onnan, ahol a megbízást kaptad, ez a lépés kész.</div>` : '';
        let m = document.getElementById('npc-modal');
        if (!m) { m = document.createElement('div'); m.id = 'npc-modal'; m.className = 'fixed inset-0 modal hidden flex items-center justify-center p-4 z-[3500]'; document.body.appendChild(m); }
        m.innerHTML = `<div class="hud-panel w-full max-w-sm rounded-2xl p-4 shadow-2xl clipped-panel border-amber-500/70 npc-box">
            <div class="npc-head">${portrait(k, 'npc-pic')}<div><div class="npc-name">${E(n.name)}</div><div class="npc-role">${E(n.role)}</div></div><button class="npc-x" onclick="npcClose()">✕</button></div>
            ${trustHtml(k)}<div class="npc-say">${E(say)}</div>${sent}${body}
            <div class="npc-btns">${btns}${go('', 'Viszlát', 'ghost').replace("npcSend('')", 'npcClose()')}</div></div>`;
        m.classList.remove('hidden');
    }
    window.npcOpen = function (k, where) {
        if (!N() || !N().NPCS[k]) return;
        cur = { npc: k, where: where || {} }; don = null;
        render();
        socket.emit('npc_talk', Object.assign({ npc: k }, cur.where));
    };
    window.npcClose = function () { cur = null; don = null; const m = document.getElementById('npc-modal'); if (m) m.classList.add('hidden'); };
    window.npcSend = function (ev) { if (cur) socket.emit(ev, Object.assign({ npc: cur.npc }, cur.where)); };
    socket.on('npc_result', (d) => {
        if (!d) return;
        const msg = d.error || d.message;
        if (msg) { if (typeof logMessage === 'function') logMessage((d.error ? '⚠️ ' : '💬 ') + msg); if (typeof showToast === 'function') showToast(msg); }
        if (d.success && typeof playSound === 'function') playSound('craft');
        setTimeout(render, 60);
    });

    // körmenü: az épületnél álló szereplők
    window.npcActionsFor = function (b) {
        if (!N()) return [];
        return N().npcsAt(b, (x) => SurvivalBuildings.traderAt(x)).map(k => {
            const a = st().a && st().a[k], off = !a && offerFor(k);
            const mark = a ? (N().questOf(k, a) && a.s >= N().questOf(k, a).steps.length ? ' ✓' : '') : (off && off.ref ? ' !' : '');
            return { ic: N().NPCS[k].icon, t: N().NPCS[k].name.split(' ').pop() + mark, js: `npcOpen('${k}',{buildingId:window.__actB.id})` };
        });
    };

    // ---------- vándorok a térképen ----------
    let wand = null, wandMk = null;
    function wTick() { if (typeof socket === 'undefined' || !socket || !player || player.dead) return; socket.emit('wanderers_near'); }
    setTimeout(() => { wTick(); setInterval(wTick, 30000); }, 12000);
    socket.on('wanderers_data', (d) => {
        const w = d && d.w;
        if (typeof map === 'undefined' || !map || typeof L === 'undefined') return;
        if (wandMk && (!w || !wand || wand.id !== w.id)) { map.removeLayer(wandMk); wandMk = null; }
        wand = w;
        if (!w || wandMk) return;
        const n = N() && N().NPCS[w.npc]; if (!n) return;
        wandMk = L.marker([w.lat, w.lng], { icon: L.divIcon({ className: 'custom-icon', html: `<div class="sg-npc-mk"><span class="sg-npc-in">${portrait(w.npc, 'sg-npc-img')}</span><b>!</b></div>`, iconSize: [44, 44], iconAnchor: [22, 22] }), zIndexOffset: 470 }).addTo(map);
        wandMk.on('click', tapWanderer);
        if (typeof huntHint === 'function') huntHint('npc', 'VÁNDOROK', ['Időnként egy vándor bukkan fel a közeledben (a sárga keretes portré). Csak te látod.',
            'Menj oda hozzá (45 m-en belülre), és koppints rá: segítséget kér, és cserébe jutalmat ad. Egy ideig vár rád, aztán továbbáll.',
            'Állandó szereplőket is találsz: a kocsmákban, a kórházakban és gyógyszertárakban, a kereskedőknél, a tanyákon és piacokon, és a templomokban. Koppints a helyre, és válaszd a nevüket.']);
    });
    function tapWanderer() {
        if (!wand) return;
        const n = N().NPCS[wand.npc];
        const here = typeof playerMarker !== 'undefined' && playerMarker ? playerMarker.getLatLng() : null;
        const dist = here ? Math.round(SurvivalBuildings.haversine(here.lat, here.lng, wand.lat, wand.lng)) : null;
        if (dist !== null && dist > N().RANGE + 10) { if (typeof showToast === 'function') showToast(`${n.name} ${dist} m-re van. Menj közelebb (${N().RANGE} m)!`); return; }
        npcOpen(wand.npc, { wid: wand.id });
    }

    // v0.1.153: hol kaptad a megbízást – jelölő a térképen (10 percig, vagy amíg oda nem érsz)
    let npcPin = null;
    window.npcPinClose = function () { if (npcPin && typeof map !== 'undefined' && map) map.removeLayer(npcPin); npcPin = null; }; // v0.1.157: kiikszelhető
    window.npcShowOnMap = function (k) {
        const a = (st().a || {})[k], n = N().NPCS[k];
        if (!a || !Number.isFinite(a.lat) || typeof map === 'undefined' || !map || typeof L === 'undefined') return;
        const qm = document.getElementById('quest-modal'); if (qm) qm.classList.add('hidden');
        if (npcPin) { map.removeLayer(npcPin); npcPin = null; }
        npcPin = L.marker([a.lat, a.lng], { zIndexOffset: 900, icon: L.divIcon({ className: 'custom-icon', html: `<div style="transform:translate(-50%,-100%);position:absolute;white-space:nowrap;padding:4px 8px;border-radius:8px;background:#b45309;color:#fff;font:800 11px var(--sg-font);border:2px solid #f5b83d;box-shadow:0 2px 6px #000;pointer-events:auto;display:flex;align-items:center;gap:8px">${E(n.name)} itt adta a megbízást<b onclick="event.stopPropagation();npcPinClose()" style="display:inline-grid;place-items:center;width:20px;height:20px;border-radius:50%;background:#0006;border:1.5px solid #f5b83d;cursor:pointer;font-size:12px">✕</b></div>`, iconSize: [0, 0] }) }).addTo(map);
        map.setView([a.lat, a.lng], Math.max(map.getZoom(), 17));
        if (typeof showToast === 'function') showToast(`Itt adta a megbízást ${n.name}. ${n.wander ? '' : `Megtalálod bármelyik ilyen helyen is: ${n.place}.`}`);
        const pin = npcPin; setTimeout(() => { if (npcPin === pin && map) { map.removeLayer(pin); npcPin = null; } }, 10 * 60000);
    };
    // ---------- Küldetés ablak: folyamatban lévő megbízások ----------
    window.npcQuestsHtml = function () {
        if (!N() || !player) return '';
        const list = Object.entries(st().a || {}).map(([k, a]) => ({ k, a, q: N().questOf(k, a) })).filter(x => x.q);
        if (!list.length) return '';
        return `<div class="sg-q-head"><span>MEGBÍZÁSOK</span><span>${list.length}</span></div>` + list.map(({ k, a, q }) => {
            const n = N().NPCS[k], ready = a.s >= q.steps.length;
            const where = ready ? (n.wander ? '' : `Kész! Menj vissza ${n.to} (${n.place}) a jutalomért.`) : '';
            return `<div class="npc-ql">${portrait(k, 'npc-qpic')}<div style="flex:1;min-width:0"><div class="sg-q-t">${E(q.title)} <small class="npc-qn">· ${E(n.name)}</small></div>
                ${ready ? `<div class="sg-q-h">${E(where)}</div>` : stepsHtml(k, q, a)}
                ${!n.wander && Number.isFinite(a.lat) ? `<button class="sg-sh-btn" style="margin-top:5px" onclick="npcShowOnMap('${k}')">MUTASD A TÉRKÉPEN, HOL KAPTAM</button>` : ''}</div></div>`;
        }).join('') + '<div style="height:12px"></div>';
    };
})();
