import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { format, parseISO, startOfWeek, addDays, addMonths, startOfMonth, endOfMonth, isSameMonth, isSameDay } from "date-fns";
import { ko } from "date-fns/locale";
import { CalendarDays, User, Users, Calendar as CalendarIcon, MapPin, ChevronLeft, ChevronRight, Plus, X, Trash2, Copy, Camera, Check } from "lucide-react";
import { cn, getUserMemo } from "@/lib/utils";
import { toast } from "@/hooks/use-toast";
import AddPersonalScheduleDialog from "./AddPersonalScheduleDialog";
import html2canvas from "html2canvas";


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
  self_registered?: boolean;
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
  const [currentWeekIdx, setCurrentWeekIdx] = useState(0);
  const [myCalMode, setMyCalMode] = useState<"weekly" | "monthly">("weekly");
  const [myWeekOffset, setMyWeekOffset] = useState(0);
  const [myMonth, setMyMonth] = useState(new Date());
  const [allDayIdx, setAllDayIdx] = useState(0);
  const [allCalMode, setAllCalMode] = useState<"weekly" | "monthly">("weekly");
  const [allMonth, setAllMonth] = useState(new Date());
  const [mobileMyDayIdx, setMobileMyDayIdx] = useState(0);
  const [expandedDate, setExpandedDate] = useState<string | null>(null);
  const [addScheduleOpen, setAddScheduleOpen] = useState(false);
  const [addScheduleDate, setAddScheduleDate] = useState("");
  const [groups, setGroups] = useState<{id: string;name: string;}[]>([]);
  const allGridRef = useRef<HTMLDivElement>(null);
  const myGridRef = useRef<HTMLDivElement>(null);

  // Fetch user's groups for AddPersonalScheduleDialog
  useEffect(() => {
    if (!user) return;
    const fetchGroups = async () => {
      const { data } = await supabase.
      from("group_members").
      select("group_id, groups(id, name)").
      eq("user_id", user.id);
      const gs = (data || []).
      map((d: any) => d.groups).
      filter(Boolean).
      filter((g: any, i: number, arr: any[]) => arr.findIndex((x: any) => x.id === g.id) === i);
      setGroups(gs);
    };
    fetchGroups();
  }, [user]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const { data: slotsData } = await supabase.
        from("time_slots").
        select("id, date, start_time, end_time, tag").
        eq("project_id", projectId).
        order("date").
        order("start_time");

        setSlots(slotsData || []);

        // Fetch valid project tags
        const { data: tagsData } = await supabase.
        from("project_tags").
        select("name").
        eq("project_id", projectId);
        setValidTags(new Set((tagsData || []).map((t: any) => t.name)));

        if (slotsData && slotsData.length > 0) {
          const slotIds = slotsData.map((s) => s.id);

          const { data: assignData } = await supabase.
          from("assignments").
          select("id, user_id, time_slot_id, reason, self_registered").
          in("time_slot_id", slotIds);

          setAssignments(assignData || []);

          const userIds = [...new Set((assignData || []).map((a) => a.user_id))];
          if (userIds.length > 0) {
            // Get group_id from project for group-specific names
            const { data: proj } = await supabase.
            from("projects").
            select("group_id").
            eq("id", projectId).
            single();

            let gmNames: Record<string, string> = {};
            if (proj?.group_id) {
              const { data: gmData } = await supabase.
              from("group_members").
              select("user_id, display_name").
              eq("group_id", proj.group_id).
              in("user_id", userIds);
              (gmData || []).forEach((g) => {if (g.display_name) gmNames[g.user_id] = g.display_name;});
            }

            const { data: profileData } = await supabase.
            from("profiles").
            select("user_id, display_name").
            in("user_id", userIds);

            setProfiles(
              (profileData || []).map((p) => ({
                user_id: p.user_id,
                display_name: gmNames[p.user_id] || p.display_name
              }))
            );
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
  const generateICS = (entries: {date: string;startTime: string;endTime: string;tag?: string | null;}[]) => {
    const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Schedule//KO",
    "CALSCALE:GREGORIAN"];

    for (const e of entries) {
      const dateClean = e.date.replace(/-/g, "");
      const startClean = e.startTime.slice(0, 5).replace(":", "");
      const endClean = e.endTime.slice(0, 5).replace(":", "");
      const summary = e.tag ? `${projectName || "배정 일정"} - ${e.tag}` : projectName || "배정 일정";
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
    const entries: {date: string;startTime: string;endTime: string;tag?: string | null;}[] = [];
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
    if (!user) return new Map<string, {slot: SlotRow;reason: string | null;assignmentId: string;selfRegistered: boolean;}[]>();
    const map = new Map<string, {slot: SlotRow;reason: string | null;assignmentId: string;selfRegistered: boolean;}[]>();
    const myAssigns = assignments.filter((a) => a.user_id === user.id);
    for (const a of myAssigns) {
      const slot = slots.find((s) => s.id === a.time_slot_id);
      if (!slot) continue;
      const list = map.get(slot.date) || [];
      list.push({ slot, reason: a.reason, assignmentId: a.id, selfRegistered: !!a.self_registered });
      map.set(slot.date, list);
    }
    return map;
  }, [assignments, slots, user]);

  const deleteAssignment = async (assignmentId: string, slotId: string, isSelfRegistered: boolean) => {
    try {
      const { error: aErr } = await supabase.from("assignments").delete().eq("id", assignmentId);
      if (aErr) throw aErr;
      // If self-registered, also delete the time slot (it was created by this user)
      if (isSelfRegistered) {
        await supabase.from("time_slots").delete().eq("id", slotId);
      }
      setAssignments((prev) => prev.filter((a) => a.id !== assignmentId));
      if (isSelfRegistered) {
        setSlots((prev) => prev.filter((s) => s.id !== slotId));
      }
      toast({ title: "일정이 삭제되었습니다" });
    } catch (e: any) {
      toast({ title: "삭제 실패", description: e.message, variant: "destructive" });
    }
  };

  // Grid data
  const dates = useMemo(() => [...new Set(slots.map((s) => s.date))].sort(), [slots]);
  const allTimes = useMemo(
    () => [...new Set(slots.map((s) => `${s.start_time}|${s.end_time}`))].sort(),
    [slots]
  );

  // Weekly calendar data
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

  const dayLabels = ["월", "화", "수", "목", "금", "토", "일"];

  const myWeeks = useMemo(() => {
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

  const myMonthDays = useMemo(() => {
    const monthStart = startOfMonth(myMonth);
    const calStart = startOfWeek(monthStart, { weekStartsOn: 1 });
    const days: Date[] = [];
    for (let i = 0; i < 42; i++) days.push(addDays(calStart, i));
    return days;
  }, [myMonth]);

  const allMonthDays = useMemo(() => {
    const monthStart = startOfMonth(allMonth);
    const calStart = startOfWeek(monthStart, { weekStartsOn: 1 });
    const days: string[] = [];
    for (let i = 0; i < 42; i++) days.push(format(addDays(calStart, i), "yyyy-MM-dd"));
    return days;
  }, [allMonth]);

  if (loading) {
    return <div className="text-center py-8 text-muted-foreground text-sm">로딩 중...</div>;
  }

  if (assignments.length === 0) {
    return (
      <Card className="p-8 text-center border">
        <CalendarDays className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
        <p className="text-sm text-muted-foreground">아직 배정된 일정이 없습니다</p>
      </Card>);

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
                {entries.map((entry, idx) =>
                <div
                  key={`${entry.slot.id}-${idx}`}
                  className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg bg-secondary/50 border border-border/50">
                  
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-foreground whitespace-nowrap">
                        {formatTime(entry.slot.start_time)} - {formatTime(entry.slot.end_time)}
                      </span>
                      {entry.slot.tag && validTags.has(entry.slot.tag) &&
                    <span className="text-[10px] font-bold text-primary flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-primary/10 border border-primary/25 max-w-[140px] break-words leading-tight">
                          <MapPin className="h-2.5 w-2.5 shrink-0" /><span className="truncate">{entry.slot.tag}</span>
                        </span>
                    }
                    </div>
                    <a
                    href={buildGoogleCalUrl(date, entry.slot.start_time, entry.slot.end_time, entry.slot.tag ? `${projectName || "배정 일정"} - ${entry.slot.tag}` : undefined)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[10px] text-muted-foreground hover:text-primary flex items-center gap-0.5 shrink-0">
                    
                      <CalendarIcon className="h-3 w-3" /> 캘린더 추가
                    </a>
                  </div>
                )}
              </div>
            </div>);

        })}
      </div>);

  };


  const renderMyCalendar = () => {
    const renderDayCell = (date: Date, compact = false) => {
      const dateStr = format(date, "yyyy-MM-dd");
      const entries = myAssignmentsByDate.get(dateStr) || [];
      const hasEntries = entries.length > 0;

      return (
        <div
          key={dateStr}
          className={cn(
            "rounded-lg p-1.5 border text-xs transition-all",
            compact ? "min-h-[52px]" : "min-h-[70px]",
            hasEntries ?
            "bg-primary/10 border-primary/30" :
            "bg-muted/10 border-transparent"
          )}>
          
          <div className={cn("text-[10px] sm:text-sm font-semibold mb-0.5", hasEntries ? "text-foreground" : "text-muted-foreground/40")}>
            {date.getDate()}
          </div>
          {entries.map((entry, idx) =>
          <div key={idx} className="text-[9px] sm:text-xs text-primary font-medium truncate">
              {formatTime(entry.slot.start_time)}-{formatTime(entry.slot.end_time)}
              {entry.slot.tag && validTags.has(entry.slot.tag) &&
            <span className="text-muted-foreground ml-0.5">{entry.slot.tag}</span>
            }
            </div>
          )}
        </div>);

    };

    if (myCalMode === "weekly") {
      const weekIdx = myWeekOffset + 2;
      const weekDates = myWeeks[weekIdx] || myWeeks[2];

      // Collect entries for the week
      const weekEntries: {date: Date;dateStr: string;entries: {slot: SlotRow;reason: string | null;assignmentId: string;selfRegistered: boolean;}[];}[] = [];
      for (const date of weekDates) {
        const dateStr = format(date, "yyyy-MM-dd");
        const entries = myAssignmentsByDate.get(dateStr) || [];
        if (entries.length > 0) {
          weekEntries.push({ date, dateStr, entries });
        }
      }

      return (
        <div>
          <div className="flex items-center justify-between mb-3">
            <Button size="sm" variant="ghost" className="h-7 px-2" disabled={weekIdx <= 0} onClick={() => setMyWeekOffset((i) => i - 1)}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="font-semibold text-foreground text-base">
              {format(weekDates[0], "M/d (EEE)", { locale: ko })} ~ {format(weekDates[6], "M/d (EEE)", { locale: ko })}
            </span>
            <Button size="sm" variant="ghost" className="h-7 px-2" disabled={weekIdx >= myWeeks.length - 1} onClick={() => setMyWeekOffset((i) => i + 1)}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          {/* Mobile: timeline view */}
          <div className="sm:hidden">
            {/* Day selector strip */}
            <div className="flex gap-1 mb-4 overflow-x-auto pb-1">
              {weekDates.map((date, i) => {
                const dateStr = format(date, "yyyy-MM-dd");
                const hasEntries = myAssignmentsByDate.has(dateStr);
                const isSelected = i === (mobileMyDayIdx ?? 0);
                const dayOfWeek = format(date, "EEE", { locale: ko });
                return (
                  <button
                    key={dateStr}
                    onClick={() => setMobileMyDayIdx(i)}
                    className={cn(
                      "flex flex-col items-center min-w-[44px] py-2 px-1.5 rounded-xl transition-all text-center",
                      isSelected ?
                      "bg-primary text-primary-foreground shadow-md" :
                      hasEntries ?
                      "bg-primary/10 text-primary" :
                      "bg-muted/30 text-muted-foreground"
                    )}>
                    
                    <span className="text-[10px] font-medium">{dayOfWeek}</span>
                    <span className="text-base font-bold leading-tight">{date.getDate()}</span>
                    {hasEntries && !isSelected &&
                    <span className="w-1.5 h-1.5 rounded-full bg-primary mt-0.5" />
                    }
                  </button>);

              })}
            </div>

            {/* Timeline for selected day */}
            {(() => {
              const selectedDate = weekDates[mobileMyDayIdx ?? 0];
              const dateStr = format(selectedDate, "yyyy-MM-dd");
              const entries = myAssignmentsByDate.get(dateStr) || [];

              if (entries.length === 0) {
                return (
                  <div className="text-center py-6">
                    <p className="text-sm text-muted-foreground mb-3">일정 없음</p>
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-1.5 text-xs"
                      onClick={() => {setAddScheduleDate(dateStr);setAddScheduleOpen(true);}}>
                      
                      <Plus className="h-3.5 w-3.5" /> 일정 추가
                    </Button>
                  </div>);

              }

              return (
                <div>
                  <div className="relative pl-4">
                    {/* Timeline line */}
                    <div className="absolute left-[7px] top-2 bottom-2 w-0.5 bg-primary/20 rounded-full" />

                    <div className="space-y-3">
                      {entries.map((entry, idx) =>
                      <div key={`${entry.slot.id}-${idx}`} className="relative">
                          {/* Timeline dot */}
                          <div className="absolute -left-4 top-3 w-3 h-3 rounded-full bg-primary border-2 border-background shadow-sm" />

                          <div className="ml-2 p-3 rounded-xl bg-primary/8 border border-primary/20 shadow-sm">
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-sm font-semibold text-foreground">
                                {formatTime(entry.slot.start_time)} - {formatTime(entry.slot.end_time)}
                              </span>
                              <div className="flex items-center gap-1">
                                {entry.selfRegistered && (
                                  <button
                                    onClick={() => deleteAssignment(entry.assignmentId, entry.slot.id, true)}
                                    className="text-muted-foreground hover:text-destructive transition-colors p-0.5"
                                    title="일정 삭제">
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                                <a
                                  href={buildGoogleCalUrl(dateStr, entry.slot.start_time, entry.slot.end_time, entry.slot.tag ? `${projectName || "배정 일정"} - ${entry.slot.tag}` : undefined)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[10px] text-muted-foreground hover:text-primary flex items-center gap-0.5">
                                  <CalendarIcon className="h-3.5 w-3.5" />
                                </a>
                              </div>
                            </div>
                            {entry.slot.tag && validTags.has(entry.slot.tag) &&
                          <div className="text-xs font-semibold text-primary mt-1">
                                {entry.slot.tag}
                              </div>
                          }
                            {getUserMemo(entry.reason) &&
                          <div className="text-[11px] text-foreground/70 font-medium mt-1">
                                {getUserMemo(entry.reason)}
                              </div>
                          }
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="mt-3 text-center">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="gap-1.5 text-xs text-muted-foreground"
                      onClick={() => {setAddScheduleDate(dateStr);setAddScheduleOpen(true);}}>
                      
                      <Plus className="h-3.5 w-3.5" /> 일정 추가
                    </Button>
                  </div>
                </div>);

            })()}
          </div>

          {/* Desktop: grid view */}
          <div className="hidden sm:block">
            <div className="grid grid-cols-7 gap-1">
              {dayLabels.map((label, i) =>
              <div key={label} className={cn("text-center text-[11px] sm:text-sm font-semibold py-1", i >= 5 ? "text-muted-foreground" : "text-foreground")}>{label}</div>
              )}
              {weekDates.map((date) => renderDayCell(date))}
            </div>
          </div>
        </div>);

    }

    // Monthly
    return (
      <div>
        <div className="flex items-center justify-between mb-3">
          <Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => setMyMonth((m) => addMonths(m, -1))}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="font-semibold text-foreground text-base">
            {format(myMonth, "yyyy년 M월", { locale: ko })}
          </span>
          <Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => setMyMonth((m) => addMonths(m, 1))}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        {/* Mobile: grid + expandable detail */}
        <div className="sm:hidden">
          <div className="grid grid-cols-7 gap-1">
            {dayLabels.map((label, i) =>
            <div key={label} className={cn("text-center text-[11px] sm:text-sm font-semibold py-1", i >= 5 ? "text-muted-foreground" : "text-foreground")}>{label}</div>
            )}
            {myMonthDays.map((date) => {
              const inMonth = isSameMonth(date, myMonth);
              const dateStr = format(date, "yyyy-MM-dd");
              const entries = myAssignmentsByDate.get(dateStr) || [];
              const hasEntries = entries.length > 0;
              const isExpanded = expandedDate === dateStr;

              return (
                <button
                  key={dateStr}
                  onClick={() => setExpandedDate(isExpanded ? null : dateStr)}
                  className={cn(
                    "rounded-lg p-1 border text-xs transition-all min-h-[56px] text-left overflow-hidden",
                    !inMonth && "opacity-30",
                    isExpanded ?
                    "bg-primary text-primary-foreground border-primary ring-2 ring-primary/30" :
                    hasEntries ?
                    "bg-primary/10 border-primary/30" :
                    "bg-muted/10 border-transparent"
                  )}>
                  
                  <div className={cn(
                    "text-[10px] sm:text-sm font-semibold mb-0.5",
                    isExpanded ? "text-primary-foreground" : hasEntries ? "text-foreground" : "text-muted-foreground/40"
                  )}>
                    {date.getDate()}
                  </div>
                  {entries.map((entry, idx) =>
                  <div
                    key={idx}
                    className={cn(
                      "text-[8px] sm:text-xs font-semibold leading-tight rounded-sm px-0.5 py-px mb-px overflow-hidden whitespace-nowrap",
                      isExpanded ?
                      "bg-primary-foreground/20 text-primary-foreground" :
                      "bg-primary/20 text-primary"
                    )}>
                    
                      {entry.slot.tag && validTags.has(entry.slot.tag) ? entry.slot.tag : `${formatTime(entry.slot.start_time)}`}
                    </div>
                  )}
                </button>);

            })}
          </div>

          {/* Expanded date detail */}
          {expandedDate && (() => {
            const entries = myAssignmentsByDate.get(expandedDate) || [];
            return (
              <div className="mt-3 p-3 rounded-xl bg-secondary/50 border border-border animate-in slide-in-from-top-2 duration-200">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-semibold text-foreground">
                    {formatDateLong(expandedDate)}
                  </span>
                  <button onClick={() => setExpandedDate(null)} className="text-muted-foreground hover:text-foreground">
                    <X className="h-4 w-4" />
                  </button>
                </div>
                {entries.length === 0 ?
                <div className="text-center py-3">
                    <p className="text-xs text-muted-foreground mb-2">일정 없음</p>
                    <Button
                    size="sm"
                    variant="outline"
                    className="gap-1.5 text-xs"
                    onClick={() => {setAddScheduleDate(expandedDate);setAddScheduleOpen(true);}}>
                    
                      <Plus className="h-3.5 w-3.5" /> 일정 추가
                    </Button>
                  </div> :

                <div>
                    <div className="space-y-2">
                      {entries.map((entry, idx) =>
                    <div key={`${entry.slot.id}-${idx}`} className="flex flex-col gap-1 px-3 py-2 rounded-lg bg-primary/8 border border-primary/20">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium text-foreground whitespace-nowrap">
                              {formatTime(entry.slot.start_time)} - {formatTime(entry.slot.end_time)}
                            </span>
                            {entry.slot.tag && validTags.has(entry.slot.tag) &&
                        <span className="text-[11px] font-bold text-primary truncate">
                                {entry.slot.tag}
                              </span>
                        }
                            <div className="ml-auto flex items-center gap-1 shrink-0">
                              {entry.selfRegistered && (
                                <button
                                  onClick={() => deleteAssignment(entry.assignmentId, entry.slot.id, true)}
                                  className="text-muted-foreground hover:text-destructive transition-colors p-0.5"
                                  title="일정 삭제">
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <a
                                href={buildGoogleCalUrl(expandedDate, entry.slot.start_time, entry.slot.end_time, entry.slot.tag ? `${projectName || "배정 일정"} - ${entry.slot.tag}` : undefined)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-muted-foreground hover:text-primary">
                                <CalendarIcon className="h-3.5 w-3.5" />
                              </a>
                            </div>
                          </div>
                          {getUserMemo(entry.reason) &&
                      <span className="text-[10px] text-foreground/70 font-medium">{getUserMemo(entry.reason)}</span>
                      }
                        </div>
                    )}
                    </div>
                    <div className="mt-2 text-center">
                      <Button
                      size="sm"
                      variant="ghost"
                      className="gap-1.5 text-xs text-muted-foreground"
                      onClick={() => {setAddScheduleDate(expandedDate);setAddScheduleOpen(true);}}>
                      
                        <Plus className="h-3.5 w-3.5" /> 일정 추가
                      </Button>
                    </div>
                  </div>
                }
              </div>);

          })()}
        </div>

        {/* Desktop: full grid */}
        <div className="hidden sm:block">
          <div className="grid grid-cols-7 gap-1">
            {dayLabels.map((label, i) =>
            <div key={label} className={cn("text-center text-[11px] sm:text-sm font-semibold py-1", i >= 5 ? "text-muted-foreground" : "text-foreground")}>{label}</div>
            )}
            {myMonthDays.map((date) => {
              const inMonth = isSameMonth(date, myMonth);
              return (
                <div key={format(date, "yyyy-MM-dd")} className={cn(!inMonth && "opacity-30")}>
                  {renderDayCell(date, true)}
                </div>);

            })}
          </div>
        </div>
      </div>);

  };




  const renderAllScheduleGrid = () => {
    if (allCalMode === "weekly") {
      if (weeks.length === 0) return null;
      const weekDates = weeks[currentWeekIdx] || weeks[0];
      const safeAllDayIdx = Math.min(allDayIdx, 6);

      return (
        <div>
          <div className="flex items-center justify-between mb-3">
            <Button size="sm" variant="ghost" className="h-7 px-2" disabled={currentWeekIdx === 0} onClick={() => setCurrentWeekIdx((i) => Math.max(0, i - 1))}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="text-base font-semibold text-foreground">
              {formatDateShort(weekDates[0])} ~ {formatDateShort(weekDates[6])}
            </span>
            <Button size="sm" variant="ghost" className="h-7 px-2" disabled={currentWeekIdx >= weeks.length - 1} onClick={() => setCurrentWeekIdx((i) => Math.min(weeks.length - 1, i + 1))}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          {/* Mobile: single day */}
          <div className="sm:hidden">
            <div className="flex items-center justify-between mb-2">
              <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => setAllDayIdx((i) => Math.max(0, i - 1))} disabled={safeAllDayIdx === 0}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="text-sm font-semibold text-foreground">
                {formatDateShort(weekDates[safeAllDayIdx])}
              </span>
              <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => setAllDayIdx((i) => Math.min(6, i + 1))} disabled={safeAllDayIdx >= 6}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
            <div className="flex justify-center gap-1 mb-3">
              {weekDates.map((date, i) => {
                const hasSlots = slots.some((s) => s.date === date && assignments.some((a) => a.time_slot_id === s.id));
                return (
                  <button key={date} onClick={() => setAllDayIdx(i)} className={cn(
                    "w-6 h-6 rounded-full text-[10px] font-semibold transition-colors",
                    i === safeAllDayIdx ? "bg-primary text-primary-foreground" : hasSlots ? "bg-primary/15 text-primary" : "bg-muted/30 text-muted-foreground"
                  )}>
                    {parseISO(date).getDate()}
                  </button>);

              })}
            </div>
            <div>{renderAllDayCellContent(weekDates[safeAllDayIdx])}</div>
          </div>

          {/* Desktop: Weekly grid */}
          <div className="hidden sm:block">
            {renderAllDesktopGrid(weekDates)}
          </div>
        </div>);

    }

    // Monthly mode
    return (
      <div>
        <div className="flex items-center justify-between mb-3">
          <Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => setAllMonth((m) => addMonths(m, -1))}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-base font-semibold text-foreground">
            {format(allMonth, "yyyy년 M월", { locale: ko })}
          </span>
          <Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => setAllMonth((m) => addMonths(m, 1))}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        <div className="grid grid-cols-7 gap-1">
          {dayLabels.map((label, i) =>
          <div key={label} className={`text-center text-sm font-semibold py-1.5 ${i >= 5 ? "text-muted-foreground" : "text-foreground"}`}>
              {label}
            </div>
          )}
          {allMonthDays.map((date) => {
            const inMonth = isSameMonth(parseISO(date), allMonth);
            const daySlots = slots.filter((s) => s.date === date);
            const dayAssignments = daySlots.length > 0 ? assignments.filter((a) => daySlots.some((s) => s.id === a.time_slot_id)) : [];
            const isMyDay = user && dayAssignments.some((a) => a.user_id === user.id);
            const dayNum = parseISO(date).getDate();

            return (
              <div
                key={date}
                className={cn(
                  "rounded-lg p-1.5 border text-xs transition-all",
                  allCalMode === "monthly" ? "min-h-[52px] sm:min-h-[64px]" : "min-h-[80px]",
                  !inMonth && "opacity-30",
                  dayAssignments.length > 0 ?
                  isMyDay ? "bg-primary/10 border-primary/30" : "bg-primary/5 border-primary/20" :
                  "bg-muted/10 border-transparent"
                )}>
                
                <div className={`text-[10px] sm:text-sm font-semibold mb-0.5 ${inMonth ? "text-foreground" : "text-muted-foreground/40"}`}>
                  {dayNum}
                </div>
                {daySlots.map((slot) => {
                  const slotAssigns = assignments.filter((a) => a.time_slot_id === slot.id);
                  if (slotAssigns.length === 0) return null;
                  return (
                    <div key={slot.id} className="mb-0.5">
                      <div className="text-[9px] sm:text-xs text-muted-foreground font-medium leading-tight mb-0.5">
                        {formatTime(slot.start_time)}-{formatTime(slot.end_time)}
                      </div>
                      <div className="flex flex-wrap gap-0.5">
                        {slotAssigns.map((a) => {
                          const isMe = user && a.user_id === user.id;
                          const reasonText = getUserMemo(a.reason);
                          return (
                            <span key={a.id} className={`px-1 py-0 rounded text-[9px] sm:text-xs font-semibold ${isMe ? "bg-primary text-primary-foreground" : "bg-primary/15 text-primary"}`} title={reasonText || undefined}>
                              {getName(a.user_id)}{reasonText && <span className="hidden sm:inline opacity-80">({reasonText})</span>}
                            </span>);

                        })}
                      </div>
                    </div>);

                })}
              </div>);

          })}
        </div>
      </div>);

  };

  const renderAllDayCellContent = (date: string) => {
    const daySlots = slots.filter((s) => s.date === date);
    if (daySlots.length === 0) return <p className="text-xs text-muted-foreground text-center py-4">배정 없음</p>;
    return daySlots.map((slot) => {
      const slotAssigns = assignments.filter((a) => a.time_slot_id === slot.id);
      if (slotAssigns.length === 0) return null;
      return (
        <div key={slot.id} className="flex items-start gap-3 py-2 border-b border-border/30 last:border-0">
          <div className="text-xs text-muted-foreground font-medium whitespace-nowrap pt-0.5 w-20 shrink-0">
            {formatTime(slot.start_time)}-{formatTime(slot.end_time)}
          </div>
          <div className="flex-1 min-w-0">
            {slot.tag && validTags.has(slot.tag) &&
            <div className="text-[11px] font-bold text-primary mb-1">
                {slot.tag}
              </div>
            }
            <div className="flex flex-wrap gap-1">
              {slotAssigns.map((a) => {
                const isMe = user && a.user_id === user.id;
                const reasonText = getUserMemo(a.reason);
                return (
                  <span key={a.id} className={`px-2 py-1 rounded text-xs font-semibold ${isMe ? "bg-primary text-primary-foreground" : "bg-primary/15 text-primary"}`} title={reasonText || undefined}>
                    {getName(a.user_id)}{reasonText && <span className="opacity-80 text-[10px] ml-0.5">({reasonText})</span>}
                  </span>);

              })}
            </div>
          </div>
        </div>);

    });
  };

  const renderAllDesktopGrid = (weekDates: string[]) =>
  <div className="grid grid-cols-7 gap-1">
      {dayLabels.map((label, i) =>
    <div key={label} className={`text-center text-sm font-semibold py-1.5 ${i >= 5 ? "text-muted-foreground" : "text-foreground"}`}>
          {label}
        </div>
    )}
      {weekDates.map((date) => {
      const hasData = dates.includes(date);
      const daySlots = slots.filter((s) => s.date === date);
      const dayAssignments = daySlots.length > 0 ? assignments.filter((a) => daySlots.some((s) => s.id === a.time_slot_id)) : [];
      const isMyDay = user && dayAssignments.some((a) => a.user_id === user.id);
      const dayNum = parseISO(date).getDate();
      return (
        <div key={date} className={`rounded-lg p-1.5 min-h-[80px] border text-xs transition-all ${!hasData ? "bg-muted/10 border-transparent" : dayAssignments.length > 0 ? isMyDay ? "bg-primary/10 border-primary/30" : "bg-primary/5 border-primary/20" : "bg-muted/20 border-border/30"}`}>
            <div className={`text-xs font-semibold mb-1 ${hasData ? "text-foreground" : "text-muted-foreground/40"}`}>{dayNum}</div>
            {daySlots.map((slot) => {
            const slotAssigns = assignments.filter((a) => a.time_slot_id === slot.id);
            if (slotAssigns.length === 0) return null;
            return (
              <div key={slot.id} className="mb-1">
                  <div className="text-[11px] text-muted-foreground font-medium">{formatTime(slot.start_time)}-{formatTime(slot.end_time)}</div>
                  {slot.tag && validTags.has(slot.tag) &&
                <div className="text-[11px] font-bold text-primary max-w-full break-words leading-tight">
                      <span className="line-clamp-2">{slot.tag}</span>
                    </div>
                }
                  <div className="flex flex-wrap gap-0.5 mt-0.5">
                    {slotAssigns.map((a) => {
                    const isMe = user && a.user_id === user.id;
                    const reasonText = getUserMemo(a.reason);
                    return (
                      <span key={a.id} className={`px-1 py-0.5 rounded text-[10px] sm:text-xs font-semibold ${isMe ? "bg-primary text-primary-foreground" : "bg-primary/15 text-primary"}`} title={reasonText || undefined}>
                          {getName(a.user_id)}{reasonText && <span className="opacity-80">({reasonText})</span>}
                        </span>);

                  })}
                  </div>
                </div>);

          })}
          </div>);

    })}
    </div>;


  return (
    <Tabs defaultValue={showAllAssignments ? "all" : "mine"} className="w-full">
      <TabsList className="mb-4">
        <TabsTrigger value="mine" className="gap-1.5 text-xs">
          <User className="h-3.5 w-3.5" /> 내 일정
        </TabsTrigger>
        {showAllAssignments &&
        <TabsTrigger value="all" className="gap-1.5 text-xs">
            <Users className="h-3.5 w-3.5" /> 전체 일정
          </TabsTrigger>
        }
      </TabsList>

      <TabsContent value="mine">
        <Card className="p-4 border">
          <div className="flex flex-wrap items-center gap-2 mb-4">
            <h3 className="font-semibold text-foreground mr-auto text-base">내 배정 일정</h3>
            {/* Weekly/Monthly toggle */}
            <div className="flex items-center bg-muted/50 rounded-md p-0.5">
              <button
                onClick={() => setMyCalMode("weekly")}
                className={cn(
                  "text-[11px] font-medium px-2.5 py-1 rounded transition-colors",
                  myCalMode === "weekly" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                )}>
                주간</button>
              <button
                onClick={() => setMyCalMode("monthly")}
                className={cn(
                  "text-[11px] font-medium px-2.5 py-1 rounded transition-colors",
                  myCalMode === "monthly" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                )}>
                월간</button>
            </div>
            <Badge variant="outline" className="text-xs">
              총 {myAssignmentsByDate.size > 0 ?
              [...myAssignmentsByDate.values()].reduce((sum, arr) => sum + arr.length, 0) :
              0}건
            </Badge>
          </div>
          <div ref={myGridRef}>
            {renderMyCalendar()}
          </div>
        </Card>
      </TabsContent>

      {showAllAssignments &&
      <TabsContent value="all">
          <Card className="p-4 border">
            <div className="flex flex-wrap items-center gap-2 mb-4">
              <h3 className="text-base font-semibold text-foreground mr-auto">전체 배정 일정</h3>
              <div className="flex items-center bg-muted/50 rounded-md p-0.5">
                <button
                onClick={() => setAllCalMode("weekly")}
                className={cn(
                  "text-[11px] font-medium px-2.5 py-1 rounded transition-colors",
                  allCalMode === "weekly" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                )}>
                주간</button>
                <button
                onClick={() => setAllCalMode("monthly")}
                className={cn(
                  "text-[11px] font-medium px-2.5 py-1 rounded transition-colors",
                  allCalMode === "monthly" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                )}>
                월간</button>
              </div>
              <Badge variant="outline" className="text-xs">
                총 {assignments.length}건
              </Badge>
            </div>
            <div ref={allGridRef}>
              {renderAllScheduleGrid()}
            </div>
            {/* Export buttons */}
            <div className="flex justify-end gap-1.5 mt-3">
              <Button
                variant="outline"
                size="sm"
                className="gap-1 text-xs h-8"
                onClick={async () => {
                  // Generate text summary
                  let text = `📋 ${projectName || "프로젝트"} 전체 배정 결과\n\n`;
                  const sortedDates = [...new Set(slots.map(s => s.date))].sort();
                  for (const date of sortedDates) {
                    const daySlots = slots.filter(s => s.date === date);
                    const dayAssigns = daySlots.flatMap(s => assignments.filter(a => a.time_slot_id === s.id));
                    if (dayAssigns.length === 0) continue;
                    text += `📅 ${formatDateLong(date)}\n`;
                    for (const slot of daySlots) {
                      const slotAssigns = assignments.filter(a => a.time_slot_id === slot.id);
                      if (slotAssigns.length === 0) continue;
                      const tagStr = slot.tag && validTags.has(slot.tag) ? ` [${slot.tag}]` : "";
                      const memberStr = slotAssigns.map(a => {
                        const name = getName(a.user_id);
                        const memo = getUserMemo(a.reason);
                        return memo ? `${name}(${memo})` : name;
                      }).join(", ");
                      text += `  ${formatTime(slot.start_time)}-${formatTime(slot.end_time)}${tagStr}: ${memberStr}\n`;
                    }
                    text += "\n";
                  }
                  try {
                    await navigator.clipboard.writeText(text.trim());
                    toast({ title: "클립보드에 복사되었습니다" });
                  } catch {
                    toast({ title: "복사 실패", variant: "destructive" });
                  }
                }}
              >
                <Copy className="h-3.5 w-3.5" /> 텍스트 복사
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="gap-1 text-xs h-8"
                onClick={async () => {
                  if (!allGridRef.current) return;
                  try {
                    const canvas = await html2canvas(allGridRef.current, {
                      backgroundColor: "#ffffff",
                      scale: 2,
                      useCORS: true,
                    });
                    const link = document.createElement("a");
                    link.download = `${projectName || "프로젝트"}_전체배정.png`;
                    link.href = canvas.toDataURL("image/png");
                    link.click();
                    toast({ title: "이미지가 저장되었습니다" });
                  } catch {
                    toast({ title: "이미지 저장 실패", variant: "destructive" });
                  }
                }}
              >
                <Camera className="h-3.5 w-3.5" /> 이미지 저장
              </Button>
            </div>
          </Card>
        </TabsContent>
      }

      <AddPersonalScheduleDialog
        open={addScheduleOpen}
        onOpenChange={setAddScheduleOpen}
        date={addScheduleDate}
        groups={groups}
        onAdded={() => window.location.reload()} />
      
    </Tabs>);

};

export default MyScheduleView;