import type { ChangeCardData } from "~/server/api/routers/odoo/changes.schema";

/** Field by field what changes, per record; an update shows the value it replaces. */
export function ChangeRows({
  rows,
  operation,
}: {
  rows: ChangeCardData["rows"];
  operation: ChangeCardData["operation"];
}) {
  const records = [...new Set(rows.map((row) => row.record))];
  return (
    <div className="flex flex-col gap-3">
      {records.map((record) => (
        <section key={record} className="flex flex-col gap-1">
          <h4 className="text-label font-medium text-ink">{record}</h4>
          <dl className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-4 gap-y-1 text-label">
            {rows
              .filter((row) => row.record === record)
              .map((row) => (
                <div key={row.field} className="contents">
                  <dt className="text-ink-secondary">{row.field}</dt>
                  <dd className="break-words text-ink">
                    {operation === "create" || row.before === null ? null : (
                      <>
                        <span className="text-ink-tertiary line-through">
                          {row.before}
                        </span>{" "}
                        <span aria-label="becomes">→</span>{" "}
                      </>
                    )}
                    {row.after}
                  </dd>
                </div>
              ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
