import { useMemo, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, Crosshair, QrCode } from "@phosphor-icons/react";
import { Link, useInRouterContext } from "react-router-dom";
import type { ContainerExecution } from "@/api/containerExecution";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";
import {
  buildContainerTraceRoute,
  buildContainerTraceUrl,
} from "../model/containerTraceLink";

function buildQrSvgPath(value: string): { size: number; path: string } | null {
  try {
    const qr = QRCode.create(value, { errorCorrectionLevel: "M" });
    const size = qr.modules.size;
    const parts: string[] = [];
    for (let row = 0; row < size; row++) {
      for (let col = 0; col < size; col++) {
        if (qr.modules.get(row, col)) {
          parts.push(`M${col} ${row}h1v1h-1z`);
        }
      }
    }
    return { size, path: parts.join("") };
  } catch {
    return null;
  }
}

export function ContainerTraceQrCard({
  container,
}: {
  container: Pick<ContainerExecution, "id" | "code" | "containerNumber">;
}) {
  const text = useWorkflowText();
  const inRouter = useInRouterContext();
  const [copied, setCopied] = useState(false);

  const traceRoute = buildContainerTraceRoute(container.id);
  const traceUrl = buildContainerTraceUrl(container.id);
  const qr = useMemo(() => buildQrSvgPath(traceUrl), [traceUrl]);
  const margin = 4;

  async function handleCopy() {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(traceUrl);
      } else {
        const el = document.createElement("textarea");
        el.value = traceUrl;
        el.setAttribute("readonly", "");
        el.style.position = "absolute";
        el.style.left = "-9999px";
        document.body.appendChild(el);
        el.select();
        document.execCommand("copy");
        document.body.removeChild(el);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section
      aria-label={text("Truy xuất nguồn gốc", "Origin traceability")}
      className="rounded-2xl border border-ink-tertiary/20 bg-surface-base dark:bg-surface-raised p-5 shadow-xs space-y-4"
    >
      <div className="flex items-center gap-2.5 border-b border-ink-tertiary/15 pb-3">
        <QrCode size={20} className="text-accent-primary" aria-hidden="true" />
        <h2 className="font-display text-sm font-bold text-ink-primary">
          {text("Truy xuất nguồn gốc", "Origin traceability")}
        </h2>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0 flex-1 space-y-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-ink-secondary">
              {text("Mã container:", "Container code:")}
            </span>
            <strong className="font-mono text-sm text-ink-primary">
              {container.code}
            </strong>
            {container.containerNumber && (
              <span className="rounded-md border border-ink-tertiary/20 bg-surface-raised px-2 py-0.5 font-mono text-[11px] text-ink-secondary">
                {container.containerNumber}
              </span>
            )}
          </div>

          <p className="text-ink-secondary">
            {text(
              "Liên kết dẫn đến truy xuất vận hành hiện tại của container.",
              "This link opens the container's current operational trace.",
            )}
          </p>

          <p className="rounded-lg border border-ink-tertiary/15 bg-surface-raised/50 px-3 py-2 font-mono text-[11px] text-ink-primary break-all">
            {traceUrl}
          </p>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {inRouter ? (
              <Link
                to={traceRoute}
                className="inline-flex items-center gap-1.5 rounded-xl bg-accent-primary px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-accent-primary/90"
              >
                <Crosshair size={14} aria-hidden="true" />
                <span>{text("Mở truy xuất", "Open trace")}</span>
              </Link>
            ) : (
              <a
                href={traceRoute}
                className="inline-flex items-center gap-1.5 rounded-xl bg-accent-primary px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-accent-primary/90"
              >
                <Crosshair size={14} aria-hidden="true" />
                <span>{text("Mở truy xuất", "Open trace")}</span>
              </a>
            )}

            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-ink-tertiary/25 bg-surface-raised px-3.5 py-2 text-xs font-semibold text-ink-primary transition-colors hover:bg-surface-overlay"
            >
              {copied ? (
                <Check size={14} className="text-accent-primary" aria-hidden="true" />
              ) : (
                <Copy size={14} aria-hidden="true" />
              )}
              <span>
                {copied
                  ? text("Đã sao chép link", "Link copied")
                  : text("Sao chép link", "Copy link")}
              </span>
            </button>
          </div>
        </div>

        {qr && (
          <div className="shrink-0 self-start rounded-xl border border-ink-tertiary/20 bg-white p-2.5 shadow-xs">
            <svg
              role="img"
              aria-label={text(
                `Mã QR truy xuất container ${container.code}`,
                `QR code for container ${container.code} trace`,
              )}
              data-qr-value={traceUrl}
              viewBox={`${-margin} ${-margin} ${qr.size + margin * 2} ${qr.size + margin * 2}`}
              className="h-32 w-32"
              shapeRendering="crispEdges"
            >
              <rect
                x={-margin}
                y={-margin}
                width={qr.size + margin * 2}
                height={qr.size + margin * 2}
                fill="#ffffff"
              />
              <path d={qr.path} fill="#111827" />
            </svg>
          </div>
        )}
      </div>
    </section>
  );
}
