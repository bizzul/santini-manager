"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  DocumentoArricchitoSchema,
  type DocumentoArricchito,
  type RigaArricchita,
} from "@/validation/documenti/extracted-document";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { useToast } from "@/components/ui/use-toast";
import { getDocumentTypeConfig } from "@/lib/documenti/document-types";
import type { DocumentTypeId } from "@/lib/documenti/document-types";
import type { DocumentTemplate } from "@/lib/documenti/template-types";
import { useDocumentAllegati } from "@/hooks/use-document-allegati";
import {
  errorsFromFetchFailure,
  errorsFromGenerateApiPayload,
  type GenerateApiErrorPayload,
} from "@/lib/documenti/parse-generate-api-response";
import {
  DocumentCreateForm,
  type BozzaPasso1,
  type ClienteOption,
  type FornitoreOption,
  type OffertaOption,
} from "./document-create-form";
import { RigheEditor } from "./righe-editor";
import { CategorieSelector } from "./categorie-selector";
import {
  templateToRighe,
  type OffertaTemplate,
} from "@/lib/documenti/offerta-template";
import { ContestoStep } from "./contesto-step";
import { DocumentReviewForm } from "./document-review-form";
import { OW, OW_V2, WizardTokensContext } from "./wizard-ui";
import { getVisibleDocumentTypes } from "@/lib/documenti/document-types";
import {
  draftWithCliente,
  draftToBozza,
  emptyDraftV2,
  type GeneratoreDraftV2,
} from "@/lib/documenti/generatore-v2";
import {
  AnteprimaDocumentoV2,
  GeneratoreLayoutV2,
  useAnteprimaV2,
} from "./v2/generatore-layout-v2";
import { PassoClienteV2 } from "./v2/passo-cliente-v2";
import { PassoPosizioniV2 } from "./v2/passo-posizioni-v2";
import { PianoPagamentoV2 } from "./v2/piano-pagamento-v2";
import { NuovoClienteV2 } from "./v2/nuovo-cliente-v2";
import {
  MESSAGGIO_GIA_DEFINITIVO,
  ORIGINE_GENERATORE_V2,
  bloccoSalvataggioV2,
} from "@/lib/documenti/offerta-v2";
import { calcolaTotaliDocumento } from "@/lib/documenti/calcolo-totali";
import {
  parsePianoPagamento,
  pianoDaCondizioni,
  testoPagamento,
  type PianoPagamento,
} from "@/lib/documenti/piano-pagamento";

/**
 * Wizard di creazione offerta in quattro passi.
 *
 * Il flusso storico raccoglieva tutto in una schermata e passava il testo
 * libero all'AI, che costruiva il documento da zero. Qui la struttura viene
 * prima: si sceglie il cliente, si compongono le posizioni, e solo dopo
 * arrivano nota vocale e allegati. L'AI arricchisce qualcosa che esiste gia',
 * e il motore prezzi calcola su misure vere.
 */

type Passo = "impostazione" | "posizioni" | "contesto" | "verifica";

const PASSI: { id: Passo; etichetta: string }[] = [
  { id: "impostazione", etichetta: "Impostazione" },
  { id: "posizioni", etichetta: "Posizioni" },
  { id: "contesto", etichetta: "Contesto e condizioni" },
  { id: "verifica", etichetta: "Verifica ed export" },
];

/** Generatore v2 (mockup 25–26): stessi passi, nomi del mockup. */
const PASSI_V2: { id: Passo; etichetta: string }[] = [
  { id: "impostazione", etichetta: "Cliente e oggetto" },
  { id: "posizioni", etichetta: "Posizioni" },
  { id: "contesto", etichetta: "Condizioni" },
  { id: "verifica", etichetta: "Verifica e invio" },
];

function documentoVuoto(bozza: BozzaPasso1): DocumentoArricchito {
  return {
    tipoDocumento: bozza.tipoDocumento,
    destinatario: {
      ...bozza.destinatario,
      clienteId:
        bozza.destinatario.tipo === "cliente"
          ? (bozza.destinatario.entityId ?? null)
          : null,
      fornitoreId:
        bozza.destinatario.tipo === "fornitore"
          ? (bozza.destinatario.entityId ?? null)
          : null,
      isNuovo: false,
    },
    oggetto: bozza.oggetto,
    righe: [],
    condizioniPagamento: [],
    termineFornitura: null,
    note: null,
    corpoTesto: null,
    allegati: [],
    ...(bozza.indirizzoLavori ? { indirizzoLavori: bozza.indirizzoLavori } : {}),
  } as DocumentoArricchito;
}

/** "1400x1600 mm" dalle misure inserite, o null se mancano. */
function etichettaMisure(
  conf: NonNullable<RigaArricchita["configurazione"]>,
): string | null {
  const l = conf.larghezzaMm ?? 0;
  const h = conf.altezzaMm ?? 0;
  if (!(l > 0 && h > 0)) return null;
  const p = conf.profonditaMm ?? 0;
  return p > 0 ? `${l}x${h}x${p} mm` : `${l}x${h} mm`;
}

/** Chiave per capire se una riga dell'AI duplica una gia' presente. */
function chiaveRiga(r: RigaArricchita): string {
  return (r.descrizione ?? "").trim().toLowerCase();
}

interface OffertaWizardProps {
  domain: string;
  siteId: string;
  clients: ClienteOption[];
  suppliers: FornitoreOption[];
  offers?: OffertaOption[];
  templatesByType: Record<DocumentTypeId, DocumentTemplate>;
  onCancel: () => void;
  onSaved?: () => void;
  /**
   * Con UI v2: l'elenco dei tipi comprende fattura d'acconto e finale, e i
   * passi 1–2 sono quelli del generatore v2 (due colonne con anteprima).
   */
  uiV2Enabled?: boolean;
  /** Solo UI v2: bozza iniziale del passo 1 (es. dalla scheda progetto). */
  initialDraft?: Partial<GeneratoreDraftV2>;
  /**
   * Solo UI v2: documento già salvato da riaprire («Modifica» di un'offerta in
   * bozza dall'elenco). I salvataggi aggiornano lui e la sua card.
   */
  documentoEsistente?: { id: string; taskId: number | null; documento: DocumentoArricchito };
}

export function OffertaWizard({
  domain,
  siteId,
  clients,
  suppliers,
  offers = [],
  templatesByType,
  onCancel,
  onSaved,
  uiV2Enabled = false,
  initialDraft,
  documentoEsistente,
}: OffertaWizardProps) {
  const { toast } = useToast();
  const [passo, setPasso] = useState<Passo>("impostazione");
  const [bozza, setBozza] = useState<BozzaPasso1 | null>(null);
  const [testo, setTesto] = useState("");
  const [isElaborando, setIsElaborando] = useState(false);
  const [elaborazioneErrori, setElaborazioneErrori] = useState<string[]>([]);
  const [categorieScelte, setCategorieScelte] = useState<string[]>([]);
  const [templates, setTemplates] = useState<OffertaTemplate[]>([]);

  // Generatore v2 (L2-6): documento e card nati al primo salvataggio, bozza o
  // definitivo; i salvataggi successivi li aggiornano. Chiudere senza
  // salvare non crea niente.
  const [salvato, setSalvato] = useState<{
    documentoId: string | null;
    taskId: number | null;
    definitivo: boolean;
  }>(() => ({
    documentoId: uiV2Enabled ? (documentoEsistente?.id ?? null) : null,
    taskId: uiV2Enabled ? (documentoEsistente?.taskId ?? null) : null,
    definitivo: false,
  }));
  const [salvaBozzaInCorso, setSalvaBozzaInCorso] = useState(false);
  const [nuovoClienteAperto, setNuovoClienteAperto] = useState(false);
  // Il messaggio sul cliente compare solo dopo un tentativo (salvare o
  // passare al passo 2), sotto il campo; mai all'apertura.
  const [tentatoSenzaCliente, setTentatoSenzaCliente] = useState(false);
  const [clientiCreati, setClientiCreati] = useState<ClienteOption[]>([]);
  const clientiTutti = useMemo(
    () => [...clientiCreati.filter((c) => !clients.some((x) => x.id === c.id)), ...clients],
    [clients, clientiCreati],
  );

  const { allegati, setAllegati, isUploading, uploadAttachment } =
    useDocumentAllegati(siteId);

  const form = useForm<DocumentoArricchito>({
    resolver: zodResolver(DocumentoArricchitoSchema),
    defaultValues: (uiV2Enabled && documentoEsistente?.documento) || {
      tipoDocumento: "OFFERTA",
      destinatario: {
        tipo: "manuale",
        ragioneSociale: "",
        clienteId: null,
        isNuovo: false,
      },
      oggetto: "",
      righe: [],
      condizioniPagamento: [],
    } as unknown as DocumentoArricchito,
  });

  const tipoDocumento = form.watch("tipoDocumento");

  // Generatore v2: bozza del passo 1 e anteprima dei passi 1–2.
  const [draft, setDraft] = useState<GeneratoreDraftV2>(() => emptyDraftV2(initialDraft));
  // Anteprima a destra in tutti i passi del generatore v2 (1–4).
  const isV2Step = uiV2Enabled;
  // Solo con UI v2 il wizard si ridisegna a ogni modifica (per l'anteprima).
  useWatch({ control: form.control, disabled: !uiV2Enabled });
  const watchedDoc = form.getValues();
  const documentoAnteprima: DocumentoArricchito | null = !isV2Step
    ? null
    : passo !== "impostazione"
      ? watchedDoc
      : {
          ...documentoVuoto(draftToBozza(draft) as BozzaPasso1),
          righe:
            (watchedDoc.righe ?? []).length > 0
              ? watchedDoc.righe
              : (getDocumentTypeConfig(draft.tipoDocumento)?.hasLineItems ?? true)
                ? templates.filter((t) => categorieScelte.includes(t.id)).flatMap(templateToRighe)
                : [],
        };
  const anteprima = useAnteprimaV2({
    domain,
    documento: documentoAnteprima,
    taskId: passo === "impostazione" ? draft.taskId : (salvato.taskId ?? bozza?.taskId ?? null),
  });
  const showDiscount =
    getDocumentTypeConfig(tipoDocumento)?.showDiscount ?? true;

  // v2, conferma d'ordine: piano di pagamento nel passo «Condizioni». Il
  // modello dello spazio (condizioniDefault) o le condizioni già scritte
  // propongono il piano iniziale; il testo «Pagamento» si compone dal piano.
  const pianoV2 = uiV2Enabled && tipoDocumento === "CONFERMA" && passo === "contesto";
  const pianoCorrente = pianoV2 ? parsePianoPagamento(form.getValues("pianoPagamento")) : null;
  const setPiano = useCallback(
    (piano: PianoPagamento) => {
      form.setValue("pianoPagamento", piano);
      form.setValue("condizioniPagamento", testoPagamento(piano));
    },
    [form],
  );
  useEffect(() => {
    if (!pianoV2 || parsePianoPagamento(form.getValues("pianoPagamento"))) return;
    const scritte = form.getValues("condizioniPagamento") ?? [];
    setPiano(pianoDaCondizioni(scritte.length ? scritte : templatesByType.CONFERMA?.condizioniDefault));
  }, [pianoV2, form, setPiano, templatesByType]);
  const nettoConferma = pianoV2
    ? calcolaTotaliDocumento(form.getValues("righe") ?? [], "CONFERMA").totNetto
    : null;

  const vaiA = useCallback((p: Passo) => {
    setPasso(p);
    if (typeof window !== "undefined") window.scrollTo({ top: 0 });
  }, []);

  // Una lettera non ha posizioni: il passo 2 non avrebbe nulla da mostrare.
  const haPosizioni = (tipo: string) =>
    getDocumentTypeConfig(tipo)?.hasLineItems ?? true;

  /**
   * v2: il documento com'è ora. Al passo 1 cliente e oggetto vengono dalla
   * bozza del passo (non ancora nel form); il resto, se già scritto, resta.
   */
  const documentoCorrenteV2 = (): DocumentoArricchito => {
    const valori = form.getValues();
    if (passo !== "impostazione") return valori;
    return {
      ...valori,
      ...documentoVuoto(draftToBozza(draft) as BozzaPasso1),
      righe: valori.righe ?? [],
      corpoTesto: valori.corpoTesto ?? null,
      condizioniPagamento: valori.condizioniPagamento ?? [],
      termineFornitura: valori.termineFornitura ?? null,
      note: valori.note ?? null,
      allegati: valori.allegati ?? [],
    };
  };
  const taskIdV2 = salvato.taskId ?? (passo === "impostazione" ? draft.taskId : (bozza?.taskId ?? draft.taskId));
  const documentoV2 = uiV2Enabled ? documentoCorrenteV2() : null;
  const bloccoV2 = documentoV2 ? bloccoSalvataggioV2(documentoV2) : null;
  const bozzaPossibile =
    uiV2Enabled &&
    !salvato.definitivo &&
    documentoV2 != null &&
    documentoV2.tipoDocumento !== "FATTURA_ACCONTO" &&
    documentoV2.tipoDocumento !== "FATTURA_FINALE";

  /** «Salva bozza»: primo salvataggio crea card e documento, i successivi li aggiornano. */
  const salvaBozza = async () => {
    const documento = documentoCorrenteV2();
    const blocco = bloccoSalvataggioV2(documento);
    if (blocco) {
      setTentatoSenzaCliente(true);
      if (passo !== "impostazione") toast({ variant: "destructive", description: blocco });
      return;
    }
    if (!documento.oggetto?.trim()) {
      toast({ variant: "destructive", description: "Scrivi l'oggetto prima di salvare la bozza." });
      return;
    }
    setSalvaBozzaInCorso(true);
    try {
      const response = await fetch("/api/documenti", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-site-domain": domain },
        body: JSON.stringify({
          ...documento,
          origine: ORIGINE_GENERATORE_V2,
          stato: "bozza",
          sourceText: testo,
          documentoId: salvato.documentoId ?? undefined,
          taskId: taskIdV2 ?? undefined,
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        const errori = errorsFromGenerateApiPayload(result as GenerateApiErrorPayload, response.status);
        if (response.status === 409 && errori[0] === MESSAGGIO_GIA_DEFINITIVO) {
          setSalvato((s) => ({ ...s, definitivo: true }));
        }
        toast({ variant: "destructive", title: "Bozza non salvata", description: errori[0] });
        return;
      }
      const salvatoOra = result.documento as {
        id: string;
        taskId: number | null;
        offerCreated?: boolean;
        offerCode?: string | null;
      };
      setSalvato({ documentoId: salvatoOra.id, taskId: salvatoOra.taskId ?? null, definitivo: false });
      if (salvatoOra.offerCreated && salvatoOra.taskId != null) {
        const nato = { taskId: salvatoOra.taskId, progettoCodice: salvatoOra.offerCode ?? null, progettoNato: true };
        setDraft((d) => ({ ...d, ...nato }));
        setBozza((b) => (b ? { ...b, taskId: salvatoOra.taskId } : b));
      }
      toast({
        description: salvatoOra.offerCreated
          ? `Bozza salvata. Card ${salvatoOra.offerCode ?? ""} creata nel Kanban Offerte.`.replace("  ", " ")
          : "Bozza salvata.",
      });
    } catch (error) {
      toast({ variant: "destructive", title: "Bozza non salvata", description: errorsFromFetchFailure(error)[0] });
    } finally {
      setSalvaBozzaInCorso(false);
    }
  };

  /** v2: tornando al passo 1 e poi avanti, le posizioni già scritte restano. */
  const avviaDaPasso1V2 = () => {
    // Un'offerta senza cliente dell'anagrafica non si potrebbe salvare: si
    // ferma qui, con il messaggio sotto il campo Cliente.
    if (bloccoSalvataggioV2(documentoCorrenteV2())) {
      setTentatoSenzaCliente(true);
      return;
    }
    const b = draftToBozza(draft) as BozzaPasso1;
    const righeEsistenti = form.getValues("righe") ?? [];
    // Documento riaperto: condizioni e testi salvati restano anche senza posizioni.
    if (righeEsistenti.length === 0 && !(uiV2Enabled && documentoEsistente)) {
      avviaDaPasso1(b);
      return;
    }
    setBozza(b);
    form.reset({ ...form.getValues(), ...documentoVuoto(b), righe: righeEsistenti,
      corpoTesto: form.getValues("corpoTesto") ?? null,
      condizioniPagamento: form.getValues("condizioniPagamento") ?? [],
      termineFornitura: form.getValues("termineFornitura") ?? null,
      note: form.getValues("note") ?? null,
      indirizzoLavori: b.indirizzoLavori ?? null,
    });
    vaiA(haPosizioni(b.tipoDocumento) ? "posizioni" : "contesto");
  };

  const avviaDaPasso1 = (b: BozzaPasso1) => {
    setBozza(b);
    const doc = documentoVuoto(b);
    if (haPosizioni(b.tipoDocumento) && categorieScelte.length > 0) {
      doc.righe = templates
        .filter((t) => categorieScelte.includes(t.id))
        .flatMap(templateToRighe);
    }
    form.reset(doc);
    vaiA(haPosizioni(b.tipoDocumento) ? "posizioni" : "contesto");
  };

  /**
   * Elabora: l'AI arricchisce il documento, poi il motore prezza le
   * posizioni. Le righe costruite a mano non vengono mai sostituite: quelle
   * che l'AI propone in piu' si accodano.
   */
  const elabora = async () => {
    if (!bozza) return;
    setIsElaborando(true);
    setElaborazioneErrori([]);
    try {
      const righeUtente = form.getValues("righe") ?? [];

      if (testo.trim()) {
        const response = await fetch("/api/documenti/generate", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-site-domain": domain,
          },
          body: JSON.stringify({
            tipoDocumento: bozza.tipoDocumento,
            destinatario: bozza.destinatario,
            oggetto: bozza.oggetto,
            testo: testo.trim(),
            allegati,
            taskId: bozza.taskId,
            offertaCodice:
              bozza.taskId != null
                ? (offers.find((o) => o.id === bozza.taskId)?.unique_code ??
                  null)
                : null,
          }),
        });

        const responseText = await response.text();
        let result: GenerateApiErrorPayload & {
          documento?: DocumentoArricchito;
        } = {};
        try {
          result = responseText ? JSON.parse(responseText) : {};
        } catch {
          setElaborazioneErrori(
            errorsFromFetchFailure(new Error("Risposta server non JSON")),
          );
          return;
        }

        if (!response.ok || !result.documento) {
          setElaborazioneErrori(
            errorsFromGenerateApiPayload(result, response.status),
          );
          return;
        }

        const presenti = new Set(righeUtente.map(chiaveRiga));
        const aggiunte = (result.documento.righe ?? []).filter(
          (r) => !presenti.has(chiaveRiga(r)),
        );

        form.setValue("righe", [...righeUtente, ...aggiunte]);
        if (!form.getValues("corpoTesto")) {
          form.setValue("corpoTesto", result.documento.corpoTesto ?? null);
        }
        if ((form.getValues("condizioniPagamento") ?? []).length === 0) {
          form.setValue(
            "condizioniPagamento",
            result.documento.condizioniPagamento ?? [],
          );
        }
        if (!form.getValues("termineFornitura")) {
          form.setValue(
            "termineFornitura",
            result.documento.termineFornitura ?? null,
          );
        }
      }

      form.setValue("allegati", allegati);
      await prezzaRighe();
      vaiA("verifica");
    } catch (error) {
      setElaborazioneErrori(errorsFromFetchFailure(error));
    } finally {
      setIsElaborando(false);
    }
  };

  /** Chiede al motore un prezzo per ogni riga che ha una configurazione. */
  const prezzaRighe = async () => {
    const righe = form.getValues("righe") ?? [];
    for (let i = 0; i < righe.length; i += 1) {
      const conf = righe[i].configurazione;
      if (!conf?.sellProductId) continue;
      try {
        const res = await fetch("/api/listino/valuta-riga", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-site-domain": domain,
          },
          body: JSON.stringify({
            ...conf,
            quantita: righe[i].quantita,
            prezzoForzato:
              righe[i].prezzoUnitario > 0 ? righe[i].prezzoUnitario : null,
          }),
        });
        if (!res.ok) continue;
        const { riga } = await res.json();
        form.setValue(`righe.${i}.prezzoUnitario`, riga.prezzoUnitario ?? 0);
        // Le misure vanno nel testo della posizione: il PDF stampa
        // descrizioneEstesa al posto del campo misure.
        const misureLabel = etichettaMisure(conf);
        if (misureLabel) {
          form.setValue(`righe.${i}.misure`, misureLabel);
          const estesa = righe[i].descrizioneEstesa ?? "";
          if (!/Misure:/i.test(estesa)) {
            form.setValue(
              `righe.${i}.descrizioneEstesa`,
              estesa.trim()
                ? `${estesa.trim()}\nMisure: ${misureLabel}`
                : `Misure: ${misureLabel}`,
            );
          }
        }
        form.setValue(`righe.${i}.calcolo`, {
          stato: riga.stato,
          prezzoUnitario: riga.prezzoUnitario ?? 0,
          codiceErrore: riga.codiceErrore ?? null,
          avvisi: riga.avvisi ?? [],
          breakdown: riga.breakdown ?? null,
          calcolatoIl: new Date().toISOString(),
        });
      } catch {
        // Una riga che non si riesce a prezzare resta come sta: la
        // schermata di verifica la segnalera' comunque.
      }
    }
  };

  const passiVisibili = useMemo(
    () => {
      const passi = uiV2Enabled ? PASSI_V2 : PASSI;
      return bozza && !haPosizioni(bozza.tipoDocumento)
        ? passi.filter((p) => p.id !== "posizioni")
        : passi;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bozza, uiV2Enabled],
  );
  const indiceCorrente = passiVisibili.findIndex((p) => p.id === passo);

  const stepper = useMemo(
    () => (
      <nav className="flex flex-wrap gap-2" aria-label="Passi">
        {passiVisibili.map((p, i) => {
          const attivo = p.id === passo;
          const fatto = i < indiceCorrente;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => (fatto ? vaiA(p.id) : undefined)}
              disabled={!fatto && !attivo}
              aria-current={attivo ? "step" : undefined}
              className={`flex items-center gap-2.5 rounded-[10px] border px-4 py-2.5 text-sm transition-colors ${
                attivo
                  ? "border-[var(--ow-tile-active-border)] bg-[var(--ow-tile-active-bg)] font-semibold text-[var(--ow-text)]"
                  : fatto
                    ? "cursor-pointer border-[var(--ow-border)] text-[var(--ow-text-2)] hover:bg-[var(--ow-card-head)]"
                    : "border-[var(--ow-border)] text-[var(--ow-text-3)]"
              }`}
            >
              <span
                className={`flex h-[22px] w-[22px] items-center justify-center rounded-full text-[12px] font-bold ${
                  fatto
                    ? "bg-[var(--ow-success)] text-[var(--ow-success-fg)]"
                    : attivo
                      ? "bg-[var(--ow-accent)] text-[var(--ow-accent-fg)]"
                      : "bg-[var(--ow-card-head)] text-[var(--ow-text-3)]"
                }`}
              >
                {fatto ? "\u2713" : i + 1}
              </span>
              {p.etichetta}
            </button>
          );
        })}
      </nav>
    ),
    [passo, indiceCorrente, passiVisibili, vaiA],
  );

  // v2, passi 3 e 4: stesse due colonne dei passi 1–2, stessa anteprima a
  // destra, componenti con la scala del generatore v2.
  const conAnteprimaV2 = (contenuto: ReactNode) =>
    uiV2Enabled ? (
      <WizardTokensContext.Provider value={OW_V2}>
        <GeneratoreLayoutV2 preview={<AnteprimaDocumentoV2 state={anteprima} />}>{contenuto}</GeneratoreLayoutV2>
      </WizardTokensContext.Provider>
    ) : (
      contenuto
    );

  return (
    <div className="offerta-wizard text-[var(--ow-text)]">
      <div className="mb-5 flex flex-wrap items-center gap-3">
        {stepper}
        {bozzaPossibile ? (
          <div className="ml-auto flex flex-wrap items-center gap-3">
            {salvato.documentoId ? (
              <span className="text-xs text-[var(--ow-text-3)]">Bozza salvata</span>
            ) : null}
            <Button
              type="button"
              variant="outline"
              className={OW.btnSecondary}
              onClick={salvaBozza}
              disabled={salvaBozzaInCorso}
            >
              {salvaBozzaInCorso ? "Salvataggio..." : "Salva bozza"}
            </Button>
          </div>
        ) : null}
      </div>

      {isV2Step ? (
        <GeneratoreLayoutV2 preview={<AnteprimaDocumentoV2 state={anteprima} />}>
          {passo === "impostazione" ? (
            <PassoClienteV2
              documentTypes={getVisibleDocumentTypes({ uiV2: true })}
              clients={clientiTutti}
              suppliers={suppliers}
              offers={offers}
              draft={draft}
              onChange={setDraft}
              onNuovoCliente={() => setNuovoClienteAperto(true)}
              erroreCliente={tentatoSenzaCliente ? bloccoV2 : null}
              nextLabel={haPosizioni(draft.tipoDocumento) ? "Avanti: posizioni" : "Avanti: condizioni"}
              categorie={
                haPosizioni(draft.tipoDocumento) ? (
                  <CategorieSelector
                    incorporato
                    domain={domain}
                    value={categorieScelte}
                    onChange={setCategorieScelte}
                    onTemplatesLoaded={setTemplates}
                  />
                ) : undefined
              }
              onNext={avviaDaPasso1V2}
              onCancel={onCancel}
            />
          ) : (
            <Form {...form}>
              <PassoPosizioniV2
                form={form}
                domain={domain}
                showDiscount={showDiscount}
                capitoli={anteprima.capitoli}
                riepilogoCliente={{
                  titolo: [draft.ragioneSociale, draft.aca].filter((v) => v.trim()).join(" · "),
                  sotto: draft.oggetto,
                }}
                onEditCliente={() => vaiA("impostazione")}
                onBack={() => vaiA("impostazione")}
                onNext={() => vaiA("contesto")}
              />
            </Form>
          )}
        </GeneratoreLayoutV2>
      ) : null}

      {!uiV2Enabled && passo === "impostazione" ? (
        <DocumentCreateForm
          domain={domain}
          uiV2Enabled={uiV2Enabled}
          siteId={siteId}
          clients={clients}
          suppliers={suppliers}
          offers={offers}
          mode="wizard"
          onNext={avviaDaPasso1}
          onGenerated={() => undefined}
          onCancel={onCancel}
          extra={
            <CategorieSelector
              domain={domain}
              value={categorieScelte}
              onChange={setCategorieScelte}
              onTemplatesLoaded={setTemplates}
            />
          }
        />
      ) : null}

      {!uiV2Enabled && passo === "posizioni" ? (
        <Form {...form}>
        <div className="space-y-5">
          <div className={OW.banner}>
            Le posizioni delle categorie scelte sono già qui con il loro
            testo descrittivo: tocca solo misure e quantità.{" "}
            <strong className="text-[var(--ow-text)]">
              Lascia il prezzo vuoto
            </strong>{" "}
            per farlo calcolare dal listino quando elabori l&apos;offerta;
            scrivilo solo per forzarlo.
          </div>
          <RigheEditor
            form={form}
            domain={domain}
            showDiscount={showDiscount}
          />
          <div className={OW.footer}>
            <Button
              type="button"
              variant="outline"
              className={OW.btnSecondary}
              onClick={() => vaiA("impostazione")}
            >
              Indietro
            </Button>
            <div className="flex items-center gap-4">
              <span className={OW.footerStep}>Passo 2 di 4</span>
              <Button
                type="button"
                className={OW.btnPrimary}
                onClick={() => vaiA("contesto")}
              >
                Avanti &mdash; Contesto
              </Button>
            </div>
          </div>
        </div>
        </Form>
      ) : null}

      {passo === "contesto" ? conAnteprimaV2(
        <Form {...form}>
        {pianoV2 && pianoCorrente ? (
          <div className="mb-5">
            <PianoPagamentoV2 piano={pianoCorrente} nettoConferma={nettoConferma} onChange={setPiano} />
          </div>
        ) : null}
        <ContestoStep
          domain={domain}
          siteId={siteId}
          form={form}
          testo={testo}
          onTestoChange={(v) =>
            setTesto((prev) => (typeof v === "function" ? v(prev) : v))
          }
          allegati={allegati}
          setAllegati={setAllegati}
          isUploading={isUploading}
          uploadAttachment={uploadAttachment}
          elaborazioneErrori={elaborazioneErrori}
          isElaborando={isElaborando}
          onIndietro={() =>
            vaiA(
              bozza && !haPosizioni(bozza.tipoDocumento)
                ? "impostazione"
                : "posizioni",
            )
          }
          onElabora={elabora}
        />
        </Form>,
      ) : null}

      {passo === "verifica" ? conAnteprimaV2(
        <DocumentReviewForm
          domain={domain}
          uiV2Enabled={uiV2Enabled}
          siteId={siteId}
          form={form}
          initialDocumento={form.getValues()}
          templatesByType={templatesByType}
          sourceText={testo}
          taskId={uiV2Enabled ? (taskIdV2 ?? null) : (bozza?.taskId ?? null)}
          {...(uiV2Enabled
            ? {
                documentoId: salvato.documentoId,
                saveBlockedReason: bloccoV2,
                extraSaveBody: { origine: ORIGINE_GENERATORE_V2, stato: "definitivo" },
              }
            : {})}
          onBack={() => vaiA("contesto")}
          onSaved={() => {
            toast({ description: "Offerta salvata." });
            onSaved?.();
          }}
        />,
      ) : null}

      {uiV2Enabled ? (
        <NuovoClienteV2
          open={nuovoClienteAperto}
          onOpenChange={setNuovoClienteAperto}
          clients={clientiTutti}
          onScelto={(c) => {
            setClientiCreati((prev) => (prev.some((x) => x.id === c.id) ? prev : [c, ...prev]));
            setDraft((d) => draftWithCliente(d, c));
          }}
        />
      ) : null}
    </div>
  );
}
