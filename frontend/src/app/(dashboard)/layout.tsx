import { Suspense } from "react";
import Shell from "./_components/Shell";

// Shared by every page inside (dashboard).
// Suspense is needed because the sidebar reads the current URL (usePathname).
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={null}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}
