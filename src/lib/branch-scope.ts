export type BranchScopeMode = "all" | "assigned";

export interface BranchScopeActor {
  branchScope: BranchScopeMode;
  allowedBranchIds: number[] | null;
}

export class BranchAccessDeniedError extends Error {
  readonly status = 403;

  constructor(
    message = "Akun Anda tidak memiliki akses ke cabang yang diminta."
  ) {
    super(message);
    this.name = "BranchAccessDeniedError";
  }
}

export function isBranchAccessDeniedError(
  error: unknown
): error is BranchAccessDeniedError {
  return error instanceof BranchAccessDeniedError;
}

export function isAllBranchesActor(actor: BranchScopeActor): boolean {
  return actor.branchScope === "all" && actor.allowedBranchIds === null;
}

export function canAccessBranch(
  actor: BranchScopeActor,
  branchId: number
): boolean {
  if (isAllBranchesActor(actor)) {
    return true;
  }
  return Array.isArray(actor.allowedBranchIds)
    ? actor.allowedBranchIds.includes(branchId)
    : false;
}

export function assertBranchAccess(
  actor: BranchScopeActor,
  branchId: number,
  contextLabel?: string
): void {
  if (!canAccessBranch(actor, branchId)) {
    const suffix = contextLabel ? ` (${contextLabel})` : "";
    throw new BranchAccessDeniedError(
      `Akses ditolak: akun Anda hanya diizinkan mengakses cabang yang ditugaskan${suffix}.`
    );
  }
}

export function assertAllBranchesAccess(
  actor: BranchScopeActor,
  actionLabel = "aksi ini"
): void {
  if (!isAllBranchesActor(actor)) {
    throw new BranchAccessDeniedError(
      `Akses ditolak: hanya akun dengan cakupan Semua Cabang yang dapat melakukan ${actionLabel}.`
    );
  }
}

export function resolveScopedBranchFilter(
  actor: BranchScopeActor,
  requestedBranchId?: number | null
): {
  allowedBranchIds: number[] | null;
  selectedBranchId: number | null;
} {
  const cleanRequested =
    requestedBranchId !== undefined &&
    requestedBranchId !== null &&
    Number.isInteger(requestedBranchId) &&
    requestedBranchId > 0
      ? requestedBranchId
      : null;

  if (isAllBranchesActor(actor)) {
    return {
      allowedBranchIds: null,
      selectedBranchId: cleanRequested,
    };
  }

  const assigned = actor.allowedBranchIds ?? [];
  if (cleanRequested !== null) {
    if (!assigned.includes(cleanRequested)) {
      throw new BranchAccessDeniedError(
        "Akses ditolak: Anda tidak memiliki izin melihat data cabang tersebut."
      );
    }
    return {
      allowedBranchIds: [cleanRequested],
      selectedBranchId: cleanRequested,
    };
  }

  return {
    allowedBranchIds: assigned,
    selectedBranchId: assigned.length === 1 ? assigned[0] : null,
  };
}

export function resolvePreferredBranchIdForActor(
  actor: BranchScopeActor,
  preferredBranchId: number | null
): number | null {
  if (isAllBranchesActor(actor)) {
    return preferredBranchId;
  }
  const assigned = actor.allowedBranchIds ?? [];
  if (assigned.length === 0) {
    return null;
  }
  if (preferredBranchId !== null && assigned.includes(preferredBranchId)) {
    return preferredBranchId;
  }
  return assigned.length === 1 ? assigned[0] : null;
}

export function normalizeBranchScopeAssignment(input: {
  branchScope: unknown;
  branchIds: unknown;
}): {
  branchScope: BranchScopeMode;
  branchIds: number[];
} {
  const rawScope =
    typeof input.branchScope === "string"
      ? input.branchScope.trim().toLowerCase()
      : "all";

  if (rawScope !== "all" && rawScope !== "assigned") {
    throw new Error(
      "Cakupan cabang harus bernilai 'all' (Semua Cabang) atau 'assigned' (Cabang Tertentu)."
    );
  }

  if (rawScope === "all") {
    return { branchScope: "all", branchIds: [] };
  }

  if (!Array.isArray(input.branchIds)) {
    throw new Error(
      "Daftar cabang tugas wajib dipilih jika cakupan cabang terbatas."
    );
  }

  const unique = new Set<number>();
  for (const rawId of input.branchIds) {
    const parsed = Number.parseInt(String(rawId), 10);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      throw new Error("ID cabang tugas tidak valid.");
    }
    unique.add(parsed);
  }

  if (unique.size === 0) {
    throw new Error(
      "Pilih minimal 1 cabang tugas untuk akun dengan cakupan cabang tertentu."
    );
  }

  return {
    branchScope: "assigned",
    branchIds: Array.from(unique).sort((a, b) => a - b),
  };
}
