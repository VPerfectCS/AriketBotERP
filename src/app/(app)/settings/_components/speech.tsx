"use client";

import { useQuery } from "@tanstack/react-query";

import { SpeechForm } from "~/app/(app)/settings/_components/speech-form";
import { Button } from "~/design-system/components/button";
import { EmptyState } from "~/design-system/components/empty-state";
import { Spinner } from "~/design-system/components/spinner";
import { useTRPC } from "~/trpc/react";

/** The optional service that writes down what people say to the chat's microphone. */
export function Speech() {
  const trpc = useTRPC();
  const speech = useQuery(trpc.settings.speech.get.queryOptions());
  if (speech.isPending) return <Spinner />;
  if (speech.isError)
    return (
      <EmptyState
        tone="critical"
        title="The speech settings didn't load"
        description={speech.error.data?.userMessage}
        actions={
          <Button onClick={() => void speech.refetch()}>Try again</Button>
        }
      />
    );
  return <SpeechForm saved={speech.data} />;
}
