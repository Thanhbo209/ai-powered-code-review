import { FilterSelect } from "@/components/filter-select";
import { Button } from "@/components/ui/button";
import { findingSchema } from "@/lib/review-engine/finding-schema";
import { states } from "@/lib/dal/review-history";

function field(
  label: string,
  all: string,
  choices: readonly string[],
  selected?: string,
) {
  const name = label.toLowerCase();
  return (
    <div className="review-field">
      <span>{label}</span>
      <FilterSelect
        key={selected ?? "all"}
        name={name}
        label={label}
        defaultValue={selected ?? "all"}
        options={[
          { value: "all", label: all },
          ...choices.map((value) => ({
            value,
            label:
              value[0].toUpperCase() +
              value.slice(1).toLowerCase().replaceAll(/[-_]/g, " "),
          })),
        ]}
      />
    </div>
  );
}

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
          {field("Status", "All statuses", states, status)}
        </>
      )}
      {field(
        "Severity",
        "All severities",
        findingSchema.shape.severity.options,
        severity,
      )}
      {field(
        "Category",
        "All categories",
        findingSchema.shape.category.options,
        category,
      )}
      <Button variant="plain" type="submit" className="nm-button primary">
        Apply filters
      </Button>
      <a href={reset}>Reset</a>
    </form>
  );
}
