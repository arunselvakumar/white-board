import { describe, expect, it } from "vitest";

import { departmentStatus } from "./department-status";

describe("a department's status (ADR CM-0072)", () => {
  it("counts what is ticked when it is on and has a screen to open", () => {
    expect(
      departmentStatus(
        "marketing",
        { "marketing.visits": ["create", "read"] },
        [],
      ),
    ).toEqual({ text: "On. 2 of 25 permissions.", hidden: false });
  });

  it("says it is still hidden when it is on and opens no screen", () => {
    expect(
      departmentStatus("marketing", { "marketing.visits": ["create"] }, []),
    ).toMatchObject({ hidden: true });
    expect(departmentStatus("human_resources", {}, [])).toEqual({
      text: "On, but still hidden. Tick View on at least one feature.",
      hidden: true,
    });
  });

  it("says the ticks come back when it is off", () => {
    const status = (ticks: ("create" | "read")[]) =>
      departmentStatus("marketing", { "marketing.visits": ticks }, [
        "marketing",
      ]).text;
    expect(status([])).toBe("Off. Hidden completely.");
    expect(status(["read"])).toBe(
      "Off. Hidden completely. Your 1 tick comes back if you turn it on.",
    );
    expect(status(["create", "read"])).toBe(
      "Off. Hidden completely. Your 2 ticks come back if you turn it on.",
    );
  });
});
