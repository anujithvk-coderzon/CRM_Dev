"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { api, clearSession } from "../../_lib/api";
import styles from "./app.module.css";
import { can, UserContext, type Me } from "./UserContext";
import { BrandMark, HomeIcon, LeadsIcon, MenuIcon, PlusIcon, ShieldIcon, SignOutIcon, UsersIcon } from "./icons";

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
        <Link href="/home" className={styles.brand}>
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
        <Link href="/home" className={styles.brand}>
          <BrandMark className={styles.brandMark} />
          CRM
        </Link>

        <nav aria-label="Main">
          <p className={styles.navLabel}>Workspace</p>
          <div className={styles.nav}>
            <Link href="/home" className={navClass("/home")} aria-current={isActive("/home") ? "page" : undefined}>
              <HomeIcon className={styles.navIcon} />
              <span className={styles.navText}>Home</span>
            </Link>
            {canSeeForms && (
              <>
            <Link href="/leads" className={navClass("/leads")} aria-current={isActive("/leads") ? "page" : undefined}>
              <LeadsIcon className={styles.navIcon} />
              <span className={styles.navText}>Lead forms</span>
              <span className={styles.navCount}>{forms.length}</span>
            </Link>

            <div className={styles.subnav}>
              {forms.map((form) => {
                const href = `/leads/${form.id}`;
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

          {/* Team: each link needs its own permission (the owner has all) */}
          {(can(user, "users.view") || can(user, "roles.view")) && (
            <div className={styles.navGroup}>
              <p className={styles.navLabel}>Team</p>
              <div className={styles.nav}>
                {can(user, "users.view") && (
                  <Link href="/users" className={navClass("/users")} aria-current={isActive("/users") ? "page" : undefined}>
                    <UsersIcon className={styles.navIcon} />
                    <span className={styles.navText}>Users</span>
                  </Link>
                )}
                {can(user, "roles.view") && (
                  <Link
                    href="/roles"
                    className={[styles.navItem, pathname.startsWith("/roles") ? styles.navActive : ""].join(" ")}
                    aria-current={pathname.startsWith("/roles") ? "page" : undefined}
                  >
                    <ShieldIcon className={styles.navIcon} />
                    <span className={styles.navText}>Roles &amp; permissions</span>
                  </Link>
                )}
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
          <UserContext value={user}>{children}</UserContext>
        </div>
      </main>
    </div>
  );
}
