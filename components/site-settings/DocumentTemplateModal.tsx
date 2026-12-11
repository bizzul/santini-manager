"use client";

import React, { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Loader2, Paperclip, Sparkles, Upload, X } from "lucide-react";
import { toast } from "@/lib/toast";
import type {
  DocumentTemplateConfig,
  LetterheadBasePdf,
  TestiDocumentiTemplate,
  TestiDocumentoTipo,
} from "@/lib/documenti/template-types";
import {
  DEFAULT_OPENING_TEXT,
  DEFAULT_SIGNATURE_TEXTS,
} from "@/lib/documenti/layout-v2/model";
import type { TemplateStructureMap } from "@/lib/documenti/template-structure-types";
import type { Template } from "@pdfme/common";
import {
  buildTemplateFromCatalog,
  getSiteLayoutPresetForDocumentType,
  presetLabel,
  variantFromPreset,
} from "@/lib/documenti/letterhead-field-catalog";
import {
  DOCUMENT_TYPES,
  getVisibleDocumentTypes,
  type DocumentTypeId,
} from "@/lib/documenti/document-types";
import {
  getDocumentTypeTemplateEntry,
  isDocumentTypeTemplateConfigured,
  listConfiguredDocumentTypes,
  mergeDocumentTypeTemplateEntry,
} from "@/lib/documenti/document-type-template";
import {
  A4_TWO_SHEETS_WIDTH_CSS,
} from "@/lib/documenti/page-format";
import { createClient } from "@/utils/supabase/client";
import {
  validateDocumentAttachment,
  DOCUMENT_ATTACHMENT_MAX_SIZE_BYTES,
} from "@/lib/documenti/attachment-validation";

const LetterheadDesignerGuided = dynamic(
  () =>
    import("@/components/document-template/letterhead-designer-guided").then(
      (m) => m.LetterheadDesignerGuided,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="flex justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    ),
  },
);

interface DocumentTemplateModalProps {
  subdomain: string;
  siteId: string;
  trigger: React.ReactNode;
}

const emptyConfig = (): DocumentTemplateConfig => ({
  mittente: {
    ragioneSociale: "",
    via: "",
    cap: "",
    citta: "",
    iva: "",
  },
  banca: { nome: "", iban: "" },
  condizioniDefault: [],
  termineFornituraDefault: null,
  templateModelText: null,
  referenceDocument: null,
  structureMap: null,
  structureAnalyzedAt: null,
});

/** Campi dei testi personalizzabili dell'impaginazione v2 (solo con UI v2). */
const TESTI_TIPI: Array<{ tipo: "OFFERTA" | "CONFERMA"; label: string }> = [
  { tipo: "OFFERTA", label: "Offerta" },
  { tipo: "CONFERMA", label: "Conferma d'ordine" },
];

const TESTI_FATTURE: Array<{ tipo: "FATTURA_ACCONTO" | "FATTURA_FINALE"; label: string }> = [
  { tipo: "FATTURA_ACCONTO", label: "Fattura d'acconto" },
  { tipo: "FATTURA_FINALE", label: "Fattura finale" },
];

const PLACEHOLDER_GUIDE = `Esempio placeholder:
{{mittente.ragioneSociale}}
{{destinatario.nome}}
{{oggetto}}
{{corpo}}
{{righe}}
{{totale}}`;

export default function DocumentTemplateModal({
  subdomain,
  siteId,
  trigger,
}: DocumentTemplateModalProps) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [uploadingRef, setUploadingRef] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingLetterhead, setUploadingLetterhead] = useState(false);
  const [activeDocType, setActiveDocType] = useState<DocumentTypeId>("OFFERTA");
  const [activeTab, setActiveTab] = useState("letterhead");
  const [config, setConfig] = useState<DocumentTemplateConfig>(emptyConfig());
  const [condizioniText, setCondizioniText] = useState("");
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [structurePreview, setStructurePreview] =
    useState<TemplateStructureMap | null>(null);
  // UI v2 dello spazio (letto dall'API): solo allora si mostrano telefono,
  // e-mail e sito, usati dall'impaginazione PDF v2.
  const [showUiV2Fields, setShowUiV2Fields] = useState(false);

  useEffect(() => {
    if (open) loadConfig();
  }, [open, subdomain]);

  const loadConfig = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/sites/${subdomain}/document-template`);
      const data = await res.json();
      if (res.ok) {
        const cfg = { ...emptyConfig(), ...data.config };
        if (!cfg.mittente.ragioneSociale.trim() && data.siteName) {
          cfg.mittente.ragioneSociale = data.siteName;
        }
        if (!cfg.mittente.ragioneSociale.trim() && data.resolvedMittente?.ragioneSociale) {
          cfg.mittente.ragioneSociale = data.resolvedMittente.ragioneSociale;
        }
        setConfig(cfg);
        setCondizioniText((cfg.condizioniDefault ?? []).join("\n"));
        setLogoUrl(cfg.logoUrl ?? data.logoUrl ?? null);
        setStructurePreview(cfg.structureMap ?? null);
        setShowUiV2Fields(data.uiV2Enabled === true);
      }
    } catch {
      toast.error("Errore nel caricamento del template");
    } finally {
      setLoading(false);
    }
  };

  const layoutPreset = useMemo(
    () => getSiteLayoutPresetForDocumentType(subdomain, activeDocType),
    [subdomain, activeDocType],
  );

  const activeTypeEntry = useMemo(
    () => getDocumentTypeTemplateEntry(config, activeDocType),
    [config, activeDocType],
  );

  const activeLetterhead = activeTypeEntry?.letterheadBasePdf ?? null;
  const activePdfmeTemplate = activeTypeEntry?.pdfmeTemplate ?? null;

  const configuredTypes = useMemo(
    () => listConfiguredDocumentTypes(config),
    [config],
  );

  const buildPayload = (): DocumentTemplateConfig => ({
    ...config,
    condizioniDefault: condizioniText
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean),
  });

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch(`/api/sites/${subdomain}/document-template`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ config: buildPayload() }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error);
      }
      toast.success("Template documenti salvato");
      setOpen(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Errore nel salvataggio");
    } finally {
      setSaving(false);
    }
  };

  const uploadReferenceDocument = async (file: File) => {
    const validation = validateDocumentAttachment({
      name: file.name,
      size: file.size,
      type: file.type,
    });
    if (!validation.valid) {
      toast.error(validation.message);
      return;
    }

    setUploadingRef(true);
    try {
      const supabase = createClient();
      const ext = file.name.split(".").pop();
      const safeName = file.name
        .replace(/\.[^/.]+$/, "")
        .replace(/[^a-zA-Z0-9-_]/g, "_")
        .substring(0, 40);
      const fileName = `reference-${safeName}-${Date.now()}.${ext}`;
      const filePath = `${siteId}/documenti/template/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from("documents")
        .upload(filePath, file, { upsert: true });

      if (uploadError) throw uploadError;

      const {
        data: { publicUrl },
      } = supabase.storage.from("documents").getPublicUrl(filePath);

      setConfig((prev) => ({
        ...prev,
        referenceDocument: {
          name: file.name,
          url: publicUrl,
          storagePath: filePath,
          mimeType: file.type,
          size: file.size,
        },
        structureMap: null,
        structureAnalyzedAt: null,
      }));
      setStructurePreview(null);
      toast.success("Documento di riferimento caricato");
    } catch {
      toast.error("Errore nel caricamento del documento");
    } finally {
      setUploadingRef(false);
    }
  };

  const uploadLogo = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      toast.error("Il logo deve essere un'immagine (JPEG, PNG, WebP)");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Logo troppo grande (max 5 MB)");
      return;
    }

    setUploadingLogo(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch(
        `/api/sites/${subdomain}/document-template/logo`,
        { method: "POST", body: formData },
      );
      const data = (await res.json()) as {
        url?: string;
        storagePath?: string;
        error?: string;
      };

      if (!res.ok || !data.url) {
        throw new Error(data.error ?? "Caricamento fallito");
      }

      setConfig((prev) => ({
        ...prev,
        logoPath: data.storagePath ?? null,
        logoUrl: data.url,
      }));
      setLogoUrl(data.url);
      toast.success("Logo caricato");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Errore nel caricamento del logo",
      );
    } finally {
      setUploadingLogo(false);
    }
  };

  const uploadLetterhead = async (file: File) => {
    setUploadingLetterhead(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("docType", activeDocType);

      const res = await fetch(
        `/api/sites/${subdomain}/document-template/letterhead`,
        { method: "POST", body: formData },
      );
      const data = (await res.json()) as LetterheadBasePdf & { error?: string };

      if (!res.ok || !data.url) {
        throw new Error(data.error ?? "Caricamento fallito");
      }

      const letterhead: LetterheadBasePdf = {
        url: data.url,
        storagePath: data.storagePath,
        mimeType: data.mimeType,
        pages: data.pages,
        width: data.width,
        height: data.height,
      };

      const pdfmeTemplate = buildTemplateFromCatalog(
        data.url,
        variantFromPreset(layoutPreset),
        layoutPreset,
      );

      setConfig((prev) =>
        mergeDocumentTypeTemplateEntry(prev, activeDocType, {
          letterheadBasePdf: letterhead,
          pdfmeTemplate,
          letterheadLayoutPreset: layoutPreset,
        }),
      );
      toast.success(`Modello carta intestata caricato per ${DOCUMENT_TYPES.find((t) => t.id === activeDocType)?.label ?? activeDocType}`);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Errore nel caricamento del modello",
      );
    } finally {
      setUploadingLetterhead(false);
    }
  };

  const handlePdfmeTemplateChange = (updated: Template) => {
    setConfig((prev) =>
      mergeDocumentTypeTemplateEntry(prev, activeDocType, {
        pdfmeTemplate: updated,
        letterheadLayoutPreset: layoutPreset,
        letterheadBasePdf:
          getDocumentTypeTemplateEntry(prev, activeDocType)?.letterheadBasePdf ??
          prev.letterheadBasePdf ??
          null,
      }),
    );
  };

  const resetPdfmeTemplate = () => {
    const url = activeLetterhead?.url;
    if (!url) return;
    setConfig((prev) =>
      mergeDocumentTypeTemplateEntry(prev, activeDocType, {
        pdfmeTemplate: buildTemplateFromCatalog(
          url,
          variantFromPreset(layoutPreset),
          layoutPreset,
        ),
        letterheadLayoutPreset: layoutPreset,
        letterheadBasePdf: activeLetterhead,
      }),
    );
    toast.success("Campi reimpostati al layout predefinito");
  };

  const templateVariant = variantFromPreset(layoutPreset);

  const handleAnalyze = async () => {
    setAnalyzing(true);
    try {
      await fetch(`/api/sites/${subdomain}/document-template`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ config: buildPayload() }),
      });

      const res = await fetch(
        `/api/sites/${subdomain}/document-template/analyze`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ docType: activeDocType }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message ?? data.error ?? "Analisi fallita");
      }
      setStructurePreview(data.structureMap);
      setConfig((prev) => {
        const next: DocumentTemplateConfig = {
          ...prev,
          structureMap: data.structureMap,
          structureAnalyzedAt: data.analyzedAt,
        };
        if (data.pdfmeTemplate) {
          return mergeDocumentTypeTemplateEntry(next, activeDocType, {
            pdfmeTemplate: data.pdfmeTemplate,
            letterheadLayoutPreset:
              data.letterheadLayoutPreset ?? layoutPreset,
            letterheadBasePdf:
              getDocumentTypeTemplateEntry(prev, activeDocType)
                ?.letterheadBasePdf ?? prev.letterheadBasePdf ?? null,
          });
        }
        return next;
      });
      if (data.layoutApplied) {
        setActiveTab("letterhead");
        toast.success(
          "Campi posizionati automaticamente dal documento di riferimento",
        );
      } else if (data.layoutSkippedReason) {
        toast.warning(String(data.layoutSkippedReason));
        toast.success("Struttura documento analizzata");
      } else {
        toast.success("Modello analizzato con AI");
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Errore nell'analisi");
    } finally {
      setAnalyzing(false);
    }
  };

  const m = config.mittente ?? {};
  const b = config.banca ?? {};

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent
        className="flex h-[95vh] max-h-[95vh] flex-col overflow-hidden p-6"
        style={{
          width: A4_TWO_SHEETS_WIDTH_CSS,
          maxWidth: A4_TWO_SHEETS_WIDTH_CSS,
        }}
      >
        <DialogHeader className="shrink-0">
          <DialogTitle>Carta intestata documenti</DialogTitle>
          <DialogDescription>
            Configura mittente, IVA, IBAN e un modello carta intestata per ogni
            tipologia di documento (offerta, conferma, fattura, lettera, ecc.).
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-8 w-8 animate-spin" />
          </div>
        ) : (
          <Tabs
            value={activeTab}
            onValueChange={setActiveTab}
            className="flex min-h-0 flex-1 flex-col py-2"
          >
            <TabsList className="grid w-full shrink-0 grid-cols-3">
              <TabsTrigger value="letterhead">Carta intestata</TabsTrigger>
              <TabsTrigger value="company">Dati azienda</TabsTrigger>
              <TabsTrigger value="advanced">Avanzate</TabsTrigger>
            </TabsList>

            <TabsContent
              value="letterhead"
              className="mt-4 min-h-0 flex-1 overflow-hidden data-[state=inactive]:hidden"
            >
              <LetterheadDesignerGuided
                template={
                  activePdfmeTemplate ?? {
                    basePdf: activeLetterhead?.url ?? "",
                    schemas: [{}],
                  }
                }
                variant={templateVariant}
                preset={layoutPreset}
                onChange={handlePdfmeTemplateChange}
                toolbar={
                    <div className="space-y-3 rounded-lg border p-3">
                    <Label className="text-sm">Modello carta intestata</Label>
                    <p className="text-xs text-muted-foreground">
                      Carica il PDF del cliente. Logo e dati azienda sono già
                      nella carta intestata.
                    </p>
                    <div className="space-y-2">
                      <Label className="text-sm">Tipo documento</Label>
                      <select
                        className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                        value={activeDocType}
                        onChange={(e) =>
                          setActiveDocType(e.target.value as DocumentTypeId)
                        }
                      >
                        {getVisibleDocumentTypes({ uiV2: showUiV2Fields, letterhead: true }).map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.label}
                            {isDocumentTypeTemplateConfigured(config, t.id as DocumentTypeId)
                              ? " ✓"
                              : ""}
                          </option>
                        ))}
                      </select>
                      <p className="text-[10px] text-muted-foreground">
                        Layout di partenza: {presetLabel(layoutPreset)}.{" "}
                        {configuredTypes.length > 0
                          ? `${configuredTypes.length} tipi configurati.`
                          : "Nessun tipo configurato ancora."}
                      </p>
                    </div>
                    <div className="flex flex-col gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={uploadingLetterhead}
                        onClick={() => {
                          const input = document.createElement("input");
                          input.type = "file";
                          input.accept =
                            "application/pdf,image/jpeg,image/png,image/webp";
                          input.onchange = () => {
                            const file = input.files?.[0];
                            if (file) void uploadLetterhead(file);
                          };
                          input.click();
                        }}
                      >
                        {uploadingLetterhead ? (
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        ) : (
                          <Upload className="mr-2 h-4 w-4" />
                        )}
                        Carica modello
                      </Button>
                      {activeLetterhead ? (
                        <>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="justify-start px-0"
                            onClick={resetPdfmeTemplate}
                          >
                            Reimposta campi
                          </Button>
                          <p className="text-xs text-muted-foreground">
                            Modello caricato
                            {activeLetterhead.width
                              ? ` (${activeLetterhead.width}×${activeLetterhead.height} mm)`
                              : ""}
                          </p>
                        </>
                      ) : null}
                    </div>
                  </div>
                }
                emptyPreview={
                  <div className="flex h-full min-h-[480px] flex-col items-center justify-center gap-2 p-8 text-center text-sm text-muted-foreground">
                    <Upload className="h-10 w-10 opacity-40" />
                    <p>
                      Carica un PDF o un&apos;immagine per iniziare a
                      posizionare i campi standard.
                    </p>
                  </div>
                }
              />
            </TabsContent>

            <TabsContent
              value="company"
              className="mt-4 max-h-[calc(92vh-12rem)] space-y-4 overflow-y-auto data-[state=inactive]:hidden"
            >
              <div className="space-y-2">
                <Label>Logo aziendale</Label>
                <div className="flex items-center gap-3">
                  {logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={logoUrl}
                      alt="Logo"
                      className="h-12 w-auto rounded border object-contain"
                    />
                  ) : (
                    <span className="text-sm text-muted-foreground">
                      Nessun logo
                    </span>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={uploadingLogo}
                    onClick={() => {
                      const input = document.createElement("input");
                      input.type = "file";
                      input.accept = "image/jpeg,image/png,image/webp";
                      input.onchange = () => {
                        const file = input.files?.[0];
                        if (file) void uploadLogo(file);
                      };
                      input.click();
                    }}
                  >
                    {uploadingLogo ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Upload className="mr-2 h-4 w-4" />
                    )}
                    Carica logo
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Usato per fallback e anteprima HTML. Con carta intestata PDF
                  il logo è già nello sfondo.
                </p>
              </div>

              <div className="space-y-2">
                <Label>Ragione sociale</Label>
                <Input
                  value={m.ragioneSociale ?? ""}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      mittente: { ...m, ragioneSociale: e.target.value },
                    })
                  }
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2 space-y-2">
                  <Label>Via</Label>
                  <Input
                    value={m.via ?? ""}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        mittente: { ...m, via: e.target.value },
                      })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label>CAP</Label>
                  <Input
                    value={m.cap ?? ""}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        mittente: { ...m, cap: e.target.value },
                      })
                    }
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Città</Label>
                  <Input
                    value={m.citta ?? ""}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        mittente: { ...m, citta: e.target.value },
                      })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label>IVA / IDI</Label>
                  <Input
                    value={m.iva ?? ""}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        mittente: { ...m, iva: e.target.value },
                      })
                    }
                  />
                </div>
              </div>
              {showUiV2Fields ? (
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-2">
                    <Label htmlFor="mittente-telefono">Telefono</Label>
                    <Input
                      id="mittente-telefono"
                      type="tel"
                      value={m.telefono ?? ""}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          mittente: { ...m, telefono: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="mittente-email">E-mail</Label>
                    <Input
                      id="mittente-email"
                      type="email"
                      value={m.email ?? ""}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          mittente: { ...m, email: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="mittente-sito">Sito web</Label>
                    <Input
                      id="mittente-sito"
                      value={m.sito ?? ""}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          mittente: { ...m, sito: e.target.value },
                        })
                      }
                    />
                  </div>
                </div>
              ) : null}
              <div className="space-y-2">
                <Label>Banca</Label>
                <Input
                  value={b.nome ?? ""}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      banca: { ...b, nome: e.target.value },
                    })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>IBAN</Label>
                <Input
                  value={b.iban ?? ""}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      banca: { ...b, iban: e.target.value },
                    })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>Condizioni di pagamento predefinite (una per riga)</Label>
                <Textarea
                  rows={3}
                  value={condizioniText}
                  onChange={(e) => setCondizioniText(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>Termine di fornitura predefinito</Label>
                <Input
                  value={config.termineFornituraDefault ?? ""}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      termineFornituraDefault: e.target.value || null,
                    })
                  }
                />
              </div>
              {showUiV2Fields ? (
                <TestiDocumentiFields
                  value={config.testiDocumenti}
                  onChange={(testiDocumenti) => setConfig({ ...config, testiDocumenti })}
                />
              ) : null}
            </TabsContent>

            <TabsContent
              value="advanced"
              className="mt-4 max-h-[calc(92vh-12rem)] space-y-4 overflow-y-auto data-[state=inactive]:hidden"
            >
              <div className="space-y-2 rounded-lg border p-4">
                <Label>Modello carta intestata (testo con placeholder)</Label>
                <p className="text-xs text-muted-foreground">
                  Solo per generazione AI contenuti (legacy). Con overlay PDF
                  non influisce sul layout.
                </p>
                <p className="text-xs text-muted-foreground">{PLACEHOLDER_GUIDE}</p>
                <Textarea
                  rows={8}
                  placeholder={PLACEHOLDER_GUIDE}
                  value={config.templateModelText ?? ""}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      templateModelText: e.target.value || null,
                    })
                  }
                />
              </div>

              <div className="space-y-2 rounded-lg border p-4">
                <Label>Documento di riferimento (PDF, Word, Excel)</Label>
                <p className="text-xs text-muted-foreground">
                  Max {DOCUMENT_ATTACHMENT_MAX_SIZE_BYTES / 1024 / 1024} MB.
                  Carica un documento già compilato (es. conferma/offerta): l&apos;AI
                  rileva dove sono i campi e li posiziona automaticamente nel tab
                  Carta intestata (serve il PDF sfondo già caricato).
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={uploadingRef}
                    onClick={() => {
                      const input = document.createElement("input");
                      input.type = "file";
                      input.accept =
                        ".pdf,.doc,.docx,.xls,.xlsx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
                      input.onchange = () => {
                        const file = input.files?.[0];
                        if (file) void uploadReferenceDocument(file);
                      };
                      input.click();
                    }}
                  >
                    {uploadingRef ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Paperclip className="mr-2 h-4 w-4" />
                    )}
                    Carica documento
                  </Button>
                  {config.referenceDocument ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setConfig((prev) => ({
                          ...prev,
                          referenceDocument: null,
                          structureMap: null,
                          structureAnalyzedAt: null,
                        }));
                        setStructurePreview(null);
                      }}
                    >
                      <X className="mr-2 h-4 w-4" />
                      Rimuovi
                    </Button>
                  ) : null}
                </div>
                {config.referenceDocument ? (
                  <p className="text-sm">{config.referenceDocument.name}</p>
                ) : null}
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={
                    analyzing ||
                    (!config.referenceDocument && !config.templateModelText)
                  }
                  onClick={() => void handleAnalyze()}
                >
                  {analyzing ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="mr-2 h-4 w-4" />
                  )}
                  Analizza modello con AI
                </Button>
                {structurePreview?.sections?.length ? (
                  <div className="mt-2 rounded border bg-muted/30 p-3 text-sm">
                    <p className="mb-2 font-medium">Struttura rilevata</p>
                    <ul className="space-y-1 text-muted-foreground">
                      {[...structurePreview.sections]
                        .sort((a, b) => a.order - b.order)
                        .map((s) => (
                          <li key={s.id}>
                            {s.order}. {s.label} ({s.fields.length} campi)
                          </li>
                        ))}
                    </ul>
                    {config.structureAnalyzedAt ? (
                      <p className="mt-2 text-xs">
                        Analizzato:{" "}
                        {new Date(config.structureAnalyzedAt).toLocaleString(
                          "it-CH",
                        )}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </TabsContent>
          </Tabs>
        )}

        <DialogFooter className="shrink-0">
          <Button variant="outline" onClick={() => setOpen(false)}>
            Annulla
          </Button>
          <Button onClick={handleSave} disabled={saving || loading}>
            {saving ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Salvataggio...
              </>
            ) : (
              "Salva"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Testi di offerta e conferma nell'impaginazione v2. Un campo vuoto lascia il
 * testo predefinito, mostrato come suggerimento.
 */
function TestiDocumentiFields({
  value,
  onChange,
}: {
  value: TestiDocumentiTemplate | undefined;
  onChange: (next: TestiDocumentiTemplate) => void;
}) {
  const testi = value ?? {};
  const setTipo = (
    tipo: "OFFERTA" | "CONFERMA" | "FATTURA_ACCONTO" | "FATTURA_FINALE",
    key: keyof TestiDocumentoTipo,
    text: string,
  ) =>
    onChange({ ...testi, [tipo]: { ...(testi[tipo] ?? {}), [key]: text } });

  return (
    <div className="space-y-4 rounded-lg border p-4">
      <div className="space-y-1">
        <p className="text-sm font-medium">Testi dei documenti</p>
        <p className="text-sm text-muted-foreground">
          Valgono per la nuova impaginazione dei PDF. Un campo vuoto usa il testo predefinito.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="testi-saluti">Saluti</Label>
          <Input
            id="testi-saluti"
            placeholder={DEFAULT_SIGNATURE_TEXTS.saluti}
            value={testi.saluti ?? ""}
            onChange={(e) => onChange({ ...testi, saluti: e.target.value })}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="testi-firmatario">Nome di chi firma</Label>
          <Input
            id="testi-firmatario"
            placeholder="Es. Paola Medici, ufficio tecnico"
            value={testi.firmatario ?? ""}
            onChange={(e) => onChange({ ...testi, firmatario: e.target.value })}
          />
        </div>
      </div>
      {TESTI_TIPI.map(({ tipo, label }) => {
        const t = testi[tipo] ?? {};
        const id = tipo.toLowerCase();
        return (
          <fieldset key={tipo} className="space-y-3">
            <legend className="text-sm font-medium">{label}</legend>
            <div className="space-y-2">
              <Label htmlFor={`testi-${id}-apertura`}>Testo d&apos;apertura</Label>
              <Textarea
                id={`testi-${id}-apertura`}
                rows={3}
                placeholder={DEFAULT_OPENING_TEXT[tipo]}
                value={t.apertura ?? ""}
                onChange={(e) => setTipo(tipo, "apertura", e.target.value)}
              />
            </div>
            {tipo === "OFFERTA" ? (
              <div className="space-y-2">
                <Label htmlFor="testi-offerta-validita">Validità dell&apos;offerta</Label>
                <Input
                  id="testi-offerta-validita"
                  placeholder="Es. 30 giorni dalla data dell'offerta. Vuoto: non si stampa."
                  value={t.validita ?? ""}
                  onChange={(e) => setTipo(tipo, "validita", e.target.value)}
                />
              </div>
            ) : null}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor={`testi-${id}-accettazione`}>Titolo dell&apos;accettazione</Label>
                <Input
                  id={`testi-${id}-accettazione`}
                  placeholder={DEFAULT_SIGNATURE_TEXTS[tipo].accettazione}
                  value={t.accettazione ?? ""}
                  onChange={(e) => setTipo(tipo, "accettazione", e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor={`testi-${id}-nota`}>Frase sotto l&apos;accettazione</Label>
                <Input
                  id={`testi-${id}-nota`}
                  placeholder={DEFAULT_SIGNATURE_TEXTS[tipo].notaAccettazione ?? "Nessuna"}
                  value={t.notaAccettazione ?? ""}
                  onChange={(e) => setTipo(tipo, "notaAccettazione", e.target.value)}
                />
              </div>
            </div>
          </fieldset>
        );
      })}
      {TESTI_FATTURE.map(({ tipo, label }) => {
        const t = testi[tipo] ?? {};
        const id = tipo.toLowerCase().replace("_", "-");
        return (
          <fieldset key={tipo} className="space-y-3">
            <legend className="text-sm font-medium">{label}</legend>
            <div className="space-y-2">
              <Label htmlFor={`testi-${id}-apertura`}>Testo d&apos;apertura</Label>
              <Textarea
                id={`testi-${id}-apertura`}
                rows={3}
                placeholder="Vuoto: testo predefinito con numero e data della conferma d'ordine."
                value={t.apertura ?? ""}
                onChange={(e) => setTipo(tipo, "apertura", e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`testi-${id}-chiusura`}>Frase di chiusura (sopra la polizza QR)</Label>
              <Input
                id={`testi-${id}-chiusura`}
                placeholder="Vuoto: «Grazie per la fiducia.» e il telefono della ditta."
                value={t.chiusura ?? ""}
                onChange={(e) => setTipo(tipo, "chiusura", e.target.value)}
              />
            </div>
          </fieldset>
        );
      })}
    </div>
  );
}
