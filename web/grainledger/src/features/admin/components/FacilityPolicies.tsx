import { Copy, Scales } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import type { PolicyDto } from "@/api/ledger";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import type { FacilityConfigModel } from "../hooks/useFacilityConfig";

const POLICY_KIND_LABELS: Record<
  string,
  { vi: string; en: string; color: string }
> = {
  DRYING: {
    vi: "Sấy lúa tươi (Drying)",
    en: "Drying (Fresh paddy)",
    color: "text-amber-700 bg-amber-500/10 border-amber-500/20",
  },
  MILLING: {
    vi: "Xay xát bóc vỏ (Milling)",
    en: "Milling",
    color: "text-blue-700 bg-blue-500/10 border-blue-500/20",
  },
  MERGE: {
    vi: "Ghép mẻ đồng nhất (Merge)",
    en: "Merge",
    color: "text-purple-700 bg-purple-500/10 border-purple-500/20",
  },
  BLENDING: {
    vi: "Phối trộn cơ học (Blending)",
    en: "Mechanical blending",
    color: "text-emerald-700 bg-emerald-500/10 border-emerald-500/20",
  },
  BAGGING: {
    vi: "Đóng bao & Container (Bagging)",
    en: "Bagging & Packing",
    color: "text-indigo-700 bg-indigo-500/10 border-indigo-500/20",
  },
};

export function FacilityPolicies({ facPolicies, handleCopyId }: {
  facPolicies: PolicyDto[];
  handleCopyId: FacilityConfigModel["facilities"]["handleCopyId"];
}) {
  const { i18n } = useTranslation();
  const text = useWorkflowText();
  const isEn = i18n.language.startsWith("en");
  return (
    <div className="space-y-4">
      {facPolicies.length === 0 ? (
        <div className="p-8 text-center rounded-xl bg-surface-raised text-ink-secondary text-xs space-y-2">
          <Scales
            size={28}
            className="mx-auto text-ink-tertiary"
          />
          <p>
            {text(
              "Cơ sở này chưa áp dụng chính sách hao hụt hoặc dung sai đặc thù.",
              "This facility has no active loss or tolerance policies.",
            )}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-ink-tertiary/15">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-surface-raised border-b border-ink-tertiary/15 text-ink-secondary font-semibold uppercase tracking-wider text-[11px]">
                <th className="py-2.5 px-4">{text("Công đoạn áp dụng", "Process stage")}</th>
                <th className="py-2.5 px-4">
                  {text("Dung sai định mức (%)", "Tolerance (%)")}
                </th>
                <th className="py-2.5 px-4">
                  {text("Thời điểm hiệu lực", "Effective from")}
                </th>
                <th className="py-2.5 px-4">
                  {text("Bằng chứng kỹ thuật (Evidence)", "Evidence")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-tertiary/10 bg-surface-base">
              {facPolicies.map((pol) => {
                const entry = POLICY_KIND_LABELS[pol.kind];
                const meta = entry
                  ? { label: isEn ? entry.en : entry.vi, color: entry.color }
                  : {
                      label: pol.kind,
                      color:
                        "text-ink-secondary bg-surface-raised border-ink-tertiary/20",
                    };
                const tolNum = parseFloat(pol.tolerancePercent);
                return (
                  <tr
                    key={pol.id}
                    className="hover:bg-surface-raised/50 transition-colors"
                  >
                    <td className="py-3 px-4 font-semibold text-ink-primary">
                      <span
                        className={`inline-block px-2.5 py-1 rounded-lg text-xs font-semibold border ${meta.color}`}
                      >
                        {meta.label}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-accent-primary text-sm">
                      {tolNum.toFixed(2)}%
                    </td>
                    <td className="py-3 px-4 text-ink-secondary font-mono">
                      {new Intl.DateTimeFormat(isEn ? "en-GB" : "vi-VN", {
                        day: "2-digit",
                        month: isEn ? "short" : "2-digit",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      }).format(new Date(pol.effectiveFrom))}
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyId(
                            pol.evidenceId,
                            text("Bằng chứng", "Evidence"),
                          )
                        }
                        className="inline-flex items-center gap-1 font-mono text-[11px] text-ink-tertiary hover:text-accent-primary transition-colors"
                        title={text("Bấm để sao chép UUID Evidence", "Click to copy Evidence UUID")}
                      >
                        <span>
                          {pol.evidenceId.slice(0, 16)}...
                        </span>
                        <Copy size={11} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
