import { beforeEach, describe, expect, it, vi } from "vitest";

import type { PageViewSettings } from "./page-view-settings";

const mocks = vi.hoisted(() => ({
  mayStillSend: vi.fn<() => Promise<boolean>>(),
  sendPageView: vi.fn(),
  scriptLoaded: vi.fn(),
}));
vi.mock("./send-page-view", () => {
  mocks.scriptLoaded();
  return { sendPageView: mocks.sendPageView };
});

const settings = { token: "phc_test", userId: "user-1" } as PageViewSettings;

/** Fresh modules: signing out ends page views until the page is loaded again. */
async function pageLoaded() {
  vi.resetModules();
  const { pageOpened } = await import("./page-opened");
  return {
    open: (path: string) => pageOpened(settings, path, mocks.mayStillSend),
    storage: await import("./page-view-storage"),
  };
}

describe("pageOpened", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.mayStillSend.mockResolvedValue(true);
  });

  it("asks the server before every page view", async () => {
    const { open } = await pageLoaded();
    await open("/app/projects");
    await open("/app/staff");
    expect(mocks.mayStillSend).toHaveBeenCalledTimes(2);
    expect(mocks.sendPageView.mock.calls).toEqual([
      [settings, "/app/projects"],
      [settings, "/app/staff"],
    ]);
  });

  it("stops and forgets once sharing is off on another device", async () => {
    const { open, storage } = await pageLoaded();
    const stop = vi.fn();
    storage.onForgetPageViews(stop);
    mocks.mayStillSend.mockResolvedValue(false);
    await open("/app/projects");
    expect(stop).toHaveBeenCalledOnce();
    expect(mocks.scriptLoaded).not.toHaveBeenCalled();
    expect(mocks.sendPageView).not.toHaveBeenCalled();
  });

  it("sends nothing without an answer, and does not fail the page", async () => {
    const { open } = await pageLoaded();
    mocks.mayStillSend.mockRejectedValue(new Error("offline"));
    await expect(open("/app")).resolves.toBeUndefined();
    expect(mocks.sendPageView).not.toHaveBeenCalled();
  });

  it("drops a page view that was waiting when the User signed out", async () => {
    const { open, storage } = await pageLoaded();
    let answer: (allowed: boolean) => void = () => undefined;
    mocks.mayStillSend.mockReturnValueOnce(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    const waiting = open("/app/projects");
    storage.endPageViews();
    answer(true);
    await waiting;
    // And one opened before the page is loaded again.
    await open("/app/staff");
    expect(mocks.sendPageView).not.toHaveBeenCalled();
  });

  it("starts again when a User turns sharing back on", async () => {
    const { open, storage } = await pageLoaded();
    storage.forgetPageViews();
    await open("/app/projects");
    expect(mocks.sendPageView).toHaveBeenCalledOnce();
  });
});
