export const PERMISSION_MODULES = [
  {
    key: "whatsapp",
    label:"Whatsapp",
    category:"Communication",
    permissions:[
      {
        key:"whatsapp.management", label:"View & Manage whatsapp communication"
      }
    ]
  },
  {
    key: "leads",
    label: "Leads",
    category: "Sales",
    permissions: [
      { key: "leads.view.own",   label: "View own leads" },
      { key: "leads.view.all",   label: "View all leads in their branch" },
      { key: "leads.create",     label: "Create leads" },
      { key: "leads.edit.own",   label: "Edit own leads" },
      { key: "leads.edit.all",   label: "Edit all leads in their branch" },
      { key: "leads.delete.own", label: "Delete own leads" },
      { key: "leads.delete.all", label: "Delete all leads in their branch" },
      { key: "leads.assign",     label: "Assign leads" },
      { key: "leads.import",     label: "Import leads" }
    ],
  },
  {
    key: "projects",
    label: "Projects",
    category: "Projects",
    permissions: [
      { key: "projects.view.own",  label: "View projects they are a member of" },
      { key: "projects.view.all",  label: "View all projects in their branch" },
      { key: "projects.create",    label: "Create projects" },
      { key: "projects.edit.own",  label: "Edit projects they lead" },
      { key: "projects.edit.all",  label: "Edit all projects in their branch" },
      { key: "projects.delete",    label: "Delete projects" },
      { key: "projects.members",   label: "Add and remove project members" },
    ],
  },
  {
  key: "tasks",
  label: "Tasks",
  category: "Activities",
  permissions: [
  { key: "tasks.view.own",   label: "View own tasks" },
  { key: "tasks.view.all",   label: "View all tasks" },
  { key: "tasks.create",     label: "Create tasks" },
  { key: "tasks.edit.own",   label: "Update the status of their own tasks" },
  { key: "tasks.edit.all",   label: "Edit all tasks" },
  { key: "tasks.delete",     label: "Delete tasks" },
  { key: "tasks.assign",     label: "Assign tasks" },
  ],
  },
  {
    key: "forms",
    label: "Forms",
    category: "Lead capture",
    permissions: [
      { key: "forms.view",   label: "View forms" },
      { key: "forms.create", label: "Create forms" },
      { key: "forms.edit",   label: "Edit forms and fields" },
    ],
  },
  {
    key: "users",
    label: "Users",
    category: "Administration",
    permissions: [
      { key: "users.view",   label: "View users" },
      { key: "users.invite", label: "Invite users" },
      { key: "users.edit",   label: "Edit users (name, role, access expiry)" },
      { key: "users.block",  label: "Block / unblock users" },
      { key: "users.delete", label: "Delete users" }
    ],
  },
  {
    key: "branches",
    label: "Branches",
    category: "Administration",
    permissions: [
      { key: "branches.management", label: "See and work in every branch (head office)" }
    ],
  },
  {
    key: "roles",
    label: "Roles",
    category: "Administration",
    permissions: [
      { key: "roles.view",   label: "View roles" },
      { key: "roles.create", label: "Create roles" },
      { key: "roles.edit",   label: "Edit roles" },
      { key: "roles.delete", label: "Delete roles" },
    ],
  },
] as const;

export const ALL_PERMISSIONS: string[] = PERMISSION_MODULES.flatMap((m) => m.permissions.map((p) => p.key));

export function can(rolePermissions: string[], key: string) {
  return rolePermissions.includes("*") || rolePermissions.includes(key);
}

export function modulesFor(rolePermissions: string[]) {
  if (rolePermissions.includes("*")) return PERMISSION_MODULES;
  return PERMISSION_MODULES
    .map((m) => ({ ...m, permissions: m.permissions.filter((p) => rolePermissions.includes(p.key)) }))
    .filter((m) => m.permissions.length > 0);
}
