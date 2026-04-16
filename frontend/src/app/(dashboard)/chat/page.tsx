import type { Metadata } from "next";

import { ChatPageClient } from "@/app/(dashboard)/chat/_components/ChatPageClient";

export const metadata: Metadata = {
  title: "Chat",
};

export default function ChatPage() {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ChatPageClient />
    </div>
  );
}
