"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { z } from "zod";

import { useShowFailure } from "~/app/_hooks/use-show-failure";
import { TextField } from "~/app/(app)/settings/_components/text-field";
import { Badge } from "~/design-system/components/badge";
import { Button } from "~/design-system/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/design-system/components/card";
import { Switch } from "~/design-system/components/switch";
import { toast } from "~/design-system/lib/toast";
import { alertKindIds, alertKinds } from "~/server/alerts/alert-kinds.schema";
import type { alertsOutput } from "~/server/api/routers/settings/alerts.schema";
import { useTRPC } from "~/trpc/react";

const channelNames = {
  slack: "Slack",
  imessage: "iMessage",
  telegram: "Telegram",
} as const;

const toggled = <Id extends string>(ids: Id[], id: Id, on: boolean) =>
  on
    ? [...ids.filter((each) => each !== id), id]
    : ids.filter((each) => each !== id);

export function AlertsForm({ saved }: { saved: z.infer<typeof alertsOutput> }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const showFailure = useShowFailure();
  const channels = useQuery(trpc.channels.list.queryOptions());
  const [kinds, setKinds] = useState(saved?.kinds ?? [...alertKindIds]);
  const [hour, setHour] = useState(saved?.hour ?? 8);
  const [sendTo, setSendTo] = useState(saved?.channels ?? []);
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const finished = (message: string) => {
    toast.success(message);
    void queryClient.invalidateQueries(trpc.settings.alerts.get.queryFilter());
  };
  const save = useMutation(
    trpc.settings.alerts.save.mutationOptions({
      onSuccess: () => finished("Daily check saved."),
      onError: showFailure,
    }),
  );
  const clear = useMutation(
    trpc.settings.alerts.clear.mutationOptions({
      onSuccess: () => finished("Daily check switched off."),
      onError: showFailure,
    }),
  );
  const checkNow = useMutation(
    trpc.settings.alerts.checkNow.mutationOptions({
      onSuccess: () =>
        toast.success("Checking. The answer comes in your main bot's chat."),
      onError: showFailure,
    }),
  );
  const connected = (channels.data?.channels ?? []).filter(
    (channel) => channel.connected !== null,
  );

  return (
    <Card>
      <CardHeader
        action={
          saved === null ? null : (
            <Badge tone="positive" dot>
              On
            </Badge>
          )
        }
      >
        <CardTitle>What to check</CardTitle>
        <CardDescription>
          With your own Odoo login. You hear from it only when something
          changed.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            save.mutate({
              kinds,
              hour,
              timezone,
              channels: sendTo.filter((id) =>
                connected.some((channel) => channel.id === id),
              ),
            });
          }}
        >
          {alertKindIds.map((id) => (
            <Switch
              key={id}
              label={alertKinds[id].name}
              description={alertKinds[id].about}
              checked={kinds.includes(id)}
              onCheckedChange={(on) => setKinds(toggled(kinds, id, on))}
            />
          ))}
          <TextField
            label="Hour of the day"
            type="number"
            min={0}
            max={23}
            step={1}
            required
            hint={`0 to 23, in your time zone (${timezone}).`}
            value={String(hour)}
            onChange={(event) => setHour(Number(event.currentTarget.value))}
          />
          {connected.map(({ id }) => (
            <Switch
              key={id}
              label={`Send it to ${channelNames[id]} too`}
              checked={sendTo.includes(id)}
              onCheckedChange={(on) => setSendTo(toggled(sendTo, id, on))}
            />
          ))}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="submit"
              variant="primary"
              loading={save.isPending}
              disabled={kinds.length === 0}
            >
              Save daily check
            </Button>
            {saved === null ? null : (
              <>
                <Button
                  type="button"
                  loading={checkNow.isPending}
                  onClick={() => checkNow.mutate()}
                >
                  Check now
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  loading={clear.isPending}
                  onClick={() => clear.mutate()}
                >
                  Switch off
                </Button>
              </>
            )}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
