import { describe, expect, it } from "vitest";

import { MEMBER_FEED_TYPES, OWNER_FEED_TYPES } from "@/src/queries/activity";
import { RECORD_AREAS } from "@/src/reporting/domain/record-changes";

describe("the Feed's Type filter (ADR CM-0080 §4)", () => {
  it("gives a Member the Project Activity's types, and the Owner every area too", () => {
    expect(MEMBER_FEED_TYPES).toEqual(["all", "team", "check_ins"]);
    expect(OWNER_FEED_TYPES).toEqual([...MEMBER_FEED_TYPES, ...RECORD_AREAS]);
  });
});
