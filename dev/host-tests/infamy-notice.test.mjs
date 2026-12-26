// The infamy notice under real replies: where it stands, when it goes, its switch and its line that opens a page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeState } from '../extension/ui/workspace-state.js';
import { fameView, takenIn } from '../extension/ui/reputation.js';
import { boot, tick } from './st-sim.mjs';
import { chatPage } from './st-page.mjs';

const block = (name, lines) => `<${name}>\n${lines.join('\n')}\n</${name}>`;
const tells = (...blocks) => `She looks up.\n<!--\n${blocks.join('\n')}\n-->`;
const fame = (...lines) => block('Fame_Update', lines), PLAIN = 'She waits.';
const THEFT = 'Deed: Robbed the granary | Among: Arlam villagers | Seen as: condemned | Weight: major | Source: the miller saw it';
const RUMOR = 'Rumor: He sold the children | Among: Arlam villagers | Seen as: condemned | Source: a drunk';
const GOOD = 'Deed: Carried the elder home | Among: Arlam villagers | Seen as: admired | Weight: minor | Source: the elder';
const at = n => new Date(Date.parse('2026-03-01T09:00:00Z') + n * 60000).toISOString();
const said = (mes, n) => ({ name: 'Mira', is_user: false, is_system: false, mes, swipe_id: 0, swipes: [mes], swipe_info: [{ send_date: at(n), extra: {} }], send_date: at(n), extra: {} });
const talk = (...replies) => replies.flatMap((mes, n) => [{ name: 'Ari', is_user: true, is_system: false, mes: 'Go on.', send_date: at(n * 2), extra: {} }, said(mes, n * 2 + 1)]);
const settle = () => tick(25);

async function open(chat, values = {}) {
  const page = chatPage(), st = await boot(chat, { page });
  const visit = async change => {
    const bridge = await st.bridge(), state = { ...normalizeState(bridge.load() ?? bridge.fresh(), { strict: false, nativeMode: true }), nativeMode: true, host: { reputation: bridge.readReputation() } };
    change(state);
    bridge.save({ schemaVersion: 3, values: state.values, subtabs: {}, activeTab: 'reputation' });
    bridge.close(); await settle();
  };
  await visit(state => Object.assign(state.values, { 'blockStack.order': ['world', 'inventory', 'quests', 'body', 'bonds', 'chatter'], ...values }));
  const pane = page.infamyNotice;
  const all = () => page.chat.children.map(row => row.getAttribute('mesid')).filter(index => pane(index));
  const done = () => { assert.deepEqual(st.errors, []); st.host.dispose(); };
  return { st, page, visit, pane, all, done, says: async text => { await st.userSays('Go on.'); await st.generate('normal', { text }); await settle(); } };
}

test('It stands below a rival and above a quest, once per reply, and only where people think worse of you', async () => {
  const everything = tells(fame(THEFT, RUMOR), block('Quests_Update', ['Accepted: Wolf hunt | Type: Quest | From: Holt | Goal: Wolves slain 0/3']), block('Rivals_Update', ['Julius Juukulius.New: envious | Cause: declared | Tie: acquaintance | Said: "Next time." | Wants: to win']));
  const { page, all, pane, done } = await open(talk(tells(fame(THEFT)), tells(fame(GOOD)), everything, PLAIN));
  // The first of them writes down what people already knew.
  assert.deepEqual(all(), ['5']);
  const html = page.row(5).querySelector('.radiance-notices').innerHTML, places = ['radiance-rival-notice', 'radiance-infamy-notice', 'radiance-quest-notice'].map(name => html.indexOf(name));
  assert.ok(places[0] >= 0 && places[0] < places[1] && places[1] < places[2], String(places));
  assert.match(pane(5), /^There are bad rumors circling around you\. Open the Fame\/Infamy tab in the extension to view more details\.$/);
  done();
});

test('A new reply brings it, a swipe takes it along, and a deleted reply takes it away', async () => {
  const { st, all, pane, says, done } = await open(talk(tells(fame(GOOD)), PLAIN));
  assert.deepEqual(all(), []);
  await says(tells(fame(THEFT)));
  assert.deepEqual(all(), ['5']);
  assert.match(pane(5), /^Due to your recent choices, the Arlam villagers see you as Distrusted\. Resume your actions, and you may reach a point beyond return\. /);
  await st.generate('swipe', { text: PLAIN }); await settle();
  assert.deepEqual(all(), []);
  done();
});

test('Its switch, and Fame & Infamy itself, turn it off for old replies too', async () => {
  const { all, visit, done } = await open(talk(tells(fame(GOOD)), tells(fame(THEFT))));
  assert.deepEqual(all(), ['3']);
  for (const key of ['reputation.infamyNotices', 'reputation.enabled']) {
    await visit(state => { state.values[key] = false; });
    assert.deepEqual(all(), [], key);
    await visit(state => { state.values[key] = true; });
    assert.deepEqual(all(), ['3'], key);
  }
  done();
});

test('What you change on the page takes nothing away from the replies before it', async () => {
  const { all, pane, visit, says, done } = await open(talk(tells(fame(GOOD)), tells(fame(THEFT))));
  const before = pane(3);
  await visit(state => { Object.assign(state.values, takenIn(state)); assert.equal(fameView(state).turns.length, 1); });
  assert.deepEqual(all(), ['3']);
  assert.equal(pane(3), before);
  await says(tells(fame('Spread: Robbed the granary -> Royal Knights (a courier)')));
  assert.deepEqual(all(), ['3', '5']);
  assert.match(pane(5), /the Royal Knights see you as Distrusted/);
  done();
});
