import type { Metadata } from "next";
import "./globals.css";
import { AppNav } from "@/components/app-nav";
import { AppFooter } from "@/components/app-footer";
import { PageTransition } from "@/components/page-transition";
import { TooltipProvider } from "@/components/ui/tooltip";

export const metadata: Metadata = {
  title: "圆桌",
  description: "你出一个题，主持控场，多种视角依次发言，最后收束成篇。",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen bg-paper-50 font-sans antialiased">
        <div className="ink-page-bg" aria-hidden />
        <TooltipProvider>
          <div className="relative z-[1] flex min-h-screen flex-col">
            <AppNav />
            <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-6 sm:px-6">
              <PageTransition>{children}</PageTransition>
            </main>
            <AppFooter />
          </div>
        </TooltipProvider>
      </body>
    </html>
  );
}
