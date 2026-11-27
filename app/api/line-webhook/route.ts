import { validateSignature, webhook } from "@line/bot-sdk";

type WebhookEvent = webhook.Event;
import { after, NextResponse } from "next/server";
import { answer } from "@/lib/brain";
import { replyText, showLoading } from "@/lib/line";

export const runtime = "nodejs";
// The reply is produced after the response has gone back to LINE (see after() below); this is the
// ceiling for that background work. LINE's replyToken stays valid well past it.
export const maxDuration = 60;

async function handleEvent(event: WebhookEvent): Promise<void> {
  if (event.type !== "message" || event.message.type !== "text") return;

  if (!event.replyToken) return;

  if (event.source?.type === "user" && event.source.userId) {
    await showLoading(event.source.userId);
  }
  const text = await answer(event.message.text, "line");
  await replyText(event.replyToken, text);
}

export async function POST(request: Request) {
  const body = await request.text();
  const signature = request.headers.get("x-line-signature");
  const channelSecret = process.env.LINE_CHANNEL_SECRET ?? "";

  if (!channelSecret) {
    console.error("[line-webhook] LINE_CHANNEL_SECRET is not set");
    return NextResponse.json({ error: "not configured" }, { status: 503 });
  }
  if (!signature || !validateSignature(body, channelSecret, signature)) {
    return NextResponse.json({ error: "invalid signature" }, { status: 401 });
  }

  let events: WebhookEvent[] = [];
  try {
    events = (JSON.parse(body) as { events?: WebhookEvent[] }).events ?? [];
  } catch (err) {
    console.error("[line-webhook] bad body", err);
  }

  // Answer LINE first, then think. The old bot waited for Gemini before responding, so LINE's
  // webhook timed out ("A timeout occurred when sending a webhook event object") and customers got
  // nothing. after() keeps the function alive to finish the reply once LINE has its 200.
  after(async () => {
    await Promise.all(
      events.map((e) =>
        handleEvent(e).catch((err) => console.error("[line-webhook] event failed", err))
      )
    );
  });

  // Always ack 200 — a non-200 makes LINE retry-deliver the same event.
  return NextResponse.json({ ok: true });
}
