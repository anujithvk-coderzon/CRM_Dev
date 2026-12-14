"use client";

import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import AuthShell from "../../_components/auth/AuthShell";
import styles from "../../_components/auth/auth.module.css";
import { api, errorMessage } from "../../_lib/api";

const STORY = {
  eyebrow: "Account help",
  headline: (
    <>
      Back in, <em>in a minute.</em>
    </>
  ),
  lede: "Enter the email you sign in with. If it has an account, we’ll send a link to choose a new password.",
};

// Ask for a reset link. The answer is the same whether or not the email has an account.
export default function ForgotPasswordView() {
  const uid = useId();
  const [email, setEmail] = useState("");
  const [touched, setTouched] = useState(false);
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [sentTo, setSentTo] = useState("");

  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const error = touched && !valid ? "Enter a valid email" : undefined;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (!valid) {
      document.getElementById(`${uid}-email`)?.focus();
      return;
    }
    setStatus("sending");
    try {
      await api.post("/auth/forgot-password", { email: email.trim().toLowerCase() });
      setSentTo(email.trim().toLowerCase());
      setStatus("sent");
    } catch (err) {
      setStatus("idle");
      toast.error(errorMessage(err));
    }
  }

  if (status === "sent") {
    return (
      <AuthShell {...STORY} connected={5}>
        <div className={styles.form}>
          <header className={styles.formHead}>
            <p className={styles.eyebrowDark}>Check your inbox</p>
            <h2 className={styles.title}>Link on its way</h2>
            <p className={styles.sub} role="status">
              If <strong>{sentTo}</strong> has an account, we’ve sent a link to reset the password. It works once and expires in 1
              hour. Don’t see it? Check spam, or try again in a few minutes.
            </p>
          </header>
          <Link href="/login" className={styles.submit}>
            <span>Back to sign in</span>
            <span className={styles.submitArrow} aria-hidden="true">
              →
            </span>
          </Link>
          <p className={styles.formFoot}>
            Wrong email?{" "}
            <button type="button" className={`${styles.textLink} ${styles.textButton}`} onClick={() => setStatus("idle")}>
              Use another one
            </button>
          </p>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell {...STORY} connected={valid ? 5 : 0}>
      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <header className={styles.formHead}>
          <p className={styles.eyebrowDark}>Forgot password</p>
          <h2 className={styles.title}>Reset your password</h2>
          <p className={styles.sub}>We’ll email you a link to choose a new one.</p>
        </header>

        <div className={styles.group}>
          <label htmlFor={`${uid}-email`} className={styles.label}>
            Email
          </label>
          <input
            id={`${uid}-email`}
            type="email"
            className={styles.input}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onBlur={() => setTouched(true)}
            autoComplete="email"
            inputMode="email"
            spellCheck={false}
            autoFocus
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${uid}-email-error` : undefined}
            disabled={status !== "idle"}
          />
          {error && (
            <p id={`${uid}-email-error`} className={styles.fieldError}>
              {error}
            </p>
          )}
        </div>

        <button type="submit" className={styles.submit} disabled={status !== "idle"} aria-busy={status === "sending"}>
          <span>{status === "sending" ? "Sending…" : "Send reset link"}</span>
          <span className={styles.submitArrow} aria-hidden="true">
            →
          </span>
        </button>
        <p className={styles.formFoot}>
          Remembered it?{" "}
          <Link href="/login" className={styles.textLink}>
            Sign in
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
