"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { useShowFailure } from "~/app/_hooks/use-show-failure";
import { NoteForm } from "~/app/(app)/settings/_components/note-form";
import { Button } from "~/design-system/components/button";
import { Card, CardContent } from "~/design-system/components/card";
import { ConfirmDialog } from "~/design-system/components/confirm-dialog";
import { EmptyState } from "~/design-system/components/empty-state";
import {
  Item,
  ItemActions,
  ItemList,
} from "~/design-system/components/item-list";
import { Spinner } from "~/design-system/components/spinner";
import { useTRPC } from "~/trpc/react";

/** The company notes: the list, and one form to add or change a note. */
export function Knowledge() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const showFailure = useShowFailure();
  const [open, setOpen] = useState<string | null>(null);
  const notes = useQuery(trpc.settings.knowledge.list.queryOptions());
  const refresh = () =>
    queryClient.invalidateQueries(trpc.settings.knowledge.list.queryFilter());
  const remove = useMutation(
    trpc.settings.knowledge.remove.mutationOptions({
      onSuccess: () => {
        setOpen(null);
        void refresh();
      },
      onError: showFailure,
    }),
  );
  if (notes.isPending) return <Spinner />;
  if (notes.isError)
    return (
      <EmptyState
        tone="critical"
        title="The notes didn't load"
        actions={
          <Button onClick={() => void notes.refetch()}>Try again</Button>
        }
      />
    );
  const editing = notes.data.find(({ id }) => id === open);
  return (
    <div className="flex flex-col gap-3">
      {notes.data.length === 0 ? null : (
        <ItemList>
          {notes.data.map((note) => (
            <Item
              key={note.id}
              title={note.title}
              description={note.text.slice(0, 120)}
            >
              <ItemActions>
                <Button variant="ghost" onClick={() => setOpen(note.id)}>
                  Edit
                </Button>
                <ConfirmDialog
                  tone="critical"
                  title={`Delete "${note.title}"?`}
                  description="Your bots stop using it. This can't be undone."
                  confirmLabel="Delete"
                  onConfirm={() => remove.mutateAsync({ id: note.id })}
                  trigger={<Button variant="ghost">Delete</Button>}
                />
              </ItemActions>
            </Item>
          ))}
        </ItemList>
      )}
      {open === null ? (
        <Button className="self-start" onClick={() => setOpen("new")}>
          Add a note
        </Button>
      ) : (
        <Card>
          <CardContent>
            <NoteForm
              key={open}
              note={editing}
              onDone={() => {
                setOpen(null);
                void refresh();
              }}
              onCancel={() => setOpen(null)}
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
