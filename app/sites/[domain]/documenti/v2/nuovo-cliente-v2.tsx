"use client";

/**
 * Generatore v2, passo 1: «Nuovo cliente» apre la finestra di creazione
 * cliente che esiste già (stesso form dell'anagrafica). Prima di creare, un
 * cliente con lo stesso nome viene proposto («Esiste già …: usarlo?»).
 * Il cliente creato, o quello proposto, torna al generatore per essere
 * selezionato.
 */
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import CreateClientForm from "../../clients/createForm";
import type { ClienteOption } from "../document-create-form";

export function NuovoClienteV2({
  open,
  onOpenChange,
  clients,
  onScelto,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clients: ClienteOption[];
  /** Cliente da selezionare: appena creato o già in anagrafica. */
  onScelto: (cliente: ClienteOption) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90%] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Nuovo cliente</DialogTitle>
        </DialogHeader>
        {open ? (
          <CreateClientForm
            handleClose={() => onOpenChange(false)}
            doppioni={{
              clienti: clients,
              onUsa: (c) => {
                const esistente = clients.find((x) => x.id === c.id);
                if (esistente) onScelto(esistente);
                onOpenChange(false);
              },
            }}
            onCreato={(row) => onScelto(row as unknown as ClienteOption)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
