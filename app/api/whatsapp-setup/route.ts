import { NextResponse } from "next/server";

export const runtime = "nodejs";

const GRAPH_VERSION = process.env.WHATSAPP_GRAPH_VERSION || "v25.0";

/**
 * One-time setup check, opened in a browser:
 *   /api/whatsapp-setup?key=<WHATSAPP_VERIFY_TOKEN>&waba=<WhatsApp Business Account ID>
 *
 * Meta only forwards a WhatsApp account's messages to the webhook once the app is subscribed to
 * that account (POST /{waba}/subscribed_apps). The dashboard has no button for it when the account
 * already existed, so this does it with the system-user token the bot already holds. Guarded by
 * the verify token; never returns or logs the access token.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const key = params.get("key")?.trim();
  const expected = process.env.WHATSAPP_VERIFY_TOKEN?.trim();
  if (!expected || key !== expected) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const token = process.env.WHATSAPP_TOKEN?.trim();
  const waba = params.get("waba")?.trim() || process.env.WHATSAPP_BUSINESS_ACCOUNT_ID?.trim();
  if (!token) return NextResponse.json({ error: "WHATSAPP_TOKEN is not set" }, { status: 503 });
  if (!waba || !/^\d+$/.test(waba)) {
    return NextResponse.json({ error: "pass ?waba=<WhatsApp Business Account ID>" }, { status: 400 });
  }

  const url = `https://graph.facebook.com/${GRAPH_VERSION}/${waba}/subscribed_apps`;
  const headers = { Authorization: `Bearer ${token}` };

  const before = await fetch(url, { headers }).then((r) => r.json()).catch((e) => ({ error: String(e) }));
  const subscribe = await fetch(url, { method: "POST", headers })
    .then((r) => r.json())
    .catch((e) => ({ error: String(e) }));
  const after = await fetch(url, { headers }).then((r) => r.json()).catch((e) => ({ error: String(e) }));

  console.log("[whatsapp-setup]", JSON.stringify({ waba, subscribe }));
  return NextResponse.json({ waba, before, subscribe, after });
}
