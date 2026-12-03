import type { CSSProperties, ReactNode } from "react";
import { cn } from "src/common/lib/cn";
import { AppMark, DevBadge } from "src/components/AppLogo";
import { AuthScene, type AuthSceneName, authSceneName } from "./AuthScene";

type Look = { theme: CSSProperties; backdrop: string; card: string; title: string; subtitle: string; note: string };

const LOOKS: Record<AuthSceneName, Look> = {
  forest: {
    theme: {
      "--nonla-bg": "#fbfcf8",
      "--nonla-surface": "#ffffff",
      "--nonla-text-main": "#16352f",
      "--nonla-text-secondary": "#46655e",
      "--nonla-text-tertiary": "#68867e",
      "--nonla-border": "rgb(22 84 72 / 16%)",
      "--nonla-input": "rgb(22 84 72 / 24%)",
      "--nonla-brand": "#ec7f1c",
      "--nonla-danger": "#c8432f",
    } as CSSProperties,
    backdrop: "bg-[linear-gradient(180deg,#3d6d8c_0%,#d8c8a6_28%,#fbdaa2_47%,#6b9390_60%,#12342c_100%)]",
    card: "bg-[#fbfcf8]/72 shadow-[0_36px_80px_-28px_rgb(8_40_34/65%),0_3px_10px_rgb(8_40_34/14%),inset_0_1px_0_rgb(255_255_255/80%)]",
    title: "text-[#16352f]",
    subtitle: "text-[#46655e]",
    note: "text-[#68867e]",
  },
  lake: {
    theme: {
      "--nonla-bg": "#fcfbfa",
      "--nonla-surface": "#ffffff",
      "--nonla-text-main": "#27284d",
      "--nonla-text-secondary": "#585a80",
      "--nonla-text-tertiary": "#7f82a4",
      "--nonla-border": "rgb(52 54 110 / 16%)",
      "--nonla-input": "rgb(52 54 110 / 24%)",
      "--nonla-brand": "#ec7f1c",
      "--nonla-danger": "#c8432f",
    } as CSSProperties,
    backdrop: "bg-[linear-gradient(180deg,#39558a_0%,#c98a96_26%,#fdd08a_50%,#c48a92_60%,#364f82_100%)]",
    card: "bg-[#fcfbfa]/72 shadow-[0_36px_80px_-28px_rgb(22_24_66/62%),0_3px_10px_rgb(22_24_66/12%),inset_0_1px_0_rgb(255_255_255/80%)]",
    title: "text-[#27284d]",
    subtitle: "text-[#585a80]",
    note: "text-[#7f82a4]",
  },
};

type AuthShellProps = {
  title: string;
  subtitle: string;
  children: ReactNode;
  className?: string;
};

export function AuthShell({ title, subtitle, children, className }: AuthShellProps) {
  const scene = authSceneName();
  const look = LOOKS[scene];

  return (
    <div className={cn("relative h-dvh w-screen overflow-hidden", look.backdrop)}>
      <AuthScene name={scene} />
      <div className="relative z-10 flex h-full items-center justify-center overflow-y-auto p-6">
        <div style={look.theme} className={cn("nonla-ui light relative w-full max-w-sm animate-fadeIn rounded-3xl border border-white/70 px-7 pb-7 pt-8 backdrop-blur-2xl backdrop-saturate-150", look.card, className)}>
          <DevBadge className="absolute right-4 top-4" />
          <div className="flex flex-col items-center pb-7 text-center">
            <AppMark size={48} className="drop-shadow-[0_6px_14px_rgb(229_96_15/35%)]" />
            <h1 className={cn("mt-4 text-lg font-semibold tracking-tight", look.title)}>{title}</h1>
            <p className={cn("mt-1 text-sm", look.subtitle)}>{subtitle}</p>
          </div>
          {children}
          <p className={cn("mt-6 text-center text-xs", look.note)}>Runs on this machine. Your data stays here.</p>
        </div>
      </div>
    </div>
  );
}

export function AuthError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <div role="alert" className="mb-4 rounded-lg border border-[#c8432f]/25 bg-[#c8432f]/8 px-3 py-2">
      <p className="text-xs font-medium text-[#c8432f]">{message}</p>
    </div>
  );
}
