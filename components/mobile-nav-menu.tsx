"use client";

import Link from "next/link";
import { Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

const links = [
  ["/", "序"],
  ["/roundtable", "圆桌"],
  ["/court", "公堂"],
  ["/roundtable/jiuxi", "旧席录"],
  ["/settings", "砚台"],
] as const;

export function MobileNavMenu({ signedIn }: { signedIn: boolean }) {
  return (
    <Sheet>
      <SheetTrigger render={<Button variant="ghost" size="icon-lg" aria-label="打开导航" />}>
        <Menu className="size-5" />
      </SheetTrigger>
      <SheetContent side="right" className="w-[82vw] max-w-xs">
        <SheetHeader>
          <SheetTitle className="font-serif">圆桌</SheetTitle>
          <SheetDescription>在会谈、公堂、旧席与砚台之间往来。</SheetDescription>
        </SheetHeader>
        <nav className="flex flex-col px-4" aria-label="移动端导航">
          {links.map(([href, label]) => (
            <Button key={href} render={<Link href={href} />} variant="ghost" className="h-11 justify-start px-3">
              {label}
            </Button>
          ))}
          {!signedIn ? (
            <Button render={<Link href="/login" />} className="mt-3 h-11">
              登入
            </Button>
          ) : null}
        </nav>
      </SheetContent>
    </Sheet>
  );
}
