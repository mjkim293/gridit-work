import { useState, useEffect, useMemo } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { format, parseISO, startOfToday, addDays, addMonths, startOfMonth, startOfWeek, endOfMonth, isSameMonth } from "date-fns";
import { ko } from "date-fns/locale";
import { CalendarCheck, ChevronLeft, ChevronRight, Pin, ExternalLink, Plus } from "lucide-react";
import { cn, getUserMemo } from "@/lib/utils";
import AddPersonalScheduleDialog from "@/components/AddPersonalScheduleDialog";

interface UpcomingItem {
  id: string;
  type: "assignment" | "event";
  date: string;
  startTime: string;
  endTime: string;
  label: string;
  sub?: string | null;
  memo?: string | null;
  groupName: string;
  projectId?: string | null;
  groupId?: string | null;
}

function buildGoogleCalendarUrl(item: UpcomingItem): string {
  const dateStr = item.date.replace(/-/g, "");
  const startStr = item.startTime.replace(/:/g, "").slice(0, 4) + "00";
  const endStr = item.endTime.replace(/:/g, "").slice(0, 4) + "00";
  const title = encodeURIComponent(item.sub ? `${item.label} - ${item.sub}` : item.label);
  const location = item.sub ? encodeURIComponent(item.sub) : "";
  const details = encodeURIComponent(`${item.groupName} · ${item.label}`);
  // Use local timezone format
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${dateStr}T${startStr}/${dateStr}T${endStr}&details=${details}&location=${location}`;
}

const MyOverview = ({ groupIds, groupNames, onScheduleAdded, onSelectProject }: {groupIds: string[];groupNames: Record<string, string>;onScheduleAdded?: () => void;onSelectProject?: (projectId: string) => void;}) => {
  const { user } = useAuth();
  const [items, setItems] = useState<UpcomingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [weekOffset, setWeekOffset] = useState(0);
  const [calMode, setCalMode] = useState<"weekly" | "monthly">("weekly");
  const switchCalMode = (mode: "weekly" | "monthly") => {
    setCalMode(mode);
    setShowList(mode === "weekly");
  };
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [showList, setShowList] = useState(true);
  const [scheduleDialogDate, setScheduleDialogDate] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [expandedDate, setExpandedDate] = useState<string | null>(null);
  const [addingMode, setAddingMode] = useState(false);

  useEffect(() => {
    if (!user || groupIds.length === 0) {
      setLoading(false);
      return;
    }

    const fetchAll = async () => {
      const results: UpcomingItem[] = [];

      const { data: myAssignments } = await supabase.
      from("assignments").
      select("time_slot_id, reason").
      eq("user_id", user.id);

      if (myAssignments && myAssignments.length > 0) {
        const slotIds = myAssignments.map((a) => a.time_slot_id);
        const reasonMap = new Map(myAssignments.map((a) => [a.time_slot_id, a.reason]));
        const { data: slots } = await supabase.
        from("time_slots").
        select("id, date, start_time, end_time, tag, project_id").
        in("id", slotIds).
        order("date").
        order("start_time");

        if (slots && slots.length > 0) {
          const projectIds = [...new Set(slots.map((s) => s.project_id))];
          const { data: projects } = await supabase.
          from("projects").
          select("id, name, group_id").
          in("id", projectIds);

          const projMap = new Map(projects?.map((p) => [p.id, p]) || []);

          slots.forEach((s) => {
            const proj = projMap.get(s.project_id);
            if (!proj) return;
            const reason = reasonMap.get(s.id);
            const memoText = getUserMemo(reason);
            results.push({
              id: `a-${s.id}`,
              type: "assignment",
              date: s.date,
              startTime: s.start_time,
              endTime: s.end_time,
              label: proj.name,
              sub: s.tag,
              memo: memoText,
              groupName: groupNames[proj.group_id] || "",
              projectId: s.project_id,
              groupId: proj.group_id
            });
          });
        }
      }

      const { data: events } = await supabase.
      from("group_events").
      select("id, title, date, start_time, end_time, location, group_id, category").
      in("group_id", groupIds).
      order("date").
      order("start_time");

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
          groupId: e.group_id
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
  }, [user, groupIds, groupNames, refreshKey]);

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

  // Items for the current view's date range
  const viewDateSet = useMemo(() => {
    if (calMode === "weekly") return new Set(weekDates);
    const monthDateStrs = monthDays.filter((d) => isSameMonth(d, currentMonth)).map((d) => format(d, "yyyy-MM-dd"));
    return new Set(monthDateStrs);
  }, [calMode, weekDates, monthDays, currentMonth]);

  const viewItems = useMemo(
    () => items.filter((i) => viewDateSet.has(i.date)),
    [items, viewDateSet]
  );

  // Group view items by date for the list
  const itemsByDate = useMemo(() => {
    const map = new Map<string, UpcomingItem[]>();
    viewItems.forEach((item) => {
      const list = map.get(item.date) || [];
      list.push(item);
      map.set(item.date, list);
    });
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [viewItems]);

  if (loading) return null;
  if (items.length === 0) return null;

  return (
    <Card className="p-4 border mb-8">
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <CalendarCheck className="text-primary w-[17px] h-[17px]" />
        <h3 className="font-semibold text-foreground mr-auto text-base">내 일정</h3>
        <Button
          size="sm"
          variant={addingMode ? "default" : "outline"}
          className="gap-1 text-xs h-7"
          onClick={() => setAddingMode((v) => !v)}>
          <Plus className="h-3 w-3" /> 일정 추가
        </Button>
        <div className="flex items-center bg-muted/50 rounded-md p-0.5">
          <button
            onClick={() => switchCalMode("weekly")}
            className={cn(
              "text-[11px] font-medium px-2.5 py-1 rounded transition-colors",
              calMode === "weekly" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            )}>
            주간</button>
          <button
            onClick={() => switchCalMode("monthly")}
            className={cn(
              "text-[11px] font-medium px-2.5 py-1 rounded transition-colors",
              calMode === "monthly" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            )}>
            월간</button>
        </div>
      </div>

      {addingMode &&
      <div className="mb-3 px-3 py-2 rounded-lg bg-primary/5 border border-primary/20 text-xs text-primary font-medium">
        📅 추가할 날짜를 클릭하세요
      </div>
      }

      {/* Navigation */}
      {calMode === "weekly" ?
      <div className="flex items-center justify-between mb-3">
          <Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => setWeekOffset((w) => w - 1)}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="font-semibold text-foreground text-sm">
            {formatDateShort(weekDates[0])} ~ {formatDateShort(weekDates[6])}
          </span>
          <Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => setWeekOffset((w) => w + 1)}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div> :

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
      }

      {/* Grid */}
      <div className="grid grid-cols-7 gap-1">
        {dayLabels.map((label, i) =>
        <div
          key={label}
          className={cn("text-center text-[11px] font-semibold py-1.5", i >= 5 ? "text-muted-foreground" : "text-foreground")}>
          
            {label}
          </div>
        )}

        {(calMode === "weekly" ? weekDates : monthDays.map((d) => format(d, "yyyy-MM-dd"))).map((date, idx) => {
          const dayItems = items.filter((i) => i.date === date);
          const isToday = date === todayStr;
          const dayNum = parseISO(date).getDate();
          const inMonth = calMode === "monthly" ? isSameMonth(parseISO(date), currentMonth) : true;
          const isExpanded = expandedDate === date;

          return (
            <div
              key={date + idx}
              onClick={() => {
                if (addingMode) {
                  setScheduleDialogDate(date);
                  setAddingMode(false);
                } else {
                  setExpandedDate(isExpanded ? null : date);
                }
              }}
              className={cn(
                "rounded-lg p-1 sm:p-1.5 border text-xs transition-all cursor-pointer hover:border-primary/40",
                calMode === "monthly" ? "min-h-[44px] sm:min-h-[52px]" : "min-h-[48px] sm:min-h-[70px]",
                !inMonth && "opacity-30",
                isExpanded ?
                "bg-primary text-primary-foreground border-primary ring-2 ring-primary/30" :
                isToday ?
                "bg-primary/5 border-primary/30" :
                dayItems.length > 0 ?
                "bg-card border-border/50" :
                "bg-muted/10 border-transparent"
              )}>
              
              <div
                className={cn(
                  "text-[10px] font-semibold mb-0.5",
                  isExpanded ?
                  "text-primary-foreground" :
                  isToday ?
                  "text-primary" :
                  dayItems.length > 0 ?
                  "text-foreground" :
                  "text-muted-foreground/40"
                )}>
                
                {dayNum}
              </div>

              {/* Mobile: compact labels only, no time/location */}
              <div className="sm:hidden">
                {dayItems.map((item) =>
                <div
                  key={item.id}
                  className={cn(
                    "mb-px rounded px-0.5 py-px overflow-hidden whitespace-nowrap",
                    isExpanded ?
                    "bg-primary-foreground/20" :
                    item.type === "assignment" ?
                    "bg-primary/20" :
                    "bg-muted/40"
                  )}>
                  
                    <span className={cn(
                    "text-[8px] font-semibold",
                    isExpanded ?
                    "text-primary-foreground" :
                    item.type === "assignment" ? "text-primary" : "text-muted-foreground"
                  )}>
                      {item.label}
                    </span>
                  </div>
                )}
              </div>

              {/* Desktop: full detail */}
              <div className="hidden sm:block">
                {dayItems.map((item) =>
                <div
                  key={item.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (item.projectId && onSelectProject) {
                      onSelectProject(item.projectId);
                    }
                  }}
                  className={cn(
                    "mb-1.5 rounded-md px-1.5 py-1 overflow-hidden cursor-pointer hover:opacity-80 transition-opacity",
                    item.type === "assignment" ?
                    "bg-primary/15 border border-primary/20" :
                    "bg-muted/30"
                  )}>
                  
                    <div
                    className={cn(
                      "text-xs font-bold overflow-hidden whitespace-nowrap",
                      item.type === "assignment" ? "text-primary" : "text-foreground/80"
                    )}>
                    
                      {item.label}
                    </div>
                    <div
                    className={cn(
                      "text-[11px] font-medium",
                      item.type === "assignment" ? "text-primary/80" : "text-muted-foreground"
                    )}>
                    
                      {formatTime(item.startTime)}-{formatTime(item.endTime)}
                    </div>
                    {item.sub &&
                  <div className="text-[10px] text-foreground/60 flex items-center gap-0.5 font-medium overflow-hidden whitespace-nowrap">
                        <Pin className="h-2.5 w-2.5 shrink-0" />
                        <span>{item.sub}</span>
                      </div>
                  }
                    {item.memo &&
                  <div className="text-[10px] text-foreground/70 font-semibold overflow-hidden whitespace-nowrap">{item.memo}</div>
                  }
                  </div>
                )}
              </div>
            </div>);

        })}
      </div>

      {/* Expanded date detail (both mobile and desktop) */}
      {expandedDate && (() => {
        const dayItems = items.filter((i) => i.date === expandedDate);
        return (
          <div className="mt-3 p-3 rounded-xl bg-secondary/50 border border-border animate-in slide-in-from-top-2 duration-200">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-semibold text-foreground">
                {formatDateShort(expandedDate)}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1 text-xs h-7"
                  onClick={(e) => { e.stopPropagation(); setScheduleDialogDate(expandedDate); }}>
                  <Plus className="h-3 w-3" /> 일정 추가
                </Button>
                <button onClick={() => setExpandedDate(null)} className="text-muted-foreground hover:text-foreground">
                  <span className="text-xs">✕</span>
                </button>
              </div>
            </div>
            {dayItems.length === 0 ?
            <p className="text-xs text-muted-foreground text-center py-3">일정 없음</p> :

            <div className="space-y-2">
                {dayItems.map((item) =>
              <div
                key={item.id}
                onClick={() => {
                  if (item.projectId && onSelectProject) {
                    onSelectProject(item.projectId);
                  }
                }}
                className={cn(
                  "flex items-center gap-2 rounded-lg px-3 py-2 text-xs cursor-pointer hover:opacity-80 transition-opacity",
                  item.type === "assignment" ?
                  "bg-primary/8 border border-primary/20" :
                  "bg-muted/20 border border-border/50"
                )}>
                
                    <div className={cn("w-1 h-8 rounded-full shrink-0", item.type === "assignment" ? "bg-primary" : "bg-muted-foreground/40")} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-foreground">{item.label}</span>
                        <span className="text-[10px] text-muted-foreground shrink-0">
                          {formatTime(item.startTime)}-{formatTime(item.endTime)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        {item.sub &&
                    <span className="text-[10px] text-muted-foreground flex items-center gap-0.5">
                            <Pin className="h-2.5 w-2.5 shrink-0" />{item.sub}
                          </span>
                    }
                        {item.memo &&
                    <span className="text-[10px] text-foreground/70 font-medium">{item.memo}</span>
                    }
                        <span className="text-[10px] text-muted-foreground/60">{item.groupName}</span>
                      </div>
                    </div>
                    <a
                  href={buildGoogleCalendarUrl(item)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 p-1 rounded-md hover:bg-muted/50 text-muted-foreground hover:text-foreground">
                  
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
              )}
              </div>
            }
          </div>);

      })()}

      {/* Add button (when no date expanded) */}
      {!expandedDate &&
      <div className="flex justify-end mt-3">
        <Button
          size="sm"
          variant="outline"
          className="gap-1.5 text-xs"
          onClick={() => setScheduleDialogDate(format(new Date(), "yyyy-MM-dd"))}>
          <Plus className="h-3.5 w-3.5" /> 일정 추가
        </Button>
      </div>
      }

      {/* Schedule List */}
      {viewItems.length > 0 &&
      <div className="mt-4 pt-3 border-t border-border space-y-2">
          <button
          onClick={() => setShowList((v) => !v)}
          className="flex items-center justify-between w-full group">
          
            <span className="font-semibold text-foreground text-sm">
              {calMode === "weekly" ? "이번 주" : format(currentMonth, "M월", { locale: ko })} 일정 목록
            </span>
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-muted-foreground">{viewItems.length}건</span>
              <ChevronRight className={cn("h-3.5 w-3.5 text-muted-foreground transition-transform", showList && "rotate-90")} />
            </div>
          </button>
          {showList && itemsByDate.map(([date, dateItems]) =>
        <div key={date}>
              <div className="text-[11px] font-semibold text-muted-foreground mb-1">
                {formatDateShort(date)}
              </div>
              <div className="space-y-1">
                {dateItems.map((item) =>
            <div
              key={item.id}
              className={cn(
                "flex items-center gap-2 rounded-lg px-3 py-2 text-xs",
                item.type === "assignment" ?
                "bg-primary/5 border border-primary/15" :
                "bg-muted/20 border border-border/50"
              )}>
              
                    <div
                className={cn(
                  "w-1 h-8 rounded-full shrink-0",
                  item.type === "assignment" ? "bg-primary" : "bg-muted-foreground/40"
                )} />
              
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className={cn(
                    "font-semibold truncate",
                    item.type === "assignment" ? "text-foreground" : "text-foreground"
                  )}>
                          {item.label}
                        </span>
                        <span className="text-[10px] text-muted-foreground shrink-0">
                          {formatTime(item.startTime)}-{formatTime(item.endTime)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        {item.sub &&
                  <span className="text-[10px] text-muted-foreground flex items-center gap-0.5">
                            <Pin className="h-2.5 w-2.5 shrink-0" />{item.sub}
                          </span>
                  }
                        {item.memo &&
                  <span className="text-[10px] text-foreground/70 font-medium">{item.memo}</span>
                  }
                        <span className="text-[10px] text-muted-foreground/60">{item.groupName}</span>
                      </div>
                    </div>
                    <a
                href={buildGoogleCalendarUrl(item)}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 p-1.5 rounded-md hover:bg-muted/50 transition-colors text-muted-foreground hover:text-foreground"
                title="Google 캘린더에 추가">
                
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
            )}
              </div>
            </div>
        )}
        </div>
      }

      {scheduleDialogDate &&
      <AddPersonalScheduleDialog
        open={!!scheduleDialogDate}
        onOpenChange={(open) => {if (!open) setScheduleDialogDate(null);}}
        date={scheduleDialogDate}
        groups={groupIds.map((id) => ({ id, name: groupNames[id] || "" }))}
        onAdded={() => {setRefreshKey((k) => k + 1);onScheduleAdded?.();}} />

      }
    </Card>);

};

export default MyOverview;