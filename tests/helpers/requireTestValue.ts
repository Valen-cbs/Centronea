/** Fails at the first missing fixture or DOM node in a test. */
export function requireTestValue<T>(value: T, description: string): NonNullable<T> {
  if (value == null) throw new Error(`Expected ${description} to be present`);
  return value;
}

export function assertTestValue<T>(value: T, description: string): asserts value is NonNullable<T> {
  requireTestValue(value, description);
}
