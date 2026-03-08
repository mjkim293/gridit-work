import { useState, useEffect, useMemo } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { format, parseISO } from "date-fns";
import { ko } from "date-fns/locale";
import { Users, Check, Crown, ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";

interface MeetingResultViewProps {
  projectId: string;
  groupId: string;
}

interface SlotResult {
  slotId: string;
  date: string;
  startTime: string;
  endTime: string;
  tag: string | null;
  availableMembers: { userId: string; name: string; status: string }[];
  totalMembers: number;
}

const MeetingResultView = ({ projectId, groupId }: MeetingResultViewProps) => {
  const { user } = useAuth();
  const [results, setResults] = useState<SlotResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedSlot, setExpandedSlot] = useState<string | null>(null);

  useEffect(() => {
    const fetch = async () => {
      try {
        // Fetch slots
        const { data: slots } = await supabase
          .from("time_slots")
          .select("id, date, start_time, end_time, tag")
          .eq("project_id", projectId)
          .order("date")
          .order("start_time");

        if (!slots || slots.length === 0) { setLoading(false); return; }

        // Fetch availability
        const slotIds = slots.map((s) => s.id);
        const { data: avail } = await supabase
          .from("availability")
          .select("time_slot_id, user_id, status")
          .in("time_slot_id", slotIds);

        // Fetch project members
        const { data: pmData } = await supabase
          .from("project_members")
          .select("user_id")
          .eq("project_id", projectId);
        const memberIds = (pmData || []).map((m) => m.user_id);
        const totalMembers = memberIds.length;

        // Fetch profiles
        const { data: gmData } = await supabase
          .from("group_members")
          .select("user_id, display_name")
          .eq("group_id", groupId);
        const { data: profileData } = await supabase
          .from("profiles")
          .select("user_id, display_name")
          .in("user_id", memberIds);

        const nameMap = new Map<string, string>();
        (profileData || []).forEach((p) => nameMap.set(p.user_id, p.display_name || "이름 없음"));
        (gmData || []).forEach((g) => { if (g.display_name) nameMap.set(g.user_id, g.display_name); });

        const slotResults: SlotResult[] = slots.map((slot) => {
          const slotAvail = (avail || []).filter(
            (a) => a.time_slot_id === slot.id && (a.status === "가능" || a.status === "선호")
          );
          return {
            slotId: slot.id,
            date: slot.date,
            startTime: slot.start_time,
            endTime: slot.end_time,
            tag: slot.tag,
            availableMembers: slotAvail.map((a) => ({
              userId: a.user_id,
              name: nameMap.get(a.user_id) || "이름 없음",
              status: a.status,
            })),
            totalMembers,
          };
        });

        // Sort by most available members first
        slotResults.sort((a, b) => b.availableMembers.length - a.availableMembers.length);
        setResults(slotResults);
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };
    fetch();
  }, [projectId, groupId]);

  const maxAvail = useMemo(() => Math.max(...results.map((r) => r.availableMembers.length), 0), [results]);

  if (loading) return <div className="text-center py-4 text-sm text-muted-foreground">결과 로딩 중...</div>;
  if (results.length === 0) return null;

  const formatTime = (t: string) => t.slice(0, 5);

  // Group who hasn't responded
  const allMemberIds = results[0] ? new Set(Array.from({ length: results[0].totalMembers })) : new Set();

  return (
    <Card className="p-4 border">
      <div className="flex items-center gap-2 mb-4">
        <Users className="h-4 w-4 text-primary" />
        <h3 className="text-sm font-semibold text-foreground">가능 시간 결과</h3>
        <Badge variant="outline" className="text-xs ml-auto">
          {results.length}개 슬롯
        </Badge>
      </div>

      <div className="space-y-2">
        {results.map((slot, idx) => {
          const ratio = slot.totalMembers > 0 ? slot.availableMembers.length / slot.totalMembers : 0;
          const isAll = slot.availableMembers.length === slot.totalMembers && slot.totalMembers > 0;
          const isBest = slot.availableMembers.length === maxAvail && maxAvail > 0;
          const isExpanded = expandedSlot === slot.slotId;

          return (
            <button
              key={slot.slotId}
              onClick={() => setExpandedSlot(isExpanded ? null : slot.slotId)}
              className={cn(
                "w-full text-left rounded-xl border p-3 transition-all",
                isAll
                  ? "bg-primary/10 border-primary/30"
                  : isBest
                  ? "bg-primary/5 border-primary/20"
                  : "bg-card border-border/50 hover:border-border"
              )}
            >
              <div className="flex items-center gap-3">
                {/* Rank / crown */}
                <div className="shrink-0 w-8 text-center">
                  {isBest ? (
                    <Crown className="h-4 w-4 text-primary mx-auto" />
                  ) : (
                    <span className="text-xs text-muted-foreground font-medium">{idx + 1}</span>
                  )}
                </div>

                {/* Slot info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-foreground whitespace-nowrap">
                      {format(parseISO(slot.date), "M/d (EEE)", { locale: ko })}
                    </span>
                    <span className="text-xs text-muted-foreground whitespace-nowrap">
                      {formatTime(slot.startTime)} - {formatTime(slot.endTime)}
                    </span>
                    {slot.tag && (
                      <span className="text-[10px] sm:text-xs text-primary font-medium">{slot.tag}</span>
                    )}
                  </div>
                </div>

                {/* Count + bar */}
                <div className="shrink-0 flex items-center gap-2">
                  <div className="w-16 h-2 rounded-full bg-muted/30 overflow-hidden">
                    <div
                      className={cn("h-full rounded-full transition-all", isAll ? "bg-primary" : "bg-primary/60")}
                      style={{ width: `${ratio * 100}%` }}
                    />
                  </div>
                  <span className={cn(
                    "text-xs font-bold whitespace-nowrap",
                    isAll ? "text-primary" : "text-foreground"
                  )}>
                    {slot.availableMembers.length}/{slot.totalMembers}
                  </span>
                  {isExpanded ? <ChevronUp className="h-3.5 w-3.5 text-muted-foreground" /> : <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />}
                </div>
              </div>

              {/* Expanded: member list */}
              {isExpanded && (
                <div className="mt-3 pt-3 border-t border-border/30">
                  <div className="flex flex-wrap gap-1.5">
                    {slot.availableMembers.map((m) => (
                      <span
                        key={m.userId}
                        className={cn(
                          "inline-flex items-center gap-1 text-[11px] sm:text-xs px-2 py-1 rounded-md font-medium",
                          m.status === "선호"
                            ? "bg-primary text-primary-foreground"
                            : "bg-primary/15 text-primary"
                        )}
                      >
                        <Check className="h-2.5 w-2.5" />
                        {m.name}
                        {m.status === "선호" && <span className="text-[9px] sm:text-[11px] opacity-80">선호</span>}
                      </span>
                    ))}
                  </div>
                  {slot.availableMembers.length < slot.totalMembers && (
                    <p className="text-[10px] sm:text-xs text-muted-foreground mt-2">
                      미응답/불가: {slot.totalMembers - slot.availableMembers.length}명
                    </p>
                  )}
                </div>
              )}
            </button>
          );
        })}
      </div>
    </Card>
  );
};

export default MeetingResultView;
