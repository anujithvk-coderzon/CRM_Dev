import { can, type Me } from "../_components/UserContext";

// The settings pages, each shown only to people who may use it.
export function settingsLinks(user: Me | null) {
  return [
    { group: "Company", href: "/settings/roles", label: "Roles & permissions", show: can(user, "roles.view") },
    { group: "Team", href: "/settings/users", label: "Users", show: can(user, "users.view") },
  ].filter((l) => l.show);
}

