import { describe, expect, it } from "vitest";
import { accessLabel, readAccess, roleAccess } from "./access";

describe("saved roles", () => {
  it("reads a saved role and keeps its name", () => {
    const a = readAccess(roleAccess({ id: "r1", name: "Document manager", perms: ["settings.documents", "documents.view"] }, "ALL"));
    expect(a).toEqual({ preset: "ROLE", scope: "ALL", perms: ["settings.documents", "documents.view"], roleId: "r1", roleName: "Document manager" });
    expect(accessLabel(a)).toBe("Document manager");
  });
  it("drops permissions that don't exist", () => {
    expect(readAccess({ preset: "ROLE", roleId: "r1", roleName: "X", perms: ["documents.view", "hack.everything"] }).perms).toEqual(["documents.view"]);
  });
  it("a role without an id falls back to Custom with the same switches", () => {
    expect(readAccess({ preset: "ROLE", perms: ["documents.view"] })).toEqual({ preset: "CUSTOM", scope: "OWN", perms: ["documents.view"] });
  });
  it("built-in presets still use their fixed permissions", () => {
    expect(readAccess({ preset: "READ_ONLY", perms: ["settings.manage"] }).perms).not.toContain("settings.manage");
  });
});

describe("Visa consultant", () => {
  it("old Consultant / unknown presets become Visa consultant", () => {
    const a = readAccess({ preset: "CONSULTANT", scope: "OWN", perms: [] });
    expect(a.preset).toBe("SALES_PERSON");
    expect(accessLabel(a)).toBe("Visa consultant");
    expect(a.perms).toEqual(expect.arrayContaining(["bookings.edit", "applications.create", "documents.review", "applications.status"]));
  });
});
