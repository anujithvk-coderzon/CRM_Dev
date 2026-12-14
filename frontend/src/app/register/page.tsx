import type { Metadata } from "next";
import RegisterView from "./_components/RegisterView";

export const metadata: Metadata = {
  title: "Set up your workspace · CRM",
  description: "Create the owner account for this CRM workspace.",
};

export default function RegisterPage() {
  return <RegisterView />;
}
