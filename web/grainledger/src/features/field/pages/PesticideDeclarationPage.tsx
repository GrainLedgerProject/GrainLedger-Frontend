import { useId, useState, type FormEvent } from "react";
import {
  ClipboardText,
  Eye,
  Plus,
  SprayBottle,
} from "@phosphor-icons/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router-dom";
import { catalogsEndpoints } from "@/api/catalogs";
import {
  pesticideProductEndpoints,
  plotSeasonContextEndpoints,
  type SprayAdvisoryResponse,
} from "@/api/captureExtended";
import {
  procurementEndpoints,
  type RecordSprayDeclarationRequest,
  type SprayDeclarationSummary,
} from "@/api/procurement";
import { collectPages } from "@/api/query";
import { useAuthStore } from "@/app/store/authStore";
import { selectSessionOwner } from "@/app/store/sessionOwner";
import {
  RecordDialog,
  RecordEmpty,
  RecordFeedback,
  RecordPagination,
  RecordRefresh,
  RecordSuccess,
  RecordTable,
  RecordWorkspace,
} from "@/shared/ui/RecordWorkspace";
import { Feedback } from "@/shared/ui/Workflow";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { MarketFlag } from "@/shared/ui/MarketFlag";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import { SprayProductCard } from "../components/SprayProductCard";
import {
  blankProduct,
  collectPayloadSubstanceIds,
  invalidIngredientSelection,
  isValidConcentration,
  productFromPayload,
  productToPayload,
  type ProductDraft,
} from "../model/sprayProduct";
import { fieldPaths } from "../paths";
import {
  captureWasRejected,
  loadPendingCapture,
  submitPendingCapture,
} from "../offline/pendingCapture";

const scope = ["field-spray-declarations"];

function vietnamToday() {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh",
    dateStyle: "short",
  }).format(new Date());
}

const substancesQuery = {
  queryKey: ["field-spray-substances"],
  queryFn: () => collectPages(catalogsEndpoints.getActiveSubstances),
};

export function PesticideDeclarationPage() {
  const { t, i18n } = useTranslation();
  const text = useWorkflowText();
  const historyId = useId();
  const [params, setParams] = useSearchParams();
  const plotSeasonId = params.get("plotSeasonId") || undefined;
  const declarationIdParam = params.get("declarationId") || undefined;
  const owner = useAuthStore(selectSessionOwner);
  const canWrite = useAuthStore((s) =>
    s.user?.permissions.includes("farms.write"),
  );
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState<SprayDeclarationSummary | null>(
    null,
  );
  const activeId = selected?.id ?? declarationIdParam;
  const [status, setStatus] = useState("");
  const [showAdvisory, setShowAdvisory] = useState(false);
  const [advisorySubstances, setAdvisorySubstances] = useState<string[]>([]);
  const [advisoryResult, setAdvisoryResult] =
    useState<SprayAdvisoryResponse | null>(null);
  const [detailAdvisory, setDetailAdvisory] =
    useState<SprayAdvisoryResponse | null>(null);
  const list = useQuery({
    queryKey: [...scope, owner, plotSeasonId, page],
    queryFn: () =>
      procurementEndpoints.getSprayDeclarations({
        plotSeasonId,
        page,
        pageSize: 20,
      }),
  });
  const detail = useQuery({
    queryKey: ["field-spray-detail", owner, activeId],
    queryFn: () => procurementEndpoints.getSprayDeclaration(activeId!),
    enabled: Boolean(activeId),
  });
  const substances = useQuery({
    ...substancesQuery,
    enabled: Boolean(activeId) || showAdvisory,
  });
  const advisoryMutation = useMutation({
    mutationFn: ({
      targetPlotSeasonId,
      substanceIds,
    }: {
      targetPlotSeasonId: string;
      substanceIds: string[];
    }) =>
      plotSeasonContextEndpoints.previewSprayAdvisory(targetPlotSeasonId, {
        substanceIds,
      }),
    onSuccess: (data, variables) => {
      if (activeId && variables.targetPlotSeasonId === detail.data?.plotSeasonId) {
        setDetailAdvisory(data);
      } else {
        setAdvisoryResult(data);
      }
    },
  });
  const historyTitle = text("Lịch sử khai báo", "Declaration history");
  const appliedOnLabel = text("Ngày phun", "Application date");
  const dateFormat = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  const date = (value: string) => (
    <time dateTime={value} className="whitespace-nowrap">
      {dateFormat.format(new Date(value))}
    </time>
  );

  return (
    <RecordWorkspace
      section={text("Nhật ký đồng ruộng", "Field records")}
      title={t("nav.field.declarations")}
      description={text(
        "Ghi nhận và tra cứu các lần phun thuốc theo thửa ruộng và vụ mùa.",
        "Record and review pesticide applications by plot and season.",
      )}
      actions={
        <>
          <RecordRefresh
            pending={list.isFetching}
            onRefresh={() => {
              void list.refetch();
            }}
          />
          {canWrite && (
            <button
              type="button"
              className="record-button record-primary rounded-full"
              onClick={() => setCreating(true)}
            >
              <Plus aria-hidden="true" size={16} weight="bold" />
              {text("Ghi nhận lần phun", "Record application")}
            </button>
          )}
        </>
      }
    >
      <RecordSuccess message={status} />
      {plotSeasonId && (
        <section className="record-card rounded-xl">
          <div className="record-card-header">
            <h2 className="record-card-title">
              <SprayBottle
                aria-hidden="true"
                size={20}
                className="text-accent-primary"
              />
              {text(
                "Tư vấn dư lượng theo thị trường mục tiêu",
                "Target market spray advisory preview",
              )}
            </h2>
            <button
              type="button"
              className="record-button rounded-full"
              onClick={() => {
                setShowAdvisory((prev) => !prev);
                if (!showAdvisory) {
                  advisoryMutation.reset();
                }
              }}
            >
              {showAdvisory
                ? text("Ẩn tư vấn", "Hide advisory")
                : text("Xem tư vấn dư lượng", "Preview spray advisory")}
            </button>
          </div>
          {showAdvisory && (
            <div className="space-y-4 p-4 sm:p-5 text-xs">
              <div className="flex flex-wrap items-end gap-3">
                <label className="min-w-60 flex-1 space-y-1">
                  <span className="font-semibold text-ink-secondary">
                    {text(
                      "Chọn hoạt chất để tra cứu ngưỡng MRL (tùy chọn)",
                      "Select active substances to preview MRL limits (optional)",
                    )}
                  </span>
                  <select
                    multiple
                    size={3}
                    value={advisorySubstances}
                    onChange={(event) => {
                      const next = Array.from(
                        event.target.selectedOptions,
                        (option) => option.value,
                      );
                      setAdvisorySubstances(next);
                    }}
                    className="w-full rounded-lg border border-ink-tertiary/25 bg-surface-base p-2 text-xs"
                  >
                    {(substances.data ?? []).map((row) => (
                      <option key={row.id} value={row.id}>
                        {row.name}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  className="record-button record-primary rounded-full"
                  disabled={advisoryMutation.isPending}
                  onClick={() =>
                    advisoryMutation.mutate({
                      targetPlotSeasonId: plotSeasonId,
                      substanceIds: advisorySubstances,
                    })
                  }
                >
                  {text("Kiểm tra tư vấn", "Run advisory preview")}
                </button>
              </div>
              <Feedback
                error={advisoryMutation.error}
                pending={advisoryMutation.isPending}
              />
              {advisoryResult && (
                <SprayAdvisorySummary
                  advisory={advisoryResult}
                  substanceNames={substances.data}
                />
              )}
            </div>
          )}
        </section>
      )}
      <section className="record-card rounded-xl" aria-labelledby={historyId}>
        <div className="record-card-header">
          <h2 id={historyId} className="record-card-title">
            <ClipboardText
              aria-hidden="true"
              size={20}
              className="text-accent-primary"
            />
            {historyTitle}
          </h2>
          {plotSeasonId && (
            <Link
              className="record-link"
              to={fieldPaths.declarations}
              onClick={() => setPage(1)}
            >
              {text("Xem tất cả khai báo", "Show all declarations")}
            </Link>
          )}
        </div>
        <RecordFeedback
          error={list.error}
          pending={list.isPending}
          label={text(
            "Đang tải lịch sử khai báo…",
            "Loading declaration history…",
          )}
        />
        {list.data && (
          <>
            {list.data.items.length === 0 ? (
              <RecordEmpty icon={<ClipboardText size={40} />}>
                {text("Chưa có khai báo.", "No declarations found.")}
              </RecordEmpty>
            ) : (
              <RecordTable labelledBy={historyId}>
                <thead>
                  <tr>
                    <th scope="col" className="whitespace-nowrap">
                      {appliedOnLabel}
                    </th>
                    <th scope="col">
                      {text("Thửa ruộng và mùa vụ", "Plot and season")}
                    </th>
                    <th scope="col" className="whitespace-nowrap text-end">
                      {text("Số mục", "Items")}
                    </th>
                    <th scope="col" className="text-end">
                      <span className="sr-only sm:not-sr-only">
                        {text("Thao tác", "Action")}
                      </span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {list.data.items.map((row) => (
                    <tr key={row.id}>
                      <td>{date(row.appliedOn)}</td>
                      <th
                        scope="row"
                        className="min-w-24 [overflow-wrap:anywhere] sm:min-w-36"
                      >
                        <Link
                          className="record-link inline-flex flex-col items-start [overflow-wrap:anywhere]"
                          to={`${fieldPaths.seasons}?plotSeasonId=${encodeURIComponent(row.plotSeasonId)}`}
                        >
                          <span className="font-mono font-bold text-accent-primary">
                            {row.plotCode || row.plotSeasonId}
                          </span>
                          {row.seasonName && (
                            <span className="mt-0.5 block text-xs font-normal text-ink-secondary">
                              {row.seasonName}
                            </span>
                          )}
                        </Link>
                      </th>
                      <td className="text-end tabular-nums">{row.itemCount}</td>
                      <td className="text-end">
                        <button
                          type="button"
                          title={t("common.details")}
                          className="record-row-action whitespace-nowrap"
                          onClick={() => setSelected(row)}
                        >
                          <Eye aria-hidden="true" size={16} />
                          <span className="sr-only sm:not-sr-only">
                            {t("common.details")}
                          </span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </RecordTable>
            )}
            <RecordPagination
              label={historyTitle}
              page={page}
              hasMore={list.data.hasMore}
              onPage={setPage}
            />
          </>
        )}
      </section>
      {creating && owner && (
        <SprayEditor
          plotSeasonId={plotSeasonId}
          storageKey={`grainledger:spray-pending:${owner}`}
          onClose={() => setCreating(false)}
          onSuccess={() => {
            setCreating(false);
            setPage(1);
            setStatus(
              text(
                "Đã lưu khai báo phun thuốc.",
                "Pesticide declaration saved.",
              ),
            );
          }}
        />
      )}
      {activeId && (
        <RecordDialog
          title={text("Chi tiết khai báo", "Declaration details")}
          subtitle={[
            selected?.plotCode ||
              detail.data?.plotSeasonId ||
              selected?.plotSeasonId,
            selected?.seasonName,
          ]
            .filter(Boolean)
            .join(" · ")}
          icon={<ClipboardText size={22} />}
          onClose={() => {
            setSelected(null);
            setDetailAdvisory(null);
            if (declarationIdParam) {
              const next = new URLSearchParams(params);
              next.delete("declarationId");
              setParams(next, { replace: true });
            }
          }}
          dismissOnBackdrop
        >
          <RecordFeedback
            error={detail.error}
            pending={detail.isPending}
            label={text(
              "Đang tải chi tiết khai báo…",
              "Loading declaration details…",
            )}
          />
          {detail.data && (
            <div className="space-y-5">
              <dl className="record-details [overflow-wrap:anywhere] sm:grid-cols-2">
                <div>
                  <dt>{appliedOnLabel}</dt>
                  <dd>{date(detail.data.appliedOn)}</dd>
                </div>
                <div>
                  <dt>{text("Diện tích đã phun", "Treated area")}</dt>
                  <dd className="font-mono">
                    {detail.data.treatedAreaHa
                      ? `${detail.data.treatedAreaHa} ha`
                      : "—"}
                  </dd>
                </div>
                <div>
                  <dt>{text("Nguồn thông tin", "Information source")}</dt>
                  <dd>{detail.data.informationSource}</dd>
                </div>
                <div>
                  <dt>{text("Tham chiếu chứng cứ", "Evidence reference")}</dt>
                  <dd>{detail.data.evidenceRef || "—"}</dd>
                </div>
                <div>
                  <dt>{text("Thu thập lúc", "Captured at")}</dt>
                  <dd>
                    <time dateTime={detail.data.capturedAt}>
                      {new Date(detail.data.capturedAt).toLocaleString(
                        i18n.language,
                      )}
                    </time>
                  </dd>
                </div>
                <div>
                  <dt>{text("Ghi nhận lúc", "Recorded at")}</dt>
                  <dd>
                    <time dateTime={detail.data.recordedAt}>
                      {new Date(detail.data.recordedAt).toLocaleString(
                        i18n.language,
                      )}
                    </time>
                  </dd>
                </div>
              </dl>
              <div className="space-y-2">
                <h3 className="font-display text-base font-semibold">
                  {text("Sản phẩm và hoạt chất", "Products and substances")}
                </h3>
                <ul className="divide-y divide-ink-tertiary/15 rounded-xl border border-ink-tertiary/15 text-sm [overflow-wrap:anywhere]">
                  {detail.data.items.map((item) => {
                    const resolveSubstance = (id?: string | null) =>
                      id
                        ? (substances.data?.find((row) => row.id === id)
                            ?.name ?? id)
                        : null;
                    const ingredientLines =
                      item.ingredients && item.ingredients.length > 0
                        ? item.ingredients.map((ing) => {
                            const label = resolveSubstance(ing.substanceId);
                            const conc = ing.labelConcentration
                              ? `${ing.labelConcentration} ${ing.labelConcentrationUnit ?? ""}`.trim()
                              : "";
                            return [label, conc].filter(Boolean).join(" · ");
                          })
                        : item.substanceId
                          ? [
                              [
                                resolveSubstance(item.substanceId),
                                item.labelConcentration
                                  ? `${item.labelConcentration} ${item.labelConcentrationUnit ?? ""}`.trim()
                                  : "",
                              ]
                                .filter(Boolean)
                                .join(" · "),
                            ]
                          : [];
                    return (
                      <li key={item.id} className="space-y-1 px-4 py-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-ink-primary">
                            {item.productName ||
                              text("Không rõ tên sản phẩm", "Unnamed product")}
                          </span>
                          <span className="font-mono text-xs text-ink-secondary">
                            {item.appliedAmount
                              ? `${item.appliedAmount} ${item.appliedUnit ?? ""}`.trim()
                              : text("Chưa ghi lượng", "Amount not recorded")}
                          </span>
                        </div>
                        {ingredientLines.length > 0 && (
                          <ul className="list-disc space-y-0.5 pl-4 text-xs text-ink-secondary">
                            {ingredientLines.map((line, idx) => (
                              <li key={idx}>{line}</li>
                            ))}
                          </ul>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
              <div className="space-y-3 border-t border-ink-tertiary/15 pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-semibold">
                    {text("Tư vấn dư lượng MRL", "MRL spray advisory")}
                  </h3>
                  <button
                    type="button"
                    className="record-button rounded-full"
                    disabled={advisoryMutation.isPending}
                    onClick={() =>
                      advisoryMutation.mutate({
                        targetPlotSeasonId: detail.data!.plotSeasonId,
                        substanceIds: collectPayloadSubstanceIds(
                          detail.data!.items,
                        ),
                      })
                    }
                  >
                    {text("Kiểm tra tư vấn", "Preview advisory")}
                  </button>
                </div>
                <Feedback
                  error={advisoryMutation.error}
                  pending={advisoryMutation.isPending}
                />
                {detailAdvisory && (
                  <SprayAdvisorySummary
                    advisory={detailAdvisory}
                    substanceNames={substances.data}
                  />
                )}
              </div>
            </div>
          )}
        </RecordDialog>
      )}
    </RecordWorkspace>
  );
}

function SprayAdvisorySummary({
  advisory,
  substanceNames,
}: {
  advisory: SprayAdvisoryResponse;
  substanceNames?: Array<{ id: string; name: string }>;
}) {
  const text = useWorkflowText();
  return (
    <div className="space-y-3 rounded-xl border border-ink-tertiary/20 bg-surface-raised/60 p-3.5 text-xs dark:bg-surface-overlay/30">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <p className="font-semibold text-ink-primary">
            {advisory.targetMarket ? (
              <span className="inline-flex items-center gap-1.5">
                <MarketFlag
                  code={advisory.targetMarket.code}
                  name={advisory.targetMarket.name}
                  size="sm"
                />
                <span>
                  {advisory.targetMarket.name} ({advisory.targetMarket.code})
                </span>
              </span>
            ) : (
              text("Chưa gán thị trường mục tiêu", "No target market assigned")
            )}
          </p>
          {advisory.commitmentNote && (
            <p className="text-ink-secondary">{advisory.commitmentNote}</p>
          )}
        </div>
        <StatusBadge
          status={advisory.status === "READY" || advisory.status === "ACTIVE" ? "BALANCED" : "STALE"}
          label={advisory.status}
          size="sm"
        />
      </div>
      {advisory.mrlVersion && (
        <p className="font-mono text-ink-secondary">
          {text("Phiên bản MRL:", "MRL version:")} v{advisory.mrlVersion.versionNo}
          {advisory.mrlVersion.sourceRef ? ` · ${advisory.mrlVersion.sourceRef}` : ""}
        </p>
      )}
      {advisory.items.length > 0 && (
        <ul className="divide-y divide-ink-tertiary/15 rounded-lg border border-ink-tertiary/15 bg-surface-base dark:bg-surface-raised">
          {advisory.items.map((item) => {
            const label =
              substanceNames?.find((s) => s.id === item.substanceId)?.name ??
              item.substanceId;
            return (
              <li
                key={item.substanceId}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
              >
                <span className="font-medium text-ink-primary">{label}</span>
                <span className="font-mono text-ink-secondary">
                  {item.limitValue != null
                    ? `${item.limitValue} ${item.unit ?? ""}`.trim()
                    : "—"}{" "}
                  · {item.status}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function SprayEditor({
  plotSeasonId,
  storageKey,
  onClose,
  onSuccess,
}: {
  plotSeasonId?: string;
  storageKey: string;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const { t } = useTranslation();
  const text = useWorkflowText();
  const titleId = useId();
  const client = useQueryClient();
  const companyId = useAuthStore((s) => s.user?.organizationId);
  const [pending, setPending] = useState(() =>
    loadPendingCapture<RecordSprayDeclarationRequest>(storageKey),
  );
  const [season, setSeason] = useState(
    pending?.payload?.plotSeasonId ?? plotSeasonId ?? "",
  );
  const [appliedOn, setAppliedOn] = useState(
    pending?.payload?.appliedOn ?? vietnamToday(),
  );
  const [treatedAreaHa, setTreatedAreaHa] = useState(
    pending?.payload?.treatedAreaHa ?? "",
  );
  const [source, setSource] = useState(
    pending?.payload?.informationSource ?? "",
  );
  const [evidence, setEvidence] = useState(pending?.payload?.evidenceRef ?? "");
  const [validation, setValidation] = useState("");
  const [items, setItems] = useState<ProductDraft[]>(() =>
    pending?.payload?.items?.length
      ? pending.payload.items.map(productFromPayload)
      : [blankProduct()],
  );
  const seasons = useQuery({
    queryKey: ["field-spray-plot-seasons"],
    queryFn: () => collectPages(procurementEndpoints.getPlotSeasons),
  });
  const substances = useQuery(substancesQuery);
  const catalogProducts = useQuery({
    queryKey: ["field-spray-products", companyId],
    queryFn: () =>
      pesticideProductEndpoints
        .list({ companyId: companyId || undefined })
        .catch(() => ({ items: [], hasMore: false })),
    enabled: Boolean(companyId),
  });
  const submit = useMutation({
    mutationFn: (request: RecordSprayDeclarationRequest) =>
      submitPendingCapture(
        storageKey,
        request,
        procurementEndpoints.recordSprayDeclaration,
      ),
    onSuccess: () => {
      setPending(null);
      void client.invalidateQueries({ queryKey: scope });
      onSuccess();
    },
    onError: (error) => {
      if (captureWasRejected(error)) setPending(null);
    },
  });

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submit.isPending) return;
    if (!pending) {
      if (!seasons.data?.some((row) => row.id === season)) {
        setValidation(
          text(
            "Chọn thửa ruộng và mùa vụ đang có trong danh sách.",
            "Select a plot season from the available list.",
          ),
        );
        return;
      }
      const trimmedArea = treatedAreaHa.trim();
      const invalidItem = items.some((item) => {
        const amount = item.appliedAmount.trim();
        const hasIdentity = Boolean(
          item.productName.trim() || item.substanceId,
        );
        if (
          !hasIdentity ||
          !/^\d+(?:\.\d{1,12})?$/.test(amount) ||
          Number(amount) <= 0 ||
          invalidIngredientSelection(item)
        ) {
          return true;
        }
        if (
          !isValidConcentration({
            substanceId: item.substanceId,
            labelConcentration: item.labelConcentration,
            labelConcentrationUnit: item.labelConcentrationUnit,
          })
        ) {
          return true;
        }
        return item.additionalIngredients.some(
          (ingredient) => !isValidConcentration(ingredient),
        );
      });
      if (
        appliedOn > vietnamToday() ||
        !/^\d+(?:\.\d{1,4})?$/.test(trimmedArea) ||
        Number(trimmedArea) <= 0 ||
        items.length === 0 ||
        invalidItem
      ) {
        setValidation(
          text(
            "Vui lòng nhập ngày phun hợp lệ, diện tích đã phun (ha), tên sản phẩm/hoạt chất và lượng sản phẩm cho từng mục. Nồng độ trên nhãn cần chọn hoạt chất; đơn vị % không vượt quá 100.",
            "Enter a valid date, treated area, product or active substance, and amount for every item. Label concentration requires an active substance; percentage cannot exceed 100.",
          ),
        );
        return;
      }
    }
    setValidation("");
    const request = pending ?? {
      deviceId: "grainledger-web",
      clientOperationId: crypto.randomUUID(),
      capturedAt: new Date().toISOString(),
      payloadSchemaVersion: 2,
      payload: {
        entityId: crypto.randomUUID(),
        plotSeasonId: season,
        appliedOn,
        informationSource: source.trim(),
        evidenceRef: evidence.trim() || null,
        treatedAreaHa: treatedAreaHa.trim(),
        items: items.map(productToPayload),
      },
    };
    setPending(request);
    submit.mutate(request);
  }

  const title = text("Ghi nhận lần phun", "Record an application");
  return (
    <RecordDialog
      title={title}
      titleId={titleId}
      icon={<SprayBottle size={22} />}
      onClose={onClose}
      busy={submit.isPending}
      wide
    >
      <form
        method="post"
        aria-labelledby={titleId}
        onSubmit={save}
        className="space-y-4"
      >
        <fieldset
          disabled={Boolean(pending) || submit.isPending}
          className="min-w-0 space-y-4"
        >
          <legend className="sr-only">
            {text("Thông tin lần phun", "Application information")}
          </legend>
          <label>
            {text("Thửa ruộng và mùa vụ", "Plot and season")} *
            <select
              name="plotSeasonId"
              required
              value={season}
              onChange={(e) => {
                setSeason(e.target.value);
                setValidation("");
              }}
            >
              <option value="" disabled>
                {text("Chọn thửa ruộng và mùa vụ", "Select a plot and season")}
              </option>
              {season && !seasons.data?.some((row) => row.id === season) && (
                <option value={season} disabled>
                  {season}
                </option>
              )}
              {seasons.data?.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.plotCode} · {row.seasonName} · {row.riceVariety}
                </option>
              ))}
            </select>
          </label>
          <Feedback error={seasons.error} pending={seasons.isPending} />
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="min-w-0">
              {text("Ngày phun", "Application date")} *
              <input
                name="appliedOn"
                type="date"
                required
                max={vietnamToday()}
                value={appliedOn}
                onChange={(e) => setAppliedOn(e.target.value)}
              />
            </label>
            <label className="min-w-0">
              {text("Diện tích đã phun (ha)", "Treated area (ha)")} *
              <input
                name="treatedAreaHa"
                type="number"
                required
                min="0.0001"
                step="0.0001"
                placeholder="0.8"
                value={treatedAreaHa}
                onChange={(e) => setTreatedAreaHa(e.target.value)}
              />
            </label>
            <label className="min-w-0">
              {text("Nguồn thông tin", "Information source")} *
              <input
                name="informationSource"
                required
                pattern=".*\S.*"
                value={source}
                onChange={(e) => setSource(e.target.value)}
              />
            </label>
          </div>
          <label>
            {text("Tham chiếu chứng cứ", "Evidence reference")}
            <input
              name="evidenceRef"
              value={evidence}
              onChange={(e) => setEvidence(e.target.value)}
            />
          </label>
          {substances.error && (
            <p role="status">
              {text(
                "Danh mục hoạt chất chưa tải được. Bạn vẫn có thể nhập tên sản phẩm.",
                "The substance catalog is unavailable. You can enter product names.",
              )}
            </p>
          )}
          <p className="text-[11px] text-ink-secondary">
            {text(
              "Ghi lượng sản phẩm thuốc BVTV thực tế đã dùng (không phải thể tích nước pha). Nhập đúng đơn vị nồng độ ghi trên nhãn.",
              "Record the quantity of product actually used, not diluted spray mixture. Copy the concentration unit exactly from the product label.",
            )}
          </p>
          {items.map((item, index) => (
            <SprayProductCard
              key={item.key}
              item={item}
              index={index}
              substances={substances.data ?? []}
              catalogProducts={catalogProducts.data?.items ?? []}
              disabled={Boolean(pending) || submit.isPending}
              amountLabel={text("Lượng sản phẩm", "Amount applied")}
              amountRequired
              onChange={(next) =>
                setItems((rows) =>
                  rows.map((row) => (row.key === item.key ? next : row)),
                )
              }
              onRemove={
                items.length > 1
                  ? () =>
                      setItems((rows) =>
                        rows.filter((row) => row.key !== item.key),
                      )
                  : undefined
              }
            />
          ))}
          <button
            type="button"
            className="record-button text-accent-primary"
            onClick={() => setItems((rows) => [...rows, blankProduct()])}
          >
            <Plus aria-hidden="true" size={16} />
            {text("Thêm sản phẩm hoặc hoạt chất", "Add product or substance")}
          </button>
        </fieldset>
        {pending && !submit.isPending && (
          <p role="status">
            {text(
              "Hãy gửi lại yêu cầu đang chờ để tránh tạo bản ghi trùng.",
              "Retry the pending request to avoid a duplicate declaration.",
            )}
          </p>
        )}
        {validation && (
          <p role="alert" className="text-accent-danger">
            {validation}
          </p>
        )}
        <Feedback error={submit.error} pending={submit.isPending} />
        <footer className="record-form-footer">
          <button
            type="button"
            className="record-button"
            disabled={submit.isPending}
            onClick={onClose}
          >
            {t("field.seasons.cancel")}
          </button>
          <button
            type="submit"
            className="record-button record-primary"
            disabled={submit.isPending || (!pending && !seasons.data)}
          >
            {pending
              ? text("Gửi lại", "Retry")
              : text("Lưu khai báo", "Save declaration")}
          </button>
        </footer>
      </form>
    </RecordDialog>
  );
}
