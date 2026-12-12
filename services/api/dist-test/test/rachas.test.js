import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { streakDay } from '@plastesoro/contracts';
import { deposit, expectStatus, scenario, startApi } from './helpers.js';
let api;
let s;
before(async () => {
    api = await startApi();
    s = await scenario(api);
});
after(async () => api?.close());
const today = () => streakDay(new Date());
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** Mediodía en Bogotá del día d. */
const noon = (d) => `${d}T17:00:00.000Z`;
const dep = async (userId, capturedAt, extra = {}) => expectStatus(await api.call('POST', '/deposits', deposit(s.node.id, { userId, weightGrams: 100, capturedAt, ...extra })), 201, `depósito ${capturedAt}`);
test('días consecutivos suman, mismo día no suma y se gana el hito de 3 días', async () => {
    const t = today();
    await dep(s.ana.id, noon(addDays(t, -2)));
    const d2 = await dep(s.ana.id, noon(addDays(t, -1)));
    assert.equal(d2.streak.currentDays, 2);
    assert.deepEqual(d2.streak.newAchievements, []);
    const d3 = await dep(s.ana.id, noon(t));
    assert.equal(d3.streak.currentDays, 3);
    assert.deepEqual(d3.streak.newAchievements, [3]);
    const same = await dep(s.ana.id, `${t}T20:00:00.000Z`);
    assert.equal(same.streak.currentDays, 3);
    assert.deepEqual(same.streak.newAchievements, []);
    // Repetir el mismo depósito (misma idempotencyKey) no cambia nada.
    const e = deposit(s.node.id, { userId: s.ana.id, weightGrams: 100, capturedAt: noon(t) });
    expectStatus(await api.call('POST', '/deposits', e), 201, 'primero');
    expectStatus(await api.call('POST', '/deposits', e), 200, 'repetido');
    const st = expectStatus(await api.call('GET', `/users/${s.ana.id}/streak`), 200, 'racha');
    assert.equal(st.currentDays, 3);
    assert.equal(st.displayedDays, 3);
    assert.equal(st.activeToday, true);
    assert.equal(st.atRisk, false);
    assert.equal(st.nextMilestone.days, 7);
    assert.equal(st.daysToNextMilestone, 4);
    assert.deepEqual(st.achievements.map((a) => a.days), [3]);
    assert.equal(st.bonusCop, 0);
    const cal = expectStatus(await api.call('GET', `/users/${s.ana.id}/streak/calendar?days=3`), 200, 'calendario');
    assert.deepEqual(cal.map((c) => c.day), [addDays(t, -2), addDays(t, -1), t]);
    assert.ok(cal[2].deposits >= 2);
});
test('congelador: 7 días ganan uno y cubre un solo día perdido; en riesgo si hoy no recicla', async () => {
    const t = today();
    for (let i = -9; i <= -3; i++)
        await dep(s.luis.id, noon(addDays(t, i)));
    let st = expectStatus(await api.call('GET', `/users/${s.luis.id}/streak`), 200, 'racha 7');
    assert.equal(st.currentDays, 7);
    assert.equal(st.freezesAvailable, 1);
    const r = await dep(s.luis.id, noon(addDays(t, -1))); // salta t-2
    assert.equal(r.streak.currentDays, 8);
    assert.equal(r.streak.freezesAvailable, 0);
    st = expectStatus(await api.call('GET', `/users/${s.luis.id}/streak`), 200, 'racha 8');
    assert.deepEqual([st.currentDays, st.freezesUsed, st.displayedDays, st.atRisk, st.activeToday], [8, 1, 8, true, false]);
    assert.deepEqual(st.achievements.map((a) => a.days), [3, 7]);
});
test('salto sin congelador reinicia; racha vieja se muestra rota; medianoche en hora de Colombia', async () => {
    const u = expectStatus(await api.call('POST', '/users', { role: 'CITIZEN', fullName: 'Racha rota' }), 201, 'usuario');
    const t = today();
    await dep(u.id, noon(addDays(t, -6)));
    await dep(u.id, noon(addDays(t, -5)));
    const r = await dep(u.id, noon(addDays(t, -3)));
    assert.equal(r.streak.currentDays, 1);
    assert.equal(r.streak.longestDays, 2);
    const st = expectStatus(await api.call('GET', `/users/${u.id}/streak`), 200, 'racha');
    assert.equal(st.currentDays, 1);
    assert.equal(st.displayedDays, 0, 'pasaron 3 días sin actividad: rota aunque no haya depósito nuevo');
    // 23:30 y 00:30 en Bogotá son días distintos (04:30Z y 05:30Z del día siguiente).
    const v = expectStatus(await api.call('POST', '/users', { role: 'CITIZEN', fullName: 'Medianoche' }), 201, 'usuario');
    const d = addDays(t, -30);
    await dep(v.id, `${addDays(d, 1)}T04:30:00.000Z`);
    const m = await dep(v.id, `${addDays(d, 1)}T05:30:00.000Z`);
    assert.equal(m.streak.currentDays, 2);
});
test('ranking por zona, hitos y recálculo de soporte', async () => {
    const lb = expectStatus(await api.call('GET', `/streaks/leaderboard?zoneId=${s.zone.id}&limit=10`), 200, 'ranking');
    assert.deepEqual(lb.map((x) => x.user_id), [s.luis.id, s.ana.id]);
    assert.equal(lb[0].current_days, 8);
    const ms = expectStatus(await api.call('GET', '/streaks/milestones'), 200, 'hitos');
    assert.deepEqual(ms.map((m) => m.days), [3, 7, 14, 30, 60, 100]);
    const rc = expectStatus(await api.call('POST', `/streaks/recompute/${s.ana.id}`), 201, 'recalcular');
    assert.deepEqual(rc.newAchievements, []);
    assert.equal(rc.streak.currentDays, 3);
    // Los logros son append-only.
    await assert.rejects(api.pool.query(`delete from user_streak_achievements where user_id = $1`, [s.ana.id]), /append-only/);
});
//# sourceMappingURL=rachas.test.js.map