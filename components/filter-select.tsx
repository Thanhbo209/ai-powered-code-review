"use client";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";

export function FilterSelect({
  label,
  options,
  name,
  defaultValue,
  value,
  onChange,
  icon,
}: {
  label: string;
  options: { value: string; label: string }[];
  name?: string;
  defaultValue?: string;
  value?: string;
  onChange?: (value: string) => void;
  icon?: React.ReactNode;
}) {
  return (
    <Select
      items={options}
      name={name}
      value={value}
      defaultValue={defaultValue}
      onValueChange={(next) => {
        if (next !== null) onChange?.(next);
      }}
    >
      <SelectTrigger
        aria-label={label}
        className={icon ? "nm-button repo-filter" : "nm-inset"}
      >
        {icon}
        <SelectValue />
      </SelectTrigger>
      <SelectContent
        alignItemWithTrigger={false}
        sideOffset={8}
        className="filter-options"
      >
        {options.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
