"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { api, BRANCH_KEY, clearSession } from "../../_lib/api";
import { BranchContext, type Branch } from "./BranchContext";
import styles from "./app.module.css";
import { can, PROJECT_ACCESS, UserContext, type Me } from "./UserContext";
import { BranchIcon, BrandMark, ChatIcon, HomeIcon, LeadsIcon, MenuIcon, PlusIcon, SettingsIcon, SignOutIcon, ProjectIcon } from "./icons";
import { settingsLinks } from "../settings/links";

type Form = { id: string; name: string; _count?: { leads: number } };

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
}

// Sidebar on the left, page on the right. Used by (dashboard)/layout.tsx.
export default function Shell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<Me | null>(null);
  const [forms, setForms] = useState<Form[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState(""); // the branch the owner has entered ("" = at company level)
  const [branchReady, setBranchReady] = useState(false); // false until we know which branch (if any) is entered
  const leftBranch = useRef(false); // true after "All branches", so a one-branch company isn't pushed straight back in

  // Who is logged in? If not logged in, the api interceptor sends us to /login.
  useEffect(() => {
    api
      .get("/auth/me")
      .then((res) => setUser(res.data.user))
      .catch(() => {});
  }, []);

  // Forms for the Leads menu. Reloads on page change, so a new form shows up right away.
  useEffect(() => {
    api
      .get("/forms")
      .then((res) => setForms(res.data.forms))
      .catch(() => setForms([]));
    setMenuOpen(false); // close the mobile menu after navigating
  }, [pathname]);

  // Owner, or a role with "branches.management" (e.g. the owner's PA): they pick a branch first, then work inside it.
  const seesAllBranches = can(user, "branches.management");
  const [branchReload, setBranchReload] = useState(0);
  useEffect(() => {
    if (!seesAllBranches) return;
    api
      .get("/branches")
      .then((res) => {
        const list: Branch[] = res.data.branches;
        setBranches(list);
        const saved = localStorage.getItem(BRANCH_KEY) ?? "";
        // a branch that no longer exists falls back to the Branches screen
        const valid = list.some((b) => b.id === saved) ? saved : "";
        if (!valid) localStorage.removeItem(BRANCH_KEY);
        setBranchId(valid);
      })
      .catch(() => setBranches([]))
      .finally(() => setBranchReady(true));
  }, [seesAllBranches, pathname, branchReload]);

  function setBranch(id: string) {
    if (id) localStorage.setItem(BRANCH_KEY, id);
    else localStorage.removeItem(BRANCH_KEY);
    setBranchId(id);
  }

  // Home and Leads show one branch's data, so these people must be inside a branch to use them.
  const branch = branches.find((b) => b.id === branchId);
  const atCompany = seesAllBranches && !branch;
  // Forms and their fields are company-wide; only Home and a form's leads belong to one branch.
  const formLeads = pathname.match(/^\/leads\/(?!new$)([^/]+)$/)?.[1]; // the form id on /leads/<formId>
  const isBranchPage = pathname === "/home" || pathname.startsWith("/projects") || !!formLeads;
  useEffect(() => {
    if (!atCompany || !branchReady || !isBranchPage) return;
    // a company with a single branch never has to choose
    if (branches.length === 1 && !leftBranch.current) setBranch(branches[0]!.id);
    // no branch open: a form opens on its fields (company-wide), not on one branch's leads
    else router.replace(formLeads ? `/leads/${formLeads}/fields` : "/branches");
  }, [atCompany, branchReady, isBranchPage, formLeads, branches, router]);

  function leaveBranch() {
    leftBranch.current = true;
    setBranch("");
    router.push("/branches");
  }

  // Escape closes the mobile menu.
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  async function signOut() {
    // Tell the backend to cancel the refresh token. Even if that fails
    // (server down), we still clear everything here.
    await api.post("/auth/logout").catch(() => {});
    clearSession();
    toast.success("Signed out.");
    router.replace("/login");
  }

  const isActive = (href: string) => pathname === href;
  const canSeeForms = ["forms.view", "leads.view.own", "leads.view.all"].some((key) => can(user, key));
  const navClass = (href: string, extra = "") =>
    [styles.navItem, isActive(href) ? styles.navActive : "", extra].filter(Boolean).join(" ");

  return (
    <div className={styles.shell}>
      {/* Mobile top bar */}
      <header className={styles.topbar}>
        <Link href={atCompany ? "/branches" : "/home"} className={styles.brand}>
          <BrandMark className={styles.brandMark} />
          CRM
        </Link>
        <button
          type="button"
          className={styles.menuBtn}
          onClick={() => setMenuOpen(true)}
          aria-label="Open menu"
          aria-expanded={menuOpen}
          aria-controls="app-sidebar"
        >
          <MenuIcon />
        </button>
      </header>

      {menuOpen && <button type="button" className={styles.scrim} aria-label="Close menu" onClick={() => setMenuOpen(false)} />}

      <aside id="app-sidebar" className={`${styles.sidebar} ${menuOpen ? styles.sidebarOpen : ""}`}>
        <Link href={atCompany ? "/branches" : "/home"} className={styles.brand}>
          <BrandMark className={styles.brandMark} />
          CRM
        </Link>

        {/* Inside a branch: its name, and the way back out */}
        {seesAllBranches && branch && (
          <div className={styles.inBranch}>
            <button type="button" className={styles.backLink} onClick={leaveBranch}>
              ← All branches
            </button>
            <p className={styles.branchName}>{branch.name}</p>
          </div>
        )}

        {/* Managers and staff: the branch they work in (they can't leave it) */}
        {!seesAllBranches && user?.branch && (
          <div className={styles.inBranch}>
            <p className={styles.branchName}>{user.branch.name}</p>
          </div>
        )}

        <nav aria-label="Main">
          <p className={styles.navLabel}>{atCompany ? "Company" : "Workspace"}</p>
          <div className={styles.nav}>
            {atCompany ? (
              <Link href="/branches" className={navClass("/branches")} aria-current={isActive("/branches") ? "page" : undefined}>
                <BranchIcon className={styles.navIcon} />
                <span className={styles.navText}>Branches</span>
                <span className={styles.navCount}>{branches.length}</span>
              </Link>
            ) : (
              <Link href="/home" className={navClass("/home")} aria-current={isActive("/home") ? "page" : undefined}>
                <HomeIcon className={styles.navIcon} />
                <span className={styles.navText}>Home</span>
              </Link>
            )}
            {can(user, "whatsapp.management") && (
              <Link href="/whatsapp" className={navClass("/whatsapp")} aria-current={isActive("/whatsapp") ? "page" : undefined}>
                <ChatIcon className={styles.navIcon} />
                <span className={styles.navText}>WhatsApp</span>
              </Link>
            )}
            {/* Projects belong to a branch, so the link only shows inside one */}
            {!atCompany && PROJECT_ACCESS.some((key) => can(user, key)) && (
              <Link href="/projects" className={navClass("/projects", pathname.startsWith("/projects/") ? styles.navActive : "")} aria-current={isActive("/projects") ? "page" : undefined}>
                <ProjectIcon className={styles.navIcon} />
                <span className={styles.navText}>Projects</span>
              </Link>
            )}
            {canSeeForms && (
              <>
            <Link href="/leads" className={navClass("/leads")} aria-current={isActive("/leads") ? "page" : undefined}>
              <LeadsIcon className={styles.navIcon} />
              <span className={styles.navText}>Lead forms</span>
              <span className={styles.navCount}>{forms.length}</span>
            </Link>

            <div className={styles.subnav}>
              {forms.map((form) => {
                const href = atCompany ? `/leads/${form.id}/fields` : `/leads/${form.id}`;
                const active = pathname.startsWith(href);
                return (
                  <Link
                    key={form.id}
                    href={href}
                    className={[styles.navItem, active ? styles.navActive : ""].join(" ")}
                    aria-current={active ? "page" : undefined}
                  >
                    <span className={styles.navText}>{form.name}</span>
                    {form._count && <span className={styles.navCount}>{form._count.leads}</span>}
                  </Link>
                );
              })}
              {can(user, "forms.create") && (
                <Link href="/leads/new" className={navClass("/leads/new", styles.navNew)}>
                  <PlusIcon className={styles.navIcon} />
                  <span className={styles.navText}>New form</span>
                </Link>
              )}
            </div>
              </>
            )}
          </div>

          {/* Company setup lives in Settings, not in the daily menu */}
          {settingsLinks(user).length > 0 && (
            <div className={styles.navGroup}>
              <div className={styles.nav}>
                <Link
                  href="/settings"
                  className={[styles.navItem, pathname.startsWith("/settings") ? styles.navActive : ""].join(" ")}
                  aria-current={pathname.startsWith("/settings") ? "page" : undefined}
                >
                  <SettingsIcon className={styles.navIcon} />
                  <span className={styles.navText}>Settings</span>
                </Link>
              </div>
            </div>
          )}
        </nav>

        <div className={styles.user}>
          {/* Your name opens your profile; sign out stays separate */}
          <Link
            href="/profile"
            className={`${styles.userLink} ${isActive("/profile") ? styles.userLinkActive : ""}`}
            aria-current={isActive("/profile") ? "page" : undefined}
            title="Your profile"
          >
            <span className={styles.avatar} aria-hidden="true">
              {user ? initials(user.name) : ""}
            </span>
            <span className={styles.userText}>
              <span className={styles.userName}>{user?.name}</span>
              <span className={styles.userEmail}>{user?.role.name ?? user?.email}</span>
            </span>
          </Link>
          <button type="button" className={styles.signOut} onClick={signOut} aria-label="Sign out" title="Sign out">
            <SignOutIcon />
          </button>
        </div>
      </aside>

      <main className={styles.main}>
        <div className={styles.mainInner}>
          <UserContext value={user}>
            <BranchContext value={{ branches, branchId, setBranch, reloadBranches: () => setBranchReload((n) => n + 1) }}>
              <div key={branchId}>{atCompany && isBranchPage ? null : children}</div>
            </BranchContext>
          </UserContext>
        </div>
      </main>
    </div>
  );
}
