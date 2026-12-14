import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthPending } from "../_components/auth/AuthShell";
import ResetPasswordView from "./_components/ResetPasswordView";

export const metadata: Metadata = {
  title: "Choose a new password · CRM",
  description: "Set a new password for your CRM account.",
};

// Suspense is needed because the view reads ?token= from the URL.
export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<AuthPending />}>
      <ResetPasswordView />
    </Suspense>
  );
}
