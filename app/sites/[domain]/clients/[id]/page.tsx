import { notFound, redirect } from "next/navigation";
import { getUserContext } from "@/lib/auth-utils";
import { requireServerSiteContext } from "@/lib/server-data";
import { getUiV2EnabledForSite } from "@/lib/ui-version-settings.server";
import { fetchClientSheet } from "../v2/fetch-client-sheet";
import { ClientSheetV2 } from "../v2/client-sheet-v2";

/**
 * Scheda cliente (UI v2, sola lettura). Stessi controlli della lista clienti;
 * con il flag spento rimanda alla lista, come `clients/edit/[id]`.
 */
export default async function Page({
  params,
}: {
  params: Promise<{ domain: string; id: string }>;
}) {
  const { domain, id } = await params;

  const userContext = await getUserContext();
  if (!userContext) {
    return redirect("/login");
  }

  const { siteId } = await requireServerSiteContext(domain);
  if (!(await getUiV2EnabledForSite(siteId))) {
    redirect(`/sites/${domain}/clients`);
  }

  const clientId = Number.parseInt(id, 10);
  if (!Number.isFinite(clientId)) notFound();

  const data = await fetchClientSheet(siteId, clientId);
  if (!data) notFound();

  return <ClientSheetV2 domain={domain} data={data} />;
}
