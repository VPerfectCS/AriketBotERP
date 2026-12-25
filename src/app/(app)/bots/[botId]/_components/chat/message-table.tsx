/** A reply's table: as wide as its content, scrolling sideways inside the bubble when that is wider than the screen. */
export function MessageTable({ children }: { children?: React.ReactNode }) {
  return (
    <div
      role="group"
      aria-label="Table"
      // Focusable, so the keyboard can scroll it too.
      tabIndex={0}
      className="my-3 max-w-full overflow-x-auto overscroll-x-contain outline-focus focus-visible:outline-2"
    >
      <table>{children}</table>
    </div>
  );
}
