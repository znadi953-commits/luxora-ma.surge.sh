/* Zin CEO — five departments over the site's existing closed tool registry.
 *
 * This file is deliberately free of server imports: the browser can read the organisation while
 * src/ceo/registry.ts proves that every named tool really exists. No vendor in a reference poster
 * becomes an integration by appearing here. */

export const DEPARTMENT_IDS = ["build", "design", "grow", "make", "run"] as const;
export type DepartmentId = (typeof DEPARTMENT_IDS)[number];
export type DepartmentSelection = DepartmentId | "auto";

export type Department = {
  id: DepartmentId;
  label: string;
  mark: string;
  href: string;
  tools: readonly string[];
};

export type CeoToolView = { name: string; label: string; signature: string; needs: number };
export type CeoDepartmentView = Omit<Department, "tools"> & { tools: CeoToolView[] };

export const DEPARTMENTS: readonly Department[] = [
  {
    id: "build",
    label: "BUILD",
    mark: "B",
    href: "/code",
    tools: ["build_website", "understand_repo", "run_code", "verify", "make_tool", "scaffold", "data_api", "security_audit"],
  },
  {
    id: "design",
    label: "DESIGN",
    mark: "D",
    href: "/studio",
    tools: ["design_review", "design_screen", "generate_image", "generate_video", "make_film", "stock_footage", "reverse_site", "library", "geolocate_photo"],
  },
  {
    id: "grow",
    label: "GROW",
    mark: "G",
    href: "/radar",
    tools: ["web_search", "read_url", "find_businesses", "business_contacts", "seo_audit", "find_papers", "youtube", "api_call"],
  },
  {
    id: "make",
    label: "MAKE",
    mark: "M",
    href: "/convert",
    tools: ["instagram", "speak", "convert_script", "conversion_routes", "academic_writer", "build_class", "study_vault", "compose_music"],
  },
  {
    id: "run",
    label: "RUN",
    mark: "R",
    href: "/runs",
    tools: ["task_plan", "remember", "recall", "recall_runs", "rule", "learn_skill", "use_skill", "propose", "command_help"],
  },
] as const;

export const CEO_TOOL_COUNT = DEPARTMENTS.reduce((total, department) => total + department.tools.length, 0);

export function isDepartmentId(value: unknown): value is DepartmentId {
  return typeof value === "string" && (DEPARTMENT_IDS as readonly string[]).includes(value);
}

export function departmentById(id: DepartmentId): Department {
  return DEPARTMENTS.find((department) => department.id === id)!;
}

export function departmentHasTool(id: DepartmentId, toolName: string): boolean {
  return departmentById(id).tools.includes(toolName);
}

export function departmentForTool(toolName: string): DepartmentId | null {
  return DEPARTMENTS.find((department) => department.tools.includes(toolName))?.id ?? null;
}
