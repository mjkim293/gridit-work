import { useState, useEffect, useMemo } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { format, parseISO } from "date-fns";
import { ko } from "date-fns/locale";
import { CalendarDays, ChevronLeft, ChevronRight, MapPin } from "lucide-react";

const PROJECT_COLORS = [
  { bg: "bg-primary/15", border: "border-primary/30", text: "text-primary", dot: "bg-primary" },
  { bg: "bg-orange-500/15", border: "border-orange-500/30", text: "text-orange-600", dot: "bg-orange-500" },
  { bg: "bg-violet-500/15", border: "border-violet-500/30", text: "text-violet-600", dot: "bg-violet-500" },
  { bg: "bg-rose-500/15", border: "border-rose-500/30", text: "text-rose-600", dot: "bg-rose-500" },
  { bg: "bg-amber-500/15", border: "border-amber-500/30", text: "text-amber-600", dot: "bg-amber-500" },
  { bg: "bg-cyan-500/15", border: "border-cyan-500/30", text: "text-cyan-600", dot: "bg-cyan-500" },
  { bg: "bg-pink-500/15", border: "border-pink-500/30", text: "text-pink-600", dot: "bg-pink-500" },
  { bg: "bg-emerald-500/15", border: "border-emerald-500/30", text: "text-emerald-600", dot: "bg-emerald-500" },
];

interface GroupCalendarViewProps {
  groupId: string;
  projects: { id: string; name: string; status: string }[];
}

interface SlotWithProject {
  slotId: string;
  projectId: string;
  date: string;
  startTime: string;
  endTime: string;
  tag: string | null;
}

interface Assignment {
  userId: string;
  slotId: string;
}

const GroupCalendarView = ({ groupId, projects }: GroupCalendarViewProps) => {
  const { user } = useAuth();
  const [slots, setSlots] = useState<SlotWithProject[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [profiles, setProfiles] = useState<Map<string, string>>(new Map());
  const [validTags, setValidTags] = useState<Map<string, Set<string>>>(new Map());
  const [loading, setLoading] = useState(true);
  const [currentWeekIdx, setCurrentWeekIdx] = useState(0);

  const assignedProjects = useMemo(
    () => projects.filter((p) => p.status === "배정 완료"),
    [projects]
  );

  const colorMap = useMemo(() => {
    const map = new Map<string, (typeof PROJECT_COLORS)[0]>();
    assignedProjects.forEach((p, i) => {
      map.set(p.id, PROJECT_COLORS[i % PROJECT_COLORS.length]);
    });
    return map;
  }, [assignedProjects]);

  useEffect(() => {
    if (assignedProjects.length === 0) {
      setLoading(false);
      return;
    }

    const fetch = async () => {
      try {
        const projectIds = assignedProjects.map((p) => p.id);

        // Fetch slots for all assigned projects
        const { data: slotsData } = await supabase
          .from("time_slots")
          .select("id, project_id, date, start_time, end_time, tag")
          .in("project_id", projectIds)
          .order("date")
          .order("start_time");

        const allSlots: SlotWithProject[] = (slotsData || []).map((s) => ({
          slotId: s.id,
          projectId: s.project_id,
          date: s.date,
          startTime: s.start_time,
          endTime: s.end_time,
          tag: s.tag,
        }));
        setSlots(allSlots);

        // Fetch valid tags per project
        const { data: tagsData } = await supabase
          .from("project_tags")
          .select("project_id, name")
          .in("project_id", projectIds);
        
        const tagMap = new Map<string, Set<string>>();
        (tagsData || []).forEach((t: any) => {
          if (!tagMap.has(t.project_id)) tagMap.set(t.project_id, new Set());
          tagMap.get(t.project_id)!.add(t.name);
        });
        setValidTags(tagMap);

        if (allSlots.length > 0) {
          const slotIds = allSlots.map((s) => s.slotId);
          const { data: assignData } = await supabase
            .from("assignments")
            .select("user_id, time_slot_id")
            .in("time_slot_id", slotIds);

          setAssignments(
            (assignData || []).map((a) => ({ userId: a.user_id, slotId: a.time_slot_id }))
          );

          const userIds = [...new Set((assignData || []).map((a) => a.user_id))];
          if (userIds.length > 0) {
            const { data: profileData } = await supabase
              .from("profiles")
              .select("user_id, display_name")
              .in("user_id", userIds);
            const map = new Map<string, string>();
            (profileData || []).forEach((p) => map.set(p.user_id, p.display_name || "이름 없음"));
            setProfiles(map);
          }
        }
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };
    fetch();
  }, [assignedProjects]);

  const dates = useMemo(() => [...new Set(slots.map((s) => s.date))].sort(), [slots]);

  const weeks = useMemo(() => {
    if (dates.length === 0) return [];
    const firstDate = parseISO(dates[0]);
    const lastDate = parseISO(dates[dates.length - 1]);
    const dayOfWeek = firstDate.getDay();
    const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const startMonday = new Date(firstDate);
    startMonday.setDate(startMonday.getDate() + mondayOffset);
    const result: string[][] = [];
    let current = new Date(startMonday);
    while (current <= lastDate) {
      const week: string[] = [];
      for (let i = 0; i < 7; i++) {
        week.push(format(current, "yyyy-MM-dd"));
        current = new Date(current);
        current.setDate(current.getDate() + 1);
      }
      result.push(week);
    }
    return result;
  }, [dates]);

  const formatDateShort = (d: string) => {
    try {
      return format(parseISO(d), "M/d (EEE)", { locale: ko });
    } catch {
      return d;
    }
  };
  const formatTime = (t: string) => t.slice(0, 5);
  const dayLabels = ["월", "화", "수", "목", "금", "토", "일"];

  if (loading) return null;
  if (assignedProjects.length === 0) return null;
  if (slots.length === 0) return null;
  if (weeks.length === 0) return null;

  const weekDates = weeks[currentWeekIdx] || weeks[0];

  return (
    <Card className="p-4 border mb-6">
      <div className="flex items-center gap-2 mb-3">
        <CalendarDays className="h-4 w-4 text-primary" />
        <h3 className="text-sm font-semibold text-foreground">전체 프로젝트 달력</h3>
      </div>

      {/* Week navigation */}
      <div className="flex items-center justify-between mb-3">
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-2"
          disabled={currentWeekIdx === 0}
          onClick={() => setCurrentWeekIdx((i) => Math.max(0, i - 1))}
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <span className="text-xs font-semibold text-foreground">
          {formatDateShort(weekDates[0])} ~ {formatDateShort(weekDates[6])}
        </span>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-2"
          disabled={currentWeekIdx >= weeks.length - 1}
          onClick={() => setCurrentWeekIdx((i) => Math.min(weeks.length - 1, i + 1))}
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>

      {/* Weekly grid */}
      <div className="grid grid-cols-7 gap-1">
        {dayLabels.map((label, i) => (
          <div
            key={label}
            className={`text-center text-[11px] font-semibold py-1.5 ${i >= 5 ? "text-muted-foreground" : "text-foreground"}`}
          >
            {label}
          </div>
        ))}

        {weekDates.map((date) => {
          const daySlots = slots.filter((s) => s.date === date);
          const hasData = daySlots.length > 0;
          const dayNum = parseISO(date).getDate();

          // Group slots by project
          const slotsByProject = new Map<string, SlotWithProject[]>();
          daySlots.forEach((s) => {
            const list = slotsByProject.get(s.projectId) || [];
            list.push(s);
            slotsByProject.set(s.projectId, list);
          });

          return (
            <div
              key={date}
              className={`rounded-lg p-1.5 min-h-[80px] border text-xs transition-all ${
                hasData ? "bg-card border-border/50" : "bg-muted/10 border-transparent"
              }`}
            >
              <div className={`text-[10px] font-semibold mb-1 ${hasData ? "text-foreground" : "text-muted-foreground/40"}`}>
                {dayNum}
              </div>

              {[...slotsByProject.entries()].map(([projectId, projectSlots]) => {
                const color = colorMap.get(projectId)!;
                const projectValidTags = validTags.get(projectId);
                return projectSlots.map((slot) => {
                  const slotAssigns = assignments.filter((a) => a.slotId === slot.slotId);
                  const isMySlot = user && slotAssigns.some((a) => a.userId === user.id);
                  return (
                    <div
                      key={slot.slotId}
                      className={`mb-1 rounded px-1 py-0.5 ${color.bg} border ${isMySlot ? color.border : "border-transparent"}`}
                    >
                      <div className={`text-[9px] font-medium ${color.text}`}>
                        {formatTime(slot.startTime)}-{formatTime(slot.endTime)}
                      </div>
                      {slot.tag && projectValidTags?.has(slot.tag) && (
                        <div className={`text-[8px] font-bold ${color.text} flex items-center gap-0.5`}>
                          <MapPin className="h-2 w-2 shrink-0" />{slot.tag}
                        </div>
                      )}
                      <div className="flex flex-wrap gap-0.5 mt-0.5">
                        {slotAssigns.map((a) => {
                          const isMe = user && a.userId === user.id;
                          return (
                            <span
                              key={`${slot.slotId}-${a.userId}`}
                              className={`px-1 py-0.5 rounded text-[8px] font-semibold ${
                                isMe
                                  ? `${color.dot} text-white`
                                  : "bg-secondary text-secondary-foreground"
                              }`}
                            >
                              {profiles.get(a.userId) || "이름 없음"}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  );
                });
              })}
            </div>
          );
        })}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-3 mt-3 pt-3 border-t border-border">
        {assignedProjects.map((p) => {
          const color = colorMap.get(p.id)!;
          return (
            <div key={p.id} className="flex items-center gap-1.5">
              <div className={`w-2.5 h-2.5 rounded-full ${color.dot}`} />
              <span className="text-[11px] font-medium text-foreground">{p.name}</span>
            </div>
          );
        })}
      </div>
    </Card>
  );
};

export default GroupCalendarView;
