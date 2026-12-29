/** One row of a `<TypeTable>`. */
export type TypeTableEntry = {
  type: string;
  description?: string;
  default?: string;
  required?: boolean;
  deprecated?: boolean;
};
