import type { PlatformStatusResponse } from "../shared/platform-types.ts";
export declare function arePlatformStatusesEqual(a: PlatformStatusResponse | null, b: PlatformStatusResponse | null): boolean;
export declare function shouldPollPlatformStatus(isVisible: boolean, currentStatus: PlatformStatusResponse | null): boolean;
export declare function getPlatformPollIntervalMs(isVisible: boolean, currentStatus: PlatformStatusResponse | null): number;
/** Never reschedule from a completed request. It may predate a minimize,
 * unmount, or another visibility change that already started a new timer. */
export declare function watchPlatformStatus(page: Pick<Document, "visibilityState" | "addEventListener" | "removeEventListener">, intervalMs: number, refresh: () => void): () => void;
