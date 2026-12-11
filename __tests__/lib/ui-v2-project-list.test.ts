import {
  deliveryBucket,
  isDeliveryOverdue,
  projectKindOf,
  projectStatusLabel,
  projectStatusTone,
} from "@/lib/ui-v2/project-list";

describe("projectKindOf", () => {
  it("INTERNO vince su tutto", () => {
    expect(projectKindOf("INTERNO", { is_invoicing_kanban: true })).toBe("internal");
  });
  it("conta la Kanban attuale, non task_type", () => {
    expect(projectKindOf("LAVORO", { is_offer_kanban: true })).toBe("offer");
    expect(projectKindOf("OFFERTA", { is_production_kanban: true })).toBe("work");
    expect(projectKindOf("LAVORO", { is_invoicing_kanban: true })).toBe("invoice");
    expect(projectKindOf("offer", { is_work_kanban: true })).toBe("work");
  });
  it("senza flag ricade su task_type", () => {
    expect(projectKindOf("FATTURA", null)).toBe("invoice");
    expect(projectKindOf("offer", {})).toBe("offer");
    expect(projectKindOf(null, null)).toBe("work");
  });
});

describe("stato", () => {
  it("etichetta Kanban · Colonna", () => {
    expect(projectStatusLabel("Offerte", "Inviata")).toBe("Offerte · Inviata");
    expect(projectStatusLabel("Offerte", null)).toBe("Offerte");
    expect(projectStatusLabel(" ", undefined)).toBeNull();
  });
  it("tono", () => {
    expect(projectStatusTone("offer", "normal")).toBe("waiting");
    expect(projectStatusTone("offer", "won")).toBe("done");
    expect(projectStatusTone("work", "production")).toBe("progress");
    expect(projectStatusTone("invoice", "invoicing")).toBe("invoiced");
    expect(projectStatusTone("work", "lost")).toBe("neutral");
  });
});

describe("consegna", () => {
  const today = "2026-12-11";
  it("fasce", () => {
    expect(deliveryBucket("2026-12-09", today)).toBe("late");
    expect(deliveryBucket("2026-12-11", today)).toBe("week");
    expect(deliveryBucket("2026-12-18", today)).toBe("week");
    expect(deliveryBucket("2026-12-30", today)).toBe("month");
    expect(deliveryBucket("2027-03-01", today)).toBe("later");
    expect(deliveryBucket(null, today)).toBe("none");
  });
  it("scaduta solo per lavori aperti", () => {
    expect(isDeliveryOverdue("work", "normal", "2026-12-09", today)).toBe(true);
    expect(isDeliveryOverdue("work", "won", "2026-12-09", today)).toBe(false);
    expect(isDeliveryOverdue("offer", "normal", "2026-12-09", today)).toBe(false);
    expect(isDeliveryOverdue("work", "normal", "2026-12-12", today)).toBe(false);
  });
});
