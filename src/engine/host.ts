/** Turns what the person typed ("netflix.com", "https://www.x.com/home") into a host name. */
export function hostFrom(input: string): string | null {
  const s = input.trim().replace(/^[a-z]+:\/\//i, '').split(/[/?#\s]/)[0].toLowerCase();
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(s) ? s : null;
}
