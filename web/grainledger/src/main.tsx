import { StrictMode } from "react";
import { configureApplicationApi } from "@/app/providers/configureApi";
import { useAuthStore } from "@/app/store/authStore";
import { verifyBrowserSession } from "@/features/auth/api/verifyBrowserSession";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import { registerServiceWorker } from "./pwa/registerServiceWorker";
import { confirmAction } from "@/app/store/feedbackStore";
import i18n from "@/app/i18n";

configureApplicationApi();
if (useAuthStore.getState().isLoading) void verifyBrowserSession();
registerServiceWorker(() => confirmAction({
      title: i18n.t("common.pwaUpdateTitle", "Có phiên bản mới"),
      description: i18n.t(
        "common.pwaUpdateDesc",
        "Ứng dụng GrainLedger đã có bản cập nhật mới. Bạn có muốn tải lại để áp dụng ngay không?",
      ),
      confirmLabel: i18n.t("common.pwaUpdateConfirm", "Cập nhật ngay"),
      cancelLabel: i18n.t("common.pwaUpdateCancel", "Để sau"),
      variant: "primary",
    }));

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
