import { useState, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { format, parseISO } from "date-fns";
import { ko } from "date-fns/locale";
import { Wand2, Save, RotateCcw, X, Plus, BarChart3 } from "lucide-react";
import {
  autoAssign,
  computeStats,
  type SlotInfo,
  type AvailEntry,
  type MemberInfo,
  type Assignment,
} from "@/lib/autoAssign";

interface AssignmentEditorProps {
  slots: SlotInfo[];
  availability: AvailEntry[];
  members: MemberInfo[];
  projectId: string;
  onSaved: () => void;
}

const AssignmentEditor = ({
  slots,
  availability,
  members,
  projectId,
  onSaved,
}: AssignmentEditorProps) => {
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [hasRun, setHasRun] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showStats, setShowStats] = useState(false);
  // For adding member to a slot
  const [addingSlot, setAddingSlot] = useState<string | null>(null);

  const dates = useMemo(() => {
    return [...new Set(slots.map((s) => s.date))].sort();
  }, [slots]);

  const allTimes = useMemo(() => {
    return [...new Set(slots.map((s) => `${s.start_time}|${s.end_time}`))].sort();
  }, [slots]);

  const stats = useMemo(() => computeStats(assignments, members), [assignments, members]);

  const handleAutoAssign = () => {
    const result = autoAssign(slots, availability, members);
    setAssignments(result);
    setHasRun(true);
    toast({ title: `자동 배정 완료`, description: `${result.length}건 배정됨` });
  };

  const handleReset = () => {
    setAssignments([]);
    setHasRun(false);
  };

  const removeAssignment = (slotId: string, userId: string) => {
    setAssignments((prev) =>
      prev.filter((a) => !(a.time_slot_id === slotId && a.user_id === userId))
    );
  };

  const addAssignment = (slotId: string, userId: string) => {
    const member = members.find((m) => m.user_id === userId);
    setAssignments((prev) => [
      ...prev,
      {
        time_slot_id: slotId,
        user_id: userId,
        reason: "수동 배정",
      },
    ]);
    setAddingSlot(null);
  };

  const getSlotAssignments = (slotId: string) =>
    assignments.filter((a) => a.time_slot_id === slotId);

  // Members available for a slot but not yet assigned
  const getUnassignedAvailable = (slotId: string) => {
    const assigned = new Set(getSlotAssignments(slotId).map((a) => a.user_id));
    const available = availability.filter(
      (a) => a.time_slot_id === slotId && a.status !== "불가"
    );
    return available
      .filter((a) => !assigned.has(a.user_id))
      .map((a) => {
        const m = members.find((m) => m.user_id === a.user_id);
        return { user_id: a.user_id, display_name: m?.display_name || "?", status: a.status };
      });
  };

  const handleSave = async () => {
    if (assignments.length === 0) return;
    setSaving(true);
    try {
      // Delete existing assignments for this project's slots
      const slotIds = slots.map((s) => s.id);
      await supabase.from("assignments").delete().in("time_slot_id", slotIds);

      // Insert new assignments
      const rows = assignments.map((a) => ({
        time_slot_id: a.time_slot_id,
        user_id: a.user_id,
        reason: a.reason,
        assigned_by: "auto",
      }));

      const { error } = await supabase.from("assignments").insert(rows);
      if (error) throw error;

      // Update project status
      await supabase
        .from("projects")
        .update({ status: "배정 완료" })
        .eq("id", projectId);

      toast({ title: "배정 저장 완료", description: `${assignments.length}건이 저장되었습니다` });
      onSaved();
    } catch (e: any) {
      toast({ title: "저장 오류", description: e.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const formatDate = (d: string) => {
    try {
      return format(parseISO(d), "M/d (EEE)", { locale: ko });
    } catch {
      return d;
    }
  };
  const formatTime = (t: string) => t.slice(0, 5);

  return (
    <Card className="border p-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-semibold text-foreground text-sm flex items-center gap-2">
          <Wand2 className="h-4 w-4 text-primary" /> 배정 관리
        </h3>
        <div className="flex gap-2">
          {hasRun && (
            <>
              <Button
                size="sm"
                variant="ghost"
                className="text-xs gap-1"
                onClick={() => setShowStats(!showStats)}
              >
                <BarChart3 className="h-3.5 w-3.5" /> 통계
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="text-xs gap-1"
                onClick={handleReset}
              >
                <RotateCcw className="h-3.5 w-3.5" /> 초기화
              </Button>
              <Button
                size="sm"
                className="text-xs gap-1"
                onClick={handleSave}
                disabled={saving}
              >
                <Save className="h-3.5 w-3.5" /> {saving ? "저장 중..." : "저장"}
              </Button>
            </>
          )}
          {!hasRun && (
            <Button size="sm" className="text-xs gap-1.5" onClick={handleAutoAssign}>
              <Wand2 className="h-3.5 w-3.5" /> 자동 배정
            </Button>
          )}
        </div>
      </div>

      {/* Fairness stats */}
      {showStats && hasRun && (
        <div className="mb-4 flex flex-wrap gap-2">
          {stats.map((s) => (
            <div
              key={s.user_id}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-secondary text-secondary-foreground text-xs"
            >
              <span className="font-medium">{s.display_name}</span>
              <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                {s.count}회
              </Badge>
            </div>
          ))}
        </div>
      )}

      {!hasRun ? (
        <div className="text-center py-6 text-sm text-muted-foreground">
          <p>자동 배정 버튼을 눌러 가용성 데이터를 기반으로</p>
          <p>최적 배정안을 생성하세요.</p>
          <p className="text-xs mt-2 text-muted-foreground/60">
            외부 API 없이 브라우저에서 바로 실행됩니다.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <div
            className="grid gap-1"
            style={{
              gridTemplateColumns: `100px repeat(${dates.length}, minmax(140px, 1fr))`,
            }}
          >
            {/* Header */}
            <div />
            {dates.map((d) => (
              <div
                key={d}
                className="text-center text-xs font-semibold text-foreground py-2"
              >
                {formatDate(d)}
              </div>
            ))}

            {/* Rows */}
            {allTimes.map((timeKey) => {
              const [start, end] = timeKey.split("|");
              return (
                <div key={timeKey} className="contents">
                  <div className="text-xs text-muted-foreground flex items-start justify-end pr-3 pt-2 font-medium">
                    {formatTime(start)}-{formatTime(end)}
                  </div>
                  {dates.map((date) => {
                    const slot = slots.find(
                      (s) => s.date === date && s.start_time === start && s.end_time === end
                    );
                    if (!slot) {
                      return (
                        <div
                          key={`${date}-${timeKey}`}
                          className="rounded-lg bg-muted/20 min-h-[56px]"
                        />
                      );
                    }

                    const assigned = getSlotAssignments(slot.id);
                    const unassigned = getUnassignedAvailable(slot.id);

                    return (
                      <div
                        key={slot.id}
                        className={`rounded-lg p-2 min-h-[56px] text-xs border transition-all ${
                          assigned.length > 0
                            ? "bg-primary/10 border-primary/30"
                            : "bg-muted/30 border-transparent"
                        }`}
                      >
                        {/* Assigned members — removable */}
                        <div className="flex flex-wrap gap-1">
                          {assigned.map((a) => {
                            const name =
                              members.find((m) => m.user_id === a.user_id)
                                ?.display_name || "?";
                            return (
                              <span
                                key={a.user_id}
                                className="inline-flex items-center gap-0.5 px-2 py-1 rounded-md bg-primary text-primary-foreground text-[11px] font-semibold group"
                                title={a.reason}
                              >
                                {name}
                                <button
                                  onClick={() => removeAssignment(slot.id, a.user_id)}
                                  className="ml-0.5 opacity-60 hover:opacity-100 transition-opacity"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </span>
                            );
                          })}
                        </div>

                        {/* Add button */}
                        {addingSlot === slot.id ? (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {unassigned.length > 0 ? (
                              unassigned.map((u) => (
                                <button
                                  key={u.user_id}
                                  onClick={() => addAssignment(slot.id, u.user_id)}
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-medium border transition-colors hover:ring-1 hover:ring-primary/30 ${
                                    u.status === "선호"
                                      ? "bg-yellow-500/20 text-yellow-700 border-yellow-500/30"
                                      : "bg-secondary text-secondary-foreground border-transparent"
                                  }`}
                                >
                                  + {u.display_name}
                                </button>
                              ))
                            ) : (
                              <span className="text-[10px] text-muted-foreground">
                                추가 가능한 멤버 없음
                              </span>
                            )}
                            <button
                              onClick={() => setAddingSlot(null)}
                              className="text-[10px] text-muted-foreground hover:text-foreground"
                            >
                              취소
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => setAddingSlot(slot.id)}
                            className="mt-1 text-[10px] text-muted-foreground hover:text-primary flex items-center gap-0.5 transition-colors"
                          >
                            <Plus className="h-3 w-3" /> 추가
                          </button>
                        )}

                        {assigned.length === 0 && (
                          <span className="text-[10px] text-muted-foreground/50">
                            배정 없음
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </Card>
  );
};

export default AssignmentEditor;
