/* The scale weighed against itself.
 *
 * A grader with no known-good and known-bad answers is a rubber stamp. The golden set has both, so
 * every visit to /eval can print the two numbers that matter: how many of the known failures it
 * caught, and how many of the known good answers it let through. If the first number ever drops, the
 * scale has gone soft; if the second one drops, it has gone blind. Both are visible, so neither can
 * happen quietly.
 */

import { CASES } from "./cases";
import { gradeAnswer, type Verdict } from "./graders";

export type ScaleReport = {
  /** known bad answers the scale refused to ship */
  caught: number;
  caughtOf: number;
  /** known good answers it shipped */
  accepted: number;
  acceptedOf: number;
  /** the list, for a page that wants to show each one and what it lost */
  rows: { id: string; note: string; expect: "pass" | "fail"; score: number; verdict: Verdict; lost: string[] }[];
};

export function scaleReport(): ScaleReport {
  const rows = CASES.map((item) => {
    const graded = gradeAnswer(item.ask);
    return {
      id: item.id,
      note: item.note,
      expect: item.expect,
      score: graded.score,
      verdict: graded.verdict,
      lost: graded.grades.filter((grade) => !grade.ok).map((grade) => grade.label),
    };
  });
  const bad = rows.filter((row) => row.expect === "fail");
  const good = rows.filter((row) => row.expect === "pass");
  return {
    caught: bad.filter((row) => row.verdict !== "ship").length,
    caughtOf: bad.length,
    accepted: good.filter((row) => row.verdict === "ship").length,
    acceptedOf: good.length,
    rows,
  };
}
