import { Globe } from "@phosphor-icons/react";
import { MarketFlag, MarketSelectIcon } from "@/shared/ui/MarketFlag";

export interface MarketSelectOption {
  id: string;
  code?: string | null;
  name?: string | null;
}

export interface MarketSelectProps {
  markets: ReadonlyArray<MarketSelectOption>;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  placeholderDisabled?: boolean;
  format?: "name" | "code-name" | "name-code";
  fallbackMarket?: MarketSelectOption | null;
  fallbackHintMarket?: { code?: string | null; name?: string | null } | null;
  wrapperClassName?: string;
  id?: string;
  name?: string;
  required?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  "aria-label"?: string;
  className?: string;
}

function formatMarketOptionLabel(
  market: MarketSelectOption,
  format: "name" | "code-name" | "name-code",
): string {
  switch (format) {
    case "name":
      return market.name || market.code || market.id;
    case "name-code":
      return market.name ? `${market.name} (${market.code ?? ""})` : market.id;
    case "code-name":
    default:
      return market.code && market.name
        ? `${market.code} · ${market.name}`
        : market.name || market.code || market.id;
  }
}

export function MarketSelect({
  markets,
  value,
  onChange,
  placeholder,
  placeholderDisabled,
  format = "code-name",
  fallbackMarket,
  fallbackHintMarket,
  wrapperClassName,
  id,
  name,
  required,
  disabled,
  autoFocus,
  "aria-label": ariaLabel,
  className,
}: MarketSelectProps) {
  const showFallbackOption = Boolean(
    fallbackMarket && !markets.some((m) => m.id === fallbackMarket.id),
  );
  const selectedMarket =
    markets.find((m) => m.id === value) ??
    (fallbackMarket && fallbackMarket.id === value ? fallbackMarket : null) ??
    fallbackHintMarket ??
    null;

  return (
    <span className={`relative block ${wrapperClassName ?? ""}`.trim()}>
      <span className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 flex items-center">
        <MarketSelectIcon market={selectedMarket} />
      </span>
      <select
        id={id}
        name={name}
        required={required}
        disabled={disabled}
        autoFocus={autoFocus}
        aria-label={ariaLabel}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`gl-market-select ps-10 ${className ?? ""}`.trim()}
      >
        {placeholder !== undefined && (
          <option value="" disabled={placeholderDisabled}>
            {!placeholderDisabled && (
              <Globe
                size={15}
                aria-hidden="true"
                className="shrink-0 text-ink-secondary"
              />
            )}
            <span>{placeholder}</span>
          </option>
        )}
        {showFallbackOption && fallbackMarket && (
          <option value={fallbackMarket.id}>
            <MarketFlag
              code={fallbackMarket.code}
              name={fallbackMarket.name}
              size="sm"
            />
            <span>{formatMarketOptionLabel(fallbackMarket, format)}</span>
          </option>
        )}
        {markets.map((market) => (
          <option key={market.id} value={market.id}>
            <MarketFlag code={market.code} name={market.name} size="sm" />
            <span>{formatMarketOptionLabel(market, format)}</span>
          </option>
        ))}
      </select>
    </span>
  );
}
