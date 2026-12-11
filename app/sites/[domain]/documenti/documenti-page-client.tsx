"use client";

import { useCallback, useEffect, useState } from "react";
import {
  PageContent,
  PageHeader,
  PageLayout,
} from "@/components/page-layout";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import { EmptyState } from "@/components/layout/empty-state";
import {
  Download,
  Eye,
  FileText,
  Mail,
  Pencil,
  RefreshCw,
} from "lucide-react";
import type {
  DestinatarioInput,
  DocumentoArricchito,
  TipoDocumento,
} from "@/validation/documenti/extracted-document";
import {
  consumeVoiceDocumentPrefill,
  type VoiceDocumentPrefill,
} from "@/lib/voice-document-prefill";
import type { DocumentTemplate } from "@/lib/documenti/template-types";
import type { AnyDocumentTypeId, DocumentTypeId } from "@/lib/documenti/document-types";
import { DocumentReviewForm } from "./document-review-form";
import { OffertaWizard } from "./offerta-wizard";
import {
  DocumentCreateForm,
  destinatarioFromCliente,
  type ClienteOption,
  type FornitoreOption,
  type OffertaOption,
} from "./document-create-form";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { getTipoDocumentoLabel } from "@/lib/documenti/template-types";
import { DocumentPreview } from "@/components/documenti/document-preview";
import { isCommercialType, templateDocumentTypeOf } from "@/lib/documenti/document-types";
import { formatSwissAmount } from "@/lib/format-swiss-number";
import type { DocumentProjectV2 } from "@/lib/documenti/list-v2/documenti-list";
import { DocumentiListV2 } from "./v2/documenti-list-v2";
import { draftDaDocumento, draftWithCliente, emptyDraftV2 } from "@/lib/documenti/generatore-v2";

interface RigaDb {
  descrizione: string;
  descrizione_estesa: string | null;
  misure: string | null;
  unita: string;
  quantita: number;
  prezzo_unitario: number;
  sconto: number | null;
  is_trasporto: boolean;
  articolo_id: string | null;
  art: string | null;
  totale_riga: number | null;
  immagine_url: string | null;
}

export interface DocumentoListItem {
  id: string;
  tipo_documento: TipoDocumento;
  numero: string | null;
  oggetto: string | null;
  status: string;
  task_id?: number | null;
  tot_netto?: number | null;
  iva?: number | null;
  totale_chf: number | null;
  created_at: string;
  corpo_testo: string | null;
  pdf_url: string | null;
  condizioni_pagamento: string[] | null;
  termine_fornitura: string | null;
  note: string | null;
  cliente_id: number | null;
  destinatario: {
    ragioneSociale?: string;
    aca?: string | null;
    via?: string | null;
    cap?: string | null;
    citta?: string | null;
    email?: string | null;
    fornitoreId?: number | null;
  } | null;
  allegati: Array<{
    name: string;
    url: string;
    storagePath: string;
  }> | null;
  righe_documento: RigaDb[] | null;
}

/** Generatore aperto dalla scheda progetto (UI v2) con progetto e cliente già scelti. */
export interface ProjectDocumentPrefill {
  tipoDocumento: AnyDocumentTypeId;
  taskId: number;
  unique_code: string;
  name: string;
  clientId: number | null;
}

/**
 * Strada unica della nuova offerta (UI v2, L2-6): generatore aperto dal
 * Kanban Offerte o dalla scheda cliente, senza progetto (la card nasce al
 * salvataggio), con il cliente già scelto se c'è.
 */
export interface NewDocumentPrefill {
  tipoDocumento: AnyDocumentTypeId;
  clientId: number | null;
}

interface DocumentiPageClientProps {
  projectPrefill?: ProjectDocumentPrefill | null;
  newPrefill?: NewDocumentPrefill | null;
  domain: string;
  siteId: string;
  templatesByType: Record<DocumentTypeId, DocumentTemplate>;
  documenti: DocumentoListItem[];
  clients: ClienteOption[];
  suppliers: FornitoreOption[];
  offers: OffertaOption[];
  /** `ui_v2_enabled` dello spazio: tipi fattura d'acconto e finale negli elenchi. */
  uiV2Enabled?: boolean;
  /** Solo con UI v2: progetti collegati ai documenti (codice e «Kanban · Colonna»). */
  documentiProjects?: Record<number, DocumentProjectV2>;
  /**
   * Con DOCUMENTI_LAYOUT_V2_FORCE=1 (solo in locale, dove .env.local punta
   * alla produzione) i pulsanti PDF dell'elenco v2 aprono solo l'anteprima:
   * nessun salvataggio nello storage né nel progetto.
   */
  pdfSoloAnteprima?: boolean;
}

type Step = "list" | "create" | "review" | "view";

function dbToDocumentoArricchito(doc: DocumentoListItem): DocumentoArricchito {
  const righe = (doc.righe_documento ?? []).map((r) => ({
    descrizione: r.descrizione,
    descrizioneEstesa: r.descrizione_estesa ?? null,
    misure: r.misure,
    unita: r.unita as DocumentoArricchito["righe"][0]["unita"],
    quantita: Number(r.quantita),
    prezzoUnitario: Number(r.prezzo_unitario),
    sconto: r.sconto != null ? Number(r.sconto) : null,
    isTrasporto: r.is_trasporto,
    articoloId: r.articolo_id,
    articoloSource: undefined,
    isNuovo: false,
    art: r.art ?? undefined,
    totaleRiga: r.totale_riga != null ? Number(r.totale_riga) : undefined,
    immagineUrl: r.immagine_url ?? null,
  }));

  const totali =
    doc.totale_chf != null && isCommercialType(doc.tipo_documento)
      ? {
          totNetto:
            doc.tot_netto != null
              ? Number(doc.tot_netto)
              : righe.reduce((s, r) => s + (r.totaleRiga ?? 0), 0),
          iva: doc.iva != null ? Number(doc.iva) : 0,
          totaleCHF: Number(doc.totale_chf),
        }
      : undefined;

  return {
    tipoDocumento: doc.tipo_documento,
    destinatario: {
      ragioneSociale: doc.destinatario?.ragioneSociale ?? "",
      aca: doc.destinatario?.aca ?? null,
      via: doc.destinatario?.via ?? null,
      cap: doc.destinatario?.cap ?? null,
      citta: doc.destinatario?.citta ?? null,
      clienteId: doc.cliente_id,
      fornitoreId: doc.destinatario?.fornitoreId ?? null,
      isNuovo: false,
      email: doc.destinatario?.email ?? null,
    },
    oggetto: doc.oggetto ?? "",
    corpoTesto: doc.corpo_testo,
    righe,
    condizioniPagamento: doc.condizioni_pagamento ?? [],
    termineFornitura: doc.termine_fornitura,
    note: doc.note,
    totali,
    allegati: doc.allegati ?? [],
  };
}

export function DocumentiPageClient({
  projectPrefill = null,
  newPrefill = null,
  domain,
  siteId,
  templatesByType,
  documenti,
  clients,
  suppliers,
  offers,
  uiV2Enabled = false,
  documentiProjects = {},
  pdfSoloAnteprima = false,
}: DocumentiPageClientProps) {
  const { toast } = useToast();
  const [step, setStep] = useState<Step>("list");
  const [sourceText, setSourceText] = useState("");
  const [linkedTaskId, setLinkedTaskId] = useState<number | null>(null);
  const [documentoGenerato, setDocumentoGenerato] =
    useState<DocumentoArricchito | null>(null);
  const [editingDocumentoId, setEditingDocumentoId] = useState<string | null>(
    null,
  );
  const [viewDocumento, setViewDocumento] =
    useState<DocumentoListItem | null>(null);
  // UI v2: offerta in bozza riaperta nel generatore v2 («Modifica» dall'elenco).
  const [modificaV2, setModificaV2] = useState<{
    id: string;
    taskId: number | null;
    documento: DocumentoArricchito;
  } | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [documentiList, setDocumentiList] = useState(documenti);
  const [voicePrefill, setVoicePrefill] =
    useState<VoiceDocumentPrefill | null>(null);
  const [projectInitial, setProjectInitial] = useState<{
    tipoDocumento: AnyDocumentTypeId;
    destinatario?: DestinatarioInput;
    oggetto: string;
    taskId: number;
  } | null>(null);

  useEffect(() => {
    if (!projectPrefill) return;
    const client = projectPrefill.clientId
      ? clients.find((c) => c.id === projectPrefill.clientId)
      : undefined;
    const label = getTipoDocumentoLabel(projectPrefill.tipoDocumento);
    const oggetto = [
      `${label} N°: ${projectPrefill.unique_code}`,
      projectPrefill.name && projectPrefill.name !== projectPrefill.unique_code
        ? projectPrefill.name
        : "",
    ]
      .filter(Boolean)
      .join(" - ");
    setProjectInitial({
      tipoDocumento: projectPrefill.tipoDocumento,
      destinatario: client ? destinatarioFromCliente(client) : undefined,
      oggetto,
      taskId: projectPrefill.taskId,
    });
    setStep("create");
    // Solo all'apertura dalla scheda progetto.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectPrefill]);

  useEffect(() => {
    if (newPrefill && uiV2Enabled) setStep("create");
    // Solo all'apertura da Kanban Offerte o scheda cliente.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newPrefill]);

  useEffect(() => {
    setDocumentiList(documenti);
  }, [documenti]);

  useEffect(() => {
    const prefill = consumeVoiceDocumentPrefill();
    if (!prefill) return;

    setVoicePrefill(prefill);
    setStep("create");
    toast({
      description:
        prefill.summary ||
        "Generatore documenti precompilato dal comando vocale. Rivedi i dati e premi Genera.",
    });
  }, [toast]);

  const refreshDocumenti = useCallback(async () => {
    try {
      const response = await fetch("/api/documenti", {
        headers: { "x-site-domain": domain },
      });
      if (response.ok) {
        const data = (await response.json()) as DocumentoListItem[];
        setDocumentiList(data);
      }
    } catch {
      // L'elenco verrà aggiornato al prossimo router.refresh()
    }
  }, [domain]);

  const handleGenerated = (
    documento: DocumentoArricchito,
    testo: string,
    taskId?: number | null,
  ) => {
    setDocumentoGenerato(documento);
    setSourceText(testo);
    setLinkedTaskId(taskId ?? null);
    setEditingDocumentoId(null);
    setStep("review");
  };

  const handleEdit = (doc: DocumentoListItem) => {
    if (uiV2Enabled && doc.tipo_documento === "OFFERTA" && doc.status === "draft") {
      const base = dbToDocumentoArricchito(doc);
      // «Vostro riferimento» sta nel jsonb del destinatario: non va perso.
      const dest = (doc.destinatario ?? {}) as { riferimento?: string | null; ordine?: string | null };
      setModificaV2({
        id: doc.id,
        taskId: doc.task_id ?? null,
        documento: {
          ...base,
          destinatario: { ...base.destinatario, riferimento: dest.riferimento ?? null, ordine: dest.ordine ?? null },
        },
      });
      setStep("create");
      return;
    }
    setModificaV2(null);
    setDocumentoGenerato(dbToDocumentoArricchito(doc));
    setEditingDocumentoId(doc.id);
    setLinkedTaskId(doc.task_id ?? null);
    setSourceText("");
    setStep("review");
  };

  const downloadPdf = async (docId: string, filename?: string) => {
    setActionLoading(`pdf-${docId}`);
    try {
      const response = await fetch(`/api/documenti/${docId}/pdf`, {
        headers: { "x-site-domain": domain },
      });
      if (!response.ok) {
        const err = await response.json();
        toast({
          variant: "destructive",
          description: err.message ?? err.error ?? "Errore PDF",
        });
        return;
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename ?? `documento-${docId}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      await refreshDocumenti();
    } catch {
      toast({
        variant: "destructive",
        description: "Errore nel download del PDF",
      });
    } finally {
      setActionLoading(null);
    }
  };

  /** Anteprima del PDF (`?anteprima=1`): nessuna scrittura, si apre in una nuova scheda. */
  const openPdfAnteprima = async (docId: string) => {
    setActionLoading(`pdf-${docId}`);
    const win = window.open("", "_blank");
    try {
      const response = await fetch(`/api/documenti/${docId}/pdf?anteprima=1`, {
        headers: { "x-site-domain": domain },
      });
      if (!response.ok) {
        win?.close();
        const err = await response.json().catch(() => ({}));
        toast({ variant: "destructive", description: err.message ?? err.error ?? "Errore PDF" });
        return;
      }
      const url = URL.createObjectURL(await response.blob());
      if (win) win.location.href = url;
      else window.open(url, "_blank");
    } catch {
      win?.close();
      toast({ variant: "destructive", description: "Anteprima del PDF non disponibile" });
    } finally {
      setActionLoading(null);
    }
  };

  const sendMailto = (doc: DocumentoListItem) => {
    const email = doc.destinatario?.email;
    const subject = encodeURIComponent(
      `${getTipoDocumentoLabel(doc.tipo_documento)}${doc.numero ? ` ${doc.numero}` : ""} - ${doc.oggetto ?? ""}`,
    );
    const body = encodeURIComponent(
      `Gentile ${doc.destinatario?.ragioneSociale ?? "destinatario"},\n\nIn allegato il documento richiesto.\n\nCordiali saluti`,
    );
    const mailto = email
      ? `mailto:${email}?subject=${subject}&body=${body}`
      : `mailto:?subject=${subject}&body=${body}`;
    window.location.href = mailto;
    toast({
      description:
        "Client email aperto. Scarica il PDF e allegalo manualmente.",
    });
  };

  if (step === "review" && documentoGenerato) {
    return (
      <PageLayout>
        <PageHeader
          title="Generatore documenti"
          subtitle="Verifica i campi generati prima del salvataggio"
        />
        <PageContent className="max-w-none">
          <DocumentReviewForm
            domain={domain}
            uiV2Enabled={uiV2Enabled}
            siteId={siteId}
            initialDocumento={documentoGenerato}
            templatesByType={templatesByType}
            sourceText={sourceText}
            documentoId={editingDocumentoId}
            taskId={linkedTaskId}
            onBack={() => {
              setStep(editingDocumentoId ? "list" : "create");
              setDocumentoGenerato(null);
              setEditingDocumentoId(null);
              setLinkedTaskId(null);
            }}
            onSaved={() => {
              setStep("list");
              setDocumentoGenerato(null);
              setEditingDocumentoId(null);
              setLinkedTaskId(null);
              void refreshDocumenti();
            }}
          />
        </PageContent>
      </PageLayout>
    );
  }

  if (step === "view" && viewDocumento) {
    const previewDoc = dbToDocumentoArricchito(viewDocumento);
    return (
      <PageLayout>
        <PageHeader
          title="Visualizza documento"
          subtitle={viewDocumento.oggetto ?? ""}
          actions={
            <Button variant="outline" onClick={() => setStep("list")}>
              Torna all&apos;elenco
            </Button>
          }
        />
        <PageContent variant="narrow">
          <DocumentPreview
            documento={previewDoc}
            template={templatesByType[templateDocumentTypeOf(viewDocumento.tipo_documento)]}
            numero={viewDocumento.numero}
            dataDocumento={new Date(viewDocumento.created_at).toLocaleDateString(
              "it-CH",
              { day: "2-digit", month: "long", year: "numeric" },
            )}
          />
        </PageContent>
      </PageLayout>
    );
  }

  // UI v2: generatore v2 (passi 1–2 a due colonne con anteprima), anche
  // quando si arriva dalla scheda progetto. Il comando vocale resta sul
  // flusso di oggi.
  if (step === "create" && uiV2Enabled && !voicePrefill) {
    const client = projectPrefill?.clientId ? clients.find((c) => c.id === projectPrefill.clientId) : undefined;
    const newClient = newPrefill?.clientId ? clients.find((c) => c.id === newPrefill.clientId) : undefined;
    const initialDraft = modificaV2
      ? draftDaDocumento(modificaV2.documento, {
          taskId: modificaV2.taskId,
          progettoCodice: offers.find((o) => o.id === modificaV2.taskId)?.unique_code ?? null,
        })
      : projectPrefill
      ? draftWithCliente(
          emptyDraftV2({
            tipoDocumento: projectPrefill.tipoDocumento,
            oggetto: projectPrefill.name?.trim() || "",
            taskId: projectPrefill.taskId,
            progettoCodice: projectPrefill.unique_code || null,
          }),
          client,
        )
      : newPrefill
        ? draftWithCliente(emptyDraftV2({ tipoDocumento: newPrefill.tipoDocumento }), newClient)
        : undefined;
    return (
      <PageLayout>
        <PageHeader
          title={
            modificaV2
              ? "Modifica offerta"
              : newPrefill?.tipoDocumento === "OFFERTA" && !projectPrefill
                ? "Nuova offerta"
                : "Nuovo documento"
          }
          subtitle={
            modificaV2
              ? "Bozza salvata: i salvataggi aggiornano questo documento e la sua card"
              : projectPrefill
                ? `Dal progetto ${projectPrefill.unique_code}`
                : "Dati a sinistra, anteprima del PDF a destra"
          }
          actions={
            <Button
              variant="outline"
              onClick={() => {
                setModificaV2(null);
                setStep("list");
              }}
            >
              Torna all&apos;elenco
            </Button>
          }
        />
        <PageContent className="max-w-none">
          <OffertaWizard
            key={modificaV2?.id ?? "nuovo"}
            domain={domain}
            uiV2Enabled
            initialDraft={initialDraft}
            documentoEsistente={modificaV2 ?? undefined}
            siteId={siteId}
            clients={clients}
            suppliers={suppliers}
            offers={offers}
            templatesByType={templatesByType}
            onCancel={() => {
              setProjectInitial(null);
              setModificaV2(null);
              setStep("list");
            }}
            onSaved={() => {
              setProjectInitial(null);
              setModificaV2(null);
              refreshDocumenti();
              setStep("list");
            }}
          />
        </PageContent>
      </PageLayout>
    );
  }

  if (step === "create") {
    return (
      <PageLayout>
        <PageHeader
          title="Generatore documenti"
          subtitle={
            voicePrefill
              ? "Compila il form: l'AI genererà il contenuto strutturato"
              : "Cliente e oggetto, poi le posizioni, poi il contesto"
          }
          actions={
            <Button variant="outline" onClick={() => setStep("list")}>
              Torna all&apos;elenco
            </Button>
          }
        />
        <PageContent variant="narrow">
          {/* Il comando vocale detta il documento intero: resta sul flusso
              storico, dove il testo libero e' il punto di partenza. Senza
              prefill si passa dal wizard, che costruisce prima la struttura
              e porta la nota vocale al passo 3. */}
          {projectInitial ? (
            <DocumentCreateForm
              domain={domain}
              uiV2Enabled={uiV2Enabled}
              siteId={siteId}
              clients={clients}
              suppliers={suppliers}
              offers={offers}
              initialValues={projectInitial}
              onGenerated={handleGenerated}
              onCancel={() => {
                setProjectInitial(null);
                setStep("list");
              }}
            />
          ) : !voicePrefill ? (
            <OffertaWizard
              domain={domain}
              uiV2Enabled={uiV2Enabled}
              siteId={siteId}
              clients={clients}
              suppliers={suppliers}
              offers={offers}
              templatesByType={templatesByType}
              onCancel={() => setStep("list")}
              onSaved={() => {
                refreshDocumenti();
                setStep("list");
              }}
            />
          ) : (
          <DocumentCreateForm
            domain={domain}
            uiV2Enabled={uiV2Enabled}
            siteId={siteId}
            clients={clients}
            suppliers={suppliers}
            offers={offers}
            initialValues={
              voicePrefill
                ? {
                    tipoDocumento: voicePrefill.tipoDocumento,
                    destinatario: voicePrefill.destinatario as
                      | DestinatarioInput
                      | undefined,
                    oggetto: voicePrefill.oggetto,
                    testo: voicePrefill.testo,
                  }
                : undefined
            }
            onGenerated={handleGenerated}
            onCancel={() => {
              setVoicePrefill(null);
              setStep("list");
            }}
          />
          )}
        </PageContent>
      </PageLayout>
    );
  }

  // UI v2: elenco nuovo (mockup 24) con le stesse azioni; senza il flag
  // l'elenco di oggi, invariato.
  if (uiV2Enabled) {
    return (
      <DocumentiListV2
        documenti={documentiList}
        projects={documentiProjects}
        domain={domain}
        pdfSoloAnteprima={pdfSoloAnteprima}
        busyDocumentId={
          actionLoading?.startsWith("pdf-") || actionLoading?.startsWith("regen-")
            ? actionLoading.replace(/^(pdf|regen)-/, "")
            : null
        }
        actions={{
          onNew: () => setStep("create"),
          onView: (doc) => {
            setViewDocumento(doc);
            setStep("view");
          },
          onDownload: (doc) =>
            pdfSoloAnteprima
              ? void openPdfAnteprima(doc.id)
              : void downloadPdf(doc.id, `${doc.tipo_documento}-${doc.numero ?? doc.id}.pdf`),
          onRegenerate: (doc) => {
            void downloadPdf(doc.id);
            toast({ description: "PDF rigenerato" });
          },
          onEdit: handleEdit,
          onMail: sendMailto,
        }}
      />
    );
  }

  return (
    <PageLayout>
      <PageHeader
        title="Generatore documenti"
        subtitle="Offerte, fatture, lettere e comunicazioni su carta intestata"
        actions={
          <Button onClick={() => setStep("create")}>Nuovo documento</Button>
        }
      />
      <PageContent>
        {documentiList.length === 0 ? (
          <EmptyState
            icon={<FileText className="h-6 w-6" />}
            title="Nessun documento"
            description="Crea il primo documento con il form guidato e la generazione AI."
            action={
              <Button onClick={() => setStep("create")}>Nuovo documento</Button>
            }
          />
        ) : (
          <>
            <div className="flex flex-col gap-3 md:hidden">
              {documentiList.map((doc) => (
                <article
                  key={doc.id}
                  className="rounded-xl border border-border bg-card p-4 shadow-sm"
                >
                  <p className="text-base font-semibold">
                    {doc.oggetto ?? getTipoDocumentoLabel(doc.tipo_documento)}
                  </p>
                  <dl className="mt-2 space-y-1.5 text-sm">
                    <div className="flex justify-between gap-3">
                      <dt className="text-xs uppercase text-muted-foreground">Tipo</dt>
                      <dd>{getTipoDocumentoLabel(doc.tipo_documento)}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-xs uppercase text-muted-foreground">Numero</dt>
                      <dd>{doc.numero ?? "—"}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-xs uppercase text-muted-foreground">Destinatario</dt>
                      <dd className="max-w-[60%] truncate text-right">
                        {doc.destinatario?.ragioneSociale ?? "—"}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-xs uppercase text-muted-foreground">Totale</dt>
                      <dd>
                        {doc.totale_chf != null
                          ? formatSwissAmount(doc.totale_chf)
                          : "—"}
                      </dd>
                    </div>
                  </dl>
                  <div className="mt-3 flex min-h-11 items-center justify-end border-t border-border pt-3">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="outline" className="h-11">
                          Azioni
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onClick={() => {
                            setViewDocumento(doc);
                            setStep("view");
                          }}
                        >
                          <Eye className="mr-2 h-4 w-4" />
                          Visualizza
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          disabled={actionLoading === `pdf-${doc.id}`}
                          onClick={() =>
                            void downloadPdf(
                              doc.id,
                              `${doc.tipo_documento}-${doc.numero ?? doc.id}.pdf`,
                            )
                          }
                        >
                          <Download className="mr-2 h-4 w-4" />
                          Scarica PDF
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleEdit(doc)}>
                          <Pencil className="mr-2 h-4 w-4" />
                          Modifica
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => sendMailto(doc)}>
                          <Mail className="mr-2 h-4 w-4" />
                          Invia via email
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </article>
              ))}
            </div>
            <div className="hidden rounded-lg border bg-card shadow-sm md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Numero</TableHead>
                  <TableHead>Destinatario</TableHead>
                  <TableHead>Oggetto</TableHead>
                  <TableHead className="text-right">Totale CHF</TableHead>
                  <TableHead>Data</TableHead>
                  <TableHead className="w-24">Azioni</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {documentiList.map((doc) => (
                  <TableRow key={doc.id}>
                    <TableCell>
                      {getTipoDocumentoLabel(doc.tipo_documento)}
                    </TableCell>
                    <TableCell>{doc.numero ?? "—"}</TableCell>
                    <TableCell>
                      {doc.destinatario?.ragioneSociale ?? "—"}
                    </TableCell>
                    <TableCell className="max-w-xs truncate">
                      {doc.oggetto ?? "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      {doc.totale_chf != null
                        ? formatSwissAmount(doc.totale_chf)
                        : "—"}
                    </TableCell>
                    <TableCell>
                      {new Date(doc.created_at).toLocaleDateString("it-CH")}
                    </TableCell>
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="sm">
                            ···
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onClick={() => {
                              setViewDocumento(doc);
                              setStep("view");
                            }}
                          >
                            <Eye className="mr-2 h-4 w-4" />
                            Visualizza
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            disabled={actionLoading === `pdf-${doc.id}`}
                            onClick={() =>
                              void downloadPdf(
                                doc.id,
                                `${doc.tipo_documento}-${doc.numero ?? doc.id}.pdf`,
                              )
                            }
                          >
                            <Download className="mr-2 h-4 w-4" />
                            Scarica PDF
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            disabled={actionLoading === `regen-${doc.id}`}
                            onClick={() => {
                              setActionLoading(`regen-${doc.id}`);
                              void downloadPdf(doc.id).finally(() =>
                                setActionLoading(null),
                              );
                              toast({ description: "PDF rigenerato" });
                            }}
                          >
                            <RefreshCw className="mr-2 h-4 w-4" />
                            Rigenera PDF
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => handleEdit(doc)}>
                            <Pencil className="mr-2 h-4 w-4" />
                            Modifica
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => sendMailto(doc)}>
                            <Mail className="mr-2 h-4 w-4" />
                            Invia via email
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            </div>
          </>
        )}
      </PageContent>
    </PageLayout>
  );
}
