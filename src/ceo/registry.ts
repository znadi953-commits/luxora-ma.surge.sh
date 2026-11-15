import { TOOLS, getTool } from "@/agent/tools";
import { CEO_TOOL_COUNT, DEPARTMENTS, type CeoDepartmentView } from "@/ceo/catalog";

/** The UI never receives a hand-maintained count or an unbound card. */
export function ceoInventory(): CeoDepartmentView[] {
  const seen = new Set<string>();
  return DEPARTMENTS.map((department) => ({
    ...department,
    tools: department.tools.map((name) => {
      if (seen.has(name)) throw new Error(`CEO tool assigned twice: ${name}`);
      seen.add(name);
      const tool = getTool(name);
      if (!tool) throw new Error(`CEO tool missing from src/agent/tools.ts: ${name}`);
      return { name: tool.name, label: tool.label, signature: tool.signature, needs: tool.needs };
    }),
  }));
}

export function assertCeoRegistry(): void {
  const inventory = ceoInventory();
  const counts = inventory.map((department) => department.tools.length);
  const total = counts.reduce((sum, count) => sum + count, 0);
  const unique = new Set(inventory.flatMap((department) => department.tools.map((tool) => tool.name)));
  if (total !== CEO_TOOL_COUNT || unique.size !== total || total !== 42 || counts.join(",") !== "8,9,8,8,9") {
    throw new Error(`CEO registry mismatch: ${total} tools, ${unique.size} unique, distribution ${counts.join("/")}`);
  }
  if (TOOLS.some((tool) => typeof tool.run !== "function")) throw new Error("an agent tool has no executable run function");
}
