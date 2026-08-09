"use client";

import { Input } from "@/components/ui/input";
import { MAX_ROUND_ROUNDS } from "@/lib/spec/constants";

type Props = {
  label: string;
  value: number;
  onChange: (value: number) => void;
};

export function SessionRoundsField({ label, value, onChange }: Props) {
  return (
    <label className="flex items-center gap-2 text-muted-foreground">
      {label}
      <Input
        type="number"
        min={1}
        max={MAX_ROUND_ROUNDS}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-8 w-14 bg-background px-2 text-foreground"
      />
    </label>
  );
}
