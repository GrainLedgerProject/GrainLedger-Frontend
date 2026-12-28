import { toast } from "@/app/store/feedbackStore";
import React, {
  useEffect,
  useRef,
  useState,
  useCallback,
  useEffectEvent,
} from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  MapPin,
  Crosshair,
  NavigationArrow,
  MagnifyingGlassPlus,
  MagnifyingGlassMinus,
  ArrowsOut,
  ArrowsIn,
  MagnifyingGlass,
  CircleNotch,
  X,
  PencilSimple,
  Check,
} from "@phosphor-icons/react";
import { useWorkflowText } from "@/shared/ui/useWorkflowText";

export interface LatLngPoint {
  lat: number;
  lng: number;
  formatted: string;
}

export interface MapLocationPickerProps {
  value?: string | [number, number]; // e.g. "10.3541, 106.0125" or [lat, lng]
  polygon?: [number, number][][];
  onChange: (point: LatLngPoint) => void;
  className?: string;
  height?: number | string;
  disabled?: boolean;
  readOnly?: boolean;
}

type MapLayerMode = "street" | "satellite";

interface NominatimResult {
  place_id: number;
  lat: string;
  lon: string;
  display_name: string;
  type?: string;
}

function createPinIcon() {
  return L.divIcon({
    className: "gl-map-pin",
    html: `
      <div style="width: 34px; height: 46px; position: relative; pointer-events: none; margin: 0; padding: 0;">
        <svg width="34" height="46" viewBox="0 0 34 46" fill="none" xmlns="http://www.w3.org/2000/svg" style="display: block; filter: drop-shadow(0 3px 6px rgba(0,0,0,0.38));">
          <path d="M17 2C8.716 2 2 8.716 2 17C2 28.5 17 44 17 44C17 44 32 28.5 32 17C32 8.716 25.284 2 17 2Z" fill="#2F6B3A" stroke="#FFFFFF" stroke-width="2.5" stroke-linejoin="round"/>
          <circle cx="17" cy="17" r="5" fill="#FFFFFF"/>
          <circle cx="17" cy="17" r="2.5" fill="#2F6B3A"/>
        </svg>
      </div>
    `,
    iconSize: [34, 46],
    iconAnchor: [17, 44],
    popupAnchor: [0, -44],
  });
}

function parseCoordinates(input?: string | [number, number]): {
  lat: number;
  lng: number;
} {
  const defaultCoord = { lat: 10.3541, lng: 106.0125 }; // Cái Bè, Tiền Giang
  if (!input) return defaultCoord;

  if (Array.isArray(input) && input.length >= 2) {
    return {
      lat: Number(input[0]) || defaultCoord.lat,
      lng: Number(input[1]) || defaultCoord.lng,
    };
  }

  if (typeof input === "string") {
    const trimmed = input.trim();
    if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed) && parsed.length >= 2) {
          if (parsed[0] > 50 && parsed[1] < 30) {
            return { lat: Number(parsed[1]), lng: Number(parsed[0]) };
          }
          return { lat: Number(parsed[0]), lng: Number(parsed[1]) };
        }
      } catch {
        // fallback to comma split
      }
    }

    const parts = trimmed.split(",").map((p) => parseFloat(p.trim()));
    if (parts.length >= 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
      if (parts[0] > 50 && parts[1] < 30) {
        return { lat: parts[1], lng: parts[0] };
      }
      return { lat: parts[0], lng: parts[1] };
    }
  }

  return defaultCoord;
}

function parseManualLatLng(
  raw: string,
): { lat: number; lng: number } | null {
  const cleaned = raw.trim().replace(/^\[|\]$/g, "");
  const parts = cleaned.split(/[,\s]+/).filter(Boolean).map(Number);
  if (parts.length !== 2 || parts.some((n) => !Number.isFinite(n))) {
    return null;
  }
  const [a, b] = parts;
  if (a >= -90 && a <= 90 && b >= -180 && b <= 180) {
    return { lat: a, lng: b };
  }
  if (a >= -180 && a <= 180 && b >= -90 && b <= 90) {
    return { lat: b, lng: a };
  }
  return null;
}

export const MapLocationPicker: React.FC<MapLocationPickerProps> = ({
  value,
  polygon,
  onChange,
  className = "",
  height = 280,
  disabled = false,
  readOnly = false,
}) => {
  const text = useWorkflowText();
  const containerRef = useRef<HTMLDivElement>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const boundaryRef = useRef<L.Polygon | null>(null);
  const streetLayerRef = useRef<L.TileLayer | null>(null);
  const satelliteLayerRef = useRef<L.TileLayer | null>(null);
  const attributionRef = useRef<L.Control.Attribution | null>(null);
  const suppressedSearchRef = useRef<string | null>(null);

  const [initialCoord] = useState(() => parseCoordinates(value));
  const [pickedCoord, setPickedCoord] = useState(initialCoord);
  const currentCoord = value ? parseCoordinates(value) : pickedCoord;
  const [isLocating, setIsLocating] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [layerMode, setLayerMode] = useState<MapLayerMode>("street");

  // Manual Coordinate Entry State (edit mode only)
  const [showCoordInput, setShowCoordInput] = useState(false);
  const [coordDraft, setCoordDraft] = useState("");
  const [coordError, setCoordError] = useState<string | null>(null);

  // Address Search State
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<NominatimResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const interactionDisabled = disabled || readOnly;

  const updateLocation = useCallback(
    (lat: number, lng: number, panTo = true) => {
      const fixedLat = parseFloat(lat.toFixed(6));
      const fixedLng = parseFloat(lng.toFixed(6));
      const point: LatLngPoint = {
        lat: fixedLat,
        lng: fixedLng,
        formatted: `${fixedLat.toFixed(6)}, ${fixedLng.toFixed(6)}`,
      };

      setPickedCoord({ lat: fixedLat, lng: fixedLng });
      onChange(point);

      if (markerRef.current) {
        markerRef.current.setLatLng([fixedLat, fixedLng]);
      }

      if (panTo && mapRef.current) {
        mapRef.current.setView([fixedLat, fixedLng], mapRef.current.getZoom());
      }
    },
    [onChange],
  );

  const onMapPick = useEffectEvent((lat: number, lng: number, pan: boolean) => {
    if (!interactionDisabled) updateLocation(lat, lng, pan);
  });

  // Initialize Leaflet Map
  useEffect(() => {
    if (!containerRef.current) return;

    if (!mapRef.current) {
      const map = L.map(containerRef.current, {
        center: [initialCoord.lat, initialCoord.lng],
        zoom: readOnly ? 15 : 13,
        zoomControl: false,
        attributionControl: false,
      });

      const streetLayer = L.tileLayer(
        "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
          maxZoom: 19,
          attribution: "© OpenStreetMap",
        },
      );
      const satelliteLayer = L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        {
          maxZoom: 19,
          attribution: "Imagery © Esri",
        },
      );

      streetLayer.addTo(map);
      streetLayerRef.current = streetLayer;
      satelliteLayerRef.current = satelliteLayer;

      const attribution = L.control
        .attribution({ position: "bottomright", prefix: false })
        .addAttribution(
          '© <a href="https://openstreetmap.org" target="_blank" rel="noopener noreferrer">OSM</a>',
        )
        .addTo(map);
      attributionRef.current = attribution;

      const marker = L.marker([initialCoord.lat, initialCoord.lng], {
        icon: createPinIcon(),
        draggable: !interactionDisabled,
      }).addTo(map);

      marker.on("dragend", () => {
        const pos = marker.getLatLng();
        onMapPick(pos.lat, pos.lng, false);
      });

      map.on("click", (e: L.LeafletMouseEvent) => {
        onMapPick(e.latlng.lat, e.latlng.lng, true);
      });

      mapRef.current = map;
      markerRef.current = marker;

      setTimeout(() => {
        map.invalidateSize();
      }, 200);
    }

    const resizeObserver = new ResizeObserver(() => {
      if (mapRef.current) {
        mapRef.current.invalidateSize();
      }
    });

    if (containerRef.current) {
      resizeObserver.observe(containerRef.current);
    }

    return () => {
      resizeObserver.disconnect();
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markerRef.current = null;
        boundaryRef.current = null;
        streetLayerRef.current = null;
        satelliteLayerRef.current = null;
        attributionRef.current = null;
      }
    };
  }, [initialCoord, readOnly, interactionDisabled]);

  // Switch between street and satellite tile layers
  useEffect(() => {
    const map = mapRef.current;
    const street = streetLayerRef.current;
    const satellite = satelliteLayerRef.current;
    const attribution = attributionRef.current;
    if (!map || !street || !satellite) return;

    if (layerMode === "satellite") {
      if (map.hasLayer(street)) map.removeLayer(street);
      if (!map.hasLayer(satellite)) satellite.addTo(map);
      attribution?.removeAttribution(
        '© <a href="https://openstreetmap.org" target="_blank" rel="noopener noreferrer">OSM</a>',
      );
      attribution?.addAttribution("Imagery © Esri");
    } else {
      if (map.hasLayer(satellite)) map.removeLayer(satellite);
      if (!map.hasLayer(street)) street.addTo(map);
      attribution?.removeAttribution("Imagery © Esri");
      attribution?.addAttribution(
        '© <a href="https://openstreetmap.org" target="_blank" rel="noopener noreferrer">OSM</a>',
      );
    }
  }, [layerMode]);

  useEffect(() => {
    const dragging = markerRef.current?.dragging;
    if (interactionDisabled) dragging?.disable();
    else dragging?.enable();
  }, [interactionDisabled]);

  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    if (!map || !marker || !polygon?.length) return;
    marker.remove();
    const boundary = L.polygon(
      polygon.map((ring) =>
        ring.map(([longitude, latitude]) => L.latLng(latitude, longitude)),
      ),
      { color: "#2f6b3a", weight: 2.5, fillOpacity: 0.2 },
    ).addTo(map);
    boundaryRef.current = boundary;
    map.fitBounds(boundary.getBounds(), { padding: [24, 24], maxZoom: 18 });
    return () => {
      boundary.remove();
      if (boundaryRef.current === boundary) boundaryRef.current = null;
      if (mapRef.current === map) marker.addTo(map);
    };
  }, [polygon]);

  // Sync external value changes
  useEffect(() => {
    const marker = markerRef.current;
    if (!marker || polygon) return;
    const position = marker.getLatLng();
    if (
      Math.abs(position.lat - currentCoord.lat) > 0.00001 ||
      Math.abs(position.lng - currentCoord.lng) > 0.00001
    ) {
      marker.setLatLng([currentCoord.lat, currentCoord.lng]);
      mapRef.current?.panTo([currentCoord.lat, currentCoord.lng]);
    }
  }, [currentCoord.lat, currentCoord.lng, polygon]);

  const handleGetCurrentLocation = () => {
    if (!navigator.geolocation) {
      toast.warning(
        text(
          "Trình duyệt không hỗ trợ Geolocation.",
          "Browser does not support Geolocation.",
        ),
      );
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        updateLocation(pos.coords.latitude, pos.coords.longitude, true);
      },
      (err) => {
        setIsLocating(false);
        toast.error(
          text(
            `Không thể lấy toạ độ GPS: ${err.message}`,
            `Unable to retrieve GPS location: ${err.message}`,
          ),
        );
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const handleApplyManualCoords = () => {
    const parsed = parseManualLatLng(coordDraft);
    if (!parsed) {
      setCoordError(
        text(
          "Định dạng chưa đúng. Ví dụ: 10.3541, 106.0125",
          "Invalid format. Example: 10.3541, 106.0125",
        ),
      );
      return;
    }
    setCoordError(null);
    updateLocation(parsed.lat, parsed.lng, true);
    mapRef.current?.setView([parsed.lat, parsed.lng], 16);
    setShowCoordInput(false);
  };

  const handleRecenter = () => {
    const map = mapRef.current;
    if (!map) return;
    if (boundaryRef.current) {
      map.fitBounds(boundaryRef.current.getBounds(), {
        padding: [24, 24],
        maxZoom: 18,
      });
    } else {
      map.setView(
        [currentCoord.lat, currentCoord.lng],
        Math.max(map.getZoom(), 15),
      );
    }
  };

  const handleZoomIn = () => {
    mapRef.current?.zoomIn();
  };

  const handleZoomOut = () => {
    mapRef.current?.zoomOut();
  };

  const handleToggleExpand = () => {
    setIsExpanded((prev) => !prev);
    setTimeout(() => {
      mapRef.current?.invalidateSize();
    }, 150);
  };

  const handleSearch = useCallback(
    async (queryToSearch?: string) => {
      const q = (queryToSearch ?? searchQuery).trim();
      if (!q) {
        setSearchResults([]);
        setIsDropdownOpen(false);
        return;
      }

      setIsSearching(true);
      setSearchError(null);
      setIsDropdownOpen(true);

      try {
        const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
          q,
        )}&countrycodes=vn&limit=5&addressdetails=1`;

        const res = await fetch(url, {
          headers: { "Accept-Language": "vi,en" },
        });

        if (!res.ok) {
          throw new Error(
            text(
              "Không thể kết nối máy chủ bản đồ",
              "Unable to reach map search server",
            ),
          );
        }
        const data = (await res.json()) as NominatimResult[];

        if (Array.isArray(data) && data.length > 0) {
          setSearchResults(data);
          setSearchError(null);
        } else {
          const fallbackRes = await fetch(
            `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
              q,
            )}&limit=5&addressdetails=1`,
            { headers: { "Accept-Language": "vi,en" } },
          );
          const fallbackData = (await fallbackRes.json()) as NominatimResult[];
          if (Array.isArray(fallbackData) && fallbackData.length > 0) {
            setSearchResults(fallbackData);
            setSearchError(null);
          } else {
            setSearchResults([]);
            setSearchError(
              text(
                "Không tìm thấy địa chỉ phù hợp",
                "No matching address found",
              ),
            );
          }
        }
      } catch {
        setSearchResults([]);
        setSearchError(
          text(
            "Không thể tìm kiếm địa chỉ lúc này",
            "Address search is currently unavailable",
          ),
        );
      } finally {
        setIsSearching(false);
      }
    },
    [searchQuery, text],
  );

  useEffect(() => {
    if (readOnly) return;
    const q = searchQuery.trim();
    if (q.length < 3) return;
    if (suppressedSearchRef.current === q) {
      suppressedSearchRef.current = null;
      return;
    }

    const timer = setTimeout(() => {
      void handleSearch(q);
    }, 450);

    return () => clearTimeout(timer);
  }, [searchQuery, handleSearch, readOnly]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        searchBoxRef.current &&
        !searchBoxRef.current.contains(e.target as Node)
      ) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSelectResult = (item: NominatimResult) => {
    const lat = parseFloat(item.lat);
    const lng = parseFloat(item.lon);
    if (!isNaN(lat) && !isNaN(lng)) {
      updateLocation(lat, lng, true);
      if (mapRef.current) {
        mapRef.current.setView([lat, lng], 15);
      }
      const nextLabel = item.display_name.split(",")[0];
      suppressedSearchRef.current = nextLabel.trim();
      setSearchQuery(nextLabel);
      setIsDropdownOpen(false);
    }
  };

  return (
    <div className={`space-y-2 ${className}`}>
      <style>{`
        .gl-map-pin {
          background: transparent !important;
          border: none !important;
          box-shadow: none !important;
          outline: none !important;
        }
      `}</style>

      {!readOnly && (
        <>
          {/* Header bar with coordinates display and GPS / manual entry actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="inline-flex items-center gap-1.5 rounded-md border border-ink-tertiary/20 bg-surface-raised px-2.5 py-1 font-mono text-xs text-ink-primary dark:bg-surface-overlay">
              <MapPin
                size={14}
                className="text-accent-primary"
                weight="fill"
                aria-hidden="true"
              />
              <span>
                {currentCoord.lat.toFixed(6)}, {currentCoord.lng.toFixed(6)}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={interactionDisabled}
                onClick={() => {
                  setCoordDraft(
                    `${currentCoord.lat.toFixed(6)}, ${currentCoord.lng.toFixed(6)}`,
                  );
                  setCoordError(null);
                  setShowCoordInput((prev) => !prev);
                }}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-ink-tertiary/20 bg-surface-raised px-2.5 py-1 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-overlay hover:text-ink-primary disabled:cursor-not-allowed disabled:opacity-50"
                title={text("Nhập toạ độ thủ công", "Enter coordinates manually")}
              >
                <PencilSimple size={13} aria-hidden="true" />
                <span>{text("Nhập toạ độ", "Enter coords")}</span>
              </button>

              <button
                type="button"
                disabled={interactionDisabled || isLocating}
                onClick={handleGetCurrentLocation}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-ink-tertiary/20 bg-surface-raised px-2.5 py-1 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-overlay hover:text-ink-primary disabled:cursor-not-allowed disabled:opacity-50"
                title={text("Lấy vị trí GPS hiện tại", "Use current GPS location")}
              >
                <Crosshair
                  size={13}
                  aria-hidden="true"
                  className={`text-accent-info ${isLocating ? "animate-spin" : ""}`}
                />
                <span>
                  {isLocating
                    ? text("Đang định vị...", "Locating...")
                    : text("GPS của tôi", "My GPS")}
                </span>
              </button>

              <button
                type="button"
                onClick={handleToggleExpand}
                aria-label={
                  isExpanded
                    ? text("Thu nhỏ bản đồ", "Collapse map")
                    : text("Phóng to bản đồ", "Expand map")
                }
                className="cursor-pointer rounded-md border border-ink-tertiary/20 bg-surface-raised p-1 text-ink-secondary transition-colors hover:bg-surface-overlay hover:text-ink-primary"
                title={
                  isExpanded
                    ? text("Thu nhỏ bản đồ", "Collapse map")
                    : text("Phóng to bản đồ", "Expand map")
                }
              >
                {isExpanded ? (
                  <ArrowsIn size={14} aria-hidden="true" />
                ) : (
                  <ArrowsOut size={14} aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {showCoordInput && !interactionDisabled && (
            <div className="space-y-1 rounded-lg border border-ink-tertiary/20 bg-surface-raised/60 p-2.5 text-xs dark:bg-surface-overlay/40">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={coordDraft}
                  onChange={(e) => {
                    setCoordDraft(e.target.value);
                    setCoordError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleApplyManualCoords();
                    }
                  }}
                  aria-label={text(
                    "Nhập toạ độ Vĩ độ, Kinh độ",
                    "Enter Latitude, Longitude",
                  )}
                  placeholder="10.354100, 106.012500"
                  className="min-w-0 flex-1 rounded-lg border border-ink-tertiary/25 bg-surface-base px-2.5 py-1.5 font-mono text-xs text-ink-primary dark:bg-surface-raised"
                />
                <button
                  type="button"
                  onClick={handleApplyManualCoords}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-accent-primary px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-accent-primary-dim dark:text-ink-inverse"
                >
                  <Check size={13} weight="bold" aria-hidden="true" />
                  <span>{text("Áp dụng", "Apply")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowCoordInput(false);
                    setCoordError(null);
                  }}
                  aria-label={text("Đóng nhập toạ độ", "Close coordinate entry")}
                  className="cursor-pointer rounded-lg border border-ink-tertiary/25 p-1.5 text-ink-secondary hover:bg-surface-raised"
                >
                  <X size={13} aria-hidden="true" />
                </button>
              </div>
              {coordError && (
                <p className="text-[11px] font-medium text-accent-danger">
                  {coordError}
                </p>
              )}
            </div>
          )}

          {/* Address Search Bar */}
          <div ref={searchBoxRef} className="relative z-[500]">
            <div className="relative flex items-center">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (e.target.value.trim().length < 3) {
                    setSearchResults([]);
                    setSearchError(null);
                  }
                  setIsDropdownOpen(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229)
                      return;
                    void handleSearch();
                  }
                }}
                placeholder={text(
                  "Tìm địa chỉ (VD: Cái Bè, Cai Lậy, Sa Đéc, Tiền Giang...)",
                  "Search address (e.g., Cai Be, Tien Giang, Can Tho...)",
                )}
                aria-label={text(
                  "Tìm địa chỉ trên bản đồ",
                  "Search address on map",
                )}
                disabled={interactionDisabled}
                className="w-full rounded-lg border border-ink-tertiary/25 bg-surface-base py-2 pl-8 pr-16 text-xs text-ink-primary placeholder:text-ink-tertiary dark:bg-surface-raised"
              />
              <MagnifyingGlass
                size={14}
                aria-hidden="true"
                className="pointer-events-none absolute left-2.5 text-ink-tertiary"
              />
              <div className="absolute right-1.5 flex items-center gap-1">
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setSearchResults([]);
                      setIsDropdownOpen(false);
                    }}
                    aria-label={text("Xoá tìm kiếm", "Clear search")}
                    className="cursor-pointer rounded p-1 text-ink-tertiary transition-colors hover:text-ink-primary"
                    title={text("Xoá tìm kiếm", "Clear search")}
                  >
                    <X size={12} aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  disabled={
                    interactionDisabled || isSearching || !searchQuery.trim()
                  }
                  onClick={() => void handleSearch()}
                  className="flex cursor-pointer items-center gap-1 rounded-lg bg-accent-primary px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-accent-primary-dim disabled:opacity-50 dark:text-ink-inverse"
                >
                  {isSearching ? (
                    <CircleNotch
                      size={12}
                      className="animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    text("Tìm", "Find")
                  )}
                </button>
              </div>
            </div>

            {isDropdownOpen &&
              (searchResults.length > 0 || searchError || isSearching) && (
                <div className="absolute left-0 right-0 top-full mt-1 max-h-56 divide-y divide-ink-tertiary/10 overflow-y-auto rounded-xl border border-ink-tertiary/20 bg-surface-base shadow-lg backdrop-blur-xs dark:bg-surface-raised">
                  {isSearching && searchResults.length === 0 ? (
                    <div className="flex items-center justify-center gap-2 p-3 text-center text-xs text-ink-secondary">
                      <CircleNotch
                        size={14}
                        className="animate-spin text-accent-primary"
                        aria-hidden="true"
                      />
                      <span>
                        {text(
                          "Đang tìm kiếm địa chỉ...",
                          "Searching addresses...",
                        )}
                      </span>
                    </div>
                  ) : searchError && searchResults.length === 0 ? (
                    <div className="p-3 text-center text-xs text-ink-secondary">
                      {searchError}
                    </div>
                  ) : (
                    searchResults.map((item) => {
                      const parts = item.display_name.split(",");
                      const mainName = parts[0];
                      const addressDetails = parts.slice(1).join(",").trim();
                      return (
                        <button
                          key={item.place_id}
                          type="button"
                          onClick={() => handleSelectResult(item)}
                          className="flex w-full cursor-pointer items-start gap-2.5 p-2.5 text-left transition-colors hover:bg-surface-raised dark:hover:bg-surface-overlay"
                        >
                          <MapPin
                            size={15}
                            aria-hidden="true"
                            className="mt-0.5 shrink-0 text-accent-primary"
                            weight="fill"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs font-semibold text-ink-primary">
                              {mainName}
                            </div>
                            <div className="truncate text-xs text-ink-secondary">
                              {addressDetails}
                            </div>
                          </div>
                          <span className="shrink-0 font-mono text-xs text-ink-tertiary">
                            {parseFloat(item.lat).toFixed(4)},{" "}
                            {parseFloat(item.lon).toFixed(4)}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              )}
          </div>
        </>
      )}

      {/* Map Container */}
      <div
        className="relative overflow-hidden rounded-xl border border-ink-tertiary/20 bg-surface-raised shadow-xs"
        style={{ height: isExpanded ? 460 : height }}
      >
        <div
          ref={containerRef}
          className={`z-0 h-full w-full ${
            interactionDisabled
              ? "cursor-grab active:cursor-grabbing"
              : "cursor-crosshair"
          }`}
        />

        {/* Floating Layer Toggle (Street / Satellite) */}
        <div
          role="group"
          aria-label={text("Chọn lớp bản đồ", "Select map layer")}
          className="absolute left-3 top-3 z-[400] inline-flex overflow-hidden rounded-lg border border-ink-tertiary/25 bg-surface-base/95 p-0.5 text-[11px] font-semibold shadow-md backdrop-blur-xs dark:bg-surface-raised/95"
        >
          <button
            type="button"
            aria-pressed={layerMode === "street"}
            onClick={() => setLayerMode("street")}
            className={`cursor-pointer rounded-md px-2.5 py-1 transition-colors ${
              layerMode === "street"
                ? "bg-accent-primary text-white dark:text-ink-inverse"
                : "text-ink-secondary hover:text-ink-primary"
            }`}
          >
            {text("Bản đồ", "Map")}
          </button>
          <button
            type="button"
            aria-pressed={layerMode === "satellite"}
            onClick={() => setLayerMode("satellite")}
            className={`cursor-pointer rounded-md px-2.5 py-1 transition-colors ${
              layerMode === "satellite"
                ? "bg-accent-primary text-white dark:text-ink-inverse"
                : "text-ink-secondary hover:text-ink-primary"
            }`}
          >
            {text("Vệ tinh", "Satellite")}
          </button>
        </div>

        {/* Floating Custom Map Controls */}
        <div className="absolute right-3 top-3 z-[400] flex flex-col overflow-hidden rounded-lg border border-ink-tertiary/20 bg-surface-base/95 shadow-md backdrop-blur-xs dark:bg-surface-raised/95">
          <button
            type="button"
            onClick={handleZoomIn}
            aria-label={text("Phóng to bản đồ", "Zoom in")}
            className="flex cursor-pointer items-center justify-center border-b border-ink-tertiary/15 p-2 text-ink-primary transition-colors hover:bg-surface-raised dark:hover:bg-surface-overlay"
            title={text("Phóng to", "Zoom in")}
          >
            <MagnifyingGlassPlus size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleZoomOut}
            aria-label={text("Thu nhỏ bản đồ", "Zoom out")}
            className="flex cursor-pointer items-center justify-center border-b border-ink-tertiary/15 p-2 text-ink-primary transition-colors hover:bg-surface-raised dark:hover:bg-surface-overlay"
            title={text("Thu nhỏ", "Zoom out")}
          >
            <MagnifyingGlassMinus size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleRecenter}
            aria-label={text("Đưa về vị trí thửa ruộng", "Re-center on plot")}
            className={`flex cursor-pointer items-center justify-center p-2 text-ink-primary transition-colors hover:bg-surface-raised dark:hover:bg-surface-overlay ${
              readOnly ? "border-b border-ink-tertiary/15" : ""
            }`}
            title={text("Đưa về vị trí thửa ruộng", "Re-center on plot")}
          >
            <Crosshair size={16} aria-hidden="true" />
          </button>
          {readOnly && (
            <button
              type="button"
              onClick={handleToggleExpand}
              aria-label={
                isExpanded
                  ? text("Thu gọn bản đồ", "Collapse map")
                  : text("Mở rộng bản đồ", "Expand map")
              }
              className="flex cursor-pointer items-center justify-center p-2 text-ink-primary transition-colors hover:bg-surface-raised dark:hover:bg-surface-overlay"
              title={
                isExpanded
                  ? text("Thu gọn bản đồ", "Collapse map")
                  : text("Mở rộng bản đồ", "Expand map")
              }
            >
              {isExpanded ? (
                <ArrowsIn size={16} aria-hidden="true" />
              ) : (
                <ArrowsOut size={16} aria-hidden="true" />
              )}
            </button>
          )}
        </div>

        {/* Bottom hint banner */}
        <div className="absolute bottom-3 left-3 z-[400] flex max-w-[calc(100%-6rem)] items-center gap-1.5 rounded-md border border-ink-tertiary/20 bg-surface-base/90 px-2.5 py-1 text-[11px] text-ink-secondary shadow-sm backdrop-blur-xs dark:bg-surface-overlay/90">
          <NavigationArrow
            size={12}
            aria-hidden="true"
            className="shrink-0 text-accent-primary"
          />
          <span className="truncate">
            {readOnly
              ? text(
                  "Kéo bản đồ để quan sát · Chuyển “Vệ tinh” để xem ranh ruộng",
                  "Drag to pan · Switch to Satellite for field imagery",
                )
              : text(
                  "Nhấp chuột hoặc kéo ghim để định vị thửa ruộng",
                  "Click or drag the pin to place the plot",
                )}
          </span>
        </div>
      </div>
    </div>
  );
};
export default MapLocationPicker;
