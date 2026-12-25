/**
 * Casefold, convert Vietnamese đ → d, strip combining diacritics,
 * and collapse non-alphanumeric characters to single spaces.
 */
export function normalizeVi(input: string | null | undefined): string {
  if (!input) return "";
  return input
    .toLocaleLowerCase("vi-VN")
    .replaceAll("đ", "d")
    .normalize("NFD")
    .replaceAll(/\p{M}/gu, "")
    .replaceAll(/[^a-z0-9]+/g, " ")
    .trim();
}
