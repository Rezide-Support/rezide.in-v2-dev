export const SYMBOL_ONLY_SEARCH_ERROR = "Enter at least one letter or number.";

export function isSymbolOnlySearch(term: string): boolean {
  return term.trim().length > 0 && !/[\p{L}\p{N}]/u.test(term);
}
