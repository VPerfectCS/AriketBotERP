"use client";

import { useQuery } from "@tanstack/react-query";

import { AlertsForm } from "~/app/(app)/settings/_components/alerts-form";
import { Button } from "~/design-system/components/button";
import { EmptyState } from "~/design-system/components/empty-state";
import { Spinner } from "~/design-system/components/spinner";
import { useTRPC } from "~/trpc/react";

/** The person's daily check: what it looks at, when, and where it answers. */
export function Alerts() {
  const trpc = useTRPC();
  const plan = useQuery(trpc.settings.alerts.get.queryOptions());
  if (plan.isPending) return <Spinner />;
  if (plan.isError)
    return (
      <EmptyState
        tone="critical"
        title="Your daily check didn't load"
        description={plan.error.data?.userMessage}
        actions={<Button onClick={() => void plan.refetch()}>Try again</Button>}
      />
    );
  return <AlertsForm saved={plan.data} />;
}
