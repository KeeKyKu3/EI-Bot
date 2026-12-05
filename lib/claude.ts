import Anthropic from "@anthropic-ai/sdk";
import { buildContents, SYSTEM_PROMPT } from "@/lib/gemini";

// Haiku answers FAQ lookups fast and cheaply; override from Vercel env without a code change.
const MODEL = process.env.CLAUDE_MODEL || "claude-haiku-5-5";
const TIMEOUT_MS = 15_000;
const MAX_TOKENS = 1024;

let client: Anthropic | null = null;

export function claudeConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY?.trim());
}

function getClient(): Anthropic {
  if (!client) {
    client = new Anthropic({
      apiKey: process.env.ANTHROPIC_API_KEY?.trim(),
      timeout: TIMEOUT_MS,
      maxRetries: 1,
    });
  }
  return client;
}

/**
 * Same prompt and FAQ as the Gemini path, so answers stay consistent whichever model replies.
 * Returns null on any failure so the caller can fall back to Gemini.
 */
export async function askClaude(userMessage: string, faqCsv: string): Promise<string | null> {
  const started = Date.now();
  try {
    const res = await getClient().messages.create({
      model: MODEL,
      max_tokens: MAX_TOKENS,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: buildContents(userMessage, faqCsv) }],
    });

    console.log(
      "[claude]",
      "model:", MODEL,
      "ms:", Date.now() - started,
      "stop_reason:", res.stop_reason,
      "in:", res.usage?.input_tokens,
      "out:", res.usage?.output_tokens
    );

    if (res.stop_reason !== "end_turn" && res.stop_reason !== "stop_sequence") {
      console.error("[claude] fallback: stop_reason", res.stop_reason);
      return null;
    }
    const text = res.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("")
      .trim();
    if (!text) {
      console.error("[claude] fallback: empty text");
      return null;
    }
    return text;
  } catch (err) {
    console.error("[claude] fallback:", MODEL, "request failed after", Date.now() - started, "ms", err);
    return null;
  }
}
