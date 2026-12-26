// What one reply did for the worse to what people know of you, for the notice under it
// (ui/infamy-notice.js): a new title, deeds that got around, bad rumors, a bounty, a tie people
// condemn. It is found by comparing the records of Fame & Infamy before and after the reply, so the
// story is asked for nothing about it. What people admire, and what divides them, is no news here.
// Pure: no DOM, no host. reputation-tracking.js projects the records and calls it.
import { INFAMY_TITLES, deedInfamy, infamyRank } from './reputation-model.js';

export const INFAMY_KINDS = Object.freeze(['title', 'deeds', 'rumors', 'bounty', 'tie']);
// The first title with a notice; one small misdeed is no reason for one.
const FIRST_RANK = INFAMY_TITLES.indexOf('Distrusted');
const TURNS_MAX = 40, LINES_MAX = 12, NAME_MAX = 120;

// ------------------------------------------------------------------ names --
const FOLK = /^(?:people|folks?|residents?|citizens?|villagers?|townsfolk|townspeople|townsmen|inhabitants|locals|commoners|peasants|farmers|merchants|traders|vendors|shopkeepers|guests|patrons|knights|guards|guardsmen|watchmen|soldiers|sailors|mercenaries|adventurers|hunters|bandits|thieves|nobles|nobility|clergy|priests|monks|mages|students|teachers|servants|maids|workers|estate workers|refugees|travell?ers|onlookers|bystanders|witnesses|elders|children|members|worshippers|cultists)$/i;
// Names that need "the" before them: the Adventurers' Guild, the capital.
const NEEDS_THE = /\b(?:guild|order|watch|church|cult|clan|faction|army|company|court|council|crew|gang|syndicate|academy|school|police|agency|union|party|camp|corps|temple|tribe|militia|household|staff|family|slums?|market|district|quarter|empire|kingdom|capital|public)$/i;
// "Emilia's camp" is somebody's own; "Witch's Cult" and "Adventurers' Guild" are what they are called.
const OWNED = /^(?!(?:witch|king|queen|knight|merchant|thief|hunter|lord|emperor|dragon|adventurer|sinner|god|devil|demon)['’]s\b)\S+['’]s\s/i;
const withThe = name => /^the\s/i.test(name) ? `the ${name.slice(4)}` : NEEDS_THE.test(name) && !OWNED.test(name) && !/^house\s/i.test(name) ? `the ${name}` : name;
// A group inside a sentence, always more than one person: "the Arlam villagers", "the people of Arlam Village".
export function peopleOf(name) {
  if (/^the public$/i.test(name)) return 'people everywhere';
  const plain = name.replace(/^the\s+/i, ''), head = plain.split(/\s+(?:of|at|in|on|from|near|around|who|that)\s/i)[0], last = head.split(/\s+/).at(-1);
  if (!FOLK.test(last)) return `the people of ${withThe(name)}`;
  return OWNED.test(plain) ? plain : `the ${head === last ? plain.charAt(0).toLowerCase() + plain.slice(1) : plain}`;
}

// ------------------------------------------------------------- comparing --
// Which notice a record can cause. An unknown doer, or a masked one, is not known to be you.
function badKind(record) {
  if (record.attribution !== 'identified') return '';
  if (record.kind === 'bounty') return record.bounty.status === 'active' && record.certainty === 'confirmed' && record.impact !== 'positive' ? 'bounty' : '';
  if (record.impact !== 'negative' || record.certainty === 'debunked') return '';
  return record.kind === 'profile' ? 'tie' : record.certainty === 'confirmed' ? 'deeds' : 'rumors';
}
// What is known at one moment, small enough to take before and after each reply.
export function infamyNow(records) {
  const scores = new Map(), bad = new Map();
  for (const record of records) {
    const score = deedInfamy(record), kind = badKind(record);
    if (score) for (const id of record.audienceIds) scores.set(id, (scores.get(id) ?? 0) + score);
    if (kind) bad.set(record.id, { kind, reached: [...record.audienceIds], organization: record.profile?.organization ?? '' });
  }
  return { scores, bad };
}
// What changed for the worse from one moment to a later one, line by line; [] for nothing.
// audiences: the groups. isHere(group): whether the story is where that group is.
export function infamyLines(before, after, audiences, isHere = () => false) {
  const lines = [], groups = new Map(audiences.map(item => [item.id, item]));
  for (const [id, score] of after.scores) {
    const rank = infamyRank(score);
    if (rank >= FIRST_RANK && rank > infamyRank(before.scores.get(id) ?? 0) && groups.has(id)) lines.push({ kind: 'title', group: peopleOf(groups.get(id).name), title: INFAMY_TITLES[rank] });
  }
  const heard = { deeds: new Set(), rumors: new Set(), bounty: new Set() };
  for (const [id, { kind, reached, organization }] of after.bad) {
    const known = before.bad.get(id);
    // Somebody doubting a deed that was certain is no new rumor.
    if (kind === 'rumors' && known?.kind === 'deeds') continue;
    const fresh = reached.filter(group => groups.has(group) && !(known?.kind === kind && known.reached.includes(group)));
    if (!fresh.length) continue;
    if (kind !== 'tie') { for (const group of fresh) heard[kind].add(group); continue; }
    // Without an organization there is nothing to call you a member of.
    if (organization) lines.push({ kind, group: peopleOf(groups.get(fresh.find(group => isHere(groups.get(group))) ?? fresh[0]).name), organization: withThe(organization), ...(isWide(fresh, groups) ? { wide: true } : {}) });
  }
  for (const [kind, ids] of Object.entries(heard)) if (ids.size) {
    const here = [...ids].map(id => groups.get(id)).find(isHere);
    lines.push({ kind, ...(here ? { group: peopleOf(here.name), here: true } : {}), ...(isWide([...ids], groups) ? { wide: true } : {}) });
  }
  return lines.sort((a, b) => INFAMY_KINDS.indexOf(a.kind) - INFAMY_KINDS.indexOf(b.kind)).slice(0, LINES_MAX);
}
const isWide = (ids, groups) => ids.length > 2 || ids.some(id => /^the public$/i.test(groups.get(id).name));

// ---------------------------------------------------------------- keeping --
// Once a reply is taken into the stored records it is no longer compared, so its lines are kept, by the reply's key.
const isRecord = value => !!value && typeof value === 'object' && !Array.isArray(value);
const short = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX) : '';
export function normalizeTurns(value, isKey = () => true) {
  const turns = [];
  for (const turn of Array.isArray(value) ? value : []) {
    if (!isRecord(turn) || typeof turn.key !== 'string' || !isKey(turn.key) || !Array.isArray(turn.lines)) continue;
    const lines = turn.lines.filter(line => isRecord(line) && INFAMY_KINDS.includes(line.kind)).slice(0, LINES_MAX).map(({ kind, group, title, organization, here, wide }) => ({
      kind, ...(short(group) ? { group: short(group) } : {}), ...(INFAMY_TITLES.includes(title) ? { title } : {}), ...(short(organization) ? { organization: short(organization) } : {}),
      ...(here === true ? { here } : {}), ...(wide === true ? { wide } : {}) }))
      .filter(line => line.kind === 'title' ? line.group && line.title : line.kind === 'tie' ? line.group && line.organization : true);
    if (lines.length) turns.push({ key: turn.key, lines });
  }
  return turns.slice(-TURNS_MAX);
}
