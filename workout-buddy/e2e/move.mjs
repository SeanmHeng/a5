// Moving and swapping this week's workouts against real IndexedDB. See harness.mjs.
import {
  browse,
  check,
  click,
  fill,
  go,
  overflow,
  run,
  sleep,
  store,
  text,
  wipe,
} from './harness.mjs';

const choose = async (day, label) => {
  await run(
    `(() => { const s = document.querySelector('#day-${day}'); s.selectedIndex = [...s.options].findIndex(o => o.textContent.trim() === ${JSON.stringify(label)}); s.dispatchEvent(new Event('change', {bubbles:true})); })()`,
  );
  await sleep(100);
};
const rows = () =>
  run(
    '[...document.querySelectorAll(".this-week li")].map(li => li.innerText.replace(/\\s+/g, " ").trim())',
  );
const iso = (offset) =>
  run(
    `(() => { const d = new Date(); d.setDate(d.getDate() + ${offset}); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })()`,
  );

await browse(async () => {
  await wipe();
  await go('/setup');
  await run('document.querySelectorAll("input[name=buddy]")[0].click()');
  await run('document.querySelectorAll("input[name=unit]")[0].click()');
  await click('Add preset', 200);
  await fill('#preset-name', 'Upper');
  await click('Add exercise', 150);
  await fill('input.name', 'Bench press');
  await fill('input.sets', '3');
  for (let d = 0; d < 7; d++) await choose(d, 'Upper');
  await click('Save and start', 1200);

  const weekday = await run('(new Date().getDay() + 6) % 7');
  await go('/planner');
  const before = await rows();
  check('this week lists seven days', before.length === 7, JSON.stringify(before));

  if (weekday === 6) {
    check(
      'on Sunday there is nowhere to go, and it says why',
      before[6].includes("Can't move: No open day left this week"),
      before[6],
    );
    return;
  }
  const tomorrow = await iso(1);
  await run(
    `(() => { const s = document.querySelectorAll('.this-week li')[${weekday}].querySelector('select'); s.value = ${JSON.stringify(tomorrow)}; s.dispatchEvent(new Event('change', {bubbles:true})); document.querySelectorAll('.this-week li')[${weekday}].querySelector('button').click(); })()`,
  );
  await sleep(800);
  check('confirms the swap', (await text()).includes('Swapped Upper and Upper.'), await text());
  const missions = await store('missions');
  const pairs = missions.map((m) => [m.scheduledDate, m.dueDate]).sort();
  const today = await iso(0);
  check(
    'swap stores both missions, each with its own template day',
    JSON.stringify(pairs) ===
      JSON.stringify(
        [
          [today, tomorrow],
          [tomorrow, today],
        ].sort(),
      ),
    JSON.stringify(pairs),
  );
  const after = await rows();
  check(
    'both days are marked at once',
    after[weekday].includes('moved from') && after[weekday + 1].includes('moved from'),
    JSON.stringify(after),
  );

  // Today's mission is now the one that belongs to tomorrow's template day.
  await go('/today');
  await click('Embark on mission', 1500);
  const active = (await store('missions')).find((m) => m.status === 'active');
  check(
    'Embark starts the mission due today',
    active?.scheduledDate === tomorrow && active.dueDate === today,
    JSON.stringify(active),
  );

  await go('/planner');
  check(
    'a started workout stays put',
    (await rows())[weekday].includes("Can't move: Started"),
    (await rows())[weekday],
  );
  check('no sideways scroll at 360px', (await overflow()) <= 0);
});
