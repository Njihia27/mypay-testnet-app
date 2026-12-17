export async function GET() {
  try {
    const BOT_TOKEN = "9094250150:AAGJN5pHIHUuF8uSL3SqBEN4YzRA5cW0PjI";
    const OWNER_ID = "6412339826";
    const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/getUpdates?limit=100`);
    const data = await res.json();
    if (!data.ok) return Response.json({ ok: false, replies: [] });
    const replies = (data.result || [])
      .map((u: any) => u.message)
      .filter((m: any) => m && String(m.from?.id) === OWNER_ID && m.text)
      .filter((m: any) => !m.text.startsWith("/start") && m.text.toLowerCase() !== "hi")
      .slice(-10)
      .map((m: any) => ({ id: m.message_id, text: m.text, date: m.date }));
    return Response.json({ ok: true, replies });
  } catch (e: any) {
    return Response.json({ ok: false, replies: [], error: e.message });
  }
}
