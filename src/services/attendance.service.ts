import "server-only";
import { and, asc, desc, eq, gte, inArray, lte } from "drizzle-orm";
import { db } from "@/db";
import {
  adminUsers,
  branches,
  employeeAttendances,
  employeeSchedules,
  roles,
} from "@/db/schema";
import {
  assertTimeHm,
  computeWorkMinutes,
  evaluateClockInStatus,
  getLocalDateAndMinutes,
  timeHmToMinutes,
  type AttendanceStatus,
} from "@/lib/attendance";
import {
  assertBranchAccess,
  BranchAccessDeniedError,
  isAllBranchesActor,
  type BranchScopeActor,
  type BranchScopeMode,
} from "@/lib/branch-scope";
import { getRequiredSetting } from "@/lib/settings";
import { assertPositiveInt } from "@/lib/validation";
import { recordActivity } from "./activity.service";
import { hydrateAdminUsers } from "./db-hydrate.service";

export interface AttendanceBranchOption {
  id: number;
  code: string;
  name: string;
}

export interface EmployeeDayScheduleView {
  dayOfWeek: number;
  branchId: number;
  branchCode: string;
  branchName: string;
  startTime: string;
  endTime: string;
  isOff: boolean;
  toleranceMinutes: number;
}

export interface AttendanceRecordView {
  id: number;
  userId: number;
  userName: string;
  roleName: string;
  branchId: number;
  branchCode: string;
  branchName: string;
  workDate: string;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  clockInAt: string | null;
  clockOutAt: string | null;
  workMinutes: number;
  status: AttendanceStatus;
  lateMinutes: number;
  notes: string | null;
}

export interface MonthlyEmployeeSummaryView {
  userId: number;
  userName: string;
  roleName: string;
  presentDays: number;
  onTimeDays: number;
  lateDays: number;
  offScheduleDays: number;
  totalLateMinutes: number;
  totalWorkMinutes: number;
}

export interface EmployeeScheduleDirectoryItem {
  userId: number;
  username: string;
  displayName: string;
  roleName: string;
  branchScope: BranchScopeMode;
  assignedBranchIds: number[];
  assignedBranchCodes: string[];
  schedules: EmployeeDayScheduleView[];
}

export interface AttendanceWorkspaceData {
  timeZone: string;
  monthKey: string;
  selectedBranchId: number | null;
  canViewTeam: boolean;
  branches: AttendanceBranchOption[];
  today: {
    workDate: string;
    dayOfWeek: number;
    schedule: EmployeeDayScheduleView | null;
    record: AttendanceRecordView | null;
    defaultBranchId: number | null;
  };
  records: AttendanceRecordView[];
  monthlySummary: MonthlyEmployeeSummaryView[];
  employees: EmployeeScheduleDirectoryItem[];
}

interface AttendanceActor extends BranchScopeActor {
  userId: number;
  displayName: string;
  roleCode: string;
}

function normalizeMonthKey(raw: string | undefined, fallback: string): string {
  if (!raw || !raw.trim()) {
    return fallback;
  }
  const trimmed = raw.trim();
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(trimmed)) {
    throw new Error("Format bulan wajib YYYY-MM.");
  }
  return trimmed;
}

function normalizeOptionalNotes(raw: unknown): string | null {
  if (typeof raw !== "string") {
    return null;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  return trimmed.slice(0, 240);
}

export async function getAttendanceWorkspaceData(input: {
  userId: number;
  roleCode: string;
  branchScope: BranchScopeMode;
  allowedBranchIds: number[] | null;
  selectedBranchId: number | null;
  monthKey?: string;
  canManage: boolean;
}): Promise<AttendanceWorkspaceData> {
  const timeZone = await getRequiredSetting("timezone");
  const nowInfo = getLocalDateAndMinutes(new Date(), timeZone);
  const monthKey = normalizeMonthKey(input.monthKey, nowInfo.monthKey);
  const monthStart = `${monthKey}-01`;
  const monthEnd = `${monthKey}-31`;

  const actor: BranchScopeActor = {
    branchScope: input.branchScope,
    allowedBranchIds: input.allowedBranchIds,
  };
  const canViewTeam =
    input.canManage ||
    input.roleCode === "readonly" ||
    isAllBranchesActor(actor);

  const visibleBranchRows =
    input.allowedBranchIds === null
      ? await db
          .select({
            id: branches.id,
            code: branches.code,
            name: branches.name,
          })
          .from(branches)
          .where(eq(branches.isActive, true))
          .orderBy(asc(branches.id))
      : input.allowedBranchIds.length === 0
        ? []
        : await db
            .select({
              id: branches.id,
              code: branches.code,
              name: branches.name,
            })
            .from(branches)
            .where(
              and(
                eq(branches.isActive, true),
                inArray(branches.id, input.allowedBranchIds)
              )
            )
            .orderBy(asc(branches.id));

  const [todayScheduleRow] = await db
    .select({
      dayOfWeek: employeeSchedules.dayOfWeek,
      branchId: employeeSchedules.branchId,
      branchCode: branches.code,
      branchName: branches.name,
      startTime: employeeSchedules.startTime,
      endTime: employeeSchedules.endTime,
      isOff: employeeSchedules.isOff,
      toleranceMinutes: employeeSchedules.toleranceMinutes,
    })
    .from(employeeSchedules)
    .innerJoin(branches, eq(employeeSchedules.branchId, branches.id))
    .where(
      and(
        eq(employeeSchedules.userId, input.userId),
        eq(employeeSchedules.dayOfWeek, nowInfo.dayOfWeek)
      )
    )
    .limit(1);

  const todaySchedule: EmployeeDayScheduleView | null = todayScheduleRow
    ? todayScheduleRow
    : null;

  const [myTodayRecordRow] = await db
    .select({
      id: employeeAttendances.id,
      userId: employeeAttendances.userId,
      userName: adminUsers.displayName,
      roleName: roles.name,
      branchId: employeeAttendances.branchId,
      branchCode: branches.code,
      branchName: branches.name,
      workDate: employeeAttendances.workDate,
      scheduledStart: employeeAttendances.scheduledStart,
      scheduledEnd: employeeAttendances.scheduledEnd,
      clockInAt: employeeAttendances.clockInAt,
      clockOutAt: employeeAttendances.clockOutAt,
      status: employeeAttendances.status,
      lateMinutes: employeeAttendances.lateMinutes,
      notes: employeeAttendances.notes,
    })
    .from(employeeAttendances)
    .innerJoin(adminUsers, eq(employeeAttendances.userId, adminUsers.id))
    .innerJoin(roles, eq(adminUsers.roleId, roles.id))
    .innerJoin(branches, eq(employeeAttendances.branchId, branches.id))
    .where(
      and(
        eq(employeeAttendances.userId, input.userId),
        eq(employeeAttendances.workDate, nowInfo.workDate)
      )
    )
    .limit(1);

  const todayRecord: AttendanceRecordView | null = myTodayRecordRow
    ? {
        id: myTodayRecordRow.id,
        userId: myTodayRecordRow.userId,
        userName: myTodayRecordRow.userName,
        roleName: myTodayRecordRow.roleName,
        branchId: myTodayRecordRow.branchId,
        branchCode: myTodayRecordRow.branchCode,
        branchName: myTodayRecordRow.branchName,
        workDate: myTodayRecordRow.workDate,
        scheduledStart: myTodayRecordRow.scheduledStart,
        scheduledEnd: myTodayRecordRow.scheduledEnd,
        clockInAt: myTodayRecordRow.clockInAt
          ? myTodayRecordRow.clockInAt.toISOString()
          : null,
        clockOutAt: myTodayRecordRow.clockOutAt
          ? myTodayRecordRow.clockOutAt.toISOString()
          : null,
        workMinutes: computeWorkMinutes(
          myTodayRecordRow.clockInAt,
          myTodayRecordRow.clockOutAt
        ),
        status: myTodayRecordRow.status,
        lateMinutes: myTodayRecordRow.lateMinutes,
        notes: myTodayRecordRow.notes,
      }
    : null;

  const conditions = [
    gte(employeeAttendances.workDate, monthStart),
    lte(employeeAttendances.workDate, monthEnd),
  ];

  if (!canViewTeam) {
    conditions.push(eq(employeeAttendances.userId, input.userId));
  }

  let hasEmptyBranchScope = false;
  if (input.selectedBranchId !== null) {
    conditions.push(eq(employeeAttendances.branchId, input.selectedBranchId));
  } else if (input.allowedBranchIds !== null) {
    if (input.allowedBranchIds.length === 0) {
      hasEmptyBranchScope = true;
    } else {
      conditions.push(
        inArray(employeeAttendances.branchId, input.allowedBranchIds)
      );
    }
  }

  const rawRecords = hasEmptyBranchScope
    ? []
    : await db
        .select({
          id: employeeAttendances.id,
          userId: employeeAttendances.userId,
          userName: adminUsers.displayName,
          roleName: roles.name,
          branchId: employeeAttendances.branchId,
          branchCode: branches.code,
          branchName: branches.name,
          workDate: employeeAttendances.workDate,
          scheduledStart: employeeAttendances.scheduledStart,
          scheduledEnd: employeeAttendances.scheduledEnd,
          clockInAt: employeeAttendances.clockInAt,
          clockOutAt: employeeAttendances.clockOutAt,
          status: employeeAttendances.status,
          lateMinutes: employeeAttendances.lateMinutes,
          notes: employeeAttendances.notes,
        })
        .from(employeeAttendances)
        .innerJoin(adminUsers, eq(employeeAttendances.userId, adminUsers.id))
        .innerJoin(roles, eq(adminUsers.roleId, roles.id))
        .innerJoin(branches, eq(employeeAttendances.branchId, branches.id))
        .where(and(...conditions))
        .orderBy(
          desc(employeeAttendances.workDate),
          desc(employeeAttendances.clockInAt),
          desc(employeeAttendances.id)
        );

  const records: AttendanceRecordView[] = rawRecords.map((row) => ({
    id: row.id,
    userId: row.userId,
    userName: row.userName,
    roleName: row.roleName,
    branchId: row.branchId,
    branchCode: row.branchCode,
    branchName: row.branchName,
    workDate: row.workDate,
    scheduledStart: row.scheduledStart,
    scheduledEnd: row.scheduledEnd,
    clockInAt: row.clockInAt ? row.clockInAt.toISOString() : null,
    clockOutAt: row.clockOutAt ? row.clockOutAt.toISOString() : null,
    workMinutes: computeWorkMinutes(row.clockInAt, row.clockOutAt),
    status: row.status,
    lateMinutes: row.lateMinutes,
    notes: row.notes,
  }));

  const summaryMap = new Map<number, MonthlyEmployeeSummaryView>();
  for (const row of records) {
    let entry = summaryMap.get(row.userId);
    if (!entry) {
      entry = {
        userId: row.userId,
        userName: row.userName,
        roleName: row.roleName,
        presentDays: 0,
        onTimeDays: 0,
        lateDays: 0,
        offScheduleDays: 0,
        totalLateMinutes: 0,
        totalWorkMinutes: 0,
      };
      summaryMap.set(row.userId, entry);
    }
    if (row.status !== "leave") {
      entry.presentDays += 1;
    }
    if (row.status === "on_time") {
      entry.onTimeDays += 1;
    } else if (row.status === "late") {
      entry.lateDays += 1;
      entry.totalLateMinutes += row.lateMinutes;
    } else if (row.status === "off_schedule") {
      entry.offScheduleDays += 1;
    }
    entry.totalWorkMinutes += row.workMinutes;
  }

  const monthlySummary = Array.from(summaryMap.values()).sort((a, b) =>
    a.userName.localeCompare(b.userName, "id")
  );

  let employees: EmployeeScheduleDirectoryItem[] = [];
  if (input.canManage && !hasEmptyBranchScope) {
    const [rawUserRows, scheduleRows] = await Promise.all([
      db
        .select()
        .from(adminUsers)
        .where(eq(adminUsers.isActive, true))
        .orderBy(asc(adminUsers.displayName)),
      db
        .select({
          userId: employeeSchedules.userId,
          dayOfWeek: employeeSchedules.dayOfWeek,
          branchId: employeeSchedules.branchId,
          branchCode: branches.code,
          branchName: branches.name,
          startTime: employeeSchedules.startTime,
          endTime: employeeSchedules.endTime,
          isOff: employeeSchedules.isOff,
          toleranceMinutes: employeeSchedules.toleranceMinutes,
        })
        .from(employeeSchedules)
        .innerJoin(branches, eq(employeeSchedules.branchId, branches.id))
        .orderBy(asc(employeeSchedules.dayOfWeek)),
    ]);

    const userRows = await hydrateAdminUsers(rawUserRows);
    const schedulesByUser = new Map<number, EmployeeDayScheduleView[]>();
    for (const s of scheduleRows) {
      const list = schedulesByUser.get(s.userId) ?? [];
      list.push({
        dayOfWeek: s.dayOfWeek,
        branchId: s.branchId,
        branchCode: s.branchCode,
        branchName: s.branchName,
        startTime: s.startTime,
        endTime: s.endTime,
        isOff: s.isOff,
        toleranceMinutes: s.toleranceMinutes,
      });
      schedulesByUser.set(s.userId, list);
    }

    const allowedSet =
      input.allowedBranchIds !== null ? new Set(input.allowedBranchIds) : null;

    employees = userRows
      .filter((user) => {
        if (allowedSet === null) {
          return true;
        }
        if (user.branchScope === "all") {
          return false;
        }
        return user.assignedBranches.some((ab) => allowedSet.has(ab.branchId));
      })
      .map((user) => {
        const sortedAssigned = [...user.assignedBranches].sort(
          (a, b) => a.branchId - b.branchId
        );
        const sortedSchedules = schedulesByUser.get(user.id) ?? [];
        return {
          userId: user.id,
          username: user.username,
          displayName: user.displayName,
          roleName: user.role.name,
          branchScope: user.branchScope,
          assignedBranchIds: sortedAssigned.map((ab) => ab.branchId),
          assignedBranchCodes: sortedAssigned.map((ab) => ab.branch.code),
          schedules: sortedSchedules,
        };
      });
  }

  const defaultBranchId =
    todayRecord?.branchId ??
    todaySchedule?.branchId ??
    input.selectedBranchId ??
    visibleBranchRows[0]?.id ??
    null;

  return {
    timeZone,
    monthKey,
    selectedBranchId: input.selectedBranchId,
    canViewTeam,
    branches: visibleBranchRows,
    today: {
      workDate: nowInfo.workDate,
      dayOfWeek: nowInfo.dayOfWeek,
      schedule: todaySchedule,
      record: todayRecord,
      defaultBranchId,
    },
    records,
    monthlySummary,
    employees,
  };
}

export async function clockInEmployee(input: {
  actor: AttendanceActor;
  branchId?: unknown;
  notes?: unknown;
}): Promise<number> {
  const timeZone = await getRequiredSetting("timezone");
  const now = new Date();
  const local = getLocalDateAndMinutes(now, timeZone);

  const [todaySchedule] = await db
    .select()
    .from(employeeSchedules)
    .where(
      and(
        eq(employeeSchedules.userId, input.actor.userId),
        eq(employeeSchedules.dayOfWeek, local.dayOfWeek)
      )
    )
    .limit(1);

  const rawBranch =
    input.branchId !== undefined && input.branchId !== null && input.branchId !== ""
      ? assertPositiveInt(input.branchId, "Cabang absen")
      : todaySchedule?.branchId ?? null;

  if (!rawBranch) {
    throw new Error("Pilih cabang lokasi absen terlebih dahulu.");
  }

  assertBranchAccess(input.actor, rawBranch, "Absen masuk");

  const [branch] = await db
    .select({ id: branches.id, code: branches.code, name: branches.name, isActive: branches.isActive })
    .from(branches)
    .where(eq(branches.id, rawBranch))
    .limit(1);

  if (!branch || !branch.isActive) {
    throw new Error("Cabang lokasi absen tidak aktif atau tidak ditemukan.");
  }

  const [existing] = await db
    .select({ id: employeeAttendances.id })
    .from(employeeAttendances)
    .where(
      and(
        eq(employeeAttendances.userId, input.actor.userId),
        eq(employeeAttendances.workDate, local.workDate)
      )
    )
    .limit(1);

  if (existing) {
    throw new Error("Anda sudah absen masuk hari ini.");
  }

  const evalResult = evaluateClockInStatus({
    minutesOfDay: local.minutesOfDay,
    schedule: todaySchedule
      ? {
          startTime: todaySchedule.startTime,
          isOff: todaySchedule.isOff,
          toleranceMinutes: todaySchedule.toleranceMinutes,
        }
      : null,
  });

  const cleanNotes = normalizeOptionalNotes(input.notes);
  const [inserted] = await db
    .insert(employeeAttendances)
    .values({
      userId: input.actor.userId,
      branchId: branch.id,
      workDate: local.workDate,
      scheduledStart:
        todaySchedule && !todaySchedule.isOff ? todaySchedule.startTime : null,
      scheduledEnd:
        todaySchedule && !todaySchedule.isOff ? todaySchedule.endTime : null,
      clockInAt: now,
      clockOutAt: null,
      status: evalResult.status,
      lateMinutes: evalResult.lateMinutes,
      notes: cleanNotes,
      createdAt: now,
      updatedAt: now,
    })
    .$returningId();

  const statusText =
    evalResult.status === "late"
      ? `terlambat ${evalResult.lateMinutes} menit`
      : evalResult.status === "on_time"
        ? "tepat waktu"
        : "di luar jadwal";

  await recordActivity({
    actorType: "admin",
    actorUserId: input.actor.userId,
    actorName: input.actor.displayName,
    branchId: branch.id,
    module: "attendance",
    action: "attendance.clock_in",
    entityType: "attendance",
    entityId: String(inserted.id),
    entityLabel: `${branch.code} · ${local.workDate}`,
    entityHref: "/attendance",
    summary: `Absen masuk di ${branch.code} (${statusText})`,
  });

  return inserted.id;
}

export async function clockOutEmployee(input: {
  actor: AttendanceActor;
  notes?: unknown;
}): Promise<number> {
  const timeZone = await getRequiredSetting("timezone");
  const now = new Date();
  const local = getLocalDateAndMinutes(now, timeZone);

  const [existing] = await db
    .select()
    .from(employeeAttendances)
    .where(
      and(
        eq(employeeAttendances.userId, input.actor.userId),
        eq(employeeAttendances.workDate, local.workDate)
      )
    )
    .limit(1);

  if (!existing || !existing.clockInAt) {
    throw new Error("Anda belum absen masuk hari ini.");
  }

  if (existing.clockOutAt) {
    throw new Error("Anda sudah absen pulang hari ini.");
  }

  const extraNote = normalizeOptionalNotes(input.notes);
  const mergedNotes = extraNote
    ? existing.notes
      ? `${existing.notes} · ${extraNote}`.slice(0, 240)
      : extraNote
    : existing.notes;

  await db
    .update(employeeAttendances)
    .set({
      clockOutAt: now,
      notes: mergedNotes,
      updatedAt: now,
    })
    .where(eq(employeeAttendances.id, existing.id));

  await recordActivity({
    actorType: "admin",
    actorUserId: input.actor.userId,
    actorName: input.actor.displayName,
    branchId: existing.branchId,
    module: "attendance",
    action: "attendance.clock_out",
    entityType: "attendance",
    entityId: String(existing.id),
    entityLabel: local.workDate,
    entityHref: "/attendance",
    summary: `Absen pulang (${local.workDate})`,
  });

  return existing.id;
}

export interface SaveEmployeeDayScheduleInput {
  dayOfWeek: unknown;
  branchId: unknown;
  startTime: unknown;
  endTime: unknown;
  isOff: unknown;
  toleranceMinutes: unknown;
}

export async function saveEmployeeWeeklySchedule(input: {
  actor: AttendanceActor;
  targetUserId: unknown;
  days: unknown;
}): Promise<void> {
  const targetUserId = assertPositiveInt(input.targetUserId, "ID karyawan");

  if (!Array.isArray(input.days) || input.days.length !== 7) {
    throw new Error("Jadwal mingguan wajib berisi tepat 7 hari (Minggu-Sabtu).");
  }

  const rawTarget = await db
    .select()
    .from(adminUsers)
    .where(eq(adminUsers.id, targetUserId))
    .limit(1);
  const [targetUser] = await hydrateAdminUsers(rawTarget);

  if (!targetUser || !targetUser.isActive) {
    throw new Error("Akun karyawan tidak ditemukan atau tidak aktif.");
  }

  if (!isAllBranchesActor(input.actor)) {
    const actorAllowed = new Set(input.actor.allowedBranchIds ?? []);
    const targetAssigned = targetUser.assignedBranches.map((ab) => ab.branchId);
    const hasOverlap =
      targetUser.branchScope === "assigned" &&
      targetAssigned.some((id) => actorAllowed.has(id));
    if (!hasOverlap) {
      throw new BranchAccessDeniedError(
        "Anda hanya dapat mengatur jadwal karyawan yang berada di cabang tugas Anda."
      );
    }
  }

  const targetAllowedSet =
    targetUser.branchScope === "assigned"
      ? new Set(targetUser.assignedBranches.map((ab) => ab.branchId))
      : null;

  const seenDays = new Set<number>();
  const normalizedDays: Array<{
    dayOfWeek: number;
    branchId: number;
    startTime: string;
    endTime: string;
    isOff: boolean;
    toleranceMinutes: number;
  }> = [];

  for (const rawDay of input.days as SaveEmployeeDayScheduleInput[]) {
    const dayOfWeek = Number(rawDay.dayOfWeek);
    if (!Number.isInteger(dayOfWeek) || dayOfWeek < 0 || dayOfWeek > 6) {
      throw new Error("Kode hari (dayOfWeek) harus 0 sampai 6.");
    }
    if (seenDays.has(dayOfWeek)) {
      throw new Error("Duplikasi hari pada jadwal mingguan.");
    }
    seenDays.add(dayOfWeek);

    const branchId = assertPositiveInt(rawDay.branchId, "Cabang jadwal");
    assertBranchAccess(input.actor, branchId, "Atur jadwal karyawan");

    const isOff = Boolean(rawDay.isOff);
    if (!isOff && targetAllowedSet !== null && !targetAllowedSet.has(branchId)) {
      throw new Error(
        "Cabang shift tidak termasuk cabang tugas karyawan. Atur cabang tugasnya dulu di Hak Akses."
      );
    }

    const startTime = assertTimeHm(rawDay.startTime, "Jam masuk");
    const endTime = assertTimeHm(rawDay.endTime, "Jam pulang");
    if (!isOff && timeHmToMinutes(endTime) <= timeHmToMinutes(startTime)) {
      throw new Error("Jam pulang harus lebih besar dari jam masuk.");
    }

    const toleranceMinutes = Number(rawDay.toleranceMinutes);
    if (
      !Number.isInteger(toleranceMinutes) ||
      toleranceMinutes < 0 ||
      toleranceMinutes > 180
    ) {
      throw new Error("Toleransi keterlambatan harus 0 sampai 180 menit.");
    }

    normalizedDays.push({
      dayOfWeek,
      branchId,
      startTime,
      endTime,
      isOff,
      toleranceMinutes,
    });
  }

  const branchIds = Array.from(new Set(normalizedDays.map((d) => d.branchId)));
  const foundBranches = await db
    .select({ id: branches.id })
    .from(branches)
    .where(inArray(branches.id, branchIds));

  if (foundBranches.length !== branchIds.length) {
    throw new Error("Salah satu cabang pada jadwal tidak ditemukan.");
  }

  const now = new Date();
  await db.transaction(async (tx) => {
    await tx
      .delete(employeeSchedules)
      .where(eq(employeeSchedules.userId, targetUserId));

    await tx.insert(employeeSchedules).values(
      normalizedDays.map((day) => ({
        userId: targetUserId,
        branchId: day.branchId,
        dayOfWeek: day.dayOfWeek,
        startTime: day.startTime,
        endTime: day.endTime,
        isOff: day.isOff,
        toleranceMinutes: day.toleranceMinutes,
        updatedAt: now,
      }))
    );
  });

  const activeShiftCount = normalizedDays.filter((d) => !d.isOff).length;
  await recordActivity({
    actorType: "admin",
    actorUserId: input.actor.userId,
    actorName: input.actor.displayName,
    branchId: normalizedDays.find((d) => !d.isOff)?.branchId ?? branchIds[0] ?? null,
    module: "attendance",
    action: "attendance.schedule_updated",
    entityType: "user",
    entityId: String(targetUserId),
    entityLabel: targetUser.displayName,
    entityHref: "/attendance",
    summary: `Mengatur jadwal shift ${targetUser.displayName} (${activeShiftCount} hari masuk)`,
  });
}

export interface PendingClockInBannerData {
  workDate: string;
  needsClockIn: boolean;
  branchId: number | null;
  branchCode: string | null;
  startTime: string | null;
  endTime: string | null;
}

export async function getPendingClockInBanner(
  userId: number
): Promise<PendingClockInBannerData> {
  const timeZone = await getRequiredSetting("timezone");
  const local = getLocalDateAndMinutes(new Date(), timeZone);

  const [[todaySchedule], todayRecord] = await Promise.all([
    db
      .select({
        isOff: employeeSchedules.isOff,
        branchId: employeeSchedules.branchId,
        branchCode: branches.code,
        startTime: employeeSchedules.startTime,
        endTime: employeeSchedules.endTime,
      })
      .from(employeeSchedules)
      .innerJoin(branches, eq(employeeSchedules.branchId, branches.id))
      .where(
        and(
          eq(employeeSchedules.userId, userId),
          eq(employeeSchedules.dayOfWeek, local.dayOfWeek)
        )
      )
      .limit(1),
    db
      .select({ id: employeeAttendances.id })
      .from(employeeAttendances)
      .where(
        and(
          eq(employeeAttendances.userId, userId),
          eq(employeeAttendances.workDate, local.workDate)
        )
      )
      .limit(1),
  ]);

  if (!todaySchedule || todaySchedule.isOff || todayRecord.length > 0) {
    return {
      workDate: local.workDate,
      needsClockIn: false,
      branchId: null,
      branchCode: null,
      startTime: null,
      endTime: null,
    };
  }

  return {
    workDate: local.workDate,
    needsClockIn: true,
    branchId: todaySchedule.branchId,
    branchCode: todaySchedule.branchCode,
    startTime: todaySchedule.startTime,
    endTime: todaySchedule.endTime,
  };
}
