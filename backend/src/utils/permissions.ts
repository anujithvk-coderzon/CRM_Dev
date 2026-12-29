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
  // Not built yet: uncomment an area when its feature exists (nothing checks these keys today).
  // {
  // key: "contacts",
  // label: "Contacts",
  // category: "Sales",
  // permissions: [
  // { key: "contacts.view.own",   label: "View own contacts" },
  // { key: "contacts.view.all",   label: "View all contacts" },
  // { key: "contacts.create",     label: "Create contacts" },
  // { key: "contacts.edit.own",   label: "Edit own contacts" },
  // { key: "contacts.edit.all",   label: "Edit all contacts" },
  // { key: "contacts.delete.own", label: "Delete own contacts" },
  // { key: "contacts.delete.all", label: "Delete all contacts" },
  // { key: "contacts.assign",     label: "Assign contacts" },
  // { key: "contacts.import",     label: "Import contacts" },
  // { key: "contacts.export",     label: "Export contacts" },
  // ],
  // },
  // {
  // key: "deals",
  // label: "Deals",
  // category: "Sales",
  // permissions: [
  // { key: "deals.view.own",   label: "View own deals" },
  // { key: "deals.view.all",   label: "View all deals" },
  // { key: "deals.create",     label: "Create deals" },
  // { key: "deals.edit.own",   label: "Edit own deals" },
  // { key: "deals.edit.all",   label: "Edit all deals" },
  // { key: "deals.delete.own", label: "Delete own deals" },
  // { key: "deals.delete.all", label: "Delete all deals" },
  // { key: "deals.assign",     label: "Assign deals" },
  // { key: "deals.import",     label: "Import deals" },
  // { key: "deals.export",     label: "Export deals" },
  // ],
  // },
  // {
  // key: "tasks",
  // label: "Tasks",
  // category: "Activities",
  // permissions: [
  // { key: "tasks.view.own",   label: "View own tasks" },
  // { key: "tasks.view.all",   label: "View all tasks" },
  // { key: "tasks.create",     label: "Create tasks" },
  // { key: "tasks.edit.own",   label: "Edit own tasks" },
  // { key: "tasks.edit.all",   label: "Edit all tasks" },
  // { key: "tasks.delete.own", label: "Delete own tasks" },
  // { key: "tasks.delete.all", label: "Delete all tasks" },
  // { key: "tasks.assign",     label: "Assign tasks" },
  // ],
  // },
  // {
  // key: "reports",
  // label: "Reports",
  // category: "Analytics",
  // permissions: [
  // { key: "reports.view.own", label: "View own reports" },
  // { key: "reports.view.all", label: "View all reports" },
  // { key: "reports.create",   label: "Create reports" },
  // { key: "reports.edit",     label: "Edit reports" },
  // { key: "reports.delete",   label: "Delete reports" },
  // { key: "reports.export",   label: "Export reports" },
  // ],
  // },

  {
    key: "forms",
    label: "Forms",
    category: "Lead capture",
    permissions: [
      { key: "forms.view",   label: "View forms" },
      { key: "forms.create", label: "Create forms" },
      { key: "forms.edit",   label: "Edit forms and fields" },
  // { key: "forms.delete", label: "Delete forms" },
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
  // {
  // key: "settings",
  // label: "Settings",
  // category: "Administration",
  // permissions: [
  // { key: "settings.view", label: "View settings" },
  // { key: "settings.edit", label: "Edit company settings" },
  // ],
  // },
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
