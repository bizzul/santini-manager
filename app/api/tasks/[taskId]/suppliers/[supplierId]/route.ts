import { createClient } from "../../../../../../utils/supabase/server";
import { requireApiAccess } from "@/lib/api/require-api-access";
import { NextResponse } from "next/server";

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ taskId: string; supplierId: string }> },
) {
  const access = await requireApiAccess(request);
  if (!access.ok) return access.response;
  try {
    const supabase = await createClient();
    const { taskId, supplierId } = await params;

    const { data: taskSupplier, error } = await supabase
      .from("TaskSupplier")
      .delete()
      .eq("taskId", parseInt(taskId))
      .eq("supplierId", parseInt(supplierId))
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json(taskSupplier);
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { error: "Error deleting task supplier" },
      { status: 500 },
    );
  }
}
