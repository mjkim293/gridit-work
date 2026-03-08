import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { CalendarPlus, X } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { ko } from "date-fns/locale";
import { cn } from "@/lib/utils";

interface AddTimeSlotsDialogProps {
  projectId: string;
  onCreated: () => void;
}

const HOURS = Array.from({ length: 13 }, (_, i) => i + 8); // 8~20

const AddTimeSlotsDialog = ({ projectId, onCreated }: AddTimeSlotsDialogProps) => {
  const [open, setOpen] = useState(false);
  // Map: date ISO string → Set of selected hours
  const [dateHours, setDateHours] = useState<Map<string, Set<number>>>(new Map());
  const [loading, setLoading] = useState(false);

  const selectedDates = [...dateHours.keys()].sort();

  const handleDateSelect = (dates: Date[] | undefined) => {
    if (!dates) return;
    const newMap = new Map(dateHours);
    const newKeys = new Set(dates.map((d) => format(d, "yyyy-MM-dd")));

    // Remove deselected dates
    for (const key of dateHours.keys()) {
      if (!newKeys.has(key)) newMap.delete(key);
    }
    // Add new dates
    for (const d of dates) {
      const key = format(d, "yyyy-MM-dd");
      if (!newMap.has(key)) newMap.set(key, new Set());
    }
    setDateHours(newMap);
  };

  const toggleHour = (dateKey: string, hour: number) => {
    setDateHours((prev) => {
      const next = new Map(prev);
      const hours = new Set(next.get(dateKey) || []);
      if (hours.has(hour)) hours.delete(hour);
      else hours.add(hour);
      next.set(dateKey, hours);
      return next;
    });
  };

  const removeDate = (dateKey: string) => {
    setDateHours((prev) => {
      const next = new Map(prev);
      next.delete(dateKey);
      return next;
    });
  };

  const totalSlots = [...dateHours.values()].reduce((sum, s) => sum + s.size, 0);

  const handleSubmit = async () => {
    if (totalSlots === 0) {
      toast({ title: "시간대를 선택해주세요", variant: "destructive" });
      return;
    }

    setLoading(true);
    try {
      const rows: { project_id: string; date: string; start_time: string; end_time: string; required_members: number }[] = [];
      dateHours.forEach((hours, dateKey) => {
        [...hours].sort((a, b) => a - b).forEach((h) => {
          rows.push({
            project_id: projectId,
            date: dateKey,
            start_time: `${String(h).padStart(2, "0")}:00`,
            end_time: `${String(h + 1).padStart(2, "0")}:00`,
            required_members: 1,
          });
        });
      });

      const { error } = await supabase.from("time_slots").insert(rows);
      if (error) throw error;

      toast({ title: `${rows.length}개 시간 슬롯이 등록되었습니다` });
      resetState();
      setOpen(false);
      onCreated();
    } catch (e: any) {
      toast({ title: "오류", description: e.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const resetState = () => {
    setDateHours(new Map());
  };

  const calendarDates = selectedDates.map((d) => new Date(d + "T00:00:00"));

  return (
    <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) resetState(); }}>
      <DialogTrigger asChild>
        <Button size="sm" className="gap-1.5">
          <CalendarPlus className="h-4 w-4" /> 시간 슬롯 추가
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto mx-2 sm:mx-auto">
        <DialogHeader>
          <DialogTitle>시간 슬롯 등록</DialogTitle>
        </DialogHeader>

        <div className="grid grid-cols-1 md:grid-cols-[auto_1fr] gap-4 sm:gap-6">
          {/* Left: Calendar */}
          <div>
            <p className="text-sm text-muted-foreground mb-2">날짜를 클릭하세요 (복수 선택)</p>
            <Calendar
              mode="multiple"
              selected={calendarDates}
              onSelect={handleDateSelect}
              className={cn("p-3 pointer-events-auto")}
              locale={ko}
            />
          </div>

          {/* Right: Per-date time selection */}
          <div className="space-y-4 min-w-0">
            {selectedDates.length === 0 ? (
              <div className="flex items-center justify-center h-full text-sm text-muted-foreground">
                왼쪽 캘린더에서 날짜를 선택하세요
              </div>
            ) : (
              <>
                <p className="text-sm text-muted-foreground">각 날짜별로 시간대를 선택하세요</p>
                {selectedDates.map((dateKey) => {
                  const hours = dateHours.get(dateKey) || new Set();
                  const dateObj = new Date(dateKey + "T00:00:00");
                  return (
                    <div key={dateKey} className="p-3 rounded-lg border bg-card">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-sm font-semibold text-foreground">
                          {format(dateObj, "M월 d일 (EEE)", { locale: ko })}
                        </span>
                        <button onClick={() => removeDate(dateKey)} className="text-muted-foreground hover:text-destructive">
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {HOURS.map((h) => {
                          const isSelected = hours.has(h);
                          return (
                            <button
                              key={h}
                              onClick={() => toggleHour(dateKey, h)}
                              className={cn(
                                "py-1.5 px-2.5 rounded-md text-xs font-medium transition-all border",
                                isSelected
                                  ? "bg-primary text-primary-foreground border-primary"
                                  : "bg-secondary/50 text-secondary-foreground border-transparent hover:bg-secondary"
                              )}
                            >
                              {h}:00
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </>
            )}

            {totalSlots > 0 && (
              <Button onClick={handleSubmit} disabled={loading} className="w-full">
                {loading ? "등록 중..." : `${totalSlots}개 시간 슬롯 등록`}
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default AddTimeSlotsDialog;
