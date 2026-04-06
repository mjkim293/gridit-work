import { useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Camera, Copy, Check } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { format, parseISO } from "date-fns";
import { ko } from "date-fns/locale";
import html2canvas from "html2canvas";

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
  /** Ref to the grid container element to capture as image */
  captureRef: React.RefObject<HTMLDivElement>;
}

const formatTime = (t: string) => t.slice(0, 5);

const AssignmentExportButtons = ({
  projectName,
  slotAssignments,
  captureRef,
}: AssignmentExportButtonsProps) => {
  const [copied, setCopied] = useState(false);
  const [capturing, setCapturing] = useState(false);

  const generateText = () => {
    const grouped = new Map<string, SlotAssignment[]>();
    for (const sa of slotAssignments) {
      const existing = grouped.get(sa.date) || [];
      existing.push(sa);
      grouped.set(sa.date, existing);
    }

    let text = `📋 ${projectName} 배정 결과\n\n`;

    const sortedDates = [...grouped.keys()].sort();
    for (const date of sortedDates) {
      const dateLabel = (() => {
        try {
          return format(parseISO(date), "M월 d일 (EEE)", { locale: ko });
        } catch {
          return date;
        }
      })();
      text += `📅 ${dateLabel}\n`;

      const slots = grouped.get(date)!.sort((a, b) => a.startTime.localeCompare(b.startTime));
      for (const slot of slots) {
        const tagStr = slot.tag ? ` [${slot.tag}]` : "";
        const memberStr = slot.members.length > 0
          ? slot.members.map(m => m.memo ? `${m.name}(${m.memo})` : m.name).join(", ")
          : "배정 없음";
        text += `  ${formatTime(slot.startTime)}-${formatTime(slot.endTime)}${tagStr}: ${memberStr}\n`;
      }
      text += "\n";
    }

    return text.trim();
  };

  const handleCopyText = async () => {
    const text = generateText();
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast({ title: "클립보드에 복사되었습니다" });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({ title: "복사 실패", variant: "destructive" });
    }
  };

  const handleSaveImage = async () => {
    if (!captureRef.current) return;
    setCapturing(true);
    try {
      const canvas = await html2canvas(captureRef.current, {
        backgroundColor: "#ffffff",
        scale: 2,
        useCORS: true,
      });
      const link = document.createElement("a");
      link.download = `${projectName}_배정결과.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
      toast({ title: "이미지가 저장되었습니다" });
    } catch {
      toast({ title: "이미지 저장 실패", variant: "destructive" });
    } finally {
      setCapturing(false);
    }
  };

  return (
    <div className="flex items-center gap-1.5">
      <Button
        variant="outline"
        size="sm"
        className="gap-1 text-xs h-8"
        onClick={handleCopyText}
      >
        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
        {copied ? "복사됨" : "텍스트 복사"}
      </Button>
      <Button
        variant="outline"
        size="sm"
        className="gap-1 text-xs h-8"
        onClick={handleSaveImage}
        disabled={capturing}
      >
        <Camera className="h-3.5 w-3.5" />
        {capturing ? "캡처 중..." : "이미지 저장"}
      </Button>
    </div>
  );
};

export default AssignmentExportButtons;
