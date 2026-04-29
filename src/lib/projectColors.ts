import type { CSSProperties } from "react";

export const PROJECT_COLORS = [
  { id: "pink", label: "핑크", hsl: "335 70% 60%" },
  { id: "amber", label: "앰버", hsl: "38 92% 55%" },
  { id: "green", label: "그린", hsl: "150 55% 45%" },
  { id: "teal", label: "틸", hsl: "180 65% 42%" },
  { id: "blue", label: "블루", hsl: "215 75% 55%" },
  { id: "indigo", label: "인디고", hsl: "245 60% 60%" },
  { id: "purple", label: "퍼플", hsl: "275 55% 58%" },
  { id: "slate", label: "슬레이트", hsl: "215 15% 50%" },
] as const;

export type ProjectColorId = typeof PROJECT_COLORS[number]["id"];

export function getProjectColor(id: string | null | undefined) {
  if (!id) return null;
  return PROJECT_COLORS.find((c) => c.id === id) || null;
}

export function projectColorBg(id: string | null | undefined): CSSProperties {
  const c = getProjectColor(id);
  if (!c) return {};
  return { backgroundColor: `hsl(${c.hsl})` };
}
