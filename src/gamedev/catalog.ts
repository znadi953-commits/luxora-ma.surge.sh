/* Game-dev skills, read live from gamedev-skills/awesome-gamedev-agent-skills (Apache-2.0).
 *
 * The repository is a catalogue of 76 skills and a router across 12 engines. Two ways to use it, and
 * both are honest about where the words come from:
 *
 *   route(ask)   — the person says what they are building; we pick the engine and the task from
 *                  their own words, then name the smallest set of skills that answer it. No model
 *                  call: this is a matcher, so it is instant and costs nothing.
 *   skill(path)  — the skill itself, fetched from the repository at the moment it is opened, shown
 *                  in Zin with the credit and the license. Nothing is vendored into this project:
 *                  the file stays theirs, the reading happens here.
 *
 * The catalogue (names, categories) is one GitHub tree call, cached for six hours.
 */

const REPO = "gamedev-skills/awesome-gamedev-agent-skills";
const BRANCH = "main";
const RAW = `https://raw.githubusercontent.com/${REPO}/${BRANCH}`;
const TREE = `https://api.github.com/repos/${REPO}/git/trees/${BRANCH}?recursive=1`;
const SIX_HOURS = 6 * 60 * 60 * 1000;

export type CatalogSkill = { path: string; name: string; category: string; categoryLabel: string };

const CATEGORY_LABELS: Record<string, string> = {
  disciplines: "Craft, across every engine",
  genres: "Genres",
  godot: "Godot",
  unity: "Unity",
  unreal: "Unreal",
  ebitengine: "Ebitengine (Go)",
  "web-engines": "Web engines (Phaser, PixiJS, three.js)",
  "other-engines": "Other engines (Bevy, pygame, LÖVE, Defold, Roblox)",
  workflows: "Shipping and jams",
};

let catalogue: { at: number; skills: CatalogSkill[] } | null = null;
const bodies = new Map<string, { at: number; text: string }>();

export async function readCatalog(): Promise<{ skills: CatalogSkill[]; live: boolean }> {
  if (catalogue && Date.now() - catalogue.at < SIX_HOURS) return { skills: catalogue.skills, live: true };
  try {
    const response = await fetch(TREE, {
      headers: { accept: "application/vnd.github+json", "user-agent": "zin-studio" },
      signal: AbortSignal.timeout(20_000),
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
    const data = (await response.json()) as { tree?: { path: string }[] };
    const skills: CatalogSkill[] = (data.tree ?? [])
      .map((entry) => entry.path)
      .filter((path) => path.startsWith("skills/") && path.endsWith("/SKILL.md"))
      .map((path) => {
        const parts = path.split("/");
        const category = parts[1];
        return { path, name: parts[2], category, categoryLabel: CATEGORY_LABELS[category] ?? category };
      })
      .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
    if (skills.length < 20) throw new Error("the catalogue came back too short");
    catalogue = { at: Date.now(), skills };
    return { skills, live: true };
  } catch {
    if (catalogue) return { skills: catalogue.skills, live: false };
    return { skills: FALLBACK, live: false };
  }
}

/* One skill's file, from the repository, cached for the life of the instance. */
export async function readSkill(path: string): Promise<{ ok: true; path: string; text: string; description: string; title: string } | { ok: false; error: string }> {
  if (!/^skills\/[a-z0-9-]+\/[a-z0-9-]+\/SKILL\.md$/.test(path)) return { ok: false, error: "That is not a skill path." };
  const cached = bodies.get(path);
  if (cached && Date.now() - cached.at < SIX_HOURS) return { ok: true, path, text: cached.text, description: frontmatter(cached.text).description, title: frontmatter(cached.text).title };
  try {
    const response = await fetch(`${RAW}/${path}`, { signal: AbortSignal.timeout(20_000), cache: "no-store" });
    if (!response.ok) return { ok: false, error: `the repository answered ${response.status}` };
    const text = (await response.text()).slice(0, 60_000);
    bodies.set(path, { at: Date.now(), text });
    return { ok: true, path, text, description: frontmatter(text).description, title: frontmatter(text).title };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message.slice(0, 120) : "the fetch failed" };
  }
}

/** The YAML head of a SKILL.md: `description:` (possibly folded over lines) and the first title. */
export function frontmatter(text: string): { description: string; title: string } {
  const head = text.startsWith("---") ? text.slice(3, text.indexOf("\n---", 3) + 1) : "";
  const title = (text.match(/^#\s+(.+)$/m)?.[1] ?? "").trim();
  const lines = head.split("\n");
  const at = lines.findIndex((line) => /^description:/.test(line));
  let description = "";
  if (at >= 0) {
    const block: string[] = [lines[at].replace(/^description:\s*(>?-?\|?)?\s*/, "")];
    for (const line of lines.slice(at + 1)) {
      if (/^[A-Za-z_-]+:/.test(line)) break; // the next key
      block.push(line);
    }
    description = block.join(" ").replace(/\s+/g, " ").trim();
  }
  return { description: description.slice(0, 600), title };
}

/* ----- the router: the person's words → the smallest set of skills ----- */

const ENGINES: { id: string; label: string; words: string[]; base: string }[] = [
  { id: "godot", label: "Godot", words: ["godot", "gdscript", "tscn", "characterbody2d"], base: "godot-gdscript" },
  { id: "unity", label: "Unity", words: ["unity", "c#", "csharp", "prefab", "scriptableobject"], base: "unity-csharp-scripting" },
  { id: "unreal", label: "Unreal", words: ["unreal", "ue5", "blueprint", "niagara"], base: "unreal-blueprints" },
  { id: "ebitengine", label: "Ebitengine", words: ["ebitengine", "ebiten", "golang"], base: "ebitengine-game" },
  { id: "phaser", label: "Phaser", words: ["phaser"], base: "phaser-core" },
  { id: "pixi", label: "PixiJS", words: ["pixi"], base: "pixijs-rendering" },
  { id: "three", label: "three.js", words: ["three.js", "threejs", "three js", "gltf"], base: "threejs-scene-setup" },
  { id: "bevy", label: "Bevy", words: ["bevy", "rust"], base: "bevy-ecs" },
  { id: "pygame", label: "pygame", words: ["pygame", "pygame-ce"], base: "pygame-core" },
  { id: "love", label: "LÖVE", words: ["love2d", "löve", "lua"], base: "love2d-core" },
  { id: "defold", label: "Defold", words: ["defold"], base: "defold-core" },
  { id: "roblox", label: "Roblox", words: ["roblox", "luau", "datastore"], base: "roblox-studio-workflow" },
];

const TOPICS: { words: string[]; skills: string[]; why: string }[] = [
  { words: ["platformer", "jump", "jumping", "saut", "9afz", "na9z"], skills: ["platformer", "godot-2d-movement"], why: "a platformer is a movement problem first" },
  { words: ["roguelike", "rogue", "dungeon", "procedural", "procedural-gen", "generation"], skills: ["roguelike", "procedural-gen"], why: "generated levels and permadeath" },
  { words: ["rpg", "quest", "inventory", "dialogue", "dialog", "npc"], skills: ["rpg", "dialogue-systems", "save-systems"], why: "systems that remember" },
  { words: ["fps", "shooter", "gun", "weapon", "tir"], skills: ["fps-shooter"], why: "a shooter's feel lives in the weapon loop" },
  { words: ["puzzle", "match", "grid"], skills: ["puzzle"], why: "one rule, many levels" },
  { words: ["card", "deck", "cards"], skills: ["card-game"], why: "a deck is a state machine" },
  { words: ["tower", "defense", "defence", "waves"], skills: ["tower-defense"], why: "waves, targeting and balance" },
  { words: ["visual novel", "novel", "story", "histoire", "choices"], skills: ["visual-novel", "dialogue-systems"], why: "writing plus branching" },
  { words: ["survival", "crafting", "craft", "build base"], skills: ["survival-crafting"], why: "resources and recipes" },
  { words: ["shader", "shaders", "glsl", "material", "lighting", "lumiere"], skills: ["shader-programming", "threejs-materials-lighting"], why: "the look of the thing" },
  { words: ["physics", "collision", "gravity", "collider", "ragdoll"], skills: ["physics-tuning"], why: "numbers you tune, not guess" },
  { words: ["movement", "controller", "deplacement", "move", "walk", "run"], skills: ["godot-2d-movement", "input-systems"], why: "the controller is where a game feels right" },
  { words: ["ui", "hud", "menu", "interface", "button"], skills: ["game-ui-ux"], why: "the screen the player reads" },
  { words: ["camera", "follow", "shake", "zoom"], skills: ["camera-systems"], why: "the camera is half the feeling" },
  { words: ["audio", "sound", "music", "son", "sfx"], skills: ["audio-design"], why: "sound carries weight" },
  { words: ["art", "sprite", "sprites", "tiles", "texture", "pixel", "asset", "assets"], skills: ["create-game-assets"], why: "assets that match the engine's import rules" },
  { words: ["animation", "animate", "anim", "rig"], skills: ["unity-animation", "godot-animation"], why: "states, not a single clip" },
  { words: ["enemy", "enemies", "ai", "pathfinding", "behaviour", "behavior", "boss"], skills: ["game-ai", "ai-behavior-trees-utility-ai"], why: "decisions you can debug" },
  { words: ["level", "levels", "map", "design", "layout"], skills: ["level-design", "godot-tilemap"], why: "a level teaches before it tests" },
  { words: ["multiplayer", "online", "network", "netcode", "co-op", "coop"], skills: ["godot-multiplayer", "roblox-networking"], why: "state that agrees on both sides" },
  { words: ["save", "saving", "progress", "checkpoint"], skills: ["save-systems"], why: "progress that survives a crash" },
  { words: ["performance", "fps drop", "lag", "optimize", "slow", "rame"], skills: ["performance-optimization"], why: "measure before you change anything" },
  { words: ["feel", "juice", "game feel", "impact", "screen shake"], skills: ["game-feel"], why: "the ten milliseconds that sell it" },
  { words: ["ship", "publish", "export", "steam", "itch", "store", "build a build"], skills: ["steam-publish", "itch-publish"], why: "a build you can hand to someone" },
  { words: ["jam", "game jam", "weekend", "24 hours"], skills: ["game-jam", "prototype-fast"], why: "scope that fits the clock" },
];

export type RouteResult = {
  ask: string;
  engine: { id: string; label: string } | null;
  picks: { path: string; name: string; category: string; categoryLabel: string; why: string }[];
  why: string;
  live: boolean;
};

export async function routeGameDev(ask: string): Promise<RouteResult> {
  const said = ` ${ask.toLowerCase()} `;
  const { skills, live } = await readCatalog();
  const byName = new Map(skills.map((skill) => [skill.name, skill]));

  const engine = ENGINES.find((one) => one.words.some((word) => said.includes(word))) ?? null;
  const topicHits = TOPICS.filter((topic) => topic.words.some((word) => said.includes(word)));

  const picks: RouteResult["picks"] = [];
  const add = (name: string, why: string) => {
    const skill = byName.get(name);
    if (!skill || picks.some((pick) => pick.name === name)) return;
    picks.push({ path: skill.path, name: skill.name, category: skill.category, categoryLabel: skill.categoryLabel, why });
  };

  /* engine first: the same idea is a different file per engine */
  if (engine) {
    /* an engine skill that matches a word of the request beats the fundamentals, but both are named:
       fundamentals first in the reading order, then the exact one */
    add(engine.base, `${engine.label} fundamentals`);
    const engineSkills = skills.filter((skill) => skill.category === engine.id && skill.name !== engine.base);
    const tail = engine.base.split("-").slice(1).join("-").split("-").pop() ?? "";
    const named = engineSkills.find((skill) => {
      const words = skill.name.replace(`${engine.id}-`, "").split("-").filter((word) => word.length > 3);
      return words.some((word) => said.includes(word)) || (tail.length > 3 && said.includes(tail));
    });
    if (named) add(named.name, `the ${engine.label} skill for exactly this`);
  }

  for (const topic of topicHits.slice(0, 3)) {
    for (const name of topic.skills) add(name, topic.why);
  }

  /* nothing recognised: the router's own advice — start with engine fundamentals, or the fastest prototype path */
  if (!picks.length) {
    add(engine ? engine.base : "godot-gdscript", "start with the engine you will actually use");
    add("prototype-fast", "get one loop playable before adding anything");
    add("game-feel", "and make that loop feel good before the next feature");
  }

  const why = engine
    ? `${engine.label} is named in the request${topicHits.length ? `, and the task is ${topicHits.map((topic) => topic.why).join("; ")}` : ""}.`
    : topicHits.length
      ? `No engine was named — these are engine-agnostic, and the Godot variants are the free default here. Task: ${topicHits.map((topic) => topic.why).join("; ")}.`
      : "Nothing specific enough to route on: the smallest honest start is the engine basics, a fast prototype, and game feel.";

  return { ask, engine: engine ? { id: engine.id, label: engine.label } : null, picks: picks.slice(0, 5), why, live };
}

/* If GitHub is unreachable the page still works: these are the names, nothing more. */
const FALLBACK: CatalogSkill[] = [
  "disciplines/create-game-assets", "disciplines/game-feel", "disciplines/game-ui-ux", "disciplines/level-design", "disciplines/physics-tuning",
  "godot/godot-2d-movement", "godot/godot-gdscript", "godot/godot-nodes-scenes", "godot/godot-physics", "godot/godot-signals-groups",
  "unity/unity-csharp-scripting", "unity/unity-physics", "unreal/unreal-blueprints", "web-engines/phaser-core",
  "genres/platformer", "genres/roguelike", "genres/rpg", "workflows/prototype-fast",
].map((path) => {
  const [category, name] = path.split("/");
  return { path: `skills/${path}/SKILL.md`, name, category, categoryLabel: CATEGORY_LABELS[category] ?? category };
});
