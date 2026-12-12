import { redirect } from "next/navigation";
import {
  requireServerSiteContext,
  fetchFatturazioneDashboardData,
  FatturazionePeriod,
} from "@/lib/server-data";
import { getUserContext } from "@/lib/auth-utils";
import { canAccessModule, isAdminOrSuperadmin } from "@/lib/permissions";
import DashboardTabs from "@/components/dashboard/DashboardTabs";
import {
  AgingFattureChart,
  IncassiWeeklyChart,
  FatturazioneStatusCards,
  FatturazionePeriodFilter,
} from "@/components/dashboard/fatturazione";
import { PageLayout, PageHeader, PageContent } from "@/components/page-layout";
import { getUiV2EnabledForSite } from "@/lib/ui-version-settings.server";
import { DashboardPageV2, DashboardGridV2 } from "@/components/dashboard/v2/dashboard-page-v2";
import { StatTilesV2 } from "@/components/dashboard/v2/stat-tiles-v2";
import { fatturazioneTilesV2 } from "@/lib/ui-v2/dashboard-tiles";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ domain: string }>;
}) {
  const { domain } = await params;

  try {
    const siteContext = await requireServerSiteContext(domain);
    return {
      title: `${siteContext.siteData?.name || "Site"} - Dashboard Fatturazione`,
    };
  } catch {
    return {
      title: "Dashboard Fatturazione",
    };
  }
}

export default async function FatturazioneDashboardPage({
  params,
  searchParams,
}: {
  params: Promise<{ domain: string }>;
  searchParams: Promise<{ period?: string }>;
}) {
  const { domain } = await params;
  const { period: periodParam } = await searchParams;
  const siteContext = await requireServerSiteContext(domain);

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
      userContext.role,
    );

    if (!hasDashboardAccess) {
      redirect(`/sites/${domain}`);
    }
  }

  // Parse period parameter
  const validPeriods: FatturazionePeriod[] = [
    "week",
    "month",
    "quarter",
    "year",
    "all",
  ];
  const period: FatturazionePeriod = validPeriods.includes(
    periodParam as FatturazionePeriod,
  )
    ? (periodParam as FatturazionePeriod)
    : "all";

  // Fetch invoicing dashboard data
  const dashboardData = await fetchFatturazioneDashboardData(
    siteContext.siteId,
    period,
  );

  // UI v2: impianto del mockup 15; sotto, la pagina di oggi.
  if (await getUiV2EnabledForSite(siteContext.siteId)) {
    return (
      <DashboardPageV2
        tabs={<DashboardTabs />}
        title="Dashboard · Fatturazione"
        subtitle="Fatture da emettere, da incassare e incassi."
      >
        <StatTilesV2 tiles={fatturazioneTilesV2(dashboardData, domain)} />
        <DashboardGridV2>
          <AgingFattureChart
            data={dashboardData.agingData}
            invoiceKanbanId={dashboardData.invoiceKanbanId}
          />
          <IncassiWeeklyChart data={dashboardData.weeklyTrend} />
        </DashboardGridV2>
      </DashboardPageV2>
    );
  }

  return (
    <PageLayout>
      <DashboardTabs />
      <PageHeader
        title="Dashboard – Fatturazione"
        subtitle="Monitoraggio fatture, scadenze e incassi"
      />
      <PageContent>
        <div className="space-y-6">
          {/* Stato Fatture */}
          <FatturazioneStatusCards
            data={dashboardData.invoiceStatus}
            kanbanIdentifier={dashboardData.invoiceKanbanIdentifier}
            domain={domain}
          />

          {/* Charts Row */}
          <div className="grid gap-4 md:grid-cols-2">
            {/* Aging fatture */}
            <AgingFattureChart
              data={dashboardData.agingData}
              invoiceKanbanId={dashboardData.invoiceKanbanId}
            />
            {/* Incassi per settimana */}
            <IncassiWeeklyChart data={dashboardData.weeklyTrend} />
          </div>
        </div>
      </PageContent>
    </PageLayout>
  );
}
