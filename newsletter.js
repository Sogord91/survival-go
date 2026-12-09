// newsletter.js – E-MAIL HÍRLEVÉL, csak hozzájárulással (v0.1.113)
// - A játékos a regisztrációnál, a játékban egyszer felugró kérdésnél, vagy a Menü → E-mail értesítések alatt iratkozhat fel / le.
// - Minden levél alján egy leiratkozó link (bejelentkezés nélkül működik, aláírt azonosítóval).
// - A küldés a Brevo levélküldő szolgáltatáson megy (BREVO_API_KEY, MAIL_FROM a /etc/survival-go.env fájlban). Ha nincs beállítva, nem küld semmit.
// Felhasználói adatok: newsletter: { on, at, src }, nlAsked: időpont (megkérdeztük-e már)
const crypto = require('crypto');

function setup(ctx) {
    const { app, PlayerModel, config, log } = ctx;
    const SITE = (process.env.SITE_URL || 'https://survivalgo.hu').replace(/\/$/, '');
    const SECRET = process.env.NEWSLETTER_SECRET || config.JWT_SECRET;
    const FROM = process.env.MAIL_FROM || '';                       // pl. hirek@survivalgo.hu
    const FROM_NAME = process.env.MAIL_FROM_NAME || 'Survival GO';
    const KEY = process.env.BREVO_API_KEY || '';
    const configured = () => !!(KEY && FROM);
    const sign = (u) => crypto.createHmac('sha256', SECRET).update('nl:' + u).digest('hex').slice(0, 32);
    const unsubUrl = (u) => `${SITE}/leiratkozas?u=${encodeURIComponent(u)}&t=${sign(u)}`;
    const esc = (s) => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    async function setOn(username, on, src) {
        await PlayerModel.updateOne({ username }, { $set: { newsletter: { on: !!on, at: Date.now(), src: String(src || '').slice(0, 20) }, nlAsked: Date.now() } });
        if (log) log(on ? 'nl_on' : 'nl_off', username, { src });
    }
    const stateOf = (u) => ({ on: !!(u && u.newsletter && u.newsletter.on), asked: !!(u && (u.nlAsked || u.newsletter)) });

    // leiratkozás a levél aljáról (bejelentkezés nélkül)
    app.get('/leiratkozas', async (req, res) => {
        const u = String(req.query.u || '').slice(0, 40), t = String(req.query.t || '');
        const page = (title, text) => res.type('html').send(`<!DOCTYPE html><html lang="hu"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} – Survival GO</title>
            <style>body{margin:0;background:#14160f;color:#e8dcc0;font:16px/1.5 system-ui,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center}div{max-width:420px;padding:28px;background:#22261a;border:1px solid #4a4f3a;border-radius:14px;text-align:center}h1{color:#e9c45a;font-size:20px;letter-spacing:.06em}a{color:#a8d070}</style></head>
            <body><div><h1>${esc(title)}</h1><p>${text}</p><p><a href="${SITE}">Vissza a Survival GO-ba</a></p></div></body></html>`);
        if (!u || t.length !== 32 || !crypto.timingSafeEqual(Buffer.from(t), Buffer.from(sign(u)))) return page('Hibás link', 'Ez a leiratkozó link nem érvényes. Írj nekünk: <a href="mailto:info@survivalgo.hu">info@survivalgo.hu</a>, és leiratkoztatunk.');
        const user = await PlayerModel.findOne({ username: u }, { username: 1 }).lean().catch(() => null);
        if (!user) return page('Nincs ilyen fiók', 'Ez a fiók már nem létezik, így levelet sem kap.');
        await setOn(u, false, 'link');
        return page('Leiratkoztál', 'Több hírlevelet nem küldünk erre a címre. Ha meggondolod magad, a játékban a Menü → E-mail értesítések alatt újra feliratkozhatsz.');
    });

    function attach(socket, username) {
        PlayerModel.findOne({ username }, { newsletter: 1, nlAsked: 1 }).lean().then(u => socket.emit('newsletter_state', stateOf(u))).catch(() => { });
        socket.on('newsletter_set', async (d) => {
            try {
                await setOn(username, !!(d && d.on), (d && d.src) || 'game');
                socket.emit('newsletter_state', { on: !!(d && d.on), asked: true, saved: true });
            } catch (e) { socket.emit('newsletter_state', { error: 'Nem sikerült menteni.' }); }
        });
    }

    // ---------- levél összeállítása és küldése ----------
    function render(user, subject, body) {
        const paras = String(body).replace(/\r/g, '').split(/\n{2,}/).map(p => `<p style="margin:0 0 14px">${esc(p).replace(/\n/g, '<br>').replace(/\{nev\}/g, esc(user.username))}</p>`).join('');
        const html = `<!DOCTYPE html><html lang="hu"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#14160f;padding:20px 10px;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center">
<table role="presentation" width="100%" style="max-width:560px;background:#22261a;border:1px solid #4a4f3a;border-radius:12px" cellspacing="0" cellpadding="0">
<tr><td style="padding:22px 26px 8px;font:bold 22px Arial;letter-spacing:3px;color:#e9c45a">SURVIVAL GO</td></tr>
<tr><td style="padding:8px 26px 4px;color:#e8dcc0;font-size:15px;line-height:1.55">
<p style="margin:0 0 14px">Szia ${esc(user.username)}!</p>${paras}
<p style="margin:22px 0"><a href="${SITE}" style="background:#5c7a2e;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:8px;display:inline-block">Irány a Zóna</a></p>
<p style="margin:0 0 14px">Találkozunk a Zónában!<br>A Survival GO csapata</p></td></tr>
<tr><td style="padding:14px 26px 20px;border-top:1px solid #3a3f2c;color:#8a8f74;font-size:12px;line-height:1.5">
Azért kaptad ezt a levelet, mert a Survival GO-ban feliratkoztál az e-mail értesítésekre. <a href="${unsubUrl(user.username)}" style="color:#a8b48a">Leiratkozás egy kattintással</a>.<br>
Kérdés, fióktörlés: <a href="mailto:info@survivalgo.hu" style="color:#a8b48a">info@survivalgo.hu</a> · <a href="${SITE}/adatvedelem.html" style="color:#a8b48a">Adatkezelési tájékoztató</a></td></tr>
</table></td></tr></table></body></html>`;
        const text = `Szia ${user.username}!\n\n${String(body).replace(/\{nev\}/g, user.username)}\n\nIrány a Zóna: ${SITE}\n\nTalálkozunk a Zónában!\nA Survival GO csapata\n\n--\nAzért kaptad, mert feliratkoztál a Survival GO e-mail értesítéseire. Leiratkozás: ${unsubUrl(user.username)}`;
        return { subject, html, text };
    }
    async function sendOne(user, subject, body) {
        if (!configured()) throw new Error('A levélküldés nincs beállítva (BREVO_API_KEY, MAIL_FROM).');
        const m = render(user, subject, body);
        const r = await fetch('https://api.brevo.com/v3/smtp/email', {
            method: 'POST',
            headers: { 'api-key': KEY, 'Content-Type': 'application/json', accept: 'application/json' },
            body: JSON.stringify({ sender: { email: FROM, name: FROM_NAME }, to: [{ email: user.email, name: user.username }], subject: m.subject, htmlContent: m.html, textContent: m.text,
                headers: { 'List-Unsubscribe': `<${unsubUrl(user.username)}>` }, tags: ['hirlevel'] })
        });
        if (!r.ok) { let t = ''; try { t = (await r.text()).slice(0, 200); } catch (e) { /* */ } throw new Error(`Brevo ${r.status}: ${t}`); }
    }

    // v0.1.143: egyedi (nem hírlevél) levél, pl. jelszó-visszaállítás: leiratkozó link nélkül, opcionális gombbal
    async function sendRaw(user, subject, body, opt) {
        if (!configured()) throw new Error('A levélküldés nincs beállítva (BREVO_API_KEY, MAIL_FROM).');
        opt = opt || {};
        const paras = String(body).replace(/\r/g, '').split(/\n{2,}/).map(p => `<p style="margin:0 0 14px">${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
        const btn = opt.url ? `<p style="margin:22px 0"><a href="${esc(opt.url)}" style="background:#5c7a2e;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:8px;display:inline-block">${esc(opt.label || 'Megnyitás')}</a></p>
<p style="margin:0 0 14px;font-size:12px;color:#a8b48a">Ha a gomb nem működik, másold be ezt a címet a böngészőbe:<br>${esc(opt.url)}</p>` : '';
        const html = `<!DOCTYPE html><html lang="hu"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#14160f;padding:20px 10px;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center">
<table role="presentation" width="100%" style="max-width:560px;background:#22261a;border:1px solid #4a4f3a;border-radius:12px" cellspacing="0" cellpadding="0">
<tr><td style="padding:22px 26px 8px;font:bold 22px Arial;letter-spacing:3px;color:#e9c45a">SURVIVAL GO</td></tr>
<tr><td style="padding:8px 26px 14px;color:#e8dcc0;font-size:15px;line-height:1.55"><p style="margin:0 0 14px">Szia ${esc(user.username)}!</p>${paras}${btn}
${opt.foot ? `<p style="margin:0 0 14px;color:#c8bfa6">${esc(opt.foot)}</p>` : ''}<p style="margin:0">A Survival GO csapata</p></td></tr>
<tr><td style="padding:14px 26px 20px;border-top:1px solid #3a3f2c;color:#8a8f74;font-size:12px">Kérdés: <a href="mailto:info@survivalgo.hu" style="color:#a8b48a">info@survivalgo.hu</a></td></tr>
</table></td></tr></table></body></html>`;
        const text = `Szia ${user.username}!\n\n${body}\n\n${opt.url ? (opt.label || 'Link') + ': ' + opt.url + '\n\n' : ''}${opt.foot ? opt.foot + '\n\n' : ''}A Survival GO csapata`;
        const r = await fetch('https://api.brevo.com/v3/smtp/email', {
            method: 'POST',
            headers: { 'api-key': KEY, 'Content-Type': 'application/json', accept: 'application/json' },
            body: JSON.stringify({ sender: { email: FROM, name: FROM_NAME }, to: [{ email: user.email, name: user.username }], subject, htmlContent: html, textContent: text, tags: [opt.tag || 'rendszer'] })
        });
        if (!r.ok) { let t = ''; try { t = (await r.text()).slice(0, 200); } catch (e) { /* */ } throw new Error(`Brevo ${r.status}: ${t}`); }
    }

    const subscribers = () => PlayerModel.find({ 'newsletter.on': true }, { username: 1, email: 1, bannedUntil: 1 }).lean();
    let job = null; // { total, sent, failed, started, done, subject, errors: [] }
    async function sendAll(subject, body) {
        if (job && !job.done) throw new Error('Már fut egy küldés.');
        if (!configured()) throw new Error('A levélküldés nincs beállítva (BREVO_API_KEY, MAIL_FROM).');
        const now = Date.now();
        const list = (await subscribers()).filter(u => u.email && !(u.bannedUntil && u.bannedUntil > now));
        job = { total: list.length, sent: 0, failed: 0, started: now, done: false, subject, errors: [] };
        (async () => {
            for (const u of list) {
                try { await sendOne(u, subject, body); job.sent++; } catch (e) { job.failed++; if (job.errors.length < 5) job.errors.push(`${u.username}: ${e.message}`); }
                await new Promise(r => setTimeout(r, 250)); // ne terheljük túl a szolgáltatót
            }
            job.done = true;
            if (log) log('newsletter', null, { subject, sent: job.sent, failed: job.failed });
        })();
        return job;
    }
    async function stats() {
        const [subs, asked, total] = await Promise.all([PlayerModel.countDocuments({ 'newsletter.on': true }), PlayerModel.countDocuments({ nlAsked: { $gt: 0 } }), PlayerModel.countDocuments({})]);
        return { configured: configured(), from: FROM, subs, asked, total, job };
    }

    return { attach, setOn, stateOf, render, sendOne, sendAll, stats, unsubUrl, sendRaw, configured };
}

module.exports = { setup };
