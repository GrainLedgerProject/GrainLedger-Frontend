import { useQuery, useQueryClient } from "@tanstack/react-query";
import { containerExecutionEndpoints } from "@/api/containerExecution";
import { useAuthStore } from "@/app/store/authStore";

export function useContainerWorkspace(id: string) {
  const userKey = useAuthStore((s) => s.user?.id ?? "anon");
  const cache = useQueryClient();
  const execution = useQuery({ queryKey: ["container-execution", userKey, id], queryFn: () => containerExecutionEndpoints.getDetail(id), staleTime: 0, refetchOnWindowFocus: true });
  async function refresh() {
    await Promise.all([
      cache.invalidateQueries({ queryKey: ["container-execution"] }),
      cache.invalidateQueries({ queryKey: ["container-workflow"] }),
      cache.invalidateQueries({ queryKey: ["container-production"] }),
      cache.invalidateQueries({ queryKey: ["container-dossier"] }),
      cache.invalidateQueries({ queryKey: ["container-execution-history"] }),
      cache.invalidateQueries({ queryKey: ["export-container"] }),
      cache.invalidateQueries({ queryKey: ["export-container-list"] }),
      cache.invalidateQueries({ queryKey: ["export-workspace-orders"] }),
      cache.invalidateQueries({ queryKey: ["review-decision"] }),
      cache.invalidateQueries({ queryKey: ["container-notifications"] }),
    ]);
  }
  return { execution, refresh };
}
