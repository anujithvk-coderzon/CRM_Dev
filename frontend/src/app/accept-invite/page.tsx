import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthPending } from "../_components/auth/AuthShell";
import AcceptInviteView from "./_components/AcceptInviteView";

export const metadata: Metadata = {
  title: "Join your team · CRM",
  description: "Accept your invitation and set up your account.",
};

// Suspense is needed because the view reads ?token= from the URL (useSearchParams).
export default function AcceptInvitePage() {
  return (
    <Suspense fallback={<AuthPending />}>
      <AcceptInviteView />
    </Suspense>
  );
}
