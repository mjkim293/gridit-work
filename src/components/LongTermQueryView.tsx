import { useState, useEffect, useMemo, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Search, CalendarDays, Table2, CalendarIcon, Check, X, ChevronLeft, ChevronRight } from "lucide-react";
import { format, parseISO, getDay, startOfWeek, addDays, isBefore, isAfter, isEqual } from "date-fns";
import { ko } from "date-fns/locale";
import { cn } from "@/lib/utils";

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
  // JS getDay: 0=Sun, 1=Mon...6=Sat → convert to 0=Mon...6=Sun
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

const LongTermQueryView = ({ projectId, groupId, isAdmin }: LongTermQueryViewProps) => {
  const { user } = useAuth();
  const [weeklyData, setWeeklyData] = useState<WeeklyRow[]>([]);
  const [blockedData, setBlockedData] = useState<BlockedRow[]>([]);
  const [members, setMembers] = useState<MemberInfo[]>([]);
  const [assignedSlots, setAssignedSlots] = useState<AssignedSlot[]>([]);
  const [loading, setLoading] = useState(true);

  // Search state
  const [searchDate, setSearchDate] = useState<Date | undefined>();
  const [searchTime, setSearchTime] = useState("");

  // Calendar state
  const [calDate, setCalDate] = useState<Date>(new Date());
  const [currentWeekIdx, setCurrentWeekIdx] = useState(0);

  // Timeline axis settings (hours)
  const [timelineStartHour, setTimelineStartHour] = useState(6);
  const [timelineEndHour, setTimelineEndHour] = useState(24);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [waRes, bdRes, gmRes] = await Promise.all([
        supabase.from("weekly_availability").select("user_id, day_of_week, start_time, end_time, memo").eq("project_id", projectId),
        supabase.from("blocked_dates").select("user_id, start_date, end_date, start_time, end_time, memo").eq("project_id", projectId),
        supabase.from("group_members").select("user_id, display_name").eq("group_id", groupId),
      ]);

      setWeeklyData((waRes.data || []).map((r: any) => ({
        ...r,
        start_time: r.start_time?.slice(0, 5) || "",
        end_time: r.end_time?.slice(0, 5) || "",
      })));
      setBlockedData((bdRes.data || []).map((b: any) => ({
        ...b,
        start_time: b.start_time?.slice(0, 5) || null,
        end_time: b.end_time?.slice(0, 5) || null,
      })));

      // Get profile names as fallback
      const userIds = (gmRes.data || []).map((m: any) => m.user_id);
      const { data: profiles } = await supabase.from("profiles").select("user_id, display_name").in("user_id", userIds);

      setMembers(
        (gmRes.data || []).map((m: any) => ({
          user_id: m.user_id,
          display_name: m.display_name || profiles?.find((p: any) => p.user_id === m.user_id)?.display_name || "이름 없음",
        }))
      );

      // Fetch assignments from other projects in the same group
      const { data: otherProjects } = await supabase
        .from("projects")
        .select("id, name")
        .eq("group_id", groupId)
        .neq("id", projectId);

      const otherProjectIds = (otherProjects || []).map((p: any) => p.id);
      const projectNameMap = new Map((otherProjects || []).map((p: any) => [p.id, p.name]));
      if (otherProjectIds.length > 0) {
        const { data: slots } = await supabase
          .from("time_slots")
          .select("id, date, start_time, end_time, project_id")
          .in("project_id", otherProjectIds);

        if (slots && slots.length > 0) {
          const slotIds = slots.map((s: any) => s.id);
          const { data: assignments } = await supabase
            .from("assignments")
            .select("user_id, time_slot_id")
            .in("time_slot_id", slotIds);

          const slotMap = new Map(slots.map((s: any) => [s.id, s]));
          const assigned: AssignedSlot[] = (assignments || []).map((a: any) => {
            const slot = slotMap.get(a.time_slot_id);
            return {
              user_id: a.user_id,
              date: slot?.date || "",
              start_time: slot?.start_time?.slice(0, 5) || "",
              end_time: slot?.end_time?.slice(0, 5) || "",
              project_name: projectNameMap.get(slot?.project_id) || "",
            };
          });
          setAssignedSlots(assigned);
        } else {
          setAssignedSlots([]);
        }
      } else {
        setAssignedSlots([]);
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

  // Find available members for a given date + optional time
  const getAvailableMembers = useCallback(
    (date: Date, time?: string) => {
      const dow = toDayOfWeek(date);
      const dateStr = format(date, "yyyy-MM-dd");

      return members.map((m) => {
        const dow = toDayOfWeek(date);
        const dateStr = format(date, "yyyy-MM-dd");

        // Get weekly chunks for this day
        const chunks = weeklyData.filter((w) => w.user_id === m.user_id && w.day_of_week === dow);
        if (chunks.length === 0) return { ...m, available: false, reason: "설정 없음", chunks: [] as WeeklyRow[] };

        // Check blocked dates for this user on this date
        const blockedEntries = blockedData.filter(
          (b) => b.user_id === m.user_id && isDateInRange(dateStr, b.start_date, b.end_date)
        );

        // If any blocked entry is all-day (no time specified), fully blocked
        const isFullDayBlocked = blockedEntries.some((b) => !b.start_time);
        if (isFullDayBlocked) return { ...m, available: false, reason: "불가 기간", chunks: [] as WeeklyRow[] };

        // Check assignments from other projects on this date
        const userAssignments = assignedSlots.filter(
          (a) => a.user_id === m.user_id && a.date === dateStr
        );

        // If time specified in query, check against blocks, assignments, and weekly chunks
        if (time) {
          const queryMin = timeToMinutes(time);

          // Check if query time falls in a time-based block
          const isTimeBlocked = blockedEntries.some((b) => {
            if (!b.start_time || !b.end_time) return false;
            const bs = timeToMinutes(b.start_time);
            const be = timeToMinutes(b.end_time);
            return queryMin >= bs && queryMin < be;
          });
          if (isTimeBlocked) return { ...m, available: false, reason: "불가 시간", chunks };

          // Check if query time overlaps with an existing assignment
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

        // No specific time: check if any weekly chunk fully overlaps with an assignment
        if (userAssignments.length > 0) {
          // Filter chunks to see if all are covered by assignments
          const hasOpenChunk = chunks.some((c) => {
            const cs = timeToMinutes(c.start_time);
            const ce = timeToMinutes(c.end_time);
            // Check if this chunk has any time NOT covered by assignments
            return !userAssignments.some((a) => {
              const as_ = timeToMinutes(a.start_time);
              const ae = timeToMinutes(a.end_time);
              return as_ <= cs && ae >= ce;
            });
          });
          if (!hasOpenChunk) return { ...m, available: false, reason: "다른 배정", chunks };
          return { ...m, available: true, reason: "일부 배정", chunks };
        }

        // No specific time query: filter out blocked time ranges from available chunks
        if (blockedEntries.length > 0 && blockedEntries.every((b) => b.start_time)) {
          return { ...m, available: true, reason: "일부 불가", chunks };
        }

        return { ...m, available: true, reason: "가능", chunks };
      });
    },
    [members, weeklyData, blockedData, assignedSlots]
  );

  // Search results
  const searchResults = useMemo(() => {
    if (!searchDate) return null;
    return getAvailableMembers(searchDate, searchTime || undefined);
  }, [searchDate, searchTime, getAvailableMembers]);

  // Calendar week view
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

  // Excel table view data
  const tableData = useMemo(() => {
    // Members who have submitted availability
    const submittedMembers = members.filter((m) =>
      weeklyData.some((w) => w.user_id === m.user_id)
    );
    return submittedMembers;
  }, [members, weeklyData]);

  if (loading) {
    return <Card className="p-6 text-center text-sm text-muted-foreground border">로딩 중...</Card>;
  }

  const membersWithData = members.filter((m) => weeklyData.some((w) => w.user_id === m.user_id));

  return (
    <Tabs defaultValue="search" className="w-full">
      <TabsList className="mb-4">
        <TabsTrigger value="search" className="gap-1 text-xs">
          <Search className="h-3.5 w-3.5" /> 검색
        </TabsTrigger>
        <TabsTrigger value="calendar" className="gap-1 text-xs">
          <CalendarDays className="h-3.5 w-3.5" /> 캘린더
        </TabsTrigger>
        <TabsTrigger value="table" className="gap-1 text-xs">
          <Table2 className="h-3.5 w-3.5" /> 테이블
        </TabsTrigger>
      </TabsList>

      {/* Search Tab */}
      <TabsContent value="search">
        <Card className="p-4 border space-y-4">
          <h4 className="text-sm font-semibold text-foreground">날짜 + 시간 검색</h4>
          <div className="flex gap-4 flex-wrap items-end">
            <div className="space-y-1">
              <Label className="text-xs">날짜</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" size="sm" className={cn("h-9 text-xs gap-2 w-[150px] justify-start", !searchDate && "text-muted-foreground")}>
                    <CalendarIcon className="h-3.5 w-3.5" />
                    {searchDate ? format(searchDate, "M/d (EEE)", { locale: ko }) : "날짜 선택"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={searchDate}
                    onSelect={setSearchDate}
                    className={cn("p-3 pointer-events-auto")}
                    locale={ko}
                  />
                </PopoverContent>
              </Popover>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">시간 (선택)</Label>
              <Input
                type="time"
                value={searchTime}
                onChange={(e) => setSearchTime(e.target.value)}
                className="h-9 w-[150px] text-xs"
              />
            </div>
          </div>

          {searchResults && (
            <div className="space-y-2 pt-2 border-t">
              <p className="text-xs text-muted-foreground">
                {format(searchDate!, "M월 d일 (EEE)", { locale: ko })}
                {searchTime && ` ${searchTime}`} 결과
              </p>
              <div className="space-y-1">
                {searchResults
                  .sort((a, b) => (a.available === b.available ? 0 : a.available ? -1 : 1))
                  .map((r) => (
                    <div
                      key={r.user_id}
                      className={cn(
                        "flex items-center justify-between px-3 py-2 rounded-lg text-xs",
                        r.available
                          ? "bg-primary/10 border border-primary/20"
                          : "bg-muted/30 border border-transparent"
                      )}
                    >
                      <div className="flex items-center gap-2">
                        {r.available ? (
                          <Check className="h-3.5 w-3.5 text-primary" />
                        ) : (
                          <X className="h-3.5 w-3.5 text-muted-foreground" />
                        )}
                        <span className={cn("font-medium", r.available ? "text-foreground" : "text-muted-foreground")}>
                          {r.display_name}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {r.available && r.chunks.length > 0 && (
                          <span className="text-[10px] text-muted-foreground">
                            {r.chunks.map((c) => `${c.start_time}~${c.end_time}`).join(", ")}
                          </span>
                        )}
                        <span className={cn(
                          "text-[10px] px-1.5 py-0.5 rounded",
                          r.available ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground"
                        )}>
                          {r.reason}
                        </span>
                      </div>
                    </div>
                  ))}
              </div>
              <p className="text-[10px] text-muted-foreground">
                가능: {searchResults.filter((r) => r.available).length}명 / 전체: {searchResults.length}명
              </p>
            </div>
          )}
        </Card>
      </TabsContent>

      {/* Calendar Tab */}
      <TabsContent value="calendar">
        <Card className="p-4 border">
          <div className="flex items-center justify-between mb-3">
            <h4 className="text-sm font-semibold text-foreground">주간 가용 현황</h4>
            <div className="flex items-center gap-1">
              <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => setCurrentWeekIdx((i) => Math.max(0, i - 1))}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="text-xs text-muted-foreground min-w-[120px] text-center">
                {weeks[currentWeekIdx] && format(weeks[currentWeekIdx][0], "M/d", { locale: ko })} - {weeks[currentWeekIdx] && format(weeks[currentWeekIdx][6], "M/d", { locale: ko })}
              </span>
              <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => setCurrentWeekIdx((i) => Math.min(weeks.length - 1, i + 1))}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1">
            {DAY_LABELS.map((label, i) => (
              <div key={label} className={cn("text-center text-[11px] font-semibold py-1", i >= 5 ? "text-muted-foreground" : "text-foreground")}>
                {label}
              </div>
            ))}

            {weeks[currentWeekIdx]?.map((date) => {
              const results = getAvailableMembers(date);
              const availCount = results.filter((r) => r.available).length;
              const dateStr = format(date, "d");
              const isSelected = calDate && format(calDate, "yyyy-MM-dd") === format(date, "yyyy-MM-dd");

              return (
                <button
                  key={format(date, "yyyy-MM-dd")}
                  onClick={() => setCalDate(date)}
                  className={cn(
                    "rounded-lg p-1.5 min-h-[70px] border text-xs transition-all text-left",
                    isSelected
                      ? "border-primary bg-primary/10"
                      : availCount > 0
                      ? "border-border/30 bg-primary/5 hover:bg-primary/10"
                      : "border-transparent bg-muted/20 hover:bg-muted/30"
                  )}
                >
                  <div className="text-[10px] font-semibold mb-0.5">{dateStr}</div>
                  {availCount > 0 && (
                    <div className="text-[10px] text-primary font-medium">{availCount}명 가능</div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Selected date timeline visualization */}
          {calDate && (() => {
            const dateStr = format(calDate, "yyyy-MM-dd");
            const dow = toDayOfWeek(calDate);

            // Determine time range for the axis (find min/max across all members)
            const allChunks = weeklyData.filter((w) => w.day_of_week === dow);
            if (allChunks.length === 0) return (
              <div className="mt-3 pt-3 border-t">
                <p className="text-xs text-muted-foreground text-center py-4">이 요일에 가용 시간을 설정한 멤버가 없습니다.</p>
              </div>
            );

            const axisStart = timelineStartHour * 60;
            const axisEnd = timelineEndHour * 60;
            const totalSpan = axisEnd - axisStart;
            if (totalSpan <= 0) return null;

            const hours: number[] = [];
            for (let h = axisStart; h <= axisEnd; h += 60) hours.push(h);

            // Build per-member bars
            const memberBars = members.map((m) => {
              const chunks = weeklyData.filter((w) => w.user_id === m.user_id && w.day_of_week === dow);
              if (chunks.length === 0) return { ...m, bars: [] as { start: number; end: number; type: "available" | "blocked" | "assigned"; project_name?: string }[] };

              // Check full-day block
              const userBlocked = blockedData.filter(
                (b) => b.user_id === m.user_id && isDateInRange(dateStr, b.start_date, b.end_date)
              );
              const isFullDayBlocked = userBlocked.some((b) => !b.start_time);
              if (isFullDayBlocked) return { ...m, bars: [] };

              // Get time-based blocks
              const timeBlocks = userBlocked
                .filter((b) => b.start_time && b.end_time)
                .map((b) => ({ start: timeToMinutes(b.start_time!), end: timeToMinutes(b.end_time!) }));

              // Get assigned slots on this date
              const userAssigned = assignedSlots
                .filter((a) => a.user_id === m.user_id && a.date === dateStr)
                .map((a) => ({ start: timeToMinutes(a.start_time), end: timeToMinutes(a.end_time), project_name: a.project_name }));

              // Build available bars by subtracting blocks and assignments from chunks
              const bars: { start: number; end: number; type: "available" | "blocked" | "assigned"; project_name?: string }[] = [];

              chunks.forEach((c) => {
                const cs = timeToMinutes(c.start_time);
                const ce = timeToMinutes(c.end_time);

                // Collect all "cut" ranges (blocked + assigned)
                const cuts = [...timeBlocks, ...userAssigned]
                  .filter((r) => r.start < ce && r.end > cs)
                  .sort((a, b) => a.start - b.start);

                // Add blocked/assigned bars for visualization
                cuts.forEach((cut) => {
                  const matchedAssignment = userAssigned.find((a) => a.start === cut.start && a.end === cut.end);
                  const type = matchedAssignment ? "assigned" as const : "blocked" as const;
                  bars.push({ start: Math.max(cut.start, cs), end: Math.min(cut.end, ce), type, project_name: matchedAssignment?.project_name });
                });

                // Compute remaining available segments
                let cursor = cs;
                cuts.forEach((cut) => {
                  const cutStart = Math.max(cut.start, cs);
                  if (cursor < cutStart) {
                    bars.push({ start: cursor, end: cutStart, type: "available" });
                  }
                  cursor = Math.max(cursor, Math.min(cut.end, ce));
                });
                if (cursor < ce) {
                  bars.push({ start: cursor, end: ce, type: "available" });
                }
              });

              return { ...m, bars };
            }).filter((m) => {
              // Only show members who have weekly data for this day
              return weeklyData.some((w) => w.user_id === m.user_id && w.day_of_week === dow);
            });

            return (
              <div className="mt-3 pt-3 border-t">
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs font-medium text-foreground">
                  {format(calDate, "M월 d일 (EEE)", { locale: ko })} 타임라인
                </p>
                <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                  <select
                    value={timelineStartHour}
                    onChange={(e) => setTimelineStartHour(Number(e.target.value))}
                    className="border border-border rounded px-1 py-0.5 bg-background text-foreground text-[10px]"
                  >
                    {Array.from({ length: 24 }, (_, i) => (
                      <option key={i} value={i}>{i}시</option>
                    ))}
                  </select>
                  <span>~</span>
                  <select
                    value={timelineEndHour}
                    onChange={(e) => setTimelineEndHour(Number(e.target.value))}
                    className="border border-border rounded px-1 py-0.5 bg-background text-foreground text-[10px]"
                  >
                    {Array.from({ length: 24 }, (_, i) => i + 1).map((h) => (
                      <option key={h} value={h}>{h}시</option>
                    ))}
                  </select>
                </div>
              </div>
                <div className="flex">
                  <div className="w-[72px] shrink-0" />
                  <div className="flex-1 relative h-5 mr-3">
                    {hours.map((h) => {
                      const left = ((h - axisStart) / totalSpan) * 100;
                      return (
                        <span
                          key={h}
                          className="absolute text-[10px] text-muted-foreground -translate-x-1/2 whitespace-nowrap"
                          style={{ left: `${left}%` }}
                        >
                          {Math.floor(h / 60)}시
                        </span>
                      );
                    })}
                  </div>
                </div>

                {/* Member rows */}
                <div className="space-y-1">
                  {memberBars.map((m) => (
                    <div key={m.user_id} className="flex items-center">
                      <div className="w-[72px] shrink-0 text-[11px] font-medium text-foreground truncate pr-2">
                        {m.display_name}
                      </div>
                      <div className="flex-1 relative h-6 bg-muted/20 rounded">
                        {/* Grid lines */}
                        {hours.map((h) => {
                          const left = ((h - axisStart) / totalSpan) * 100;
                          return (
                            <div
                              key={h}
                              className="absolute top-0 bottom-0 border-l border-border/30"
                              style={{ left: `${left}%` }}
                            />
                          );
                        })}
                        {/* Bars */}
                        {m.bars.map((bar, i) => {
                          const left = ((bar.start - axisStart) / totalSpan) * 100;
                          const width = ((bar.end - bar.start) / totalSpan) * 100;
                          return (
                            <div
                              key={i}
                              className={cn(
                                "absolute top-1 bottom-1 rounded-sm overflow-hidden flex items-center",
                                bar.type === "available"
                                  ? "bg-primary/60"
                                  : bar.type === "assigned"
                                  ? "bg-amber-400/60"
                                  : "bg-destructive/40"
                              )}
                              style={{ left: `${left}%`, width: `${width}%` }}
                              title={
                                bar.type === "available"
                                  ? `가능 ${Math.floor(bar.start / 60)}:${String(bar.start % 60).padStart(2, "0")}~${Math.floor(bar.end / 60)}:${String(bar.end % 60).padStart(2, "0")}`
                                  : bar.type === "assigned"
                                  ? `${bar.project_name || '다른 배정'} ${Math.floor(bar.start / 60)}:${String(bar.start % 60).padStart(2, "0")}~${Math.floor(bar.end / 60)}:${String(bar.end % 60).padStart(2, "0")}`
                                  : `불가 ${Math.floor(bar.start / 60)}:${String(bar.start % 60).padStart(2, "0")}~${Math.floor(bar.end / 60)}:${String(bar.end % 60).padStart(2, "0")}`
                              }
                            >
                              {bar.type === "assigned" && bar.project_name && (
                                <span className="text-[8px] leading-none text-amber-900 font-medium px-0.5 truncate">
                                  {bar.project_name}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Legend */}
                <div className="flex gap-3 mt-2 pt-2 border-t border-border/30">
                  <div className="flex items-center gap-1">
                    <div className="w-3 h-2.5 rounded-sm bg-primary/60" />
                    <span className="text-[10px] text-muted-foreground">가능</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <div className="w-3 h-2.5 rounded-sm bg-destructive/40" />
                    <span className="text-[10px] text-muted-foreground">불가</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <div className="w-3 h-2.5 rounded-sm bg-amber-400/60" />
                    <span className="text-[10px] text-muted-foreground">다른 배정</span>
                  </div>
                </div>
              </div>
            );
          })()}
        </Card>
      </TabsContent>

      {/* Table Tab */}
      <TabsContent value="table">
        <Card className="p-4 border overflow-x-auto">
          <h4 className="text-sm font-semibold text-foreground mb-3">엑셀형 테이블 뷰</h4>
          {membersWithData.length === 0 ? (
            <p className="text-xs text-muted-foreground py-4 text-center">아직 응답한 멤버가 없습니다.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr>
                    <th className="text-left p-2 border-b border-border font-semibold text-foreground min-w-[80px]">이름</th>
                    {DAY_LABELS.map((d) => (
                      <th key={d} className="text-center p-2 border-b border-border font-semibold text-foreground min-w-[100px]">{d}</th>
                    ))}
                    <th className="text-left p-2 border-b border-border font-semibold text-foreground min-w-[120px]">불가 일시</th>
                  </tr>
                </thead>
                <tbody>
                  {membersWithData.map((m) => {
                    const userWeekly = weeklyData.filter((w) => w.user_id === m.user_id);
                    const userBlocked = blockedData.filter((b) => b.user_id === m.user_id);

                    return (
                      <tr key={m.user_id} className="border-b border-border/50 hover:bg-secondary/30">
                        <td className="p-2 font-medium text-foreground whitespace-nowrap">{m.display_name}</td>
                        {[0, 1, 2, 3, 4, 5, 6].map((day) => {
                          const chunks = userWeekly.filter((w) => w.day_of_week === day);
                          return (
                            <td key={day} className="p-2 text-center">
                              {chunks.length === 0 ? (
                                <span className="text-muted-foreground/40">—</span>
                              ) : (
                                <div className="space-y-0.5">
                                  {chunks.map((c, i) => (
                                    <div key={i} className="text-primary font-medium whitespace-nowrap">
                                      {c.start_time}~{c.end_time}
                                      {c.memo && <span className="text-muted-foreground font-normal ml-1">({c.memo})</span>}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </td>
                          );
                        })}
                        <td className="p-2">
                          {userBlocked.length === 0 ? (
                            <span className="text-muted-foreground/40">—</span>
                          ) : (
                            <div className="space-y-0.5">
                              {userBlocked.map((b, i) => (
                                <div key={i} className="text-destructive whitespace-nowrap">
                                  {b.start_date === b.end_date ? b.start_date : `${b.start_date}~${b.end_date}`}
                                  {b.start_time && b.end_time && <span className="ml-1">{b.start_time.slice(0,5)}~{b.end_time.slice(0,5)}</span>}
                                  {!b.start_time && <span className="text-muted-foreground ml-1">(종일)</span>}
                                  {b.memo && <span className="text-muted-foreground font-normal ml-1">({b.memo})</span>}
                                </div>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </TabsContent>
    </Tabs>
  );
};

export default LongTermQueryView;
