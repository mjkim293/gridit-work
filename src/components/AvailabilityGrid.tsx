import { useState, useEffect, useMemo } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";
import { format, parseISO, addDays } from "date-fns";
import { ko } from "date-fns/locale";
import { ChevronLeft, ChevronRight, RotateCcw, AlertTriangle, Ban, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

interface AvailabilityGridProps {
  projectId: string;
  usePreference: boolean;
  useUnavailable: boolean;
  isAdmin: boolean;
  surveyType?: "time" | "date";
  responseDeadline?: string | null;
  allowLateResponse?: boolean;
  onDataLoaded?: (slots: TimeSlot[], availability: AvailabilityEntry[], members: MemberProfile[]) => void;
}

interface TimeSlot {
  id: string;
  date: string;
  start_time: string;
  end_time: string;
  required_members: number;
}

interface AvailabilityEntry {
  id: string;
  time_slot_id: string;
  user_id: string;
  status: string;
}

interface MemberProfile {
  user_id: string;
  display_name: string | null;
}

type AvailStatus = "가능" | "선호" | "불가" | null;

const statusColors: Record<string, string> = {
  "가능": "bg-primary/15 border-primary/30 text-primary",
  "선호": "bg-yellow-500/15 border-yellow-500/30 text-yellow-700",
  "불가": "bg-destructive/10 border-destructive/30 text-destructive"
};

const statusLabels: Record<string, string> = {
  "가능": "✓ 가능",
  "선호": "★ 선호",
  "불가": "✗ 불가"
};

const AvailabilityGrid = ({ projectId, usePreference, useUnavailable, isAdmin, surveyType = "time", responseDeadline, allowLateResponse = true, onDataLoaded }: AvailabilityGridProps) => {
  const { user } = useAuth();
  const [slots, setSlots] = useState<TimeSlot[]>([]);
  const [availability, setAvailability] = useState<AvailabilityEntry[]>([]);
  const [members, setMembers] = useState<MemberProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [weekIdx, setWeekIdx] = useState(0);
  // External assignments from OTHER projects, used to display conflict overlay
  const [externalConflicts, setExternalConflicts] = useState<
    { date: string; start_time: string; end_time: string; project_name: string }[]
  >([]);
  // Users who explicitly marked "no available time" for this project
  const [noAvailUsers, setNoAvailUsers] = useState<Set<string>>(new Set());

  const fetchData = async () => {
    try {
      const { data: slotsData } = await supabase.
      from("time_slots").
      select("*").
      eq("project_id", projectId).
      order("date").
      order("start_time");

      setSlots(slotsData || []);

      // Fetch "no availability" markers for this project
      const { data: naData } = await supabase
        .from("project_no_availability")
        .select("user_id")
        .eq("project_id", projectId);
      setNoAvailUsers(new Set((naData || []).map((r: any) => r.user_id)));

      if (slotsData && slotsData.length > 0) {
        const slotIds = slotsData.map((s) => s.id);
        const { data: availData } = await supabase.
        from("availability").
        select("id, time_slot_id, user_id, status").
        in("time_slot_id", slotIds);

        setAvailability(availData || []);

        const { data: project } = await supabase.
        from("projects").
        select("group_id").
        eq("id", projectId).
        single();

        if (project) {
          const [gmRes, pmRes] = await Promise.all([
            supabase.from("group_members").select("user_id, display_name").eq("group_id", project.group_id),
            supabase.from("project_members").select("user_id, display_name").eq("project_id", projectId)
          ]);
          const groupMembers = gmRes.data;
          const projMembers = pmRes.data;

          if (groupMembers) {
            const userIds = groupMembers.map((m) => m.user_id);
            const { data: profiles } = await supabase.
            from("profiles").
            select("user_id, display_name").
            in("user_id", userIds);

            setMembers(
              groupMembers.map((m) => {
                const pmName = (projMembers as any[] || []).find((pm: any) => pm.user_id === m.user_id)?.display_name;
                return {
                  user_id: m.user_id,
                  display_name: pmName || m.display_name || profiles?.find((p) => p.user_id === m.user_id)?.display_name || null
                };
              })
            );
          }
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!loading && slots.length > 0 && onDataLoaded) {
      onDataLoaded(slots, availability, members);
    }
  }, [loading, slots, availability, members]);

  useEffect(() => {
    fetchData();
  }, [projectId]);

  // Fetch this user's confirmed assignments in OTHER projects within the date range of this project
  useEffect(() => {
    if (!user || slots.length === 0) {
      setExternalConflicts([]);
      return;
    }
    let cancelled = false;
    (async () => {
      const dates = [...new Set(slots.map((s) => s.date))].sort();
      const minDate = dates[0];
      const maxDate = dates[dates.length - 1];

      // Get user's assignments in time range, excluding this project
      const { data: rows } = await supabase
        .from("assignments")
        .select("time_slot_id, time_slots!inner(date, start_time, end_time, project_id, projects!inner(id, name, status))")
        .eq("user_id", user.id);

      if (cancelled || !rows) return;

      const conflicts = (rows as any[])
        .map((r) => {
          const ts = r.time_slots;
          if (!ts) return null;
          const proj = ts.projects;
          if (!proj || proj.id === projectId) return null;
          if (proj.status !== "배정 완료") return null;
          if (ts.date < minDate || ts.date > maxDate) return null;
          return {
            date: ts.date as string,
            start_time: ts.start_time as string,
            end_time: ts.end_time as string,
            project_name: proj.name as string,
          };
        })
        .filter((x): x is { date: string; start_time: string; end_time: string; project_name: string } => !!x);

      setExternalConflicts(conflicts);
    })();
    return () => {
      cancelled = true;
    };
  }, [user, slots, projectId]);

  // All unique sorted dates that have slots
  const allDates = useMemo(() => {
    const dateSet = new Set(slots.map((s) => s.date));
    return [...dateSet].sort();
  }, [slots]);

  // Group dates into weeks (Mon-Sun)
  const weeks = useMemo(() => {
    if (allDates.length === 0) return [];
    const firstDate = parseISO(allDates[0]);
    const lastDate = parseISO(allDates[allDates.length - 1]);
    const dayOfWeek = firstDate.getDay();
    const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const startMonday = addDays(firstDate, mondayOffset);

    const result: string[][] = [];
    let current = new Date(startMonday);
    while (current <= lastDate) {
      const week: string[] = [];
      for (let i = 0; i < 7; i++) {
        const d = format(current, "yyyy-MM-dd");
        // Only include dates that actually have slots
        if (allDates.includes(d)) week.push(d);
        current = addDays(current, 1);
      }
      if (week.length > 0) result.push(week);
    }
    return result;
  }, [allDates]);

  const currentWeekDates = weeks[weekIdx] || [];

  // Week navigation label: "5월 첫째주 (5/4~5/10)" - must be declared before any early returns to keep hook order stable
  const weekLabel = useMemo(() => {
    if (currentWeekDates.length === 0) return "";
    const firstDate = parseISO(currentWeekDates[0]);
    const dayOfWeek = firstDate.getDay();
    const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = addDays(firstDate, mondayOffset);
    const sunday = addDays(monday, 6);
    const month = monday.getMonth() + 1;
    const weekOfMonth = Math.ceil((monday.getDate() + 6) / 7);
    const ordinals = ["첫째", "둘째", "셋째", "넷째", "다섯째", "여섯째"];
    const ordinal = ordinals[Math.min(weekOfMonth - 1, ordinals.length - 1)];
    const range = `${monday.getMonth() + 1}/${monday.getDate()}~${sunday.getMonth() + 1}/${sunday.getDate()}`;
    return `${month}월 ${ordinal}주 (${range})`;
  }, [currentWeekDates]);

  const getMyStatus = (slotId: string): AvailStatus => {
    if (!user) return null;
    const entry = availability.find((a) => a.time_slot_id === slotId && a.user_id === user.id);
    return entry?.status as AvailStatus || null;
  };

  const getSlotRespondents = (slotId: string) => {
    return availability.
    filter((a) => a.time_slot_id === slotId && a.status !== "불가").
    map((a) => {
      const profile = members.find((m) => m.user_id === a.user_id);
      return { ...a, displayName: profile?.display_name || "이름 없음" };
    }).
    sort((a, b) => a.displayName.localeCompare(b.displayName, "ko"));
  };


  const cycleStatus = (current: AvailStatus): AvailStatus => {
    if (usePreference && useUnavailable) {
      if (!current) return "가능";
      if (current === "가능") return "선호";
      if (current === "선호") return "불가";
      return null;
    } else if (usePreference) {
      if (!current) return "가능";
      if (current === "가능") return "선호";
      return null;
    } else if (useUnavailable) {
      if (!current) return "가능";
      if (current === "가능") return "불가";
      return null;
    } else {
      if (!current) return "가능";
      return null;
    }
  };

  const isDeadlinePassed = responseDeadline && new Date(responseDeadline) < new Date();
  const isResponseBlocked = isDeadlinePassed && !allowLateResponse && !isAdmin;

  const handleToggle = async (slotId: string) => {
    if (!user) return;
    if (isResponseBlocked) {
      toast({ title: "응답 마감", description: "응답 마감일이 지나 더 이상 응답할 수 없습니다.", variant: "destructive" });
      return;
    }
    const currentStatus = getMyStatus(slotId);
    const nextStatus = cycleStatus(currentStatus);

    // If user is adding availability while marked "no availability", ask to release it first
    if (nextStatus !== null && noAvailUsers.has(user.id)) {
      if (!confirm("'가능한 시간 없음' 표시가 되어 있습니다. 해제하고 이 시간에 응답할까요?")) return;
      try {
        await supabase
          .from("project_no_availability")
          .delete()
          .eq("project_id", projectId)
          .eq("user_id", user.id);
        setNoAvailUsers((prev) => {
          const n = new Set(prev);
          n.delete(user.id);
          return n;
        });
      } catch (e: any) {
        toast({ title: "오류", description: e.message, variant: "destructive" });
        return;
      }
    }

    setSaving(slotId);
    try {

      if (nextStatus === null) {
        const existing = availability.find((a) => a.time_slot_id === slotId && a.user_id === user.id);
        if (existing) {
          await supabase.from("availability").delete().eq("id", existing.id);
          setAvailability((prev) => prev.filter((a) => a.id !== existing.id));
        }
      } else {
        const existing = availability.find((a) => a.time_slot_id === slotId && a.user_id === user.id);
        if (existing) {
          await supabase.from("availability").update({ status: nextStatus }).eq("id", existing.id);
          setAvailability((prev) =>
          prev.map((a) => a.id === existing.id ? { ...a, status: nextStatus } : a)
          );
        } else {
          const { data, error } = await supabase.
          from("availability").
          insert({ time_slot_id: slotId, user_id: user.id, status: nextStatus }).
          select().
          single();

          if (error) throw error;
          if (data) setAvailability((prev) => [...prev, data]);
        }
      }
    } catch (e: any) {
      toast({ title: "오류", description: e.message, variant: "destructive" });
    } finally {
      setSaving(null);
    }
  };

  const iHaveNoAvailability = user ? noAvailUsers.has(user.id) : false;
  const myAvailCount = user ? availability.filter((a) => a.user_id === user.id && a.status !== "불가").length : 0;

  const handleToggleNoAvailability = async () => {
    if (!user) return;
    if (isResponseBlocked) {
      toast({ title: "응답 마감", description: "응답 마감일이 지나 더 이상 응답할 수 없습니다.", variant: "destructive" });
      return;
    }
    try {
      if (iHaveNoAvailability) {
        // Undo
        await supabase
          .from("project_no_availability")
          .delete()
          .eq("project_id", projectId)
          .eq("user_id", user.id);
        setNoAvailUsers((prev) => {
          const n = new Set(prev);
          n.delete(user.id);
          return n;
        });
        toast({ title: "취소되었습니다", description: "'가능한 시간 없음' 표시를 해제했습니다." });
      } else {
        if (myAvailCount > 0) {
          if (!confirm("선택하신 가능/선호 응답이 모두 삭제됩니다. '가능한 시간 없음'으로 표시할까요?")) return;
          const myIds = availability
            .filter((a) => a.user_id === user.id)
            .map((a) => a.id);
          if (myIds.length > 0) {
            await supabase.from("availability").delete().in("id", myIds);
            setAvailability((prev) => prev.filter((a) => a.user_id !== user.id));
          }
        }
        const { error } = await supabase
          .from("project_no_availability")
          .insert({ project_id: projectId, user_id: user.id });
        if (error && !String(error.message).includes("duplicate")) throw error;
        setNoAvailUsers((prev) => new Set(prev).add(user.id));
        toast({ title: "표시 완료", description: "'가능한 시간 없음'으로 응답 처리되었습니다." });
      }
    } catch (e: any) {
      toast({ title: "오류", description: e.message, variant: "destructive" });
    }
  };

  if (loading) {
    return <div className="text-center py-8 text-muted-foreground text-sm">로딩 중...</div>;
  }

  if (slots.length === 0) {
    return null;
  }

  const formatDate = (dateStr: string) => {
    try {
      return format(parseISO(dateStr), "M/d (EEE)", { locale: ko });
    } catch {
      return dateStr;
    }
  };

  const formatTime = (t: string) => t.slice(0, 5);
  const isDateOnly = surveyType === "date";

  const timeToMin = (t: string) => {
    const [h, m] = t.slice(0, 5).split(":").map(Number);
    return h * 60 + m;
  };

  const getSlotConflicts = (slot: TimeSlot) => {
    const sStart = timeToMin(slot.start_time);
    const sEnd = timeToMin(slot.end_time);
    return externalConflicts.filter((c) => {
      if (c.date !== slot.date) return false;
      const cStart = timeToMin(c.start_time);
      const cEnd = timeToMin(c.end_time);
      return cStart < sEnd && cEnd > sStart;
    });
  };

  const renderSlotCell = (slot: TimeSlot) => {
    const myStatus = getMyStatus(slot.id);
    const respondents = getSlotRespondents(slot.id);
    const conflicts = getSlotConflicts(slot);
    const hasConflict = conflicts.length > 0;

    const cell = (
      <div
        key={slot.id}
        className={cn(
          "relative rounded-lg p-2 min-h-[64px] sm:min-h-[56px] text-xs transition-all border cursor-pointer hover:ring-2 hover:ring-primary/20 active:scale-[0.98] overflow-hidden select-none",
          myStatus && statusColors[myStatus]
            ? statusColors[myStatus]
            : "bg-muted/50 border-transparent",
          hasConflict && !myStatus && "bg-muted-foreground/15 border-muted-foreground/30",
          saving === slot.id && "opacity-50"
        )}
        onClick={() => handleToggle(slot.id)}
      >
        {hasConflict && (
          <div className="absolute top-1 right-1 z-10">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
          </div>
        )}
        {myStatus && (
          <div className="mb-1">
            <span className="text-[11px] sm:text-xs font-semibold">{statusLabels[myStatus]}</span>
          </div>
        )}
        {hasConflict && !myStatus && (
          <div className="text-[10px] sm:text-[10px] font-medium text-muted-foreground line-clamp-2">
            다른 배정: {conflicts.map((c) => c.project_name).join(", ")}
          </div>
        )}
        {isAdmin && respondents.length > 0 && (
          <div className="flex flex-wrap gap-0.5 mt-1">
            {respondents.map((r) => (
              <span
                key={r.user_id}
                className={`inline-block px-1 py-0 rounded text-[10px] sm:text-xs leading-4 font-medium ${
                  r.status === "선호" ? "bg-yellow-500/20 text-yellow-700" : "text-foreground/80"
                }`}
              >
                {r.displayName}
              </span>
            ))}
          </div>
        )}
        {!myStatus && !isAdmin && !hasConflict && (
          <span className="text-muted-foreground/40 text-[11px] sm:text-xs">탭하여 선택</span>
        )}
      </div>
    );

    if (!hasConflict) return cell;

    return (
      <TooltipProvider key={slot.id} delayDuration={200}>
        <Tooltip>
          <TooltipTrigger asChild>{cell}</TooltipTrigger>
          <TooltipContent side="top" className="max-w-xs">
            <p className="text-xs font-semibold mb-1">다른 프로젝트 배정과 겹침</p>
            <ul className="text-[11px] space-y-0.5">
              {conflicts.map((c, i) => (
                <li key={i} className="text-muted-foreground">
                  · {c.project_name} ({c.start_time.slice(0, 5)}–{c.end_time.slice(0, 5)})
                </li>
              ))}
            </ul>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  };


  return (
    <Card className="overflow-x-auto border">
      <div className="p-4">
        {/* Legend + Reset */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mb-4 text-xs">
          <span className="text-muted-foreground">클릭하여 선택:</span>
          <span className="px-2 py-0.5 rounded border bg-primary/15 border-primary/30 text-primary">가능</span>
          {usePreference &&
          <span className="px-2 py-0.5 rounded border bg-yellow-500/15 border-yellow-500/30 text-yellow-700">선호</span>
          }
          {useUnavailable &&
          <span className="px-2 py-0.5 rounded border bg-destructive/10 border-destructive/30 text-destructive">불가</span>
          }
          <span className="px-2 py-0.5 rounded border bg-muted text-muted-foreground">미응답</span>
          {externalConflicts.length > 0 && (
            <span className="px-2 py-0.5 rounded border bg-muted-foreground/15 border-muted-foreground/30 text-muted-foreground inline-flex items-center gap-1">
              <AlertTriangle className="h-3 w-3 text-amber-600" /> 다른 배정 있음
            </span>
          )}
          <div className="ml-auto flex items-center gap-1.5 flex-wrap">
            {user && !isResponseBlocked && (
              <button
                onClick={handleToggleNoAvailability}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-semibold transition-colors shadow-sm",
                  iHaveNoAvailability
                    ? "border-muted-foreground bg-muted text-muted-foreground hover:bg-muted-foreground/10"
                    : "border-border text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
                title={iHaveNoAvailability ? "다시 응답 가능한 시간대로 전환" : "이 프로젝트에 가능한 시간이 없음을 알립니다"}
              >
                {iHaveNoAvailability ? (
                  <><CheckCircle2 className="h-4 w-4" /> 가능한 시간 없음 (표시됨)</>
                ) : (
                  <><Ban className="h-4 w-4" /> 가능한 시간 없음</>
                )}
              </button>
            )}
            {isAdmin && availability.length > 0 && (
              <button
                onClick={async () => {
                  if (!confirm("모든 구성원의 응답을 초기화하시겠습니까? 이 작업은 되돌릴 수 없습니다.")) return;
                  try {
                    const slotIds = slots.map((s) => s.id);
                    await supabase.from("availability").delete().in("time_slot_id", slotIds);
                    setAvailability([]);
                    toast({ title: "전체 초기화 완료", description: "모든 구성원의 응답이 초기화되었습니다" });
                  } catch (e: any) {
                    toast({ title: "오류", description: e.message, variant: "destructive" });
                  }
                }}
                className="flex items-center gap-1 px-2 py-0.5 rounded border border-destructive/30 text-destructive hover:bg-destructive/10 transition-colors"
              >
                <RotateCcw className="h-3 w-3" /> 전체 초기화
              </button>
            )}
            {user && availability.some((a) => a.user_id === user.id) && (
              <button
                onClick={async () => {
                  if (!user) return;
                  const myEntries = availability.filter((a) => a.user_id === user.id);
                  if (myEntries.length === 0) return;
                  try {
                    const ids = myEntries.map((a) => a.id);
                    await supabase.from("availability").delete().in("id", ids);
                    setAvailability((prev) => prev.filter((a) => a.user_id !== user.id));
                    toast({ title: "초기화 완료", description: "내 응답이 모두 초기화되었습니다" });
                  } catch (e: any) {
                    toast({ title: "오류", description: e.message, variant: "destructive" });
                  }
                }}
                className="flex items-center gap-1 px-2 py-0.5 rounded border border-border text-muted-foreground hover:text-destructive hover:border-destructive/30 transition-colors"
              >
                <RotateCcw className="h-3 w-3" /> 초기화
              </button>
            )}
          </div>
        </div>

        {/* Week navigation */}
        {weeks.length > 1 &&
        <div className="flex items-center justify-between mb-3">
            <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2"
            disabled={weekIdx === 0}
            onClick={() => setWeekIdx((i) => Math.max(0, i - 1))}>
            
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="text-xs font-semibold text-foreground sm:text-base">
              {weekLabel}
              <span className="ml-3 text-[11px] sm:text-xs font-medium bg-primary/15 text-primary px-1.5 py-0.5 rounded">
                {weekIdx + 1}/{weeks.length}
              </span>
            </span>
            <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2"
            disabled={weekIdx >= weeks.length - 1}
            onClick={() => setWeekIdx((i) => Math.min(weeks.length - 1, i + 1))}>
            
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        }

        {isDateOnly ?
        <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(120px, 1fr))` }}>
            {currentWeekDates.map((date) => {
            const dateSlots = slots.filter((s) => s.date === date);
            if (dateSlots.length === 0) return null;
            return (
              <div key={date} className="text-center">
                  <div className="text-sm font-semibold text-foreground py-2">{formatDate(date)}</div>
                  {dateSlots.map((slot) => renderSlotCell(slot))}
                </div>);

          })}
          </div> :

        <div
          className="grid gap-1 pl-3 mx-auto w-full"
          style={{
            gridTemplateColumns: currentWeekDates.length >= 4
              ? `80px repeat(${currentWeekDates.length}, minmax(100px, 1fr))`
              : `80px repeat(${currentWeekDates.length}, minmax(0, 1fr))`,
            maxWidth: currentWeekDates.length >= 4
              ? undefined
              : currentWeekDates.length === 1
                ? "560px"
                : currentWeekDates.length === 2
                  ? "760px"
                  : "960px",
          }}>
          
            {/* Header */}
            <div />
            {currentWeekDates.map((d) =>
          <div key={d} className="text-center text-sm sm:text-base font-semibold text-foreground py-2 px-1">
                {formatDate(d)}
              </div>
          )}

            {/* Time rows */}
            {(() => {
            // Get all unique time ranges across ALL slots (not just current week) for consistency
            const allTimes = [...new Set(slots.map((s) => `${s.start_time}|${s.end_time}`))].sort();
            return allTimes.map((timeKey) => {
              const [start, end] = timeKey.split("|");
              // Check if any slot in this week has this time
              const hasAnyInWeek = currentWeekDates.some((date) =>
              slots.some((s) => s.date === date && s.start_time === start && s.end_time === end)
              );
              if (!hasAnyInWeek) return null;

              return (
                <div key={timeKey} className="contents">
                    <div className="text-[11px] sm:text-sm text-muted-foreground flex items-start justify-end pr-2 sm:pr-3 pt-2 font-medium whitespace-nowrap">
                      {formatTime(start)}-{formatTime(end)}
                    </div>
                    {currentWeekDates.map((date) => {
                    const slot = slots.find(
                      (s) => s.date === date && s.start_time === start && s.end_time === end
                    );

                    if (!slot) {
                      return (
                        <div key={`${date}-${timeKey}`} className="rounded-lg min-h-[56px] bg-muted/10 border border-dashed border-muted-foreground/10 flex items-center justify-center">
                            <span className="text-muted-foreground/30 text-sm">슬롯 없음</span>
                          </div>);

                    }

                    return renderSlotCell(slot);
                  })}
                  </div>);

            });
          })()}
          </div>
        }
      </div>
    </Card>);

};

export default AvailabilityGrid;