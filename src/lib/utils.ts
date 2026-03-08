import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const SYSTEM_REASONS = ["수동 배정", "자동 배정"];
const SYSTEM_REASON_PATTERNS = [/회차/, /가용\d/, /가능\s*\|/, /선호\s*\|/];

/** Returns user-written memo from assignment reason, filtering out system-generated strings */
export function getUserMemo(reason: string | null | undefined): string | null {
  if (!reason) return null;
  if (SYSTEM_REASONS.includes(reason)) return null;
  if (SYSTEM_REASON_PATTERNS.some((p) => p.test(reason))) return null;
  // Strip leading check marks (✓, ✔, ☑) and whitespace
  const cleaned = reason.replace(/^[✓✔☑\s]+/, '').trim();
  return cleaned || null;
}
