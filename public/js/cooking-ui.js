// cooking-ui.js – ÉTELHATÁS jelző (v0.1.92). A hatást a szerver adja (player.foodBuff), ez csak kijelzi.
function foodBuffText(b) {
    const t = [];
    if (b.maxHp) t.push(`+${Math.round(b.maxHp * 100)}% max élet`);
    if (b.regen) t.push(`${Math.round(b.regen * 100)}%-kal gyorsabb gyógyulás`);
    if (b.fatigue) t.push(b.fatigue > 0 ? `${Math.round(b.fatigue * 100)}%-kal lassabb fáradás` : `${Math.round(-b.fatigue * 100)}%-kal gyorsabb fáradás`);
    if (b.nofatigue) t.push('a fáradtság nem gyengít harcban');
    if (b.needs) t.push(b.needs > 0 ? `${Math.round(b.needs * 100)}%-kal lassabb éhezés` : `${Math.round(-b.needs * 100)}%-kal gyorsabb éhezés és szomjazás`);
    if (b.dmg) t.push(b.dmg > 0 ? `+${Math.round(b.dmg * 100)}% sebzés` : `${Math.round(b.dmg * 100)}% sebzés`);
    if (b.night) t.push(`${b.night > 0 ? '+' : ''}${b.night} m éjjeli látás`);
    if (b.dodge) t.push(`+${Math.round(b.dodge * 100)}% kitérés`);
    if (b.calm) t.push(`${Math.round(b.calm * 100)}%-kal ritkábban támad ellenség`);
    if (b.rest) t.push(`${Math.round(-b.rest * 100)}%-kal lassabb pihenés`);
    return t.join(', ');
}
// v0.1.93: a szerhatás (és a mellékhatása) a második címkén
const BUFF_CHIPS = [['food-buff', 'foodBuff'], ['herb-buff', 'herbBuff']];
function renderFoodBuff() {
    if (typeof player === 'undefined' || !SurvivalStats.foodBuff) return;
    let row = 0;
    BUFF_CHIPS.forEach(([id, fn]) => {
        const el = document.getElementById(id); if (!el) return;
        const b = SurvivalStats[fn] && SurvivalStats[fn](player);
        if (!b || (b.phase === 'main' && !foodBuffText(b) && !(b.after))) { el.classList.add('hidden'); return; }
        const min = Math.max(1, Math.ceil((b.until - Date.now()) / 60000));
        el.textContent = `${min} p · ${String(b.name || 'Étel').toUpperCase()}${b.phase === 'after' ? ' (UTÓHATÁS)' : ''}`;
        el.classList.toggle('after', b.phase === 'after');
        el.style.top = `calc(100% + ${30 + row * 22}px)`; row++;
        el.classList.remove('hidden');
    });
    // v0.1.96: függőség (sóvárgás / elvonás) – csak a szintet mutatjuk, a pontos számot nem
    const ac = document.getElementById('addict-chip');
    if (ac) {
        const lv = SurvivalStats.addictionLevel ? SurvivalStats.addictionLevel(player) : null;
        if (!lv) ac.classList.add('hidden');
        else { ac.textContent = lv === 'withdraw' ? 'ELVONÁSI TÜNETEK' : 'SÓVÁRGÁS'; ac.classList.toggle('after', lv === 'withdraw'); ac.style.top = `calc(100% + ${30 + row * 22}px)`; ac.classList.remove('hidden'); }
    }
}
function addictInfo() {
    const lv = SurvivalStats.addictionLevel(player);
    const msg = lv === 'withdraw' ? 'Elvonási tünetek: 20%-kal gyengébben ütsz, lassabban gyógyulsz, gyorsabban fáradsz, és a szerek gyengébben hatnak. Kiút: Keserű elixír, méregtelenítés a kórházban, vagy 1–2 nap szerek nélkül.'
        : 'Sóvárgás: amíg nem hat szer, 10%-kal gyengébben ütsz és gyorsabban fáradsz. Pár nap szerek nélkül elmúlik, a Keserű elixír azonnal segít.';
    if (typeof showToast === 'function') showToast(msg); else logMessage(msg);
}
function foodBuffInfo(fn) {
    const b = SurvivalStats[fn || 'foodBuff'] && SurvivalStats[fn || 'foodBuff'](player);
    if (!b) return;
    if (b.list && b.list.length > 1) { // v0.2: több ételhatás egyszerre
        const msg = b.list.map(x => `${x.name}: ${foodBuffText(x) || 'nincs további hatása'} (még ${Math.max(1, Math.ceil((x.until - Date.now()) / 60000))} p)`).join(' · ');
        if (typeof showToast === 'function') showToast(msg); else logMessage(msg);
        return;
    }
    const what = foodBuffText(b) || 'nincs további hatása';
    const msg = `${b.name}${b.phase === 'after' ? ' utóhatása' : ''}: ${what} (még ${Math.max(1, Math.ceil((b.until - Date.now()) / 60000))} percig)`;
    if (typeof showToast === 'function') showToast(msg); else logMessage(msg);
}
socket.on('player_state', () => setTimeout(renderFoodBuff, 0));
setInterval(renderFoodBuff, 30000);
