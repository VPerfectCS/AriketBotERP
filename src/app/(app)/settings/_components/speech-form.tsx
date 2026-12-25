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
import type { speechOutput } from "~/server/api/routers/settings/speech.schema";
import {
  type SpeechProviderId,
  speechProviderIds,
  speechProviders,
} from "~/server/settings/speech-providers.schema";
import { useTRPC } from "~/trpc/react";

/** Service, model and key for speech, with a test before saving. The saved key is never shown. */
export function SpeechForm({ saved }: { saved: z.infer<typeof speechOutput> }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const showFailure = useShowFailure();
  const [provider, setProvider] = useState<SpeechProviderId>(
    saved.choice?.provider ?? "sarvam",
  );
  const [model, setModel] = useState(
    saved.choice?.model ?? speechProviders.sarvam.defaultModel,
  );
  const [apiKey, setApiKey] = useState("");
  const finished = (message: string) => {
    toast.success(message);
    setApiKey("");
    void queryClient.invalidateQueries(trpc.settings.speech.get.queryFilter());
  };
  const test = useMutation(
    trpc.settings.speech.test.mutationOptions({ onError: showFailure }),
  );
  const save = useMutation(
    trpc.settings.speech.save.mutationOptions({
      onSuccess: () => finished("Speech saved. The chat now has a microphone."),
      onError: showFailure,
    }),
  );
  const clear = useMutation(
    trpc.settings.speech.clear.mutationOptions({
      onSuccess: () => finished("Speech switched off."),
      onError: showFailure,
    }),
  );
  const input = {
    choice: { provider, model },
    apiKey: apiKey.trim() === "" ? null : apiKey.trim(),
  };
  const { name, maxSeconds } = speechProviders[provider];
  const pick = (next: SpeechProviderId) => {
    setProvider(next);
    setModel(speechProviders[next].defaultModel);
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
          The words land in the message box. Nothing is sent until the person
          has read them and pressed Send.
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
              aria-label="Speech: service"
              value={provider}
              onValueChange={pick}
              className="grid grid-cols-1 gap-2 sm:grid-cols-3"
            >
              {speechProviderIds.map((id) => (
                <Radio key={id} value={id} label={speechProviders[id].name} />
              ))}
            </RadioGroup>
            <TextField
              label="Model"
              value={model}
              onChange={(event) => setModel(event.currentTarget.value)}
              hint={`Up to ${maxSeconds} seconds at a time.${provider === "gemini" ? " It may make up words when there is only noise." : ""}`}
            />
            <TextField
              label="API key"
              type="password"
              autoComplete="off"
              placeholder={
                saved.choice?.provider === provider
                  ? "Saved. Enter a new one to replace it."
                  : ""
              }
              hint={`Stored encrypted. ${name} receives the recordings; this server doesn't keep them.`}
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
                Save speech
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
