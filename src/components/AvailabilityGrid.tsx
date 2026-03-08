import { useState, useEffect, useMemo } from "react";
import { Card } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";
import { format, parseISO } from "date-fns";
import { ko } from "date-fns/locale";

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

const AvailabilityGrid = ({ projectId, usePreference, useUnavailable, isAdmin, surveyType = "time", responseDeadline, allowLateResponse = true, onDataLoaded }: AvailabilityGridProps) => {
  const { user } = useAuth();
  const [slots, setSlots] = useState<TimeSlot[]>([]);
  const [availability, setAvailability] = useState<AvailabilityEntry[]>([]);
  const [members, setMembers] = useState<MemberProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [useUnavailable, setUseUnavailable] = useState(false);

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
        const slotIds = slotsData.map((s) => s.id);
        const { data: availData } = await supabase
          .from("availability")
          .select("id, time_slot_id, user_id, status")
          .in("time_slot_id", slotIds);

        setAvailability(availData || []);

        // Get project's group members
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

  // Notify parent of loaded data
  useEffect(() => {
    if (!loading && slots.length > 0 && onDataLoaded) {
      onDataLoaded(slots, availability, members);
    }
  }, [loading, slots, availability, members]);

  useEffect(() => {
    fetchData();
  }, [projectId]);

  // Group slots by date
  const groupedSlots = useMemo(() => {
    const map = new Map<string, TimeSlot[]>();
    slots.forEach((s) => {
      const existing = map.get(s.date) || [];
      existing.push(s);
      map.set(s.date, existing);
    });
    return map;
  }, [slots]);

  const dates = useMemo(() => [...groupedSlots.keys()].sort(), [groupedSlots]);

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
      // 가능 → 선호 → 불가 → null
      if (!current) return "가능";
      if (current === "가능") return "선호";
      if (current === "선호") return "불가";
      return null;
    } else if (usePreference) {
      // 가능 → 선호 → null
      if (!current) return "가능";
      if (current === "가능") return "선호";
      return null;
    } else if (useUnavailable) {
      // 가능 → 불가 → null
      if (!current) return "가능";
      if (current === "가능") return "불가";
      return null;
    } else {
      // 가능 → null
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
        // Remove availability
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

  const formatDate = (dateStr: string) => {
    try {
      return format(parseISO(dateStr), "M/d (EEE)", { locale: ko });
    } catch {
      return dateStr;
    }
  };

  const formatTime = (t: string) => t.slice(0, 5);
  const isDateOnly = surveyType === "date";

  // Helper to render a slot cell
  const renderSlotCell = (slot: TimeSlot) => {
    const myStatus = getMyStatus(slot.id);
    const respondents = getSlotRespondents(slot.id);
    return (
      <div
        key={slot.id}
        className={`rounded-lg p-2 min-h-[56px] text-xs transition-all border cursor-pointer hover:ring-2 hover:ring-primary/20 ${
          myStatus && statusColors[myStatus]
            ? statusColors[myStatus]
            : "bg-muted/50 border-transparent"
        } ${saving === slot.id ? "opacity-50" : ""}`}
        onClick={() => handleToggle(slot.id)}
      >
        {myStatus && (
          <div className="mb-1">
            <span className="text-[10px] font-semibold">{statusLabels[myStatus]}</span>
          </div>
        )}
        {isAdmin && respondents.length > 0 && (
          <div className="flex flex-wrap gap-0.5 mt-1">
            {respondents.map((r) => (
              <span
                key={r.user_id}
                className={`inline-block px-1 py-0 rounded text-[9px] leading-4 font-medium ${
                  r.status === "선호"
                    ? "bg-yellow-500/20 text-yellow-700"
                    : "bg-secondary text-secondary-foreground"
                }`}
              >
                {r.displayName}
              </span>
            ))}
          </div>
        )}
        {!myStatus && !isAdmin && (
          <span className="text-muted-foreground/40 text-[10px]">클릭하여 선택</span>
        )}
      </div>
    );
  };

  return (
    <Card className="overflow-x-auto border">
      <div className="p-4">
        {/* Legend + options */}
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
          <button
            onClick={() => setUseUnavailable((v) => !v)}
            className={`ml-auto px-2 py-0.5 rounded border text-[11px] font-medium transition-colors ${
              useUnavailable
                ? "border-destructive/40 bg-destructive/10 text-destructive"
                : "border-border text-muted-foreground hover:border-destructive/30 hover:text-destructive"
            }`}
          >
            ✗ 불가 {useUnavailable ? "ON" : "OFF"}
          </button>
        </div>

        {isDateOnly ? (
          <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(120px, 1fr))` }}>
            {dates.map((date) => {
              const slot = slots.find((s) => s.date === date);
              if (!slot) return null;
              return (
                <div key={date} className="text-center">
                  <div className="text-xs font-semibold text-foreground py-2">{formatDate(date)}</div>
                  {renderSlotCell(slot)}
                </div>
              );
            })}
          </div>
        ) : (
        <div
          className="grid gap-1"
          style={{ gridTemplateColumns: `72px repeat(${dates.length}, minmax(100px, 1fr))` }}
        >
          {/* Header */}
          <div />
          {dates.map((d) => (
            <div key={d} className="text-center text-xs font-semibold text-foreground py-2 px-1">
              {formatDate(d)}
            </div>
          ))}

          {/* Get all unique time ranges */}
          {(() => {
            const allTimes = [...new Set(slots.map((s) => `${s.start_time}|${s.end_time}`))].sort();
            return allTimes.map((timeKey) => {
              const [start, end] = timeKey.split("|");
              return (
                <div key={timeKey} className="contents">
                  <div className="text-[11px] sm:text-xs text-muted-foreground flex items-start justify-end pr-2 sm:pr-3 pt-2 font-medium whitespace-nowrap">
                    {formatTime(start)}-{formatTime(end)}
                  </div>
                  {dates.map((date) => {
                    const slot = slots.find(
                      (s) => s.date === date && s.start_time === start && s.end_time === end
                    );

                    if (!slot) {
                      return (
                        <div key={`${date}-${timeKey}`} className="rounded-lg min-h-[56px] bg-muted/10 border border-dashed border-muted-foreground/10 flex items-center justify-center">
                          <span className="text-muted-foreground/30 text-[10px]">슬롯 없음</span>
                        </div>
                      );
                    }

                    return renderSlotCell(slot);
                  })}
                </div>
              );
            });
          })()}
        </div>
        )}
      </div>
    </Card>
  );
};

export default AvailabilityGrid;
