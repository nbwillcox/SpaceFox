// The autopilot flies whole stages with no picture and no sound: proves the rules still work from launch to boss.
//   node tools/botrun.mjs [stage ids...]
import { loadGame } from './load.mjs';
const G = loadGame(), g = G.game, ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(G.campaign.STAGES); let bad = 0;
for (const id of ids) {
  let done = null; g.reset(false, id, G.campaign.newRun('easy', id)); g.run.retries = 9; g.retries = 9; g.bot = true; g.onClear = (r) => { done = r; }; let t = 0, max = 0; const T = performance.now();
  while (!done && t < 60 * 8 && !g.over) { g.update(1 / 120); t += 1 / 120; max = Math.max(max, g.ents.length + g.shots.length + g.eshots.length); if (!Number.isFinite(g.ship.x + g.score + g.dist)) { console.log('NaN in', id); break; } }
  const ok = !!done; if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', id.padEnd(4), g.stage.name.padEnd(17), ok ? `cleared in ${Math.round(t)} s, medal ${done.medal}, kills ${done.kills}/${done.spawned}, hits taken ${done.hitsTaken}` : `stopped at ${Math.round(g.dist)} of ${g.stage.bossAt}, over=${g.over}`, `(${max} objects at most, ${Math.round(performance.now() - T)} ms)`);
}
process.exit(bad ? 1 : 0);
