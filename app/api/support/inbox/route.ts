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
      .map((m: any) => {
        const match = m.text.match(/^(\d{4})\s*:\s*([\s\S]+)/);
        if (match) return { id: m.message_id, inquiryId: match[1], text: match[2].trim() };
        return { id: m.message_id, inquiryId: null, text: m.text };
      })
      .slice(-20);
    return Response.json({ ok: true, replies });
  } catch (e: any) {
    return Response.json({ ok: false, replies: [], error: e.message });
  }
}
