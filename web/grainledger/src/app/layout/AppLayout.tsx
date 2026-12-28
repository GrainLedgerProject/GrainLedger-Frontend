import { AppHeader } from "@/app/layout/AppHeader";
import { AppSidebar } from "@/app/layout/AppSidebar";
import { CompanyContextBar } from "@/app/layout/CompanyContextBar";
import { ErrorBoundary } from "@/shared/ui/ErrorBoundary";
import { GlobalSearchModal } from "@/app/layout/GlobalSearchModal";
import React, { useEffect, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { Outlet, useLocation } from "react-router-dom";
import { useUiStore } from "@/app/store/uiStore";

const mobileViewport = "(max-width: 1023px)";
const getMobileViewport = () => window.matchMedia?.(mobileViewport).matches ?? false;

function subscribeToViewport(notify: () => void) {
  const media = window.matchMedia?.(mobileViewport);
  media?.addEventListener?.("change", notify);
  return () => media?.removeEventListener?.("change", notify);
}

export const AppLayout: React.FC = () => {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const isMobileViewport = useSyncExternalStore(subscribeToViewport, getMobileViewport, () => false);
  const menuOpen = useUiStore((state) => state.isMobileSidebarOpen);
  const setMenuOpen = useUiStore((state) => state.setMobileSidebarOpen);
  const drawerOpen = isMobileViewport && menuOpen;

  useEffect(() => {
    if (!isMobileViewport) setMenuOpen(false);
  }, [isMobileViewport, setMenuOpen]);

  return (
    <div className="app-workspace min-h-dvh bg-surface-canvas flex flex-row selection:bg-accent-primary/20 selection:text-accent-primary">
      <a
        href="#workspace-main"
        inert={drawerOpen}
        onClick={(event) => {
          event.preventDefault();
          document.getElementById("workspace-main")?.focus();
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-surface-base focus:p-3"
      >
        {t("common.skipToContent", "Bỏ qua điều hướng, đến nội dung chính")}
      </a>
      {/* App Sidebar */}
      <AppSidebar isMobileViewport={isMobileViewport} />

      {/* Main Workspace Area */}
      <div inert={drawerOpen} className="flex-1 flex flex-col min-w-0 overflow-x-clip">
        <AppHeader />
        <CompanyContextBar />

        {/* Content Outlet with Error Boundary */}
        <main id="workspace-main" tabIndex={-1} className="flex-1 p-4 sm:p-6 lg:p-8 w-full mx-auto">
          <ErrorBoundary key={pathname}>
            <Outlet />
          </ErrorBoundary>
        </main>

        {/* Minimal Operational Footer — Apple-style clean */}
        <footer
          data-ui-detail="secondary"
          className="border-t border-ink-tertiary/10 py-4 px-6 text-xs text-ink-tertiary flex flex-col sm:flex-row items-center justify-between gap-2 bg-surface-base"
        >
          <div className="flex items-center gap-3">
            <img
              src="/favicon.svg"
              alt="GrainLedger"
              className="h-5 w-5 shrink-0 opacity-60"
            />
            <span className="text-xs">
              GrainLedger © 2026 — Tiền Giang, Vietnam
            </span>
          </div>
          <div className="flex items-center gap-4 text-xs text-ink-tertiary/70">
            <span>
              {t("common.isoComplianceFooter", "ISO 22095:2020 Mass Balance")}
            </span>
            <span>{t("common.versionFooter", "v1.0.0-dev")}</span>
          </div>
        </footer>
      </div>

      {/* Global Cmd+K Search Modal */}
      <GlobalSearchModal />
    </div>
  );
};
