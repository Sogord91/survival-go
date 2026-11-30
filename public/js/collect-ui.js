// collect-ui.js – TÉLI GYŰJTEMÉNYEK a játékban (v0.1.75): gyűjtőlap ablak, kártya a Küldetés ablakban, képeslap- és naplóolvasó
(function () {
    const E = (s) => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const C = () => window.SurvivalCollect;
    const DB = () => (typeof itemDatabase !== 'undefined' ? itemDatabase : {});
    const RAR = { common: 'gyakori', rare: 'ritka', epic: 'nagyon ritka', legend: 'legendás' };
    const testOn = () => (typeof winterTestMode !== 'undefined' && winterTestMode);
    const cols = () => (typeof player !== 'undefined' && player && player.collections) || {};
    const inBag = (key) => (typeof player !== 'undefined' && player && player.inventory ? player.inventory.filter(s => s.key === key).reduce((a, s) => a + s.count, 0) : 0);
    const progress = (coll) => C().progress(cols(), coll);
    const pending = () => Object.keys(C().COLLECTION_OF).filter(k => inBag(k) > 0 && !progress(C().COLLECTION_OF[k]).have.includes(k));

    // kártya a Küldetés ablakban (az adventi naptár és a kerék mellett)
    window.collectCardHtml = function () {
        if (!C() || typeof player === 'undefined' || !player) return '';
        const g = progress('globes'), p = progress('postcards');
        if (!C().active(Date.now(), testOn()) && !g.n && !p.n) return '';
        const pend = pending().length;
        return `<button class="sg-adv-card${pend ? ' hot' : ''}" onclick="openCollectFromQuest()"><span class="sg-adv-card-ic">🔮</span>
            <span><b>FAGYOS CSEND · GYŰJTEMÉNY</b><small>${pend ? `${pend} új darab vár a gyűjtőlapra!` : `Hógömb ${g.n}/${g.total} · Képeslap ${p.n}/${p.total}`}</small></span><span class="sg-adv-card-go">›</span></button>`;
    };
    window.openCollectFromQuest = function () { const q = document.getElementById('quest-modal'); if (q) q.classList.add('hidden'); openCollect(); };

    function modal() {
        let m = document.getElementById('collect-modal');
        if (!m) {
            m = document.createElement('div');
            m.id = 'collect-modal';
            m.className = 'fixed inset-0 modal hidden flex items-center justify-center p-3 z-[3150]';
            m.innerHTML = `<div class="hud-panel w-full max-w-md rounded-2xl p-4 clipped-panel shadow-2xl sg-adv-panel flex flex-col" style="max-height:92vh">
                <div class="sg-fc-banner"><div><div class="sg-adv-h">❄ FAGYOS CSEND</div><div class="sg-adv-sub">GYŰJTEMÉNY · HÓGÖMBÖK ÉS KÉPESLAPOK</div></div>
                <button onclick="closeCollect()" class="sg-fc-x">✕</button></div><div id="collect-body" style="overflow-y:auto"></div></div>`;
            m.addEventListener('click', (e) => { if (e.target === m) closeCollect(); });
            document.body.appendChild(m);
        }
        return m;
    }
    window.closeCollect = function () { const m = document.getElementById('collect-modal'); if (m) m.classList.add('hidden'); };
    window.openCollect = function () { modal().classList.remove('hidden'); renderCollect(); };

    function milestonesHtml(coll) {
        const d = C().COLLECTIONS[coll], pr = progress(coll), got = (cols().got && cols().got[coll]) || [];
        const pct = Math.round(pr.n / pr.total * 100);
        return `<div class="gy-bar"><i style="width:${pct}%"></i>${d.milestones.map(m => `<b class="${got.includes(m.n) ? 'on' : ''}" style="left:${Math.round(m.n / pr.total * 100)}%">${m.n}</b>`).join('')}</div>
            <div class="gy-ms">${d.milestones.map(m => `<div class="${got.includes(m.n) ? 'on' : ''}"><b>${m.n} ${E(d.item)}:</b> ${E(m.text)}${got.includes(m.n) ? ' · megvan' : ''}</div>`).join('')}</div>`;
    }
    function slotHtml(coll, e, idx) {
        const it = DB()[e.key] || {}, pr = progress(coll), have = pr.have.includes(e.key), bag = inBag(e.key);
        const img = typeof tileIconHtml === 'function' ? tileIconHtml(it) : '';
        const label = have || bag ? E(it.name.replace(/^(Arany )?Hógömb – |^Képeslap – /, '')) : (coll === 'postcards' ? `${idx + 1}. lap` : '???');
        if (have) return `<button class="gy-slot on" onclick="viewCollectible('${e.key}')"><div class="gy-img">${img}</div><span>${label}</span>${bag ? `<em>+${bag}</em>` : ''}</button>`;
        if (bag) return `<button class="gy-slot new" onclick="socket.emit('collect_add',{key:'${e.key}'})"><div class="gy-img">${img}</div><span>${label}</span><strong>FELTESZEM</strong></button>`;
        return `<div class="gy-slot off"><div class="gy-img">${img}</div><span>${label}</span><small>${coll === 'globes' ? RAR[it.rarity] || '' : ''}</small></div>`;
    }
    function renderCollect() {
        const body = document.getElementById('collect-body'); if (!body || !C()) return;
        const on = C().active(Date.now(), testOn());
        const g = progress('globes'), p = progress('postcards');
        const diaryOpen = ((cols().got && cols().got.postcards) || []).includes(8);
        body.innerHTML = `<p class="gy-p">${on ? 'December 1. és január 6. között átkutatáskor <b>hógömböket</b> és <b>régi karácsonyi képeslapokat</b> találhatsz. Tedd őket a gyűjtőlapra: a lap megmarad, halál után is. Az ismétlődőt eladhatod vagy elcserélheted.' : 'A Fagyos Csend véget ért: új darabok már nem találhatók, de a gyűjtőlapod megmarad.'}</p>
            <div class="gy-h"><span>HÓGÖMBÖK</span><em>${g.n} / ${g.total}</em></div>
            ${milestonesHtml('globes')}
            <div class="gy-grid">${C().COLLECTIONS.globes.list.map((e, i) => slotHtml('globes', e, i)).join('')}</div>
            <div class="gy-h"><span>RÉGI KÉPESLAPOK</span><em>${p.n} / ${p.total}</em></div>
            ${milestonesHtml('postcards')}
            <div class="gy-grid pc">${C().COLLECTIONS.postcards.list.map((e, i) => slotHtml('postcards', e, i)).join('')}</div>
            <p class="gy-p">A képeslapokat egy apa írta haza a feleségének és a három gyerekének, 2023 decemberében, amikor messze dolgozott, hogy szép karácsonyuk legyen. A gyűjtőlapon koppints rájuk, és elolvashatod.</p>
            ${diaryOpen ? '<button class="sg-tu-big" onclick="readDiary()">A REJTETT NAPLÓ OLVASÁSA</button>' : '<div class="gy-lock">Mind a 8 képeslap után megnyílik egy rejtett napló.</div>'}`;
    }
    // hógömb / képeslap megnyitása (v0.1.75): nagy téli kép a nevezetességről; a képeslapnál alatta a hátoldal üzenete
    window.viewCollectible = function (key) {
        const it = DB()[key]; if (!it) return;
        modal().classList.remove('hidden');
        const body = document.getElementById('collect-body'); if (!body) return;
        const icon = typeof tileIconHtml === 'function' ? tileIconHtml(it) : '';
        const pc = it.collect === 'postcards';
        body.innerHTML = `<div class="gy-view${pc ? ' pc' : ''}"><div class="gy-big"><img src="/images/collect/${key}.webp" alt="" onerror="this.parentNode.classList.add('noimg');this.remove()"><div class="gy-big-ic">${icon}</div></div>
                ${pc ? '' : `<div class="gy-mini">${icon}</div>`}
                <div class="gy-view-t">${E(it.name)}</div>
                ${pc ? `<div class="gy-card"><div class="gy-card-txt">${E(it.note || '')}</div></div>` : `<div class="gy-view-d">${E(it.scene || it.desc || '')}</div>`}</div>
            <button class="sg-tu-big sg-tu-ghost" onclick="openCollect()">VISSZA A GYŰJTŐLAPHOZ</button>`;
    };
    window.readPostcard = window.viewCollectible;
    window.readDiary = function () {
        const D = C().DIARY, body = document.getElementById('collect-body'); if (!body) return;
        modal().classList.remove('hidden');
        body.innerHTML = `<div class="gy-card diary"><div class="gy-card-t">${E(D.title)}</div>${D.text.map(t => `<p class="gy-card-txt">${E(t)}</p>`).join('')}</div>
            <button class="sg-tu-big sg-tu-ghost" onclick="openCollect()">VISSZA A GYŰJTŐLAPHOZ</button>`;
    };
    socket.on('collect_result', (d) => {
        if (!d) return;
        if (typeof showToast === 'function') showToast(d.message); else if (typeof logMessage === 'function') logMessage(d.message);
        const m = document.getElementById('collect-modal');
        setTimeout(() => { if (d.diary) readDiary(); else if (m && !m.classList.contains('hidden')) renderCollect(); }, 250);
    });
    // a játékos adatai frissültek: ha nyitva a gyűjtőlap, újrarajzoljuk
    window.collectPlayerUpdated = function () { const m = document.getElementById('collect-modal'); if (m && !m.classList.contains('hidden') && document.querySelector('#collect-body .gy-grid')) renderCollect(); };
})();
