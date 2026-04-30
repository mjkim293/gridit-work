import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CalendarPlus, X, Plus, Copy, Check, Sparkles, Loader2 } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { ko } from "date-fns/locale";
import { cn } from "@/lib/utils";

interface AddTimeSlotsDialogProps {
  projectId: string;
  surveyType?: "time" | "date";
  onCreated: () => void;
}

interface TimeRange {
  id: string;
  start: string;
  end: string;
}

let nextId = 0;
const genId = () => `tr-${++nextId}`;

const AddTimeSlotsDialog = ({ projectId, surveyType = "time", onCreated }: AddTimeSlotsDialogProps) => {
  const [open, setOpen] = useState(false);
  // Map: date ISO string → TimeRange[]
  const [dateSlots, setDateSlots] = useState<Map<string, TimeRange[]>>(new Map());
  const [loading, setLoading] = useState(false);
  const [aiMode, setAiMode] = useState(false);
  const [aiInput, setAiInput] = useState("");
  const [aiLoading, setAiLoading] = useState(false);

  const selectedDates = [...dateSlots.keys()].sort();

  const runAiParse = async () => {
    if (!aiInput.trim()) return;
    setAiLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("parse-slots", {
        body: { input: aiInput, referenceDate: format(new Date(), "yyyy-MM-dd") },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      const slots: { date: string; start_time: string; end_time: string }[] = data?.slots || [];
      if (slots.length === 0) {
        toast({
          title: "슬롯을 만들지 못했어요",
          description: data?.notes || "더 구체적으로 입력해주세요. 예: '다음주 월수금 오후 2-4시'",
          variant: "destructive",
        });
        return;
      }
      // Merge into dateSlots
      const next = new Map(dateSlots);
      for (const s of slots) {
        const list = [...(next.get(s.date) || [])];
        // Avoid exact duplicates
        if (!list.some((r) => r.start === s.start_time && r.end === s.end_time)) {
          list.push({ id: genId(), start: s.start_time, end: s.end_time });
        }
        list.sort((a, b) => a.start.localeCompare(b.start));
        next.set(s.date, list);
      }
      setDateSlots(next);
      toast({ title: `${slots.length}개 시간대를 추가했어요`, description: "확인 후 등록 버튼을 눌러주세요." });
      setAiInput("");
      setAiMode(false);
    } catch (e: any) {
      toast({ title: "AI 입력 오류", description: e.message, variant: "destructive" });
    } finally {
      setAiLoading(false);
    }
  };

  const handleDateSelect = (dates: Date[] | undefined) => {
    if (!dates) return;
    const newMap = new Map(dateSlots);
    const newKeys = new Set(dates.map((d) => format(d, "yyyy-MM-dd")));

    for (const key of dateSlots.keys()) {
      if (!newKeys.has(key)) newMap.delete(key);
    }
    for (const d of dates) {
      const key = format(d, "yyyy-MM-dd");
      if (!newMap.has(key)) newMap.set(key, []);
    }
    setDateSlots(newMap);
  };

  const removeDate = (dateKey: string) => {
    setDateSlots((prev) => {
      const next = new Map(prev);
      next.delete(dateKey);
      return next;
    });
  };

  const addTimeRange = (dateKey: string) => {
    setDateSlots((prev) => {
      const next = new Map(prev);
      const list = [...(next.get(dateKey) || [])];
      list.push({ id: genId(), start: "", end: "" });
      next.set(dateKey, list);
      return next;
    });
  };

  const autoCompleteTime = (value: string): string => {
    const v = value.trim();
    if (!v) return v;
    // "11" → "11:00", "9" → "09:00"
    if (/^\d{1,2}$/.test(v)) {
      return v.padStart(2, "0") + ":00";
    }
    // "11:3" → "11:30"
    if (/^\d{1,2}:\d$/.test(v)) {
      return v + "0";
    }
    return v;
  };

  const updateTimeRange = (dateKey: string, rangeId: string, field: "start" | "end", value: string) => {
    setDateSlots((prev) => {
      const next = new Map(prev);
      let list = (next.get(dateKey) || []).map((r) =>
        r.id === rangeId ? { ...r, [field]: value } : r
      );
      // Auto-sort by start time when both start values are complete (HH:MM)
      const timeRegex = /^\d{2}:\d{2}$/;
      if (list.every((r) => !r.start || timeRegex.test(r.start))) {
        list = list.sort((a, b) => {
          if (!a.start) return 1;
          if (!b.start) return -1;
          return a.start.localeCompare(b.start);
        });
      }
      next.set(dateKey, list);
      return next;
    });
  };

  const handleTimeBlur = (dateKey: string, rangeId: string, field: "start" | "end", value: string) => {
    const completed = autoCompleteTime(value);
    if (completed !== value) {
      updateTimeRange(dateKey, rangeId, field, completed);
    }
  };

  const removeTimeRange = (dateKey: string, rangeId: string) => {
    setDateSlots((prev) => {
      const next = new Map(prev);
      const list = (next.get(dateKey) || []).filter((r) => r.id !== rangeId);
      next.set(dateKey, list);
      return next;
    });
  };

  // Apply one date's time ranges to selected other dates
  const [applySource, setApplySource] = useState<string | null>(null);
  const [applyTargets, setApplyTargets] = useState<Set<string>>(new Set());

  const applyToAll = (sourceDate: string) => {
    const sourceRanges = dateSlots.get(sourceDate) || [];
    if (sourceRanges.length === 0) return;

    setDateSlots((prev) => {
      const next = new Map(prev);
      for (const key of next.keys()) {
        if (key !== sourceDate) {
          next.set(
            key,
            sourceRanges.map((r) => ({ ...r, id: genId() }))
          );
        }
      }
      return next;
    });
    toast({ title: "전체 날짜에 동일 시간 적용 완료" });
  };

  const toggleApplyTarget = (dateKey: string) => {
    setApplyTargets((prev) => {
      const next = new Set(prev);
      if (next.has(dateKey)) next.delete(dateKey);
      else next.add(dateKey);
      return next;
    });
  };

  const confirmApply = () => {
    if (!applySource || applyTargets.size === 0) return;
    const sourceRanges = dateSlots.get(applySource) || [];
    if (sourceRanges.length === 0) return;

    setDateSlots((prev) => {
      const next = new Map(prev);
      for (const target of applyTargets) {
        next.set(
          target,
          sourceRanges.map((r) => ({ ...r, id: genId() }))
        );
      }
      return next;
    });
    toast({ title: `${applyTargets.size}개 날짜에 시간 적용 완료` });
    setApplySource(null);
    setApplyTargets(new Set());
  };

  const cancelApply = () => {
    setApplySource(null);
    setApplyTargets(new Set());
  };

  const formatDateLabel = (dateKey: string) => {
    try {
      return format(new Date(dateKey + "T00:00:00"), "M월 d일 (EEE)", { locale: ko });
    } catch {
      return dateKey;
    }
  };

  const isDateOnly = surveyType === "date";

  const totalSlots = isDateOnly
    ? selectedDates.length
    : [...dateSlots.values()].reduce(
        (sum, ranges) => sum + ranges.filter((r) => r.start && r.end).length,
        0
      );

  const handleSubmit = async () => {
    if (totalSlots === 0) {
      toast({ title: isDateOnly ? "날짜를 선택해주세요" : "시간대를 입력해주세요", variant: "destructive" });
      return;
    }

    setLoading(true);
    try {
      const rows: { project_id: string; date: string; start_time: string; end_time: string; required_members: number }[] = [];
      if (isDateOnly) {
        selectedDates.forEach((dateKey) => {
          rows.push({
            project_id: projectId,
            date: dateKey,
            start_time: "00:00",
            end_time: "23:59",
            required_members: 1,
          });
        });
      } else {
        dateSlots.forEach((ranges, dateKey) => {
          ranges.forEach((r) => {
            if (!r.start || !r.end) return;
            rows.push({
              project_id: projectId,
              date: dateKey,
              start_time: r.start,
              end_time: r.end,
              required_members: 1,
            });
          });
        });
      }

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
    setDateSlots(new Map());
    setApplySource(null);
  };

  const calendarDates = selectedDates.map((d) => new Date(d + "T00:00:00"));

  return (
    <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) resetState(); }}>
      <DialogTrigger asChild>
        <Button size="sm" className="gap-1.5">
          <CalendarPlus className="h-4 w-4" /> {isDateOnly ? "날짜 슬롯 추가" : "시간 슬롯 추가"}
        </Button>
      </DialogTrigger>
       <DialogContent className={cn("max-h-[90vh] flex flex-col mx-2 sm:mx-auto w-[calc(100vw-1rem)] overflow-hidden", isDateOnly ? "max-w-md" : "max-w-2xl lg:max-w-3xl")}>
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between gap-2 pr-6">
            <span>{isDateOnly ? "날짜 슬롯 등록" : "시간 슬롯 등록"}</span>
            {!isDateOnly && (
              <button
                type="button"
                onClick={() => setAiMode((v) => !v)}
                className={cn(
                  "text-xs flex items-center gap-1 px-2 py-1 rounded-md border transition-colors font-normal",
                  aiMode
                    ? "border-teal-500 bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300"
                    : "border-border text-muted-foreground hover:border-teal-500/50 hover:text-teal-600"
                )}
              >
                <Sparkles className="h-3.5 w-3.5" /> AI로 입력
              </button>
            )}
          </DialogTitle>
        </DialogHeader>

        {aiMode && !isDateOnly && (
          <div className="rounded-lg border border-teal-500/30 bg-teal-50/50 dark:bg-teal-950/20 p-3 space-y-2 shrink-0">
            <p className="text-xs text-muted-foreground">
              💡 자연어로 일정을 입력하세요. 예: "다음주 월수금 오후 2-4시", "12월 5일, 7일 9시부터 12시"
            </p>
            <Textarea
              value={aiInput}
              onChange={(e) => setAiInput(e.target.value)}
              placeholder="원하는 일정을 자유롭게 입력하세요..."
              rows={2}
              className="text-sm resize-none"
              disabled={aiLoading}
            />
            <div className="flex gap-2">
              <Button
                size="sm"
                onClick={runAiParse}
                disabled={aiLoading || !aiInput.trim()}
                className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5"
              >
                {aiLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                {aiLoading ? "분석 중..." : "슬롯 생성"}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => { setAiMode(false); setAiInput(""); }}>
                닫기
              </Button>
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto overflow-x-hidden -mx-1 px-1">{isDateOnly ? (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">날짜를 클릭하세요 (복수 선택)</p>
            <Calendar
              mode="multiple"
              selected={calendarDates}
              onSelect={handleDateSelect}
              className={cn("p-3 pointer-events-auto")}
              locale={ko}
            />
            {selectedDates.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {selectedDates.map((d) => (
                  <span key={d} className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-primary/10 text-primary text-xs font-medium">
                    {formatDateLabel(d)}
                    <button onClick={() => removeDate(d)} className="hover:text-destructive"><X className="h-3 w-3" /></button>
                  </span>
                ))}
              </div>
            )}
          </div>
        ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[auto_1fr] gap-4 sm:gap-6 min-w-0">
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

          {/* Right: Per-date time input */}
          <div className="space-y-4 min-w-0">
            {selectedDates.length === 0 ? (
              <div className="flex items-center justify-center h-full text-sm text-muted-foreground">
                왼쪽 캘린더에서 날짜를 선택하세요
              </div>
            ) : (
              <>
                <p className="text-sm text-muted-foreground">각 날짜별로 시간대를 입력하세요 (예: 12:40 ~ 13:30)</p>
                {selectedDates.map((dateKey) => {
                  const ranges = dateSlots.get(dateKey) || [];
                  return (
                    <div key={dateKey} className="p-3 rounded-lg border bg-card">
                      <div className="flex items-center gap-2 mb-2 flex-wrap">
                        <span className="text-sm font-semibold text-foreground whitespace-nowrap">
                          {formatDateLabel(dateKey)}
                        </span>
                        {ranges.length > 0 && selectedDates.length > 1 && (
                          <>
                            <button
                              onClick={() => applyToAll(dateKey)}
                              className="text-[10px] text-muted-foreground hover:text-primary flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-border hover:border-primary/30 transition-colors whitespace-nowrap"
                              title="이 시간을 모든 날짜에 적용"
                            >
                              <Copy className="h-3 w-3" /> 전체적용
                            </button>
                            <button
                              onClick={() => {
                                if (applySource === dateKey) {
                                  cancelApply();
                                } else {
                                  setApplySource(dateKey);
                                  setApplyTargets(new Set());
                                }
                              }}
                              className={cn(
                                "text-[10px] flex items-center gap-0.5 px-1.5 py-0.5 rounded border transition-colors whitespace-nowrap",
                                applySource === dateKey
                                  ? "text-primary border-primary/30 bg-primary/5"
                                  : "text-muted-foreground hover:text-primary border-border hover:border-primary/30"
                              )}
                              title="특정 날짜에 적용"
                            >
                              <Check className="h-3 w-3" /> 선택적용
                            </button>
                          </>
                        )}
                        <button onClick={() => removeDate(dateKey)} className="text-muted-foreground hover:text-destructive ml-auto shrink-0">
                          <X className="h-4 w-4" />
                        </button>
                        {applySource === dateKey && applyTargets.size > 0 && (
                          <>
                            <Button size="sm" className="h-6 text-[10px] px-3 bg-teal-600 hover:bg-teal-700 text-white border-0" onClick={confirmApply}>
                              {applyTargets.size}개 날짜에 적용하기
                            </Button>
                            <Button size="sm" variant="ghost" className="h-6 text-[10px] px-2" onClick={cancelApply}>
                              취소
                            </Button>
                          </>
                        )}
                      </div>

                       {/* Apply target toggle */}
                       {applySource && applySource !== dateKey && (
                         <button
                           onClick={() => toggleApplyTarget(dateKey)}
                           className={cn(
                             "w-full mb-2 py-1.5 rounded-md border border-dashed text-xs transition-colors",
                             applyTargets.has(dateKey)
                               ? "border-primary bg-primary/10 text-primary"
                               : "border-primary/40 text-primary hover:bg-primary/5"
                           )}
                         >
                           {applyTargets.has(dateKey) ? "✓ 선택됨" : "여기에 적용"}
                         </button>
                       )}


                      {/* Time range inputs */}
                      <div className="space-y-2">
                        {ranges.map((r) => (
                          <div key={r.id} className="flex items-center gap-2">
                            <Input
                              type="text"
                              inputMode="numeric"
                              placeholder="09:00"
                              value={r.start}
                              onChange={(e) => {
                                let v = e.target.value.replace(/[^0-9:]/g, "");
                                if (v.length === 2 && !v.includes(":") && r.start.length < v.length) v += ":";
                                if (v.length <= 5) updateTimeRange(dateKey, r.id, "start", v);
                              }}
                              onBlur={() => handleTimeBlur(dateKey, r.id, "start", r.start)}
                              className="h-8 text-xs w-[70px] text-center"
                              maxLength={5}
                            />
                            <span className="text-xs text-muted-foreground">~</span>
                            <Input
                              type="text"
                              inputMode="numeric"
                              placeholder="18:00"
                              value={r.end}
                              onChange={(e) => {
                                let v = e.target.value.replace(/[^0-9:]/g, "");
                                if (v.length === 2 && !v.includes(":") && r.end.length < v.length) v += ":";
                                if (v.length <= 5) updateTimeRange(dateKey, r.id, "end", v);
                              }}
                              onBlur={() => handleTimeBlur(dateKey, r.id, "end", r.end)}
                              className="h-8 text-xs w-[70px] text-center"
                              maxLength={5}
                            />
                            <button
                              onClick={() => removeTimeRange(dateKey, r.id)}
                              className="text-muted-foreground hover:text-destructive shrink-0"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                        <button
                          onClick={() => addTimeRange(dateKey)}
                          className="flex items-center gap-1 text-xs text-muted-foreground hover:text-primary transition-colors"
                        >
                          <Plus className="h-3.5 w-3.5" /> 시간대 추가
                        </button>
                      </div>
                    </div>
                  );
                })}
              </>
            )}

          </div>
        </div>
        )}
        </div>

        {totalSlots > 0 && (
          <div className="pt-2 border-t shrink-0">
            <Button onClick={handleSubmit} disabled={loading} className="w-full bg-teal-600 hover:bg-teal-700 text-white">
              {loading ? "등록 중..." : `${totalSlots}개 슬롯 적용`}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default AddTimeSlotsDialog;