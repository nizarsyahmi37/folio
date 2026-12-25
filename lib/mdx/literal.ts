/**
 * MDX on this site cannot run JavaScript, so object and array props written
 * as `items={["a", "b"]}` reach components as JSON text (see
 * `remarkLiteralProps`). This reads such a prop back, whichever form it
 * arrives in.
 */
// #region literal-prop
export function literalProp<T>(value: T | string | undefined, fallback: T): T {
  if (value === undefined || value === null) return fallback;
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}
// #endregion

/** A number prop that may arrive as text. */
export function numberProp(value: number | string | undefined, fallback: number): number {
  const n = typeof value === "string" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) ? n : fallback;
}

/** A boolean prop: bare (`persist`), `persist={true}` or `persist="true"`. */
export function booleanProp(value: boolean | string | null | undefined): boolean {
  return value === true || value === "" || value === "true" || value === null;
}
