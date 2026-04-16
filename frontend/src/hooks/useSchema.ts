import { useQuery } from "@/hooks/useQuery";
import { api } from "@/lib/api";
import type { SchemaData } from "@/lib/types";

export function useSchema(accessToken: string | undefined) {
  return useQuery({
    queryKey: ["schema", accessToken],
    enabled: Boolean(accessToken),
    queryFn: async (): Promise<SchemaData> => {
      if (!accessToken) throw new Error("Missing access token");
      return await api.schema.get(accessToken);
    },
  });
}
