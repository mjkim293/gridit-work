import { useState, useEffect } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Card } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { format, parseISO } from "date-fns";
import { ko } from "date-fns/locale";

interface MemberAvailabilitySheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string;
  displayName: string;
  projectId: string;
}

const DAY_LABELS = ["월", "화", "수", "목", "금", "토", "일"];

interface TimeChunk {
  start_time: string;
  end_time: string;
  memo: string | null;
}

interface BlockedDate {
  start_date: string;
  end_date: string;
  start_time: string | null;
  end_time: string | null;
  memo: string | null;
}

const MemberAvailabilitySheet = ({ open, onOpenChange, userId, displayName, projectId }: MemberAvailabilitySheetProps) => {
  const [weekly, setWeekly] = useState<Record<number, TimeChunk[]>>({});
  const [blocked, setBlocked] = useState<BlockedDate[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!open) return;
    setLoading(true);

    const fetch = async () => {
      const [{ data: waData }, { data: bdData }] = await Promise.all([
        supabase
          .from("weekly_availability")
          .select("day_of_week, start_time, end_time, memo")
          .eq("project_id", projectId)
          .eq("user_id", userId)
          .order("start_time"),
        supabase
          .from("blocked_dates")
          .select("start_date, end_date, start_time, end_time, memo")
          .eq("project_id", projectId)
          .eq("user_id", userId)
          .order("start_date"),
      ]);

      const w: Record<number, TimeChunk[]> = {};
      for (let i = 0; i < 7; i++) w[i] = [];
      (waData || []).forEach((r: any) => {
        w[r.day_of_week]?.push({
          start_time: r.start_time,
          end_time: r.end_time,
          memo: r.memo,
        });
      });
      setWeekly(w);
      setBlocked((bdData || []) as BlockedDate[]);
      setLoading(false);
    };
    fetch();
  }, [open, userId, projectId]);

  const formatTime = (t: string) => t?.slice(0, 5) || "";

  const summaryLines = DAY_LABELS.map((label, day) => {
    const chunks = weekly[day] || [];
    if (chunks.length === 0) return null;
    return { label, chunks };
  }).filter(Boolean);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-md overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="text-base">{displayName}의 가용 시간</SheetTitle>
        </SheetHeader>

        {loading ? (
          <div className="text-center py-8 text-sm text-muted-foreground">로딩 중...</div>
        ) : (
          <div className="space-y-6 mt-4">
            {/* Weekly availability */}
            <div>
              <h4 className="text-sm font-semibold text-foreground mb-3">주간 가용 시간</h4>
              {summaryLines.length > 0 ? (
                <div className="grid grid-cols-2 gap-1.5">
                  {(summaryLines as any[]).map((item) => (
                    <Card key={item.label} className="flex items-start gap-1.5 px-2.5 py-2 border bg-accent/30">
                      <span className="text-[10px] sm:text-xs font-bold text-accent-foreground shrink-0 mt-px">{item.label}</span>
                      <div className="flex flex-col gap-0">
                        {item.chunks.map((c: TimeChunk, i: number) => (
                          <span key={i} className="text-[11px] sm:text-xs text-foreground leading-tight">
                            {formatTime(c.start_time)}~{formatTime(c.end_time)}
                          </span>
                        ))}
                      </div>
                    </Card>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">등록된 가용 시간이 없습니다</p>
              )}
            </div>

            {/* Blocked dates */}
            <div>
              <h4 className="text-sm font-semibold text-foreground mb-3">불가능한 일정</h4>
              {blocked.length > 0 ? (
                <div className="space-y-1.5">
                  {blocked.map((b, i) => {
                    const isAllDay = !b.start_time && !b.end_time;
                    const sameDay = b.start_date === b.end_date;
                    const startLabel = format(parseISO(b.start_date), "M/d (EEE)", { locale: ko });
                    const endLabel = !sameDay ? format(parseISO(b.end_date), "M/d (EEE)", { locale: ko }) : null;

                    return (
                      <Card key={i} className="px-3 py-2 border text-xs">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium text-foreground">
                            {startLabel}{endLabel ? ` ~ ${endLabel}` : ""}
                          </span>
                          {isAllDay ? (
                            <span className="text-muted-foreground">종일</span>
                          ) : (
                            <span className="text-muted-foreground">
                              {formatTime(b.start_time || "")}~{formatTime(b.end_time || "")}
                            </span>
                          )}
                        </div>
                        {b.memo && (
                          <p className="text-[11px] sm:text-xs text-muted-foreground mt-0.5">{b.memo}</p>
                        )}
                      </Card>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">등록된 불가 일정이 없습니다</p>
              )}
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
};

export default MemberAvailabilitySheet;
