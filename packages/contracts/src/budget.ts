export const expenseCategories = {
  transport: "交通",
  lodging: "住宿",
  food: "餐饮",
  activities: "景点与活动",
  other: "其他",
} as const;

export type ExpenseCategory = keyof typeof expenseCategories;
export type Expense = { title: string; category: ExpenseCategory; amount_minor: number; is_estimate: boolean };
export type TripBudget = { version: number; currency: string; limit_minor: number; expenses: Expense[] };
export const maxExpenses = 100;
export const maxExpenseMinor = 1_000_000_000_000;

export function parseExpenseAmount(value: string): number | null {
  const match = /^([0-9]{1,11})(?:\.([0-9]{1,2}))?$/.exec(value.trim());
  if (!match) return null;
  const amount = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return amount > 0 && amount <= maxExpenseMinor ? amount : null;
}

export function summarizeExpenses(expenses: Expense[], limit: number) {
  const byCategory = new Map<ExpenseCategory, number>();
  let estimated = 0;
  let actual = 0;
  for (const expense of expenses) {
    byCategory.set(expense.category, (byCategory.get(expense.category) ?? 0) + expense.amount_minor);
    if (expense.is_estimate) estimated += expense.amount_minor;
    else actual += expense.amount_minor;
  }
  return { byCategory, estimated, actual, total: actual + estimated, remaining: limit - actual - estimated };
}
