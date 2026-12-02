import {
  processAuditOutbox,
  safeAuditErrorCode,
} from "./audit-outbox.service";

const DEFAULT_INTERVAL_MS = 5_000;

let started = false;
let timer: NodeJS.Timeout | undefined;
let activeRun: Promise<void> | undefined;

const scheduleNextRun = (intervalMs: number) => {
  if (!started) return;

  timer = setTimeout(() => {
    timer = undefined;
    void run(intervalMs);
  }, intervalMs);
  timer.unref();
};

const run = async (intervalMs: number) => {
  if (!started || activeRun) return;

  const currentRun = (async () => {
    try {
      const result = await processAuditOutbox();
      if (result.claimed > 0 || result.failed > 0) {
        console.info(
          `Audit outbox batch: delivered=${result.delivered}, retried=${result.retried}, failed=${result.failed}.`,
        );
      }
    } catch (error) {
      console.error(
        `Audit outbox worker run failed (${safeAuditErrorCode(error)}).`,
      );
    }
  })();

  activeRun = currentRun;
  try {
    await currentRun;
  } finally {
    if (activeRun === currentRun) activeRun = undefined;
    scheduleNextRun(intervalMs);
  }
};

export const startAuditOutboxWorker = (
  intervalMs = DEFAULT_INTERVAL_MS,
): void => {
  if (!Number.isInteger(intervalMs) || intervalMs < 1_000) {
    throw new Error("Audit outbox worker interval must be at least 1000ms.");
  }
  if (started) return;

  started = true;
  void run(intervalMs);
};

export const stopAuditOutboxWorker = async (): Promise<void> => {
  started = false;
  if (timer) {
    clearTimeout(timer);
    timer = undefined;
  }

  const currentRun = activeRun;
  if (currentRun) await currentRun;
};
