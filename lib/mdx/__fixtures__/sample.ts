// #region setup
export function setup() {
  // #region inner
  return 1;
  // #endregion
}
// #endregion

/** Options for a button. */
export interface ButtonProps {
  /** How big the button is. @default "md" */
  size?: "sm" | "md" | "lg";
  /**
   * Text on the button.
   */
  label: string;
  /** @deprecated Use `label`. */
  text?: string;
}
