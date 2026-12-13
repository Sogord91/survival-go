// sound.js – ZENE ÉS HANGOK (v0.1.104)
// Rétegesen épül fel, mintha tényleg az utcán sétálnál. A hangok IGAZI FELVÉTELEK a public/audio mappából
// (jogtiszta forrásból, pl. Pixabay). Amelyik hangnak még nincs fájlja, az egyszerűen hallgat.
// - ALAP: lágy alapdallam (music_calm / music_night fájl; ha nincs, egy halk, gépi alapdallam szól).
//   Mellette 20–40 másodpercenként egy, néha két utcai hang (varjú, távoli kutya, nyikorgás, széllökés…).
// - TÉRKÉP: ami a térképeden van (állat, kóborló), a saját hangján szólal meg időnként, amíg ott van.
//   Minél közelebb van, annál hangosabb, és abból az irányból szól.
// - LÉPTEK: séta közben (hóban ropog, esőben csobban, egyébként kavics). IDŐJÁRÁS: eső, vihar a valódi időjárás szerint.
// - HARC: music_combat fájl (ha nincs: lüktető gépi ritmus).
// A fájlok neve: <név>.mp3, változatok: <név>_2.mp3, <név>_3.mp3 … (ezek közül véletlenszerűen szól egy).
(function () {
    const KEY = 'sg_sound';
    const DEF = { music: 0.45, amb: 0.7, sfx: 0.8 };
    let ambDucked = false; // v0.1.141: harc közben a háttérhang némítva
    let cfg = Object.assign({}, DEF);
    try { Object.assign(cfg, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* */ }
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) { /* */ } };

    let ctx = null, master = null, bus = {}, verb = null, started = false, mode = 'calm', timer = null;
    let voiceGap = 0; // közös csend a hangok között (v0.1.117)
    let combatGain = null, ambLp = null, synthGain = null, nextBar = 0, barIdx = 0, evNext = 0, melDeg = 4;
    let weather = { rain: 0, snow: false, storm: false, wind: 10, snowDepth: 0, at: 0 };
    const R = (a, b) => a + Math.random() * (b - a);
    const pickW = (list) => { const tot = list.reduce((a, x) => a + x[1], 0); let r = Math.random() * tot; for (const [v, w] of list) { r -= w; if (r <= 0) return v; } return list[0][0]; };

    function getCtx() {
        if (typeof initAudio === 'function') initAudio();
        try { ctx = (typeof audioCtx !== 'undefined' && audioCtx) || ctx || new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ctx = null; }
        return ctx;
    }
    function impulse(sec, decay) {
        const len = Math.floor(ctx.sampleRate * sec), buf = ctx.createBuffer(2, len, ctx.sampleRate);
        for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay); }
        return buf;
    }
    function build() {
        if (master || !getCtx()) return !!master;
        const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 4; comp.connect(ctx.destination);
        master = ctx.createGain(); master.gain.value = 1.6; master.connect(comp);
        ['music', 'amb', 'sfx'].forEach(k => { bus[k] = ctx.createGain(); bus[k].gain.value = cfg[k]; bus[k].connect(master); });
        ambLp = ctx.createBiquadFilter(); ambLp.type = 'lowpass'; ambLp.frequency.value = 14000; ambLp.connect(bus.amb); // havazáskor tompább
        verb = ctx.createConvolver(); verb.buffer = impulse(2.8, 2.6);
        const vg = ctx.createGain(); vg.gain.value = 0.35; verb.connect(vg); vg.connect(master);
        combatGain = ctx.createGain(); combatGain.gain.value = 0; combatGain.connect(bus.music);
        synthGain = ctx.createGain(); synthGain.gain.value = 1; synthGain.connect(bus.music);
        return true;
    }
    window.sgSfxOut = function () { return build() ? bus.sfx : null; };

    // ---------- HANGFÁJLOK ----------
    let files = null; // a szerver listája: { név: [fájl, fájl_2, …] }
    const buffers = {}; // fájlnév -> AudioBuffer | null | Promise
    function loadList() {
        if (files) return;
        files = {};
        fetch('/api/audio').then(r => r.json()).then(list => { files = list || {}; prefetch(); }).catch(() => { files = {}; });
    }
    function load(file) {
        if (buffers[file] !== undefined) return buffers[file];
        buffers[file] = fetch('/audio/' + file).then(r => r.arrayBuffer()).then(ab => new Promise((res, rej) => { const pr = ctx.decodeAudioData(ab, res, rej); if (pr && pr.catch) pr.catch(rej); }))
            .then(b => { buffers[file] = b; return b; }).catch(() => { buffers[file] = null; return null; });
        return buffers[file];
    }
    function has(name) { return !!(files && files[name] && files[name].length); }
    function prefetch() { ['music_calm', 'music_night', 'music_combat', 'rain_loop', 'step_gravel', 'step_snow', 'step_wet'].forEach(n => { if (has(n)) files[n].forEach(load); }); }
    // kimenet: hangerő, irány (bal-jobb), távolság (tompítás), visszhang
    function out(vol, pan, far, wet, dest) {
        const g = ctx.createGain(); g.gain.value = vol;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 12000 * (1 - 0.85 * (far || 0)) + 400;
        g.connect(lp);
        let last = lp;
        if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan || 0)); lp.connect(p); last = p; }
        last.connect(dest || ambLp);
        if (wet) { const w = ctx.createGain(); w.gain.value = wet; last.connect(w); w.connect(verb); }
        return g;
    }
    // egy hang lejátszása a változatai közül; ha nincs fájlja, csend
    function play(name, t, vol, pan, far, opts) {
        if (!has(name)) return false;
        const list = files[name], file = list[Math.floor(Math.random() * list.length)];
        const go = (buf) => {
            if (!buf) return;
            const s = ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = (opts && opts.rate) || R(0.96, 1.04);
            s.connect(out(vol, pan, far, (opts && opts.wet) !== undefined ? opts.wet : 0.12 + 0.25 * (far || 0), opts && opts.dest));
            s.start(Math.max(t, ctx.currentTime + 0.01));
        };
        const b = load(file);
        if (b && typeof b.then === 'function') b.then(go); else go(b);
        return true;
    }
    // folyamatos (ismétlődő) hang: zene, eső
    const loops = {};
    function loop(name, gainTarget, dest, fade) {
        const cur = loops[name];
        if (cur) { cur.g.gain.setTargetAtTime(gainTarget, ctx.currentTime, fade || 2); return true; }
        if (!has(name) || gainTarget <= 0) return false;
        const g = ctx.createGain(); g.gain.value = 0; g.connect(dest);
        loops[name] = { g };
        const b = load(files[name][0]);
        const go = (buf) => { if (!buf) return; const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; if (buf.duration > 1) { s.loopStart = 0.06; s.loopEnd = buf.duration - 0.06; } s.connect(g); s.start(0, 0.06); loops[name].src = s; /* az mp3 eleji-végi csendjét átugorja, így nincs kattanás */ g.gain.setTargetAtTime(gainTarget, ctx.currentTime, fade || 2); };
        if (b && typeof b.then === 'function') b.then(go); else go(b);
        return true;
    }

    // ---------- ZENE ----------
    // Ha van music_calm fájl, az szól (éjjel a music_night, ha van), harcban a music_combat. Ha nincs, egy halk gépi alapdallam.
    const NOTE = (m) => 440 * Math.pow(2, (m - 69) / 12);
    const CHORDS = [[45, 52, 57, 60], [41, 48, 53, 57], [43, 50, 55, 59], [40, 47, 52, 55]];
    const SCALE = [57, 59, 60, 62, 64, 65, 67, 69, 71, 72];
    function osc(type, f, t, dur, dest) { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.connect(dest); o.start(t); o.stop(t + dur + 0.05); return o; }
    function pad(chord, t, dur) {
        const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.035, t + dur * 0.4); g.gain.linearRampToValueAtTime(0, t + dur);
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; g.connect(lp); lp.connect(synthGain); lp.connect(verb);
        chord.forEach(m => { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = NOTE(m); o.detune.value = R(-5, 5); o.connect(g); o.start(t); o.stop(t + dur + 0.1); });
    }
    function voice(m, t, dur, vol) {
        const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.7, dur * 0.4)); g.gain.setValueAtTime(vol, t + dur * 0.7); g.gain.linearRampToValueAtTime(0.0001, t + dur + 1.2);
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1300;
        const vib = ctx.createOscillator(), vg = ctx.createGain(); vib.frequency.value = 4.6; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(3, t + 0.8); vib.connect(vg);
        [['sine', 0, 1], ['triangle', -9, 0.35]].forEach(([ty, det, a]) => { const o = ctx.createOscillator(), og = ctx.createGain(); o.type = ty; o.frequency.value = NOTE(m); o.detune.value = det; vg.connect(o.detune); og.gain.value = a; o.connect(og); og.connect(lp); o.start(t); o.stop(t + dur + 1.3); });
        vib.start(t); vib.stop(t + dur + 1.3);
        lp.connect(g); g.connect(synthGain); g.connect(verb);
    }
    function melody(chord, t0, bar) {
        let t = t0 + R(0, 0.6);
        const end = t0 + bar - 0.3, pcs = chord.map(m => m % 12);
        const near = SCALE.map((m, i) => [i, pcs.includes(m % 12)]).filter(x => x[1]).map(x => x[0]);
        melDeg = near.reduce((b, i) => Math.abs(i - melDeg) < Math.abs(b - melDeg) ? i : b, near[0]);
        const low = mode === 'night' ? -12 : 0;
        while (t < end) {
            const dur = pickW([[1, 2], [1.5, 3], [2, 3], [3, 2]]);
            if (Math.random() < (mode === 'night' ? 0.4 : 0.22)) { t += dur; continue; }
            voice(SCALE[melDeg] + low, t, Math.min(dur, end - t + 0.5), mode === 'night' ? 0.03 : 0.04);
            t += dur;
            melDeg = Math.max(0, Math.min(SCALE.length - 1, melDeg + pickW([[-2, 1], [-1, 3], [0, 1], [1, 3], [2, 1]])));
        }
    }
    function kick(t, vol) { const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3); g.connect(combatGain); const o = osc('sine', 110, t, 0.32, g); o.frequency.exponentialRampToValueAtTime(38, t + 0.18); }
    const BAR = 8;
    function music(now) {
        const fileCalm = has('music_calm'), fileNight = has('music_night'), fileCombat = has('music_combat');
        const m = cfg.music > 0;
        // hangfájlos zene: a megfelelő szól, a többi elhalkul
        if (fileCalm) {
            loop('music_calm', m && (mode === 'calm' || (mode === 'night' && !fileNight)) ? 0.8 : 0, bus.music, 3);
            if (fileNight) loop('music_night', m && mode === 'night' ? 0.6 : 0, bus.music, 3);
        }
        if (fileCombat) loop('music_combat', m && mode === 'combat' ? 0.7 : 0, bus.music, 1);
        synthGain.gain.setTargetAtTime(fileCalm ? 0 : 1, ctx.currentTime, 1);
        // gépi alapdallam (csak ha nincs zenefájl)
        while (nextBar < now + 1.5) {
            const t = Math.max(nextBar, now + 0.05), chord = CHORDS[barIdx % CHORDS.length];
            if (m && !fileCalm) { pad(chord, t, BAR + 1.5); if (mode !== 'combat') melody(chord, t, BAR); }
            if (m && !fileCombat && mode === 'combat') for (let b = 0; b < BAR * 2; b++) kick(t + b * 0.5, b % 4 === 0 ? 0.5 : 0.28);
            nextBar = t + BAR; barIdx++;
        }
    }

    // ---------- UTCAI HANGOK: ritkán, 1, néha 2 egyszerre ----------
    function streetEvent(now) {
        if (cfg.amb <= 0 || now < evNext || now < voiceGap || window.__sgNoStreet) return; // ne szóljon rá egy állathangra
        const night = mode === 'night', w = weather.wind || 0;
        const pool = (night
            ? [['wind_gust', 1 + w / 15], ['creak', 1.5], ['shutter_bang', 0.5 + w / 30], ['dog_distant', 1.2], ['owl', 1.5], ['wolf_howl', 0.8], ['metal_clank', 0.6]]
            : [['wind_gust', 1 + w / 15], ['creak', 1.5], ['shutter_bang', 0.6 + w / 30], ['tarp_flap', 0.6 + w / 25], ['dog_distant', 1.5], ['crow', 1.8], ['metal_clank', 0.8]])
            .concat(weather.storm ? [['thunder', 2]] : []).filter(([n]) => has(n));
        evNext = now + R(night ? 50 : 45, night ? 120 : 110); // v0.1.117: ritkábban (túl sűrű volt)
        if (!pool.length) return;
        const n = Math.random() < 0.1 ? 2 : 1;
        for (let i = 0; i < n; i++) play(pickW(pool), now + 0.2 + i * R(0.8, 3), R(0.35, 0.6), R(-0.9, 0.9), R(0.3, 0.7));
        voiceGap = Math.max(voiceGap, now + R(10, 20)); // utána egy darabig az állatok is csendben
    }

    // ---------- A TÉRKÉPEN LÉVŐ ÁLLATOK ÉS KÓBORLÓK: mindegyik a saját hangján (fájlnév = a kulcsa, pl. pig.mp3, mutant.mp3) ----------
    const MAX_D = 500, voiceNext = new Map();
    function entities(now) {
        if (cfg.amb <= 0) return;
        const pm = typeof playerMarker !== 'undefined' && playerMarker ? playerMarker.getLatLng() : null;
        if (!pm || !window.SurvivalBuildings) return;
        const list = [];
        (typeof huntAnimals !== 'undefined' ? huntAnimals : []).forEach(a => list.push({ id: a.id, k: a.kind, lat: a.lat, lng: a.lng }));
        (typeof roamList !== 'undefined' ? roamList : []).forEach(r => list.push({ id: r.id, k: r.key, lat: r.lat, lng: r.lng }));
        const seen = new Set();
        list.forEach(e => {
            seen.add(e.id);
            if (!has(e.k)) return;
            const d = SurvivalBuildings.haversine(pm.lat, pm.lng, e.lat, e.lng);
            if (d > MAX_D) return;
            const far = d / MAX_D;
            if (!voiceNext.has(e.id)) { voiceNext.set(e.id, now + R(5, 20)); return; } // most került a térképre: hamarosan megszólal
            if (now < voiceNext.get(e.id) || now < voiceGap) return;
            const pan = Math.max(-1, Math.min(1, ((e.lng - pm.lng) * 111320 * Math.cos(pm.lat * Math.PI / 180)) / 120));
            play(e.k, now + 0.1, 0.8 * (1 - 0.85 * far), pan, far);
            voiceNext.set(e.id, now + R(40, 90) * (1 + far)); // v0.1.117: ritkábban szólnak
            voiceGap = now + R(12, 25);                      // két állathang között legalább ennyi csend
        });
        voiceNext.forEach((_, id) => { if (!seen.has(id)) voiceNext.delete(id); });
    }

    // ---------- LÉPTEK ----------
    let stepTrack = [], stepUntil = 0, stepNext = 0, stepSide = 1;
    function steps(now) {
        if (cfg.amb <= 0) return;
        const pm = typeof playerMarker !== 'undefined' && playerMarker ? playerMarker.getLatLng() : null;
        if (!pm || !window.SurvivalBuildings) return;
        const ms = Date.now(), last = stepTrack[stepTrack.length - 1];
        if (!last || last.lat !== pm.lat || last.lng !== pm.lng) {
            if (last) {
                const d = SurvivalBuildings.haversine(last.lat, last.lng, pm.lat, pm.lng), sp = d / Math.max(0.5, (ms - last.ms) / 1000);
                if (d > 1.5 && sp > 0.4 && sp < 3.5) stepUntil = ms + Math.min(8000, (ms - last.ms) + 2000); // gyalogos tempó
            }
            stepTrack.push({ lat: pm.lat, lng: pm.lng, ms }); if (stepTrack.length > 5) stepTrack.shift();
        }
        if (ms < stepUntil && now >= stepNext) {
            const surf = (weather.snow || weather.snowDepth > 0.01) ? 'step_snow' : weather.rain > 0 ? 'step_wet' : 'step_gravel';
            play(has(surf) ? surf : 'step_gravel', now + 0.02, 0.35, 0.12 * (stepSide = -stepSide), 0, { wet: 0.02, rate: R(0.94, 1.06) });
            stepNext = now + R(0.5, 0.6);
        }
    }

    // ---------- IDŐJÁRÁS ----------
    function applyWeather() {
        if (!ctx || !ambLp) return;
        const r = weather.rain || 0;
        loop('rain_loop', cfg.amb > 0 && r > 0 ? Math.min(0.7, 0.25 + r * 0.15) : 0, ambLp, 3);
        ambLp.frequency.setTargetAtTime(weather.snow ? 2500 : 14000, ctx.currentTime, 3);
    }
    function askWeather() {
        const pm = typeof playerMarker !== 'undefined' && playerMarker ? playerMarker.getLatLng() : null;
        if (!pm || typeof socket === 'undefined' || !socket) return;
        socket.emit('weather_now', { lat: pm.lat, lng: pm.lng });
    }
    if (typeof socket !== 'undefined' && socket) socket.on('weather_now', (w) => { if (w && !w.error) { Object.assign(weather, w, { at: Date.now() }); applyWeather(); } });

    // ---------- ÁLLAPOT ----------
    function watch() {
        const p = typeof player !== 'undefined' ? player : null;
        let m = 'calm';
        if (p && p.combat) m = 'combat';
        else { try { const pm = typeof playerMarker !== 'undefined' && playerMarker ? playerMarker.getLatLng() : null; if (pm && window.SurvivalSun && SurvivalSun.isNight(pm.lat, pm.lng, new Date())) m = 'night'; } catch (e) { /* */ } }
        if (m !== mode) { mode = m; if (combatGain) combatGain.gain.setTargetAtTime(m === 'combat' ? 1 : 0, ctx.currentTime, 0.8); }
    }
    function tick() {
        if (!ctx || ctx.state !== 'running' || !files) return;
        watch();
        const now = ctx.currentTime;
        music(now); streetEvent(now); entities(now); steps(now);
        if (Date.now() - weather.at > 15 * 60000 && Date.now() - (weather.askedAt || 0) > 60000) { weather.askedAt = Date.now(); askWeather(); }
    }
    function start() {
        if (!build()) return;
        if (ctx.state === 'suspended' && !quiet()) ctx.resume().catch(() => { });
        if (started) return;
        sleepIfQuiet(3000);
        started = true;
        loadList();
        nextBar = ctx.currentTime + 0.5; evNext = ctx.currentTime + R(10, 20);
        timer = setInterval(tick, 150);
    }
    ['pointerdown', 'touchstart', 'keydown'].forEach(ev => window.addEventListener(ev, () => start(), { passive: true }));
    document.addEventListener('visibilitychange', () => {
        if (!ctx) return;
        if (document.hidden) ctx.suspend().catch(() => { }); else if (started && !quiet()) ctx.resume().catch(() => { });
    });
    // v0.1.162: ha a zene és a háttérhang is ki van kapcsolva, a hangmotor alszik (akkukímélés); effektnél felébred pár másodpercre
    const quiet = () => cfg.music <= 0 && cfg.amb <= 0;
    let sleepT = null;
    function sleepIfQuiet(ms) { clearTimeout(sleepT); if (!ctx || !quiet()) return; sleepT = setTimeout(() => { if (ctx && quiet() && ctx.state === 'running') ctx.suspend().catch(() => { }); }, ms); }
    function apply() { if (!master) return; if (ctx) { if (quiet()) sleepIfQuiet(1500); else if (started && !document.hidden && ctx.state === 'suspended') ctx.resume().catch(() => { }); } ['music', 'amb', 'sfx'].forEach(k => bus[k].gain.setTargetAtTime(k === 'amb' && ambDucked ? 0 : cfg[k], ctx.currentTime, 0.1)); applyWeather(); }

    // ---------- BEÁLLÍTÁS ----------
    window.openSoundSettings = function () {
        let m = document.getElementById('snd-modal');
        if (!m) { m = document.createElement('div'); m.id = 'snd-modal'; m.className = 'fixed inset-0 modal flex items-center justify-center p-4 z-[3600]'; document.body.appendChild(m); }
        const row = (k, label, hint) => `<div class="snd-row"><div class="snd-l"><b>${label}</b><small>${hint}</small></div>
            <input type="range" min="0" max="100" step="5" value="${Math.round(cfg[k] * 100)}" oninput="sgSoundSet('${k}', this.value)"><span id="snd-v-${k}">${Math.round(cfg[k] * 100)}%</span></div>`;
        m.innerHTML = `<div class="hud-panel w-full max-w-sm rounded-2xl p-5 shadow-2xl clipped-panel">
            <div class="flex justify-between items-center mb-3 border-b border-emerald-500/30 pb-2"><h2 class="text-sm font-bold text-emerald-400 tracking-wider">HANGOK ÉS ZENE</h2>
            <button class="text-emerald-500 text-lg font-bold" onclick="document.getElementById('snd-modal').classList.add('hidden')">✕</button></div>
            ${row('music', 'Zene', 'Lágy alapdallam, harcban feszültebb')}
            ${row('amb', 'Utca, állatok, időjárás', 'A térképeden lévő állatok és kóborlók hangja, utcai zajok, léptek, eső')}
            ${row('sfx', 'Effektek', 'Ütés, győzelem, zsákmány, barkácsolás')}
            <p class="sg-tip text-[10px] text-emerald-300/70 mt-2">A hang a képernyő első érintésére indul. Ha a telefon néma módban van, nem hallatszik. Az eső és a hó a valódi időjárást követi.</p>
            <button class="w-full mt-3 bg-emerald-700 py-2.5 rounded-xl text-xs font-bold" onclick="sgSoundSet('music',0);sgSoundSet('amb',0);openSoundSettings()">Minden zene és háttérhang ki</button></div>`;
        m.classList.remove('hidden');
        start();
    };
    window.sgSoundSet = function (k, v) {
        cfg[k] = Math.max(0, Math.min(1, Number(v) / 100 || 0)); save(); apply();
        const el = document.getElementById('snd-v-' + k); if (el) el.textContent = Math.round(cfg[k] * 100) + '%';
    };
    // effektek (a main.js playSound mellé): ha van fájl (loot.mp3, craft.mp3), az szól
    window.sgSfx = function (type) {
        if (!build()) return false;
        if (cfg.sfx <= 0) return true;
        if (ctx.state === 'suspended' && !document.hidden) { ctx.resume().catch(() => { }); }
        sleepIfQuiet(4000);
        if (play(type, ctx.currentTime + 0.01, 0.7, 0, 0, { dest: bus.sfx, wet: 0, rate: 1 })) return true;
        const t = ctx.currentTime;
        if (type === 'loot') { [0, 0.07, 0.14].forEach((d, i) => { const g = ctx.createGain(); g.gain.setValueAtTime(0.12, t + d); g.gain.exponentialRampToValueAtTime(0.001, t + d + 0.18); g.connect(bus.sfx); osc('triangle', [660, 880, 1175][i], t + d, 0.2, g); }); return true; }
        return false;
    };
    // v0.1.141: harc közben a háttérhangok (állatok, utca, eső) elhallgatnak, utána visszajönnek
    window.sgAmbDuck = function (on) {
        ambDucked = !!on; window.__sgNoStreet = ambDucked;
        try { if (bus.amb && ctx) bus.amb.gain.setTargetAtTime(ambDucked ? 0 : cfg.amb, ctx.currentTime, 0.25); } catch (e) { /* */ }
    };
    // v0.1.137: a harc hangjait előre betöltjük, hogy az első lövés se késsen
    window.sgPrefetch = function (names) { try { if (!build()) return; (names || []).forEach(n => { if (has(n)) files[n].forEach(load); }); } catch (e) { /* */ } };
    window.__sgSound = { tap: () => master, ctx: () => ctx, files: () => files, play: (n) => play(n, ctx.currentTime + 0.05, 0.8, 0, 0), weather: (w) => { Object.assign(weather, w, { at: Date.now() }); applyWeather(); } }; // teszteléshez
})();
