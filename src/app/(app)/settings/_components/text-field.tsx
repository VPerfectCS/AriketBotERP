"use client";

import {
  Field,
  FieldError,
  FieldLabel,
} from "~/design-system/components/field";
import { Input, type InputProps } from "~/design-system/components/input";

/** A labelled text box with its hint and error, as every settings form uses it. */
export function TextField({
  label,
  hint,
  error,
  optional = false,
  ...input
}: InputProps & {
  label: string;
  hint?: string;
  error?: string;
  optional?: boolean;
}) {
  return (
    <Field invalid={error !== undefined}>
      <FieldLabel optional={optional}>{label}</FieldLabel>
      <Input {...input} />
      {hint === undefined ? null : (
        <p className="text-caption text-pretty text-ink-secondary">{hint}</p>
      )}
      {error === undefined ? null : <FieldError match>{error}</FieldError>}
    </Field>
  );
}
