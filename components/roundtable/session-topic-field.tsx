"use client";

import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type Props = {
  label: string;
  value: string;
  rows?: number;
  onChange: (value: string) => void;
};

export function SessionTopicField({ label, value, rows = 2, onChange }: Props) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor="roundtable-topic" className="text-xs font-medium tracking-[0.08em] text-muted-foreground">
        {label}
      </Label>
      <Textarea
        id="roundtable-topic"
        value={value}
        rows={rows}
        onChange={(event) => onChange(event.target.value)}
        className="min-h-20 resize-none border-0 bg-transparent px-0 py-0 font-serif text-xl leading-8 text-foreground shadow-none focus-visible:border-0 focus-visible:ring-0"
      />
    </div>
  );
}
