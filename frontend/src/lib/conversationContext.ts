import type { ChatMessage } from "@/lib/types";

const MAX_LEN = 4000;

/**
 * Build a compact transcript snippet for NL→SQL follow-ups (last few user/assistant turns).
 */
export function buildConversationContext(messages: ChatMessage[]): string {
  if (messages.length === 0) return "";
  const lines: string[] = [];
  const slice = messages.slice(-6);
  for (const m of slice) {
    if (m.role === "user") {
      lines.push(`User: ${m.content.slice(0, 500)}`);
    } else if (m.role === "assistant") {
      const ans = (m.result?.answer ?? m.content).slice(0, 600);
      lines.push(`Assistant: ${ans}`);
      const sql = m.result?.sql;
      if (sql) {
        lines.push(`SQL: ${sql.slice(0, 900)}`);
      }
    }
  }
  return lines.join("\n").slice(0, MAX_LEN);
}
