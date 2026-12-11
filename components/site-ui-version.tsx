"use client";

import { createContext, useContext, useLayoutEffect, type ReactNode } from "react";

import { UI_V2_DATA_ATTRIBUTE_VALUE } from "@/lib/ui-version-settings";

/**
 * Un modo solo per sapere se UI v2 è attiva.
 *
 * - Lato server: `getUiV2EnabledForSite(siteId)` (`lib/ui-version-settings.server.ts`),
 *   che tiene conto anche di `UI_V2_FORCE`.
 * - Lato client: `useUiV2()`, alimentato dal layout dello spazio con lo stesso
 *   valore letto lato server. Fuori da uno spazio vale `false`.
 */
const UiV2Context = createContext(false);

export function UiV2Provider({
  enabled,
  children,
}: {
  enabled: boolean;
  children: ReactNode;
}) {
  return <UiV2Context.Provider value={enabled}>{children}</UiV2Context.Provider>;
}

export function useUiV2(): boolean {
  return useContext(UiV2Context);
}

/**
 * Imposta `data-ui="v2"` su <html> mentre si è in uno spazio con il flag
 * `ui_v2_enabled` attivo, e lo rimuove uscendo dallo spazio.
 *
 * Al primo caricamento l'attributo è già impostato dallo script inline
 * renderizzato dal layout (niente flash); questo componente copre la
 * navigazione client-side tra spazi.
 *
 * Gli stili v2 vivono in `app/ui-v2.css`, tutti sotto `html[data-ui="v2"]`:
 * con il flag spento non cambia nulla.
 */
export function SiteUiVersion({ enabled }: { enabled: boolean }) {
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (enabled) {
      root.dataset.ui = UI_V2_DATA_ATTRIBUTE_VALUE;
    } else if (root.dataset.ui === UI_V2_DATA_ATTRIBUTE_VALUE) {
      delete root.dataset.ui;
    }
    return () => {
      if (root.dataset.ui === UI_V2_DATA_ATTRIBUTE_VALUE) {
        delete root.dataset.ui;
      }
    };
  }, [enabled]);

  return null;
}

/** Script inline per impostare l'attributo prima della prima paint. */
export function SiteUiVersionScript() {
  return (
    <script
      // Stringa statica, nessun dato utente.
      dangerouslySetInnerHTML={{
        __html: `document.documentElement.setAttribute("data-ui","${UI_V2_DATA_ATTRIBUTE_VALUE}");`,
      }}
    />
  );
}
