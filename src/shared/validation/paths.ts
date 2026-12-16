/**
 * Path checks on already-resolved absolute paths. The separator is a parameter so this module
 * stays free of `node:path` and can be imported by either process.
 */
function normalizeForCompare(value: string, separator: string): string {
  return separator === '\\' ? value.toLowerCase() : value;
}

export function isInsidePath(parentPath: string, childPath: string, separator = '/'): boolean {
  const parent = normalizeForCompare(parentPath, separator);
  const child = normalizeForCompare(childPath, separator);
  const prefix = parent.endsWith(separator) ? parent : `${parent}${separator}`;
  return child.length > prefix.length && child.startsWith(prefix);
}

export function isOverlappingPath(firstPath: string, secondPath: string, separator = '/'): boolean {
  const first = normalizeForCompare(firstPath, separator);
  const second = normalizeForCompare(secondPath, separator);
  return first === second ||
    isInsidePath(first, second, separator) ||
    isInsidePath(second, first, separator);
}
