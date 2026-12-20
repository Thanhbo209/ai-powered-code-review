import { findingSchema } from "@/lib/review-engine/finding-schema";
import { states } from "@/lib/dal/review-history";
export function ReviewFilters({
  workspace,
  status,
  severity,
  category,
  reset,
}: {
  workspace?: string;
  status?: string;
  severity?: string;
  category?: string;
  reset: string;
}) {
  return (
    <form className="review-filters" method="get">
      {workspace && (
        <>
          <input type="hidden" name="workspace" value={workspace} />
          <label>
            Status
            <select name="status" defaultValue={status ?? ""}>
              <option value="">All statuses</option>
              {states.map((s) => (
                <option key={s} value={s}>
                  {s.toLowerCase()}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
      <label>
        Severity
        <select name="severity" defaultValue={severity ?? ""}>
          <option value="">All severities</option>
          {findingSchema.shape.severity.options.map((s) => (
            <option key={s} value={s}>
              {s.toLowerCase()}
            </option>
          ))}
        </select>
      </label>
      <label>
        Category
        <select name="category" defaultValue={category ?? ""}>
          <option value="">All categories</option>
          {findingSchema.shape.category.options.map((s) => (
            <option key={s} value={s}>
              {s.replaceAll("-", " ")}
            </option>
          ))}
        </select>
      </label>
      <button className="nm-button primary">Apply filters</button>
      <a href={reset}>Reset</a>
    </form>
  );
}
