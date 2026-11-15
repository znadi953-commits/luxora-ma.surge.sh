/* The six rooms and the shape of a run — types and constants only, no model, no network.
 *
 * This file is imported by the page as well as by the engine, so a browser bundle takes the names and
 * the counts with it and none of the router. The engine imports it back and does the actual calls.
 */

export type AgentId = "research" | "scripts" | "video" | "thumbnails" | "posting" | "analytics";

export type Agent = {
  id: AgentId;
  name: string;
  /** the small label under the name, as the picture has one */
  kicker: string;
  role: string;
  /** what the room hands over, in one line */
  makes: string;
  /** the four things it does, as the picture's boxes have them */
  steps: string[];
  /** the three shapes its work comes out as */
  forms: string[];
  /** how many pieces this room produces */
  count: number;
};

export const AGENTS: Agent[] = [
  { id: "research", name: "Research", kicker: "who it is for", role: "find the angles, the person they are for, and the facts you can stand behind", makes: "3 angles · 1 audience · 1 fact sheet", count: 5,
    steps: ["the audience", "the angles", "the proof", "the order"], forms: ["angle", "person", "fact sheet"] },
  { id: "scripts", name: "Scripts", kicker: "the words", role: "one script per angle: hook, beats, call to action", makes: "5 scripts", count: 5,
    steps: ["hook", "beats", "call to action", "length"], forms: ["short", "story", "long"] },
  { id: "video", name: "Video", kicker: "the footage", role: "shots, caption timings, music, edit list, export settings", makes: "5 production sheets", count: 5,
    steps: ["footage", "captions", "music", "edit"], forms: ["short", "story", "long"] },
  { id: "thumbnails", name: "Thumbnails", kicker: "the stop", role: "clarity, curiosity, contrast — the words and the composition", makes: "5 covers, with the prompt to draw them", count: 5,
    steps: ["clarity", "curiosity", "contrast"], forms: ["thumbnail", "cover", "opening frame"] },
  { id: "posting", name: "Posting", kicker: "the caption", role: "one caption per platform, hashtags, and the hour to post", makes: "5 platform captions", count: 5,
    steps: ["caption", "hashtags", "the hour", "first comment"], forms: ["feed", "story", "long post"] },
  { id: "analytics", name: "Analytics", kicker: "the number", role: "what to measure, the target, and the weekly question", makes: "5 measurement cards", count: 5,
    steps: ["the number", "the target", "how to read it", "the question"], forms: ["weekly", "monthly", "per piece"] },
];

export const TOTAL_PIECES = AGENTS.reduce((sum, agent) => sum + agent.count, 0);

export type Piece = {
  id: string;
  agent: AgentId;
  /** which of the five angles this belongs to, when it belongs to one */
  angle?: number;
  format: string;
  title: string;
  body: string;
  /** the one number or instruction a person needs to act */
  action?: string;
};

export type Grade = {
  piece: string;
  ok: boolean;
  /** what is wrong with the writing — the piece does not go out like this */
  notes: string[];
  /** what the piece needs from the person — a number we refused to invent, a photo, a date */
  asks?: string[];
};

export type ContentEvent =
  | { type: "meta"; model?: string; dry: boolean; pieces: number }
  | { type: "agent_start"; agent: AgentId; label: string }
  | { type: "agent_end"; agent: AgentId; ms: number; pieces: number; model?: string }
  | { type: "piece"; piece: Piece }
  | { type: "grade"; grade: Grade }
  | { type: "warn"; text: string }
  | { type: "done"; ms: number; pieces: number; passed: number };

export type RunInput = { idea: string; audience?: string; language?: "fr" | "en" | "ar"; brand?: string; dry?: boolean };
