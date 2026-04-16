import fs from "node:fs";
import path from "node:path";

import { loadEnvConfig } from "@next/env";

const BOM = "\uFEFF";

/** Minimal .env parser; used so we can override empty shell vars (loadEnvConfig does not). */
function parseEnvFileContents(content: string): Record<string, string> {
  const out: Record<string, string> = {};
  const text = content.startsWith(BOM) ? content.slice(1) : content;
  for (const line of text.split("\n")) {
    const s = line.trim();
    if (!s || s.startsWith("#")) continue;
    const eq = s.indexOf("=");
    if (eq === -1) continue;
    const key = s.slice(0, eq).trim();
    let val = s.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

function tryApplyGroqFromFile(filePath: string): boolean {
  if (!fs.existsSync(filePath)) return false;
  try {
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = parseEnvFileContents(raw);
    const key = parsed.GROQ_API_KEY?.trim();
    if (key) {
      process.env.GROQ_API_KEY = key;
      const model = parsed.GROQ_COPILOT_MODEL?.trim();
      if (model) process.env.GROQ_COPILOT_MODEL = model;
      return true;
    }
  } catch {
    /* ignore */
  }
  return false;
}

/**
 * Load GROQ_* for the CopilotKit API route.
 * - Walks cwd and parents for frontend/.env.local, .env.local, backend/.env (monorepo).
 * - Parses files directly so values override empty env vars (Next/dotenv merge skips those).
 */
export function ensureCopilotEnvLoaded(): void {
  if (process.env.GROQ_API_KEY?.trim()) {
    return;
  }

  const tried = new Set<string>();

  let dir = path.resolve(process.cwd());
  for (let i = 0; i < 16; i++) {
    const candidates = [
      path.join(dir, ".env.local"),
      path.join(dir, ".env"),
      path.join(dir, "frontend", ".env.local"),
      path.join(dir, "frontend", ".env"),
      path.join(dir, "backend", ".env"),
    ];

    for (const file of candidates) {
      if (tried.has(file)) continue;
      tried.add(file);
      if (tryApplyGroqFromFile(file) && process.env.GROQ_API_KEY?.trim()) {
        return;
      }
    }

    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }

  // Last resort: Next's loader (may still skip pre-set empty keys)
  dir = path.resolve(process.cwd());
  for (let i = 0; i < 16; i++) {
    for (const sub of [".", "frontend"] as const) {
      const root = sub === "." ? dir : path.join(dir, sub);
      if (
        fs.existsSync(path.join(root, ".env.local")) ||
        fs.existsSync(path.join(root, ".env"))
      ) {
        loadEnvConfig(root, process.env.NODE_ENV !== "production");
        if (process.env.GROQ_API_KEY?.trim()) return;
      }
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
}
