import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { format, parseISO, startOfToday, addDays, addMonths, startOfMonth, startOfWeek, endOfMonth, isSameMonth } from "date-fns";
import { ko } from "date-fns/locale";
import { CalendarDays, ChevronLeft, ChevronRight, MapPin, Palette, Clock, ImageDown } from "lucide-react";
import { cn } from "@/lib/utils";
import html2canvas from "html2canvas";

const PROJECT_COLORS = [
  // Warm tones
  { key: "red", label: "빨강", bg: "bg-red-500/15", border: "border-red-500/30", text: "text-red-600", dot: "bg-red-500" },
  { key: "orange", label: "주황", bg: "bg-orange-500/15", border: "border-orange-500/30", text: "text-orange-600", dot: "bg-orange-500" },
  { key: "amber", label: "호박", bg: "bg-amber-500/15", border: "border-amber-500/30", text: "text-amber-600", dot: "bg-amber-500" },
  // Green tones
  { key: "emerald", label: "에메랄드", bg: "bg-emerald-500/15", border: "border-emerald-500/30", text: "text-emerald-600", dot: "bg-emerald-500" },
  { key: "teal", label: "청록", bg: "bg-primary/15", border: "border-primary/30", text: "text-primary", dot: "bg-primary" },
  { key: "cyan", label: "하늘", bg: "bg-cyan-500/15", border: "border-cyan-500/30", text: "text-cyan-600", dot: "bg-cyan-500" },
  // Cool tones
  { key: "blue", label: "파랑", bg: "bg-blue-500/15", border: "border-blue-500/30", text: "text-blue-600", dot: "bg-blue-500" },
  { key: "violet", label: "보라", bg: "bg-violet-500/15", border: "border-violet-500/30", text: "text-violet-600", dot: "bg-violet-500" },
  { key: "pink", label: "분홍", bg: "bg-pink-500/15", border: "border-pink-500/30", text: "text-pink-600", dot: "bg-pink-500" },
  { key: "rose", label: "장미", bg: "bg-rose-500/15", border: "border-rose-500/30", text: "text-rose-600", dot: "bg-rose-500" },
  // Mono
  { key: "slate", label: "모노", bg: "bg-slate-500/15", border: "border-slate-500/30", text: "text-slate-600", dot: "bg-slate-500" },
];

// Default style for group events (can be overridden by user color choice)
const DEFAULT_EVENT_STYLE = {
  key: "slate",
  bg: "bg-slate-500/15",
  border: "border-slate-500/30",
  text: "text-slate-600",
  dot: "bg-slate-500",
};

type ColorEntry = (typeof PROJECT_COLORS)[0];

interface GroupCalendarViewProps {
  groupId: string;
  projects: { id: string; name: string; status: string; survey_type?: string }[];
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
  reason: string | null;
}

interface GroupEvent {
  id: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  location: string | null;
  memo: string | null;
  category: string;
}

const STORAGE_KEY = "group-calendar-colors";

function loadColorChoices(groupId: string): Record<string, string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const all = JSON.parse(raw);
    return all[groupId] || {};
  } catch {
    return {};
  }
}

function saveColorChoices(groupId: string, choices: Record<string, string>) {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const all = raw ? JSON.parse(raw) : {};
    all[groupId] = choices;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {}
}

const GroupCalendarView = ({ groupId, projects }: GroupCalendarViewProps) => {
  const { user } = useAuth();
  const [slots, setSlots] = useState<SlotWithProject[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [profiles, setProfiles] = useState<Map<string, string>>(new Map());
  const [validTags, setValidTags] = useState<Map<string, Set<string>>>(new Map());
  const [groupEvents, setGroupEvents] = useState<GroupEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentWeekIdx, setCurrentWeekIdx] = useState(0);
  const [calMode, setCalMode] = useState<"weekly" | "monthly">("weekly");
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [colorChoices, setColorChoices] = useState<Record<string, string>>(() => loadColorChoices(groupId));
  const [isCapturing, setIsCapturing] = useState(false);
  const gridRef = useRef<HTMLDivElement>(null);

  const saveCalendarAsImage = useCallback(async () => {
    if (!gridRef.current) return;
    setIsCapturing(true);
    const el = gridRef.current;
    // Force PC-width layout for capture
    const origWidth = el.style.width;
    const origMinWidth = el.style.minWidth;
    const origOverflow = el.style.overflow;
    el.style.width = "1200px";
    el.style.minWidth = "1200px";
    el.style.overflow = "visible";
    await new Promise((r) => setTimeout(r, 100));
    try {
      const canvas = await html2canvas(el, {
        backgroundColor: "#ffffff",
        scale: 3,
        useCORS: true,
        width: 1200,
      });
      const link = document.createElement("a");
      link.download = `group-calendar-${format(currentMonth, "yyyy-MM")}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    } catch (e) {
      console.error("Image save failed", e);
    } finally {
      el.style.width = origWidth;
      el.style.minWidth = origMinWidth;
      el.style.overflow = origOverflow;
      setIsCapturing(false);
    }
  }, [currentMonth]);

  const assignedProjects = useMemo(
    () => projects.filter((p) => p.status === "배정 완료" || p.survey_type === "long_term"),
    [projects]
  );

  const getColor = useCallback(
    (projectId: string, index: number): ColorEntry => {
      const chosen = colorChoices[projectId];
      if (chosen) {
        const found = PROJECT_COLORS.find((c) => c.key === chosen);
        if (found) return found;
      }
      return PROJECT_COLORS[index % PROJECT_COLORS.length];
    },
    [colorChoices]
  );

  const getEventCategoryColor = useCallback(
    (category: string): ColorEntry => {
      const key = `evt-${category}`;
      const chosen = colorChoices[key];
      if (chosen) {
        const found = PROJECT_COLORS.find((c) => c.key === chosen);
        if (found) return found;
      }
      return DEFAULT_EVENT_STYLE as ColorEntry;
    },
    [colorChoices]
  );

  const setEventCategoryColor = (category: string, colorKey: string) => {
    const key = `evt-${category}`;
    const next = { ...colorChoices, [key]: colorKey };
    setColorChoices(next);
    saveColorChoices(groupId, next);
  };

  const setProjectColor = (projectId: string, colorKey: string) => {
    const next = { ...colorChoices, [projectId]: colorKey };
    setColorChoices(next);
    saveColorChoices(groupId, next);
  };

  const assignedSlotIds = useMemo(
    () => new Set(assignments.map((a) => a.slotId)),
    [assignments]
  );

  useEffect(() => {
    const fetchData = async () => {
      try {
        // Always fetch group events
        const { data: eventsData } = await supabase
          .from("group_events")
          .select("id, title, date, start_time, end_time, location, memo, category")
          .eq("group_id", groupId)
          .order("date")
          .order("start_time");

        setGroupEvents(
          (eventsData || []).map((e: any) => ({
            id: e.id,
            title: e.title,
            date: e.date,
            startTime: e.start_time,
            endTime: e.end_time,
            location: e.location,
            memo: e.memo,
            category: e.category || "그룹 일정",
          }))
        );

        if (assignedProjects.length === 0) {
          setLoading(false);
          return;
        }

        const projectIds = assignedProjects.map((p) => p.id);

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
            .select("user_id, time_slot_id, reason")
            .in("time_slot_id", slotIds);

          setAssignments(
            (assignData || []).map((a) => ({ userId: a.user_id, slotId: a.time_slot_id, reason: a.reason }))
          );

          const userIds = [...new Set((assignData || []).map((a) => a.user_id))];
          if (userIds.length > 0) {
            const { data: gmData } = await supabase
              .from("group_members")
              .select("user_id, display_name")
              .eq("group_id", groupId)
              .in("user_id", userIds);
            const { data: profileData } = await supabase
              .from("profiles")
              .select("user_id, display_name")
              .in("user_id", userIds);
            const map = new Map<string, string>();
            userIds.forEach((uid) => {
              const gmName = gmData?.find((g) => g.user_id === uid)?.display_name;
              const profName = profileData?.find((p) => p.user_id === uid)?.display_name;
              map.set(uid, gmName || profName || "이름 없음");
            });
            setProfiles(map);
          }
        }
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [assignedProjects, groupId]);

  // Combine all dates from both slots and events
  const allDates = useMemo(() => {
    const slotDates = slots.map((s) => s.date);
    const eventDates = groupEvents.map((e) => e.date);
    return [...new Set([...slotDates, ...eventDates])].sort();
  }, [slots, groupEvents]);

  const weeks = useMemo(() => {
    if (allDates.length === 0) return [];
    const firstDate = parseISO(allDates[0]);
    const lastDate = parseISO(allDates[allDates.length - 1]);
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
  }, [allDates]);

  const formatDateShort = (d: string) => {
    try {
      return format(parseISO(d), "M/d (EEE)", { locale: ko });
    } catch {
      return d;
    }
  };
  const formatTime = (t: string) => t.slice(0, 5);
  const dayLabels = ["월", "화", "수", "목", "금", "토", "일"];
  const todayStr = format(startOfToday(), "yyyy-MM-dd");

  const monthDays = useMemo(() => {
    const ms = startOfMonth(currentMonth);
    const calStart = startOfWeek(ms, { weekStartsOn: 1 });
    return Array.from({ length: 42 }, (_, i) => format(addDays(calStart, i), "yyyy-MM-dd"));
  }, [currentMonth]);

  if (loading) return null;
  const hasAnyContent = groupEvents.length > 0 || assignments.length > 0;
  if (!hasAnyContent) return null;

  const weekDates = weeks[currentWeekIdx] || weeks[0];
  const activeDates = calMode === "weekly" ? weekDates : monthDays;

  return (
    <Card className="p-4 border mb-6">
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <CalendarDays className="h-4 w-4 text-primary" />
        <h3 className="text-sm font-semibold text-foreground mr-auto">전체 프로젝트 달력</h3>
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
        {calMode === "monthly" && (
          <Button size="sm" variant="outline" className="gap-1 text-[11px] h-7" onClick={saveCalendarAsImage}>
            <ImageDown className="h-3 w-3" /> 이미지 저장
          </Button>
        )}
      </div>

      {/* Navigation */}
      {calMode === "weekly" ? (
        <div className="flex items-center justify-between mb-3">
          <Button size="sm" variant="ghost" className="h-7 px-2" disabled={currentWeekIdx === 0} onClick={() => setCurrentWeekIdx((i) => Math.max(0, i - 1))}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-xs font-semibold text-foreground">
            {formatDateShort(weekDates[0])} ~ {formatDateShort(weekDates[6])}
          </span>
          <Button size="sm" variant="ghost" className="h-7 px-2" disabled={currentWeekIdx >= weeks.length - 1} onClick={() => setCurrentWeekIdx((i) => Math.min(weeks.length - 1, i + 1))}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      ) : (
        <div className="flex items-center justify-between mb-3">
          <Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => setCurrentMonth((m) => addMonths(m, -1))}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-xs sm:text-sm font-semibold text-foreground">
            {format(currentMonth, "yyyy년 M월", { locale: ko })}
          </span>
          <Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => setCurrentMonth((m) => addMonths(m, 1))}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      )}

      {/* Grid */}
      <div ref={gridRef}>
      <div className="grid grid-cols-7 gap-0.5 sm:gap-1">
        {dayLabels.map((label, i) => (
          <div
            key={label}
            className={`text-center text-[11px] sm:text-sm font-semibold py-1.5 ${i >= 5 ? "text-muted-foreground" : "text-foreground"}`}
          >
            {label}
          </div>
        ))}

        {activeDates.map((date, idx) => {
          const inMonth = calMode === "monthly" ? isSameMonth(parseISO(date), currentMonth) : true;
          const daySlots = slots.filter((s) => s.date === date);
          const assignedDaySlots = daySlots.filter((s) => assignedSlotIds.has(s.slotId));
          const dayEvents = groupEvents.filter((e) => e.date === date);
          const hasData = assignedDaySlots.length > 0 || dayEvents.length > 0;
          const dayNum = parseISO(date).getDate();

          const slotsByProject = new Map<string, SlotWithProject[]>();
          assignedDaySlots.forEach((s) => {
            const list = slotsByProject.get(s.projectId) || [];
            list.push(s);
            slotsByProject.set(s.projectId, list);
          });

          return (
            <div
              key={date + idx}
              className={cn(
                "rounded-lg p-1 sm:p-1.5 border text-xs transition-all",
                calMode === "monthly" ? "min-h-[44px] sm:min-h-[52px]" : "min-h-[60px] sm:min-h-[80px]",
                !inMonth && "opacity-30",
                date === todayStr ? "bg-primary/5 border-primary/30" :
                hasData ? "bg-card border-border/50" : "bg-muted/10 border-transparent"
              )}
            >
              <div className={cn(
                "text-[10px] sm:text-sm font-semibold mb-1",
                date === todayStr ? "text-primary" : hasData ? "text-foreground" : "text-muted-foreground/40"
              )}>
                {dayNum}
              </div>

              {/* Group events */}
              {dayEvents.map((evt) => {
                const evtColor = getEventCategoryColor(evt.category);
                return (
                  <Popover key={evt.id}>
                    <PopoverTrigger asChild>
                      <div
                        className={`mb-1 rounded px-1 py-0.5 cursor-pointer ${evtColor.bg} border border-transparent`}
                      >
                        <div className={`text-[8px] sm:text-[11px] font-semibold ${evtColor.text} overflow-hidden whitespace-nowrap`}>
                          {evt.title}
                        </div>
                        <div className={`hidden sm:block text-[10px] ${evtColor.text}`}>
                          {formatTime(evt.startTime)}-{formatTime(evt.endTime)}
                        </div>
                        {evt.location && (
                          <div className={`hidden sm:flex text-[10px] ${evtColor.text} items-center gap-0.5`}>
                            <MapPin className="h-2 w-2 shrink-0" />{evt.location}
                          </div>
                        )}
                      </div>
                    </PopoverTrigger>
                    <PopoverContent className="w-48 p-2.5" side="top" align="center">
                      <div className="space-y-1">
                        <div className={`text-xs font-semibold ${evtColor.text}`}>{evt.title}</div>
                        <div className="text-[11px] text-muted-foreground flex items-center gap-1">
                          <Clock className="h-3 w-3 shrink-0" />
                          {formatTime(evt.startTime)} - {formatTime(evt.endTime)}
                        </div>
                        {evt.location && (
                          <div className="text-[11px] text-muted-foreground flex items-center gap-1">
                            <MapPin className="h-3 w-3 shrink-0" />{evt.location}
                          </div>
                        )}
                        {evt.memo && (
                          <div className="text-[10px] text-muted-foreground mt-1">{evt.memo}</div>
                        )}
                      </div>
                    </PopoverContent>
                  </Popover>
                );
              })}

              {/* Project slots */}
              {[...slotsByProject.entries()].map(([projectId, projectSlots]) => {
                const projIdx = assignedProjects.findIndex((p) => p.id === projectId);
                const color = getColor(projectId, projIdx);
                const projectValidTags = validTags.get(projectId);
                return projectSlots.map((slot) => {
                  const slotAssigns = assignments.filter((a) => a.slotId === slot.slotId);
                  if (slotAssigns.length === 0) return null;
                  const isMySlot = user && slotAssigns.some((a) => a.userId === user.id);
                  return (
                    <Popover key={slot.slotId}>
                      <PopoverTrigger asChild>
                        <div
                          className={`mb-1 rounded px-1 py-0.5 cursor-pointer ${color.bg} border ${isMySlot ? color.border : "border-transparent"}`}
                        >
                          <div className={`hidden sm:block text-[11px] font-medium ${color.text} truncate`}>
                            {formatTime(slot.startTime)}-{formatTime(slot.endTime)}
                          </div>
                          {slot.tag && (
                            <div className={`text-[7px] sm:text-[10px] font-bold ${color.text} truncate flex items-center gap-0.5`}>
                              <MapPin className="h-2 w-2 sm:h-2.5 sm:w-2.5 shrink-0" />{slot.tag}
                            </div>
                          )}
                          <div className="flex flex-wrap gap-0.5 mt-0.5">
                            {slotAssigns.map((a) => {
                              const isMe = user && a.userId === user.id;
                              const hasMemo = a.reason && !["자동 배정", "수동 배정", "선호 우선", "공정 배정"].includes(a.reason);
                              return (
                                <span
                                  key={`${slot.slotId}-${a.userId}`}
                                  className={`px-0.5 sm:px-1 py-0.5 rounded text-[7px] sm:text-[10px] font-semibold truncate max-w-full ${
                                    isCapturing
                                      ? "text-foreground"
                                      : isMe
                                      ? `${color.dot} text-white`
                                      : `${color.bg} ${color.text}`
                                  }`}
                                  title={hasMemo ? a.reason! : undefined}
                                >
                                  {profiles.get(a.userId) || "이름 없음"}
                                  {hasMemo && <span className="text-[6px] sm:text-[8px] opacity-75 ml-0.5">({a.reason})</span>}
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      </PopoverTrigger>
                      <PopoverContent className="w-48 p-2.5" side="top" align="center">
                        <div className="space-y-1">
                          <div className={`text-xs font-semibold ${color.text}`}>
                            {formatTime(slot.startTime)} - {formatTime(slot.endTime)}
                          </div>
                          {slot.tag && (
                            <div className="text-[11px] text-muted-foreground flex items-center gap-1">
                              <MapPin className="h-3 w-3 shrink-0" />{slot.tag}
                            </div>
                          )}
                          <div className="flex flex-wrap gap-1 mt-1">
                            {slotAssigns.map((a) => {
                              const hasMemo = a.reason && !["자동 배정", "수동 배정", "선호 우선", "공정 배정"].includes(a.reason);
                              return (
                                <div key={a.userId} className="flex flex-col">
                                  <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${color.bg} ${color.text}`}>
                                    {profiles.get(a.userId) || "이름 없음"}
                                  </span>
                                  {hasMemo && (
                                    <span className={`text-[9px] px-1.5 ${color.text} opacity-70`}>{a.reason}</span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </PopoverContent>
                    </Popover>
                  );
                });
              })}
            </div>
          );
        })}
      </div>
      </div>

      {/* Legend - only show items visible in current week */}
      {(() => {
        const activeDateSet = new Set(activeDates);
        const weekEventCategories = [...new Set(
          groupEvents.filter((e) => activeDateSet.has(e.date)).map((e) => e.category)
        )];
        const weekProjectIds = new Set<string>();
        slots.forEach((s) => {
          if (activeDateSet.has(s.date) && assignedSlotIds.has(s.slotId)) {
            weekProjectIds.add(s.projectId);
          }
        });
        const visibleProjects = assignedProjects.filter((p) => weekProjectIds.has(p.id));

        if (weekEventCategories.length === 0 && visibleProjects.length === 0) return null;

        return (
          <div className="flex flex-wrap gap-3 mt-3 pt-3 border-t border-border">
            {weekEventCategories.map((cat) => {
              const evtColor = getEventCategoryColor(cat);
              return (
                <Popover key={`evt-${cat}`}>
                  <PopoverTrigger asChild>
                    <button className="flex items-center gap-1.5 hover:opacity-70 transition-opacity group">
                      <div className={`w-2.5 h-2.5 rounded-full ${evtColor.dot}`} />
                      <span className="text-[11px] font-medium text-foreground">{cat}</span>
                      <Palette className="h-3 w-3 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-2" align="start">
                    <p className="text-[11px] text-muted-foreground mb-2 font-medium">색상 선택</p>
                    <div className="flex flex-wrap gap-1.5">
                      {PROJECT_COLORS.map((c) => (
                        <button
                          key={c.key}
                          onClick={() => setEventCategoryColor(cat, c.key)}
                          className={`w-6 h-6 rounded-full ${c.dot} transition-all ${
                            evtColor.key === c.key ? "ring-2 ring-offset-2 ring-ring scale-110" : "hover:scale-110"
                          }`}
                          title={c.label}
                        />
                      ))}
                    </div>
                  </PopoverContent>
                </Popover>
              );
            })}
            {visibleProjects.map((p) => {
              const projIdx = assignedProjects.findIndex((ap) => ap.id === p.id);
              const color = getColor(p.id, projIdx);
              return (
                <Popover key={p.id}>
                  <PopoverTrigger asChild>
                    <button className="flex items-center gap-1.5 hover:opacity-70 transition-opacity group">
                      <div className={`w-2.5 h-2.5 rounded-full ${color.dot}`} />
                      <span className="text-[11px] font-medium text-foreground">{p.name}</span>
                      <Palette className="h-3 w-3 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-2" align="start">
                    <p className="text-[11px] text-muted-foreground mb-2 font-medium">색상 선택</p>
                    <div className="flex flex-wrap gap-1.5">
                      {PROJECT_COLORS.map((c) => (
                        <button
                          key={c.key}
                          onClick={() => setProjectColor(p.id, c.key)}
                          className={`w-6 h-6 rounded-full ${c.dot} transition-all ${
                            color.key === c.key ? "ring-2 ring-offset-2 ring-ring scale-110" : "hover:scale-110"
                          }`}
                          title={c.label}
                        />
                      ))}
                    </div>
                  </PopoverContent>
                </Popover>
              );
            })}
          </div>
        );
      })()}
    </Card>
  );
};

export default GroupCalendarView;
