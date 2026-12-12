/**
 * @jest-environment jsdom
 *
 * Punto C17: il riquadro dei commenti segue il contenuto (nessuna altezza
 * fissa che lascia mezza colonna vuota) e il campo per scrivere sta subito
 * sotto l'ultimo commento.
 */
import React from "react";
import { render, screen } from "@testing-library/react";
import { FormProvider, useForm } from "react-hook-form";
import { ProjectCommentsV2 } from "../project-sheet-v2";

function Commenti({ values }: { values: Record<string, string> }) {
  const form = useForm({ defaultValues: { typed_comments: values } });
  return (
    <FormProvider {...form}>
      <ProjectCommentsV2 control={form.control} values={values as never} />
    </FormProvider>
  );
}

describe("ProjectCommentsV2", () => {
  it("si adatta al contenuto: niente altezza piena né lista che si allunga", () => {
    render(<Commenti values={{ produzione: "ZZTEST ante in noce", posa: "ZZTEST posa al mattino", fatturazione: "" }} />);
    const root = screen.getByTestId("project-comments");
    expect(root.className).not.toMatch(/h-full|flex-1/);
    expect(root.querySelector("ul")?.className ?? "").not.toMatch(/flex-1|overflow-y-auto/);
    expect(root.querySelectorAll("ul > li")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: /Mostra tutti/ })).toBeNull();
  });

  it("il campo per scrivere viene subito dopo la lista", () => {
    render(<Commenti values={{ produzione: "ZZTEST", posa: "", fatturazione: "" }} />);
    const root = screen.getByTestId("project-comments");
    const lista = root.querySelector("ul")!;
    const campo = screen.getByRole("textbox", { name: "Commento produzione" });
    expect(lista.nextElementSibling?.contains(campo)).toBe(true);
  });
});
