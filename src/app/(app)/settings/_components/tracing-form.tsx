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
import { Switch } from "~/design-system/components/switch";
import { toast } from "~/design-system/lib/toast";
import type { tracingOutput } from "~/server/api/routers/settings/tracing.schema";
import {
  tracingServiceIds,
  type TracingServiceId,
  tracingServices,
} from "~/server/settings/tracing-settings.schema";
import { useTRPC } from "~/trpc/react";

const accountLabels: Record<TracingServiceId, string | null> = {
  langfuse: "Public key",
  langsmith: "Project",
  other: null,
};

/** Service, address and keys of the tracing service. The saved key is never shown. */
export function TracingForm({
  saved,
}: {
  saved: z.infer<typeof tracingOutput>;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const showFailure = useShowFailure();
  const [service, setService] = useState<TracingServiceId>(
    saved.choice?.service ?? "langfuse",
  );
  const [address, setAddress] = useState(
    saved.choice?.address ?? tracingServices.langfuse.address,
  );
  const [account, setAccount] = useState(saved.choice?.account ?? "");
  const [key, setKey] = useState("");
  const [includeContent, setIncludeContent] = useState(
    saved.choice?.includeContent ?? false,
  );
  const finished = (message: string) => {
    toast.success(message);
    setKey("");
    void queryClient.invalidateQueries(trpc.settings.tracing.get.queryFilter());
  };
  const test = useMutation(
    trpc.settings.tracing.test.mutationOptions({ onError: showFailure }),
  );
  const save = useMutation(
    trpc.settings.tracing.save.mutationOptions({
      onSuccess: () => finished("Tracing saved."),
      onError: showFailure,
    }),
  );
  const clear = useMutation(
    trpc.settings.tracing.clear.mutationOptions({
      onSuccess: () => finished("Tracing switched off."),
      onError: showFailure,
    }),
  );
  const input = {
    choice: { service, address: address.trim(), account, includeContent },
    key: key.trim() === "" ? null : key.trim(),
  };
  const accountLabel = accountLabels[service];
  const pick = (next: TracingServiceId) => {
    setService(next);
    setAddress(tracingServices[next].address);
    setAccount("");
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
        <CardTitle>Tracing service</CardTitle>
        <CardDescription>
          Records each step a bot takes: which tool, how long, how many tokens.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {saved.locked ? (
          <Alert tone="neutral">
            Set in the server&apos;s .env file: {tracingServices[service].name},{" "}
            {address}.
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
              aria-label="Tracing service"
              value={service}
              onValueChange={pick}
              className="grid grid-cols-1 gap-2 sm:grid-cols-2"
            >
              {tracingServiceIds.map((id) => (
                <Radio key={id} value={id} label={tracingServices[id].name} />
              ))}
            </RadioGroup>
            <TextField
              label="Service address"
              type="url"
              value={address}
              onChange={(event) => setAddress(event.currentTarget.value)}
            />
            {accountLabel === null ? null : (
              <TextField
                label={accountLabel}
                optional={service === "langsmith"}
                value={account}
                onChange={(event) => setAccount(event.currentTarget.value)}
              />
            )}
            <TextField
              label="Secret key"
              type="password"
              autoComplete="off"
              optional={service === "other"}
              placeholder={
                saved.hasKey && saved.choice?.service === service
                  ? "Saved. Enter a new one to replace it."
                  : ""
              }
              hint="Stored encrypted and never shown again."
              value={key}
              onChange={(event) => setKey(event.currentTarget.value)}
            />
            <Switch
              label="Include questions, answers and Odoo data"
              description="Off: this content stays on your server. Switch it on only while you look into a problem."
              checked={includeContent}
              onCheckedChange={setIncludeContent}
            />
            {test.data === undefined ? null : test.data.ok ? (
              <Alert tone="positive">Works.</Alert>
            ) : (
              <Alert tone="critical">{test.data.message}</Alert>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Button type="submit" variant="primary" loading={save.isPending}>
                Save tracing
              </Button>
              <Button
                type="button"
                loading={test.isPending}
                onClick={() => test.mutate(input)}
              >
                Test tracing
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
