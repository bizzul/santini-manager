import { redirect } from "next/navigation";
import {
  requireServerSiteContext,
  fetchDashboardData,
  fetchSiteVerticalProfile,
  fetchProduzioneDashboardData,
  fetchVenditaDashboardData,
} from "@/lib/server-data";
import { StatTilesV2 } from "@/components/dashboard/v2/stat-tiles-v2";
import { FlussoV2 } from "@/components/dashboard/v2/flusso-v2";
import { flussoOverviewV2, overviewTilesV2 } from "@/lib/ui-v2/dashboard-tiles";
import { fetchMapData } from "@/lib/momentum-data";
import { getUserContext } from "@/lib/auth-utils";
import { canAccessModule, isAdminOrSuperadmin } from "@/lib/permissions";
import { getSiteHighlightCountries } from "@/lib/map-highlight.server";
import { isCampagnaElettorale } from "@/lib/campagna/config";
import { fetchCampagnaDashboardData } from "@/lib/campagna/server-data";
import CampagnaOverview from "@/components/campagna/CampagnaOverview";
import DashboardTabs from "@/components/dashboard/DashboardTabs";
import KPICards from "@/components/dashboard/KPICards";
import ActiveProjectsMapCard from "@/components/dashboard/ActiveProjectsMapCard";
import PipelineChart from "@/components/dashboard/PipelineChart";
import DepartmentWorkloadChart from "@/components/dashboard/DepartmentWorkloadChart";
import LatestNotifications from "@/components/dashboard/LatestNotifications";
import { MagicDashboard3DLauncher } from "@/components/dashboard-3d/MagicDashboard3DLauncher";
import { PageLayout, PageHeader, PageContent } from "@/components/page-layout";
import { getUiV2EnabledForSite } from "@/lib/ui-version-settings.server";
import { DashboardPageV2, DashboardGridV2 } from "@/components/dashboard/v2/dashboard-page-v2";
import { SHOW_MAGIC_DASHBOARD } from "@/lib/feature-visibility";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ domain: string }>;
}) {
  const { domain } = await params;

  try {
    const siteContext = await requireServerSiteContext(domain);
    return {
      title: `${siteContext.siteData?.name || "Site"} - Dashboard`,
    };
  } catch (error) {
    console.log(
      "[Dashboard] generateMetadata failed for domain:",
      domain,
      error
    );
    return {
      title: "Dashboard",
    };
  }
}

export default async function SiteDashboardPage({
  params,
}: {
  params: Promise<{ domain: string }>;
}) {
  const { domain } = await params;
  const siteContext = await requireServerSiteContext(domain);
  const verticalProfile = await fetchSiteVerticalProfile(siteContext.siteId);

  // Check dashboard permission
  const userContext = await getUserContext();
  if (!userContext) {
    redirect("/login");
  }

  if (!isAdminOrSuperadmin(userContext.role)) {
    const hasDashboardAccess = await canAccessModule(
      userContext.userId || userContext.user.id,
      siteContext.siteId,
      "dashboard",
      userContext.role
    );

    if (!hasDashboardAccess) {
      redirect(`/sites/${domain}`);
    }
  }

  // Campaign sites get a dedicated electoral Overview (no business widgets,
  // no DashboardTabs). Business sites keep the industrial dashboard untouched.
  if (isCampagnaElettorale(siteContext.siteData?.site_type)) {
    const campagnaData = await fetchCampagnaDashboardData(siteContext.siteId);
    return (
      <PageLayout>
        <PageHeader
          title="Dashboard - Campagna"
          subtitle="Panoramica CRM, contenuti, eventi e ripartizione territoriale"
        />
        <PageContent>
          <CampagnaOverview data={campagnaData} domain={domain} />
        </PageContent>
      </PageLayout>
    );
  }

  // Fetch real dashboard data
  const dashboardData = await fetchDashboardData(siteContext.siteId);
  const highlightCountries = await getSiteHighlightCountries(siteContext.siteId);
  // Momentum entities (eventi, fornitori, location, offerte) for the map layers.
  const momentumMapData = await fetchMapData(siteContext.siteId);

  // UI v2: stesso contenuto, impianto del mockup 12; sotto, la pagina di oggi.
  if (await getUiV2EnabledForSite(siteContext.siteId)) {
    // Tessere «Da sistemare»: numeri già calcolati per Vendita e Produzione
    // (stesse funzioni, in cache); se non arrivano la tessera non compare.
    const [venditaData, produzioneData] = await Promise.all([
      fetchVenditaDashboardData(siteContext.siteId).catch(() => null),
      fetchProduzioneDashboardData(siteContext.siteId).catch(() => null),
    ]);
    return (
      <>
        <DashboardPageV2
          tabs={<DashboardTabs initialVerticalProfile={verticalProfile} />}
          title={`Dashboard · ${verticalProfile.dashboardTabs.overview}`}
          subtitle="Cosa richiede attenzione oggi e a che punto sono offerte, lavori e fatture."
        >
          <StatTilesV2
            title="Da sistemare"
            tiles={overviewTilesV2(dashboardData, domain, produzioneData, venditaData)}
          />
          <FlussoV2 colonne={flussoOverviewV2(dashboardData, domain, verticalProfile.dashboardTabs.avor)} />
          <ActiveProjectsMapCard
            mapHeightPx={640}
            domain={domain}
            projects={dashboardData.activeProjectLocations}
            highlightCountries={highlightCountries}
            momentumData={momentumMapData}
          />
          <DashboardGridV2>
            <PipelineChart data={dashboardData} />
            <DepartmentWorkloadChart data={dashboardData} />
          </DashboardGridV2>
          <LatestNotifications siteId={siteContext.siteId} />
        </DashboardPageV2>
        {SHOW_MAGIC_DASHBOARD ? (
          <MagicDashboard3DLauncher
            domain={domain}
            siteId={siteContext.siteId}
            userId={userContext.userId || userContext.user.id}
          />
        ) : null}
      </>
    );
  }

  return (
    <PageLayout>
      <DashboardTabs initialVerticalProfile={verticalProfile} />
      <PageHeader
        title={verticalProfile.pageCopy.dashboardOverviewTitle}
        subtitle={verticalProfile.pageCopy.dashboardOverviewSubtitle}
      />
      <PageContent>
        <div className="space-y-6">
          <KPICards data={dashboardData} domain={domain} />
          <ActiveProjectsMapCard
            mapHeightPx={640}
            domain={domain}
            projects={dashboardData.activeProjectLocations}
            highlightCountries={highlightCountries}
            momentumData={momentumMapData}
          />
          <div className="grid gap-4 md:grid-cols-2">
            <PipelineChart data={dashboardData} />
            <DepartmentWorkloadChart data={dashboardData} />
          </div>
          <LatestNotifications siteId={siteContext.siteId} />
        </div>
      </PageContent>
      {SHOW_MAGIC_DASHBOARD ? (
        <MagicDashboard3DLauncher
          domain={domain}
          siteId={siteContext.siteId}
          userId={userContext.userId || userContext.user.id}
        />
      ) : null}
    </PageLayout>
  );
}
