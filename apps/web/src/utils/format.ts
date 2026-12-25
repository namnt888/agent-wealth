export function formatVnd(
  amount: number,
  options?: { signed?: boolean; suffix?: boolean; noSymbol?: boolean },
): string {
  const signed = options?.signed ?? false;
  const showSymbol =
    options?.noSymbol !== undefined
      ? !options.noSymbol
      : options?.suffix !== undefined
        ? options.suffix
        : false;
  const absFormatted = Math.abs(Math.round(amount))
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");

  let prefix = "";
  if (amount < 0) {
    prefix = "-";
  } else if (signed && amount > 0) {
    prefix = "+";
  }

  return showSymbol ? `${prefix}${absFormatted} ₫` : `${prefix}${absFormatted}`;
}

export function formatNumber(amount: number, signed = false): string {
  return formatVnd(amount, { signed, noSymbol: true });
}

export function formatCompactMillions(amount: number, signed = false): string {
  const millions = Math.abs(amount) / 1_000_000;
  const formatted = millions.toFixed(2).replace(".", ",");
  const prefix = amount < 0 ? "-" : signed && amount > 0 ? "+" : "";
  return `${prefix}${formatted}M`;
}
