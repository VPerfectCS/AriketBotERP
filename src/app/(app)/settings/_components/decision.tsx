"use client";

import { useQuery } from "@tanstack/react-query";

import { DecisionForm } from "~/app/(app)/settings/_components/decision-form";
import { Button } from "~/design-system/components/button";
import { EmptyState } from "~/design-system/components/empty-state";
import { Spinner } from "~/design-system/components/spinner";
import { useTRPC } from "~/trpc/react";

/** The optional small model that sorts each question before the main AI reads it. */
export function Decision() {
  const trpc = useTRPC();
  const decision = useQuery(trpc.settings.decision.get.queryOptions());
  if (decision.isPending) return <Spinner />;
  if (decision.isError)
    return (
      <EmptyState
        tone="critical"
        title="The decision model's settings didn't load"
        description={decision.error.data?.userMessage}
        actions={
          <Button onClick={() => void decision.refetch()}>Try again</Button>
        }
      />
    );
  return <DecisionForm saved={decision.data} />;
}
