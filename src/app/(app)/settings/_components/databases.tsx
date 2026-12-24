"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { useShowFailure } from "~/app/_hooks/use-show-failure";
import { AddDatabaseForm } from "~/app/(app)/settings/_components/add-database-form";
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

/** The person's own Odoo databases: the list, removing one, and the form to link another. */
export function Databases() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const showFailure = useShowFailure();
  const [adding, setAdding] = useState(false);
  const list = useQuery(trpc.odoo.connections.list.queryOptions());
  const refresh = () =>
    queryClient.invalidateQueries(trpc.odoo.connections.list.queryFilter());
  const remove = useMutation(
    trpc.odoo.connections.remove.mutationOptions({
      onSuccess: refresh,
      onError: showFailure,
    }),
  );

  if (list.isPending) return <Spinner />;
  if (list.isError)
    return (
      <EmptyState
        tone="critical"
        title="Your databases didn't load"
        actions={<Button onClick={() => void list.refetch()}>Try again</Button>}
      />
    );
  const showForm = adding || list.data.length === 0;
  return (
    <div className="flex flex-col gap-3">
      {list.data.length === 0 ? null : (
        <ItemList>
          {list.data.map((database) => (
            <Item
              key={database.id}
              title={database.name}
              description={`Odoo ${database.version}, ${new URL(database.origin).host}, database ${database.database}, as ${database.login}`}
            >
              <ItemActions>
                <ConfirmDialog
                  tone="critical"
                  title={`Remove ${database.name}?`}
                  description="Your bots can't reach it any more, and changes still waiting for your OK are dropped. Nothing in Odoo changes."
                  confirmLabel="Remove"
                  onConfirm={() => remove.mutateAsync({ id: database.id })}
                  trigger={<Button variant="ghost">Remove</Button>}
                />
              </ItemActions>
            </Item>
          ))}
        </ItemList>
      )}
      {showForm ? (
        <Card>
          <CardContent>
            <AddDatabaseForm
              onAdded={() => {
                setAdding(false);
                void refresh();
              }}
            />
          </CardContent>
        </Card>
      ) : (
        <Button className="self-start" onClick={() => setAdding(true)}>
          Add a database
        </Button>
      )}
    </div>
  );
}
