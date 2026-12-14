"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import { api, errorMessage } from "../../../_lib/api";
import { RequirePermission } from "../../_components/Can";
import app from "../../_components/app.module.css";
import Steps from "../_components/Steps";
import styles from "../_components/leads.module.css";

// Step 1: name the form. On the right, the card it will become in the forms grid, filled in as you type.
export default function CreateFormPage() {
  return (
    <RequirePermission permission="forms.create">
      <CreateForm />
    </RequirePermission>
  );
}

function CreateForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.post("/forms", { name: name.trim(), description: description.trim() });
      toast.success(`“${name.trim()}” created. Now add its fields.`);
      // Next keeps this page's state for when you come back, so leave it clean.
      setSaving(false);
      setName("");
      setDescription("");
      router.push(`/leads/${res.data.form.id}/fields`);
    } catch (err) {
      setSaving(false);
      toast.error(errorMessage(err));
    }
  }

  return (
    <>
      <ol className={app.crumbs}>
        <li>
          <Link href="/leads">Lead forms</Link>
        </li>
        <li aria-current="page">New form</li>
      </ol>

      <Steps current={1} />
      <header className={app.pageHead}>
        <div>
          <h1 className={app.title}>New form</h1>
          <p className={app.sub}>Name the place these leads will live. You’ll choose its fields next.</p>
        </div>
      </header>

      <div className={styles.builder}>
        <form onSubmit={handleSubmit} className={styles.builderCard}>
          <div className={styles.builderGroup}>
            <label htmlFor="form-name" className={app.label}>
              Form name
            </label>
            <input
              id="form-name"
              className={app.input}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Website enquiry"
              maxLength={80}
              required
              autoFocus
            />
            <p className={app.hint}>Short and clear — your team sees it in the sidebar.</p>
          </div>

          <div className={styles.builderGroup}>
            <label htmlFor="form-desc" className={app.label}>
              Description <span className={app.muted}>(optional)</span>
            </label>
            <textarea
              id="form-desc"
              className={app.textarea}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What kind of leads come here?"
              maxLength={200}
            />
          </div>

          <div className={styles.builderActions}>
            <Link href="/leads" className={app.btnGhost}>
              Cancel
            </Link>
            <button type="submit" className={app.btn} disabled={saving || !name.trim()}>
              {saving ? "Creating…" : "Create & add fields →"}
            </button>
          </div>
        </form>

        {/* Live preview: exactly the card from the forms grid */}
        <aside className={styles.previewBox} aria-label="Preview">
          <p className={styles.previewLabel}>Preview</p>
          <div className={styles.formCard} aria-hidden="true">
            <span className={styles.arrow}>→</span>
            <p className={styles.formName}>{name.trim() || "Untitled form"}</p>
            <p className={styles.formDesc}>{description.trim() || "Your description shows here."}</p>
            <div className={styles.formStats}>
              <p className={styles.formCount}>
                0<span className={styles.formCountLabel}>leads</span>
              </p>
              <p className={styles.formMeta}>
                0 fields
                <br />
                Just now
              </p>
            </div>
          </div>
          <p className={styles.previewNote}>This is how it appears in Lead forms.</p>
        </aside>
      </div>
    </>
  );
}
