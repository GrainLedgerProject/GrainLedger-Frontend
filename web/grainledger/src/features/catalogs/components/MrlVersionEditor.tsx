import { Link, useInRouterContext } from "react-router-dom";
import { Globe, NotePencil, Plus } from "@phosphor-icons/react";
import { useAuthStore } from "@/app/store/authStore";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import { catalogsPaths } from "../paths";
import { field, button, primary, fieldLabel } from "./mrlStyles";
import { MrlDialog } from "./MrlDialog";
import { MrlAlerts } from "./MrlAlerts";

import type { MrlWorkspaceModel } from "../hooks/useMrlWorkspace";

export function MrlVersionEditor(props: MrlWorkspaceModel["editorDialog"]) {
  const {
    t,
    editor,
    setEditor,
    error,
    notice,
    busy,
    form,
    setForm,
    data,
    editable,
    saveVersion,
  } = props;
  const text = useWorkflowText();
  const inRouter = useInRouterContext();
  const user = useAuthStore((s) => s.user);
  const canConfigureCatalogs = Boolean(
    user?.role === "MILL_ADMIN" ||
      user?.permissions.includes("catalogs.manage") ||
      user?.permissions.includes("platform.configure"),
  );
  const missingCatalogs: string[] = [];
  if (data && !data.markets.length) missingCatalogs.push(text("Thị trường", "Markets"));
  if (data && !data.commodities.length) missingCatalogs.push(text("Hàng hóa", "Commodities"));
  return (
    <MrlDialog
      open={Boolean(editor)}
      onClose={() => {
        if (!busy) setEditor(null);
      }}
      title={
        editor === "create"
          ? t("catalogs.mrl.createBtn")
          : t("apiAudit.mrl.edit")
      }
      subtitle={t("apiAudit.mrl.versions")}
      icon={
        editor === "create" ? (
          <Plus size={20} weight="bold" aria-hidden="true" />
        ) : (
          <NotePencil size={20} weight="bold" aria-hidden="true" />
        )
      }
      busy={busy}
      className="w-[40rem]"
    >
      {<MrlAlerts error={error} notice={notice} />}
      {missingCatalogs.length > 0 && (
        <div
          role="status"
          className="rounded-xl border border-functional-stale-border/40 bg-functional-stale-bg p-3 text-xs text-accent-warning"
        >
          <p className="font-semibold">
            {text(
              `Danh mục bắt buộc đang trống: ${missingCatalogs.join(", ")}.`,
              `Required catalogs are empty: ${missingCatalogs.join(", ")}.`,
            )}
          </p>
          <p className="mt-1 text-ink-secondary">
            {canConfigureCatalogs ? (
              <>
                {text("Vui lòng bổ sung tại ", "Please add them in ")}
                {inRouter ? (
                  <Link to={catalogsPaths.masterData} className="font-semibold text-accent-primary underline">
                    {text("Danh mục chuẩn", "Master Data")}
                  </Link>
                ) : (
                  <a href={catalogsPaths.masterData} className="font-semibold text-accent-primary underline">
                    {text("Danh mục chuẩn", "Master Data")}
                  </a>
                )}
                .
              </>
            ) : (
              text(
                "Vui lòng liên hệ quản trị viên để cấu hình thị trường/hàng hóa trước khi tạo bảng MRL.",
                "Please contact an administrator to configure markets and commodities first.",
              )
            )}
          </p>
        </div>
      )}
      <form onSubmit={saveVersion} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={fieldLabel}>
            {t("apiAudit.mrl.market")}
            <span className="relative block">
              <Globe
                size={16}
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-secondary"
              />
              <select
                autoFocus
                className={`${field} pl-9`}
                required
                disabled={editor === "edit" || busy}
                value={form.marketId}
                onChange={(event) =>
                  setForm({ ...form, marketId: event.target.value })
                }
              >
                <option value="">{t("apiAudit.select")}</option>
                {data?.markets.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </span>
          </label>
          <label className={fieldLabel}>
            {t("apiAudit.mrl.commodity")}
            <select
              className={field}
              required
              disabled={editor === "edit" || busy}
              value={form.commodityId}
              onChange={(event) =>
                setForm({ ...form, commodityId: event.target.value })
              }
            >
              <option value="">{t("apiAudit.select")}</option>
              {data?.commodities.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <label className={fieldLabel}>
            {t("apiAudit.from")}
            <input
              className={field}
              type="datetime-local"
              required
              value={form.effectiveFrom}
              disabled={busy}
              onChange={(event) =>
                setForm({ ...form, effectiveFrom: event.target.value })
              }
            />
          </label>
          <label className={fieldLabel}>
            {t("apiAudit.until")}
            <input
              className={field}
              type="datetime-local"
              value={form.effectiveTo}
              disabled={busy}
              onChange={(event) =>
                setForm({ ...form, effectiveTo: event.target.value })
              }
            />
          </label>
        </div>
        <label className={fieldLabel}>
          {t("apiAudit.mrl.source")}
          <input
            className={field}
            required
            value={form.sourceRef}
            disabled={busy}
            onChange={(event) =>
              setForm({ ...form, sourceRef: event.target.value })
            }
          />
        </label>
        <div className="flex justify-end gap-2 border-t border-ink-tertiary/15 pt-4">
          <button
            type="button"
            className={button}
            disabled={busy}
            onClick={() => setEditor(null)}
          >
            {t("common.cancel")}
          </button>
          <button
            className={primary}
            disabled={busy || (editor === "edit" && !editable)}
          >
            {busy ? t("common.saving") : t("apiAudit.save")}
          </button>
        </div>
      </form>
    </MrlDialog>
  );
}
