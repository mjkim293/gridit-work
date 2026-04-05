import { useState, useMemo } from "react";
import { format, startOfWeek, endOfWeek, parseISO, getDay, isBefore, isAfter, isEqual } from "date-fns";
import { ko } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { Wand2, Clock, X } from "lucide-react";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import AssignTaskDialog from "@/components/AssignTaskDialog";

type SortCriteria = "weekly" | "monthly" | "total" | "last_assigned";

interface WeeklyRow {
  user_id: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
}

interface BlockedRow {
  user_id: string;
  start_date: string;
  end_date: string;
  start_time: string | null;
  end_time: string | null;
}

interface MemberInfo {
  user_id: string;
  display_name: string;
}

interface CurrentProjectAssignment {
  user_id: string;
  date: string;
  start_time: string;
  end_time: string;
  tag: string | null;
}

interface AssignedSlot {
  user_id: string;
  date: string;
  start_time: string;
  end_time: string;
}

interface LongTermAssignmentWizardProps {
  selectedDate: Date;
  projectId: string;
  members: MemberInfo[];
  weeklyData: WeeklyRow[];
  blockedData: BlockedRow[];
  currentProjectAssignments: CurrentProjectAssignment[];
  assignedSlots: AssignedSlot[];
  onRefresh: () => void;
}

function toDayOfWeek(date: Date): number {
  const d = getDay(date);
  return d === 0 ? 6 : d - 1;
}

function timeToMinutes(t: string): number {
  const [h, m] = t.slice(0, 5).split(":").map(Number);
  return h * 60 + m;
}

function isDateInRange(dateStr: string, startStr: string, endStr: string): boolean {
  const d = parseISO(dateStr);
  const s = parseISO(startStr);
  const e = parseISO(endStr);
  return (isEqual(d, s) || isAfter(d, s)) && (isEqual(d, e) || isBefore(d, e));
}

const LongTermAssignmentWizard = ({
  selectedDate,
  projectId,
  members,
  weeklyData,
  blockedData,
  currentProjectAssignments,
  assignedSlots,
  onRefresh
}: LongTermAssignmentWizardProps) => {
  const [sortCriteria, setSortCriteria] = useState<SortCriteria>("monthly");

  // Assign dialog
  const [assignDialogOpen, setAssignDialogOpen] = useState(false);
  const [assignTarget, setAssignTarget] = useState<{
    userId: string;
    name: string;
    chunks: {start_time: string;end_time: string;}[];
  } | null>(null);

  // Get the current week range
  const weekStart = startOfWeek(selectedDate, { weekStartsOn: 1 });
  const weekEnd = endOfWeek(selectedDate, { weekStartsOn: 1 });
  const weekStartStr = format(weekStart, "yyyy-MM-dd");
  const weekEndStr = format(weekEnd, "yyyy-MM-dd");

  // Get the current month
  const monthStr = format(selectedDate, "yyyy-MM");

  // Calculate assignment counts
  const assignmentStats = useMemo(() => {
    const stats = new Map<string, {weekly: number;monthly: number;total: number;lastDate: string | null;}>();

    members.forEach((m) => {
      stats.set(m.user_id, { weekly: 0, monthly: 0, total: 0, lastDate: null });
    });

    currentProjectAssignments.forEach((a) => {
      const stat = stats.get(a.user_id);
      if (!stat) return;

      stat.total += 1;

      if (a.date.startsWith(monthStr)) {
        stat.monthly += 1;
      }

      if (a.date >= weekStartStr && a.date <= weekEndStr) {
        stat.weekly += 1;
      }

      if (!stat.lastDate || a.date > stat.lastDate) {
        stat.lastDate = a.date;
      }

      stats.set(a.user_id, stat);
    });

    return stats;
  }, [currentProjectAssignments, members, monthStr, weekStartStr, weekEndStr]);

  // Get available members for the selected date
  const getAvailableMembers = useMemo(() => {
    const dow = toDayOfWeek(selectedDate);
    const dateStr = format(selectedDate, "yyyy-MM-dd");

    return members.map((m) => {
      const chunks = weeklyData.filter((w) => w.user_id === m.user_id && w.day_of_week === dow);
      if (chunks.length === 0) return { ...m, available: false, reason: "당일 불가", chunks: [] as WeeklyRow[] };

      const blockedEntries = blockedData.filter(
        (b) => b.user_id === m.user_id && isDateInRange(dateStr, b.start_date, b.end_date)
      );
      const isFullDayBlocked = blockedEntries.some((b) => !b.start_time);
      if (isFullDayBlocked) return { ...m, available: false, reason: "불가 기간", chunks: [] as WeeklyRow[] };

      const userAssignments = [
      ...assignedSlots.filter((a) => a.user_id === m.user_id && a.date === dateStr),
      ...currentProjectAssignments.filter((a) => a.user_id === m.user_id && a.date === dateStr).map((a) => ({ ...a }))];


      if (userAssignments.length > 0) {
        const hasOpenChunk = chunks.some((c) => {
          const cs = timeToMinutes(c.start_time);
          const ce = timeToMinutes(c.end_time);
          return !userAssignments.some((a) => {
            const as_ = timeToMinutes(a.start_time);
            const ae = timeToMinutes(a.end_time);
            return as_ <= cs && ae >= ce;
          });
        });
        if (!hasOpenChunk) return { ...m, available: false, reason: "다른 배정", chunks };
        return { ...m, available: true, reason: "일부 배정", chunks };
      }

      if (blockedEntries.length > 0 && blockedEntries.every((b) => b.start_time)) {
        return { ...m, available: true, reason: "일부 불가", chunks };
      }

      return { ...m, available: true, reason: "가능", chunks };
    });
  }, [selectedDate, members, weeklyData, blockedData, assignedSlots, currentProjectAssignments]);

  // Sort members based on criteria
  const sortedMembers = useMemo(() => {
    const available = getAvailableMembers.filter((r) => r.available);

    return available.sort((a, b) => {
      const statA = assignmentStats.get(a.user_id);
      const statB = assignmentStats.get(b.user_id);

      if (!statA || !statB) return 0;

      switch (sortCriteria) {
        case "weekly":
          if (statA.weekly !== statB.weekly) return statA.weekly - statB.weekly;
          break;
        case "monthly":
          if (statA.monthly !== statB.monthly) return statA.monthly - statB.monthly;
          break;
        case "total":
          if (statA.total !== statB.total) return statA.total - statB.total;
          break;
        case "last_assigned":
          // null (never assigned) comes first
          if (!statA.lastDate && statB.lastDate) return -1;
          if (statA.lastDate && !statB.lastDate) return 1;
          if (statA.lastDate && statB.lastDate) {
            if (statA.lastDate !== statB.lastDate) return statA.lastDate.localeCompare(statB.lastDate);
          }
          break;
      }

      return (a.display_name || "").localeCompare(b.display_name || "", "ko");
    });
  }, [getAvailableMembers, assignmentStats, sortCriteria]);

  const unavailableMembers = useMemo(() => {
    return getAvailableMembers.filter((r) => !r.available);
  }, [getAvailableMembers]);

  const getCriteriaLabel = () => {
    switch (sortCriteria) {
      case "weekly":return "이번주 배정 횟수";
      case "monthly":return "이번달 배정 횟수";
      case "total":return "전체 배정 횟수";
      case "last_assigned":return "마지막 배정일";
    }
  };

  const getStatDisplay = (userId: string) => {
    const stat = assignmentStats.get(userId);
    if (!stat) return "";

    switch (sortCriteria) {
      case "weekly":return `이번주 ${stat.weekly}회`;
      case "monthly":return `이번달 ${stat.monthly}회`;
      case "total":return `전체 ${stat.total}회`;
      case "last_assigned":
        return stat.lastDate ?
        format(parseISO(stat.lastDate), "M/d", { locale: ko }) :
        "배정 없음";
    }
  };

  const getStatValue = (userId: string) => {
    const stat = assignmentStats.get(userId);
    if (!stat) return 0;

    switch (sortCriteria) {
      case "weekly":return stat.weekly;
      case "monthly":return stat.monthly;
      case "total":return stat.total;
      case "last_assigned":return stat.lastDate ? 1 : 0;
    }
  };

  return (
    <div className="space-y-6 pt-5 border-t border-border/30">
      <div className="flex items-center gap-2">
        <Wand2 className="h-4 w-4 text-primary" />
        <h4 className="font-semibold text-foreground text-base">배정 마법사</h4>
      </div>

      {/* Sort criteria radio options */}
      <RadioGroup
        value={sortCriteria}
        onValueChange={(v) => setSortCriteria(v as SortCriteria)}
        className="grid grid-cols-2 gap-x-4 gap-y-4">
        
        <div className="flex items-start space-x-2">
          <RadioGroupItem value="weekly" id="weekly" className="mt-1" />
          <Label htmlFor="weekly" className="cursor-pointer">
            <span className="text-sm font-medium text-foreground">이번주 배정 횟수</span>
            <span className="block text-xs text-muted-foreground">이번 주에 적게 배정된 사람 우선</span>
          </Label>
        </div>
        <div className="flex items-start space-x-2">
          <RadioGroupItem value="monthly" id="monthly" className="mt-1" />
          <Label htmlFor="monthly" className="cursor-pointer">
            <span className="text-sm font-medium text-foreground">이번달 배정 횟수</span>
            <span className="block text-xs text-muted-foreground">이번 달에 적게 배정된 사람 우선</span>
          </Label>
        </div>
        <div className="flex items-start space-x-2">
          <RadioGroupItem value="total" id="total" className="mt-1" />
          <Label htmlFor="total" className="cursor-pointer">
            <span className="text-sm font-medium text-foreground">전체 배정 횟수</span>
            <span className="block text-xs text-muted-foreground">프로젝트 전체에서 적게 배정된 사람 우선</span>
          </Label>
        </div>
        <div className="flex items-start space-x-2">
          <RadioGroupItem value="last_assigned" id="last_assigned" className="mt-1" />
          <Label htmlFor="last_assigned" className="cursor-pointer">
            <span className="text-sm font-medium text-foreground">마지막 배정일</span>
            <span className="block text-xs text-muted-foreground">가장 오래전에 배정된 사람 우선</span>
          </Label>
        </div>
      </RadioGroup>

      {/* Recommendation info */}
      <div className="text-sm text-muted-foreground">
        <span className="font-medium text-primary">{getCriteriaLabel()}</span> 순으로 추천합니다.
      </div>

      {/* Available members sorted */}
      {sortedMembers.length > 0 ?
      <div className="space-y-2.5">
          <p className="font-medium text-muted-foreground text-sm">
            가능한 멤버 ({sortedMembers.length}명)
          </p>
          {sortedMembers.map((m, idx) => {
          const statValue = getStatValue(m.user_id);
          return (
            <button
              key={m.user_id}
              onClick={() => {
                setAssignTarget({
                  userId: m.user_id,
                  name: m.display_name,
                  chunks: m.chunks.map((c) => ({ start_time: c.start_time, end_time: c.end_time }))
                });
                setAssignDialogOpen(true);
              }}
              className={cn(
                "w-full flex items-center gap-3 px-4 py-3.5 rounded-lg border transition-all text-left",
                idx === 0 ? "border-primary bg-primary/5 hover:bg-primary/10" : "border-border hover:border-primary/30 hover:bg-muted/30"
              )}>
              
                <div className="flex items-center justify-center w-6 h-6 rounded-full bg-primary/10 text-primary text-xs font-bold">
                  {idx + 1}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2.5">
                    <span className="font-medium text-foreground">{m.display_name}</span>
                    <span className={cn("text-xs px-1.5 py-0.5 rounded",
                  statValue === 0 ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground"
                  )}>
                      {getStatDisplay(m.user_id)}
                    </span>
                    {idx === 0 &&
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-primary text-primary-foreground font-medium">
                        추천
                      </span>
                  }
                  </div>
                  <div className="text-xs text-muted-foreground mt-1.5 flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {m.chunks.map((c) => `${c.start_time}~${c.end_time}`).join(", ")}
                  </div>
                </div>
                {m.reason !== "가능" &&
              <span className="text-xs text-muted-foreground bg-muted px-1.5 py-0.5 rounded shrink-0">
                    {m.reason}
                  </span>
              }
              </button>);

        })}
        </div> :

      <div className="py-4 text-center text-muted-foreground text-sm">
          해당 날짜에 가능한 멤버가 없습니다
        </div>
      }

      {/* Unavailable members - clickable for assignment */}
      {unavailableMembers.length > 0 &&
      <div className="pt-2">
          <p className="text-xs font-medium text-muted-foreground mb-3 flex items-center gap-1">
            <X className="h-3.5 w-3.5" />
            불가 ({unavailableMembers.length}명) — 클릭하여 배정 가능
          </p>
          <div className="flex flex-wrap gap-2">
            {unavailableMembers.map((m) =>
          <button
            key={m.user_id}
            onClick={() => {
              setAssignTarget({
                userId: m.user_id,
                name: m.display_name,
                chunks: m.chunks.length > 0
                  ? m.chunks.map((c) => ({ start_time: c.start_time, end_time: c.end_time }))
                  : [{ start_time: "09:00", end_time: "18:00" }]
              });
              setAssignDialogOpen(true);
            }}
            className="text-xs text-muted-foreground bg-muted/50 px-2 py-1 rounded hover:bg-muted hover:text-foreground transition-colors cursor-pointer">
                {m.display_name} <span className="text-muted-foreground/60">({m.reason})</span>
              </button>
          )}
          </div>
        </div>
      }

      {/* Assign dialog */}
      {assignTarget &&
      <AssignTaskDialog
        open={assignDialogOpen}
        onOpenChange={setAssignDialogOpen}
        projectId={projectId}
        targetUserId={assignTarget.userId}
        targetUserName={assignTarget.name}
        date={selectedDate}
        availableChunks={assignTarget.chunks}
        onAssigned={onRefresh} />

      }
    </div>);

};

export default LongTermAssignmentWizard;