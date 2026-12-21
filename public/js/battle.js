// battle.js – AZ ÚJ HARCABLAK (v0.1.137)
// Teljes képernyős harc: fent az ellenfél nagy képe (célkereszt, sebzésszámok, effektek), alul a te életed és a gombok.
// Közös motor: a szörnyek / banditák elleni harc (combat.js) és a játékosok elleni harc (pvp-ui.js) is ezt használja.
//
// Használat:
//   const B = SGBattle.create(rootElem)
//   B.open({ foe: { name, lvl, key, img, player, bandit }, me: { name, avatar }, kicker, mode: 'pve'|'hunt'|'guard'|'pvp' })
//   B.setHp({ hp, max }, { hp, max })          – a csíkok (lejátszás közben csak eltárolja, a végén alkalmazza)
//   B.expect()                                 – elküldtünk egy lépést: a következő életerő-frissítést tartsa vissza
//   B.play(events, outcome, opts) → ms         – események lejátszása (egységes formában, lásd lent)
//   B.setControls(html) / B.setTurn(mine, text) / B.feed(text, cls) / B.close()
// Egységes esemény: { who: 'me'|'foe', k: 'hit'|'crit'|'miss'|'dodge'|'heal'|'throw'|'burn'|'stun'|'flee'|'flee_fail'|'smoke'|'trap'|'laststand',
//                    n: szám, w: fegyver neve, hpMe, hpFoe (az esemény utáni élet), burn, stun, item }
//
// Képek (ha nincsenek meg, rajzolt helyettesítő látszik):
//   /images/fx/<név>.webp: muzzle, claw, slash, impact, sparks, blood, bite, fire, smoke, flash
//   /images/enemies/attack/<ellenfél kulcsa>.webp – az ellenfél támadó képe (ha nincs, a portré lendül előre)
// Hangok: /audio/<név>.mp3 (sound.js tölti be); ha nincs fájl, egy gépi hang szól helyette.
(function () {
    'use strict';
    // v0.1.138: mozgó ellenfél-klipek (AI-videó): /images/enemies/anim/<kulcs>_<fajta>.mp4 – fajta: idle (ismétlődik), attack, hurt, death
    // Csak az itt felsoroltakat tölti be (így nincs fölösleges letöltés); amelyiknek nincs klipje, annál az álló kép mozog térben.
    const ANIM = {}; // pl. { wave_hunter: ['idle'] } – most nincs bekapcsolva
    // támadó képek (/images/enemies/attack/<kulcs>.webp) – most nincs bekapcsolva; ha kell: { wave_hunter: 1 }
    const ATK = {};
    const FX_NAMES = ['muzzle', 'claw', 'slash', 'impact', 'sparks', 'blood', 'bite', 'smoke', 'flash'];
    const fxImg = {};      // név → true (betöltve) | false (nincs)
    const atkImg = {};     // ellenfél kulcs → true | false
    function preloadFx() {
        FX_NAMES.forEach(n => {
            if (n in fxImg) return; fxImg[n] = false;
            const im = new Image(); im.onload = () => { fxImg[n] = true; }; im.src = `/images/fx/${n}.webp`;
        });
    }
    function preloadAtk(key) {
        if (!key || !ATK[key] || !/^[a-z_]{1,32}$/.test(key) || key in atkImg) return; atkImg[key] = false;
        const im = new Image(); im.onload = () => { atkImg[key] = true; }; im.src = `/images/enemies/attack/${key}.webp`;
    }
    const E = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const R = (a, b) => a + Math.random() * (b - a);
    const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

    // ---------- fegyver- és ellenféltípusok ----------
    const DB = () => (typeof itemDatabase !== 'undefined' ? itemDatabase : {});
    function weaponItem(name) { const d = DB(); if (d[name]) return d[name]; const n = String(name || '').replace(/ \+\d+%$/, ''); return Object.values(d).find(it => it && it.name === n) || null; } // v0.1.226: a finomított fegyver neve „+15%”-kal jön
    // pistol | rifle | shotgun | sniper | blade | blunt | fist | throw
    function weaponCat(name) {
        const it = weaponItem(name); const key = it ? (Object.keys(DB()).find(k => DB()[k] === it) || '') : '';
        const s = (key + ' ' + (it ? it.name : name || '')).toLowerCase();
        if (it && it.reqAmmo) {
            if (/buckshot|sörét|shotgun|double_barrel/.test(it.reqAmmo + ' ' + s)) return 'shotgun';
            if (/sniper|mesterlöv|hunting_rifle|vadászpuska|gauss/.test(it.reqAmmo + ' ' + s)) return 'sniper';
            if (it.slot === 'secondary' || /pistol|pisztoly|revolver|makarov|nagant/.test(s)) return 'pistol';
            return 'rifle';
        }
        if (!it || /puszta kéz|ököl/.test(s)) return 'fist';
        if (/knuckle|boxer/.test(s)) return 'fist';
        if (/knife|kés|machete|macseta|axe|fejsze|balta|blade|penge|spear|lándzsa|cleaver|bárd|katana|kard|sword|bayonet|szurony|sickle|sarló|scythe|kasza/.test(s)) return 'blade';
        return 'blunt';
    }
    // az ellenfél támadása: claw | bite | gun | blunt
    const BITERS = /dog|hound|wolf|alpha|boar|rats|fox|pig|goose|chicken|nest|bonecrusher/;
    const SHOOTERS = /bandit|looter|deserter|cordon|mercenary|merc|soldier|prophet|rust_hunter/;
    function foeStyle(foe) {
        if (!foe) return 'claw';
        if (foe.player) return 'gun';
        const k = foe.key || '';
        if (SHOOTERS.test(k)) return 'gun';
        if (BITERS.test(k)) return 'bite';
        if (/cow|goat|deer|riot/.test(k)) return 'blunt';
        return 'claw';
    }

    // ---------- hangok ----------
    let ac = null, noiseBuf = null;
    function actx() {
        try { if (typeof initAudio === 'function') initAudio(); ac = (typeof audioCtx !== 'undefined' && audioCtx) || ac; } catch (e) { /* */ }
        return ac;
    }
    function outNode() { return (window.sgSfxOut && window.sgSfxOut()) || (ac && ac.destination); }
    function noise() {
        if (noiseBuf || !ac) return noiseBuf;
        const len = ac.sampleRate * 1.5; noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
        const d = noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        return noiseBuf;
    }
    function nz(t, dur, vol, f0, f1, type, q) {
        const s = ac.createBufferSource(); s.buffer = noise();
        const f = ac.createBiquadFilter(); f.type = type || 'lowpass'; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur); if (q) f.Q.value = q;
        const g = ac.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        s.connect(f); f.connect(g); g.connect(outNode()); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
    }
    function tone(t, dur, vol, f0, f1, type) {
        const o = ac.createOscillator(); o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
        const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        o.connect(g); g.connect(outNode()); o.start(t); o.stop(t + dur + 0.05);
    }
    const shot = (t, v, big) => { nz(t, big ? 0.45 : 0.22, v, big ? 2500 : 4000, 120); tone(t, 0.12, v * 0.6, big ? 110 : 160, 40, 'triangle'); };
    const SYNTH = {
        gun_pistol: (t) => shot(t, 0.5),
        gun_rifle: (t) => { shot(t, 0.45); shot(t + 0.09, 0.42); shot(t + 0.18, 0.4); },
        gun_shotgun: (t) => { shot(t, 0.7, true); nz(t + 0.02, 0.3, 0.25, 900, 200); },
        gun_sniper: (t) => { shot(t, 0.7, true); nz(t + 0.05, 1.1, 0.12, 1200, 80); },
        gun_empty: (t) => { tone(t, 0.03, 0.25, 2400, 1800, 'square'); tone(t + 0.05, 0.03, 0.18, 1900, 1400, 'square'); },
        melee_swing: (t) => nz(t, 0.22, 0.25, 600, 2600, 'bandpass', 2),
        blade_hit: (t) => { nz(t, 0.18, 0.35, 5000, 900, 'highpass'); tone(t, 0.08, 0.15, 900, 300, 'sawtooth'); },
        blunt_hit: (t) => { tone(t, 0.22, 0.6, 140, 45, 'sine'); nz(t, 0.12, 0.3, 1200, 200); },
        punch: (t) => { tone(t, 0.14, 0.5, 180, 60, 'sine'); nz(t, 0.06, 0.25, 2000, 400); },
        claw_hit: (t) => { nz(t, 0.18, 0.35, 3000, 6000, 'bandpass', 3); nz(t + 0.07, 0.16, 0.3, 2600, 5200, 'bandpass', 3); tone(t, 0.25, 0.12, 120, 70, 'sawtooth'); },
        bite: (t) => { tone(t, 0.3, 0.2, 90, 60, 'sawtooth'); nz(t + 0.05, 0.12, 0.35, 1500, 400); },
        hurt: (t) => { tone(t, 0.25, 0.18, 220, 130, 'sawtooth'); },
        heal: (t) => { [0, 0.08, 0.16].forEach((d, i) => tone(t + d, 0.35, 0.12, [660, 880, 1100][i], 0, 'sine')); },
        heartbeat: (t) => { tone(t, 0.12, 0.5, 70, 40, 'sine'); tone(t + 0.18, 0.12, 0.38, 65, 38, 'sine'); },
        glass_break: (t) => { nz(t, 0.35, 0.4, 7000, 2500, 'highpass'); [0, 0.03, 0.07].forEach(d => tone(t + d, 0.15, 0.06, R(2500, 4500), 0, 'triangle')); },
        fire_whoosh: (t) => nz(t, 0.7, 0.35, 200, 1500, 'lowpass'),
        flashbang: (t) => { shot(t, 0.8, true); tone(t + 0.05, 1.4, 0.06, 3800, 3600, 'sine'); },
        smoke_hiss: (t) => nz(t, 1.2, 0.25, 6000, 3000, 'highpass'),
        dodge: (t) => nz(t, 0.25, 0.3, 400, 3000, 'bandpass', 1.5),
        victory: (t) => { [523, 659, 784, 1046].forEach((f, i) => tone(t + i * 0.11, 0.45, 0.16, f, 0, 'triangle')); },
        defeat: (t) => { [392, 330, 262, 196].forEach((f, i) => tone(t + i * 0.18, 0.5, 0.16, f, 0, 'sawtooth')); },
        crit: (t) => { tone(t, 0.4, 0.22, 1400, 500, 'square'); },
        stun: (t) => { tone(t, 0.6, 0.08, 2000, 1800, 'sine'); }
    };
    function sfx(name, delay) {
        setTimeout(() => {
            try {
                if (window.sgSfx && window.sgSfx(name)) return; // hangfájl (public/audio/<név>.mp3) vagy némítva
                if (!actx() || !SYNTH[name]) return;
                SYNTH[name](ac.currentTime + 0.01);
            } catch (e) { /* */ }
        }, delay || 0);
    }
    function buzz(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* */ } }

    // ---------- stílus ----------
    function css() {
        if (document.getElementById('sg-battle-css')) return;
        const st = document.createElement('style'); st.id = 'sg-battle-css';
        st.textContent = `
.bt{position:fixed;inset:0;z-index:2500;background:#050403;display:flex;justify-content:center;font-family:var(--sg-font,'Barlow Condensed',sans-serif);color:#e9e1c8;-webkit-user-select:none;user-select:none}
.bt.hidden{display:none!important}
.bt-in{position:relative;width:100%;max-width:520px;height:100%;display:flex;flex-direction:column;overflow:hidden;background:#0a0907}
.bt-stage{position:relative;flex:1 1 auto;min-height:280px;overflow:hidden;background:#0a0907}
.bt-stage{perspective:900px;perspective-origin:50% 40%}
.bt-gyro{position:absolute;inset:-5%;transform-style:preserve-3d;will-change:transform}
.bt-cam{position:absolute;inset:0;transform-origin:50% 42%;transform-style:preserve-3d;animation:bt-breath 9s ease-in-out infinite alternate}
@keyframes bt-breath{0%{transform:rotateY(-1.6deg) rotateX(.6deg) scale(1)}50%{transform:rotateY(.4deg) rotateX(-.4deg) scale(1.025) translateY(-3px)}100%{transform:rotateY(1.8deg) rotateX(.8deg) scale(1.04) translateY(-5px)}}
.bt-pt{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:3}
.bt-img,.bt-img2{position:absolute;left:0;right:0;top:0;height:100%;background:#0a0907 center 28%/cover no-repeat;transform-origin:50% 40%;will-change:transform,filter,opacity;filter:contrast(1.08) saturate(.82) brightness(.9)}
.bt-img2{opacity:0;transition:opacity .09s linear}
.bt-vid{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover;object-position:50% 28%;opacity:0;transition:opacity .5s;filter:contrast(1.06) saturate(.85) brightness(.92);pointer-events:none}
.bt-img.emoji{display:flex;align-items:center;justify-content:center;font-size:130px;background:radial-gradient(circle at 50% 40%,#2c2418,#0a0907)}
.bt-grain{position:absolute;inset:-50%;pointer-events:none;opacity:.16;mix-blend-mode:overlay;background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='160' height='160' filter='url(%23n)'/></svg>");animation:bt-grain .5s steps(4) infinite}
@keyframes bt-grain{0%{transform:translate(0,0)}25%{transform:translate(-8%,4%)}50%{transform:translate(5%,-6%)}75%{transform:translate(-3%,7%)}100%{transform:translate(0,0)}}
.bt-shade{position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse 85% 70% at 50% 38%,rgba(0,0,0,0) 45%,rgba(0,0,0,.55) 100%),linear-gradient(180deg,rgba(6,5,4,.8) 0%,rgba(6,5,4,0) 22%,rgba(6,5,4,0) 50%,rgba(10,9,7,.88) 80%,#0a0907 100%)}
.bt-wf{position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none;mix-blend-mode:soft-light}
.bt-fx{position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:4}
.bt-cross{display:none}
.bt-top{position:absolute;z-index:5;left:16px;right:16px;top:calc(12px + env(safe-area-inset-top,0px))}
.bt-k{display:flex;justify-content:space-between;align-items:center;font:700 11px var(--sg-font);letter-spacing:.32em;color:#b8a98a}
.bt.hunt .bt-k{color:#a9c98a}
.bt-logbtn{pointer-events:auto;font:700 10.5px var(--sg-font);letter-spacing:.2em;color:#cfc4a4;background:rgba(0,0,0,.45);border:1px solid rgba(207,196,164,.25);border-radius:4px;padding:3px 8px}
.bt-name{display:flex;align-items:baseline;gap:10px;font:800 28px/1.05 var(--sg-font);letter-spacing:.02em;color:#f1e9d0;text-shadow:0 2px 12px rgba(0,0,0,.9);margin:4px 0 8px;white-space:nowrap;overflow:hidden}
.bt-name i{font-style:normal;font:700 12px var(--sg-font);letter-spacing:.2em;color:#c9a96a;text-shadow:none}
.bt-name i.band{color:#d59cf0}
.bt-bar{position:relative;height:10px;border-radius:2px;background:rgba(0,0,0,.7);box-shadow:inset 0 1px 3px rgba(0,0,0,.9),0 0 0 1px rgba(201,169,106,.35)}
.bt-bar s{position:absolute;top:0;bottom:0;left:0;background:rgba(255,238,190,.55);transition:width .6s ease .5s}
.bt-bar u{position:absolute;top:0;bottom:0;left:0;display:block;transition:width .22s ease-out;box-shadow:inset 0 1px 0 rgba(255,255,255,.25)}
.bt-bar b{position:absolute;right:0;top:-17px;font:700 12px var(--sg-font);letter-spacing:.06em;color:#d8ccaa;text-shadow:0 1px 3px #000}
.bt-top .bt-bar u{background:linear-gradient(180deg,#c4422a,#7a1a0e)}
.bt-bot{position:absolute;z-index:5;left:14px;right:14px;bottom:10px}
.bt-feed{font:600 14px/1.4 var(--sg-font);letter-spacing:.02em;color:#cfc4a4;text-shadow:0 1px 4px #000;margin:0 2px 10px;min-height:20px;max-width:72%}
.bt-feed div{display:none}.bt-feed div:first-child{display:block}
.bt-feed .y{color:#f0d68a}.bt-feed .r{color:#ff9478}.bt-feed .g{color:#b5e28e}.bt-feed .b{color:#a9d8f5}.bt-feed .o{color:#ffbc7a}
.bt-me{display:flex;align-items:center;gap:12px}
.bt-ava{position:relative;width:58px;height:58px;flex:none;border-radius:50%;overflow:visible}
.bt-ava img{position:absolute;inset:6px;width:46px;height:46px;border-radius:50%;object-fit:cover}
.bt-ava:after{content:'';position:absolute;inset:0;background:url(/images/hud/orb-ring.webp) center/100% 100%;pointer-events:none}
.bt-mer{flex:1;min-width:0;padding-top:14px}.bt-mer>b{display:none}
.bt-me .bt-bar{height:12px}
.bt-me .bt-bar u{background:linear-gradient(180deg,#7fbf4a,#3d6e1f)}
.bt-me .bt-bar b{left:0;right:auto;color:#e9e1c8}
.bt-me .bt-bar b:before{content:attr(data-n);color:#b8a98a;margin-right:8px;letter-spacing:.12em}
.bt-me.low .bt-bar u{background:linear-gradient(180deg,#d8673a,#8a2410)}
.bt-ctrl{position:relative;z-index:6;flex:none;padding:8px 12px calc(10px + env(safe-area-inset-bottom,0px));background:linear-gradient(180deg,#0a0907,#0d0b08)}
.bt-turn{text-align:center;font:700 11.5px var(--sg-font);letter-spacing:.4em;color:#c9a96a;height:16px;margin-top:8px}
.bt-turn.foe{color:#a8442f}
.bt-turn .clk{display:block;height:2px;margin:4px auto 0;width:60%;background:rgba(255,255,255,.08);overflow:hidden}
.bt-turn .clk i{display:block;height:100%;background:#c9a96a}
.bt-lbl{display:none}
.bt-w{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.bt-wc{position:relative;height:108px;width:100%;margin:0 auto;padding:0;border:1px solid rgba(201,169,106,.32);border-radius:10px;background:linear-gradient(180deg,rgba(40,34,24,.9),rgba(16,14,10,.95));box-shadow:inset 0 1px 0 rgba(255,240,200,.06),0 3px 10px rgba(0,0,0,.5);color:#e9e1c8;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;transition:transform .08s,opacity .25s,filter .25s,border-color .15s}
.bt-wc:active{transform:scale(.95)}
.bt-wc img{position:absolute;top:12px;left:44%;transform:translateX(-50%);height:46px;max-width:80%;object-fit:contain;filter:drop-shadow(0 3px 4px rgba(0,0,0,.9))}
.bt-wc b{position:relative;margin-bottom:6px;font:700 12.5px/1.15 var(--sg-font);letter-spacing:.02em;max-width:92%;text-align:center;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;text-shadow:0 1px 3px #000}
.bt-wc small{display:none}
.bt-wc em{position:absolute;top:6px;right:6px;min-width:26px;padding:1px 7px;border-radius:9px;font:800 16px/1.2 var(--sg-font);font-style:normal;text-align:center;color:#f6dc8e;background:rgba(0,0,0,.65);border:1px solid rgba(240,214,138,.45);text-shadow:0 1px 2px #000}
.bt-wc.off{filter:grayscale(.9) brightness(.6)}.bt-wc.off em{color:#ff8a6a;border-color:rgba(255,120,90,.6)}
.bt-wc.press{border-color:#f0d68a;box-shadow:0 0 16px rgba(240,200,110,.45),inset 0 0 18px rgba(240,200,110,.15);transform:scale(.95)}
.bt-row{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-top:10px}
.bt-row.c2{grid-template-columns:1fr 1fr}
.bt-b{height:44px;border:0;padding:0 6px;display:flex;align-items:center;justify-content:center;gap:6px;font:800 13px var(--sg-font);letter-spacing:.12em;color:#efe6c8;text-shadow:0 1px 2px #000;background:url(/images/hud/button-dark.webp) center/100% 100% no-repeat}
.bt-b img{height:22px}.bt-b em{font-style:normal;font-size:11px;color:#f0d68a;letter-spacing:0}
.bt-b small{display:block;font:700 9px var(--sg-font);letter-spacing:.12em;opacity:.75}
.bt-b.g{background-image:url(/images/hud/button.webp)}.bt-b.o{background-image:url(/images/hud/button-amber.webp)}.bt-b.red{background-image:url(/images/hud/button-red.webp)}.bt-b.olive{background-image:url(/images/hud/button.webp)}
.bt-b:disabled,.bt-b.off{filter:grayscale(.7) brightness(.6)}
.bt.busy .bt-wc,.bt.busy .bt-b{opacity:.45;pointer-events:none}
.bt.busy .bt-wc.press{opacity:1}
.bt-red{position:absolute;inset:0;z-index:20;pointer-events:none;box-shadow:inset 0 0 110px rgba(170,10,0,.85);opacity:0}
.bt-low{position:absolute;inset:0;z-index:19;pointer-events:none;box-shadow:inset 0 0 120px rgba(120,0,0,.75);opacity:0}
.bt.lowhp .bt-low{animation:bt-pulse 1.15s ease-in-out infinite}
@keyframes bt-pulse{0%,100%{opacity:.2}14%{opacity:.6}28%{opacity:.28}42%{opacity:.5}}
.bt-ban{position:absolute;z-index:30;left:0;right:0;top:30%;text-align:center;pointer-events:none;opacity:0;transition:opacity .35s}
.bt-ban:before{content:'';position:absolute;left:0;right:0;top:-40px;bottom:-40px;background:radial-gradient(ellipse 70% 60% at 50% 50%,rgba(0,0,0,.75),rgba(0,0,0,0) 75%);z-index:-1}
.bt-ban.on{opacity:1}
.bt-ban b{display:block;font:800 44px/1 var(--sg-font);letter-spacing:.14em;color:#f0d68a;text-shadow:0 2px 0 #000,0 0 24px rgba(240,190,90,.45);transform:scale(1.08);transition:transform .6s cubic-bezier(.2,.8,.2,1)}
.bt-ban.on b{transform:none}
.bt-ban b:before,.bt-ban b:after{content:'';display:block;width:120px;height:1px;margin:10px auto;background:linear-gradient(90deg,transparent,rgba(240,214,138,.8),transparent)}
.bt-ban.bad b{color:#e8735a;text-shadow:0 2px 0 #000,0 0 24px rgba(220,60,30,.45)}
.bt-ban.bad b:before,.bt-ban.bad b:after{background:linear-gradient(90deg,transparent,rgba(232,115,90,.8),transparent)}
.bt-ban.cool b{color:#cfe6f2;font-size:36px;text-shadow:0 2px 0 #000,0 0 20px rgba(140,200,240,.35)}
.bt-ban.cool b:before,.bt-ban.cool b:after{background:linear-gradient(90deg,transparent,rgba(207,230,242,.7),transparent)}
.bt-ban small{display:block;margin:2px auto 0;font:600 14.5px/1.4 var(--sg-font);letter-spacing:.03em;color:#d8ccaa;max-width:82%;text-shadow:0 1px 3px #000}
.bt-num{position:absolute;z-index:8;font:800 40px/1 var(--sg-font);color:#fff4d6;-webkit-text-stroke:1.5px rgba(40,10,0,.9);paint-order:stroke fill;text-shadow:0 3px 8px rgba(0,0,0,.8);pointer-events:none;white-space:nowrap;animation:bt-num 1.25s cubic-bezier(.2,.8,.3,1) forwards}
.bt-num.crit{font-size:54px;color:#ffd75a}
.bt-num.bad{color:#ff6a4a;font-size:30px}
.bt-num.heal{color:#b5e28e;font-size:30px}
.bt-num.info{font:700 18px var(--sg-font);letter-spacing:.3em;color:#e9e1c8;-webkit-text-stroke:0;text-shadow:0 1px 6px #000}
.bt-num.burn{color:#ffb070;font-size:28px}
@keyframes bt-num{0%{transform:translate(-50%,6px) scale(1.35);opacity:0}15%{transform:translate(-50%,0) scale(1);opacity:1}70%{opacity:1}100%{transform:translate(-50%,-26px) scale(.98);opacity:0}}
.bt-fxi{position:absolute;pointer-events:none;transform:translate(-50%,-50%);opacity:0;mix-blend-mode:screen}
.bt-fxi.norm{mix-blend-mode:normal}
.bt-streak{position:absolute;height:6px;border-radius:6px;pointer-events:none;background:linear-gradient(90deg,transparent,#fffbe8 40%,#ffd27a 70%,transparent);box-shadow:0 0 16px #ffd27a;mix-blend-mode:screen}
.bt-scratch{position:absolute;width:6px;height:200px;border-radius:6px;pointer-events:none;background:linear-gradient(180deg,transparent,#ffd0c0 30%,#ff5a3a 70%,transparent);box-shadow:0 0 12px #ff4a2a;mix-blend-mode:screen}
.bt-ring{position:absolute;border-radius:50%;border:3px solid rgba(255,230,180,.85);pointer-events:none;transform:translate(-50%,-50%);mix-blend-mode:screen}
.bt-flame{position:absolute;inset:0;pointer-events:none;mix-blend-mode:screen;background:radial-gradient(ellipse 90% 55% at 50% 105%,rgba(255,120,30,.55),rgba(255,80,10,.18) 45%,transparent 70%);animation:bt-flick 1.3s ease-in-out infinite}
.bt.burning .bt-img,.bt.burning .bt-img2,.bt.burning .bt-vid{filter:contrast(1.1) saturate(.95) brightness(.95) sepia(.3)}
@keyframes bt-flick{0%,100%{opacity:.75}18%{opacity:1}33%{opacity:.6}52%{opacity:.95}70%{opacity:.7}86%{opacity:.9}}
.bt-smoke{position:absolute;inset:-10%;pointer-events:none;background:radial-gradient(circle at 30% 60%,rgba(150,160,140,.9),transparent 45%),radial-gradient(circle at 70% 40%,rgba(130,140,120,.9),transparent 50%),radial-gradient(circle at 50% 80%,rgba(170,175,160,.95),transparent 55%);opacity:0;transition:opacity 1s}
.bt-logd{position:absolute;z-index:40;left:10px;right:10px;top:calc(56px + env(safe-area-inset-top,0px));max-height:55%;overflow:auto;padding:10px 12px;border-radius:6px;background:rgba(10,9,6,.95);border:1px solid rgba(201,169,106,.35);font:600 13px/1.5 var(--sg-font);display:none}
.bt-logd.on{display:block}
.bt-logd div{border-bottom:1px dashed rgba(255,255,255,.07);padding:2px 0}
.bt-note{font:600 13px/1.45 var(--sg-font);color:#cfc4a4;text-align:center;padding:4px 6px 2px}
`;
        document.head.appendChild(st);
    }

    // ---------- példány ----------
    function create(root) {
        css(); preloadFx();
        root.classList.add('bt');
        root.innerHTML = `<div class="bt-in"><div class="bt-stage">
            <div class="bt-gyro"><div class="bt-cam"><div class="bt-img"></div><video class="bt-vid" muted playsinline loop preload="auto"></video><div class="bt-img2"></div></div></div><div class="bt-wf"></div><div class="bt-grain"></div><div class="bt-shade"></div><canvas class="bt-pt"></canvas><div class="bt-cross"><i></i></div><div class="bt-fx"></div>
            <div class="bt-top"><div class="bt-k"><span class="bt-kick"></span><button type="button" class="bt-logbtn">NAPLÓ</button></div><div class="bt-name"></div><div class="bt-bar bt-fbar"><s></s><u></u><b></b></div></div>
            <div class="bt-bot"><div class="bt-feed"></div><div class="bt-me"><div class="bt-ava"><img alt=""></div><div class="bt-mer"><b class="bt-mename"></b><div class="bt-bar bt-mbar"><s></s><u></u><b></b></div></div></div></div>
        </div><div class="bt-ctrl"><div class="bt-ctrlin"></div><div class="bt-turn"></div></div>
        <div class="bt-low"></div><div class="bt-red"></div><div class="bt-ban"><b></b><small></small></div><div class="bt-logd"></div></div>`;
        const $ = (s) => root.querySelector(s);
        const el = { in: $('.bt-in'), stage: $('.bt-stage'), gyro: $('.bt-gyro'), pt: $('.bt-pt'), cam: $('.bt-cam'), vid: $('.bt-vid'), img2: $('.bt-img2'), img: $('.bt-img'), wf: $('.bt-wf'), fx: $('.bt-fx'), cross: $('.bt-cross'), kick: $('.bt-kick'), name: $('.bt-name'),
            fbar: $('.bt-fbar'), mbar: $('.bt-mbar'), feed: $('.bt-feed'), me: $('.bt-me'), ava: $('.bt-ava img'), mename: $('.bt-mename'), ctrl: $('.bt-ctrlin'), turn: $('.bt-turn'),
            red: $('.bt-red'), ban: $('.bt-ban'), logd: $('.bt-logd') };
        $('.bt-logbtn').onclick = () => { el.logd.classList.toggle('on'); el.logd.scrollTop = el.logd.scrollHeight; };
        el.logd.onclick = () => el.logd.classList.remove('on');

        let S = { foe: null, me: null, mode: 'pve', hpMe: { hp: 100, max: 100 }, hpFoe: { hp: 100, max: 100 }, target: null, awaiting: false, busyUntil: 0, timers: [], feedL: [], burning: false, beat: null, open: false };
        const T = (fn, ms) => { S.timers.push(setTimeout(fn, ms)); };
        const anim = (node, frames, opts) => { try { return node.animate(frames, opts); } catch (e) { return null; } };

        function bar(b, h, max) {
            const pct = clamp(max ? h / max * 100 : 0, 0, 100);
            const u = b.querySelector('u'), s = b.querySelector('s');
            const prev = parseFloat(u.style.width) || 0;
            u.style.width = pct + '%';
            if (pct >= prev) s.style.width = pct + '%'; // gyógyulásnál nincs „fogyó” sáv
            else { s.style.transition = 'none'; s.style.width = prev + '%'; void s.offsetWidth; s.style.transition = ''; s.style.width = pct + '%'; }
            b.querySelector('b').textContent = `${Math.max(0, Math.round(h))} / ${max}`;
        }
        function drawMe() {
            bar(el.mbar, S.hpMe.hp, S.hpMe.max);
            const low = S.open && S.hpMe.hp > 0 && S.hpMe.hp / (S.hpMe.max || 1) < 0.25;
            el.me.classList.toggle('low', low); root.classList.toggle('lowhp', low);
            if (low && !S.beat) S.beat = setInterval(() => { if (!root.classList.contains('hidden')) sfx('heartbeat'); }, 1150);
            if (!low && S.beat) { clearInterval(S.beat); S.beat = null; }
        }
        function drawFoe() { bar(el.fbar, S.hpFoe.hp, S.hpFoe.max); }

        function setFoeImage(attack) {
            const f = S.foe || {};
            if (attack) { if (f.key && atkImg[f.key]) { el.img2.style.backgroundImage = `url(/images/enemies/attack/${f.key}.webp)`; el.img2.style.opacity = 1; return true; } return false; }
            el.img2.style.opacity = 0;
            if (f.img) { el.img.classList.remove('emoji'); el.img.textContent = ''; el.img.style.backgroundImage = `url(${f.img})`; }
            else { el.img.classList.add('emoji'); el.img.style.backgroundImage = 'none'; el.img.textContent = f.emoji || '👹'; }
            return false;
        }

        // ---------- effekt-segédek ----------
        function stageRect() { return el.stage.getBoundingClientRect(); }
        function crossXY() { const r = stageRect(); return { x: r.width / 2, y: Math.min(r.height * 0.42, r.width * 0.55) }; }
        function hitXY() { const r = stageRect(), c = crossXY(); return { x: c.x + R(-0.15, 0.15) * r.width, y: c.y + R(-0.1, 0.12) * Math.min(r.height, r.width) }; }
        function meXY() { const r = stageRect(), a = el.ava.getBoundingClientRect(); return { x: r.width - 56, y: a.top - r.top - 58 }; }
        function num(text, cls, x, y) {
            const d = document.createElement('div'); d.className = 'bt-num ' + (cls || ''); d.textContent = text;
            el.fx.appendChild(d); const w = d.offsetWidth || 80, W = el.fx.clientWidth || 400;
            d.style.left = clamp(x, w / 2 + 6, W - w / 2 - 6) + 'px'; d.style.top = y + 'px'; setTimeout(() => d.remove(), 1300);
        }
        function img(name, x, y, w, frames, ms, extra) {
            if (!fxImg[name]) return false;
            const d = document.createElement('img'); d.className = 'bt-fxi'; d.src = `/images/fx/${name}.webp`; d.style.width = w + 'px'; d.style.left = x + 'px'; d.style.top = y + 'px';
            if (extra) Object.assign(d.style, extra);
            el.fx.appendChild(d); anim(d, frames, { duration: ms, easing: 'ease-out', fill: 'forwards' }); setTimeout(() => d.remove(), ms + 30);
            return true;
        }
        function flashW(v, ms) { anim(el.wf, [{ opacity: v }, { opacity: 0 }], { duration: ms || 260, easing: 'ease-out' }); }
        function redV(v, ms) { anim(el.red, [{ opacity: v }, { opacity: 0 }], { duration: ms || 520, easing: 'ease-out' }); }
        function shake(px, ms) {
            const k = []; const n = 7; for (let i = 0; i <= n; i++) { const f = (1 - i / n) * px; k.push({ transform: `translate(${i === n ? 0 : R(-f, f)}px,${i === n ? 0 : R(-f, f) * 0.7}px)` }); }
            anim(el.in, k, { duration: ms || 320, easing: 'linear' });
        }
        // térbeli „rándulás”: a kép a találat felől hátrabillen (perspektívával)
        function tilt(x, big) {
            const W = stageRect().width || 400, side = x < W / 2 ? -1 : 1;
            anim(el.cam, [{ transform: 'none' }, { transform: `rotateY(${side * (big ? 9 : 5)}deg) rotateX(${big ? 4 : 2}deg) translateZ(${big ? -70 : -35}px)`, offset: .18 }, { transform: 'none' }], { duration: big ? 900 : 650, easing: 'cubic-bezier(.2,.7,.3,1)' });
        }
        function foeHurt(big) {
            if (S.vidOn) anim(el.vid, [{ filter: 'contrast(1.06) saturate(.85) brightness(.92)' }, { filter: 'contrast(1.15) saturate(1.1) brightness(1.3)', offset: .2 }, { filter: 'contrast(1.06) saturate(.85) brightness(.92)' }], { duration: big ? 380 : 240 });
            anim(el.img, [{ filter: 'contrast(1.08) saturate(.82) brightness(.9)', transform: 'scale(1)' }, { filter: 'contrast(1.15) saturate(1.1) brightness(1.3)', transform: `scale(${big ? 1.03 : 1.015}) translate(${R(-4, 4)}px,${R(-3, 3)}px)`, offset: .2 }, { filter: 'contrast(1.08) saturate(.82) brightness(.9)', transform: 'scale(1)' }],
                { duration: big ? 380 : 240, easing: 'ease-out' });
        }
        function muzzle(x, y, scale) {
            const w = 130 * (scale || 1);
            if (!img('muzzle', x, y, w, [{ opacity: 1, transform: 'translate(-50%,-50%) scale(.55) rotate(0deg)' }, { opacity: 0, transform: `translate(-50%,-50%) scale(1.15) rotate(${R(-30, 30)}deg)` }], 240)) {
                const d = document.createElement('div'); d.className = 'bt-ring'; d.style.left = x + 'px'; d.style.top = y + 'px'; d.style.width = d.style.height = w * 0.5 + 'px';
                d.style.background = 'radial-gradient(circle,#fff8d0,#ffb040 45%,rgba(255,80,20,0) 70%)'; d.style.border = 'none'; el.fx.appendChild(d);
                anim(d, [{ opacity: 1, transform: 'translate(-50%,-50%) scale(.5)' }, { opacity: 0, transform: 'translate(-50%,-50%) scale(1.3)' }], { duration: 220, fill: 'forwards' }); setTimeout(() => d.remove(), 240);
            }
        }
        function sparks(x, y) {
            if (img('sparks', x, y, 150, [{ opacity: 1, transform: 'translate(-50%,-50%) scale(.6)' }, { opacity: 0, transform: 'translate(-50%,-50%) scale(1.2)' }], 380)) return;
            for (let i = 0; i < 9; i++) {
                const d = document.createElement('div'); d.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:4px;height:4px;border-radius:50%;background:#ffd27a;box-shadow:0 0 6px #ffb040`;
                el.fx.appendChild(d); const a = R(0, Math.PI * 2), r = R(40, 110);
                anim(d, [{ transform: 'translate(0,0)', opacity: 1 }, { transform: `translate(${Math.cos(a) * r}px,${Math.sin(a) * r}px)`, opacity: 0 }], { duration: R(260, 420), easing: 'ease-out', fill: 'forwards' }); setTimeout(() => d.remove(), 450);
            }
        }
        function ring(x, y, size, color) {
            if (img('impact', x, y, size * 1.6, [{ opacity: 1, transform: 'translate(-50%,-50%) scale(.5)' }, { opacity: 0, transform: 'translate(-50%,-50%) scale(1.2)' }], 360)) return;
            const d = document.createElement('div'); d.className = 'bt-ring'; d.style.left = x + 'px'; d.style.top = y + 'px'; d.style.width = d.style.height = size + 'px'; if (color) d.style.borderColor = color;
            el.fx.appendChild(d); anim(d, [{ opacity: 1, transform: 'translate(-50%,-50%) scale(.3)' }, { opacity: 0, transform: 'translate(-50%,-50%) scale(1.4)' }], { duration: 340, easing: 'ease-out', fill: 'forwards' }); setTimeout(() => d.remove(), 360);
        }
        function slash(x, y) {
            const ang = R(-35, -15);
            if (img('slash', x, y, 330, [{ opacity: 1, transform: `translate(-50%,-50%) rotate(${ang + 30}deg) scale(.7)` }, { opacity: 0, transform: `translate(-50%,-50%) rotate(${ang + 30}deg) scale(1.15)` }], 300)) return;
            const d = document.createElement('div'); d.className = 'bt-streak'; d.style.left = (x - 170) + 'px'; d.style.top = y + 'px'; d.style.width = '340px';
            el.fx.appendChild(d); anim(d, [{ opacity: 1, transform: `rotate(${ang}deg) scaleX(.2)` }, { opacity: 1, transform: `rotate(${ang}deg) scaleX(1)`, offset: .4 }, { opacity: 0, transform: `rotate(${ang}deg) scaleX(1.1)` }], { duration: 300, easing: 'ease-out', fill: 'forwards' });
            setTimeout(() => d.remove(), 320);
        }
        function claw(bite) {
            const r = stageRect(), x = r.width / 2, y = r.height * 0.45;
            const name = bite && fxImg.bite ? 'bite' : 'claw';
            if (img(name, x, y, Math.min(300, r.width * 0.72), [{ opacity: 1, transform: 'translate(-58%,-58%) scale(.9)' }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1)', offset: .35 }, { opacity: 0, transform: 'translate(-48%,-48%) scale(1.02)' }], 420)) return;
            for (let i = 0; i < 3; i++) {
                const d = document.createElement('div'); d.className = 'bt-scratch'; d.style.left = (x - 60 + i * 48) + 'px'; d.style.top = (y - 120) + 'px';
                el.fx.appendChild(d); anim(d, [{ opacity: 0, transform: 'rotate(32deg) scaleY(.2)' }, { opacity: 1, transform: 'rotate(32deg) scaleY(1)', offset: .3 }, { opacity: 0, transform: 'rotate(32deg) scaleY(1)' }], { duration: 380, delay: i * 30, fill: 'forwards' });
                setTimeout(() => d.remove(), 450);
            }
        }
        function blood() {
            if (!fxImg.blood) return;
            const r = stageRect();
            const d = document.createElement('img'); d.src = '/images/fx/blood.webp'; d.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none;z-index:21';
            el.in.appendChild(d); anim(d, [{ opacity: 0 }, { opacity: .7, offset: .1 }, { opacity: 0 }], { duration: 1100, easing: 'ease-out', fill: 'forwards' }); setTimeout(() => d.remove(), 920);
            void r;
        }
        function setBurning(on) {
            S.burning = on; root.classList.toggle('burning', !!on); let f = el.fx.parentNode.querySelector('.bt-flame');
            if (on && !f) {
                f = document.createElement('div'); f.className = 'bt-flame'; // v0.1.138: lángkép helyett meleg, vibráló fény + parázs
                f.style.zIndex = 3; el.stage.insertBefore(f, el.fx);
            }
            if (!on && f) f.remove();
        }
        function smoke(on) {
            let d = el.stage.querySelector('.bt-smoke');
            if (on && !d) { d = fxImg.smoke ? Object.assign(document.createElement('img'), { src: '/images/fx/smoke.webp' }) : document.createElement('div'); d.className = 'bt-smoke'; if (fxImg.smoke) d.style.cssText = 'width:120%;height:120%;object-fit:cover;background:none'; d.style.zIndex = 6; el.stage.appendChild(d); void d.offsetWidth; d.style.opacity = 1; }
            if (!on && d) d.remove();
        }
        function banner(text, sub, cls) {
            el.ban.className = 'bt-ban ' + (cls || ''); el.ban.querySelector('b').textContent = text;
            const sm = el.ban.querySelector('small'); sm.textContent = sub || ''; sm.style.display = sub ? '' : 'none';
            void el.ban.offsetWidth; el.ban.classList.add('on');
        }
        function bannerOff() { el.ban.classList.remove('on'); }
        function press(wc) { if (!wc) return; root.querySelectorAll('.bt-wc.press').forEach(x => x.classList.remove('press')); wc.classList.add('press'); setTimeout(() => wc.classList.remove('press'), 380); }

        // ---------- a lépések ----------
        function myAttack(ev) {
            const c = ev.noAmmo ? 'blunt' : weaponCat(ev.w);
            const p = hitXY(), x = p.x, y = p.y;
            const crit = ev.k === 'crit', miss = ev.k === 'miss';
            let hitAt = 70;
            if (ev.noAmmo) sfx('gun_empty');
            if (crit) { hitAt += 380; anim(el.cam, [{ transform: 'none' }, { transform: 'translateZ(90px) rotateX(-2deg)' }], { duration: 380, easing: 'ease-in', fill: 'forwards' }); sfx('crit'); }
            const go = () => {
                if (c === 'rifle') { [0, 90, 180].forEach(d => setTimeout(() => { muzzle(x + R(-20, 20), y + R(-20, 20), 0.85); if (!miss) sparks(x + R(-30, 30), y + R(-25, 25)); }, d)); sfx('gun_rifle'); }
                else if (c === 'pistol') { muzzle(x, y, 0.8); if (!miss) sparks(x, y); sfx('gun_pistol'); }
                else if (c === 'shotgun') { muzzle(x, y, 1.35); if (!miss) { sparks(x - 40, y + 10); sparks(x + 40, y - 10); } sfx('gun_shotgun'); }
                else if (c === 'sniper') { muzzle(x, y, 1.1); if (!miss) sparks(x, y); sfx('gun_sniper'); }
                else if (c === 'blade') { sfx('melee_swing'); if (!miss) { slash(x, y); sfx('blade_hit', 80); } }
                else if (c === 'fist') { sfx(miss ? 'melee_swing' : 'punch'); if (!miss) ring(x, y, 120); }
                else { sfx('melee_swing'); if (!miss) { ring(x, y, 170); sfx('blunt_hit', 70); } }
                if (miss) { anim(el.img, [{ transform: 'translateX(0)' }, { transform: 'translateX(-18px)' }, { transform: 'translateX(0)' }], { duration: 380, easing: 'ease-out' }); num('MELLÉ', 'info', crossXY().x, crossXY().y - 70); return; }
                const gunish = ['rifle', 'pistol', 'shotgun', 'sniper'].includes(c);
                if (crit) flashW(0.6, 360);
                void gunish;
                foeHurt(crit || c === 'shotgun' || c === 'sniper' || c === 'blunt'); tilt(x, crit || c === 'shotgun' || c === 'sniper' || c === 'blunt');
                shake(crit ? 8 : c === 'blunt' || c === 'shotgun' ? 5 : 2.5, crit ? 380 : 220);
                num(`-${ev.n}`, crit ? 'crit' : '', x + (x < stageRect().width / 2 ? 70 : -70), y - 40);
                if (crit) { setTimeout(() => num('KRITIKUS', 'info', x + (x < stageRect().width / 2 ? 70 : -70), y - 92), 40); buzz(60); anim(el.cam, [{ transform: 'translateZ(90px) rotateX(-2deg)' }, { transform: `rotateY(${x < stageRect().width / 2 ? -10 : 10}deg) rotateX(5deg) translateZ(-60px)`, offset: .25 }, { transform: 'none' }], { duration: 900, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' }); }
                if (ev.hpFoe !== undefined) { S.hpFoe.hp = ev.hpFoe; drawFoe(); }
            };
            T(go, crit ? 380 : 0);
            return (c === 'rifle' ? 820 : 700) + (crit ? 300 : 0);
            void hitAt;
        }
        function foeAttack(ev) {
            const style = S.foe && S.foe.player ? 'gun' : foeStyle(S.foe);
            let swapped = false; T(() => { swapped = setFoeImage(true); }, 330);
            // felvezetés: az ellenfél lassan közelebb jön (380 ms), aztán lecsap
            const lean = R(-1, 1) < 0 ? -1 : 1;
            anim(el.cam, [{ transform: 'none' }, { transform: `rotateX(3deg) rotateY(${lean * 3}deg) translateZ(-25px)`, offset: .26 },
                { transform: `rotateX(-7deg) rotateY(${-lean * 4}deg) translateZ(130px) translateY(10px)`, offset: .4 },
                { transform: `rotateX(-3deg) translateZ(70px)`, offset: .75 }, { transform: 'none' }], { duration: 1250, easing: 'ease-out' });
            const dodge = ev.k === 'dodge', miss = ev.k === 'miss';
            T(() => {
                if (style === 'gun') { const c = S.foe && S.foe.player ? weaponCat(ev.w) : 'rifle'; const p = crossXY(); muzzle(p.x + R(-60, 60), p.y + R(-30, 30), 0.9); sfx(c === 'pistol' ? 'gun_pistol' : c === 'shotgun' ? 'gun_shotgun' : c === 'sniper' ? 'gun_sniper' : ['blade', 'blunt', 'fist'].includes(c) ? 'melee_swing' : 'gun_rifle'); }
                else if (style === 'bite') sfx('bite'); else if (style === 'blunt') sfx('blunt_hit'); else sfx('claw_hit');
            }, 420);
            T(() => {
                if (dodge || miss) { sfx('dodge'); const m = meXY(); num(dodge ? 'KITÉRTÉL' : 'MELLÉ', 'info', m.x - 40, m.y - 10); anim(el.me, [{ transform: 'translateX(0)' }, { transform: 'translateX(26px)' }, { transform: 'translateX(0)' }], { duration: 380, easing: 'ease-out' }); return; }
                if (style === 'claw' || style === 'bite') claw(style === 'bite');
                else { const p = crossXY(); ring(p.x, p.y + 60, 220, 'rgba(255,120,90,.9)'); }
                redV(0.55, 420); blood(); shake(6, 300); buzz(45); sfx('hurt', 90);
                const m = meXY(); num(`-${ev.n}`, 'bad', m.x, m.y);
                if (ev.hpMe !== undefined) { S.hpMe.hp = ev.hpMe; drawMe(); }
                anim(el.ava, [{ filter: 'none' }, { filter: 'brightness(1.5) sepia(1) hue-rotate(-30deg) saturate(4)' }, { filter: 'none' }], { duration: 380 });
                if (ev.laststand) T(() => banner('UTOLSÓ LEHELET!', '1 élettel túlélted a halálos ütést', 'bad'), 300), T(bannerOff, 1500);
            }, 480);
            T(() => setFoeImage(false), 1250);
            return 1500;
        }
        function step(ev) {
            const me = ev.who === 'me';
            switch (ev.k) {
                case 'hit': case 'crit': case 'miss': return me ? myAttack(ev) : foeAttack(ev);
                case 'dodge': return foeAttack(ev);
                case 'heal': {
                    sfx('heal');
                    if (me) { const m = meXY(); num(`+${ev.n}`, 'heal', m.x, m.y); anim(el.me, [{ filter: 'none' }, { filter: 'brightness(1.5) drop-shadow(0 0 12px #8f8)' }, { filter: 'none' }], { duration: 600 }); if (ev.hpMe !== undefined) { S.hpMe.hp = ev.hpMe; drawMe(); } }
                    else { const p = crossXY(); num(`+${ev.n}`, 'heal', p.x, p.y - 60); anim(el.img, [{ filter: 'none' }, { filter: 'brightness(1.4) hue-rotate(60deg)' }, { filter: 'none' }], { duration: 600 }); if (ev.hpFoe !== undefined) { S.hpFoe.hp = ev.hpFoe; drawFoe(); } }
                    return 650;
                }
                case 'throw': {
                    const p = crossXY(), it = String(ev.item || '').toLowerCase();
                    const fire = ev.burn || /molotov|gyújtó/.test(it), flash = ev.stun || /vakító|flash/.test(it);
                    const tgtMe = !me;
                    sfx(fire ? 'glass_break' : flash ? 'flashbang' : 'gun_shotgun');
                    T(() => {
                        if (fire) { sfx('fire_whoosh'); if (!tgtMe) setBurning(true); }
                        if (flash) { flashW(1, 900); img('flash', p.x, p.y, Math.min(560, stageRect().width * 1.3), [{ opacity: 1, transform: 'translate(-50%,-50%) scale(.4)' }, { opacity: 0, transform: 'translate(-50%,-50%) scale(1.5)' }], 700); const f = document.createElement('div'); f.style.cssText = 'position:absolute;inset:0;background:#fff;z-index:25;pointer-events:none'; el.in.appendChild(f); anim(f, [{ opacity: 1 }, { opacity: 0 }], { duration: 1100, fill: 'forwards' }); setTimeout(() => f.remove(), 1150); }
                        if (!fire && !flash) { muzzle(p.x, p.y, 2.2); ring(p.x, p.y, 200); }
                        shake(6, 340);
                        if (tgtMe) { redV(0.55); const m = meXY(); if (ev.n) num(`-${ev.n}`, 'bad', m.x, m.y); if (ev.hpMe !== undefined) { S.hpMe.hp = ev.hpMe; drawMe(); } }
                        else { foeHurt(true); if (ev.n) num(`-${ev.n}`, '', p.x + 50, p.y - 90); if (ev.hpFoe !== undefined) { S.hpFoe.hp = ev.hpFoe; drawFoe(); } }
                    }, 260);
                    return 1000;
                }
                case 'burn': {
                    const onFoe = ev.who === 'me' || ev.on === 'foe';
                    sfx('fire_whoosh');
                    if (onFoe) { setBurning(true); const p = crossXY(); foeHurt(false); anim(el.wf, [{ opacity: 0, background: '#ff7a20' }, { opacity: .5, background: '#ff7a20', offset: .2 }, { opacity: 0, background: '#ff7a20' }], { duration: 600 }); for (let k = 0; k < 14; k++) { const e = ptNew(false); e.ember = true; e.x = R(0.25, 0.75); e.y = R(0.55, 0.8); e.vy = -R(0.2, 0.4); e.vx = R(-0.1, 0.1); e.z = R(0.6, 1.6); e.a = 1; P.list.push(e); } num(`-${ev.n}`, 'burn', p.x - 50, p.y - 40); if (ev.hpFoe !== undefined) { S.hpFoe.hp = ev.hpFoe; drawFoe(); } }
                    else { const m = meXY(); redV(0.5); num(`-${ev.n}`, 'burn', m.x, m.y); if (ev.hpMe !== undefined) { S.hpMe.hp = ev.hpMe; drawMe(); } }
                    return 620;
                }
                case 'stun': { sfx('stun'); const p = crossXY(); anim(el.img, [{ transform: 'rotate(0)' }, { transform: 'rotate(-2.5deg) translateX(-8px)' }, { transform: 'rotate(2.5deg) translateX(8px)' }, { transform: 'rotate(0)' }], { duration: 700 }); num(me ? 'ELVAKULT!' : 'ELVAKULTÁL!', 'info', p.x, p.y + 40); return 760; }
                case 'trap': { sfx('blunt_hit'); redV(0.8); shake(9); const m = meXY(); num(`-${ev.n}`, 'bad', m.x, m.y); num('MEDVECSAPDA!', 'info', m.x - 60, m.y - 50); if (ev.hpMe !== undefined) { S.hpMe.hp = ev.hpMe; drawMe(); } return 800; }
                case 'flee_fail': { sfx('dodge'); shake(5); const m = meXY(); num(me ? 'NEM SIKERÜLT!' : 'NEM JUTOTT EL!', 'info', m.x - 50, m.y - 20); return 700; }
                case 'flee': { sfx('dodge'); if (me) anim(el.stage, [{ transform: 'none', filter: 'none' }, { transform: 'translateX(-30%) scale(.92)', filter: 'blur(6px) brightness(.5)' }], { duration: 700, easing: 'ease-in', fill: 'forwards' }); else anim(el.img, [{ transform: 'none', opacity: 1 }, { transform: 'translateX(60%)', opacity: 0 }], { duration: 700, easing: 'ease-in', fill: 'forwards' }); return 750; }
                case 'smoke': { sfx('smoke_hiss'); smoke(true); return 1100; }
                default: return 0;
            }
        }

        // ---------- MÉLYSÉG: részecskék három mélységben + giroszkóp ----------
        const P = { list: [], raf: 0, gx: 0, gy: 0, tx: 0, ty: 0, last: 0, ember: 0 };
        function ptInit() {
            P.list = [];
            for (let i = 0; i < 46; i++) P.list.push(ptNew(true));
        }
        function ptNew(any) {
            const z = Math.random() < 0.18 ? R(1.3, 1.9) : R(0.25, 1.1); // néhány nagy, elmosódott „előtér” szem
            return { x: Math.random(), y: any ? Math.random() : 1.05, z, vx: R(-0.012, 0.012), vy: -R(0.006, 0.02) * (0.5 + z), a: R(0.15, 0.55), ember: false, life: 1 };
        }
        function ptFrame(ts) {
            P.raf = requestAnimationFrame(ptFrame);
            const cv = el.pt, w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
            const dpr = Math.min(2, window.devicePixelRatio || 1);
            if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
            const dt = Math.min(0.05, ((ts - (P.last || ts)) / 1000)); P.last = ts;
            // giroszkóp: lágyan követjük
            P.gx += (P.tx - P.gx) * 0.08; P.gy += (P.ty - P.gy) * 0.08;
            el.gyro.style.transform = `rotateY(${P.gx * 4}deg) rotateX(${-P.gy * 3}deg) translate(${-P.gx * 6}px,${-P.gy * 5}px)`;
            const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
            if (S.burning && Math.random() < 0.8) { const e = ptNew(false); e.ember = true; e.x = R(0.1, 0.9); e.z = R(0.4, 1.5); e.y = R(0.75, 1.0); e.vx = R(-0.04, 0.04); e.vy = -R(0.1, 0.22); e.a = R(0.6, 1); P.list.push(e); }
            P.list.forEach(p => {
                p.x += p.vx * dt * (p.ember ? 3 : 1); p.y += p.vy * dt * (p.ember ? 1 : 0.6);
                if (p.ember) p.life -= dt * 0.9;
                const px = (p.x + P.gx * 0.04 * p.z) * w, py = (p.y + P.gy * 0.03 * p.z) * h;
                const r = (p.ember ? 1.7 : 1.5) * p.z * (p.z > 1.25 ? 3.6 : 1);
                const al = p.a * (p.ember ? Math.max(0, p.life) : 1.25) * (p.z > 1.25 ? 0.4 : 1);
                const g = c.createRadialGradient(px, py, 0, px, py, r * 2.2);
                const col = p.ember ? '255,150,60' : '225,215,190';
                g.addColorStop(0, `rgba(${col},${al})`); g.addColorStop(1, `rgba(${col},0)`);
                c.fillStyle = g; c.beginPath(); c.arc(px, py, r * 2.2, 0, Math.PI * 2); c.fill();
            });
            P.list = P.list.filter(p => (p.ember ? p.life > 0 && p.y > -0.05 : true));
            P.list.forEach((p, i) => { if (!p.ember && (p.y < -0.05 || p.x < -0.05 || p.x > 1.05)) P.list[i] = ptNew(false); });
        }
        function ptStart() { if (!P.raf) { P.last = 0; P.raf = requestAnimationFrame(ptFrame); } }
        function ptStop() { if (P.raf) cancelAnimationFrame(P.raf); P.raf = 0; }
        function onTilt(e) {
            if (e.gamma == null) return;
            if (P.b0 == null) P.b0 = e.beta || 0;
            P.tx = clamp((e.gamma || 0) / 25, -1, 1); P.ty = clamp(((e.beta || 0) - P.b0) / 25, -1, 1);
        }
        let tiltOn = false;
        function tiltStart() {
            if (tiltOn || !window.DeviceOrientationEvent) return;
            const go = () => { window.addEventListener('deviceorientation', onTilt); tiltOn = true; };
            // iPhone: engedélyt kér (csak koppintásra lehet) – az első koppintásnál a harcban
            if (typeof DeviceOrientationEvent.requestPermission === 'function') {
                const ask = () => { root.removeEventListener('click', ask, true); DeviceOrientationEvent.requestPermission().then(r => { if (r === 'granted') go(); }).catch(() => { }); };
                root.addEventListener('click', ask, true);
            } else go();
        }
        // egér az asztali gépen: ugyanaz a hatás
        root.addEventListener('mousemove', (e) => { if (tiltOn) return; const r = root.getBoundingClientRect(); P.tx = clamp((e.clientX - r.left) / r.width * 2 - 1, -1, 1) * 0.6; P.ty = clamp((e.clientY - r.top) / r.height * 2 - 1, -1, 1) * 0.4; });

        const api = {
            root, el,
            open(o) {
                S.timers.forEach(clearTimeout); S.timers = []; S.busyUntil = 0; S.awaiting = false; S.target = null; S.feedL = [];
                S.foe = o.foe || {}; S.me = o.me || {}; S.mode = o.mode || 'pve'; S.open = true; S.ended = false;
                root.classList.remove('hidden', 'busy', 'lowhp'); root.classList.toggle('hunt', S.mode === 'hunt');
                el.kick.textContent = o.kicker || '';
                el.name.innerHTML = `${E(S.foe.name || 'Ellenfél')}${S.foe.lvl ? `<i>${E(S.foe.lvl)}. szint</i>` : ''}${S.foe.bandit ? '<i class="band">BANDITA</i>' : ''}`;
                el.mename.textContent = S.me.name || 'Te'; el.mbar.querySelector('b').dataset.n = (S.me.name || 'TE').toUpperCase();
                el.ava.src = S.me.avatar ? `/images/avatars/${S.me.avatar}` : '/images/avatars/avatar1.png';
                el.ava.onerror = () => { el.ava.onerror = null; el.ava.src = '/images/avatars/avatar1.png'; };
                el.feed.innerHTML = ''; el.logd.innerHTML = ''; el.logd.classList.remove('on'); bannerOff(); setBurning(false); smoke(false);
                [el.stage, el.ctrl.parentNode, el.in, el.cam].forEach(n => { try { n.getAnimations().forEach(a => a.cancel()); } catch (e) { /* */ } }); el.img.getAnimations && el.img.getAnimations().forEach(a => a.cancel());
                el.img.style.filter = ''; el.img.style.transform = ''; el.img.style.opacity = '';
                el.cross.style.opacity = '';
                // mozgó klip (ha van)
                S.vidOn = false; el.vid.style.opacity = 0; try { el.vid.pause(); } catch (e) { /* */ }
                const an = S.foe.key && ANIM[S.foe.key];
                if (an && an.includes('idle')) {
                    el.vid.oncanplay = () => { if (!S.open) return; S.vidOn = true; el.vid.style.opacity = 1; const pr = el.vid.play(); if (pr && pr.catch) pr.catch(() => { }); };
                    el.vid.src = `/images/enemies/anim/${S.foe.key}_idle.mp4`; el.vid.load();
                } else { el.vid.oncanplay = null; el.vid.removeAttribute('src'); try { el.vid.load(); } catch (e) { /* */ } }
                if (window.sgAmbDuck) window.sgAmbDuck(true); // v0.1.141: harc közben az állatok, utca hangjai elhallgatnak
                preloadAtk(S.foe.key); ptInit(); ptStart(); tiltStart(); P.b0 = null;
                if (window.sgPrefetch) window.sgPrefetch(Object.keys(SYNTH)); // a hangfájlok előre
                setFoeImage(false);
                if (o.hpMe) S.hpMe = Object.assign({}, o.hpMe); if (o.hpFoe) S.hpFoe = Object.assign({}, o.hpFoe);
                el.mbar.querySelector('u').style.width = el.mbar.querySelector('s').style.width = '0%';
                drawMe(); drawFoe();
                // belépő: sötétből, kicsit ráközelítve
                anim(el.in, [{ opacity: 0 }, { opacity: 1 }], { duration: 380 });
                anim(el.img, [{ transform: 'scale(1.18)' }, { transform: 'scale(1)' }], { duration: 900, easing: 'cubic-bezier(.2,.8,.2,1)' });
                if (o.intro) { T(() => banner(o.intro, '', o.introCls || 'bad'), 180); T(bannerOff, 1300); sfx(o.introSfx || 'crit', 100); buzz([80, 60, 80]); }
            },
            isOpen() { return S.open && !root.classList.contains('hidden'); },
            ended() { return !!S.ended; }, // v0.1.236
            foeKey() { return S.foe && S.foe.key; },
            setHp(me, foe) {
                if (S.awaiting || Date.now() < S.busyUntil) { S.target = { me: me || (S.target && S.target.me), foe: foe || (S.target && S.target.foe) }; return; }
                if (me) { S.hpMe = Object.assign({}, me); drawMe(); }
                if (foe) { S.hpFoe = Object.assign({}, foe); drawFoe(); }
            },
            expect() { S.awaiting = true; setTimeout(() => { if (S.awaiting && Date.now() >= S.busyUntil) { S.awaiting = false; api.flush(); } }, 6000); },
            flush() { if (S.target) { const t = S.target; S.target = null; api.setHp(t.me, t.foe); } },
            busyMs() { return Math.max(0, S.busyUntil - Date.now()); },
            setBusy(on) { root.classList.toggle('busy', !!on); },
            press(slotSel) { press(root.querySelector(slotSel)); },
            setControls(html) { el.ctrl.innerHTML = html; healScene(); },
            setTurn(state, text, clock) { el.turn.className = 'bt-turn' + (state === 'foe' ? ' foe' : ''); el.turn.innerHTML = `${E(text || '')}${clock ? '<span class="clk"><i></i></span>' : ''}`; },
            clockEl() { return el.turn.querySelector('.clk i'); },
            feed(text, cls) {
                if (!text) return;
                S.feedL.push([text, cls || '']); if (S.feedL.length > 2) S.feedL = S.feedL.slice(-2);
                el.feed.innerHTML = S.feedL.slice().reverse().map(([t, c]) => `<div class="${c}">${E(t)}</div>`).join('');
                const d = document.createElement('div'); d.className = cls || ''; d.textContent = text; el.logd.appendChild(d); if (el.logd.children.length > 80) el.logd.firstChild.remove();
            },
            log(text, cls) { const d = document.createElement('div'); d.className = cls || ''; d.textContent = text; el.logd.appendChild(d); },
            setBurning,
            // események lejátszása; outcome: 'won'|'lost'|'fled'|null; opts: { winTitle, winSub, loseTitle, loseSub, fledTitle }
            play(events, outcome, opts) {
                opts = opts || {}; S.awaiting = false; if (outcome) S.ended = true;
                let t = Math.max(0, S.busyUntil - Date.now()) + 60;
                // az égés addig látszik, amíg a körökben jön égési sebzés vagy új molotov
                if (S.burning && (events || []).length && !(events || []).some(e => e.k === 'burn' || (e.k === 'throw' && e.burn && e.who === 'me'))) T(() => setBurning(false), t);
                if (outcome) { T(() => { api.setTurn('me', ''); root.classList.add('busy'); }, t); }
                (events || []).forEach(ev => {
                    T(() => { const ms = step(ev); void ms; }, t);
                    t += stepLen(ev);
                });
                if (outcome === 'won') {
                    T(() => {
                        setBurning(false); el.cross.style.opacity = 0; el.vid.style.opacity = 0;
                        anim(el.img, [{ filter: 'none', transform: 'none', opacity: 1 }, { filter: 'grayscale(1) brightness(.4)', transform: 'translateY(40px) scale(.98)', opacity: .7 }], { duration: 1400, easing: 'ease-in', fill: 'forwards' });
                        sfx('victory', 350);
                    }, t);
                    T(() => banner(opts.winTitle || 'GYŐZELEM!', opts.winSub || '', ''), t + 1000);
                    t += 3400;
                } else if (outcome === 'lost') {
                    T(() => { redV(1, 1400); [el.stage, el.ctrl.parentNode].forEach(n => anim(n, [{ filter: 'none' }, { filter: 'grayscale(.8) brightness(.35)' }], { duration: 1200, fill: 'forwards' })); sfx('defeat', 200); buzz([120, 80, 200]); }, t);
                    T(() => banner(opts.loseTitle || 'ELESTÉL', opts.loseSub || '', 'bad'), t + 700);
                    t += 3000;
                } else if (outcome === 'fled') {
                    T(() => banner(opts.fledTitle || 'ELMENEKÜLTÉL', opts.fledSub || '', 'cool'), t + 100);
                    t += 1500;
                }
                S.busyUntil = Date.now() + t;
                T(() => { api.flush(); if (outcome && opts.keep) root.classList.remove('busy'); if (!outcome) setTimeout(healScene, 80); }, t); // a vége után a gombok (pl. ZSÁK MEGNYITÁSA) újra élnek
                return t;
            },
            showEnd(title, sub, cls) { banner(title, sub, cls); },
            close() {
                S.timers.forEach(clearTimeout); S.timers = []; S.open = false; S.busyUntil = 0;
                if (S.beat) { clearInterval(S.beat); S.beat = null; }
                ptStop(); try { el.vid.pause(); } catch (e) { /* */ }
                if (window.sgAmbDuck) window.sgAmbDuck(false);
                root.classList.add('hidden'); root.classList.remove('lowhp');
                try { el.in.getAnimations().forEach(a => a.cancel()); } catch (e) { /* */ }
            }
        };
        function stepLen(ev) {
            switch (ev.k) {
                case 'hit': case 'crit': case 'miss': return ev.who === 'me' ? 1250 + (ev.k === 'crit' ? 450 : 0) : 1750;
                case 'dodge': return 1750; case 'throw': return 1500; case 'heal': return 1100; case 'burn': return 1000; case 'stun': return 1100;
                case 'trap': return 1100; case 'flee_fail': return 1100; case 'flee': return 1000; case 'smoke': return 1400; default: return 0;
            }
        }
        root.classList.add('hidden');
        // v0.1.162: „vakharc” javítása – ha a játékot a háttérbe tették harc közben, visszatéréskor a mozgó klip (videó) gyakran fekete marad,
        // és a félbeszakadt effektek sötétre/elmosódottra hagyhatják a képet. Visszatéréskor helyreállítjuk a jelenetet.
        // v0.1.162: ha a harc folytatódik, de egy már lefutott, „rajta maradó” effekt (menekülés-elmosás, vereség-sötétítés, közelítés)
        // a jeleneten ragadt, azt levesszük – különben „vakharc” lesz: sötét, elmosott kép, működő gombok
        function healScene() {
            if (!S.open || S.ended || Date.now() < S.busyUntil) return;
            [el.stage, el.ctrl.parentNode, el.cam, el.img, el.in].forEach(n => { try { n.getAnimations().forEach(a => { if (a.playState === 'finished') a.cancel(); }); } catch (e) { /* */ } });
        }
        let hiddenAt = 0, recoverTimer = null;
        function recoverScene(force) {
            if (!S.open || root.classList.contains('hidden')) return;
            // v0.1.178: ha a háttérben járt le egy kör animációja (az időzítők ott állnak), visszatéréskor nem várunk rá:
            // azonnal a végállapotot mutatjuk; ha épp most fut egy kör, a végén újra rendet rakunk
            if (!force && !S.ended && Date.now() < S.busyUntil) { clearTimeout(recoverTimer); recoverTimer = setTimeout(() => recoverScene(false), S.busyUntil - Date.now() + 150); }
            if (force && !S.ended) { S.busyUntil = Date.now(); try { api.flush(); } catch (e) { /* */ } }
            if (S.vidOn) {
                try {
                    el.vid.style.opacity = 0; // amíg nem biztos, hogy megy, az állókép látszik
                    const pr = el.vid.play();
                    const ok = () => { if (S.open && S.vidOn && !el.vid.paused && el.vid.readyState >= 2) el.vid.style.opacity = 1; };
                    if (pr && pr.then) pr.then(() => setTimeout(ok, 120)).catch(() => { S.vidOn = false; }); else setTimeout(ok, 200);
                } catch (e) { S.vidOn = false; el.vid.style.opacity = 0; }
            }
            if (S.ended || Date.now() < S.busyUntil) return; // épp egy kör vagy a harc vége játszódik: azt nem bántjuk
            [el.stage, el.ctrl.parentNode, el.cam, el.img, el.in].forEach(n => { try { n.getAnimations({ subtree: true }).forEach(a => a.cancel()); } catch (e) { try { n.getAnimations().forEach(a => a.cancel()); } catch (e2) { /* */ } } });
            el.img.style.filter = ''; el.img.style.transform = ''; el.img.style.opacity = ''; el.cross.style.opacity = '';
            [el.stage, el.cam, el.in].forEach(n => { try { n.style.filter = ''; n.style.transform = ''; n.style.opacity = ''; } catch (e) { /* */ } });
            try { el.fx.innerHTML = ''; } catch (e) { /* */ }
            try { if (!S.ended) el.ban.classList.remove('on'); } catch (e) { /* */ }
        }
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) { hiddenAt = Date.now(); return; }
            const away = hiddenAt ? Date.now() - hiddenAt : 0; hiddenAt = 0;
            setTimeout(() => recoverScene(away > 1500), 250);
        });
        window.addEventListener('pageshow', () => setTimeout(() => recoverScene(true), 250));
        // őrszem: ha nyitva a harc, és nem fut kör, a beragadt (lefutott, de rajta maradt) effekteket rendszeresen levesszük
        setInterval(() => { if (S.open && !S.ended && !document.hidden && Date.now() > S.busyUntil + 800) healScene(); }, 2500);
        api.recover = () => recoverScene(true);
        return api;
    }

    window.SGBattle = { create, weaponCat, foeStyle, sfx };
})();
