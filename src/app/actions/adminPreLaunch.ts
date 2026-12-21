"use server";
import { sanitizeErrorMessage } from "@/lib/errors";

import { db } from "@/db";
import {
  person,
  member,
  event,
  booking,
  hostRequest,
  circlePost,
  circleReport,
  subscriber,
  leadEntry,
  setting,
  auditLog,
  creditBatch,
} from "@/db/schema";
import { eq, desc, asc, and, sql, or, lt, inArray, gte, gt } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { revalidatePath } from "next/cache";

export async function getPreLaunchDeskData() {
  const session = await auth();
  const role = (session?.user as any)?.role;
  const isAdmin = ["owner", "manager", "host", "super_admin"].includes(role);

  if (!isAdmin) {
    return { success: false as const, error: "UNAUTHORIZED_ADMIN" };
  }

  try {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    // 1. Fetch Stats & Aggregates
    const [
      accountsCountRow,
      pendingHostsCountRow,
      pastEventsToRunCountRow,
      openReportsCountRow,
      deletedThisMonthRow,
    ] = await Promise.all([
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(member)
        .innerJoin(person, eq(member.personId, person.id))
        .where(
          and(
            sql`${person.firstName} != 'Subscriber'`,
            sql`COALESCE(${person.source}, 'signup') != 'subscriber'`,
            sql`${person.deletedAt} IS NULL`
          )
        ),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(hostRequest)
        .where(eq(hostRequest.status, "pending")),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(event)
        .where(and(lt(event.startsAt, now), or(eq(event.isRan, false), sql`${event.isRan} IS NULL`))),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(circleReport)
        .where(sql`${circleReport.status} IN ('pending', 'open')`),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(auditLog)
        .where(
          and(
            sql`${auditLog.action} IN ('self_delete_account', 'admin_delete_account', 'member_delete_account')`,
            gte(auditLog.at, startOfMonth)
          )
        ),
    ]);

    const deletedThisMonth = Number(deletedThisMonthRow[0]?.count || 0);

    const stats = [
      {
        label: "Host requests to review",
        value: Number(pendingHostsCountRow[0]?.count || 0),
        color: Number(pendingHostsCountRow[0]?.count || 0) > 0 ? "#7a5612" : "#39292a",
      },
      {
        label: "Gazette reports open",
        value: Number(openReportsCountRow[0]?.count || 0),
        color: Number(openReportsCountRow[0]?.count || 0) > 0 ? "#993842" : "#39292a",
      },
      {
        label: "Past events to mark",
        value: Number(pastEventsToRunCountRow[0]?.count || 0),
        color: Number(pastEventsToRunCountRow[0]?.count || 0) > 0 ? "#7a5612" : "#39292a",
      },
      {
        label: "Accounts before launch",
        value: Number(accountsCountRow[0]?.count || 0),
        color: "#3b5e04",
      },
      {
        label: "Deleted this month",
        value: deletedThisMonth,
        color: deletedThisMonth > 0 ? "#993842" : "#39292a",
        alerted: deletedThisMonth > 0,
      },
    ];

    // 2. Tab 1: Host Requests
    const hostRequestsRaw = await db
      .select({
        id: hostRequest.id,
        status: hostRequest.status,
        createdAt: hostRequest.createdAt,
        reviewedAt: hostRequest.reviewedAt,
        personId: hostRequest.personId,
        personName: sql<string>`concat(${person.firstName}, ' ', ${person.lastName})`,
        personEmail: person.email,
        eventId: hostRequest.eventId,
        eventTitle: event.title,
        eventStartsAt: event.startsAt,
        creditsAwarded: hostRequest.creditsAwarded,
      })
      .from(hostRequest)
      .innerJoin(person, eq(hostRequest.personId, person.id))
      .leftJoin(event, eq(hostRequest.eventId, event.id))
      .orderBy(desc(hostRequest.createdAt));

    const hostRequests = hostRequestsRaw.map((r) => ({
      id: r.id,
      status: r.status,
      name: r.personName || "Mother",
      email: r.personEmail || "",
      at: new Date(r.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" }),
      event: r.eventTitle || "Event",
      eventId: r.eventId,
      when: r.eventStartsAt
        ? new Date(r.eventStartsAt).toLocaleDateString("en-GB", {
            weekday: "short",
            day: "numeric",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
          })
        : "",
      creditsAwarded: r.creditsAwarded,
    }));

    // 3. Tab 2: Attendance & Past Events to Run
    const pastEvents = await db
      .select({
        id: event.id,
        title: event.title,
        startsAt: event.startsAt,
        neighbourhood: event.neighbourhood,
        isRan: event.isRan,
        ranAt: event.ranAt,
        hostPersonId: event.hostPersonId,
        hostName: sql<string>`(SELECT concat(first_name, ' ', last_name) FROM person WHERE id = ${event.hostPersonId})`,
      })
      .from(event)
      .where(lt(event.startsAt, now))
      .orderBy(desc(event.startsAt))
      .limit(30);

    const pastEventIds = pastEvents.map((e) => e.id);
    let eventBookings: any[] = [];
    if (pastEventIds.length > 0) {
      eventBookings = await db
        .select({
          id: booking.id,
          eventId: booking.eventId,
          personId: booking.personId,
          email: person.email,
          name: sql<string>`concat(${person.firstName}, ' ', ${person.lastName})`,
          status: booking.status,
          noShow: booking.noShow,
        })
        .from(booking)
        .innerJoin(person, eq(booking.personId, person.id))
        .where(
          and(
            inArray(booking.eventId, pastEventIds),
            sql`${booking.status} IN ('held', 'confirmed', 'attended')`
          )
        );
    }

    const attendanceEvents = pastEvents.map((e) => {
      const attendees = eventBookings.filter((b) => b.eventId === e.id);
      return {
        id: e.id,
        title: e.title,
        meta: `${new Date(e.startsAt).toLocaleDateString("en-GB", {
          weekday: "short",
          day: "numeric",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        })} · ${e.neighbourhood || "Barcelona"} · ${attendees.length} booked`,
        isRan: !!e.isRan,
        ranAt: e.ranAt ? new Date(e.ranAt).toLocaleDateString("en-GB") : null,
        hostName: e.hostName || null,
        people: attendees.map((a) => ({
          bookingId: a.id,
          personId: a.personId,
          email: a.email,
          name: a.name,
          noShow: !!a.noShow,
        })),
      };
    });

    // 4. Tab 3: Circle Reports
    const circleReportsRaw = await db
      .select({
        id: circleReport.id,
        reason: circleReport.reason,
        details: circleReport.details,
        status: circleReport.status,
        createdAt: circleReport.createdAt,
        postId: circleReport.postId,
        postBody: circlePost.body,
        postStatus: circlePost.status,
        postAuthorName: sql<string>`concat(${person.firstName}, ' ', ${person.lastName})`,
        postAuthorEmail: person.email,
      })
      .from(circleReport)
      .leftJoin(circlePost, eq(circleReport.postId, circlePost.id))
      .leftJoin(person, eq(circlePost.personId, person.id))
      .orderBy(desc(circleReport.createdAt));

    const circleReports = circleReportsRaw.map((r) => ({
      id: r.id,
      postId: r.postId,
      reason: r.reason,
      status: r.status,
      body: r.postBody || "[Post removed]",
      postStatus: r.postStatus || "visible",
      author: r.postAuthorName || "Anonymous Mother",
      at: new Date(r.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" }),
    }));

    // 5. Tab 4: Pre-launch Accounts & Waitlist
    const preLaunchAccountsRaw = await db
      .select({
        id: person.id,
        memberId: member.id,
        personId: person.id,
        firstName: person.firstName,
        lastName: person.lastName,
        email: person.email,
        phone: person.phoneE164,
        createdAt: person.createdAt,
        profileDone: person.profileDone,
        isSuspended: person.isSuspended,
        createdBeforeLaunch: person.createdBeforeLaunch,
      })
      .from(person)
      .leftJoin(member, eq(member.personId, person.id))
      .where(
        and(
          sql`${person.firstName} != 'Subscriber'`,
          sql`COALESCE(${person.source}, 'signup') != 'subscriber'`,
          sql`${person.deletedAt} IS NULL`
        )
      )
      .orderBy(desc(person.createdAt))
      .limit(100);

    const personIds = preLaunchAccountsRaw.map((a) => a.personId);
    
    const activeBatches = personIds.length > 0 ? await db
      .select({
        personId: creditBatch.personId,
        remaining: sql<number>`SUM(${creditBatch.remaining})::int`,
      })
      .from(creditBatch)
      .where(and(inArray(creditBatch.personId, personIds), gt(creditBatch.expiresAt, new Date()), gt(creditBatch.remaining, 0)))
      .groupBy(creditBatch.personId) : [];
    
    const balanceMap = new Map(activeBatches.map((b) => [b.personId, b.remaining || 0]));

    const adjustmentLogs = personIds.length > 0 ? await db
      .select({
        id: auditLog.id,
        entityId: auditLog.entityId,
        actorId: auditLog.actorId,
        at: auditLog.at,
        after: auditLog.after,
      })
      .from(auditLog)
      .where(and(inArray(auditLog.entityId, personIds), eq(auditLog.action, "adjust_credits")))
      .orderBy(desc(auditLog.at))
      .limit(200) : [];

    const adjustmentsMap = new Map<string, any[]>();
    for (const log of adjustmentLogs) {
      if (!adjustmentsMap.has(log.entityId)) adjustmentsMap.set(log.entityId, []);
      const pLogs = adjustmentsMap.get(log.entityId)!;
      if (pLogs.length < 4) {
        const after = log.after as any;
        pLogs.push({
          id: log.id,
          delta: after?.delta || after?.amount || 0,
          reason: after?.reason || "Adjustment",
          who: log.actorId || "Admin",
          when: new Date(log.at).toLocaleDateString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
        });
      }
    }

    const [subscribersRaw, leadsRaw] = await Promise.all([
      db
        .select({
          id: subscriber.id,
          email: subscriber.email,
          source: subscriber.source,
          createdAt: subscriber.createdAt,
        })
        .from(subscriber)
        .orderBy(desc(subscriber.createdAt))
        .limit(100),
      db
        .select({
          id: leadEntry.id,
          email: leadEntry.email,
          source: leadEntry.source,
          createdAt: leadEntry.createdAt,
        })
        .from(leadEntry)
        .orderBy(desc(leadEntry.createdAt))
        .limit(100),
    ]);

    // Registered account emails to exclude from "The list"
    const accountEmails = new Set(
      preLaunchAccountsRaw
        .map((a) => (a.email || "").toLowerCase().trim())
        .filter(Boolean)
    );

    // Merge and deduplicate waitlist leads (strictly for subscribers who do not have an account)
    const seenEmails = new Set<string>();
    const allLeads: Array<{ id: string; email: string; source: string; createdAt: Date }> = [];

    for (const s of [...subscribersRaw, ...leadsRaw]) {
      const lower = (s.email || "").toLowerCase().trim();
      const rawSource = (s.source || "").toLowerCase().trim();

      // Exclude registered accounts and signup entries from "The list"
      if (
        rawSource === "signup" ||
        rawSource === "account" ||
        rawSource === "account_membership_waitlist" ||
        accountEmails.has(lower)
      ) {
        continue;
      }

      if (lower && !seenEmails.has(lower)) {
        seenEmails.add(lower);
        allLeads.push({
          id: s.id,
          email: s.email,
          source: s.source || "The Letter",
          createdAt: s.createdAt,
        });
      }
    }

    // 6. Topics & Tags
    let topics = { pinned: "Winter walks", blocked: ["Selling", "Politics"] };
    try {
      const topicRow = await db.query.setting.findFirst({
        where: eq(setting.key, "gazette_topics"),
      });
      if (topicRow?.value) {
        topics = typeof topicRow.value === "string" ? JSON.parse(topicRow.value) : topicRow.value;
      }
    } catch {}

    // 7. Deleted Accounts
    const deletedLogsRaw = await db
      .select({
        id: auditLog.id,
        action: auditLog.action,
        actorType: auditLog.actorType,
        at: auditLog.at,
        before: auditLog.before,
        after: auditLog.after,
      })
      .from(auditLog)
      .where(sql`${auditLog.action} IN ('self_delete_account', 'admin_delete_account', 'member_delete_account')`)
      .orderBy(desc(auditLog.at))
      .limit(50);

    const deletedAccounts = deletedLogsRaw.map((l: any) => {
      const isSelf = l.action === "self_delete_account" || l.actorType === "member";
      const name = l.before?.name || "A mother";
      const bookingsCount = l.after?.releasedBookings ?? l.before?.futureBookingsCount ?? 0;
      const freedText = bookingsCount > 0
        ? `${bookingsCount} future booking${bookingsCount > 1 ? "s" : ""} released`
        : "no future bookings";
      const subText = l.after?.subCancelled ? " · membership cancelled" : "";
      const teamAlerted = (bookingsCount > 0 || l.after?.subCancelled) ? " · team alerted" : "";

      const formattedDate = l.at
        ? new Date(l.at).toLocaleDateString("en-GB", {
            day: "numeric",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
          }).replace(",", " ·")
        : "—";

      return {
        id: l.id,
        name,
        line1: isSelf ? `Deleted by herself · ${name}` : `Deleted by team · ${name}`,
        line2: `${formattedDate} · ${freedText}${subText}${teamAlerted}`,
        date: formattedDate,
      };
    });

    return {
      success: true as const,
      stats,
      hostRequests,
      attendanceEvents,
      circleReports,
      topics,
      preLaunchAccounts: preLaunchAccountsRaw.map((a) => {
        const balance = balanceMap.get(a.personId) || 0;
        const adjustments = adjustmentsMap.get(a.personId) || [];
        const dateObj = new Date(a.createdAt);
        const joinedDateFormatted = dateObj.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
        return {
          id: a.personId,
          personId: a.personId,
          memberId: a.memberId || null,
          name: `${a.firstName} ${a.lastName}`.trim() || "Mother",
          email: a.email,
          phone: a.phone || "—",
          joinedAt: joinedDateFormatted,
          credits: balance,
          adjustments,
          profileDone: !!a.profileDone,
          isSuspended: !!a.isSuspended,
          createdBeforeLaunch: a.createdBeforeLaunch !== false,
        };
      }),
      deletedAccounts,
      subscribers: allLeads.map((s) => ({
        id: s.id,
        email: s.email,
        source: s.source || "The Letter",
        createdAt: new Date(s.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }),
      })),
    };
  } catch (error: any) {
    console.error("getPreLaunchDeskData error:", error);
    return { success: false as const, error: sanitizeErrorMessage(error, "Failed to fetch pre-launch data") };
  }
}

export async function adjustAccountCreditsAdmin(data: {
  personId: string;
  amount: number;
  reason: string;
}) {
  const session = await auth();
  const role = (session?.user as any)?.role;
  const allowed = ["owner", "manager", "super_admin"];
  if (!role || !allowed.includes(role)) {
    return { success: false, error: "UNAUTHORIZED_ADMIN" };
  }

  try {
    const { adjustCredits } = await import("@/lib/ledger");
    const result = await adjustCredits({
      personId: data.personId,
      amount: data.amount,
      reason: data.reason,
      actorAdminId: session?.user?.name || session?.user?.email || session?.user?.id || "Admin",
    });

    revalidatePath("/admin/pre-launch");
    revalidatePath("/admin/members");
    return { success: true, newBalance: result.newBalance };
  } catch (err: any) {
    return { success: false, error: sanitizeErrorMessage(err, "Failed to adjust credits") };
  }
}

export async function saveGazetteTopics(data: { pinned: string; blocked: string[] }) {
  const session = await auth();
  const role = (session?.user as any)?.role;
  const isAdmin = ["owner", "manager", "super_admin"].includes(role);
  if (!isAdmin) {
    return { success: false, error: "UNAUTHORIZED" };
  }

  try {
    const existing = await db.query.setting.findFirst({
      where: eq(setting.key, "gazette_topics"),
    });

    if (existing) {
      await db
        .update(setting)
        .set({ value: data, updatedAt: new Date() })
        .where(eq(setting.key, "gazette_topics"));
    } else {
      await db.insert(setting).values({
        key: "gazette_topics",
        value: data,
      });
    }

    revalidatePath("/lagazette");
    revalidatePath("/gazette");
    revalidatePath("/admin/pre-launch");
    revalidatePath("/admin/reports");

    return { success: true };
  } catch (err: any) {
    return { success: false, error: sanitizeErrorMessage(err, "Failed to save topics") };
  }
}
