"use client";
import { useEffect, useState } from "react";
declare global { interface Window { Pi: any; } }
const SERVICE_ID = 570;

export default function Home() {
  const [sdkLoaded, setSdkLoaded] = useState(false);
  const [isSandbox, setIsSandbox] = useState(false);
  const [status, setStatus] = useState("");
  const [walletInput, setWalletInput] = useState("");
  const [isPremium, setIsPremium] = useState<boolean | null>(null);
  const [checking, setChecking] = useState(false);
  const [tab, setTab] = useState<"home" | "premium" | "wallet">("home");

  useEffect(() => {
    const script = document.createElement("script");
    script.src = "https://sdk.minepi.com/pi-sdk.js";
    script.async = true;
    script.onload = () => {
      let isSandbox = false;
      try {
        const href = window.location.href;
        const ref = document.referrer || "";
        const topHref = window.top ? window.top.location.href : "";
        isSandbox = href.includes("sandbox=1") || ref.includes("sandbox.minepi.com") || ref.includes("minepi.com") || topHref.includes("sandbox.minepi.com");
      } catch (e) {
        const ref = document.referrer || "";
        isSandbox = ref.includes("sandbox.minepi.com") || ref.includes("minepi.com");
      }
      if (window.location.search.includes("sandbox=1")) isSandbox = true;
      if (document.referrer.includes("minepi.com")) isSandbox = true;
      window.Pi.init({ version: "2.0", sandbox: isSandbox });
      setIsSandbox(isSandbox);
      setSdkLoaded(true);
    };
    document.body.appendChild(script);
  }, []);

  const getWallet = () => {
    const w = walletInput.trim();
    if (!w || !w.startsWith("G") || w.length < 20) {
      setStatus("Paste your Testnet wallet address (starts with G) first.");
      return null;
    }
    return w;
  };

  const handlePay = async () => {
    if (!sdkLoaded) return;
    try {
      setStatus("Authenticating...");
      const onIncomplete = (p: any) => fetch("/api/complete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ paymentId: p.identifier, txid: p.transaction?.txid || "" }) });
      await window.Pi.authenticate(["username", "payments"], onIncomplete);
      setStatus("Creating payment...");
      const onApprove = async (id: string) => { await fetch("/api/approve", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ paymentId: id }) }); setStatus("Approved! Confirm in wallet."); };
      const onComplete = async (id: string, txid: string) => { await fetch("/api/complete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ paymentId: id, txid }) }); setStatus("PAYMENT COMPLETED!"); };
      await window.Pi.createPayment({ amount: 1, memo: "MyPay - Mainnet", metadata: { purpose: "mainnet-checkout" } }, onApprove, onComplete, (id: string) => setStatus("Cancelled: " + id), (e: any) => setStatus("Error: " + e.message));
    } catch (err: any) { setStatus("Error: " + err.message); }
  };

  const handleCheck = async (silent = false) => {
    if (!sdkLoaded) return false;
    try {
      const wallet = getWallet();
      if (!wallet) return false;
      if (!silent) { setChecking(true); setStatus("Checking..."); }
      const active = await window.Pi.SmartContract.Subscription.isSubscriptionActive(wallet, SERVICE_ID);
      setIsPremium(!!active);
      if (!silent) setStatus(active ? "✅ ACTIVE - Premium unlocked!" : "❌ NOT ACTIVE");
      setChecking(false);
      return !!active;
    } catch (err: any) { setStatus("Check Error: " + err.message); setChecking(false); return false; }
  };

  const handleSubscribe = async () => {
    if (!sdkLoaded) return;
    try {
      if (!isSandbox) { setStatus("Subscriptions only work on Testnet."); return; }
      const wallet = getWallet();
      if (!wallet) return;
      setStatus("Checking if already subscribed...");
      const already = await handleCheck(true);
      if (already) { setStatus("✅ Already ACTIVE - Premium unlocked!"); setTab("premium"); return; }
      setStatus("Authenticating...");
      const onIncomplete = (p: any) => fetch("/api/complete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ paymentId: p.identifier, txid: p.transaction?.txid || "" }) });
      await window.Pi.authenticate(["username", "payments"], onIncomplete);
      setStatus("Subscribing...");
      const result = await window.Pi.SmartContract.Subscription.subscribe(wallet, SERVICE_ID, true, "5");
      setStatus("SUBSCRIBED! " + JSON.stringify(result));
      setIsPremium(true);
      setTab("premium");
    } catch (err: any) {
      if (String(err.message || err).includes("AlreadySubscribed")) { setStatus("✅ Already ACTIVE!"); setIsPremium(true); setTab("premium"); }
      else setStatus("Subscribe Error: " + err.message);
    }
  };

  const handleCancel = async () => {
    if (!sdkLoaded) return;
    try {
      if (!isSandbox) { setStatus("Subscriptions only work on Testnet."); return; }
      const wallet = getWallet();
      if (!wallet) return;
      setStatus("Finding your subscription...");
      const list = await window.Pi.SmartContract.Subscription.getSubscriberSubscriptions(wallet);
      const arr = Array.isArray(list) ? list : (list?.subscriptions || list?.data || []);
      const mine = arr.find((s: any) => String(s.serviceId ?? s.service_id ?? "") === String(SERVICE_ID)) || arr[0];
      const subId = mine?.id ?? mine?.subId ?? mine?.subscriptionId ?? mine?.subscription_id;
      if (!subId) { setStatus("No subscription found to cancel."); return; }
      const onIncomplete = (p: any) => fetch("/api/complete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ paymentId: p.identifier, txid: p.transaction?.txid || "" }) });
      await window.Pi.authenticate(["username", "payments"], onIncomplete);
      setStatus("Cancelling sub #" + subId + "...");
      const result = await window.Pi.SmartContract.Subscription.cancel(wallet, subId);
      setStatus("CANCELLED - access stays until paid period ends. " + JSON.stringify(result));
    } catch (err: any) { setStatus("Cancel Error: " + err.message); }
  };

  const btn = (bg: string): any => ({ padding: "14px 20px", fontSize: 16, fontWeight: 800, background: bg, color: "#fff", border: "none", borderRadius: 14, cursor: "pointer", width: "100%" });
  const card: any = { background: "#fff", borderRadius: 20, padding: 20, boxShadow: "0 10px 30px rgba(0,0,0,0.08)", textAlign: "left" as const };

  return (
    <main style={{ minHeight: "100vh", background: "#f6f3ff", padding: 16, fontFamily: "sans-serif", maxWidth: 480, margin: "0 auto" }}>
      {/* HEADER */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 4px" }}>
        <div style={{ fontSize: 24, fontWeight: 900 }}>💜 <span style={{ color: "#7c3aed" }}>MyPay</span></div>
        <span style={{ fontSize: 11, fontWeight: 800, padding: "6px 10px", borderRadius: 20, background: isSandbox ? "#dcfce7" : "#fee2e2", color: isSandbox ? "#166534" : "#991b1b" }}>{isSandbox ? "● TESTNET" : "● MAINNET"}</span>
      </div>

      {/* WALLET INPUT */}
      <div style={{ ...card, marginTop: 12 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: "#666" }}>Your Pi Wallet</div>
        <input value={walletInput} onChange={(e) => setWalletInput(e.target.value)} placeholder="Paste Testnet wallet (G...)" style={{ width: "100%", padding: 12, fontSize: 14, marginTop: 8, borderRadius: 12, border: "1px solid #ddd", boxSizing: "border-box" }} />
        <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
          <button onClick={() => handleCheck()} style={{ ...btn("#111"), flex: 1 }}>{checking ? "Checking..." : "Check Status"}</button>
        </div>
        {isPremium !== null && (
          <div style={{ marginTop: 12, padding: 12, borderRadius: 12, background: isPremium ? "#dcfce7" : "#fef3c7", fontWeight: 800, fontSize: 14, textAlign: "center" }}>
            {isPremium ? "✅ PREMIUM ACTIVE" : "🔒 FREE - Premium Locked"}
          </div>
        )}
        {status && <div style={{ marginTop: 10, fontSize: 12, color: "#555", wordBreak: "break-all" }}>Status: {status}</div>}
      </div>

      {tab === "home" && (
        <>
          {/* BALANCE CARD */}
          <div style={{ ...card, marginTop: 12, background: "linear-gradient(135deg,#7c3aed,#a855f7)", color: "#fff" }}>
            <div style={{ fontSize: 13, opacity: 0.8 }}>MyPay Balance</div>
            <div style={{ fontSize: 36, fontWeight: 900, marginTop: 4 }}>π 0.00</div>
            <div style={{ fontSize: 12, opacity: 0.8 }}>Testnet • Connect wallet to see real balance</div>
            <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
              <button onClick={handlePay} style={{ ...btn("#fff"), color: "#7c3aed", flex: 1 }}>Pay 1 π</button>
              <button onClick={() => setTab("premium")} style={{ ...btn("rgba(255,255,255,0.25)"), flex: 1 }}>⭐ Premium</button>
            </div>
          </div>

          {/* FEATURES */}
          <div style={{ ...card, marginTop: 12 }}>
            <div style={{ fontWeight: 900, fontSize: 16 }}>What you get</div>
            {[
              ["⚡", "Instant Pi payments", "Send & receive in seconds"],
              ["🔒", "Smart subscriptions", "Auto-renew, cancel anytime"],
              ["📊", "Premium insights", "Spending, history & analytics"],
            ].map(([icon, title, sub]) => (
              <div key={title} style={{ display: "flex", gap: 12, marginTop: 14, alignItems: "center" }}>
                <div style={{ fontSize: 22 }}>{icon}</div>
                <div><div style={{ fontWeight: 800, fontSize: 14 }}>{title}</div><div style={{ fontSize: 12, color: "#666" }}>{sub}</div></div>
              </div>
            ))}
          </div>
        </>
      )}

      {tab === "premium" && (
        <>
          {isPremium ? (
            <div style={{ ...card, marginTop: 12 }}>
              <div style={{ fontSize: 28 }}>🎉</div>
              <div style={{ fontWeight: 900, fontSize: 20, marginTop: 6 }}>Welcome to Premium!</div>
              <div style={{ fontSize: 13, color: "#666", marginTop: 4 }}>Your 1 π/month subscription is active. All features unlocked.</div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 16 }}>
                {[["💸", "Send Pi"], ["📥", "Receive"], ["📊", "Analytics"], ["🧾", "History"], ["🛡️", "Priority"], ["🎁", "Rewards"]].map(([i, t]) => (
                  <div key={t} style={{ background: "#f6f3ff", borderRadius: 14, padding: 16, textAlign: "center" }}><div style={{ fontSize: 22 }}>{i}</div><div style={{ fontWeight: 800, fontSize: 13, marginTop: 6 }}>{t}</div></div>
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
          <div style={{ marginTop: 14 }}><button onClick={handlePay} style={btn("#111")}>Pay 1 π Test</button></div>
          <div style={{ fontSize: 11, color: "#888", marginTop: 8, textAlign: "center" }}>Use Pi Wallet in Pi Browser to approve payments.</div>
        </div>
      )}

      {/* BOTTOM NAV */}
      <div style={{ display: "flex", gap: 8, marginTop: 16, position: "sticky", bottom: 12 }}>
        {([["home", "🏠 Home"], ["premium", "⭐ Premium"], ["wallet", "👛 Wallet"]] as const).map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)} style={{ flex: 1, padding: 12, borderRadius: 14, border: "none", fontWeight: 800, cursor: "pointer", background: tab === k ? "#7c3aed" : "#fff", color: tab === k ? "#fff" : "#111" }}>{label}</button>
        ))}
      </div>
      <div style={{ textAlign: "center", fontSize: 11, color: "#999", marginTop: 12 }}>MyPay • Service {SERVICE_ID} • {isSandbox ? "Testnet - Test Pi only" : "Mainnet - Real Pi"}</div>
    </main>
  );
}
