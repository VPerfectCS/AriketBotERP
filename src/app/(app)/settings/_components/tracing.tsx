"use client";

import { useQuery } from "@tanstack/react-query";

import { TracingForm } from "~/app/(app)/settings/_components/tracing-form";
import { Button } from "~/design-system/components/button";
import { EmptyState } from "~/design-system/components/empty-state";
import { Spinner } from "~/design-system/components/spinner";
import { useTRPC } from "~/trpc/react";

/** Where the bots' steps are recorded, to see what happened and why something was slow. */
export function Tracing() {
  const trpc = useTRPC();
  const tracing = useQuery(trpc.settings.tracing.get.queryOptions());
  if (tracing.isPending) return <Spinner />;
  if (tracing.isError)
    return (
      <EmptyState
        tone="critical"
        title="The tracing settings didn't load"
        description={tracing.error.data?.userMessage}
        actions={
          <Button onClick={() => void tracing.refetch()}>Try again</Button>
        }
      />
    );
  return <TracingForm saved={tracing.data} />;
}
