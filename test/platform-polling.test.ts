import assert from "node:assert/strict";
import test from "node:test";
import { watchPlatformStatus, getPlatformPollIntervalMs, shouldPollPlatformStatus, arePlatformStatusesEqual } from "../src/client/platform-polling.ts";
import type { PlatformStatusResponse } from "../src/shared/platform-types.ts";

test("Phase 4: 1. arePlatformStatusesEqual correctly detects changes and prevents redundant setState", () => {
  const s1: PlatformStatusResponse = {
    platforms: {
      xiaohongshu: {
        id: "xiaohongshu",
        name: "小红书",
        enabled: true,
        runtimeAvailable: true,
        runtimeState: "ready",
        authenticated: true,
      },
      x: {
        id: "x",
        name: "Twitter / X",
        enabled: true,
        runtimeAvailable: true,
        runtimeState: "stopped",
        authenticated: false,
      },
    },
  };

  const s2: PlatformStatusResponse = JSON.parse(JSON.stringify(s1));
  assert.equal(arePlatformStatusesEqual(s1, s2), true);

  s2.platforms.x.authenticated = true;
  assert.equal(arePlatformStatusesEqual(s1, s2), false);
});

test("Phase 4: 2. shouldPollPlatformStatus respects visibility and platform state", () => {
  // If document is hidden, do not poll
  assert.equal(shouldPollPlatformStatus(false, null), false);

  // If login is pending on either platform, poll frequently (2s)
  const pendingState: PlatformStatusResponse = {
    platforms: {
      xiaohongshu: {
        id: "xiaohongshu",
        name: "小红书",
        enabled: true,
        runtimeAvailable: true,
        runtimeState: "ready",
        authenticated: false,
        lastError: undefined,
      },
      x: {
        id: "x",
        name: "Twitter / X",
        enabled: true,
        runtimeAvailable: true,
        runtimeState: "starting",
        authenticated: false,
      },
    },
  };
  assert.equal(shouldPollPlatformStatus(true, pendingState), true);
  assert.equal(getPlatformPollIntervalMs(true, pendingState), 2000);
  assert.equal(getPlatformPollIntervalMs(false, pendingState), 0);

  // A closed browser with a saved login is idle, not a verification in flight.
  pendingState.platforms.x.runtimeState = "stopped";
  pendingState.platforms.x.sessionEstablished = true;
  assert.equal(shouldPollPlatformStatus(true, pendingState), false);
  assert.equal(getPlatformPollIntervalMs(true, pendingState), 30000);
  assert.equal(getPlatformPollIntervalMs(false, pendingState), 0);
});

test("minimizing and restoring DSH leaves one timer and unmounting removes all polling", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const page = Object.assign(new EventTarget(), { visibilityState: "visible" as DocumentVisibilityState });
  let polls = 0;
  const stop = watchPlatformStatus(page, 30000, () => { polls++; });
  for (let i = 1; i <= 6; i++) {
    page.visibilityState = "hidden";
    page.dispatchEvent(new Event("visibilitychange"));
    t.mock.timers.tick(60000);
    assert.equal(polls, i - 1, "no requests while hidden");
    page.visibilityState = "visible";
    page.dispatchEvent(new Event("visibilitychange"));
    assert.equal(polls, i, "one snapshot per restore");
  }
  t.mock.timers.tick(30000);
  assert.equal(polls, 7, "only one scheduled refresh");
  stop();
  page.dispatchEvent(new Event("visibilitychange"));
  t.mock.timers.tick(60000);
  assert.equal(polls, 7, "no refresh after leaving settings");
});
