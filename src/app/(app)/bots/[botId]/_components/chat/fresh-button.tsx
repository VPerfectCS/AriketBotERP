"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { useShowFailure } from "~/app/_hooks/use-show-failure";
import { IconButton } from "~/design-system/components/button";
import { ConfirmDialog } from "~/design-system/components/confirm-dialog";
import { Tooltip } from "~/design-system/components/tooltip";
import { IconFresh } from "~/design-system/icons";
import { useTRPC } from "~/trpc/react";

/** Starts a new session after asking, because the bot then no longer reads what was said before. */
export function FreshButton({
  botName,
  threadId,
  onFresh,
}: {
  botName: string;
  threadId: string;
  onFresh: (at: string) => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const showFailure = useShowFailure();
  const [asking, setAsking] = useState(false);
  const start = useMutation(
    trpc.chat.startFresh.mutationOptions({
      onSuccess: ({ at }) => {
        onFresh(at);
        // A card that was still waiting is cancelled now.
        void queryClient.invalidateQueries(trpc.odoo.changes.pathFilter());
      },
      onError: showFailure,
    }),
  );
  return (
    <>
      <Tooltip content="Start fresh">
        <IconButton
          size="lg"
          aria-label="Start fresh"
          className="absolute right-2 text-ink-secondary"
          onClick={() => setAsking(true)}
        >
          <IconFresh />
        </IconButton>
      </Tooltip>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title="Start fresh?"
        description={`${botName} stops reading the messages above and starts a new session. Its memory, your Odoo databases, routines and alerts stay, and you can still scroll up. Changes you haven't confirmed are cancelled.`}
        confirmLabel="Start fresh"
        onConfirm={() => start.mutateAsync({ threadId })}
      />
    </>
  );
}
