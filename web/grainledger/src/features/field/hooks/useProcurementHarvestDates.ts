import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/app/store/authStore";
import { selectSessionScope } from "@/app/store/sessionOwner";
import { loadReportedHarvestDates } from "../model/procurementHarvest";

export function useProcurementHarvestDates(plotSeasonIds: string[], enabled: boolean) {
  const scope = useAuthStore(selectSessionScope);
  const ids = [...new Set(plotSeasonIds.filter(Boolean))].sort();
  return useQuery({
    queryKey: ["procurement-harvest-dates", scope, ids],
    queryFn: ({ signal }) => loadReportedHarvestDates(ids, signal),
    enabled: enabled && ids.length > 0,
    staleTime: 0,
    retry: false,
  });
}
