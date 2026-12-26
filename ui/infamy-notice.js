// The notice under a reply that made people think worse of you: one pane of cracked glass with
// everything that reply did (ui/infamy.js). A title is named; a bounty and deeds are only hinted
// at, for you to find out about in the story or on the Fame & Infamy page, which its last line opens.
// Pure: no DOM, no host. host-character-state.js puts it under the reply.
import { esc } from './ui.js';

// Lines that speak of the people around you are said only where they know of it.
const HINTS = {
  deeds: { any: ['Word among the people spreads about the things you’ve done.', 'News about your recent course of action has caught up with the people.'], here: ['Conversations stop when you come near.'], wide: ['The world knows what you did.'] },
  bounty: { any: ['You have a strange feeling of being followed.'], here: ['You feel people staring at you with odd intents.', 'You feel like you’re being watched.', 'A stranger looks at your face a moment too long.'] },
};
const SKULL = 'M24 3C12 3 4.5 11 4.5 21.3c0 5.8 2.4 9.7 5.9 12.2 1.1.8 1.6 1.7 1.6 3V41c0 1.8 1.3 3 3 3h18c1.7 0 3-1.2 3-3v-4.5c0-1.3.5-2.2 1.6-3 3.5-2.5 5.9-6.4 5.9-12.2C43.5 11 36 3 24 3z';
const skull = `<svg class="radiance-infamy-skull" viewBox="0 0 48 47" aria-hidden="true"><path d="${SKULL}"/><path fill-rule="evenodd" d="${SKULL}M15.3 19.2c3.3 0 5.6 1.9 5.6 4.8 0 3.3-2.6 5.5-6 5.5-2.9 0-4.9-1.9-4.9-4.8 0-3 2-5.5 5.3-5.5zm17.4 0c3.3 0 5.3 2.5 5.3 5.5 0 2.9-2 4.8-4.9 4.8-3.4 0-6-2.2-6-5.5 0-2.9 2.3-4.8 5.6-4.8zM24 28.2l2.9 5.2c.3.6-.1 1.2-.8 1.2h-4.2c-.7 0-1.1-.6-.8-1.2zM17.7 38.5h1.3V44h-1.3zm5.6 0h1.4V44h-1.4zm5.7 0h1.3V44H29z"/><path d="M31 4.500l-4.500 5.500 2.500 3-3 4.500"/></svg>`;
const bone = '<svg class="radiance-infamy-bone" viewBox="0 0 64 20" aria-hidden="true"><path d="M11 7.4C9.5 3.7 3 3.4 2.5 7.4c-.2 1.5.5 2.2 1.4 2.6-.9.4-1.6 1.1-1.4 2.6.5 4 7 3.7 8.5 0h42c1.5 3.7 8 4 8.5 0 .2-1.5-.5-2.2-1.4-2.6.9-.4 1.6-1.1 1.4-2.6-.5-4-7-3.7-8.5 0z"/></svg>';
const cap = text => text.charAt(0).toUpperCase() + text.slice(1);
const listed = names => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
// One of the lines, always the same one for the same reply.
function hint({ kind, here, wide }, seed) {
  const { any, here: near = [], wide: far = [] } = HINTS[kind], lines = [...any, ...(here ? near : []), ...(wide ? far : [])];
  let hash = 7;
  for (const char of `${kind}${seed}`) hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193) >>> 0;
  return lines[(hash >>> 7) % lines.length];
}
function titles(lines) {
  if (!lines.length) return '';
  const shown = lines.slice(0, 3), names = [...new Set(shown.map(line => line.title))];
  const said = listed(names.map(title => `${listed(shown.filter(line => line.title === title).map(line => `<b>${esc(line.group)}</b>`))} see you as <strong>${esc(title)}</strong>`));
  return `<p class="is-title">Due to your recent choices, ${said}. ${lines.some(line => line.title === 'Widely condemned') ? 'You have reached a point beyond return.' : 'Resume your actions, and you may reach a point beyond return.'}</p>`;
}
const says = {
  rumors: ({ here, group }) => here && group ? `<b>${esc(cap(group))}</b> are looking away from you and whispering between each other.` : 'There are bad rumors circling around you.',
  tie: ({ group, organization, wide }) => wide ? `The world now brands you as an associate of <b>${esc(organization)}</b>.` : `<b>${esc(cap(group))}</b> recognize you as a member of <b>${esc(organization)}</b>.`,
};

// turn: what one reply did, as { key, lines }.
export function renderInfamyNotice(turn) {
  if (!turn?.lines?.length) return '';
  const rest = turn.lines.filter(line => line.kind !== 'title').slice(0, 6).map(line => `<p>${says[line.kind]?.(line) ?? esc(hint(line, turn.key))}</p>`);
  return `<div class="radiance-infamy-notice">${bone}<div>${titles(turn.lines.filter(line => line.kind === 'title'))}${rest.join('')}<button type="button" data-nav="reputation">Open the Fame/Infamy tab in the extension to view more details.</button></div>${bone}${skull}</div>`;
}
