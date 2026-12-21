"use server";

import { db } from "@/db";
import {
  event,
  booking,
  creditBatch,
  member,
  person,
  eventWaitlist,
  auditLog,
  memberCredential,
  community,
} from "@/db/schema";
import { eq, and, sql, desc, asc, inArray } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { revalidatePath } from "next/cache";
import { canBook, canRelease } from "@/lib/access";
import {
  getPersonWalletBalance,
  spendPersonCreditsFIFO,
  refundPersonCredits,
  refundBookingCredits,
  grantCreditsToPerson,
  settleOldestPendingReturn,
} from "@/lib/ledger";
import {
  queueAndSendEmail,
  renderEmailTemplate,
  generateBookingConfirmedEmailHtml,
} from "@/lib/brevo";
import { generateIcsString } from "@/lib/ics";
import { getAppUrl } from "@/lib/urls";
import crypto from "crypto";
import { z } from "zod";
import { sanitizeErrorMessage } from "@/lib/errors";

import { getPublicClubSettings } from "@/app/actions/adminSettings";

// ─── 1. UNIVERSAL EVENT BOOKING WITH FIFO WALLET (§7.1) ──────────────────────

const bookEventSchema = z.object({ eventId: z.string().min(1) });

export async function bookEvent(eventId: string) {
  const parsed = bookEventSchema.safeParse({ eventId });
  if (!parsed.success) return { success: false, error: "INVALID_INPUT" };
  eventId = parsed.data.eventId;

  const session = await auth();
  if (!session?.user) {
    return { success: false, error: "AUTH_REQUIRED" };
  }

  const personId = (session.user as any).personId || session.user.id;
  let memberId = (session.user as any).memberId || null;

  try {
    const clubSettings = await getPublicClubSettings();

    const result = await db.transaction(async (tx) => {
      // 1. SELECT ... FOR UPDATE on the event row
      const eventRows = await tx
        .select()
        .from(event)
        .where(eq(event.id, eventId))
        .for("update");

      if (eventRows.length === 0) {
        throw new Error("EVENT_NOT_FOUND");
      }
      const ev = eventRows[0];

      // 2. Fetch Person record and check suspension / member status
      const personRecord = await tx.query.person.findFirst({
        where: eq(person.id, personId),
      });

      if (!personRecord) {
        throw new Error("PERSON_NOT_FOUND");
      }

      if (personRecord.isSuspended) {
        throw new Error("ACCOUNT_SUSPENDED");
      }

      if (!memberId) {
        const mem = await tx.query.member.findFirst({
          where: eq(member.personId, personId),
        });
        if (mem && mem.status === "active") {
          memberId = mem.id;
        }
      }

      const isMember = !!memberId;

      // 2.5 Same-Day Booking Cut-Off (§15 / CO-01, CO-02)
      const cutoffHours = (ev as any).bookingCutoffHours ?? 3;
      const cutoffTime = new Date(ev.startsAt.getTime() - cutoffHours * 3600 * 1000);
      if (new Date() >= cutoffTime) {
        throw new Error("BOOKING_CLOSED");
      }

      // 2.6 Members-Only / Plan-Only Check (§15 / MO-01, MO-02)
      if ((ev as any).planOnly && (!clubSettings.membershipLive || !isMember)) {
        throw new Error("PLAN_MEMBERS_ONLY");
      }

      // 3. Plan-only check (membershipLive + planOnly)
      if (ev.planOnly && (!isMember || !clubSettings.membershipLive)) {
        throw new Error("PLAN_MEMBERS_ONLY");
      }

      // 4. Tech Brief §17 / §21: One single price for everyone (creditCost)
      const requiredCredits = ev.isFreeWalk ? 0 : (ev.creditCost ?? 0);

      // 5. Count existing active bookings for this person & on this event (excluding expired holds)
      const activeBookingCondition = sql`(${booking.status} = 'confirmed' OR (${booking.status} = 'held' AND (${booking.heldUntil} IS NULL OR ${booking.heldUntil} > NOW())))`;

      const [existingBooking, activeBookingsResult] = await Promise.all([
        tx.query.booking.findFirst({
          where: and(
            eq(booking.eventId, eventId),
            eq(booking.personId, personId),
            activeBookingCondition
          ),
        }),
        tx
          .select({ count: sql<number>`count(*)` })
          .from(booking)
          .where(
            and(
              eq(booking.eventId, eventId),
              activeBookingCondition
            )
          ),
      ]);

      if (existingBooking) {
        throw new Error("ALREADY_BOOKED");
      }

      const currentActiveCount = Number(activeBookingsResult[0]?.count || 0);
      const totalCapacity = ev.capacityMember || 0;
      if (totalCapacity > 0 && currentActiveCount >= totalCapacity) {
        throw new Error("EVENT_FULL");
      }

      // 6. Check & Spend Credits via Unified FIFO Wallet if requiredCredits > 0
      let creditDeductions: Array<{ batchId: string; deducted: number; expiresAt: string }> = [];
      if (requiredCredits > 0) {
        const currentBalance = await getPersonWalletBalance(personId, tx);
        if (currentBalance < requiredCredits) {
          throw new Error("INSUFFICIENT_CREDITS");
        }
        const spendResult = await spendPersonCreditsFIFO(personId, requiredCredits, tx);
        creditDeductions = (spendResult.batchesDeducted || []).map((b) => ({
          batchId: b.batchId,
          deducted: b.deducted,
          expiresAt: new Date(b.expiresAt).toISOString(),
        }));
      }

      // 7. Check Quorum
      const newActiveCount = currentActiveCount + 1;
      const isQuorumReached =
        ev.status === "published_pending" &&
        ev.minToConfirm != null &&
        ev.minToConfirm > 0 &&
        newActiveCount >= ev.minToConfirm;

      const targetEventStatus = isQuorumReached ? "confirmed" : ev.status;
      const initialStatus =
        targetEventStatus === "confirmed" || ev.status === "confirmed"
          ? "confirmed"
          : "held";

      if (isQuorumReached) {
        // Auto-promote event
        await tx
          .update(event)
          .set({
            status: "confirmed",
            confirmedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(event.id, eventId));

        // Promote all held bookings
        await tx
          .update(booking)
          .set({
            status: "confirmed",
            updatedAt: new Date(),
          })
          .where(and(eq(booking.eventId, eventId), eq(booking.status, "held")));
      }

      // 8. Insert official booking row (works for free walks, non-members & members!)
      const bookingInsert = await tx
        .insert(booking)
        .values({
          eventId,
          personId,
          memberId: memberId || null,
          kind: isMember ? "member" : "non_member",
          status: initialStatus,
          creditsCharged: requiredCredits,
          creditDeductions,
          bookedAt: new Date(),
        })
        .returning({ id: booking.id });

      const newBookingId = bookingInsert[0].id;

      // 9. Settle oldest pending return awaiting replacement if any (F-06)
      await settleOldestPendingReturn(eventId, tx);

      // 10. Write audit log
      await tx.insert(auditLog).values({
        actorId: personId,
        actorType: isMember ? "member" : "non_member",
        action: "book_event",
        entity: "booking",
        entityId: newBookingId,
        after: {
          eventId,
          status: initialStatus,
          creditsCharged: requiredCredits,
          eventAutoConfirmed: isQuorumReached,
        },
      });

      return {
        bookingId: newBookingId,
        eventTitle: ev.title,
        status: initialStatus,
        eventStatus: targetEventStatus,
        startsAt: ev.startsAt,
        endsAt: ev.endsAt,
        venueName: ev.venueName,
        meetingPoint: ev.meetingPoint,
        creditsCharged: requiredCredits,
      };
    });

    // 11. Post-commit: queue email confirmation
    const personRecord = await db.query.person.findFirst({
      where: eq(person.id, personId),
    });

    if (personRecord) {
      const origin = getAppUrl();
      const isEs = personRecord.locale === "es";
      const { formatEventDate, formatEventTime } = await import("@/lib/date-utils");
      const eventDateFormatted = formatEventDate(
        result.startsAt,
        personRecord.locale,
        { weekday: "short", month: "short", day: "numeric", year: "numeric" }
      );
      const eventTimeFormatted = formatEventTime(result.startsAt, personRecord.locale);

      const currentBalance = await getPersonWalletBalance(personId);
      const renderedBooking = renderEmailTemplate(
        "Email - Booking Confirmation",
        {
          first_name: personRecord.firstName || "Friend",
          event_title: result.eventTitle,
          event_date: eventDateFormatted,
          event_time: eventTimeFormatted,
          meeting_point: result.meetingPoint || result.venueName || "Barcelona",
          credits: String(result.creditsCharged ?? 0),
          balance: String(currentBalance),
          release_deadline: eventDateFormatted,
          event_url: `${origin}/events/${eventId}`,
        },
        personRecord.locale
      );

      const subject = isEs
        ? `Tu plaza está reservada — ${result.eventTitle}, ${eventDateFormatted}`
        : `You're booked — ${result.eventTitle}, ${eventDateFormatted}`;

      const htmlContent = renderedBooking.html || generateBookingConfirmedEmailHtml({
        firstName: personRecord.firstName || "Friend",
        eventTitle: result.eventTitle,
        eventDateFormatted,
        eventTimeFormatted,
        venueName: result.venueName || undefined,
        meetingPoint: result.meetingPoint || result.venueName || undefined,
        creditsCharged: result.creditsCharged,
        startsAt: result.startsAt,
        endsAt: result.endsAt,
        eventId,
        appUrl: origin,
        isEs,
      });

      const icsString = generateIcsString({
        title: result.eventTitle,
        description: `The Mothers gathering: ${result.eventTitle}. Meeting point: ${result.meetingPoint || result.venueName || "The Mothers"}`,
        location: result.meetingPoint || result.venueName || "The Mothers",
        startsAt: result.startsAt,
        endsAt: result.endsAt,
        url: `${origin}/events/${eventId}`,
      });

      await queueAndSendEmail({
        personId,
        toEmail: personRecord.email,
        toName: `${personRecord.firstName || ""} ${personRecord.lastName || ""}`.trim() || "Member",
        templateKey: "booking_confirmed",
        dedupeKey: `booking_confirmed_${result.bookingId}`,
        subject,
        htmlContent,
        isTransactional: true,
        attachments: [
          {
            name: "mothers-gathering.ics",
            content: Buffer.from(icsString, "utf-8").toString("base64"),
          },
        ],
      });
    }

    revalidatePath("/events");
    revalidatePath(`/events/${eventId}`);
    revalidatePath("/admin/events");
    revalidatePath("/account");

    return {
      success: true,
      bookingId: result.bookingId,
      status: result.status,
      eventStatus: result.eventStatus,
    };
  } catch (error: any) {
    console.error("bookEvent error:", error);
    return { success: false, error: sanitizeErrorMessage(error, "BOOKING_FAILED") };
  }
}

// ─── 2. HOLD BOOKING FOR TOP-UP (10-MINUTE HOLD WINDOW) ─────────────────────

const holdBookingSchema = z.object({ eventId: z.string().trim().min(1, "INVALID_INPUT") });

export async function holdBookingForTopUp(eventId: string) {
  const parsed = holdBookingSchema.safeParse({ eventId });
  if (!parsed.success) return { success: false, error: "INVALID_INPUT" };
  eventId = parsed.data.eventId;

  const session = await auth();
  if (!session?.user) return { success: false, error: "AUTH_REQUIRED" };

  const personId = (session.user as any).personId || session.user.id;
  let memberId = (session.user as any).memberId || null;

  try {
    const clubSettings = await getPublicClubSettings();

    const result = await db.transaction(async (tx) => {
      // 1. SELECT ... FOR UPDATE on event
      const eventRows = await tx
        .select()
        .from(event)
        .where(eq(event.id, eventId))
        .for("update");

      if (eventRows.length === 0) throw new Error("EVENT_NOT_FOUND");
      const ev = eventRows[0];

      // 2. Check person and suspension
      const personRecord = await tx.query.person.findFirst({
        where: eq(person.id, personId),
      });
      if (!personRecord) throw new Error("PERSON_NOT_FOUND");
      if (personRecord.isSuspended) throw new Error("ACCOUNT_SUSPENDED");

      if (!memberId) {
        const mem = await tx.query.member.findFirst({
          where: eq(member.personId, personId),
        });
        if (mem && mem.status === "active") {
          memberId = mem.id;
        }
      }

      const isMember = !!memberId;

      // 3. Plan-only check
      if (ev.planOnly && (!isMember || !clubSettings.membershipLive)) {
        throw new Error("PLAN_MEMBERS_ONLY");
      }

      const activeBookingCondition = sql`(${booking.status} = 'confirmed' OR (${booking.status} = 'held' AND (${booking.heldUntil} IS NULL OR ${booking.heldUntil} > NOW())))`;

      // Clean up any expired holds for this user on this event
      await tx
        .update(booking)
        .set({ status: "released", releaseReason: "hold_expired", releasedAt: new Date() })
        .where(
          and(
            eq(booking.eventId, eventId),
            eq(booking.personId, personId),
            eq(booking.status, "held"),
            sql`held_until IS NOT NULL AND held_until <= NOW()`
          )
        );

      const heldUntil = new Date(Date.now() + 10 * 60 * 1000); // 10-minute hold window

      // 4. Check existing booking for this user
      const existingBooking = await tx.query.booking.findFirst({
        where: and(
          eq(booking.eventId, eventId),
          eq(booking.personId, personId),
          activeBookingCondition
        ),
      });

      if (existingBooking) {
        if (existingBooking.heldUntil) {
          await tx
            .update(booking)
            .set({ heldUntil, updatedAt: new Date() })
            .where(eq(booking.id, existingBooking.id));
        }
        return { bookingId: existingBooking.id };
      }

      // 5. Check capacity (F-05)
      const activeCountRes = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(booking)
        .where(and(eq(booking.eventId, eventId), activeBookingCondition));
      const currentActive = activeCountRes[0]?.count || 0;

      if (ev.capacityMember > 0 && currentActive >= ev.capacityMember) {
        throw new Error("EVENT_FULL");
      }

      // Tech Brief §17 / §21: One single price for everyone (creditCost)
      const requiredCredits = ev.isFreeWalk ? 0 : (ev.creditCost ?? 0);

      const [inserted] = await tx
        .insert(booking)
        .values({
          eventId,
          personId,
          memberId,
          kind: isMember ? "member" : "non_member",
          status: "held",
          heldUntil,
          creditsCharged: requiredCredits,
          bookedAt: new Date(),
        })
        .returning({ id: booking.id });

      return { bookingId: inserted.id };
    });

    return { success: true, bookingId: result.bookingId };
  } catch (err: any) {
    console.error("holdBookingForTopUp error:", err);
    return { success: false, error: sanitizeErrorMessage(err, "HOLD_FAILED") };
  }
}

// ─── 3. RELEASE BOOKING WITH CANCELLATION WINDOW CHECK & REFUND (§7.3) ───────

const releaseBookingSchema = z.object({ bookingId: z.string().min(1) });

export async function releaseBooking(bookingId: string) {
  const parsed = releaseBookingSchema.safeParse({ bookingId });
  if (!parsed.success) return { success: false, error: "INVALID_INPUT" };
  bookingId = parsed.data.bookingId;

  const session = await auth();
  if (!session?.user) {
    return { success: false, error: "AUTH_REQUIRED" };
  }

  const personId = (session.user as any).personId || session.user.id;

  try {
    const result = await db.transaction(async (tx) => {
      const bookingRows = await tx
        .select()
        .from(booking)
        .where(eq(booking.id, bookingId))
        .for("update");

      if (bookingRows.length === 0) {
        throw new Error("BOOKING_NOT_FOUND");
      }
      const b = bookingRows[0];

      if (b.personId !== personId) {
        throw new Error("UNAUTHORIZED_RELEASE");
      }

      if (b.status !== "held" && b.status !== "confirmed") {
        throw new Error("BOOKING_NOT_ACTIVE");
      }

      const ev = await tx.query.event.findFirst({
        where: eq(event.id, b.eventId),
      });

      if (!ev) throw new Error("EVENT_NOT_FOUND");

      const msUntilEvent = new Date(ev.startsAt).getTime() - Date.now();
      const hoursUntilEvent = msUntilEvent / (1000 * 60 * 60);
      const cancellationWindow = ev.cancellationWindowHours ?? 24;
      const refundPercent = ev.cancellationRefundPercent ?? 100;
      const isInsideWindow = hoursUntilEvent <= cancellationWindow;

      let returnedCredits = 0;
      if (b.creditsCharged > 0 && !isInsideWindow) {
        returnedCredits = Math.floor(b.creditsCharged * (refundPercent / 100));
      }

      await tx
        .update(booking)
        .set({
          status: "released",
          releaseReason: "user_released",
          releasedAt: new Date(),
          updatedAt: new Date(),
          ...(isInsideWindow && b.creditsCharged > 0
            ? {
                pendingReturnState: "awaiting_replacement",
                pendingReturnCredits: b.creditsCharged,
              }
            : {}),
        })
        .where(eq(booking.id, bookingId));

      // If person releasing is the host of this event (F-12)
      if (ev.hostPersonId && ev.hostPersonId === b.personId) {
        await tx
          .update(event)
          .set({
            hostPersonId: null,
            needsHost: true,
            updatedAt: new Date(),
          })
          .where(eq(event.id, ev.id));

        if (isInsideWindow) {
          await tx
            .update(person)
            .set({
              lateHostCancellations: sql`${person.lateHostCancellations} + 1`,
              lateHostCancelledAt: new Date(),
              updatedAt: new Date(),
            })
            .where(eq(person.id, b.personId));
        }

        await tx.insert(auditLog).values({
          actorId: b.personId,
          actorType: "host",
          action: "host_released_booking",
          entity: "event",
          entityId: ev.id,
          after: { isInsideWindow, penaltyRecorded: isInsideWindow },
        });
      }

      if (returnedCredits > 0) {
        await refundBookingCredits(b, returnedCredits, tx);
      }

      // Waitlist logic (§7.4 / B-08)
      // >24h out: first in line gets 12h
      // <=24h out: notify everyone on waitlist, first to click books
      const allWaitlist = await tx
        .select()
        .from(eventWaitlist)
        .where(
          and(
            eq(eventWaitlist.eventId, b.eventId),
            sql`accepted_at IS NULL`
          )
        )
        .orderBy(asc(eventWaitlist.position));

      const notifyWaitlistPersonIds: string[] = [];

      const cutoffHours = (ev as any).bookingCutoffHours ?? 3;
      const isAfterCutoff = new Date().getTime() >= new Date(ev.startsAt).getTime() - cutoffHours * 3600 * 1000;

      if (!isAfterCutoff && allWaitlist.length > 0) {
        if (hoursUntilEvent > 24) {
          const topWaitlist = allWaitlist[0];
          const offerExpiresAt = new Date(Date.now() + 12 * 60 * 60 * 1000); // 12 hours

          await tx
            .update(eventWaitlist)
            .set({
              offeredAt: new Date(),
              offerExpiresAt,
            })
            .where(eq(eventWaitlist.id, topWaitlist.id));

          notifyWaitlistPersonIds.push(topWaitlist.personId);
        } else {
          // Less than 24h out: broadcast offer to everyone on waitlist
          const offerExpiresAt = new Date(ev.startsAt);
          await tx
            .update(eventWaitlist)
            .set({
              offeredAt: new Date(),
              offerExpiresAt,
            })
            .where(
              and(
                eq(eventWaitlist.eventId, b.eventId),
                sql`accepted_at IS NULL`
              )
            );

          for (const wl of allWaitlist) {
            notifyWaitlistPersonIds.push(wl.personId);
          }
        }
      }

      await tx.insert(auditLog).values({
        actorId: personId,
        actorType: b.kind === "member" ? "member" : "non_member",
        action: "release_booking",
        entity: "booking",
        entityId: bookingId,
        before: { status: b.status },
        after: { status: "released", returnedCredits, waitlistNotified: notifyWaitlistPersonIds.length },
      });

      const { formatEventDate } = await import("@/lib/date-utils");
      return {
        eventId: b.eventId,
        eventTitle: ev.title,
        eventDateStr: formatEventDate(ev.startsAt, "en-GB", { weekday: "long", day: "numeric", month: "short" }),
        returnedCredits,
        notifyWaitlistPersonIds,
        hoursUntilEvent,
        creditCost: ev.creditCost || 0,
        hostDroppedOut: !!(ev.hostPersonId && ev.hostPersonId === b.personId),
      };
    });

    // Alert team when host drops out (F-12 / N-28)
    if (result.hostDroppedOut) {
      const { queueAndSendEmail } = await import("@/lib/brevo");
      await queueAndSendEmail({
        personId: "SYSTEM",
        toEmail: "hello@themothers.cc",
        toName: "The Mothers Team",
        templateKey: "host_released_alert",
        dedupeKey: `host_released_${result.eventId}_${Date.now().toString().slice(0, 8)}`,
        subject: `Host released — event needs a host: ${result.eventTitle}`,
        htmlContent: `
          <div style="font-family: Arial, sans-serif; padding: 20px;">
            <h2>Host Released Booking</h2>
            <p>The assigned host for <strong>${result.eventTitle}</strong> (${result.eventDateStr}) has released their place.</p>
            <p>The event is now marked with <strong>Needs Host: Yes</strong>.</p>
          </div>
        `,
        isTransactional: true,
      }).catch((err) => console.error("Error sending host release team alert:", err));
    }

    // Notify waitlist users using Email - Waitlist Place Open template (B-08 / E-01)
    if (result.notifyWaitlistPersonIds && result.notifyWaitlistPersonIds.length > 0) {
      const { sendWaitlistPlaceOpenEmail } = await import("@/lib/brevo");
      const { formatEventTime } = await import("@/lib/date-utils");
      const isFirstInLine = (result.hoursUntilEvent ?? 25) > 24;
      const offerUntilStr = formatEventTime(new Date(Date.now() + 12 * 60 * 60 * 1000), "en-GB");
      const bookingClosesStr = result.eventDateStr;

      for (let i = 0; i < result.notifyWaitlistPersonIds.length; i++) {
        const pId = result.notifyWaitlistPersonIds[i];
        const waitingPerson = await db.query.person.findFirst({
          where: eq(person.id, pId),
        });
        if (waitingPerson) {
          await sendWaitlistPlaceOpenEmail({
            personId: waitingPerson.id,
            email: waitingPerson.email,
            firstName: waitingPerson.firstName || "Friend",
            eventTitle: result.eventTitle,
            eventId: result.eventId,
            eventDate: result.eventDateStr,
            credits: result.creditCost || 0,
            firstInLine: isFirstInLine && i === 0,
            offerUntil: offerUntilStr,
            bookingCloses: bookingClosesStr,
            locale: waitingPerson.locale,
          }).catch((err) => console.error("Error sending waitlist offer email:", err));
        }
      }
    }

    revalidatePath("/events");
    if (result.eventId) revalidatePath(`/events/${result.eventId}`);
    revalidatePath("/account");

    return { success: true, returnedCredits: result.returnedCredits };
  } catch (error: any) {
    console.error("releaseBooking error:", error);
    return { success: false, error: sanitizeErrorMessage(error, "RELEASE_FAILED") };
  }
}

// ─── 4. BUY EXTRA CREDITS (FOR ALL ACCOUNT HOLDERS §20.3) ────────────────────

export async function buyExtraCredits(amount: number, eventId?: string) {
  if (!Number.isInteger(amount) || amount < 1 || amount > 100) {
    return { success: false, error: "INVALID_AMOUNT_MIN_1" };
  }

  const session = await auth();
  if (!session?.user) return { success: false, error: "AUTH_REQUIRED" };

  const personId = (session.user as any).personId || session.user.id;
  const personRecord = await db.query.person.findFirst({
    where: eq(person.id, personId),
  });

  if (!personRecord) return { success: false, error: "PERSON_NOT_FOUND" };

  try {
    // If topping up to book a specific event, hold the seat for 10 minutes
    if (eventId) {
      try {
        await holdBookingForTopUp(eventId);
      } catch (err) {
        console.warn("Could not hold booking during topup:", err);
      }
    }

    const clubSettings = await getPublicClubSettings();
    const topUpUnitAmount = clubSettings.topUpPriceCents ?? 200;
    const { stripe } = await import("@/lib/stripe");
    const origin = getAppUrl();

    const sessionStripe = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      mode: "payment",
      customer_email: personRecord.email,
      line_items: [
        {
          price_data: {
            currency: "eur",
            product_data: {
              name: `THE Mothers — ${amount} Event Credits`,
              description: `€${topUpUnitAmount / 100}/credit · 6-month validity · THE Mothers`,
            },
            unit_amount: topUpUnitAmount, // from Settings (F-19)
          },
          quantity: amount,
        },
      ],
      metadata: {
        type: "topup",
        personId: personRecord.id,
        creditAmount: String(amount),
        eventId: eventId || "",
        company: "THE Mothers",
      },
      custom_text: {
        submit: {
          message: "Official checkout for THE Mothers.",
        },
      },
      success_url: eventId
        ? `${origin}/events/${eventId}?topup_success=true&credits=${amount}`
        : `${origin}/account?credits_purchased=true&amount=${amount}`,
      cancel_url: eventId
        ? `${origin}/events/${eventId}?checkout_cancelled=true`
        : `${origin}/account`,
    });

    return { success: true, url: sessionStripe.url };
  } catch (error: any) {
    console.error("buyExtraCredits error:", error);
    return { success: false, error: sanitizeErrorMessage(error, "CHECKOUT_FAILED") };
  }
}

export async function cancelCheckoutHold(eventId: string) {
  const session = await auth();
  if (!session?.user) return { success: false, error: "AUTH_REQUIRED" };
  const personId = (session.user as any).personId || session.user.id;

  try {
    await db
      .update(booking)
      .set({
        status: "released",
        releaseReason: "checkout_cancelled",
        releasedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(booking.eventId, eventId),
          eq(booking.personId, personId),
          eq(booking.status, "held"),
          sql`${booking.heldUntil} IS NOT NULL`
        )
      );
    return { success: true };
  } catch (err: any) {
    console.error("cancelCheckoutHold error:", err);
    return { success: false, error: "FAILED" };
  }
}

// ─── 5. JOIN EVENT WAITLIST (§7.4 / F-22) ────────────────────────────────────

const joinWaitlistActionSchema = z.object({ eventId: z.string().trim().min(1, "INVALID_INPUT") });

export async function joinEventWaitlist(eventId: string) {
  const parsed = joinWaitlistActionSchema.safeParse({ eventId });
  if (!parsed.success) return { success: false, error: "INVALID_INPUT" };
  eventId = parsed.data.eventId;

  const session = await auth();
  if (!session?.user) return { success: false, error: "AUTH_REQUIRED" };

  const personId = (session.user as any).personId || session.user.id;

  try {
    const result = await db.transaction(async (tx) => {
      // 1. Check person and suspension (F-22)
      const personRecord = await tx.query.person.findFirst({
        where: eq(person.id, personId),
      });
      if (!personRecord) throw new Error("PERSON_NOT_FOUND");
      if (personRecord.isSuspended) throw new Error("ACCOUNT_SUSPENDED");

      const ev = await tx.query.event.findFirst({
        where: eq(event.id, eventId),
      });
      if (!ev) throw new Error("EVENT_NOT_FOUND");

      // Check cut-off: waitlist is refused after cut-off (§15 / CO-02)
      const cutoffHours = (ev as any).bookingCutoffHours ?? 3;
      const cutoffTime = new Date(ev.startsAt.getTime() - cutoffHours * 3600 * 1000);
      if (new Date() >= cutoffTime) {
        throw new Error("BOOKING_CLOSED");
      }

      // 2. Check if already booked (F-22)
      const activeBookingCondition = sql`(${booking.status} = 'confirmed' OR (${booking.status} = 'held' AND (${booking.heldUntil} IS NULL OR ${booking.heldUntil} > NOW())))`;
      const existingBooking = await tx.query.booking.findFirst({
        where: and(
          eq(booking.eventId, eventId),
          eq(booking.personId, personId),
          activeBookingCondition
        ),
      });
      if (existingBooking) {
        throw new Error("ALREADY_BOOKED");
      }

      // 3. Check if event still has open capacity (F-22)
      const activeCountRes = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(booking)
        .where(and(eq(booking.eventId, eventId), activeBookingCondition));
      const currentActive = activeCountRes[0]?.count || 0;
      if (ev.capacityMember > 0 && currentActive < ev.capacityMember) {
        throw new Error("EVENT_HAS_SPOTS");
      }

      // 4. Check if already on waitlist
      const existing = await tx.query.eventWaitlist.findFirst({
        where: and(
          eq(eventWaitlist.eventId, eventId),
          eq(eventWaitlist.personId, personId),
          sql`accepted_at IS NULL`
        ),
      });

      if (existing) {
        throw new Error("ALREADY_ON_WAITLIST");
      }

      const maxPos = await tx
        .select({ max: sql<number>`MAX(position)` })
        .from(eventWaitlist)
        .where(eq(eventWaitlist.eventId, eventId));

      const nextPosition = (maxPos[0]?.max || 0) + 1;

      await tx.insert(eventWaitlist).values({
        eventId,
        personId,
        position: nextPosition,
      });

      return { position: nextPosition };
    });

    return { success: true, position: result.position };
  } catch (error: any) {
    console.error("joinEventWaitlist error:", error);
    return { success: false, error: sanitizeErrorMessage(error, "WAITLIST_JOIN_FAILED") };
  }
}

// ─── 6. CLAIM WAITLIST OFFER (§7.4 / §B-08 / §B-03 / §B-05) ──────────────────

const claimWaitlistActionSchema = z.object({ waitlistId: z.string().trim().min(1, "INVALID_INPUT") });

export async function claimWaitlistOffer(waitlistId: string) {
  const parsed = claimWaitlistActionSchema.safeParse({ waitlistId });
  if (!parsed.success) return { success: false, error: "INVALID_INPUT" };
  waitlistId = parsed.data.waitlistId;

  const session = await auth();
  if (!session?.user) return { success: false, error: "AUTH_REQUIRED" };

  const personId = (session.user as any).personId || session.user.id;
  let memberId = (session.user as any).memberId || null;

  try {
    const clubSettings = await getPublicClubSettings();

    const result = await db.transaction(async (tx) => {
      // 1. Fetch Person and check suspension
      const personRecord = await tx.query.person.findFirst({
        where: eq(person.id, personId),
      });

      if (!personRecord) throw new Error("PERSON_NOT_FOUND");
      if (personRecord.isSuspended) throw new Error("ACCOUNT_SUSPENDED");

      if (!memberId) {
        const mem = await tx.query.member.findFirst({
          where: eq(member.personId, personId),
        });
        if (mem && mem.status === "active") {
          memberId = mem.id;
        }
      }

      const isMember = !!memberId;

      // 2. Fetch waitlist record and verify offer
      const waitlistRow = await tx.query.eventWaitlist.findFirst({
        where: and(
          eq(eventWaitlist.id, waitlistId),
          eq(eventWaitlist.personId, personId)
        ),
      });

      if (!waitlistRow || !waitlistRow.offeredAt) {
        throw new Error("NO_ACTIVE_OFFER");
      }

      if (waitlistRow.offerExpiresAt && new Date() > new Date(waitlistRow.offerExpiresAt)) {
        throw new Error("OFFER_EXPIRED");
      }

      const ev = await tx.query.event.findFirst({
        where: eq(event.id, waitlistRow.eventId),
      });

      if (!ev) throw new Error("EVENT_NOT_FOUND");

      const cutoffHours = (ev as any).bookingCutoffHours ?? 3;
      const cutoffTime = new Date(ev.startsAt.getTime() - cutoffHours * 3600 * 1000);
      if (new Date() >= cutoffTime) {
        throw new Error("BOOKING_CLOSED");
      }

      // 3. Capacity check (First to claim wins! §B-08)
      const activeBookingCondition = sql`(${booking.status} = 'confirmed' OR (${booking.status} = 'held' AND (${booking.heldUntil} IS NULL OR ${booking.heldUntil} > NOW())))`;
      const activeBookingsCount = await tx
        .select({ count: sql<number>`count(*)` })
        .from(booking)
        .where(
          and(
            eq(booking.eventId, ev.id),
            activeBookingCondition
          )
        );

      const currentActiveCount = Number(activeBookingsCount[0]?.count || 0);
      const totalCapacity = ev.capacityMember || 0;
      if (totalCapacity > 0 && currentActiveCount >= totalCapacity) {
        throw new Error("EVENT_FULL");
      }

      // 4. Tech Brief §17 / §21: One single price for everyone (creditCost)
      const cost = ev.isFreeWalk ? 0 : (ev.creditCost ?? 0);

      let creditDeductions: Array<{ batchId: string; deducted: number; expiresAt: string }> = [];
      if (cost > 0) {
        const currentBalance = await getPersonWalletBalance(personId, tx);
        if (currentBalance < cost) {
          throw new Error("INSUFFICIENT_CREDITS");
        }
        const spendResult = await spendPersonCreditsFIFO(personId, cost, tx);
        creditDeductions = (spendResult.batchesDeducted || []).map((b) => ({
          batchId: b.batchId,
          deducted: b.deducted,
          expiresAt: new Date(b.expiresAt).toISOString(),
        }));
      }

      await tx
        .update(eventWaitlist)
        .set({ acceptedAt: new Date() })
        .where(eq(eventWaitlist.id, waitlistId));

      const newBooking = await tx
        .insert(booking)
        .values({
          eventId: ev.id,
          personId,
          memberId: memberId || null,
          kind: isMember ? "member" : "non_member",
          status: ev.status === "confirmed" ? "confirmed" : "held",
          heldUntil: null,
          creditsCharged: cost,
          creditDeductions,
          bookedAt: new Date(),
        })
        .returning();

      // Settle oldest pending return awaiting replacement if any (F-06)
      await settleOldestPendingReturn(ev.id, tx);

      return { bookingId: newBooking[0].id };
    });

    revalidatePath("/events");
    revalidatePath("/account");

    return { success: true, bookingId: result.bookingId };
  } catch (error: any) {
    console.error("claimWaitlistOffer error:", error);
    return { success: false, error: sanitizeErrorMessage(error, "CLAIM_FAILED") };
  }
}

// ─── 7. LEAVE WAITLIST (§15 / WL-01) ────────────────────────────────────────

export async function leaveEventWaitlist(eventId: string) {
  const session = await auth();
  if (!session?.user) return { success: false, error: "AUTH_REQUIRED" };
  const personId = (session.user as any).personId || session.user.id;

  try {
    await db.transaction(async (tx) => {
      const existing = await tx.query.eventWaitlist.findFirst({
        where: and(
          eq(eventWaitlist.eventId, eventId),
          eq(eventWaitlist.personId, personId),
          sql`accepted_at IS NULL`
        ),
      });

      if (!existing) {
        return;
      }

      await tx.delete(eventWaitlist).where(eq(eventWaitlist.id, existing.id));

      // Re-order remaining waitlist entries
      const remaining = await tx
        .select()
        .from(eventWaitlist)
        .where(
          and(
            eq(eventWaitlist.eventId, eventId),
            sql`accepted_at IS NULL`
          )
        )
        .orderBy(asc(eventWaitlist.position));

      for (let i = 0; i < remaining.length; i++) {
        await tx
          .update(eventWaitlist)
          .set({ position: i + 1 })
          .where(eq(eventWaitlist.id, remaining[i].id));
      }
    });

    revalidatePath("/events");
    revalidatePath(`/events/${eventId}`);
    revalidatePath("/account");

    return { success: true };
  } catch (error: any) {
    console.error("leaveEventWaitlist error:", error);
    return { success: false, error: sanitizeErrorMessage(error, "WAITLIST_LEAVE_FAILED") };
  }
}

// ─── 8. CHECK BOOKING EMAIL STATUS ───────────────────────────────────────────

export type BookingEmailCheckResult = {
  exists: boolean;
  firstName?: string;
  hasPassword?: boolean;
  isAlreadyBooked?: boolean;
  availableCredits?: number;
  personId?: string;
};

export async function checkBookingEmailStatus(
  email: string,
  eventId?: string
): Promise<BookingEmailCheckResult> {
  try {
    const normalised = (email || "").toLowerCase().trim();
    if (!normalised || !normalised.includes("@")) {
      return { exists: false };
    }

    const existingPerson = await db.query.person.findFirst({
      where: eq(person.email, normalised),
    });

    if (!existingPerson) {
      return { exists: false };
    }

    const firstName = existingPerson.firstName || normalised.split("@")[0] || "Friend";

    const credential = await db.query.memberCredential.findFirst({
      where: eq(memberCredential.personId, existingPerson.id),
    });
    const hasPassword = !!credential && !!credential.passwordHash;

    let isAlreadyBooked = false;
    if (eventId) {
      const activeBookingCondition = sql`(${booking.status} = 'confirmed' OR (${booking.status} = 'held' AND (${booking.heldUntil} IS NULL OR ${booking.heldUntil} > NOW())))`;
      const activeBooking = await db.query.booking.findFirst({
        where: and(
          eq(booking.eventId, eventId),
          eq(booking.personId, existingPerson.id),
          activeBookingCondition
        ),
      });
      if (activeBooking) {
        isAlreadyBooked = true;
      }
    }

    const availableCredits = await getPersonWalletBalance(existingPerson.id);

    return {
      exists: true,
      firstName,
      hasPassword,
      isAlreadyBooked,
      availableCredits,
      personId: existingPerson.id,
    };
  } catch (err) {
    console.error("checkBookingEmailStatus error:", err);
    return { exists: false };
  }
}

// ─── 8. CREATE COMMUNITY EVENT STRIPE CHECKOUT (N-01 / §11) ─────────────────

export async function createCommunityEventCheckoutAction(eventId: string) {
  const session = await auth();
  if (!session?.user) {
    return { success: false, error: "AUTH_REQUIRED" };
  }
  const personId = (session.user as any).personId || session.user.id;

  const [ev] = await db.select().from(event).where(eq(event.id, eventId)).limit(1);
  if (!ev) return { success: false, error: "EVENT_NOT_FOUND" };

  if (!ev.communityId) {
    return { success: false, error: "NOT_A_COMMUNITY_EVENT" };
  }

  const [comm] = await db.select().from(community).where(eq(community.id, ev.communityId)).limit(1);
  if (!comm) return { success: false, error: "COMMUNITY_NOT_FOUND" };

  // Block paid community events if community has not connected Stripe
  if (!comm.stripeAccountId || !comm.stripeCardOnFile) {
    return { success: false, error: "COMMUNITY_NOT_STRIPE_CONNECTED" };
  }

  const personRecord = await db.query.person.findFirst({ where: eq(person.id, personId) });
  if (!personRecord) return { success: false, error: "PERSON_NOT_FOUND" };

  const priceCents = ev.priceCents || 0;
  if (priceCents <= 0) {
    return { success: false, error: "EVENT_IS_FREE" };
  }

  const commissionRate = comm.commissionRatePercent ?? (comm.type === "workshop" ? 20 : 15);
  // application_fee_amount = max(€1, price × commission)
  const applicationFeeAmount = Math.max(100, Math.round((priceCents * commissionRate) / 100));

  try {
    const { stripe } = await import("@/lib/stripe");
    const origin = getAppUrl();

    const checkoutSession = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      mode: "payment",
      line_items: [
        {
          price_data: {
            currency: "eur",
            product_data: {
              name: ev.title,
              description: `The Mothers — ${comm.name}`,
            },
            unit_amount: priceCents,
          },
          quantity: 1,
        },
      ],
      payment_intent_data: {
        application_fee_amount: applicationFeeAmount,
        transfer_data: {
          destination: comm.stripeAccountId,
        },
      },
      customer_email: personRecord.email,
      client_reference_id: personId,
      metadata: {
        type: "community_event_booking",
        eventId: ev.id,
        personId,
        communityId: comm.id,
      },
      success_url: `${origin}/events/${ev.id}?booked=1&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/events/${ev.id}?cancelled=1`,
    });

    return { success: true, url: checkoutSession.url };
  } catch (err: any) {
    console.error("createCommunityEventCheckoutAction error:", err);
    return { success: false, error: sanitizeErrorMessage(err, "Failed to create checkout session") };
  }
}

