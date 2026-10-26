import { NextResponse } from "next/server";
import {
  ensureWeek,
  getCurrentWeek,
  getLockTime,
  readUsers,
  readWeeks,
  writeWeeks,
} from "@/app/lib/worstPick";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const REMINDER_LEAD_MS = 3 * 60 * 60 * 1000;
// Fixed cron times can be slightly early/late for kickoffs near the usual slots.
const EARLY_TOLERANCE_MS = 15 * 60 * 1000;
const LATE_TOLERANCE_MS = 10 * 60 * 1000;

function isScheduledUkTime(now: Date): boolean {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    weekday: "short",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const weekday = parts.find((part) => part.type === "weekday")?.value;
  const hour = parts.find((part) => part.type === "hour")?.value;
  return (
    (weekday === "Sat" && hour === "12") || (weekday === "Tue" && hour === "17")
  );
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });
}

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    return NextResponse.json(
      { error: "Cron secret is not configured" },
      { status: 503 },
    );
  }
  if (request.headers.get("authorization") !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const now = new Date();
  if (!isScheduledUkTime(now)) {
    return NextResponse.json({ sent: false, reason: "not-scheduled-uk-time" });
  }

  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) {
    return NextResponse.json(
      { error: "Telegram is not configured" },
      { status: 503 },
    );
  }

  try {
    const users = readUsers();
    const week = getCurrentWeek(users);
    if (week < 1) return NextResponse.json({ sent: false, reason: "no-round" });

    const kickoff = getLockTime(users, week);
    if (!kickoff) {
      return NextResponse.json({ sent: false, reason: "no-kickoff" });
    }

    const kickoffKey = kickoff.toISOString();
    const reminderTime = kickoff.getTime() - REMINDER_LEAD_MS;
    const currentTime = now.getTime();
    if (
      currentTime < reminderTime - EARLY_TOLERANCE_MS ||
      currentTime > reminderTime + LATE_TOLERANCE_MS
    ) {
      return NextResponse.json({
        sent: false,
        reason: "outside-reminder-window",
      });
    }

    const weeks = readWeeks();
    const entry = ensureWeek(weeks, week);
    if (entry.locked || entry.revealed) {
      return NextResponse.json({ sent: false, reason: "voting-closed" });
    }
    if (entry.reminderSentForKickoff === kickoffKey) {
      return NextResponse.json({ sent: false, reason: "already-sent" });
    }

    const voted = new Set(entry.votes.map((vote) => vote.voter));
    const missingVoters = users
      .map((user) => user.username)
      .filter((username) => !voted.has(username));

    // Record the reminder even if everybody has already voted, so this kickoff
    // is processed only once and a later invocation cannot send a stale list.
    if (missingVoters.length === 0) {
      entry.reminderSentForKickoff = kickoffKey;
      writeWeeks(weeks);
      return NextResponse.json({ sent: false, reason: "everyone-voted" });
    }

    const kickoffLabel = new Intl.DateTimeFormat("en-GB", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Europe/London",
    }).format(kickoff);
    const message = [
      `⏰ <b>Worst Pick votes — Round ${week}</b>`,
      `Kick-off is at ${escapeHtml(kickoffLabel)} (UK time). Please submit your vote now.`,
      "Still to vote:",
      ...missingVoters.map((username) => `• ${escapeHtml(username)}`),
      "Votes remain secret.",
    ].join("\n");

    const telegramResponse = await fetch(
      `https://api.telegram.org/bot${token}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text: message,
          parse_mode: "HTML",
        }),
      },
    );
    const telegramResult = (await telegramResponse.json()) as { ok?: boolean };
    if (!telegramResponse.ok || !telegramResult.ok) {
      console.error("Worst Pick reminder failed:", telegramResult);
      return NextResponse.json(
        { error: "Telegram reminder could not be sent" },
        { status: 502 },
      );
    }

    entry.reminderSentForKickoff = kickoffKey;
    writeWeeks(weeks);
    return NextResponse.json({
      sent: true,
      week,
      missingCount: missingVoters.length,
    });
  } catch (error) {
    console.error("Worst Pick reminder error:", error);
    return NextResponse.json(
      { error: "Reminder processing failed" },
      { status: 500 },
    );
  }
}
