import { after, NextResponse } from "next/server";
import { answer } from "@/lib/brain";
import {
  markRead,
  sendWhatsappText,
  validWhatsappSignature,
  whatsappConfigured,
} from "@/lib/whatsapp";

export const runtime = "nodejs";
export const maxDuration = 60;

type WaMessage = { id: string; from: string; type: string; text?: { body: string } };
type WaPayload = {
  entry?: { changes?: { value?: { messages?: WaMessage[] } }[] }[];
};

/** Meta calls this once when the webhook URL is saved, to prove we own it. */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  // Trimmed on both sides: a stray space pasted into Vercel or Meta shouldn't fail verification.
  const expected = process.env.WHATSAPP_VERIFY_TOKEN?.trim();
  const given = params.get("hub.verify_token")?.trim();
  const mode = params.get("hub.mode");

  if (expected && mode === "subscribe" && given === expected) {
    console.log("[whatsapp-webhook] verified by Meta");
    return new Response(params.get("hub.challenge") ?? "", { status: 200 });
  }

  // Say why without printing either token.
  console.error(
    "[whatsapp-webhook] verify failed:",
    !expected
      ? "WHATSAPP_VERIFY_TOKEN is not set in this deployment (add it, then Redeploy)"
      : mode !== "subscribe"
        ? `unexpected hub.mode ${mode}`
        : `token mismatch (Meta sent ${given?.length ?? 0} chars, Vercel has ${expected.length})`
  );
  return new Response("forbidden", { status: 403 });
}

export async function POST(request: Request) {
  if (!whatsappConfigured()) {
    console.error("[whatsapp-webhook] WhatsApp env vars are not set yet");
    return NextResponse.json({ error: "not configured" }, { status: 503 });
  }

  const body = await request.text();
  const sig = request.headers.get("x-hub-signature-256");
  console.log("[whatsapp-webhook] POST received,", body.length, "bytes, signature", sig ? "present" : "missing");
  if (!validWhatsappSignature(body, sig)) {
    console.error(
      "[whatsapp-webhook] signature mismatch — WHATSAPP_APP_SECRET doesn't match this Meta app's App secret"
    );
    return NextResponse.json({ error: "invalid signature" }, { status: 401 });
  }

  let messages: WaMessage[] = [];
  try {
    const payload = JSON.parse(body) as WaPayload;
    messages = (payload.entry ?? []).flatMap((e) =>
      (e.changes ?? []).flatMap((c) => c.value?.messages ?? [])
    );
  } catch (err) {
    console.error("[whatsapp-webhook] bad body", err);
  }

  // Same pattern as LINE: acknowledge Meta immediately, answer in the background.
  // Status updates (sent/delivered/read) arrive here too and carry no messages, so they're skipped.
  after(async () => {
    for (const m of messages) {
      try {
        await markRead(m.id);
        if (m.type !== "text" || !m.text?.body) {
          await sendWhatsappText(
            m.from,
            "ขออภัย ตอนนี้ตอบได้เฉพาะข้อความตัวอักษรนะครับ / Sorry, I can only read text messages for now."
          );
          continue;
        }
        const text = await answer(m.text.body, "whatsapp");
        await sendWhatsappText(m.from, text);
      } catch (err) {
        console.error("[whatsapp-webhook] message failed", err);
      }
    }
  });

  return NextResponse.json({ ok: true });
}
