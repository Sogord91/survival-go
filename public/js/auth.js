// "Hozd a barátod" (v0.1.21): a meghívó link kódját megjegyezzük a regisztrációig
(function () {
    try {
        const m = /[?&]ref=([A-Za-z0-9]{4,10})/.exec(location.search);
        if (m) {
            localStorage.setItem('sg-ref', m[1].toUpperCase()); history.replaceState(null, '', location.pathname);
            // a belépő képernyőn rögtön a regisztráció jön, egy kis üdvözléssel
            window.addEventListener('load', () => setTimeout(() => {
                const scr = document.getElementById('auth-modal');
                if (scr && scr.classList.contains('hidden')) return;
                if (typeof isRegisterMode !== 'undefined' && !isRegisterMode && typeof toggleAuthMode === 'function') toggleAuthMode();
                if (typeof setAuthMessage === 'function') setAuthMessage('🤝 Meghívóval érkeztél! Regisztrálj, és ha eléred az 5. szintet, te is és a barátod is jutalmat kaptok.', true);
            }, 600));
        }
    } catch (e) { /* */ }
})();
// QR-matrica (v0.1.24): /q/KÓD -> /?qr=KÓD. Megjegyezzük: meglévő játékosnak belépés után beváltjuk,
// új játékos a regisztrációval kapja meg a jutalmat.
(function () {
    try {
        const m = /[?&]qr=([A-Za-z0-9]{7})/.exec(location.search);
        if (!m) return;
        localStorage.setItem('sg-qr', m[1].toUpperCase()); history.replaceState(null, '', location.pathname);
        window.addEventListener('load', () => setTimeout(() => {
            const scr = document.getElementById('auth-modal');
            if (!scr || scr.classList.contains('hidden')) return; // már be van lépve: a qr-ui.js váltja be
            if (typeof setAuthMessage === 'function') setAuthMessage('📮 Matricát találtál! Ha már játszol, lépj be, és megkapod a jutalmat. Ha új vagy, regisztrálj: a jutalom már az induláskor a tiéd!', true);
        }, 700));
    } catch (e) { /* */ }
})();
let isRegisterMode = false;
let selectedAvatar = 'avatar1.png'; // Alapértelmezett

// Zárt teszt idején a szerver meghívókódot kér: ekkor megjelenik a mező (a kódot csak a szerver ismeri)
let registrationCodeRequired = false;
async function checkRegistrationMode() {
    try {
        const res = await fetch('/api/registration');
        const data = await res.json();
        registrationCodeRequired = !!(data && data.codeRequired);
        showEarlyBanner(data);
    } catch (e) {
        registrationCodeRequired = false; // ha nem sikerül lekérdezni, a szerver úgyis szól, ha kell a kód
    }
    const group = document.getElementById('invite-group');
    if (group) group.classList.toggle('hidden', !(isRegisterMode && registrationCodeRequired));
}

// "Korai túlélő" számláló a belépő képernyőn: hány hely maradt még
function showEarlyBanner(data) {
    const el = document.getElementById('early-banner');
    if (!el) return;
    const left = data && typeof data.earlyLeft === 'number' ? data.earlyLeft : null;
    if (left === null || left <= 0) { el.classList.add('hidden'); return; }
    el.innerHTML = `<b>🎖 KORAI TÚLÉLŐ</b><span>Még <b class="n">${left}</b> hely maradt!</span><small>Az első ${data.earlyLimit || 100} regisztráló végleges jelvényt és bővebb kezdőcsomagot kap.</small>`;
    el.classList.toggle('urgent', left <= 20);
    el.classList.remove('hidden');
}
document.addEventListener('DOMContentLoaded', () => { checkRegistrationMode(); });

function toggleAuthMode() {
    isRegisterMode = !isRegisterMode;
    const title = document.getElementById('auth-title');
    const emailGroup = document.getElementById('email-group');
    const avatarGroup = document.getElementById('avatar-group');
    const submitBtn = document.getElementById('auth-submit-btn');
    const switchBtn = document.getElementById('auth-switch-btn');
    const msg = document.getElementById('auth-message');

    msg.textContent = '';

    const inviteGroup = document.getElementById('invite-group');
    if (isRegisterMode) {
        title.textContent = 'Új Túlélő Regisztráció';
        emailGroup.classList.remove('hidden');
        avatarGroup.classList.remove('hidden');
        checkRegistrationMode();
        submitBtn.textContent = 'Regisztráció';
        switchBtn.textContent = 'Már van fiókod? Bejelentkezés';
    } else {
        title.textContent = 'Túlélő Bejelentkezés';
        emailGroup.classList.add('hidden');
        avatarGroup.classList.add('hidden');
        if (inviteGroup) inviteGroup.classList.add('hidden');
        submitBtn.textContent = 'Belépés';
        switchBtn.textContent = 'Még nincs fiókod? Regisztráció';
    }
}

// A regisztrációs avatarválasztó a közös listából épül (v0.1.91: js/avatars.js)
function renderAvatarOptions() {
    const box = document.getElementById('avatar-options');
    if (!box || box.childElementCount || typeof SurvivalAvatars === 'undefined') return;
    box.innerHTML = SurvivalAvatars.LIST.map(a => `<img src="/images/avatars/${a.file}" width="48" height="48" class="avatar-option rounded-full border-2 ${a.file === selectedAvatar ? 'border-amber-400 scale-110' : 'border-emerald-900'} cursor-pointer hover:border-emerald-400 transition" onclick="selectAvatar('${a.file}', this)" alt="">`).join('');
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', renderAvatarOptions); else renderAvatarOptions();
function selectAvatar(avatarName, imgElement) {
    selectedAvatar = avatarName;
    // Leszedjük a keretet az összesről, majd rárakjuk a kiválasztultra
    document.querySelectorAll('.avatar-option').forEach(img => {
        img.classList.remove('border-amber-400', 'scale-110');
    });
    imgElement.classList.add('border-amber-400', 'scale-110');
}

// Üzenet a belépő ablakban (ok = true: zöld siker-üzenet, különben piros hiba)
function setAuthMessage(text, ok) {
    const msg = document.getElementById('auth-message');
    if (!msg) return;
    msg.className = ok
        ? 'mb-4 text-sm text-center text-emerald-400'
        : 'mb-4 text-xs text-center text-red-400 font-bold';
    msg.textContent = text;
}

// A belépő képernyő újra megjelenítése (lejárt vagy kidobott munkamenet után)
function showAuthScreen(message) {
    const modal = document.getElementById('auth-modal');
    if (modal) modal.classList.remove('hidden');
    setAuthMessage(message || '', false);
}

// A játék indítása a szerver által küldött adatokkal. Ide fut a kézi belépés és az automatikus belépés is.
function enterGame(data) {
    document.documentElement.classList.add('sg-in-game'); // v0.1.90: játék közben nem görgethető az oldal (Safari)
    if (typeof iosInstallHint === 'function') setTimeout(iosInstallHint, 6000);
    if (data.token) setAuthToken(data.token);

    Object.assign(player, data.player);
    player.username = data.username;
    player.avatar = data.avatar;
    player.earlySurvivor = !!data.earlySurvivor; // "Korai túlélő" jelvény
    player.staffRole = data.staffRole || ''; // stáb rang (v0.1.14): keret, felirat, admin panel
    if (typeof applyStaffRole === 'function') applyStaffRole();

    // Az épületeket a térkép tölti be az OSM-ből, a zárakat (globális, mindenkire érvényes)
    // a szervertől kérdezi le a betöltött épületekre (building_status)
    buildingLocks = {};

    // A teljes játék HUD feloldása és a belépő ablak elrejtése
    const hudContainer = document.getElementById('game-hud-container');
    if (hudContainer) hudContainer.classList.remove('hud-hidden');

    const hudName = document.getElementById('hud-name');
    if (hudName) hudName.textContent = data.username;

    document.getElementById('auth-modal').classList.add('hidden');

    updateUI();
    if (typeof refreshMapMarkers === 'function') refreshMapMarkers(); // ha a térkép már él (újrabelépés)

    // A szerver kapcsolat csak most épül fel, a mentett tokennel
    connectSocket();

    // GPS alapú térkép és játék indítása
    initMapAndGame();
}

async function handleAuthSubmit() {
    const username = document.getElementById('auth-username').value.trim();
    const password = document.getElementById('auth-password').value.trim();
    const email = document.getElementById('auth-email').value.trim();

    if (!username || !password || (isRegisterMode && !email)) {
        setAuthMessage('Kérlek tölts ki minden mezőt!', false);
        return;
    }

    // Regisztrációnál előre jelezzük a szabályokat (a szerver ugyanezt ellenőrzi)
    if (isRegisterMode) {
        if (!/^[\p{L}\p{N}]{3,16}$/u.test(username)) {
            setAuthMessage('A felhasználónév 3-16 karakter lehet, csak betűkből és számokból.', false);
            return;
        }
        if (password.length < 4) {
            setAuthMessage('A jelszó legalább 4 karakter legyen.', false);
            return;
        }
    }

    const inviteInput = document.getElementById('auth-invite');
    const inviteCode = inviteInput ? inviteInput.value.trim() : '';
    if (isRegisterMode && registrationCodeRequired && !inviteCode) {
        setAuthMessage('A zárt teszt idején regisztrálni csak meghívókóddal lehet.', false);
        return;
    }

    const ageBox = document.getElementById('auth-age');
    const ageConfirmed = !!(ageBox && ageBox.checked);
    if (isRegisterMode && !ageConfirmed) {
        setAuthMessage('A játék 16 éven felülieknek szól: jelöld be, hogy elmúltál 16 éves.', false);
        return;
    }
    const privacyBox = document.getElementById('auth-privacy');
    const privacyAccepted = !!(privacyBox && privacyBox.checked);
    if (isRegisterMode && !privacyAccepted) {
        setAuthMessage('A regisztrációhoz el kell fogadnod az adatkezelési tájékoztatót.', false);
        return;
    }

    const endpoint = isRegisterMode ? '/api/register' : '/api/login';
    const payload = isRegisterMode
        ? { username, email, password, avatar: selectedAvatar, inviteCode, ageConfirmed, privacyAccepted, newsletter: !!(document.getElementById('auth-newsletter') || {}).checked, ref: (() => { try { return localStorage.getItem('sg-ref') || undefined; } catch (e) { return undefined; } })(), qr: (() => { try { return localStorage.getItem('sg-qr') || undefined; } catch (e) { return undefined; } })() }
        : { username, password };

    try {
        const response = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        const data = await response.json();

        if (!data.success) {
            setAuthMessage(data.message || 'Hiba történt!', false);
            // ha a szerver közben zárt teszt módba váltott, jelenjen meg a meghívókód mező
            if (isRegisterMode && response.status === 403) checkRegistrationMode();
            return;
        }

        if (isRegisterMode) {
            // Siker regisztráció után átváltunk sima bejelentkezésre
            toggleAuthMode(); // ez törli az üzenetet, ezért utána írjuk ki a sikert
            let fromQr = false; try { fromQr = !!localStorage.getItem('sg-qr'); localStorage.removeItem('sg-qr'); } catch (e) { /* */ } // a regisztrációval már beváltotta
            setAuthMessage(fromQr ? 'Sikeres regisztráció! 📮 A matrica jutalmát már jóváírtuk. Most jelentkezz be!' : 'Sikeres regisztráció! Most már bejelentkezhetsz.', true);
        } else {
            // Sikeres bejelentkezés!
            setAuthMessage('Sikeres belépés! Játék betöltése...', true);
            if (data.token) setAuthToken(data.token);

            setTimeout(() => enterGame(data), 1000);
        }
    } catch (err) {
        console.error("Hiba a hálózati kérés során:", err);
        setAuthMessage('Szerverhiba vagy hálózati hiba.', false);
    }
}

// Automatikus belépés oldalfrissítés után a mentett tokennel
async function tryAutoLogin() {
    const token = getAuthToken();
    if (!token) return;

    setAuthMessage('Munkamenet visszaállítása...', true);
    try {
        const response = await fetch('/api/session', {
            headers: { 'Authorization': 'Bearer ' + token }
        });

        if (response.status === 401) {
            // lejárt vagy érvénytelen token: marad a belépő ablak (felfüggesztett fióknál kiírjuk az okát)
            let info = null;
            try { info = await response.json(); } catch (e) { }
            clearAuthToken();
            setAuthMessage(info && info.banned ? info.message : '', false);
            return;
        }

        const data = await response.json();
        if (data && data.success) {
            enterGame(data);
        } else {
            setAuthMessage((data && data.message) || '', false);
        }
    } catch (err) {
        // hálózati hiba: a token megmarad, a következő frissítés újra megpróbálja
        console.error("Hiba a munkamenet visszaállításakor:", err);
        setAuthMessage('Nem sikerült visszaállítani a munkamenetet, jelentkezz be.', false);
    }
}

function logout() {
    clearAuthToken();
    disconnectSocket();
    location.reload();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', tryAutoLogin);
} else {
    tryAutoLogin();
}
