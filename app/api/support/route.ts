export async function POST(req: Request) {
  try {
    const { message, wallet, isPremium, inquiryId } = await req.json();
    const BOT_TOKEN = "9094250150:AAGJN5pHIHUuF8uSL3SqBEN4YzRA5cW0PjI";
    const CHAT_ID = "6412339826";
    const text = `🔔 NEW MyPay Support Inquiry\n\n🆔 ID: ${inquiryId}\n💬 ${message}\n\n👛 Wallet: ${wallet || "not provided"}\n⭐ Premium: ${isPremium ? "YES" : "NO"}\n\n↩️ To reply, send: ${inquiryId}: your answer`;
    const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: CHAT_ID, text }),
    });
    const data = await res.json();
    if (!data.ok) return Response.json({ ok: false, error: data }, { status: 500 });
    return Response.json({ ok: true });
  } catch (e: any) {
    return Response.json({ ok: false, error: e.message }, { status: 500 });
  }
}
