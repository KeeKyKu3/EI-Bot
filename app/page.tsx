export default function Home() {
  return (
    <main style={{ fontFamily: "sans-serif", padding: "3rem", maxWidth: 640 }}>
      <h1>Energy Infinitus Chat Bot</h1>
      <p>
        One answer engine for every chat channel. Webhooks: <code>/api/line-webhook</code> (LINE)
        and <code>/api/whatsapp-webhook</code> (WhatsApp Cloud API).
      </p>
    </main>
  );
}
