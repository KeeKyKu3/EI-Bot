import { askClaude, claudeConfigured } from "@/lib/claude";
import { askGemini, DEFAULT_REPLY } from "@/lib/gemini";
import { getFaqData } from "@/lib/sheet";

export type Channel = "line" | "whatsapp" | "messenger";

/**
 * The one place every chat channel asks for an answer. LINE, WhatsApp and Messenger call this
 * with the customer's text; the FAQ sheet and the prompt live behind it, so a price or policy
 * change is made once in the sheet and every channel picks it up.
 *
 * Claude answers when ANTHROPIC_API_KEY is set; Gemini is the fallback if Claude errors, times
 * out, or isn't configured, so a provider outage never leaves a customer without a reply.
 */
export async function answer(userText: string, channel: Channel): Promise<string> {
  const faqCsv = await getFaqData();

  if (claudeConfigured()) {
    const text = await askClaude(userText, faqCsv);
    if (text) {
      console.log("[brain]", channel, "answered by claude");
      return text;
    }
    console.warn("[brain]", channel, "claude failed, falling back to gemini");
  }

  const { text } = await askGemini(userText, faqCsv);
  console.log("[brain]", channel, "answered by gemini", text === DEFAULT_REPLY ? "(handoff)" : "");
  return text || DEFAULT_REPLY;
}
