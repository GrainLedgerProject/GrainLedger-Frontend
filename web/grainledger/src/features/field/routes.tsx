import { lazyScreen, screenRoute } from "@/app/router/screenRoute";
import { fieldPaths } from "./paths";

const farmerRegistrationPage = lazyScreen(() =>
  import("./pages/FarmerRegistrationPage").then(module => ({ default: module.FarmerRegistrationPage })),
);
const plotRegistrationPage = lazyScreen(() =>
  import("./pages/PlotRegistrationPage").then(module => ({ default: module.PlotRegistrationPage })),
);
const cropSeasonsPage = lazyScreen(() =>
  import("./pages/CropSeasonsPage").then(module => ({ default: module.CropSeasonsPage })),
);
const pesticideDeclarationPage = lazyScreen(() =>
  import("./pages/PesticideDeclarationPage").then(module => ({ default: module.PesticideDeclarationPage })),
);
const procurementReceiptPage = lazyScreen(() =>
  import("./pages/ProcurementReceiptPage").then(module => ({ default: module.ProcurementReceiptPage })),
);
const fieldSampleRegistrationPage = lazyScreen(() =>
  import("./pages/FieldSampleRegistrationPage").then(module => ({ default: module.FieldSampleRegistrationPage })),
);
const offlineSyncQueuePage = lazyScreen(() =>
  import("./pages/OfflineSyncQueuePage").then(module => ({ default: module.OfflineSyncQueuePage })),
);
const farmerAccessPage = lazyScreen(() =>
  import("./pages/FarmerAccessPage").then((m) => ({ default: m.FarmerAccessPage })),
);
const farmerSprayReviewsPage = lazyScreen(() =>
  import("./pages/FarmerSprayReviewsPage").then((m) => ({ default: m.FarmerSprayReviewsPage })),
);
const pesticideProductsPage = lazyScreen(() =>
  import("./pages/PesticideProductsPage").then((m) => ({ default: m.PesticideProductsPage })),
);
const preharvestScreeningPage = lazyScreen(() =>
  import("./pages/PreharvestScreeningPage").then((m) => ({ default: m.PreharvestScreeningPage })),
);
const cropCalendarPage = lazyScreen(() =>
  import("./pages/CropCalendarPage").then((m) => ({ default: m.CropCalendarPage })),
);

export const fieldRoutes = [
  screenRoute(fieldPaths.farmers, farmerRegistrationPage, {
    roles: ["CUSTOMER_PROCUREMENT_OFFICER", "CUSTOMER_MANAGER"],
    anyPermissions: ["farms.read", "farms.write"],
  }),
  screenRoute(fieldPaths.plots, plotRegistrationPage, {
    roles: ["CUSTOMER_PROCUREMENT_OFFICER", "CUSTOMER_MANAGER"],
    anyPermissions: ["farms.read", "farms.write"],
  }),
  screenRoute(fieldPaths.seasons, cropSeasonsPage, {
    roles: ["MILL_ADMIN", "CUSTOMER_PROCUREMENT_OFFICER", "CUSTOMER_MANAGER"],
    anyPermissions: ["platform.configure", "farms.write", "farms.read"],
  }),
  screenRoute(fieldPaths.workItems, lazyScreen(()=>import("./pages/CoordinationPage").then(m=>({default:m.WorkPage}))),{roles:["CUSTOMER_PROCUREMENT_OFFICER","CUSTOMER_MANAGER"],permission:"procurement-costs.read"}),
  screenRoute(fieldPaths.costs, lazyScreen(()=>import("./pages/CoordinationPage").then(m=>({default:m.ReportPage}))),{roles:["CUSTOMER_PROCUREMENT_OFFICER","CUSTOMER_MANAGER"],permission:"procurement-costs.read"}),
  screenRoute(fieldPaths.cropCalendar, cropCalendarPage, {
    roles: ["CUSTOMER_PROCUREMENT_OFFICER", "CUSTOMER_MANAGER"],
    anyPermissions: ["farms.write", "farms.read"],
  }),
  screenRoute(fieldPaths.preharvest, preharvestScreeningPage, {
    roles: ["CUSTOMER_PROCUREMENT_OFFICER", "CUSTOMER_MANAGER"],
    anyPermissions: ["farms.write", "farms.read"],
  }),
  screenRoute(fieldPaths.pesticideProducts, pesticideProductsPage, {
    roles: ["CUSTOMER_PROCUREMENT_OFFICER", "CUSTOMER_MANAGER"],
    anyPermissions: ["farms.write", "farms.read"],
  }),
  screenRoute(fieldPaths.farmerAccess, farmerAccessPage, {
    roles: ["CUSTOMER_PROCUREMENT_OFFICER"],
    permission: "farmer-access.manage",
  }),
  screenRoute(fieldPaths.farmerReviews, farmerSprayReviewsPage, {
    roles: ["CUSTOMER_PROCUREMENT_OFFICER"],
    permission: "farmer-submissions.review",
  }),
  screenRoute(fieldPaths.declarations, pesticideDeclarationPage, {
    roles: ["CUSTOMER_PROCUREMENT_OFFICER", "CUSTOMER_MANAGER"],
    anyPermissions: ["farms.read", "farms.write"],
  }),
  screenRoute(fieldPaths.receipts, procurementReceiptPage, {
    roles: ["CUSTOMER_PROCUREMENT_OFFICER", "CUSTOMER_MANAGER", "CUSTOMER_EXPORT_OFFICER"],
    anyPermissions: ["purchases.write", "lots.read.tenant"],
  }),
  screenRoute(fieldPaths.receipt, lazyScreen(() => import("./pages/ProcurementDetailPages").then(m => ({ default: m.ProcurementDetailPage }))), {
    roles: ["CUSTOMER_PROCUREMENT_OFFICER", "CUSTOMER_MANAGER", "CUSTOMER_EXPORT_OFFICER"],
    anyPermissions: ["purchases.write", "lots.read.tenant"],
  }),
  screenRoute(fieldPaths.sourceLot, lazyScreen(() => import("./pages/ProcurementDetailPages").then(m => ({ default: m.SourceLotDetailPage }))), {
    roles: ["CUSTOMER_PROCUREMENT_OFFICER", "CUSTOMER_MANAGER", "CUSTOMER_EXPORT_OFFICER"],
    anyPermissions: ["purchases.write", "lots.read.tenant"],
  }),
  screenRoute(fieldPaths.samples, fieldSampleRegistrationPage, {
    roles: ["CUSTOMER_PROCUREMENT_OFFICER", "CUSTOMER_MANAGER", "CUSTOMER_EXPORT_OFFICER"],
    anyPermissions: ["purchases.write", "farms.read", "lab.read", "lab.write"],
  }),
  screenRoute(fieldPaths.sync, offlineSyncQueuePage, {
    roles: ["CUSTOMER_PROCUREMENT_OFFICER", "CUSTOMER_MANAGER"],
    anyPermissions: ["purchases.write", "farms.write"],
  }),
];
