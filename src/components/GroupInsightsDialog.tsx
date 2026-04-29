import { useState, useEffect, useMemo } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { BarChart3, Clock, AlertTriangle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

interface Props {
  groupId: string;
  groupName: string;
}

interface MemberRow {
  user_id: string;
  display_name: string;
}

interface AssignmentStat {
  user_id: string;
  display_name: string;
  totalMinutes: number;
  slotCount: number;
}

interface ResponseRateRow {
  user_id: string;
  display_name: string;
  responded: number;
  total: number;
}

const minutesBetween = (start: string, end: string) => {
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  return (eh * 60 + em) - (sh * 60 + sm);
};

const fmtDuration = (mins: number) => {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}분`;
  if (m === 0) return `${h}시간`;
  return `${h}시간 ${m}분`;
};

const GroupInsightsDialog = ({ groupId, groupName }: Props) => {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [stats, setStats] = useState<AssignmentStat[]>([]);
  const [responseRates, setResponseRates] = useState<ResponseRateRow[]>([]);

  useEffect(() => {
    if (!open) return;
    const load = async () => {
      setLoading(true);
      try {
        // 1) Members
        const { data: gm } = await supabase
          .from("group_members")
          .select("user_id, display_name")
          .eq("group_id", groupId);
        const memberRows: MemberRow[] = [];
        const userIds = (gm || []).map((m) => m.user_id);
        let profileMap = new Map<string, string>();
        if (userIds.length > 0) {
          const { data: profiles } = await supabase
            .from("profiles")
            .select("user_id, display_name")
            .in("user_id", userIds);
          (profiles || []).forEach((p) => profileMap.set(p.user_id, p.display_name || ""));
        }
        (gm || []).forEach((m) => {
          memberRows.push({
            user_id: m.user_id,
            display_name: m.display_name || profileMap.get(m.user_id) || "이름 없음",
          });
        });
        setMembers(memberRows);

        // 2) All projects in this group
        const { data: projects } = await supabase
          .from("projects")
          .select("id, status, created_at")
          .eq("group_id", groupId);
        const projectIds = (projects || []).map((p) => p.id);

        // 3) Assignment stats: time_slots -> assignments in this group's projects
        const minutesByUser = new Map<string, number>();
        const slotsByUser = new Map<string, number>();
        if (projectIds.length > 0) {
          const { data: slots } = await supabase
            .from("time_slots")
            .select("id, project_id, start_time, end_time")
            .in("project_id", projectIds);
          const slotInfo = new Map<string, { start: string; end: string }>();
          (slots || []).forEach((s) => slotInfo.set(s.id, { start: s.start_time, end: s.end_time }));
          const slotIds = (slots || []).map((s) => s.id);
          if (slotIds.length > 0) {
            const { data: asg } = await supabase
              .from("assignments")
              .select("user_id, time_slot_id")
              .in("time_slot_id", slotIds);
            (asg || []).forEach((a) => {
              const info = slotInfo.get(a.time_slot_id);
              if (!info) return;
              const mins = minutesBetween(info.start, info.end);
              minutesByUser.set(a.user_id, (minutesByUser.get(a.user_id) || 0) + mins);
              slotsByUser.set(a.user_id, (slotsByUser.get(a.user_id) || 0) + 1);
            });
          }
        }

        const statRows: AssignmentStat[] = memberRows.map((m) => ({
          user_id: m.user_id,
          display_name: m.display_name,
          totalMinutes: minutesByUser.get(m.user_id) || 0,
          slotCount: slotsByUser.get(m.user_id) || 0,
        })).sort((a, b) => b.totalMinutes - a.totalMinutes);
        setStats(statRows);

        // 4) Response rate over recent projects (last 10 with status != "수집 중" => completed/배정 중)
        // Responded if user has availability/meeting_availability/weekly_availability in that project
        const recentProjects = (projects || [])
          .sort((a: any, b: any) => (b.created_at > a.created_at ? 1 : -1))
          .slice(0, 10);

        const rateMap = new Map<string, { responded: number; total: number }>();
        memberRows.forEach((m) => rateMap.set(m.user_id, { responded: 0, total: 0 }));

        for (const proj of recentProjects) {
          const respondedSet = new Set<string>();

          // availability via time_slots
          const { data: ts } = await supabase
            .from("time_slots").select("id").eq("project_id", proj.id);
          const sIds = (ts || []).map((s) => s.id);
          if (sIds.length > 0) {
            const { data: av } = await supabase
              .from("availability").select("user_id").in("time_slot_id", sIds);
            (av || []).forEach((a) => respondedSet.add(a.user_id));
          }
          const { data: ma } = await supabase
            .from("meeting_availability").select("user_id").eq("project_id", proj.id);
          (ma || []).forEach((a) => respondedSet.add(a.user_id));
          const { data: wa } = await supabase
            .from("weekly_availability").select("user_id").eq("project_id", proj.id);
          (wa || []).forEach((a) => respondedSet.add(a.user_id));

          memberRows.forEach((m) => {
            const r = rateMap.get(m.user_id)!;
            r.total += 1;
            if (respondedSet.has(m.user_id)) r.responded += 1;
          });
        }

        const rateRows: ResponseRateRow[] = memberRows.map((m) => ({
          user_id: m.user_id,
          display_name: m.display_name,
          ...rateMap.get(m.user_id)!,
        })).sort((a, b) => {
          const ar = a.total === 0 ? 1 : a.responded / a.total;
          const br = b.total === 0 ? 1 : b.responded / b.total;
          return ar - br;
        });
        setResponseRates(rateRows);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [open, groupId]);

  const maxMinutes = useMemo(() => Math.max(1, ...stats.map((s) => s.totalMinutes)), [stats]);

  const lowResponders = responseRates.filter((r) => r.total >= 3 && r.responded / r.total < 0.5);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="ghost" className="gap-1 text-xs text-muted-foreground px-2" title="그룹 인사이트">
          <BarChart3 className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">인사이트</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5" />
            {groupName} 인사이트
          </DialogTitle>
        </DialogHeader>

        {loading ? (
          <div className="py-12 text-center text-muted-foreground text-sm">불러오는 중...</div>
        ) : (
          <div className="space-y-6">
            {/* Low responders alert */}
            {lowResponders.length > 0 && (
              <section className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
                <div className="flex items-center gap-2 mb-2">
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                  <h3 className="text-sm font-semibold text-foreground">응답률 50% 미만 멤버</h3>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {lowResponders.map((r) => (
                    <span key={r.user_id} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-background border border-amber-500/30 text-xs">
                      <span className="font-medium">{r.display_name}</span>
                      <span className="text-amber-700 dark:text-amber-400 tabular-nums">
                        {r.responded}/{r.total}
                      </span>
                    </span>
                  ))}
                </div>
              </section>
            )}

            {/* Cumulative assignment time */}
            <section>
              <div className="flex items-center gap-2 mb-3">
                <Clock className="h-4 w-4 text-primary" />
                <h3 className="text-sm font-semibold text-foreground">멤버별 누적 배정 시간</h3>
              </div>
              {stats.length === 0 ? (
                <p className="text-sm text-muted-foreground">데이터가 없습니다.</p>
              ) : (
                <div className="space-y-2">
                  {stats.map((s) => (
                    <div key={s.user_id} className="flex items-center gap-3">
                      <span className="text-xs font-medium w-24 truncate shrink-0">{s.display_name}</span>
                      <div className="flex-1 h-5 bg-muted rounded-md overflow-hidden relative">
                        <div
                          className="h-full bg-primary/80 transition-all"
                          style={{ width: `${(s.totalMinutes / maxMinutes) * 100}%` }}
                        />
                        <span className="absolute inset-0 flex items-center px-2 text-[10px] font-medium tabular-nums">
                          {fmtDuration(s.totalMinutes)} · {s.slotCount}슬롯
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Response rate */}
            <section>
              <div className="flex items-center gap-2 mb-3">
                <BarChart3 className="h-4 w-4 text-primary" />
                <h3 className="text-sm font-semibold text-foreground">최근 10개 프로젝트 응답률</h3>
              </div>
              {responseRates.length === 0 ? (
                <p className="text-sm text-muted-foreground">데이터가 없습니다.</p>
              ) : (
                <div className="space-y-1.5">
                  {responseRates.map((r) => {
                    const rate = r.total === 0 ? 0 : (r.responded / r.total) * 100;
                    const color = rate >= 80 ? "bg-emerald-500" : rate >= 50 ? "bg-amber-500" : "bg-destructive";
                    return (
                      <div key={r.user_id} className="flex items-center gap-3">
                        <span className="text-xs font-medium w-24 truncate shrink-0">{r.display_name}</span>
                        <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden">
                          <div className={`h-full ${color} transition-all`} style={{ width: `${rate}%` }} />
                        </div>
                        <span className="text-[10px] tabular-nums text-muted-foreground w-16 text-right">
                          {r.responded}/{r.total} · {Math.round(rate)}%
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default GroupInsightsDialog;
