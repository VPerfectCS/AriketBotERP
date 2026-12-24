"use client";

import { useQuery } from "@tanstack/react-query";

import { AiSlotForm } from "~/app/(app)/settings/_components/ai-slot-form";
import { Button } from "~/design-system/components/button";
import { EmptyState } from "~/design-system/components/empty-state";
import { Spinner } from "~/design-system/components/spinner";
import { useTRPC } from "~/trpc/react";

/** The AI that answers and the one that steps in when it fails. */
export function AiSettings() {
  const trpc = useTRPC();
  const settings = useQuery(trpc.settings.ai.get.queryOptions());
  if (settings.isPending) return <Spinner />;
  if (settings.isError)
    return (
      <EmptyState
        tone="critical"
        title="The AI settings didn't load"
        description={settings.error.data?.userMessage}
        actions={
          <Button onClick={() => void settings.refetch()}>Try again</Button>
        }
      />
    );
  return (
    <div className="flex flex-col gap-3">
      <AiSlotForm
        slot="main"
        title="Main AI"
        description="Answers every message."
        saved={settings.data.main}
      />
      <AiSlotForm
        slot="fallback"
        title="Fallback AI"
        description="Steps in when the main AI fails or doesn't answer. Optional."
        saved={settings.data.fallback}
      />
    </div>
  );
}
