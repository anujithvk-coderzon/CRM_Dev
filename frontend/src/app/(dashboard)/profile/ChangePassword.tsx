"use client";

import axios from "axios";
import { useId, useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import { api, errorMessage, saveSession } from "../../_lib/api";
import { PASSWORD_RULES, passwordProblem } from "../../_lib/password";
import app from "../_components/app.module.css";
import styles from "./profile.module.css";

type Field = "current_password" | "password" | "confirm_password";
type Errors = Partial<Record<Field, string>>;
const EMPTY: Record<Field, string> = { current_password: "", password: "", confirm_password: "" };

// Change your password while signed in. This device stays signed in; other devices are signed out.
export default function ChangePassword() {
  const uid = useId();
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);

  function update(f: Field, v: string) {
    setValues((prev) => ({ ...prev, [f]: v }));
    setErrors((prev) => ({ ...prev, [f]: undefined }));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const found: Errors = {};
    if (!values.current_password) found.current_password = "Enter your current password";
    const problem = passwordProblem(values.password);
    if (problem) found.password = problem;
    else if (values.password === values.current_password) found.password = "Choose a password different from your current one";
    if (!values.confirm_password) found.confirm_password = "Confirm your new password";
    else if (values.confirm_password !== values.password) found.confirm_password = "Passwords do not match";
    setErrors(found);
    if (Object.keys(found).length) {
      document.getElementById(`${uid}-${Object.keys(found)[0]}`)?.focus();
      return;
    }

    setSaving(true);
    try {
      const res = await api.post("/auth/change-password", values);
      if (res.data?.accessToken) saveSession(res.data.accessToken); // stay signed in with the new session
      toast.success("Password changed. Your other devices have been signed out.");
      setValues(EMPTY);
    } catch (err) {
      const data = axios.isAxiosError(err) ? err.response?.data : undefined;
      const next: Errors = {};
      for (const item of (data?.errors ?? []) as { field: Field; message: string }[]) next[item.field] ??= item.message;
      if (data?.message === "Your current password is incorrect") next.current_password = data.message;
      setErrors(next);
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const input = (f: Field, label: string, autoComplete: string) => (
    <div className={styles.pwGroup}>
      <label htmlFor={`${uid}-${f}`} className={app.label}>
        {label}
      </label>
      <input
        id={`${uid}-${f}`}
        type={show ? "text" : "password"}
        className={`${app.input} ${errors[f] ? styles.invalid : ""}`}
        value={values[f]}
        onChange={(e) => update(f, e.target.value)}
        autoComplete={autoComplete}
        aria-invalid={errors[f] ? true : undefined}
        aria-describedby={errors[f] ? `${uid}-${f}-error` : undefined}
        disabled={saving}
      />
      {errors[f] && (
        <p id={`${uid}-${f}-error`} className={styles.error}>
          {errors[f]}
        </p>
      )}
    </div>
  );

  return (
    <section className={styles.password} aria-labelledby={`${uid}-title`}>
      <div className={styles.pwHead}>
        <div>
          <h2 id={`${uid}-title`} className={styles.canTitle}>
            Password
          </h2>
          <p className={app.muted}>Changing it signs you out on your other devices.</p>
        </div>
        <button type="button" className={styles.reveal} onClick={() => setShow((v) => !v)} aria-pressed={show}>
          {show ? "Hide passwords" : "Show passwords"}
        </button>
      </div>

      <form className={styles.pwForm} onSubmit={handleSubmit} noValidate>
        {input("current_password", "Current password", "current-password")}
        {input("password", "New password", "new-password")}
        {input("confirm_password", "Confirm new password", "new-password")}

        <ul className={styles.rules} aria-label="New password requirements">
          {PASSWORD_RULES.map((r) => {
            const ok = r.test(values.password);
            return (
              <li key={r.label} data-ok={ok}>
                <span className={styles.srOnly}>{ok ? "Met: " : "Not met: "}</span>
                {r.label}
              </li>
            );
          })}
        </ul>

        <div className={styles.pwActions}>
          <button type="submit" className={app.btn} disabled={saving}>
            {saving ? "Saving…" : "Change password"}
          </button>
        </div>
      </form>
    </section>
  );
}
