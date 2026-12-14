import type { PlatformStatusResponse } from "../shared/platform-types.ts";

export function arePlatformStatusesEqual(
  a: PlatformStatusResponse | null,
  b: PlatformStatusResponse | null,
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  const aPlatforms = a.platforms;
  const bPlatforms = b.platforms;
  if (!aPlatforms || !bPlatforms) return false;

  const aKeys = Object.keys(aPlatforms).sort();
  const bKeys = Object.keys(bPlatforms).sort();
  if (aKeys.length !== bKeys.length) return false;

  for (let i = 0; i < aKeys.length; i++) {
    const key = aKeys[i] as keyof typeof aPlatforms;
    if (key !== bKeys[i]) return false;
    const pa = aPlatforms[key];
    const pb = bPlatforms[key];
    if (!pa || !pb) return false;

    if (
      pa.id !== pb.id ||
      pa.enabled !== pb.enabled ||
      pa.runtimeAvailable !== pb.runtimeAvailable ||
      pa.runtimeState !== pb.runtimeState ||
      pa.authenticated !== pb.authenticated ||
      pa.sessionEstablished !== pb.sessionEstablished ||
      pa.account?.handle !== pb.account?.handle ||
      pa.account?.name !== pb.account?.name ||
      pa.lastError !== pb.lastError
    ) {
      return false;
    }
  }

  return true;
}

export function shouldPollPlatformStatus(
  isVisible: boolean,
  currentStatus: PlatformStatusResponse | null,
): boolean {
  if (!isVisible) return false;
  if (!currentStatus) return true;

  // A saved profile may stay idle indefinitely. Only work actually in
  // progress needs fast polling.
  return Object.values(currentStatus.platforms).some(
    (p) => p.enabled && p.runtimeState === "starting",
  );
}

export function getPlatformPollIntervalMs(
  isVisible: boolean,
  currentStatus: PlatformStatusResponse | null,
): number {
  if (!isVisible) return 0;
  if (shouldPollPlatformStatus(isVisible, currentStatus)) return 2000;

  // Steady state: check on visibility change or low frequency 30s
  return 30000;
}

/** Never reschedule from a completed request. It may predate a minimize,
 * unmount, or another visibility change that already started a new timer. */
export function watchPlatformStatus(
  page: Pick<Document, "visibilityState" | "addEventListener" | "removeEventListener">,
  intervalMs: number,
  refresh: () => void,
): () => void {
  let timer: ReturnType<typeof setInterval> | undefined;
  const schedule = () => {
    clearInterval(timer);
    if (page.visibilityState === "visible" && intervalMs > 0) {
      timer = setInterval(refresh, intervalMs);
    }
  };
  const onVisibilityChange = () => {
    schedule();
    if (page.visibilityState === "visible") refresh();
  };
  schedule();
  page.addEventListener("visibilitychange", onVisibilityChange);
  return () => {
    clearInterval(timer);
    page.removeEventListener("visibilitychange", onVisibilityChange);
  };
}
