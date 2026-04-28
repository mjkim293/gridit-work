import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Copy, Check } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { format, parseISO } from "date-fns";
import { ko } from "date-fns/locale";

interface SlotAssignment {
  date: string;
  startTime: string;
  endTime: string;
  tag: string | null;
  members: { name: string; memo: string }[];
}

interface AssignmentExportButtonsProps {
  projectName: string;
  slotAssignments: SlotAssignment[];
  /** Kept for backward compatibility; no longer used. */
  captureRef?: React.RefObject<HTMLDivElement>;
}

const formatTime = (t: string) => t.slice(0, 5);

const buildText = (projectName: string, slotAssignments: SlotAssignment[]) => {
  const grouped = new Map<string, SlotAssignment[]>();
  for (const sa of slotAssignments) {
    const list = grouped.get(sa.date) || [];
    list.push(sa);
    grouped.set(sa.date, list);
  }

  const lines: string[] = [];
  const title = `[${projectName}] 배정 결과`;
  lines.push(title);
  lines.push("─".repeat(Math.min(Math.max(title.length, 16), 40)));
  lines.push("");

  const sortedDates = [...grouped.keys()].sort();
  for (const date of sortedDates) {
    const dateLabel = (() => {
      try {
        return format(parseISO(date), "M월 d일 (EEE)", { locale: ko });
      } catch {
        return date;
      }
    })();
    lines.push(`▣ ${dateLabel}`);

    const slots = grouped
      .get(date)!
      .sort((a, b) => a.startTime.localeCompare(b.startTime));

    for (const slot of slots) {
      const timeStr = `${formatTime(slot.startTime)} – ${formatTime(slot.endTime)}`;
      const tagStr = slot.tag ? `  ·  ${slot.tag}` : "";
      lines.push(`  ${timeStr}${tagStr}`);
      const memberStr =
        slot.members.length > 0
          ? slot.members
              .map((m) => (m.memo ? `${m.name}(${m.memo})` : m.name))
              .join(", ")
          : "(배정 없음)";
      lines.push(`    ${memberStr}`);
      lines.push("");
    }
  }

  const total = slotAssignments.reduce((sum, s) => sum + s.members.length, 0);
  const slotCount = slotAssignments.length;
  lines.push("─".repeat(Math.min(Math.max(title.length, 16), 40)));
  lines.push(`총 ${slotCount}개 슬롯 · ${total}명 배정`);

  return lines.join("\n").trim();
};

const AssignmentExportButtons = ({
  projectName,
  slotAssignments,
}: AssignmentExportButtonsProps) => {
  const [copiedText, setCopiedText] = useState(false);

  const handleCopyText = async () => {
    const text = buildText(projectName, slotAssignments);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedText(true);
      toast({ title: "텍스트가 복사되었습니다", description: "메신저에 바로 붙여넣을 수 있습니다." });
      setTimeout(() => setCopiedText(false), 2000);
    } catch {
      toast({ title: "복사 실패", variant: "destructive" });
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Button
        variant="outline"
        size="sm"
        className="gap-1 text-xs h-8"
        onClick={handleCopyText}
      >
        {copiedText ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
        {copiedText ? "복사됨" : "텍스트 복사"}
      </Button>
    </div>
  );
};

export default AssignmentExportButtons;
