"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { useShowFailure } from "~/app/_hooks/use-show-failure";
import { Button } from "~/design-system/components/button";
import { ConfirmDialog } from "~/design-system/components/confirm-dialog";
import { useTRPC } from "~/trpc/react";

/** Deletes one memory file after a confirmation. */
export function ForgetMemory({
  botId,
  path,
  onForgotten,
}: {
  botId: string;
  path: string;
  onForgotten: () => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const showFailure = useShowFailure();
  const forget = useMutation(
    trpc.memory.remove.mutationOptions({
      onSuccess: () => {
        onForgotten();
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
          ? "All your bots forget what this file holds. Your chats stay."
          : "This bot forgets what this file holds. Your chat stays."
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
