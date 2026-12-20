import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from "@/components/ui/collapsible";
import Markdown from "react-markdown";
import {
  ChevronDown,
  FileText,
  GitBranch,
  History,
  Workflow,
  Fingerprint,
} from "lucide-react";

type Fields = Record<string, string | number | null | undefined>;
const groups = [
  {
    name: "Pull request",
    Icon: GitBranch,
    keys: [
      "Author",
      "State",
      "Head branch",
      "Base branch",
      "Commits",
      "Additions",
      "Deletions",
      "Comments",
      "Review comments",
      "Labels",
      "Assignees",
      "Requested reviewers",
      "Milestone",
    ],
  },
  {
    name: "Timeline",
    Icon: History,
    keys: [
      "Opened",
      "Updated",
      "Closed",
      "Merged",
      "Merged by",
      "Review created",
      "Review updated",
      "Review completed",
    ],
  },
  {
    name: "Review processing",
    Icon: Workflow,
    keys: [
      "Review status",
      "Publication",
      "Publication attempts",
      "Publication error",
      "GitHub review ID",
      "Worker status",
      "Config revision",
      "Attempts",
      "Model",
      "Summary",
      "Error",
    ],
  },
  {
    name: "Repository & identifiers",
    Icon: Fingerprint,
    keys: [
      "Visibility",
      "Default branch",
      "Base SHA",
      "Head SHA",
      "GitHub repository ID",
      "GitHub PR ID",
      "Review ID",
    ],
  },
];
function format(key: string, value: Fields[string]) {
  if (
    typeof value === "string" &&
    /^\d{4}-\d\d-\d\dT/.test(value) &&
    Number.isFinite(Date.parse(value))
  ) {
    return (
      <time title={value} dateTime={value}>
        {new Date(value).toLocaleString("en-GB", {
          dateStyle: "medium",
          timeStyle: "medium",
          timeZone: "UTC",
        })}{" "}
        UTC
      </time>
    );
  }
  if (key === "Additions") return <ins>+{value}</ins>;
  if (key === "Deletions") return <del>−{value}</del>;
  if (/ (SHA|ID)$/.test(key)) return <code>{value}</code>;
  return value;
}
export function ReviewOverview({ details }: { details: Fields }) {
  const body = String(details.Description ?? "").trim();
  return (
    <>
      {body && (
        <div className="pr-description nm-inset">
          <h2 className="nm-row">
            <FileText size={18} />
            Description
          </h2>
          <div
            className="pr-markdown"
            tabIndex={0}
            role="region"
            aria-label="Pull request description"
          >
            <Markdown
              skipHtml
              components={{
                img: ({ alt }) => <span>{alt}</span>,
                a: ({ href, children }) =>
                  href && /^https?:\/\//i.test(href) ? (
                    <a href={href} target="_blank" rel="noreferrer">
                      {children}
                    </a>
                  ) : (
                    <span>{children}</span>
                  ),
              }}
            >
              {body}
            </Markdown>
          </div>
        </div>
      )}
      <div className="pr-groups">
        {groups.map(({ name, Icon, keys }) => {
          const visible = keys.filter(
            (k) => details[k] != null && details[k] !== "",
          );
          return (
            visible.length > 0 && (
              <Collapsible key={name} defaultOpen={name === "Pull request"}>
                <CollapsibleTrigger>
                  <Icon size={17} />
                  {name}
                  <ChevronDown size={16} />
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <dl>
                    {visible.map((k) => (
                      <div
                        key={k}
                        className={
                          ["Summary", "Error", "Head SHA", "Base SHA"].includes(
                            k,
                          )
                            ? "pr-wide"
                            : undefined
                        }
                      >
                        <dt>{k}</dt>
                        <dd>{format(k, details[k])}</dd>
                      </div>
                    ))}
                  </dl>
                </CollapsibleContent>
              </Collapsible>
            )
          );
        })}
      </div>
    </>
  );
}
