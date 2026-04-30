import { useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Copy, Check, Image as ImageIcon, Share2 } from "lucide-react";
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

const groupByDate = (sa: SlotAssignment[]) => {
  const grouped = new Map<string, SlotAssignment[]>();
  for (const s of sa) {
    if (!grouped.has(s.date)) grouped.set(s.date, []);
    grouped.get(s.date)!.push(s);
  }
  return [...grouped.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, slots]) => ({
      date,
      slots: slots.sort((a, b) => a.startTime.localeCompare(b.startTime)),
    }));
};

const AssignmentExportButtons = ({
  projectName,
  slotAssignments,
}: AssignmentExportButtonsProps) => {
  const [copiedText, setCopiedText] = useState(false);
  const [generating, setGenerating] = useState(false);
  const captureRef = useRef<HTMLDivElement>(null);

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

  const generateBlob = async (): Promise<Blob | null> => {
    if (!captureRef.current) return null;
    const canvas = await html2canvas(captureRef.current, {
      backgroundColor: "#ffffff",
      scale: 2,
      useCORS: true,
      logging: false,
    });
    return new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/png", 0.95));
  };

  const handleDownloadImage = async () => {
    setGenerating(true);
    try {
      const blob = await generateBlob();
      if (!blob) throw new Error("이미지 생성 실패");
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${projectName}_배정표.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast({ title: "이미지가 저장되었습니다" });
    } catch (e: any) {
      toast({ title: "이미지 저장 실패", description: e.message, variant: "destructive" });
    } finally {
      setGenerating(false);
    }
  };

  const handleShare = async () => {
    setGenerating(true);
    try {
      const blob = await generateBlob();
      if (!blob) throw new Error("이미지 생성 실패");
      const file = new File([blob], `${projectName}_배정표.png`, { type: "image/png" });
      const shareData: ShareData = {
        title: `${projectName} 배정표`,
        text: buildText(projectName, slotAssignments),
        files: [file],
      };

      // Try with files first
      if (navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
        await navigator.share(shareData);
        return;
      }
      // Fallback: text only
      if (navigator.share) {
        await navigator.share({ title: shareData.title, text: shareData.text });
        return;
      }
      // Final fallback: download
      await handleDownloadImage();
    } catch (e: any) {
      if (e?.name === "AbortError") return;
      toast({ title: "공유 실패", description: e.message, variant: "destructive" });
    } finally {
      setGenerating(false);
    }
  };

  const dateGroups = groupByDate(slotAssignments);
  const totalMembers = slotAssignments.reduce((s, x) => s + x.members.length, 0);

  return (
    <>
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
          onClick={handleDownloadImage}
          disabled={generating || slotAssignments.length === 0}
        >
          <ImageIcon className="h-3.5 w-3.5" />
          {generating ? "생성 중..." : "PNG 저장"}
        </Button>
        {typeof navigator !== "undefined" && "share" in navigator && (
          <Button
            variant="outline"
            size="sm"
            className="gap-1 text-xs h-8"
            onClick={handleShare}
            disabled={generating || slotAssignments.length === 0}
          >
            <Share2 className="h-3.5 w-3.5" />
            공유
          </Button>
        )}
      </div>

      {/* Off-screen renderable export node */}
      <div
        aria-hidden="true"
        style={{
          position: "fixed",
          left: "-99999px",
          top: 0,
          width: "640px",
          pointerEvents: "none",
        }}
      >
        <div
          ref={captureRef}
          style={{
            width: "640px",
            padding: "32px",
            background: "#ffffff",
            color: "#0f172a",
            fontFamily: "system-ui, -apple-system, 'Segoe UI', 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif",
          }}
        >
          <div style={{ borderBottom: "2px solid #14b8a6", paddingBottom: "12px", marginBottom: "20px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "6px" }}>
              <img
                src={`${window.location.origin}/favicon-gridit.png`}
                alt=""
                crossOrigin="anonymous"
                style={{ width: "20px", height: "20px", borderRadius: "4px", display: "block" }}
              />
              <div style={{ fontSize: "12px", color: "#0d9488", letterSpacing: "0.05em", fontWeight: 600 }}>
                GRIDIT · 배정 결과
              </div>
            </div>
            <div style={{ fontSize: "22px", fontWeight: 700, color: "#0f172a" }}>{projectName}</div>
            <div style={{ fontSize: "12px", color: "#64748b", marginTop: "4px" }}>
              총 {slotAssignments.length}개 슬롯 · {totalMembers}명 배정
            </div>
          </div>

          {dateGroups.length === 0 ? (
            <div style={{ fontSize: "13px", color: "#94a3b8" }}>배정 데이터가 없습니다</div>
          ) : (
            dateGroups.map(({ date, slots }) => {
              let dateLabel = date;
              try {
                dateLabel = format(parseISO(date), "M월 d일 (EEE)", { locale: ko });
              } catch {}
              return (
                <div key={date} style={{ marginBottom: "18px" }}>
                  <div
                    style={{
                      fontSize: "13px",
                      fontWeight: 700,
                      color: "#0f766e",
                      marginBottom: "8px",
                      paddingLeft: "8px",
                      borderLeft: "3px solid #0f766e",
                    }}
                  >
                    {dateLabel}
                  </div>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
                    <tbody>
                      {slots.map((slot, i) => (
                        <tr key={i} style={{ borderBottom: "1px solid #e2e8f0" }}>
                          <td
                            style={{
                              width: "120px",
                              padding: "8px 8px 8px 0",
                              color: "#475569",
                              fontVariantNumeric: "tabular-nums",
                              verticalAlign: "top",
                            }}
                          >
                            {formatTime(slot.startTime)}–{formatTime(slot.endTime)}
                          </td>
                          {slot.tag && (
                            <td style={{ width: "80px", padding: "8px 8px", verticalAlign: "top" }}>
                              <span
                                style={{
                                  display: "inline-block",
                                  fontSize: "11px",
                                  padding: "2px 6px",
                                  borderRadius: "4px",
                                  background: "#f1f5f9",
                                  color: "#475569",
                                }}
                              >
                                {slot.tag}
                              </span>
                            </td>
                          )}
                          <td style={{ padding: "8px 0", verticalAlign: "top", color: "#0f172a" }}>
                            {slot.members.length === 0 ? (
                              <span style={{ color: "#94a3b8" }}>(배정 없음)</span>
                            ) : (
                              slot.members
                                .map((m) => (m.memo ? `${m.name}(${m.memo})` : m.name))
                                .join(", ")
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            })
          )}

          <div style={{ marginTop: "24px", paddingTop: "12px", borderTop: "1px solid #e2e8f0", fontSize: "11px", color: "#94a3b8", textAlign: "right" }}>
            gridit.work
          </div>
        </div>
      </div>
    </>
  );
};

export default AssignmentExportButtons;
