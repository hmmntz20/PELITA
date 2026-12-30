// src/app/(auth)/layout.tsx
import type { Metadata } from "next";
import Link from "next/link";
import AuthHero from "@/components/auth-hero";
import { ThemeToggle } from "@/components/ui/theme-toggle";

export const metadata: Metadata = {
  title: "PELITA — Personal Life Assistant",
  description:
    "Plan your time. Control your money. Understand your health.",
};

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div
      className="
        min-h-[100dvh] flex flex-col lg:flex-row relative overflow-x-hidden
        text-[var(--text-primary)] transition-colors duration-300
        bg-[var(--bg-main)]
        lg:bg-[linear-gradient(90deg,var(--login-panel-bg)_0%,var(--login-panel-bg)_18%,var(--login-panel-mid)_38%,var(--bg-main)_62%,var(--bg-main)_100%)]
      "
    >
      {/* Desktop (>= lg) Left Panel: 30%, Transparan mengikuti bagian gelap gradien induk */}
      <div className="hidden lg:flex lg:w-[30%] bg-transparent flex-col items-center justify-center p-8 lg:min-h-[100dvh] relative select-none">
        <div className="absolute top-0 left-0 p-8 w-full flex items-center justify-start z-20">
          <p className="flex items-center h-10 text-[0.65rem] tracking-[0.18em] uppercase text-[var(--text-muted)] font-medium">
            ✦ Your everyday, a little lighter
          </p>
        </div>
        <div className="flex items-center gap-3 text-[var(--login-logo-title)] transition-colors duration-300">
          {/* Logo PELITA */}
          <svg
            width="100"
            height="100"
            viewBox="0 0 28 28"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="text-[var(--login-logo-title)] transition-colors duration-300"
          >
            <rect
              x="2"
              y="6"
              width="5"
              height="16"
              rx="2.5"
              fill="currentColor"
            />
            <rect
              x="11"
              y="2"
              width="5"
              height="24"
              rx="2.5"
              fill="currentColor"
            />
            <rect
              x="20"
              y="9"
              width="5"
              height="13"
              rx="2.5"
              fill="currentColor"
            />
          </svg>
          <h1 className="text-4xl font-bold uppercase tracking-[0.38em] pl-[0.38em] text-[var(--login-logo-title)] transition-colors duration-300">
            PELITA
          </h1>
        </div>
      </div>

      {/* Right Panel: Form Area */}
      <div className="w-full lg:w-[70%] bg-transparent flex flex-col flex-1 lg:min-h-[100dvh] relative">
        {/* Desktop Top-Right Theme Toggle */}
        <div className="hidden lg:flex absolute top-0 left-0 p-8 w-full items-center justify-end z-20">
          <ThemeToggle />
        </div>

        {/* Main Form Container */}
        <main className="flex-1 flex flex-col items-center justify-center w-full max-w-md lg:max-w-none mx-auto px-5 py-6 sm:px-6 lg:px-4 lg:py-10">
          <AuthHero />
          {children}
        </main>
      </div>
    </div>
  );
}
