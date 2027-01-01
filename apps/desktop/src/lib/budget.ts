export function formatCnyMinorUnits(amountMinor: number): string {
  if (!Number.isSafeInteger(amountMinor) || amountMinor < 0) throw new Error("金额必须是非负整数分");
  return new Intl.NumberFormat("zh-CN", { style: "currency", currency: "CNY" }).format(amountMinor / 100);
}
export function calculatePerPersonBudget(totalMinor: number, memberCount: number): number {
  if (!Number.isSafeInteger(totalMinor) || totalMinor < 0) throw new Error("预算不能小于零");
  if (!Number.isInteger(memberCount) || memberCount < 1) throw new Error("人数必须为正整数");
  return Math.floor(totalMinor / memberCount);
}
