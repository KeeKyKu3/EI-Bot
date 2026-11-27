import { validWhatsappSignature } from "@/lib/whatsapp";

const GRAPH_VERSION = process.env.WHATSAPP_GRAPH_VERSION || "v25.0";

/**
 * Messenger runs on the same Meta app as WhatsApp, so it shares that app's secret (for the
 * X-Hub-Signature-256 check) and the webhook verify token. Only the Page token is its own.
 */
export function messengerConfigured(): boolean {
  return Boolean(
    process.env.MESSENGER_PAGE_TOKEN?.trim() &&
      process.env.WHATSAPP_APP_SECRET &&
      process.env.WHATSAPP_VERIFY_TOKEN
  );
}

export const validMessengerSignature = validWhatsappSignature;

async function send(payload: unknown): Promise<void> {
  const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/me/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.MESSENGER_PAGE_TOKEN?.trim()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`messenger send returned ${res.status}: ${await res.text()}`);
}

/** Seen + typing dots while the answer is prepared. Best effort only. */
export async function showTyping(psid: string): Promise<void> {
  for (const action of ["mark_seen", "typing_on"]) {
    try {
      await send({ recipient: { id: psid }, sender_action: action });
    } catch (err) {
      console.error("[messenger]", action, err);
    }
  }
}

/** Replies within Messenger's 24h standard window, which always holds for a message just received. */
export async function sendMessengerText(psid: string, text: string): Promise<void> {
  try {
    await send({ recipient: { id: psid }, messaging_type: "RESPONSE", message: { text } });
  } catch (err) {
    console.error("[messenger] send", err);
  }
}
