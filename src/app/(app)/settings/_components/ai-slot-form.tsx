"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { z } from "zod";

import { useShowFailure } from "~/app/_hooks/use-show-failure";
import { TextField } from "~/app/(app)/settings/_components/text-field";
import { Alert } from "~/design-system/components/alert";
import { Badge } from "~/design-system/components/badge";
import { Button } from "~/design-system/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/design-system/components/card";
import { Radio, RadioGroup } from "~/design-system/components/radio-group";
import { toast } from "~/design-system/lib/toast";
import {
  type AiProviderId,
  aiProviderIds,
  aiProviders,
} from "~/server/settings/ai-providers.schema";
import type { aiSettingsOutput } from "~/server/api/routers/settings/ai.schema";
import { useTRPC } from "~/trpc/react";

type Saved = z.infer<typeof aiSettingsOutput>["main"];

/** One AI choice: service, model, address and key, with a test before saving. The saved key is never shown. */
export function AiSlotForm({
  slot,
  title,
  description,
  saved,
}: {
  slot: "main" | "fallback";
  title: string;
  description: string;
  saved: Saved;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const showFailure = useShowFailure();
  const start = aiProviderIds.find((id) => id === saved.choice?.provider);
  const [provider, setProvider] = useState<AiProviderId>(start ?? "meta");
  const [model, setModel] = useState(
    saved.choice?.model ?? aiProviders.meta.defaultModel,
  );
  const [baseUrl, setBaseUrl] = useState(saved.choice?.baseUrl ?? "");
  const [apiKey, setApiKey] = useState("");
  const test = useMutation(
    trpc.settings.ai.test.mutationOptions({ onError: showFailure }),
  );
  const finished = (message: string) => {
    toast.success(message);
    setApiKey("");
    void queryClient.invalidateQueries(trpc.settings.ai.get.queryFilter());
  };
  const save = useMutation(
    trpc.settings.ai.save.mutationOptions({
      onSuccess: () => finished(`${title} saved.`),
      onError: showFailure,
    }),
  );
  const clear = useMutation(
    trpc.settings.ai.clear.mutationOptions({
      onSuccess: () => finished(`${title} switched off.`),
      onError: showFailure,
    }),
  );
  const connection = {
    choice: {
      provider,
      model,
      baseUrl: provider === "custom" ? baseUrl.trim() : null,
    },
    apiKey: apiKey.trim() === "" ? null : apiKey.trim(),
  };
  const keyIsSaved = saved.hasKey && saved.choice?.provider === provider;
  const pick = (next: AiProviderId) => {
    setProvider(next);
    setModel(aiProviders[next].defaultModel);
    test.reset();
  };

  return (
    <Card>
      <CardHeader
        action={
          saved.choice === null ? null : (
            <Badge tone="positive" dot>
              On
            </Badge>
          )
        }
      >
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {saved.locked ? (
          <Alert tone="neutral">
            Set in the server&apos;s .env file:{" "}
            {aiProviders[start ?? "custom"].name}, {saved.choice?.model}.
          </Alert>
        ) : (
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              save.mutate({ ...connection, slot });
            }}
          >
            <RadioGroup
              aria-label={`${title}: service`}
              value={provider}
              onValueChange={pick}
              className="grid grid-cols-1 gap-2 sm:grid-cols-2"
            >
              {aiProviderIds.map((id) => (
                <Radio key={id} value={id} label={aiProviders[id].name} />
              ))}
            </RadioGroup>
            <TextField
              label="Model"
              value={model}
              onChange={(event) => setModel(event.currentTarget.value)}
            />
            {provider === "custom" ? (
              <TextField
                label="Address"
                type="url"
                placeholder="http://localhost:11434/v1"
                value={baseUrl}
                onChange={(event) => setBaseUrl(event.currentTarget.value)}
              />
            ) : null}
            <TextField
              label="API key"
              type="password"
              autoComplete="off"
              optional={provider === "custom"}
              placeholder={
                keyIsSaved ? "Saved. Enter a new one to replace it." : ""
              }
              hint="Stored encrypted. Questions and the Odoo data needed to answer them are sent to this service."
              value={apiKey}
              onChange={(event) => setApiKey(event.currentTarget.value)}
            />
            {test.data === undefined ? null : test.data.ok ? (
              <Alert tone="positive">
                Works. It answered in{" "}
                {(test.data.milliseconds / 1000).toFixed(1)} seconds.
              </Alert>
            ) : (
              <Alert tone="critical">{test.data.message}</Alert>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Button type="submit" variant="primary" loading={save.isPending}>
                Save
              </Button>
              <Button
                type="button"
                loading={test.isPending}
                onClick={() => test.mutate(connection)}
              >
                Test connection
              </Button>
              {slot === "fallback" && saved.choice !== null ? (
                <Button
                  type="button"
                  variant="ghost"
                  loading={clear.isPending}
                  onClick={() => clear.mutate({ slot })}
                >
                  Switch off
                </Button>
              ) : null}
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
