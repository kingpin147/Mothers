"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { bookEvent, joinEventWaitlist, leaveEventWaitlist, releaseBooking, cancelCheckoutHold, createCommunityEventCheckoutAction } from "@/app/actions/booking";
import { getPublicEventById } from "@/app/actions/events";
import { getAccountData } from "@/app/actions/memberAccount";
import ThemeLoader from "@/components/ThemeLoader";
import { BackArrow } from "@/components/Icons";
import { useLanguage } from "@/components/LanguageProvider";
import {
  PublicEvent,
  Lang,
  BookingSuccessModal,
  WaitlistModal,
  SignedOutMemberModal,
  AdminBookingNoticeModal,
  TopUpModal,
  getEventDisplayTitle,
  getEventDisplayDesc,
  getEventStageDisplay,
  getLanguageLabel,
  EventCardImage,
} from "@/app/events/EventsCalendar";
import { CancelBookingModal } from "@/components/CancelBookingModal";
import { FormattedDescription } from "@/components/RichTextEditor";

export default function EventDetailPage() {
  const params = useParams();
  const eventId = params?.id as string;
  const { data: session, status } = useSession();
  const { language } = useLanguage();

  const [lang, setLang] = useState<Lang>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("site_language") || localStorage.getItem("tm_lang");
      if (saved === "es" || saved === "fr" || saved === "en") return saved as Lang;
    }
    return (language === "es" || language === "fr" || language === "en") ? (language as Lang) : "en";
  });
  const [ev, setEv] = useState<PublicEvent | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [fetchLoading, setFetchLoading] = useState(true);

  // Dialog states
  const [bookingSuccessEvent, setBookingSuccessEvent] = useState<PublicEvent | null>(null);
  const [waitlistSuccess, setWaitlistSuccess] = useState<{ event: PublicEvent; position: number } | null>(null);
  
  const [signedOutEvent, setSignedOutEvent] = useState<PublicEvent | null>(null);
  const [adminNoticeEvent, setAdminNoticeEvent] = useState<PublicEvent | null>(null);
  const [topUpEvent, setTopUpEvent] = useState<PublicEvent | null>(null);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const [memberCredits, setMemberCredits] = useState<number | null>(null);
  const [isAlreadyBooked, setIsAlreadyBooked] = useState(false);
  const [accountLoaded, setAccountLoaded] = useState(false);
  const [userBookingId, setUserBookingId] = useState<string | null>(null);
  const [cancellingBooking, setCancellingBooking] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelToast, setCancelToast] = useState<{ type: 'refunded' | 'lost', message: string, title: string } | null>(null);
  const [isAlreadyWaitlisted, setIsAlreadyWaitlisted] = useState(false);
  const [userWaitlistPos, setUserWaitlistPos] = useState<number | null>(null);
  const [isLive, setIsLive] = useState(false);
  const [launchAt, setLaunchAt] = useState<Date | null>(null);
  const [creditLifeMonths, setCreditLifeMonths] = useState<number>(6);

  useEffect(() => {
    const updateLang = () => {
      const saved = localStorage.getItem("site_language") || localStorage.getItem("tm_lang");
      if (saved === "es" || saved === "fr" || saved === "en") setLang(saved as Lang);
    };
    updateLang();
    window.addEventListener("tm_lang_change", updateLang);
    return () => window.removeEventListener("tm_lang_change", updateLang);
  }, []);

  useEffect(() => {
    if (language === "es" || language === "fr" || language === "en") {
      setLang(language as Lang);
    }
  }, [language]);

  useEffect(() => {
    import("@/app/actions/adminSettings").then(({ getPublicClubSettings }) => {
      getPublicClubSettings().then((s) => {
        if (s.membershipLive) setIsLive(true);
        if (s.creditLifeMonths && s.creditLifeMonths > 0) setCreditLifeMonths(s.creditLifeMonths);
        if (s.expectedLaunch) {
          const d = new Date(s.expectedLaunch);
          if (!isNaN(d.getTime())) setLaunchAt(d);
        }
      }).catch(() => {});
    });
  }, []);

  const loadEvent = useCallback(() => {
    if (!eventId) return;
    setFetchLoading(true);
    getPublicEventById(eventId).then((res) => {
      setFetchLoading(false);
      if (res.success && res.event) {
        setEv(res.event as PublicEvent);
      } else {
        setFetchError(res.error || "Event not found.");
      }
    });
  }, [eventId]);

  useEffect(() => {
    loadEvent();
  }, [loadEvent]);

  useEffect(() => {
    if (session?.user && ev?.id) {
      getAccountData().then((res) => {
        setAccountLoaded(true);
        if (res.success) {
          setMemberCredits(res.credits?.available ?? 0);
          const activeBooking = res.bookings?.find((b: any) => b.eventId === ev.id && b.status !== "released");
          const booked = !!activeBooking;
          setIsAlreadyBooked(booked);
          setUserBookingId(activeBooking?.id || null);
          const waitlisted = res.bookings?.find((b: any) => b.eventId === ev.id && b.status === "waitlisted");
          if (waitlisted) {
            setIsAlreadyWaitlisted(true);
            setUserWaitlistPos(waitlisted.waitlistPosition || 1);
          }

          // Check if returned from top-up / booking payment
          const query = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
          const isTopUpSuccess = query?.get("topup_success") === "true";
          const isBookingSuccess = query?.get("booking_success") === "true";
          const isCheckoutCancelled = query?.get("checkout_cancelled") === "true";

          if (isCheckoutCancelled) {
            cancelCheckoutHold(ev.id);
            window.history.replaceState({}, "", `/events/${eventId}`);
          }

          if (isBookingSuccess || (isTopUpSuccess && booked)) {
            setTopUpEvent(null);
            setBookingSuccessEvent(ev);
            window.history.replaceState({}, "", `/events/${eventId}`);
          }
        }
      });
    } else if (status === "unauthenticated") {
      setAccountLoaded(true);
    }
  }, [session, ev?.id, status, eventId]);

  const isMember = (session?.user as any)?.role === "member" && !!(session?.user as any)?.memberId;
  const isAdmin = ["owner", "manager", "super_admin", "host"].includes((session?.user as any)?.role);

  const handleReleaseBooking = async () => {
    if (!userBookingId || !ev) return;
    setCancellingBooking(true);
    try {
      const res = await releaseBooking(userBookingId);
      if (res.success) {
        setIsAlreadyBooked(false);
        setUserBookingId(null);
        setShowCancelModal(false);
        
        const isFree = ev.creditCost === 0 || !!ev.isFreeWalk;
        const viewerCost = isFree ? 0 : (ev.creditCost ?? 0);
        
        const win = ev.cancellationWindowHours ?? 24;
        const isInsideWindow = new Date() > new Date(new Date(ev.startsAt).getTime() - win * 3600000);
        
        if (isFree || viewerCost === 0) {
           setCancelToast({ type: 'refunded', title: lang === "en" ? "Your place is cancelled" : "Tu plaza está cancelada", message: lang === "en" ? "Nothing to refund." : "Nada que reembolsar." });
        } else if (isInsideWindow) {
           setCancelToast({ type: 'lost', title: lang === "en" ? "Your place is cancelled" : "Tu plaza está cancelada", message: lang === "en" ? `Your ${viewerCost} credits were not refunded because you cancelled inside the ${win}-hour window. If someone takes your place, we will add them back and email you.` : `Tus ${viewerCost} créditos no fueron reembolsados porque cancelaste dentro del plazo de ${win} horas. Si alguien ocupa tu lugar, te los devolveremos y te enviaremos un correo.` });
        } else {
           setCancelToast({ type: 'refunded', title: lang === "en" ? "Your place is cancelled" : "Tu plaza está cancelada", message: lang === "en" ? `${viewerCost} credits are back in your wallet.` : `${viewerCost} créditos han vuelto a tu monedero.` });
        }
        
        loadEvent();
        getAccountData().then((r) => {
          if (r.success) setMemberCredits(r.credits?.available ?? 0);
        });
      }
    } catch (e) {
      console.error(e);
    } finally {
      setCancellingBooking(false);
    }
  };

  const currentCreditBalance = memberCredits ?? 0;

  // Handle URL intent triggers only AFTER account data is confirmed loaded
  useEffect(() => {
    if (typeof window !== "undefined" && ev && status !== "loading" && accountLoaded) {
      const query = new URLSearchParams(window.location.search);
      const isBookingSuccess = query.get("booking_success") === "true";
      const isTopUpSuccess = query.get("topup_success") === "true";
      const isActionBook = query.get("action") === "book";

      if (isBookingSuccess || isAlreadyBooked) {
        if (isBookingSuccess || isTopUpSuccess) {
          setTopUpEvent(null);
          setBookingSuccessEvent(ev);
          window.history.replaceState({}, "", `/events/${eventId}`);
        }
      } else if (isTopUpSuccess) {
        // User completed Stripe checkout for top-up credits. Auto-book directly!
        window.history.replaceState({}, "", `/events/${eventId}`);
        setTopUpEvent(null);
        bookEvent(ev.id).then((res) => {
          if (res.success || res.error === "ALREADY_BOOKED") {
            setIsAlreadyBooked(true);
            setBookingSuccessEvent(ev);
          } else {
            // Give webhook a moment in case it was running concurrently
            setTimeout(() => {
              getAccountData().then((retryRes) => {
                const retryBooking = retryRes.bookings?.find((b: any) => b.eventId === ev.id && b.status !== "released");
                if (retryBooking) {
                  setIsAlreadyBooked(true);
                  setBookingSuccessEvent(ev);
                }
              });
            }, 1000);
          }
        });
      } else if (isActionBook) {
        window.history.replaceState({}, "", `/events/${eventId}`);
        if (isAdmin) {
          setAdminNoticeEvent(ev);
        } else if (!isMember) {
          setSignedOutEvent(ev);
        } else {
          handleMemberBook(ev);
        }
      }
    }
  }, [ev, isMember, isAdmin, status, eventId, isAlreadyBooked, accountLoaded]);

  // Watchdog: If user is already booked, ensure topUpEvent modal is NEVER shown
  useEffect(() => {
    if (isAlreadyBooked && topUpEvent) {
      setTopUpEvent(null);
    }
  }, [isAlreadyBooked, topUpEvent]);

  const handleMemberBook = async (targetEv: PublicEvent) => {
    // If it is a paid community event, direct to Stripe Connect checkout (N-01 / §11)
    if (targetEv.communityId && (targetEv.priceCents ?? 0) > 0) {
      setActionLoading(true);
      setBookingError(null);
      try {
        const res = await createCommunityEventCheckoutAction(targetEv.id);
        if (res.success && res.url) {
          window.location.href = res.url;
          return;
        } else {
          if (res.error === "COMMUNITY_NOT_STRIPE_CONNECTED") {
            setBookingError(
              lang === "fr"
                ? "Cet organisateur n'a pas encore configuré les paiements par carte. Revenez bientôt."
                : lang === "es"
                ? "Esta comunidad aún no ha configurado los pagos con tarjeta. Vuelve a intentarlo pronto."
                : "This community has not set up card payments yet. Please check back soon."
            );
          } else {
            setBookingError(res.error || (lang === "en" ? "Payment failed." : "Error en el pago."));
          }
          return;
        }
      } catch (err: any) {
        setBookingError(err?.message || "Failed to initialize card checkout.");
        return;
      } finally {
        setActionLoading(false);
      }
    }

    const viewerCost = targetEv.creditCost ?? 0;
    const isFree = viewerCost === 0 || !!targetEv.isFreeWalk;

    // Check credits if not free event - BLOCKER: must check BEFORE booking attempt
    if (!isFree && currentCreditBalance < viewerCost) {
      setTopUpEvent(targetEv);
      return;
    }

    setActionLoading(true);
    setBookingError(null);
    try {
      const res = await bookEvent(targetEv.id);
      if (res.success) {
        if (!isFree) {
          setMemberCredits((prev) => Math.max(0, (prev ?? viewerCost) - viewerCost));
        }
        setIsAlreadyBooked(true);
        setBookingSuccessEvent(targetEv);

        if (typeof window !== "undefined") {
          sessionStorage.setItem("tm_first_booking_done", "1");
          window.dispatchEvent(new Event("tm_first_booking_done"));
        }
      } else {
        if (res.error === "ALREADY_BOOKED") {
          setIsAlreadyBooked(true);
          setBookingSuccessEvent(targetEv);
        } else if (res.error === "INSUFFICIENT_CREDITS") {
          setTopUpEvent(targetEv);
        } else if (res.error === "MEMBER_CAPACITY_FULL") {
          handleMemberWaitlist(targetEv);
        } else {
          setBookingError(
            res.error || (lang === "en" ? "Booking failed." : "Error en la reserva.")
          );
        }
      }
    } catch (err: any) {
      const msg = err?.message || "";
      if (msg.includes("Server Action") || msg.includes("failed to fetch") || msg.includes("Failed to fetch")) {
        setBookingError(
          lang === "en"
            ? "The site has updated in the background. Please refresh the page and try again."
            : "El sitio se ha actualizado. Por favor recarga la página e inténtalo de nuevo."
        );
      } else {
        setBookingError(err?.message || (lang === "en" ? "Something went wrong." : "Algo falló."));
      }
    } finally {
      setActionLoading(false);
    }
  };

  const handleLeaveWaitlist = async (targetEv: PublicEvent) => {
    setActionLoading(true);
    setBookingError(null);
    try {
      const res = await leaveEventWaitlist(targetEv.id);
      if (res.success) {
        setIsAlreadyWaitlisted(false);
        setUserWaitlistPos(null);
      } else {
        setBookingError(res.error || (lang === "en" ? "Could not leave waitlist." : "No se pudo salir de la lista de espera."));
      }
    } catch {
      setBookingError(lang === "en" ? "Something went wrong." : "Algo falló.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleMemberWaitlist = async (targetEv: PublicEvent) => {
    setActionLoading(true);
    setBookingError(null);
    try {
      const res = await joinEventWaitlist(targetEv.id);
      if (res.success) {
        setIsAlreadyWaitlisted(true);
        setUserWaitlistPos(res.position || 1);
        setWaitlistSuccess({ event: targetEv, position: res.position || 1 });
      } else {
        setBookingError(res.error || (lang === "en" ? "Could not join waitlist." : "No se pudo unir a la lista de espera."));
      }
    } catch {
      setBookingError(lang === "en" ? "Something went wrong." : "Algo falló.");
    } finally {
      setActionLoading(false);
    }
  };

  if (fetchLoading) {
    return (
      <ThemeLoader fullPage text={lang === "en" ? "Loading event…" : "Cargando evento…"} size="large" />
    );
  }

  if (fetchError || !ev) {
    return (
      <div style={{ maxWidth: "640px", margin: "80px auto", padding: "32px", textAlign: "center" }}>
        <h2 style={{ fontFamily: "var(--font-heading)", fontSize: "28px", color: "var(--color-accent)", marginBottom: "12px" }}>
          {lang === "en" ? "Event not found" : "Evento no encontrado"}
        </h2>
        <p style={{ fontSize: "14.5px", color: "var(--color-text-muted)", marginBottom: "24px" }}>
          {fetchError || (lang === "en" ? "This event doesn't exist or is no longer available." : "Este evento no existe o ya no está disponible.")}
        </p>
        <Link href="/events" style={{ backgroundColor: "var(--color-accent)", color: "#f8efe2", padding: "12px 24px", borderRadius: "4px", fontFamily: "var(--font-heading)", fontWeight: 600, fontSize: "14px", textDecoration: "none", display: "inline-flex", alignItems: "center" }}>
          <BackArrow /> {lang === "en" ? "Back to Events" : "Volver a Eventos"}
        </Link>
      </div>
    );
  }

  const displayTitle = getEventDisplayTitle(ev, lang);
  const displayDesc = getEventDisplayDesc(ev, lang);
  const viewerCost = ev.creditCost ?? 0;
  const isFree = viewerCost === 0 || !!ev.isFreeWalk;
  const isCapped = !!ev.capacityTotal && ev.capacityTotal > 0;
  const isOpenList = !isCapped;
  const isFull = isCapped && ((ev.capacityRemaining ?? 1) <= 0 || ev.isFull);
  const isGathering = (ev.status === "pending" || ev.status === "published_pending") && (ev.minToConfirm ?? 0) > 0;

  const statusLabel = {
    confirmed: { en: "Confirmed", es: "Confirmado", color: "#285430", bg: "#e8f1e9" },
    published_pending: { en: "To be confirmed", es: "Por confirmar", color: "#a4761f", bg: "#fff3e4" },
    pending: { en: "To be confirmed", es: "Por confirmar", color: "#a4761f", bg: "#fff3e4" },
    cancelled: { en: "Cancelled", es: "Cancelado", color: "#993842", bg: "#fbf1f1" },
    completed: { en: "Past Event", es: "Evento Pasado", color: "#606e76", bg: "#e9eaea" },
  }[ev.status] || { en: ev.status, es: ev.status, color: "#606e76", bg: "#f0f0f0" };

  return (
    <div style={{ backgroundColor: "#fdf8f2", minHeight: "100vh", fontFamily: "'Lora', Georgia, serif", color: "#39292a" }}>
      {cancelToast && (
        <div style={{ maxWidth: "1160px", margin: "24px auto 0", padding: "0 clamp(20px, 5vw, 64px)" }}>
          <div style={{ padding: "16px", backgroundColor: cancelToast.type === 'refunded' ? "#e8f1e9" : "#fbf1f1", color: "#39292a", borderRadius: "8px", position: "relative" }}>
            <button onClick={() => setCancelToast(null)} style={{ position: "absolute", top: "16px", right: "16px", background: "none", border: "none", cursor: "pointer", color: "rgba(57,41,42,0.6)" }}>✕</button>
            <div style={{ fontWeight: 600, marginBottom: "4px" }}>{cancelToast.title}</div>
            <div style={{ fontSize: "14.5px" }}>{cancelToast.message}</div>
          </div>
        </div>
      )}
      {/* ─── BREADCRUMB / BACK LINK ─── */}
      <section style={{ maxWidth: "1160px", margin: "0 auto", padding: "clamp(26px, 4vw, 44px) clamp(20px, 5vw, 64px) 0" }}>
        <Link
          href="/events"
          style={{
            fontSize: "14px",
            display: "inline-flex",
            alignItems: "center",
            gap: "8px",
            color: "var(--color-accent)",
            textDecoration: "none",
          }}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" width="14" height="14">
            <path d="M19 12H5M11 18l-6-6 6-6" />
          </svg>
          {lang === "fr" ? "Tous les événements" : lang === "es" ? "Todos los eventos" : "All events"}
        </Link>
      </section>

      {/* ─── TWO COLUMN MAIN SECTION ─── */}
      <section
        style={{
          maxWidth: "1160px",
          margin: "0 auto",
          padding: "clamp(18px, 3vw, 30px) clamp(12px, 4vw, 48px) clamp(40px, 5vw, 70px)",
          display: "flex",
          flexWrap: "wrap",
          gap: "clamp(24px, 4vw, 48px)",
          alignItems: "flex-start",
          width: "100%",
          boxSizing: "border-box",
        }}
      >
        {/* Left Column: Event details & content */}
        <div style={{ flex: "1 1 420px", minWidth: 0, width: "100%", maxWidth: "100%" }}>
          {/* Photo Slot */}
          <div style={{ background: "#ecdcd0", padding: "7px", borderRadius: "6px", marginBottom: "26px" }}>
            <div
              style={{
                border: "1px solid rgba(57, 41, 42, 0.18)",
                borderRadius: "3px",
                overflow: "hidden",
                height: "340px",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: "#ecdcd0",
                position: "relative",
              }}
            >
              <EventCardImage
                imageUrl={ev.imageUrl}
                imageId={ev.imageId}
                title={displayTitle}
                lang={lang}
              />
            </div>
          </div>

          {/* Category & Kids Badge Row */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", alignItems: "center", marginBottom: "14px" }}>
            {ev.categoryName ? (
              <span
                style={{
                  fontSize: "11px",
                  letterSpacing: "0.04em",
                  color: "var(--color-accent)",
                  border: "1px solid rgba(123, 31, 44, 0.35)",
                  borderRadius: "10px",
                  padding: "3px 10px",
                }}
              >
                {ev.categoryName}
              </span>
            ) : null}
            <span style={{ fontSize: "12.5px", color: "rgba(57, 41, 42, 0.72)" }}>
              {ev.audienceType === "mothers_only" || ev.audienceType === "moms_only"
                ? (lang === "en" ? "Mothers only" : lang === "es" ? "Solo madres" : "Mères seulement")
                : (lang === "en" ? "Children welcome" : lang === "es" ? "Peques bienvenidos" : "Enfants bienvenus")}
            </span>
            <span style={{ fontSize: "12.5px", color: "rgba(57, 41, 42, 0.72)", display: "inline-flex", alignItems: "center", gap: "5px" }}>
              <span>·</span>
              <span>{getEventStageDisplay(ev, lang).displayLabel}</span>
            </span>
          </div>

          {/* Title */}
          <h1
            style={{
              fontFamily: "'Cormorant Garamond', serif",
              fontWeight: 400,
              fontSize: "clamp(30px, 4vw, 46px)",
              lineHeight: 1.1,
              margin: "0 0 18px",
              textWrap: "pretty",
            }}
          >
            {displayTitle}
          </h1>

          {/* Description */}
          {displayDesc && (
            <FormattedDescription content={displayDesc} />
          )}

          {/* 4-Grid Meta: When, Where, Spoken, Hosted with */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))",
              gap: "18px",
              borderTop: "1px solid rgba(57, 41, 42, 0.16)",
              paddingTop: "22px",
            }}
          >
            <div>
              <div style={{ fontSize: "11.5px", letterSpacing: "0.1em", textTransform: "uppercase", color: "rgba(57, 41, 42, 0.72)", marginBottom: "6px" }}>
                {lang === "fr" ? "Quand" : lang === "es" ? "Cuándo" : "When"}
              </div>
              <div style={{ fontSize: "15px", lineHeight: 1.5 }}>
                <div style={{ fontWeight: 600, color: "#39292a" }}>
                  {ev.dateStr || new Date(ev.startsAt).toLocaleDateString(lang === "fr" ? "fr-FR" : lang === "es" ? "es-ES" : "en-GB", { weekday: "long", day: "numeric", month: "short", timeZone: "Europe/Madrid" })}
                </div>
                {ev.timeStr && (
                  <div style={{ fontSize: "13.5px", color: "rgba(57, 41, 42, 0.72)", marginTop: "2px" }}>
                    {ev.timeStr}
                  </div>
                )}
              </div>
            </div>

            {(ev.venueName || ev.neighbourhood) ? (
              <div>
                <div style={{ fontSize: "11.5px", letterSpacing: "0.1em", textTransform: "uppercase", color: "rgba(57, 41, 42, 0.72)", marginBottom: "6px" }}>
                  {lang === "fr" ? "Où" : lang === "es" ? "Dónde" : "Where"}
                </div>
                <div style={{ fontSize: "15px", lineHeight: 1.5 }}>
                  {ev.venueName && ev.venueName !== "To be confirmed" ? (
                    <div>
                      {!ev.isOnline && ev.googleMapsUrl ? (
                        <a
                          href={ev.googleMapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={lang === "fr" ? "Ouvrir dans Google Maps" : lang === "es" ? "Abrir en Google Maps" : "Open in Google Maps"}
                          style={{
                            fontWeight: 600,
                            color: "#39292a",
                            textDecoration: "underline",
                            textDecorationColor: "rgba(57, 41, 42, 0.4)",
                            textUnderlineOffset: "3px",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "4px",
                            transition: "color 0.15s ease",
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.color = "var(--color-accent)";
                            e.currentTarget.style.textDecorationColor = "var(--color-accent)";
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.color = "#39292a";
                            e.currentTarget.style.textDecorationColor = "rgba(57, 41, 42, 0.4)";
                          }}
                        >
                          {ev.venueName} ↗
                        </a>
                      ) : (
                        <div style={{ fontWeight: 600, color: "#39292a" }}>{ev.venueName}</div>
                      )}
                      {ev.neighbourhood && ev.neighbourhood !== "To be confirmed" && (
                        <div style={{ fontSize: "13.5px", color: "rgba(57, 41, 42, 0.7)", marginTop: "2px" }}>
                          {ev.neighbourhood}
                        </div>
                      )}
                    </div>
                  ) : ev.neighbourhood === "To be confirmed" || ev.venueName === "To be confirmed" ? (
                    lang === "es" ? "Lugar por confirmar" : lang === "fr" ? "Lieu à confirmer" : "Location to be confirmed"
                  ) : (
                    ev.neighbourhood
                  )}
                </div>
              </div>
            ) : null}

            {ev.languages && ev.languages.length > 0 ? (
              <div>
                <div style={{ fontSize: "11.5px", letterSpacing: "0.1em", textTransform: "uppercase", color: "rgba(57, 41, 42, 0.72)", marginBottom: "6px" }}>
                  {lang === "fr" ? "Langues parlées" : lang === "es" ? "Idioma" : "Spoken"}
                </div>
                <div style={{ fontSize: "15px", lineHeight: 1.5 }}>
                  {ev.languages.map((l) => getLanguageLabel(l, lang)).join(" · ")}
                </div>
              </div>
            ) : null}

            {[ (ev as any).hostPersonName, ev.partnerName ].filter(Boolean).length > 0 ? (
              <div>
                <div style={{ fontSize: "11.5px", letterSpacing: "0.1em", textTransform: "uppercase", color: "rgba(57, 41, 42, 0.72)", marginBottom: "6px" }}>
                  {lang === "fr" ? "En collaboration avec" : lang === "es" ? "Colaborador" : "Hosted with"}
                </div>
                <div style={{ fontSize: "15px", lineHeight: 1.5 }}>
                  {[ (ev as any).hostPersonName, ev.partnerName ].filter(Boolean).join(" · ")}
                </div>
              </div>
            ) : null}

            {!ev.isOnline && ev.googleMapsUrl ? (
              <div>
                <div style={{ fontSize: "11.5px", letterSpacing: "0.1em", textTransform: "uppercase", color: "rgba(57, 41, 42, 0.72)", marginBottom: "6px" }}>
                  {lang === "fr" ? "Carte" : lang === "es" ? "Mapa" : "Map"}
                </div>
                <div style={{ fontSize: "15px", lineHeight: 1.5 }}>
                  <a
                    href={ev.googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={lang === "fr" ? "Ouvrir dans Google Maps" : lang === "es" ? "Abrir en Google Maps" : "Open in Google Maps"}
                    style={{
                      color: "var(--color-accent)",
                      fontWeight: 600,
                      textDecoration: "underline",
                      textUnderlineOffset: "3px",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "6px",
                    }}
                  >
                    <span>📍</span> {lang === "fr" ? "Ouvrir dans Google Maps" : lang === "es" ? "Abrir en Google Maps" : "Open in Google Maps"}
                  </a>
                </div>
              </div>
            ) : null}
          </div>

          {/* Meeting Point Section */}
          <div style={{ borderTop: "1px solid rgba(57, 41, 42, 0.16)", marginTop: "22px", paddingTop: "22px" }}>
            <div style={{ fontSize: "11.5px", letterSpacing: "0.1em", textTransform: "uppercase", color: "rgba(57, 41, 42, 0.72)", marginBottom: "8px" }}>
              {lang === "fr" ? "Point de rendez-vous" : lang === "es" ? "Punto de encuentro" : "Meeting point"}
            </div>
            <div style={{ fontSize: "15px", lineHeight: 1.6, color: isAlreadyBooked ? "#39292a" : "rgba(57, 41, 42, 0.72)", margin: 0, maxWidth: "60ch" }}>
              {ev.neighbourhood === "To be confirmed" ? (
                <p style={{ margin: 0 }}>
                  {lang === "es"
                    ? "Estamos confirmando el lugar. Todas las inscritas recibirán un email con la zona y el punto de encuentro en cuanto se defina."
                    : lang === "fr"
                    ? "Nous confirmons le lieu. Toutes les inscrites recevront un email avec la zone et le point de rendez-vous dès qu'il sera défini."
                    : "We are confirming the location. Everyone booked gets an email with the area and the meeting point as soon as it is set."}
                </p>
              ) : isAlreadyBooked ? (
                <div>
                  <div style={{ fontWeight: 600, color: "#39292a", marginBottom: "4px" }}>
                    {ev.meetingPoint || ev.meetingPointNote || ev.venueAddress || ev.venueName || (lang === "fr" ? "Les détails du point de rendez-vous seront envoyés par e-mail." : lang === "es" ? "Los detalles del punto de encuentro se enviarán por email." : "Meeting point details will be sent via email.")}
                  </div>
                  {!ev.isOnline && ev.googleMapsUrl && (
                    <a
                      href={ev.googleMapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "5px",
                        fontSize: "13.5px",
                        color: "var(--color-accent)",
                        textDecoration: "underline",
                        textUnderlineOffset: "3px",
                        fontWeight: 600,
                        marginTop: "4px",
                      }}
                    >
                      {lang === "fr" ? "Ouvrir dans Google Maps ↗" : lang === "es" ? "Abrir en Google Maps ↗" : "Open in Google Maps ↗"}
                    </a>
                  )}
                </div>
              ) : (
                <p style={{ margin: 0 }}>
                  {lang === "fr"
                    ? `L'adresse exacte est envoyée lors de la réservation.${ev.neighbourhood ? ` ${ev.neighbourhood}, près des transports en commun.` : ""}`
                    : lang === "es"
                    ? `La dirección exacta se envía al reservar.${ev.neighbourhood ? ` ${ev.neighbourhood}, cerca del transporte público.` : ""}`
                    : `The exact address is sent when you book.${ev.neighbourhood ? ` ${ev.neighbourhood}, near public transport.` : ""}`}
                </p>
              )}
            </div>
          </div>

          {/* Before You Book Section */}
          <div style={{ borderTop: "1px solid rgba(57, 41, 42, 0.16)", marginTop: "22px", paddingTop: "22px" }}>
            <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontWeight: 600, fontSize: "21px", margin: "0 0 12px" }}>
              {lang === "fr" ? "Avant de réserver" : lang === "es" ? "Antes de reservar" : "Before you book"}
            </h2>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px", fontSize: "14.5px", lineHeight: 1.6, color: "rgba(57, 41, 42, 0.7)", maxWidth: "64ch" }}>
              <p style={{ margin: 0 }}>
                <strong style={{ fontWeight: 600, color: "#39292a" }}>
                  {lang === "fr" ? "Annulation : " : lang === "es" ? "Cancelación: " : "Cancellation: "}
                </strong>
                {(() => {
                  const win = (ev as any).cancellationWindowHours ?? 24;
                  if (win === 0) {
                    return lang === "fr"
                      ? "Annulation gratuite à tout moment."
                      : lang === "es"
                      ? "Cancelación gratuita en cualquier momento."
                      : "Free cancellation any time.";
                  }
                  if (win % 24 === 0 && win >= 48) {
                    const days = win / 24;
                    return lang === "fr"
                      ? `Annulation gratuite jusqu'à ${days} jours avant (${win}h).`
                      : lang === "es"
                      ? `Cancelación gratuita hasta ${days} días antes (${win} h).`
                      : `Free cancellation up to ${days} days before (${win}h).`;
                  }
                  return lang === "fr"
                    ? `Annulation gratuite jusqu'à ${win} heures avant.`
                    : lang === "es"
                    ? `Cancelación gratuita hasta ${win} horas antes.`
                    : `Free cancellation up to ${win} hours before.`;
                })()}
              </p>
              {(ev.minToConfirm ?? 0) > 0 && (
                <p style={{ margin: 0 }}>
                  {lang === "fr"
                    ? `Cet événement réunit ${ev.minToConfirm} mères avant d'être confirmé. Les crédits ne sont prélevés que s'il a lieu.`
                    : lang === "es"
                    ? `Este evento reúne a ${ev.minToConfirm} madres para confirmarse. Los créditos solo se descuentan si se realiza.`
                    : `This event gathers ${ev.minToConfirm} mothers before it is confirmed. Credits are only taken if it goes ahead.`}
                </p>
              )}
              <p style={{ margin: 0 }}>
                {ev.membersOnly
                  ? (lang === "fr"
                    ? "Cet événement est exclusivement réservé aux membres. Vous réservez pour vous-même, et votre place est assurée dès confirmation."
                    : lang === "es"
                    ? "Este evento es exclusivo para socias. Reservas para ti y la plaza es tuya en cuanto se confirma."
                    : "This event is exclusively for members. You book for yourself, and the place is yours the moment it is confirmed.")
                  : isLive
                    ? (lang === "fr"
                      ? "Cet événement est ouvert aux membres et non-membres. Vous réservez pour vous-même, et votre place est assurée dès confirmation."
                      : lang === "es"
                      ? "Este evento está abierto a socias y no socias. Reservas para ti y la plaza es tuya en cuanto se confirma."
                      : "This event is open to members and non-members. You book for yourself, and the place is yours the moment it is confirmed.")
                    : (lang === "fr"
                      ? "Avant le lancement officiel de l'adhésion, cet événement est ouvert à toutes les mères, membres ou non. Vous réservez pour vous-même, et votre place est assurée dès confirmation."
                      : lang === "es"
                      ? "Antes del lanzamiento de la membresía, este evento está abierto a todas las madres, socias o no. Reservas para ti y la plaza es tuya en cuanto se confirma."
                      : "Before membership launch, this event is open to every mother, member or not. You book for yourself, and the place is yours the moment it is confirmed.")}
              </p>
            </div>
          </div>
        </div>

        {/* Right Column: Sticky Booking Sidebar */}
        <aside style={{ flex: "1 1 300px", minWidth: 0, width: "100%", maxWidth: "100%", position: "sticky", top: "90px" }}>
          <div style={{ border: "1px solid rgba(57, 41, 42, 0.2)", borderRadius: "8px", background: "#ffffff", padding: "24px" }}>
            {/* Price Row */}
            {(() => {
              const cost = isFree ? 0 : viewerCost;
              return (
                <>
                  <div style={{ display: "flex", alignItems: "baseline", gap: "8px", marginBottom: "6px" }}>
                    <span style={{ fontFamily: "'Cormorant Garamond', serif", fontWeight: 400, fontSize: "44px", lineHeight: 1, fontFeatureSettings: "'tnum'" }}>
                      {cost === 0 ? (lang === "fr" ? "Gratuit" : lang === "es" ? "Gratis" : "Free") : cost}
                    </span>
                    {cost > 0 && (
                      <span style={{ fontSize: "14px", color: "rgba(57, 41, 42, 0.72)" }}>
                        {cost === 1
                          ? (lang === "fr" ? "crédit" : lang === "es" ? "crédito" : "credit")
                          : (lang === "fr" ? "crédits" : lang === "es" ? "créditos" : "credits")}
                      </span>
                    )}
                  </div>
                  
                  {cost > 0 && (
                    <div style={{ fontSize: "13px", color: "rgba(57, 41, 42, 0.72)", marginBottom: "18px" }}>
                      {(() => {
                        const m = creditLifeMonths;
                        const en = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
                        const es = ["", "un", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce"];
                        const fr = ["", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze"];
                        const word = (lang === "fr" ? fr : lang === "es" ? es : en)[m] || String(m);
                        return lang === "fr"
                          ? `Les crédits sont valables ${word} ${m === 1 ? "mois" : "mois"}.`
                          : lang === "es"
                          ? `Los créditos duran ${word} ${m === 1 ? "mes" : "meses"}.`
                          : `Credits last ${word} ${m === 1 ? "month" : "months"}.`;
                      })()}
                    </div>
                  )}
                </>
              );
            })()}

            {/* Status Line */}
            <div style={{ fontSize: "13px", color: "#456f04", borderTop: "1px solid rgba(57, 41, 42, 0.12)", paddingTop: "14px", marginBottom: "6px" }}>
              {isOpenList
                ? (lang === "fr" ? "Liste ouverte — sans limite de places" : lang === "es" ? "Lista abierta — sin límite de plazas" : "Open list — no limit on places")
                : isFull
                ? (lang === "fr" ? "Complet" : lang === "es" ? "Completo" : "Full")
                : (() => {
                    const left = ev.capacityRemaining ?? ev.capacityTotal ?? 0;
                    const total = ev.capacityTotal;
                    if (total) {
                      return lang === "fr"
                        ? `Il reste ${left} places sur ${total}`
                        : lang === "es"
                        ? `Quedan ${left} de ${total} plazas`
                        : `${left} of ${total} places left`;
                    }
                    return lang === "fr"
                      ? `Il reste ${left} places`
                      : lang === "es"
                      ? `Quedan ${left} plazas`
                      : `${left} places left`;
                  })()}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "7px", fontSize: "12.5px", color: "rgba(57, 41, 42, 0.74)", marginBottom: "14px" }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" width="13" height="13" style={{ flex: "none" }}>
                <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                <path d="M3 3v5h5" />
              </svg>
              {(() => {
                const win = (ev as any).cancellationWindowHours ?? 24;
                const cost = isFree ? 0 : viewerCost;
                if (cost === 0) {
                  return lang === "fr" ? "Gratuit — aucun crédit à rembourser" : lang === "es" ? "Gratis — sin créditos que devolver" : "Free — no credits to refund";
                }
                if (win === 0) return lang === "fr" ? "Annulation à tout moment" : lang === "es" ? "Cancela en cualquier momento" : "Cancel any time";
                if (win % 24 === 0 && win >= 48) {
                  const days = win / 24;
                  return lang === "fr"
                    ? `Annulation gratuite jusqu'à ${days} jours avant`
                    : lang === "es"
                    ? `Cancelación gratuita hasta ${days} días antes`
                    : `Free cancellation up to ${days} days before`;
                }
                return lang === "fr" ? `Annulation gratuite jusqu'à ${win}h avant` : lang === "es" ? `Cancelación gratuita hasta ${win}h antes` : `Free cancellation up to ${win}h before`;
              })()}
            </div>

            {/* Main Booking Button */}
            {(() => {
              const nowMs = Date.now();
              const startMs = ev ? new Date(ev.startsAt).getTime() : 0;
              const endMs = ev?.endsAt ? new Date(ev.endsAt).getTime() : startMs + 2 * 3600 * 1000;
              const cutoffHours = ev ? ((ev as any).bookingCutoffHours ?? 3) : 3;
              const cutoffMs = startMs - cutoffHours * 3600 * 1000;

              const isHappeningNow = nowMs >= startMs && nowMs < endMs;
              const isClosed = nowMs >= cutoffMs && nowMs < startMs;
              const isToday = ev ? (new Date().toDateString() === new Date(ev.startsAt).toDateString()) : false;
              const closesAtStr = new Date(cutoffMs).toLocaleTimeString(lang === "es" ? "es-ES" : lang === "fr" ? "fr-FR" : "en-GB", { hour: "2-digit", minute: "2-digit" });

              if (isMember) {
                if (isAlreadyBooked) {
                  return (
                    <Link
                      href="/account"
                      style={{
                        display: "block",
                        width: "100%",
                        boxSizing: "border-box",
                        textAlign: "center",
                        border: "1px solid rgba(86, 139, 5, 0.4)",
                        backgroundColor: "rgba(86, 139, 5, 0.1)",
                        color: "#456f04",
                        borderRadius: "4px",
                        padding: "13px 16px",
                        fontFamily: "'Cormorant Garamond', serif",
                        fontWeight: 600,
                        fontSize: "15.5px",
                        textDecoration: "none",
                      }}
                    >
                      {isOpenList
                        ? (lang === "fr" ? "Vous êtes sur la liste — voir mon compte" : lang === "es" ? "Estás en la lista — ver mi cuenta" : "You're on the list — see your account")
                        : (lang === "fr" ? "Réservée — voir mon compte" : lang === "es" ? "Reservada — ver mi cuenta" : "Booked — see your account")}
                    </Link>
                  );
                }

                if (isHappeningNow) {
                  return (
                    <button
                      type="button"
                      disabled
                      style={{
                        width: "100%",
                        border: "1px solid #7b1f2c",
                        backgroundColor: "var(--color-accent)",
                        color: "#fdf8f2",
                        borderRadius: "4px",
                        padding: "13px 16px",
                        fontFamily: "'Cormorant Garamond', serif",
                        fontWeight: 600,
                        fontSize: "15.5px",
                        cursor: "default",
                      }}
                    >
                      {lang === "fr" ? "En ce moment" : lang === "es" ? "En curso" : "Happening now"}
                    </button>
                  );
                }

                if (isClosed) {
                  return (
                    <button
                      type="button"
                      disabled
                      style={{
                        width: "100%",
                        border: "1px solid rgba(57, 41, 42, 0.2)",
                        backgroundColor: "#e8e5e0",
                        color: "rgba(57, 41, 42, 0.5)",
                        borderRadius: "4px",
                        padding: "13px 16px",
                        fontFamily: "'Cormorant Garamond', serif",
                        fontWeight: 600,
                        fontSize: "15.5px",
                        cursor: "not-allowed",
                      }}
                    >
                      {lang === "fr" ? "Inscriptions closes" : lang === "es" ? "Inscripción cerrada" : "Booking closed"}
                    </button>
                  );
                }

                if ((ev as any).planOnly && !isMember) {
                  return (
                    <Link
                      href="/membership"
                      style={{
                        display: "block",
                        width: "100%",
                        boxSizing: "border-box",
                        textAlign: "center",
                        border: "1px solid #7b1f2c",
                        backgroundColor: "var(--color-accent)",
                        color: "#fdf8f2",
                        borderRadius: "4px",
                        padding: "13px 16px",
                        fontFamily: "'Cormorant Garamond', serif",
                        fontWeight: 600,
                        fontSize: "15.5px",
                        textDecoration: "none",
                      }}
                    >
                      {lang === "fr" ? "Membres seulement — rejoindre le club pour réserver" : lang === "es" ? "Solo socias — únete al plan para reservar" : "Members only — join the plan to book"}
                    </Link>
                  );
                }

                if (isAlreadyWaitlisted) {
                  return (
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => handleLeaveWaitlist(ev)}
                      style={{
                        width: "100%",
                        border: "1px solid rgba(138, 97, 22, 0.4)",
                        backgroundColor: "#fbf3e4",
                        color: "#8a6116",
                        borderRadius: "4px",
                        padding: "13px 16px",
                        fontFamily: "'Cormorant Garamond', serif",
                        fontWeight: 600,
                        fontSize: "15.5px",
                        cursor: actionLoading ? "wait" : "pointer",
                      }}
                      title={lang === "fr" ? "Cliquer pour quitter la liste d'attente" : lang === "es" ? "Haz clic para salir de la lista" : "Click to leave waitlist"}
                    >
                      {actionLoading
                        ? (lang === "fr" ? "Sortie..." : lang === "es" ? "Saliendo..." : "Leaving…")
                        : (lang === "fr"
                        ? `Sur liste d'attente · #${userWaitlistPos ?? 1} — quitter`
                        : lang === "es"
                        ? `En lista de espera · #${userWaitlistPos ?? 1} — salir`
                        : `On the waitlist · #${userWaitlistPos ?? 1} — leave`)}
                    </button>
                  );
                }

                if (isFull) {
                  return (
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => handleMemberWaitlist(ev)}
                      style={{
                        width: "100%",
                        border: "1px solid #7b1f2c",
                        background: "transparent",
                        color: "var(--color-accent)",
                        borderRadius: "4px",
                        padding: "13px 16px",
                        fontFamily: "'Cormorant Garamond', serif",
                        fontWeight: 600,
                        fontSize: "15.5px",
                        cursor: actionLoading ? "wait" : "pointer",
                      }}
                    >
                      {actionLoading
                        ? (lang === "fr" ? "Inscription..." : lang === "es" ? "Uniéndome…" : "Joining…")
                        : (lang === "fr" ? "Rejoindre la liste d'attente" : lang === "es" ? "Unirme a la lista" : "Join the waitlist")}
                    </button>
                  );
                }

                return (
                  <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => {
                        if (ev.communityId && (ev.priceCents ?? 0) > 0) {
                          handleMemberBook(ev);
                        } else if (!isFree && currentCreditBalance < viewerCost) {
                          setTopUpEvent(ev);
                        } else {
                          handleMemberBook(ev);
                        }
                      }}
                      style={{
                        width: "100%",
                        border: "1px solid #7b1f2c",
                        background: "var(--color-accent)",
                        color: "#fdf8f2",
                        borderRadius: "4px",
                        padding: "13px 16px",
                        fontFamily: "'Cormorant Garamond', serif",
                        fontWeight: 600,
                        fontSize: "15.5px",
                        cursor: actionLoading ? "wait" : "pointer",
                      }}
                    >
                      {actionLoading
                        ? (lang === "fr" ? "Réservation en cours..." : lang === "es" ? "Reservando…" : "Booking…")
                        : (ev.communityId && (ev.priceCents ?? 0) > 0)
                        ? (lang === "fr" ? `Réserver · ${((ev.priceCents ?? 0) / 100).toFixed(2)} €` : lang === "es" ? `Reservar · ${((ev.priceCents ?? 0) / 100).toFixed(2)} €` : `Book · €${((ev.priceCents ?? 0) / 100).toFixed(2)}`)
                        : isToday
                        ? (lang === "fr" ? `Réserver · ferme à ${closesAtStr}` : lang === "es" ? `Reservar · cierra ${closesAtStr}` : `Book · closes ${closesAtStr}`)
                        : (!isFree && currentCreditBalance < viewerCost)
                        ? (lang === "fr" ? "Recharger pour réserver" : lang === "es" ? "Recargar para reservar" : "Top up to book")
                        : isFree
                        ? (lang === "fr" ? "Rejoindre — gratuit" : lang === "es" ? "Unirme — gratis" : "Join — free")
                        : (lang === "fr" ? "Réserver" : lang === "es" ? "Reservar" : "Book")}
                    </button>
                    {isToday && (
                      <div style={{ fontSize: "12px", color: "#993842", fontWeight: 500, lineHeight: 1.4, textAlign: "center" }}>
                        {lang === "fr"
                          ? "Aujourd'hui : la période d'annulation est passée, aucun crédit ne sera remboursé."
                          : lang === "es"
                          ? "Hoy: el plazo de cancelación ha pasado, no se reembolsarán créditos tras reservar."
                          : "Today: the cancellation window has passed, no refund once booked."}
                      </div>
                    )}
                  </div>
                );
              }

              // Signed out / Non-member CTA
              return (
                <button
                  type="button"
                  onClick={() => {
                    if (isAdmin) {
                      setAdminNoticeEvent(ev);
                    } else {
                      setSignedOutEvent(ev);
                    }
                  }}
                  style={{
                    width: "100%",
                    border: "1px solid #7b1f2c",
                    background: "var(--color-accent)",
                    color: "#fdf8f2",
                    borderRadius: "4px",
                    padding: "13px 16px",
                    fontFamily: "'Cormorant Garamond', serif",
                    fontWeight: 600,
                    fontSize: "15.5px",
                    cursor: "pointer",
                  }}
                >
                  {isFull
                    ? (lang === "fr" ? "Rejoindre la liste d'attente" : lang === "es" ? "Unirme a la lista" : "Join the waitlist")
                    : isToday
                    ? (lang === "fr" ? `Réserver · ferme à ${closesAtStr}` : lang === "es" ? `Reservar · cierra ${closesAtStr}` : `Book · closes ${closesAtStr}`)
                    : (lang === "fr" ? "Réserver votre place" : lang === "es" ? "Reservar tu plaza" : "Book your place")}
                </button>
              );
            })()}

            {!session?.user ? (
              <div style={{ fontSize: "12.5px", lineHeight: 1.55, color: "rgba(57, 41, 42, 0.72)", marginTop: "12px" }}>
                {lang === "fr"
                  ? "Pas encore de compte ? Il est créé lors de cette réservation."
                  : lang === "es"
                  ? "¿Aún sin cuenta? Se crea con esta reserva."
                  : "No account yet? It is created with this booking."}
              </div>
            ) : memberCredits !== null && (
              <div style={{ fontSize: "12.5px", lineHeight: 1.55, color: "rgba(57, 41, 42, 0.72)", marginTop: "12px" }}>
                {(() => {
                  const cr = (n: number) =>
                    lang === "fr"
                      ? `${n} ${n === 1 ? "crédit" : "crédits"}`
                      : lang === "es"
                      ? `${n} ${n === 1 ? "crédito" : "créditos"}`
                      : `${n} ${n === 1 ? "credit" : "credits"}`;
                  if (isAlreadyBooked) {
                    return lang === "fr"
                      ? "La confirmation et le point de rendez-vous sont dans votre compte."
                      : lang === "es"
                      ? "La confirmación y el punto de encuentro están en tu cuenta."
                      : "Confirmation and the meeting point are in your account.";
                  }
                  if (isFree || viewerCost === 0) {
                    return lang === "fr"
                      ? "Rien n'est débité de votre portefeuille."
                      : lang === "es"
                      ? "No se descuenta nada de tu monedero."
                      : "Nothing is deducted from your wallet.";
                  }
                  const need = viewerCost - currentCreditBalance;
                  if (need <= 0) {
                    return lang === "fr"
                      ? `Solde après réservation : ${cr(currentCreditBalance - viewerCost)}.`
                      : lang === "es"
                      ? `Saldo tras reservar: ${cr(currentCreditBalance - viewerCost)}.`
                      : `Balance after booking: ${cr(currentCreditBalance - viewerCost)}.`;
                  }
                  return lang === "fr"
                    ? `Vous avez ${cr(currentCreditBalance)}. Ajoutez ${cr(need)} sur votre compte pour réserver.`
                    : lang === "es"
                    ? `Tienes ${cr(currentCreditBalance)}. Añade ${cr(need)} en tu cuenta para reservar.`
                    : `You have ${cr(currentCreditBalance)}. Add ${cr(need)} in your account to book.`;
                })()}
              </div>
            )}

            {/* Release my place section when booked */}
            {isAlreadyBooked && (
              <div style={{ marginTop: "14px", paddingTop: "14px", borderTop: "1px solid rgba(57, 41, 42, 0.12)" }}>
                <button
                  type="button"
                  onClick={() => setShowCancelModal(true)}
                  disabled={cancellingBooking || !userBookingId}
                  style={{
                    width: "100%",
                    border: "1px solid rgba(57, 41, 42, 0.28)",
                    background: "transparent",
                    color: "rgba(57, 41, 42, 0.72)",
                    borderRadius: "4px",
                    padding: "11px 16px",
                    fontFamily: "'Lora', Georgia, serif",
                    fontSize: "13.5px",
                    cursor: cancellingBooking ? "wait" : "pointer",
                  }}
                >
                  {cancellingBooking
                    ? (lang === "fr" ? "Annulation…" : lang === "es" ? "Liberando…" : "Releasing…")
                    : (lang === "fr" ? "Libérer ma place" : lang === "es" ? "Liberar mi plaza" : "Release my place")}
                </button>
                <div style={{ fontSize: "12px", lineHeight: 1.5, color: "rgba(57, 41, 42, 0.72)", marginTop: "8px" }}>
                  {isFree
                    ? (lang === "fr" ? "Rien à rembourser." : lang === "es" ? "Nada que reembolsar." : "Nothing to refund.")
                    : (lang === "fr"
                      ? `Vous récupérerez vos ${viewerCost} ${viewerCost === 1 ? "crédit" : "crédits"}.`
                      : lang === "es"
                      ? `Recibirás ${viewerCost} ${viewerCost === 1 ? "crédito" : "créditos"} de vuelta.`
                      : `You will get your ${viewerCost} ${viewerCost === 1 ? "credit" : "credits"} back.`)}
                </div>
              </div>
            )}
          </div>

          {/* Gold Notice Box below Sidebar */}
          {!isLive && (
          <div
            style={{
              border: "1px solid rgba(201, 162, 39, 0.5)",
              background: "rgba(201, 162, 39, 0.08)",
              borderRadius: "8px",
              padding: "18px 20px",
              marginTop: "16px",
            }}
          >
            <div style={{ fontFamily: "'Cormorant Garamond', serif", fontWeight: 600, fontSize: "16px", whiteSpace: "nowrap", marginBottom: "6px" }}>
              {(() => {
                const when = launchAt
                  ? launchAt.toLocaleDateString(lang === "es" ? "es-ES" : "en-GB", { month: "long", year: "numeric" })
                  : (lang === "en" ? "January 2027" : "enero de 2027");
                return lang === "en" ? `Coming before ${when}?` : `¿Vienes antes de ${when}?`;
              })()}
            </div>
            <p style={{ fontSize: "13px", lineHeight: 1.6, color: "#5c4708", margin: 0 }}>
              {lang === "en"
                ? "Every mother who books an event before membership opens hears from us first, before it opens publicly."
                : "Toda madre que reserve un evento antes de abrir la membresía se enterará antes que nadie."}
            </p>
          </div>
          )}
        </aside>
      </section>

      {/* ─── MODALS ─── */}
      {/* States 01, 02, 05: Booked / Reserved / Free walk */}
      {bookingSuccessEvent && (
        <BookingSuccessModal
          event={bookingSuccessEvent}
          lang={lang}
          remainingCredits={currentCreditBalance}
          isMember={isMember}
          onClose={() => setBookingSuccessEvent(null)}
        />
      )}

      {/* State 04: Full — joins the waitlist */}
      {waitlistSuccess && (
        <WaitlistModal
          event={waitlistSuccess.event}
          position={waitlistSuccess.position}
          lang={lang}
          onClose={() => setWaitlistSuccess(null)}
        />
      )}



      {/* Admin Notice Modal */}
      {adminNoticeEvent && (
        <AdminBookingNoticeModal
          event={adminNoticeEvent}
          adminEmail={session?.user?.email}
          lang={lang}
          onClose={() => setAdminNoticeEvent(null)}
          returnUrl={`/events/${ev?.slug || ev?.id}`}
        />
      )}

      {/* State 13: Signed out — pressed the member button */}
      {signedOutEvent && (
        <SignedOutMemberModal
          event={signedOutEvent}
          lang={lang}
          onClose={() => setSignedOutEvent(null)}
        />
      )}

      {/* State 03: Short on credits — top up */}
      {topUpEvent && (
        <TopUpModal
          event={topUpEvent}
          lang={lang}
          creditBalance={currentCreditBalance}
          isMember={isMember}
          onClose={() => setTopUpEvent(null)}
        />
      )}

      {/* General error dialog */}
      {bookingError && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1000,
            backgroundColor: "rgba(57, 41, 42, 0.45)",
            backdropFilter: "blur(3px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "20px",
          }}
        >
          <div
            style={{
              position: "relative",
              width: "100%",
              maxWidth: "440px",
              margin: "auto",
              border: "1px solid rgba(153, 56, 66, 0.3)",
              borderRadius: "8px",
              padding: "32px 28px",
              backgroundColor: "#FEFDF9",
              boxShadow: "0 20px 50px rgba(45,43,43,0.16)",
              textAlign: "center",
            }}
          >
            <div style={{ color: "#993842", marginBottom: "14px" }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" width="32" height="32" style={{ margin: "0 auto", display: "block" }}>
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
            </div>
            <h3 style={{ fontFamily: "var(--font-heading)", fontWeight: 600, fontSize: "22px", margin: "0 0 10px", color: "#39292a" }}>
              {bookingError === "MEMBER_ACCOUNT_REQUIRED" || bookingError.includes("MEMBER_ACCOUNT_REQUIRED")
                ? (lang === "en" ? "Membership Required" : "Membresía requerida")
                : (lang === "en" ? "Booking Notice" : "Aviso de reserva")}
            </h3>
            <p style={{ fontSize: "14.5px", lineHeight: "1.6", color: "rgba(57,41,42,0.76)", margin: "0 0 22px" }}>
              {bookingError === "MEMBER_ACCOUNT_REQUIRED" || bookingError.includes("MEMBER_ACCOUNT_REQUIRED")
                ? (lang === "en"
                    ? "You need an active membership to reserve member-only gatherings and access credit top-ups."
                    : "Necesitas una membresía activa para reservar encuentros exclusivos de socias y recargar créditos.")
                : bookingError === "PERSON_NOT_FOUND"
                ? (lang === "en" ? "Your account profile could not be found (Admins cannot book events). Please contact support." : "No se encontró tu perfil de cuenta (Los administradores no pueden reservar eventos). Por favor, contacta con soporte.")
                : bookingError === "ACCOUNT_SUSPENDED"
                ? (lang === "en" ? "Your account is currently suspended." : "Tu cuenta está suspendida actualmente.")
                : bookingError === "EVENT_FULL" || bookingError === "FILLED_WHILE_PAYING"
                ? (lang === "fr"
                    ? "La dernière place a été prise pendant votre paiement — vos crédits restent en sécurité dans votre portefeuille."
                    : lang === "es"
                    ? "La última plaza se ocupó mientras pagabas — tus créditos permanecen en tu monedero."
                    : "The last place went while you were paying — your credits are in your wallet.")
                : bookingError === "BOOKING_CLOSED" || bookingError === "closed"
                ? (lang === "fr"
                    ? "Les inscriptions pour cet événement sont désormais closes."
                    : lang === "es"
                    ? "Las reservas para este encuentro han cerrado por plazo límite."
                    : "Booking for this gathering is closed because the cut-off deadline has passed.")
                : bookingError === "PLAN_MEMBERS_ONLY" || bookingError === "plan"
                ? (lang === "fr"
                    ? "Cet événement est réservé aux membres du club mensuel."
                    : lang === "es"
                    ? "Este encuentro es exclusivo para socias del plan mensual."
                    : "This event is exclusive to plan members. Join the plan to book.")
                : bookingError === "MEMBERS_ONLY_WINDOW"
                ? (lang === "en" ? "This event is currently only open to members." : "Este evento actualmente solo está abierto para socias.")
                : bookingError === "NOT_OPEN_YET"
                ? (lang === "en" ? "Booking is not open yet." : "Las reservas aún no están abiertas.")
                : bookingError}
            </p>
            <div style={{ display: "flex", gap: "12px", justifyContent: "center", flexWrap: "wrap" }}>
              {(bookingError === "MEMBER_ACCOUNT_REQUIRED" || bookingError.includes("MEMBER_ACCOUNT_REQUIRED")) && (
                <Link
                  href="/membership"
                  onClick={() => setBookingError(null)}
                  style={{
                    border: "1px solid #7b1f2c",
                    backgroundColor: "var(--color-accent)",
                    color: "#fdfaf5",
                    padding: "10px 24px",
                    borderRadius: "4px",
                    fontFamily: "var(--font-heading)",
                    fontWeight: 600,
                    fontSize: "14.5px",
                    textDecoration: "none",
                    display: "inline-block",
                  }}
                >
                  {lang === "en" ? "Explore Membership" : "Ver membresía"}
                </Link>
              )}
              <button
                type="button"
                onClick={() => setBookingError(null)}
                style={{
                  border: "1px solid rgba(57,41,42,0.3)",
                  backgroundColor: "transparent",
                  color: "#39292a",
                  padding: "10px 24px",
                  borderRadius: "4px",
                  fontFamily: "var(--font-heading)",
                  fontWeight: 600,
                  fontSize: "14.5px",
                  cursor: "pointer",
                }}
              >
                {lang === "en" ? "Close" : "Cerrar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
