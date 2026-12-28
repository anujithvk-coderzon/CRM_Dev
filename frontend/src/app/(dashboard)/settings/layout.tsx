"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useUser } from "../_components/UserContext";
import { settingsLinks } from "./links";
import styles from "./settings.module.css";

// Settings: company setup, kept out of the daily sidebar.
export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  const user = useUser();
  const pathname = usePathname();
  const links = settingsLinks(user);
  const groups = [...new Set(links.map((l) => l.group))];

  return (
    <div className={styles.settings} data-wide>
      <nav className={styles.nav} aria-label="Settings">
        <p className={styles.heading}>Settings</p>
        {groups.map((g) => (
          <div key={g} className={styles.group}>
            <p className={styles.groupLabel}>{g}</p>
            {links
              .filter((l) => l.group === g)
              .map((l) => {
                const active = pathname.startsWith(l.href);
                return (
                  <Link key={l.href} href={l.href} className={styles.link} aria-current={active ? "page" : undefined}>
                    {l.label}
                  </Link>
                );
              })}
          </div>
        ))}
      </nav>
      <div className={styles.content}>{children}</div>
    </div>
  );
}
