"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useShowFailure } from "~/app/_hooks/use-show-failure";
import { ChangeRows } from "~/app/(app)/bots/[botId]/_components/chat/change-rows";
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
import { Spinner } from "~/design-system/components/spinner";
import type { ChangeCardData } from "~/server/api/routers/odoo/changes.schema";
import { useTRPC } from "~/trpc/react";

const badges = {
  proposed: { tone: "action", label: "Needs your OK" },
  sending: { tone: "action", label: "Saving" },
  done: { tone: "positive", label: "Saved in Odoo" },
  cancelled: { tone: "neutral", label: "Cancelled" },
  expired: { tone: "neutral", label: "Expired" },
  failed: { tone: "critical", label: "Not saved" },
  unknown: { tone: "caution", label: "Check in Odoo" },
} as const satisfies Record<ChangeCardData["status"], object>;

const savingRefetchMilliseconds = 2000;

/**
 * A change the bot proposed, as the server stored it: nothing here is the AI's wording. The buttons are the only way
 * to save or drop it.
 */
export function ChangeCard({ changeId }: { changeId: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const showFailure = useShowFailure();
  const options = trpc.odoo.changes.get.queryOptions(
    { id: changeId },
    {
      // A change that is gone stays gone.
      retry: (count, error) => error.data?.code !== "NOT_FOUND" && count < 3,
      refetchInterval: (query) =>
        query.state.data?.status === "sending"
          ? savingRefetchMilliseconds
          : false,
    },
  );
  const change = useQuery(options);
  const answered = {
    onSuccess: (data: ChangeCardData) =>
      queryClient.setQueryData(options.queryKey, data),
    // Another tab may have answered first, so the card shows what is true now.
    onError: (error: Parameters<typeof showFailure>[0]) => {
      showFailure(error);
      void change.refetch();
    },
  };
  const confirm = useMutation(
    trpc.odoo.changes.confirm.mutationOptions(answered),
  );
  const cancel = useMutation(
    trpc.odoo.changes.cancel.mutationOptions(answered),
  );

  if (change.isPending) return <Spinner />;
  if (change.isError)
    return (
      <Alert tone="caution">
        {change.error.data?.code === "NOT_FOUND"
          ? "This change is no longer kept here. Look in Odoo to see whether it was saved."
          : "This change couldn't be loaded. Reload the page to see how it ended."}
      </Alert>
    );
  const { data } = change;
  const badge = badges[data.status];
  const busy = confirm.isPending || cancel.isPending;
  const { result } = data;

  return (
    <Card className="w-full max-w-[85%]">
      <CardHeader
        action={
          <Badge tone={badge.tone} dot>
            {badge.label}
          </Badge>
        }
      >
        <CardTitle>
          {data.operation === "create" ? "Create" : "Change"}:{" "}
          {data.label.toLowerCase()}
        </CardTitle>
        <CardDescription>
          {data.database.name} ({new URL(data.database.origin).host},{" "}
          {data.database.database})
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <ChangeRows rows={data.rows} operation={data.operation} />
        {data.notes.map((note) => (
          <Alert key={note} tone="caution">
            {note}
          </Alert>
        ))}
        {data.error === null ? null : (
          <Alert tone={data.status === "unknown" ? "caution" : "critical"}>
            {data.error}
          </Alert>
        )}
        {result === null || result.different.length === 0 ? null : (
          <Alert tone="caution" title="Odoo saved something different">
            <ChangeRows rows={result.different} operation="update" />
          </Alert>
        )}
        {result === null || result.checked ? null : (
          <Alert tone="caution">
            Odoo saved it, but it couldn&apos;t be read back to compare. Have a
            look in Odoo.
          </Alert>
        )}
        {data.status === "proposed" ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="primary"
              loading={confirm.isPending}
              disabled={busy}
              onClick={() => confirm.mutate({ id: changeId })}
            >
              {data.operation === "create" ? "Create in Odoo" : "Save in Odoo"}
            </Button>
            <Button
              variant="ghost"
              loading={cancel.isPending}
              disabled={busy}
              onClick={() => cancel.mutate({ id: changeId })}
            >
              Cancel
            </Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
