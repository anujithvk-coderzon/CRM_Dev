"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "../../_lib/api";
import { Can, RequirePermission } from "../_components/Can";
import app from "../_components/app.module.css";
import styles from "./_components/leads.module.css";

type Form = {
  id: string;
  name: string;
  description: string | null;
  createdAt: string;
  _count: { fields: number; leads: number };
};

const shortDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

// Every form as a card: how many leads it holds, one click to open them.
export default function LeadsPage() {
  return (
    <RequirePermission permission={["forms.view", "leads.view.own", "leads.view.all"]}>
      <LeadForms />
    </RequirePermission>
  );
}

function LeadForms() {
  const [forms, setForms] = useState<Form[] | null>(null);

  useEffect(() => {
    api
      .get("/forms")
      .then((res) => setForms(res.data.forms))
      .catch(() => setForms([]));
  }, []);

  const total = forms?.reduce((n, f) => n + f._count.leads, 0) ?? 0;

  return (
    <>
      <header className={app.pageHead}>
        <div>
          <p className={app.eyebrow}>Leads</p>
          <h1 className={app.title}>Lead forms</h1>
          <p className={app.sub}>
            {forms && forms.length > 0
              ? `${total} ${total === 1 ? "lead" : "leads"} across ${forms.length} ${forms.length === 1 ? "form" : "forms"}. Open a form to work its leads.`
              : "Each form is a place leads are sorted into, with its own fields."}
          </p>
        </div>
        <Can permission="forms.create">
          <div className={app.actions}>
            <Link href="/leads/new" className={app.btn}>
              New form
            </Link>
          </div>
        </Can>
      </header>

      {forms === null ? (
        <div className={styles.formGrid} aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className={styles.formCard}>
              <div className={app.skeleton} style={{ width: "60%" }} />
              <div className={app.skeleton} style={{ width: "85%", marginTop: 10 }} />
            </div>
          ))}
        </div>
      ) : forms.length === 0 ? (
        <div className={app.empty}>
          <p className={app.emptyTitle}>No forms yet</p>
          <p className={app.emptyText}>Create a form like “Website enquiry” or “Course admission” to start collecting leads.</p>
          <Can permission="forms.create">
            <Link href="/leads/new" className={app.btn}>
              Create your first form
            </Link>
          </Can>
        </div>
      ) : (
        <div className={styles.formGrid}>
          {forms.map((form) => (
            <Link key={form.id} href={`/leads/${form.id}`} className={styles.formCard}>
              <span className={styles.arrow} aria-hidden="true">
                →
              </span>
              <p className={styles.formName}>{form.name}</p>
              {form.description && <p className={styles.formDesc}>{form.description}</p>}
              <div className={styles.formStats}>
                <p className={styles.formCount}>
                  {form._count.leads}
                  <span className={styles.formCountLabel}>{form._count.leads === 1 ? "lead" : "leads"}</span>
                </p>
                <p className={styles.formMeta}>
                  {form._count.fields} {form._count.fields === 1 ? "field" : "fields"}
                  <br />
                  Since {shortDate(form.createdAt)}
                </p>
              </div>
            </Link>
          ))}
          <Can permission="forms.create">
            <Link href="/leads/new" className={`${styles.formCard} ${styles.newCard}`}>
              <span className={styles.plus} aria-hidden="true">
                +
              </span>
              <p className={styles.formName}>New form</p>
              <p className={styles.formDesc}>A new place to collect a kind of lead.</p>
            </Link>
          </Can>
        </div>
      )}
    </>
  );
}
