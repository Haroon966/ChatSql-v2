import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { ReportListItem } from "@/lib/types";

export function useReports(accessToken: string | undefined) {
  return useQuery({
    queryKey: ["reports", accessToken],
    enabled: Boolean(accessToken),
    queryFn: async (): Promise<ReportListItem[]> => {
      if (!accessToken) throw new Error("Missing access token");
      return await api.reports.list(accessToken);
    },
  });
}
