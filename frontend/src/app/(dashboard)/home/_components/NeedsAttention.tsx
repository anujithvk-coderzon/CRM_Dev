"use client";

import Link from "next/link";
import app from "../../_components/app.module.css";
import type { LeadSummary } from "./YourDay";
import styles from "./yourDay.module.css";

export type Attention = {
  unassigned: LeadSummary[];
  unassignedCount: number;
  ownerInactive: LeadSummary[];
  ownerInactiveCount: number;
};

// For people who see all leads: open leads nobody is working, so they can be (re)assigned.
export default function NeedsAttention({ attention }: { attention: Attention }) {
  const groups = [
    { key: "unassigned", label: "Unassigned", hint: "No one owns these yet", leads: attention.unassigned, count: attention.unassignedCount },
    { key: "inactive", label: "Owner can't sign in", hint: "Blocked, invited or access expired", leads: attention.ownerInactive, count: attention.ownerInactiveCount },
  ].filter((g) => g.count > 0);

  if (groups.length === 0) return null;

  return (
    <section className={app.section} aria-labelledby="needs-attention">
      <div className={app.sectionHead}>
        <h2 id="needs-attention" className={app.sectionTitle}>
          Needs attention
        </h2>
      </div>
      <div className={styles.board}>
        {groups.map((g) => (
          <div key={g.key} className={styles.group} data-group="attention">
            <p className={styles.groupLabel}>
              {g.label} <span className={styles.count}>{g.count}</span>
              <span className={styles.groupHint}>{g.hint}</span>
            </p>
            <ul className={styles.chips}>
              {g.leads.map((lead) => (
                <li key={lead.id}>
                  <Link href={`/leads/${lead.formId}?lead=${lead.id}`} className={styles.leadChip} title={`${lead.form.name} · open to assign`}>
                    {lead.name}
                    {lead.assignedTo && <small className={styles.owner}>{lead.assignedTo.name}</small>}
                    <span aria-hidden="true">›</span>
                  </Link>
                </li>
              ))}
              {g.count > g.leads.length && <li className={styles.more}>+{g.count - g.leads.length} more</li>}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
