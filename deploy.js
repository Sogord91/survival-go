// FRISSÍTÉS AZ ADMIN PANELBŐL (v0.1.154)
// A tulajdonos feltölti a kapott zipet → a szerver megnézi, mi van benne (új / változott / azonos a GitHubon lévőhöz képest) →
// jóváhagyás után egyetlen commitként felteszi a GitHubra (GITHUB_DEPLOY_TOKEN kell hozzá az /etc/survival-go.env fájlban) →
// „most” esetén szól a játékosoknak, és egy jelzőfájllal megkéri a cront (scripts/ejfeli-frissites.sh), hogy azonnal frissítsen;
// különben az éjféli automatikus frissítés viszi ki.
const zlib = require('zlib');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const vm = require('vm');
const { dayKey, hourOf } = require('./tz');

const REPO = process.env.GITHUB_DEPLOY_REPO || 'Sogord91/survival-go';
const BRANCH = 'main';
// v0.1.166: NAPI RITMUS – este 8-ig feltöltött frissítés még aznap éjfélkor kimegy (20:00-kor Discord-előzetessel);
// 20:00 és 01:00 között („éjfélkor” gombbal) feltöltött frissítés a `next` ágra kerül, amit a szerver hajnali 1 után
// beolvaszt a main ágba – így másnap 20:00-kor kap előzetest, és másnap éjfélkor kerül ki. A „most” gomb mindig azonnal megy.
const NEXT = 'next';
// v0.1.258: IDŐZÍTETT NAGY KIADÁS – a megadott napon 19:50 után a szerver beolvasztja a kiadás ágát a main ágba (GitHubon),
// így 20:00-kor a Discord-előzetes már a nagy frissítést hirdeti, és éjfélkor a szokásos éjféli frissítés kiviszi.
const RELEASE = { day: '2026-12-31', h: 19, m: 50, branch: 'v0.2' };
const CUTOFF_H = 20;
const afterCutoff = (t) => { const h = hourOf(t || Date.now()); return h >= CUTOFF_H || h < 1; };
const minuteOf = (t) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Budapest', minute: '2-digit' }).format(new Date(t || Date.now())));
const vnum = (v) => String(v || '').split('.').map(Number).reduce((a, x) => a * 1000 + (Number.isFinite(x) ? x : 0), 0);
function parseChangelog(src) {
    const sb = { module: { exports: {} } }; sb.exports = sb.module.exports;
    vm.runInNewContext(String(src), sb, { timeout: 1000 });
    return Array.isArray(sb.module.exports.CHANGELOG) ? sb.module.exports.CHANGELOG : [];
}
// Discord: a csatorna webhookja a szerveren van (DISCORD_WEBHOOK_URL az /etc/survival-go.env fájlban), ide sosem kerül
async function discord(title, entries, footer) {
    const url = process.env.DISCORD_WEBHOOK_URL;
    if (!url || !/^https:\/\/(canary\.|ptb\.)?(discord|discordapp)\.com\/api\/webhooks\//.test(url)) return false;
    let text = '';
    for (const e of entries) {
        const block = `**v${e.v} – ${e.title}**\n${(e.items || []).map(x => '• ' + x).join('\n')}\n\n`;
        if ((text + block).length > 3600) { text += '…és még több: a játékban Menü → Újdonságok.\n'; break; }
        text += block;
    }
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'Survival GO', allowed_mentions: { parse: [] }, embeds: [{ title, description: (text + (footer || '')).trim(), color: 0xc9a24a, url: 'https://survivalgo.hu/' }] }) });
    if (!r.ok) throw new Error('Discord hiba: ' + r.status);
    return true;
}
const FLAG = path.join(__dirname, '.frissit-most');
const MAX_FILES = 300, MAX_BYTES = 25 * 1024 * 1024;

// ---- zip olvasás (tárolt és tömörített fájlok; mappák kihagyva) ----
function readZip(buf) {
    let eocd = -1;
    for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66000); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('Ez nem zip fájl.');
    const count = buf.readUInt16LE(eocd + 10); let p = buf.readUInt32LE(eocd + 16);
    const out = [];
    for (let n = 0; n < count; n++) {
        if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('Sérült zip (központi könyvtár).');
        const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), nlen = buf.readUInt16LE(p + 28), xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32), loc = buf.readUInt32LE(p + 42);
        const name = buf.slice(p + 46, p + 46 + nlen).toString('utf8');
        p += 46 + nlen + xlen + clen;
        if (name.endsWith('/')) continue;
        if (buf.readUInt32LE(loc) !== 0x04034b50) throw new Error('Sérült zip (fájlfejléc).');
        const start = loc + 30 + buf.readUInt16LE(loc + 26) + buf.readUInt16LE(loc + 28), raw = buf.slice(start, start + csize);
        let data;
        if (method === 0) data = raw; else if (method === 8) data = zlib.inflateRawSync(raw); else throw new Error(`Ismeretlen tömörítés: ${name}`);
        out.push({ path: name, data });
    }
    return out;
}

// csak a játék saját fájljai mehetnek fel (semmi rejtett, titkos vagy rendszerfájl)
function badPath(p) {
    if (!p || p.length > 200 || p.startsWith('/') || p.includes('\\') || p.split('/').some(s => !s || s === '.' || s === '..')) return 'hibás útvonal';
    if (p.split('/').some(s => s.startsWith('.'))) return 'rejtett fájl';
    if (/^node_modules\//.test(p)) return 'node_modules';
    if (/(^|\/)(\.env|.*\.pem|.*\.key|id_rsa.*)$/i.test(p)) return 'titkos fájl';
    if (/^__MACOSX\//.test(p)) return 'Mac szemét';
    return '';
}
const gitSha = (data) => crypto.createHash('sha1').update(Buffer.concat([Buffer.from(`blob ${data.length}\0`), data])).digest('hex');

async function gh(method, url, body) {
    const token = process.env.GITHUB_DEPLOY_TOKEN;
    if (!token) throw new Error('Nincs beállítva a GITHUB_DEPLOY_TOKEN a szerveren.');
    const r = await fetch('https://api.github.com/repos/' + REPO + url, {
        method, headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'survival-go-admin', ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`GitHub hiba (${r.status}): ${d.message || 'ismeretlen'}`);
    return d;
}

function setup({ route, audit, io, SettingModel, noTimers }) {
    const getS = async (k) => { try { const d = SettingModel && await SettingModel.findById(k).lean(); return d ? d.value : undefined; } catch (e) { return undefined; } };
    const setS = (k, v) => SettingModel ? SettingModel.updateOne({ _id: k }, { $set: { value: v } }, { upsert: true }).catch(() => { }) : Promise.resolve();
    // a `next` ág: ha még nincs, vagy már be van olvasztva, a main legújabb állapotára állítjuk
    async function ensureNext() {
        const main = await gh('GET', `/git/ref/heads/${BRANCH}`);
        let nx = null; try { nx = await gh('GET', `/git/ref/heads/${NEXT}`); } catch (e) { nx = null; }
        if (!nx) { await gh('POST', '/git/refs', { ref: `refs/heads/${NEXT}`, sha: main.object.sha }); return NEXT; }
        const cmp = await gh('GET', `/compare/${BRANCH}...${NEXT}`);
        if (!cmp.ahead_by && nx.object.sha !== main.object.sha) await gh('PATCH', `/git/refs/heads/${NEXT}`, { sha: main.object.sha, force: true });
        return NEXT;
    }
    async function nextPending() { try { const c = await gh('GET', `/compare/${BRANCH}...${NEXT}`); return c.ahead_by || 0; } catch (e) { return 0; } }
    // ---- időzített feladatok: 20:00 előzetes, hajnali beolvasztás, újraindulás utáni „Frissült” poszt ----
    async function teaser(extra) { // extra: 20:00 után „ma éjfélkor” feltöltve – pótló előzetes (v0.1.242)
        const day = dayKey(Date.now());
        if (!extra) { if (await getS('discordTeaserDay') === day) return;
        await setS('discordTeaserDay', day); }
        const local = require('./public/js/changelog.js').latest;
        const c = await gh('GET', `/contents/public/js/changelog.js?ref=${BRANCH}`);
        const list = parseChangelog(Buffer.from(c.content || '', 'base64').toString('utf8')).filter(e => vnum(e.v) > vnum(local)).reverse();
        if (!list.length) return;
        await discord(extra ? 'Ma éjfélkor érkezik (pótlás)' : 'Ma éjfélkor érkezik', list, '\nA játék éjfél után pár percre újraindul.');
    }
    async function mergeNext() {
        const day = dayKey(Date.now());
        if (await getS('nextMergeDay') === day) return;
        await setS('nextMergeDay', day);
        if (!(await nextPending())) return;
        try { await gh('POST', '/merges', { base: BRANCH, head: NEXT, commit_message: 'A tegnap esti feltöltés (next) a mai csomagba' }); await setS('nextMergeError', null); }
        catch (e) { console.error('next beolvasztás hiba:', e.message); await setS('nextMergeError', e.message); }
    }
    async function mergeRelease() {
        const key = 'releaseMerged_' + RELEASE.branch;
        if (await getS(key)) return;
        await setS(key, Date.now());
        try {
            const c = await gh('GET', `/compare/${BRANCH}...${RELEASE.branch}`);
            if (!c.ahead_by) return;
            await gh('POST', '/merges', { base: BRANCH, head: RELEASE.branch, commit_message: `Kiadás: ${RELEASE.branch} beolvasztva a main ágba` });
            await setS('releaseError', null);
            console.log(`Kiadás: ${RELEASE.branch} beolvasztva a main ágba`);
        } catch (e) { console.error('kiadás beolvasztás hiba:', e.message); await setS('releaseError', e.message); }
    }
    async function announceBoot() {
        const CL = require('./public/js/changelog.js');
        const last = await getS('discordLastV');
        if (!last) return setS('discordLastV', CL.latest);
        if (vnum(CL.latest) <= vnum(last)) return;
        await setS('discordLastV', CL.latest);
        const list = CL.CHANGELOG.filter(e => vnum(e.v) > vnum(last)).reverse();
        if (list.length) await discord('Frissült a játék!', list, '\nHa nyitva van a játék, töltsd újra az oldalt.');
    }
    if (!noTimers && !process.env.SG_NO_TIMERS) {
        setTimeout(() => announceBoot().catch(e => console.error('Discord (frissült) hiba:', e.message)), 90000);
        setInterval(() => {
            const h = hourOf(Date.now()), m = minuteOf();
            if (dayKey(Date.now()) === RELEASE.day && h === RELEASE.h && m >= RELEASE.m && process.env.GITHUB_DEPLOY_TOKEN) mergeRelease().catch(e => console.error('kiadás hiba:', e.message));
            if (h === CUTOFF_H && m < 15 && process.env.GITHUB_DEPLOY_TOKEN) teaser().catch(e => console.error('Discord (előzetes) hiba:', e.message));
            if (h === 1 && m >= 5 && m < 30 && process.env.GITHUB_DEPLOY_TOKEN) mergeNext().catch(e => console.error('next hiba:', e.message));
        }, 60000);
    }

    const pending = new Map(); // id → { t, files, user }
    const owner = (req, res) => { if (req.role !== 'owner') { res.status(403).json({ success: false, message: 'Frissítést csak a tulajdonos tölthet fel.' }); return false; } return true; };

    route('get', '/api/admin/deploy/status', async (req, res) => {
        let head = null;
        if (process.env.GITHUB_DEPLOY_TOKEN && req.role === 'owner') { try { const c = await gh('GET', `/commits/${BRANCH}`); head = { sha: c.sha.slice(0, 7), msg: (c.commit.message || '').split('\n')[0], at: c.commit.committer && c.commit.committer.date }; } catch (e) { head = { error: e.message }; } }
        const next = process.env.GITHUB_DEPLOY_TOKEN && req.role === 'owner' ? await nextPending() : 0;
        res.json({ success: true, owner: req.role === 'owner', token: !!process.env.GITHUB_DEPLOY_TOKEN, repo: REPO, head, nowPending: fs.existsSync(FLAG),
            afterCutoff: afterCutoff(), cutoff: CUTOFF_H, next, nextError: await getS('nextMergeError') || null, discord: !!process.env.DISCORD_WEBHOOK_URL });
    }, 'server');

    route('post', '/api/admin/deploy/preview', async (req, res) => {
        if (!owner(req, res)) return;
        const buf = Buffer.isBuffer(req.body) ? req.body : null;
        if (!buf || !buf.length) return res.status(400).json({ success: false, message: 'Nem érkezett fájl.' });
        if (buf.length > MAX_BYTES) return res.status(400).json({ success: false, message: 'Túl nagy fájl (max. 25 MB).' });
        let files = readZip(buf);
        files = files.filter(f => !/^__MACOSX\//.test(f.path) && !/(^|\/)\.DS_Store$/.test(f.path));
        if (!files.length) return res.status(400).json({ success: false, message: 'A zip üres.' });
        if (files.length > MAX_FILES) return res.status(400).json({ success: false, message: `Túl sok fájl (${files.length}).` });
        // ha mindent egy közös mappába csomagoltak (pl. survival-go/…), azt levesszük
        const tops = new Set(files.map(f => f.path.split('/')[0]));
        if (tops.size === 1 && files.every(f => f.path.includes('/')) && ![...tops][0].match(/^(public|scripts)$/)) files.forEach(f => { f.path = f.path.split('/').slice(1).join('/'); });
        const bad = files.map(f => ({ p: f.path, why: badPath(f.path) })).filter(x => x.why);
        if (bad.length) return res.status(400).json({ success: false, message: 'Nem engedett fájl a zipben: ' + bad.slice(0, 5).map(b => `${b.p} (${b.why})`).join(', ') });
        const tb = afterCutoff() ? await ensureNext() : BRANCH; // v0.1.166: este 8 után a holnapi csomaghoz hasonlítunk
        const tree = await gh('GET', `/git/trees/${tb}?recursive=1`);
        const remote = new Map((tree.tree || []).filter(e => e.type === 'blob').map(e => [e.path, e]));
        const list = files.map(f => { const r = remote.get(f.path); const sha = gitSha(f.data); return { path: f.path, size: f.data.length, status: !r ? 'új' : r.sha === sha ? 'azonos' : 'változott' }; }).sort((a, b) => a.path.localeCompare(b.path));
        const id = crypto.randomBytes(8).toString('hex');
        for (const [k, v] of pending) if (Date.now() - v.t > 30 * 60000) pending.delete(k);
        pending.set(id, { t: Date.now(), files, user: req.admin });
        res.json({ success: true, id, files: list, changed: list.filter(f => f.status !== 'azonos').length, afterCutoff: afterCutoff() });
    }, 'server');

    route('post', '/api/admin/deploy/commit', async (req, res) => {
        if (!owner(req, res)) return;
        const b = req.body || {}, p = pending.get(String(b.id || ''));
        if (!p) return res.status(400).json({ success: false, message: 'Lejárt vagy ismeretlen feltöltés. Töltsd fel újra a zipet.' });
        const message = String(b.message || '').trim().slice(0, 300) || 'Frissítés az admin panelből';
        const tb = !b.now && afterCutoff() ? await ensureNext() : BRANCH; // v0.1.166: este 8 után a holnapi csomagba
        const ref = await gh('GET', `/git/ref/heads/${tb}`), parent = ref.object.sha;
        const base = await gh('GET', `/git/commits/${parent}`);
        const tree = await gh('GET', `/git/trees/${tb}?recursive=1`);
        const remote = new Map((tree.tree || []).filter(e => e.type === 'blob').map(e => [e.path, e]));
        const entries = [];
        for (const f of p.files) {
            const r = remote.get(f.path), sha = gitSha(f.data);
            if (r && r.sha === sha) continue; // nem változott
            const blob = await gh('POST', '/git/blobs', { content: f.data.toString('base64'), encoding: 'base64' });
            entries.push({ path: f.path, mode: r ? r.mode : '100644', type: 'blob', sha: blob.sha });
        }
        if (!entries.length) { pending.delete(b.id); return res.json({ success: true, nothing: true, message: 'Minden fájl azonos a GitHubon lévővel, nincs mit feltölteni.' }); }
        const nt = await gh('POST', '/git/trees', { base_tree: base.tree.sha, tree: entries });
        const commit = await gh('POST', '/git/commits', { message: message + `\n\nFeltöltve az admin panelből (${req.admin}).`, tree: nt.sha, parents: [parent] });
        await gh('PATCH', `/git/refs/heads/${tb}`, { sha: commit.sha, force: false });
        // v0.1.242: „MA ÉJFÉLKOR” – 20:00 után is a mai éjféli frissítéssel megy ki: a holnapi csomagot (a benne várókkal együtt)
        // rögtön a fő ágra tesszük, így nem lesz ütközés a hajnali beolvasztásnál. A 20:00-s Discord-előzetes ilyenkor kimarad.
        let tonightNote = '';
        if (b.tonight && tb === NEXT) {
            try { await gh('PATCH', `/git/refs/heads/${BRANCH}`, { sha: commit.sha, force: false }); tonightNote = 'tonight'; }
            catch (e) { tonightNote = 'fail'; console.error('Ma éjfélkor: a fő ág frissítése nem sikerült:', e.message); }
        }
        if (tonightNote === 'tonight' && hourOf(Date.now()) >= CUTOFF_H) teaser(true).catch(e => console.error('Discord (pótló előzetes) hiba:', e.message));
        pending.delete(b.id);
        audit(req, 'deploy', null, { sha: commit.sha.slice(0, 7), files: entries.length, now: !!b.now, tonight: !!b.tonight, branch: tb });
        let when = 'éjfélkor (20:00-kor Discord-előzetest kap)';
        if (tb === NEXT) when = 'holnap éjfélkor (a holnapi csomagban, holnap 20:00-kor Discord-előzetessel)';
        if (tonightNote === 'tonight') when = hourOf(Date.now()) < 1 ? 'a következő éjféli frissítéskor (a holnapi csomagban várókkal együtt, Discord-előzetes nélkül)' : 'ma éjfélkor (a holnapi csomagban várókkal együtt; a Discordra pótló előzetes megy)';
        if (tonightNote === 'fail') when = 'holnap éjfélkor – a mai éjfélre tétel nem sikerült (a fő ág közben változott), szólj a fejlesztőnek';
        if (b.now) {
            // a játékosok 2 perces figyelmeztetést kapnak, aztán a cron (percenként néz rá) elvégzi a frissítést
            if (io) io.emit('update_notice', { minutes: 2 });
            setTimeout(() => { try { fs.writeFileSync(FLAG, String(Date.now())); } catch (e) { console.error('Frissítés jelző hiba:', e.message); } }, 60000);
            when = 'kb. 2 percen belül';
        }
        res.json({ success: true, sha: commit.sha.slice(0, 7), files: entries.length, message: `Feltöltve a GitHubra (${entries.length} fájl, ${commit.sha.slice(0, 7)}). A játék ${when} frissül.` });
    }, 'server');
}

// v0.1.178: egyszerű Discord-poszt (pl. vörös zóna)
// v0.1.256: a játékbeli események (vörös zóna, boss) külön csatornába mennek: DISCORD_EVENTS_WEBHOOK_URL.
// Ha az nincs beállítva, nem posztolnak (a Fejlesztői naplóba csak a frissítések kerülnek).
async function discordPost(title, text, channel) {
    const url = channel === 'events' ? process.env.DISCORD_EVENTS_WEBHOOK_URL : process.env.DISCORD_WEBHOOK_URL;
    if (!url || !/^https:\/\/(canary\.|ptb\.)?(discord|discordapp)\.com\/api\/webhooks\//.test(url)) return false;
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'Survival GO', allowed_mentions: { parse: [] }, embeds: [{ title: String(title).slice(0, 200), description: String(text).slice(0, 3800), color: 0xb3261e, url: 'https://survivalgo.hu/' }] }) });
    if (!r.ok) throw new Error('Discord hiba: ' + r.status);
    return true;
}
module.exports = { discordPost, setup, readZip, badPath, gitSha, parseChangelog, vnum, afterCutoff };
