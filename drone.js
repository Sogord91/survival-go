// drone.js
// v0.2: FELDERÍTŐ DRÓN
// – Joystickkal repül a játékos körül; az akkumulátor szabja meg a hatótávot (300 / 500 / 800 m) és az időt (5 / 8 / 12 perc).
//   Az akkumulátor töltése (slot.dur, másodpercben) a menedékben tölthető fel; minden töltés kicsit koptatja (slot.rep).
// – Egy épületre koppintva a szerver ELŐRE kisorsolja a tartalmát és elmenti (ROLL_MS ideig): ha a játékos odamegy és
//   átkutatja, pontosan azt kapja. Ha valaki megelőzi, az viszi el (az épület zárolása közös).
// – Alap kamera: csak a tárgyak fajtája; éles kamerával a pontos tárgyak. Éjjel éjjellátó nélkül túl sötét van.
// – Csendes rotor nélkül a vörös zónában a drónt lelőhetik (az akkumulátor lemerül, a repülés véget ér).
// – GPS-jelölő: a kliens a térképen jelöli az átvizsgált épületeket, amíg a tartalmuk érvényes.
'use strict';

const D = {
    ROLL_MS: 90 * 60000,       // ennyi ideig érvényes a drón látta tartalom
    SCAN_M: 45,                // ilyen közel kell lennie a drónnak az épülethez
    SPEED: 16,                 // m/s, a drón legnagyobb sebessége (a szerver ennél gyorsabb ugrást nem fogad el)
    MIN_CHARGE: 20,            // másodperc: ennél kevesebb töltéssel nem száll fel
    WEAR: 0.015, WEAR_MAX: 0.4, // töltésenkénti kopás (a kapacitásból), legfeljebb 40%
    RZ_SHOT: 0.3,              // a vörös zónában csendes rotor nélkül ekkora eséllyel lövik le egy felderítéskor
    CATS: { weapon: 'fegyver', ammo: 'lőszer', food: 'étel', drink: 'ital', medicine: 'gyógyszer', material: 'nyersanyag', tool: 'szerszám', valuable: 'értéktárgy', helmet: 'ruha', torso: 'ruha', legs: 'ruha', shoes: 'ruha', backpack: 'hátizsák', mod: 'fegyveralkatrész', artifact: 'különleges lelet' }
};

function setup(ctx) {
    const { withPlayer, getBuilding, currentLock, rollFor, activePlayers, itemDatabase, SurvivalSun, SurvivalBuildings, sendPlayerState, atOwnShelter, inRedZone, roamersNear, hasItem, distM, logEvent } = ctx;
    const rolls = new Map();     // buildingId -> { found, until, by }
    const flights = new Map();   // username -> { lat, lng, at, start, cap, m, slotKey, slotIdx, used }

    const batteryOf = (p, idx) => { const s = (p.inventory || [])[idx]; return s && itemDatabase[s.key] && itemDatabase[s.key].drone ? s : null; };
    const capOf = (s) => { const it = itemDatabase[s.key], max = Number(it.durability) || 300; return Math.round(max * (1 - Math.min(D.WEAR_MAX, (Number(s.rep) || 0) * D.WEAR))); };
    const left = (f, now) => Math.max(0, f.charge - (now - f.start) / 1000);

    function state(username, p) {
        const f = flights.get(username), now = Date.now();
        const bats = (p.inventory || []).map((s, i) => s && itemDatabase[s.key] && itemDatabase[s.key].drone ? { i, key: s.key, name: itemDatabase[s.key].name, dur: Math.floor(Number(s.dur) || 0), cap: capOf(s), m: itemDatabase[s.key].drone.m } : null).filter(Boolean);
        return { has: hasItem(p, 'drone'), bats, hd: hasItem(p, 'drone_cam_hd'), nv: hasItem(p, 'drone_nv'), quiet: hasItem(p, 'drone_rotor'), gps: hasItem(p, 'drone_gps'),
            flight: f ? { lat: f.lat, lng: f.lng, left: Math.round(left(f, now)), m: f.m, home: { lat: f.hlat, lng: f.hlng } } : null };
    }
    // a repülés vége: a felhasznált töltés lekerül az akkumulátorról
    async function land(username, why) {
        const f = flights.get(username); if (!f) return null;
        flights.delete(username);
        const used = Math.min(f.charge, (Date.now() - f.start) / 1000) + (f.extra || 0);
        const r = await withPlayer(username, (p) => {
            const s = (p.inventory || []).find((x, i) => x && x.key === f.slotKey && (i === f.slotIdx || x === p.inventory[f.slotIdx])) || (p.inventory || []).find(x => x && x.key === f.slotKey);
            if (s) s.dur = Math.max(0, Math.floor((Number(s.dur) || 0) - used));
            return { st: state(username, p), why };
        });
        return r;
    }

    function attach(socket, username, emit, extra) {
        const R = (d) => emit('drone_result', d);
        socket.on('drone_state', async () => { const r = await withPlayer(username, (p) => ({ save: false, st: state(username, p) })); if (r) emit('drone_state', r.result.st); });
        socket.on('drone_launch', async (d) => {
            const e = activePlayers[username];
            if (!e || e.lat == null) return R({ success: false, message: 'Várd meg a friss GPS-pozíciót!' });
            if (flights.has(username)) { const s = await withPlayer(username, (p) => ({ save: false, st: state(username, p) })); if (s) emit('drone_state', s.result.st); return; } // v0.2.1: ha már repül, a kliens folytatja a repülést
            const r = await withPlayer(username, (p) => {
                if (!hasItem(p, 'drone')) return { save: false, error: 'Nincs nálad drón.' };
                if (p.combat) return { save: false, error: 'Harc közben nem indíthatsz drónt.' };
                const s = batteryOf(p, Math.floor(Number(d && d.i)));
                if (!s) return { save: false, error: 'Válassz egy akkumulátort.' };
                const charge = Math.floor(Number(s.dur) || 0);
                if (charge < D.MIN_CHARGE) return { save: false, error: 'Ez az akkumulátor lemerült. A menedékben feltöltheted.' };
                const now = Date.now(), m = itemDatabase[s.key].drone.m;
                flights.set(username, { lat: e.lat, lng: e.lng, hlat: e.lat, hlng: e.lng, at: now, start: now, charge, m, slotKey: s.key, slotIdx: p.inventory.indexOf(s) });
                return { save: false, st: state(username, p) };
            });
            if (!r) return; if (r.result.error) return R({ success: false, message: r.result.error });
            emit('drone_state', r.result.st);
            logEvent && logEvent('drone_launch', username, {});
        });
        socket.on('drone_move', (d) => {
            const f = flights.get(username), e = activePlayers[username]; if (!f || !e) return;
            const lat = Number(d && d.lat), lng = Number(d && d.lng), now = Date.now();
            if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
            if (left(f, now) <= 0) return land(username, 'empty').then(r => r && emit('drone_landed', { why: 'empty', st: r.result.st }));
            const step = distM(f.lat, f.lng, lat, lng), dt = Math.max(0.2, (now - f.at) / 1000);
            if (step > D.SPEED * dt + 10) return emit('drone_pos', { lat: f.lat, lng: f.lng }); // túl gyors: visszahúzzuk
            // a hatótáv a játékos valódi helyétől számít (ha ő is mozog, a kör vele megy)
            const home = (e.lat != null) ? { lat: e.lat, lng: e.lng } : { lat: f.hlat, lng: f.hlng };
            if (distM(home.lat, home.lng, lat, lng) > f.m + 5) return emit('drone_pos', { lat: f.lat, lng: f.lng, edge: true });
            f.lat = lat; f.lng = lng; f.at = now; f.hlat = home.lat; f.hlng = home.lng;
        });
        // v0.2.1: a leszállás mindig választ kap; ha a szerveren már nincs repülés (pl. újraindulás után), a kliens akkor is leszáll
        socket.on('drone_land', async () => { const r = await land(username, 'land'); if (r) return emit('drone_landed', { why: 'land', st: r.result.st }); const s = await withPlayer(username, (p) => ({ save: false, st: state(username, p) })); emit('drone_landed', { why: 'land', st: s && s.result && s.result.st }); });
        socket.on('drone_scan', async (d) => {
            const f = flights.get(username); if (!f) return;
            const id = String((d && d.id) || '');
            let b; try { b = await getBuilding(id); } catch (e) { return R({ success: false, message: 'Ezt az épületet nem látja a drón.' }); }
            const dist = SurvivalBuildings.distanceToBuilding({ lat: f.lat, lng: f.lng }, b);
            if (dist > D.SCAN_M) return emit('drone_scan', { id, name: b.name, far: Math.round(dist) });
            const now = Date.now();
            const r = await withPlayer(username, async (p) => {
                const hd = hasItem(p, 'drone_cam_hd'), nv = hasItem(p, 'drone_nv'), quiet = hasItem(p, 'drone_rotor');
                if (SurvivalSun.isNight(b.lat, b.lng, new Date(now)) && !nv) return { save: false, out: { id, name: b.name, dark: true } };
                if (!quiet && inRedZone(b) && Math.random() < D.RZ_SHOT) return { save: false, shot: true };
                const until = await currentLock(id);
                if (until && until > now) return { save: false, out: { id, name: b.name, looted: true, mins: Math.ceil((until - now) / 60000) } };
                let ro = rolls.get(id);
                if (!ro || ro.until < now) { ro = { found: rollFor(p, b, extra), until: now + D.ROLL_MS, by: username }; rolls.set(id, ro); }
                const items = ro.found.map(x => {
                    const it = itemDatabase[x.key] || {};
                    return hd ? { key: x.key, name: it.name, count: x.count, img: it.img || null, icon: it.icon || '' } : { cat: D.CATS[it.type] || 'egyéb holmi' };
                });
                const cats = hd ? null : [...new Set(items.map(x => x.cat))];
                return { save: false, out: { id, name: b.name, type: b.type, lat: b.lat, lng: b.lng, hd, items: hd ? items : null, cats, empty: !ro.found.length, until: ro.until, gps: hasItem(p, 'drone_gps'),
                    roamers: nv && roamersNear ? roamersNear(username, f.lat, f.lng, 250) : undefined } };
            });
            if (!r) return;
            if (r.result.shot) { f.extra = f.charge; const l = await land(username, 'shot'); return emit('drone_landed', { why: 'shot', st: l && l.result.st }); }
            emit('drone_scan', r.result.out);
        });
        socket.on('drone_charge', async () => {
            if (flights.has(username)) return R({ success: false, message: 'Előbb hozd vissza a drónt.' });
            const r = await withPlayer(username, (p) => {
                if (!atOwnShelter(username, p)) return { save: false, error: 'Az akkumulátorokat a menedékedben töltheted fel.' };
                const bats = (p.inventory || []).filter(s => s && itemDatabase[s.key] && itemDatabase[s.key].drone);
                if (!bats.length) return { save: false, error: 'Nincs nálad drón-akkumulátor.' };
                let n = 0; bats.forEach(s => { const c = capOf(s); if ((Number(s.dur) || 0) < c) { s.dur = c; s.rep = Math.min(30, (Number(s.rep) || 0) + 1); n++; } });
                if (!n) return { save: false, error: 'Minden akkumulátorod tele van.' };
                return { message: `Feltöltöttél ${n} akkumulátort. Minden töltés kicsit koptatja őket: idővel kevesebbet bírnak.`, st: state(username, p) };
            });
            if (!r) return; if (r.result.error) return R({ success: false, message: r.result.error });
            sendPlayerState(username, r.p); R({ success: true, message: r.result.message }); emit('drone_state', r.result.st);
        });
        socket.on('disconnect', () => { land(username, 'land').catch(() => { }); });
    }

    // a kutatás ezt kérdezi meg: ha a drón már kisorsolta, ugyanazt kapja (és a sorsolás elfogy)
    function takeRoll(buildingId) {
        const ro = rolls.get(String(buildingId)); if (!ro) return null;
        rolls.delete(String(buildingId));
        return ro.until >= Date.now() ? ro.found.map(x => ({ ...x })) : null;
    }
    setInterval(() => { const now = Date.now(); rolls.forEach((v, k) => { if (v.until < now) rolls.delete(k); }); }, 10 * 60000).unref?.();

    return { attach, takeRoll, flights, rolls, D };
}

module.exports = { setup, D };
