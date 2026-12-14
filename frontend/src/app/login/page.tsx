import type { Metadata } from "next";
import LoginView from "./_components/LoginView";

export const metadata: Metadata = {
  title: "Sign in · CRM",
  description: "Sign in to your CRM workspace.",
};

export default function LoginPage() {
  return <LoginView />;
}
