"use client";

import React, { useRef, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useForm } from "react-hook-form";
import { useToast } from "@/components/ui/use-toast";
import { createItem } from "./actions/create-item.action";
import { validation } from "@/validation/clients/create";
import { useParams, useRouter } from "next/navigation";
// Components
import { MainClientForm } from "@/components/clients/forms/main-client-form";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { getEmptyClientContactPerson } from "@/lib/client-contacts";
import { logger } from "@/lib/logger";
import { clienteDoppione, domandaDoppione, type ClienteNome } from "@/lib/documenti/offerta-v2";

type FormData = z.infer<typeof validation>;

type CreateItemResult =
  | { success: true; data: any }
  | { message: string; error?: string }
  | { message: string; error: string }
  | void;

const CreateClientForm = ({
  handleClose,
  doppioni,
  onCreato,
}: {
  handleClose: (success?: boolean) => void;
  /**
   * Generatore v2 (L2-6): prima di creare si cerca un cliente con lo stesso
   * nome e lo si propone. Assente: comportamento di oggi.
   */
  doppioni?: { clienti: ClienteNome[]; onUsa: (cliente: ClienteNome) => void };
  /** Generatore v2: il cliente appena creato, per selezionarlo. */
  onCreato?: (cliente: Record<string, unknown>) => void;
}) => {
  const [doppione, setDoppione] = useState<ClienteNome | null>(null);
  // Ref, non stato: «Crea comunque» invia subito, nella stessa interazione.
  const creaComunque = useRef(false);
  const { toast } = useToast();
  const params = useParams();
  const router = useRouter();
  const domain = params?.domain as string;

  const form = useForm<FormData>({
    resolver: zodResolver(validation),
    defaultValues: {
      // Main client info
      clientType: "BUSINESS",
      businessName: "",
      individualTitle: "",
      individualFirstName: "",
      individualLastName: "",
      clientLanguage: "Italiano",
      email: "",
      phone: "",
      contactPeople: [getEmptyClientContactPerson()],

      // Main address
      address: "",
      addressSecondary: "",
      city: "",
      countryCode: "CH",
      zipCode: undefined,
    },
  });

  const { isSubmitting } = form.formState;
  const watchClientType = form.watch("clientType") || "BUSINESS";

  const onSubmit = async (data: FormData) => {
    if (!domain) {
      toast({
        variant: "destructive",
        description: "Errore: dominio non trovato",
      });
      return;
    }

    if (doppioni && !creaComunque.current) {
      const trovato = clienteDoppione(doppioni.clienti, {
        businessName: data.clientType === "BUSINESS" ? data.businessName : "",
        individualFirstName: data.clientType === "INDIVIDUAL" ? data.individualFirstName : "",
        individualLastName: data.clientType === "INDIVIDUAL" ? data.individualLastName : "",
      });
      if (trovato) {
        setDoppione(trovato);
        return;
      }
    }

    try {
      const result = (await createItem(data, domain)) as CreateItemResult;

      logger.debug("result", result);

      if (result && "success" in result && result.success) {
        onCreato?.(result.data);
        handleClose(true);
        router.refresh();
        toast({
          description: `Cliente ${
            data.businessName ||
            `${data.individualFirstName} ${data.individualLastName}`
          } creato con successo!`,
        });
      } else if (result && "error" in result) {
        throw new Error(result.error);
      } else {
        throw new Error("Errore sconosciuto durante la creazione");
      }
    } catch (error) {
      toast({
        variant: "destructive",
        description: `Errore durante la creazione del cliente: ${
          error instanceof Error ? error.message : String(error)
        }`,
      });
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        {/* Main client form section */}
        <MainClientForm
          form={form}
          watchClientType={watchClientType}
          isSubmitting={isSubmitting}
        />

        {doppione && doppioni ? (
          <div role="alert" className="space-y-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:bg-amber-950/30">
            <p className="font-medium">{domandaDoppione(doppione)}</p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" onClick={() => doppioni.onUsa(doppione)}>
                Usa questo cliente
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  creaComunque.current = true;
                  setDoppione(null);
                  void form.handleSubmit(onSubmit)();
                }}
              >
                Crea comunque
              </Button>
            </div>
          </div>
        ) : null}

        {/* Submit button */}
        <Button type="submit" disabled={isSubmitting} className="w-full">
          {isSubmitting ? (
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              <span>Salvataggio in corso...</span>
            </div>
          ) : (
            "Salva Cliente"
          )}
        </Button>
      </form>
    </Form>
  );
};

export default CreateClientForm;
