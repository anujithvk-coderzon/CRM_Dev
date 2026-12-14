import type { Metadata } from "next";
import ForgotPasswordView from "./_components/ForgotPasswordView";

export const metadata: Metadata = {
  title: "Forgot password · CRM",
  description: "Get a link to reset your CRM password.",
};

export default function ForgotPasswordPage() {
  return <ForgotPasswordView />;
}
