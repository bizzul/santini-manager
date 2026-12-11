/**
 * @jest-environment jsdom
 *
 * Punto B16: passo 3 nel generatore v2. Allegati: tre bottoni uguali a
 * contorno (nessuno pieno o preselezionato); niente maiuscoletto. Fuori dal
 * generatore v2 il passo resta quello di oggi («Scatta foto» pieno).
 */
import React from "react";
import { render, screen } from "@testing-library/react";
import { FormProvider, useForm } from "react-hook-form";
import { ContestoStep } from "../contesto-step";
import { OW_V2, WizardTokensContext } from "../wizard-ui";

jest.mock("@/components/voice-input/VoiceDictationButton", () => ({ VoiceDictationButton: () => null }));

function Passo() {
  const form = useForm({ defaultValues: { righe: [], condizioniPagamento: [], termineFornitura: null, note: null } as never });
  return (
    <FormProvider {...form}>
    <ContestoStep
      domain="zztest"
      siteId="site-zztest"
      form={form as never}
      testo=""
      onTestoChange={jest.fn()}
      allegati={[]}
      setAllegati={jest.fn()}
      isUploading={false}
      uploadAttachment={jest.fn()}
      elaborazioneErrori={[]}
      isElaborando={false}
      onIndietro={jest.fn()}
      onElabora={jest.fn()}
    />
    </FormProvider>
  );
}

const classiAllegati = () =>
  ["Scatta foto", "Galleria", "Documento"].map((n) => screen.getByRole("button", { name: new RegExp(n) }).className);

describe("ContestoStep", () => {
  it("v2: tre bottoni allegati identici, nessun maiuscoletto", () => {
    const { container } = render(
      <WizardTokensContext.Provider value={OW_V2}>
        <Passo />
      </WizardTokensContext.Provider>,
    );
    const [foto, galleria, file] = classiAllegati();
    expect(foto).toBe(galleria);
    expect(galleria).toBe(file);
    expect(container.querySelector(".uppercase")).toBeNull();
  });

  it("senza v2: come oggi, «Scatta foto» pieno", () => {
    render(<Passo />);
    const [foto, galleria] = classiAllegati();
    expect(foto).not.toBe(galleria);
  });
});
