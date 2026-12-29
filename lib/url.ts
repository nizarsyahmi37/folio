/** True for URLs with a scheme (`https:`, `mailto:`…), which leave the site. */
export function isExternalUrl(url: string): boolean {
  return /^[a-z][a-z\d+.-]*:/i.test(url);
}
