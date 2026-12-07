/**
 * ApexCharts genera un tracciato SVG non valido ("parser Error") quando tutti
 * i valori di una serie sono 0: l'asse va da 0 a 0. In quel caso si fissa il
 * massimo a 1, cosi' il grafico disegna una linea piatta senza errori.
 * Se c'e' almeno un valore positivo restituisce undefined (scala automatica).
 */
export function zeroSafeAxisMax(values: ReadonlyArray<number | null | undefined>): number | undefined {
  const max = values.reduce<number>((acc, v) => {
    const n = Number(v);
    return Number.isFinite(n) && n > acc ? n : acc;
  }, 0);
  return max > 0 ? undefined : 1;
}
