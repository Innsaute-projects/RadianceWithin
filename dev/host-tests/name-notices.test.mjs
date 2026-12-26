// The notices of Infamy and Fame under real replies: where they stand, when they go, their switches and the line that opens a page.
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
  const pane = index => page.nameNotice(index, 'infamy'), good = index => page.nameNotice(index, 'fame');
  const all = (of = pane) => page.chat.children.map(row => row.getAttribute('mesid')).filter(index => of(index));
  const done = () => { assert.deepEqual(st.errors, []); st.host.dispose(); };
  return { st, page, visit, pane, good, all, done, says: async text => { await st.userSays('Go on.'); await st.generate('normal', { text }); await settle(); } };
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

test('The fame notice stands under the infamy one and above a quest, each once and with its own switch', async () => {
  const both = tells(fame(THEFT, 'Deed: Saved the children | Among: Royal Knights | Seen as: admired | Weight: major | Source: Petra'), block('Quests_Update', ['Accepted: Wolf hunt | Type: Quest | From: Holt | Goal: Wolves slain 0/3']));
  const { page, all, pane, good, visit, done } = await open(talk(tells(fame(GOOD)), both, PLAIN));
  assert.deepEqual([all(), all(good)], [['3'], ['3']]);
  const html = page.row(3).querySelector('.radiance-notices').innerHTML, places = ['radiance-infamy-notice', 'radiance-fame-notice', 'radiance-quest-notice'].map(name => html.indexOf(name));
  assert.ok(places[0] >= 0 && places[0] < places[1] && places[1] < places[2], String(places));
  assert.match(good(3), /^Due to your recent goodwill, the Royal Knights recognize you as Respected\. Resume your actions, and people will look up to you even more\. The good things you’ve done have caught up with the people\. Open the Fame\/Infamy tab in the extension to view more details\.$/);
  const text = pane(3);
  for (const [key, left] of [['reputation.fameNotices', [['3'], []]], ['reputation.infamyNotices', [[], ['3']]], ['reputation.enabled', [[], []]]]) {
    await visit(state => { state.values[key] = false; });
    assert.deepEqual([all(), all(good)], left, key);
    await visit(state => { state.values[key] = true; });
    assert.deepEqual([all(), all(good)], [['3'], ['3']], key);
  }
  assert.equal(pane(3), text);
  done();
});

test('Who admires you comes from the persona, and the page keeps the same words when it saves', async () => {
  const rumor = n => tells(fame(`Rumor: Tale ${['one', 'two', 'three'][n]} | Among: Arlam villagers | Seen as: admired | Source: a drunk`), block('World_State', ['Loc: Village square, Arlam Village']));
  const { st, all, good, visit, says, done } = await open(talk(tells(fame(GOOD)), rumor(0), rumor(1)));
  st.ctx.powerUserSettings = { persona_description: 'Name: Ari\nGender: Female\nAge: 24' };
  await says(rumor(2));
  assert.deepEqual(all(good), ['3', '5', '7']);
  assert.match(good(7), /^Men offer you winks and adore you\. /);
  await visit(state => { Object.assign(state.values, takenIn(state)); });
  assert.match(good(7), /^Men offer you winks and adore you\. /);
  await visit(state => { state.values['story.pronouns'] = 'he'; });
  assert.match(good(7), /^Men offer you winks and adore you\. /);
  done();
});
