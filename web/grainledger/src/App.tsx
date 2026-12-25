import { useEffect } from "react";
import { router } from "@/app/router/routes";
import { SessionQueryProvider } from "@/app/providers/SessionQueryProvider";
import { RouterProvider } from "react-router-dom";
import { FeedbackHost } from "@/app/layout/FeedbackHost";
import { useProcurementSync } from "@/features/field/offline/useProcurementSync";
import { farmerPaths } from "@/features/farmer/paths";

export function App() {
  useProcurementSync();

  useEffect(() => {
    if (typeof window !== "undefined" && window.location.hash.startsWith("#farmer-invite=")) {
      const target = `${farmerPaths.acceptInvite}${window.location.hash}`;
      if (!window.location.pathname.startsWith(farmerPaths.acceptInvite)) {
        void router.navigate(target, { replace: true });
      }
    }
  }, []);

  return (
    <SessionQueryProvider>
      <RouterProvider router={router} />
      <FeedbackHost />
    </SessionQueryProvider>
  );
}

export default App;
