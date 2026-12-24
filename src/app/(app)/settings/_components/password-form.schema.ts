import { z } from "zod";

import {
  maxPasswordLength,
  minPasswordLength,
} from "~/app/_components/sign-in-form.schema";

export const passwordFormInput = z
  .object({
    current: z.string().min(1, { error: "Enter your current password." }),
    next: z
      .string()
      .min(minPasswordLength, {
        error: `Use at least ${minPasswordLength} characters.`,
      })
      .max(maxPasswordLength, {
        error: `Use at most ${maxPasswordLength} characters.`,
      }),
    again: z.string(),
  })
  .superRefine((values, context) => {
    if (values.next !== values.again) {
      context.addIssue({
        code: "custom",
        path: ["again"],
        message: "The two new passwords aren't the same.",
      });
    }
    if (values.next === values.current) {
      context.addIssue({
        code: "custom",
        path: ["next"],
        message: "Choose a password you aren't using now.",
      });
    }
  });
