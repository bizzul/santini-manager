import { NextRequest, NextResponse } from "next/server";
import { requireApiAccess } from "@/lib/api/require-api-access";
import { createServiceClient } from "@/utils/supabase/server";
import { getSiteContext } from "@/lib/site-context";
import { logger } from "@/lib/logger";

const log = logger.scope("Suppliers");

export async function GET(req: NextRequest) {
    try {
        const supabase = createServiceClient();
        const { siteId } = await getSiteContext(req);

        // In multi-tenant, siteId is required
        if (!siteId) {
            log.warn("Suppliers API called without siteId");
            return NextResponse.json(
                { error: "Site ID required" },
                { status: 400 },
            );
        }
        const access = await requireApiAccess(req, siteId);
        if (!access.ok) return access.response;

        // Query directly with site filter, including category relation
        const { data: suppliers, error } = await supabase
            .from("Supplier")
            .select("*, supplier_category:supplier_category_id(id, name, code)")
            .eq("site_id", siteId)
            .order("name", { ascending: true });

        if (error) {
            log.error("Error fetching suppliers:", error);
            throw error;
        }

        return NextResponse.json(suppliers || []);
    } catch (error: unknown) {
        log.error("Suppliers API error:", error);
        return NextResponse.json(
            { error: "Error fetching suppliers" },
            { status: 500 },
        );
    }
}
