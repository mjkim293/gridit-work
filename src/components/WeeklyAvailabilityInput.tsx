import { useState, useEffect, useCallback, useRef } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";
import { Plus, Trash2, CalendarIcon, Save, Ban, Pencil, ChevronDown } from "lucide-react";
import { format } from "date-fns";
import { ko } from "date-fns/locale";
import { cn } from "@/lib/utils";

interface WeeklyAvailabilityInputProps {
  projectId: string;
  onSaved?: () => void;
}

interface TimeChunk {
  id?: string;
  start_time: string;
  end_time: string;
  memo: string;
}

interface BlockedDate {
  id?: string;
  start_date: string;
  end_date: string;
  start_time: string;
  end_time: string;
  is_all_day: boolean;
  memo: string;
}

const DAY_LABELS = ["월", "화", "수", "목", "금", "토", "일"];
const GRID_START_HOUR = 6;
const GRID_END_HOUR = 24;
const SLOT_MINUTES = 30;

// Generate time slots for the grid
function generateTimeSlots() {
  const slots: string[] = [];
  for (let h = GRID_START_HOUR; h < GRID_END_HOUR; h++) {
    slots.push(`${String(h).padStart(2, "0")}:00`);
    slots.push(`${String(h).padStart(2, "0")}:30`);
  }
  return slots;
}

const TIME_SLOTS = generateTimeSlots();

// Convert chunks to a set of selected slot keys for efficient lookup
function chunksToSlotSet(chunks: TimeChunk[]): Set<string> {
  const set = new Set<string>();
  chunks.forEach((c) => {
    const startMin = parseInt(c.start_time.split(":")[0]) * 60 + parseInt(c.start_time.split(":")[1]);
    const endMin = parseInt(c.end_time.split(":")[0]) * 60 + parseInt(c.end_time.split(":")[1]);
    for (let m = startMin; m < endMin; m += SLOT_MINUTES) {
      const h = Math.floor(m / 60);
      const mm = m % 60;
      const key = `${String(h).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
      if (TIME_SLOTS.includes(key)) set.add(key);
    }
  });
  return set;
}

// Convert a set of selected slots back to consolidated chunks
function slotSetToChunks(slotSet: Set<string>): TimeChunk[] {
  if (slotSet.size === 0) return [];
  const sorted = Array.from(slotSet).
  map((s) => parseInt(s.split(":")[0]) * 60 + parseInt(s.split(":")[1])).
  sort((a, b) => a - b);

  const chunks: TimeChunk[] = [];
  let start = sorted[0];
  let prev = sorted[0];

  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === prev + SLOT_MINUTES) {
      prev = sorted[i];
    } else {
      const endMin = prev + SLOT_MINUTES;
      chunks.push({
        start_time: `${String(Math.floor(start / 60)).padStart(2, "0")}:${String(start % 60).padStart(2, "0")}`,
        end_time: `${String(Math.floor(endMin / 60)).padStart(2, "0")}:${String(endMin % 60).padStart(2, "0")}`,
        memo: ""
      });
      start = sorted[i];
      prev = sorted[i];
    }
  }
  const endMin = prev + SLOT_MINUTES;
  chunks.push({
    start_time: `${String(Math.floor(start / 60)).padStart(2, "0")}:${String(start % 60).padStart(2, "0")}`,
    end_time: `${String(Math.floor(endMin / 60)).padStart(2, "0")}:${String(endMin % 60).padStart(2, "0")}`,
    memo: ""
  });
  return chunks;
}

const WeeklyAvailabilityInput = ({ projectId, onSaved }: WeeklyAvailabilityInputProps) => {
  const { user } = useAuth();
  const [weekly, setWeekly] = useState<Record<number, TimeChunk[]>>(() => {
    const init: Record<number, TimeChunk[]> = {};
    for (let i = 0; i < 7; i++) init[i] = [];
    return init;
  });
  const [blocked, setBlocked] = useState<BlockedDate[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingWeekly, setSavingWeekly] = useState(false);
  const [savingBlocked, setSavingBlocked] = useState(false);
  const [addingBlockedRange, setAddingBlockedRange] = useState(false);
  const [newBlockedStart, setNewBlockedStart] = useState<Date | undefined>();
  const [newBlockedEnd, setNewBlockedEnd] = useState<Date | undefined>();
  const [newBlockedMemo, setNewBlockedMemo] = useState("");
  const [newBlockedAllDay, setNewBlockedAllDay] = useState(false);
  const [newBlockedStartTime, setNewBlockedStartTime] = useState("09:00");
  const [newBlockedEndTime, setNewBlockedEndTime] = useState("18:00");
  const [newBlockedSingleDay, setNewBlockedSingleDay] = useState(true);
  const [blockedStartCalOpen, setBlockedStartCalOpen] = useState(false);
  const [blockedEndCalOpen, setBlockedEndCalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isEditingBlocked, setIsEditingBlocked] = useState(false);

  // Grid selection state
  const [gridSlots, setGridSlots] = useState<Record<number, Set<string>>>(() => {
    const init: Record<number, Set<string>> = {};
    for (let i = 0; i < 7; i++) init[i] = new Set();
    return init;
  });
  const [isDragging, setIsDragging] = useState(false);
  const [dragMode, setDragMode] = useState<"add" | "remove">("add");
  const [dragStartCell, setDragStartCell] = useState<{day: number;slot: string;} | null>(null);
  const [dragCurrentCell, setDragCurrentCell] = useState<{day: number;slot: string;} | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  const fetchData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const { data: wa } = await supabase.
      from("weekly_availability").
      select("*").
      eq("project_id", projectId).
      eq("user_id", user.id);

      const newWeekly: Record<number, TimeChunk[]> = {};
      for (let i = 0; i < 7; i++) newWeekly[i] = [];
      (wa || []).forEach((row: any) => {
        newWeekly[row.day_of_week].push({
          id: row.id,
          start_time: row.start_time?.slice(0, 5) || "09:00",
          end_time: row.end_time?.slice(0, 5) || "18:00",
          memo: row.memo || ""
        });
      });
      setWeekly(newWeekly);

      // If no data exists, start in editing mode
      const hasData = (wa || []).length > 0;
      if (!hasData) setIsEditing(true);

      // Initialize grid from chunks
      const newGrid: Record<number, Set<string>> = {};
      for (let i = 0; i < 7; i++) {
        newGrid[i] = chunksToSlotSet(newWeekly[i]);
      }
      setGridSlots(newGrid);

      const { data: bd } = await supabase.
      from("blocked_dates").
      select("*").
      eq("project_id", projectId).
      eq("user_id", user.id).
      order("start_date");

      setBlocked(
        (bd || []).map((b: any) => ({
          id: b.id,
          start_date: b.start_date,
          end_date: b.end_date,
          start_time: b.start_time?.slice(0, 5) || "",
          end_time: b.end_time?.slice(0, 5) || "",
          is_all_day: !b.start_time,
          memo: b.memo || ""
        }))
      );
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [projectId, user]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Sync grid changes back to weekly chunks
  const syncGridToWeekly = useCallback((newGrid: Record<number, Set<string>>) => {
    const newWeekly: Record<number, TimeChunk[]> = {};
    for (let i = 0; i < 7; i++) {
      newWeekly[i] = slotSetToChunks(newGrid[i]);
    }
    setWeekly(newWeekly);
  }, []);

  // Get drag range cells
  const getDragRange = useCallback(() => {
    if (!dragStartCell || !dragCurrentCell) return new Set<string>();
    if (dragStartCell.day !== dragCurrentCell.day) {
      // Multi-column drag
      const minDay = Math.min(dragStartCell.day, dragCurrentCell.day);
      const maxDay = Math.max(dragStartCell.day, dragCurrentCell.day);
      const startIdx = TIME_SLOTS.indexOf(dragStartCell.slot);
      const endIdx = TIME_SLOTS.indexOf(dragCurrentCell.slot);
      const minIdx = Math.min(startIdx, endIdx);
      const maxIdx = Math.max(startIdx, endIdx);
      const cells = new Set<string>();
      for (let d = minDay; d <= maxDay; d++) {
        for (let i = minIdx; i <= maxIdx; i++) {
          cells.add(`${d}-${TIME_SLOTS[i]}`);
        }
      }
      return cells;
    }
    const startIdx = TIME_SLOTS.indexOf(dragStartCell.slot);
    const endIdx = TIME_SLOTS.indexOf(dragCurrentCell.slot);
    const minIdx = Math.min(startIdx, endIdx);
    const maxIdx = Math.max(startIdx, endIdx);
    const cells = new Set<string>();
    for (let i = minIdx; i <= maxIdx; i++) {
      cells.add(`${dragStartCell.day}-${TIME_SLOTS[i]}`);
    }
    return cells;
  }, [dragStartCell, dragCurrentCell]);

  const handleMouseDown = (day: number, slot: string) => {
    const isSelected = gridSlots[day].has(slot);
    setDragMode(isSelected ? "remove" : "add");
    setIsDragging(true);
    setDragStartCell({ day, slot });
    setDragCurrentCell({ day, slot });
  };

  const handleMouseEnter = (day: number, slot: string) => {
    if (!isDragging) return;
    setDragCurrentCell({ day, slot });
  };

  const handleMouseUp = () => {
    if (!isDragging || !dragStartCell) {
      setIsDragging(false);
      setDragStartCell(null);
      setDragCurrentCell(null);
      return;
    }

    const range = getDragRange();
    setGridSlots((prev) => {
      const next = { ...prev };
      for (let d = 0; d < 7; d++) {
        next[d] = new Set(prev[d]);
      }
      range.forEach((key) => {
        const [dayStr, slot] = [key.split("-")[0], key.substring(key.indexOf("-") + 1)];
        const day = parseInt(dayStr);
        if (dragMode === "add") {
          next[day].add(slot);
        } else {
          next[day].delete(slot);
        }
      });
      syncGridToWeekly(next);
      return next;
    });

    setIsDragging(false);
    setDragStartCell(null);
    setDragCurrentCell(null);
  };

  // Touch support
  const handleTouchStart = (day: number, slot: string) => {
    handleMouseDown(day, slot);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isDragging) return;
    const touch = e.touches[0];
    const el = document.elementFromPoint(touch.clientX, touch.clientY);
    if (el) {
      const day = el.getAttribute("data-day");
      const slot = el.getAttribute("data-slot");
      if (day !== null && slot !== null) {
        setDragCurrentCell({ day: parseInt(day), slot });
      }
    }
  };

  useEffect(() => {
    const handleGlobalMouseUp = () => {
      if (isDragging) handleMouseUp();
    };
    window.addEventListener("mouseup", handleGlobalMouseUp);
    return () => window.removeEventListener("mouseup", handleGlobalMouseUp);
  });

  const addBlockedDate = () => {
    if (!newBlockedStart) return;
    const startStr = format(newBlockedStart, "yyyy-MM-dd");
    const endStr = newBlockedEnd ? format(newBlockedEnd, "yyyy-MM-dd") : startStr;
    setBlocked((prev) => [...prev, {
      start_date: startStr,
      end_date: endStr,
      start_time: newBlockedAllDay ? "" : newBlockedStartTime,
      end_time: newBlockedAllDay ? "" : newBlockedEndTime,
      is_all_day: newBlockedAllDay,
      memo: newBlockedMemo
    }]);
    setNewBlockedStart(undefined);
    setNewBlockedEnd(undefined);
    setNewBlockedMemo("");
    setNewBlockedAllDay(false);
    setNewBlockedStartTime("09:00");
    setNewBlockedEndTime("18:00");
    setNewBlockedSingleDay(true);
    setAddingBlockedRange(false);
  };

  const removeBlocked = (idx: number) => {
    setBlocked((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSaveWeekly = async () => {
    if (!user) return;
    setSavingWeekly(true);
    try {
      await supabase.from("weekly_availability").delete().eq("project_id", projectId).eq("user_id", user.id);
      const waRows: any[] = [];
      for (let day = 0; day < 7; day++) {
        for (const chunk of weekly[day]) {
          waRows.push({
            project_id: projectId,
            user_id: user.id,
            day_of_week: day,
            start_time: chunk.start_time,
            end_time: chunk.end_time,
            memo: chunk.memo || null
          });
        }
      }
      if (waRows.length > 0) {
        const { error } = await supabase.from("weekly_availability").insert(waRows);
        if (error) throw error;
      }
      toast({ title: "주간 가용 시간이 저장되었습니다" });
      setIsEditing(false);
      fetchData();
      onSaved?.();
    } catch (e: any) {
      toast({ title: "저장 오류", description: e.message, variant: "destructive" });
    } finally {
      setSavingWeekly(false);
    }
  };

  const handleSaveBlocked = async () => {
    if (!user) return;
    setSavingBlocked(true);
    try {
      await supabase.from("blocked_dates").delete().eq("project_id", projectId).eq("user_id", user.id);
      if (blocked.length > 0) {
        const bdRows = blocked.map((b) => ({
          project_id: projectId,
          user_id: user.id,
          start_date: b.start_date,
          end_date: b.end_date,
          start_time: b.is_all_day ? null : b.start_time,
          end_time: b.is_all_day ? null : b.end_time,
          memo: b.memo || null
        }));
        const { error } = await supabase.from("blocked_dates").insert(bdRows);
        if (error) throw error;
      }
      toast({ title: "불가능한 일정이 저장되었습니다" });
      setIsEditingBlocked(false);
      fetchData();
      onSaved?.();
    } catch (e: any) {
      toast({ title: "저장 오류", description: e.message, variant: "destructive" });
    } finally {
      setSavingBlocked(false);
    }
  };

  const clearAll = () => {
    const newGrid: Record<number, Set<string>> = {};
    for (let i = 0; i < 7; i++) newGrid[i] = new Set();
    setGridSlots(newGrid);
    syncGridToWeekly(newGrid);
  };

  const dragRange = getDragRange();

  // Compute summary for display under grid
  const summaryLines = DAY_LABELS.map((label, day) => {
    const chunks = weekly[day];
    if (chunks.length === 0) return null;
    return { label, chunks };
  }).filter(Boolean);

  if (loading) {
    return <Card className="p-6 text-center text-sm text-muted-foreground border">로딩 중...</Card>;
  }

  return (
    <div className="space-y-6">
      {/* Weekly availability - Grid */}
      <Card className="p-4 border">
        <div className="flex items-center justify-between mb-2">
          <h4 className="font-semibold text-foreground text-base">주간 가용 시간</h4>
          <div className="flex gap-1.5">
            {!isEditing && summaryLines.length > 0 &&
            <Button size="sm" variant="outline" className="text-xs h-7 gap-1" onClick={() => setIsEditing(true)}>
                <Pencil className="h-3 w-3" /> 수정하기
              </Button>
            }
            {isEditing &&
            <Button size="sm" variant="ghost" className="text-[10px] h-6 px-2 text-muted-foreground" onClick={clearAll}>
                초기화
              </Button>
            }
          </div>
        </div>

        {!isEditing ? (
        /* Read-only summary view */
        summaryLines.length > 0 ?
        <div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {summaryLines.map((item: any) =>
            <div key={item.label} className="flex items-start gap-1.5 px-2 py-1.5 rounded-md bg-accent/40 border border-accent/60">
                    <span className="font-bold text-accent-foreground shrink-0 mt-px text-sm">{item.label}</span>
                    <div className="flex flex-col gap-0">
                      {item.chunks.map((c: TimeChunk, i: number) =>
                <span key={i} className="text-accent-foreground/80 text-sm">
                          {c.start_time}~{c.end_time}
                        </span>
                )}
                    </div>
                  </div>
            )}
              </div>
            </div> :

        <div className="text-center py-6">
              <p className="text-xs text-muted-foreground mb-3">아직 가용 시간이 설정되지 않았습니다.</p>
              <div className="flex flex-col items-center gap-2">
                <Button size="sm" variant="outline" className="text-xs gap-1" onClick={() => setIsEditing(true)}>
                  <Pencil className="h-3 w-3" /> 가용 시간 설정하기
                </Button>
                <Button size="sm" variant="ghost" className="text-xs text-muted-foreground" onClick={handleSaveWeekly} disabled={savingWeekly}>
                  {savingWeekly ? "저장 중..." : "가용 시간 없이 응답 완료"}
                </Button>
              </div>
            </div>) : (


        /* Editing view */
        <>
            <p className="text-xs text-muted-foreground mb-3">
              클릭 또는 드래그하여 가능한 시간을 선택하세요. 다시 클릭하면 해제됩니다.
            </p>

            {/* Time Grid */}
            <div
            ref={gridRef}
            className="select-none overflow-x-auto flex justify-center"
            onTouchMove={handleTouchMove}
            onTouchEnd={handleMouseUp}>
            
              <div className="w-full max-w-[560px]">
                {/* Header row */}
                <div className="flex">
                  <div className="w-11 shrink-0" />
                  {DAY_LABELS.map((label, day) =>
                <div
                  key={day}
                  className={cn(
                    "flex-1 text-center text-[11px] sm:text-sm font-bold py-1.5 rounded-t-md",
                    day >= 5 ? "text-muted-foreground bg-muted/30" : "text-foreground"
                  )}>
                  
                      {label}
                    </div>
                )}
                </div>

                {/* Grid body */}
                <div className="border border-border/60 rounded-lg overflow-hidden bg-muted/10">
                  {TIME_SLOTS.map((slot) => {
                  const isHour = slot.endsWith(":00");
                  const hour = parseInt(slot.slice(0, 2));
                  return (
                    <div key={slot} className="flex">
                        {/* Time label */}
                        <div className={cn(
                        "w-11 shrink-0 text-[10px] sm:text-xs font-medium text-muted-foreground text-center flex items-center justify-center",
                        isHour ? "border-t border-border/40" : ""
                      )}
                      style={{ height: "18px" }}>
                        
                          {isHour ? `${hour}시` : ""}
                        </div>

                        {/* Day cells */}
                        {DAY_LABELS.map((_, day) => {
                        const isSelected = gridSlots[day].has(slot);
                        const cellKey = `${day}-${slot}`;
                        const isInDragRange = dragRange.has(cellKey);
                        const willBeSelected = isInDragRange ?
                        dragMode === "add" :
                        isSelected;

                        return (
                          <div
                            key={day}
                            data-day={day}
                            data-slot={slot}
                            className={cn(
                              "flex-1 border-l border-border/20 cursor-pointer transition-colors",
                              isHour && "border-t border-t-border/40",
                              !isHour && "border-t border-t-border/10"
                            )}
                            style={{ height: "18px" }}
                            onMouseDown={() => handleMouseDown(day, slot)}
                            onMouseEnter={() => handleMouseEnter(day, slot)}
                            onTouchStart={() => handleTouchStart(day, slot)}>
                            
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

            {/* Summary */}
            {summaryLines.length > 0 &&
          <div className="mt-3 pt-3 border-t border-border/30">
                <p className="text-[10px] sm:text-xs font-medium text-muted-foreground mb-2">선택된 시간</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {summaryLines.map((item: any) =>
              <div key={item.label} className="flex items-start gap-1.5 px-2 py-1.5 rounded-md bg-accent/40 border border-accent/60">
                      <span className="text-[10px] sm:text-xs font-bold text-accent-foreground shrink-0 mt-px">{item.label}</span>
                      <div className="flex flex-col gap-0">
                        {item.chunks.map((c: TimeChunk, i: number) =>
                  <span key={i} className="text-[10px] sm:text-xs text-accent-foreground/80">
                            {c.start_time}~{c.end_time}
                          </span>
                  )}
                      </div>
                    </div>
              )}
                </div>
              </div>
          }

            <div className="flex justify-end gap-2 mt-4">
              {summaryLines.length > 0 &&
            <Button size="sm" variant="ghost" className="text-xs" onClick={() => {fetchData();setIsEditing(false);}}>
                  취소
                </Button>
            }
              <Button onClick={handleSaveWeekly} disabled={savingWeekly} size="sm" className="gap-1.5 text-xs">
                <Save className="h-3.5 w-3.5" /> {savingWeekly ? "저장 중..." : "저장하기"}
              </Button>
            </div>
          </>)
        }
      </Card>

      {/* Blocked dates - collapsible */}
      <Collapsible defaultOpen={false}>
        <Card className="p-4 border">
          <CollapsibleTrigger className="flex items-center justify-between w-full">
            <h4 className="font-semibold text-foreground text-base">불가능한 일정</h4>
            <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform duration-200 [[data-state=open]>&]:rotate-180" />
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-3">
        {!isEditingBlocked ? (
        /* Read-only view */
        blocked.length > 0 ?
        <div>
          <div className="flex justify-end mb-2">
            <Button size="sm" variant="outline" className="text-xs h-7 gap-1" onClick={() => setIsEditingBlocked(true)}>
              <Pencil className="h-3 w-3" /> 수정하기
            </Button>
          </div>
          <div className="space-y-1.5">
              {blocked.map((b, idx) =>
          <div key={idx} className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-destructive/5 border border-destructive/20 text-xs">
                  <span className="font-medium text-foreground">
                    {b.start_date === b.end_date ?
              format(new Date(b.start_date + "T00:00"), "M/d (EEE)", { locale: ko }) :
              `${format(new Date(b.start_date + "T00:00"), "M/d", { locale: ko })} ~ ${format(new Date(b.end_date + "T00:00"), "M/d", { locale: ko })}`}
                  </span>
                  {b.is_all_day ?
            <span className="text-muted-foreground">(종일)</span> :

            <span className="text-muted-foreground">{b.start_time}~{b.end_time}</span>
            }
                  {b.memo && <span className="text-muted-foreground italic">{b.memo}</span>}
                </div>
          )}
            </div>
        </div> :

        <div className="text-center py-4">
              <p className="text-xs text-muted-foreground mb-3">등록된 일정이 없습니다.</p>
              <Button size="sm" variant="outline" className="text-xs gap-1" onClick={() => setIsEditingBlocked(true)}>
                <Plus className="h-3 w-3" /> 일정 추가하기
              </Button>
            </div>) : (


        /* Editing view */
        <>
            <p className="text-xs text-muted-foreground mb-3">
              불가능한 날짜/시간을 추가하세요.<br />
              종일 또는 특정 시간대를 지정할 수 있습니다.
            </p>

            {blocked.length > 0 &&
          <div className="space-y-1.5 mb-3">
                {blocked.map((b, idx) =>
            <div key={idx} className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-destructive/5 border border-destructive/20 text-xs">
                    <span className="font-medium text-foreground">
                      {b.start_date === b.end_date ?
                format(new Date(b.start_date + "T00:00"), "M/d (EEE)", { locale: ko }) :
                `${format(new Date(b.start_date + "T00:00"), "M/d", { locale: ko })} ~ ${format(new Date(b.end_date + "T00:00"), "M/d", { locale: ko })}`}
                    </span>
                    {b.is_all_day ?
              <span className="text-muted-foreground">(종일)</span> :

              <span className="text-muted-foreground">{b.start_time}~{b.end_time}</span>
              }
                    {b.memo && <span className="text-muted-foreground italic">{b.memo}</span>}
                    <Button
                size="sm"
                variant="ghost"
                className="h-5 w-5 p-0 ml-auto text-muted-foreground hover:text-destructive"
                onClick={() => removeBlocked(idx)}>
                
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
            )}
              </div>
          }

            {addingBlockedRange ?
          <div className="space-y-3 p-3 rounded-lg border border-border bg-secondary/30">
                <div className="flex items-center gap-2">
                  <button onClick={() => {setNewBlockedSingleDay(true);setNewBlockedEnd(undefined);}} className={cn("text-xs font-medium px-2.5 py-1 rounded-full border transition-colors", newBlockedSingleDay ? "bg-primary text-primary-foreground border-primary" : "bg-secondary text-foreground border-border")}>하루</button>
                  <button onClick={() => setNewBlockedSingleDay(false)} className={cn("text-xs font-medium px-2.5 py-1 rounded-full border transition-colors", !newBlockedSingleDay ? "bg-primary text-primary-foreground border-primary" : "bg-secondary text-foreground border-border")}>기간</button>
                </div>
                <div className="flex gap-2 flex-wrap items-center">
                  <Popover open={blockedStartCalOpen} onOpenChange={setBlockedStartCalOpen}>
                    <PopoverTrigger asChild>
                      <Button variant="outline" size="sm" className={cn("h-8 text-xs gap-1", !newBlockedStart && "text-muted-foreground")}>
                        <CalendarIcon className="h-3 w-3" />
                        {newBlockedStart ? format(newBlockedStart, "M/d (EEE)", { locale: ko }) : "날짜 선택"}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar mode="single" selected={newBlockedStart} onSelect={(d) => {setNewBlockedStart(d);setBlockedStartCalOpen(false);}} className={cn("p-3 pointer-events-auto")} locale={ko} />
                    </PopoverContent>
                  </Popover>
                  {!newBlockedSingleDay &&
              <>
                      <span className="text-xs text-muted-foreground">~</span>
                      <Popover open={blockedEndCalOpen} onOpenChange={setBlockedEndCalOpen}>
                        <PopoverTrigger asChild>
                          <Button variant="outline" size="sm" className={cn("h-8 text-xs gap-1", !newBlockedEnd && "text-muted-foreground")}>
                            <CalendarIcon className="h-3 w-3" />
                            {newBlockedEnd ? format(newBlockedEnd, "M/d (EEE)", { locale: ko }) : "종료일"}
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                          <Calendar mode="single" selected={newBlockedEnd} onSelect={(d) => {setNewBlockedEnd(d);setBlockedEndCalOpen(false);}} className={cn("p-3 pointer-events-auto")} locale={ko} />
                        </PopoverContent>
                      </Popover>
                    </>
              }
                </div>
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Checkbox id="blocked-all-day" checked={newBlockedAllDay} onCheckedChange={(v) => setNewBlockedAllDay(!!v)} />
                    <label htmlFor="blocked-all-day" className="text-xs cursor-pointer">종일</label>
                  </div>
                  {!newBlockedAllDay &&
              <div className="flex items-center gap-1.5">
                      <Input type="time" value={newBlockedStartTime} onChange={(e) => setNewBlockedStartTime(e.target.value)} className="h-7 w-[100px] text-xs" />
                      <span className="text-xs text-muted-foreground">~</span>
                      <Input type="time" value={newBlockedEndTime} onChange={(e) => setNewBlockedEndTime(e.target.value)} className="h-7 w-[100px] text-xs" />
                    </div>
              }
                </div>
                <Input placeholder="사유 메모 (선택)" value={newBlockedMemo} onChange={(e) => setNewBlockedMemo(e.target.value)} className="h-8 text-xs" />
                <div className="flex gap-2">
                  <Button size="sm" className="text-xs h-7" onClick={addBlockedDate} disabled={!newBlockedStart}>추가</Button>
                  <Button size="sm" variant="ghost" className="text-xs h-7" onClick={() => setAddingBlockedRange(false)}>취소</Button>
                </div>
              </div> :

          <Button size="sm" variant="outline" className="text-xs gap-1" onClick={() => setAddingBlockedRange(true)}>
                <Plus className="h-3 w-3" /> 불가 날짜 추가
              </Button>
          }

            <div className="flex justify-end gap-2 mt-4">
              <Button size="sm" variant="ghost" className="text-xs" onClick={() => {fetchData();setIsEditingBlocked(false);}}>
                취소
              </Button>
              <Button onClick={handleSaveBlocked} disabled={savingBlocked} size="sm" className="gap-1.5 text-xs">
                <Save className="h-3.5 w-3.5" /> {savingBlocked ? "저장 중..." : "저장하기"}
              </Button>
            </div>
          </>)
        }
          </CollapsibleContent>
        </Card>
      </Collapsible>
    </div>);

};

export default WeeklyAvailabilityInput;