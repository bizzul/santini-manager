/**
 * Importo con separatore svizzero delle migliaia e 2 decimali: 11999.1 -> "11'999.10".
 * Formattazione manuale (non Intl/toLocaleString) per dare lo stesso risultato
 * sul server e nel browser: apostrofi diversi causano errori di idratazione.
 */
export function formatSwissAmount(value: number | string | null | undefined): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return "0.00";
  const [intPart, decPart] = Math.abs(n).toFixed(2).split(".");
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, "'");
  return `${n < 0 ? "-" : ""}${grouped}.${decPart}`;
}
