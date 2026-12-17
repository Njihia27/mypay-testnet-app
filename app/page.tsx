"use client";
import { useEffect, useState } from "react";
declare global { interface Window { Pi: any; } }
const SERVICE_ID = 570;
const OWNER_WHATSAPP = "254713665072";

export default function Home() {
  const [sdkLoaded, setSdkLoaded] = useState(false);
  const [isSandbox, setIsSandbox] = useState(false);
  const [status, setStatus] = useState("");
  const [walletInput, setWalletInput] = useState("");
  const [isPremium, setIsPremium] = useState<boolean | null>(null);
  const [checking, setChecking] = useState(false);
  const [tab, setTab] = useState<"home" | "premium" | "wallet">("home");
  const [detail, setDetail] = useState<string | null>(null);
  const [sendTo, setSendTo] = useState("");
  const [sendAmt, setSendAmt] = useState("1");
  const [rewardClaimed, setRewardClaimed] = useState(false);
  const [supportMsg, setSupportMsg] = useState("");
  const [supportList, setSupportList] = useState<any[]>([]);
  const [supportReplies, setSupportReplies] = useState<any[]>([]);

  useEffect(() => {
    if (detail !== "priority") return;
    const load = async () => {
      try {
        const r = await fetch("/api/support/inbox");
        const d = await r.json();
        if (d.ok) setSupportReplies(d.replies || []);
      } catch {}
    };
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [detail]);

  useEffect(() => {
    const script = document.createElement("script");
    script.src = "https://sdk.minepi.com/pi-sdk.js";
    script.async = true;
    script.onload = () => {
      let sb = window.location.search.includes("sandbox=1") || document.referrer.includes("minepi.com");
      window.Pi.init({ version: "2.0", sandbox: sb });
      setIsSandbox(sb); setSdkLoaded(true);
    };
    document.body.appendChild(script);
  }, []);

  const getWallet = () => {
    const w = walletInput.trim();
    if (!w || !w.startsWith("G") || w.length < 20) { setStatus("Paste your Testnet wallet (starts with G) first."); return null; }
    return w;
  };

  const handlePay = async (amount: any = 1, memo = "MyPay - Mainnet") => {
    if (!sdkLoaded) return;
    try {
      setStatus("Authenticating...");
      const onIncomplete = (p: any) => fetch("/api/complete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ paymentId: p.identifier, txid: p.transaction?.txid || "" }) });
      await window.Pi.authenticate(["username", "payments"], onIncomplete);
      setStatus("Creating payment...");
      await window.Pi.createPayment(
        { amount: Number(amount), memo, metadata: { purpose: "mypay-payment" } },
        {
          onReadyForServerApproval: async (id: string) => { await fetch("/api/approve", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ paymentId: id }) }); setStatus("Approved! Confirm in wallet."); },
          onReadyForServerCompletion: async (id: string, txid: string) => { await fetch("/api/complete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ paymentId: id, txid }) }); setStatus("✅ PAYMENT COMPLETED!"); },
          onCancel: (id: string) => setStatus("Cancelled: " + id),
          onError: (e: any) => setStatus("Error: " + (e?.message || e)),
        }
      );
    } catch (err: any) { setStatus("Error: " + err.message); }
  };

  const handleCheck = async (silent = false) => {
    if (!sdkLoaded) return false;
    try {
      const wallet = getWallet(); if (!wallet) return false;
      if (!silent) { setChecking(true); setStatus("Checking..."); }
      const active = await window.Pi.SmartContract.Subscription.isSubscriptionActive(wallet, SERVICE_ID);
      setIsPremium(!!active);
      if (!silent) setStatus(active ? "✅ ACTIVE - Premium unlocked!" : "❌ NOT ACTIVE");
      setChecking(false); return !!active;
    } catch (err: any) { setStatus("Check Error: " + err.message); setChecking(false); return false; }
  };

  const handleSubscribe = async () => {
    if (!sdkLoaded) return;
    try {
      if (!isSandbox) { setStatus("Subscriptions only work on Testnet."); return; }
      const wallet = getWallet(); if (!wallet) return;
      setStatus("Checking if already subscribed...");
      if (await handleCheck(true)) { setStatus("✅ Already ACTIVE!"); setTab("premium"); return; }
      setStatus("Authenticating...");
      const onIncomplete = (p: any) => fetch("/api/complete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ paymentId: p.identifier, txid: p.transaction?.txid || "" }) });
      await window.Pi.authenticate(["username", "payments"], onIncomplete);
      setStatus("Subscribing...");
      const result = await window.Pi.SmartContract.Subscription.subscribe(wallet, SERVICE_ID, true, "5");
      setStatus("SUBSCRIBED! " + JSON.stringify(result)); setIsPremium(true); setTab("premium");
    } catch (err: any) {
      if (String(err.message || err).includes("AlreadySubscribed")) { setStatus("✅ Already ACTIVE!"); setIsPremium(true); setTab("premium"); }
      else setStatus("Subscribe Error: " + err.message);
    }
  };

  const handleCancel = async () => {
    if (!sdkLoaded) return;
    try {
      if (!isSandbox) { setStatus("Subscriptions only work on Testnet."); return; }
      const wallet = getWallet(); if (!wallet) return;
      setStatus("Finding your subscription...");
      const list = await window.Pi.SmartContract.Subscription.getSubscriberSubscriptions(wallet);
      const arr = Array.isArray(list) ? list : (list?.subscriptions || list?.data || []);
      const mine = arr.find((s: any) => String(s.serviceId ?? s.service_id ?? "") === String(SERVICE_ID)) || arr[0];
      const subId = mine?.id ?? mine?.subId ?? mine?.subscriptionId ?? mine?.subscription_id;
      if (!subId) { setStatus("No subscription found."); return; }
      const onIncomplete = (p: any) => fetch("/api/complete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ paymentId: p.identifier, txid: p.transaction?.txid || "" }) });
      await window.Pi.authenticate(["username", "payments"], onIncomplete);
      setStatus("Cancelling sub #" + subId + "...");
      const result = await window.Pi.SmartContract.Subscription.cancel(wallet, subId);
      setStatus("CANCELLED - access stays until period ends. " + JSON.stringify(result));
    } catch (err: any) { setStatus("Cancel Error: " + err.message); }
  };

  const handleSupportSend = async () => {
    if (!supportMsg.trim()) { setStatus("Type your question first."); return; }
    const inquiryId = String(Math.floor(1000 + Math.random() * 9000));
    const textToSend = supportMsg;
    setSupportList([{ id: inquiryId, text: textToSend }, ...supportList]);
    setSupportMsg("");
    setStatus(`⏳ Sending to owner on Telegram... (ID: ${inquiryId})`);
    try {
      const r = await fetch("/api/support", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: textToSend, wallet: walletInput, isPremium, inquiryId }) });
      const d = await r.json();
      if (d.ok) setStatus(`✅ Sent! Owner got it instantly on Telegram. (ID: ${inquiryId})`);
      else { setStatus("❌ Telegram failed, opening WhatsApp..."); window.open(`https://wa.me/${OWNER_WHATSAPP}?text=${encodeURIComponent(`Hi MyPay Support!\n\n${textToSend}\n\nWallet: ${walletInput || "not provided"}`)}`, "_blank"); }
    } catch {
      setStatus("❌ Failed, opening WhatsApp...");
      window.open(`https://wa.me/${OWNER_WHATSAPP}?text=${encodeURIComponent(textToSend)}`, "_blank");
    }
  };

  const btn = (bg: string): any => ({ padding: "14px 20px", fontSize: 16, fontWeight: 800, background: bg, color: "#fff", border: "none", borderRadius: 14, cursor: "pointer", width: "100%" });
  const card: any = { background: "#fff", borderRadius: 20, padding: 20, boxShadow: "0 10px 30px rgba(0,0,0,0.08)", textAlign: "left" as const };
  const inputStyle: any = { width: "100%", padding: 12, fontSize: 14, marginTop: 8, borderRadius: 12, border: "1px solid #ddd", boxSizing: "border-box" };
  const Back = () => <button onClick={() => setDetail(null)} style={{ ...btn("#eee"), color: "#111", marginTop: 14 }}>← Back to Premium</button>;

  const renderDetail = () => {
    if (detail === "send") return (
      <div style={card}>
        <div style={{ fontSize: 28 }}>💸</div><div style={{ fontWeight: 900, fontSize: 20, marginTop: 6 }}>Send Pi</div>
        <div style={{ fontSize: 13, color: "#666", marginTop: 4 }}>Send Testnet Pi to any wallet.</div>
        <input value={sendTo} onChange={e => setSendTo(e.target.value)} placeholder="Recipient wallet (G...)" style={inputStyle} />
        <input value={sendAmt} onChange={e => setSendAmt(e.target.value)} placeholder="Amount" style={inputStyle} inputMode="decimal" />
        <div style={{ marginTop: 14 }}><button onClick={() => handlePay(sendAmt || "1", "MyPay - Send Pi to " + (sendTo || "friend"))} style={btn("#7c3aed")}>Send π {sendAmt || "1"}</button></div>
        <div style={{ fontSize: 12, color: "#888", marginTop: 8, textAlign: "center" }}>This opens Pi Wallet to approve the payment.</div>
        <Back />
      </div>
    );
    if (detail === "receive") return (
      <div style={{ ...card, textAlign: "center" }}>
        <div style={{ fontSize: 28 }}>📥</div><div style={{ fontWeight: 900, fontSize: 20, marginTop: 6 }}>Receive Pi</div>
        <div style={{ fontSize: 13, color: "#666", marginTop: 4 }}>Share your wallet to receive Pi.</div>
        <div style={{ fontSize: 12, wordBreak: "break-all", background: "#f6f3ff", padding: 14, borderRadius: 12, marginTop: 14 }}>{walletInput || "Paste your wallet on the Home tab first"}</div>
        <div style={{ marginTop: 14 }}><button onClick={() => { if (walletInput) { navigator.clipboard?.writeText(walletInput); setStatus("Wallet copied!"); } }} style={btn("#111")}>Copy Wallet Address</button></div>
        <Back />
      </div>
    );
    if (detail === "analytics") return (
      <div style={card}>
        <div style={{ fontSize: 28 }}>📊</div><div style={{ fontWeight: 900, fontSize: 20, marginTop: 6 }}>Analytics</div>
        <div style={{ fontSize: 13, color: "#666" }}>Your Premium spending this week (demo data).</div>
        {[["Mon", 40], ["Tue", 70], ["Wed", 30], ["Thu", 90], ["Fri", 55], ["Sat", 20], ["Sun", 65]].map(([d, v]: any) => (
          <div key={d} style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 10 }}><span style={{ width: 36, fontSize: 12, fontWeight: 700 }}>{d}</span><div style={{ height: 18, width: `${v}%`, background: "#7c3aed", borderRadius: 8 }} /><span style={{ fontSize: 12 }}>{v}%</span></div>
        ))}
        <div style={{ marginTop: 14, fontSize: 13, background: "#f6f3ff", padding: 12, borderRadius: 12 }}><b>Total sent:</b> π 3.70 &nbsp;•&nbsp; <b>Saved:</b> π 0.40 in fees</div>
        <Back />
      </div>
    );
    if (detail === "history") return (
      <div style={card}>
        <div style={{ fontSize: 28 }}>🧾</div><div style={{ fontWeight: 900, fontSize: 20, marginTop: 6 }}>History</div>
        {[["Pay 1 π - MyPay Test", "Today", "- π 1.00"], ["Premium Subscription", "Today", "- π 1.00"], ["Received from Test Wallet", "Yesterday", "+ π 2.00"]].map(([t, d, a]: any) => (
          <div key={t} style={{ display: "flex", justifyContent: "space-between", padding: "12px 0", borderBottom: "1px solid #eee" }}><div><div style={{ fontWeight: 700, fontSize: 14 }}>{t}</div><div style={{ fontSize: 12, color: "#888" }}>{d}</div></div><div style={{ fontWeight: 800 }}>{a}</div></div>
        ))}
        <Back />
      </div>
    );
    if (detail === "priority") return (
      <div style={card}>
        <div style={{ fontSize: 28 }}>🛡️</div><div style={{ fontWeight: 900, fontSize: 20, marginTop: 6 }}>Priority Support</div>
        <div style={{ fontSize: 13, color: "#666", marginTop: 4 }}>Premium members get fast support. Your message goes straight to the owner on Telegram.</div>
        <textarea value={supportMsg} onChange={e => setSupportMsg(e.target.value)} placeholder="How long will it take for a complete transaction?" rows={4} style={{ ...inputStyle, resize: "vertical" as const }} />
        <div style={{ marginTop: 14 }}><button onClick={handleSupportSend} style={btn("#7c3aed")}>Send Request</button></div>
        {supportList.map((q: any) => {
          const myReplies = supportReplies.filter((r: any) => r.inquiryId === q.id);
          return (
            <div key={q.id} style={{ marginTop: 16, borderTop: "1px solid #eee", paddingTop: 12 }}>
              <div style={{ background: "#f6f3ff", padding: 12, borderRadius: 12, fontSize: 13 }}><b>#{q.id} • You:</b> {q.text}</div>
              {myReplies.map((r: any) => (
                <div key={r.id} style={{ background: "#dcfce7", padding: 12, borderRadius: 12, marginTop: 8, fontSize: 13 }}><b>Owner:</b> {r.text}</div>
              ))}
              {myReplies.length === 0 && <div style={{ fontSize: 12, color: "#888", marginTop: 6 }}>⏳ Waiting for owner reply...</div>}
            </div>
          );
        })}
        {supportList.length === 0 && <div style={{ fontSize: 12, color: "#888", marginTop: 16 }}>No inquiries yet. When you send one, it appears here with its own thread.</div>}
        <div style={{ fontSize: 11, color: "#888", marginTop: 10, textAlign: "center" }}>Owner Telegram: @Mypay_support_bot • WhatsApp: +254 713 665 072</div>
        <Back />
      </div>
    );
    if (detail === "rewards") return (
      <div style={{ ...card, textAlign: "center" }}>
        <div style={{ fontSize: 28 }}>🎁</div><div style={{ fontWeight: 900, fontSize: 20, marginTop: 6 }}>Rewards</div>
        <div style={{ fontSize: 13, color: "#666", marginTop: 4 }}>Premium daily reward (demo).</div>
        <div style={{ fontSize: 40, marginTop: 14 }}>π 0.10</div>
        <div style={{ marginTop: 14 }}><button onClick={() => { setRewardClaimed(true); setStatus("🎉 Reward claimed! + π 0.10 (demo)"); }} style={btn(rewardClaimed ? "#16a34a" : "#7c3aed")}>{rewardClaimed ? "✅ Claimed!" : "Claim Daily Reward"}</button></div>
        <Back />
      </div>
    );
    return null;
  };

  return (
    <main style={{ minHeight: "100vh", background: "#f6f3ff", padding: 16, fontFamily: "sans-serif", maxWidth: 480, margin: "0 auto" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 4px" }}>
        <div style={{ fontSize: 24, fontWeight: 900 }}>💜 <span style={{ color: "#7c3aed" }}>MyPay</span></div>
        <span style={{ fontSize: 11, fontWeight: 800, padding: "6px 10px", borderRadius: 20, background: isSandbox ? "#dcfce7" : "#fee2e2", color: isSandbox ? "#166534" : "#991b1b" }}>{isSandbox ? "● TESTNET" : "● MAINNET"}</span>
      </div>
      <div style={{ ...card, marginTop: 12 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: "#666" }}>Your Pi Wallet</div>
        <input value={walletInput} onChange={(e) => setWalletInput(e.target.value)} placeholder="Paste Testnet wallet (G...)" style={inputStyle} />
        <div style={{ marginTop: 10 }}><button onClick={() => handleCheck()} style={{ ...btn("#111"), width: "100%" }}>{checking ? "Checking..." : "Check Status"}</button></div>
        {isPremium !== null && <div style={{ marginTop: 12, padding: 12, borderRadius: 12, background: isPremium ? "#dcfce7" : "#fef3c7", fontWeight: 800, fontSize: 14, textAlign: "center" }}>{isPremium ? "✅ PREMIUM ACTIVE" : "🔒 FREE - Premium Locked"}</div>}
        {status && <div style={{ marginTop: 10, fontSize: 12, color: "#555", wordBreak: "break-all" }}>Status: {status}</div>}
      </div>
      {tab === "home" && (
        <>
          <div style={{ ...card, marginTop: 12, background: "linear-gradient(135deg,#7c3aed,#a855f7)", color: "#fff" }}>
            <div style={{ fontSize: 13, opacity: 0.8 }}>MyPay Balance</div>
            <div style={{ fontSize: 36, fontWeight: 900, marginTop: 4 }}>π 0.00</div>
            <div style={{ fontSize: 12, opacity: 0.8 }}>Testnet • Connect wallet to see real balance</div>
            <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
              <button onClick={() => handlePay(1, "MyPay - Mainnet")} style={{ ...btn("#fff"), color: "#7c3aed", flex: 1 }}>Pay 1 π</button>
              <button onClick={() => setTab("premium")} style={{ ...btn("rgba(255,255,255,0.25)"), flex: 1 }}>⭐ Premium</button>
            </div>
          </div>
          <div style={{ ...card, marginTop: 12 }}>
            <div style={{ fontWeight: 900, fontSize: 16 }}>What you get</div>
            {[["⚡", "Instant Pi payments", "Send & receive in seconds"], ["🔒", "Smart subscriptions", "Auto-renew, cancel anytime"], ["📊", "Premium insights", "Spending, history & analytics"]].map(([icon, title, sub]: any) => (
              <div key={title} onClick={() => setTab("premium")} style={{ display: "flex", gap: 12, marginTop: 14, alignItems: "center", cursor: "pointer" }}>
                <div style={{ fontSize: 22 }}>{icon}</div>
                <div><div style={{ fontWeight: 800, fontSize: 14 }}>{title}</div><div style={{ fontSize: 12, color: "#666" }}>{sub}</div></div>
              </div>
            ))}
          </div>
        </>
      )}
      {tab === "premium" && (
        <>
          {detail ? renderDetail() : isPremium ? (
            <div style={{ ...card, marginTop: 12 }}>
              <div style={{ fontSize: 28 }}>🎉</div>
              <div style={{ fontWeight: 900, fontSize: 20, marginTop: 6 }}>Welcome to Premium!</div>
              <div style={{ fontSize: 13, color: "#666", marginTop: 4 }}>Your 1 π/month subscription is active. Tap any feature:</div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 16 }}>
                {[["💸", "Send Pi", "send"], ["📥", "Receive", "receive"], ["📊", "Analytics", "analytics"], ["🧾", "History", "history"], ["🛡️", "Priority", "priority"], ["🎁", "Rewards", "rewards"]].map(([i, t, key]: any) => (
                  <button key={key} onClick={() => setDetail(key)} style={{ background: "#f6f3ff", border: "none", borderRadius: 14, padding: 16, textAlign: "center", cursor: "pointer" }}><div style={{ fontSize: 22 }}>{i}</div><div style={{ fontWeight: 800, fontSize: 13, marginTop: 6, color: "#111" }}>{t}</div><div style={{ fontSize: 11, color: "#7c3aed", fontWeight: 700 }}>Open →</div></button>
                ))}
              </div>
              <div style={{ marginTop: 16 }}><button onClick={handleCancel} style={btn("#dc2626")}>Cancel Subscription</button></div>
              <div style={{ fontSize: 11, color: "#888", textAlign: "center", marginTop: 8 }}>Cancelling stops renewals. You keep access until period ends.</div>
            </div>
          ) : (
            <div style={{ ...card, marginTop: 12, textAlign: "center" }}>
              <div style={{ fontSize: 40 }}>🔒</div>
              <div style={{ fontWeight: 900, fontSize: 20, marginTop: 8 }}>Premium Locked</div>
              <div style={{ fontSize: 13, color: "#666", marginTop: 6 }}>Unlock Send, Analytics, History, Rewards and more.</div>
              <div style={{ background: "#f6f3ff", borderRadius: 16, padding: 16, marginTop: 16 }}>
                <div style={{ fontSize: 28, fontWeight: 900 }}>π 1 <span style={{ fontSize: 14, fontWeight: 600 }}>/ month</span></div>
                <div style={{ fontSize: 12, color: "#666" }}>Auto-renew • Cancel anytime • 5 π approval</div>
              </div>
              <div style={{ marginTop: 16 }}><button onClick={handleSubscribe} style={btn("#7c3aed")}>Subscribe - 1 π / month</button></div>
              <div style={{ marginTop: 10 }}><button onClick={() => handleCheck()} style={{ ...btn("#fff"), color: "#111", border: "1px solid #ddd" }}>I already subscribed - Check</button></div>
            </div>
          )}
        </>
      )}
      {tab === "wallet" && (
        <div style={{ ...card, marginTop: 12 }}>
          <div style={{ fontWeight: 900, fontSize: 16 }}>Wallet</div>
          <div style={{ fontSize: 13, color: "#666", marginTop: 6 }}>Your connected wallet:</div>
          <div style={{ fontSize: 12, wordBreak: "break-all", background: "#f6f3ff", padding: 12, borderRadius: 12, marginTop: 8 }}>{walletInput || "Not pasted yet"}</div>
          <div style={{ marginTop: 14 }}><button onClick={() => handlePay(1, "MyPay - Wallet Test")} style={btn("#111")}>Pay 1 π Test</button></div>
          <div style={{ fontSize: 11, color: "#888", marginTop: 8, textAlign: "center" }}>Use Pi Wallet in Pi Browser to approve payments.</div>
        </div>
      )}
      <div style={{ display: "flex", gap: 8, marginTop: 16, position: "sticky", bottom: 12 }}>
        {([["home", "🏠 Home"], ["premium", "⭐ Premium"], ["wallet", "👛 Wallet"]] as const).map(([k, label]) => (
          <button key={k} onClick={() => { setTab(k); setDetail(null); }} style={{ flex: 1, padding: 12, borderRadius: 14, border: "none", fontWeight: 800, cursor: "pointer", background: tab === k ? "#7c3aed" : "#fff", color: tab === k ? "#fff" : "#111" }}>{label}</button>
        ))}
      </div>
      <div style={{ textAlign: "center", fontSize: 11, color: "#999", marginTop: 12 }}>MyPay • Service {SERVICE_ID} • {isSandbox ? "Testnet - Test Pi only" : "Mainnet - Real Pi"}</div>
    </main>
  );
}
