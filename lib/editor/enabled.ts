import { contentConfig } from "@/lib/content-config";

/** On under `npm run edit` only: a development server, on this computer, editing content/docs. */
export function editorEnabled(): boolean {
  return process.env.NODE_ENV === "development" && process.env.FOLIO_EDITOR === "1" && contentConfig.source.type === "fs";
}
