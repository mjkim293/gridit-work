import { useState, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { format, parseISO, isAfter, startOfToday } from "date-fns";
import { ko } from "date-fns/locale";
import { CalendarCheck, Clock, MapPin } from "lucide-react";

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

  useEffect(() => {
    if (!user || groupIds.length === 0) {
      setLoading(false);
      return;
    }

    const fetch = async () => {
      const today = format(startOfToday(), "yyyy-MM-dd");
      const results: UpcomingItem[] = [];

      // 1. My assignments across all groups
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
          .gte("date", today)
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

      // 2. Group events
      const { data: events } = await supabase
        .from("group_events")
        .select("id, title, date, start_time, end_time, location, group_id, category")
        .in("group_id", groupIds)
        .gte("date", today)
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

      // Sort by date then time
      results.sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        return a.startTime.localeCompare(b.startTime);
      });

      setItems(results.slice(0, 10)); // Show max 10 upcoming
      setLoading(false);
    };

    fetch();
  }, [user, groupIds, groupNames]);

  if (loading) return null;
  if (items.length === 0) return null;

  const formatDate = (d: string) => {
    try {
      return format(parseISO(d), "M/d (EEE)", { locale: ko });
    } catch {
      return d;
    }
  };
  const formatTime = (t: string) => t.slice(0, 5);

  // Group items by date
  const byDate = items.reduce<Record<string, UpcomingItem[]>>((acc, item) => {
    if (!acc[item.date]) acc[item.date] = [];
    acc[item.date].push(item);
    return acc;
  }, {});

  return (
    <Card className="p-4 border mb-8">
      <div className="flex items-center gap-2 mb-3">
        <CalendarCheck className="h-4 w-4 text-primary" />
        <h3 className="text-sm font-semibold text-foreground">내 다가오는 일정</h3>
        <span className="text-[10px] text-muted-foreground">{items.length}건</span>
      </div>

      <div className="space-y-2.5">
        {Object.entries(byDate).map(([date, dateItems]) => (
          <div key={date}>
            <div className="text-[11px] font-semibold text-muted-foreground mb-1">
              {formatDate(date)}
            </div>
            <div className="space-y-1">
              {dateItems.map((item) => (
                <div
                  key={item.id}
                  className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs ${
                    item.type === "assignment"
                      ? "bg-primary/10 border border-primary/20"
                      : "bg-muted border border-border"
                  }`}
                >
                  <div
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      item.type === "assignment" ? "bg-primary" : "bg-muted-foreground"
                    }`}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-foreground truncate">{item.label}</span>
                      {item.sub && (
                        <span className="text-muted-foreground flex items-center gap-0.5 shrink-0">
                          <MapPin className="h-2.5 w-2.5" />{item.sub}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 text-muted-foreground shrink-0">
                    <Clock className="h-2.5 w-2.5" />
                    <span>{formatTime(item.startTime)}-{formatTime(item.endTime)}</span>
                  </div>
                  <span className="text-[10px] text-muted-foreground/60 shrink-0 hidden sm:inline">
                    {item.groupName}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
};

export default MyOverview;
