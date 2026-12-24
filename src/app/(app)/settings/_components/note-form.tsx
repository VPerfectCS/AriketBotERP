"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useId } from "react";
import { useForm } from "react-hook-form";

import { useShowFailure } from "~/app/_hooks/use-show-failure";
import { TextField } from "~/app/(app)/settings/_components/text-field";
import { Alert } from "~/design-system/components/alert";
import { Button } from "~/design-system/components/button";
import { Textarea } from "~/design-system/components/textarea";
import { saveNoteInput } from "~/server/api/routers/settings/knowledge.schema";
import { useTRPC } from "~/trpc/react";

/** Title and text of one company note; without `note` it adds one. */
export function NoteForm({
  note,
  onDone,
  onCancel,
}: {
  note: { id: string; title: string; text: string } | undefined;
  onDone: () => void;
  onCancel: () => void;
}) {
  const trpc = useTRPC();
  const showFailure = useShowFailure();
  const textId = useId();
  const form = useForm({
    resolver: zodResolver(saveNoteInput),
    defaultValues: {
      id: note?.id ?? null,
      title: note?.title ?? "",
      text: note?.text ?? "",
    },
  });
  const { errors } = form.formState;
  const save = useMutation(
    trpc.settings.knowledge.save.mutationOptions({
      onSuccess: onDone,
      onError: showFailure,
    }),
  );
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={form.handleSubmit((values) => save.mutate(values))}
    >
      <TextField
        label="Title"
        autoComplete="off"
        placeholder="Payment terms"
        error={errors.title?.message}
        {...form.register("title")}
      />
      <div className="flex flex-col gap-1.5">
        <label htmlFor={textId} className="text-label">
          Note
        </label>
        <Textarea
          id={textId}
          rows={8}
          invalid={errors.text !== undefined}
          {...form.register("text")}
        />
      </div>
      {errors.text === undefined ? null : (
        <Alert tone="critical">{errors.text.message}</Alert>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" variant="primary" loading={save.isPending}>
          Save note
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
