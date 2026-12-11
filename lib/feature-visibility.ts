/**
 * Funzioni nascoste in tutto il programma, con o senza UI v2
 * (decisione di Matteo dell'11.12.2026). Il codice resta: nulla è
 * cancellato, tabelle, impostazioni per spazio e rotte API sono invariate.
 *
 * Si riaccendono qui: basta mettere a `true` la costante.
 */

/** Assistenti AI: assistente di supporto e vocale globali, microfono di dettatura, interruttore "Assistente" nel menù utente. */
export const SHOW_AI_ASSISTANTS = false;

/** Lanciatore della Magic Dashboard 3D nella dashboard Overview. */
export const SHOW_MAGIC_DASHBOARD = false;

/** Ticket di supporto: widget di supporto, voci di menù "I miei ticket" e "Supporto", "Segnala questo errore". */
export const SHOW_SUPPORT_TICKETS = false;

/** Voci del menù laterale (`lib/navigation.ts`) tolte mentre la loro funzione è spenta. */
export function hiddenNavItemKeys(): string[] {
  return SHOW_SUPPORT_TICKETS ? [] : ["my-tickets", "support"];
}
