import { useState, useEffect, useMemo } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { format, parseISO } from "date-fns";
import { ko } from "date-fns/locale";
import { CalendarDays, User, Users } from "lucide-react";

interface MyScheduleViewProps {
  projectId: string;
  showAllAssignments: boolean;
}

interface AssignmentRow {
  id: string;
  user_id: string;
  time_slot_id: string;
  reason: string | null;
}

interface SlotRow {
  id: string;
  date: string;
  start_time: string;
  end_time: string;
}

interface ProfileRow {
  user_id: string;
  display_name: string | null;
}

const MyScheduleView = ({ projectId, showAllAssignments }: MyScheduleViewProps) => {
  const { user } = useAuth();
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [slots, setSlots] = useState<SlotRow[]>([]);
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        // Get slots for this project
        const { data: slotsData } = await supabase
          .from("time_slots")
          .select("id, date, start_time, end_time")
          .eq("project_id", projectId)
          .order("date")
          .order("start_time");

        setSlots(slotsData || []);

        if (slotsData && slotsData.length > 0) {
          const slotIds = slotsData.map((s) => s.id);

          const { data: assignData } = await supabase
            .from("assignments")
            .select("id, user_id, time_slot_id, reason")
            .in("time_slot_id", slotIds);

          setAssignments(assignData || []);

          // Get profiles for assigned users
          const userIds = [...new Set((assignData || []).map((a) => a.user_id))];
          if (userIds.length > 0) {
            const { data: profileData } = await supabase
              .from("profiles")
              .select("user_id, display_name")
              .in("user_id", userIds);
            setProfiles(profileData || []);
          }
        }
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [projectId]);

  const getName = (userId: string) =>
    profiles.find((p) => p.user_id === userId)?.display_name || "이름 없음";

  const formatDate = (d: string) => {
    try {
      return format(parseISO(d), "M월 d일 (EEE)", { locale: ko });
    } catch {
      return d;
    }
  };
  const formatTime = (t: string) => t.slice(0, 5);

  // Group assignments by date
  const myAssignmentsByDate = useMemo(() => {
    if (!user) return new Map<string, { slot: SlotRow; reason: string | null }[]>();
    const map = new Map<string, { slot: SlotRow; reason: string | null }[]>();
    const myAssigns = assignments.filter((a) => a.user_id === user.id);
    for (const a of myAssigns) {
      const slot = slots.find((s) => s.id === a.time_slot_id);
      if (!slot) continue;
      const list = map.get(slot.date) || [];
      list.push({ slot, reason: a.reason });
      map.set(slot.date, list);
    }
    return map;
  }, [assignments, slots, user]);

  const allAssignmentsByDate = useMemo(() => {
    const map = new Map<string, { slot: SlotRow; userId: string; reason: string | null }[]>();
    for (const a of assignments) {
      const slot = slots.find((s) => s.id === a.time_slot_id);
      if (!slot) continue;
      const list = map.get(slot.date) || [];
      list.push({ slot, userId: a.user_id, reason: a.reason });
      map.set(slot.date, list);
    }
    // Sort each date's entries by start_time
    map.forEach((entries) => entries.sort((a, b) => a.slot.start_time.localeCompare(b.slot.start_time)));
    return map;
  }, [assignments, slots]);

  // Per-member summary
  const memberSummary = useMemo(() => {
    const counts: Record<string, number> = {};
    assignments.forEach((a) => {
      counts[a.user_id] = (counts[a.user_id] || 0) + 1;
    });
    return Object.entries(counts)
      .map(([userId, count]) => ({ userId, name: getName(userId), count }))
      .sort((a, b) => b.count - a.count);
  }, [assignments, profiles]);

  if (loading) {
    return <div className="text-center py-8 text-muted-foreground text-sm">로딩 중...</div>;
  }

  if (assignments.length === 0) {
    return (
      <Card className="p-8 text-center border">
        <CalendarDays className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
        <p className="text-sm text-muted-foreground">아직 배정된 일정이 없습니다</p>
      </Card>
    );
  }

  const sortedDates = (map: Map<string, any[]>) => [...map.keys()].sort();

  const renderScheduleList = (
    dateMap: Map<string, { slot: SlotRow; userId?: string; reason: string | null }[]>,
    showName: boolean
  ) => (
    <div className="space-y-4">
      {sortedDates(dateMap).map((date) => {
        const entries = dateMap.get(date) || [];
        return (
          <div key={date}>
            <h4 className="text-sm font-semibold text-foreground mb-2 flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-primary" />
              {formatDate(date)}
            </h4>
            <div className="grid gap-2 ml-6">
              {entries.map((entry, idx) => (
                <div
                  key={`${entry.slot.id}-${(entry as any).userId || idx}`}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-lg bg-secondary/50 border border-border/50"
                >
                  <span className="text-sm font-medium text-foreground whitespace-nowrap">
                    {formatTime(entry.slot.start_time)} - {formatTime(entry.slot.end_time)}
                  </span>
                  {showName && (entry as any).userId && (
                    <Badge variant="secondary" className="text-xs">
                      {getName((entry as any).userId)}
                    </Badge>
                  )}
                  {entry.reason && (
                    <span className="text-xs text-muted-foreground ml-auto">{entry.reason}</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <Tabs defaultValue={showAllAssignments ? "all" : "mine"} className="w-full">
      <TabsList className="mb-4">
        <TabsTrigger value="mine" className="gap-1.5 text-xs">
          <User className="h-3.5 w-3.5" /> 내 일정
        </TabsTrigger>
        {showAllAssignments && (
          <TabsTrigger value="all" className="gap-1.5 text-xs">
            <Users className="h-3.5 w-3.5" /> 전체 일정
          </TabsTrigger>
        )}
      </TabsList>

      <TabsContent value="mine">
        <Card className="p-4 border">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-foreground">내 배정 일정</h3>
            <Badge variant="outline" className="text-xs">
              총 {myAssignmentsByDate.size > 0
                ? [...myAssignmentsByDate.values()].reduce((sum, arr) => sum + arr.length, 0)
                : 0}건
            </Badge>
          </div>
          {myAssignmentsByDate.size === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">배정된 일정이 없습니다</p>
          ) : (
            renderScheduleList(myAssignmentsByDate as any, false)
          )}
        </Card>
      </TabsContent>

      {showAllAssignments && (
        <TabsContent value="all">
          <Card className="p-4 border">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-foreground">전체 배정 일정</h3>
              <Badge variant="outline" className="text-xs">
                총 {assignments.length}건
              </Badge>
            </div>

            {/* Member summary badges */}
            <div className="flex flex-wrap gap-2 mb-4">
              {memberSummary.map((m) => (
                <div
                  key={m.userId}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-secondary text-secondary-foreground text-xs"
                >
                  <span className="font-medium">{m.name}</span>
                  <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                    {m.count}회
                  </Badge>
                </div>
              ))}
            </div>

            {renderScheduleList(allAssignmentsByDate as any, true)}
          </Card>
        </TabsContent>
      )}
    </Tabs>
  );
};

export default MyScheduleView;
