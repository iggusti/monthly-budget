/**
 * Drain `notification-outbox` and deliver queued budget changes via Telegram.
 *
 * Run by the scheduled GitHub Actions workflow in `.github/workflows/`, where
 * the bot token, chat IDs and Firebase service account live as repo secrets.
 * No Cloud Functions or paid Firebase plan is involved.
 */

const { getApps, initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const helpers = require("./notify-helpers");
const summary = require("./summary");

const OUTBOX = "notification-outbox";
const DEVICES = "devices";
const BUDGETS = "budget";
const SUMMARIES = "notification-summaries";
const MAX_JOBS = 25;
const MAX_PRUNE = 100;
const MAX_ATTEMPTS = 5;
const STALE_AFTER_MS = 10 * 60 * 1000;
const SEND_SPACING_MS = 1200; // Telegram allows roughly one message per second per chat.
const RETRY_COOLDOWN_SECONDS = 120; // Give a flooded bot a long, completely quiet window.
const TELEGRAM_API = "https://api.telegram.org/bot";

function requireEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required secret: ${name}`);
  return value;
}

/** Return processing jobs from a crashed run to the pending queue. */
async function resetStaleJobs(db) {
  const cutoff = new Date(Date.now() - STALE_AFTER_MS).toISOString();
  const snapshot = await db.collection(OUTBOX).where("status", "==", "processing").limit(MAX_JOBS).get();

  const stale = snapshot.docs.filter((entry) => {
    const processingAt = entry.data().processingAt;
    return typeof processingAt === "string" && processingAt < cutoff;
  });
  if (stale.length === 0) return 0;

  const batch = db.batch();
  for (const entry of stale) {
    batch.update(entry.ref, { status: "pending", processingAt: null });
  }
  await batch.commit();
  return stale.length;
}

/** Remove aged completed/failed outbox jobs so the collection stays compact. */
async function pruneOldJobs(db) {
  try {
    const snapshot = await db
      .collection(OUTBOX)
      .where("status", "in", ["sent", "error"])
      .limit(MAX_PRUNE)
      .get();
    const nowMs = Date.now();
    const prunable = snapshot.docs.filter((entry) => helpers.isPrunableJob(entry.data(), nowMs));
    if (prunable.length === 0) return 0;

    const batch = db.batch();
    for (const entry of prunable) batch.delete(entry.ref);
    await batch.commit();
    return prunable.length;
  } catch (error) {
    console.error("Failed to prune old outbox jobs:", error);
    return 0;
  }
}

/**
 * Claim pending jobs with a transaction so two overlapping workflow runs can
 * never send the same job twice. Sorting happens in memory to avoid needing a
 * composite Firestore index.
 */
async function claimJobs(db) {
  const snapshot = await db.collection(OUTBOX).where("status", "==", "pending").limit(200).get();
  const pending = snapshot.docs
    .filter((entry) => entry.data().createdAt && !helpers.isDeferred(entry.data()))
    .sort((a, b) => String(a.data().createdAt).localeCompare(String(b.data().createdAt)))
    .slice(0, MAX_JOBS);

  const claimed = [];
  for (const entry of pending) {
    const job = await db.runTransaction(async (transaction) => {
      const fresh = await transaction.get(entry.ref);
      if (!fresh.exists || fresh.data().status !== "pending") return null;
      transaction.update(entry.ref, {
        status: "processing",
        processingAt: new Date().toISOString()
      });
      return { ref: entry.ref, data: fresh.data() };
    });
    if (job) claimed.push(job);
  }
  return claimed;
}

/** All enabled device registrations. Small collection, so no query needed. */
async function loadDevices(db) {
  const snapshot = await db.collection(DEVICES).get();
  return snapshot.docs.map((entry) => entry.data());
}

async function loadBudget(db, id) {
  if (!id) return null;
  const snap = await db.collection(BUDGETS).doc(id).get();
  return snap.exists ? { id, ...snap.data() } : null;
}

/** Claim a scheduled summary slot once across overlapping workflow runs. */
async function claimSummary(db, summaryId, meta, nowMs = Date.now()) {
  const ref = db.collection(SUMMARIES).doc(summaryId);
  const cutoff = new Date(nowMs - STALE_AFTER_MS).toISOString();
  return db.runTransaction(async (transaction) => {
    const fresh = await transaction.get(ref);
    let attempts = 0;
    let deliveredChats = [];
    if (fresh.exists) {
      const data = fresh.data();
      if (data.status === "sent" || data.status === "error") return null;
      if (data.status === "processing" && typeof data.processingAt === "string" && data.processingAt >= cutoff) {
        return null;
      }
      if (helpers.isDeferred(data, nowMs)) return null;
      attempts = Number(data.attempts || 0);
      deliveredChats = Array.isArray(data.deliveredChats) ? [...data.deliveredChats] : [];
    }
    transaction.set(
      ref,
      {
        ...meta,
        status: "processing",
        processingAt: new Date(nowMs).toISOString(),
        deliveredChats
      },
      { merge: true }
    );
    return { ref, attempts, deliveredChats };
  });
}

async function deliverSummary({ db, token, env, devices, pace, summaryId, kind, monthId, renderContent }) {
  const claimed = await claimSummary(db, summaryId, { kind, monthId });
  if (!claimed) return 0;

  let delivered = [...claimed.deliveredChats];
  try {
    const sends = helpers.summarySends({
      renderContent,
      monthId,
      devices,
      env,
      deliveredChats: delivered
    });

    for (const send of sends) {
      await pace();
      await deliver(token, send.message);
      delivered.push(send.chatId);
      await claimed.ref.update({ deliveredChats: delivered });
      console.log(`Sent ${kind} summary (${send.recipient}/${send.lang}) for ${summaryId}`);
    }

    await claimed.ref.update({
      status: "sent",
      sentAt: new Date().toISOString(),
      processingAt: null,
      retryAfterAt: null,
      recipients: delivered.length,
      deliveredChats: delivered
    });
    return delivered.length ? 1 : 0;
  } catch (error) {
    const message = String(error?.message || error);
    const retryAfter = Number(error?.retryAfter || 0);
    console.error(`Failed summary ${summaryId}: ${message}`);

    if (error?.permanent) {
      await claimed.ref.update({
        status: "error",
        lastError: `${message} (permanent)`,
        processingAt: null,
        retryAfterAt: null,
        recipients: delivered.length,
        deliveredChats: delivered
      });
      return 0;
    }

    if (retryAfter) {
      await claimed.ref.update({
        status: "pending",
        lastError: message,
        processingAt: null,
        retryAfterAt: new Date(Date.now() + (retryAfter + RETRY_COOLDOWN_SECONDS) * 1000).toISOString(),
        deliveredChats: delivered
      });
      return 0;
    }

    const attempts = claimed.attempts + 1;
    const exhausted = attempts >= MAX_ATTEMPTS;
    const backoffSeconds = Math.min(30 * 2 ** (attempts - 1), 600);
    await claimed.ref.update({
      status: exhausted ? "error" : "pending",
      attempts,
      lastError: message,
      processingAt: null,
      retryAfterAt: exhausted ? null : new Date(Date.now() + backoffSeconds * 1000).toISOString(),
      deliveredChats: delivered
    });
    return 0;
  }
}

async function deliverDirectSummary({ token, env, devices, pace, kind, monthId, renderContent }) {
  const sends = helpers.summarySends({ renderContent, monthId, devices, env });
  for (const send of sends) {
    await pace();
    await deliver(token, send.message);
    console.log(`Sent test ${kind} summary (${send.recipient}/${send.lang}) for ${monthId}`);
  }
  return sends.length ? 1 : 0;
}

/**
 * Send Sunday-night weekly and period-end monthly summaries when due (19:00+ WIB,
 * with a next-morning grace window until 09:00 WIB), or immediately when
 * `TEST_SUMMARY` is set via workflow_dispatch.
 */
async function runScheduledSummaries({ db, token, env, getDevices, pace }) {
  const testMode = String(env.TEST_SUMMARY || "none").toLowerCase();
  const forceWeekly = testMode === "weekly" || testMode === "both";
  const forceMonthly = testMode === "monthly" || testMode === "both";
  const forceMode = forceWeekly || forceMonthly;

  const now = new Date();
  const { dateISO, hour } = summary.jakartaParts(now);
  if (!forceMode && !summary.canCheckSummaryWindow(now)) {
    return { weekly: 0, monthly: 0 };
  }

  const activeId = summary.periodIdForDate(dateISO);
  const prevId = summary.previousPeriodId(activeId);
  const scheduledWeeklyDate = summary.weeklyTargetDate(now);
  const weeklyDate = forceWeekly ? dateISO : scheduledWeeklyDate;
  const activeBudget = await loadBudget(db, activeId);
  const dayOfMonth = Number(dateISO.slice(8, 10));
  const needsPrev =
    forceMode ||
    Boolean(weeklyDate) ||
    !activeBudget ||
    dayOfMonth >= 25 ||
    hour < summary.SUMMARY_GRACE_END_HOUR ||
    summary.shiftISODate(dateISO, -6) < summary.periodRangeForBudget(activeBudget).start;
  const prevBudget = needsPrev ? await loadBudget(db, prevId) : null;

  const monthlyTarget = forceMonthly
    ? (activeBudget || prevBudget || null)
    : summary.isMonthlyWindow(activeBudget, now)
      ? activeBudget
      : summary.isMonthlyWindow(prevBudget, now)
        ? prevBudget
        : null;

  const newPeriodDayKey = forceMode ? "" : summary.newPeriodReminderDayKey(now);
  const newPeriodId = newPeriodDayKey ? summary.latestPeriodIdForDate(newPeriodDayKey) : "";
  const loadedNewPeriodBudget =
    newPeriodId && newPeriodId === activeId
      ? activeBudget
      : newPeriodId && newPeriodId === prevId
        ? prevBudget
        : newPeriodId
          ? await loadBudget(db, newPeriodId)
          : null;
  const newPeriodBudget = newPeriodId ? (loadedNewPeriodBudget || { id: newPeriodId }) : null;
  const newPeriodRange = newPeriodBudget ? summary.periodRangeForBudget(newPeriodBudget) : null;
  const newPeriodReminderTooLate =
    Boolean(newPeriodRange?.start && newPeriodDayKey > summary.shiftISODate(newPeriodRange.start, 14));
  const shouldSendNewPeriodReminder =
    Boolean(
      newPeriodDayKey &&
        newPeriodBudget &&
        !newPeriodReminderTooLate &&
        (!loadedNewPeriodBudget || summary.isBudgetWithoutDailyChanges(loadedNewPeriodBudget))
    );

  if (!weeklyDate && !monthlyTarget && !shouldSendNewPeriodReminder) return { weekly: 0, monthly: 0, newPeriod: 0 };

  const devices = await getDevices();
  const stamp = now.toISOString();
  let weekly = 0;
  let monthly = 0;
  let newPeriod = 0;

  if (weeklyDate && (activeBudget || prevBudget)) {
    const stats = summary.computeWeeklyStats({
      budgets: [activeBudget, prevBudget].filter(Boolean),
      activeBudget,
      todayISO: weeklyDate
    });
    const monthId = activeBudget?.id || prevBudget?.id || activeId;
    const renderContent = (lang, recipient) =>
      summary.buildWeeklySummaryContent(lang, stats, { createdAt: stamp, recipient });
    weekly = forceWeekly
      ? await deliverDirectSummary({ token, env, devices, pace, kind: "weekly", monthId, renderContent })
      : await deliverSummary({
          db,
          token,
          env,
          devices,
          pace,
          summaryId: `weekly-${weeklyDate}`,
          kind: "weekly",
          monthId,
          renderContent
        });
  }

  if (monthlyTarget) {
    const prevForMonthlyId = summary.previousPeriodId(monthlyTarget.id);
    const prevForMonthly =
      prevBudget && prevBudget.id === prevForMonthlyId
        ? prevBudget
        : await loadBudget(db, prevForMonthlyId);
    const stats = summary.computeMonthlyStats({
      budget: monthlyTarget,
      prevBudget: prevForMonthly
    });
    const renderContent = (lang, recipient) =>
      summary.buildMonthlySummaryContent(lang, stats, { createdAt: stamp, recipient });
    monthly = forceMonthly
      ? await deliverDirectSummary({
          token,
          env,
          devices,
          pace,
          kind: "monthly",
          monthId: monthlyTarget.id,
          renderContent
        })
      : await deliverSummary({
          db,
          token,
          env,
          devices,
          pace,
          summaryId: `monthly-${monthlyTarget.id}`,
          kind: "monthly",
          monthId: monthlyTarget.id,
          renderContent
        });
  }

  if (shouldSendNewPeriodReminder && newPeriodBudget) {
    const renderContent = (lang, recipient) =>
      summary.buildNewPeriodReminderContent(lang, newPeriodBudget, { createdAt: stamp, recipient });
    newPeriod = await deliverSummary({
      db,
      token,
      env,
      devices,
      pace,
      summaryId: `new-period-${newPeriodBudget.id}-${newPeriodDayKey}`,
      kind: "new-period",
      monthId: newPeriodBudget.id,
      renderContent
    });
  }

  return { weekly, monthly, newPeriod };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function deliver(token, message) {
  const response = await fetch(`${TELEGRAM_API}${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(message)
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.ok !== true) {
    const error = new Error(result.description || `Telegram HTTP ${response.status}`);
    const retryAfter = helpers.retryAfterSeconds(result);
    if (retryAfter) error.retryAfter = retryAfter;
    error.permanent = helpers.isPermanentTelegramError(result);
    throw error;
  }
}

async function main() {
  const token = requireEnv("TELEGRAM_BOT_TOKEN");
  if (!helpers.chatIdsConfigured(process.env)) {
    throw new Error("Set TELEGRAM_CHAT_ID or TELEGRAM_CHAT_ID_HUSBAND / TELEGRAM_CHAT_ID_WIFE");
  }
  const env = { ...process.env, TELEGRAM_BOT_TOKEN: token };

  if (!getApps().length) initializeApp();
  const db = getFirestore();

  const reset = await resetStaleJobs(db);
  const jobs = await claimJobs(db);
  let cachedDevices = null;
  const getDevices = async () => {
    if (!cachedDevices) cachedDevices = await loadDevices(db);
    return cachedDevices;
  };
  const devices = jobs.length ? await getDevices() : [];

  let sent = 0;
  let skipped = 0;
  let failed = 0;
  let lastSentAt = 0;

  // Pace every message in the run, including ones from different jobs.
  async function pace() {
    const wait = SEND_SPACING_MS - (Date.now() - lastSentAt);
    if (wait > 0) await sleep(wait);
    lastSentAt = Date.now();
  }

  for (const job of jobs) {
    const { before, after, monthId, editorUid } = job.data;
    let delivered = Array.isArray(job.data.deliveredChats) ? [...job.data.deliveredChats] : [];
    try {
      const sends = helpers.plannedSends({
        before: before || null,
        after: after || null,
        monthId,
        editorUid: editorUid || null,
        devices,
        env,
        job: job.data,
        deliveredChats: delivered
      });

      if (!sends.length) {
        console.log(`No recipients for ${monthId}: editor=${editorUid || "none"} devices=${devices.length}`);
      }

      for (const send of sends) {
        await pace();
        await deliver(token, send.message);
        // Persist after every chat so a later failure never re-sends this one.
        delivered.push(send.chatId);
        await job.ref.update({ deliveredChats: delivered });
        console.log(`Sent ${send.recipient}/${send.lang} Telegram message for ${monthId}`);
      }

      await job.ref.update({
        status: "sent",
        processedAt: new Date().toISOString(),
        processingAt: null,
        retryAfterAt: null,
        recipients: delivered.length,
        deliveredChats: delivered
      });
      if (delivered.length) sent += 1;
      else skipped += 1;
    } catch (error) {
      const message = String(error?.message || error);
      const retryAfter = Number(error?.retryAfter || 0);
      console.error(`Failed job ${job.ref.id}: ${message}`);

      // A Telegram throttle is temporary: keep the job queued without burning
      // an attempt, so a long API outage cannot silently drop notifications.
      if (error?.permanent) {
        await job.ref.update({
          status: "error",
          lastError: `${message} (permanent)`,
          processingAt: null,
          retryAfterAt: null,
          recipients: delivered.length,
          deliveredChats: delivered
        });
        failed += 1;
        continue;
      }

      if (retryAfter) {
        await job.ref.update({
          status: "pending",
          lastError: message,
          processingAt: null,
          retryAfterAt: new Date(Date.now() + (retryAfter + RETRY_COOLDOWN_SECONDS) * 1000).toISOString(),
          deliveredChats: delivered
        });
        continue;
      }

      const attempts = Number(job.data.attempts || 0) + 1;
      const exhausted = attempts >= MAX_ATTEMPTS;
      const backoffSeconds = Math.min(30 * 2 ** (attempts - 1), 600);
      await job.ref.update({
        status: exhausted ? "error" : "pending",
        attempts,
        lastError: message,
        processingAt: null,
        retryAfterAt: exhausted ? null : new Date(Date.now() + backoffSeconds * 1000).toISOString(),
        deliveredChats: delivered
      });
      failed += 1;
    }
  }

  const summaryResult = await runScheduledSummaries({ db, token, env, getDevices, pace });
  const pruned = await pruneOldJobs(db);

  console.log(
    `Telegram sender: ${jobs.length} claimed, ${reset} reset, ${sent} sent, ${skipped} skipped, ${failed} failed, ${pruned} pruned, summaries(weekly=${summaryResult.weekly}, monthly=${summaryResult.monthly})`
  );
}

main().catch((error) => {
  console.error("Telegram sender stopped:", error);
  process.exitCode = 1;
});
