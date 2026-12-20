import { describe, expect, it } from "vitest";

import { PAYMENTS_TABS } from "@/app/app/_components/finance/payments-hub/payments-tabs";
import { MATERIALS_TABS } from "@/app/app/_components/procurement/materials-hub/materials-tabs";
import { EQUIPMENT_TABS } from "@/app/app/_components/site-work/equipment/equipment-tabs";
import {
  PROJECT_MODULE_KEYS,
  PROJECT_MODULES,
} from "@/src/projects/domain/project-modules";
import { PROJECT_NAV_GROUPS } from "@/src/projects/domain/project-nav-groups";

import {
  activeProjectSegment,
  firstProjectModulePath,
  projectIdFromPath,
  projectModuleHref,
  projectNavGroups,
} from "./project-nav";

const ID = "0199c4a0-0000-7000-8000-000000000001";

function labels(groups: ReturnType<typeof projectNavGroups>) {
  return groups.map((group) => [
    group.label,
    group.sections.map((section) => section.label),
  ]);
}

describe("PROJECT_NAV_GROUPS", () => {
  it("puts every module under exactly one heading", () => {
    const keys = PROJECT_NAV_GROUPS.flatMap((group) => group.keys);
    expect([...keys].sort()).toEqual([...PROJECT_MODULE_KEYS].sort());
  });
});

describe("PROJECT_MODULES", () => {
  it("shows a hub of tabs exactly when one of its tabs opens (ADR CM-0059)", () => {
    const menusOf = (key: string) => {
      const found = PROJECT_MODULES.find((item) => item.key === key);
      if (found == null) throw new Error(key);
      return [
        found.menu,
        ...("alsoMenus" in found ? found.alsoMenus : []),
      ].sort();
    };
    const unique = (menus: readonly string[]) => [...new Set(menus)].sort();
    expect(menusOf("payments")).toEqual(
      unique(PAYMENTS_TABS.flatMap((tab) => tab.menus)),
    );
    expect(menusOf("materials")).toEqual(
      unique(MATERIALS_TABS.map((tab) => tab.menu)),
    );
    expect(menusOf("equipment_usage")).toEqual(
      unique(EQUIPMENT_TABS.flatMap((tab) => tab.menus)),
    );
  });
});

describe("projectNavGroups", () => {
  it("offers nothing until the home loads, or when it cannot (ADR CM-0059)", () => {
    expect(projectNavGroups(undefined)).toEqual([]);
  });

  it("shows the member's modules under fixed headings, not in tile order", () => {
    const home = {
      modules: [
        { key: "payments", hidden: false },
        { key: "documents", hidden: false },
        { key: "attendance", hidden: false },
        { key: "gallery", hidden: true },
      ],
    };
    expect(labels(projectNavGroups(home))).toEqual([
      ["Site work", ["Attendance"]],
      ["Materials & money", ["Payments"]],
      ["Files", ["Documents"]],
    ]);
  });
});

describe("projectModuleHref", () => {
  it("is the module's segment under the Project, for every module", () => {
    for (const item of PROJECT_MODULES)
      expect(projectModuleHref(ID, item.key)).toBe(
        `/app/projects/${ID}/${item.segment}`,
      );
  });
});

describe("firstProjectModulePath", () => {
  const base = `/app/projects/${ID}`;

  it("is Dashboard when the member may open it", () => {
    const groups = projectNavGroups({
      modules: [{ key: "dashboard", hidden: false }],
    });
    expect(firstProjectModulePath(ID, groups)).toBe(`${base}/dashboard`);
  });

  it("is the first module in the menu when Dashboard is hidden or not allowed", () => {
    const hidden = projectNavGroups({
      modules: [
        { key: "reports", hidden: false },
        { key: "dashboard", hidden: true },
        { key: "attendance", hidden: false },
      ],
    });
    expect(firstProjectModulePath(ID, hidden)).toBe(`${base}/attendance`);
  });

  it("is null when the member can open no module", () => {
    expect(
      firstProjectModulePath(ID, projectNavGroups({ modules: [] })),
    ).toBeNull();
    const allHidden = projectNavGroups({
      modules: [{ key: "dashboard", hidden: true }],
    });
    expect(firstProjectModulePath(ID, allHidden)).toBeNull();
  });
});

describe("projectIdFromPath", () => {
  it("reads the Project from any page under it", () => {
    expect(projectIdFromPath(`/app/projects/${ID}`)).toBe(ID);
    expect(projectIdFromPath(`/app/projects/${ID}/payments/wages`)).toBe(ID);
  });

  it("is null on the Projects home, New Project and other areas", () => {
    expect(projectIdFromPath("/app/projects")).toBeNull();
    expect(projectIdFromPath("/app/projects/new")).toBeNull();
    expect(projectIdFromPath("/app/masters/suppliers")).toBeNull();
  });

  it("is null, not a crash, for a malformed escape", () => {
    expect(projectIdFromPath("/app/projects/%E0")).toBeNull();
    expect(projectIdFromPath("/app/projects/%E0/payments")).toBeNull();
  });
});

describe("activeProjectSegment", () => {
  const segments = ["dashboard", "payments", "tasks"];

  it("is the module the page is under", () => {
    expect(
      activeProjectSegment(`/app/projects/${ID}/payments/wages`, ID, segments),
    ).toBe("payments");
  });

  it("is none on Edit, the bare Project path and pages outside the menu", () => {
    expect(
      activeProjectSegment(`/app/projects/${ID}/edit`, ID, segments),
    ).toBeNull();
    expect(
      activeProjectSegment(`/app/projects/${ID}`, ID, segments),
    ).toBeNull();
    expect(
      activeProjectSegment(`/app/projects/${ID}/gallery`, ID, segments),
    ).toBeNull();
  });
});
