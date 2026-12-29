/** `book-open`, `book_open` or `BookOpen` → `BookOpen`, a key of lucide-react's `icons`. */
export function iconKey(name: string): string {
  return name
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join("");
}
