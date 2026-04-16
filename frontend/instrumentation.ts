/**
 * Runs once on Node server startup so CopilotKit route sees GROQ_API_KEY even when cwd/env
 * loading order would otherwise leave it unset.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { ensureCopilotEnvLoaded } = await import("@/lib/ensure-copilot-env");
  ensureCopilotEnvLoaded();
}
