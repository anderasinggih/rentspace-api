import { describe, expect, it } from "vitest";
import {
  assertAllBranchesAccess,
  assertBranchAccess,
  BranchAccessDeniedError,
  canAccessBranch,
  isAllBranchesActor,
  normalizeBranchScopeAssignment,
  resolvePreferredBranchIdForActor,
  resolveScopedBranchFilter,
} from "../branch-scope";
import { isFullAdminRoleCode } from "../rbac";

describe("Branch-Scoped RBAC Engine (Fase 1)", () => {
  const ownerActor = { branchScope: "all" as const, allowedBranchIds: null };
  const staffSingleBranch = {
    branchScope: "assigned" as const,
    allowedBranchIds: [1],
  };
  const managerMultiBranch = {
    branchScope: "assigned" as const,
    allowedBranchIds: [1, 3],
  };
  const emptyAssignedActor = {
    branchScope: "assigned" as const,
    allowedBranchIds: [],
  };

  it("mengizinkan Owner mengakses seluruh cabang dan filter cabang mana pun", () => {
    expect(isAllBranchesActor(ownerActor)).toBe(true);
    expect(canAccessBranch(ownerActor, 1)).toBe(true);
    expect(canAccessBranch(ownerActor, 99)).toBe(true);
    expect(() => assertAllBranchesAccess(ownerActor)).not.toThrow();
    expect(resolveScopedBranchFilter(ownerActor, null)).toEqual({
      allowedBranchIds: null,
      selectedBranchId: null,
    });
    expect(resolveScopedBranchFilter(ownerActor, 2)).toEqual({
      allowedBranchIds: null,
      selectedBranchId: 2,
    });
  });

  it("mengunci Staff cabang tunggal dan menolak bypass query cabang lain dengan 403", () => {
    expect(isAllBranchesActor(staffSingleBranch)).toBe(false);
    expect(canAccessBranch(staffSingleBranch, 1)).toBe(true);
    expect(canAccessBranch(staffSingleBranch, 2)).toBe(false);

    expect(() => assertBranchAccess(staffSingleBranch, 1)).not.toThrow();
    expect(() => assertBranchAccess(staffSingleBranch, 2)).toThrow(
      BranchAccessDeniedError
    );
    expect(() => assertAllBranchesAccess(staffSingleBranch)).toThrow(
      BranchAccessDeniedError
    );

    expect(resolveScopedBranchFilter(staffSingleBranch, null)).toEqual({
      allowedBranchIds: [1],
      selectedBranchId: 1,
    });
    expect(resolveScopedBranchFilter(staffSingleBranch, 1)).toEqual({
      allowedBranchIds: [1],
      selectedBranchId: 1,
    });
    expect(() => resolveScopedBranchFilter(staffSingleBranch, 2)).toThrow(
      BranchAccessDeniedError
    );
  });

  it("mendukung Area Manager multi-cabang dan fail-closed untuk assigned kosong", () => {
    expect(resolveScopedBranchFilter(managerMultiBranch, null)).toEqual({
      allowedBranchIds: [1, 3],
      selectedBranchId: null,
    });
    expect(resolveScopedBranchFilter(managerMultiBranch, 3)).toEqual({
      allowedBranchIds: [3],
      selectedBranchId: 3,
    });
    expect(() => resolveScopedBranchFilter(managerMultiBranch, 2)).toThrow(
      BranchAccessDeniedError
    );

    expect(canAccessBranch(emptyAssignedActor, 1)).toBe(false);
    expect(resolvePreferredBranchIdForActor(emptyAssignedActor, 1)).toBeNull();
    expect(resolvePreferredBranchIdForActor(staffSingleBranch, 2)).toBe(1);
    expect(resolvePreferredBranchIdForActor(managerMultiBranch, 3)).toBe(3);
  });

  it("memvalidasi penugasan cakupan cabang secara ketat tanpa silent fallback", () => {
    expect(
      normalizeBranchScopeAssignment({ branchScope: "all", branchIds: [1, 2] })
    ).toEqual({ branchScope: "all", branchIds: [] });

    expect(
      normalizeBranchScopeAssignment({
        branchScope: "assigned",
        branchIds: [3, 1, 3],
      })
    ).toEqual({ branchScope: "assigned", branchIds: [1, 3] });

    expect(() =>
      normalizeBranchScopeAssignment({
        branchScope: "assigned",
        branchIds: [],
      })
    ).toThrow(/minimal 1 cabang/i);

    expect(() =>
      normalizeBranchScopeAssignment({
        branchScope: "invalid",
        branchIds: [],
      })
    ).toThrow();

    expect(isFullAdminRoleCode("owner")).toBe(true);
    expect(isFullAdminRoleCode("admin")).toBe(true);
    expect(isFullAdminRoleCode("staff")).toBe(false);
  });
});
