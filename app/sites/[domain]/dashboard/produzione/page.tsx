import { redirect } from "next/navigation";
import {
  requireServerSiteContext,
  fetchProduzioneDashboardData,
  fetchSiteVerticalProfile,
} from "@/lib/server-data";
import { getUserContext } from "@/lib/auth-utils";
import { canAccessModule, isAdminOrSuperadmin } from "@/lib/permissions";
import DashboardTabs from "@/components/dashboard/DashboardTabs";
import {
  ProduzioneCalendarWeeklySummary,
  ProduzioneProductWorkloadChart,
  ProduzioneStatusCards,
} from "@/components/dashboard/produzione";
import { PageLayout, PageHeader, PageContent } from "@/components/page-layout";
import { getUiV2EnabledForSite } from "@/lib/ui-version-settings.server";
import { DashboardPageV2 } from "@/components/dashboard/v2/dashboard-page-v2";
import { StatTilesV2 } from "@/components/dashboard/v2/stat-tiles-v2";
import { produzioneTilesV2 } from "@/lib/ui-v2/dashboard-tiles";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ domain: string }>;
}) {
  const { domain } = await params;

  try {
    const siteContext = await requireServerSiteContext(domain);
    return {
      title: `${siteContext.siteData?.name || "Site"} - Dashboard Produzione`,
    };
  } catch {
    return {
      title: "Dashboard Produzione",
    };
  }
}

export default async function ProduzioneDashboardPage({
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

  // Fetch production dashboard data
  const dashboardData = await fetchProduzioneDashboardData(siteContext.siteId);

  // UI v2: impianto del mockup 14; sotto, la pagina di oggi.
  if (await getUiV2EnabledForSite(siteContext.siteId)) {
    return (
      <DashboardPageV2
        tabs={<DashboardTabs />}
        title={`Dashboard · ${verticalProfile.dashboardTabs.produzione}`}
        subtitle="Carico dei reparti, termini e commesse nei calendari."
      >
        {dashboardData.hasProduzionCategory && dashboardData.kanbanStatus.length > 0 && (
          <StatTilesV2 tiles={produzioneTilesV2(dashboardData, domain)} />
        )}
        <ProduzioneCalendarWeeklySummary
          data={dashboardData.calendarWeeklySummary}
          productCategories={dashboardData.productWorkload}
        />
        {dashboardData.hasProduzionCategory && (
          <ProduzioneProductWorkloadChart data={dashboardData.productWorkload} />
        )}
      </DashboardPageV2>
    );
  }

  return (
    <PageLayout>
      <DashboardTabs />
      <PageHeader
        title={verticalProfile.pageCopy.productionTitle}
        subtitle={verticalProfile.pageCopy.productionSubtitle}
      />
      <PageContent>
        <div className="space-y-6">
          {/* Stato Produzione - solo se c'è la categoria Produzione */}
          {dashboardData.hasProduzionCategory && dashboardData.kanbanStatus.length > 0 && (
            <ProduzioneStatusCards
              data={dashboardData.kanbanStatus}
              domain={domain}
            />
          )}

          {/* Riepilogo calendari (settimana scorsa/corrente/prossima) */}
          <ProduzioneCalendarWeeklySummary
            data={dashboardData.calendarWeeklySummary}
            productCategories={dashboardData.productWorkload}
          />

          {/* Carico per tipologia prodotto */}
          {dashboardData.hasProduzionCategory && (
            <ProduzioneProductWorkloadChart
              data={dashboardData.productWorkload}
            />
          )}
        </div>
      </PageContent>
    </PageLayout>
  );
}
