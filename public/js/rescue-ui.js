// rescue-ui.js – VÉSZTÁROLÓ (v0.1.91) a Készletben.
// Ami nem fért el (jutalom, láda, ajándék), legfeljebb 5 helyen 12 óráig itt vár. Betenni nem lehet, csak kivenni.
function rescueLeft(until) {
    const ms = Math.max(0, until - Date.now()), h = Math.floor(ms / 3600000), m = Math.floor(ms % 3600000 / 60000);
    return h > 0 ? `${h} ó ${m} p` : `${m} p`;
}
function renderRescueBar() {
    const box = document.getElementById('rescue-bar');
    if (!box || typeof player === 'undefined') return;
    const list = (player.rescue || []).filter(r => r && r.until > Date.now() && itemDatabase[r.key]);
    if (!list.length) { box.classList.add('hidden'); box.innerHTML = ''; return; }
    box.classList.remove('hidden');
    box.innerHTML = `<div class="sg-rsc-head"><span>VÉSZTÁROLÓ</span><span>${list.length} / 5</span></div>
        <div class="sg-tip sg-rsc-note">Ami nem fért el nálad. Koppints rá, és a hátizsákodba kerül. 12 óra után eltűnik.</div>
        <div class="sg-rsc-row">${(player.rescue || []).map((r, i) => {
            const it = itemDatabase[r.key];
            if (!it || r.until <= Date.now()) return '';
            return `<button class="sg-rsc-tile" onclick="rescueTake(${i})" title="${escapeAttr(it.name)}${r.from ? ' – ' + escapeAttr(r.from) : ''}">
                ${tileIconHtml(it)}${r.count > 1 ? `<b>×${r.count}</b>` : ''}<i>${rescueLeft(r.until)}</i></button>`;
        }).join('')}</div>`;
}
function rescueTake(i) { socket.emit('rescue_take', { index: i }); }
socket.on('rescue_result', (d) => {
    if (d && d.message) logMessage(d.message);
    if (d && !d.success && d.message && typeof showToast === 'function') showToast(d.message);
});
socket.on('player_state', () => setTimeout(renderRescueBar, 0));
setInterval(renderRescueBar, 60000);
