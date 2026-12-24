"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";

import { useShowFailure } from "~/app/_hooks/use-show-failure";
import { TextField } from "~/app/(app)/settings/_components/text-field";
import { Badge } from "~/design-system/components/badge";
import { Button } from "~/design-system/components/button";
import { Card, CardContent } from "~/design-system/components/card";
import { ConfirmDialog } from "~/design-system/components/confirm-dialog";
import {
  Item,
  ItemActions,
  ItemList,
} from "~/design-system/components/item-list";
import { Spinner } from "~/design-system/components/spinner";
import { toast } from "~/design-system/lib/toast";
import { addPersonInput } from "~/server/api/routers/settings/people.schema";
import { useTRPC } from "~/trpc/react";

/** Who may sign in. Signup is closed, so an administrator adds each person here. */
export function People() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const showFailure = useShowFailure();
  const people = useQuery(trpc.settings.people.list.queryOptions());
  const form = useForm({
    resolver: zodResolver(addPersonInput),
    defaultValues: { name: "", email: "", password: "" },
  });
  const { errors } = form.formState;
  const refresh = () =>
    queryClient.invalidateQueries(trpc.settings.people.list.queryFilter());
  const add = useMutation(
    trpc.settings.people.add.mutationOptions({
      onSuccess: () => {
        toast.success(
          "Added. Give them their first password in person; they can change it in Settings.",
        );
        form.reset();
        void refresh();
      },
      onError: showFailure,
    }),
  );
  const remove = useMutation(
    trpc.settings.people.remove.mutationOptions({
      onSuccess: refresh,
      onError: showFailure,
    }),
  );

  return (
    <div className="flex flex-col gap-3">
      {people.data === undefined ? (
        <Spinner />
      ) : (
        <ItemList>
          {people.data.map((person) => (
            <Item
              key={person.id}
              title={person.name}
              description={person.email}
            >
              <ItemActions>
                {person.role === "admin" ? (
                  <Badge>Administrator</Badge>
                ) : (
                  <ConfirmDialog
                    tone="critical"
                    title={`Remove ${person.name}?`}
                    description="Their bots, chats, memory and saved Odoo keys are deleted. This can't be undone."
                    confirmLabel="Remove"
                    onConfirm={() => remove.mutateAsync({ id: person.id })}
                    trigger={<Button variant="ghost">Remove</Button>}
                  />
                )}
              </ItemActions>
            </Item>
          ))}
        </ItemList>
      )}
      <Card>
        <CardContent>
          <form
            noValidate
            className="flex flex-col gap-4"
            onSubmit={form.handleSubmit((values) => add.mutate(values))}
          >
            <TextField
              label="Name"
              autoComplete="off"
              error={errors.name?.message}
              {...form.register("name")}
            />
            <TextField
              label="Email"
              type="email"
              autoComplete="off"
              error={errors.email?.message}
              {...form.register("email")}
            />
            <TextField
              label="First password"
              type="password"
              autoComplete="new-password"
              error={errors.password?.message}
              {...form.register("password")}
            />
            <Button
              type="submit"
              className="self-start"
              loading={add.isPending}
            >
              Add person
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
