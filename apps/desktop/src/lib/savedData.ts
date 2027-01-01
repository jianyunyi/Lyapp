import { expenseCategories, maxExpenseMinor, maxExpenses, maxRouteStops, type Trip, type TripBudget } from "@travelverse/contracts";

export function readStrings(value: unknown): string[] {
  return Array.isArray(value) ? [...new Set(value.filter((v): v is string => typeof v === "string" && !!v))] : [];
}

function validBudget(value: TripBudget, trip: Trip) {
  return value && Number.isSafeInteger(value.version) && value.version > 0 && value.currency === trip.currency &&
    value.limit_minor === trip.budgetTotalMinor && Array.isArray(value.expenses) && value.expenses.length <= maxExpenses &&
    value.expenses.every(e => e && typeof e.title === "string" && Object.hasOwn(expenseCategories, e.category) &&
      Number.isSafeInteger(e.amount_minor) && e.amount_minor > 0 && e.amount_minor <= maxExpenseMinor && typeof e.is_estimate === "boolean");
}

export function readTrips(value: unknown): Trip[] {
  if (!Array.isArray(value)) return [];
  return value.filter((trip: Trip) => trip && typeof trip.id === "string" && trip.id.startsWith("local_") &&
    typeof trip.title === "string" && typeof trip.destinationId === "string" && trip.currency === "CNY" &&
    Number.isSafeInteger(trip.durationDays) && trip.durationDays > 0 && trip.durationDays <= 14 &&
    Number.isSafeInteger(trip.memberCount) && trip.memberCount > 0 && Number.isSafeInteger(trip.version) && trip.version > 0 &&
    Number.isSafeInteger(trip.budgetTotalMinor) && trip.budgetTotalMinor >= 0 && Array.isArray(trip.items) &&
    trip.items.length <= maxRouteStops && trip.items.every(item => item && typeof item.poiId === "string" &&
      typeof item.id === "string" && Number.isInteger(item.dayIndex) && item.dayIndex >= 1 && item.dayIndex <= trip.durationDays &&
      (item.note === undefined || typeof item.note === "string")) &&
    (trip.localBudget === undefined || validBudget(trip.localBudget, trip)));
}
