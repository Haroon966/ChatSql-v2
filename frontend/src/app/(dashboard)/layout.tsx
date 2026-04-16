import { AppSidebar } from "@/components/AppSidebar";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { SystemHealthBanner } from "@/components/SystemHealthBanner";
import { TopNav } from "@/components/TopNav";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-screen overflow-hidden bg-surface-0">
      <AppSidebar />
      <div className="dashboard-main-bg relative flex min-h-0 min-w-0 flex-1 flex-col">
        <SystemHealthBanner />
        <TopNav />
        <main className="relative z-[1] flex min-h-0 flex-1 flex-col overflow-auto px-4 py-5 md:px-8 md:py-7">
          <ErrorBoundary>{children}</ErrorBoundary>
        </main>
      </div>
    </div>
  );
}
