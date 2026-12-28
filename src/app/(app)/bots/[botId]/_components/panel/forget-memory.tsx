"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { useShowFailure } from "~/app/_hooks/use-show-failure";
import { Button } from "~/design-system/components/button";
import { ConfirmDialog } from "~/design-system/components/confirm-dialog";
import { useTRPC } from "~/trpc/react";

/** Deletes one memory file after a confirmation, which also starts a new session. */
export function ForgetMemory({
  botId,
  path,
  onForgotten,
}: {
  botId: string;
  path: string;
  onForgotten: (at: string) => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const showFailure = useShowFailure();
  const forget = useMutation(
    trpc.memory.remove.mutationOptions({
      onSuccess: ({ at }) => {
        onForgotten(at);
        // A card that was still waiting is cancelled now.
        void queryClient.invalidateQueries(trpc.odoo.changes.pathFilter());
        void queryClient.invalidateQueries(trpc.memory.pathFilter());
      },
      onError: showFailure,
    }),
  );
  return (
    <ConfirmDialog
      tone="critical"
      title="Forget this?"
      description={
        path.startsWith("owner/")
          ? "All your bots forget what this file holds and start a new session, so they stop reading the messages so far. You can still scroll up. Changes you haven't confirmed are cancelled."
          : "This bot forgets what this file holds and starts a new session, so it stops reading the messages so far. You can still scroll up. Changes you haven't confirmed are cancelled."
      }
      confirmLabel="Forget"
      onConfirm={() => forget.mutateAsync({ botId, path })}
      trigger={
        <Button size="sm" variant="ghost" className="self-start">
          Forget this
        </Button>
      }
    />
  );
}
