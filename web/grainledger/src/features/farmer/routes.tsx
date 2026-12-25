import { lazyScreen, screenRoute } from "@/app/router/screenRoute";
import { farmerPaths } from "./paths";

const farmerAcceptInvitePage = lazyScreen(() =>
  import("./pages/FarmerAcceptInvitePage").then((m) => ({
    default: m.FarmerAcceptInvitePage,
  })),
);
const farmerSpraySubmissionsPage = lazyScreen(() =>
  import("./pages/FarmerSpraySubmissionsPage").then((m) => ({
    default: m.FarmerSpraySubmissionsPage,
  })),
);
const farmerCropCalendarPage = lazyScreen(() =>
  import("./pages/FarmerCropCalendarPage").then((m) => ({
    default: m.FarmerCropCalendarPage,
  })),
);

export const farmerRoutes = [
  screenRoute(farmerPaths.acceptInvite, farmerAcceptInvitePage),
  screenRoute(farmerPaths.submissions, farmerSpraySubmissionsPage, {
    roles: ["FARMER"],
    permission: "farmer.self.read",
  }),
  screenRoute(farmerPaths.calendar, farmerCropCalendarPage, {
    roles: ["FARMER"],
    permission: "farmer.self.read",
  }),
];
