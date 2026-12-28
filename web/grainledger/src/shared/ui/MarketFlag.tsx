import { Globe } from "@phosphor-icons/react";
import {
  resolveMarketFlagKey,
  type MarketFlagKey,
} from "@/shared/utils/marketFlag";

type FlagSize = "xs" | "sm" | "md" | "lg";

const SIZE_CLASSES: Record<FlagSize, string> = {
  xs: "h-3 w-4",
  sm: "h-3.5 w-5",
  md: "h-4 w-6",
  lg: "h-5 w-7",
};

const EU_STAR_CENTERS: ReadonlyArray<[number, number]> = Array.from(
  { length: 12 },
  (_, index) => {
    const angle = (index * Math.PI) / 6 - Math.PI / 2;
    return [12 + Math.cos(angle) * 4.7, 8 + Math.sin(angle) * 4.7];
  },
);

const US_STRIPES = [0, 2, 4, 6, 8, 10, 12];

function FlagArtwork({ flagKey }: { flagKey: MarketFlagKey }) {
  switch (flagKey) {
    case "VN":
      return (
        <>
          <rect width="24" height="16" fill="#DA251D" />
          <polygon
            points="12,3.4 13.3,7.2 17.3,7.2 14.1,9.5 15.3,13.3 12,10.9 8.7,13.3 9.9,9.5 6.7,7.2 10.7,7.2"
            fill="#FFDE00"
          />
        </>
      );
    case "EU":
      return (
        <>
          <rect width="24" height="16" fill="#003399" />
          {EU_STAR_CENTERS.map(([cx, cy], index) => (
            <circle key={index} cx={cx} cy={cy} r="0.85" fill="#FFCC00" />
          ))}
        </>
      );
    case "US":
      return (
        <>
          <rect width="24" height="16" fill="#FFFFFF" />
          {US_STRIPES.map((idx) => (
            <rect
              key={idx}
              x="0"
              y={(idx * 16) / 13}
              width="24"
              height={16 / 13}
              fill="#B22234"
            />
          ))}
          <rect x="0" y="0" width="10.2" height={(7 * 16) / 13} fill="#3C3B6E" />
          {[2.2, 5.1, 8.0].map((cx) =>
            [2.0, 4.3, 6.6].map((cy) => (
              <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="0.55" fill="#FFFFFF" />
            )),
          )}
        </>
      );
    case "JP":
      return (
        <>
          <rect width="24" height="16" fill="#FFFFFF" />
          <circle cx="12" cy="8" r="4.6" fill="#BC002D" />
        </>
      );
    case "KR":
      return (
        <>
          <rect width="24" height="16" fill="#FFFFFF" />
          <circle cx="12" cy="8" r="3.6" fill="#CD2E3A" />
          <path d="M8.4,8 A3.6,3.6 0 0 0 15.6,8 Z" fill="#0047A0" />
          <path d="M4.2,3.4 L6.4,5.0 M4.9,2.5 L7.1,4.1" stroke="#111827" strokeWidth="0.9" />
          <path d="M17.6,5.0 L19.8,3.4 M16.9,4.1 L19.1,2.5" stroke="#111827" strokeWidth="0.9" />
          <path d="M4.2,12.6 L6.4,11.0 M4.9,13.5 L7.1,11.9" stroke="#111827" strokeWidth="0.9" />
          <path d="M17.6,11.0 L19.8,12.6 M16.9,11.9 L19.1,13.5" stroke="#111827" strokeWidth="0.9" />
        </>
      );
    case "CN":
      return (
        <>
          <rect width="24" height="16" fill="#DE2910" />
          <polygon
            points="5.2,2.4 5.9,4.5 8.1,4.5 6.3,5.8 7.0,7.9 5.2,6.6 3.4,7.9 4.1,5.8 2.3,4.5 4.5,4.5"
            fill="#FFDE00"
          />
          <circle cx="9.6" cy="2.6" r="0.65" fill="#FFDE00" />
          <circle cx="11.0" cy="4.2" r="0.65" fill="#FFDE00" />
          <circle cx="10.9" cy="6.2" r="0.65" fill="#FFDE00" />
          <circle cx="9.5" cy="7.6" r="0.65" fill="#FFDE00" />
        </>
      );
    case "GB":
      return (
        <>
          <rect width="24" height="16" fill="#012169" />
          <path d="M0,0 L24,16 M24,0 L0,16" stroke="#FFFFFF" strokeWidth="3.2" />
          <path d="M0,0 L24,16 M24,0 L0,16" stroke="#C8102E" strokeWidth="1.4" />
          <path d="M12,0 L12,16 M0,8 L24,8" stroke="#FFFFFF" strokeWidth="4.6" />
          <path d="M12,0 L12,16 M0,8 L24,8" stroke="#C8102E" strokeWidth="2.6" />
        </>
      );
    case "AU":
      return (
        <>
          <rect width="24" height="16" fill="#012169" />
          <rect width="11" height="8" fill="#012169" />
          <path d="M0,0 L11,8 M11,0 L0,8" stroke="#FFFFFF" strokeWidth="1.6" />
          <path d="M0,0 L11,8 M11,0 L0,8" stroke="#C8102E" strokeWidth="0.7" />
          <path d="M5.5,0 L5.5,8 M0,4 L11,4" stroke="#FFFFFF" strokeWidth="2.4" />
          <path d="M5.5,0 L5.5,8 M0,4 L11,4" stroke="#C8102E" strokeWidth="1.3" />
          <circle cx="5.5" cy="12" r="1.2" fill="#FFFFFF" />
          <circle cx="17.5" cy="4" r="0.8" fill="#FFFFFF" />
          <circle cx="15.2" cy="7.2" r="0.75" fill="#FFFFFF" />
          <circle cx="19.8" cy="6.6" r="0.75" fill="#FFFFFF" />
          <circle cx="17.6" cy="12.2" r="0.9" fill="#FFFFFF" />
          <circle cx="19.0" cy="9.4" r="0.5" fill="#FFFFFF" />
        </>
      );
    case "NZ":
      return (
        <>
          <rect width="24" height="16" fill="#00247D" />
          <path d="M0,0 L11,8 M11,0 L0,8" stroke="#FFFFFF" strokeWidth="1.6" />
          <path d="M0,0 L11,8 M11,0 L0,8" stroke="#CC142B" strokeWidth="0.7" />
          <path d="M5.5,0 L5.5,8 M0,4 L11,4" stroke="#FFFFFF" strokeWidth="2.4" />
          <path d="M5.5,0 L5.5,8 M0,4 L11,4" stroke="#CC142B" strokeWidth="1.3" />
          <circle cx="17.5" cy="3.8" r="0.85" fill="#CC142B" stroke="#FFFFFF" strokeWidth="0.35" />
          <circle cx="15.2" cy="7.4" r="0.8" fill="#CC142B" stroke="#FFFFFF" strokeWidth="0.35" />
          <circle cx="19.8" cy="6.8" r="0.8" fill="#CC142B" stroke="#FFFFFF" strokeWidth="0.35" />
          <circle cx="17.5" cy="12.2" r="0.9" fill="#CC142B" stroke="#FFFFFF" strokeWidth="0.35" />
        </>
      );
    case "SG":
      return (
        <>
          <rect width="24" height="8" fill="#EF3340" />
          <rect y="8" width="24" height="8" fill="#FFFFFF" />
          <circle cx="5.6" cy="4" r="2.4" fill="#FFFFFF" />
          <circle cx="6.5" cy="4" r="2.0" fill="#EF3340" />
          <circle cx="8.4" cy="2.6" r="0.45" fill="#FFFFFF" />
          <circle cx="9.6" cy="3.5" r="0.45" fill="#FFFFFF" />
          <circle cx="9.2" cy="5.0" r="0.45" fill="#FFFFFF" />
          <circle cx="7.6" cy="5.0" r="0.45" fill="#FFFFFF" />
          <circle cx="7.3" cy="3.5" r="0.45" fill="#FFFFFF" />
        </>
      );
    case "TH":
      return (
        <>
          <rect width="24" height="16" fill="#A51931" />
          <rect y="2.67" width="24" height="10.66" fill="#F4F5F8" />
          <rect y="5.33" width="24" height="5.34" fill="#2D2A4A" />
        </>
      );
    case "PH":
      return (
        <>
          <rect width="24" height="8" fill="#0038A8" />
          <rect y="8" width="24" height="8" fill="#CE1126" />
          <polygon points="0,0 10.5,8 0,16" fill="#FFFFFF" />
          <circle cx="3.8" cy="8" r="1.7" fill="#FCD116" />
          <circle cx="1.6" cy="2.5" r="0.55" fill="#FCD116" />
          <circle cx="1.6" cy="13.5" r="0.55" fill="#FCD116" />
          <circle cx="8.2" cy="8" r="0.55" fill="#FCD116" />
        </>
      );
    case "MY":
      return (
        <>
          <rect width="24" height="16" fill="#FFFFFF" />
          {[0, 2, 4, 6, 8, 10, 12].map((idx) => (
            <rect
              key={idx}
              y={(idx * 16) / 14}
              width="24"
              height={16 / 14}
              fill="#CC0001"
            />
          ))}
          <rect width="12" height={(8 * 16) / 14} fill="#010066" />
          <circle cx="5.2" cy="4.6" r="2.6" fill="#FFCC00" />
          <circle cx="6.1" cy="4.6" r="2.15" fill="#010066" />
          <circle cx="8.6" cy="4.6" r="1.2" fill="#FFCC00" />
        </>
      );
    case "ID":
      return (
        <>
          <rect width="24" height="8" fill="#CE1126" />
          <rect y="8" width="24" height="8" fill="#FFFFFF" />
        </>
      );
    case "CA":
      return (
        <>
          <rect width="6" height="16" fill="#FF0000" />
          <rect x="6" width="12" height="16" fill="#FFFFFF" />
          <rect x="18" width="6" height="16" fill="#FF0000" />
          <polygon
            points="12,3.6 13.0,6.6 15.2,6.0 14.0,8.2 15.4,9.6 12.6,10.0 12.4,12.5 11.6,12.5 11.4,10.0 8.6,9.6 10.0,8.2 8.8,6.0 11.0,6.6"
            fill="#FF0000"
          />
        </>
      );
    case "DE":
      return (
        <>
          <rect width="24" height="5.34" fill="#000000" />
          <rect y="5.33" width="24" height="5.34" fill="#DD0000" />
          <rect y="10.66" width="24" height="5.34" fill="#FFCE00" />
        </>
      );
    case "FR":
      return (
        <>
          <rect width="8" height="16" fill="#0055A4" />
          <rect x="8" width="8" height="16" fill="#FFFFFF" />
          <rect x="16" width="8" height="16" fill="#EF4135" />
        </>
      );
    case "NL":
      return (
        <>
          <rect width="24" height="5.34" fill="#AE1C28" />
          <rect y="5.33" width="24" height="5.34" fill="#FFFFFF" />
          <rect y="10.66" width="24" height="5.34" fill="#21468B" />
        </>
      );
    case "IT":
      return (
        <>
          <rect width="8" height="16" fill="#009246" />
          <rect x="8" width="8" height="16" fill="#FFFFFF" />
          <rect x="16" width="8" height="16" fill="#CE2B37" />
        </>
      );
    case "CH":
      return (
        <>
          <rect width="24" height="16" fill="#DA291C" />
          <rect x="10.2" y="3.2" width="3.6" height="9.6" fill="#FFFFFF" />
          <rect x="7.2" y="6.2" width="9.6" height="3.6" fill="#FFFFFF" />
        </>
      );
    case "TW":
      return (
        <>
          <rect width="24" height="16" fill="#FE0000" />
          <rect width="12" height="8" fill="#000095" />
          <circle cx="6" cy="4" r="2.2" fill="#FFFFFF" />
          <circle cx="6" cy="4" r="1.45" fill="#000095" />
          <circle cx="6" cy="4" r="1.0" fill="#FFFFFF" />
        </>
      );
    case "HK":
      return (
        <>
          <rect width="24" height="16" fill="#DE2910" />
          <circle cx="12" cy="8" r="3.6" fill="none" stroke="#FFFFFF" strokeWidth="1.2" strokeDasharray="2.3 1.2" />
          <circle cx="12" cy="8" r="1.2" fill="#FFFFFF" />
        </>
      );
    case "AE":
      return (
        <>
          <rect x="6" width="18" height="5.34" fill="#00732F" />
          <rect x="6" y="5.33" width="18" height="5.34" fill="#FFFFFF" />
          <rect x="6" y="10.66" width="18" height="5.34" fill="#000000" />
          <rect width="6" height="16" fill="#FF0000" />
        </>
      );
    case "SA":
      return (
        <>
          <rect width="24" height="16" fill="#006C35" />
          <rect x="5" y="6" width="14" height="1.5" rx="0.7" fill="#FFFFFF" />
          <rect x="6.5" y="10" width="11" height="1.1" rx="0.55" fill="#FFFFFF" />
        </>
      );
    case "IN":
      return (
        <>
          <rect width="24" height="5.34" fill="#FF9933" />
          <rect y="5.33" width="24" height="5.34" fill="#FFFFFF" />
          <rect y="10.66" width="24" height="5.34" fill="#138808" />
          <circle cx="12" cy="8" r="1.9" fill="none" stroke="#000080" strokeWidth="0.7" />
          <circle cx="12" cy="8" r="0.5" fill="#000080" />
        </>
      );
    case "KH":
      return (
        <>
          <rect width="24" height="4" fill="#032EA1" />
          <rect y="4" width="24" height="8" fill="#E00025" />
          <rect y="12" width="24" height="4" fill="#032EA1" />
          <path d="M7.5,11 L7.5,8.2 L9.5,8.2 L9.5,6.8 L12,5.3 L14.5,6.8 L14.5,8.2 L16.5,8.2 L16.5,11 Z" fill="#FFFFFF" />
        </>
      );
    case "LA":
      return (
        <>
          <rect width="24" height="4" fill="#CE1126" />
          <rect y="4" width="24" height="8" fill="#002868" />
          <rect y="12" width="24" height="4" fill="#CE1126" />
          <circle cx="12" cy="8" r="2.8" fill="#FFFFFF" />
        </>
      );
    case "GH":
      return (
        <>
          <rect width="24" height="5.34" fill="#CE1126" />
          <rect y="5.33" width="24" height="5.34" fill="#FCD116" />
          <rect y="10.66" width="24" height="5.34" fill="#006B3F" />
          <polygon
            points="12,5.6 12.6,7.4 14.5,7.4 13.0,8.5 13.5,10.3 12,9.2 10.5,10.3 11.0,8.5 9.5,7.4 11.4,7.4"
            fill="#000000"
          />
        </>
      );
    case "CI":
      return (
        <>
          <rect width="8" height="16" fill="#F77F00" />
          <rect x="8" width="8" height="16" fill="#FFFFFF" />
          <rect x="16" width="8" height="16" fill="#009E60" />
        </>
      );
    case "ASEAN":
      return (
        <>
          <rect width="24" height="16" fill="#183A8C" />
          <circle cx="12" cy="8" r="5.2" fill="#E32227" stroke="#FFFFFF" strokeWidth="1" />
          {[8.8, 10.0, 11.2, 12.4, 13.6, 14.8].map((x) => (
            <line key={x} x1={x} y1="4.8" x2={x} y2="11.2" stroke="#FCD116" strokeWidth="0.65" />
          ))}
        </>
      );
    case "GLOBAL":
    default:
      return (
        <>
          <rect width="24" height="16" fill="#0F766E" />
          <circle cx="12" cy="8" r="5" fill="none" stroke="#FFFFFF" strokeWidth="1.2" />
          <ellipse cx="12" cy="8" rx="2.4" ry="5" fill="none" stroke="#FFFFFF" strokeWidth="0.9" />
          <line x1="7.2" y1="8" x2="16.8" y2="8" stroke="#FFFFFF" strokeWidth="0.9" />
          <line x1="8.1" y1="5.3" x2="15.9" y2="5.3" stroke="#FFFFFF" strokeWidth="0.7" />
          <line x1="8.1" y1="10.7" x2="15.9" y2="10.7" stroke="#FFFFFF" strokeWidth="0.7" />
        </>
      );
  }
}

export interface MarketFlagProps {
  code?: string | null;
  name?: string | null;
  size?: FlagSize;
  className?: string;
  decorative?: boolean;
}

export function MarketFlag({
  code,
  name,
  size = "sm",
  className,
  decorative = true,
}: MarketFlagProps) {
  const flagKey = resolveMarketFlagKey(code, name);
  const label = name || code || "Market";

  return (
    <svg
      viewBox="0 0 24 16"
      data-market-flag={flagKey}
      focusable="false"
      aria-hidden={decorative ? true : undefined}
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : label}
      className={`${SIZE_CLASSES[size]} inline-block shrink-0 overflow-hidden rounded-[3px] align-middle ring-1 ring-inset ring-black/15 dark:ring-white/20 ${className ?? ""}`.trim()}
    >
      <FlagArtwork flagKey={flagKey} />
    </svg>
  );
}

export interface MarketSelectIconProps {
  market?: { code?: string | null; name?: string | null } | null;
  className?: string;
}

export function MarketSelectIcon({ market, className }: MarketSelectIconProps) {
  if (market && (market.code || market.name)) {
    return (
      <MarketFlag
        code={market.code}
        name={market.name}
        size="sm"
        className={className}
      />
    );
  }
  return (
    <Globe
      size={16}
      aria-hidden="true"
      className={`text-ink-secondary ${className ?? ""}`.trim()}
    />
  );
}
