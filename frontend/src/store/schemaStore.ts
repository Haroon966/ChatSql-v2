import { create } from "zustand";

interface SchemaStoreState {
  highlightedTables: string[];
  setHighlightedTables: (tables: string[]) => void;
}

export const useSchemaStore = create<SchemaStoreState>((set) => ({
  highlightedTables: [],
  setHighlightedTables: (tables) => set({ highlightedTables: tables }),
}));
