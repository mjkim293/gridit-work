import { useState, useEffect, useMemo, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { supabase } from "@/integrations/supabase/client";
import { format, parseISO, getDay, startOfMonth, endOfMonth, addMonths, isBefore, isAfter, isEqual } from "date-fns";
import { ko } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { CalendarIcon, Wand2, ChevronLeft, ChevronRight, User, Clock, Check, X } from "lucide-react";
import AssignTaskDialog from "@/components/AssignTaskDialog";

interface LongTermAssignmentWizardProps {
  projectId: string;
  groupId: string;
}

interface WeeklyRow {
  user_id: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
}

interface BlockedRow {
  user_id: string;
  start_date: string;
  end_date: string;
  start_time: string | null;
  end_time: string | null;
}

interface MemberInfo {
  user_id: string;
  display_name: string;
}

interface CurrentProjectAssignment {
  user_id: string;
  date: string;
  start_time: string;
  end_time: string;
  tag: string | null;
}

interface AssignedSlot {
  user_id: string;
  date: string;
  start_time: string;
  end_time: string;
}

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

const LongTermAssignmentWizard = ({ projectId, groupId }: LongTermAssignmentWizardProps) => {
  const [weeklyData, setWeeklyData] = useState<WeeklyRow[]>([]);
  const [blockedData, setBlockedData] = useState<BlockedRow[]>([]);
  const [members, setMembers] = useState<MemberInfo[]>([]);
  const [currentProjectAssignments, setCurrentProjectAssignments] = useState<CurrentProjectAssignment[]>([]);
  const [assignedSlots, setAssignedSlots] = useState<AssignedSlot[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedDate, setSelectedDate] = useState<Date | undefined>();
  const [calOpen, setCalOpen] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState<Date>(new Date());

  // Assign dialog
  const [assignDialogOpen, setAssignDialogOpen] = useState(false);
  const [assignTarget, setAssignTarget] = useState<{
    userId: string;
    name: string;
    chunks: { start_time: string; end_time: string }[];
  } | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [waRes, bdRes, gmRes] = await Promise.all([
        supabase.from("weekly_availability").select("user_id, day_of_week, start_time, end_time").eq("project_id", projectId),
        supabase.from("blocked_dates").select("user_id, start_date, end_date, start_time, end_time").eq("project_id", projectId),
        supabase.from("group_members").select("user_id, display_name").eq("group_id", groupId)
      ]);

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
        (gmRes.data || []).map((m: any) => ({
          user_id: m.user_id,
          display_name: m.display_name || profiles?.find((p: any) => p.user_id === m.user_id)?.display_name || "이름 없음"
        }))
      );

      // Fetch current project assignments
      const { data: ts } = await supabase
        .from("time_slots")
        .select("id, date, start_time, end_time, tag")
        .eq("project_id", projectId);

      if (ts && ts.length > 0) {
        const slotIds = ts.map((s: any) => s.id);
        const { data: assignData } = await supabase
          .from("assignments")
          .select("user_id, time_slot_id")
          .in("time_slot_id", slotIds);

        const mapped = (assignData || []).map((a: any) => {
          const slot = ts.find((s: any) => s.id === a.time_slot_id);
          return {
            user_id: a.user_id,
            date: slot?.date,
            start_time: slot?.start_time?.slice(0, 5),
            end_time: slot?.end_time?.slice(0, 5),
            tag: slot?.tag
          };
        }).filter((a: any) => a.date);
        setCurrentProjectAssignments(mapped);
      }

      // Fetch other project assignments
      const { data: otherProjects } = await supabase
        .from("projects")
        .select("id, name")
        .eq("group_id", groupId)
        .neq("id", projectId);

      if (otherProjects && otherProjects.length > 0) {
        const projIds = otherProjects.map((p: any) => p.id);
        const { data: otherSlots } = await supabase
          .from("time_slots")
          .select("id, date, start_time, end_time, project_id")
          .in("project_id", projIds);

        if (otherSlots && otherSlots.length > 0) {
          const otherSlotIds = otherSlots.map((s: any) => s.id);
          const { data: otherAssigns } = await supabase
            .from("assignments")
            .select("user_id, time_slot_id")
            .in("time_slot_id", otherSlotIds);

          const assignedOther = (otherAssigns || []).map((a: any) => {
            const slot = otherSlots.find((s: any) => s.id === a.time_slot_id);
            return {
              user_id: a.user_id,
              date: slot?.date,
              start_time: slot?.start_time?.slice(0, 5),
              end_time: slot?.end_time?.slice(0, 5)
            };
          }).filter((a: any) => a.date);
          setAssignedSlots(assignedOther);
        }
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

  // Monthly assignment count
  const monthlyAssignmentCounts = useMemo(() => {
    const monthStr = format(selectedMonth, "yyyy-MM");
    const counts = new Map<string, number>();
    members.forEach((m) => counts.set(m.user_id, 0));
    currentProjectAssignments.forEach((a) => {
      if (a.date.startsWith(monthStr)) {
        counts.set(a.user_id, (counts.get(a.user_id) || 0) + 1);
      }
    });
    return counts;
  }, [currentProjectAssignments, members, selectedMonth]);

  // Get available members for a specific date
  const getAvailableMembers = useCallback(
    (date: Date) => {
      const dow = toDayOfWeek(date);
      const dateStr = format(date, "yyyy-MM-dd");

      return members.map((m) => {
        const chunks = weeklyData.filter((w) => w.user_id === m.user_id && w.day_of_week === dow);
        if (chunks.length === 0) return { ...m, available: false, reason: "당일 불가", chunks: [] as WeeklyRow[] };

        const blockedEntries = blockedData.filter(
          (b) => b.user_id === m.user_id && isDateInRange(dateStr, b.start_date, b.end_date)
        );
        const isFullDayBlocked = blockedEntries.some((b) => !b.start_time);
        if (isFullDayBlocked) return { ...m, available: false, reason: "불가 기간", chunks: [] as WeeklyRow[] };

        const userAssignments = [
          ...assignedSlots.filter((a) => a.user_id === m.user_id && a.date === dateStr),
          ...currentProjectAssignments.filter((a) => a.user_id === m.user_id && a.date === dateStr).map((a) => ({ ...a }))
        ];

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

  // Sorted members for the wizard (least assignments first)
  const sortedMembers = useMemo(() => {
    if (!selectedDate) return [];
    const results = getAvailableMembers(selectedDate);
    const available = results.filter((r) => r.available);
    
    return available.sort((a, b) => {
      const countA = monthlyAssignmentCounts.get(a.user_id) || 0;
      const countB = monthlyAssignmentCounts.get(b.user_id) || 0;
      if (countA !== countB) return countA - countB;
      return (a.display_name || "").localeCompare(b.display_name || "", "ko");
    });
  }, [selectedDate, getAvailableMembers, monthlyAssignmentCounts]);

  const unavailableMembers = useMemo(() => {
    if (!selectedDate) return [];
    const results = getAvailableMembers(selectedDate);
    return results.filter((r) => !r.available);
  }, [selectedDate, getAvailableMembers]);

  if (loading) {
    return <Card className="p-6 text-center text-sm text-muted-foreground border">로딩 중...</Card>;
  }

  const membersWithData = members.filter((m) => weeklyData.some((w) => w.user_id === m.user_id));
  if (membersWithData.length === 0) {
    return (
      <Card className="p-6 text-center border">
        <Wand2 className="h-10 w-10 mx-auto text-muted-foreground/30 mb-3" />
        <p className="text-sm text-muted-foreground">가용 시간을 입력한 멤버가 없습니다</p>
      </Card>
    );
  }

  return (
    <Card className="p-4 border space-y-4">
      <div className="flex items-center gap-2">
        <Wand2 className="h-5 w-5 text-primary" />
        <h3 className="font-semibold text-foreground text-base">배정 마법사</h3>
      </div>

      {/* Date picker and month selector */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">날짜:</span>
          <Popover open={calOpen} onOpenChange={setCalOpen}>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                className={cn("h-9 w-[160px] justify-start text-left font-normal", !selectedDate && "text-muted-foreground")}
              >
                <CalendarIcon className="mr-2 h-4 w-4" />
                {selectedDate ? format(selectedDate, "M월 d일 (EEE)", { locale: ko }) : "날짜 선택"}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                mode="single"
                selected={selectedDate}
                onSelect={(d) => {
                  setSelectedDate(d);
                  if (d) setSelectedMonth(startOfMonth(d));
                  setCalOpen(false);
                }}
                locale={ko}
              />
            </PopoverContent>
          </Popover>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">기준 월:</span>
          <div className="flex items-center gap-1">
            <Button size="sm" variant="ghost" className="h-8 w-8 p-0" onClick={() => setSelectedMonth((m) => addMonths(m, -1))}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="text-sm font-medium min-w-[80px] text-center">
              {format(selectedMonth, "yyyy년 M월", { locale: ko })}
            </span>
            <Button size="sm" variant="ghost" className="h-8 w-8 p-0" onClick={() => setSelectedMonth((m) => addMonths(m, 1))}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      {!selectedDate ? (
        <div className="py-8 text-center text-muted-foreground text-sm">
          날짜를 선택하면 배정 추천을 확인할 수 있습니다
        </div>
      ) : (
        <div className="space-y-4">
          {/* Recommendation info */}
          <div className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground">{format(selectedDate, "M월 d일 (EEE)", { locale: ko })}</span>에 가능한 멤버를{" "}
            <span className="font-medium text-primary">{format(selectedMonth, "M월", { locale: ko })} 배정 횟수</span> 순으로 추천합니다.
          </div>

          {/* Available members sorted by assignment count */}
          {sortedMembers.length > 0 ? (
            <div className="space-y-1">
              <p className="text-xs font-medium text-muted-foreground mb-2">
                가능한 멤버 ({sortedMembers.length}명)
              </p>
              {sortedMembers.map((m, idx) => {
                const count = monthlyAssignmentCounts.get(m.user_id) || 0;
                return (
                  <button
                    key={m.user_id}
                    onClick={() => {
                      setAssignTarget({
                        userId: m.user_id,
                        name: m.display_name,
                        chunks: m.chunks.map((c) => ({ start_time: c.start_time, end_time: c.end_time }))
                      });
                      setAssignDialogOpen(true);
                    }}
                    className={cn(
                      "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg border transition-all text-left",
                      idx === 0 ? "border-primary bg-primary/5 hover:bg-primary/10" : "border-border hover:border-primary/30 hover:bg-muted/30"
                    )}
                  >
                    <div className="flex items-center justify-center w-6 h-6 rounded-full bg-primary/10 text-primary text-xs font-bold">
                      {idx + 1}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-foreground">{m.display_name}</span>
                        <span className={cn("text-xs px-1.5 py-0.5 rounded",
                          count === 0 ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground"
                        )}>
                          {format(selectedMonth, "M월", { locale: ko })} {count}회
                        </span>
                        {idx === 0 && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-primary text-primary-foreground font-medium">
                            추천
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {m.chunks.map((c) => `${c.start_time}~${c.end_time}`).join(", ")}
                      </div>
                    </div>
                    {m.reason !== "가능" && (
                      <span className="text-xs text-muted-foreground bg-muted px-1.5 py-0.5 rounded shrink-0">
                        {m.reason}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="py-6 text-center text-muted-foreground text-sm">
              해당 날짜에 가능한 멤버가 없습니다
            </div>
          )}

          {/* Unavailable members */}
          {unavailableMembers.length > 0 && (
            <div className="pt-3 border-t border-border/30">
              <p className="text-xs font-medium text-muted-foreground mb-2 flex items-center gap-1">
                <X className="h-3.5 w-3.5" />
                불가 ({unavailableMembers.length}명)
              </p>
              <div className="flex flex-wrap gap-1.5">
                {unavailableMembers.map((m) => (
                  <span key={m.user_id} className="text-xs text-muted-foreground bg-muted px-2 py-1 rounded">
                    {m.display_name} <span className="text-muted-foreground/60">({m.reason})</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Assign dialog */}
      {assignTarget && selectedDate && (
        <AssignTaskDialog
          open={assignDialogOpen}
          onOpenChange={setAssignDialogOpen}
          projectId={projectId}
          targetUserId={assignTarget.userId}
          targetUserName={assignTarget.name}
          date={selectedDate}
          availableChunks={assignTarget.chunks}
          onAssigned={fetchData}
        />
      )}
    </Card>
  );
};

export default LongTermAssignmentWizard;
