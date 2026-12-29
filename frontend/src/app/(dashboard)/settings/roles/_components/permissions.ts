// Shared types + helpers for the roles pages.

export type Permission = { key: string; label: string };
export type PermissionModule = { key: string; label: string; category: string; permissions: Permission[] };
export type Role = {
  id: string;
  name: string;
  description: string | null;
  permissions: string[];
  _count?: { users: number }; // people with this role in the branch being viewed
  totalUsers?: number; // people with this role in the whole company
};

export const OWNER = "Owner";

// How much of each module a set of permissions covers. "*" (Owner) covers everything.
export function coverage(modules: PermissionModule[], selected: string[]) {
  const all = selected.includes("*");
  return modules.map((m) => {
    const total = choiceCount(m);
    return { key: m.key, label: m.label, on: all ? total : choicesOn(selected, m), total };
  });
}

// Modules grouped by category, keeping their order: [["Sales", [...]], ["Activities", [...]]]
export function byCategory(modules: PermissionModule[]) {
  const groups = new Map<string, PermissionModule[]>();
  for (const m of modules) groups.set(m.category, [...(groups.get(m.category) ?? []), m]);
  return [...groups.entries()];
}

/* ---------------------------------------------------------------
   Access levels for the role editor.
   The owner picks one level per area (No access / View / Edit / Full) and,
   where it matters, whose records (their own or everyone's).
   Each level is just a set of permission keys, so the backend is unchanged.
---------------------------------------------------------------- */

export type Level = "none" | "view" | "edit" | "full";
export type Scope = "own" | "all";

const EDIT_ACTIONS = ["create", "edit", "invite", "convert"];

// Which level a permission belongs to: view, edit (add/change), or full (delete, assign, import, export, block).
export function tierOf(key: string): Exclude<Level, "none"> {
  const action = key.split(".")[1]!;
  if (action === "view") return "view";
  if (EDIT_ACTIONS.includes(action)) return "edit";
  return "full";
}

const keysOf = (m: PermissionModule) => m.permissions.map((p) => p.key);

// Does this area have "own" vs "all" records? (Leads, Contacts, Deals, Tasks, Reports)
export const hasScope = (m: PermissionModule) => keysOf(m).some((k) => k.endsWith(".own"));

// Own/all pairs are one choice: a role has "leads.view.own" OR "leads.view.all", never both.
const pairOf = (m: PermissionModule, key: string) => {
  const other = key.endsWith(".own") ? key.replace(/\.own$/, ".all") : key.replace(/\.all$/, ".own");
  return other !== key && keysOf(m).includes(other) ? other : null;
};

// The permission keys for a level, picking own or all for each pair.
export function keysFor(m: PermissionModule, level: Level, scope: Scope) {
  if (level === "none") return [];
  const tiers = level === "view" ? ["view"] : level === "edit" ? ["view", "edit"] : ["view", "edit", "full"];
  const drop = scope === "all" ? ".own" : ".all";
  return keysOf(m).filter((k) => tiers.includes(tierOf(k)) && !(k.endsWith(drop) && pairOf(m, k)));
}

// Levels this area offers (Settings has no separate "Full", so it isn't shown).
export function levelsFor(m: PermissionModule): Level[] {
  const levels: Level[] = ["none"];
  let last = "";
  for (const level of ["view", "edit", "full"] as Level[]) {
    const id = keysFor(m, level, "all").sort().join();
    if (id && id !== last) levels.push(level);
    last = id;
  }
  return levels;
}

export function scopeOf(selected: string[], m: PermissionModule): Scope {
  return keysOf(m).some((k) => k.endsWith(".all") && selected.includes(k)) ? "all" : "own";
}

// The current level, or "custom" when the keys don't match a level (set with Fine-tune).
export function levelOf(selected: string[], m: PermissionModule): Level | "custom" {
  const mine = keysOf(m).filter((k) => selected.includes(k)).sort().join();
  if (!mine) return "none";
  const scope = scopeOf(selected, m);
  return levelsFor(m).find((l) => keysFor(m, l, scope).sort().join() === mine) ?? "custom";
}

// Replace this area's keys with the ones for a level.
export function applyLevel(selected: string[], m: PermissionModule, level: Level, scope: Scope) {
  return [...selected.filter((k) => !keysOf(m).includes(k)), ...keysFor(m, level, scope)];
}

// Switch one simple permission on/off. Anything needs "view", so it's added (or everything removed with it).
export function toggleKey(selected: string[], m: PermissionModule, key: string) {
  const views = keysOf(m).filter((k) => tierOf(k) === "view");
  // an area with no "view" permission (e.g. WhatsApp) is a plain on/off
  if (!views.length) return selected.includes(key) ? selected.filter((k) => k !== key) : [...selected, key];
  if (selected.includes(key)) {
    const next = selected.filter((k) => k !== key);
    return views.some((v) => next.includes(v)) ? next : next.filter((k) => !keysOf(m).includes(k));
  }
  const next = [...selected, key];
  if (!views.some((v) => next.includes(v))) next.push(views[0]!); // the first view key is "own" or the only one
  return next;
}

export type Range = "none" | "own" | "all";
export type PairRow = { action: string; label: string; ownKey: string; allKey: string };

export const rangeOf = (selected: string[], r: PairRow): Range =>
  selected.includes(r.allKey) ? "all" : selected.includes(r.ownKey) ? "own" : "none";

const RANGE_RANK: Record<Range, number> = { none: 0, own: 1, all: 2 };
const withRange = (selected: string[], r: PairRow, range: Range) => {
  const rest = selected.filter((k) => k !== r.ownKey && k !== r.allKey);
  return range === "none" ? rest : [...rest, range === "own" ? r.ownKey : r.allKey];
};

// Pick None / Own / All for a pair. You can't edit or delete more than you can see.
export function setRange(selected: string[], m: PermissionModule, r: PairRow, range: Range) {
  const rows = pairRows(m);
  const view = rows.find((x) => x.action === "view");
  let next = withRange(selected, r, range);
  if (r === view || r.action === "view") {
    if (range === "none") return next.filter((k) => !keysOf(m).includes(k));
    for (const other of rows) if (other.action !== "view" && RANGE_RANK[rangeOf(next, other)] > RANGE_RANK[range]) next = withRange(next, other, range);
  } else if (view && RANGE_RANK[rangeOf(next, view)] < RANGE_RANK[range]) {
    next = withRange(next, view, range);
  }
  return next;
}

// Own/all pairs in a module, e.g. "View leads" (leads.view.own + leads.view.all).
export function pairRows(m: PermissionModule): PairRow[] {
  return m.permissions
    .filter((p) => p.key.endsWith(".own") && pairOf(m, p.key))
    .map((p) => ({ action: p.key.split(".")[1]!, label: p.label.replace(/ own /, " "), ownKey: p.key, allKey: pairOf(m, p.key)! }));
}

const joinWords = (words: string[]) =>
  words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;

// The plain-language line under each area.
export function describe(selected: string[], m: PermissionModule) {
  const level = levelOf(selected, m);
  const noun = m.label.toLowerCase();
  const whose = hasScope(m) ? (scopeOf(selected, m) === "own" ? `their own ${noun}` : `all ${noun} in their branch`) : noun;

  if (level === "none") return `No access to ${noun}.`;
  if (level === "view") return `Can see ${whose}.`;
  if (level === "edit") {
    const VERB: Record<string, string> = { create: "add", invite: "invite", edit: "edit", convert: "convert" };
    const verbs = [...new Set(m.permissions.map((p) => VERB[p.key.split(".")[1]!]).filter(Boolean))] as string[];
    return `Can ${joinWords(["see", ...verbs])} ${whose}.`;
  }
  if (level === "full") {
    const extras = m.permissions.filter((p) => tierOf(p.key) === "full" && !p.key.endsWith(".own")).map((p) => p.key.split(".")[1]!);
    const unique = [...new Set(extras)];
    return unique.length ? `Full control of ${whose}, including ${joinWords(unique)}.` : `Full control of ${whose}.`;
  }
  // Custom mix: say exactly what's ticked, e.g. "Can see own and add leads."
  const VERB: Record<string, string> = { view: "see", create: "add" };
  const phrases: string[] = [];
  for (const p of m.permissions) {
    if (!selected.includes(p.key)) continue;
    const [, action, range] = p.key.split(".");
    if (range === "own" && selected.includes(p.key.replace(/\.own$/, ".all"))) continue; // "all" covers it
    const verb = VERB[action!] ?? action!;
    phrases.push(range ? `${verb} ${range}` : verb);
  }
  return `Can ${joinWords(phrases)} ${noun}.`;
}

// Quick start.
export const readOnly = (modules: PermissionModule[]) => modules.flatMap((m) => keysFor(m, "view", "all"));
export const fullAccess = (modules: PermissionModule[]) => modules.flatMap((m) => keysFor(m, "full", "all"));

// Counting choices, not keys: an own/all pair is one choice.
export const choiceCount = (m: PermissionModule) => m.permissions.length - pairRows(m).length;
export const choicesOn = (selected: string[], m: PermissionModule) =>
  pairRows(m).filter((r) => rangeOf(selected, r) !== "none").length +
  m.permissions.filter((p) => !pairOf(m, p.key) && selected.includes(p.key)).length;

// A module's simple (on/off) permissions in three plain groups. Own/all pairs are shown separately (pairRows).
export function groupByTier(m: PermissionModule) {
  const groups = [
    { tier: "view", title: "See", permissions: [] as Permission[] },
    { tier: "edit", title: "Add & change", permissions: [] as Permission[] },
    { tier: "full", title: "Manage", permissions: [] as Permission[] },
  ];
  for (const p of m.permissions) if (!pairOf(m, p.key)) groups.find((g) => g.tier === tierOf(p.key))!.permissions.push(p);
  return groups.filter((g) => g.permissions.length > 0);
}
