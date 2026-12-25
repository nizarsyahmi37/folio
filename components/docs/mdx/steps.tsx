import type { ReactNode } from "react";

/**
 * A numbered list of steps. Inside `<Steps>`, `### Heading` sections become
 * steps on their own (see `remarkSteps`), or wrap each one in `<Step>`.
 */
export function Steps({ children }: { children: ReactNode }) {
  return <div className="folio-steps my-8">{children}</div>;
}

export function Step({ children }: { children: ReactNode }) {
  return <div className="folio-step">{children}</div>;
}
