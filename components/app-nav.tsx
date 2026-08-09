import Link from "next/link";
import { FadeIn } from "./motion-root";
import { InkMark } from "@/components/brand/ink-mark";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { NavUser } from "./nav-user";
import { MobileNavMenu } from "./mobile-nav-menu";
import { cn } from "@/lib/utils";

const navClass =
  "text-sm text-ink-700 transition-[color,transform] duration-150 hover:text-cinnabar-600 active:scale-[0.98]";

export async function AppNav() {
  const supabase = await createSupabaseServerClient();
  let email: string | null = null;
  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    email = user?.email ?? null;
  }

  return (
    <FadeIn>
      <nav className="divider-b bg-paper-50/90 backdrop-blur-sm">
        <div className="mx-auto flex h-16 w-full max-w-[1600px] items-center justify-between gap-3 px-4 sm:px-6">
          <Link
            href="/"
            className="flex items-center gap-2.5 font-serif text-lg tracking-widest text-ink-900 transition-opacity duration-150 hover:opacity-80"
          >
            <InkMark className="size-9 text-ink-800" />
            <span>圆桌</span>
          </Link>
          <div className="hidden items-center gap-4 sm:flex">
            <Link href="/" className={navClass}>
              序
            </Link>
            <Link href="/roundtable" className={navClass}>
              圆桌
            </Link>
            <Link href="/court" className={cn(navClass, "inline-flex items-center gap-1.5")}>
              <span>公堂</span>
              <span className="rounded-full border border-cinnabar-600/25 bg-cinnabar-600/8 px-1.5 py-0.5 text-[10px] uppercase tracking-[0.18em] text-cinnabar-700">
                Beta
              </span>
            </Link>
            <Link href="/roundtable/jiuxi" className={navClass}>
              旧席录
            </Link>
            <Link href="/settings" className={navClass}>
              砚台
            </Link>
            {email ? (
              <NavUser email={email} />
            ) : (
              <Link
                href="/login"
                className={cn(
                  navClass,
                  "rounded-lg ring-warm bg-paper-50 px-3 py-1.5 hover:shadow-[0px_0px_0px_1px_var(--color-terracotta-500)]"
                )}
              >
                登入
              </Link>
            )}
          </div>
          <div className="sm:hidden">
            <MobileNavMenu signedIn={!!email} />
          </div>
        </div>
      </nav>
    </FadeIn>
  );
}
