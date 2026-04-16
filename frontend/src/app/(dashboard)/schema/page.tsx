import type { Metadata } from "next";

import { SchemaPageClient } from "@/app/(dashboard)/schema/_components/SchemaPageClient";

export const metadata: Metadata = {
  title: "Schema map",
};

export default function SchemaPage() {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SchemaPageClient />
    </div>
  );
}
