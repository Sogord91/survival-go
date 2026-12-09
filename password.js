// password.js – JELSZÓ: elfelejtett jelszó e-mailes linkkel, és jelszócsere a játékban (v0.1.143)
// - Elfelejtett jelszó: a belépőablakban a felhasználónév vagy az e-mail-cím megadása után a regisztrációs címre megy egy link
//   (60 percig él, egyszer használható). A válasz mindig ugyanaz, hogy ne lehessen kifürkészni, ki van regisztrálva.
// - Jelszócsere: Menü → Jelszó módosítása (a régi jelszóval).
// - Jelszócsere vagy -visszaállítás után a többi eszközön a régi munkamenet érvényét veszti (pwAt).
// Felhasználói adatok: pwReset: { h (a token sha256-ja), exp, at }, pwAt: a jelszó utolsó cseréje (másodperc)
const crypto = require('crypto');

function setup(ctx) {
    const { app, PlayerModel, config, bcrypt, mailer, issueToken, log } = ctx;
    const SITE = (process.env.SITE_URL || 'https://survivalgo.hu').replace(/\/$/, '');
    const TTL_MS = 60 * 60000, ACCOUNT_GAP_MS = 3 * 60000;
    const sha = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');
    const esc = (s) => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const pwError = (pw) => {
        if (typeof pw !== 'string' || pw.length < config.PASSWORD_MIN) return `A jelszó legalább ${config.PASSWORD_MIN} karakter legyen.`;
        if (pw.length > config.PASSWORD_MAX) return `A jelszó legfeljebb ${config.PASSWORD_MAX} karakter lehet.`;
        return null;
    };
    const nowSec = () => Math.floor(Date.now() / 1000);

    // egyszerű korlát IP-nként, 15 perces ablakkal (a levélkérés és a beállítás külön számít)
    const limiter = (max) => {
        const hits = new Map();
        return (ip) => {
            const now = Date.now(), e = hits.get(ip);
            if (!e || now - e.at > 15 * 60000) { hits.set(ip, { at: now, n: 1 }); if (hits.size > 5000) hits.clear(); return false; }
            e.n += 1;
            return e.n > max;
        };
    };
    const forgotLimited = limiter(5), resetLimited = limiter(10);

    const OK_MSG = 'Ha van ilyen fiók, elküldtük a regisztrációkor megadott e-mail-címre a jelszó-visszaállító linket. Nézd meg a levélszemét (spam) mappát is! A link 1 óráig érvényes.';
    app.post('/api/password-forgot', async (req, res) => {
        try {
            const ip = req.ip || 'unknown';
            if (forgotLimited(ip)) return res.status(429).json({ success: false, message: 'Túl sok kérés. Próbáld újra negyedóra múlva!' });
            const who = String((req.body && req.body.who) || '').trim().slice(0, 100);
            if (who.length < 3) return res.status(400).json({ success: false, message: 'Add meg a felhasználóneved vagy az e-mail-címed.' });
            if (!mailer || !mailer.configured()) return res.status(503).json({ success: false, message: 'A levélküldés most nem működik. Írj az info@survivalgo.hu címre, és segítünk!' });
            let users;
            if (who.includes('@')) {
                const re = new RegExp('^' + who.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i');
                users = await PlayerModel.find({ email: re }, { username: 1, email: 1, pwReset: 1 }).limit(3).lean();
            } else {
                const u = await PlayerModel.findOne({ username: who }, { username: 1, email: 1, pwReset: 1 }).lean()
                    || await PlayerModel.findOne({ usernameLower: who.toLocaleLowerCase('hu') }, { username: 1, email: 1, pwReset: 1 }).lean();
                users = u ? [u] : [];
            }
            for (const u of users) {
                if (!u.email || (u.pwReset && Date.now() - (u.pwReset.at || 0) < ACCOUNT_GAP_MS)) continue;
                const token = crypto.randomBytes(24).toString('hex');
                await PlayerModel.updateOne({ _id: u._id }, { $set: { pwReset: { h: sha(token), exp: Date.now() + TTL_MS, at: Date.now() } } });
                const link = `${SITE}/jelszo?u=${encodeURIComponent(u.username)}&t=${token}`;
                try {
                    await mailer.sendRaw(u, 'Új jelszó a Survival GO-hoz',
                        `Valaki (remélhetőleg te) új jelszót kért a(z) ${u.username} fiókodhoz.\n\nAz alábbi gombbal állíthatsz be új jelszót. A link 1 óráig érvényes, és csak egyszer használható.`,
                        { url: link, label: 'Új jelszó beállítása', foot: 'Ha nem te kérted, nyugodtan hagyd figyelmen kívül ezt a levelet: a jelszavad nem változik.', tag: 'jelszo' });
                    if (log) log('pw_forgot', u.username, {});
                } catch (e) { console.error('Jelszólevél hiba:', e.message); }
            }
            res.json({ success: true, message: OK_MSG });
        } catch (e) {
            console.error('Elfelejtett jelszó hiba:', e);
            res.status(500).json({ success: false, message: 'Szerverhiba. Próbáld újra később!' });
        }
    });

    // a levélből megnyíló oldal: új jelszó kétszer
    app.get('/jelszo', (req, res) => {
        const u = String(req.query.u || '').slice(0, 40), t = String(req.query.t || '').slice(0, 64);
        res.type('html').send(`<!DOCTYPE html><html lang="hu"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Új jelszó – Survival GO</title>
<style>body{margin:0;background:#14160f;color:#e8dcc0;font:16px/1.5 system-ui,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:16px;box-sizing:border-box}
.c{width:100%;max-width:380px;padding:26px;background:#22261a;border:1px solid #4a4f3a;border-radius:14px}h1{color:#e9c45a;font-size:20px;letter-spacing:.06em;margin:0 0 6px}
label{display:block;font-size:13px;color:#a8b48a;margin:14px 0 4px}input{width:100%;box-sizing:border-box;padding:11px;border-radius:8px;border:1px solid #4a4f3a;background:#14160f;color:#fff;font-size:16px}
button{width:100%;margin-top:18px;padding:12px;border:0;border-radius:8px;background:#5c7a2e;color:#fff;font-weight:bold;font-size:15px}button:disabled{opacity:.5}
#m{margin-top:14px;font-size:14px}.err{color:#f0907a}.ok{color:#a8d070}a{color:#a8d070}</style></head><body><div class="c">
<h1>ÚJ JELSZÓ</h1><div style="font-size:14px;color:#c8bfa6">Fiók: <b>${esc(u)}</b></div>
<form id="f"><label>Új jelszó</label><input id="p1" type="password" autocomplete="new-password" minlength="${config.PASSWORD_MIN}" maxlength="${config.PASSWORD_MAX}" required>
<label>Még egyszer</label><input id="p2" type="password" autocomplete="new-password" required><button id="b">MENTÉS</button></form><div id="m"></div></div>
<script>
const f=document.getElementById('f'),m=document.getElementById('m'),b=document.getElementById('b');
f.onsubmit=async(e)=>{e.preventDefault();const p1=document.getElementById('p1').value,p2=document.getElementById('p2').value;
if(p1!==p2){m.className='err';m.textContent='A két jelszó nem egyezik.';return;}b.disabled=true;
try{const r=await fetch('/api/password-reset',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({u:${JSON.stringify(u)},t:${JSON.stringify(t)},password:p1})});const d=await r.json();
if(d.success){f.style.display='none';m.className='ok';m.innerHTML=d.message+'<br><br><a href="/">Belépés a játékba</a>';}else{m.className='err';m.textContent=d.message;b.disabled=false;}}
catch(x){m.className='err';m.textContent='Hálózati hiba, próbáld újra.';b.disabled=false;}};
</script></body></html>`);
    });

    app.post('/api/password-reset', async (req, res) => {
        try {
            const ip = req.ip || 'unknown';
            if (resetLimited(ip)) return res.status(429).json({ success: false, message: 'Túl sok próbálkozás. Próbáld újra negyedóra múlva!' });
            const { u, t, password } = req.body || {};
            const bad = () => res.status(400).json({ success: false, message: 'Ez a link már nem érvényes (lejárt, vagy már használtad). Kérj újat a belépésnél az „Elfelejtetted a jelszavad?” gombbal.' });
            if (typeof u !== 'string' || typeof t !== 'string' || t.length !== 48) return bad();
            const err = pwError(password); if (err) return res.status(400).json({ success: false, message: err });
            const user = await PlayerModel.findOne({ username: u }, { username: 1, pwReset: 1 }).lean();
            const pr = user && user.pwReset;
            if (!pr || !pr.h || !(pr.exp > Date.now())) return bad();
            const a = Buffer.from(sha(t)), b = Buffer.from(String(pr.h));
            if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return bad();
            await PlayerModel.updateOne({ _id: user._id }, { $set: { password: await bcrypt.hash(password, 10), pwAt: nowSec() }, $unset: { pwReset: 1 } });
            if (log) log('pw_reset', user.username, {});
            res.json({ success: true, message: 'Kész! Az új jelszavad beállítva, most már beléphetsz vele.' });
        } catch (e) {
            console.error('Jelszó-visszaállítás hiba:', e);
            res.status(500).json({ success: false, message: 'Szerverhiba. Próbáld újra később!' });
        }
    });

    // jelszócsere a játékban (a régi jelszóval)
    function attach(socket, username) {
        let fails = 0;
        socket.on('password_change', async (d) => {
            const reply = (ok, message, token) => socket.emit('password_changed', { success: ok, message, token });
            try {
                if (fails >= 5) return reply(false, 'Túl sok hibás próbálkozás. Lépj ki és be, aztán próbáld újra.');
                const old = d && d.old, pw = d && d.password;
                const err = pwError(pw); if (err) return reply(false, err);
                if (typeof old !== 'string' || old.length > config.PASSWORD_MAX) return reply(false, 'Add meg a mostani jelszavad.');
                const user = await PlayerModel.findOne({ username }, { password: 1 }).lean();
                if (!user || !(await bcrypt.compare(old, user.password))) { fails++; return reply(false, 'A mostani jelszó nem jó.'); }
                await PlayerModel.updateOne({ _id: user._id }, { $set: { password: await bcrypt.hash(pw, 10), pwAt: nowSec() }, $unset: { pwReset: 1 } });
                if (log) log('pw_change', username, {});
                reply(true, 'A jelszavad megváltozott. A többi eszközön újra be kell lépned.', issueToken(username));
            } catch (e) { console.error('Jelszócsere hiba:', e); reply(false, 'Szerverhiba. Próbáld újra később!'); }
        });
    }

    // munkamenet érvényes-e még (a jelszócsere előtt kiadott token már nem)
    const tokenStillValid = (user, payload) => !(user && user.pwAt && payload && typeof payload.iat === 'number' && payload.iat < user.pwAt);

    return { attach, tokenStillValid };
}

module.exports = { setup };
