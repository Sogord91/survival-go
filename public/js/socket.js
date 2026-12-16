// socket.js
// A socket létrehozása és a belépési token tárolása.
// EZ A FÁJL TÖLTŐDIK BE ELSŐKÉNT (a socket.io kliens után), hogy a többi modul már a betöltéskor
// regisztrálhassa az eseménykezelőit. A kapcsolat csak bejelentkezés után épül fel (autoConnect: false).

const AUTH_TOKEN_KEY = 'survival_go_token';
let memoryToken = ''; // tartalék, ha a böngésző tárolója nem elérhető (pl. privát mód)

function getAuthToken() {
    if (memoryToken) return memoryToken;
    try { return localStorage.getItem(AUTH_TOKEN_KEY) || ''; } catch (e) { return ''; }
}

function setAuthToken(token) {
    memoryToken = token || '';
    try { localStorage.setItem(AUTH_TOKEN_KEY, memoryToken); } catch (e) { /* a token csak az oldal élettartamára marad meg */ }
}

function clearAuthToken() {
    memoryToken = '';
    try { localStorage.removeItem(AUTH_TOKEN_KEY); } catch (e) { /* nincs teendő */ }
}

// Minden (újra)csatlakozáskor a legfrissebb tokent küldi el.
// v0.1.145: a böngésző véletlen azonosítója (a kapcsolódó fiókok jelzéséhez; csak titkosítva tárolja a szerver)
function sgDeviceId() {
    try {
        let d = localStorage.getItem('sg_dev');
        if (!d) { d = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)); localStorage.setItem('sg_dev', d); }
        return d;
    } catch (e) { return ''; }
}
// v0.1.179: a készülék típusának jellemzői (képernyő, videókártya, processzormagok, időzóna) – a szerver csak titkosított lenyomatot tárol
let sgHwCache = null;
function sgHw() {
    if (sgHwCache !== null) return sgHwCache;
    try {
        let gpu = '';
        try { const c = document.createElement('canvas'), gl = c.getContext('webgl') || c.getContext('experimental-webgl');
            if (gl) { const x = gl.getExtension('WEBGL_debug_renderer_info'); gpu = String(x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || '');
                const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext(); } } catch (e) { /* nincs WebGL */ }
        const w = screen.width || 0, h = screen.height || 0;
        sgHwCache = [Math.max(w, h), Math.min(w, h), window.devicePixelRatio || 1, navigator.hardwareConcurrency || 0, navigator.deviceMemory || 0,
            navigator.maxTouchPoints || 0, (Intl.DateTimeFormat().resolvedOptions().timeZone || ''), gpu].join('|').slice(0, 400);
    } catch (e) { sgHwCache = ''; }
    return sgHwCache;
}
const socket = io({
    autoConnect: false,
    auth: (cb) => cb({ token: getAuthToken(), dev: sgDeviceId(), hw: sgHw() })
});

function connectSocket() {
    if (!socket.connected) socket.connect();
}

function disconnectSocket() {
    socket.disconnect();
}

// Hitelesítési hiba (hiányzó, lejárt vagy érvénytelen token): vissza a belépő képernyőre.
// Hálózati hibánál a socket magától újracsatlakozik, ahhoz nem nyúlunk.
socket.on('connect_error', (err) => {
    const reason = err && err.message;
    if (reason === 'BANNED') {
        clearAuthToken();
        showAuthScreen((err.data && err.data.message) || 'A fiókodat felfüggesztettük.');
        return;
    }
    if (reason === 'AUTH_REQUIRED' || reason === 'AUTH_INVALID' || reason === 'AUTH_EXPIRED') {
        clearAuthToken();
        showAuthScreen(reason === 'AUTH_EXPIRED'
            ? 'A munkamenet lejárt, jelentkezz be újra.'
            : 'Érvénytelen munkamenet, jelentkezz be újra.');
    }
});

// v0.1.192: a szerver időnként friss tokent küld (csúszó munkamenet), így aki rendszeresen játszik, nem lesz kidobva
socket.on('auth_token', (d) => { if (d && typeof d.token === 'string' && d.token.length > 20) setAuthToken(d.token); });

// Az adminisztrátor kiléptetett (tiltás, átnevezés): vissza a belépő képernyőre, az okkal
socket.on('kicked', (data) => {
    clearAuthToken();
    showAuthScreen((data && data.message) || 'Az adminisztrátor kiléptetett.');
});

// Ugyanezzel a fiókkal máshol is beléptek: a szerver ezt a kapcsolatot lebontotta.
socket.on('session_replaced', () => {
    showAuthScreen('Ezzel a fiókkal máshol is beléptek, ez a munkamenet megszűnt. Frissítsd az oldalt, ha itt szeretnél folytatni.');
});

// ÉJFÉLI FRISSÍTÉS (v0.1.36): ha újraindulás után más verzió fut a szerveren, az oldal magától újratölt,
// így mindenki egyszerre kapja meg az új játékot.
let serverVersion = null;
socket.on('server_version', (d) => {
    const v = d && d.v;
    if (!v) return;
    // v0.1.84: ha az oldal régebbi verzióval töltődött be, mint ami most fut (pl. a telefon aludt éjfélkor), újratölt
    let stale = !!(d.a && window.SG_ASSET && d.a !== window.SG_ASSET);
    if (stale) { try { const t = Number(sessionStorage.getItem('sg_reload_at') || 0); if (Date.now() - t < 60000) stale = false; else sessionStorage.setItem('sg_reload_at', String(Date.now())); } catch (e) { } }
    if (stale || (serverVersion && serverVersion !== v)) {
        if (typeof showToast === 'function') showToast('Frissült a játék! Újratöltés…');
        setTimeout(() => location.reload(), 1500);
        return;
    }
    serverVersion = v;
});
// v0.1.84: ha a szerver olyan tárgyat küld, amit ez az oldal még nem ismer, az oldal régi: egyszer újratöltjük
socket.on('player_state', (data) => {
    const p = data && (data.player || data), inv = p && p.inventory;
    if (!Array.isArray(inv) || typeof itemDatabase === 'undefined') return;
    if (!inv.some(s => s && s.key && !itemDatabase[s.key])) return;
    try { const t = Number(sessionStorage.getItem('sg_reload_at') || 0); if (Date.now() - t < 60000) return; sessionStorage.setItem('sg_reload_at', String(Date.now())); } catch (e) { return; }
    if (typeof showToast === 'function') showToast('Frissült a játék! Újratöltés…');
    setTimeout(() => location.reload(), 1200);
});
socket.on('update_notice', (d) => {
    const m = (d && d.minutes) || 10;
    const text = `Éjfélkor (${m} perc múlva) frissül a játék: kb. 1 percre megszakad a kapcsolat, utána magától újratölt.`;
    if (typeof logMessage === 'function') logMessage(text);
    if (typeof showToast === 'function') showToast(text);
});
