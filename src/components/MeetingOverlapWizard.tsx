import { useState, useEffect, useMemo } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { format, parseISO } from "date-fns";
import { ko } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { Sparkles, Clock, Users, ChevronDown, ChevronUp, Check } from "lucide-react";

interface MeetingOverlapWizardProps {
  projectId: string;
  groupId: string;
}

interface AvailRow {
  user_id: string;
  date: string;
  start_time: string;
}

interface MemberProfile {
  user_id: string;
  display_name: string;
}

interface CandidateSlot {
  date: string;
  startTime: string;
  endTime: string;
  availableMembers: string[];
  totalMembers: number;
}

const MeetingOverlapWizard = ({ projectId, groupId }: MeetingOverlapWizardProps) => {
  const [availability, setAvailability] = useState<AvailRow[]>([]);
  const [members, setMembers] = useState<MemberProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null);
  const [minDuration, setMinDuration] = useState(60); // minutes

  useEffect(() => {
    const fetch = async () => {
      // Get project members
      const { data: pm } = await supabase.
      from("project_members").
      select("user_id, display_name").
      eq("project_id", projectId);
      const memberIds = (pm || []).map((m: any) => m.user_id);

      if (memberIds.length === 0) {
        setLoading(false);
        return;
      }

      // Get profiles
      const { data: gmData } = await supabase.
      from("group_members").
      select("user_id, display_name").
      eq("group_id", groupId).
      in("user_id", memberIds);
      const { data: profData } = await supabase.
      from("profiles").
      select("user_id, display_name").
      in("user_id", memberIds);

      const profiles: MemberProfile[] = memberIds.map((uid) => {
        const pmName = (pm as any[] || []).find((p: any) => p.user_id === uid)?.display_name;
        return {
          user_id: uid,
          display_name:
          pmName ||
          gmData?.find((g) => g.user_id === uid)?.display_name ||
          profData?.find((p) => p.user_id === uid)?.display_name ||
          "이름 없음"
        };
      });
      setMembers(profiles);

      // Get availability
      const { data: avail } = await supabase.
      from("meeting_availability").
      select("user_id, date, start_time").
      eq("project_id", projectId);
      setAvailability(avail || []);
      setLoading(false);
    };
    fetch();
  }, [projectId, groupId]);

  // Find overlapping time blocks
  const candidates = useMemo(() => {
    if (members.length === 0 || availability.length === 0) return [];

    const slotsNeeded = minDuration / 30;
    const memberIds = members.map((m) => m.user_id);

    // Group availability by date+time → set of user_ids
    const timeMap = new Map<string, Set<string>>();
    availability.forEach((a) => {
      const key = `${a.date}|${a.start_time}`;
      if (!timeMap.has(key)) timeMap.set(key, new Set());
      timeMap.get(key)!.add(a.user_id);
    });

    // Get all unique dates and sort times
    const dateTimesMap = new Map<string, string[]>();
    availability.forEach((a) => {
      if (!dateTimesMap.has(a.date)) dateTimesMap.set(a.date, []);
      const times = dateTimesMap.get(a.date)!;
      if (!times.includes(a.start_time)) times.push(a.start_time);
    });

    const results: CandidateSlot[] = [];

    dateTimesMap.forEach((times, date) => {
      times.sort();

      // Sliding window to find consecutive slots where users overlap
      for (let i = 0; i <= times.length - slotsNeeded; i++) {
        // Check if slots are consecutive (30-min apart)
        let consecutive = true;
        for (let j = 1; j < slotsNeeded; j++) {
          const [h1, m1] = times[i + j - 1].split(":").map(Number);
          const [h2, m2] = times[i + j].split(":").map(Number);
          if (h2 * 60 + m2 - (h1 * 60 + m1) !== 30) {
            consecutive = false;
            break;
          }
        }
        if (!consecutive) continue;

        // Find users available in ALL slots of this window
        let commonUsers = new Set(memberIds);
        for (let j = 0; j < slotsNeeded; j++) {
          const key = `${date}|${times[i + j]}`;
          const usersHere = timeMap.get(key) || new Set();
          commonUsers = new Set([...commonUsers].filter((u) => usersHere.has(u)));
        }

        if (commonUsers.size >= 2) {
          // Calculate end time
          const [h, m] = times[i + slotsNeeded - 1].split(":").map(Number);
          const endMin = h * 60 + m + 30;
          const endTime = `${String(Math.floor(endMin / 60)).padStart(2, "0")}:${String(endMin % 60).padStart(2, "0")}`;

          const sortedAvailable = [...commonUsers].sort((a, b) => {
            const na = profiles.find((p) => p.user_id === a)?.display_name || "";
            const nb = profiles.find((p) => p.user_id === b)?.display_name || "";
            return na.localeCompare(nb, "ko");
          });
          results.push({
            date,
            startTime: times[i],
            endTime,
            availableMembers: sortedAvailable,

            totalMembers: memberIds.length
          });
        }
      }
    });

    // Sort by most available members, then by date
    results.sort((a, b) => {
      if (b.availableMembers.length !== a.availableMembers.length)
      return b.availableMembers.length - a.availableMembers.length;
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return a.startTime.localeCompare(b.startTime);
    });

    return results;
  }, [availability, members, minDuration]);

  const respondedCount = useMemo(() => {
    return new Set(availability.map((a) => a.user_id)).size;
  }, [availability]);

  if (loading) return null;

  const getMemberName = (uid: string) => members.find((m) => m.user_id === uid)?.display_name || "이름 없음";

  return (
    <Card className="p-4 border">
      <div className="flex items-center gap-2 mb-4">
        <Sparkles className="text-primary w-[17px] h-[17px]" />
        <h4 className="font-semibold text-foreground text-base">겹치는 시간 찾기</h4>
        <span className="text-[10px] text-muted-foreground ml-auto sm:text-sm">
          {respondedCount}/{members.length}명 응답
        </span>
      </div>

      {/* Duration filter */}
      <div className="flex items-center gap-2 mb-4">
        <span className="text-muted-foreground text-sm">최소 시간:</span>
        {[30, 60, 90, 120, 150, 180].map((d) =>
        <button
          key={d}
          onClick={() => setMinDuration(d)}
          className={cn("text-[11px] px-2 py-1 rounded border transition-colors sm:text-sm",

          minDuration === d ?
          "border-primary bg-primary/10 text-primary font-medium" :
          "border-border text-muted-foreground hover:border-primary/30"
          )}>
          
            {d >= 60 ? `${d / 60}시간` : `${d}분`}
          </button>
        )}
      </div>

      {respondedCount === 0 ?
      <div className="text-center py-6 text-muted-foreground text-sm">
          아직 아무도 가용 시간을 입력하지 않았습니다
        </div> :
      candidates.length === 0 ?
      <div className="text-center py-6 text-muted-foreground text-sm">
          {minDuration}분 이상 겹치는 시간이 없습니다. 최소 시간을 줄여보세요.
        </div> :

      <div className="space-y-2 max-h-[400px] overflow-y-auto">
          {candidates.map((c, idx) => {
          const ratio = c.availableMembers.length / c.totalMembers;
          const isAll = ratio === 1;
          const isBest = idx === 0;
          const isExpanded = expandedIdx === idx;

          return (
            <div
              key={`${c.date}-${c.startTime}-${idx}`}
              className={cn(
                "rounded-lg border p-3 transition-all cursor-pointer",
                isAll ?
                "border-primary bg-primary/5" :
                isBest ?
                "border-primary/50 bg-primary/3" :
                "border-border hover:border-primary/30"
              )}
              onClick={() => setExpandedIdx(isExpanded ? null : idx)}>
              
                <div className="flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-foreground">
                        {format(parseISO(c.date), "M/d (EEE)", { locale: ko })}
                      </span>
                      <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        <Clock className="h-3 w-3" />
                        {c.startTime.slice(0, 5)} - {c.endTime.slice(0, 5)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
                        <div
                        className={cn("h-full rounded-full transition-all", isAll ? "bg-primary" : "bg-primary/60")}
                        style={{ width: `${ratio * 100}%` }} />
                      
                      </div>
                      <span className="flex items-center gap-1 text-[11px] sm:text-xs font-medium shrink-0">
                        <Users className="h-3 w-3" />
                        <span className={isAll ? "text-primary" : "text-foreground"}>
                          {c.availableMembers.length}/{c.totalMembers}
                        </span>
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {isAll &&
                  <span className="text-[10px] sm:text-xs px-1.5 py-0.5 rounded bg-primary text-primary-foreground font-medium">
                        전원 가능
                      </span>
                  }
                    {!isAll && isBest &&
                  <span className="text-[10px] sm:text-xs px-1.5 py-0.5 rounded bg-primary/10 text-primary font-medium">
                        최적
                      </span>
                  }
                    {isExpanded ? <ChevronUp className="h-3.5 w-3.5 text-muted-foreground" /> : <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />}
                  </div>
                </div>

                {isExpanded &&
              <div className="mt-3 pt-2 border-t border-border space-y-1.5">
                    <div>
                      <span className="text-[10px] sm:text-xs font-medium text-primary">가능 ({c.availableMembers.length}명)</span>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {c.availableMembers.map((uid) =>
                    <span key={uid} className="text-[10px] sm:text-xs px-1.5 py-0.5 rounded bg-primary/10 text-primary font-medium flex items-center gap-0.5">
                            <Check className="h-2.5 w-2.5" />
                            {getMemberName(uid)}
                          </span>
                    )}
                      </div>
                    </div>
                    {c.availableMembers.length < c.totalMembers &&
                <div>
                        <span className="text-[10px] sm:text-xs font-medium text-muted-foreground">불가</span>
                        <div className="flex flex-wrap gap-1 mt-1">
                          {members.
                    filter((m) => !c.availableMembers.includes(m.user_id)).
                    map((m) =>
                    <span key={m.user_id} className="text-[10px] sm:text-xs px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                                {m.display_name}
                              </span>
                    )}
                        </div>
                      </div>
                }
                  </div>
              }
              </div>);

        })}
        </div>
      }
    </Card>);

};

export default MeetingOverlapWizard;