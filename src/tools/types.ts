/* Linux Tools — the output shape shared by the tool runners and the terminal. */

export type Line =
  | { k: "title"; text: string }
  | { k: "sub"; text: string }
  | { k: "text"; text: string }
  | { k: "kv"; key: string; value: string; href?: string }
  | { k: "link"; text: string; href: string }
  | { k: "ok"; text: string }
  | { k: "warn"; text: string }
  | { k: "err"; text: string }
  | { k: "sep" }
  | { k: "foot"; text: string }
  | { k: "image"; src: string; alt?: string };

export type ToolRun = {
  tool: string;
  title: string;
  ms: number;
  lines: Line[];
};

export type KitItem = {
  id: string;
  name: string;
  repo: string;
  what: string;
  runs: string;
  needs: string;
  install: string;
  inside?: { label: string; href: string };
};
