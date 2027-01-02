import { apiFetch } from "./client";
import { withApiQuery, type PageQuery } from "./query";

export interface FarmerCommand<T> {
  deviceId: string;
  clientOperationId: string;
  capturedAt: string;
  payload: T;
  expectedVersion?: number;
}

export function createFarmerCommand<T>(
  payload: T,
  expectedVersion = 0,
  clientOperationId?: string,
): FarmerCommand<T> {
  return {
    deviceId: "web-portal",
    clientOperationId: clientOperationId ?? crypto.randomUUID(),
    capturedAt: new Date().toISOString(),
    payload,
    expectedVersion,
  };
}

export interface FarmerInviteInput {
  farmerId: string;
  email?: string | null;
}

export interface FarmerAcceptInviteInput {
  token: string;
}

export interface FarmerAssignmentInput {
  plotSeasonId: string;
  startsOn: string;
  endsOn: string;
}

export interface FarmerReasonInput {
  reason: string;
}

export interface FarmerSprayIngredientInput {
  substanceId: string;
  labelConcentration?: string | null;
  labelConcentrationUnit?: string | null;
}

export interface FarmerSprayItemInput {
  productName?: string | null;
  substanceId?: string | null;
  appliedAmount?: string | null;
  appliedUnit?: string | null;
  labelConcentration?: string | null;
  labelConcentrationUnit?: string | null;
  ingredients?: FarmerSprayIngredientInput[] | null;
}

export type FarmerSprayAmountUnit = "L" | "ML" | "KG" | "G";

export interface FarmerSprayAmountCorrectionInput {
  itemIndex: number;
  appliedAmount: string;
  appliedUnit: FarmerSprayAmountUnit;
}

export interface FarmerSubmissionInput {
  assignmentId: string;
  appliedOn: string;
  evidenceRef?: string | null;
  items: FarmerSprayItemInput[];
  treatedAreaHa?: string | null;
  noSpraysConfirmed?: boolean;
}

export interface FarmerReviewInput {
  action: "ACCEPT_NEW" | "LINK_EXISTING" | "NEEDS_INFORMATION" | "REJECTED";
  reason?: string | null;
  existingDeclarationId?: string | null;
}

export interface FarmerCorrectionInput {
  submissionId: string;
  reason: string;
}

export interface FarmerAccessLinkDto {
  id: string;
  companyId: string;
  farmerId: string;
  farmerName: string;
  farmerCode: string;
  userId: string;
  email: string;
  status: string;
  version: number;
}

export interface FarmerAccessInvitationDto {
  id: string;
  companyId: string;
  farmerId: string;
  email: string;
  status: string;
  expiresAt: string;
  createdAt: string;
  acceptedBy?: string | null;
  linkId?: string | null;
}

export interface FarmerPlotSeasonAssignmentDto {
  id: string;
  companyId: string;
  accessLinkId?: string;
  companyName?: string;
  plotSeasonId: string;
  code?: string;
  name?: string;
  riceVariety?: string;
  targetMarketId?: string | null;
  targetMarketName?: string | null;
  commitmentNote?: string | null;
  startsOn: string;
  endsOn: string;
  status?: string;
  version: number;
}

export interface FarmerOverviewDto {
  plots: Array<{
    id: string;
    companyId: string;
    companyName: string;
    code: string;
    areaHa: number;
  }>;
  procurements: Array<{
    id: string;
    companyId: string;
    companyName: string;
    code: string;
    receivedAt: string;
    status: string;
    lines: Array<{
      id: string;
      lineNo: number;
      plotSeasonId: string;
      plotCode: string;
      seasonName?: string | null;
      riceVariety: string;
      netMassKg: string;
      moisturePercent: string;
      unitPricePerKg?: string | null;
      purchaseValueVnd?: string | null;
    }>;
  }>;
  page: number;
  pageSize: number;
  totalCount: number;
  hasMore: boolean;
  purchaseSummary: {
    currency: string;
    recordedValue: string;
    pricedLines: number;
    totalLines: number;
    completeness: "NOT_RECORDED" | "COMPLETE" | "PARTIAL" | string;
  };
}

export interface FarmerSpraySubmissionDto {
  id: string;
  companyId: string;
  assignmentId: string;
  farmerUserId: string;
  plotCode?: string | null;
  seasonName?: string | null;
  companyName?: string | null;
  status: string;
  payload: string;
  revisionNo: number;
  version: number;
  officialDeclarationId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FarmerSprayReviewEventDto {
  id: string;
  submissionId: string;
  revisionNo: number;
  action: string;
  reason?: string | null;
  actorId: string;
  recordedAt: string;
  declarationId?: string | null;
}

export interface FarmerSprayCorrectionRequestDto {
  id: string;
  companyId: string;
  farmerUserId: string;
  submissionId: string;
  officialDeclarationId: string;
  reason: string;
  recordedAt: string;
}

export interface FarmerSubmissionPage {
  items: FarmerSpraySubmissionDto[];
  page: number;
  pageSize: number;
  hasMore: boolean;
}

export interface FarmerSubmissionDetail {
  submission: FarmerSpraySubmissionDto;
  reviews: FarmerSprayReviewEventDto[];
  revisions: Array<{
    submissionId: string;
    revisionNo: number;
    payload: string;
    recordedBy: string;
    recordedAt: string;
  }>;
}

export interface FarmerReviewDetail {
  submission: FarmerSpraySubmissionDto;
  candidates: Array<{
    id: string;
    appliedOn: string;
    evidenceRef?: string | null;
  }>;
  reviews: FarmerSprayReviewEventDto[];
  corrections: FarmerSprayCorrectionRequestDto[];
}

export interface FarmerPlotSeasonDetailDto {
  assignmentId: string;
  companyId: string;
  id: string;
  plotId: string;
  plotCode: string;
  seasonId: string;
  seasonName: string;
  riceVariety: string;
  targetMarketId?: string | null;
  targetMarketName?: string | null;
  commitmentNote?: string | null;
  startsOn: string;
  endsOn: string;
}

export const farmerAccessEndpoints = {
  getLinks: (query?: { farmerId?: string }) =>
    apiFetch<{ items: FarmerAccessLinkDto[] }>(
      withApiQuery("/api/farmer-access/links", query),
    ),
  getInvitations: (query?: { farmerId?: string }) =>
    apiFetch<{ items: FarmerAccessInvitationDto[] }>(
      withApiQuery("/api/farmer-access/invitations", query),
    ),
  getLinkAssignments: (linkId: string) =>
    apiFetch<{ items: FarmerPlotSeasonAssignmentDto[] }>(
      `/api/farmer-access/links/${encodeURIComponent(linkId)}/assignments`,
    ),
  inviteFarmer: (body: FarmerCommand<FarmerInviteInput>) =>
    apiFetch<{
      id: string;
      companyId: string;
      farmerId: string;
      email: string;
      expiresAt: string;
      emailSent: boolean;
    }>("/api/farmer-access/invitations", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  acceptInvitation: (body: FarmerCommand<FarmerAcceptInviteInput>) =>
    apiFetch<{
      id: string;
      companyId: string;
      farmerId: string;
      status: string;
      version: number;
      role: string;
    }>("/api/farmer-access/invitations/accept", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  revokeInvitation: (id: string, body: FarmerCommand<FarmerReasonInput>) =>
    apiFetch<{ id: string; status: string }>(
      `/api/farmer-access/invitations/${encodeURIComponent(id)}/revoke`,
      {
        method: "POST",
        body: JSON.stringify(body),
      },
    ),
  assignPlotSeason: (
    linkId: string,
    body: FarmerCommand<FarmerAssignmentInput>,
  ) =>
    apiFetch<FarmerPlotSeasonAssignmentDto>(
      `/api/farmer-access/links/${encodeURIComponent(linkId)}/assignments`,
      {
        method: "POST",
        body: JSON.stringify(body),
      },
    ),
  revokeLink: (linkId: string, body: FarmerCommand<FarmerReasonInput>) =>
    apiFetch<{
      id: string;
      status: string;
      version: number;
      revokedAssignmentIds: string[];
    }>(`/api/farmer-access/links/${encodeURIComponent(linkId)}/revoke`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  revokeAssignment: (
    assignmentId: string,
    body: FarmerCommand<FarmerReasonInput>,
  ) =>
    apiFetch<{ id: string; status: string; version: number }>(
      `/api/farmer-access/assignments/${encodeURIComponent(assignmentId)}/revoke`,
      {
        method: "POST",
        body: JSON.stringify(body),
      },
    ),
};

export const farmerPortalEndpoints = {
  getAssignments: () =>
    apiFetch<{ items: FarmerPlotSeasonAssignmentDto[] }>(
      "/api/farmer/me/assignments",
    ),
  getOverview: (query?: PageQuery) =>
    apiFetch<FarmerOverviewDto>(withApiQuery("/api/farmer/me/overview", query)),
  getSubstances: () =>
    apiFetch<{ items: Array<{ id: string; code: string; name: string }> }>(
      "/api/farmer/me/substances",
    ),
  getPlotSeason: (id: string) =>
    apiFetch<FarmerPlotSeasonDetailDto>(
      `/api/farmer/me/plot-seasons/${encodeURIComponent(id)}`,
    ),
  getSubmissions: (query?: PageQuery) =>
    apiFetch<FarmerSubmissionPage>(
      withApiQuery("/api/farmer/me/spray-submissions", query),
    ),
  getSubmission: (id: string) =>
    apiFetch<FarmerSubmissionDetail>(
      `/api/farmer/me/spray-submissions/${encodeURIComponent(id)}`,
    ),
  recordSpray: (body: FarmerCommand<FarmerSubmissionInput>) =>
    apiFetch<FarmerSpraySubmissionDto>("/api/farmer/me/spray-records", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  correctRecordedSpray: (id:string, body:FarmerCommand<FarmerSubmissionInput>) =>
    apiFetch<FarmerSpraySubmissionDto>(`/api/farmer/me/spray-records/${encodeURIComponent(id)}/correction`,
      {method:"POST",body:JSON.stringify(body)}),
  correctSprayAmount: (id: string, body: FarmerCommand<FarmerSprayAmountCorrectionInput>) =>
    apiFetch<FarmerSpraySubmissionDto>(
      `/api/farmer/me/spray-records/${encodeURIComponent(id)}/amount-correction`,
      { method: "POST", body: JSON.stringify(body) },
    ),
  recordExistingSubmission: (
    id: string,
    body: FarmerCommand<Record<string, never>>,
  ) =>
    apiFetch<FarmerSpraySubmissionDto>(
      `/api/farmer/me/spray-submissions/${encodeURIComponent(id)}/record`,
      {
        method: "POST",
        body: JSON.stringify(body),
      },
    ),
  createSubmission: (body: FarmerCommand<FarmerSubmissionInput>) =>
    apiFetch<FarmerSpraySubmissionDto>("/api/farmer/me/spray-submissions", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  updateSubmission: (
    id: string,
    body: FarmerCommand<FarmerSubmissionInput>,
  ) =>
    apiFetch<FarmerSpraySubmissionDto>(
      `/api/farmer/me/spray-submissions/${encodeURIComponent(id)}`,
      {
        method: "PUT",
        body: JSON.stringify(body),
      },
    ),
  submitSubmission: (
    id: string,
    body: FarmerCommand<Record<string, never>>,
  ) =>
    apiFetch<FarmerSpraySubmissionDto>(
      `/api/farmer/me/spray-submissions/${encodeURIComponent(id)}/submit`,
      {
        method: "POST",
        body: JSON.stringify(body),
      },
    ),
  withdrawSubmission: (
    id: string,
    body: FarmerCommand<Record<string, never>>,
  ) =>
    apiFetch<FarmerSpraySubmissionDto>(
      `/api/farmer/me/spray-submissions/${encodeURIComponent(id)}/withdraw`,
      {
        method: "POST",
        body: JSON.stringify(body),
      },
    ),
  getCorrectionRequests: () =>
    apiFetch<{ items: FarmerSprayCorrectionRequestDto[] }>(
      "/api/farmer/me/spray-correction-requests",
    ),
  createCorrectionRequest: (body: FarmerCommand<FarmerCorrectionInput>) =>
    apiFetch<FarmerSprayCorrectionRequestDto>(
      "/api/farmer/me/spray-correction-requests",
      {
        method: "POST",
        body: JSON.stringify(body),
      },
    ),
};

export const farmerReviewEndpoints = {
  getReviews: (query?: PageQuery & { farmerId?: string }) =>
    apiFetch<FarmerSubmissionPage>(
      withApiQuery("/api/farmer-spray-reviews", query),
    ),
  getReviewDetail: (id: string) =>
    apiFetch<FarmerReviewDetail>(
      `/api/farmer-spray-reviews/${encodeURIComponent(id)}`,
    ),
  decideReview: (id: string, body: FarmerCommand<FarmerReviewInput>) =>
    apiFetch<FarmerSpraySubmissionDto>(
      `/api/farmer-spray-reviews/${encodeURIComponent(id)}/decisions`,
      {
        method: "POST",
        body: JSON.stringify(body),
      },
    ),
};
