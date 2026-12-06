export function computeLatePenalty(input: {
  scheduledEndAt: Date;
  returnedAt: Date;
  toleranceMinutes: number;
  feePerHour: number;
}): { lateMinutes: number; billableHours: number; penaltyAmount: number } {
  const diffMs = input.returnedAt.getTime() - input.scheduledEndAt.getTime();
  if (diffMs <= 0) {
    return { lateMinutes: 0, billableHours: 0, penaltyAmount: 0 };
  }
  const lateMinutes = Math.ceil(diffMs / 60000);
  if (lateMinutes <= input.toleranceMinutes) {
    return { lateMinutes, billableHours: 0, penaltyAmount: 0 };
  }
  const billableMinutes = lateMinutes - input.toleranceMinutes;
  const billableHours = Math.ceil(billableMinutes / 60);
  return {
    lateMinutes,
    billableHours,
    penaltyAmount: billableHours * input.feePerHour,
  };
}
