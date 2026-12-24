import { describe, expect, it } from "vitest";

import {
  decodeEntryId,
  encodeEntryId,
  type FeedEntryRef,
} from "./feed-entry-id";

const ref: FeedEntryRef = {
  kind: "record",
  id: "019a5f3e-0000-7000-8000-000000000001",
  date: "2026-12-24",
  recordedAt: new Date("2026-12-24T04:12:00.123Z"),
};

const encoded = (parts: unknown) =>
  Buffer.from(JSON.stringify(parts), "utf8").toString("base64url");

describe("an entry's id (ADR CM-0082 §6)", () => {
  it("reads back as it was written", () => {
    expect(decodeEntryId(encodeEntryId(ref))).toEqual(ref);
  });

  it.each([
    ["not an id", "hello"],
    ["another shape", encoded({ kind: "record" })],
    ["a kind of its own", encoded(["other", ref.date, 1, ref.id])],
    ["a day that is not one", encoded(["record", "2026-02-31", 1, ref.id])],
    ["a time out of range", encoded(["record", ref.date, 1e300, ref.id])],
    ["an id that is not a uuid", encoded(["record", ref.date, 1, "1"])],
  ])("refuses %s", (_, raw) => {
    expect(() => decodeEntryId(raw)).toThrow(
      expect.objectContaining({ code: "INVALID_ENTRY" }),
    );
  });
});
