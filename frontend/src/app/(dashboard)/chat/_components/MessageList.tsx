"use client";

import type { ChatMessage } from "@/lib/types";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

import { ChatMarkdown } from "@/components/ChatMarkdown";

import { MessageQuickActions } from "./MessageQuickActions";
import { QueryAnswerCard } from "./QueryAnswerCard";

interface Props {
  messages: ChatMessage[];
  accessToken: string | undefined;
  userRole?: "admin" | "viewer";
  /** Two-letter avatar for user bubbles */
  userInitials?: string;
  /** Re-run a natural-language question (user bubble or assistant `result.question`). */
  onRegenerate?: (question: string) => void;
  /** Load text into the composer and focus it. */
  onEditComposer?: (text: string) => void;
  /** While a query is in flight, disables regenerate/edit on prior messages. */
  queryBusy?: boolean;
  className?: string;
}

function formatTime(d: Date) {
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
}

async function copyPlain(text: string, successMessage: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(successMessage);
  } catch {
    toast.error("Could not copy to clipboard");
  }
}

async function copyAssistantResult(result: NonNullable<ChatMessage["result"]>) {
  const body = `${result.answer}\n\nSQL:\n${result.sql}`;
  await copyPlain(body, "Copied answer and SQL");
}

export function MessageList({
  messages,
  accessToken,
  userRole,
  userInitials = "U",
  onRegenerate,
  onEditComposer,
  queryBusy,
  className,
}: Props) {
  const busy = Boolean(queryBusy);
  const canRegenerate = Boolean(onRegenerate) && !busy;
  const canEdit = Boolean(onEditComposer) && !busy;

  return (
    <div className={cn("flex flex-col gap-6 pb-2", className)}>
      {messages.map((m) => (
        <div key={m.id} className="motion-safe:animate-chatsql-fade-up">
          {m.role === "user" ? (
            <div className="group/message flex gap-3">
              <div
                className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-[var(--golden)] text-[11px] font-bold text-white shadow-[0_2px_12px_rgba(240,78,35,0.2)]"
                aria-hidden
              >
                {userInitials.slice(0, 2)}
              </div>
              <div className="relative min-w-0 flex-1" role="article" aria-label="Your message">
                <MessageQuickActions
                  className="absolute right-0 top-0"
                  disabled={busy}
                  onCopy={() => void copyPlain(m.content, "Copied message")}
                  onRegenerate={
                    canRegenerate && m.content.trim().length >= 3
                      ? () => onRegenerate!(m.content.trim())
                      : undefined
                  }
                  onEdit={canEdit ? () => onEditComposer!(m.content) : undefined}
                />
                <div className="mb-2 flex min-h-[32px] items-center gap-2 pr-28">
                  <span className="text-xs font-bold tracking-wide text-[var(--golden)]">You</span>
                  <span className="font-mono text-[10px] text-text-muted">{formatTime(m.createdAt)}</span>
                </div>
                <div className="rounded-2xl rounded-tl-md border border-border bg-surface-1 px-4 py-3 text-[15px] font-normal leading-relaxed text-text-primary shadow-sm">
                  {m.content}
                </div>
              </div>
            </div>
          ) : (
            <div className="group/message flex gap-3">
              <div
                className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-[var(--obsidian)] font-mono text-[9px] font-bold text-brand-500 shadow-sm"
                aria-hidden
              >
                SQL
              </div>
              <div className="relative min-w-0 flex-1 space-y-3" role="article" aria-label="Assistant reply">
                <MessageQuickActions
                  className="absolute right-0 top-0"
                  disabled={busy}
                  onCopy={() => {
                    if (m.result) void copyAssistantResult(m.result);
                    else void copyPlain(m.content, "Copied message");
                  }}
                  onRegenerate={
                    m.result?.question && canRegenerate ? () => onRegenerate!(m.result!.question) : undefined
                  }
                  onEdit={
                    m.result?.question && canEdit ? () => onEditComposer!(m.result!.question) : undefined
                  }
                />
                <div className="mb-0 flex min-h-[32px] items-center gap-2 pr-28">
                  <span className="text-xs font-bold tracking-wide text-brand-500">ChatSQL</span>
                  <span className="font-mono text-[10px] text-text-muted">{formatTime(m.createdAt)}</span>
                </div>
                {m.result ? (
                  <QueryAnswerCard
                    result={m.result}
                    steps={m.steps}
                    accessToken={accessToken}
                    userRole={userRole}
                    hideCopyInFooter
                  />
                ) : (
                  <div className="rounded-2xl rounded-tl-md border border-border bg-surface-1 px-4 py-3.5 text-body leading-relaxed text-text-primary shadow-sm">
                    <ChatMarkdown content={m.content} />
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
