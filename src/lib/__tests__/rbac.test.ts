import { describe, expect, it } from "vitest";
import {
  ALL_PERMISSION_KEYS,
  applyActionPermissionToggle,
  applyMenuAccessToggle,
  assertRoleCode,
  assertSystemRolePermissionSafety,
  DEFAULT_ROLE_TEMPLATES,
  hasAnyPermission,
  hasPermission,
  MENU_ACCESS_MODULES,
  resolveAllowedLandingPath,
  validatePermissionKeys,
} from "../rbac";

describe("RBAC pure domain helpers", () => {
  it("evaluates single and multi permission checks fail-closed", () => {
    const staffPerms = ["dashboard.view", "orders.view", "orders.process"];
    expect(hasPermission(staffPerms, "orders.process")).toBe(true);
    expect(hasPermission(staffPerms, "orders.write")).toBe(false);
    expect(hasAnyPermission(staffPerms, ["orders.write", "orders.process"])).toBe(
      true
    );
    expect(hasAnyPermission(staffPerms, ["roles.manage", "users.manage"])).toBe(
      false
    );
    expect(hasPermission([], "dashboard.view")).toBe(false);
  });

  it("validates permission arrays strictly and deduplicates valid keys", () => {
    const valid = validatePermissionKeys([
      "dashboard.view",
      "orders.view",
      "dashboard.view",
    ]);
    expect(valid).toEqual(["dashboard.view", "orders.view"]);
    expect(() => validatePermissionKeys("dashboard.view")).toThrow();
    expect(() => validatePermissionKeys(["invalid.key"])).toThrow();
  });

  it("normalizes and validates role codes strictly", () => {
    expect(assertRoleCode("  Cashier_1 ")).toBe("cashier_1");
    expect(assertRoleCode("read-only")).toBe("read-only");
    expect(() => assertRoleCode("a")).toThrow();
    expect(() => assertRoleCode("bad role!")).toThrow();
    expect(() => assertRoleCode(123)).toThrow();
  });

  it("prevents stripping locked privileges from admin and owner system roles", () => {
    expect(() =>
      assertSystemRolePermissionSafety("admin", ALL_PERMISSION_KEYS)
    ).not.toThrow();
    expect(() =>
      assertSystemRolePermissionSafety("owner", ALL_PERMISSION_KEYS)
    ).not.toThrow();
    expect(() =>
      assertSystemRolePermissionSafety("admin", ["dashboard.view", "roles.manage"])
    ).toThrow();
    expect(() =>
      assertSystemRolePermissionSafety("owner", ["dashboard.view", "users.manage"])
    ).toThrow();
    expect(() =>
      assertSystemRolePermissionSafety("staff", ["dashboard.view"])
    ).not.toThrow();
  });

  it("resolves landing path to allowed route or self-service preferences", () => {
    expect(
      resolveAllowedLandingPath("/orders", ["dashboard.view", "orders.view"])
    ).toBe("/orders");
    expect(resolveAllowedLandingPath("/finance", ["chat.view"])).toBe("/chat");
    expect(resolveAllowedLandingPath("/dashboard", [])).toBe(
      "/settings/preferences"
    );
  });

  it("defines default multi-branch role templates with valid permissions", () => {
    const codes = DEFAULT_ROLE_TEMPLATES.map((t) => t.code);
    expect(codes).toEqual([
      "owner",
      "admin",
      "branch_manager",
      "staff",
      "cs_wa",
      "finance",
      "readonly",
    ]);
    const owner = DEFAULT_ROLE_TEMPLATES.find((t) => t.code === "owner");
    const admin = DEFAULT_ROLE_TEMPLATES.find((t) => t.code === "admin");
    const readonly = DEFAULT_ROLE_TEMPLATES.find((t) => t.code === "readonly");
    expect(owner?.permissions.length).toBe(ALL_PERMISSION_KEYS.length);
    expect(admin?.permissions.length).toBe(ALL_PERMISSION_KEYS.length);
    expect(
      readonly?.permissions.every((key) => key.endsWith(".view"))
    ).toBe(true);
  });

  it("toggles per-menu access and enforces parent/child permission consistency", () => {
    const ordersModule = MENU_ACCESS_MODULES.find((m) => m.id === "orders");
    if (!ordersModule) {
      throw new Error("orders module missing");
    }

    const withWrite = applyActionPermissionToggle(
      [],
      ordersModule,
      "orders.write",
      "staff"
    );
    expect(withWrite).toContain("orders.write");
    expect(withWrite).toContain("orders.view");

    const disabledMenu = applyMenuAccessToggle(
      ["orders.view", "orders.write", "orders.process", "chat.view"],
      ordersModule,
      false,
      "staff"
    );
    expect(disabledMenu).toEqual(["chat.view"]);

    const enabledMenu = applyMenuAccessToggle(
      disabledMenu,
      ordersModule,
      true,
      "staff"
    );
    expect(enabledMenu).toEqual(["chat.view", "orders.view"]);
  });
});
