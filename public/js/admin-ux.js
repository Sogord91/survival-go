// admin-ux.js – AZ ADMIN PANEL KÉNYELMI RÉTEGE (v0.1.154)
// • minden ablak (kártya) nagyítható teljes képernyőre (⛶), Esc vagy ✕ zárja
// • kis „?” súgó a fontos adatok mellett: mit mutat, miért fontos, mi a jó érték
// • Áttekintés: összehasonlítás az előző 7 nappal, „Új játékosok útja” (GPS-hiba, első épület, szintek)
// • Teendők: gyanús fiókok, hiányzó épületek és riasztások is
(function () {
    const $ = (id) => document.getElementById(id);
    const E = (s) => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    // ---------- SÚGÓK: [mit mutat, miért fontos, jó érték] (a kártya címének eleje szerint) ----------
    const HELP = {
        'Teendők': ['Minden, ami rád vár: megválaszolatlan üzenetek, hibajelentések, prémium rendelések, gyanús fiókok, hiányzó épületek, riasztások.', 'Egy helyen látod, mivel kell foglalkoznod.', 'Ideális esetben üres.'],
        'Regisztrált': ['Az összes fiók a játék indulása óta.', 'A játék méretét mutatja.', ''],
        'Aktív (24 óra)': ['Hányan léptek be az elmúlt 24 órában. A nyíl az előző hét napi átlagához méri.', 'Ez a legfontosabb napi mutató: mennyi a valódi játékos.', 'Minél több; a regisztráltak 25–35%-a már jó.'],
        'Másnap visszajött': ['A regisztrálók hány százaléka jött vissza a következő napon (és az első héten).', 'Ha nem jönnek vissza, hiába a sok új játékos.', 'Mobiljátékoknál 25–40% már jó.'],
        'Játékidő / fő': ['Egy aktív játékos átlagosan hány percet játszott a kiválasztott időszakban, és mennyi egy alkalom.', 'Ez mutatja meg, mennyire köti le a játék az embereket.', 'Minél több; napi 20–40 perc egy mobiljátéknál már jó.'],
        'Értékelés': ['A játékban adott „Mennyire tetszik?” válaszok átlaga (1–5 csillag).', 'Gyors visszajelzés: ha esik, valami elromlott vagy idegesítő.', '4 fölött jó, 4,5 fölött kiváló.'],
        'Küldetések (': ['Melyik küldetést hányszor teljesítették a kiválasztott időszakban.', 'Ami alul van vagy hiányzik, azt nem szeretik vagy túl nehéz.', 'Minél egyenletesebb.'],
        'Képességek (': ['Melyik ágban hány képességet tanultak a kiválasztott időszakban.', 'Ha egy ág nagyon elmarad, az gyenge vagy nem érthető.', 'Kiegyensúlyozott eloszlás.'],
        'Szezon · top': ['A havi szezon első 5 helyezettje pontszám szerint (a stáb nélkül).', 'Itt látod, kik a legaktívabbak, ők a jutalmazottak hónap végén.', ''],
        'Frissítés feltöltése': ['Ide töltöd fel a kapott frissítés zipjét. Megmutatja, melyik fájl új vagy változott, aztán felteszi a GitHubra, ugyanúgy, mint a git push.', 'Így telefonról is ki tudod adni a frissítést, gép nélkül.', '„Éjfélkor”: az automatikus éjféli frissítés viszi ki. „Most”: 2 perc figyelmeztetés után a játék kb. egy percre újraindul.'],
        'Összes játékos': ['Hány fiók van összesen a játékban (a kitiltottakkal együtt).', 'Ebből látod, mekkora a közösség; a görbe a növekedést mutatja.', 'Folyamatos emelkedés.'],
        'Online most': ['Hányan vannak épp bent a játékban.', 'Este és hétvégén a legtöbb.', ''],
        'Aktív 24 óra': ['Hányan léptek be az elmúlt 24 órában.', 'Ez a legfontosabb napi mutató: mennyi a valódi játékos.', 'Minél több; a regisztráltak 25–35%-a már jó.'],
        'Korai túlélő': ['Az első 100 regisztráló jelvényt és bővebb kezdőcsomagot kapott.', '', ''],
        'Még nem játszott': ['Regisztrált, de egyszer sem lépett be a játékba.', 'Ha sok, a regisztráció utáni első lépésnél akad el valami.', '5% alatt.'],
        'Új játékos (': ['A kiválasztott időszakban regisztráltak, a nyíl az előző ugyanilyen hosszú időszakhoz képest. A kis görbe a napi alakulás.', 'A hirdetések, posztok hatása itt látszik.', 'Növekvő.'],
        'Napi aktív (7 nap átlag)': ['Naponta átlagosan hányan játszottak az elmúlt héten, az előző héthez képest.', 'Ez mutatja, nő-e a játék valójában.', 'Növekvő.'],
        'GPS-hiba az újaknál': ['Az elmúlt 7 nap telefonos új játékosai közül hánynál nem működött a helymeghatározás, és emiatt el sem indult a játék (nem adott engedélyt, kikapcsolt helymeghatározás, vagy a Facebook / Messenger ablakából nyitotta meg). Akinek csak átmenetileg nem volt jele, de utána játszott, az nem számít ide. A gépről (Windows, Mac) nézők külön látszanak.', 'Akinek nincs GPS-e, nem tud játszani, és kilép.', '20% alatt.'],
        'Első épületig jutott': ['Az elmúlt 7 nap új játékosai közül hányan kutattak át legalább egy épületet.', 'Aki egy épületet sem kutat át, az szinte biztosan nem marad.', '70% fölött.'],
        'Új játékosok útja': ['A kiválasztott időszak új játékosai: hányan jutottak el az egyes lépésekig. Zárójelben az előző 7 nap.', 'Ahol nagy az esés, ott akadnak el az újak: oda kell segítség.', 'A lépések között minél kisebb esés.'],
        'Aktív játékosok és regisztr': ['Naponta hányan regisztráltak (arany oszlop) és hányan játszottak (zöld vonal).', 'A kiugrásokból látszik, melyik poszt vagy esemény hozott játékost.', ''],
        'Mikor játszanak': ['Átlagosan hányan vannak bent óránként.', 'Az üzeneteket, eseményeket érdemes a csúcsidőre időzíteni.', ''],
        'Visszatérők': ['Az új játékosok hány százaléka jött vissza másnap, illetve az első héten.', 'A legfontosabb jele annak, hogy tetszik-e a játék.', 'Másnap 25–40%, egy héten belül 15% fölött.'],
        'Hol akadnak el az újak': ['Az Első lépések küldetés lépései: hányan jutottak el addig.', 'Ahol nagy az esés, ott nehéz vagy érthetetlen a lépés.', ''],
        'Most online': ['Akik épp bent vannak. Piros: épp harcol. Koppints a névre az adatlapért.', '', ''],
        'Mit használnak a játékból': ['Az aktív játékosok hány százaléka használta az egyes részeket.', 'Ami alig használt, azt vagy nem találják, vagy nem érdekes.', ''],
        'Munkamenetek': ['Egy belépés hossza: meddig maradnak bent egyszerre.', 'Sétálós mobiljátéknál a rövid (2–5 perces) alkalmak a természetesek.', ''],
        'Akik abbahagyták': ['Akik 7 napja nem jártak itt: melyik szinten és hány nap után hagyták abba.', 'Ha a legtöbben az 1. szinten mennek el, a kezdés a gond.', ''],
        'Pénz: honnan jön': ['Honnan kerül pénz a játékba (eladás, jutalmak) és hová tűnik el (vásárlás, ládák, szolgáltatások).', 'Ha sokkal több jön be, mint amennyi kimegy, minden elértéktelenedik.', 'A be- és kimenő nagyjából egyensúlyban.'],
        'Pénzmozgás': ['Bevételek és kiadások a játékon belül.', 'A gazdaság egyensúlyát mutatja.', ''],
        'Ellenfelek': ['Melyik ellenfél ellen hogyan végződnek a harcok.', 'Ha egy ellenfél szinte mindig veszít, túl könnyű; ha sokan halnak meg tőle, túl erős.', 'Győzelem 60–85%.'],
        'Épületek': ['Épülettípusonként: hányszor kutatták át, mennyi volt üres, hányszor támadt ellenfél.', '', ''],
        'Képességek népszerűsége': ['Melyik képességet hányan tanulták (rangok összesen · játékosok).', 'A sosem választott képességeket érdemes felülvizsgálni.', ''],
        'Küldetések típus szerint': ['Melyik küldetést hányszor teljesítették az elmúlt 30 napban. 🚶 = mozgással jár.', 'A sokszor lecserélt vagy sosem teljesített küldetés túl nehéz vagy unalmas.', ''],
        'Vélemények': ['A „Mennyire tetszik a játék?” kérdésre adott válaszok.', 'Közvetlen visszajelzés a játékosoktól.', '4 csillag fölött.'],
        'Automatikus hibanapló': ['A játékosok telefonján történt programhibák, összesítve.', 'Ha egy hiba sok játékosnál jön, azt sürgősen javítani kell.', 'Minél kevesebb. A Facebook-ablak saját hibáit nem kell nézni.'],
        'Gyanús': ['Több fiók egy eszközről vagy hálózatról, és közöttük áramló pénz vagy tárgy.', 'Így szűrhetők a csalók, akik második fiókkal gyűjtenek.', '']
    };
    const helpFor = (title) => { const t = String(title || '').trim(); const k = Object.keys(HELP).find(key => t.startsWith(key)); return k ? HELP[k] : null; };

    // ---------- felugró magyarázat ----------
    let pop = null;
    function closePop() { if (pop) { pop.remove(); pop = null; } }
    function openPop(btn, h) {
        closePop();
        pop = document.createElement('div'); pop.className = 'sgx-pop';
        pop.innerHTML = `<b>Mit mutat?</b> ${E(h[0])}${h[1] ? `<br><b>Miért fontos?</b> ${E(h[1])}` : ''}${h[2] ? `<br><b>Jó érték:</b> ${E(h[2])}` : ''}`;
        document.body.appendChild(pop);
        const r = btn.getBoundingClientRect(), w = Math.min(320, window.innerWidth - 20);
        pop.style.width = w + 'px';
        pop.style.left = Math.max(10, Math.min(window.innerWidth - w - 10, r.left - 20)) + 'px';
        pop.style.top = (r.bottom + window.scrollY + 8) + 'px';
    }
    document.addEventListener('click', (e) => { if (pop && !pop.contains(e.target) && !e.target.classList.contains('sgx-q')) closePop(); });

    // ---------- nagyítás ----------
    function toggleMax(card) {
        const on = !card.classList.contains('sgx-max');
        document.querySelectorAll('.sgx-max').forEach(c => c.classList.remove('sgx-max'));
        card.classList.toggle('sgx-max', on); document.body.classList.toggle('sgx-maxed', on);
        if (on && card.classList.contains('shut')) card.classList.remove('shut');
        setTimeout(() => window.dispatchEvent(new Event('resize')), 30);
    }
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closePop(); document.querySelectorAll('.sgx-max').forEach(c => toggleMax(c)); } });

    // ---------- a kártyák feldíszítése (újrarajzolás után is) ----------
    function decorate() {
        document.querySelectorAll('.card').forEach(card => {
            const h = card.querySelector(':scope > h3'); if (!h) return;
            const title = h.textContent.replace(/[?⛶✕]/g, '').trim();
            if (h.dataset.sgx === title) return;
            h.dataset.sgx = title;
            h.querySelectorAll('.sgx-q, .sgx-x').forEach(b => b.remove());
            const help = helpFor(title);
            if (help) {
                const q = document.createElement('button'); q.className = 'sgx-q'; q.type = 'button'; q.textContent = '?'; q.title = 'Mit jelent?';
                q.onclick = (e) => { e.stopPropagation(); if (pop) closePop(); else openPop(q, help); };
                h.appendChild(q);
            }
            if (!card.classList.contains('kpi') && card.id !== 'todo') {
                const x = document.createElement('button'); x.className = 'sgx-x'; x.type = 'button'; x.textContent = '⛶'; x.title = 'Nagyítás (Esc: vissza)';
                x.onclick = (e) => { e.stopPropagation(); toggleMax(card); x.textContent = card.classList.contains('sgx-max') ? '✕' : '⛶'; };
                h.appendChild(x);
            }
        });
    }
    new MutationObserver(() => { clearTimeout(decorate._t); decorate._t = setTimeout(decorate, 60); }).observe(document.body, { childList: true, subtree: true });
    setTimeout(decorate, 500);

    // ---------- Áttekintés: összehasonlítás és az új játékosok útja ----------
    const pct = (a, b) => (b ? Math.round(100 * a / b) : 0);
    const spanTxt = (n) => n === 1 ? 'tegnaphoz' : `előző ${n} naphoz`;
    let SPAN = 7;
    function delta(cur, prev, goodUp, unit) {
        if (!prev && !cur) return '<span class="sgx-d">–</span>';
        const d = unit === 'pont' ? cur - prev : (prev ? Math.round(100 * (cur - prev) / prev) : 100);
        const good = goodUp ? d >= 0 : d <= 0;
        return `<span class="sgx-d ${good ? 'up' : 'dn'}">${d >= 0 ? '▲' : '▼'} ${d > 0 ? '+' : ''}${d}${unit === 'pont' ? ' pont' : '%'}</span> <span class="sgx-dm">${spanTxt(SPAN)}</span>`;
    }
    const spanName = (n) => n === 1 ? 'ma' : `${n} nap`;
    const huNum = (x, dec) => Number(x || 0).toLocaleString('hu-HU', { maximumFractionDigits: dec || 0 });
    const ftShort = (units) => { const ft = Math.abs(units) * 100; return ft >= 1e6 ? huNum(ft / 1e6, 2) + 'M Ft' : ft >= 1e4 ? huNum(ft / 1e3, 0) + 'e Ft' : huNum(ft) + ' Ft'; };
    let ANA = null, SEASON = null, anaFor = 0, anaT = 0;
    async function loadExtra(force) {
        if (typeof api !== 'function') return;
        if (force || anaFor !== SPAN || Date.now() - anaT > 120000) {
            anaFor = SPAN; anaT = Date.now();
            try { const A = await api('/api/admin/analytics?days=' + SPAN, { quiet: true }); if (A && A.success) ANA = A; } catch (e) { }
            try { const S = await api('/api/admin/season', { quiet: true }); if (S && S.success) SEASON = S; } catch (e) { }
        }
        extraOverview();
    }
    function extraOverview() {
        const OVd = window.OV || (typeof OV !== 'undefined' ? OV : null); if (!OVd || !OVd.daily) return;
        SPAN = OVd.span || SPAN;
        const d = OVd.daily, cur = d.slice(-SPAN), prev = d.slice(-2 * SPAN, -SPAN);
        const sum = (a, k) => a.reduce((s, x) => s + (x[k] || 0), 0);
        const regC = sum(cur, 'regs'), regP = sum(prev, 'regs'), actC = Math.round(sum(cur, 'active') / SPAN), actP = Math.round(sum(prev, 'active') / SPAN);
        const nb = OVd.newbies || { cur: { n: 0 }, prev: { n: 0 } }, c = nb.cur, p = nb.prev;
        const gC = pct(c.gps, c.n), gP = pct(p.gps, p.n), lC = pct(c.looted, c.n), lP = pct(p.looted, p.n);
        const KIND = [['Összes', 'all'], ['Aktív', 'active'], ['Új játékos', 'new'], ['Másnap', 'retention'], ['GPS', 'gps'], ['Első épület', 'loot'], ['Játékidő', 'play'], ['Értékelés', 'rating'], ['Online', 'online']];
        const kindOf = (label) => (KIND.find(([p]) => label.startsWith(p)) || [])[1] || '';
        const k = (label, v, s, cls, sp) => `<div class="card kpi sgx-kpi sgx-click ${cls || ''}" data-kpi="${kindOf(label)}" title="Kattints a részletekért"><h3>${label}</h3><div class="v">${v}</div><div class="s">${s}</div>${sp || ''}</div>`;
        // kis trendgörbe a doboz alján (mint egy árfolyam): az utolsó időszak napi értékei
        const spark = (vals, color) => { if (!vals || vals.length < 2) return ''; const W = 120, H = 28, mx = Math.max(1, ...vals), mn = Math.min(...vals), r = Math.max(1, mx - mn);
            const pts = vals.map((v, i) => `${(i * W / (vals.length - 1)).toFixed(1)},${(H - 2 - (H - 4) * (v - mn) / r).toFixed(1)}`).join(' ');
            return `<svg class="sgx-spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><polyline points="0,${H} ${pts} ${W},${H}" fill="${color}" fill-opacity=".12" stroke="none"/><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`; };
        const trendDays = d.slice(-Math.max(14, SPAN));
        document.querySelectorAll('.sgx-span').forEach(x => { x.textContent = '(' + (SPAN === 1 ? '14 nap' : Math.max(14, SPAN) + ' nap') + ')'; });
        let box = $('sgx-kpis');
        if (!box) { box = document.createElement('div'); box.id = 'sgx-kpis'; box.className = 'grid cards'; const kp = $('kpis'); if (kp) kp.parentNode.insertBefore(box, kp); }
        const T = OVd.totals || {}, R = OVd.retention || {}, a24 = T.active24h || 0;
        const d1 = R.d1Base ? R.d1 : null, A = ANA;
        box.innerHTML = [
            k('Összes játékos', huNum(T.users || 0), `az elmúlt 7 napban +${T.week || 0} · ${T.active7d || 0} aktív a héten`, '', spark(trendDays.map((x, i) => (T.users || 0) - trendDays.slice(i + 1).reduce((a, y) => a + (y.regs || 0), 0)), '#c9b98a')),
            k('Aktív (24 óra)', a24, SPAN === 1 ? delta(a24, (d[d.length - 2] || {}).active || 0, true) : delta(a24, actP, true), '', spark(trendDays.map(x => x.active), '#8fc24f')),
            k(`Új játékos (${spanName(SPAN)})`, regC, delta(regC, regP, true), '', spark(trendDays.map(x => x.regs), '#e8b03c')),
            k('Másnap visszajött', d1 === null ? '–' : d1 + '%', R.d1Base ? `${R.d1Base} főből · ${R.d7}% az első héten` : 'még kevés adat', d1 !== null && d1 < 25 ? 'sgx-bad' : ''),
            k('GPS-hiba az újaknál', c.n ? gC + '%' : '–', c.n ? `${c.gps} / ${c.n} telefonos fő · ` + delta(gC, gP, false, 'pont') + (c.desk ? ` · +${c.desk} gépről` : '') : 'nincs új játékos', gC >= 40 ? 'sgx-bad' : ''),
            k('Első épületig jutott', c.n ? lC + '%' : '–', c.n ? `${c.looted} / ${c.n} fő · ` + delta(lC, lP, true, 'pont') : '', lC && lC < 50 ? 'sgx-bad' : ''),
            k('Játékidő / fő', A ? huNum(A.session.playMinPerUser) + ' p' : '…', A ? `${spanName(SPAN)} · egy alkalom átlag ${huNum(A.session.avgMin)} p` : 'betöltés…'),
            k('Értékelés', A && A.feedback.n ? huNum(A.feedback.avg, 1) + ' ★' : '–', A ? `${A.feedback.n} vélemény` : 'betöltés…', A && A.feedback.n && A.feedback.avg < 4 ? 'sgx-bad' : ''),
            k('Online most', T.online || 0, `utolsó órában: ${T.active1h || 0} · napi átlag: ${actC}`)
        ].join('');
        const kp = $('kpis');
        if (kp && !$('sgx-more')) {
            const det = document.createElement('details'); det.id = 'sgx-more'; det.className = 'card';
            det.innerHTML = '<summary>Részletes számok <span class="muted">(regisztrált, átkutatott épület, legyőzött ellenfél, pénz…)</span></summary>';
            kp.parentNode.insertBefore(det, kp); det.appendChild(kp);
        }
        // az új játékosok útja
        let fc = $('sgx-funnel');
        if (!fc) {
            fc = document.createElement('div'); fc.className = 'card'; fc.id = 'sgx-funnel-card';
            fc.innerHTML = '<h3>Új játékosok útja <span class="sgx-span2"></span></h3><div id="sgx-funnel"></div>';
            const grid = document.querySelector('#t-ov .grid.two'); if (grid) grid.insertBefore(fc, grid.children[1] || null);
            fc = $('sgx-funnel');
        }
        document.querySelectorAll('.sgx-span2').forEach(x => { x.textContent = '(' + spanName(SPAN) + ')'; });
        if (fc) {
            const max = Math.max(1, c.n);
            const row = (label, n, pn, bad) => `<div class="sgx-fr${bad ? ' bad' : ''}"><span>${label}</span><i style="width:${Math.max(2, 100 * n / max)}%"></i><b>${n}</b><em>${pct(n, max)}%${p.n ? ` <small>(előtte ${pct(pn, p.n)}%)</small>` : ''}</em></div>`;
            fc.innerHTML = row('Regisztrált', c.n, p.n) + row('Elérte a 2. szintet', c.lvl2, p.lvl2) + row('Átkutatott egy épületet', c.looted, p.looted) + row('Elérte a 3. szintet', c.lvl3, p.lvl3)
                + row('GPS-hibába futott', c.gps, p.gps, true)
                + (c.n && gC >= 40 ? `<div class="sgx-warn">⚠ Az újak ${gC}%-ánál nem működött a GPS. A leggyakoribb ok: a Facebook / Messenger ablakából nyitják meg a játékot.</div>` : '');
        }
        extraCards();
    }
    // küldetések, képességek, szezon + pénzmozgás: három doboz egy sorban az áttekintésen
    function extraCards() {
        const ov = $('t-ov'); if (!ov) return;
        let row = $('sgx-row3');
        if (!row) {
            row = document.createElement('div'); row.id = 'sgx-row3'; row.className = 'grid sgx-three';
            row.innerHTML = '<div class="card" id="sgx-q-card"><h3>Küldetések <span class="sgx-span2"></span></h3><div id="sgx-q"></div></div>'
                + '<div class="card" id="sgx-s-card" data-sgx-default="pie"><h3>Képességek <span class="sgx-span2"></span></h3><div id="sgx-s"></div></div>'
                + '<div class="card" id="sgx-z-card"><h3>Szezon · top 5</h3><div id="sgx-z"></div><h3 style="margin-top:16px">Pénzmozgás <span class="sgx-span2"></span></h3><div id="sgx-m"></div></div>';
            // logikus sorrend: fő számok → napi görbe + új játékosok útja → küldetés / képesség / szezon → napszak, visszatérők, elakadás → részletes számok → online
            const two = ov.querySelector('.grid.two');
            if (two) {
                const r1 = document.createElement('div'); r1.id = 'sgx-row1'; r1.className = 'grid two';
                const ch = $('ch-daily') && $('ch-daily').closest('.card'), fu = $('sgx-funnel-card');
                if (ch) r1.appendChild(ch); if (fu) r1.appendChild(fu);
                two.id = 'sgx-row2'; delete two.dataset.sgxP;
                two.parentNode.insertBefore(r1, two); two.parentNode.insertBefore(row, two);
                const more = $('sgx-more'); if (more) two.parentNode.insertBefore(more, two.nextSibling);
            } else ov.appendChild(row);
            document.querySelectorAll('.sgx-span2').forEach(x => { x.textContent = '(' + spanName(SPAN) + ')'; });
        }
        const A = ANA, hb = typeof hbar === 'function' ? hbar : null, wait = '<p class="muted">Betöltés…</p>';
        if (!A || !hb) { ['sgx-q', 'sgx-s', 'sgx-m'].forEach(id => { if ($(id) && !$(id).innerHTML) $(id).innerHTML = wait; }); }
        else {
            const qs = (A.quests || []).filter(q => q.done > 0).sort((a, b) => b.done - a.done), qm = Math.max(1, ...qs.map(q => q.done));
            const qh = qs.slice(0, 8).map(q => hb(E(q.kind), q.done, qm, `<b>${huNum(q.done)}</b>`, '#e8b03c')).join('') + (qs.length > 8 ? `<p class="muted" style="margin:8px 0 0">+ még ${qs.length - 8} típus (Számok → Elemzés)</p>` : '');
            const nq = qs.length ? qh : '<p class="muted">Ebben az időszakban még nem teljesítettek küldetést.</p>';
            if ($('sgx-q')._h !== nq) { $('sgx-q')._h = nq; $('sgx-q').innerHTML = nq; }
            const sk = Object.entries(A.skills || {}).sort((a, b) => b[1] - a[1]), sm = Math.max(1, ...sk.map(x => x[1]));
            const bn = (b) => (window.SurvivalSkills && SurvivalSkills.branchName ? SurvivalSkills.branchName(b) : b);
            const sh = sk.length ? sk.map(([b, n]) => hb(E(bn(b)), n, sm, `<b>${huNum(n)}</b>`, '#5aa7d6')).join('') : '<p class="muted">Ebben az időszakban senki nem tanult képességet.</p>';
            if ($('sgx-s')._h !== sh) { $('sgx-s')._h = sh; $('sgx-s').innerHTML = sh; }
            const mk = window.MONEY_KIND || {};
            const ms = (A.money || []).slice(0, 5);
            const mh = ms.length ? ms.map(m => { const out = (m.out || 0) > (m.in || 0), v = out ? m.out : m.in, mx = Math.max(1, ...ms.map(x => Math.max(x.in || 0, x.out || 0)));
                return `<div class="sgx-mr ${out ? 'out' : 'in'}"><span title="${E(m.kind)}">${E(mk[m.kind] || m.kind)}</span><i><u style="width:${Math.max(2, 100 * v / mx)}%"></u></i><b>${ftShort(v)}</b></div>`; }).join('')
                + '<p class="muted" style="margin:6px 0 0;font-size:12px">zöld: a játékosokhoz kerül pénz · piros: kivonja a játék</p>' : '<p class="muted">Nincs pénzmozgás.</p>';
            if ($('sgx-m')._h !== mh) { $('sgx-m')._h = mh; $('sgx-m').innerHTML = mh; }
        }
        const Z = SEASON;
        const zh = Z && Z.top ? (Z.top.length ? Z.top.slice(0, 5).map(r => `<div class="sgx-zr"><span>${r.rank}.</span><b>${E(r.name)}</b><em>${huNum(r.xp)}</em></div>`).join('') + `<p class="muted" style="margin:6px 0 0;font-size:12px">${E(Z.monthName || '')} · pontszám (XP)</p>` : '<p class="muted">Még nincs pontszerző.</p>') : '<p class="muted">Nincs jogod a szezonhoz, vagy betöltés…</p>';
        if ($('sgx-z') && $('sgx-z')._h !== zh) { $('sgx-z')._h = zh; $('sgx-z').innerHTML = zh; }
    }
    // ---------- IDŐSZAKVÁLTÓ: Ma / 7 nap / 30 nap / egyedi ----------
    try { window.sgxDays = Math.max(1, Math.min(45, Number(localStorage.getItem('sgx-days')) || 7)); } catch (e) { window.sgxDays = 7; }
    SPAN = window.sgxDays;
    function periodBar() {
        const head = $('sgx-head'); if (!head) return;
        let pb = $('sgx-period');
        if (!pb) {
            pb = document.createElement('div'); pb.id = 'sgx-period';
            pb.innerHTML = '<button data-d="1">Ma</button><button data-d="7">7 nap</button><button data-d="30">30 nap</button><button data-d="x">Egyedi…</button><input type="number" min="1" max="45" placeholder="nap" title="Hány nap (1–45)">';
            head.appendChild(pb);
            const set = (n) => { n = Math.max(1, Math.min(45, Math.round(n) || 7)); window.sgxDays = n; SPAN = n; try { localStorage.setItem('sgx-days', n); } catch (e) { } sync(); if (typeof loadOverview === 'function') loadOverview().then(() => loadExtra(true)); };
            pb.querySelectorAll('button').forEach(b => b.onclick = () => { if (b.dataset.d === 'x') { pb.classList.toggle('cust'); const i = pb.querySelector('input'); i.value = window.sgxDays; i.focus(); i.select(); } else { pb.classList.remove('cust'); set(Number(b.dataset.d)); } });
            const inp = pb.querySelector('input'); inp.onkeydown = (e) => { if (e.key === 'Enter') { set(Number(inp.value)); pb.classList.remove('cust'); } }; inp.onchange = () => set(Number(inp.value));
        }
        const sync = () => { const n = window.sgxDays; pb.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.d === String(n) || (b.dataset.d === 'x' && ![1, 7, 30].includes(n)))); const x = pb.querySelector('[data-d="x"]'); x.textContent = [1, 7, 30].includes(n) ? 'Egyedi…' : n + ' nap'; };
        sync();
        const onOv = !!document.querySelector('#tabs button.on[data-t="ov"]'); pb.style.display = onOv ? '' : 'none';
    }
    if (typeof window.loadOverview === 'function') {
        const orig = window.loadOverview;
        window.loadOverview = async function () { const r = await orig.apply(this, arguments); try { extraOverview(); renderTodoExtra(); loadExtra(false); } catch (e) { console.warn(e); } return r; };
    }

    // az első betöltés még a csomagolás előtt futhatott le: utólag is pótoljuk
    [1200, 3500].forEach(ms => setTimeout(() => { try { extraOverview(); renderTodoExtra(); loadExtra(false); } catch (e) { } }, ms));

    // ---------- Teendők: gyanús fiókok, hiányzó épületek, riasztások ----------
    // a riasztásból egy kártyához ugrás az áttekintésen belül (pl. az új játékosok útja), rövid kiemeléssel
    window.sgxGoto = function (id) {
        if (typeof showTab === 'function' && !document.querySelector('#tabs button.on[data-t="ov"]')) showTab('ov');
        setTimeout(() => { const el = $(id); if (!el) return; el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.add('sgx-flash'); setTimeout(() => el.classList.remove('sgx-flash'), 2200); }, 80);
    };
    function renderTodoExtra() {
        const el = $('todo-list'); if (!el) return;
        const num = (id) => { const b = $(id); return b && !b.classList.contains('hidden') ? Number(b.textContent) || 0 : 0; };
        const extra = [];
        if (num('alt-badge')) extra.push([num('alt-badge'), 'gyanús fiók-kapcsolat vár átnézésre', 'alt', '']);
        if (num('miss-badge')) extra.push([num('miss-badge'), 'hiányzó épület jelzés', 'miss', '']);
        const OVd = window.OV || (typeof OV !== 'undefined' ? OV : null);
        const nb = OVd && OVd.newbies && OVd.newbies.cur;
        if (nb && nb.n >= 10 && nb.gps / nb.n >= 0.4) extra.push(['⚠', `riasztás: az új játékosok ${pct(nb.gps, nb.n)}%-ánál GPS-hiba`, '#sgx-funnel-card', 'bad']);
        const html = extra.map(([n, label, t, cls]) => `<button class="td sgx-td ${cls}" onclick="${t.startsWith('#') ? `sgxGoto('${t.slice(1)}')` : `showTab('${t}')`}"><b>${n}</b><span>${label}</span><i>MEGNYIT ›</i></button>`).join('');
        el.querySelectorAll('.sgx-td').forEach(b => b.remove());
        if (html) { const none = el.querySelector('.none'); if (none) none.remove(); el.insertAdjacentHTML('afterbegin', html); }
    }
    if (typeof window.renderTodo === 'function') {
        const origT = window.renderTodo;
        window.renderTodo = function () { const r = origT.apply(this, arguments); try { renderTodoExtra(); } catch (e) { } return r; };
    }

    // ---------- ÚJ ELRENDEZÉS: oldalsáv (gépen), oldalcím, alcím ----------
    const NICE = { cheat: 'Csalás', ov: 'Áttekintés', map: 'Térkép', pl: 'Játékosok', chat: 'Beszélgetések', msg: 'Üzenet mindenkinek', prem: 'Prémium', rep: 'Hibajelentések', evt: 'Eventek', win: 'Fagyos csend', prog: 'Fejlődés', ref: 'Meghívások', teams: 'Csapatok', alt: 'Több fiók', miss: 'Hiányzó épületek', qr: 'QR-matricák', part: 'Partnerek', pvp: 'PvP', ana: 'Elemzés', eco: 'Gazdaság', lotto: 'Lottó', log: 'Napló', srv: 'Szerver', staff: 'Stáb' };
    const SUB = {}; // v0.1.156: magyarázó szöveg nincs, csak az időszak és a frissítés ideje
    function shell() {
        const groups = $('groups'), tabs = $('tabs'), main = document.querySelector('main'); if (!groups || !tabs || !main || $('sgx-shell')) return;
        const sh = document.createElement('div'); sh.id = 'sgx-shell';
        sh.innerHTML = '<aside id="sgx-side"></aside><div id="sgx-content"><div id="sgx-head"><h2 id="sgx-title"></h2><div id="sgx-sub"></div></div></div>';
        main.parentNode.insertBefore(sh, main);
        $('sgx-side').appendChild(groups);
        const ct = $('sgx-content'); ct.insertBefore(tabs, $('sgx-head')); ct.appendChild(main);
        const nw = $('navwrap'); if (nw && !nw.children.length) nw.remove();
    }
    function title() {
        const on = document.querySelector('#tabs button.on'); if (!on || !$('sgx-title')) return;
        const t = on.dataset.t, name = NICE[t] || on.textContent.trim();
        if ($('sgx-title').textContent !== name) $('sgx-title').textContent = name;
        const um = ($('upd') && $('upd').textContent || '').match(/(\d{1,2}:\d{2})/), upd = um ? um[1] : '';
        const sub = (t === 'ov' ? (window.sgxDays === 1 ? 'Ma' : 'Utolsó ' + window.sgxDays + ' nap') + ' · ' : '') + (upd ? 'frissítve ' + upd : '') + (SUB[t] ? ' · ' + SUB[t] : '');
        if ($('sgx-sub').textContent !== sub) $('sgx-sub').textContent = sub;
    }

    // ---------- FRISSÍTÉS FELTÖLTÉSE (Szerver fül, csak a tulajdonos) ----------
    let depId = null;
    async function depStatus() {
        const card = $('dep-card'); if (!card || typeof api !== 'function') return;
        let d; try { d = await api('/api/admin/deploy/status', { quiet: true }); } catch (e) { return; }
        if (!d || !d.success || !d.owner) { card.classList.add('hidden'); return; }
        card.classList.remove('hidden');
        if (!d.token) { $('dep-status').innerHTML = 'Még nincs beállítva: a szerveren hiányzik a <b>GITHUB_DEPLOY_TOKEN</b> (az /etc/survival-go.env fájlban). Amíg nincs, a frissítést a gépről, git push-sal kell feltölteni.'; $('dep-form').classList.add('hidden'); return; }
        const h = d.head;
        $('dep-status').innerHTML = 'Töltsd fel a kapott zipet: megmutatja, mi változik, aztán választhatsz, hogy most frissüljön a játék, vagy ráér éjfélkor.'
            + (h && !h.error ? `<br><span class="mono" style="font-size:12px">Legutóbbi verzió a GitHubon: ${E(h.sha)} · ${E(h.msg)}</span>` : h && h.error ? `<br><span style="color:#ef7a62">${E(h.error)}</span>` : '')
            + (d.nowPending ? '<br><b style="color:#e8b03c">Azonnali frissítés folyamatban…</b>' : '')
            // v0.1.166: napi ritmus – este 8-ig ma éjjel, utána a holnapi csomagba
            + `<br><span style="font-size:12.5px">${d.afterCutoff ? `<b style="color:#e8b03c">Este ${d.cutoff} óra után vagyunk:</b> az „éjfélkor” gombbal feltöltött frissítés a <b>holnapi csomagba</b> kerül (holnap ${d.cutoff}:00-kor Discord-előzetes, holnap éjfélkor élesedik).` : `Ma ${d.cutoff}:00-ig feltöltött frissítés ma éjfélkor élesedik, ${d.cutoff}:00-kor Discord-előzetest kap.`}`
            + (d.next ? ` A holnapi csomagban már vár ${d.next} feltöltés.` : '')
            + (d.afterCutoff ? ' Ha mégis ma éjjel kell, válaszd a <b>„MA ÉJFÉLKOR”</b> gombot: az még a mai éjféli frissítéssel kimegy (a holnapi csomagban várókkal együtt).' : '')
            + (d.nextError ? `<br><span style="color:#ef7a62">A holnapi csomagot nem sikerült beolvasztani: ${E(d.nextError)}. Szólj a fejlesztőnek!</span>` : '')
            + (d.discord ? '' : '<br><span class="muted">Discord-posztolás kikapcsolva: a szerveren nincs DISCORD_WEBHOOK_URL.</span>') + '</span>';
        $('dep-form').classList.remove('hidden');
    }
    window.depPreview = async function () {
        const f = $('dep-file').files[0]; if (!f) return;
        $('dep-fname').textContent = f.name + ' · ellenőrzés…'; $('dep-list').innerHTML = ''; depId = null;
        try {
            const r = await fetch('/api/admin/deploy/preview', { method: 'POST', headers: { Authorization: 'Bearer ' + token(), 'Content-Type': 'application/zip' }, body: f });
            const d = await r.json().catch(() => ({}));
            if (!r.ok || !d.success) { $('dep-fname').textContent = f.name; $('dep-list').innerHTML = `<p style="color:#ef7a62">${E(d.message || (r.status === 413 ? 'A zip túl nagy a szervernek (webszerver-korlát). Töltsd fel parancssorból (git), vagy emeld meg a korlátot.' : `Hiba a feltöltésnél (HTTP ${r.status}).`))}</p>`; return; }
            depId = d.id; $('dep-fname').textContent = `${f.name} · ${d.files.length} fájl, ebből ${d.changed} változik`;
            const cls = { 'új': 'uj', 'változott': 'valt', 'azonos': 'az' }, kb = (n) => n > 1024 ? Math.round(n / 1024) + ' KB' : n + ' B';
            const ver = (f.name.match(/v?\d+\.\d+\.\d+/) || [''])[0];
            $('dep-list').innerHTML = d.files.map(x => `<div class="dep-f ${cls[x.status] || ''}"><span>${E(x.path)}</span><span class="muted">${kb(x.size)}</span><em>${E(x.status)}</em></div>`).join('')
                + (d.changed ? `<input id="dep-msg" placeholder="Mi változott? (rövid leírás)" value="${E(ver ? ver + ' ' : '')}">`
                    + `<div class="dep-btns"><button class="btn" onclick="depCommit(false, this)">${d.afterCutoff ? 'FELTÖLTÉS · HOLNAP ÉJFÉLKOR' : 'FELTÖLTÉS · FRISSÍTÉS ÉJFÉLKOR'}</button>${d.afterCutoff ? `<button class="btn" onclick="depCommit('tonight', this)" title="Még a mai éjféli frissítéssel kimegy (Discord-előzetes nélkül). A holnapi csomagban várók is vele mennek.">FELTÖLTÉS · MA ÉJFÉLKOR</button>` : ''}<button class="btn gold" onclick="depCommit(true, this)">FELTÖLTÉS · FRISSÍTÉS MOST</button></div>`
                    + '<p class="muted" style="font-size:12.5px;margin-top:8px">„Most” esetén a játékosok 2 perces figyelmeztetést kapnak, utána a játék kb. egy percre újraindul.</p>'
                    : '<p class="muted">Minden fájl azonos a GitHubon lévővel, nincs mit feltölteni.</p>');
        } catch (e) { $('dep-list').innerHTML = `<p style="color:#ef7a62">Nem sikerült feltölteni: ${E(e.message)}</p>`; }
    };
    window.depCommit = async function (now, btn) {
        if (!depId) return;
        if (!btn.dataset.sure) { btn.dataset.sure = '1'; const t = btn.textContent; btn.textContent = 'BIZTOS? KATTINTS ÚJRA'; setTimeout(() => { if (btn.isConnected) { btn.textContent = t; delete btn.dataset.sure; } }, 5000); return; }
        document.querySelectorAll('.dep-btns .btn').forEach(b => b.disabled = true); btn.textContent = 'FELTÖLTÉS…';
        try {
            const d = await api('/api/admin/deploy/commit', { method: 'POST', body: { id: depId, now: now === true, tonight: now === 'tonight', message: ($('dep-msg') && $('dep-msg').value) || '' } });
            $('dep-list').innerHTML = `<p style="color:#9fd36a;font-weight:700">${E(d.message || 'Kész.')}</p>`; depId = null; $('dep-file').value = ''; $('dep-fname').textContent = '';
            depStatus();
        } catch (e) { document.querySelectorAll('.dep-btns .btn').forEach(b => b.disabled = false); btn.textContent = 'HIBA – ÚJRA'; delete btn.dataset.sure; }
    };
    let depSeen = false;
    setInterval(() => { const on = !!document.querySelector('#tabs button.on[data-t="srv"]'); if (on && !depSeen) depStatus(); depSeen = on; }, 700);

    // ---------- RÉSZLETEK ABLAKBAN (v0.1.159): a fő számokra kattintva kis, mozgatható, átméretezhető ablak, benne kik vannak mögötte ----------
    document.addEventListener('click', (e) => {
        const c = e.target.closest && e.target.closest('.sgx-kpi[data-kpi]');
        if (!c || e.target.closest('.sgx-q, .sgx-pop, button')) return;
        if (c.dataset.kpi) sgxWin(c.dataset.kpi);
    });
    const fmtT = (t) => { if (!t) return '–'; const d = Date.now() - t; if (d < 0) return '–'; if (d < 3600e3) return Math.max(1, Math.round(d / 60e3)) + ' perce'; if (d < 86400e3) return Math.round(d / 3600e3) + ' órája';
        const x = new Date(t); return `${String(x.getMonth() + 1).padStart(2, '0')}.${String(x.getDate()).padStart(2, '0')} ${String(x.getHours()).padStart(2, '0')}:${String(x.getMinutes()).padStart(2, '0')}`; };
    const fmtD = (t) => { if (!t) return '–'; const x = new Date(t); return `${x.getFullYear()}.${String(x.getMonth() + 1).padStart(2, '0')}.${String(x.getDate()).padStart(2, '0')}`; };
    let winZ = 9000, winN = 0;
    const winPos = (k) => { try { return JSON.parse(localStorage.getItem('sgx-win-' + k) || 'null'); } catch (e) { return null; } };
    const winSave = (k, el) => { try { localStorage.setItem('sgx-win-' + k, JSON.stringify({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight })); } catch (e) { } };
    window.sgxWin = async function (kind) {
        let w = $('sgx-w-' + kind);
        if (!w) {
            w = document.createElement('div'); w.id = 'sgx-w-' + kind; w.className = 'sgx-fw';
            const p = winPos(kind), n = winN++ % 6;
            if (window.innerWidth > 700) { w.style.left = (p ? p.x : 280 + n * 28) + 'px'; w.style.top = (p ? p.y : 120 + n * 28) + 'px'; if (p) { w.style.width = p.w + 'px'; w.style.height = p.h + 'px'; } }
            w.innerHTML = `<div class="sgx-fw-h"><b>Betöltés…</b><button class="sgx-fw-b" data-a="r" title="Frissítés">⟳</button><button class="sgx-fw-b" data-a="x" title="Bezár">✕</button></div><div class="sgx-fw-c"></div>`;
            document.body.appendChild(w);
            w.querySelector('[data-a=x]').onclick = () => w.remove();
            w.querySelector('[data-a=r]').onclick = () => sgxWin(kind);
            w.addEventListener('pointerdown', () => { w.style.zIndex = ++winZ; });
            const h = w.querySelector('.sgx-fw-h');
            h.addEventListener('pointerdown', (e) => {
                if (e.target.closest('button') || window.innerWidth <= 700) return;
                const sx = e.clientX - w.offsetLeft, sy = e.clientY - w.offsetTop; h.setPointerCapture(e.pointerId);
                const mv = (ev) => { w.style.left = Math.max(0, Math.min(window.innerWidth - 80, ev.clientX - sx)) + 'px'; w.style.top = Math.max(0, Math.min(window.innerHeight - 40, ev.clientY - sy)) + 'px'; };
                const up = () => { h.removeEventListener('pointermove', mv); h.removeEventListener('pointerup', up); winSave(kind, w); };
                h.addEventListener('pointermove', mv); h.addEventListener('pointerup', up);
            });
            new ResizeObserver(() => { if (w.isConnected && window.innerWidth > 700) winSave(kind, w); }).observe(w);
        }
        w.style.zIndex = ++winZ;
        let d; try { d = await api(`/api/admin/kpi?kind=${encodeURIComponent(kind)}&days=${window.sgxDays || 7}`, { quiet: true }); } catch (e) { d = { error: 'Nem sikerült betölteni.' }; }
        if (!d || d.error) { w.querySelector('.sgx-fw-c').innerHTML = `<p style="color:#ef7a62">${E((d && d.error) || 'Hiba')}</p>`; return; }
        w.querySelector('.sgx-fw-h b').textContent = d.title;
        w._d = d; w._sort = w._sort || null; renderWin(w);
    };
    function renderWin(w) {
        const d = w._d, ty = d.types || [];
        let rows = d.rows.slice();
        if (w._sort) { const { i, dir } = w._sort; rows.sort((a, b) => { const x = a[i], y = b[i]; return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x || '').localeCompare(String(y || ''), 'hu')) * dir; }); }
        const cell = (v, t) => t === 'time' ? fmtT(v) : t === 'date' ? fmtD(v) : t === 'name' ? `<a href="#" onclick="event.preventDefault();typeof openPlayer==='function'&&openPlayer('${E(String(v).replace(' ●', '')).replace(/'/g, '')}')">${E(v)}</a>` : E(v === null || v === undefined ? '' : v);
        const sum = d.summary ? `<div class="sgx-fw-sum">${d.summary.map(([a, b]) => `<span>${E(a)} <b>${b}</b></span>`).join('')}</div>` : '';
        w.querySelector('.sgx-fw-c').innerHTML = sum + (rows.length ? `<table><tr>${d.cols.map((c, i) => `<th data-i="${i}">${E(c)}${w._sort && w._sort.i === i ? (w._sort.dir > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map((v, i) => `<td class="${ty[i] === 'num' ? 'n' : ''}">${cell(v, ty[i])}</td>`).join('')}</tr>`).join('')}</table>` : '<p class="muted">Nincs adat ebben az időszakban.</p>')
            + `<div class="sgx-fw-f">${rows.length} sor</div>`;
        w.querySelectorAll('th').forEach(th => th.onclick = () => { const i = Number(th.dataset.i); w._sort = w._sort && w._sort.i === i ? { i, dir: -w._sort.dir } : { i, dir: ty[i] === 'num' || ty[i] === 'time' || ty[i] === 'date' ? -1 : 1 }; renderWin(w); });
    }

    // ---------- „bent vagyok az adminban” jelzés: amíg a panel látszik, a karaktered nem éhezik / szomjazik ----------
    setInterval(() => { if (!document.hidden && typeof api === 'function') api('/api/admin/me').catch(() => { }); }, 60000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && typeof api === 'function') api('/api/admin/me').catch(() => { }); });

    // ---------- DIAGRAMVÁLTÓ: oszlop / kör / táblázat (a választás kártyánként megmarad) ----------
    const PAL = ['#8fbf4f', '#f0b84a', '#5aa7d6', '#e0604d', '#b07cd6', '#4fc1b0', '#d98c4a', '#9d9784', '#c9c25a', '#7a8fd6'];
    let VIEW = {}; try { VIEW = JSON.parse(localStorage.getItem('sgx-view') || '{}') || {}; } catch (e) { VIEW = {}; }
    const keyOf = (card) => { const h = card.querySelector(':scope > h3'); const sec = card.closest('section'); return (sec ? sec.id : '') + ':' + (h ? (h.dataset.sgx || h.textContent) : '').slice(0, 60); };
    function chartData(card) {
        const svg = card.querySelector('svg.sgx-bc');
        if (svg) { try { const d = JSON.parse(svg.getAttribute('data-sgx')); const legEl = [...card.querySelectorAll('div, p')].filter(e => e.textContent.includes('■') && !e.querySelector('svg')).pop();
                const leg = legEl ? legEl.textContent.split('■').slice(1).map(t => t.replace(/[·\u00a0]/g, ' ').trim()).filter(Boolean) : [];
                return { kind: 'bar', labels: d.l, series: d.s, names: d.s.map((_, j) => leg.length === d.s.length ? leg[j] : (d.s.length > 1 ? (j + 1) + '. sor' : 'érték')) }; } catch (e) { return null; } }
        const rows = [...card.querySelectorAll('.sgx-hb')];
        if (rows.length >= 2) return { kind: 'hbar', labels: rows.map(r => (r.firstElementChild || r).textContent.trim()), series: [rows.map(r => Number(r.dataset.n) || 0)], names: ['érték'] };
        return null;
    }
    function pieSvg(labels, vals, title) {
        const r2 = (x) => Math.round(x * 100) / 100;
        const T = vals.reduce((a, b) => a + Math.max(0, b), 0) || 1; let a0 = -Math.PI / 2, out = '';
        const cx = 110, cy = 110, r = 100, ri = 58, top = labels.map((l, i) => [l, vals[i], i]).sort((a, b) => b[1] - a[1]);
        const shown = top.slice(0, 9), rest = top.slice(9).reduce((s, x) => s + x[1], 0); if (rest > 0) shown.push(['egyéb', rest, 99]);
        shown.forEach(([l, v], i) => { if (v <= 0) return; const a1 = a0 + v / T * Math.PI * 2, lg = a1 - a0 > Math.PI ? 1 : 0, p = (a, R) => [cx + R * Math.cos(a), cy + R * Math.sin(a)];
            const [x1, y1] = p(a0, r), [x2, y2] = p(Math.min(a1, a0 + Math.PI * 2 - 0.0001), r), [x3, y3] = p(Math.min(a1, a0 + Math.PI * 2 - 0.0001), ri), [x4, y4] = p(a0, ri);
            out += `<path d="M${x1} ${y1}A${r} ${r} 0 ${lg} 1 ${x2} ${y2}L${x3} ${y3}A${ri} ${ri} 0 ${lg} 0 ${x4} ${y4}Z" fill="${PAL[i % PAL.length]}"><title>${E(l)}: ${v}</title></path>`; a0 = a1; });
        const leg = shown.map(([l, v], i) => `<span><b style="color:${PAL[i % PAL.length]}">●</b> ${E(l)} <em>${r2(v)} · ${Math.round(100 * v / T)}%</em></span>`).join('');
        return `<div class="sgx-pie"><svg viewBox="0 0 220 220" width="200" height="200">${out}<text x="110" y="118" text-anchor="middle" style="font:800 24px var(--font);fill:#e9e3cf">${r2(T)}</text></svg><div class="sgx-leg">${title ? `<span style="color:#9d9784">${E(title)} szerint:</span>` : ''}${leg}</div></div>`;
    }
    function tableHtml(d) {
        return `<div class="sgx-tbl"><table><tr><th></th>${d.series.map((_, j) => `<th>${E(d.names[j])}</th>`).join('')}</tr>${d.labels.map((l, i) => `<tr><td>${E(l)}</td>${d.series.map(ser => `<td>${ser[i]}</td>`).join('')}</tr>`).join('')}</table></div>`;
    }
    function applyView(card) {
        const d = chartData(card); if (!d) return;
        const v = VIEW[keyOf(card)] || card.dataset.sgxDefault || 'bar';
        const sig = v + '|' + JSON.stringify(d.labels) + JSON.stringify(d.series); // csak akkor rajzolunk újra, ha változott (különben a figyelő végtelen körbe futna)
        if (card._sgxSig === sig && (v === 'bar' || card.querySelector('.sgx-alt'))) return;
        card._sgxSig = sig;
        card.querySelectorAll('.sgx-alt').forEach(x => x.remove());
        const orig = d.kind === 'bar' ? card.querySelector('svg.sgx-bc') : null, rows = d.kind === 'hbar' ? [...card.querySelectorAll('.sgx-hb')] : [];
        const hide = (on) => { if (orig) orig.style.display = on ? 'none' : ''; rows.forEach(r => { r.style.display = on ? 'none' : 'grid'; }); };
        if (v === 'bar') { hide(false); }
        else {
            hide(true);
            const alt = document.createElement('div'); alt.className = 'sgx-alt';
            alt.innerHTML = v === 'pie' ? pieSvg(d.labels, d.series[d.series.length - 1], d.series.length > 1 ? d.names[d.series.length - 1] : '') : tableHtml(d);
            const anchor = orig || rows[0]; anchor.parentNode.insertBefore(alt, anchor);
        }
        card.querySelectorAll('.sgx-vb').forEach(b => b.classList.toggle('on', b.dataset.v === v));
    }
    function addViewButtons(card) {
        const h = card.querySelector(':scope > h3'); if (!h || !chartData(card)) return;
        if (!h.querySelector('.sgx-vb')) {
            const IC = {
                bar: '<svg viewBox="0 0 16 16" width="14" height="14"><rect x="2" y="8" width="3" height="6" fill="currentColor"/><rect x="6.5" y="3" width="3" height="11" fill="currentColor"/><rect x="11" y="6" width="3" height="8" fill="currentColor"/></svg>',
                pie: '<svg viewBox="0 0 16 16" width="14" height="14"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 8V2a6 6 0 0 1 6 6z" fill="currentColor"/></svg>',
                tbl: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="2" y="2.5" width="12" height="11"/><path d="M2 6.5h12M2 10h12M7 2.5v11"/></svg>' };
            [['bar', 'Oszlopdiagram'], ['pie', 'Kördiagram'], ['tbl', 'Táblázat']].forEach(([v, t]) => {
                const b = document.createElement('button'); b.type = 'button'; b.className = 'sgx-vb'; b.dataset.v = v; b.innerHTML = IC[v]; b.title = t;
                b.onclick = (e) => { e.stopPropagation(); VIEW[keyOf(card)] = v; try { localStorage.setItem('sgx-view', JSON.stringify(VIEW)); } catch (er) { } applyView(card); };
                const x = h.querySelector('.sgx-x'); h.insertBefore(b, x || null);
            });
        }
        applyView(card);
    }

    // ---------- ÁTRENDEZÉS: ▲▼ a kártyákon „Átrendezés” módban (a sorrend fülönként megmarad) ----------
    let ORDER = {}; try { ORDER = JSON.parse(localStorage.getItem('sgx-order') || '{}') || {}; } catch (e) { ORDER = {}; }
    let arrange = false;
    const cardKey = (c) => { const h = c.querySelector(':scope > h3'); return h ? (h.dataset.sgx || h.textContent).slice(0, 60) : (c.id || ''); };
    function applyOrder() {
        Object.entries(ORDER).forEach(([pid, keys]) => {
            const parent = document.querySelector(`[data-sgx-p="${pid}"]`); if (!parent) return;
            const cards = [...parent.children].filter(c => c.classList.contains('card'));
            keys.forEach(k => { const c = cards.find(x => cardKey(x) === k); if (c) parent.appendChild(c); });
            cards.filter(c => !keys.includes(cardKey(c))).forEach(c => parent.appendChild(c));
        });
    }
    function saveOrder(parent) {
        ORDER[parent.dataset.sgxP] = [...parent.children].filter(c => c.classList.contains('card')).map(cardKey);
        try { localStorage.setItem('sgx-order', JSON.stringify(ORDER)); } catch (e) { }
    }
    function tagParents() {
        document.querySelectorAll('main section').forEach(sec => {
            [...sec.querySelectorAll('.grid, section')].concat([sec]).forEach((p, i) => {
                if (p.dataset.sgxP) return;
                if ([...p.children].filter(c => c.classList.contains('card') && !c.classList.contains('kpi')).length < 2) return;
                p.dataset.sgxP = p.id || (sec.id + '#' + i); tagParents.fresh = true;
            });
        });
    }
    function arrangeUi() {
        document.querySelectorAll('.sgx-mv').forEach(b => b.remove());
        document.body.classList.toggle('sgx-arranging', arrange);
        if (!arrange) return;
        document.querySelectorAll('[data-sgx-p] > .card:not(.kpi)').forEach(card => {
            const bar = document.createElement('div'); bar.className = 'sgx-mv';
            bar.innerHTML = '<button type="button" title="Előrébb">▲</button><button type="button" title="Hátrébb">▼</button>';
            const [up, dn] = bar.querySelectorAll('button');
            up.onclick = (e) => { e.stopPropagation(); const p = card.previousElementSibling; if (p && p.classList.contains('card')) { card.parentNode.insertBefore(card, p); saveOrder(card.parentNode); } };
            dn.onclick = (e) => { e.stopPropagation(); const n = card.nextElementSibling; if (n && n.classList.contains('card')) { card.parentNode.insertBefore(n, card); saveOrder(card.parentNode); } };
            card.insertBefore(bar, card.firstChild);
        });
    }
    window.sgxArrange = function () { arrange = !arrange; const b = $('sgx-arrange'); if (b) b.textContent = arrange ? '✓ KÉSZ' : '⇅ ÁTRENDEZÉS'; arrangeUi(); };

    // ---------- TELEFON: alsó menüsor (a fő csoportok, mint egy alkalmazásban) ----------
    // v0.1.232: alsó menüsor – Áttekintés, Térkép, Játékosok, Üzenetek, Csalás + Több (a többi egy felcsúszó lapon)
    const PRIMARY = ['ov', 'map', 'pl', 'msg', 'cheat'];
    function bottomNav() {
        const groups = [...document.querySelectorAll('#groups button')]; if (!groups.length) return;
        let bn = $('sgx-bottom');
        if (!bn) { bn = document.createElement('div'); bn.id = 'sgx-bottom'; document.body.appendChild(bn); }
        const vis = groups.filter(g => !g.classList.contains('hidden') && g.style.display !== 'none');
        const info = (g) => { const b = g.querySelector('.badge'); return { k: g.dataset.g, nm: (g.querySelector('.g-nm') || g).textContent.trim(), n: b && !b.classList.contains('hidden') ? b.textContent : '', on: g.classList.contains('on') }; };
        const prim = vis.filter(g => PRIMARY.includes(g.dataset.g)).map(info), rest = vis.filter(g => !PRIMARY.includes(g.dataset.g)).map(info);
        const ic = (k) => (typeof gIcon === 'function' ? gIcon(k) : '');
        const restN = rest.reduce((a, r) => a + (Number(r.n) || 0), 0), restOn = rest.some(r => r.on);
        const btn = (r) => `<button data-g="${r.k}" class="${r.on ? 'on' : ''}">${ic(r.k)}<span>${E(r.nm)}</span>${r.n ? `<b>${E(r.n)}</b>` : ''}</button>`;
        const html = prim.map(btn).join('') + (rest.length ? `<button data-g="__more" class="${restOn ? 'on' : ''}">${ic('more')}<span>Több</span>${restN ? `<b>${restN}</b>` : ''}</button>` : '');
        if (bn._h !== html) {
            bn._h = html; bn.innerHTML = html;
            bn.querySelectorAll('button').forEach(b => b.onclick = () => {
                if (b.dataset.g === '__more') return moreSheet(rest);
                const g = document.querySelector(`#groups button[data-g="${b.dataset.g}"]`); if (g) { g.click(); window.scrollTo(0, 0); }
            });
        }
    }
    function moreSheet(rest) {
        let el = $('sgx-more-sheet'); if (!el) { el = document.createElement('div'); el.id = 'sgx-more-sheet'; document.body.appendChild(el); }
        const ic = (k) => (typeof gIcon === 'function' ? gIcon(k) : '');
        el.innerHTML = `<div class="ms-bg"></div><div class="ms-card"><div class="ms-grab"></div><div class="ms-grid">${rest.map(r => `<button data-g="${r.k}" class="${r.on ? 'on' : ''}">${ic(r.k)}<span>${E(r.nm)}</span>${r.n ? `<b>${E(r.n)}</b>` : ''}</button>`).join('')}</div></div>`;
        el.style.display = 'block';
        el.querySelector('.ms-bg').onclick = () => { el.style.display = 'none'; };
        el.querySelectorAll('.ms-grid button').forEach(b => b.onclick = () => { el.style.display = 'none'; const g = document.querySelector(`#groups button[data-g="${b.dataset.g}"]`); if (g) { g.click(); window.scrollTo(0, 0); } });
    }

    // a díszítés mindenre kiterjed (a meglévő decorate után)
    const decorate0 = decorate;
    decorate = function () {
        decorate0();
        document.querySelectorAll('.card').forEach(c => { if (!c.classList.contains('kpi')) addViewButtons(c); });
        tagParents(); if (tagParents.fresh) { tagParents.fresh = false; applyOrder(); }
        if (arrange && !document.querySelector('.sgx-mv')) arrangeUi();
        bottomNav(); shell(); title(); periodBar();
        const hdr = document.querySelector('header');
        if (hdr && !$('sgx-arrange')) { const b = document.createElement('button'); b.id = 'sgx-arrange'; b.className = 'btn ghost'; b.textContent = '⇅ ÁTRENDEZÉS'; b.title = 'Ablakok sorrendjének átállítása (fülönként megmarad)'; b.onclick = () => window.sgxArrange(); hdr.appendChild(b); }
    };

    // ---------- telepítés a kezdőképernyőre (gyorsgomb) ----------
    let installEvt = null;
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; const b = $('sgx-install'); if (b) b.classList.remove('hidden'); });
    window.sgxInstall = function () {
        if (installEvt) { installEvt.prompt(); installEvt = null; return; }
        alert(/iphone|ipad/i.test(navigator.userAgent) ? 'Safari: lent a Megosztás gomb → „Hozzáadás a főképernyőhöz”.' : 'Ha a játékból nyitottad (felül X és a böngésző neve látszik): ⋮ menü → „Megnyitás a böngészőben”. Utána a böngészőben: ⋮ menü → „Alkalmazás telepítése” vagy „Hozzáadás a kezdőképernyőhöz”.');
    };
    document.addEventListener('DOMContentLoaded', () => {
        const hdr = document.querySelector('header'); if (!hdr || $('sgx-install')) return;
        const framed = window.top !== window; // a játékba ágyazva (a telepített játék-app is „standalone”-nak látszik)
        if (!framed && (/[?&]app=1/.test(location.search) || navigator.standalone)) return; // a telepített admin appból nyitva (a manifest start_url-je jelzi)
        const b = document.createElement('button'); b.id = 'sgx-install'; b.className = 'btn ghost'; b.title = 'Admin gyorsgomb a telefon kezdőképernyőjére'; b.textContent = '📲 GYORSGOMB';
        b.onclick = () => { if (framed) { window.open('/admin.html?install=1', '_blank'); return; } window.sgxInstall(); }; hdr.appendChild(b);
        if (!framed && /[?&]install=1/.test(location.search)) setTimeout(() => { if (installEvt) b.classList.add('sgx-pulse'); }, 1500);
    });
})();
