import { after, NextResponse } from "next/server";
import { answer } from "@/lib/brain";
import {
  messengerConfigured,
  sendMessengerText,
  showTyping,
  validMessengerSignature,
} from "@/lib/messenger";

export const runtime = "nodejs";
export const maxDuration = 60;

type MessagingEvent = {
  sender?: { id?: string };
  message?: { text?: string; is_echo?: boolean; attachments?: unknown[] };
};
type PagePayload = { object?: string; entry?: { messaging?: MessagingEvent[] }[] };

/** Meta's one-time ownership check when the Messenger webhook URL is saved. */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const expected = process.env.WHATSAPP_VERIFY_TOKEN?.trim();
  if (
    expected &&
    params.get("hub.mode") === "subscribe" &&
    params.get("hub.verify_token")?.trim() === expected
  ) {
    console.log("[messenger-webhook] verified by Meta");
    return new Response(params.get("hub.challenge") ?? "", { status: 200 });
  }
  console.error("[messenger-webhook] verify failed:", expected ? "token mismatch" : "WHATSAPP_VERIFY_TOKEN not set");
  return new Response("forbidden", { status: 403 });
}

export async function POST(request: Request) {
  if (!messengerConfigured()) {
    console.error("[messenger-webhook] MESSENGER_PAGE_TOKEN is not set yet");
    return NextResponse.json({ error: "not configured" }, { status: 503 });
  }

  const body = await request.text();
  if (!validMessengerSignature(body, request.headers.get("x-hub-signature-256"))) {
    console.error("[messenger-webhook] signature mismatch — app secret differs from this Meta app");
    return NextResponse.json({ error: "invalid signature" }, { status: 401 });
  }

  let events: MessagingEvent[] = [];
  try {
    const payload = JSON.parse(body) as PagePayload;
    if (payload.object === "page") {
      events = (payload.entry ?? []).flatMap((e) => e.messaging ?? []);
    }
  } catch (err) {
    console.error("[messenger-webhook] bad body", err);
  }

  // Same pattern as LINE and WhatsApp: acknowledge Meta now, answer in the background.
  after(async () => {
    for (const ev of events) {
      const psid = ev.sender?.id;
      // Echoes are the Page's own outgoing messages (the bot's or an admin's); never answer them.
      if (!psid || !ev.message || ev.message.is_echo) continue;
      try {
        if (!ev.message.text) {
          await sendMessengerText(
            psid,
            "ขออภัย ตอนนี้ตอบได้เฉพาะข้อความตัวอักษรนะครับ / Sorry, I can only read text messages for now."
          );
          continue;
        }
        await showTyping(psid);
        const text = await answer(ev.message.text, "messenger");
        await sendMessengerText(psid, text);
      } catch (err) {
        console.error("[messenger-webhook] message failed", err);
      }
    }
  });

  return NextResponse.json({ ok: true });
}
