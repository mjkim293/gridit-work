import { useState, useEffect, useMemo, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";
import { Search, CalendarDays, Table2, CalendarIcon, Check, X, ChevronLeft, ChevronRight, Clock, Trash2, Pencil } from "lucide-react";
import { format, parseISO, getDay, startOfWeek, addDays, addMonths, startOfMonth, endOfMonth, isBefore, isAfter, isEqual, isSameMonth } from "date-fns";
import { ko } from "date-fns/locale";
import { cn } from "@/lib/utils";
import AssignTaskDialog from "@/components/AssignTaskDialog";
import LongTermAssignmentWizard from "@/components/LongTermAssignmentWizard";

interface LongTermQueryViewProps {
  projectId: string;
  groupId: string;
  isAdmin: boolean;
}

interface WeeklyRow {
  user_id: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  memo: string | null;
}

interface BlockedRow {
  user_id: string;
  start_date: string;
  end_date: string;
  start_time: string | null;
  end_time: string | null;
  memo: string | null;
}

interface MemberInfo {
  user_id: string;
  display_name: string;
}

const DAY_LABELS = ["월", "화", "수", "목", "금", "토", "일"];

function toDayOfWeek(date: Date): number {
  const d = getDay(date);
  return d === 0 ? 6 : d - 1;
}

function timeToMinutes(t: string): number {
  const [h, m] = t.slice(0, 5).split(":").map(Number);
  return h * 60 + m;
}

function isDateInRange(dateStr: string, startStr: string, endStr: string): boolean {
  const d = parseISO(dateStr);
  const s = parseISO(startStr);
  const e = parseISO(endStr);
  return (isEqual(d, s) || isAfter(d, s)) && (isEqual(d, e) || isBefore(d, e));
}

interface AssignedSlot {
  user_id: string;
  date: string;
  start_time: string;
  end_time: string;
  project_name: string;
}

interface CurrentProjectAssignment {
  user_id: string;
  date: string;
  start_time: string;
  end_time: string;
  tag: string | null;
  time_slot_id: string;
  assignment_id: string;
}

const LongTermQueryView = ({ projectId, groupId, isAdmin }: LongTermQueryViewProps) => {
  const { user } = useAuth();
  const [weeklyData, setWeeklyData] = useState<WeeklyRow[]>([]);
  const [blockedData, setBlockedData] = useState<BlockedRow[]>([]);
  const [members, setMembers] = useState<MemberInfo[]>([]);
  const [assignedSlots, setAssignedSlots] = useState<AssignedSlot[]>([]);
  const [currentProjectAssignments, setCurrentProjectAssignments] = useState<CurrentProjectAssignment[]>([]);
  const [showAssignmentCal, setShowAssignmentCal] = useState(true);
  const [assignCalMonth, setAssignCalMonth] = useState<Date>(new Date());
  const [loading, setLoading] = useState(true);

  // View mode: "calendar" or "table"
  const [viewMode, setViewMode] = useState<"calendar" | "table">("calendar");
  // Calendar mode: "weekly" or "monthly"
  const [calMode, setCalMode] = useState<"weekly" | "monthly">("weekly");

  // Search state (inline, not separate tab)
  const [searchDate, setSearchDate] = useState<Date | undefined>();
  const [searchHour, setSearchHour] = useState("");
  const [searchMinute, setSearchMinute] = useState("");
  const [searchCalOpen, setSearchCalOpen] = useState(false);
  const searchTime = searchHour ? `${searchHour}:${searchMinute || "00"}` : "";
  const [searchTimeRangeStart, setSearchTimeRangeStart] = useState(6);
  const [searchTimeRangeEnd, setSearchTimeRangeEnd] = useState(21);

  // Calendar state
  const [calDate, setCalDate] = useState<Date>(new Date());
  const [currentWeekIdx, setCurrentWeekIdx] = useState(2); // starts at "this week"
  const [currentMonth, setCurrentMonth] = useState<Date>(new Date());

  // Timeline axis settings
  const [timelineStartHour, setTimelineStartHour] = useState(6);
  const [timelineEndHour, setTimelineEndHour] = useState(24);

  // Assign dialog state
  const [assignDialogOpen, setAssignDialogOpen] = useState(false);
  const [assignTarget, setAssignTarget] = useState<{userId: string;name: string;chunks: {start_time: string;end_time: string;}[];} | null>(null);
  const [assignDate, setAssignDate] = useState<Date | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [waRes, bdRes, gmRes, pmRes] = await Promise.all([
      supabase.from("weekly_availability").select("user_id, day_of_week, start_time, end_time, memo").eq("project_id", projectId),
      supabase.from("blocked_dates").select("user_id, start_date, end_date, start_time, end_time, memo").eq("project_id", projectId),
      supabase.from("group_members").select("user_id, display_name").eq("group_id", groupId),
      supabase.from("project_members").select("user_id, display_name").eq("project_id", projectId)]
      );

      setWeeklyData((waRes.data || []).map((r: any) => ({
        ...r,
        start_time: r.start_time?.slice(0, 5) || "",
        end_time: r.end_time?.slice(0, 5) || ""
      })));
      setBlockedData((bdRes.data || []).map((b: any) => ({
        ...b,
        start_time: b.start_time?.slice(0, 5) || null,
        end_time: b.end_time?.slice(0, 5) || null
      })));

      const userIds = (gmRes.data || []).map((m: any) => m.user_id);
      const { data: profiles } = await supabase.from("profiles").select("user_id, display_name").in("user_id", userIds);

      setMembers(
        (gmRes.data || []).map((m: any) => {
          const pmName = (pmRes.data || []).find((pm: any) => pm.user_id === m.user_id)?.display_name;
          return {
            user_id: m.user_id,
            display_name: pmName || m.display_name || profiles?.find((p: any) => p.user_id === m.user_id)?.display_name || "이름 없음"
          };
        })
      );

      // Fetch assignments from other projects
      const { data: otherProjects } = await supabase.
      from("projects").
      select("id, name").
      eq("group_id", groupId).
      neq("id", projectId);

      const otherProjectIds = (otherProjects || []).map((p: any) => p.id);
      const projectNameMap = new Map((otherProjects || []).map((p: any) => [p.id, p.name]));
      if (otherProjectIds.length > 0) {
        const { data: slots } = await supabase.
        from("time_slots").
        select("id, date, start_time, end_time, project_id").
        in("project_id", otherProjectIds);

        if (slots && slots.length > 0) {
          const slotIds = slots.map((s: any) => s.id);
          const { data: assignments } = await supabase.
          from("assignments").
          select("user_id, time_slot_id").
          in("time_slot_id", slotIds);

          const slotMap = new Map(slots.map((s: any) => [s.id, s]));
          const assigned: AssignedSlot[] = (assignments || []).map((a: any) => {
            const slot = slotMap.get(a.time_slot_id);
            return {
              user_id: a.user_id,
              date: slot?.date || "",
              start_time: slot?.start_time?.slice(0, 5) || "",
              end_time: slot?.end_time?.slice(0, 5) || "",
              project_name: projectNameMap.get(slot?.project_id) || ""
            };
          });
          setAssignedSlots(assigned);
        } else {
          setAssignedSlots([]);
        }
      } else {
        setAssignedSlots([]);
      }

      // Fetch current project's assignments
      const { data: mySlots } = await supabase.
      from("time_slots").
      select("id, date, start_time, end_time, tag").
      eq("project_id", projectId);

      if (mySlots && mySlots.length > 0) {
        const mySlotIds = mySlots.map((s: any) => s.id);
        const { data: myAssigns } = await supabase.
        from("assignments").
        select("id, user_id, time_slot_id").
        in("time_slot_id", mySlotIds);

        const mySlotMap = new Map(mySlots.map((s: any) => [s.id, s]));
        setCurrentProjectAssignments(
          (myAssigns || []).map((a: any) => {
            const slot = mySlotMap.get(a.time_slot_id);
            return {
              user_id: a.user_id,
              date: slot?.date || "",
              start_time: slot?.start_time?.slice(0, 5) || "",
              end_time: slot?.end_time?.slice(0, 5) || "",
              tag: slot?.tag || null,
              time_slot_id: a.time_slot_id,
              assignment_id: a.id
            };
          })
        );
      } else {
        setCurrentProjectAssignments([]);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [projectId, groupId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const getName = (userId: string) => members.find((m) => m.user_id === userId)?.display_name || "이름 없음";

  const getAvailableMembers = useCallback(
    (date: Date, time?: string) => {
      const dow = toDayOfWeek(date);
      const dateStr = format(date, "yyyy-MM-dd");

      return members.map((m) => {
        const dow = toDayOfWeek(date);
        const dateStr = format(date, "yyyy-MM-dd");
        const chunks = weeklyData.filter((w) => w.user_id === m.user_id && w.day_of_week === dow);
        if (chunks.length === 0) return { ...m, available: false, reason: "당일 불가", chunks: [] as WeeklyRow[] };

        const blockedEntries = blockedData.filter(
          (b) => b.user_id === m.user_id && isDateInRange(dateStr, b.start_date, b.end_date)
        );
        const isFullDayBlocked = blockedEntries.some((b) => !b.start_time);
        if (isFullDayBlocked) return { ...m, available: false, reason: "불가 기간", chunks: [] as WeeklyRow[] };

        const userAssignments = [
        ...assignedSlots.filter((a) => a.user_id === m.user_id && a.date === dateStr),
        ...currentProjectAssignments.filter((a) => a.user_id === m.user_id && a.date === dateStr).map((a) => ({ ...a, project_name: "" }))];


        if (time) {
          const queryMin = timeToMinutes(time);
          const isTimeBlocked = blockedEntries.some((b) => {
            if (!b.start_time || !b.end_time) return false;
            const bs = timeToMinutes(b.start_time);
            const be = timeToMinutes(b.end_time);
            return queryMin >= bs && queryMin < be;
          });
          if (isTimeBlocked) return { ...m, available: false, reason: "불가 시간", chunks };

          const isAssigned = userAssignments.some((a) => {
            const as_ = timeToMinutes(a.start_time);
            const ae = timeToMinutes(a.end_time);
            return queryMin >= as_ && queryMin < ae;
          });
          if (isAssigned) return { ...m, available: false, reason: "다른 배정", chunks };

          const inRange = chunks.some((c) => {
            const s = timeToMinutes(c.start_time);
            const e = timeToMinutes(c.end_time);
            return queryMin >= s && queryMin < e;
          });
          return { ...m, available: inRange, reason: inRange ? "가능" : "시간 불일치", chunks };
        }

        if (userAssignments.length > 0) {
          const hasOpenChunk = chunks.some((c) => {
            const cs = timeToMinutes(c.start_time);
            const ce = timeToMinutes(c.end_time);
            return !userAssignments.some((a) => {
              const as_ = timeToMinutes(a.start_time);
              const ae = timeToMinutes(a.end_time);
              return as_ <= cs && ae >= ce;
            });
          });
          if (!hasOpenChunk) return { ...m, available: false, reason: "다른 배정", chunks };
          return { ...m, available: true, reason: "일부 배정", chunks };
        }

        if (blockedEntries.length > 0 && blockedEntries.every((b) => b.start_time)) {
          return { ...m, available: true, reason: "일부 불가", chunks };
        }

        return { ...m, available: true, reason: "가능", chunks };
      });
    },
    [members, weeklyData, blockedData, assignedSlots, currentProjectAssignments]
  );

  // Search results
  const searchResults = useMemo(() => {
    if (!searchDate) return null;
    return getAvailableMembers(searchDate, searchTime || undefined);
  }, [searchDate, searchTime, getAvailableMembers]);

  // Weeks for weekly calendar
  const weeks = useMemo(() => {
    const today = new Date();
    const result: Date[][] = [];
    for (let w = -2; w < 12; w++) {
      const weekStart = startOfWeek(addDays(today, w * 7), { weekStartsOn: 1 });
      const week: Date[] = [];
      for (let d = 0; d < 7; d++) week.push(addDays(weekStart, d));
      result.push(week);
    }
    return result;
  }, []);

  // Month calendar days
  const monthDays = useMemo(() => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(currentMonth);
    // Find Monday before or on monthStart
    const calStart = startOfWeek(monthStart, { weekStartsOn: 1 });
    const days: Date[] = [];
    let cursor = calStart;
    // Fill 6 weeks (42 days)
    for (let i = 0; i < 42; i++) {
      days.push(cursor);
      cursor = addDays(cursor, 1);
    }
    return days;
  }, [currentMonth]);

  const membersWithData = members.filter((m) => weeklyData.some((w) => w.user_id === m.user_id));

  if (loading) {
    return <Card className="p-6 text-center text-sm text-muted-foreground border">로딩 중...</Card>;
  }

  // Timeline renderer (shared between weekly/monthly calendar)
  const renderTimeline = (selectedDate: Date) => {
    const dateStr = format(selectedDate, "yyyy-MM-dd");
    const dow = toDayOfWeek(selectedDate);
    const allChunks = weeklyData.filter((w) => w.day_of_week === dow);
    if (allChunks.length === 0) return (
      <div className="mt-6 pt-3 border-t">
        <p className="text-xs text-muted-foreground text-center py-4">이 요일에 가용 시간을 설정한 멤버가 없습니다.</p>
      </div>);


    const axisStart = timelineStartHour * 60;
    const axisEnd = timelineEndHour * 60;
    const totalSpan = axisEnd - axisStart;
    if (totalSpan <= 0) return null;

    const hours: number[] = [];
    for (let h = axisStart; h <= axisEnd; h += 60) hours.push(h);

    const memberBars = members.map((m) => {
      const chunks = weeklyData.filter((w) => w.user_id === m.user_id && w.day_of_week === dow);
      if (chunks.length === 0) return { ...m, bars: [] as any[] };
      const userBlocked = blockedData.filter(
        (b) => b.user_id === m.user_id && isDateInRange(dateStr, b.start_date, b.end_date)
      );
      const isFullDayBlocked = userBlocked.some((b) => !b.start_time);
      if (isFullDayBlocked) return { ...m, bars: [] };
      const timeBlocks = userBlocked.
      filter((b) => b.start_time && b.end_time).
      map((b) => ({ start: timeToMinutes(b.start_time!), end: timeToMinutes(b.end_time!) }));
      const userAssigned = [
      ...assignedSlots.
      filter((a) => a.user_id === m.user_id && a.date === dateStr).
      map((a) => ({ start: timeToMinutes(a.start_time), end: timeToMinutes(a.end_time), project_name: a.project_name })),
      ...currentProjectAssignments.
      filter((a) => a.user_id === m.user_id && a.date === dateStr).
      map((a) => ({ start: timeToMinutes(a.start_time), end: timeToMinutes(a.end_time), project_name: a.tag || "" }))];


      const bars: {start: number;end: number;type: "available" | "blocked" | "assigned";project_name?: string;}[] = [];
      chunks.forEach((c) => {
        const cs = timeToMinutes(c.start_time);
        const ce = timeToMinutes(c.end_time);
        const cuts = [...timeBlocks, ...userAssigned].
        filter((r) => r.start < ce && r.end > cs).
        sort((a, b) => a.start - b.start);
        cuts.forEach((cut) => {
          const matchedAssignment = userAssigned.find((a) => a.start === cut.start && a.end === cut.end);
          const type = matchedAssignment ? "assigned" as const : "blocked" as const;
          bars.push({ start: Math.max(cut.start, cs), end: Math.min(cut.end, ce), type, project_name: (matchedAssignment as any)?.project_name });
        });
        let cursor = cs;
        cuts.forEach((cut) => {
          const cutStart = Math.max(cut.start, cs);
          if (cursor < cutStart) bars.push({ start: cursor, end: cutStart, type: "available" });
          cursor = Math.max(cursor, Math.min(cut.end, ce));
        });
        if (cursor < ce) bars.push({ start: cursor, end: ce, type: "available" });
      });

      return { ...m, bars };
    }).filter((m) => weeklyData.some((w) => w.user_id === m.user_id && w.day_of_week === dow)).
    sort((a, b) => (a.display_name || "").localeCompare(b.display_name || "", "ko"));

    return (
      <div className="mt-3 pt-3 border-t">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-3">
          <p className="font-medium text-foreground text-base">
            {format(selectedDate, "M월 d일 (EEE)", { locale: ko })} 타임라인
          </p>
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <select
              value={timelineStartHour}
              onChange={(e) => setTimelineStartHour(Number(e.target.value))}
              className="border border-border rounded px-1 py-0.5 bg-background text-foreground text-xs">
              
              {Array.from({ length: 24 }, (_, i) =>
              <option key={i} value={i}>{i}시</option>
              )}
            </select>
            <span>~</span>
            <select
              value={timelineEndHour}
              onChange={(e) => setTimelineEndHour(Number(e.target.value))}
              className="border border-border rounded px-1 py-0.5 bg-background text-foreground text-xs">
              
              {Array.from({ length: 24 }, (_, i) => i + 1).map((h) =>
              <option key={h} value={h}>{h}시</option>
              )}
            </select>
          </div>
        </div>
        <div className="overflow-x-auto -mx-4 px-4 pb-1">
          <div style={{ minWidth: `${Math.max(320, hours.length * 32 + 60)}px` }}>
            <div className="flex">
              <div className="w-[44px] sm:w-[72px] shrink-0" />
              <div className="flex-1 relative h-5 mr-1 sm:mr-3">
                {hours.map((h, idx) => {
                  const left = (h - axisStart) / totalSpan * 100;
                  const hourVal = Math.floor(h / 60);
                  const showLabel = true;
                  if (!showLabel) return null;
                  return (
                    <span
                      key={h}
                      className="absolute text-[9px] sm:text-xs text-muted-foreground -translate-x-1/2 whitespace-nowrap"
                      style={{ left: `${left}%` }}>
                      {hourVal}
                    </span>);

                })}
              </div>
            </div>
            <div className="space-y-0.5 sm:space-y-1">
              {memberBars.map((m) =>
              <div key={m.user_id} className="flex items-center">
                  <div className="w-[44px] sm:w-[72px] shrink-0 text-[10px] sm:text-sm font-medium text-foreground truncate pr-1 sm:pr-2">
                    {m.display_name}
                  </div>
                  <div className="flex-1 relative h-5 sm:h-6 bg-muted/20 rounded mr-1 sm:mr-3">
                    {hours.map((h) => {
                    const left = (h - axisStart) / totalSpan * 100;
                    return (
                      <div
                        key={h}
                        className="absolute top-0 bottom-0 border-l border-border/30"
                        style={{ left: `${left}%` }} />);

                  })}
                    {m.bars.map((bar: any, i: number) => {
                    const left = (bar.start - axisStart) / totalSpan * 100;
                    const width = (bar.end - bar.start) / totalSpan * 100;
                    return (
                      <div
                        key={i}
                        className={cn(
                          "absolute top-0.5 bottom-0.5 sm:top-1 sm:bottom-1 rounded-sm overflow-hidden flex items-center",
                          bar.type === "available" ?
                          "bg-primary/60" :
                          bar.type === "assigned" ?
                          "bg-amber-400/60" :
                          "bg-destructive/40"
                        )}
                        style={{ left: `${left}%`, width: `${width}%` }}
                        title={
                        bar.type === "available" ?
                        `가능 ${Math.floor(bar.start / 60)}:${String(bar.start % 60).padStart(2, "0")}~${Math.floor(bar.end / 60)}:${String(bar.end % 60).padStart(2, "0")}` :
                        bar.type === "assigned" ?
                        `${bar.project_name || '다른 배정'} ${Math.floor(bar.start / 60)}:${String(bar.start % 60).padStart(2, "0")}~${Math.floor(bar.end / 60)}:${String(bar.end % 60).padStart(2, "0")}` :
                        `불가 ${Math.floor(bar.start / 60)}:${String(bar.start % 60).padStart(2, "0")}~${Math.floor(bar.end / 60)}:${String(bar.end % 60).padStart(2, "0")}`
                        }>
                          {bar.type === "assigned" && bar.project_name &&
                        <span className="text-[9px] sm:text-[11px] leading-none text-amber-900 font-medium px-0.5 truncate">
                              {bar.project_name}
                            </span>
                        }
                        </div>);

                  })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
        <div className="flex gap-3 mt-2 pt-2 border-t border-border/30">
          <div className="flex items-center gap-1">
            <div className="w-3 h-2.5 rounded-sm bg-primary/60" />
            <span className="text-xs text-muted-foreground">가능</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-3 h-2.5 rounded-sm bg-destructive/40" />
            <span className="text-xs text-muted-foreground">불가</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-3 h-2.5 rounded-sm bg-amber-400/60" />
            <span className="text-xs text-muted-foreground">다른 배정</span>
          </div>
        </div>
      </div>);

  };

  // Render calendar date cell
  const renderDateCell = (date: Date, isCompact = false) => {
    const results = getAvailableMembers(date);
    const availableMembers = results.filter((r) => r.available);
    const availCount = availableMembers.length;
    const dateStr = format(date, "d");
    const isSelected = calDate && format(calDate, "yyyy-MM-dd") === format(date, "yyyy-MM-dd");

    const cellContent = (
      <button
        onClick={() => setCalDate(date)}
        className={cn("p-1 sm:p-1.5 border text-xs transition-all text-left rounded-lg bg-primary-foreground border-card w-full",
        isCompact ? "min-h-[40px] sm:min-h-[52px]" : "min-h-[52px] sm:min-h-[70px]",
        isSelected ?
        "border-primary bg-primary/10" :
        availCount > 0 ?
        "border-border/30 bg-primary/5 hover:bg-primary/10" :
        "border-transparent bg-muted/20 hover:bg-muted/30"
        )}>
        <div className="text-[10px] sm:text-sm font-semibold mb-0.5">{dateStr}</div>
        <div className={cn("text-xs sm:text-sm font-medium", 
          availCount > 0 ? "text-primary" : "text-muted-foreground/50"
        )}>
          {availCount}명
        </div>
      </button>
    );

    if (availCount === 0) {
      return <div key={format(date, "yyyy-MM-dd")}>{cellContent}</div>;
    }

    return (
      <HoverCard key={format(date, "yyyy-MM-dd")} openDelay={200} closeDelay={100}>
        <HoverCardTrigger asChild>
          {cellContent}
        </HoverCardTrigger>
        <HoverCardContent className="w-auto min-w-[120px] p-3" align="center" side="top">
          <div className="space-y-2">
            <p className="text-sm font-semibold text-foreground border-b border-border pb-2">
              {format(date, "M월 d일 (EEE)", { locale: ko })}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {[...availableMembers]
                .sort((a, b) => (a.display_name || "").localeCompare(b.display_name || "", "ko"))
                .map((m) => (
                  <span key={m.user_id} className="text-sm text-primary font-medium">
                    {m.display_name}
                  </span>
                ))}
            </div>
          </div>
        </HoverCardContent>
      </HoverCard>
    );
  };

  return (
    <div className="space-y-4">

        <Card className="p-4 border space-y-4">
          {/* Search inline */}
          <div className="flex items-center gap-2 sm:gap-3 flex-wrap pb-3 border-b border-border/30">
            <div className="flex items-center gap-1.5">
              <Search className="h-4 w-4 text-primary" />
              <span className="text-sm font-medium text-primary">검색</span>
            </div>
            <div className="space-y-0.5">
              <Popover open={searchCalOpen} onOpenChange={setSearchCalOpen}>
                <PopoverTrigger asChild>
                  <Button variant="outline" size="sm" className={cn("h-9 text-sm gap-1.5 w-[160px] justify-start", !searchDate && "text-muted-foreground")}>
                    <CalendarIcon className="h-3 w-3" />
                    {searchDate ? format(searchDate, "M/d (EEE)", { locale: ko }) : "날짜 선택"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                  mode="single"
                  selected={searchDate}
                  onSelect={(d) => {setSearchDate(d);if (d) setCalDate(d);setSearchCalOpen(false);}}
                  className={cn("p-3 pointer-events-auto")}
                  locale={ko} />
                
                </PopoverContent>
              </Popover>
            </div>
            <div className="flex items-center gap-1">
              <Select value={searchHour || "__none__"} onValueChange={(v) => {setSearchHour(v === "__none__" ? "" : v);if (v === "__none__") setSearchMinute("");}}>
               <SelectTrigger className="h-9 w-[80px] text-sm">
                  <SelectValue placeholder="시" />
                </SelectTrigger>
                <SelectContent className="max-h-[200px]">
                  <SelectItem value="__none__" className="text-sm text-muted-foreground">전체</SelectItem>
                  {Array.from({ length: 24 }, (_, i) => {
                  const val = String(i).padStart(2, "0");
                  return <SelectItem key={val} value={val} className="text-sm">{i}시</SelectItem>;
                }).filter((_, i) => i >= searchTimeRangeStart && i <= searchTimeRangeEnd)}
                </SelectContent>
              </Select>
              <span className="text-sm text-muted-foreground">:</span>
              <Select value={searchMinute || "00"} onValueChange={setSearchMinute} disabled={!searchHour}>
               <SelectTrigger className="h-9 w-[76px] text-sm">
                   <SelectValue placeholder="분" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="00" className="text-sm">00분</SelectItem>
                  <SelectItem value="30" className="text-sm">30분</SelectItem>
                </SelectContent>
              </Select>
              <Popover>
                <PopoverTrigger asChild>
                  <button className="text-muted-foreground hover:text-foreground ml-1.5 p-1 text-base">⚙</button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-3 space-y-2" align="start">
                  <p className="text-[11px] font-medium text-foreground">시간 범위</p>
                  <div className="flex items-center gap-1.5">
                    <select value={searchTimeRangeStart} onChange={(e) => setSearchTimeRangeStart(Number(e.target.value))} className="border border-border rounded px-1.5 py-1 bg-background text-foreground text-xs">
                      {Array.from({ length: 24 }, (_, i) => <option key={i} value={i}>{i}시</option>)}
                    </select>
                    <span className="text-xs text-muted-foreground">~</span>
                    <select value={searchTimeRangeEnd} onChange={(e) => setSearchTimeRangeEnd(Number(e.target.value))} className="border border-border rounded px-1.5 py-1 bg-background text-foreground text-xs">
                      {Array.from({ length: 24 }, (_, i) => <option key={i} value={i}>{i}시</option>)}
                    </select>
                  </div>
                </PopoverContent>
              </Popover>
            </div>
            {searchDate &&
          <Button size="sm" variant="ghost" className="h-9 text-sm text-muted-foreground" onClick={() => {setSearchDate(undefined);setSearchHour("");setSearchMinute("");}}>
                초기화
              </Button>
          }
          </div>

          {/* Search results */}
          {searchResults && (() => {
          // Count current project assignments for the search month
          const searchMonthStr = searchDate ? format(searchDate, "yyyy-MM") : "";
          const monthAssignCounts = new Map<string, number>();
          currentProjectAssignments.forEach((a) => {
            if (a.date.startsWith(searchMonthStr)) {
              monthAssignCounts.set(a.user_id, (monthAssignCounts.get(a.user_id) || 0) + 1);
            }
          });
          const getMonthCount = (uid: string) => monthAssignCounts.get(uid) || 0;

          const available = searchResults.filter((r) => r.available).
          sort((a, b) => getMonthCount(a.user_id) - getMonthCount(b.user_id));
          const unavailable = searchResults.filter((r) => !r.available);
          return (
            <div className="space-y-3 pb-3 border-b border-border/30">
                <p className="text-sm font-medium text-muted-foreground">
                  {format(searchDate!, "M월 d일 (EEE)", { locale: ko })}
                  {searchTime && ` ${searchTime}`} 결과
                </p>

                {/* Available members - sorted by least assigned */}
                <div className="space-y-1">
                  {available.map((r) => {
                  const cnt = getMonthCount(r.user_id);
                  return (
                    <button
                      key={r.user_id}
                      onClick={() => {
                        if (isAdmin && searchDate) {
                          setAssignTarget({ userId: r.user_id, name: r.display_name, chunks: r.chunks.map((c) => ({ start_time: c.start_time, end_time: c.end_time })) });
                          setAssignDialogOpen(true);
                        }
                      }}
                      className={cn(
                        "flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm bg-primary/10 border border-primary/20 w-full text-left",
                        isAdmin && "cursor-pointer hover:bg-primary/20 transition-colors"
                      )}>
                      
                      <Check className="h-4 w-4 text-primary shrink-0" />
                      <span className="font-medium text-foreground whitespace-nowrap shrink-0">{r.display_name}</span>
                      {cnt > 0 &&
                      <span className="text-xs text-muted-foreground whitespace-nowrap shrink-0">이번달 {cnt}회</span>
                      }
                      {r.chunks.length > 0 &&
                      <span className="text-xs text-muted-foreground flex-1 min-w-0">
                          {r.chunks.map((c) => `${c.start_time}~${c.end_time}`).join(", ")}
                        </span>
                      }
                      <span className="text-xs px-1.5 py-0.5 rounded bg-primary/15 text-primary whitespace-nowrap shrink-0">
                        {r.reason}
                      </span>
                    </button>);

                })}
                  {available.length === 0 &&
                <p className="text-sm text-muted-foreground text-center py-2">가능한 멤버가 없습니다</p>
                }
                </div>

                {/* Unavailable members - horizontal inline */}
                {unavailable.length > 0 &&
              <div className="flex flex-wrap items-start gap-x-1.5 gap-y-0.5 text-sm text-muted-foreground">
                    <span className="flex items-center gap-1 font-medium shrink-0">
                      <X className="h-3.5 w-3.5" />
                      불가 {unavailable.length}명
                    </span>
                    <span className="text-xs text-muted-foreground/70">
                      {unavailable.map((r) => `${r.display_name}(${r.reason})`).join(", ")}
                    </span>
                  </div>
              }

                <p className="text-xs text-muted-foreground">
                  가능: {available.length}명 / 전체: {searchResults.length}명
                </p>
              </div>);

        })()}

          {/* Current project assignment overview calendar */}
          {currentProjectAssignments.length > 0 &&
        <div className="pb-3 border-b border-border/30 space-y-2">
              <button
            onClick={() => setShowAssignmentCal((v) => !v)}
            className="flex items-center justify-between w-full">
            
                <h4 className="font-semibold text-foreground text-base">배정 현황</h4>
                <div className="flex items-center gap-1.5">
                  <span className="text-muted-foreground text-sm">{currentProjectAssignments.length}건</span>
                  <ChevronRight className={cn("h-3.5 w-3.5 text-muted-foreground transition-transform", showAssignmentCal && "rotate-90")} />
                </div>
              </button>
              {showAssignmentCal && (() => {
            const acMonthStart = startOfMonth(assignCalMonth);
            const acCalStart = startOfWeek(acMonthStart, { weekStartsOn: 1 });
            const acDays: Date[] = [];
            for (let i = 0; i < 42; i++) acDays.push(addDays(acCalStart, i));

            return (
              <div>
                    <div className="flex items-center justify-center gap-2 mb-2">
                      <Button size="sm" variant="ghost" className="h-6 w-6 p-0" onClick={() => setAssignCalMonth((m) => addMonths(m, -1))}>
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </Button>
                      <span className="font-medium text-foreground min-w-[80px] text-center text-base">
                        {format(assignCalMonth, "yyyy년 M월", { locale: ko })}
                      </span>
                      <Button size="sm" variant="ghost" className="h-6 w-6 p-0" onClick={() => setAssignCalMonth((m) => addMonths(m, 1))}>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                    <div className="grid grid-cols-7 gap-0.5">
                      {DAY_LABELS.map((label, i) =>
                  <div key={label} className={cn("text-center text-[10px] sm:text-sm font-semibold py-1", i >= 5 ? "text-muted-foreground" : "text-foreground")}>
                          {label}
                        </div>
                  )}
                      {acDays.map((date) => {
                    const dateStr = format(date, "yyyy-MM-dd");
                    const inMonth = isSameMonth(date, assignCalMonth);
                    const dayAssignments = currentProjectAssignments.filter((a) => a.date === dateStr);
                    const dayNum = date.getDate();
                    // Group by user
                    const userIds = [...new Set(dayAssignments.map((a) => a.user_id))];

                    return (
                      <Popover key={dateStr}>
                            <PopoverTrigger asChild>
                              <div
                            className={cn(
                              "rounded p-1 min-h-[40px] sm:min-h-[48px] text-left border transition-colors",
                              !inMonth && "opacity-20",
                              dayAssignments.length > 0 ?
                              "bg-primary/5 border-primary/15 cursor-pointer hover:bg-primary/10" :
                              "border-transparent"
                            )}>
                            
                                <div className={cn("text-[10px] sm:text-sm font-bold mb-0.5", dayAssignments.length > 0 ? "text-foreground" : "text-muted-foreground/50")}>
                                  {dayNum}
                                </div>
                                {userIds.slice(0, 2).map((uid) => {
                              const userAssigns = dayAssignments.filter((a) => a.user_id === uid);
                              const name = getName(uid);
                              const tag = userAssigns[0]?.tag;
                              return (
                                <div key={uid} className="leading-tight mb-1 overflow-hidden">
                                      <span className="text-[8px] font-medium text-foreground/80 block truncate sm:text-sm">{name}{tag && <span className="text-primary"> ({tag})</span>}</span>
                                    </div>);

                            })}
                                {userIds.length > 2 &&
                            <div className="text-[7px] sm:text-[10px] text-muted-foreground">+{userIds.length - 2}명</div>
                            }
                              </div>
                            </PopoverTrigger>
                            {dayAssignments.length > 0 &&
                        <PopoverContent className="w-72 p-3" side="right" align="start">
                                <div className="space-y-2">
                                  <div className="text-xs font-semibold text-foreground border-b border-border pb-1.5">
                                    {format(date, "M월 d일 (EEE)", { locale: ko })} 배정 내역
                                  </div>
                                  {dayAssignments.map((a, idx) =>
                            <div key={idx} className="flex items-start gap-2 text-xs group">
                                      <div className="flex-1 space-y-0.5">
                                        <div className="font-medium text-foreground">{getName(a.user_id)}</div>
                                        <div className="text-muted-foreground">
                                          {a.start_time?.slice(0, 5)} – {a.end_time?.slice(0, 5)}
                                        </div>
                                      </div>
                                      {a.tag &&
                              <span className="text-[10px] bg-primary/10 text-primary rounded px-1.5 py-0.5 shrink-0">{a.tag}</span>
                              }
                                      {isAdmin && (
                                        <div className="flex items-center gap-1 shrink-0">
                                          <button
                                            onClick={async (e) => {
                                              e.stopPropagation();
                                              // Edit: open assign dialog with pre-filled data
                                              const member = members.find(m => m.user_id === a.user_id);
                                              const memberChunks = weeklyData
                                                .filter(w => w.user_id === a.user_id && w.day_of_week === toDayOfWeek(date))
                                                .map(c => ({ start_time: c.start_time, end_time: c.end_time }));
                                              // Delete old assignment first, then open dialog to create new
                                              await supabase.from("assignments").delete().eq("id", a.assignment_id);
                                              await supabase.from("time_slots").delete().eq("id", a.time_slot_id);
                                              fetchData();
                                              setAssignDate(date);
                                              setAssignTarget({
                                                userId: a.user_id,
                                                name: member?.display_name || getName(a.user_id),
                                                chunks: memberChunks.length > 0 ? memberChunks : [{ start_time: a.start_time, end_time: a.end_time }]
                                              });
                                              setAssignDialogOpen(true);
                                            }}
                                            className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                                            title="수정">
                                            <Pencil className="h-3 w-3" />
                                          </button>
                                          <button
                                            onClick={async (e) => {
                                              e.stopPropagation();
                                              if (!confirm(`${getName(a.user_id)}의 배정을 삭제하시겠습니까?`)) return;
                                              await supabase.from("assignments").delete().eq("id", a.assignment_id);
                                              await supabase.from("time_slots").delete().eq("id", a.time_slot_id);
                                              fetchData();
                                              toast({ title: "배정이 삭제되었습니다" });
                                            }}
                                            className="p-1 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors"
                                            title="삭제">
                                            <Trash2 className="h-3 w-3" />
                                          </button>
                                        </div>
                                      )}
                                    </div>
                            )}
                                </div>
                              </PopoverContent>
                        }
                          </Popover>);

                  })}
                    </div>
                  </div>);

          })()}
            </div>
        }

          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:justify-between">
            <h4 className="font-semibold text-foreground text-base">가용 현황</h4>
            <div className="flex items-center gap-2">
              {/* Weekly/Monthly toggle */}
              <div className="flex items-center bg-muted/50 rounded-md p-0.5">
                <button
                onClick={() => setCalMode("weekly")}
                className={cn("font-medium px-2.5 py-1 rounded transition-colors text-sm",

                calMode === "weekly" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                )}>
                
                  주간
                </button>
                <button
                onClick={() => setCalMode("monthly")}
                className={cn("font-medium px-2.5 py-1 rounded transition-colors text-sm",

                calMode === "monthly" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                )}>
                
                  월간
                </button>
              </div>

              {/* Navigation */}
              {calMode === "weekly" ?
            <div className="flex items-center gap-1">
                  <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => setCurrentWeekIdx((i) => Math.max(0, i - 1))}>
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <span className="text-[11px] min-w-[80px] sm:min-w-[100px] text-center sm:text-sm text-secondary-foreground">
                    {weeks[currentWeekIdx] && format(weeks[currentWeekIdx][0], "M/d", { locale: ko })} - {weeks[currentWeekIdx] && format(weeks[currentWeekIdx][6], "M/d", { locale: ko })}
                  </span>
                  <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => setCurrentWeekIdx((i) => Math.min(weeks.length - 1, i + 1))}>
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div> :

            <div className="flex items-center gap-1">
                  <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => setCurrentMonth((m) => addMonths(m, -1))}>
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <span className="min-w-[80px] text-center text-sm text-secondary-foreground">
                    {format(currentMonth, "yyyy년 M월", { locale: ko })}
                  </span>
                  <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => setCurrentMonth((m) => addMonths(m, 1))}>
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
            }
            </div>
          </div>

          {/* Day labels */}
          <div className="grid grid-cols-7 gap-1">
            {DAY_LABELS.map((label, i) =>
          <div key={label} className={cn("text-center text-[11px] sm:text-sm font-semibold py-1", i >= 5 ? "text-muted-foreground" : "text-foreground")}>
                {label}
              </div>
          )}
          </div>

          {/* Calendar grid */}
          {calMode === "weekly" ?
        <div className="grid grid-cols-7 gap-1">
              {weeks[currentWeekIdx]?.map((date) => renderDateCell(date))}
            </div> :

        <div className="grid grid-cols-7 gap-1">
              {monthDays.map((date) => {
            const inMonth = isSameMonth(date, currentMonth);
            return (
              <div key={format(date, "yyyy-MM-dd")} className={cn(!inMonth && "opacity-30")}>
                    {renderDateCell(date, true)}
                  </div>);

          })}
            </div>
        }

          {/* Timeline for selected date */}
          {calDate && renderTimeline(calDate)}

          {/* Assignment Wizard - right after timeline */}
          {calDate && (
            <LongTermAssignmentWizard
              selectedDate={calDate}
              projectId={projectId}
              members={members}
              weeklyData={weeklyData}
              blockedData={blockedData}
              currentProjectAssignments={currentProjectAssignments}
              assignedSlots={assignedSlots}
              onRefresh={fetchData}
            />
          )}
        </Card>

        {/* Assign task dialog */}
        {assignTarget && (searchDate || assignDate) &&
      <AssignTaskDialog
        open={assignDialogOpen}
        onOpenChange={(open) => { setAssignDialogOpen(open); if (!open) setAssignDate(null); }}
        projectId={projectId}
        targetUserId={assignTarget.userId}
        targetUserName={assignTarget.name}
        date={(assignDate || searchDate)!}
        availableChunks={assignTarget.chunks}
        onAssigned={fetchData} />

      }
    </div>);

};

export default LongTermQueryView;