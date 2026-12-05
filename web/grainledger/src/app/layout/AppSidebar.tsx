import { dashboardPaths } from "@/features/dashboard/paths";
import { getSidebarItems, type NavGroup } from "@/app/navigation/sidebarItems";
import { isPendingUserAccess } from "@/features/auth/api/sessionUser";
import { useAuthStore } from "@/app/store/authStore";
import { useUiStore } from "@/app/store/uiStore";
import { RoleChip } from "@/shared/ui/RoleChip";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import type { UserRole } from "@/shared/types/roles";
import { CaretDoubleLeft, CaretDown, X } from "@phosphor-icons/react";
import React, { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router-dom";

const GROUP_STORAGE_KEY = "grainledger_sidebar_groups";

type GroupCollapseState = Partial<Record<NavGroup, boolean>>;

export const AppSidebar: React.FC = () => {
  const { t } = useTranslation();
  const text = useWorkflowText();
  const user = useAuthStore((state) => state.user);

  const {
    isSidebarCollapsed,
    toggleSidebar,
    pendingOfflineCount,
    isMobileSidebarOpen,
    setMobileSidebarOpen,
  } = useUiStore();

  const location = useLocation();

  const role: UserRole = user?.role || "AUTHORIZED_STOCK_VIEWER";

  const pendingAccess = isPendingUserAccess(user);

  // Mobile viewport
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(max-width: 1023px)").matches
      : false,
  );

  // Group collapse state
  const [collapsedGroups, setCollapsedGroups] = useState<GroupCollapseState>(
    () => {
      try {
        if (typeof window === "undefined") return {};

        const saved = localStorage.getItem(GROUP_STORAGE_KEY);

        return saved ? JSON.parse(saved) : {};
      } catch {
        return {};
      }
    },
  );

  // Toggle individual group
  const toggleGroup = useCallback((group: NavGroup) => {
    setCollapsedGroups((current) => {
      const next = {
        ...current,
        [group]: !current[group],
      };

      try {
        localStorage.setItem(GROUP_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Continue without persistence if storage is unavailable.
      }

      return next;
    });
  }, []);

  // Save group state helper
  const saveGroupState = useCallback((next: GroupCollapseState) => {
    try {
      localStorage.setItem(GROUP_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Continue without persistence.
    }
  }, []);

  // Detect mobile viewport
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return;
    }

    const mql = window.matchMedia("(max-width: 1023px)");

    const update = () => setIsMobileViewport(mql.matches);

    update();

    mql.addEventListener?.("change", update);

    return () => mql.removeEventListener?.("change", update);
  }, []);

  // Close mobile sidebar
  const closeMobileSidebar = useCallback(() => {
    setMobileSidebarOpen(false);

    if (isMobileViewport && typeof document !== "undefined") {
      requestAnimationFrame(() => {
        document
          .querySelector<HTMLElement>('[data-mobile-menu-trigger="true"]')
          ?.focus();
      });
    }
  }, [isMobileViewport, setMobileSidebarOpen]);

  // Escape key closes mobile sidebar
  useEffect(() => {
    if (!isMobileSidebarOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeMobileSidebar();
      }
    };

    window.addEventListener("keydown", onKeyDown);

    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isMobileSidebarOpen, closeMobileSidebar]);

  const isHiddenMobile = isMobileViewport && !isMobileSidebarOpen;

  const showExpanded = !isSidebarCollapsed || isMobileSidebarOpen;

  // Navigation items
  const navItems = getSidebarItems(
    role,
    user?.permissions ?? [],
    t,
    pendingOfflineCount,
    { pendingAccess },
  );

  // Group labels
  const groupLabels: Record<NavGroup, string> = {
    overview: text("Tổng quan", "Overview"),
    operations: text("Nghiệp vụ & Vận hành", "Operations"),
    compliance: text("Tuân thủ & Kiểm nghiệm", "Compliance & Lab"),
    risk: text("Truy xuất & Rủi ro", "Trace & Risk"),
    config: text("Quản trị & Cấu hình", "Admin & Settings"),
  };

  // Determine active item
  const activeItem = navItems.find((item) => {
    return item.activeMatch
      ? item.activeMatch(location.pathname)
      : location.pathname === item.path ||
          (item.path !== dashboardPaths.home &&
            location.pathname.startsWith(item.path + "/"));
  });

  const activeGroup = activeItem?.group;

  // Automatically expand group containing current route
  useEffect(() => {
    if (!activeGroup || activeGroup === "overview") return;

    setCollapsedGroups((current) => {
      if (!current[activeGroup]) return current;

      const next = {
        ...current,
        [activeGroup]: false,
      };

      saveGroupState(next);

      return next;
    });
  }, [activeGroup, saveGroupState]);

  // Group navigation items while preserving their original order
  const navSections = navItems.reduce<
    Array<{
      group: NavGroup;
      items: typeof navItems;
    }>
  >((sections, item) => {
    const group = item.group ?? "operations";

    const lastSection = sections[sections.length - 1];

    if (lastSection?.group === group) {
      lastSection.items.push(item);
    } else {
      sections.push({
        group,
        items: [item],
      });
    }

    return sections;
  }, []);

  const distinctGroups = new Set(
    navItems.map((item) => item.group ?? "operations"),
  );

  const showGroupHeaders = distinctGroups.size > 1;

  return (
    <>
      {/* Mobile Backdrop */}
      {isMobileSidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-xs lg:hidden"
          onClick={closeMobileSidebar}
          aria-hidden="true"
        />
      )}

      <aside
        inert={isHiddenMobile ? true : undefined}
        aria-hidden={isHiddenMobile ? true : undefined}
        className={`fixed inset-y-0 left-0 lg:sticky lg:top-0 h-dvh shrink-0 overflow-hidden backdrop-blur-2xl bg-surface-base/95 lg:bg-surface-base/80 dark:bg-surface-base dark:shadow-lg border-r border-ink-tertiary/20 dark:border-surface-overlay flex flex-col transition-[width,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[width,transform] z-50 lg:z-40 shadow-[1px_0_3px_0_rgba(0,0,0,0.02)] ${
          isMobileSidebarOpen
            ? "translate-x-0 visible"
            : "-translate-x-full invisible lg:translate-x-0 lg:visible"
        } ${isSidebarCollapsed ? "lg:w-[68px] w-[260px]" : "w-[260px]"}`}
        aria-label={text("Điều hướng chính", "Sidebar Navigation")}
      >
        {/* Top Branding Section */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {/* Branding */}
          <div className="h-16 shrink-0 flex items-center justify-between px-[18px] border-b border-ink-tertiary/20 dark:border-surface-overlay">
            <Link
              to={dashboardPaths.home}
              onClick={() => setMobileSidebarOpen(false)}
              className="flex items-center gap-3 overflow-hidden group min-w-0"
              title={text("GrainLedger — Về trang chủ", "GrainLedger — Home")}
            >
              <div className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 shadow-xs transition-transform duration-200 group-hover:scale-105">
                <img src="/favicon.svg" alt="GrainLedger" className="w-8 h-8" />
              </div>

              <div
                className={`flex flex-col min-w-0 whitespace-nowrap overflow-hidden transition-opacity duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  showExpanded
                    ? "opacity-100"
                    : "lg:opacity-0 lg:pointer-events-none"
                }`}
              >
                <span className="font-sans font-extrabold text-base text-ink-primary tracking-tight leading-tight">
                  GrainLedger
                </span>

                <span
                  data-ui-detail="secondary"
                  className="text-xs text-ink-tertiary uppercase tracking-wider truncate font-mono"
                >
                  ISO 22095 Custody
                </span>
              </div>
            </Link>

            <button
              type="button"
              onClick={closeMobileSidebar}
              className="lg:hidden p-1.5 rounded-xl text-ink-tertiary hover:text-ink-primary hover:bg-black/5 dark:hover:bg-white/10 shrink-0"
              aria-label={text("Đóng menu", "Close menu")}
            >
              <X size={18} weight="bold" />
            </button>
          </div>

          {/* Navigation Links */}
          <nav className="sidebar-nav-scroll min-h-0 flex-1 p-3 space-y-1.5 overflow-y-auto overflow-x-hidden">
            {navSections.map((section) => {
              const group = section.group;

              const isGroupCollapsed =
                group !== "overview" && !!collapsedGroups[group];

              return (
                <div key={group} className="min-w-0">
                  {/* Group Header */}
                  {showGroupHeaders && group !== "overview" && (
                    <button
                      type="button"
                      onClick={() => toggleGroup(group)}
                      disabled={!showExpanded}
                      aria-expanded={!isGroupCollapsed}
                      aria-controls={`sidebar-group-${group}`}
                      aria-label={`${groupLabels[group]} - ${
                        isGroupCollapsed
                          ? text("Mở rộng", "Expand")
                          : text("Thu gọn", "Collapse")
                      }`}
                      title={groupLabels[group]}
                      className={`mb-1.5 relative flex h-9 w-full items-center overflow-hidden rounded-lg px-3 text-left transition-colors duration-200 ${
                        showExpanded
                          ? "hover:bg-black/[0.04] dark:hover:bg-white/[0.05] cursor-pointer"
                          : "cursor-default"
                      }`}
                    >
                      <span
                        className={`min-w-0 flex-1 truncate whitespace-nowrap text-xs font-bold uppercase tracking-wider text-ink-tertiary transition-opacity duration-200 ${
                          showExpanded
                            ? "opacity-100"
                            : "opacity-0 lg:pointer-events-none"
                        }`}
                      >
                        {groupLabels[group]}
                      </span>

                      <CaretDown
                        size={15}
                        weight="bold"
                        className={`shrink-0 text-ink-tertiary transition-all duration-300 ease-in-out ${
                          isGroupCollapsed ? "-rotate-90" : "rotate-0"
                        } ${showExpanded ? "opacity-100" : "opacity-0"}`}
                      />

                      {/* Divider when entire sidebar is collapsed */}
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none absolute inset-x-2 top-1/2 h-px -translate-y-1/2 bg-ink-tertiary/15 transition-opacity duration-200 ${
                          showExpanded
                            ? "opacity-0"
                            : "opacity-0 lg:opacity-100"
                        }`}
                      />
                    </button>
                  )}

                  {/* Animated Group Content */}
                  <div
                    id={`sidebar-group-${group}`}
                    aria-hidden={isGroupCollapsed}
                    inert={isGroupCollapsed ? true : undefined}
                    className={`grid transition-[grid-template-rows,opacity] duration-300 ease-in-out ${
                      isGroupCollapsed
                        ? "grid-rows-[0fr] opacity-0 pointer-events-none"
                        : "grid-rows-[1fr] opacity-100"
                    }`}
                  >
                    <div className="min-h-0 overflow-hidden">
                      <div
                        className={`space-y-1.5 transition-[opacity,transform] duration-300 ease-in-out ${
                          isGroupCollapsed
                            ? "-translate-y-2 opacity-0"
                            : "translate-y-0 opacity-100"
                        }`}
                      >
                        {section.items.map((item) => {
                          const Icon = item.icon;

                          const isActive = item.activeMatch
                            ? item.activeMatch(location.pathname)
                            : location.pathname === item.path ||
                              (item.path !== dashboardPaths.home &&
                                location.pathname.startsWith(item.path + "/"));

                          const badgeColor =
                            item.badgeTone === "danger"
                              ? "bg-accent-danger text-white"
                              : item.badgeTone === "warning"
                                ? "bg-accent-warning text-ink-primary dark:text-ink-inverse"
                                : "bg-accent-primary text-ink-inverse";

                          const dotColor =
                            item.badgeTone === "danger"
                              ? "bg-accent-danger"
                              : item.badgeTone === "warning"
                                ? "bg-accent-warning"
                                : "bg-accent-primary";

                          return (
                            <Link
                              key={item.path}
                              to={item.path}
                              onClick={() => setMobileSidebarOpen(false)}
                              className={`group relative flex h-10 w-full items-center overflow-hidden rounded-full border text-xs font-medium transition-[background-color,border-color,color,box-shadow] duration-200 ${
                                isActive
                                  ? "bg-accent-primary/10 text-accent-primary border-accent-primary/40 shadow-xs font-semibold dark:bg-accent-primary/15 dark:border-accent-primary/40 dark:shadow-sm"
                                  : "border-transparent text-ink-secondary hover:text-ink-primary dark:hover:text-white hover:bg-black/[0.03] dark:hover:bg-white/[0.05]"
                              }`}
                              aria-label={
                                !showExpanded ? item.label : undefined
                              }
                              aria-current={isActive ? "page" : undefined}
                              title={!showExpanded ? item.label : undefined}
                            >
                              {/* Icon */}
                              <span className="flex h-full w-[41px] shrink-0 items-center justify-center">
                                <Icon
                                  size={19}
                                  weight={isActive ? "fill" : "regular"}
                                  className={`transition-[color,transform] duration-200 group-hover:scale-105 ${
                                    isActive
                                      ? "text-accent-primary"
                                      : "text-ink-tertiary group-hover:text-ink-primary dark:group-hover:text-white"
                                  }`}
                                />
                              </span>

                              {/* Label */}
                              <span
                                className={`min-w-0 flex-1 truncate whitespace-nowrap text-left transition-opacity duration-200 ${
                                  item.badge !== undefined ? "pr-12" : "pr-3"
                                } ${
                                  showExpanded
                                    ? "opacity-100"
                                    : "lg:opacity-0 lg:pointer-events-none"
                                }`}
                              >
                                {item.label}
                              </span>

                              {/* Badge */}
                              {item.badge !== undefined && (
                                <>
                                  <span
                                    className={`absolute right-3 top-1/2 -translate-y-1/2 rounded-full px-2 py-0.5 text-xs font-bold font-mono shadow-2xs transition-[opacity,scale] duration-200 ease-out ${badgeColor} ${
                                      showExpanded
                                        ? "opacity-100 scale-100"
                                        : "opacity-0 scale-75 pointer-events-none"
                                    }`}
                                  >
                                    {item.badge}
                                  </span>

                                  {/* Dot badge when sidebar is collapsed */}
                                  <span
                                    className={`absolute top-1.5 right-1.5 h-2.5 w-2.5 rounded-full ring-2 ring-white dark:ring-surface-base transition-[opacity,scale] duration-200 ease-out ${dotColor} ${
                                      showExpanded
                                        ? "opacity-0 scale-50 pointer-events-none"
                                        : "opacity-0 scale-50 lg:opacity-100 lg:scale-100"
                                    }`}
                                  />
                                </>
                              )}
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </nav>
        </div>

        {/* Bottom Section: Role Chip & Collapse Toggle */}
        <div className="shrink-0 p-3 border-t border-ink-tertiary/20 dark:border-surface-overlay overflow-hidden">
          {/* Role Chip */}
          <div
            className={`overflow-hidden transition-[opacity,max-height,margin] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              showExpanded
                ? "max-h-12 opacity-100 mb-2"
                : "lg:max-h-0 lg:opacity-0 lg:mb-0 lg:pointer-events-none"
            }`}
          >
            <div className="w-[235px] px-1 py-1">
              {pendingAccess ? (
                <span className="inline-flex w-full items-center justify-center rounded-full border border-functional-hold-border bg-functional-hold-bg px-3 py-1 text-xs font-semibold text-accent-warning">
                  {text("Chờ phân quyền", "Pending access")}
                </span>
              ) : (
                <RoleChip
                  role={role}
                  size="sm"
                  showCode
                  className="w-full justify-center whitespace-nowrap"
                />
              )}
            </div>
          </div>

          {/* Collapse Entire Sidebar */}
          <button
            type="button"
            onClick={toggleSidebar}
            className="h-10 w-full flex items-center overflow-hidden rounded-2xl text-ink-tertiary hover:text-ink-primary dark:hover:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.08] active:scale-95 transition-colors duration-150 text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-primary"
            aria-label={
              isSidebarCollapsed
                ? t("common.expand", "Mở rộng thanh điều hướng")
                : t("common.collapse", "Thu gọn thanh điều hướng")
            }
            title={
              isSidebarCollapsed
                ? t("common.expand", "Mở rộng thanh điều hướng")
                : t("common.collapse", "Thu gọn thanh điều hướng")
            }
          >
            <span className="flex h-full w-[43px] shrink-0 items-center justify-center">
              <CaretDoubleLeft
                size={18}
                weight="bold"
                className={`shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  isSidebarCollapsed ? "rotate-180" : "rotate-0"
                }`}
              />
            </span>

            <span
              className={`whitespace-nowrap pr-3 text-xs font-semibold transition-opacity duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                showExpanded
                  ? "opacity-100"
                  : "lg:opacity-0 lg:pointer-events-none"
              }`}
            >
              {t("common.collapse", "Thu gọn")}
            </span>
          </button>
        </div>
      </aside>
    </>
  );
};
