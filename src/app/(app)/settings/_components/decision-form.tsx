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
import type { decisionOutput } from "~/server/api/routers/settings/decision.schema";
import {
  type DecisionProviderId,
  decisionProviderIds,
  decisionProviders,
} from "~/server/settings/decision-providers.schema";
import { useTRPC } from "~/trpc/react";

/** Service, model and key of the decision model, with a test before saving. The saved key is never shown. */
export function DecisionForm({
  saved,
}: {
  saved: z.infer<typeof decisionOutput>;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const showFailure = useShowFailure();
  const [provider, setProvider] = useState<DecisionProviderId>(
    saved.choice?.provider ?? "typesafe",
  );
  const [model, setModel] = useState(
    saved.choice?.model ?? decisionProviders.typesafe.defaultModel,
  );
  const [baseUrl, setBaseUrl] = useState(saved.choice?.baseUrl ?? "");
  const [apiKey, setApiKey] = useState("");
  const finished = (message: string) => {
    toast.success(message);
    setApiKey("");
    void queryClient.invalidateQueries(
      trpc.settings.decision.get.queryFilter(),
    );
  };
  const test = useMutation(
    trpc.settings.decision.test.mutationOptions({ onError: showFailure }),
  );
  const save = useMutation(
    trpc.settings.decision.save.mutationOptions({
      onSuccess: () => finished("Decision model saved."),
      onError: showFailure,
    }),
  );
  const clear = useMutation(
    trpc.settings.decision.clear.mutationOptions({
      onSuccess: () => finished("Decision model switched off."),
      onError: showFailure,
    }),
  );
  const input = {
    choice: {
      provider,
      model,
      baseUrl: provider === "custom" ? baseUrl.trim() : null,
    },
    apiKey: apiKey.trim() === "" ? null : apiKey.trim(),
  };
  const { name } = decisionProviders[provider];
  const pick = (next: DecisionProviderId) => {
    setProvider(next);
    setModel(decisionProviders[next].defaultModel);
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
        <CardTitle>Service</CardTitle>
        <CardDescription>
          It never sees Odoo records, never gives anyone a right and never
          confirms a change. When it is slow or fails, your bots answer without
          it.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {saved.locked ? (
          <Alert tone="neutral">
            Set in the server&apos;s .env file: {name}, {model}.
          </Alert>
        ) : (
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              save.mutate(input);
            }}
          >
            <RadioGroup
              aria-label="Decision model: service"
              value={provider}
              onValueChange={pick}
              className="grid grid-cols-1 gap-2 sm:grid-cols-2"
            >
              {decisionProviderIds.map((id) => (
                <Radio key={id} value={id} label={decisionProviders[id].name} />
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
                saved.hasKey && saved.choice?.provider === provider
                  ? "Saved. Enter a new one to replace it."
                  : ""
              }
              hint={`Stored encrypted. ${name} receives each question's text, the one before it and the names of the databases.`}
              value={apiKey}
              onChange={(event) => setApiKey(event.currentTarget.value)}
            />
            {test.data === undefined ? null : test.data.ok ? (
              <Alert tone="positive">
                Works. It answered in{" "}
                {(test.data.milliseconds / 1000).toFixed(1)} seconds. Above 2.5
                seconds it is skipped.
              </Alert>
            ) : (
              <Alert tone="critical">{test.data.message}</Alert>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Button type="submit" variant="primary" loading={save.isPending}>
                Save decision model
              </Button>
              <Button
                type="button"
                loading={test.isPending}
                onClick={() => test.mutate(input)}
              >
                Test it
              </Button>
              {saved.choice === null ? null : (
                <Button
                  type="button"
                  variant="ghost"
                  loading={clear.isPending}
                  onClick={() => clear.mutate()}
                >
                  Switch off
                </Button>
              )}
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
