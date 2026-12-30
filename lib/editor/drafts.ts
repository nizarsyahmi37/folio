// What the editor has typed but not saved, per file, for the preview to
// render (app/(site)/edit-preview). Kept on globalThis so it survives
// hot reloads of this module during development.

const store = ((globalThis as { __folioDrafts?: Map<string, string> }).__folioDrafts ??= new Map());

export function getDraft(path: string): string | undefined {
  return store.get(path);
}

export function setDraft(path: string, source: string): void {
  store.set(path, source);
}

export function clearDraft(path: string): void {
  store.delete(path);
}
