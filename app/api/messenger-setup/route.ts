import { NextResponse } from "next/server";

export const runtime = "nodejs";

const GRAPH_VERSION = process.env.WHATSAPP_GRAPH_VERSION || "v25.0";

/**
 * One-time setup, opened in a browser:  /api/messenger-setup?key=<WHATSAPP_VERIFY_TOKEN>
 *
 * Subscribes the Facebook Page (the one MESSENGER_PAGE_TOKEN belongs to) to this app's webhook for
 * the `messages` field, so Meta forwards Page inbox messages to the bot. Guarded by the verify
 * token; never returns the Page token.
 */
export async function GET(request: Request) {
  const key = new URL(request.url).searchParams.get("key")?.trim();
  const expected = process.env.WHATSAPP_VERIFY_TOKEN?.trim();
  if (!expected || key !== expected) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const token = process.env.MESSENGER_PAGE_TOKEN?.trim();
  if (!token) return NextResponse.json({ error: "MESSENGER_PAGE_TOKEN is not set" }, { status: 503 });

  const headers = { Authorization: `Bearer ${token}` };
  const base = `https://graph.facebook.com/${GRAPH_VERSION}`;
  const json = (r: Response) => r.json();
  const fail = (e: unknown) => ({ error: String(e) });

  const page = await fetch(`${base}/me?fields=id,name`, { headers }).then(json).catch(fail);
  const subscribe = await fetch(`${base}/me/subscribed_apps?subscribed_fields=messages`, {
    method: "POST",
    headers,
  })
    .then(json)
    .catch(fail);
  const now = await fetch(`${base}/me/subscribed_apps`, { headers }).then(json).catch(fail);

  console.log("[messenger-setup]", JSON.stringify({ page, subscribe }));
  return NextResponse.json({ page, subscribe, subscribed_apps: now });
}
