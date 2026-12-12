import { redirect } from "next/navigation";
import {
  requireServerSiteContext,
  fetchVenditaDashboardData,
  fetchSiteVerticalProfile,
} from "@/lib/server-data";
import { getUserContext } from "@/lib/auth-utils";
import { canAccessModule, isAdminOrSuperadmin } from "@/lib/permissions";
import DashboardTabs from "@/components/dashboard/DashboardTabs";
import OfferStatusCards from "@/components/dashboard/vendita/OfferStatusCards";
import CategorieOfferteChart from "@/components/dashboard/vendita/CategorieOfferteChart";
import PipelineTrendChart from "@/components/dashboard/vendita/PipelineTrendChart";
import AlertOfferte from "@/components/dashboard/vendita/AlertOfferte";
import { PageLayout, PageHeader, PageContent } from "@/components/page-layout";
import { getUiV2EnabledForSite } from "@/lib/ui-version-settings.server";
import { DashboardPageV2, DashboardGridV2 } from "@/components/dashboard/v2/dashboard-page-v2";
import { StatTilesV2 } from "@/components/dashboard/v2/stat-tiles-v2";
import { venditaTilesV2 } from "@/lib/ui-v2/dashboard-tiles";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ domain: string }>;
}) {
  const { domain } = await params;

  try {
    const siteContext = await requireServerSiteContext(domain);
    return {
      title: `${siteContext.siteData?.name || "Site"} - Dashboard Vendita`,
    };
  } catch (error) {
    console.log(
      "[Dashboard Vendita] generateMetadata failed for domain:",
      domain,
      error
    );
    return {
      title: "Dashboard Vendita",
    };
  }
}

export default async function VenditaDashboardPage({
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

  // Fetch real dashboard data
  const dashboardData = await fetchVenditaDashboardData(siteContext.siteId);

  // UI v2: impianto del mockup 13; sotto, la pagina di oggi.
  if (await getUiV2EnabledForSite(siteContext.siteId)) {
    return (
      <DashboardPageV2
        tabs={<DashboardTabs />}
        title={`Dashboard · ${verticalProfile.dashboardTabs.vendita}`}
        subtitle="Stato delle offerte, andamento e ricontatti da fare."
      >
        <StatTilesV2 tiles={venditaTilesV2(dashboardData, domain)} />
        <DashboardGridV2>
          <CategorieOfferteChart data={dashboardData.categoriesData} />
          <PipelineTrendChart data={dashboardData.pipelineTrend} />
        </DashboardGridV2>
        <AlertOfferte data={dashboardData.alerts} />
      </DashboardPageV2>
    );
  }

  return (
    <PageLayout>
      <DashboardTabs />
      <PageHeader
        title={verticalProfile.pageCopy.salesTitle}
        subtitle={verticalProfile.pageCopy.salesSubtitle}
      />
      <PageContent>
        <div className="space-y-6">
          {/* Stato Offerte Section */}
          <OfferStatusCards
            data={dashboardData.offerStatus}
            kanbanIdentifier={dashboardData.offerKanbanIdentifier}
            domain={domain}
          />

          {/* Charts Row: Categorie Offerte + Pipeline & Trend Offerte */}
          <div className="grid gap-4 md:grid-cols-2">
            <CategorieOfferteChart data={dashboardData.categoriesData} />
            <PipelineTrendChart data={dashboardData.pipelineTrend} />
          </div>

          {/* Alert Offerte */}
          <AlertOfferte data={dashboardData.alerts} />
        </div>
      </PageContent>
    </PageLayout>
  );
}
