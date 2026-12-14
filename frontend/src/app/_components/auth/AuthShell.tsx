import type { ReactNode } from "react";
import styles from "./auth.module.css";
import SourceField, { SOURCES } from "./SourceField";

type Props = {
  eyebrow: string;
  headline: ReactNode;
  lede: string;
  /** How many lead sources are lit (0–5). */
  connected: number;
  children: ReactNode;
};

/** Shared two-column layout for register and login: product story on the left, form on the right. */
export default function AuthShell({ eyebrow, headline, lede, connected, children }: Props) {
  return (
    <main className={styles.page}>
      <section className={styles.story} aria-label="About this workspace">
        <p className={styles.eyebrow}>{eyebrow}</p>
        <h1 className={styles.headline}>{headline}</h1>
        <p className={styles.lede}>{lede}</p>

        <SourceField connected={connected} />

        <ol className={styles.chips} aria-hidden="true">
          {SOURCES.map((s, i) => (
            <li key={s} className={i < connected ? styles.chipOn : undefined}>
              {s}
            </li>
          ))}
        </ol>
      </section>

      <section className={styles.panel}>{children}</section>
    </main>
  );
}

/** Empty screen while we check which page is allowed (avoids flashing the wrong page). */
export function AuthPending() {
  return <main className={styles.page} aria-busy="true" />;
}
