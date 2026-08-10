/** Canonical department label for Firestore queries and matching. */
export function normalizeDepartment(value: string | undefined | null): string {
  return (value ?? '').trim().replace(/\s+/g, ' ');
}

export function departmentsMatch(
  a: string | undefined | null,
  b: string | undefined | null,
): boolean {
  const left = normalizeDepartment(a).toLowerCase();
  const right = normalizeDepartment(b).toLowerCase();
  return left.length > 0 && left === right;
}
