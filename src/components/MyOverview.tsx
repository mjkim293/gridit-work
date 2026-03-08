import { useState, useEffect, useMemo } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { format, parseISO, startOfToday, addDays, addMonths, startOfMonth, startOfWeek, endOfMonth, isSameMonth } from "date-fns";
import { ko } from "date-fns/locale";
import { CalendarCheck, ChevronLeft, ChevronRight, MapPin } from "lucide-react";
import { cn } from "@/lib/utils";

interface UpcomingItem {
  id: string;
  type: "assignment" | "event";
  date: string;
  startTime: string;
  endTime: string;
  label: string;
  sub?: string | null;
  groupName: string;
}

const MyOverview = ({ groupIds, groupNames }: { groupIds: string[]; groupNames: Record<string, string> }) => {
  const { user } = useAuth();
  const [items, setItems] = useState<UpcomingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [weekOffset, setWeekOffset] = useState(0);
  const [calMode, setCalMode] = useState<"weekly" | "monthly">("weekly");
  const [currentMonth, setCurrentMonth] = useState(new Date());

  useEffect(() => {
    if (!user || groupIds.length === 0) {
      setLoading(false);
      return;
    }

    const fetchAll = async () => {
      const today = format(startOfToday(), "yyyy-MM-dd");
      const results: UpcomingItem[] = [];

      const { data: myAssignments } = await supabase
        .from("assignments")
        .select("time_slot_id")
        .eq("user_id", user.id);

      if (myAssignments && myAssignments.length > 0) {
        const slotIds = myAssignments.map((a) => a.time_slot_id);
        const { data: slots } = await supabase
          .from("time_slots")
          .select("id, date, start_time, end_time, tag, project_id")
          .in("id", slotIds)
          .order("date")
          .order("start_time");

        if (slots && slots.length > 0) {
          const projectIds = [...new Set(slots.map((s) => s.project_id))];
          const { data: projects } = await supabase
            .from("projects")
            .select("id, name, group_id")
            .in("id", projectIds);

          const projMap = new Map(projects?.map((p) => [p.id, p]) || []);

          slots.forEach((s) => {
            const proj = projMap.get(s.project_id);
            if (!proj) return;
            results.push({
              id: `a-${s.id}`,
              type: "assignment",
              date: s.date,
              startTime: s.start_time,
              endTime: s.end_time,
              label: proj.name,
              sub: s.tag,
              groupName: groupNames[proj.group_id] || "",
            });
          });
        }
      }

      const { data: events } = await supabase
        .from("group_events")
        .select("id, title, date, start_time, end_time, location, group_id, category")
        .in("group_id", groupIds)
        .order("date")
        .order("start_time");

      (events || []).forEach((e: any) => {
        results.push({
          id: `e-${e.id}`,
          type: "event",
          date: e.date,
          startTime: e.start_time,
          endTime: e.end_time,
          label: e.title,
          sub: e.location,
          groupName: groupNames[e.group_id] || "",
        });
      });

      results.sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        return a.startTime.localeCompare(b.startTime);
      });

      setItems(results);
      setLoading(false);
    };

    fetchAll();
  }, [user, groupIds, groupNames]);

  // Calculate current week dates (Mon-Sun)
  const weekDates = useMemo(() => {
    const today = startOfToday();
    const dayOfWeek = today.getDay();
    const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = addDays(today, mondayOffset + weekOffset * 7);
    return Array.from({ length: 7 }, (_, i) => format(addDays(monday, i), "yyyy-MM-dd"));
  }, [weekOffset]);

  const monthDays = useMemo(() => {
    const ms = startOfMonth(currentMonth);
    const calStart = startOfWeek(ms, { weekStartsOn: 1 });
    return Array.from({ length: 42 }, (_, i) => addDays(calStart, i));
  }, [currentMonth]);

  const todayStr = format(startOfToday(), "yyyy-MM-dd");
  const formatTime = (t: string) => t.slice(0, 5);
  const formatDateShort = (d: string) => {
    try {
      return format(parseISO(d), "M/d (EEE)", { locale: ko });
    } catch {
      return d;
    }
  };
  const dayLabels = ["월", "화", "수", "목", "금", "토", "일"];

  if (loading) return null;
  if (items.length === 0) return null;

  // Count items in current week
  const weekDateSet = new Set(weekDates);
  const weekItemCount = items.filter((i) => weekDateSet.has(i.date)).length;

  return (
    <Card className="p-4 border mb-8">
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <CalendarCheck className="h-4 w-4 text-primary" />
        <h3 className="text-sm font-semibold text-foreground mr-auto">내 일정</h3>
        <div className="flex items-center bg-muted/50 rounded-md p-0.5">
          <button
            onClick={() => setCalMode("weekly")}
            className={cn(
              "text-[11px] font-medium px-2.5 py-1 rounded transition-colors",
              calMode === "weekly" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            )}
          >주간</button>
          <button
            onClick={() => setCalMode("monthly")}
            className={cn(
              "text-[11px] font-medium px-2.5 py-1 rounded transition-colors",
              calMode === "monthly" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            )}
          >월간</button>
        </div>
      </div>

      {/* Navigation */}
      {calMode === "weekly" ? (
        <div className="flex items-center justify-between mb-3">
          <Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => setWeekOffset((w) => w - 1)}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-xs font-semibold text-foreground">
            {formatDateShort(weekDates[0])} ~ {formatDateShort(weekDates[6])}
          </span>
          <Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => setWeekOffset((w) => w + 1)}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      ) : (
        <div className="flex items-center justify-between mb-3">
          <Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => setCurrentMonth((m) => addMonths(m, -1))}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-xs font-semibold text-foreground">
            {format(currentMonth, "yyyy년 M월", { locale: ko })}
          </span>
          <Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => setCurrentMonth((m) => addMonths(m, 1))}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      )}

      {/* Grid */}
      <div className="grid grid-cols-7 gap-1">
        {dayLabels.map((label, i) => (
          <div
            key={label}
            className={cn("text-center text-[11px] font-semibold py-1.5", i >= 5 ? "text-muted-foreground" : "text-foreground")}
          >
            {label}
          </div>
        ))}

        {(calMode === "weekly" ? weekDates : monthDays.map((d) => format(d, "yyyy-MM-dd"))).map((date, idx) => {
          const dayItems = items.filter((i) => i.date === date);
          const isToday = date === todayStr;
          const dayNum = parseISO(date).getDate();
          const inMonth = calMode === "monthly" ? isSameMonth(parseISO(date), currentMonth) : true;

          return (
            <div
              key={date + idx}
              className={cn(
                "rounded-lg p-1.5 border text-xs transition-all",
                calMode === "monthly" ? "min-h-[52px]" : "min-h-[70px]",
                !inMonth && "opacity-30",
                isToday
                  ? "bg-primary/5 border-primary/30"
                  : dayItems.length > 0
                  ? "bg-card border-border/50"
                  : "bg-muted/10 border-transparent"
              )}
            >
              <div
                className={cn(
                  "text-[10px] font-semibold mb-1",
                  isToday
                    ? "text-primary"
                    : dayItems.length > 0
                    ? "text-foreground"
                    : "text-muted-foreground/40"
                )}
              >
                {dayNum}
              </div>

              {dayItems.map((item) => (
                <div
                  key={item.id}
                  className={cn(
                    "mb-1 rounded px-1 py-0.5",
                    item.type === "assignment"
                      ? "bg-primary/15 border border-primary/20"
                      : "bg-muted/30"
                  )}
                >
                  <div
                    className={cn(
                      "text-[9px] font-semibold truncate",
                      item.type === "assignment" ? "text-primary" : "text-muted-foreground"
                    )}
                  >
                    {item.label}
                  </div>
                  <div
                    className={cn(
                      "text-[8px]",
                      item.type === "assignment" ? "text-primary/70" : "text-muted-foreground"
                    )}
                  >
                    {formatTime(item.startTime)}-{formatTime(item.endTime)}
                  </div>
                  {item.sub && (
                    <div className="text-[8px] text-muted-foreground flex items-center gap-0.5">
                      <MapPin className="h-2 w-2 shrink-0" />
                      <span className="truncate">{item.sub}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </Card>
  );
};

export default MyOverview;
