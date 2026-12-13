/** Una línea de texto visible. Quita controles de terminal y marcas de dirección. */
export function cleanText(value: string, limit = 100): string {
  const clean = value
    .normalize("NFC")
    .replace(/[\p{Cc}\p{Cs}\p{Zl}\p{Zp}\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/gu, " ")
    .replace(/[\s\u200b]+/gu, " ")
    .trim()
  return Array.from(clean).slice(0, limit).join("")
}
