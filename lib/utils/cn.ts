/**
 * Class name joiner.
 *
 * Deliberately not clsx/tailwind-merge: the token system means components
 * compose a small, known set of classes, so a 12-line helper is enough and
 * keeps the dependency count honest.
 */
export function cn(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(" ");
}
