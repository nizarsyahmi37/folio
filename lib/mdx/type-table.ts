import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

/** One row of a `<TypeTable>`. */
export type TypeTableEntry = {
  type: string;
  description?: string;
  default?: string;
  required?: boolean;
  deprecated?: boolean;
};

const cache = new Map<string, Record<string, TypeTableEntry>>();

function compilerOptions(): ts.CompilerOptions {
  const configPath = ts.findConfigFile(process.cwd(), ts.sys.fileExists);
  if (!configPath) return { strict: true, target: ts.ScriptTarget.ESNext };
  const { config } = ts.readConfigFile(configPath, ts.sys.readFile);
  const { options } = ts.parseJsonConfigFileContent(config, ts.sys, path.dirname(configPath));
  return { ...options, noEmit: true };
}

function tagText(tag: ts.JSDocTagInfo): string {
  return ts.displayPartsToString(tag.text).trim();
}

/**
 * The properties of an exported interface or type alias, read with the
 * TypeScript compiler: type as written, JSDoc text, `@default` and
 * whether it is optional. Cached by the file's contents.
 */
export function readTypeTable(file: string, name: string): Record<string, TypeTableEntry> {
  const source = fs.readFileSync(file, "utf8");
  const key = `${file}\0${name}\0${createHash("sha1").update(source).digest("hex")}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const program = ts.createProgram([file], compilerOptions());
  const checker = program.getTypeChecker();
  const sourceFile = program.getSourceFile(file);
  const moduleSymbol = sourceFile && checker.getSymbolAtLocation(sourceFile);
  const exported = moduleSymbol && checker.getExportsOfModule(moduleSymbol).find((s) => s.name === name);
  if (!exported) throw new Error(`AutoTypeTable: ${path.relative(process.cwd(), file)} has no export "${name}"`);

  const symbol = exported.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exported) : exported;
  const type = checker.getDeclaredTypeOfSymbol(symbol);
  const rows: Record<string, TypeTableEntry> = {};

  for (const prop of checker.getPropertiesOfType(type)) {
    const declaration = prop.valueDeclaration ?? prop.declarations?.[0];
    const propType = declaration
      ? checker.getTypeOfSymbolAtLocation(prop, declaration)
      : checker.getTypeOfSymbol(prop);
    // Show the type as written (`"a" | "b"`), not `string | undefined`.
    const written =
      declaration && (ts.isPropertySignature(declaration) || ts.isPropertyDeclaration(declaration)) && declaration.type
        ? declaration.type.getText()
        : checker.typeToString(checker.getNonNullableType(propType), undefined, ts.TypeFormatFlags.NoTruncation);
    const tags = prop.getJsDocTags(checker);
    const defaultTag = tags.find((t) => t.name === "default" || t.name === "defaultValue");
    const description = ts.displayPartsToString(prop.getDocumentationComment(checker)).trim();
    rows[prop.name] = {
      type: written.replace(/\s+/g, " "),
      ...(description && { description }),
      ...(defaultTag && { default: tagText(defaultTag) }),
      ...(!(prop.flags & ts.SymbolFlags.Optional) && { required: true }),
      ...(tags.some((t) => t.name === "deprecated") && { deprecated: true }),
    };
  }

  cache.set(key, rows);
  return rows;
}
