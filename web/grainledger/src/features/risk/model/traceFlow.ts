import type { LoadingEdge } from "@/api/containerExecution";
import { Decimal } from "@/shared/utils/decimalMass";

export interface TraceFlowLotInput {
  id: string;
  code: string;
  stage?: string;
  producedKg?: string;
  quantityKg?: string;
  availableKg?: string;
  restrictions?: string[];
  directHold?: boolean;
  effectiveHold?: boolean;
  directHoldIds?: string[];
  effectiveHoldIds?: string[];
  positions?: {
    quantityKg?: string;
    availableKg?: string;
  }[];
}

export interface TraceFlowEdgeInput {
  inputLotId: string;
  outputLotId: string;
  operationId?: string | null;
  relationType?: string;
  kind?: string;
  inputConsumedKg: string;
  outputProducedKg?: string;
}

export interface TraceFlowOperationInput {
  id: string;
  kind: string;
  facilityId?: string | null;
  occurredAt?: string | null;
}

export interface TraceFlowCustodyInput {
  id: string;
  kind?: string;
  action?: string;
  lotId?: string;
  primaryOutputLotId?: string;
  locationId?: string | null;
  fromLocationId?: string | null;
  toLocationId?: string | null;
  quantityKg?: string;
  revision?: string | number | null;
  occurredAt?: string | null;
}

export type FlowNodeKind = "lot" | "operation" | "custody" | "container";

export interface FlowNode {
  id: string;
  kind: FlowNodeKind;
  label: string;
  sublabel: string;
  badge?: string;
  meta: string[];
  rank: number;
  x: number;
  y: number;
  width: number;
  height: number;
  lotId?: string;
  containerId?: string;
  restricted?: boolean;
  isFocus?: boolean;
}

export interface FlowEdge {
  id: string;
  from: string;
  to: string;
  path: string;
  label: string;
  labelX: number;
  labelY: number;
  labelWidth?: number;
}

export type FlowLayout =
  | {
      status: "ready";
      nodes: FlowNode[];
      edges: FlowEdge[];
      width: number;
      height: number;
      maxRank: number;
    }
  | {
      status: "too_large" | "cyclic";
      nodeCount: number;
      edgeCount: number;
    };

const MAX_NODES = 250;
const MAX_EDGES = 500;
const NODE_W = 204;
const NODE_H = 68;
const COL_GAP = 328;
const ROW_GAP = 104;
const DUMMY_H = 20;
const MIN_NODE_GAP_Y = ROW_GAP - NODE_H;
const MIN_DUMMY_GAP_Y = 22;
const PAD_X = 36;
const PAD_Y = 36;

export function traceRelationLabel(
  kind: string | undefined,
  locale: "vi" | "en" = "vi",
): string {
  const key = (kind ?? "").toUpperCase();
  const map: Record<string, [string, string]> = {
    // Backend ledger_operations.kind
    DRYING: ["Sấy lúa", "Drying"],
    MILLING: ["Xay xát", "Milling"],
    MERGE: ["Gộp lô", "Merge"],
    BLENDING: ["Phối trộn", "Blending"],
    BAGGING: ["Đóng bao", "Bagging"],
    // Backend ledger_custody_events.action & pool events
    INGRESS: ["Nhập khối lưu trữ", "Pool ingress"],
    WITHDRAW: ["Xuất khối lưu trữ", "Pool withdraw"],
    POOL_INGRESS: ["Nhập khối lưu trữ", "Pool ingress"],
    POOL_WITHDRAW: ["Xuất khối lưu trữ", "Pool withdraw"],
    CUSTODY: ["Lưu ký / Điều chuyển", "Custody"],
    CLEARANCE: ["Giải phóng vị trí", "Location clearance"],
    // Backend trace graph relationType & container loading
    PROCESSING: ["Chế biến", "Processing"],
    CONTAINER_LOAD: ["Xếp container", "Container loading"],
    CONTAINER_LOADING: ["Xếp container", "Container loading"],
    ACTUAL_LOADING: ["Xếp container thực tế", "Actual container loading"],
    // Receipt / transfer / adjustment
    RECEIPT: ["Tiếp nhận lúa", "Paddy received"],
    RECEIVING: ["Nhập kho / Thu mua", "Receiving"],
    TRANSFER: ["Điều chuyển", "Transfer"],
    HOLD: ["Tạm giữ", "Hold"],
    CORRECTION: ["Điều chỉnh", "Correction"],
    ADJUSTMENT: ["Điều chỉnh", "Adjustment"],
    RECONCILIATION: ["Đối soát", "Reconciliation"],
    PROCESSING_COMPENSATION: ["Đảo bút toán chế biến", "Processing compensation"],
    // Legacy aliases
    CLEANING: ["Làm sạch", "Cleaning"],
    PACKAGING: ["Đóng bao", "Bagging"],
    SPLIT: ["Tách lô", "Split"],
  };
  const found = map[key];
  if (found) return locale === "vi" ? found[0] : found[1];
  return kind || (locale === "vi" ? "Biến động" : "Operation");
}

export function traceStageLabel(
  stage: string | undefined,
  locale: "vi" | "en" = "vi",
): string {
  const key = (stage ?? "").toUpperCase();
  const map: Record<string, [string, string]> = {
    RAW_PADDY: ["Lúa tươi", "Raw paddy"],
    DRIED_PADDY: ["Lúa khô", "Dried paddy"],
    HEAD_RICE: ["Gạo nguyên", "Head rice"],
    BROKEN_RICE: ["Gạo tấm", "Broken rice"],
    BRAN: ["Cám", "Bran"],
    HUSK: ["Trấu", "Husk"],
    BLENDED_RICE: ["Gạo phối trộn", "Blended rice"],
    BAGGED_RICE: ["Gạo đóng bao", "Bagged rice"],
  };
  const found = map[key];
  if (found) return locale === "vi" ? found[0] : found[1];
  return stage || (locale === "vi" ? "Lô hàng" : "Lot");
}

function traceContainerStatusLabel(
  status: string | undefined,
  locale: "vi" | "en" = "vi",
): string {
  const key = (status ?? "").toUpperCase();
  const map: Record<string, [string, string]> = {
    PLANNED: ["Đã lập kế hoạch", "Planned"],
    LOADING: ["Đang xếp hàng", "Loading"],
    CLOSED: ["Đã đóng container", "Closed"],
  };
  const found = map[key];
  if (found) return locale === "vi" ? found[0] : found[1];
  return status || "Container";
}

function traceRestrictionLabel(
  restriction: string,
  locale: "vi" | "en" = "vi",
): string {
  const key = restriction.toUpperCase();
  const map: Record<string, [string, string]> = {
    HOLD: ["Tạm giữ (HOLD)", "Hold"],
    CORRECTION: ["Đang điều chỉnh", "Correction"],
    RECEIVING_DISCREPANCY: ["Chênh lệch tiếp nhận", "Receiving discrepancy"],
    SUPERSEDED: ["Đã thay thế", "Superseded"],
  };
  const found = map[key];
  if (found) return locale === "vi" ? found[0] : found[1];
  return restriction;
}

function formatKg(value: string | undefined): string {
  if (!value) return "0";
  try {
    return new Decimal(value).toDecimalPlaces(3).toFixed();
  } catch {
    return value;
  }
}

function buildContainerFlowNode({
  containerId,
  info,
  lineCount,
  proposals = [],
  focusContainerId,
  containerLabel,
  locale,
}: {
  containerId: string;
  info?: {
    containerId: string;
    code: string;
    linkedLoadedKg?: string;
    sourceLoadedKg?: string | null;
    status?: string;
    held?: boolean;
    restricted?: boolean;
  };
  lineCount?: number;
  proposals?: string[];
  focusContainerId?: string;
  containerLabel?: string;
  locale: "vi" | "en";
}): Omit<FlowNode, "rank" | "x" | "y" | "width" | "height"> {
  const meta: string[] = [];
  if (lineCount != null) {
    meta.push(`${locale === "vi" ? "Dòng loading" : "Loading lines"}: ${lineCount}`);
  }
  if (info?.linkedLoadedKg != null) {
    meta.push(`${locale === "vi" ? "Thực xếp liên kết" : "Linked loaded"}: ${formatKg(info.linkedLoadedKg)} kg`);
  }
  if (info?.sourceLoadedKg != null) {
    meta.push(`${locale === "vi" ? "Quy thuộc nguồn gốc" : "Source attributed"}: ${formatKg(info.sourceLoadedKg)} kg`);
  }
  if (info?.restricted && !info?.held) {
    meta.push(locale === "vi" ? "Lô đã nạp đang bị hạn chế" : "Loaded lot restricted");
  }
  if (proposals.length) {
    meta.push(`${locale === "vi" ? "Phương án" : "Proposal"}: ${proposals.join(", ")}`);
  }
  return {
    id: `container:${containerId}`,
    kind: "container",
    label: info?.code || (containerId === focusContainerId ? containerLabel : undefined) || containerId.slice(0, 12),
    sublabel: traceContainerStatusLabel(info?.status, locale),
    badge: info?.held ? "HOLD container" : info?.restricted ? (locale === "vi" ? "Lô hạn chế" : "Restricted lot") : undefined,
    meta,
    containerId,
    restricted: Boolean(info?.held || info?.restricted),
    isFocus: containerId === focusContainerId,
  };
}

export function traceLotOrder<T extends { id: string }>(
  lots: T[],
  edges: { inputLotId: string; outputLotId: string }[],
  rootLotId?: string,
): T[] {
  const byId = new Map(lots.map((l) => [l.id, l]));
  const inDegree = new Map<string, number>();
  const children = new Map<string, string[]>();
  for (const lot of lots) {
    inDegree.set(lot.id, 0);
    children.set(lot.id, []);
  }
  for (const edge of edges) {
    if (!byId.has(edge.inputLotId) || !byId.has(edge.outputLotId)) continue;
    children.get(edge.inputLotId)!.push(edge.outputLotId);
    inDegree.set(edge.outputLotId, (inDegree.get(edge.outputLotId) ?? 0) + 1);
  }
  const queue: string[] = [];
  for (const lot of lots) {
    if ((inDegree.get(lot.id) ?? 0) === 0) queue.push(lot.id);
  }
  const ordered: T[] = [];
  const seen = new Set<string>();
  while (queue.length > 0) {
    const id = queue.shift()!;
    if (seen.has(id)) continue;
    seen.add(id);
    const node = byId.get(id);
    if (node) ordered.push(node);
    for (const next of children.get(id) ?? []) {
      const rem = (inDegree.get(next) ?? 0) - 1;
      inDegree.set(next, rem);
      if (rem <= 0) queue.push(next);
    }
  }
  for (const lot of lots) {
    if (!seen.has(lot.id)) ordered.push(lot);
  }
  if (rootLotId && byId.has(rootLotId)) {
    const rootIndex = ordered.findIndex((l) => l.id === rootLotId);
    if (rootIndex > 0) {
      const [root] = ordered.splice(rootIndex, 1);
      ordered.unshift(root);
    }
  }
  return ordered;
}

export function buildTraceFlowGraph({
  lots,
  edges,
  operations = [],
  custodyEvents = [],
  loadingEdges = [],
  actualContainers = [],
  rootLotId,
  focusContainerId,
  containerLabel,
  facilityNames,
  locationNames,
  locale = "vi",
}: {
  lots: TraceFlowLotInput[];
  edges: TraceFlowEdgeInput[];
  operations?: TraceFlowOperationInput[];
  custodyEvents?: TraceFlowCustodyInput[];
  loadingEdges?: LoadingEdge[];
  actualContainers?: {
    containerId: string;
    code: string;
    linkedLoadedKg?: string;
    sourceLoadedKg?: string | null;
    status?: string;
    held?: boolean;
    restricted?: boolean;
  }[];
  rootLotId?: string;
  focusContainerId?: string;
  containerLabel?: string;
  facilityNames?: Map<string, string>;
  locationNames?: Map<string, string>;
  locale?: "vi" | "en";
}): FlowLayout {
  const nodesMap = new Map<string, Omit<FlowNode, "rank" | "x" | "y" | "width" | "height">>();
  const rawEdges: { id: string; from: string; to: string; label: string }[] = [];
  const opById = new Map(operations.map((o) => [o.id, o]));
  const lotNames = new Map(lots.map((l) => [l.id, l.code]));
  const containerMetaMap = new Map(
    actualContainers.map((c) => [c.containerId, c]),
  );

  for (const lot of lots) {
    const held =
      Boolean(lot.restrictions?.length) ||
      Boolean(lot.directHold) ||
      Boolean(lot.effectiveHold) ||
      Boolean(lot.directHoldIds?.length) ||
      Boolean(lot.effectiveHoldIds?.length);
    const positionQuantity = lot.positions?.length
      ? lot.positions.reduce((sum, p) => sum.plus(new Decimal(p.quantityKg || "0")), new Decimal(0)).toString()
      : undefined;
    const positionAvailable = lot.positions?.some((p) => p.availableKg != null)
      ? lot.positions.reduce((sum, p) => sum.plus(new Decimal(p.availableKg || "0")), new Decimal(0)).toString()
      : undefined;
    const physicalKg = lot.quantityKg ?? positionQuantity;
    const availKg = lot.availableKg ?? positionAvailable;
    const meta: string[] = [];
    if (lot.producedKg) meta.push(`${locale === "vi" ? "Sản lượng" : "Produced"}: ${formatKg(lot.producedKg)} kg`);
    if (physicalKg) meta.push(`${locale === "vi" ? "Tồn vật lý" : "Physical"}: ${formatKg(physicalKg)} kg`);
    if (availKg) meta.push(`${locale === "vi" ? "Khả dụng" : "Available"}: ${formatKg(availKg)} kg`);
    if (lot.restrictions?.length) {
      meta.push(
        `${locale === "vi" ? "Hạn chế" : "Restrictions"}: ${lot.restrictions
          .map((item) => traceRestrictionLabel(item, locale))
          .join(", ")}`,
      );
    }
    nodesMap.set(`lot:${lot.id}`, {
      id: `lot:${lot.id}`,
      kind: "lot",
      label: lot.code || lot.id,
      sublabel: traceStageLabel(lot.stage, locale),
      badge: held ? "HOLD" : undefined,
      meta,
      lotId: lot.id,
      restricted: held,
      isFocus: lot.id === rootLotId,
    });
  }

  for (let i = 0; i < edges.length; i++) {
    const e = edges[i];
    const fromLotKey = `lot:${e.inputLotId}`;
    const toLotKey = `lot:${e.outputLotId}`;
    if (!nodesMap.has(fromLotKey)) {
      nodesMap.set(fromLotKey, {
        id: fromLotKey,
        kind: "lot",
        label: lotNames.get(e.inputLotId) ?? e.inputLotId,
        sublabel: locale === "vi" ? "Lô" : "Lot",
        meta: [],
        lotId: e.inputLotId,
      });
    }
    if (!nodesMap.has(toLotKey)) {
      nodesMap.set(toLotKey, {
        id: toLotKey,
        kind: "lot",
        label: lotNames.get(e.outputLotId) ?? e.outputLotId,
        sublabel: locale === "vi" ? "Lô" : "Lot",
        meta: [],
        lotId: e.outputLotId,
      });
    }
    const opKeyId = e.operationId || `${e.relationType ?? e.kind ?? "OP"}:${e.outputLotId}`;
    const opNodeId = `op:${opKeyId}`;
    const opRecord = e.operationId ? opById.get(e.operationId) : undefined;
    const opKind = opRecord?.kind ?? e.relationType ?? e.kind;
    if (!nodesMap.has(opNodeId)) {
      const meta: string[] = [];
      if (opRecord?.facilityId) {
        meta.push(facilityNames?.get(opRecord.facilityId) ?? opRecord.facilityId);
      }
      if (opRecord?.occurredAt) {
        meta.push(new Date(opRecord.occurredAt).toLocaleString(locale === "vi" ? "vi-VN" : "en-GB"));
      }
      nodesMap.set(opNodeId, {
        id: opNodeId,
        kind: "operation",
        label: traceRelationLabel(opKind, locale),
        sublabel: e.operationId ? e.operationId.slice(0, 8) : (opKind ?? "OP"),
        meta,
      });
    }
    const inEdgeId = `${fromLotKey}->${opNodeId}`;
    if (!rawEdges.some((item) => item.id === inEdgeId)) {
      rawEdges.push({
        id: inEdgeId,
        from: fromLotKey,
        to: opNodeId,
        label: `${formatKg(e.inputConsumedKg)} kg`,
      });
    }
    const outEdgeId = `${opNodeId}->${toLotKey}`;
    if (!rawEdges.some((item) => item.id === outEdgeId)) {
      rawEdges.push({
        id: outEdgeId,
        from: opNodeId,
        to: toLotKey,
        label: e.outputProducedKg ? `${formatKg(e.outputProducedKg)} kg` : "",
      });
    }
  }

  for (const evt of custodyEvents) {
    const evtLotId = evt.lotId ?? evt.primaryOutputLotId;
    if (!evtLotId) continue;
    const lotKey = `lot:${evtLotId}`;
    if (!nodesMap.has(lotKey)) continue;
    const custodyKey = `custody:${evt.id}`;
    const fromLoc = evt.fromLocationId ? (locationNames?.get(evt.fromLocationId) ?? evt.fromLocationId) : null;
    const toLoc = (evt.toLocationId ?? evt.locationId)
      ? (locationNames?.get((evt.toLocationId ?? evt.locationId)!) ?? (evt.toLocationId ?? evt.locationId)!)
      : null;
    const locLine = fromLoc && toLoc ? `${fromLoc} → ${toLoc}` : (toLoc ?? fromLoc ?? "—");
    const kindLabel = evt.kind ?? evt.action ?? "CUSTODY";
    nodesMap.set(custodyKey, {
      id: custodyKey,
      kind: "custody",
      label: traceRelationLabel(kindLabel, locale),
      sublabel: evt.quantityKg ? `${formatKg(evt.quantityKg)} kg` : (evt.revision ? `rev ${evt.revision}` : kindLabel),
      meta: [
        locLine,
        ...(evt.occurredAt ? [new Date(evt.occurredAt).toLocaleString(locale === "vi" ? "vi-VN" : "en-GB")] : []),
      ],
      lotId: evtLotId,
    });
    rawEdges.push({
      id: `${lotKey}->${custodyKey}`,
      from: lotKey,
      to: custodyKey,
      label: evt.quantityKg ? `${formatKg(evt.quantityKg)} kg` : "",
    });
  }

  for (const edge of loadingEdges) {
    const fromLotKey = `lot:${edge.lotId}`;
    const containerKey = `container:${edge.containerId}`;
    if (!nodesMap.has(fromLotKey)) {
      nodesMap.set(fromLotKey, {
        id: fromLotKey,
        kind: "lot",
        label: lotNames.get(edge.lotId) ?? edge.lotId,
        sublabel: locale === "vi" ? "Lô xuất" : "Loaded lot",
        meta: [],
        lotId: edge.lotId,
      });
    }
    const info = containerMetaMap.get(edge.containerId);
    if (!nodesMap.has(containerKey)) {
      const proposals = Array.from(new Set(edge.lines.map((l) => l.proposalId).filter(Boolean)));
      nodesMap.set(
        containerKey,
        buildContainerFlowNode({
          containerId: edge.containerId,
          info,
          lineCount: edge.lines.length,
          proposals,
          focusContainerId,
          containerLabel,
          locale,
        }),
      );
    }
    rawEdges.push({
      id: `${fromLotKey}->${containerKey}`,
      from: fromLotKey,
      to: containerKey,
      label: `${formatKg(edge.quantityKg)} kg`,
    });
  }

  for (const info of actualContainers) {
    const containerKey = `container:${info.containerId}`;
    if (nodesMap.has(containerKey)) continue;
    nodesMap.set(
      containerKey,
      buildContainerFlowNode({
        containerId: info.containerId,
        info,
        focusContainerId,
        containerLabel,
        locale,
      }),
    );
  }

  if (nodesMap.size > MAX_NODES || rawEdges.length > MAX_EDGES) {
    return { status: "too_large", nodeCount: nodesMap.size, edgeCount: rawEdges.length };
  }

  if (nodesMap.size === 0) {
    return {
      status: "ready",
      nodes: [],
      edges: [],
      width: 520,
      height: 260,
      maxRank: 0,
    };
  }

  const kindOrder: Record<FlowNodeKind, number> = {
    lot: 0,
    operation: 1,
    custody: 2,
    container: 3,
  };
  const compareBaseNodes = (aId: string, bId: string) => {
    const na = nodesMap.get(aId);
    const nb = nodesMap.get(bId);
    if (!na && !nb) return aId.localeCompare(bId);
    if (!na) return 1;
    if (!nb) return -1;
    return (
      kindOrder[na.kind] - kindOrder[nb.kind] ||
      na.label.localeCompare(nb.label) ||
      na.sublabel.localeCompare(nb.sublabel) ||
      aId.localeCompare(bId)
    );
  };

  // 1. Kahn topological ranking + cycle check
  const inDeg = new Map<string, number>();
  const outAdj = new Map<string, string[]>();
  const inAdj = new Map<string, string[]>();
  const rankMap = new Map<string, number>();
  for (const id of nodesMap.keys()) {
    inDeg.set(id, 0);
    outAdj.set(id, []);
    inAdj.set(id, []);
    rankMap.set(id, 0);
  }
  for (const edge of rawEdges) {
    outAdj.get(edge.from)!.push(edge.to);
    inAdj.get(edge.to)!.push(edge.from);
    inDeg.set(edge.to, (inDeg.get(edge.to) ?? 0) + 1);
  }
  const queue: string[] = Array.from(inDeg.entries())
    .filter(([, deg]) => deg === 0)
    .map(([id]) => id)
    .sort(compareBaseNodes);
  const topoOrder: string[] = [];
  while (queue.length > 0) {
    const id = queue.shift()!;
    topoOrder.push(id);
    const currentRank = rankMap.get(id) ?? 0;
    for (const next of outAdj.get(id) ?? []) {
      rankMap.set(next, Math.max(rankMap.get(next) ?? 0, currentRank + 1));
      const nextDeg = (inDeg.get(next) ?? 0) - 1;
      inDeg.set(next, nextDeg);
      if (nextDeg === 0) queue.push(next);
    }
  }
  if (topoOrder.length < nodesMap.size) {
    return { status: "cyclic", nodeCount: nodesMap.size, edgeCount: rawEdges.length };
  }

  // Backward slack tightening: pull late-merging branches right next to their downstream consumers
  for (let i = topoOrder.length - 1; i >= 0; i--) {
    const id = topoOrder[i];
    const outs = outAdj.get(id) ?? [];
    if (outs.length > 0) {
      let minChildRank = Infinity;
      for (const next of outs) {
        minChildRank = Math.min(minChildRank, rankMap.get(next) ?? 0);
      }
      if (Number.isFinite(minChildRank) && minChildRank - 1 > (rankMap.get(id) ?? 0)) {
        rankMap.set(id, minChildRank - 1);
      }
    }
  }

  let minRank = Infinity;
  let maxRank = 0;
  for (const r of rankMap.values()) {
    minRank = Math.min(minRank, r);
  }
  if (Number.isFinite(minRank) && minRank > 0) {
    for (const [id, r] of rankMap.entries()) {
      rankMap.set(id, r - minRank);
    }
  }
  for (const r of rankMap.values()) {
    maxRank = Math.max(maxRank, r);
  }
  if (maxRank > 0) {
    for (const [id, base] of nodesMap.entries()) {
      if (
        base.kind === "container" &&
        (inAdj.get(id)?.length ?? 0) === 0 &&
        (outAdj.get(id)?.length ?? 0) === 0
      ) {
        rankMap.set(id, maxRank);
      }
    }
  }

  // 2. Connected components so independent chains never interleave
  const componentOf = new Map<string, number>();
  const components: { id: number; key: string; hasFocus: boolean }[] = [];
  for (const startId of Array.from(nodesMap.keys()).sort(compareBaseNodes)) {
    if (componentOf.has(startId)) continue;
    const compId = components.length;
    const bfs = [startId];
    const members: string[] = [];
    let hasFocus = false;
    componentOf.set(startId, compId);
    while (bfs.length > 0) {
      const cur = bfs.shift()!;
      members.push(cur);
      if (nodesMap.get(cur)?.isFocus) hasFocus = true;
      for (const nb of [...(outAdj.get(cur) ?? []), ...(inAdj.get(cur) ?? [])]) {
        if (!componentOf.has(nb)) {
          componentOf.set(nb, compId);
          bfs.push(nb);
        }
      }
    }
    members.sort(
      (a, b) => (rankMap.get(a) ?? 0) - (rankMap.get(b) ?? 0) || compareBaseNodes(a, b),
    );
    const firstNode = nodesMap.get(members[0])!;
    components.push({
      id: compId,
      key: `${String(rankMap.get(members[0]) ?? 0).padStart(4, "0")}:${firstNode.label}:${members[0]}`,
      hasFocus,
    });
  }
  components.sort((a, b) => Number(b.hasFocus) - Number(a.hasFocus) || a.key.localeCompare(b.key));
  const compOrderMap = new Map(components.map((c, idx) => [c.id, idx]));

  // 3. Insert virtual dummy waypoints for edges spanning > 1 rank
  const dummyRank = new Map<string, number>();
  const dummyComp = new Map<string, number>();
  const edgeWaypoints = new Map<string, string[]>();
  const layerPrev = new Map<string, string[]>();
  const layerNext = new Map<string, string[]>();
  const layers: string[][] = Array.from({ length: maxRank + 1 }, () => []);

  for (const [id, r] of rankMap.entries()) {
    layers[r].push(id);
    layerPrev.set(id, []);
    layerNext.set(id, []);
  }

  rawEdges.forEach((edge, edgeIdx) => {
    const r1 = rankMap.get(edge.from) ?? 0;
    const r2 = rankMap.get(edge.to) ?? 0;
    const compOrder = compOrderMap.get(componentOf.get(edge.from) ?? 0) ?? 0;
    const chain: string[] = [edge.from];
    for (let r = r1 + 1; r < r2; r++) {
      const dId = `__dummy:${edgeIdx}:${r}`;
      dummyRank.set(dId, r);
      dummyComp.set(dId, compOrder);
      layers[r].push(dId);
      layerPrev.set(dId, []);
      layerNext.set(dId, []);
      chain.push(dId);
    }
    chain.push(edge.to);
    edgeWaypoints.set(edge.id, chain.slice(1, -1));
    for (let k = 0; k < chain.length - 1; k++) {
      layerNext.get(chain[k])!.push(chain[k + 1]);
      layerPrev.get(chain[k + 1])!.push(chain[k]);
    }
  });

  const itemCompOrder = (id: string) =>
    dummyComp.has(id)
      ? dummyComp.get(id)!
      : (compOrderMap.get(componentOf.get(id) ?? 0) ?? 0);

  for (let r = 0; r <= maxRank; r++) {
    layers[r].sort((a, b) => itemCompOrder(a) - itemCompOrder(b) || compareBaseNodes(a, b));
  }

  // 4. Sugiyama crossing minimization (barycenter sweeps + adjacent transpose)
  const countBetweenLayers = (leftCol: string[], rightCol: string[]) => {
    const rightPos = new Map<string, number>();
    rightCol.forEach((id, idx) => rightPos.set(id, idx));
    const pairs: [number, number][] = [];
    leftCol.forEach((u, uIdx) => {
      for (const v of layerNext.get(u) ?? []) {
        const vIdx = rightPos.get(v);
        if (vIdx != null) pairs.push([uIdx, vIdx]);
      }
    });
    pairs.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    let crossings = 0;
    for (let i = 0; i < pairs.length; i++) {
      for (let j = i + 1; j < pairs.length; j++) {
        if (pairs[i][0] < pairs[j][0] && pairs[i][1] > pairs[j][1]) {
          crossings++;
        }
      }
    }
    return crossings;
  };

  const countTotalCrossings = (cols: string[][]) => {
    let sum = 0;
    for (let r = 0; r < maxRank; r++) {
      sum += countBetweenLayers(cols[r], cols[r + 1]);
    }
    return sum;
  };

  const pairCrossingsWithNeighbor = (
    u: string,
    v: string,
    neighborsOf: Map<string, string[]>,
    neighborPos: Map<string, number>,
  ) => {
    const uList = (neighborsOf.get(u) ?? [])
      .map((x) => neighborPos.get(x))
      .filter((x): x is number => x != null);
    const vList = (neighborsOf.get(v) ?? [])
      .map((x) => neighborPos.get(x))
      .filter((x): x is number => x != null);
    let count = 0;
    for (const pu of uList) {
      for (const pv of vList) {
        if (pu > pv) count++;
      }
    }
    return count;
  };

  const transposePass = (cols: string[][]) => {
    let improved = true;
    let guard = 0;
    while (improved && guard < 6) {
      improved = false;
      guard++;
      for (let r = 0; r <= maxRank; r++) {
        const col = cols[r];
        const prevPos =
          r > 0 ? new Map(cols[r - 1].map((id, i) => [id, i])) : null;
        const nextPos =
          r < maxRank ? new Map(cols[r + 1].map((id, i) => [id, i])) : null;
        for (let i = 0; i < col.length - 1; i++) {
          const a = col[i];
          const b = col[i + 1];
          if (itemCompOrder(a) !== itemCompOrder(b)) continue;
          let before = 0;
          let after = 0;
          if (prevPos) {
            before += pairCrossingsWithNeighbor(a, b, layerPrev, prevPos);
            after += pairCrossingsWithNeighbor(b, a, layerPrev, prevPos);
          }
          if (nextPos) {
            before += pairCrossingsWithNeighbor(a, b, layerNext, nextPos);
            after += pairCrossingsWithNeighbor(b, a, layerNext, nextPos);
          }
          if (after < before) {
            col[i] = b;
            col[i + 1] = a;
            improved = true;
          }
        }
      }
    }
  };

  let bestLayers = layers.map((c) => [...c]);
  let bestCrossings = countTotalCrossings(bestLayers);

  for (let iter = 0; iter < 12; iter++) {
    if (iter % 2 === 0) {
      for (let r = 1; r <= maxRank; r++) {
        const prevPos = new Map(layers[r - 1].map((id, idx) => [id, idx]));
        const curPos = new Map(layers[r].map((id, idx) => [id, idx]));
        const bary = new Map<string, number>();
        for (const id of layers[r]) {
          const preds = (layerPrev.get(id) ?? [])
            .map((p) => prevPos.get(p))
            .filter((p): p is number => p != null);
          bary.set(
            id,
            preds.length > 0
              ? preds.reduce((acc, v) => acc + v, 0) / preds.length
              : (curPos.get(id) ?? 0),
          );
        }
        layers[r].sort(
          (a, b) =>
            itemCompOrder(a) - itemCompOrder(b) ||
            (bary.get(a) ?? 0) - (bary.get(b) ?? 0) ||
            compareBaseNodes(a, b) ||
            (curPos.get(a) ?? 0) - (curPos.get(b) ?? 0),
        );
      }
    } else {
      for (let r = maxRank - 1; r >= 0; r--) {
        const nextPos = new Map(layers[r + 1].map((id, idx) => [id, idx]));
        const curPos = new Map(layers[r].map((id, idx) => [id, idx]));
        const bary = new Map<string, number>();
        for (const id of layers[r]) {
          const succs = (layerNext.get(id) ?? [])
            .map((s) => nextPos.get(s))
            .filter((s): s is number => s != null);
          bary.set(
            id,
            succs.length > 0
              ? succs.reduce((acc, v) => acc + v, 0) / succs.length
              : (curPos.get(id) ?? 0),
          );
        }
        layers[r].sort(
          (a, b) =>
            itemCompOrder(a) - itemCompOrder(b) ||
            (bary.get(a) ?? 0) - (bary.get(b) ?? 0) ||
            compareBaseNodes(a, b) ||
            (curPos.get(a) ?? 0) - (curPos.get(b) ?? 0),
        );
      }
    }
    transposePass(layers);
    const c = countTotalCrossings(layers);
    if (c <= bestCrossings) {
      bestCrossings = c;
      bestLayers = layers.map((col) => [...col]);
      if (c === 0 && iter >= 3) break;
    }
  }

  // 5. Coordinate Y assignment with neighbor alignment & overlap resolution
  const itemHeight = (id: string) => (dummyRank.has(id) ? DUMMY_H : NODE_H);
  const pairMinDist = (a: string, b: string) => {
    const compExtra = itemCompOrder(a) !== itemCompOrder(b) ? 20 : 0;
    const gap =
      dummyRank.has(a) || dummyRank.has(b) ? MIN_DUMMY_GAP_Y : MIN_NODE_GAP_Y;
    return (itemHeight(a) + itemHeight(b)) / 2 + gap + compExtra;
  };

  const centerY = new Map<string, number>();
  let maxInitialSpan = 0;
  const colSpans: number[] = [];
  for (let r = 0; r <= maxRank; r++) {
    const col = bestLayers[r];
    let span = 0;
    for (let i = 0; i < col.length; i++) {
      if (i > 0) span += pairMinDist(col[i - 1], col[i]);
    }
    colSpans.push(span);
    maxInitialSpan = Math.max(maxInitialSpan, span);
  }
  for (let r = 0; r <= maxRank; r++) {
    const col = bestLayers[r];
    let cursor = PAD_Y + NODE_H / 2 + (maxInitialSpan - colSpans[r]) / 2;
    for (let i = 0; i < col.length; i++) {
      if (i > 0) cursor += pairMinDist(col[i - 1], col[i]);
      centerY.set(col[i], cursor);
    }
  }

  const resolveColumnOverlaps = (col: string[]) => {
    if (col.length <= 1) return;
    const origMean =
      col.reduce((acc, id) => acc + (centerY.get(id) ?? 0), 0) / col.length;
    for (let i = 1; i < col.length; i++) {
      const prev = centerY.get(col[i - 1])!;
      const minNext = prev + pairMinDist(col[i - 1], col[i]);
      if (centerY.get(col[i])! < minNext) {
        centerY.set(col[i], minNext);
      }
    }
    for (let i = col.length - 2; i >= 0; i--) {
      const next = centerY.get(col[i + 1])!;
      const maxPrev = next - pairMinDist(col[i], col[i + 1]);
      if (centerY.get(col[i])! > maxPrev) {
        centerY.set(col[i], maxPrev);
      }
    }
    const newMean =
      col.reduce((acc, id) => acc + (centerY.get(id) ?? 0), 0) / col.length;
    const shift = origMean - newMean;
    for (const id of col) {
      centerY.set(id, centerY.get(id)! + shift);
    }
    for (let i = 1; i < col.length; i++) {
      const prev = centerY.get(col[i - 1])!;
      const minNext = prev + pairMinDist(col[i - 1], col[i]);
      if (centerY.get(col[i])! < minNext) {
        centerY.set(col[i], minNext);
      }
    }
  };

  for (let pass = 0; pass < 8; pass++) {
    if (pass % 2 === 0) {
      for (let r = 1; r <= maxRank; r++) {
        for (const id of bestLayers[r]) {
          const preds = layerPrev.get(id) ?? [];
          if (preds.length > 0) {
            const avg =
              preds.reduce((acc, p) => acc + (centerY.get(p) ?? 0), 0) /
              preds.length;
            centerY.set(id, avg);
          }
        }
        resolveColumnOverlaps(bestLayers[r]);
      }
    } else {
      for (let r = maxRank - 1; r >= 0; r--) {
        for (const id of bestLayers[r]) {
          const succs = layerNext.get(id) ?? [];
          if (succs.length > 0) {
            const avg =
              succs.reduce((acc, s) => acc + (centerY.get(s) ?? 0), 0) /
              succs.length;
            centerY.set(id, avg);
          }
        }
        resolveColumnOverlaps(bestLayers[r]);
      }
    }
  }

  for (let pass = 0; pass < 4; pass++) {
    for (let r = 0; r <= maxRank; r++) {
      for (const id of bestLayers[r]) {
        const neighbors = [
          ...(layerPrev.get(id) ?? []),
          ...(layerNext.get(id) ?? []),
        ];
        if (neighbors.length > 0) {
          const avg =
            neighbors.reduce((acc, nb) => acc + (centerY.get(nb) ?? 0), 0) /
            neighbors.length;
          centerY.set(id, avg);
        }
      }
      resolveColumnOverlaps(bestLayers[r]);
    }
  }

  let minTop = Infinity;
  for (const [id, cy] of centerY.entries()) {
    minTop = Math.min(minTop, cy - itemHeight(id) / 2);
  }
  const shiftY = Number.isFinite(minTop) ? PAD_Y - minTop : 0;
  let maxBottom = 0;
  for (const [id, cy] of centerY.entries()) {
    const shifted = Math.round(cy + shiftY);
    centerY.set(id, shifted);
    maxBottom = Math.max(maxBottom, shifted + itemHeight(id) / 2);
  }
  const totalH = Math.max(260, Math.ceil(maxBottom + PAD_Y));

  const positioned = new Map<string, FlowNode>();
  for (let r = 0; r <= maxRank; r++) {
    for (const id of bestLayers[r]) {
      if (dummyRank.has(id)) continue;
      const base = nodesMap.get(id)!;
      const cy = centerY.get(id) ?? PAD_Y + NODE_H / 2;
      positioned.set(id, {
        ...base,
        rank: r,
        x: PAD_X + r * COL_GAP,
        y: Math.round(cy - NODE_H / 2),
        width: NODE_W,
        height: NODE_H,
      });
    }
  }

  // 6. Stagger node ports + route smooth curves + collision-free pill labels
  const outEdgesByNode = new Map<string, typeof rawEdges>();
  const inEdgesByNode = new Map<string, typeof rawEdges>();
  for (const edge of rawEdges) {
    const oList = outEdgesByNode.get(edge.from) ?? [];
    oList.push(edge);
    outEdgesByNode.set(edge.from, oList);
    const iList = inEdgesByNode.get(edge.to) ?? [];
    iList.push(edge);
    inEdgesByNode.set(edge.to, iList);
  }

  const firstTargetY = (edge: (typeof rawEdges)[number]) => {
    const wps = edgeWaypoints.get(edge.id) ?? [];
    const nextId = wps.length > 0 ? wps[0] : edge.to;
    return centerY.get(nextId) ?? 0;
  };
  const lastSourceY = (edge: (typeof rawEdges)[number]) => {
    const wps = edgeWaypoints.get(edge.id) ?? [];
    const prevId = wps.length > 0 ? wps[wps.length - 1] : edge.from;
    return centerY.get(prevId) ?? 0;
  };

  const outPortOffset = new Map<string, number>();
  for (const [, list] of outEdgesByNode.entries()) {
    list.sort((a, b) => firstTargetY(a) - firstTargetY(b) || a.id.localeCompare(b.id));
    const n = list.length;
    const spread = Math.min(30, (n - 1) * 10);
    list.forEach((e, idx) => {
      outPortOffset.set(
        e.id,
        n <= 1 ? 0 : Math.round(((idx - (n - 1) / 2) / (n - 1)) * spread),
      );
    });
  }
  const inPortOffset = new Map<string, number>();
  for (const [, list] of inEdgesByNode.entries()) {
    list.sort((a, b) => lastSourceY(a) - lastSourceY(b) || a.id.localeCompare(b.id));
    const n = list.length;
    const spread = Math.min(30, (n - 1) * 10);
    list.forEach((e, idx) => {
      inPortOffset.set(
        e.id,
        n <= 1 ? 0 : Math.round(((idx - (n - 1) / 2) / (n - 1)) * spread),
      );
    });
  }

  const cubicPoint = (
    x1: number,
    y1: number,
    cx1: number,
    cy1: number,
    cx2: number,
    cy2: number,
    x2: number,
    y2: number,
    t: number,
  ) => {
    const mt = 1 - t;
    const x =
      mt * mt * mt * x1 +
      3 * mt * mt * t * cx1 +
      3 * mt * t * t * cx2 +
      t * t * t * x2;
    const y =
      mt * mt * mt * y1 +
      3 * mt * mt * t * cy1 +
      3 * mt * t * t * cy2 +
      t * t * t * y2;
    return { x, y };
  };

  type SegmentGeom = {
    x1: number;
    y1: number;
    cx1: number;
    cy1: number;
    cx2: number;
    cy2: number;
    x2: number;
    y2: number;
  };

  const edgeGeoms = rawEdges.map((edge) => {
    const fromNode = positioned.get(edge.from)!;
    const toNode = positioned.get(edge.to)!;
    const sx = fromNode.x + fromNode.width;
    const sy = fromNode.y + fromNode.height / 2 + (outPortOffset.get(edge.id) ?? 0);
    const tx = toNode.x;
    const ty = toNode.y + toNode.height / 2 + (inPortOffset.get(edge.id) ?? 0);
    const wps = edgeWaypoints.get(edge.id) ?? [];

    if (wps.length === 0) {
      const dx = Math.max(40, (tx - sx) * 0.45);
      const seg: SegmentGeom = {
        x1: sx,
        y1: sy,
        cx1: sx + dx,
        cy1: sy,
        cx2: tx - dx,
        cy2: ty,
        x2: tx,
        y2: ty,
      };
      return {
        edge,
        path: `M ${sx} ${sy} C ${seg.cx1} ${seg.cy1}, ${seg.cx2} ${seg.cy2}, ${tx} ${ty}`,
        firstSeg: seg,
        flatAnchor: null as { x: number; y: number } | null,
      };
    }

    const parts: string[] = [`M ${sx} ${sy}`];
    let curX = sx;
    let curY = sy;
    let firstSeg: SegmentGeom | null = null;
    let flatAnchor: { x: number; y: number } | null = null;

    for (const wpId of wps) {
      const wr = dummyRank.get(wpId)!;
      const wy = centerY.get(wpId)!;
      const wLeft = PAD_X + wr * COL_GAP + 14;
      const wRight = PAD_X + wr * COL_GAP + NODE_W - 14;
      const dx = Math.max(36, (wLeft - curX) * 0.45);
      const seg: SegmentGeom = {
        x1: curX,
        y1: curY,
        cx1: curX + dx,
        cy1: curY,
        cx2: wLeft - dx,
        cy2: wy,
        x2: wLeft,
        y2: wy,
      };
      if (!firstSeg) firstSeg = seg;
      if (!flatAnchor) flatAnchor = { x: (wLeft + wRight) / 2, y: wy };
      parts.push(`C ${seg.cx1} ${seg.cy1}, ${seg.cx2} ${seg.cy2}, ${wLeft} ${wy}`);
      parts.push(`L ${wRight} ${wy}`);
      curX = wRight;
      curY = wy;
    }

    const dxLast = Math.max(36, (tx - curX) * 0.45);
    parts.push(`C ${curX + dxLast} ${curY}, ${tx - dxLast} ${ty}, ${tx} ${ty}`);
    return {
      edge,
      path: parts.join(" "),
      firstSeg: firstSeg!,
      flatAnchor,
    };
  });

  const placedLabels: { x: number; y: number; w: number; h: number }[] = [];
  const nodeBoxes = Array.from(positioned.values()).map((n) => ({
    left: n.x - 4,
    right: n.x + n.width + 4,
    top: n.y - 4,
    bottom: n.y + n.height + 4,
  }));

  const rectOverlapArea = (
    ax: number,
    ay: number,
    aw: number,
    ah: number,
    bLeft: number,
    bRight: number,
    bTop: number,
    bBottom: number,
  ) => {
    const ox = Math.max(0, Math.min(ax + aw / 2, bRight) - Math.max(ax - aw / 2, bLeft));
    const oy = Math.max(0, Math.min(ay + ah / 2, bBottom) - Math.max(ay - ah / 2, bTop));
    return ox * oy;
  };

  const candidateParams = [0.5, 0.3, 0.7, 0.24, 0.76, 0.38, 0.62];
  const pillH = 18;

  const flowEdges: FlowEdge[] = edgeGeoms.map((geom, idx) => {
    const label = geom.edge.label;
    if (!label) {
      return {
        id: geom.edge.id,
        from: geom.edge.from,
        to: geom.edge.to,
        path: geom.path,
        label: "",
        labelX: (geom.firstSeg.x1 + geom.firstSeg.x2) / 2,
        labelY: (geom.firstSeg.y1 + geom.firstSeg.y2) / 2,
      };
    }

    const pillW = Math.max(44, Math.ceil(label.length * 6.2 + 14));
    const candidates: { x: number; y: number; bias: number }[] = [];
    if (geom.flatAnchor) {
      candidates.push({ x: geom.flatAnchor.x, y: geom.flatAnchor.y, bias: 0 });
    }
    for (const t of candidateParams) {
      const pt = cubicPoint(
        geom.firstSeg.x1,
        geom.firstSeg.y1,
        geom.firstSeg.cx1,
        geom.firstSeg.cy1,
        geom.firstSeg.cx2,
        geom.firstSeg.cy2,
        geom.firstSeg.x2,
        geom.firstSeg.y2,
        t,
      );
      candidates.push({ x: pt.x, y: pt.y, bias: Math.abs(t - 0.5) * 12 });
    }

    let bestPt = candidates[0];
    let bestScore = Infinity;

    for (const cand of candidates) {
      let score = cand.bias;
      for (const nb of nodeBoxes) {
        score += rectOverlapArea(cand.x, cand.y, pillW, pillH, nb.left, nb.right, nb.top, nb.bottom) * 50;
      }
      for (const pl of placedLabels) {
        score +=
          rectOverlapArea(
            cand.x,
            cand.y,
            pillW + 6,
            pillH + 4,
            pl.x - pl.w / 2,
            pl.x + pl.w / 2,
            pl.y - pl.h / 2,
            pl.y + pl.h / 2,
          ) * 40;
      }
      // Penalize sitting right on top of another crossing edge's curve
      for (let j = 0; j < edgeGeoms.length; j++) {
        if (j === idx) continue;
        const other = edgeGeoms[j].firstSeg;
        if (cand.x < other.x1 - 10 || cand.x > other.x2 + 10) continue;
        const approxT = Math.max(
          0,
          Math.min(1, (cand.x - other.x1) / Math.max(1, other.x2 - other.x1)),
        );
        const op = cubicPoint(
          other.x1,
          other.y1,
          other.cx1,
          other.cy1,
          other.cx2,
          other.cy2,
          other.x2,
          other.y2,
          approxT,
        );
        const dist = Math.hypot(cand.x - op.x, cand.y - op.y);
        if (dist < 14) {
          score += (14 - dist) * 25;
        }
      }
      if (score < bestScore) {
        bestScore = score;
        bestPt = cand;
      }
    }

    // Final vertical de-overlap pass if multiple labels still collide in a dense bundle
    let finalY = bestPt.y;
    const finalX = bestPt.x;
    for (let attempt = 0; attempt < 8; attempt++) {
      const hit = placedLabels.find(
        (pl) =>
          Math.abs(finalX - pl.x) < (pillW + pl.w) / 2 + 4 &&
          Math.abs(finalY - pl.y) < (pillH + pl.h) / 2 + 3,
      );
      if (!hit) break;
      const dir = finalY >= hit.y ? 1 : -1;
      finalY = hit.y + dir * ((pillH + hit.h) / 2 + 4);
    }

    const lx = Math.round(finalX);
    const ly = Math.round(Math.max(pillH / 2 + 4, Math.min(totalH - pillH / 2 - 4, finalY)));
    placedLabels.push({ x: lx, y: ly, w: pillW, h: pillH });

    return {
      id: geom.edge.id,
      from: geom.edge.from,
      to: geom.edge.to,
      path: geom.path,
      label,
      labelX: lx,
      labelY: ly,
      labelWidth: pillW,
    };
  });

  const width = Math.max(520, PAD_X * 2 + maxRank * COL_GAP + NODE_W);
  return {
    status: "ready",
    nodes: Array.from(positioned.values()),
    edges: flowEdges,
    width,
    height: totalH,
    maxRank,
  };
}
