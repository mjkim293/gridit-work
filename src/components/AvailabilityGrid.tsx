import { useState, useEffect, useMemo } from "react";
import { Card } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";
import { format, parseISO, addDays, startOfWeek, isSameMonth, startOfMonth, addMonths } from "date-fns";
import { ko } from "date-fns/locale";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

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
  "불가": "bg-destructive/10 border-destructive/30 text-destructive",
};

const statusLabels: Record<string, string> = {
  "가능": "✓ 가능",
  "선호": "★ 선호",
  "불가": "✗ 불가",
};

const dayLabels = ["월", "화", "수", "목", "금", "토", "일"];

const AvailabilityGrid = ({ projectId, usePreference, useUnavailable, isAdmin, surveyType = "time", responseDeadline, allowLateResponse = true, onDataLoaded }: AvailabilityGridProps) => {
  const { user } = useAuth();
  const [slots, setSlots] = useState<TimeSlot[]>([]);
  const [availability, setAvailability] = useState<AvailabilityEntry[]>([]);
  const [members, setMembers] = useState<MemberProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [currentMonth, setCurrentMonth] = useState<Date>(new Date());

  const fetchData = async () => {
    try {
      const { data: slotsData } = await supabase
        .from("time_slots")
        .select("*")
        .eq("project_id", projectId)
        .order("date")
        .order("start_time");

      setSlots(slotsData || []);

      if (slotsData && slotsData.length > 0) {
        // Set initial month to first slot's month
        setCurrentMonth(startOfMonth(parseISO(slotsData[0].date)));

        const slotIds = slotsData.map((s) => s.id);
        const { data: availData } = await supabase
          .from("availability")
          .select("id, time_slot_id, user_id, status")
          .in("time_slot_id", slotIds);

        setAvailability(availData || []);

        const { data: project } = await supabase
          .from("projects")
          .select("group_id")
          .eq("id", projectId)
          .single();

        if (project) {
          const { data: groupMembers } = await supabase
            .from("group_members")
            .select("user_id, display_name")
            .eq("group_id", project.group_id);

          if (groupMembers) {
            const userIds = groupMembers.map((m) => m.user_id);
            const { data: profiles } = await supabase
              .from("profiles")
              .select("user_id, display_name")
              .in("user_id", userIds);

            setMembers(
              groupMembers.map((m) => ({
                user_id: m.user_id,
                display_name: m.display_name || profiles?.find((p) => p.user_id === m.user_id)?.display_name || null,
              }))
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

  // Build calendar grid for current month
  const calendarDays = useMemo(() => {
    const ms = startOfMonth(currentMonth);
    const calStart = startOfWeek(ms, { weekStartsOn: 1 });
    return Array.from({ length: 42 }, (_, i) => format(addDays(calStart, i), "yyyy-MM-dd"));
  }, [currentMonth]);

  // Slots grouped by date
  const slotsByDate = useMemo(() => {
    const map = new Map<string, TimeSlot[]>();
    slots.forEach((s) => {
      const existing = map.get(s.date) || [];
      existing.push(s);
      map.set(s.date, existing);
    });
    return map;
  }, [slots]);

  // Which months have slots
  const slotMonths = useMemo(() => {
    const months = new Set<string>();
    slots.forEach((s) => months.add(s.date.slice(0, 7)));
    return [...months].sort();
  }, [slots]);

  const dates = useMemo(() => [...slotsByDate.keys()].sort(), [slotsByDate]);
  const todayStr = format(new Date(), "yyyy-MM-dd");

  const getMyStatus = (slotId: string): AvailStatus => {
    if (!user) return null;
    const entry = availability.find((a) => a.time_slot_id === slotId && a.user_id === user.id);
    return (entry?.status as AvailStatus) || null;
  };

  const getSlotRespondents = (slotId: string) => {
    return availability
      .filter((a) => a.time_slot_id === slotId && a.status !== "불가")
      .map((a) => {
        const profile = members.find((m) => m.user_id === a.user_id);
        return { ...a, displayName: profile?.display_name || "이름 없음" };
      });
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
            prev.map((a) => (a.id === existing.id ? { ...a, status: nextStatus } : a))
          );
        } else {
          const { data, error } = await supabase
            .from("availability")
            .insert({ time_slot_id: slotId, user_id: user.id, status: nextStatus })
            .select()
            .single();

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

  if (loading) {
    return <div className="text-center py-8 text-muted-foreground text-sm">로딩 중...</div>;
  }

  if (slots.length === 0) {
    return null;
  }

  const formatTime = (t: string) => t.slice(0, 5);
  const isDateOnly = surveyType === "date";

  const renderSlotCompact = (slot: TimeSlot) => {
    const myStatus = getMyStatus(slot.id);
    const respondents = getSlotRespondents(slot.id);
    return (
      <div
        key={slot.id}
        className={cn(
          "rounded-md px-1.5 py-1 text-xs transition-all border cursor-pointer hover:ring-2 hover:ring-primary/20 mb-1",
          myStatus && statusColors[myStatus]
            ? statusColors[myStatus]
            : "bg-muted/50 border-transparent"
        )}
        style={{ opacity: saving === slot.id ? 0.5 : 1 }}
        onClick={() => handleToggle(slot.id)}
      >
        {!isDateOnly && (
          <div className="text-[10px] sm:text-[11px] font-semibold text-muted-foreground mb-0.5">
            {formatTime(slot.start_time)}-{formatTime(slot.end_time)}
          </div>
        )}
        {myStatus && (
          <div className="text-[10px] sm:text-[11px] font-semibold">{statusLabels[myStatus]}</div>
        )}
        {isAdmin && respondents.length > 0 && (
          <div className="flex flex-wrap gap-0.5 mt-0.5">
            {respondents.map((r) => (
              <span
                key={r.user_id}
                className={cn(
                  "inline-block px-1 py-0 rounded text-[8px] sm:text-[9px] leading-4 font-medium",
                  r.status === "선호"
                    ? "bg-yellow-500/20 text-yellow-700"
                    : "bg-secondary text-secondary-foreground"
                )}
              >
                {r.displayName}
              </span>
            ))}
          </div>
        )}
        {!myStatus && !isAdmin && (
          <span className="text-muted-foreground/40 text-[9px]">클릭</span>
        )}
      </div>
    );
  };

  return (
    <Card className="border">
      <div className="p-4">
        {/* Legend */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mb-4 text-xs">
          <span className="text-muted-foreground">클릭하여 선택:</span>
          <span className="px-2 py-0.5 rounded border bg-primary/15 border-primary/30 text-primary">가능</span>
          {usePreference && (
            <span className="px-2 py-0.5 rounded border bg-yellow-500/15 border-yellow-500/30 text-yellow-700">선호</span>
          )}
          {useUnavailable && (
            <span className="px-2 py-0.5 rounded border bg-destructive/10 border-destructive/30 text-destructive">불가</span>
          )}
          <span className="px-2 py-0.5 rounded border bg-muted text-muted-foreground">미응답</span>
        </div>

        {/* Month navigation */}
        <div className="flex items-center justify-between mb-3">
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2"
            onClick={() => setCurrentMonth((m) => addMonths(m, -1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-xs sm:text-sm font-semibold text-foreground">
            {format(currentMonth, "yyyy년 M월", { locale: ko })}
          </span>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2"
            onClick={() => setCurrentMonth((m) => addMonths(m, 1))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        {/* Calendar grid */}
        <div className="grid grid-cols-7 gap-0.5 sm:gap-1">
          {/* Day headers */}
          {dayLabels.map((label, i) => (
            <div
              key={label}
              className={cn(
                "text-center text-[11px] sm:text-sm font-semibold py-1.5",
                i >= 5 ? "text-muted-foreground" : "text-foreground"
              )}
            >
              {label}
            </div>
          ))}

          {/* Day cells */}
          {calendarDays.map((date, idx) => {
            const inMonth = isSameMonth(parseISO(date), currentMonth);
            const daySlots = slotsByDate.get(date) || [];
            const hasSlots = daySlots.length > 0;
            const dayNum = parseISO(date).getDate();
            const isToday = date === todayStr;

            // Hide rows that are entirely outside the month and have no slots
            if (!inMonth && !hasSlots) {
              return (
                <div
                  key={date + idx}
                  className="rounded-lg p-1 sm:p-1.5 min-h-[48px] sm:min-h-[64px] opacity-20"
                >
                  <div className="text-[10px] sm:text-sm font-semibold text-muted-foreground/40 mb-0.5">
                    {dayNum}
                  </div>
                </div>
              );
            }

            return (
              <div
                key={date + idx}
                className={cn(
                  "rounded-lg p-1 sm:p-1.5 border transition-all min-h-[48px] sm:min-h-[64px]",
                  !inMonth && "opacity-40",
                  isToday
                    ? "bg-primary/5 border-primary/30"
                    : hasSlots
                    ? "bg-card border-border/50"
                    : "bg-muted/10 border-transparent"
                )}
              >
                <div
                  className={cn(
                    "text-[10px] sm:text-sm font-semibold mb-0.5",
                    isToday
                      ? "text-primary"
                      : hasSlots
                      ? "text-foreground"
                      : "text-muted-foreground/40"
                  )}
                >
                  {dayNum}
                </div>
                {daySlots.map((slot) => renderSlotCompact(slot))}
              </div>
            );
          })}
        </div>
      </div>
    </Card>
  );
};

export default AvailabilityGrid;
