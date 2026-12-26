// What one reply did to what people know of you, for the notices under it: the red one for Infamy
// (ui/infamy-notice.js) and the green one for Fame (ui/fame-notice.js). A new title, deeds that got
// around, rumors, a bounty, a public tie. It is found by comparing the records of Fame & Infamy
// before and after the reply, so nothing about it is asked for or kept twice. What divides people
// brings no line of its own.
// Pure: no DOM, no host. reputation-tracking.js projects the records and calls it.
import { FAME_TITLES, INFAMY_TITLES, deedFame, deedInfamy, titleRank } from './reputation-model.js';

export const TURN_KINDS = Object.freeze(['title', 'deeds', 'rumors', 'bounty', 'tie']);
// The first title with a notice, on both sides; one small deed is no reason for one.
const FIRST_RANK = 2;
const TURNS_MAX = 40, LINES_MAX = 16, NAME_MAX = 120;

// ------------------------------------------------------------------- lines --
// Every wording, and what it needs. here: the people it speaks of are where the story is. place: they
// are people of a place, not an order or a circle. wide: the public knows, or three groups and more.
// girls, men: who admires you. warm: the tie is admired, not only known. {who} is the group, {org} the
// organization. The lines have an order of their own, so a saved one keeps its number: add at the end.
export const SAYINGS = Object.freeze({
  deeds: [['Word among the people spreads about the things you’ve done.'], ['News about your recent course of action has caught up with the people.'], ['Conversations stop when you come near.', 'here'], ['The world knows what you did.', 'wide']],
  rumors: [['There are bad rumors circling around you.', 'away'], ['{who} are looking away from you and whispering between each other.', 'here'], ['There are bad rumors about you circling among {who}.', 'away']],
  bounty: [['You have a strange feeling of being followed.'], ['You feel people staring at you with odd intents.', 'here'], ['You feel like you’re being watched.'], ['A stranger looks at your face a moment too long.', 'here']],
  tie: [['{who} recognize you as a member of {org}.', 'narrow'], ['The world now brands you as an associate of {org}.', 'wide']],
  goodDeeds: [['The good things you’ve done have caught up with the people.'], ['Good news about you spreads like wildfire.'], ['The world seems better today.']],
  goodRumors: [['There is pleasant news surrounding you.'], ['{who} offer you smiles and waves.', 'here place'], ['Girls shyly avert their gaze from you.', 'here place girls'], ['Men offer you winks and adore you.', 'here place men'], ['Children run ahead of you, laughing in joy.', 'here place'], ['There is pleasant news surrounding you among {who}.', 'away']],
  goodBounty: [['You can feel hostile stares from the shadows.'], ['Shady figures look at you before going about their business.'], ['You feel like someone is watching your every move.']],
  goodTie: [['{who} recognize you as an associate of {org} and exchange good words about you with one another.', 'warm'], ['{who} invite you for tea.', 'warm here place'], ['The world knows you work for {org}.', 'wide'], ['{who} recognize you as an associate of {org}.', 'known narrow']],
});
export const sayingsOf = ({ kind, good }) => SAYINGS[good ? `good${kind[0].toUpperCase()}${kind.slice(1)}` : kind] ?? null;
// The next wording that fits after the one said last, so none comes twice in a row while another fits.
function nextSaying(line, has, last) {
  const all = sayingsOf(line), fits = all.map((_, index) => index).filter(index => (all[index][1] ?? '').split(' ').every(need => !need || has.has(need)));
  return fits.find(index => index > last) ?? fits[0];
}

// ------------------------------------------------------------------ names --
const FOLK = /^(?:people|folks?|residents?|citizens?|villagers?|townsfolk|townspeople|townsmen|inhabitants|locals|commoners|peasants|farmers|merchants|traders|vendors|shopkeepers|guests|patrons|knights|guards|guardsmen|watchmen|soldiers|sailors|mercenaries|adventurers|hunters|bandits|thieves|nobles|nobility|clergy|priests|monks|mages|students|teachers|servants|maids|workers|estate workers|refugees|travell?ers|onlookers|bystanders|witnesses|elders|children|members|worshippers|cultists)$/i;
// Names that need "the" before them: the Adventurers' Guild, the capital.
const NEEDS_THE = /\b(?:guild|order|watch|church|cult|clan|faction|army|company|court|council|crew|gang|syndicate|academy|school|police|agency|union|party|camp|corps|temple|tribe|militia|household|staff|family|slums?|market|district|quarter|empire|kingdom|capital|public)$/i;
// "Emilia's camp" is somebody's own; "Witch's Cult" and "Adventurers' Guild" are what they are called.
const OWNED = /^(?!(?:witch|king|queen|knight|merchant|thief|hunter|lord|emperor|dragon|adventurer|sinner|god|devil|demon)['’]s\b)\S+['’]s\s/i;
const withThe = name => /^the\s/i.test(name) ? `the ${name.slice(4)}` : NEEDS_THE.test(name) && !OWNED.test(name) && !/^house\s/i.test(name) ? `the ${name}` : name;
// An organization inside a sentence: "the Royal Knights", "the Witch's Cult", "House Astrea".
const nameOf = name => FOLK.test(name.split(/\s+/).at(-1)) && !/^the\s/i.test(name) && !OWNED.test(name) ? `the ${name}` : withThe(name);
// A group inside a sentence, always more than one person: "the Arlam villagers", "the people of Arlam Village".
export function peopleOf(name) {
  if (/^the public$/i.test(name)) return 'people everywhere';
  const plain = name.replace(/^the\s+/i, ''), head = plain.split(/\s+(?:of|at|in|on|from|near|around|who|that)\s/i)[0], last = head.split(/\s+/).at(-1);
  if (!FOLK.test(last)) return `the people of ${withThe(name)}`;
  return OWNED.test(plain) ? plain : `the ${head === last ? plain.charAt(0).toLowerCase() + plain.slice(1) : plain}`;
}

// ------------------------------------------------------------- comparing --
// Which notice a record can cause, and on which side. An unknown doer, or a masked one, is not known to be you.
function newsOf(record) {
  if (record.attribution !== 'identified' || record.certainty === 'debunked') return null;
  if (record.kind === 'bounty') return record.bounty.status === 'active' && record.certainty === 'confirmed' ? { kind: 'bounty', good: record.bounty.side === 'enemies' } : null;
  const good = record.impact === 'positive';
  // An ordinary tie is no bad news: the green notice names it without the good words.
  if (record.kind === 'profile') return record.impact === 'mixed' || !record.profile.organization ? null : { kind: 'tie', good: record.impact !== 'negative', warm: good, organization: record.profile.organization };
  return good || record.impact === 'negative' ? { kind: record.certainty === 'confirmed' ? 'deeds' : 'rumors', good } : null;
}
// What is known at one moment, small enough to take before and after each reply.
export function namesNow(records) {
  const fame = new Map(), infamy = new Map(), news = new Map();
  for (const record of records) {
    for (const [scores, score] of [[fame, deedFame(record)], [infamy, deedInfamy(record)]]) if (score) for (const id of record.audienceIds) scores.set(id, (scores.get(id) ?? 0) + score);
    const said = newsOf(record);
    if (said) news.set(record.id, { ...said, reached: [...record.audienceIds] });
  }
  return { fame, infamy, news };
}
// What changed from one moment to a later one, line by line; [] for nothing.
// audiences: the groups. isHere(group): whether the story is where that group is. admirers: 'girls',
// 'men' or ''. turns: what earlier replies did, for the wording.
export function turnLines(before, after, audiences, { isHere = () => false, admirers = '', turns = [] } = {}) {
  const lines = [], groups = new Map(audiences.map(item => [item.id, item]));
  for (const [scores, titles, good] of [['infamy', INFAMY_TITLES, false], ['fame', FAME_TITLES, true]]) for (const [id, score] of after[scores]) {
    const rank = titleRank(score);
    if (rank >= FIRST_RANK && rank > titleRank(before[scores].get(id) ?? 0) && groups.has(id)) lines.push({ kind: 'title', ...(good ? { good } : {}), group: peopleOf(groups.get(id).name), title: titles[rank] });
  }
  const isWide = ids => ids.length > 2 || ids.some(id => /^the public$/i.test(groups.get(id).name)), heard = new Map();
  const say = (line, ids, more = []) => {
    const near = ids.map(id => groups.get(id)).filter(isHere), who = near.find(group => group.kind === 'place') ?? near[0], wide = isWide(ids);
    const last = [...turns, { lines }].flatMap(turn => turn.lines).findLast(item => item.kind === line.kind && !!item.good === !!line.good)?.say ?? -1;
    const saying = nextSaying(line, new Set([who ? 'here' : 'away', who?.kind === 'place' && 'place', wide ? 'wide' : 'narrow', admirers, ...more]), last);
    if (saying !== undefined) lines.push({ ...line, say: saying, group: peopleOf((who ?? groups.get(ids[0])).name) });
  };
  for (const [id, { kind, good, warm, organization, reached }] of after.news) {
    const known = before.news.get(id);
    // Somebody doubting a deed that was certain is no new rumor.
    if (kind === 'rumors' && known?.kind === 'deeds' && known.good === good) continue;
    const fresh = reached.filter(group => groups.has(group) && !(known?.kind === kind && known.good === good && known.reached.includes(group)));
    if (!fresh.length) continue;
    if (kind === 'tie') say({ kind, ...(good ? { good } : {}), organization: nameOf(organization) }, fresh, [warm ? 'warm' : 'known']);
    else heard.set(`${good}${kind}`, { line: { kind, ...(good ? { good } : {}) }, ids: new Set([...heard.get(`${good}${kind}`)?.ids ?? [], ...fresh]) });
  }
  for (const { line, ids } of heard.values()) say(line, [...ids]);
  return lines.sort((a, b) => !!a.good - !!b.good || TURN_KINDS.indexOf(a.kind) - TURN_KINDS.indexOf(b.kind)).slice(0, LINES_MAX);
}

// Who admires the player: by the pronouns on the Settings page ('he', 'she', 'they' or ''), and
// without them by what the persona says. '' when neither tells, and for a girl who is not grown up.
export function admirersOf(pronouns, persona = '') {
  const text = String(persona ?? '').slice(0, 20000), said = /\b(?:gender|sex|pronouns?)\b\W{0,8}(fe)?(male|man|woman|boy|girl|he|she)\b/i.exec(text), male = /\b(?:male|man|boy)\b/i.test(text), female = /\b(?:female|woman|girl)\b/i.test(text);
  const sex = pronouns || (said ? said[1] || /^(?:woman|girl|she)$/i.test(said[2]) ? 'she' : 'he' : male !== female ? male ? 'he' : 'she' : '');
  if (sex !== 'she') return sex === 'he' ? 'girls' : '';
  const ages = [...text.matchAll(/\b(?:age[ds]?|years?)\W{0,4}(\d{1,3})\b|\b(\d{1,3})\W{0,2}(?:years?|yrs?|y\/?o)\b/gi)].map(match => Number(match[1] ?? match[2]));
  return ages.some(age => age < 18) || /\b(?:teen\w*|underage|minor|child|kid|schoolgirl|little girl|(?:thir|four|fif|six|seven)teen)\b/i.test(text) ? '' : 'men';
}

// ---------------------------------------------------------------- keeping --
// Once a reply is taken into the stored records it is no longer compared, so its lines are kept, by the reply's key.
const isRecord = value => !!value && typeof value === 'object' && !Array.isArray(value);
const short = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX) : '';
export function normalizeTurns(value, isKey = () => true) {
  const turns = [];
  for (const turn of Array.isArray(value) ? value : []) {
    if (!isRecord(turn) || typeof turn.key !== 'string' || !isKey(turn.key) || !Array.isArray(turn.lines)) continue;
    const lines = turn.lines.filter(line => isRecord(line) && TURN_KINDS.includes(line.kind) && short(line.group)).slice(0, LINES_MAX).map(({ kind, good, group, title, organization, say }) => ({
      kind, ...(good === true ? { good } : {}), group: short(group), ...((good === true ? FAME_TITLES : INFAMY_TITLES).includes(title) ? { title } : {}), ...(short(organization) ? { organization: short(organization) } : {}), ...(Number.isSafeInteger(say) ? { say } : {}) }))
      .filter(line => line.kind === 'title' ? line.title : sayingsOf(line)[line.say] && (line.kind !== 'tie' || line.organization));
    if (lines.length) turns.push({ key: turn.key, lines });
  }
  return turns.slice(-TURNS_MAX);
}
