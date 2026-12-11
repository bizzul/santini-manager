import React from "react";
import { redirect } from "next/navigation";
import { getUserContext } from "@/lib/auth-utils";
import {
  requireServerSiteContext,
  fetchCollaborators,
} from "@/lib/server-data";
import { CollaboratorsPageClient } from "./collaborators-page-client";
import { checkIsAdmin, getAssistantCollaboratorProfiles } from "./actions";
import { PageLayout, PageHeader, PageContent } from "@/components/page-layout";
import { getUiV2EnabledForSite } from "@/lib/ui-version-settings.server";
import { CollaboratorsListV2 } from "./v2/collaborators-list-v2";

export default async function Page({
  params,
}: {
  params: Promise<{ domain: string }>;
}) {
  const { domain } = await params;

  // Authentication
  const userContext = await getUserContext();
  if (!userContext?.user) {
    return redirect("/login");
  }

  // Get site context (required)
  const { siteId } = await requireServerSiteContext(domain);

  // Check if user is admin for this site
  const isAdmin = await checkIsAdmin(siteId);

  // Get current user's role for permission checks
  const currentUserRole = userContext.role;

  // Fetch collaborators
  const collaborators = await fetchCollaborators(siteId);
  const assistantProfiles = await getAssistantCollaboratorProfiles(siteId);

  // UI v2: lista nuova solo con il flag acceso; sotto, la pagina di oggi invariata.
  if (await getUiV2EnabledForSite(siteId)) {
    return (
      <CollaboratorsListV2
        data={collaborators}
        domain={domain}
        siteId={siteId}
        isAdmin={isAdmin}
        currentUserRole={currentUserRole}
        agentProfiles={assistantProfiles}
      />
    );
  }

  return (
    <PageLayout>
      <PageHeader
        title="Collaboratori"
        subtitle={
          isAdmin
            ? "Gestisci i collaboratori collegati a questo sito"
            : "Visualizza i collaboratori collegati a questo sito"
        }
      />
      <PageContent>
        <CollaboratorsPageClient
          data={collaborators}
          domain={domain}
          siteId={siteId}
          isAdmin={isAdmin}
          currentUserRole={currentUserRole}
          agentProfiles={assistantProfiles}
        />
      </PageContent>
    </PageLayout>
  );
}
