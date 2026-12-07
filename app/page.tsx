"use client";
import { useEffect, useState } from "react";
declare global { interface Window { Pi: any; } }
const SERVICE_ID = 570;
export default function Home() {
  const [sdkLoaded, setSdkLoaded] = useState(false);
  const [isSandbox, setIsSandbox] = useState(false);
  const [status, setStatus] = useState("");
  const [walletInput, setWalletInput] = useState("");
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
    const wallet = walletInput.trim();
    if (!wallet || !wallet.startsWith("G") || wallet.length < 20) {
      setStatus("Paste your Testnet wallet address (starts with G) first.");
      return null;
    }
    return wallet;
  };
  const handlePay = async () => {
    if (!sdkLoaded) return;
    try {
      setStatus("Authenticating...");
      const onIncompletePayment = (payment: any) => { return fetch("/api/complete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ paymentId: payment.identifier, txid: payment.transaction?.txid || "" }) }); };
      await window.Pi.authenticate(["username", "payments"], onIncompletePayment);
      setStatus("Creating payment...");
      const paymentData = { amount: 1, memo: "MyPay - Mainnet", metadata: { purpose: "mainnet-checkout" } };
      const onReadyForServerApproval = async (paymentId: string) => { await fetch("/api/approve", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ paymentId }) }); setStatus("Approved! Confirm in wallet."); };
      const onReadyForServerCompletion = async (paymentId: string, txid: string) => { await fetch("/api/complete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ paymentId, txid }) }); setStatus("PAYMENT COMPLETED!"); };
      const onCancel = (paymentId: string) => setStatus("Cancelled: " + paymentId);
      const onError = (error: any) => setStatus("Error: " + error.message);
      await window.Pi.createPayment(paymentData, onReadyForServerApproval, onReadyForServerCompletion, onCancel, onError);
    } catch (err: any) { setStatus("Error: " + err.message); }
  };
  const handleSubscribe = async () => {
    if (!sdkLoaded) return;
    try {
      if (!isSandbox) { setStatus("Subscriptions only work on Testnet."); return; }
      const wallet = getWallet();
      if (!wallet) return;
      setStatus("Checking if already subscribed...");
      const already = await window.Pi.SmartContract.Subscription.isSubscriptionActive(wallet, SERVICE_ID);
      if (already) { setStatus("✅ Already ACTIVE - Premium unlocked! No need to subscribe again."); return; }
      setStatus("Authenticating...");
      const onIncompletePayment = (payment: any) => { return fetch("/api/complete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ paymentId: payment.identifier, txid: payment.transaction?.txid || "" }) }); };
      await window.Pi.authenticate(["username", "payments"], onIncompletePayment);
      setStatus("Subscribing wallet " + wallet + "...");
      const result = await window.Pi.SmartContract.Subscription.subscribe(wallet, SERVICE_ID, true, "5");
      setStatus("SUBSCRIBED! " + JSON.stringify(result));
    } catch (err: any) {
      if (String(err.message || err).includes("AlreadySubscribed")) {
        setStatus("✅ Already ACTIVE - Premium unlocked! No need to subscribe again.");
      } else {
        setStatus("Subscribe Error: " + err.message);
      }
    }
  };
  const handleCheck = async () => {
    if (!sdkLoaded) return;
    try {
      const wallet = getWallet();
      if (!wallet) return;
      setStatus("Checking...");
      const active = await window.Pi.SmartContract.Subscription.isSubscriptionActive(wallet, SERVICE_ID);
      setStatus(active ? "✅ ACTIVE - Premium unlocked!" : "❌ NOT ACTIVE - Tap Subscribe");
    } catch (err: any) { setStatus("Check Error: " + err.message); }
  };
  const handleCancel = async () => {
    if (!sdkLoaded) return;
    try {
      if (!isSandbox) { setStatus("Subscriptions only work on Testnet."); return; }
      const wallet = getWallet();
      if (!wallet) return;
      setStatus("Finding your subscription ID...");
      const list = await window.Pi.SmartContract.Subscription.getSubscriberSubscriptions(wallet);
      const arr = Array.isArray(list) ? list : (list?.subscriptions || list?.data || []);
      setStatus("Found: " + JSON.stringify(arr).slice(0, 500));
      const mine = arr.find((s: any) => String(s.serviceId ?? s.service_id ?? s.serviceID ?? "") === String(SERVICE_ID)) || arr[0];
      const subId = mine?.id ?? mine?.subId ?? mine?.subscriptionId ?? mine?.subscription_id ?? mine?.sub_id;
      if (!subId) { setStatus("No subscription found to cancel. List: " + JSON.stringify(arr)); return; }
      setStatus("Authenticating to cancel sub #" + subId + "...");
      const onIncompletePayment = (payment: any) => { return fetch("/api/complete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ paymentId: payment.identifier, txid: payment.transaction?.txid || "" }) }); };
      await window.Pi.authenticate(["username", "payments"], onIncompletePayment);
      setStatus("Cancelling sub #" + subId + "...");
      const result = await window.Pi.SmartContract.Subscription.cancel(wallet, subId);
      setStatus("CANCELLED - renewals stopped, access stays until paid period ends. " + JSON.stringify(result));
    } catch (err: any) { setStatus("Cancel Error: " + err.message); }
  };
  return (
    <main style={{ padding: 20, textAlign: "center", fontFamily: "sans-serif", wordBreak: "break-all" }}>
      <h1>{isSandbox ? "MyPay Testnet App" : "MyPay Mainnet App"}</h1>
      <p>{sdkLoaded ? (isSandbox ? "Loaded (Testnet) - Sandbox OK" : "Loaded (Mainnet)") : "Loading..."}</p>
      <p>Status: {status}</p>
      <button onClick={handlePay} style={{ padding: "12px 20px", fontSize: 16, fontWeight: "bold", background: "#000", color: "#fff", border: "none", borderRadius: 10, cursor: "pointer" }}>{isSandbox ? "Pay 1 Test Pi (Testnet)" : "Pay 1 Real Pi (Mainnet)"}</button>
      <br />
      <input value={walletInput} onChange={(e) => setWalletInput(e.target.value)} placeholder="Paste your Testnet wallet (G...)" style={{ padding: 12, fontSize: 14, width: "90%", maxWidth: 400, marginTop: 16, borderRadius: 10, border: "1px solid #ccc" }} />
      <br />
      <button onClick={handleSubscribe} style={{ padding: "12px 20px", fontSize: 16, fontWeight: "bold", background: "#7c3aed", color: "white", border: "none", borderRadius: 10, cursor: "pointer", marginTop: 12 }}>Subscribe - MyPay Premium 1 Pi/month</button>
      <br />
      <button onClick={handleCheck} style={{ padding: "12px 20px", fontSize: 16, fontWeight: "bold", background: "#16a34a", color: "white", border: "none", borderRadius: 10, cursor: "pointer", marginTop: 12 }}>Check My Subscription</button>
      <br />
      <button onClick={handleCancel} style={{ padding: "12px 20px", fontSize: 16, fontWeight: "bold", background: "#dc2626", color: "white", border: "none", borderRadius: 10, cursor: "pointer", marginTop: 12 }}>Cancel Subscription</button>
      <p style={{ marginTop: 10, fontSize: 12, color: isSandbox ? "green" : "red" }}>{isSandbox ? "SANDBOX - Test Pi only" : "MAINNET - Real Pi will be deducted"}</p>
    </main>
  );
}
