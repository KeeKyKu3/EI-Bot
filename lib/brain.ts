import { askGemini, DEFAULT_REPLY } from "@/lib/gemini";
import { getFaqData } from "@/lib/sheet";

export type Channel = "line" | "whatsapp" | "messenger";

/**
 * The one place every chat channel asks for an answer. LINE and WhatsApp (and any channel added
 * later) call this with the customer's text; the FAQ sheet and the prompt live behind it, so a
 * price or policy change is made once in the sheet and every channel picks it up.
 */
export async function answer(userText: string, channel: Channel): Promise<string> {
  const faqCsv = await getFaqData();
  const { text } = await askGemini(userText, faqCsv);
  console.log("[brain]", channel, "answered", text === DEFAULT_REPLY ? "(handoff)" : "");
  return text || DEFAULT_REPLY;
}
