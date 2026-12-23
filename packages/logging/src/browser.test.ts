import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type * as Browser from "./browser";
import { ClientErrorsModel, type ClientError } from "./client-error-model";

const listeners = new Map<string, (event: unknown) => void>();
const beacons: Blob[] = [];
let online = true;
let browser: typeof Browser;

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  listeners.clear();
  beacons.length = 0;
  online = true;
  const target = {
    location: {
      pathname: "/app/projects/0193b7a2-6c1e-7f00-8a11-2b3c4d5e6f70",
    },
    addEventListener: (type: string, listener: (event: unknown) => void) => {
      listeners.set(type, listener);
    },
  };
  vi.stubGlobal("window", target);
  vi.stubGlobal("document", { ...target, visibilityState: "visible" });
  vi.stubGlobal("navigator", {
    get onLine() {
      return online;
    },
    sendBeacon: (_url: string, body: Blob) => {
      beacons.push(body);
      return true;
    },
  });
  browser = await import("./browser");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function sent(): Promise<ClientError[]> {
  vi.runAllTimers();
  const bodies = await Promise.all(beacons.map((blob) => blob.text()));
  return bodies.flatMap(
    (body) => ClientErrorsModel.parse(JSON.parse(body)).errors,
  );
}

describe("reportClientError", () => {
  it("sends what the endpoint accepts, with the ids out of the page", async () => {
    browser.reportClientError(new TypeError("x is undefined"), {
      kind: "render",
      source: "page",
    });
    expect(await sent()).toEqual([
      expect.objectContaining({
        kind: "render",
        source: "page",
        page: "/app/projects/[id]",
        type: "TypeError",
        message: "x is undefined",
      }),
    ]);
  });

  it("sends one error once, however many handlers see it", async () => {
    const error = new Error("boom");
    browser.reportClientError(error, { kind: "query" });
    browser.reportClientError(error, { kind: "render" });
    // A retry throws a new error for the same failure.
    browser.reportClientError(new Error("boom"), { kind: "query" });
    expect(await sent()).toHaveLength(1);
  });

  it.each([
    ["a refusal", Object.assign(new Error("Taken"), { status: 409 })],
    ["a cancelled request", new DOMException("Cancelled", "AbortError")],
    ["a redirect", Object.assign(new Error("x"), { digest: "NEXT_REDIRECT;" })],
    ["a person's choice", Object.assign(new Error("x"), { expected: true })],
    [
      "an extension's error",
      Object.assign(new Error("x"), {
        stack: "Error: x\n    at f (chrome-extension://abc/x.js:1:1)",
      }),
    ],
  ])("leaves out %s", async (_what, error) => {
    browser.reportClientError(error, { kind: "handled" });
    expect(await sent()).toEqual([]);
  });

  it("stops after 30 errors on one page load", async () => {
    for (let index = 0; index < 50; index += 1)
      browser.reportClientError(new Error(`boom ${String(index)}`), {
        kind: "query",
      });
    expect(await sent()).toHaveLength(30);
  });

  it("waits until the phone is back online", async () => {
    online = false;
    browser.installBrowserLogging();
    browser.reportClientError(new Error("boom"), { kind: "query" });
    expect(await sent()).toEqual([]);
    online = true;
    listeners.get("online")?.({});
    expect(await sent()).toHaveLength(1);
  });

  it("leaves out requests cut off by leaving the page", async () => {
    browser.installBrowserLogging();
    const cutOff = (input: string) => {
      browser.reportRequestError(new TypeError("Failed to fetch"), { input });
    };
    cutOff("/api/before");
    browser.reportClientError(new Error("boom"), { kind: "query" });
    listeners.get("pagehide")?.({});
    cutOff("/api/during");
    expect((await sent()).map((error) => error.message)).toEqual(["boom"]);

    // Back from the browser's page cache.
    listeners.get("pageshow")?.({});
    cutOff("/api/after");
    expect((await sent()).at(-1)?.requestPath).toBe("/api/after");
  });

  it("catches what nothing else did", async () => {
    browser.installBrowserLogging();
    listeners.get("error")?.({ error: new Error("uncaught") });
    listeners.get("error")?.({ error: null, message: "Script error." });
    listeners.get("unhandledrejection")?.({ reason: new Error("rejected") });
    expect((await sent()).map((error) => error.kind)).toEqual([
      "uncaught",
      "unhandledRejection",
    ]);
  });

  it("does nothing on the server", () => {
    vi.stubGlobal("window", undefined);
    browser.reportClientError(new Error("boom"), { kind: "query" });
    vi.runAllTimers();
    expect(beacons).toEqual([]);
  });
});

describe("reportingFetch", () => {
  it("reports 5xx and no answer, and leaves 4xx to the server", async () => {
    const answers = [
      new Response(null, { status: 200 }),
      new Response(null, { status: 404 }),
      new Response(null, {
        status: 503,
        headers: { "x-vercel-id": "bom1::a" },
      }),
    ];
    vi.stubGlobal("fetch", () => {
      const next = answers.shift();
      return next === undefined
        ? Promise.reject(new TypeError("Failed to fetch"))
        : Promise.resolve(next);
    });
    const get = () => browser.reportingFetch("/api/classes/12?token=secret");
    await get();
    await get();
    expect((await get()).status).toBe(503);
    await expect(get()).rejects.toThrow("Failed to fetch");
    expect(await sent()).toEqual([
      expect.objectContaining({
        kind: "request",
        method: "GET",
        requestPath: "/api/classes/[id]",
        statusCode: 503,
        requestId: "bom1::a",
      }),
      expect.not.objectContaining({ statusCode: expect.anything() as number }),
    ]);
  });
});
