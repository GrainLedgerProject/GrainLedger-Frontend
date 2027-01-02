import { ApiError } from "@/api/client";
import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "@phosphor-icons/react";
import { pesticideProductEndpoints } from "@/api/captureExtended";
import {
  createFarmerCommand,
  farmerPortalEndpoints,
  type FarmerSpraySubmissionDto,
  type FarmerSubmissionInput,
} from "@/api/farmerAccess";
import { useAuthStore } from "@/app/store/authStore";
import { SprayProductCard } from "@/features/field/components/SprayProductCard";
import {
  blankProduct,
  invalidIngredientSelection,
  isValidConcentration,
  productFromPayload,
  productToPayload,
  type ProductDraft,
} from "@/features/field/model/sprayProduct";
import { GrainLoader } from "@/shared/ui/GrainLoader";
import { StatusBadge, type StatusType } from "@/shared/ui/StatusBadge";
import { Feedback } from "@/shared/ui/Workflow";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import { FarmerSprayAmountDialog } from "../components/FarmerSprayAmountDialog";

function vietnamToday() {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function parseSubmissionPayload(raw: string): FarmerSubmissionInput | null {
  try {
    return JSON.parse(raw) as FarmerSubmissionInput;
  } catch {
    return null;
  }
}

function statusMeta(
  status: string,
  text: (vi: string, en: string) => string,
): { badge: StatusType; label: string } {
  const upper = status.toUpperCase();
  if (upper === "RECORDED" || upper === "ACCEPTED") {
    return {
      badge: "BALANCED",
      label: text("Đã ghi nhận", "Recorded"),
    };
  }
  if (upper === "REJECTED" || upper === "WITHDRAWN") {
    return {
      badge: "REJECTED",
      label:
        upper === "WITHDRAWN"
          ? text("Đã thu hồi", "Withdrawn")
          : text("Đã từ chối", "Rejected"),
    };
  }
  return {
    badge: "PENDING",
    label: text("Chưa ghi nhận", "Not yet recorded"),
  };
}

export function FarmerSpraySubmissionsPage() {
  const text = useWorkflowText();
  const cache = useQueryClient();
  const userId = useAuthStore((s) => s.user?.id ?? "anon");
  const [page, setPage] = useState(1);
  const [assignmentId, setAssignmentId] = useState("");
  const [appliedOn, setAppliedOn] = useState(vietnamToday);
  const [treatedAreaHa, setTreatedAreaHa] = useState("");
  const [evidenceRef, setEvidenceRef] = useState("");
  const [noSpraysConfirmed, setNoSpraysConfirmed] = useState(false);
  const [items, setItems] = useState<ProductDraft[]>(() => [blankProduct()]);
  const [selectedId, setSelectedId] = useState("");
  const [amountCorrection, setAmountCorrection] = useState<{
    submission: FarmerSpraySubmissionDto;
    products: { itemIndex: number; name: string }[];
  } | null>(null);
  const [editing, setEditing] = useState<FarmerSpraySubmissionDto | null>(null);
  const [correctionReason, setCorrectionReason] = useState("");
  const [validationError, setValidationError] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState("");

  const assignments = useQuery({
    queryKey: ["farmer-assignments", userId],
    queryFn: () => farmerPortalEndpoints.getAssignments(),
  });
  const substances = useQuery({
    queryKey: ["farmer-substances", userId],
    queryFn: () => farmerPortalEndpoints.getSubstances(),
  });
  const submissions = useQuery({
    queryKey: ["farmer-submissions", userId, page],
    queryFn: () => farmerPortalEndpoints.getSubmissions({ page, pageSize: 20 }),
  });
  const corrections = useQuery({
    queryKey: ["farmer-corrections", userId],
    queryFn: () => farmerPortalEndpoints.getCorrectionRequests(),
  });
  const detail = useQuery({
    queryKey: ["farmer-submission-detail", userId, selectedId],
    queryFn: () => farmerPortalEndpoints.getSubmission(selectedId),
    enabled: Boolean(selectedId),
  });

  const activeAssignment = assignments.data?.items.find(
    (a) => a.id === assignmentId,
  );
  const products = useQuery({
    queryKey: [
      "farmer-company-products",
      userId,
      activeAssignment?.companyId,
      activeAssignment?.targetMarketId,
    ],
    queryFn: () =>
      pesticideProductEndpoints
        .list({
          companyId: activeAssignment!.companyId,
          marketId: activeAssignment!.targetMarketId || undefined,
        })
        .catch(() => ({ items: [], hasMore: false })),
    enabled: Boolean(activeAssignment?.companyId),
  });

  const invalidateAll = async () => {
    for(const key of ["crop-calendar-detail","crop-calendar-season-month","crop-calendar-overview","capture-work","dashboard","preharvest-reviews"])
      void cache.invalidateQueries({queryKey:[key]});
    await Promise.all([
      cache.invalidateQueries({ queryKey: ["farmer-submissions", userId] }),
      cache.invalidateQueries({
        queryKey: ["farmer-submission-detail", userId],
      }),
      cache.invalidateQueries({ queryKey: ["farmer-corrections", userId] }),
    ]);
  };

  const resetForm = () => {
    setEditing(null);
    setEvidenceRef("");
    setTreatedAreaHa("");
    setNoSpraysConfirmed(false);
    setItems([blankProduct()]);
    setValidationError("");
  };

  const buildPayload = (): FarmerSubmissionInput => ({
    assignmentId,
    appliedOn,
    evidenceRef: evidenceRef.trim() || null,
    noSpraysConfirmed,
    treatedAreaHa: noSpraysConfirmed ? null : treatedAreaHa.trim() || null,
    items: noSpraysConfirmed ? [] : items.map(productToPayload),
  });

  const validateForm = (): boolean => {
    if (!assignmentId) {
      setValidationError(
        text(
          "Vui lòng chọn thửa–vụ được phân công.",
          "Select an assigned plot-season.",
        ),
      );
      return false;
    }
    if (!appliedOn) {
      setValidationError(
        text("Vui lòng chọn ngày phun.", "Select an application date."),
      );
      return false;
    }
    if (!noSpraysConfirmed) {
      if (items.length === 0) {
        setValidationError(
          text("Cần ít nhất một sản phẩm thuốc.", "Add at least one product."),
        );
        return false;
      }
      const trimmedArea = treatedAreaHa.trim();
      if (
        trimmedArea &&
        (!/^\d+(?:\.\d{1,4})?$/.test(trimmedArea) || Number(trimmedArea) <= 0)
      ) {
        setValidationError(
          text(
            "Diện tích đã phun (ha) phải là số dương.",
            "Treated area (ha) must be a positive number.",
          ),
        );
        return false;
      }
      for (const item of items) {
        const hasIdentity = Boolean(
          item.productName.trim() || item.substanceId,
        );
        const amount = item.appliedAmount.trim();
        if (!hasIdentity) {
          setValidationError(
            text(
              "Mỗi dòng cần nhập tên sản phẩm hoặc chọn hoạt chất.",
              "Each product needs a product name or active substance.",
            ),
          );
          return false;
        }
        if (amount && !trimmedArea) {
          setValidationError(
            text(
              "Cần nhập diện tích đã phun (ha) khi ghi lượng sản phẩm.",
              "Enter treated area (ha) when recording a product amount.",
            ),
          );
          return false;
        }
        if (
          amount &&
          (!/^\d+(?:\.\d{1,12})?$/.test(amount) || Number(amount) <= 0)
        ) {
          setValidationError(
            text(
              "Lượng sản phẩm phải là số dương.",
              "Product amount must be a positive number.",
            ),
          );
          return false;
        }
        if (invalidIngredientSelection(item)) {
          setValidationError(
            text(
              "Khi khai nhiều hoạt chất, cần nhập tên sản phẩm, chọn đủ hoạt chất và không trùng lặp.",
              "When listing multiple active substances, enter the product name and choose distinct substances for every row.",
            ),
          );
          return false;
        }
        if (
          !isValidConcentration({
            substanceId: item.substanceId,
            labelConcentration: item.labelConcentration,
            labelConcentrationUnit: item.labelConcentrationUnit,
          }) ||
          item.additionalIngredients.some((ing) => !isValidConcentration(ing))
        ) {
          setValidationError(
            text(
              "Nồng độ trên nhãn cần chọn hoạt chất, là số dương và không vượt quá 100%.",
              "Label concentration requires an active substance, positive number, and percentage <= 100.",
            ),
          );
          return false;
        }
      }
    }
    setValidationError("");
    return true;
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || !validateForm()) return;
    setBusy(true);
    setError(null);
    setNotice("");
    try {
      const payload = buildPayload();
      if (editing?.status==="RECORDED") {
        await farmerPortalEndpoints.correctRecordedSpray(editing.id,createFarmerCommand(payload,editing.version));
        setNotice(text("Đã sửa khai báo. Nếu kết quả cũ bị ảnh hưởng, bên thu mua cần kiểm tra lại điều kiện thu mua.","Declaration corrected. Purchasing should repeat screening if affected."));
      } else if (editing) {
        await farmerPortalEndpoints.updateSubmission(
          editing.id,
          createFarmerCommand(payload, editing.version),
        );
        setNotice(
          text(
            "Đã lưu thay đổi bản khai cũ. Nhấn “Ghi nhận ngay” để hoàn tất ghi nhận.",
            "Changes saved. Select “Record now” to finish recording.",
          ),
        );
      } else {
        await farmerPortalEndpoints.recordSpray(createFarmerCommand(payload));
        setNotice(
          text(
            "Đã ghi nhận khai báo phun thuốc. Dữ liệu đã sẵn sàng cho kiểm tra điều kiện thu mua (không thay thế kiểm nghiệm lab/MRL).",
            "Declaration recorded. It is available for field screening, which does not replace laboratory testing.",
          ),
        );
      }
      resetForm();
      await invalidateAll();
    } catch (cause) {
      if(cause instanceof ApiError && cause.status===412){
        resetForm();
        await invalidateAll();
        setError(new Error(text("Khai báo đã thay đổi. Hãy mở lại bản mới nhất trong lịch sử.","Declaration changed. Reopen the latest version from history.")));
      } else setError(cause);
    } finally {
      setBusy(false);
    }
  };

  const handleRecordExisting = async (id: string, version: number) => {
    setBusy(true);
    setError(null);
    setNotice("");
    try {
      await farmerPortalEndpoints.recordExistingSubmission(
        id,
        createFarmerCommand({}, version),
      );
      setNotice(
        text("Đã ghi nhận khai báo phun thuốc.", "Spray declaration recorded."),
      );
      await invalidateAll();
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  };

  const handleCorrection = async (submissionId: string) => {
    if (!correctionReason.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await farmerPortalEndpoints.createCorrectionRequest(
        createFarmerCommand({
          submissionId,
          reason: correctionReason.trim(),
        }),
      );
      setCorrectionReason("");
      setNotice(
        text("Đã gửi yêu cầu đính chính.", "Correction request submitted."),
      );
      await invalidateAll();
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (submission: FarmerSpraySubmissionDto) => {
    const parsed = parseSubmissionPayload(submission.payload);
    if (!parsed) {
      setError(
        new Error(
          text(
            "Không đọc được nội dung bản khai cũ.",
            "Could not parse declaration payload.",
          ),
        ),
      );
      return;
    }
    setEditing(submission);
    setAssignmentId(submission.assignmentId);
    setAppliedOn(parsed.appliedOn);
    setTreatedAreaHa(parsed.treatedAreaHa ?? "");
    setEvidenceRef(parsed.evidenceRef ?? "");
    setNoSpraysConfirmed(Boolean(parsed.noSpraysConfirmed));
    setItems(
      parsed.items?.length
        ? parsed.items.map((row) =>
            productFromPayload({
              productName: row.productName ?? null,
              substanceId: row.substanceId ?? null,
              appliedAmount: row.appliedAmount ?? null,
              appliedUnit: row.appliedUnit ?? null,
              labelConcentration: row.labelConcentration ?? null,
              labelConcentrationUnit: row.labelConcentrationUnit ?? null,
              ingredients: row.ingredients ?? null,
            }),
          )
        : [blankProduct()],
    );
    setValidationError("");
  };

  const maxDate =
    activeAssignment && activeAssignment.endsOn < vietnamToday()
      ? activeAssignment.endsOn
      : vietnamToday();

  const substanceName = (id?: string | null) =>
    id
      ? (substances.data?.items.find((sub) => sub.id === id)?.name ?? id)
      : null;

  const selectedPayload = detail.data
    ? parseSubmissionPayload(detail.data.submission.payload)
    : null;
  const selectedAssignment = detail.data
    ? assignments.data?.items.find(
        (a) => a.id === detail.data!.submission.assignmentId,
      )
    : undefined;
  const selectedPlotSeason = [
    detail.data?.submission.plotCode ?? selectedAssignment?.code,
    detail.data?.submission.seasonName ?? selectedAssignment?.name,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="space-y-6 pb-8">
      <header className="border-b border-ink-tertiary/15 pb-4">
        <div className="flex items-center gap-2 text-accent-primary">
          <span
            data-ui-detail="secondary"
            className="text-xs font-semibold uppercase tracking-wider"
          >
            {text("TỰ KHAI BÁO NÔNG HỘ", "FARMER SELF-DECLARATION")}
          </span>
        </div>
        <h1 className="mt-1 font-display text-2xl font-bold text-ink-primary">
          {text("Khai báo phun thuốc BVTV", "Spray declarations")}
        </h1>
        <p
          data-ui-detail="secondary"
          className="mt-1 text-xs text-ink-secondary"
        >
          {text(
            "Khai báo được ghi nhận trực tiếp để phục vụ sàng lọc trước thu mua; thông tin này không thay thế kiểm nghiệm lab/MRL.",
            "Declarations are recorded directly for preharvest screening and do not replace laboratory testing or MRL decisions.",
          )}
        </p>
      </header>

      <Feedback error={assignments.error ?? submissions.error ?? error} />
      {notice && (
        <p
          role="status"
          className="rounded-xl border border-functional-balanced-border bg-functional-balanced-bg px-4 py-2.5 text-xs font-semibold text-accent-primary"
        >
          {notice}
        </p>
      )}

      <section className="space-y-4 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-5 shadow-xs dark:bg-surface-raised">
        <h2 className="font-display text-base font-bold text-ink-primary">
          {editing?.status==="RECORDED" ? text("Sửa khai báo đã ghi nhận","Edit recorded declaration") : editing
            ? text(
                "Cập nhật khai báo cũ chưa ghi nhận",
                "Edit unrecorded declaration",
              )
            : text(
                "Ghi nhận lần phun thuốc mới",
                "Record pesticide application",
              )}
        </h2>
        <form id="farmer-spray-form"
          onSubmit={(e) => void handleSave(e)}
          className="space-y-4 text-xs"
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="space-y-1">
              <span className="block font-semibold text-ink-secondary">
                {text("Thửa - vụ được phân công", "Assigned plot-season")} *
              </span>
              <select
                required
                value={assignmentId}
                disabled={Boolean(editing)}
                onChange={(e) => setAssignmentId(e.target.value)}
                className="h-10 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 dark:bg-surface-overlay"
              >
                <option value="">
                  {text("— Chọn phân công —", "— Select assignment —")}
                </option>
                {(assignments.data?.items ?? []).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code ?? a.plotSeasonId} · {a.name} ({a.companyName})
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="block font-semibold text-ink-secondary">
                {noSpraysConfirmed
                  ? text("Ngày khai báo", "Declaration date")
                  : text("Ngày phun", "Application date")}{" "}
                *
              </span>
              <input
                type="date"
                required
                min={activeAssignment?.startsOn}
                max={maxDate}
                value={appliedOn}
                onChange={(e) => setAppliedOn(e.target.value)}
                className="h-10 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 dark:bg-surface-overlay"
              />
            </label>
            <label className="space-y-1">
              <span className="block font-semibold text-ink-secondary">
                {text("Tham chiếu bằng chứng", "Evidence reference")}
              </span>
              <input
                type="text"
                maxLength={500}
                value={evidenceRef}
                onChange={(e) => setEvidenceRef(e.target.value)}
                className="h-10 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 dark:bg-surface-overlay"
              />
            </label>
          </div>

          <label className="inline-flex items-center gap-2 font-medium text-ink-primary">
            <input
              type="checkbox"
              disabled={editing?.status==="RECORDED"} checked={noSpraysConfirmed}
              onChange={(e) => setNoSpraysConfirmed(e.target.checked)}
            />
            <span>
              {text(
                "Xác nhận vụ này KHÔNG phun thuốc BVTV",
                "Confirm NO pesticide sprays for this plot-season",
              )}
            </span>
          </label>

          {!noSpraysConfirmed && (
            <div className="space-y-3">
              <label className="block max-w-xs space-y-1">
                <span className="block font-semibold text-ink-secondary">
                  {text("Diện tích đã phun (ha)", "Treated area (ha)")}
                </span>
                <input
                  type="number"
                  min="0.0001"
                  step="0.0001"
                  value={treatedAreaHa}
                  onChange={(e) => setTreatedAreaHa(e.target.value)}
                  placeholder="0.8"
                  className="h-9 w-full rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 font-mono dark:bg-surface-overlay"
                />
              </label>

              {items.map((item, idx) => (
                <SprayProductCard
                  key={item.key}
                  item={item}
                  index={idx}
                  substances={substances.data?.items ?? []}
                  catalogProducts={products.data?.items ?? []}
                  disabled={busy}
                  amountLabel={text(
                    "Lượng sản phẩm đã phun",
                    "Product amount applied",
                  )}
                  onChange={(next) =>
                    setItems((prev) =>
                      prev.map((row) => (row.key === item.key ? next : row)),
                    )
                  }
                  onRemove={
                    items.length > 1
                      ? () =>
                          setItems((prev) =>
                            prev.filter((row) => row.key !== item.key),
                          )
                      : undefined
                  }
                />
              ))}

              <button
                type="button"
                disabled={busy || items.length >= 50}
                onClick={() => setItems((prev) => [...prev, blankProduct()])}
                className="inline-flex items-center gap-1.5 rounded-lg border border-ink-tertiary/25 px-3 py-1.5 font-semibold text-ink-primary hover:bg-surface-raised disabled:opacity-50"
              >
                <Plus size={14} aria-hidden="true" />
                {text("Thêm sản phẩm", "Add product")}
              </button>
            </div>
          )}

          {validationError && (
            <p role="alert" className="text-xs font-medium text-accent-danger">
              {validationError}
            </p>
          )}

          <div className="flex flex-wrap gap-2 pt-2">
            <button
              type="submit"
              disabled={busy || !assignmentId}
              className="rounded-full bg-accent-primary px-5 py-2 font-semibold text-ink-inverse hover:bg-accent-primary-dim disabled:opacity-50"
            >
              {editing
                ? text("Lưu thay đổi", "Save changes")
                : text("Ghi nhận khai báo", "Record declaration")}
            </button>
            {editing && (
              <button
                type="button"
                onClick={resetForm}
                className="rounded-full px-3 py-2 text-ink-secondary hover:text-ink-primary"
              >
                {text("Hủy sửa", "Cancel editing")}
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="space-y-3 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-5 shadow-xs dark:bg-surface-raised">
        <h2 className="font-display text-base font-bold text-ink-primary">
          {text("Lịch sử khai báo của tôi", "My declaration history")}
        </h2>
        {submissions.isPending ? (
          <GrainLoader
            size="sm"
            label={text(
              "Đang tải lịch sử khai báo...",
              "Loading spray declarations...",
            )}
            className="py-6 text-ink-secondary"
          />
        ) : !submissions.data?.items.length ? (
          <p className="text-xs text-ink-secondary">
            {text("Chưa có khai báo nào.", "No declarations recorded yet.")}
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-ink-tertiary/15">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-ink-tertiary/15 bg-surface-raised text-[11px] uppercase text-ink-secondary dark:bg-surface-overlay">
                <tr>
                  <th className="px-4 py-3">
                    {text("Thửa – vụ", "Plot – season")}
                  </th>
                  <th className="px-4 py-3 whitespace-nowrap">
                    {text("Ngày phun", "Application date")}
                  </th>
                  <th className="px-4 py-3">
                    {text("Sản phẩm & lượng phun", "Products & amount")}
                  </th>
                  <th className="px-4 py-3 whitespace-nowrap">
                    {text("Trạng thái ghi nhận", "Status")}
                  </th>
                  <th className="px-4 py-3 text-end">
                    {text("Thao tác", "Actions")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-tertiary/10">
                {submissions.data.items.map((sub) => {
                  const payload = parseSubmissionPayload(sub.payload);
                  const assignment = assignments.data?.items.find(
                    (a) => a.id === sub.assignmentId,
                  );
                  const meta = statusMeta(sub.status, text);
                  const isLegacyUnrecorded = [
                    "DRAFT",
                    "SUBMITTED",
                    "NEEDS_INFORMATION",
                  ].includes(sub.status.toUpperCase());
                  const missingAmounts =
                    sub.status.toUpperCase() === "RECORDED" &&
                    !payload?.noSpraysConfirmed
                      ? (payload?.items ?? []).flatMap((item, itemIndex) =>
                          item.appliedAmount == null &&
                          !item.appliedUnit?.trim()
                            ? [
                                {
                                  itemIndex,
                                  name:
                                    item.productName?.trim() ||
                                    text(
                                      "Sản phẩm chưa rõ tên",
                                      "Unnamed product",
                                    ),
                                },
                              ]
                            : [],
                        )
                      : [];
                  const productsText = payload?.noSpraysConfirmed
                    ? text("Xác nhận không phun thuốc", "No spraying declared")
                    : payload?.items?.length
                      ? payload.items
                          .map((item) => {
                            const name =
                              item.productName ||
                              text("Sản phẩm chưa rõ tên", "Unnamed product");
                            const amt = item.appliedAmount
                              ? `${item.appliedAmount} ${item.appliedUnit ?? ""}`.trim()
                              : text("chưa ghi lượng", "no amount");
                            return `${name} (${amt})`;
                          })
                          .join("; ")
                      : "—";

                  return (
                    <tr
                      key={sub.id}
                      className={
                        selectedId === sub.id
                          ? "bg-accent-primary/5"
                          : undefined
                      }
                    >
                      <td className="px-4 py-3">
                        <span className="font-mono font-bold text-ink-primary">
                          {sub.plotCode ||
                            assignment?.code ||
                            sub.assignmentId.slice(0, 8)}
                        </span>
                        <span className="block text-[11px] text-ink-secondary">
                          {[
                            sub.seasonName ?? assignment?.name,
                            sub.companyName ?? assignment?.companyName,
                          ]
                            .filter(Boolean)
                            .join(" · ") ||
                            text("Phân công cũ", "Assignment unavailable")}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono whitespace-nowrap text-ink-primary">
                        {payload?.appliedOn ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-ink-primary">
                        {productsText}
                        {!payload?.noSpraysConfirmed &&
                          payload?.treatedAreaHa && (
                            <span className="block font-mono text-[11px] text-ink-secondary">
                              {text("Diện tích:", "Area:")}{" "}
                              {payload.treatedAreaHa} ha
                            </span>
                          )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <StatusBadge
                          status={meta.badge}
                          label={meta.label}
                          size="sm"
                        />
                      </td>
                      <td className="px-4 py-3 text-end">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedId(sub.id)}
                            className="rounded-lg border border-ink-tertiary/25 px-2.5 py-1 font-semibold text-accent-primary hover:bg-surface-raised"
                          >
                            {text("Chi tiết", "Details")}
                          </button>
                          <span className="text-xs">{text("Phiên bản","Version")} {sub.version}</span>
                          {assignment && sub.status==="RECORDED" && sub.officialDeclarationId && payload && !payload.noSpraysConfirmed &&
                            <button type="button" className="record-button" disabled={busy} onClick={()=>{startEdit(sub);document.getElementById("farmer-spray-form")?.scrollIntoView?.({behavior:"smooth"})}}>{text("Sửa khai báo","Edit declaration")}</button>}
                          {missingAmounts.length > 0 && (
                            <button
                              type="button"
                              disabled={
                                busy ||
                                submissions.isFetching ||
                                submissions.isError
                              }
                              onClick={() =>
                                setAmountCorrection({
                                  submission: sub,
                                  products: missingAmounts,
                                })
                              }
                              className="rounded-lg border border-ink-tertiary/25 px-2.5 py-1 font-semibold text-accent-primary hover:bg-surface-raised disabled:opacity-50"
                            >
                              {text("Bổ sung lượng phun", "Add spray amount")}
                            </button>
                          )}
                          {isLegacyUnrecorded && (
                            <>
                              {sub.status.toUpperCase() !== "SUBMITTED" && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => startEdit(sub)}
                                  className="rounded-lg border border-ink-tertiary/25 px-2.5 py-1 font-semibold hover:bg-surface-raised disabled:opacity-50"
                                >
                                  {text("Sửa", "Edit")}
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void handleRecordExisting(sub.id, sub.version)
                                }
                                className="rounded-lg bg-accent-primary px-2.5 py-1 font-semibold text-ink-inverse disabled:opacity-50"
                              >
                                {text("Ghi nhận ngay", "Record now")}
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {(page > 1 || submissions.data?.hasMore) && (
          <div className="flex items-center justify-end gap-2 text-xs">
            <button
              type="button"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
              className="rounded-lg border border-ink-tertiary/25 px-3 py-1 font-semibold disabled:opacity-40"
            >
              {text("Trang trước", "Previous")}
            </button>
            <button
              type="button"
              disabled={!submissions.data?.hasMore}
              onClick={() => setPage(page + 1)}
              className="rounded-lg border border-ink-tertiary/25 px-3 py-1 font-semibold disabled:opacity-40"
            >
              {text("Trang sau", "Next")}
            </button>
          </div>
        )}

        {selectedId && detail.data && (
          <div className="space-y-3 rounded-xl border border-ink-tertiary/20 bg-surface-raised/40 p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold text-ink-primary">
                {text("Chi tiết khai báo", "Declaration detail")}
                {selectedPlotSeason && ` · ${selectedPlotSeason}`}
              </h3>
              <StatusBadge
                status={statusMeta(detail.data.submission.status, text).badge}
                label={statusMeta(detail.data.submission.status, text).label}
                size="sm"
              />
            </div>

            {selectedPayload && (
              <div className="space-y-3">
                <dl className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <dt className="text-ink-tertiary">
                      {text("Ngày phun", "Application date")}
                    </dt>
                    <dd className="font-mono font-semibold text-ink-primary">
                      {selectedPayload.appliedOn}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-ink-tertiary">
                      {text("Diện tích đã phun", "Treated area")}
                    </dt>
                    <dd className="font-mono text-ink-primary">
                      {selectedPayload.treatedAreaHa
                        ? `${selectedPayload.treatedAreaHa} ha`
                        : "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-ink-tertiary">
                      {text("Tham chiếu bằng chứng", "Evidence reference")}
                    </dt>
                    <dd className="text-ink-primary">
                      {selectedPayload.evidenceRef || "—"}
                    </dd>
                  </div>
                </dl>

                {selectedPayload.noSpraysConfirmed ? (
                  <p className="rounded-lg border border-functional-balanced-border bg-functional-balanced-bg px-3 py-2 text-accent-primary">
                    {text(
                      "Nông hộ xác nhận không phun thuốc BVTV trong vụ này.",
                      "Farmer declared no pesticide spraying.",
                    )}
                  </p>
                ) : (
                  <ul className="divide-y divide-ink-tertiary/15 rounded-xl border border-ink-tertiary/15 bg-surface-base dark:bg-surface-raised">
                    {selectedPayload.items.map((item, idx) => {
                      const ingredientList =
                        item.ingredients && item.ingredients.length > 0
                          ? item.ingredients
                          : item.substanceId
                            ? [
                                {
                                  substanceId: item.substanceId,
                                  labelConcentration: item.labelConcentration,
                                  labelConcentrationUnit:
                                    item.labelConcentrationUnit,
                                },
                              ]
                            : [];
                      return (
                        <li key={idx} className="space-y-1 px-3.5 py-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-ink-primary">
                              {item.productName ||
                                text("Sản phẩm chưa rõ tên", "Unnamed product")}
                            </span>
                            <span className="font-mono text-ink-secondary">
                              {item.appliedAmount
                                ? `${item.appliedAmount} ${item.appliedUnit ?? ""}`.trim()
                                : "—"}
                            </span>
                          </div>
                          {ingredientList.length > 0 && (
                            <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-ink-secondary">
                              {ingredientList.map((ing, i) => (
                                <li key={i}>
                                  {substanceName(ing.substanceId)}
                                  {ing.labelConcentration
                                    ? ` · ${ing.labelConcentration} ${ing.labelConcentrationUnit ?? ""}`
                                    : ""}
                                </li>
                              ))}
                            </ul>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}

            {detail.data.reviews.length > 0 && (
              <ul className="space-y-1 text-[11px] text-ink-secondary">
                {detail.data.reviews.map((r) => (
                  <li key={r.id}>
                    <strong className="text-ink-primary">{r.action}</strong>{" "}
                    (rev {r.revisionNo}){r.reason ? `: ${r.reason}` : ""} ·{" "}
                    {new Date(r.recordedAt).toLocaleString()}
                  </li>
                ))}
              </ul>
            )}

            {Boolean(detail.data.submission.officialDeclarationId) &&
              detail.data.submission.status === "ACCEPTED" && (
                <div className="flex flex-wrap items-center gap-2 border-t border-ink-tertiary/15 pt-3">
                  <input
                    type="text"
                    value={correctionReason}
                    onChange={(e) => setCorrectionReason(e.target.value)}
                    placeholder={text(
                      "Lý do yêu cầu đính chính...",
                      "Correction request reason...",
                    )}
                    className="h-9 flex-1 rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 dark:bg-surface-overlay"
                  />
                  <button
                    type="button"
                    disabled={busy || !correctionReason.trim()}
                    onClick={() =>
                      void handleCorrection(detail.data!.submission.id)
                    }
                    className="h-9 rounded-lg bg-accent-primary px-3 font-semibold text-ink-inverse disabled:opacity-50"
                  >
                    {text("Gửi yêu cầu đính chính", "Request correction")}
                  </button>
                </div>
              )}
          </div>
        )}
      </section>

      {amountCorrection && (
        <FarmerSprayAmountDialog
          {...amountCorrection}
          onClose={() => setAmountCorrection(null)}
          onRefresh={async (message) => {
            await Promise.all([
              invalidateAll(),
              cache.invalidateQueries({
                queryKey: ["crop-calendar-detail", userId],
              }),
            ]);
            setNotice(message);
            setAmountCorrection(null);
          }}
        />
      )}

      {corrections.data && corrections.data.items.length > 0 && (
        <section className="space-y-2 rounded-2xl border border-ink-tertiary/20 bg-surface-base p-5 text-xs shadow-xs dark:bg-surface-raised">
          <h2 className="font-display text-sm font-bold text-ink-primary">
            {text("Yêu cầu đính chính đã gửi", "Submitted correction requests")}
          </h2>
          <ul className="divide-y divide-ink-tertiary/10">
            {corrections.data.items.map((c) => (
              <li key={c.id} className="py-2">
                <span className="font-mono font-semibold">
                  {c.submissionId.slice(0, 8)}
                </span>
                : {c.reason} ·{" "}
                <span className="text-ink-secondary">
                  {new Date(c.recordedAt).toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
