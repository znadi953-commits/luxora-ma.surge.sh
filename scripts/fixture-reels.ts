/* Fixture الزين — src/agent/reels.ts (parse .srt، selecteur heuristic، coercition LLM) */
import { parseSrt, parseTimestampedTranscript, heuristicMoments, coerceMoments, cuesToChunkedSrt, formatTs } from "@/agent/reels";

const SAMPLE_SRT = `1
00:00:00,000 --> 00:00:04,000
yo what is up everyone welcome back

2
00:00:04,000 --> 00:00:08,000
okay so the plan is simple today

3
00:00:24,000 --> 00:00:28,000
wait wait wait something is happening

4
00:00:28,000 --> 00:00:32,000
no way no way what is this wow

5
00:00:32,000 --> 00:00:36,000
oh my god look at this insane

6
00:00:36,000 --> 00:00:40,000
this is absolutely insane hahaha wtf

7
00:00:40,000 --> 00:00:44,000
unbelievable this is unbelievable

8
00:00:44,000 --> 00:00:50,000
enfin we caught the whole thing on camera wow

9
00:00:50,000 --> 00:00:58,000
wah this is the best clip of the year unbelievable
`;

let failures = 0;
const check = (name: string, cond: boolean) => {
  console.log(cond ? "ok  " : "FAIL", name);
  if (!cond) failures += 1;
};

const cues = parseSrt(SAMPLE_SRT);
check("parseSrt: 9 cues", cues.length === 9);
check("parseSrt: sorted", cues.every((c, i) => i === 0 || cues[i - 1].start <= c.start));
check("parseSrt: text nettoyé", cues[2].text.startsWith("wait"));

const timed = parseTimestampedTranscript("[00:12] ila bghiti tji\n[00:40] w ila ma bghitch\n[01:05] bach tfehem");
check("parseTimestampedTranscript: 3 cues", timed !== null && timed.length === 3);
check("parseTimestampedTranscript: 12→40→65s", !!timed && timed[0].start === 12 && timed[2].start === 65);
check("parseTimestampedTranscript: plain text → null", parseTimestampedTranscript("salam khouya labas\nkifach lyoum\nwakha tbarkallah") === null);

const moments = heuristicMoments(cues, { count: 3, minSeconds: 6, maxSeconds: 30 });
check("heuristicMoments: retourne ≥1 moment", moments.length >= 1);
check("heuristicMoments: moments dans les bornes", moments.every((m) => m.start >= 0 && m.end <= 60 && m.end > m.start));
check("heuristicMoments: triés", moments.every((m, i) => i === 0 || moments[i - 1].start <= m.start));
check("heuristicMoments: hook non vide", moments.every((m) => m.hook.length > 0));

const coerced = coerceMoments('```json\n{"moments":[{"start":3,"end":25,"hook":"wa9ila bdit","score":88,"why":"tension"},{"start":-5,"end":999,"hook":"mauvais","score":10},{"start":30,"end":999,"hook":"trop long","score":50}]}\n```', 60, 3);
check("coerceMoments: 1 seul moment valide", coerced.length === 1 && coerced[0].start === 3);
check("coerceMoments: hook conservé", coerced[0].hook === "wa9ila bdit");
check("coerceMoments: JSON cassé → []", coerceMoments("pas du json", 60).length === 0);

const srtOut = cuesToChunkedSrt(cues, 24, 36, 3);
check("cuesToChunkedSrt: contient des timecodes", srtOut.includes("-->"));
check("cuesToChunkedSrt: commence à 00:00:00", srtOut.includes("00:00:00,000 -->"));

check("formatTs", formatTs(75) === "01:15" && formatTs(9) === "00:09");

console.log(failures === 0 ? "FIXTURE_PASS" : `FIXTURE_FAIL (${failures})`);
process.exit(failures === 0 ? 0 : 1);
