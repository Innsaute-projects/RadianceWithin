// What a reply did for the better to what people know of you, and the green notice under it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { admirersOf } from '../extension/ui/infamy.js';
import { renderFameNotice } from '../extension/ui/fame-notice.js';
import { renderInfamyNotice } from '../extension/ui/infamy-notice.js';
import { fameReplyEntries, famePrompt, parseFameReply, projectFame } from '../extension/ui/reputation-tracking.js';

const reply = (...lines) => `She turns.\n<!--<Fame_Update>\n${lines.join('\n')}\n</Fame_Update>-->`;
const entries = replies => replies.flatMap((lines, index) => { const mes = reply(...[lines].flat()); return fameReplyEntries({ mes, send_date: `2026-03-01T09:${String(index).padStart(2, '0')}:00Z` }, parseFameReply(mes), index); });
const view = (replies, options = {}) => projectFame({ audiences: [], records: [] }, entries(replies), { filled: true, playerNames: ['Subaru'], ...options });
const lines = (replies, options) => view(replies, options).turns.map(turn => turn.lines.map(({ kind, good, title }) => `${good ? 'good ' : ''}${title ?? kind}`));
const texts = (replies, options) => view(replies, options).turns.map(turn => [...renderFameNotice(turn).matchAll(/<p[^>]*>([^]*?)<\/p>/g)].map(match => match[1].replace(/<[^>]*>/g, '')));
const seen = (group = 'Arlam villagers', as = 'admired') => ` | Among: ${group} | Seen as: ${as}`;
const deed = (what, group) => `Deed: ${what}${seen(group)} | Weight: major | Source: Petra`;
const rumors = (count, group) => Array.from({ length: count }, (_, n) => `Rumor: Tale no. ${n}${seen(group)} | Source: a drunk`);
const HOME = { placeAt: () => 'Village square, Arlam Village' };

test('admired deeds are told with the title they bring, from Respected on', () => {
  assert.deepEqual(lines([`Deed: Swept a yard${seen()} | Weight: minor | Source: a boy`, deed('Saved the children'), deed('Healed the wounded'), deed('Killed the beast')]),
    [['good deeds'], ['good Respected', 'good deeds'], ['good Celebrated', 'good deeds'], ['good Renowned', 'good deeds']]);
  const said = texts([deed('Saved the children'), [deed('Healed the wounded'), deed('Killed the beast')]]);
  assert.equal(said[0][0], 'Due to your recent goodwill, the Arlam villagers recognize you as Respected. Resume your actions, and people will look up to you even more.');
  assert.equal(said[1][0], 'Due to your recent goodwill, the Arlam villagers recognize you as Renowned. There is hardly anybody left who does not look up to you.');
  assert.deepEqual(lines([[deed('Saved the children')]], { filled: false }), []);
});
test('one pane for each side when a reply did both, each with its own lines', () => {
  const turn = view([[deed('Saved the children'), 'Deed: Burned the mill | Among: Royal Knights | Seen as: condemned | Weight: major | Source: the miller']]).turns[0], green = renderFameNotice(turn), red = renderInfamyNotice(turn);
  assert.match(green, /^<div class="radiance-fame-notice">[^]*Respected/); assert.doesNotMatch(green, /Distrusted|children/);
  assert.match(red, /^<div class="radiance-infamy-notice">[^]*Distrusted/); assert.doesNotMatch(red, /Respected|mill/);
  assert.equal((green.match(/data-nav="reputation"/g) ?? []).length, 1);
  assert.equal(renderFameNotice(null), '');
  assert.equal(renderFameNotice({ key: 'k', lines: [{ kind: 'deeds', say: 0, group: 'x' }] }), '');
});
test('smiles, admirers, children and tea need the people of a place, where the story is', () => {
  const people = rumors(5), at = options => texts(people, options).flat();
  assert.deepEqual(at({ ...HOME, admirers: 'girls' }), ['There is pleasant news surrounding you.', 'The Arlam villagers offer you smiles and waves.', 'Girls shyly avert their gaze from you.', 'Children run ahead of you, laughing in joy.', 'There is pleasant news surrounding you.']);
  assert.deepEqual(at({ ...HOME, admirers: 'men' })[2], 'Men offer you winks and adore you.');
  assert.deepEqual(at(HOME)[2], 'Children run ahead of you, laughing in joy.');
  assert.deepEqual([...new Set(at({ placeAt: () => 'Capital', admirers: 'girls' }))], ['There is pleasant news surrounding you.', 'There is pleasant news surrounding you among the Arlam villagers.']);
  const tie = n => `Known as: Squire ${n} | Type: connection | Organization: Royal Knights${seen()}`;
  assert.deepEqual(texts([tie(1), tie(2), tie(3)], HOME).flat(), ['The Arlam villagers recognize you as an associate of the Royal Knights and exchange good words about you with one another.', 'The Arlam villagers invite you for tea.', 'The Arlam villagers recognize you as an associate of the Royal Knights and exchange good words about you with one another.']);
});
test('public ties: admired, only known, known to the world, or dividing people', () => {
  const tie = (as, group = 'Arlam villagers') => `Known as: Squire | Type: connection | Organization: House Astrea${seen(group, as)}`;
  assert.deepEqual(texts([tie('neutral')], HOME), [['The Arlam villagers recognize you as an associate of House Astrea.']]);
  assert.deepEqual(texts([tie('neutral', 'The public')]), [['The world knows you work for House Astrea.']]);
  assert.deepEqual(lines([tie('divisive')]), []);
  assert.deepEqual(lines([tie('condemned')]), [['tie']]);
  assert.deepEqual(lines([`Known as: Butler | Type: occupation${seen('Arlam villagers', 'neutral')}`]), []);
});
test('a bounty is green when criminals or enemies posted it, red when the law did, and never told of', () => {
  const bounty = more => `Bounty: Dead or alive | Among: Arlam villagers | Amount: 5 gold${more}`;
  for (const more of [' | Issuer: the Black Fang | Side: criminals and enemies', ' | Issuer: Elsa | Side: enemies', ' | Side: criminals', ' | Issuer: the bandits of the pass']) assert.deepEqual(lines([bounty(more)]), [['good bounty']], more);
  for (const more of [' | Issuer: the Watch | Side: lawful', ' | Issuer: the thief-takers\' guild | Side: lawful', ' | Issuer: the elder', '']) assert.deepEqual(lines([bounty(more)]), [['bounty']], more);
  assert.deepEqual(texts([bounty(' | Issuer: Elsa | Side: enemies')]), [['You can feel hostile stares from the shadows.']]);
  assert.equal(view([bounty(' | Issuer: Elsa, Side: enemies')]).records[0].bounty.side, 'enemies');
});
test('who admires you: the Settings page, then the persona, otherwise nobody is named', () => {
  for (const [pronouns, persona, who] of [['he', '', 'girls'], ['she', '', 'men'], ['they', 'Gender: Male', ''], ['', 'Name: Gam\nGender: Male\nAge: 19', 'girls'], ['', 'Sex: Female', 'men'], ['', '[Gender = "female"]', 'men'], ['', 'Pronouns: she/her', 'men'], ['', 'A tall man with grey eyes.', 'girls'], ['', 'A young woman from Lugunica.', 'men'], ['', 'He met a man and a woman.', ''], ['', 'An adventurer.', ''], ['', undefined, ''],
    ['', 'Gender: Female\nAge: 16', ''], ['she', 'She is 17 years old.', ''], ['she', 'A sixteen-year-old mage.', ''], ['she', 'Age: 24', 'men'], ['she', 'A teenage girl.', '']]) assert.equal(admirersOf(pronouns, persona), who, `${pronouns} | ${persona}`);
});
test('who is behind a bounty is asked for only while a notice needs it', () => {
  const known = view([deed('Saved the children')]);
  assert.match(famePrompt(known, { notices: true }), /Bounty: [^\n]*\| Side: lawful, or criminals and enemies/);
  assert.doesNotMatch(famePrompt(known), /Side:/);
});
