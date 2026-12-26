"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";

import { offlineMessage } from "~/app/_utils/offline-message";
import { TextField } from "~/app/(app)/settings/_components/text-field";
import { Alert } from "~/design-system/components/alert";
import { Button } from "~/design-system/components/button";
import { toast } from "~/design-system/lib/toast";
import { addDatabaseInput } from "~/server/api/routers/odoo/connections.schema";
import { useTRPC } from "~/trpc/react";

/** Links one Odoo database. The server signs in to Odoo with it before anything is saved. */
export function AddDatabaseForm({ onAdded }: { onAdded: () => void }) {
  const trpc = useTRPC();
  const add = useMutation(trpc.odoo.connections.add.mutationOptions());
  const form = useForm({
    resolver: zodResolver(addDatabaseInput),
    defaultValues: {
      name: "",
      address: "",
      database: "",
      login: "",
      apiKey: "",
    },
  });
  const { errors } = form.formState;
  const submit = form.handleSubmit((values) =>
    add.mutate(values, {
      onSuccess: ({ version }) => {
        toast.success(`${values.name} is linked (Odoo ${version}).`);
        form.reset();
        onAdded();
      },
    }),
  );

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      <TextField
        label="Name"
        placeholder="Main company"
        error={errors.name?.message}
        {...form.register("name")}
      />
      <TextField
        label="Odoo address"
        type="url"
        placeholder="https://odoo.example.com"
        error={errors.address?.message}
        {...form.register("address")}
      />
      <TextField
        label="Database"
        autoComplete="off"
        error={errors.database?.message}
        {...form.register("database")}
      />
      <TextField
        label="Your Odoo login"
        autoComplete="off"
        placeholder="ada@example.com"
        error={errors.login?.message}
        {...form.register("login")}
      />
      <TextField
        label="Your Odoo API key"
        type="password"
        autoComplete="off"
        hint="In Odoo: My Preferences, then Security (Account Security up to Odoo 18), then the button for a new API key. Choose how long it works: Odoo presets one day. It is stored encrypted and never shown again."
        error={errors.apiKey?.message}
        {...form.register("apiKey")}
      />
      {add.isError ? (
        <Alert tone="critical">
          {add.error.data?.userMessage ?? offlineMessage}
        </Alert>
      ) : null}
      <Button
        type="submit"
        variant="primary"
        className="self-start"
        loading={add.isPending}
      >
        Check and link
      </Button>
    </form>
  );
}
