"use client";

import axios from "axios";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import AuthShell from "../../_components/auth/AuthShell";
import { SOURCES } from "../../_components/auth/SourceField";
import styles from "../../_components/auth/auth.module.css";
import { api, errorMessage } from "../../_lib/api";
import { PASSWORD_RULES, passwordProblem } from "../../_lib/password";

type Field = "password" | "confirm_password";
type Errors = Partial<Record<Field, string>>;

const STORY = {
  eyebrow: "Account help",
  headline: (
    <>
      A fresh <em>start.</em>
    </>
  ),
  lede: "Choose a new password for your account. You’ll be signed out everywhere, then sign in again with the new one.",
};

export default function ResetPasswordView() {
  const router = useRouter();
  const token = useSearchParams().get("token") ?? "";
  const uid = useId();
  const [values, setValues] = useState<Record<Field, string>>({ password: "", confirm_password: "" });
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [serverErrors, setServerErrors] = useState<Errors>({});
  const [show, setShow] = useState(false);
  const [status, setStatus] = useState<"idle" | "saving" | "done">("idle");
  const [linkError, setLinkError] = useState(token ? "" : "This reset link is incomplete.");

  const clientErrors: Errors = {};
  const problem = passwordProblem(values.password);
  if (problem) clientErrors.password = problem;
  if (!values.confirm_password) clientErrors.confirm_password = "Confirm your password";
  else if (values.confirm_password !== values.password) clientErrors.confirm_password = "Passwords do not match";
  const errorFor = (f: Field) => serverErrors[f] ?? (touched[f] ? clientErrors[f] : undefined);
  const validCount = (["password", "confirm_password"] as Field[]).filter((f) => !clientErrors[f]).length;
  const connected = status === "done" || validCount === 2 ? SOURCES.length : validCount * 2;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setTouched({ password: true, confirm_password: true });
    if (Object.keys(clientErrors).length) {
      document.getElementById(`${uid}-${Object.keys(clientErrors)[0]}`)?.focus();
      return;
    }
    setStatus("saving");
    try {
      const res = await api.post("/auth/reset-password", { token, ...values });
      setStatus("done");
      toast.success(res.data?.message || "Password changed. You can now sign in.");
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      setTimeout(() => router.push("/login"), reduce ? 300 : 1400);
    } catch (err) {
      setStatus("idle");
      const res = axios.isAxiosError(err) ? err.response : undefined;
      if (res?.status === 400 && res.data?.errors) {
        const next: Errors = {};
        for (const item of res.data.errors as { field: string; message: string }[]) {
          if (item.field === "token") setLinkError(item.message);
          else next[item.field as Field] ??= item.message;
        }
        setServerErrors(next);
        return;
      }
      if (res?.status === 400) {
        setLinkError(res.data?.message ?? "This reset link is invalid or has expired.");
        return;
      }
      toast.error(errorMessage(err));
    }
  }

  if (linkError) {
    return (
      <AuthShell {...STORY} connected={0}>
        <div className={styles.form}>
          <header className={styles.formHead}>
            <p className={styles.eyebrowDark}>Reset link</p>
            <h2 className={styles.title}>This link can’t be used</h2>
            <p className={styles.sub} role="alert">
              {linkError} Reset links work once and expire after 1 hour.
            </p>
          </header>
          <Link href="/forgot-password" className={styles.submit}>
            <span>Send a new link</span>
            <span className={styles.submitArrow} aria-hidden="true">
              →
            </span>
          </Link>
          <p className={styles.formFoot}>
            <Link href="/login" className={styles.textLink}>
              Back to sign in
            </Link>
          </p>
        </div>
      </AuthShell>
    );
  }

  const fieldProps = (f: Field) => {
    const err = errorFor(f);
    return {
      id: `${uid}-${f}`,
      name: f,
      value: values[f],
      onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
        setValues((prev) => ({ ...prev, [f]: e.target.value }));
        if (serverErrors[f]) setServerErrors((prev) => ({ ...prev, [f]: undefined }));
      },
      onBlur: () => setTouched((prev) => ({ ...prev, [f]: true })),
      "aria-invalid": err ? true : undefined,
      "aria-describedby": err ? `${uid}-${f}-error` : undefined,
      className: styles.input,
      disabled: status !== "idle",
      type: show ? "text" : "password",
      autoComplete: "new-password",
    };
  };

  return (
    <AuthShell {...STORY} connected={connected}>
      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <header className={styles.formHead}>
          <p className={styles.eyebrowDark}>Reset password</p>
          <h2 className={styles.title}>Choose a new password</h2>
          <p className={styles.sub}>Pick something you haven’t used here before.</p>
        </header>

        <div className={styles.group}>
          <div className={styles.labelRow}>
            <label htmlFor={`${uid}-password`} className={styles.label}>
              New password
            </label>
            <button type="button" className={styles.reveal} onClick={() => setShow((v) => !v)} aria-pressed={show}>
              {show ? "Hide" : "Show"}
            </button>
          </div>
          <input {...fieldProps("password")} autoFocus />
          <ul className={styles.rules} aria-label="Password requirements">
            {PASSWORD_RULES.map((r) => {
              const ok = r.test(values.password);
              return (
                <li key={r.label} className={ok ? styles.ruleOk : undefined}>
                  <span className={styles.srOnly}>{ok ? "Met: " : "Not met: "}</span>
                  {r.label}
                </li>
              );
            })}
          </ul>
          {serverErrors.password && (
            <p id={`${uid}-password-error`} className={styles.fieldError}>
              {serverErrors.password}
            </p>
          )}
        </div>

        <div className={styles.group}>
          <label htmlFor={`${uid}-confirm_password`} className={styles.label}>
            Confirm new password
          </label>
          <input {...fieldProps("confirm_password")} />
          {errorFor("confirm_password") && (
            <p id={`${uid}-confirm_password-error`} className={styles.fieldError}>
              {errorFor("confirm_password")}
            </p>
          )}
        </div>

        <button type="submit" className={styles.submit} disabled={status !== "idle"} aria-busy={status === "saving"}>
          <span>{status === "saving" ? "Saving…" : status === "done" ? "Password changed" : "Save new password"}</span>
          <span className={styles.submitArrow} aria-hidden="true">
            →
          </span>
        </button>
      </form>
    </AuthShell>
  );
}
