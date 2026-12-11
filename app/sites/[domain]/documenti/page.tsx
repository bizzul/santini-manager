import { redirect } from "next/navigation";
import { getUserContext } from "@/lib/auth-utils";
import { requireServerSiteContext } from "@/lib/server-data";
import { getSiteDocumentTemplatesByType } from "@/lib/documenti/get-site-document-template";
import { createClient, createServiceClient } from "@/utils/supabase/server";
import { fetchSiteDocumenti } from "@/lib/documenti/fetch-site-documenti";
import {
  DocumentiPageClient,
  type DocumentoListItem,
  type NewDocumentPrefill,
  type ProjectDocumentPrefill,
} from "./documenti-page-client";
import {
  getVisibleDocumentTypes,
  type AnyDocumentTypeId,
} from "@/lib/documenti/document-types";
import { getUiV2EnabledForSite } from "@/lib/ui-version-settings.server";
import { fetchDocumentiProjects } from "@/lib/documenti/list-v2/documenti-projects.server";
import { isDocumentiLayoutV2ForcedByEnv } from "@/lib/documenti-layout-settings.server";

/** Tipo richiesto da ?genera=: solo tra quelli visibili (i nuovi solo con UI v2). */
function isVisibleDocumentTypeId(value: string, uiV2: boolean): value is AnyDocumentTypeId {
  return getVisibleDocumentTypes({ uiV2 }).some((t) => t.id === value);
}

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ domain: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { domain } = await params;
  const query = (await searchParams) ?? {};

  const userContext = await getUserContext();
  if (!userContext?.user) {
    return redirect("/login");
  }

  const { siteId } = await requireServerSiteContext(domain);
  const supabase = await createClient();
  const serviceClient = createServiceClient();

  const [templatesByType, documentiResult, clientsResult, suppliersResult, offersResult, uiV2Enabled] =
    await Promise.all([
      getSiteDocumentTemplatesByType(siteId),
      fetchSiteDocumenti(serviceClient, siteId).catch((error) => {
        console.warn("Failed to fetch documenti:", error.message);
        return [];
      }),
      supabase
        .from("Client")
        .select(
          "id, businessName, individualFirstName, individualLastName, individualTitle, address, city, zipCode, email, contactPeople",
        )
        .eq("site_id", siteId)
        .order("businessName", { ascending: true }),
      supabase
        .from("Supplier")
        .select("id, name, address, cap, location, email, contact")
        .eq("site_id", siteId)
        .order("name", { ascending: true }),
      supabase
        .from("Task")
        .select(
          "id, unique_code, name, clientId, clients:clientId(id, businessName, individualFirstName, individualLastName)",
        )
        .eq("site_id", siteId)
        .eq("task_type", "OFFERTA")
        .eq("archived", false)
        .order("created_at", { ascending: false }),
      getUiV2EnabledForSite(siteId),
    ]);

  const offers = (offersResult.data ?? []).map((offer) => {
    const client = offer.clients as {
      id?: number;
      businessName?: string | null;
      individualFirstName?: string | null;
      individualLastName?: string | null;
    } | null;
    const clientName = client
      ? client.businessName?.trim() ||
        `${client.individualFirstName ?? ""} ${client.individualLastName ?? ""}`.trim() ||
        null
      : null;

    return {
      id: offer.id as number,
      unique_code: offer.unique_code as string,
      name: offer.name as string,
      clientId: offer.clientId as number | null,
      clientName,
      label: `${offer.unique_code}${clientName ? ` - ${clientName}` : ""}`,
    };
  });

  // Solo con UI v2: progetti collegati per la colonna «Progetto» dell'elenco.
  const documentiProjects = uiV2Enabled
    ? await fetchDocumentiProjects(
        supabase,
        siteId,
        (documentiResult as Array<{ task_id?: number | null }>)
          .map((d) => d.task_id)
          .filter((id): id is number => typeof id === "number"),
      ).catch(() => ({}))
    : undefined;

  // Generatore aperto dalla scheda progetto (UI v2): ?genera=TIPO&progetto=ID&cliente=ID
  const generaParam = typeof query.genera === "string" ? query.genera : null;
  const progettoParam = typeof query.progetto === "string" ? Number(query.progetto) : NaN;
  const clienteParam = typeof query.cliente === "string" ? Number(query.cliente) : NaN;
  let projectPrefill: ProjectDocumentPrefill | null = null;
  if (generaParam && isVisibleDocumentTypeId(generaParam, uiV2Enabled) && Number.isFinite(progettoParam)) {
    const { data: project } = await supabase
      .from("Task")
      .select("id, unique_code, name, clientId")
      .eq("site_id", siteId)
      .eq("id", progettoParam)
      .maybeSingle();
    if (project) {
      projectPrefill = {
        tipoDocumento: generaParam,
        taskId: project.id as number,
        unique_code: (project.unique_code as string | null) ?? "",
        name: (project.name as string | null) ?? "",
        clientId: Number.isFinite(clienteParam)
          ? clienteParam
          : ((project.clientId as number | null) ?? null),
      };
    }
  }

  // Strada unica della nuova offerta (UI v2): ?genera=OFFERTA[&cliente=ID]
  // dal Kanban Offerte o dalla scheda cliente; la card nasce al salvataggio.
  let newPrefill: NewDocumentPrefill | null = null;
  if (
    uiV2Enabled &&
    !projectPrefill &&
    generaParam &&
    !Number.isFinite(progettoParam) &&
    isVisibleDocumentTypeId(generaParam, uiV2Enabled)
  ) {
    newPrefill = { tipoDocumento: generaParam, clientId: Number.isFinite(clienteParam) ? clienteParam : null };
  }

  return (
    <DocumentiPageClient
      projectPrefill={projectPrefill}
      newPrefill={newPrefill}
      domain={domain}
      siteId={siteId}
      templatesByType={templatesByType}
      documenti={documentiResult as DocumentoListItem[]}
      clients={clientsResult.data ?? []}
      suppliers={suppliersResult.data ?? []}
      offers={offers}
      uiV2Enabled={uiV2Enabled}
      documentiProjects={documentiProjects}
      pdfSoloAnteprima={uiV2Enabled && isDocumentiLayoutV2ForcedByEnv()}
    />
  );
}

