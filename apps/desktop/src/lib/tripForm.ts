type TripFields = { title: string; days: string; people: string; total: string };

export function validateTrip({ title, days, people, total }: TripFields) {
  const errors: Partial<Record<keyof TripFields, string>> = {};
  if (!title.trim() || title.trim().length > 100) errors.title = "请填写 1 至 100 字的行程名称";
  if (!/^\d+$/.test(days) || +days < 1 || +days > 14) errors.days = "请输入 1 至 14 的整数";
  if (!/^\d+$/.test(people) || +people < 1 || +people > 1000) errors.people = "请输入 1 至 1000 的整数";
  const parts = /^(\d+)(?:\.(\d{1,2}))?$/.exec(total.trim());
  const amount = parts ? Number(parts[1]) * 100 + Number((parts[2] ?? "").padEnd(2, "0")) : null;
  if (amount === null || !Number.isSafeInteger(amount)) {
    errors.total = "请填写非负金额，最多两位小数，且不超过 90071992547409.91 元";
  }
  return { errors, amount: errors.total ? null : amount };
}
