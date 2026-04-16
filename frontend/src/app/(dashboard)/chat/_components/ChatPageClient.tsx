"use client";

import type { CSSProperties } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { toast } from "sonner";

import { ChatInput } from "@/app/(dashboard)/chat/_components/ChatInput";
import { MessageList } from "@/app/(dashboard)/chat/_components/MessageList";
import { AgentStepsPanel } from "@/app/(dashboard)/chat/_components/AgentStepsPanel";
import { mergeAgentStep, mergeAgentStepsList } from "@/app/(dashboard)/chat/_components/agentStepOrder";
import { AppLogo } from "@/components/AppLogo";
import { APP_NAME, EXAMPLE_CHAT_QUESTIONS } from "@/lib/constants";
import { buildConversationContext } from "@/lib/conversationContext";
import { streamQuery } from "@/lib/api";
import type { AgentStep } from "@/lib/types";
import { useSchemaStore } from "@/store/schemaStore";
import { useChatStore } from "@/store/chatStore";

const EXAMPLE_ICONS = ["🎓", "📋", "📅", "📈", "🏢", "◉"] as const;

export function ChatPageClient() {
  const { data: session } = useSession();
  const accessToken = session?.accessToken;
  const queryClient = useQueryClient();

  const messages = useChatStore((s) => s.messages);
  const activeSteps = useChatStore((s) => s.activeSteps);
  const runQueryRequest = useChatStore((s) => s.runQueryRequest);
  const appendMessage = useChatStore((s) => s.appendMessage);
  const appendAssistantResult = useChatStore((s) => s.appendAssistantResult);
  const setActiveSteps = useChatStore((s) => s.setActiveSteps);
  const setActiveQuestion = useChatStore((s) => s.setActiveQuestion);
  const resetActive = useChatStore((s) => s.resetActive);
  const clearRunQueryRequest = useChatStore((s) => s.clearRunQueryRequest);
  const setHighlightedTables = useSchemaStore((s) => s.setHighlightedTables);

  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const stepsRef = useRef<AgentStep[]>([]);
  const transcriptRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);

  const onEditComposer = useCallback((text: string) => {
    setDraft(text);
    requestAnimationFrame(() => {
      const el = composerRef.current;
      if (!el) return;
      el.focus();
      const len = text.length;
      el.setSelectionRange(len, len);
    });
  }, []);

  useEffect(() => {
    const el = transcriptRef.current;
    if (!el) return;
    const instant = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
    el.scrollTo({ top: el.scrollHeight, behavior: instant ? "auto" : "smooth" });
  }, [messages.length, loading, activeSteps.length]);

  const runQuery = useCallback(
    async (question: string) => {
      const q = question.trim();
      if (q.length < 3) {
        toast.error("Please enter a longer question.");
        return;
      }
      if (!accessToken) {
        toast.error("You need to be signed in.");
        return;
      }
      setLoading(true);
      setActiveQuestion(q);
      stepsRef.current = [];
      setActiveSteps([]);
      appendMessage({
        id: crypto.randomUUID(),
        role: "user",
        content: q,
        createdAt: new Date(),
      });

      const priorMessages = useChatStore.getState().messages.slice(0, -1);
      const conversationContext = buildConversationContext(priorMessages);

      try {
        const { result, steps: stepsFromDone } = await streamQuery(
          q,
          (step) => {
          stepsRef.current = mergeAgentStep(stepsRef.current, step);
          setActiveSteps(stepsRef.current);
        },
          conversationContext ? { conversationContext } : undefined,
        );
        const stepsToStore =
          stepsFromDone.length > 0 ? mergeAgentStepsList(stepsFromDone) : [...stepsRef.current];
        appendAssistantResult(result, stepsToStore);
        if (result.tablesUsed?.length) {
          setHighlightedTables(result.tablesUsed);
        }
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Something went wrong.";
        toast.error(msg);
        appendMessage({
          id: crypto.randomUUID(),
          role: "assistant",
          content:
            "We could not complete that query. Try rephrasing with clearer names or filters, and confirm the API and database are running.",
          createdAt: new Date(),
        });
        resetActive();
      } finally {
        setLoading(false);
        setActiveQuestion(null);
        stepsRef.current = [];
        await queryClient.invalidateQueries({ queryKey: ["queryHistory"] });
      }
    },
    [
      accessToken,
      appendAssistantResult,
      appendMessage,
      queryClient,
      resetActive,
      setActiveQuestion,
      setActiveSteps,
      setHighlightedTables,
    ],
  );

  useEffect(() => {
    if (!runQueryRequest) return;
    clearRunQueryRequest();
    void runQuery(runQueryRequest);
  }, [runQueryRequest, clearRunQueryRequest, runQuery]);

  const userInitials =
    session?.user?.name
      ?.split(/\s+/)
      .map((w) => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() ??
    session?.user?.email?.slice(0, 2).toUpperCase() ??
    "U";

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div
        ref={transcriptRef}
        className="relative z-[1] min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin]"
      >
        {messages.length === 0 ? (
          <div className="flex min-h-[min(70vh,40rem)] flex-col items-center justify-center px-4 py-10 motion-safe:animate-chatsql-fade-up">
            <h1 className="sr-only">
              {APP_NAME} — ask your database anything
            </h1>
            <div className="relative mb-5">
              <div
                className="pointer-events-none absolute -inset-[22px] rounded-[36px] border border-[rgba(240,78,35,0.12)] motion-safe:animate-chatsql-ring"
                style={{ animationDelay: "1s" } as CSSProperties}
              />
              <div
                className="pointer-events-none absolute -inset-3 rounded-[28px] border border-[rgba(240,78,35,0.3)] motion-safe:animate-chatsql-ring"
                style={{ animationDelay: "0.5s" } as CSSProperties}
              />
              <div className="relative z-[1] flex h-16 w-16 items-center justify-center rounded-[18px] bg-surface-1 shadow-[0_0_50px_rgba(240,78,35,0.15)] ring-1 ring-border motion-safe:animate-chatsql-hex">
                <AppLogo variant="hero" priority />
              </div>
            </div>
            <h2 className="text-center text-3xl font-extrabold tracking-tight text-text-primary md:text-4xl">
              Ask <span className="text-brand-500">ChatSQL</span> anything
            </h2>
            <p className="mt-3 max-w-md text-center text-body leading-relaxed text-text-secondary">
              Turn plain English into SQL—review the query, explore results, and iterate in one place.
            </p>
            <div className="mt-10 grid w-full max-w-[680px] grid-cols-1 gap-3 sm:grid-cols-2">
              {EXAMPLE_CHAT_QUESTIONS.map((q, i) => (
                <button
                  key={q}
                  type="button"
                  disabled={loading}
                  className="group relative overflow-hidden rounded-2xl border border-border bg-surface-1 p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-brand-500/80 hover:shadow-[0_12px_40px_rgba(0,0,0,0.18)] motion-safe:animate-chatsql-fade-up disabled:cursor-not-allowed disabled:opacity-50 motion-safe:[animation-delay:calc(80ms*var(--i))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-0"
                  style={{ "--i": i } as CSSProperties}
                  onClick={() => {
                    setDraft("");
                    void runQuery(q);
                  }}
                >
                  <span className="pointer-events-none absolute inset-0 rounded-2xl bg-gradient-to-br from-[var(--ember-dim)] to-transparent opacity-0 transition-opacity group-hover:opacity-100" />
                  <div className="relative z-[1] mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--ember-dim)] text-base">
                    {EXAMPLE_ICONS[i] ?? "✨"}
                  </div>
                  <div className="relative z-[1] text-small font-medium leading-snug text-text-secondary group-hover:text-text-primary">
                    {q}
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            <h1 className="sr-only">{APP_NAME}</h1>
            <div className="mx-auto max-w-[860px] px-2 py-5 md:px-4">
              <MessageList
                messages={messages}
                accessToken={accessToken}
                userRole={session?.user?.role}
                userInitials={userInitials}
                onRegenerate={runQuery}
                onEditComposer={onEditComposer}
                queryBusy={loading}
              />
            </div>
          </>
        )}
      </div>

      {loading && activeSteps.length > 0 ? (
        <div
          className="relative z-[1] mx-auto w-full max-w-[860px] px-2 pb-2 motion-safe:animate-chatsql-fade-up md:px-4"
          role="status"
          aria-live="polite"
          aria-busy="true"
        >
          <div className="mb-2 flex items-center gap-2 pl-1">
            <div className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full border border-border bg-[var(--obsidian)] font-mono text-[9px] font-bold text-brand-500">
              SQL
            </div>
            <div>
              <p className="text-xs font-bold text-brand-500">ChatSQL</p>
              <p className="text-micro text-text-muted">Working through pipeline steps…</p>
            </div>
          </div>
          <AgentStepsPanel steps={activeSteps} className="shadow-sm" title="Agent steps (live)" />
        </div>
      ) : null}

      {loading && activeSteps.length === 0 ? (
        <div
          className="relative z-[1] flex items-start gap-3 px-2 py-1 motion-safe:animate-chatsql-fade-up"
          role="status"
          aria-live="polite"
        >
          <div className="mt-1 flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full border border-border bg-[var(--obsidian)] font-mono text-[9px] font-bold text-brand-500">
            SQL
          </div>
          <div className="min-w-0 pt-1">
            <p className="text-xs font-bold text-brand-500">ChatSQL</p>
            <div className="mt-2 flex items-center gap-2 font-mono text-xs text-text-secondary">
              <span className="inline-flex gap-1" aria-hidden>
                <span className="inline-block h-1 w-1 animate-chatsql-dot rounded-full bg-brand-500 [animation-delay:0ms]" />
                <span className="inline-block h-1 w-1 animate-chatsql-dot rounded-full bg-brand-500 [animation-delay:170ms]" />
                <span className="inline-block h-1 w-1 animate-chatsql-dot rounded-full bg-brand-500 [animation-delay:340ms]" />
              </span>
              parsing natural language…
            </div>
          </div>
        </div>
      ) : null}

      <ChatInput
        ref={composerRef}
        value={draft}
        onChange={setDraft}
        busy={loading}
        onSubmit={() => {
          const q = draft.trim();
          setDraft("");
          void runQuery(q);
        }}
      />
    </div>
  );
}
