"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { ForwardArrow } from "@/components/Icons";
import { useSession, signOut } from "next-auth/react";
import { getAdminDashboardMetrics, runManualCron } from "@/app/actions/adminDashboard";
import { confirmEventDecision, cancelEventDecision } from "@/app/actions/adminEvents";
import { useRouter } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import ThemeLoader from "@/components/ThemeLoader";
import { useLanguage } from "@/components/LanguageProvider";

export default function AdminDashboardPage() {
  const { language: lang } = useLanguage();
  const { data: session, status } = useSession();
  const router = useRouter();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (status === "unauthenticated" && !isLoggingOut) {
      router.push("/account/login");
    }
  }, [status, router, isLoggingOut]);

  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cronRunning, setCronRunning] = useState<string | null>(null);
  const [actionRunning, setActionRunning] = useState<string | null>(null);

  const [activeDraftWarning, setActiveDraftWarning] = useState<any | null>(null);
  const [copiedDraft, setCopiedDraft] = useState(false);

  const fetchMetrics = async (isBackground = false) => {
    if (!isBackground) setLoading(true);
    try {
      const timeoutPromise = new Promise<{ success: false; error: string }>((resolve) =>
        setTimeout(() => resolve({ success: false, error: "Request timed out. Please refresh or check connection." }), 8000)
      );
      const res: any = await Promise.race([getAdminDashboardMetrics(), timeoutPromise]);
      if (res.success) {
        setData(res);
        setErrorMsg(null);
      } else {
        setErrorMsg(res.error || "Failed to load metrics.");
      }
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || "An unexpected error occurred while fetching metrics.");
    } finally {
      if (!isBackground) setLoading(false);
    }
  };

  useEffect(() => {
    fetchMetrics();

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
    const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

    if (supabaseUrl && supabaseKey) {
      const supabase = createClient(supabaseUrl, supabaseKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      });

      const channel = supabase
        .channel('admin-dashboard-changes')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'event' }, () => {
          fetchMetrics(true);
        })
        .subscribe();

      // Fallback polling every 60 seconds just in case of silent disconnects
      const intervalId = setInterval(() => {
        fetchMetrics(true);
      }, 60000);

      return () => {
        supabase.removeChannel(channel);
        clearInterval(intervalId);
      };
    } else {
      // Fallback if env vars missing
      const intervalId = setInterval(() => {
        fetchMetrics(true);
      }, 15000);
      return () => clearInterval(intervalId);
    }
  }, []);

  const handleTriggerCron = async (jobKey: "threshold-decisions" | "expire-credits") => {
    setCronRunning(jobKey);
    const res = await runManualCron(jobKey);
    setCronRunning(null);
    if (res.success) {
      alert(`Job executed successfully! Processed: ${res.count ?? 0} records.`);
      fetchMetrics();
    } else {
      alert(res.error || "Failed to trigger job.");
    }
  };

  const handleQuickConfirm = async (eventId: string) => {
    if (!confirm("Confirm this event to run? All held member seats will be finalized.")) return;
    setActionRunning(eventId);
    const res = await confirmEventDecision(eventId);
    setActionRunning(null);
    if (res.success) {
      alert("Event confirmed!");
      fetchMetrics();
    }
  };

  const handleQuickCancel = async (eventId: string) => {
    const reason = prompt("Enter cancellation reason (credits returned automatically):", "Threshold not reached");
    if (!reason) {
      setActionRunning(null);
      return;
    }
    setActionRunning(eventId);
    const res = await cancelEventDecision(eventId, reason);
    setActionRunning(null);
    if (res.success) {
      alert("Event cancelled and credits refunded.");
      fetchMetrics();
    }
  };



  const roleLabel = `Role · ${data?.role ?? 'Owner'}`;
  const decisions = data?.decisions || [];
  const warnings = data?.warnings || [];
  const applications = data?.applications || [];
  const money = data?.money || [];
  const week = data?.week || [];

  const queues = [
    {
      kicker: 'QUEUE 00 · PRE-LAUNCH',
      title: 'Hosts, The Forum & attendance',
      body: 'Accept or decline host requests, moderate reported posts, mark no-shows and events that ran (+2 host credits), see accounts opened before launch.',
      cta: 'Open the pre-launch desk →',
      href: '/admin/pre-launch'
    },
    {
      kicker: 'QUEUE 01 · MEMBERSHIP',
      title: 'Members & subscriptions',
      body: 'No applications — mothers subscribe from My Account once membership is on. See plans, credits and renewals.',
      cta: 'Open members →',
      href: '/admin/members'
    },
    {
      kicker: 'QUEUE 02 · EVENTS',
      title: 'Calendar & thresholds',
      body: 'Publish gatherings, set minimums and decision points, confirm or cancel with automatic refunds.',
      cta: 'Open the calendar →',
      href: '/admin/events'
    },
    {
      kicker: 'QUEUE 03 · MEMBER CARE',
      title: 'Directory & credit ledger',
      body: 'Search by name, stage or neighbourhood, spot at-risk accounts, adjust credits with a reason.',
      cta: 'Open the directory →',
      href: '/admin/members'
    },
    {
      kicker: 'QUEUE 04 · FINANCE',
      title: 'Payments & revenue',
      body: 'Subscriptions, credit top-ups, partner commissions and refunds.',
      cta: 'Open the ledger →',
      href: '/admin/finance'
    }
  ];
  const cms = [
    { label: 'Communities & Workshops — requests & commission', href: '/admin/communities' },
    { label: 'Homepage curation & Sponsors', href: '/admin/homepage' },
    { label: 'The Forum — reports & moderation', href: '/admin/reports' },
    { label: 'Host requests & attendance', href: '/admin/pre-launch' },
    { label: 'Accounts & the list (newsletter)', href: '/admin/subscribers' },
    { label: 'Partners — directory & reviews', href: '/admin/partners' },
    { label: 'FAQ — shown on the site', href: '/admin/faq' },
    { label: 'Journal & editorial', href: '/admin/journal' },
    { label: 'Credits, prices & launch settings', href: '/admin/settings' },
    { label: 'Email previews (44 emails)', href: '/admin/emails' }
  ];
  const jobs = [
    { label: 'T-7 threshold check', last: 'Runs nightly at 06:00', key: 'threshold-decisions' },
    { label: 'Credit expiry, oldest first', last: 'Runs nightly at 06:00', key: 'expire-credits' },
    { label: 'Godmother credits — referred mother became a member', last: 'Runs nightly at 06:00', key: 'godmother' }
  ];

  const stats = data?.stats || [];
  const audit = data?.audit || [
    { who: 'System', did: 'loading / unavailable', change: 'Audit logs could not be loaded.', when: '-', where: '-' }
  ];

  return (
    <>
      <div style={{ maxWidth: "1180px", margin: "0 auto", padding: "clamp(26px,4vw,40px) clamp(18px,4vw,34px) 64px" }}>

        {/* TITLE ROW */}
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "20px", flexWrap: "wrap", marginBottom: "28px" }}>
          <div style={{ flex: "1 1 420px" }}>
            <div style={{ fontFamily: "'Cormorant Garamond', serif", fontWeight: 600, fontSize: "12px", letterSpacing: "0.16em", textTransform: "uppercase", color: "var(--color-accent)", marginBottom: "9px" }}>The Mothers · Admin</div>
            <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontWeight: 400, fontSize: "clamp(32px,4.4vw,44px)", lineHeight: 1.1, margin: "0 0 9px" }}>
              {lang === "fr" ? "Ce qui vous attend aujourd'hui" : lang === "es" ? "Lo que te espera hoy" : "What needs you today"}
            </h1>
            <p style={{ fontSize: "15px", lineHeight: 1.6, color: "rgba(57,41,42,0.72)", margin: 0, maxWidth: "64ch", textWrap: "pretty" }} suppressHydrationWarning>
              {mounted && <span>{new Date().toLocaleDateString(lang === "fr" ? "fr-FR" : lang === "es" ? "es-ES" : "en-GB", { weekday: "long", day: "numeric", month: "long" })}. </span>}
              <span>
                {lang === "fr" ? "Tout ce qui suit a une échéance, un paiement ou une mère qui attend. Les totaux sont en bas." : lang === "es" ? "Todo lo de abajo tiene un plazo, un pago o una madre esperando. Los totales están abajo." : "Everything below has a deadline, a payment or a mother waiting behind it. The counts sit at the bottom."}
              </span>
            </p>
          </div>
          <div style={{ display: "flex", gap: "9px", alignItems: "center" }}>
            <span style={{ border: "1px solid rgba(123,31,44,0.5)", color: "var(--color-accent)", borderRadius: "4px", padding: "7px 13px", fontFamily: "'Cormorant Garamond', serif", fontWeight: 600, fontSize: "11.5px", letterSpacing: "0.1em", textTransform: "uppercase", whiteSpace: "nowrap" }}>{roleLabel}</span>
            <button onClick={async () => { setIsLoggingOut(true); await signOut({ redirect: false }); window.location.href = "/"; }} style={{ border: "1px solid rgba(57,41,42,0.3)", color: "#39292a", background: "transparent", borderRadius: "4px", padding: "7px 14px", fontFamily: "'Cormorant Garamond', serif", fontWeight: 600, fontSize: "12.5px", whiteSpace: "nowrap", cursor: "pointer" }}>Sign out</button>
          </div>
        </div>

        {loading && !data && (
          <div style={{ padding: "64px 20px", display: "flex", justifyContent: "center", alignItems: "center" }}>
            <ThemeLoader text="Loading dashboard metrics..." size="large" />
          </div>
        )}

        {errorMsg && (
          <div style={{ padding: "16px", background: "#fef2f2", color: "#991b1b", border: "1px solid #f87171", borderRadius: "6px", marginBottom: "24px" }}>
            <strong style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "18px" }}>Dashboard Error:</strong> {errorMsg}
          </div>
        )}

        {/* DECISIONS DUE */}
        <div style={{ border: "1px solid rgba(123,31,44,0.45)", borderRadius: "8px", background: "#fdf6f2", padding: "clamp(18px,2.4vw,24px)", marginBottom: "18px" }}>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: "14px", flexWrap: "wrap", marginBottom: "5px" }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: "11px" }}>
              <span style={{ fontFamily: "'Cormorant Garamond', serif", fontWeight: 600, fontSize: "11px", letterSpacing: "0.14em", color: "rgba(57,41,42,0.4)", fontVariantNumeric: "tabular-nums" }}>01</span>
              <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontWeight: 500, fontSize: "23px", lineHeight: 1.2, margin: 0, color: "var(--color-accent)" }}>
                {lang === "fr" ? `Décisions attendues — ${decisions.length} événements à J-7` : lang === "es" ? `Decisiones pendientes — ${decisions.length} eventos a D-7` : `Decisions due — ${decisions.length} events at T-7`}
              </h2>
            </div>
            <Link href="/admin/events" style={{ fontSize: "13.5px", color: "var(--color-accent)", textDecoration: "none", display: "inline-flex", alignItems: "center" }}>
              {lang === "fr" ? "Gérer tous les événements" : lang === "es" ? "Gestionar todos los eventos" : "Manage all events"} <ForwardArrow />
            </Link>
          </div>
          <p style={{ fontSize: "14px", lineHeight: 1.6, color: "rgba(57,41,42,0.72)", margin: "0 0 16px", maxWidth: "72ch", textWrap: "pretty" }}>
            {lang === "fr" ? "Commence dans les sept jours et toujours non confirmé. Confirmer ne facture rien de nouveau ; annuler rembourse chaque crédit détenu, automatiquement." : lang === "es" ? "Comienza en los próximos siete días y aún sin confirmar. Confirmar no cobra nada nuevo; cancelar devuelve cada crédito retenido automáticamente." : "Starting within seven days and still unconfirmed. Confirming charges nothing new; cancelling returns every credit held, automatically."}
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: "11px" }}>
            {decisions.length === 0 && <div style={{ fontSize: "13px", color: "rgba(57,41,42,0.6)" }}>{lang === "fr" ? "Rien en attente." : lang === "es" ? "Nada pendiente." : "Nothing waiting."}</div>}
            {decisions.map((d: any, idx: number) => (
              <div key={idx} style={{ border: "1px solid rgba(57,41,42,0.16)", borderRadius: "6px", background: "#fffdfa", padding: "15px 18px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "18px", flexWrap: "wrap" }}>
                <div style={{ flex: "1 1 300px" }}>
                  <div style={{ fontFamily: "'Cormorant Garamond', serif", fontWeight: 600, fontSize: "17px", marginBottom: "5px" }}>{d.title}</div>
                  <div style={{ fontSize: "13px", lineHeight: 1.6, color: "rgba(57,41,42,0.7)" }}>{d.meta}</div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "16px", flexWrap: "wrap" }}>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontFamily: "'Cormorant Garamond', serif", fontWeight: 600, fontSize: "20px", fontVariantNumeric: "tabular-nums", color: d.countColor }}>{d.count}</div>
                    <div style={{ fontFamily: "'Cormorant Garamond', serif", fontWeight: 600, fontSize: "10px", letterSpacing: "0.12em", textTransform: "uppercase", color: "rgba(57,41,42,0.55)" }}>{lang === "fr" ? "Réservé / minimum" : lang === "es" ? "Reservado / mínimo" : "Booked / minimum"}</div>
                  </div>
                  <div style={{ display: "flex", gap: "9px" }}>
                    <button type="button" onClick={() => handleQuickConfirm(d.id)} disabled={actionRunning === d.id} style={{ border: "1px solid #568b05", background: "transparent", color: "#3f6604", borderRadius: "4px", padding: "9px 16px", fontFamily: "'Cormorant Garamond', serif", fontWeight: 600, fontSize: "13.5px", cursor: "pointer" }}>{lang === "fr" ? "Confirmer" : lang === "es" ? "Confirmar" : "Confirm"}</button>
                    <button type="button" onClick={() => handleQuickCancel(d.id)} disabled={actionRunning === d.id} style={{ border: "1px solid rgba(57,41,42,0.3)", background: "transparent", color: "#39292a", borderRadius: "4px", padding: "9px 16px", fontFamily: "'Cormorant Garamond', serif", fontWeight: 600, fontSize: "13.5px", cursor: "pointer" }}>{lang === "fr" ? "Annuler et rembourser" : lang === "es" ? "Cancelar y reembolsar" : "Cancel & refund"}</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* EARLY WARNINGS */}
        <div style={{ border: "1px solid rgba(182,130,53,0.5)", borderRadius: "8px", background: "#fffdf6", padding: "clamp(18px,2.4vw,24px)", marginBottom: "18px" }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: "11px", marginBottom: "5px" }}>
            <span style={{ fontFamily: "'Cormorant Garamond', serif", fontWeight: 600, fontSize: "11px", letterSpacing: "0.14em", color: "rgba(57,41,42,0.4)", fontVariantNumeric: "tabular-nums" }}>02</span>
            <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontWeight: 500, fontSize: "23px", lineHeight: 1.2, margin: 0 }}>
              {lang === "fr" ? `Avertissements — ${warnings.length} événements à J-10` : lang === "es" ? `Avisos previos — ${warnings.length} eventos a D-10` : `Early warnings — ${warnings.length} events at T-10`}
            </h2>
          </div>
          <p style={{ fontSize: "14px", lineHeight: 1.6, color: "rgba(57,41,42,0.72)", margin: "0 0 16px", maxWidth: "72ch", textWrap: "pretty" }}>
            {lang === "fr" ? "Moins de la moitié du minimum à dix jours. Chacun nomme le groupe le plus susceptible de le vouloir, avec un message prêt pour ce fil." : lang === "es" ? "Menos de la mitad de su mínimo a diez días. Cada uno nombra el grupo con más probabilidades de quererlo, con un mensaje listo para ese hilo." : "Under half their minimum with ten days to go. Each one names the group most likely to want it, with a message ready for that thread."}
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: "11px" }}>
            {warnings.length === 0 && <div style={{ fontSize: "13px", color: "rgba(57,41,42,0.6)" }}>{lang === "fr" ? "Rien en attente." : lang === "es" ? "Nada pendiente." : "Nothing waiting."}</div>}
            {warnings.map((w: any, idx: number) => (
              <div key={idx} style={{ border: "1px solid rgba(57,41,42,0.14)", borderRadius: "6px", background: "#fffdfa", padding: "15px 18px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "18px", flexWrap: "wrap" }}>
                <div style={{ flex: "1 1 300px" }}>
                  <div style={{ fontFamily: "'Cormorant Garamond', serif", fontWeight: 600, fontSize: "16.5px", marginBottom: "4px" }}>{w.title}</div>
                  <div style={{ fontSize: "13px", lineHeight: 1.6, color: "rgba(57,41,42,0.7)" }}>{w.meta}</div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "14px", flexWrap: "wrap" }}>
                  <span style={{ fontFamily: "'Cormorant Garamond', serif", fontWeight: 600, fontSize: "12px", color: "#39292a", border: "1px solid rgba(182,130,53,0.65)", borderRadius: "4px", padding: "5px 11px", whiteSpace: "nowrap" }}>{w.group}</span>
                  <button
                    type="button"
                    onClick={() => { setActiveDraftWarning(w); setCopiedDraft(false); }}
                    style={{ border: "1px solid #7b1f2c", background: "transparent", color: "var(--color-accent)", borderRadius: "4px", padding: "8px 15px", fontFamily: "'Cormorant Garamond', serif", fontWeight: 600, fontSize: "13px", cursor: "pointer", whiteSpace: "nowrap", display: "inline-flex", alignItems: "center" }}
                  >
                    {lang === "fr" ? "Brouillon du message" : lang === "es" ? "Borrador del mensaje" : "Draft the message"} <ForwardArrow />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* DRAFT MESSAGE MODAL */}
        {activeDraftWarning && (
          <div style={{ position: "fixed", inset: 0, background: "rgba(57,41,42,0.6)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: "20px" }}>
            <div style={{ background: "#fffdfa", border: "1px solid rgba(57,41,42,0.2)", borderRadius: "8px", maxWidth: "560px", width: "100%", padding: "28px", boxShadow: "0 20px 40px rgba(0,0,0,0.15)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "16px" }}>
                <div>
                  <div style={{ fontFamily: "'Cormorant Garamond', serif", fontWeight: 600, fontSize: "11px", letterSpacing: "0.14em", textTransform: "uppercase", color: "var(--color-accent)", marginBottom: "4px" }}>
                    Stage thread broadcast · {activeDraftWarning.group}
                  </div>
                  <h3 style={{ fontFamily: "'Cormorant Garamond', serif", fontWeight: 500, fontSize: "22px", margin: 0, color: "#39292a" }}>
                    {activeDraftWarning.title}
                  </h3>
                </div>
                <button
                  onClick={() => setActiveDraftWarning(null)}
                  style={{ background: "transparent", border: "none", fontSize: "20px", cursor: "pointer", color: "rgba(57,41,42,0.6)" }}
                >
                  ✕
                </button>
              </div>

              <p style={{ fontSize: "13.5px", lineHeight: 1.6, color: "rgba(57,41,42,0.72)", marginBottom: "14px" }}>
                This event is currently at T-10 with {activeDraftWarning.meta}. Send this nudge specifically to the <strong>{activeDraftWarning.group}</strong> WhatsApp thread:
              </p>

              <textarea
                readOnly
                value={activeDraftWarning.draftMessage || `Hi mothers! Quick heads-up: our upcoming "${activeDraftWarning.title}" is coming up in 10 days. We still have a few seats available before threshold decision point. If you'd like to join us, reserve your spot on the platform! ✨`}
                style={{ width: "100%", height: "120px", padding: "12px", border: "1px solid rgba(57,41,42,0.2)", borderRadius: "6px", fontFamily: "'Lora', serif", fontSize: "13.5px", lineHeight: 1.5, background: "#f8efe2", color: "#39292a", marginBottom: "18px", resize: "none" }}
              />

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
                <button
                  type="button"
                  onClick={() => setActiveDraftWarning(null)}
                  style={{ border: "1px solid rgba(57,41,42,0.3)", background: "transparent", color: "#39292a", borderRadius: "4px", padding: "9px 16px", fontFamily: "'Cormorant Garamond', serif", fontWeight: 600, fontSize: "13.5px", cursor: "pointer" }}
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const text = activeDraftWarning.draftMessage || `Hi mothers! Quick heads-up: our upcoming "${activeDraftWarning.title}" is coming up in 10 days.`;
                    navigator.clipboard.writeText(text);
                    setCopiedDraft(true);
                    setTimeout(() => setCopiedDraft(false), 3000);
                  }}
                  style={{ border: "1px solid #7b1f2c", background: "var(--color-accent)", color: "#fff", borderRadius: "4px", padding: "9px 18px", fontFamily: "'Cormorant Garamond', serif", fontWeight: 600, fontSize: "13.5px", cursor: "pointer" }}
                >
                  {copiedDraft ? "✓ Copied to clipboard" : "Copy message for WhatsApp"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 2-COLUMN GRID (Applications / Money) */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,420px),1fr))", gap: "18px", marginBottom: "18px" }}>

          <div style={{ border: "1px solid rgba(57,41,42,0.16)", borderRadius: "8px", background: "#fffdfa", padding: "clamp(18px,2.4vw,24px)" }}>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: "12px", flexWrap: "wrap", marginBottom: "5px" }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: "11px" }}>
                <span style={{ fontFamily: "'Cormorant Garamond', serif", fontWeight: 600, fontSize: "11px", letterSpacing: "0.14em", color: "rgba(57,41,42,0.4)", fontVariantNumeric: "tabular-nums" }}>03</span>
                <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontWeight: 500, fontSize: "21px", lineHeight: 1.2, margin: 0 }}>Pre-launch desk</h2>
              </div>
              <Link href="/admin/pre-launch" style={{ fontSize: "13.5px", color: "var(--color-accent)", textDecoration: "none", display: "inline-flex", alignItems: "center" }}>Open the desk <ForwardArrow /></Link>
            </div>
            <p style={{ fontSize: "13.5px", lineHeight: 1.6, color: "rgba(57,41,42,0.72)", margin: "0 0 15px", textWrap: "pretty" }}>Host requests, attendance records, The Forum moderation, and pre-launch accounts waiting for review.</p>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ fontSize: "13px", color: "rgba(57,41,42,0.6)" }}>Open the desk to see what is waiting.</div>
            </div>
          </div>

          <div style={{ border: "1px solid rgba(57,41,42,0.16)", borderRadius: "8px", background: "#fffdfa", padding: "clamp(18px,2.4vw,24px)" }}>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: "12px", flexWrap: "wrap", marginBottom: "5px" }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: "11px" }}>
                <span style={{ fontFamily: "'Cormorant Garamond', serif", fontWeight: 600, fontSize: "11px", letterSpacing: "0.14em", color: "rgba(57,41,42,0.4)", fontVariantNumeric: "tabular-nums" }}>04</span>
                <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontWeight: 500, fontSize: "21px", lineHeight: 1.2, margin: 0 }}>Money needing attention</h2>
              </div>
              <Link href="/admin/members" style={{ fontSize: "13.5px", color: "var(--color-accent)", textDecoration: "none", display: "inline-flex", alignItems: "center" }}>Member records <ForwardArrow /></Link>
            </div>
            <p style={{ fontSize: "13.5px", lineHeight: 1.6, color: "rgba(57,41,42,0.72)", margin: "0 0 15px", textWrap: "pretty" }}>Failed renewals, cards about to expire, payment holds running out, partner agreements ending within thirty days.</p>
            <div style={{ display: "flex", flexDirection: "column" }}>
              {money.map((m: any, idx: number) => (
                <div key={idx} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "14px", flexWrap: "wrap", padding: "12px 0", borderBottom: "1px solid rgba(57,41,42,0.1)" }}>
                  <div style={{ flex: "1 1 220px" }}>
                    <div style={{ fontSize: "14px", lineHeight: 1.5, marginBottom: "3px" }}><strong style={{ fontWeight: 600 }}>{m.who}</strong> — {m.what}</div>
                    <div style={{ fontSize: "12.5px", lineHeight: 1.55, color: "rgba(57,41,42,0.62)" }}>{m.meta}</div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                    <span style={{ fontFamily: "'Cormorant Garamond', serif", fontWeight: 600, fontSize: "15px", fontVariantNumeric: "tabular-nums", color: m.color, whiteSpace: "nowrap" }}>{m.amount}</span>
                    <Link href="/admin/members" style={{ fontSize: "13px", whiteSpace: "nowrap", color: "var(--color-accent)", textDecoration: "none", display: "inline-flex", alignItems: "center" }}>{m.action} <ForwardArrow /></Link>
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>

        {/* THIS WEEK */}
        <div style={{ border: "1px solid rgba(57,41,42,0.16)", borderRadius: "8px", background: "#fffdfa", padding: "clamp(18px,2.4vw,24px)", marginBottom: "18px" }}>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: "14px", flexWrap: "wrap", marginBottom: "5px" }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: "11px" }}>
              <span style={{ fontFamily: "'Cormorant Garamond', serif", fontWeight: 600, fontSize: "11px", letterSpacing: "0.14em", color: "rgba(57,41,42,0.4)", fontVariantNumeric: "tabular-nums" }}>05</span>
              <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontWeight: 500, fontSize: "23px", lineHeight: 1.2, margin: 0 }}>This week</h2>
            </div>
            <Link href="/admin/events" style={{ fontSize: "13.5px", color: "var(--color-accent)", textDecoration: "none", display: "inline-flex", alignItems: "center" }}>Events calendar <ForwardArrow /></Link>
          </div>
          <p style={{ fontSize: "14px", lineHeight: 1.6, color: "rgba(57,41,42,0.72)", margin: "0 0 16px", maxWidth: "72ch", textWrap: "pretty" }}>The next seven days, with final headcounts, the meeting point, and a list you can print or send to the host.</p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,250px),1fr))", gap: "14px" }}>
            {week.length === 0 && <div style={{ fontSize: "13px", color: "rgba(57,41,42,0.6)" }}>Nothing waiting.</div>}
            {week.map((e: any, idx: number) => (
              <div key={idx} style={{ border: "1px solid rgba(57,41,42,0.14)", borderRadius: "6px", padding: "16px 18px", background: "#fff", display: "flex", flexDirection: "column", gap: "8px" }}>
                <div style={{ fontFamily: "'Cormorant Garamond', serif", fontWeight: 600, fontSize: "10.5px", letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--color-accent)" }}>{e.when}</div>
                <div style={{ fontFamily: "'Cormorant Garamond', serif", fontWeight: 600, fontSize: "16.5px", lineHeight: 1.25 }}>{e.title}</div>
                <div style={{ fontSize: "12.5px", lineHeight: 1.6, color: "rgba(57,41,42,0.7)" }}>{e.place}</div>
                <div style={{ display: "flex", alignItems: "baseline", gap: "8px" }}>
                  <span style={{ fontFamily: "'Cormorant Garamond', serif", fontWeight: 600, fontSize: "18px", fontVariantNumeric: "tabular-nums" }}>{e.headcount}</span>
                  <span style={{ fontSize: "12px", color: "rgba(57,41,42,0.62)" }}>{e.headcountLabel}</span>
                </div>
                <Link href={`/admin/events/${e.id}/roster`} style={{ fontSize: "13px", marginTop: "auto", color: "var(--color-accent)", textDecoration: "none", display: "inline-flex", alignItems: "center" }}>Attendee list <ForwardArrow /></Link>
              </div>
            ))}
          </div>
        </div>



        {/* QUEUES */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,220px),1fr))", gap: "16px", marginBottom: "22px" }}>
          {queues.map((q: any, idx: number) => (
            <div key={idx} style={{ border: "1px solid rgba(57,41,42,0.14)", borderRadius: "8px", background: "#fffdfa", padding: "22px 20px", display: "flex", flexDirection: "column", gap: "10px" }}>
              <div style={{ fontFamily: "'Cormorant Garamond', serif", fontWeight: 600, fontSize: "11px", letterSpacing: "0.14em", textTransform: "uppercase", color: "rgba(57,41,42,0.5)" }}>{q.kicker}</div>
              <div style={{ fontFamily: "'Cormorant Garamond', serif", fontWeight: 600, fontSize: "19px", lineHeight: 1.25, color: "#39292a" }}>{q.title}</div>
              <p style={{ fontSize: "13.5px", lineHeight: 1.55, color: "rgba(57,41,42,0.72)", margin: "0 0 8px", textWrap: "pretty" }}>{q.body}</p>
              <Link href={q.href} style={{ marginTop: "auto", border: "1px solid rgba(123,31,44,0.4)", color: "var(--color-accent)", background: "transparent", borderRadius: "4px", padding: "10px 16px", textAlign: "center", fontFamily: "'Cormorant Garamond', serif", fontWeight: 600, fontSize: "14px", textDecoration: "none", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
                {q.cta}
              </Link>
            </div>
          ))}
        </div>

        {/* CMS / JOBS */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,340px),1fr))", gap: "18px", marginBottom: "18px" }}>
          <div style={{ border: "1px solid rgba(57,41,42,0.16)", borderRadius: "8px", background: "#fffdfa", padding: "clamp(18px,2.4vw,24px)" }}>
            <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontWeight: 500, fontSize: "21px", lineHeight: 1.2, margin: "0 0 14px" }}>Content &amp; partners</h2>
            <div style={{ display: "flex", flexDirection: "column", gap: "9px" }}>
              {cms.map((c: any, idx: number) => (
                <Link key={idx} href={c.href} style={{ border: "1px solid rgba(57,41,42,0.18)", borderRadius: "5px", padding: "12px 15px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", fontSize: "14px", color: "#39292a", textDecoration: "none" }}>
                  <span>{c.label}</span><span style={{ color: "rgba(57,41,42,0.45)", display: "inline-flex", alignItems: "center" }}><ForwardArrow /></span>
                </Link>
              ))}
            </div>
          </div>
          <div style={{ border: "1px solid rgba(57,41,42,0.16)", borderRadius: "8px", background: "#fffdfa", padding: "clamp(18px,2.4vw,24px)" }}>
            <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontWeight: 500, fontSize: "21px", lineHeight: 1.2, margin: "0 0 6px" }}>Scheduled jobs</h2>
            <p style={{ fontSize: "13.5px", lineHeight: 1.6, color: "rgba(57,41,42,0.72)", margin: "0 0 14px", textWrap: "pretty" }}>These run themselves every night. Running one by hand is logged like any other action.</p>
            <div style={{ display: "flex", flexDirection: "column", gap: "9px" }}>
              {jobs.map((j: any, idx: number) => (
                <div key={idx} style={{ border: "1px solid rgba(57,41,42,0.14)", borderRadius: "5px", padding: "12px 15px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "14px" }}>
                  <div style={{ flex: "1 1 auto" }}>
                    <div style={{ fontSize: "14px", lineHeight: 1.45, color: "#39292a" }}>{j.label}</div>
                    <div style={{ fontSize: "12px", lineHeight: 1.5, color: "rgba(57,41,42,0.6)" }}>{j.last}</div>
                  </div>
                  <button type="button" onClick={() => handleTriggerCron(j.key as any)} disabled={cronRunning === j.key} style={{ border: "1px solid rgba(57,41,42,0.3)", background: "transparent", color: "#39292a", borderRadius: "4px", padding: "7px 13px", fontFamily: "'Cormorant Garamond', serif", fontWeight: 600, fontSize: "12.5px", cursor: "pointer", whiteSpace: "nowrap", flexShrink: 0 }}>
                    {cronRunning === j.key ? 'Running...' : 'Run now'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* STATS */}
        <div style={{ border: "1px solid rgba(57,41,42,0.16)", borderRadius: "8px", background: "#fffdfa", padding: "clamp(18px,2.4vw,24px)", marginBottom: "18px" }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: "11px", marginBottom: "14px" }}>
            <span style={{ fontFamily: "'Cormorant Garamond', serif", fontWeight: 600, fontSize: "11px", letterSpacing: "0.14em", color: "rgba(57,41,42,0.4)", fontVariantNumeric: "tabular-nums" }}>06</span>
            <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontWeight: 500, fontSize: "21px", lineHeight: 1.2, margin: 0 }}>And then the numbers</h2>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,170px),1fr))", gap: "12px" }}>
            {stats.map((s: any, idx: number) => (
              <div key={idx} style={{ background: "#fff", border: "1px solid rgba(57,41,42,0.14)", borderRadius: "6px", padding: "15px 17px" }}>
                <div style={{ fontFamily: "'Cormorant Garamond', serif", fontWeight: 500, fontSize: "24px", lineHeight: 1.1, marginBottom: "6px", fontVariantNumeric: "tabular-nums" }}>{s.value}</div>
                <div style={{ fontFamily: "'Cormorant Garamond', serif", fontWeight: 600, fontSize: "10.5px", letterSpacing: "0.12em", textTransform: "uppercase", color: "rgba(57,41,42,0.55)", lineHeight: 1.4 }}>{s.label}</div>
              </div>
            ))}
          </div>
        </div>

        {/* AUDIT LOG */}
        <div style={{ border: "1px solid rgba(57,41,42,0.16)", borderRadius: "8px", background: "#fffdfa", padding: "clamp(18px,2.4vw,24px)" }}>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: "14px", flexWrap: "wrap", marginBottom: "5px" }}>
            <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontWeight: 500, fontSize: "21px", lineHeight: 1.2, margin: 0 }}>Audit log</h2>
            <span style={{ fontSize: "12.5px", color: "rgba(57,41,42,0.55)" }}>Append-only · full history exportable by the Owner</span>
          </div>
          <p style={{ fontSize: "13.5px", lineHeight: 1.6, color: "rgba(57,41,42,0.72)", margin: "0 0 15px", maxWidth: "72ch", textWrap: "pretty" }}>Who, what, what it was before, what it is now, when, and from where.</p>
          <div>
            {audit.map((l: any, idx: number) => (
              <div key={idx} style={{ padding: "13px 0", borderBottom: "1px solid rgba(57,41,42,0.1)", display: "flex", gap: "16px", justifyContent: "space-between", flexWrap: "wrap" }}>
                <div style={{ flex: "1 1 380px" }}>
                  <div style={{ fontSize: "14px", lineHeight: 1.55, marginBottom: "4px" }}><strong style={{ fontWeight: 600 }}>{l.who}</strong> {l.did}</div>
                  <div style={{ fontSize: "12.5px", lineHeight: 1.6, color: "rgba(57,41,42,0.65)" }}>{l.change}</div>
                </div>
                <div style={{ textAlign: "right", fontSize: "12px", lineHeight: 1.6, color: "rgba(57,41,42,0.55)", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                  <div>{l.when}</div>
                  <div>{l.where}</div>
                </div>
              </div>
            ))}
          </div>
        </div>



      </div>
    </>
  );
}
