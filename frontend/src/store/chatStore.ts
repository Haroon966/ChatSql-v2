import { create } from "zustand";

import type { AgentStep, ChatMessage, QueryResult } from "@/lib/types";

interface ChatStoreState {
  messages: ChatMessage[];
  activeSteps: AgentStep[];
  activeQuestion: string | null;
  runQueryRequest: string | null;
  setActiveQuestion: (question: string | null) => void;
  setActiveSteps: (steps: AgentStep[]) => void;
  appendMessage: (message: ChatMessage) => void;
  appendAssistantResult: (result: QueryResult, steps: AgentStep[]) => void;
  requestRunQuery: (question: string) => void;
  clearRunQueryRequest: () => void;
  resetActive: () => void;
  /** Clears the transcript for a new query session (sidebar "New Query"). */
  clearChat: () => void;
}

export const MAX_CHAT_MESSAGES = 20;

export const useChatStore = create<ChatStoreState>((set) => ({
  messages: [],
  activeSteps: [],
  activeQuestion: null,
  runQueryRequest: null,
  setActiveQuestion: (question) => set({ activeQuestion: question }),
  setActiveSteps: (steps) => set({ activeSteps: steps }),
  appendMessage: (message) =>
    set((s) => ({ messages: [...s.messages, message].slice(-MAX_CHAT_MESSAGES) })),
  appendAssistantResult: (result, steps) =>
    set((s) => {
      const assistantMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: result.answer,
        result,
        steps,
        createdAt: new Date(),
      };
      return {
        messages: [...s.messages, assistantMsg].slice(-MAX_CHAT_MESSAGES),
        activeSteps: steps,
        activeQuestion: null,
      };
    }),
  requestRunQuery: (question) => set({ runQueryRequest: question }),
  clearRunQueryRequest: () => set({ runQueryRequest: null }),
  resetActive: () => set({ activeSteps: [], activeQuestion: null }),
  clearChat: () =>
    set({
      messages: [],
      activeSteps: [],
      activeQuestion: null,
      runQueryRequest: null,
    }),
}));
