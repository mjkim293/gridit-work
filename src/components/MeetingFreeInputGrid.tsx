import { useState, useEffect, useCallback, useRef } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";
import { format, parseISO, addDays, differenceInDays } from "date-fns";
import { ko } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { Save, Trash2 } from "lucide-react";

interface MeetingFreeInputGridProps {
  projectId: string;
  dateStart: string | null;
  dateEnd: string | null;
  meetingDates?: string[] | null;
  onSaved?: () => void;
}

const HOUR_START = 6;
const HOUR_END = 24;
const SLOT_MINUTES = 30;

function generateTimeSlots() {
  const slots: string[] = [];
  for (let h = HOUR_START; h < HOUR_END; h++) {
    slots.push(`${String(h).padStart(2, "0")}:00`);
    slots.push(`${String(h).padStart(2, "0")}:30`);
  }
  return slots;
}

const TIME_SLOTS = generateTimeSlots();

const MeetingFreeInputGrid = ({ projectId, dateStart, dateEnd, meetingDates, onSaved }: MeetingFreeInputGridProps) => {
  const { user } = useAuth();
  const [selected, setSelected] = useState<Record<string, Set<string>>>({});
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [dragMode, setDragMode] = useState<"add" | "remove">("add");
  const [dragStartCell, setDragStartCell] = useState<{date: string;slot: string;} | null>(null);
  const [dragCurrentCell, setDragCurrentCell] = useState<{date: string;slot: string;} | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  const dates = (() => {
    // Use explicit meeting_dates if available, otherwise generate from range
    if (meetingDates && meetingDates.length > 0) {
      return [...meetingDates].sort();
    }
    if (!dateStart || !dateEnd) return [];
    const result: string[] = [];
    const days = differenceInDays(parseISO(dateEnd), parseISO(dateStart)) + 1;
    for (let i = 0; i < days; i++) {
      result.push(format(addDays(parseISO(dateStart), i), "yyyy-MM-dd"));
    }
    return result;
  })();

  // Load existing availability
  useEffect(() => {
    if (!user) return;
    const load = async () => {
      const { data } = await supabase.
      from("meeting_availability").
      select("date, start_time").
      eq("project_id", projectId).
      eq("user_id", user.id);

      const sel: Record<string, Set<string>> = {};
      (data || []).forEach((row: any) => {
        const d = row.date;
        const time = row.start_time?.slice(0, 5);
        if (TIME_SLOTS.includes(time)) {
          if (!sel[d]) sel[d] = new Set();
          sel[d].add(time);
        }
      });
      setSelected(sel);
      setLoading(false);
    };
    load();
  }, [user, projectId]);

  const getDragRange = useCallback(() => {
    if (!dragStartCell || !dragCurrentCell) return new Set<string>();
    const startDateIdx = dates.indexOf(dragStartCell.date);
    const endDateIdx = dates.indexOf(dragCurrentCell.date);
    const minDateIdx = Math.min(startDateIdx, endDateIdx);
    const maxDateIdx = Math.max(startDateIdx, endDateIdx);
    const startSlotIdx = TIME_SLOTS.indexOf(dragStartCell.slot);
    const endSlotIdx = TIME_SLOTS.indexOf(dragCurrentCell.slot);
    const minSlotIdx = Math.min(startSlotIdx, endSlotIdx);
    const maxSlotIdx = Math.max(startSlotIdx, endSlotIdx);
    const cells = new Set<string>();
    for (let d = minDateIdx; d <= maxDateIdx; d++) {
      for (let s = minSlotIdx; s <= maxSlotIdx; s++) {
        cells.add(`${dates[d]}|${TIME_SLOTS[s]}`);
      }
    }
    return cells;
  }, [dragStartCell, dragCurrentCell, dates]);

  const handleMouseDown = (dateStr: string, slot: string) => {
    const isSelected = selected[dateStr]?.has(slot);
    setDragMode(isSelected ? "remove" : "add");
    setIsDragging(true);
    setDragStartCell({ date: dateStr, slot });
    setDragCurrentCell({ date: dateStr, slot });
  };

  const handleMouseEnter = (dateStr: string, slot: string) => {
    if (!isDragging) return;
    setDragCurrentCell({ date: dateStr, slot });
  };

  const handleMouseUp = () => {
    if (!isDragging || !dragStartCell) {
      setIsDragging(false);
      setDragStartCell(null);
      setDragCurrentCell(null);
      return;
    }

    const range = getDragRange();
    setSelected((prev) => {
      const next: Record<string, Set<string>> = {};
      dates.forEach((d) => {next[d] = new Set(prev[d] || []);});
      range.forEach((key) => {
        const [dateStr, slot] = key.split("|");
        if (dragMode === "add") {
          next[dateStr].add(slot);
        } else {
          next[dateStr].delete(slot);
        }
      });
      return next;
    });

    setIsDragging(false);
    setDragStartCell(null);
    setDragCurrentCell(null);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isDragging) return;
    const touch = e.touches[0];
    const el = document.elementFromPoint(touch.clientX, touch.clientY);
    if (el) {
      const date = el.getAttribute("data-date");
      const slot = el.getAttribute("data-slot");
      if (date && slot) {
        setDragCurrentCell({ date, slot });
      }
    }
  };

  useEffect(() => {
    const handleGlobalMouseUp = () => {
      if (isDragging) handleMouseUp();
    };
    window.addEventListener("mouseup", handleGlobalMouseUp);
    window.addEventListener("touchend", handleGlobalMouseUp);
    return () => {
      window.removeEventListener("mouseup", handleGlobalMouseUp);
      window.removeEventListener("touchend", handleGlobalMouseUp);
    };
  });

  const handleSave = async () => {
    if (!user) return;
    setSaving(true);
    try {
      await supabase.
      from("meeting_availability").
      delete().
      eq("project_id", projectId).
      eq("user_id", user.id);

      const rows: {project_id: string;user_id: string;date: string;start_time: string;end_time: string;}[] = [];
      Object.entries(selected).forEach(([dateStr, slotSet]) => {
        slotSet.forEach((slot) => {
          const [h, m] = slot.split(":").map(Number);
          const endMin = h * 60 + m + SLOT_MINUTES;
          const endH = Math.floor(endMin / 60);
          const endM = endMin % 60;
          const end = `${String(endH).padStart(2, "0")}:${String(endM).padStart(2, "0")}`;
          rows.push({ project_id: projectId, user_id: user.id, date: dateStr, start_time: slot, end_time: end });
        });
      });

      if (rows.length > 0) {
        const { error } = await supabase.from("meeting_availability").insert(rows);
        if (error) throw error;
      }

      toast({ title: "가용 시간이 저장되었습니다" });
      onSaved?.();
    } catch (e: any) {
      toast({ title: "오류", description: e.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const clearAll = () => setSelected({});

  const totalSelected = Object.values(selected).reduce((sum, set) => sum + set.size, 0);
  const dragRange = getDragRange();

  if (loading) return <div className="text-center py-8 text-muted-foreground text-sm">로딩 중...</div>;

  return (
    <Card className="p-4 border">
      <div className="flex items-center justify-between mb-2">
        <h4 className="font-semibold text-foreground text-base">가능한 시간 선택</h4>
        <div className="flex items-center gap-2">
          {totalSelected > 0 &&
          <Button size="sm" variant="ghost" className="text-xs h-7 px-3 text-muted-foreground" onClick={clearAll}>
              초기화
            </Button>
          }
          <Button size="sm" className="gap-1 text-xs h-8 px-4 font-semibold shadow-sm" onClick={handleSave} disabled={saving}>
            <Save className="h-3 w-3" /> {saving ? "저장 중..." : "저장"}
          </Button>
        </div>
      </div>

      <p className="text-muted-foreground mb-3 text-sm">
        클릭 또는 드래그하여 가능한 시간을 선택하세요. 다시 클릭하면 해제됩니다.
      </p>

      <div
        ref={gridRef}
        className="select-none overflow-x-auto flex justify-center"
        onTouchMove={handleTouchMove}
        onTouchEnd={handleMouseUp}>
        
        <div className="w-full" style={{ maxWidth: `${Math.min(dates.length * 80 + 44, 700)}px` }}>
          {/* Header row */}
          <div className="flex">
            <div className="w-11 shrink-0" />
            {dates.map((d) => {
              const parsed = parseISO(d);
              const dayOfWeek = parsed.getDay();
              const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
              return (
                <div
                  key={d}
                  className={cn(
                    "flex-1 text-center py-1.5 rounded-t-md",
                    isWeekend ? "text-muted-foreground bg-muted/30" : "text-foreground"
                  )}>
                  
                  <div className="text-[11px] sm:text-sm font-bold">{format(parsed, "EEE", { locale: ko })}</div>
                  <div className="text-[10px] sm:text-xs text-muted-foreground">{format(parsed, "M/d")}</div>
                </div>);

            })}
          </div>

          {/* Grid body */}
          <div className="border border-border/60 rounded-lg overflow-hidden bg-muted/10">
            {TIME_SLOTS.map((slot) => {
              const isHour = slot.endsWith(":00");
              const hour = parseInt(slot.slice(0, 2));
              return (
                <div key={slot} className="flex">
                  {/* Time label */}
                  <div
                    className={cn(
                      "w-11 shrink-0 text-[10px] sm:text-xs font-medium text-muted-foreground text-center flex items-center justify-center",
                      isHour ? "border-t border-border/40" : ""
                    )}
                    style={{ height: "18px" }}>
                    
                    {isHour ? `${hour}시` : ""}
                  </div>

                  {/* Date cells */}
                  {dates.map((dateStr) => {
                    const isSelected = selected[dateStr]?.has(slot);
                    const cellKey = `${dateStr}|${slot}`;
                    const isInDragRange = dragRange.has(cellKey);
                    const willBeSelected = isInDragRange ?
                    dragMode === "add" :
                    isSelected;

                    return (
                      <div
                        key={dateStr}
                        data-date={dateStr}
                        data-slot={slot}
                        className={cn(
                          "flex-1 border-l border-border/20 cursor-pointer transition-colors",
                          isHour && "border-t border-t-border/40",
                          !isHour && "border-t border-t-border/10"
                        )}
                        style={{ height: "18px" }}
                        onMouseDown={() => handleMouseDown(dateStr, slot)}
                        onMouseEnter={() => handleMouseEnter(dateStr, slot)}
                        onTouchStart={() => handleMouseDown(dateStr, slot)}>
                        
                        {willBeSelected &&
                        <div className="w-full h-full bg-primary/40" />
                        }
                      </div>);

                  })}
                </div>);

            })}
          </div>
        </div>
      </div>
    </Card>);

};

export default MeetingFreeInputGrid;