/**
 * Plain-text preview for Markdown answers (matches backend `answer_preview_plain`).
 * Use for history snippets, tooltips, etc. — not for full chat rendering (see ChatMarkdown).
 */
export function answerPreviewPlain(text: string | null | undefined, maxLen = 200): string {
  if (text == null || !String(text).trim()) return "";
  let t = String(text).trim();
  t = t.replace(/```[\s\S]*?```/g, " ");
  t = t.replace(/\s+/g, " ").trim();
  if (t.length <= maxLen) return t;
  return `${t.slice(0, maxLen - 1)}…`;
}
