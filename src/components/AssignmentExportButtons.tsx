import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Camera, Copy, Check, ImageIcon } from "lucide-react";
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

/**
 * Build a clean, emoji-free text summary suitable for messengers.
 * Layout:
 *   [프로젝트명] 배정 결과
 *   ────────────────
 *
 *   ▣ 11월 4일 (월)
 *     09:00 – 10:00  ·  강의실 A
 *       홍길동, 김철수(조기퇴근)
 *
 *     14:00 – 16:00
 *       이영희
 */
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

  // Footer
  const total = slotAssignments.reduce((sum, s) => sum + s.members.length, 0);
  const slotCount = slotAssignments.length;
  lines.push("─".repeat(Math.min(Math.max(title.length, 16), 40)));
  lines.push(`총 ${slotCount}개 슬롯 · ${total}명 배정`);

  return lines.join("\n").trim();
};

const AssignmentExportButtons = ({
  projectName,
  slotAssignments,
  captureRef,
}: AssignmentExportButtonsProps) => {
  const [copiedText, setCopiedText] = useState(false);
  const [copiedImage, setCopiedImage] = useState(false);
  const [downloading, setDownloading] = useState(false);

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

  const renderCanvas = async () => {
    if (!captureRef.current) return null;
    return html2canvas(captureRef.current, {
      backgroundColor: "#ffffff",
      scale: 2,
      useCORS: true,
    });
  };

  const handleCopyImage = async () => {
    try {
      const canvas = await renderCanvas();
      if (!canvas) return;
      const blob: Blob | null = await new Promise((res) => canvas.toBlob(res, "image/png"));
      if (!blob) throw new Error("canvas blob failed");
      // Try Clipboard API (Chromium/Safari secure context)
      if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        setCopiedImage(true);
        toast({ title: "이미지가 복사되었습니다", description: "메신저에 바로 붙여넣을 수 있습니다." });
        setTimeout(() => setCopiedImage(false), 2000);
      } else {
        throw new Error("clipboard image not supported");
      }
    } catch (e: any) {
      toast({
        title: "이미지 복사를 지원하지 않는 브라우저입니다",
        description: "대신 '이미지 저장'을 사용해주세요.",
        variant: "destructive",
      });
    }
  };

  const handleDownloadImage = async () => {
    setDownloading(true);
    try {
      const canvas = await renderCanvas();
      if (!canvas) return;
      const link = document.createElement("a");
      link.download = `${projectName}_배정결과.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
      toast({ title: "이미지가 저장되었습니다" });
    } catch {
      toast({ title: "이미지 저장 실패", variant: "destructive" });
    } finally {
      setDownloading(false);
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
      <Button
        variant="outline"
        size="sm"
        className="gap-1 text-xs h-8"
        onClick={handleCopyImage}
      >
        {copiedImage ? <Check className="h-3.5 w-3.5" /> : <ImageIcon className="h-3.5 w-3.5" />}
        {copiedImage ? "복사됨" : "이미지 복사"}
      </Button>
      <Button
        variant="outline"
        size="sm"
        className="gap-1 text-xs h-8"
        onClick={handleDownloadImage}
        disabled={downloading}
      >
        <Camera className="h-3.5 w-3.5" />
        {downloading ? "저장 중..." : "이미지 저장"}
      </Button>
    </div>
  );
};

export default AssignmentExportButtons;
