// What a reply did for the worse to what people know of you, and the notice under it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { peopleOf, normalizeTurns } from '../extension/ui/infamy.js';
import { renderInfamyNotice } from '../extension/ui/infamy-notice.js';
import { fameReplyEntries, fameValues, famePrompt, parseFameReply, projectFame } from '../extension/ui/reputation-tracking.js';

const reply = (...lines) => `She turns.\n<!--<Fame_Update>\n${lines.join('\n')}\n</Fame_Update>-->`;
const entries = replies => replies.flatMap((lines, index) => { const mes = reply(...[lines].flat()); return fameReplyEntries({ mes, send_date: `2026-03-01T09:0${index}:00Z` }, parseFameReply(mes), index); });
const view = (replies, options = {}) => projectFame({ audiences: [], records: [] }, entries(replies), { filled: true, playerNames: ['Subaru'], ...options });
const lines = (replies, options) => view(replies, options).turns.map(turn => turn.lines);
const THEFT = 'Deed: Robbed the granary | Among: Arlam villagers | Seen as: condemned | Weight: major | Source: the miller saw it';
const FIRE = 'Deed: Burned the mill down | Among: Arlam villagers | Seen as: condemned | Weight: major | Source: the miller saw it';

test('a condemned deed is told, with the title it brings, and a second one only when the title rises', () => {
  assert.deepEqual(lines([THEFT, FIRE, 'Deed: Kicked a dog | Among: Arlam villagers | Seen as: condemned | Weight: minor | Source: a boy']), [
    [{ kind: 'title', group: 'the Arlam villagers', title: 'Distrusted' }, { kind: 'deeds' }],
    [{ kind: 'title', group: 'the Arlam villagers', title: 'Notorious' }, { kind: 'deeds' }],
    [{ kind: 'deeds' }]]);
});
test('one small misdeed brings no title, and what is admired, divisive or neutral no notice', () => {
  assert.deepEqual(lines([['Deed: Kicked a dog | Among: Arlam villagers | Seen as: condemned | Weight: minor | Source: a boy']]).flat().map(line => line.kind), ['deeds']);
  assert.deepEqual(lines([['Deed: Saved a child | Among: Arlam villagers | Seen as: admired | Weight: major | Source: Petra', 'Rumor: He talks to spirits | Among: Arlam villagers | Seen as: divisive', 'Known as: Butler | Type: occupation | Among: Arlam villagers | Seen as: neutral']]), []);
});
test('the reply that writes down what people already knew has no notice', () => {
  const all = [THEFT, 'Bounty: Wanted for theft | Among: Arlam villagers | Amount: 50 silver | Issuer: the elder'];
  assert.deepEqual(lines([all], { filled: false }), []);
  // Something of it may have happened just then, and says so.
  assert.deepEqual(lines([[...all, `${FIRE} | New: yes`]], { filled: false }), [[{ kind: 'title', group: 'the Arlam villagers', title: 'Notorious' }, { kind: 'deeds' }]]);
  assert.deepEqual(lines([[THEFT, `Known as: Butler | Among: Arlam villagers | Seen as: neutral | New: yes`]], { filled: false }), []);
  assert.deepEqual(lines([all, FIRE], { filled: false }).map(turn => turn.map(line => line.kind)), [['title', 'deeds']]);
});
test('rumors, bounties and ties, and word that reaches another group', () => {
  const rumor = 'Rumor: He sold the children | Among: Arlam villagers | Seen as: condemned | Source: a drunk';
  assert.deepEqual(lines([rumor, 'Spread: He sold the children -> Royal Knights (a courier)']).map(turn => turn.map(line => line.kind)), [['rumors'], ['rumors']]);
  assert.deepEqual(lines([rumor, 'Confirmed: He sold the children (a guard found them)'])[1].map(line => line.kind), ['deeds']);
  assert.deepEqual(lines([rumor, 'Disputed: He sold the children (they are home)', 'Debunked: He sold the children (they are home)']).length, 1);
  assert.deepEqual(lines([THEFT, 'Disputed: Robbed the granary (he was away)']).length, 1);
  assert.deepEqual(lines(['Bounty: Wanted for theft | Among: Arlam villagers | Amount: 50 silver | Issuer: the elder', 'Changed: Wanted for theft | Amount: 80 silver | Why: more was missing', 'Closed: Wanted for theft | Status: withdrawn']).map(turn => turn.map(line => line.kind)), [['bounty']]);
  assert.deepEqual(lines(['Known as: Acolyte | Type: connection | Organization: Witch\'s Cult | Among: Arlam villagers | Seen as: condemned | About: Seen at their fire']), [[{ kind: 'tie', group: 'the Arlam villagers', organization: 'the Witch\'s Cult' }]]);
  assert.deepEqual(lines(['Known as: Member of the Witch\'s Cult | Type: connection | Among: Arlam villagers | Seen as: condemned'])[0][0].organization, 'the Witch\'s Cult');
  assert.deepEqual(lines(['Known as: Cheat | Type: occupation | Organization: none | Among: Arlam villagers | Seen as: condemned']), []);
});
test('somebody masked is not known to be you', () => {
  assert.deepEqual(lines([['Deed: Robbed the bank | Among: Arlam villagers | Seen as: condemned | Doer: unknown, masked', 'Bounty: Wanted, the masked thief | Among: Arlam villagers | Amount: 50 silver | Doer: unknown']]), []);
});
test('lines about the people around you need them to be there', () => {
  const rumor = 'Rumor: He sold the children | Among: Arlam villagers | Seen as: condemned | Source: a drunk';
  const said = placeAt => renderInfamyNotice(view([rumor], { placeAt }).turns[0]);
  assert.match(said(() => 'Village square, Arlam Village, Mathers Domain'), /<b>The Arlam villagers<\/b> are looking away from you and whispering between each other\./);
  for (const place of ['Loot House, Slums, Capital', '']) assert.match(said(() => place), /There are bad rumors circling around you\./);
  const bounty = place => Array.from({ length: 12 }, (_, n) => renderInfamyNotice({ key: `f${n}`, lines: view(['Bounty: Wanted | Among: Arlam villagers | Amount: 5 silver'], { placeAt: () => place }).turns[0].lines }).match(/<p>([^<]*)<\/p>/)[1]);
  assert.deepEqual([...new Set(bounty('Capital'))], ['You have a strange feeling of being followed.']);
  assert.ok(new Set(bounty('Arlam Village')).size > 1);
});
test('the pane: title first, one ending, nothing told of a bounty or a deed', () => {
  const turn = view([[THEFT, FIRE, 'Deed: Struck the elder | Among: Arlam villagers | Seen as: condemned | Weight: major | Source: his wife', 'Bounty: Wanted for theft | Among: Arlam villagers | Amount: 50 silver | Issuer: the elder']]).turns[0], html = renderInfamyNotice(turn);
  assert.match(html, /^<div class="radiance-infamy-notice">.*?<p class="is-title">Due to your recent choices, <b>the Arlam villagers<\/b> see you as <strong>Widely condemned<\/strong>\. You have reached a point beyond return\.<\/p>/);
  assert.doesNotMatch(html, /granary|silver|elder|Wanted|title="/);
  assert.equal((html.match(/data-nav="reputation"/g) ?? []).length, 1);
  assert.match(renderInfamyNotice(view([THEFT]).turns[0]), /see you as <strong>Distrusted<\/strong>\. Resume your actions, and you may reach a point beyond return\./);
  const two = view([[THEFT, 'Spread: Robbed the granary -> Royal Knights (a courier)']]).turns[0];
  assert.match(renderInfamyNotice(two), /<b>the Arlam villagers<\/b> and <b>the Royal Knights<\/b> see you as <strong>Distrusted/);
  assert.equal(renderInfamyNotice(null), '');
  assert.match(renderInfamyNotice({ key: 'k', lines: [{ kind: 'tie', group: 'the <i>x</i>', organization: '<b>y' }] }), /The &lt;i&gt;x&lt;\/i&gt;<\/b> recognize you as a member of <b>&lt;b&gt;y/);
});
test('taken into the records, a reply keeps its lines, and they are cleaned', () => {
  const list = entries([THEFT, FIRE]), first = projectFame({ audiences: [], records: [] }, list, { filled: true }), kept = JSON.parse(JSON.stringify(fameValues(first)));
  const later = projectFame({ audiences: kept['reputation.audiences'], records: kept['reputation.records'] }, list, { filled: true, absorbed: list.map(item => item.key), turns: kept['reputation.turns'] });
  assert.deepEqual(later.turns.map(renderInfamyNotice), first.turns.map(renderInfamyNotice));
  assert.deepEqual(normalizeTurns([null, { key: 'a' }, { key: 'b', lines: [{ kind: 'title', group: 'x', title: 'King' }, { kind: 'joke' }] }, { key: 'c', lines: [{ kind: 'deeds', extra: 1 }] }]), [{ key: 'c', lines: [{ kind: 'deeds' }] }]);
  assert.equal(normalizeTurns(Array.from({ length: 90 }, (_, n) => ({ key: `k${n}`, lines: [{ kind: 'deeds' }] }))).length, 40);
});
test('groups inside a sentence', () => {
  for (const [name, said] of [['Arlam Village', 'the people of Arlam Village'], ['Arlam villagers', 'the Arlam villagers'], ['The public', 'people everywhere'], ['Residents of the capital', 'the residents of the capital'], ['Adventurers’ Guild', 'the people of the Adventurers’ Guild'], ['Royal capital', 'the people of the Royal capital'],
    ['Emilia’s camp', 'the people of Emilia’s camp'], ['House Astrea', 'the people of House Astrea'], ['Roswaal Mansion household', 'the people of the Roswaal Mansion household'], ['The Watch', 'the people of the Watch'], ['Royal Knights', 'the Royal Knights'], ['People at Loot House', 'the people at Loot House']]) assert.equal(peopleOf(name), said);
});
test('the organization and the view of a tie are asked for only while the notices need them', () => {
  const known = view([THEFT]);
  assert.match(famePrompt(known, { notices: true }), /Known as: role or tie \| Type: [^|]+\| Organization: its name, if any \| Among: [^|]+\| Seen as: /);
  assert.doesNotMatch(famePrompt(known), /Organization/);
  const first = { audiences: [], records: [], started: false };
  assert.match(famePrompt(first, { notices: true }), /\| New: yes at its end when/);
  assert.doesNotMatch(famePrompt(first), /New: yes/);
});
