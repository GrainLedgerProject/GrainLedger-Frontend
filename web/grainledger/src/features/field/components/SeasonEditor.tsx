import {
  useDeferredValue,
  useId,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDots, MagnifyingGlass, Warning } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { catalogEndpoints } from "@/api/catalogs";
import { plotSeasonContextEndpoints } from "@/api/captureExtended";
import { ApiError } from "@/api/client";
import { collectPages } from "@/api/query";
import {
  procurementEndpoints as procurement,
  type CropSeasonReference,
  type PlotSeasonReference,
  type RegisterPlotSeasonRequest,
} from "@/api/procurement";
import { RecordDialog } from "@/shared/ui/RecordWorkspace";
import { Feedback } from "@/shared/ui/Workflow";
import { MarketSelect } from "@/shared/ui/MarketSelect";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import { computeSeasonTimeline } from "../model/cropSeasonPresentation";

export type SeasonAction =
  | { type: "createSeason"; companyId: string }
  | { type: "editSeason" | "deleteSeason"; season: CropSeasonReference }
  | { type: "createLink"; season: CropSeasonReference }
  | { type: "editLink"; season: CropSeasonReference; link: PlotSeasonReference }
  | { type: "deleteLink"; link: PlotSeasonReference };

export function SeasonEditor({
  action,
  userId,
  queryScope,
  fixedPlot,
  onSaved,
  onClose,
}: {
  action: SeasonAction;
  userId: string;
  queryScope: string[];
  fixedPlot?: { id: string; code: string };
  onSaved: (id?: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const text = useWorkflowText();
  const cache = useQueryClient();
  const id = useId();
  const season = "season" in action ? action.season : undefined;
  const link = "link" in action ? action.link : undefined;
  const linkForm = action.type === "createLink" || action.type === "editLink";
  const assignOnly =
    action.type === "editLink" &&
    Boolean(link && !link.canEdit && link.canAssignRiceVariety);
  const removing =
    action.type === "deleteSeason" || action.type === "deleteLink";
  const [startsOn, setStartsOn] = useState(season?.startsOn ?? "");
  const [endsOn, setEndsOn] = useState(season?.endsOn ?? "");
  const [selectedSeasonId, setSelectedSeasonId] = useState(season?.id ?? "");
  const [varietyIdChoice, setVarietyIdChoice] = useState<string | null>(
    link?.riceVarietyId ?? null,
  );
  const legacyVarietyName = (link?.riceVariety ?? "").trim();
  const [varietySearch, setVarietySearch] = useState("");
  const [targetMarketId, setTargetMarketId] = useState(
    link?.targetMarketId ?? "",
  );
  const [commitmentNote, setCommitmentNote] = useState(
    link?.commitmentNote ?? "",
  );
  const pendingLink = useRef<RegisterPlotSeasonRequest | null>(null);
  const marketsQuery = useQuery({
    queryKey: ["plot-season-market-options", userId],
    queryFn: () => plotSeasonContextEndpoints.getMarketOptions(),
    enabled: linkForm,
    retry: false,
  });
  const varietiesQuery = useQuery({
    queryKey: ["season-rice-varieties", userId],
    queryFn: () =>
      collectPages((q) =>
        catalogEndpoints.getRiceVarieties({ ...q, pageSize: 50 }),
      ),
    enabled: linkForm,
  });
  const seasonsQuery = useQuery({
    queryKey: ["season-edit-options", userId],
    queryFn: () =>
      collectPages((q) => procurement.getCropSeasons({ ...q, pageSize: 50 })),
    enabled: action.type === "editLink" && !assignOnly,
  });
  const varietyOptions = (varietiesQuery.data ?? []).filter(
    (v) =>
      typeof v.id === "string" &&
      typeof v.code === "string" &&
      typeof v.name === "string",
  );
  const matchedCatalogVariety = varietyOptions.find((v) =>
    varietyIdChoice
      ? v.id === varietyIdChoice
      : legacyVarietyName &&
        (v.name.toLowerCase() === legacyVarietyName.toLowerCase() ||
          v.code.toLowerCase() === legacyVarietyName.toLowerCase()),
  );
  const effectiveVarietyId = varietyIdChoice ?? matchedCatalogVariety?.id ?? "";
  const varietySearchTerm = normalizeVarietySearch(varietySearch);
  const filteredVarietyOptions = varietySearchTerm
    ? varietyOptions.filter(
        (v) =>
          normalizeVarietySearch(v.name).includes(varietySearchTerm) ||
          normalizeVarietySearch(v.code).includes(varietySearchTerm),
      )
    : varietyOptions;
  const selectedVariety = effectiveVarietyId
    ? varietyOptions.find((v) => v.id === effectiveVarietyId)
    : undefined;
  const seasonChoices = season
    ? [
        season,
        ...(seasonsQuery.data ?? []).filter((item) => item.id !== season.id),
      ]
    : [];
  const title = assignOnly
    ? text("Gán giống lúa cho thửa ruộng", "Assign rice variety")
    : t(
        `field.seasons.${action.type === "createLink" ? "addPlot" : action.type}`,
      );
  const refresh = () => cache.invalidateQueries({ queryKey: queryScope });
  const mutation = useMutation({
    mutationFn: async (form: FormData | RegisterPlotSeasonRequest) => {
      if (!(form instanceof FormData))
        return (await procurement.createPlotSeason(form)).id;
      switch (action.type) {
        case "createSeason":
        case "editSeason": {
          const body = {
            name: String(form.get("name") ?? "").trim(),
            startsOn,
            endsOn,
          };
          if (action.type === "createSeason")
            return (
              await procurement.createCropSeason({
                ...body,
                companyId: action.companyId,
              })
            ).id;
          await procurement.updateCropSeason(action.season.id, {
            ...body,
            companyId: action.season.companyId,
            expectedVersion: action.season.version,
          });
          return action.season.id;
        }
        case "createLink":
        case "editLink": {
          const resolvedVarietyId =
            String(form.get("riceVarietyId") ?? "").trim() ||
            effectiveVarietyId;
          if (!resolvedVarietyId) {
            throw new Error(
              text(
                "Vui lòng chọn một giống lúa hợp lệ từ danh mục trước khi lưu.",
                "Please select a registered rice variety from the catalog before saving.",
              ),
            );
          }
          const resolvedSeasonId =
            action.type === "editLink" && !assignOnly
              ? String(form.get("seasonId") ?? "").trim() || action.season.id
              : action.season.id;
          const plotId =
            action.type === "createLink" && fixedPlot
              ? fixedPlot.id
              : assignOnly && action.type === "editLink"
              ? action.link.plotId
              : String(form.get("plotId") ?? "");
          const trimmedMarketId = targetMarketId.trim();
          const trimmedNote = commitmentNote.trim();
          if (action.type === "editLink") {
            const marketChanged =
              trimmedMarketId !== (action.link.targetMarketId ?? "");
            const noteChanged =
              trimmedNote !== (action.link.commitmentNote ?? "");
            await procurement.updatePlotSeason(action.link.id, {
              plotId,
              seasonId: resolvedSeasonId,
              riceVarietyId: resolvedVarietyId,
              expectedVersion: action.link.version,
              ...(marketChanged
                ? { targetMarketId: trimmedMarketId || null }
                : {}),
              ...(noteChanged ? { commitmentNote: trimmedNote || null } : {}),
            });
            return action.link.id;
          }
          const body = {
            plotId,
            seasonId: resolvedSeasonId,
            riceVariety: null,
            riceVarietyId: resolvedVarietyId,
            ...(trimmedMarketId ? { targetMarketId: trimmedMarketId } : {}),
            ...(trimmedNote ? { commitmentNote: trimmedNote } : {}),
          };
          const prior = pendingLink.current?.payload;
          if (
            !prior ||
            prior.plotId !== body.plotId ||
            prior.seasonId !== body.seasonId ||
            prior.riceVariety !== body.riceVariety ||
            prior.riceVarietyId !== body.riceVarietyId ||
            (prior.targetMarketId ?? null) !== (trimmedMarketId || null) ||
            (prior.commitmentNote ?? null) !== (trimmedNote || null)
          ) {
            pendingLink.current = {
              deviceId: "grainledger-web",
              clientOperationId: crypto.randomUUID(),
              capturedAt: new Date().toISOString(),
              payloadSchemaVersion: 1,
              payload: { entityId: crypto.randomUUID(), ...body },
            };
          }
          return (await procurement.createPlotSeason(pendingLink.current!)).id;
        }
        case "deleteSeason":
          await procurement.deleteCropSeason(action.season.id, {
            version: action.season.version,
          });
          break;
        case "deleteLink":
          await procurement.deletePlotSeason(action.link.id, {
            version: action.link.version,
          });
          break;
      }
    },
    onSuccess: (savedId) => {
      onSaved(savedId);
      void refresh();
    },
    onError: (error) => {
      if (
        error instanceof ApiError &&
        (error.status >= 500 || [0, 404, 408, 409, 412].includes(error.status))
      )
        void refresh();
    },
  });
  const error = mutation.error instanceof ApiError ? mutation.error : null;
  const uncertain = Boolean(
    error &&
    (error.status === 0 || error.status === 408 || error.status >= 500),
  );
  const stale =
    error?.status === 412 || error?.problem?.code === "REFERENCE_IN_USE";
  const canRetryLink = uncertain && action.type === "createLink";
  const blocked = mutation.isPending || stale || uncertain;
  const message = stale
    ? t(error?.status === 412 ? "field.seasons.stale" : "field.seasons.inUse")
    : error?.problem?.code === "PLOT_SEASON_EXISTS"
      ? t("field.seasons.duplicate")
      : error?.problem?.code === "LEGACY_VARIETY_RESELECT_REQUIRED"
        ? text(
            "Giống lúa cũ không có trong danh mục. Vui lòng chọn lại giống từ danh sách.",
            "Legacy rice variety must be reselected from the catalog.",
          )
        : uncertain
          ? t(
              action.type === "createLink"
                ? "field.seasons.retryLink"
                : "field.seasons.uncertain",
            )
          : null;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (blocked) return;
    const form = event.currentTarget;
    const body = new FormData(form);
    const textName = linkForm
      ? varietyOptions.length > 0
        ? "riceVarietyId"
        : "riceVariety"
      : "name";
    const textField = form.elements.namedItem(textName);
    if (
      (textField instanceof HTMLInputElement ||
        textField instanceof HTMLSelectElement) &&
      !String(body.get(textName) ?? "").trim()
    ) {
      textField.setCustomValidity(t("field.seasons.required"));
      textField.reportValidity();
      return;
    }
    mutation.mutate(body);
  }

  return (
    <RecordDialog
      title={title}
      titleId={`${id}-title`}
      subtitle={linkForm ? season?.name : undefined}
      icon={
        removing ? (
          <Warning size={22} className="text-accent-danger" />
        ) : (
          <CalendarDots size={22} />
        )
      }
      onClose={onClose}
      busy={mutation.isPending}
    >
      <form
        method="post"
        aria-labelledby={`${id}-title`}
        onSubmit={submit}
        className="space-y-4"
      >
        {removing ? (
          <p className="text-sm [overflow-wrap:anywhere]">
            {t(`field.seasons.confirm.${action.type}`, {
              name: link?.plotCode ?? season?.name,
            })}
          </p>
        ) : (
          <fieldset disabled={blocked} className="min-w-0 space-y-4">
            <legend className="sr-only">{title}</legend>
            {linkForm ? (
              <>
                {action.type === "editLink" && (
                  <div>
                    <label htmlFor={`${id}-season`}>
                      {text("Vụ mùa", "Crop season")}
                    </label>
                    <select
                      id={`${id}-season`}
                      name="seasonId"
                      required
                      disabled={assignOnly}
                      value={selectedSeasonId}
                      onChange={(event) =>
                        setSelectedSeasonId(event.target.value)
                      }
                      className="mt-1.5"
                    >
                      {seasonChoices.map((choice) => (
                        <option key={choice.id} value={choice.id}>
                          {choice.name}
                        </option>
                      ))}
                    </select>
                    {assignOnly && (
                      <input
                        type="hidden"
                        name="seasonId"
                        value={selectedSeasonId}
                      />
                    )}
                  </div>
                )}
                <div className="rounded-xl border border-ink-tertiary/15 bg-surface-raised/40 p-3.5">
                  <p className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-ink-tertiary">
                    {fixedPlot ? text("Thửa ruộng", "Plot") : text("1. Chọn thửa ruộng", "1. Select plot")}
                  </p>
                  {fixedPlot && action.type === "createLink" ? (
                    <p className="font-mono text-sm font-semibold">{fixedPlot.code}</p>
                  ) : <PlotPicker
                    userId={userId}
                    initial={link && { id: link.plotId, code: link.plotCode }}
                    disabled={assignOnly}
                  />}
                </div>
                <div className="rounded-xl border border-ink-tertiary/15 bg-surface-raised/40 p-3.5">
                  <p className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-ink-tertiary">
                    {text("2. Giống lúa canh tác", "2. Rice variety")}
                  </p>
                  {varietyOptions.length > 0 ? (
                    <div className="record-filter space-y-2">
                      <label htmlFor={`${id}-variety-search`}>
                        {t("field.seasons.searchVarieties")}
                      </label>
                      <div className="relative">
                        <MagnifyingGlass
                          aria-hidden="true"
                          size={18}
                          className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink-tertiary"
                        />
                        <input
                          id={`${id}-variety-search`}
                          type="search"
                          name="varietySearch"
                          value={varietySearch}
                          maxLength={100}
                          onChange={(event) =>
                            setVarietySearch(event.target.value)
                          }
                          onKeyDown={(event) => {
                            if (
                              event.key === "Enter" &&
                              !event.nativeEvent.isComposing
                            )
                              event.preventDefault();
                          }}
                        />
                      </div>
                      <label htmlFor={`${id}-variety`}>
                        {t("field.seasons.variety")}
                      </label>
                      <select
                        id={`${id}-variety`}
                        name="riceVarietyId"
                        required
                        value={effectiveVarietyId}
                        onChange={(event) => {
                          setVarietyIdChoice(event.target.value);
                          event.currentTarget.setCustomValidity("");
                        }}
                      >
                        <option value="">
                          {text(
                            "-- Chọn giống lúa --",
                            "-- Choose rice variety --",
                          )}
                        </option>
                        {selectedVariety &&
                          !filteredVarietyOptions.some(
                            (v) => v.id === selectedVariety.id,
                          ) && (
                            <option value={selectedVariety.id}>
                              {formatVarietyOption(selectedVariety)}
                            </option>
                          )}
                        {filteredVarietyOptions.map((variety) => (
                          <option key={variety.id} value={variety.id}>
                            {formatVarietyOption(variety)}
                          </option>
                        ))}
                      </select>
                      {filteredVarietyOptions.length === 0 && (
                        <p className="text-sm text-ink-secondary">
                          {t("field.seasons.noVarietiesFound")}
                        </p>
                      )}
                      {link?.riceVariety && !effectiveVarietyId && (
                        <p className="mt-1 text-xs text-accent-warning">
                          {text(
                            `Giống cũ đang lưu: "${link.riceVariety}". Hãy chọn giống chuẩn từ danh mục.`,
                            `Current legacy variety: "${link.riceVariety}". Select a catalog variety to save.`,
                          )}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <label htmlFor={`${id}-variety`}>
                        {t("field.seasons.variety")}
                      </label>
                      {link?.riceVariety && (
                        <p className="text-xs text-accent-warning">
                          {text(
                            `Giống cũ đang lưu: "${link.riceVariety}". Cần tải danh mục giống lúa hợp lệ để gán trước khi lưu.`,
                            `Current legacy variety: "${link.riceVariety}". A registered catalog rice variety is required before saving.`,
                          )}
                        </p>
                      )}
                      {!varietiesQuery.isPending && !varietiesQuery.error && (
                        <p className="text-xs text-ink-secondary">
                          {text(
                            "Chưa có giống lúa trong danh mục. Vui lòng tạo giống lúa trong danh mục chuẩn trước khi lưu.",
                            "No catalog rice varieties available. Configure active rice varieties before saving.",
                          )}
                        </p>
                      )}
                      <Feedback
                        error={varietiesQuery.error}
                        pending={varietiesQuery.isPending}
                      />
                    </div>
                  )}
                </div>
                <div className="space-y-3 rounded-xl border border-ink-tertiary/15 bg-surface-raised/40 p-3.5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-ink-tertiary">
                    {text("3. Thị trường & cam kết", "3. Market & commitment")}
                  </p>
                  <div>
                    <label htmlFor={`${id}-target-market`}>
                      {text(
                        "Thị trường mục tiêu (tùy chọn)",
                        "Target market (optional)",
                      )}
                    </label>
                    <MarketSelect
                      id={`${id}-target-market`}
                      name="targetMarketId"
                      disabled={assignOnly}
                      markets={marketsQuery.data?.items ?? []}
                      value={targetMarketId}
                      onChange={setTargetMarketId}
                      placeholder={text(
                        "-- Không chọn thị trường --",
                        "-- No target market --",
                      )}
                      format="name-code"
                      wrapperClassName="mt-1.5"
                      fallbackMarket={
                        link?.targetMarketId
                          ? {
                              id: link.targetMarketId,
                              code: link.targetMarketCode,
                              name: link.targetMarketName,
                            }
                          : null
                      }
                    />
                  </div>
                  <div>
                    <label htmlFor={`${id}-commitment-note`}>
                      {text(
                        "Ghi chú cam kết canh tác (tùy chọn)",
                        "Commitment note (optional)",
                      )}
                    </label>
                    <input
                      id={`${id}-commitment-note`}
                      name="commitmentNote"
                      type="text"
                      disabled={assignOnly}
                      value={commitmentNote}
                      onChange={(event) => setCommitmentNote(event.target.value)}
                      placeholder={text(
                        "VD: Cam kết không phun thuốc trước thu hoạch 14 ngày…",
                        "e.g., No spraying within 14 days before harvest…",
                      )}
                      className="mt-1.5"
                    />
                  </div>
                </div>
              </>
            ) : (
              <>
                <div>
                  <label htmlFor={`${id}-name`}>
                    {t("field.seasons.name")}
                  </label>
                  <input
                    id={`${id}-name`}
                    name="name"
                    required
                    defaultValue={season?.name}
                    onInput={(event) =>
                      event.currentTarget.setCustomValidity("")
                    }
                    className="mt-1.5"
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="min-w-0">
                    <label htmlFor={`${id}-start`}>
                      {t("field.seasons.startsOn")}
                    </label>
                    <input
                      id={`${id}-start`}
                      name="startsOn"
                      type="date"
                      required
                      min="0001-01-02"
                      max={endsOn || "9999-12-31"}
                      value={startsOn}
                      onChange={(event) => setStartsOn(event.target.value)}
                      className="mt-1.5"
                    />
                  </div>
                  <div className="min-w-0">
                    <label htmlFor={`${id}-end`}>
                      {t("field.seasons.endsOn")}
                    </label>
                    <input
                      id={`${id}-end`}
                      name="endsOn"
                      type="date"
                      required
                      min={startsOn || "0001-01-02"}
                      max="9999-12-31"
                      value={endsOn}
                      onChange={(event) => setEndsOn(event.target.value)}
                      className="mt-1.5"
                    />
                  </div>
                </div>
                {startsOn && endsOn && (
                  endsOn >= startsOn ? (
                    (() => {
                      const preview = computeSeasonTimeline(startsOn, endsOn);
                      return preview.totalDays !== null ? (
                        <p className="inline-flex items-center gap-1.5 rounded-lg border border-accent-primary/20 bg-accent-primary/[0.06] px-3 py-1.5 text-xs font-medium text-accent-primary">
                          <CalendarDots aria-hidden="true" size={14} />
                          <span>
                            {text(
                              `Thời lượng vụ mùa: ${preview.totalDays} ngày`,
                              `Season duration: ${preview.totalDays} days`,
                            )}
                          </span>
                        </p>
                      ) : null;
                    })()
                  ) : (
                    <p role="alert" className="text-xs font-medium text-accent-danger">
                      {text(
                        "Ngày kết thúc phải sau hoặc bằng ngày bắt đầu.",
                        "End date must be on or after the start date.",
                      )}
                    </p>
                  )
                )}
              </>
            )}
          </fieldset>
        )}
        {message ? (
          <Feedback error={new Error(message)} />
        ) : (
          <Feedback error={mutation.error} pending={mutation.isPending} />
        )}
        <footer className="record-form-footer">
          <button
            type="button"
            className="record-button"
            disabled={mutation.isPending}
            onClick={onClose}
          >
            {t(
              blocked && !mutation.isPending
                ? "field.seasons.close"
                : "field.seasons.cancel",
            )}
          </button>
          {canRetryLink ? (
            <button
              type="button"
              className="record-button record-primary"
              onClick={() => {
                if (pendingLink.current) mutation.mutate(pendingLink.current);
              }}
            >
              {t("field.seasons.retry")}
            </button>
          ) : (
            <button
              type="submit"
              disabled={blocked || (linkForm && !effectiveVarietyId)}
              className={`record-button ${removing ? "border-accent-danger bg-accent-danger text-white hover:bg-accent-danger/90 dark:hover:bg-accent-danger/90" : "record-primary"}`}
            >
              {t(
                removing
                  ? `field.seasons.${action.type}`
                  : "field.seasons.save",
              )}
            </button>
          )}
        </footer>
      </form>
    </RecordDialog>
  );
}

function normalizeVarietySearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/đ/gi, "d")
    .trim()
    .toLowerCase();
}

function formatVarietyOption(variety: { code: string; name: string }): string {
  return variety.code ? `${variety.name} (${variety.code})` : variety.name;
}

function PlotPicker({
  userId,
  initial,
  disabled = false,
}: {
  userId: string;
  initial?: { id: string; code: string };
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const id = useId();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(initial);
  const term = useDeferredValue(search.trim());
  const plots = useQuery({
    queryKey: ["season-plot-options", userId, term, page],
    queryFn: () => procurement.getPlots({ page, pageSize: 30, search: term }),
    enabled: !disabled,
  });
  const options = Array.isArray(plots.data)
    ? plots.data
    : (plots.data?.items ?? []);
  const hasMore = !Array.isArray(plots.data) && plots.data?.hasMore;
  return (
    <div className="record-filter space-y-2">
      <label htmlFor={`${id}-search`}>{t("field.seasons.searchPlots")}</label>
      <div className="relative">
        <MagnifyingGlass
          aria-hidden="true"
          size={18}
          className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink-tertiary"
        />
        <input
          id={`${id}-search`}
          type="search"
          name="plotSearch"
          disabled={disabled}
          value={search}
          maxLength={100}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing)
              event.preventDefault();
          }}
        />
      </div>
      <label htmlFor={`${id}-plot`}>{t("field.seasons.plot")}</label>
      <select
        id={`${id}-plot`}
        required
        disabled={disabled}
        name="plotId"
        value={selected?.id ?? ""}
        onChange={(event) =>
          setSelected(options.find((plot) => plot.id === event.target.value))
        }
      >
        <option value="">{t("field.seasons.choosePlot")}</option>
        {selected && !options.some((plot) => plot.id === selected.id) && (
          <option value={selected.id}>{selected.code}</option>
        )}
        {options.map((plot) => (
          <option key={plot.id} value={plot.id}>
            {plot.code}
          </option>
        ))}
      </select>
      {disabled && (
        <input type="hidden" name="plotId" value={selected?.id ?? ""} />
      )}
      <Feedback pending={!disabled && plots.isPending} error={plots.error} />
      {!disabled && plots.data && options.length === 0 && (
        <p className="text-sm text-ink-secondary">
          {t("field.seasons.noPlotsFound")}
        </p>
      )}
      {!disabled && (page > 1 || hasMore) && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="record-button"
            disabled={page === 1 || plots.isFetching || term !== search.trim()}
            onClick={() => setPage(page - 1)}
          >
            {t("field.seasons.prev")}
          </button>
          <button
            type="button"
            className="record-button"
            disabled={!hasMore || plots.isFetching || term !== search.trim()}
            onClick={() => setPage(page + 1)}
          >
            {t("field.seasons.next")}
          </button>
        </div>
      )}
    </div>
  );
}
