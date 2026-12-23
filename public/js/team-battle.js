// team-battle.js (v0.1.186) – a FŐELLENSÉG és a KÖZÖS HARC ablaka ugyanaz a teljes képernyős harcablak (js/battle.js),
// mint a sima harcban: nagy kép az ellenfélről, életcsíkok, fegyverkártyák, animált találatok.
// A szerver állapotot küld (nem lépésenkénti eseményeket), ezért az animációt az életek változásából rakjuk össze.
(function () {
    const E = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const SLOTS = ['weapon', 'secondary', 'melee'];

    function css() {
        if (document.getElementById('sg-team-css')) return;
        const s = document.createElement('style'); s.id = 'sg-team-css';
        s.textContent = `
        .bt-team { display: flex; align-items: flex-start; gap: 6px; overflow-x: auto; padding: 0 2px 6px; scrollbar-width: none; }
        .bt-team::-webkit-scrollbar { display: none; }
        .bt-tm { flex: 1 0 92px; max-width: 150px; background: rgba(10,12,9,.72); border: 1px solid rgba(214,205,180,.18); border-radius: 8px; padding: 4px 7px 5px; }
        .bt-tm.me { border-color: rgba(240,214,138,.7); }
        .bt-tm.down { border-color: #e0402e; background: rgba(90,16,10,.6); }
        .bt-tm.out { opacity: .4; }
        .bt-tm b { display: block; font: 700 11px/14px var(--sg-font, sans-serif); color: #efe8d2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .bt-tm b .bt-tav { width: 20px; height: 20px; border-radius: 50%; object-fit: cover; vertical-align: -5px; margin-right: 5px; border: 1px solid rgba(240,214,138,.6); display: inline-block; }
        .bt-tm span { display: block; height: 5px; border-radius: 3px; background: rgba(255,255,255,.12); margin: 3px 0 2px; overflow: hidden; }
        .bt-tm span i { display: block; height: 100%; background: #d9483b; border-radius: 3px; transition: width .4s; }
        .bt-tm small { display: block; font-size: 10px; line-height: 12px; color: #b9b19a; letter-spacing: .04em; text-transform: uppercase; }
        .bt-tm.acted small { color: #8fd18f; }
        .bt-tm button { margin-top: 4px; width: 100%; font: 800 10px/20px var(--sg-font, sans-serif); letter-spacing: .06em; color: #fff; background: #2f7d3a; border-radius: 5px; }
        .bt-pick { display: flex; flex-wrap: wrap; gap: 6px; margin: 2px 0 6px; }
        .bt-pick button { display: flex; align-items: center; gap: 6px; padding: 5px 9px 5px 5px; background: rgba(18,20,16,.86); border: 1px solid rgba(214,205,180,.25); border-radius: 8px; color: #efe8d2; font: 700 12px/16px var(--sg-font, sans-serif); }
        .bt-pick button.on { border-color: #f0d68a; background: rgba(80,66,24,.7); }
        .bt-pick button img { width: 30px; height: 30px; object-fit: contain; }
        .bt-pick button em { font-style: normal; color: #b9b19a; font-size: 11px; }
        .bt-tgt { display: flex; gap: 6px; margin-bottom: 6px; }
        .bt-tgt button { flex: 1; padding: 6px; border-radius: 7px; background: rgba(18,20,16,.86); border: 1px solid rgba(214,205,180,.25); color: #efe8d2; font: 800 11px/14px var(--sg-font, sans-serif); letter-spacing: .05em; }
        .bt-tgt button.on { border-color: #e0402e; background: rgba(110,24,16,.8); }
        .bt-note { margin: 0 0 6px; padding: 6px 9px; border-radius: 7px; background: rgba(10,12,9,.7); color: #d6cdb4; font-size: 12px; line-height: 16px; }
        .bt-note.bad { background: rgba(110,20,14,.75); color: #fff; }
        .bt-big { width: 100%; padding: 12px; border-radius: 9px; background: #8a2418; color: #fff; font: 800 14px/18px var(--sg-font, sans-serif); letter-spacing: .1em; }
        `;
        document.head.appendChild(s);
    }

    // egy új, a body-ba tett harcablak (mint a PvP-nél: a HUD rejtése ne takarja)
    function make(id) {
        if (!window.SGBattle) return null;
        css();
        const r = document.createElement('div'); r.id = id; document.body.appendChild(r);
        const B = SGBattle.create(r); B.root.style.zIndex = 3400;
        return B;
    }

    // a fegyverkártyák (ugyanazok, mint a sima harcban); onAttack: (slot) => JS-kifejezés szövegként
    function cards(onAttack, off) {
        if (typeof attackButtonParts !== 'function') return '';
        return SLOTS.map(slot => {
            const p = attackButtonParts(slot); if (!p) return '';
            const src = p.src || (p.img ? '/images/items/' + p.img + '.webp' : '');
            const empty = p.count === 0;
            const badge = p.count !== null && p.count !== undefined ? `<em>${p.count}</em>` : '';
            const sub = p.broken ? 'TÖNKREMENT' : empty ? 'PUSKATUSSAL' : p.cat;
            return `<button type="button" class="bt-wc${off || empty || p.broken ? ' off' : ''}" data-slot="${slot}" ${off ? 'disabled' : ''} onclick="${onAttack(slot)}">${badge}${src ? `<img src="${E(src)}" alt="">` : '<img src="/images/ui/icon-gear.webp" alt="" style="opacity:.25">'}<b>${E(p.name)}</b><small>${E(sub)}</small></button>`;
        }).join('');
    }
    function itemImg(it) {
        if (!it) return '';
        const src = typeof itemSkinInfo === 'function' ? (itemSkinInfo(it) || {}).src : null;
        return src || (it.img ? '/images/items/' + it.img + '.webp' : '');
    }
    function healItems() {
        const inv = (typeof player !== 'undefined' && player && player.inventory) || [], seen = new Set(), out = []; // v0.1.241: a player nem window-tulajdonság (let), ezért eddig mindig 0 gyógyszer látszott
        inv.forEach(s => { const it = window.itemDatabase && itemDatabase[s.key]; if (it && it.effects && it.effects.hp > 0 && !seen.has(s.key)) { seen.add(s.key); out.push({ key: s.key, it, n: inv.filter(x => x.key === s.key).reduce((a, x) => a + x.count, 0) }); } });
        return out.sort((a, b) => b.it.effects.hp - a.it.effects.hp);
    }
    function throwItems() {
        const inv = (typeof player !== 'undefined' && player && player.inventory) || [], seen = new Set(), out = []; // v0.1.241: a player nem window-tulajdonság (let), ezért eddig mindig 0 gyógyszer látszott
        inv.forEach(s => { const it = window.itemDatabase && itemDatabase[s.key]; if (it && it.type === 'throwable' && it.throwFx && !it.throwFx.smoke && !seen.has(s.key)) { seen.add(s.key); out.push({ key: s.key, it, n: inv.filter(x => x.key === s.key).reduce((a, x) => a + x.count, 0) }); } });
        return out;
    }
    function pickList(list, onPick) {
        return `<div class="bt-pick">${list.map(x => `<button type="button" onclick="${onPick(x.key)}"><img src="${E(itemImg(x.it))}" alt="" onerror="this.style.visibility='hidden'">${E(x.it.name)} <em>×${x.n}</em></button>`).join('')}</div>`;
    }
    // az életek változásából animáció: a saját találatom, az engem ért ütés, a gyógyulásom
    function diffEvents(prev, cur) {
        const ev = [];
        if (!prev) return ev;
        if (cur.myActedNow && cur.foeHp < prev.foeHp) ev.push({ who: 'me', k: cur.crit ? 'crit' : 'hit', n: prev.foeHp - cur.foeHp, w: cur.weapon || '', hpFoe: cur.foeHp });
        else if (cur.myActedNow && cur.missed) ev.push({ who: 'me', k: 'miss', n: 0, w: cur.weapon || '' });
        if (cur.meHp < prev.meHp) ev.push({ who: 'foe', k: 'hit', n: prev.meHp - cur.meHp, hpMe: cur.meHp });
        else if (cur.dodged) ev.push({ who: 'foe', k: 'dodge', n: 0 });
        else if (cur.meHp > prev.meHp) ev.push({ who: 'me', k: 'heal', n: cur.meHp - prev.meHp, hpMe: cur.meHp });
        return ev;
    }
    window.SGTeam = { make, cards, healItems, throwItems, pickList, diffEvents, itemImg, E };
})();
