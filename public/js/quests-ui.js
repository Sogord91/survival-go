// quests-ui.js
// NAPI ÉS HETI KÜLDETÉSEK – kliens oldal (v0.1.20). A lista a player_state "quests" mezőjében jön,
// a haladást és a jutalmat a szerver számolja (js/quests.js). Ez csak megjeleníti, és a cserét kéri.

// v0.1.91: a kész küldetés jutalmát kézzel kell átvenni
function questClaimBtn(scope, index, bonus) {
    return `<button class="sg-claim" onclick="questClaim('${scope}', ${index}, ${bonus ? 'true' : 'false'})">Átveszem</button>`;
}
function questRowHtml(q, index, canReroll, scope) {
    const d = SurvivalQuests.describe(q);
    const pct = Math.round(Math.min(1, q.progress / q.target) * 100);
    const reroll = canReroll && !q.done
        ? `<button class="sg-qs-swap" onclick="questReroll(${index})" title="Csere (naponta 1×)">⟳ CSERE</button>` : '';
    const toClaim = q.done && q.claimed === false;
    return `<div class="sg-q-step sg-qs${q.done && !toClaim ? ' done' : ''}${toClaim ? ' ready' : ''}${d.move ? ' move' : ''}">
        <span class="sg-q-check ${d.need ? 'cat-event' : d.move ? 'cat-move' : 'cat-item'}">${q.done ? '✓' : d.icon}</span>
        <div style="flex:1;min-width:0"><div class="sg-q-t">${escapeAttr(d.title)}</div>
            ${q.done ? '' : `<div class="sg-q-h">${escapeAttr(d.hint)}</div>`}
            ${toClaim ? '' : `<div class="sg-qs-bar"><i style="width:${pct}%"></i><span>${SurvivalQuests.progressText(q)}</span></div>`}
            ${reroll}</div>
        <span class="sg-q-xp">+${d.xp} XP<br>+${ftx(d.money)}${toClaim ? `<br>${questClaimBtn(scope, index, false)}` : ''}</span></div>`;
}

function questsCardHtml() {
    const q = player && player.quests;
    if (!q || !Array.isArray(q.daily)) return '';
    const dDone = q.daily.filter(x => x.done).length, wDone = q.weekly.filter(x => x.done).length;
    const B = SurvivalQuests;
    let html = `<div class="sg-q-head"><span>NAPI KÜLDETÉSEK</span><span>${dDone} / ${q.daily.length}</span></div>`;
    const open = SurvivalQuests.claimables ? SurvivalQuests.claimables(q).length : 0;
    if (open > 1) html += `<div class="sg-claim-all">${open} jutalom vár átvételre <button class="sg-claim" onclick="questClaimAll()">Mindet átveszem</button></div>`;
    html += q.daily.map((x, i) => questRowHtml(x, i, !q.rerolled, 'daily')).join('');
    html += bonusRowHtml(q.dailyBonus, q.dailyBonusClaimed, 'daily', `Mind a ${q.daily.length} kész: +${B.DAILY_BONUS.xp} XP, +${ftx(B.DAILY_BONUS.money)}`);
    html += `<div class="sg-q-head" style="margin-top:12px"><span>HETI KÜLDETÉSEK</span><span>${wDone} / ${q.weekly.length} · hétfőn új</span></div>`;
    html += q.weekly.map((x, i) => questRowHtml(x, i, false, 'weekly')).join('');
    if (q.towns && q.towns.length && q.weekly.some(x => x.kind === 'w_towns')) html += `<div class="sg-q-h" style="margin:4px 2px">Ahol a héten jártál: ${q.towns.map(escapeAttr).join(', ')}</div>`;
    html += bonusRowHtml(q.weeklyBonus, q.weeklyBonusClaimed, 'weekly', `Mind a ${q.weekly.length} kész: +${B.WEEKLY_BONUS.xp} XP, +${ftx(B.WEEKLY_BONUS.money)}`);
    html += `<div class="sg-q-h" style="margin:6px 2px 12px">🧭 Felfedező bónusz: minden új terület, ahol még nem jártál, +${B.EXPLORE_XP} XP. Eddig ${q.explored || 0} területet jártál be.</div>`;
    return html;
}

function bonusRowHtml(got, claimed, scope, text) {
    const toClaim = got && claimed === false;
    return `<div class="sg-qs-bonus${got && !toClaim ? ' got' : ''}${toClaim ? ' ready' : ''}">${got ? '✓ ' : '🏆 '}${text}${toClaim ? ` ${questClaimBtn(scope, 0, true)}` : ''}</div>`;
}
function questClaim(scope, index, bonus) { socket.emit('quest_claim', { scope, index, bonus }); }
function questClaimAll() { socket.emit('quest_claim', { all: true }); }
function questReroll(index) { socket.emit('quest_reroll', { index }); }
socket.on('quest_result', (d) => {
    if (d && d.message) logMessage((d.success ? '' : '⚠️ ') + d.message);
    if (d && !d.success && typeof showToast === 'function') showToast(d.message);
    if (typeof renderQuestModal === 'function' && !document.getElementById('quest-modal').classList.contains('hidden')) renderQuestModal();
    if (typeof updateQuestBadge === 'function') updateQuestBadge();
});
