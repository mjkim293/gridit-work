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
  dateStart: string;
  dateEnd: string;
  onSaved?: () => void;
}

const HOUR_START = 8;
const HOUR_END = 22;
const SLOT_MINUTES = 30;
const SLOTS_PER_DAY = ((HOUR_END - HOUR_START) * 60) / SLOT_MINUTES;

function timeLabel(slotIdx: number): string {
  const totalMin = HOUR_START * 60 + slotIdx * SLOT_MINUTES;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

const MeetingFreeInputGrid = ({ projectId, dateStart, dateEnd, onSaved }: MeetingFreeInputGridProps) => {
  const { user } = useAuth();
  // selected[dateStr] = Set of slot indices
  const [selected, setSelected] = useState<Record<string, Set<number>>>({});
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [dragMode, setDragMode] = useState<"add" | "remove">("add");
  const gridRef = useRef<HTMLDivElement>(null);

  const dates = (() => {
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
      const { data } = await supabase
        .from("meeting_availability")
        .select("date, start_time")
        .eq("project_id", projectId)
        .eq("user_id", user.id);

      const sel: Record<string, Set<number>> = {};
      (data || []).forEach((row: any) => {
        const d = row.date;
        const [h, m] = row.start_time.split(":").map(Number);
        const totalMin = h * 60 + m;
        const idx = (totalMin - HOUR_START * 60) / SLOT_MINUTES;
        if (idx >= 0 && idx < SLOTS_PER_DAY) {
          if (!sel[d]) sel[d] = new Set();
          sel[d].add(idx);
        }
      });
      setSelected(sel);
      setLoading(false);
    };
    load();
  }, [user, projectId]);

  const toggleSlot = useCallback((dateStr: string, slotIdx: number, mode: "add" | "remove") => {
    setSelected((prev) => {
      const next = { ...prev };
      const set = new Set(next[dateStr] || []);
      if (mode === "add") {
        set.add(slotIdx);
      } else {
        set.delete(slotIdx);
      }
      next[dateStr] = set;
      return next;
    });
  }, []);

  const handleMouseDown = (dateStr: string, slotIdx: number) => {
    const isSelected = selected[dateStr]?.has(slotIdx);
    const mode = isSelected ? "remove" : "add";
    setDragMode(mode);
    setIsDragging(true);
    toggleSlot(dateStr, slotIdx, mode);
  };

  const handleMouseEnter = (dateStr: string, slotIdx: number) => {
    if (!isDragging) return;
    toggleSlot(dateStr, slotIdx, dragMode);
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  useEffect(() => {
    const up = () => setIsDragging(false);
    window.addEventListener("mouseup", up);
    window.addEventListener("touchend", up);
    return () => {
      window.removeEventListener("mouseup", up);
      window.removeEventListener("touchend", up);
    };
  }, []);

  const handleSave = async () => {
    if (!user) return;
    setSaving(true);
    try {
      // Delete existing
      await supabase
        .from("meeting_availability")
        .delete()
        .eq("project_id", projectId)
        .eq("user_id", user.id);

      // Build rows
      const rows: { project_id: string; user_id: string; date: string; start_time: string; end_time: string }[] = [];
      Object.entries(selected).forEach(([dateStr, slotSet]) => {
        slotSet.forEach((idx) => {
          const start = timeLabel(idx);
          const endMin = HOUR_START * 60 + (idx + 1) * SLOT_MINUTES;
          const endH = Math.floor(endMin / 60);
          const endM = endMin % 60;
          const end = `${String(endH).padStart(2, "0")}:${String(endM).padStart(2, "0")}`;
          rows.push({ project_id: projectId, user_id: user.id, date: dateStr, start_time: start, end_time: end });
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

  const clearAll = () => {
    setSelected({});
  };

  const totalSelected = Object.values(selected).reduce((sum, set) => sum + set.size, 0);

  if (loading) return <div className="text-center py-8 text-muted-foreground text-sm">로딩 중...</div>;

  return (
    <Card className="p-4 border">
      <div className="flex items-center justify-between mb-3">
        <h4 className="text-sm font-semibold text-foreground">가능한 시간 선택</h4>
        <div className="flex items-center gap-2">
          {totalSelected > 0 && (
            <Button size="sm" variant="ghost" className="gap-1 text-xs h-7" onClick={clearAll}>
              <Trash2 className="h-3 w-3" /> 초기화
            </Button>
          )}
          <Button size="sm" className="gap-1 text-xs h-7" onClick={handleSave} disabled={saving}>
            <Save className="h-3 w-3" /> {saving ? "저장 중..." : "저장"}
          </Button>
        </div>
      </div>

      <p className="text-xs text-muted-foreground mb-3">
        드래그하여 가능한 시간을 선택하세요 ({totalSelected}개 선택됨)
      </p>

      <div className="overflow-x-auto" ref={gridRef}>
        <div className="inline-grid select-none" style={{ gridTemplateColumns: `48px repeat(${dates.length}, minmax(60px, 1fr))` }}>
          {/* Header row */}
          <div className="sticky left-0 bg-background z-10" />
          {dates.map((d) => (
            <div key={d} className="text-center text-[10px] font-semibold text-foreground pb-1 px-0.5">
              <div>{format(parseISO(d), "M/d", { locale: ko })}</div>
              <div className="text-muted-foreground">{format(parseISO(d), "EEE", { locale: ko })}</div>
            </div>
          ))}

          {/* Time rows */}
          {Array.from({ length: SLOTS_PER_DAY }, (_, slotIdx) => (
            <>
              <div
                key={`label-${slotIdx}`}
                className="sticky left-0 bg-background z-10 text-[9px] text-muted-foreground pr-1 flex items-center justify-end h-5"
              >
                {slotIdx % 2 === 0 ? timeLabel(slotIdx) : ""}
              </div>
              {dates.map((dateStr) => {
                const isSelected = selected[dateStr]?.has(slotIdx);
                return (
                  <div
                    key={`${dateStr}-${slotIdx}`}
                    onMouseDown={() => handleMouseDown(dateStr, slotIdx)}
                    onMouseEnter={() => handleMouseEnter(dateStr, slotIdx)}
                    onTouchStart={() => handleMouseDown(dateStr, slotIdx)}
                    className={cn(
                      "h-5 border-r border-b border-border/30 cursor-pointer transition-colors",
                      slotIdx % 2 === 0 && "border-t border-t-border/50",
                      isSelected
                        ? "bg-primary/40 hover:bg-primary/50"
                        : "bg-background hover:bg-muted/40"
                    )}
                  />
                );
              })}
            </>
          ))}
        </div>
      </div>
    </Card>
  );
};

export default MeetingFreeInputGrid;
