"use client";

import { createContext, useContext } from "react";

// The logged-in user, as returned by GET /auth/me.
export type Me = {
  id: string;
  name: string;
  email: string;
  isOwner: boolean;
  status: string;
  branch?: { id: string; name: string } | null; // empty for the owner and head office, who sit above branches
  role: { id: string; name: string; permissions: string[] };
};

// Shell loads the user once and shares it with every dashboard page.
export const UserContext = createContext<Me | null>(null);

// In any dashboard page: const user = useUser();  (null while loading)
export function useUser() {
  return useContext(UserContext);
}

// Same rule as the backend's can(): "*" means every permission.
// Only for showing/hiding buttons. The backend still does the real check.
// Any project permission opens Projects (the backend routes use the same list).
// any task permission lets you see a project's tasks, like the backend route
export const TASK_ACCESS = ["tasks.view.own", "tasks.view.all", "tasks.create", "tasks.edit.own", "tasks.edit.all", "tasks.delete", "tasks.assign", "branches.management"];
export const PROJECT_ACCESS = ["projects.view.own", "projects.view.all", "projects.create", "projects.edit.own", "projects.edit.all", "projects.delete", "projects.members", "branches.management"];

export function can(user: Me | null, key: string) {
  if (!user) return false;
  return user.role.permissions.includes("*") || user.role.permissions.includes(key);
}

// Roles this user is allowed to give someone (invite / change role):
// never Owner, and only roles whose every permission the user has too.
// The backend checks the same rule; this just hides roles that would be refused.
export function assignableRoles<R extends { name: string; permissions: string[] }>(user: Me | null, roles: R[]) {
  return roles.filter((r) => r.name !== "Owner" && r.permissions.every((key) => can(user, key)));
}

// Can this user edit or delete this role? Never the Owner role.
// Anyone but the owner: not their own role, and not a role with permissions they don't have.
// Returns the reason when they can't, so the UI can say why.
export function roleLock(user: Me | null, role: { id: string; name: string; permissions: string[] }): string | null {
  if (role.name === "Owner") return "Built in";
  if (!user) return "Not allowed";
  if (user.role.permissions.includes("*")) return null;
  if (user.role.id === role.id) return "Your role";
  if (!role.permissions.every((key) => can(user, key))) return "Above your access";
  return null;
}
