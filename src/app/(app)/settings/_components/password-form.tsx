"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { passwordFailureMessage } from "~/app/_utils/password-failure-message";
import { passwordFormInput } from "~/app/(app)/settings/_components/password-form.schema";
import { TextField } from "~/app/(app)/settings/_components/text-field";
import { Alert } from "~/design-system/components/alert";
import { Button } from "~/design-system/components/button";
import { Card, CardContent } from "~/design-system/components/card";
import { toast } from "~/design-system/lib/toast";
import { authClient } from "~/server/better-auth/client";

/** Changes the signed-in person's own password and signs them out everywhere else. */
export function PasswordForm() {
  const form = useForm({
    resolver: zodResolver(passwordFormInput),
    defaultValues: { current: "", next: "", again: "" },
  });
  const { errors, isSubmitting } = form.formState;

  const submit = form.handleSubmit(async (values) => {
    const { error } = await authClient.changePassword({
      currentPassword: values.current,
      newPassword: values.next,
      revokeOtherSessions: true,
    });
    if (error) {
      form.setError("root", { message: passwordFailureMessage(error) });
      return;
    }
    form.reset();
    toast.success("Password changed. Your other devices are signed out.");
  });

  return (
    <Card>
      <CardContent>
        <form noValidate className="flex flex-col gap-4" onSubmit={submit}>
          <TextField
            label="Current password"
            type="password"
            autoComplete="current-password"
            error={errors.current?.message}
            {...form.register("current")}
          />
          <TextField
            label="New password"
            type="password"
            autoComplete="new-password"
            error={errors.next?.message}
            {...form.register("next")}
          />
          <TextField
            label="New password again"
            type="password"
            autoComplete="new-password"
            error={errors.again?.message}
            {...form.register("again")}
          />
          {errors.root?.message ? (
            <Alert tone="critical">{errors.root.message}</Alert>
          ) : null}
          <Button type="submit" className="self-start" loading={isSubmitting}>
            Change password
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
