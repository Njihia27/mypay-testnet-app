"use client";
import { useEffect, useState } from "react";

declare global {
  interface Window {
    Pi: any;
  }
}

export default function Home() {
  const [sdkLoaded, setSdkLoaded] = useState(false);
  const [isSandbox, setIsSandbox] = useState(false);
  const [status, setStatus] = useState("");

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
      if (window.location.search.includes("sandbox=1")) {
        isSandbox = true;
      }
      if (document.referrer.includes("minepi.com")) {
        isSandbox = true;
      }
      console.log("isSandbox", isSandbox, "referrer", document.referrer);
      window.Pi.init({ version: "2.0", sandbox: isSandbox });
      setIsSandbox(isSandbox);
      setSdkLoaded(true);
    };
    document.body.appendChild(script);
  }, []);

  const handlePay = async () => {
    if (!sdkLoaded) return;
    try {
      setStatus("Authenticating...");
      const onIncompletePayment = (payment: any) => {
        return fetch("/api/complete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ paymentId: payment.identifier, txid: payment.transaction?.txid || "" }),
        });
      };
      await window.Pi.authenticate(["username", "payments"], onIncompletePayment);
      setStatus("Creating payment...");
      const paymentData = { amount: 1, memo: "MyPay - Mainnet", metadata: { purpose: "mainnet-checkout" } };
      const onReadyForServerApproval = async (paymentId: string) => {
        await fetch("/api/approve", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ paymentId }) });
        setStatus("Approved! Confirm in wallet.");
      };
      const onReadyForServerCompletion = async (paymentId: string, txid: string) => {
        await fetch("/api/complete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ paymentId, txid }) });
        setStatus("PAYMENT COMPLETED!");
      };
      const onCancel = (paymentId: string) => setStatus("Cancelled: " + paymentId);
      const onError = (error: any) => setStatus("Error: " + error.message);
      await window.Pi.createPayment(paymentData, onReadyForServerApproval, onReadyForServerCompletion, onCancel, onError);
    } catch (err: any) {
      setStatus("Error: " + err.message);
    }
  };

  const handleSubscribe = async () => {
    if (!sdkLoaded) return;
    try {
      if (!isSandbox) {
        setStatus("Subscriptions only work on Testnet. Open the Sandbox link.");
        return;
      }
      setStatus("Authenticating...");
      const onIncompletePayment = (payment: any) => {
        return fetch("/api/complete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ paymentId: payment.identifier, txid: payment.transaction?.txid || "" }),
        });
      };
      // FIX: ask for wallet_address scope so we get subscriber wallet
      const auth = await window.Pi.authenticate(["username", "payments", "wallet_address"], onIncompletePayment);
      console.log("AUTH RESULT", JSON.stringify(auth));
      // Try every possible place Pi puts the wallet
      const subscriberWallet = auth?.user?.wallet_address || auth?.user?.walletAddress || auth?.wallet_address || auth?.walletAddress || auth?.user?.uid;
      console.log("subscriberWallet", subscriberWallet);
      if (!subscriberWallet) {
        setStatus("No wallet address returned. Auth: " + JSON.stringify(auth));
        return;
      }
      setStatus("Wallet: " + subscriberWallet + " - Opening subscription...");
      // FIX: subscribe(subscriberWallet, serviceId, true, periods)
      const result = await window.Pi.SmartContract.Subscription.subscribe(
        subscriberWallet,
        570,
        true,
        "5"
      );
      console.log("Subscribed", result);
      setStatus("Subscribed to MyPay Premium! " + JSON.stringify(result));
    } catch (err: any) {
      setStatus("Subscribe Error: " + err.message);
    }
  };

  return (
    <main style={{ padding: 20, textAlign: "center", fontFamily: "sans-serif" }}>
      <h1>{isSandbox ? "MyPay Testnet App" : "MyPay Mainnet App"}</h1>
      <p>{sdkLoaded ? (isSandbox ? "Loaded (Testnet) - Sandbox OK" : "Loaded (Mainnet)") : "Loading..."}</p>
      <p>Referrer: {typeof document !== "undefined" ? document.referrer : ""}</p>
      <p>Status: {status}</p>
      <button onClick={handlePay} style={{ padding: "12px 20px", fontSize: 16, fontWeight: "bold", background: "#000", color: "#fff", border: "none", borderRadius: 10, cursor: "pointer" }}>
        {isSandbox ? "Pay 1 Test Pi (Testnet)" : "Pay 1 Real Pi (Mainnet)"}
      </button>
      <br />
      <button onClick={handleSubscribe} style={{ padding: "12px 20px", fontSize: 16, fontWeight: "bold", background: "#7c3aed", color: "white", border: "none", borderRadius: 10, cursor: "pointer", marginTop: 12, display: "block", marginLeft: "auto", marginRight: "auto" }}>
        Subscribe - MyPay Premium 1 Pi/month
      </button>
      <p style={{ marginTop: 10, fontSize: 12, color: isSandbox ? "green" : "red" }}>{isSandbox ? "SANDBOX - Test Pi only" : "MAINNET - Real Pi will be deducted"}</p>
    </main>
  );
}
