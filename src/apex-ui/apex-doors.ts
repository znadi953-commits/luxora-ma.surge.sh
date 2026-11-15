/* Doors: the pages the face opens for a wish, without being told a command.
 *
 * The rule from the task was one sentence long — "say I want to watch today's match, and the window
 * is already on the match". The match is wired on its own (it is the one that needed a data feed and
 * a ranking). This file is the same idea for the other pages, kept small and strict, so the face does
 * not start flinging windows around:
 *
 *   · a door only opens when the person is actually asking to be TAKEN somewhere — "holl liya",
 *     "fta7", "dini", "open", "wrek liya" — or when they say "bghit nchouf …" about a thing a page
 *     is about;
 *   · the thing must be in the table by name, in Darija, Arabizi or English;
 *   · and nothing here invents a page: every href is a route this site actually serves.
 *
 * The table is deliberately short. A door that opens the wrong page is worse than a model answer.
 */

export type Door = {
  id: string;
  /** where it goes */
  href: string;
  /** what to call it out loud */
  label: string;
  /** the words that mean "I want this thing" — matched against the whole question */
  test: RegExp;
};

/* Order matters: the match is first because it is the ask that started this, and the most specific
   test wins over the general ones below it. */
export const DOORS: Door[] = [
  {
    id: "match",
    href: "/match",
    label: "l-match l-yom",
    test: /(\bmatch|kora|fixture|football|مباراة|كورة)/i,
  },
  {
    id: "watch",
    href: "/watch",
    label: "l-live watch: tayarat, satellites, zelzla",
    test: /(tayara|tayarat|tiyara|avion|plane|aircraft|flight|satellite|satelit|iss|zelzla|earthquake|seisme|séisme|traffic aerien|overhead|\bwatch\b|l-live|live map)/i,
  },
  {
    id: "studio",
    href: "/studio",
    label: "l-studio: t-swira w l-video",
    test: /(tswira|t-swira|swira|soura|image|photo|picture|video|vidéo|clip|generat|\bstudio\b)/i,
  },
  {
    id: "voice",
    href: "/voice",
    label: "l-voice: sawt, transcription",
    test: /(sawt|voix|voice|voiceover|transcri|tsajil|recording)/i,
  },
  {
    id: "agent",
    href: "/agent",
    label: "the agent: put it to work",
    test: /(agent|tache|tâche|task|mission|job)/i,
  },
  {
    id: "radar",
    href: "/radar",
    label: "radar: les repos w l-verdict",
    test: /(radar|repositor|repo|github|verdict)/i,
  },
];

/** "take me there" — the words that make a door a door and not an essay. */
const TAKEME = /(\bholl\b|\bfta7\b|\bfte7\b|\bopen\b|\bdini\b|\bdina\b|\bwrek\b|\bchouf\b|وريني|حل|افتح|\b3tini l-page\b)/i;

/** "I want to see …" — a wish about a thing, which is enough when the thing is named. */
const WISH = /(bghit|baghi|bghi|kanbghi|i want|i'd like|show me|3tini|أريد|بغيت)/i;

/** Which door, if any, this sentence should open. `null` means: answer it in words instead. */
export function doorFor(text: string): Door | null {
  const said = text.trim();
  if (!said) return null;
  const taken = TAKEME.test(said);
  const wished = WISH.test(said);
  if (!taken && !wished) return null;
  return DOORS.find((door) => door.test.test(said)) ?? null;
}
