// avatars.js – A VÁLASZTHATÓ AVATAROK (v0.1.91). Közös a kliensnek (regisztráció, profil) és a szervernek (fehérlista).
// A képek: public/images/avatars/<file>. Új avatar: a kép a mappába, és egy új sor ide (a fájlnév avatarN.png legyen).
// g: 'm' férfi, 'f' nő, '' semleges (gázálarcos)
(function (root) {
    const LIST = [
        { file: 'avatar1.png', g: '' },
        { file: 'avatar2.png', g: '' },
        { file: 'avatar3.png', g: '' },
        { file: 'avatar4.png', g: '' },
        // v0.1.91: férfi és női túlélők
        { file: 'avatar5.png', g: 'm' },
        { file: 'avatar6.png', g: 'm' },
        { file: 'avatar7.png', g: 'm' },
        { file: 'avatar8.png', g: 'm' },
        { file: 'avatar9.png', g: 'm' },
        { file: 'avatar10.png', g: 'm' },
        { file: 'avatar11.png', g: 'm' },
        { file: 'avatar12.png', g: 'm' },
        { file: 'avatar13.png', g: 'm' },
        { file: 'avatar14.png', g: 'm' },
        { file: 'avatar15.png', g: 'm' },
        { file: 'avatar16.png', g: 'm' },
        { file: 'avatar17.png', g: 'f' },
        { file: 'avatar18.png', g: 'f' },
        { file: 'avatar19.png', g: 'f' },
        { file: 'avatar20.png', g: 'f' },
        { file: 'avatar21.png', g: 'f' },
        { file: 'avatar22.png', g: 'f' },
        { file: 'avatar23.png', g: 'f' },
        { file: 'avatar24.png', g: 'f' },
        { file: 'avatar25.png', g: 'f' },
        { file: 'avatar26.png', g: 'f' },
        { file: 'avatar27.png', g: 'f' },
        { file: 'avatar28.png', g: 'f' }
    ];
    const FILES = LIST.map(a => a.file);
    const CHANGE_PRICE = 100; // egység (= 10 000 Ft); az első csere ingyenes
    const api = { LIST, FILES, CHANGE_PRICE };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') window.SurvivalAvatars = api;
})(this);
