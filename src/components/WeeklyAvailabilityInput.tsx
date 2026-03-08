import { useState, useEffect, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";
import { Plus, Trash2, CalendarIcon, Save, Ban, Copy } from "lucide-react";
import { format } from "date-fns";
import { ko } from "date-fns/locale";
import { cn } from "@/lib/utils";

interface WeeklyAvailabilityInputProps {
  projectId: string;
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

const WeeklyAvailabilityInput = ({ projectId }: WeeklyAvailabilityInputProps) => {
  const { user } = useAuth();
  // weekly: day_of_week (0-6) -> chunks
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
  const [copySource, setCopySource] = useState<number | null>(null);
  const [copyTargets, setCopyTargets] = useState<number[]>([]);

  const fetchData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const { data: wa } = await supabase
        .from("weekly_availability")
        .select("*")
        .eq("project_id", projectId)
        .eq("user_id", user.id);

      const newWeekly: Record<number, TimeChunk[]> = {};
      for (let i = 0; i < 7; i++) newWeekly[i] = [];
      (wa || []).forEach((row: any) => {
        newWeekly[row.day_of_week].push({
          id: row.id,
          start_time: row.start_time?.slice(0, 5) || "09:00",
          end_time: row.end_time?.slice(0, 5) || "18:00",
          memo: row.memo || "",
        });
      });
      setWeekly(newWeekly);

      const { data: bd } = await supabase
        .from("blocked_dates")
        .select("*")
        .eq("project_id", projectId)
        .eq("user_id", user.id)
        .order("start_date");

      setBlocked(
        (bd || []).map((b: any) => ({
          id: b.id,
          start_date: b.start_date,
          end_date: b.end_date,
          start_time: b.start_time?.slice(0, 5) || "",
          end_time: b.end_time?.slice(0, 5) || "",
          is_all_day: !b.start_time,
          memo: b.memo || "",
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

  const addChunk = (day: number) => {
    setWeekly((prev) => ({
      ...prev,
      [day]: [...prev[day], { start_time: "09:00", end_time: "18:00", memo: "" }],
    }));
  };

  const removeChunk = (day: number, idx: number) => {
    setWeekly((prev) => ({
      ...prev,
      [day]: prev[day].filter((_, i) => i !== idx),
    }));
  };

  const updateChunk = (day: number, idx: number, field: keyof TimeChunk, value: string) => {
    setWeekly((prev) => ({
      ...prev,
      [day]: prev[day].map((c, i) => (i === idx ? { ...c, [field]: value } : c)),
    }));
  };

  const startCopy = (day: number) => {
    if (weekly[day].length === 0) return;
    setCopySource(day);
    setCopyTargets([]);
  };

  const toggleCopyTarget = (day: number) => {
    setCopyTargets((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const applyCopy = () => {
    if (copySource === null) return;
    const sourceChunks = weekly[copySource].map((c) => ({
      start_time: c.start_time,
      end_time: c.end_time,
      memo: c.memo,
    }));
    setWeekly((prev) => {
      const next = { ...prev };
      copyTargets.forEach((day) => {
        next[day] = [...sourceChunks];
      });
      return next;
    });
    toast({ title: `${copyTargets.length}개 요일에 복사 완료` });
    setCopySource(null);
    setCopyTargets([]);
  };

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
      memo: newBlockedMemo,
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
            memo: chunk.memo || null,
          });
        }
      }
      if (waRows.length > 0) {
        const { error } = await supabase.from("weekly_availability").insert(waRows);
        if (error) throw error;
      }
      toast({ title: "주간 가용 시간이 저장되었습니다" });
      fetchData();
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
          memo: b.memo || null,
        }));
        const { error } = await supabase.from("blocked_dates").insert(bdRows);
        if (error) throw error;
      }
      toast({ title: "불가능한 일정이 저장되었습니다" });
      fetchData();
    } catch (e: any) {
      toast({ title: "저장 오류", description: e.message, variant: "destructive" });
    } finally {
      setSavingBlocked(false);
    }
  };

  if (loading) {
    return <Card className="p-6 text-center text-sm text-muted-foreground border">로딩 중...</Card>;
  }

  return (
    <div className="space-y-6">
      {/* Weekly availability */}
      <Card className="p-4 border">
        <h4 className="text-sm font-semibold text-foreground mb-3">📅 주간 가용 시간</h4>
        <p className="text-xs text-muted-foreground mb-4">
          요일별로 가능한 시간대를 추가하세요. 하루에 여러 구간을 설정할 수 있습니다.
        </p>

        {/* Copy mode banner */}
        {copySource !== null && (
          <div className="mb-3 p-2.5 rounded-lg border border-primary/30 bg-primary/5 space-y-2">
            <p className="text-xs font-medium text-foreground">
              <Copy className="h-3 w-3 inline mr-1" />
              <strong>{DAY_LABELS[copySource]}</strong>요일의 시간을 복사할 요일을 선택하세요:
            </p>
            <div className="flex gap-2 flex-wrap">
              {DAY_LABELS.map((label, day) => {
                if (day === copySource) return null;
                const selected = copyTargets.includes(day);
                return (
                  <button
                    key={day}
                    onClick={() => toggleCopyTarget(day)}
                    className={cn(
                      "text-xs font-medium w-7 h-7 rounded-full border transition-colors",
                      selected
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-secondary text-foreground border-border hover:border-primary/50"
                    )}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <div className="flex gap-2">
              <Button size="sm" className="text-xs h-7" onClick={applyCopy} disabled={copyTargets.length === 0}>
                {copyTargets.length > 0 ? `${copyTargets.length}개 요일에 적용` : "요일 선택"}
              </Button>
              <Button size="sm" variant="ghost" className="text-xs h-7" onClick={() => { setCopySource(null); setCopyTargets([]); }}>
                취소
              </Button>
            </div>
          </div>
        )}

        <div className="space-y-3">
          {DAY_LABELS.map((label, day) => (
            <div key={day} className="flex gap-2">
              <div className="w-8 shrink-0 flex items-start justify-center pt-2">
                <span className={cn(
                  "text-xs font-bold w-7 h-7 flex items-center justify-center rounded-full",
                  copySource === day ? "bg-primary text-primary-foreground" :
                  day >= 5 ? "text-muted-foreground bg-muted/50" : "text-foreground bg-secondary"
                )}>
                  {label}
                </span>
              </div>
              <div className="flex-1 space-y-1.5">
                {weekly[day].length === 0 ? (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground/50 italic">설정 없음</span>
                    <Button size="sm" variant="ghost" className="h-6 px-2 text-[10px] gap-0.5" onClick={() => addChunk(day)}>
                      <Plus className="h-3 w-3" /> 추가
                    </Button>
                  </div>
                ) : (
                  <>
                    {weekly[day].map((chunk, idx) => (
                      <div key={idx} className="flex items-center gap-1.5 flex-wrap">
                        <Input
                          type="time"
                          value={chunk.start_time}
                          onChange={(e) => updateChunk(day, idx, "start_time", e.target.value)}
                          className="h-7 w-[90px] text-xs"
                        />
                        <span className="text-xs text-muted-foreground">~</span>
                        <Input
                          type="time"
                          value={chunk.end_time}
                          onChange={(e) => updateChunk(day, idx, "end_time", e.target.value)}
                          className="h-7 w-[90px] text-xs"
                        />
                        <Input
                          placeholder="메모"
                          value={chunk.memo}
                          onChange={(e) => updateChunk(day, idx, "memo", e.target.value)}
                          className="h-7 flex-1 min-w-[80px] text-xs"
                        />
                        <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive" onClick={() => removeChunk(day, idx)}>
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    ))}
                    <div className="flex gap-1">
                      <Button size="sm" variant="ghost" className="h-6 px-2 text-[10px] gap-0.5" onClick={() => addChunk(day)}>
                        <Plus className="h-3 w-3" /> 구간 추가
                      </Button>
                      {copySource === null && (
                        <Button size="sm" variant="ghost" className="h-6 px-2 text-[10px] gap-0.5 text-muted-foreground" onClick={() => startCopy(day)}>
                          <Copy className="h-3 w-3" /> 다른 요일에 복사
                        </Button>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
        <div className="flex justify-end mt-4">
          <Button onClick={handleSaveWeekly} disabled={savingWeekly} size="sm" className="gap-1.5 text-xs">
            <Save className="h-3.5 w-3.5" /> {savingWeekly ? "저장 중..." : "저장하기"}
          </Button>
        </div>
      </Card>

      {/* Blocked dates */}
      <Card className="p-4 border">
        <h4 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-1.5">
          <Ban className="h-3.5 w-3.5 text-destructive" /> 불가능한 일정
        </h4>
        <p className="text-xs text-muted-foreground mb-3">
          절대 안 되는 날짜/시간을 추가하세요. 종일 또는 특정 시간대를 지정할 수 있습니다.
        </p>

        {blocked.length > 0 && (
          <div className="space-y-1.5 mb-3">
            {blocked.map((b, idx) => (
              <div key={idx} className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-destructive/5 border border-destructive/20 text-xs">
                <span className="font-medium text-foreground">
                  {b.start_date === b.end_date
                    ? format(new Date(b.start_date + "T00:00"), "M/d (EEE)", { locale: ko })
                    : `${format(new Date(b.start_date + "T00:00"), "M/d", { locale: ko })} ~ ${format(new Date(b.end_date + "T00:00"), "M/d", { locale: ko })}`}
                </span>
                {b.is_all_day ? (
                  <span className="text-muted-foreground">(종일)</span>
                ) : (
                  <span className="text-muted-foreground">{b.start_time}~{b.end_time}</span>
                )}
                {b.memo && <span className="text-muted-foreground italic">{b.memo}</span>}
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-5 w-5 p-0 ml-auto text-muted-foreground hover:text-destructive"
                  onClick={() => removeBlocked(idx)}
                >
                  <Trash2 className="h-3 w-3" />
                </Button>
              </div>
            ))}
          </div>
        )}

        {addingBlockedRange ? (
          <div className="space-y-3 p-3 rounded-lg border border-border bg-secondary/30">
            <div className="flex items-center gap-2">
              <button onClick={() => { setNewBlockedSingleDay(true); setNewBlockedEnd(undefined); }} className={cn("text-xs font-medium px-2.5 py-1 rounded-full border transition-colors", newBlockedSingleDay ? "bg-primary text-primary-foreground border-primary" : "bg-secondary text-foreground border-border")}>하루</button>
              <button onClick={() => setNewBlockedSingleDay(false)} className={cn("text-xs font-medium px-2.5 py-1 rounded-full border transition-colors", !newBlockedSingleDay ? "bg-primary text-primary-foreground border-primary" : "bg-secondary text-foreground border-border")}>기간</button>
            </div>
            <div className="flex gap-2 flex-wrap items-center">
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" size="sm" className={cn("h-8 text-xs gap-1", !newBlockedStart && "text-muted-foreground")}>
                    <CalendarIcon className="h-3 w-3" />
                    {newBlockedStart ? format(newBlockedStart, "M/d (EEE)", { locale: ko }) : "날짜 선택"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar mode="single" selected={newBlockedStart} onSelect={setNewBlockedStart} className={cn("p-3 pointer-events-auto")} locale={ko} />
                </PopoverContent>
              </Popover>
              {!newBlockedSingleDay && (
                <>
                  <span className="text-xs text-muted-foreground">~</span>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button variant="outline" size="sm" className={cn("h-8 text-xs gap-1", !newBlockedEnd && "text-muted-foreground")}>
                        <CalendarIcon className="h-3 w-3" />
                        {newBlockedEnd ? format(newBlockedEnd, "M/d (EEE)", { locale: ko }) : "종료일"}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar mode="single" selected={newBlockedEnd} onSelect={setNewBlockedEnd} className={cn("p-3 pointer-events-auto")} locale={ko} />
                    </PopoverContent>
                  </Popover>
                </>
              )}
            </div>
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Checkbox id="blocked-all-day" checked={newBlockedAllDay} onCheckedChange={(v) => setNewBlockedAllDay(!!v)} />
                <label htmlFor="blocked-all-day" className="text-xs cursor-pointer">종일</label>
              </div>
              {!newBlockedAllDay && (
                <div className="flex items-center gap-1.5">
                  <Input type="time" value={newBlockedStartTime} onChange={(e) => setNewBlockedStartTime(e.target.value)} className="h-7 w-[100px] text-xs" />
                  <span className="text-xs text-muted-foreground">~</span>
                  <Input type="time" value={newBlockedEndTime} onChange={(e) => setNewBlockedEndTime(e.target.value)} className="h-7 w-[100px] text-xs" />
                </div>
              )}
            </div>
            <Input placeholder="사유 메모 (선택)" value={newBlockedMemo} onChange={(e) => setNewBlockedMemo(e.target.value)} className="h-8 text-xs" />
            <div className="flex gap-2">
              <Button size="sm" className="text-xs h-7" onClick={addBlockedDate} disabled={!newBlockedStart}>추가</Button>
              <Button size="sm" variant="ghost" className="text-xs h-7" onClick={() => setAddingBlockedRange(false)}>취소</Button>
            </div>
          </div>
        ) : (
          <Button size="sm" variant="outline" className="text-xs gap-1" onClick={() => setAddingBlockedRange(true)}>
            <Plus className="h-3 w-3" /> 불가 날짜 추가
          </Button>
        )}
      </Card>

      {/* Sticky save button */}
      <div className="sticky bottom-0 z-10 pt-3 pb-2 -mx-4 px-4 bg-gradient-to-t from-background via-background to-transparent">
        <Button onClick={handleSave} disabled={saving} className="w-full gap-1.5 h-10 text-sm font-medium shadow-md">
          <Save className="h-4 w-4" /> {saving ? "저장 중..." : "저장하기"}
        </Button>
      </div>
    </div>
  );
};

export default WeeklyAvailabilityInput;
