import { useState, useEffect, useMemo, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { format, parseISO } from "date-fns";
import { ko } from "date-fns/locale";
import { CalendarDays, User, Users, Calendar as CalendarIcon, Download, MapPin, ChevronLeft, ChevronRight } from "lucide-react";

interface MyScheduleViewProps {
  projectId: string;
  showAllAssignments: boolean;
  projectName?: string;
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
  tag: string | null;
}

interface ProfileRow {
  user_id: string;
  display_name: string | null;
}

const MyScheduleView = ({ projectId, showAllAssignments, projectName }: MyScheduleViewProps) => {
  const { user } = useAuth();
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [slots, setSlots] = useState<SlotRow[]>([]);
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [validTags, setValidTags] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const { data: slotsData } = await supabase
          .from("time_slots")
          .select("id, date, start_time, end_time, tag")
          .eq("project_id", projectId)
          .order("date")
          .order("start_time");

        setSlots(slotsData || []);

        // Fetch valid project tags
        const { data: tagsData } = await supabase
          .from("project_tags")
          .select("name")
          .eq("project_id", projectId);
        setValidTags(new Set((tagsData || []).map((t: any) => t.name)));

        if (slotsData && slotsData.length > 0) {
          const slotIds = slotsData.map((s) => s.id);

          const { data: assignData } = await supabase
            .from("assignments")
            .select("id, user_id, time_slot_id, reason")
            .in("time_slot_id", slotIds);

          setAssignments(assignData || []);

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

  const formatDateShort = (d: string) => {
    try {
      return format(parseISO(d), "M/d (EEE)", { locale: ko });
    } catch {
      return d;
    }
  };
  const formatDateLong = (d: string) => {
    try {
      return format(parseISO(d), "M월 d일 (EEE)", { locale: ko });
    } catch {
      return d;
    }
  };
  const formatTime = (t: string) => t.slice(0, 5);

  // Google Calendar URL builder
  const buildGoogleCalUrl = (date: string, startTime: string, endTime: string, title?: string) => {
    const dateClean = date.replace(/-/g, "");
    const startClean = startTime.slice(0, 5).replace(":", "");
    const endClean = endTime.slice(0, 5).replace(":", "");
    const dtStart = `${dateClean}T${startClean}00`;
    const dtEnd = `${dateClean}T${endClean}00`;
    const text = encodeURIComponent(title || projectName || "배정 일정");
    return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${text}&dates=${dtStart}/${dtEnd}&ctz=Asia/Seoul`;
  };

  // ICS file generator
  const generateICS = (entries: { date: string; startTime: string; endTime: string; tag?: string | null }[]) => {
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Schedule//KO",
      "CALSCALE:GREGORIAN",
    ];
    for (const e of entries) {
      const dateClean = e.date.replace(/-/g, "");
      const startClean = e.startTime.slice(0, 5).replace(":", "");
      const endClean = e.endTime.slice(0, 5).replace(":", "");
      const summary = e.tag ? `${projectName || "배정 일정"} - ${e.tag}` : (projectName || "배정 일정");
      lines.push(
        "BEGIN:VEVENT",
        `DTSTART;TZID=Asia/Seoul:${dateClean}T${startClean}00`,
        `DTEND;TZID=Asia/Seoul:${dateClean}T${endClean}00`,
        `SUMMARY:${summary}`,
        `UID:${e.date}-${startClean}-${Math.random().toString(36).slice(2)}@schedule`,
        "END:VEVENT"
      );
    }
    lines.push("END:VCALENDAR");
    return lines.join("\r\n");
  };

  const downloadICS = () => {
    const entries: { date: string; startTime: string; endTime: string; tag?: string | null }[] = [];
    myAssignmentsByDate.forEach((items, date) => {
      for (const item of items) {
        entries.push({ date, startTime: item.slot.start_time, endTime: item.slot.end_time, tag: item.slot.tag });
      }
    });
    const ics = generateICS(entries);
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "schedule.ics";
    a.click();
    URL.revokeObjectURL(url);
  };

  // My assignments by date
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

  // Grid data
  const dates = useMemo(() => [...new Set(slots.map((s) => s.date))].sort(), [slots]);
  const allTimes = useMemo(
    () => [...new Set(slots.map((s) => `${s.start_time}|${s.end_time}`))].sort(),
    [slots]
  );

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

  const renderMyScheduleList = () => {
    const sortedDates = [...myAssignmentsByDate.keys()].sort();
    return (
      <div className="space-y-4">
        {sortedDates.map((date) => {
          const entries = myAssignmentsByDate.get(date) || [];
          return (
            <div key={date}>
              <h4 className="text-sm font-semibold text-foreground mb-2 flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-primary" />
                {formatDateLong(date)}
              </h4>
              <div className="grid gap-2 ml-6">
                {entries.map((entry, idx) => (
                  <div
                    key={`${entry.slot.id}-${idx}`}
                    className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg bg-secondary/50 border border-border/50"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-foreground whitespace-nowrap">
                        {formatTime(entry.slot.start_time)} - {formatTime(entry.slot.end_time)}
                      </span>
                      {entry.slot.tag && validTags.has(entry.slot.tag) && (
                        <span className="text-[10px] font-bold text-primary flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-primary/10 border border-primary/25 whitespace-nowrap">
                          <MapPin className="h-2.5 w-2.5 shrink-0" />{entry.slot.tag}
                        </span>
                      )}
                    </div>
                    <a
                      href={buildGoogleCalUrl(date, entry.slot.start_time, entry.slot.end_time, entry.slot.tag ? `${projectName || "배정 일정"} - ${entry.slot.tag}` : undefined)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[10px] text-muted-foreground hover:text-primary flex items-center gap-0.5 shrink-0"
                    >
                      <CalendarIcon className="h-3 w-3" /> 캘린더 추가
                    </a>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderAllScheduleGrid = () => (
    <div className="overflow-x-auto">
      <div
        className="grid gap-1"
        style={{
          gridTemplateColumns: `72px repeat(${dates.length}, minmax(120px, 1fr))`,
        }}
      >
        <div />
        {dates.map((d) => (
          <div key={d} className="text-center text-xs font-semibold text-foreground py-2">
            {formatDateShort(d)}
          </div>
        ))}

        {allTimes.map((timeKey) => {
          const [start, end] = timeKey.split("|");
          return (
            <div key={timeKey} className="contents">
              <div className="text-[11px] text-muted-foreground flex items-start justify-end pr-2 pt-2 font-medium whitespace-nowrap">
                {formatTime(start)}-{formatTime(end)}
              </div>
              {dates.map((date) => {
                const matchingSlots = slots.filter(
                  (s) => s.date === date && s.start_time === start && s.end_time === end
                );

                if (matchingSlots.length === 0) {
                  return (
                    <div key={`${date}-${timeKey}`} className="rounded-lg bg-muted/20 min-h-[48px]" />
                  );
                }

                const slotIds = new Set(matchingSlots.map((s) => s.id));
                const cellAssignments = assignments.filter((a) => slotIds.has(a.time_slot_id));
                const isMySlot = user && cellAssignments.some((a) => a.user_id === user.id);

                return (
                  <div
                    key={`${date}-${timeKey}`}
                    className={`rounded-lg p-2 min-h-[48px] text-xs border transition-all ${
                      cellAssignments.length > 0
                        ? isMySlot
                          ? "bg-primary/15 border-primary/40"
                          : "bg-primary/5 border-primary/20"
                        : "bg-muted/30 border-transparent"
                    }`}
                  >
                    {matchingSlots.some(s => s.tag && validTags.has(s.tag)) && (
                      <div className="text-[10px] font-bold text-primary flex items-center gap-0.5 mb-1">
                        <MapPin className="h-2.5 w-2.5 shrink-0" /><span className="break-all">{matchingSlots.find(s => s.tag && validTags.has(s.tag))?.tag}</span>
                      </div>
                    )}
                    <div className="flex flex-wrap gap-1">
                      {cellAssignments.map((a) => {
                        const isMe = user && a.user_id === user.id;
                        return (
                          <span
                            key={a.id}
                            className={`inline-flex items-center px-2 py-1 rounded-md text-[11px] font-semibold ${
                              isMe
                                ? "bg-primary text-primary-foreground"
                                : "bg-secondary text-secondary-foreground"
                            }`}
                          >
                            {getName(a.user_id)}
                          </span>
                        );
                      })}
                    </div>
                    {cellAssignments.length === 0 && (
                      <span className="text-[10px] text-muted-foreground/50">—</span>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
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
            <div className="flex items-center gap-2">
              {myAssignmentsByDate.size > 0 && (
                <Button size="sm" variant="outline" className="h-7 text-[11px] gap-1" onClick={downloadICS}>
                  <Download className="h-3 w-3" /> ICS 내보내기
                </Button>
              )}
              <Badge variant="outline" className="text-xs">
                총 {myAssignmentsByDate.size > 0
                  ? [...myAssignmentsByDate.values()].reduce((sum, arr) => sum + arr.length, 0)
                  : 0}건
              </Badge>
            </div>
          </div>
          {myAssignmentsByDate.size === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">배정된 일정이 없습니다</p>
          ) : (
            renderMyScheduleList()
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
            {renderAllScheduleGrid()}
          </Card>
        </TabsContent>
      )}
    </Tabs>
  );
};

export default MyScheduleView;