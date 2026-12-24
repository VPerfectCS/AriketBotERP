import { cx } from "../lib/cx";
import { fieldChrome } from "../lib/recipes";

/** A text box of several lines. Give it an id and a label with the same `htmlFor`, or an `aria-label`. */
export function Textarea({
  className,
  invalid,
  ...props
}: React.ComponentProps<"textarea"> & { invalid?: boolean }) {
  return (
    <textarea
      data-slot="textarea"
      aria-invalid={invalid || undefined}
      className={cx(
        fieldChrome,
        "min-h-32 w-full px-2.5 py-2 text-[16px] leading-5 outline-none sm:text-body",
        className,
      )}
      {...props}
    />
  );
}
