import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { ko } from "date-fns/locale";

interface AssignTaskDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  targetUserId: string;
  targetUserName: string;
  date: Date;
  availableChunks: { start_time: string; end_time: string }[];
  onAssigned?: () => void;
  /** When editing, pass the old assignment/slot IDs to delete only after successful save */
  replacingIds?: { assignmentId: string; timeSlotId: string } | null;
}

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
const MINUTES = ["00", "30"];

const AssignTaskDialog = ({
  open,
  onOpenChange,
  projectId,
  targetUserId,
  targetUserName,
  date,
  availableChunks,
  onAssigned,
  replacingIds,
}: AssignTaskDialogProps) => {
  const { user } = useAuth();
  const [startHour, setStartHour] = useState(availableChunks[0]?.start_time?.slice(0, 2) || "09");
  const [startMin, setStartMin] = useState(availableChunks[0]?.start_time?.slice(3, 5) || "00");
  const [endHour, setEndHour] = useState(availableChunks[0]?.end_time?.slice(0, 2) || "18");
  const [endMin, setEndMin] = useState(availableChunks[0]?.end_time?.slice(3, 5) || "00");
  const [content, setContent] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!user) return;
    const startTime = `${startHour}:${startMin}`;
    const endTime = `${endHour}:${endMin}`;
    if (startTime >= endTime) {
      toast({ title: "시간 오류", description: "종료 시간이 시작 시간보다 커야 합니다.", variant: "destructive" });
      return;
    }

    setSaving(true);
    try {
      const dateStr = format(date, "yyyy-MM-dd");

      // Create time_slot
      const { data: slot, error: slotErr } = await supabase
        .from("time_slots")
        .insert({
          project_id: projectId,
          date: dateStr,
          start_time: startTime,
          end_time: endTime,
          tag: content || null,
          required_members: 1,
        })
        .select("id")
        .single();

      if (slotErr) throw slotErr;

      // Create assignment
      const { error: assignErr } = await supabase
        .from("assignments")
        .insert({
          time_slot_id: slot.id,
          user_id: targetUserId,
          assigned_by: "manual",
        });

      if (assignErr) throw assignErr;

      // If replacing an existing assignment, delete the old one now
      if (replacingIds) {
        await supabase.from("assignments").delete().eq("id", replacingIds.assignmentId);
        await supabase.from("time_slots").delete().eq("id", replacingIds.timeSlotId);
      }

      toast({ title: "배정 완료", description: `${targetUserName}에게 ${startTime}~${endTime} 배정되었습니다.` });
      onOpenChange(false);
      onAssigned?.();
    } catch (e: any) {
      console.error(e);
      toast({ title: "오류", description: e.message || "배정에 실패했습니다.", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="text-base">배정하기</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {/* Target info */}
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-primary/10 border border-primary/20">
            <span className="text-sm font-semibold text-foreground">{targetUserName}</span>
            <span className="text-xs text-muted-foreground">
              {format(date, "M월 d일 (EEE)", { locale: ko })}
            </span>
          </div>

          {/* Available times reference */}
          {availableChunks.length > 0 && (
            <div className="text-[11px] text-muted-foreground">
              가용 시간: {availableChunks.map((c) => `${c.start_time}~${c.end_time}`).join(", ")}
            </div>
          )}

          {/* Start time */}
          <div className="space-y-1.5">
            <Label className="text-xs">시작 시간</Label>
            <div className="flex items-center gap-1">
              <Select value={startHour} onValueChange={setStartHour}>
                <SelectTrigger className="h-8 w-[72px] text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-[200px]">
                  {HOURS.map((h) => (
                    <SelectItem key={h} value={h} className="text-xs">{parseInt(h)}시</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <span className="text-xs text-muted-foreground">:</span>
              <Select value={startMin} onValueChange={setStartMin}>
                <SelectTrigger className="h-8 w-[68px] text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MINUTES.map((m) => (
                    <SelectItem key={m} value={m} className="text-xs">{m}분</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* End time */}
          <div className="space-y-1.5">
            <Label className="text-xs">종료 시간</Label>
            <div className="flex items-center gap-1">
              <Select value={endHour} onValueChange={setEndHour}>
                <SelectTrigger className="h-8 w-[72px] text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-[200px]">
                  {HOURS.map((h) => (
                    <SelectItem key={h} value={h} className="text-xs">{parseInt(h)}시</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <span className="text-xs text-muted-foreground">:</span>
              <Select value={endMin} onValueChange={setEndMin}>
                <SelectTrigger className="h-8 w-[68px] text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MINUTES.map((m) => (
                    <SelectItem key={m} value={m} className="text-xs">{m}분</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Content */}
          <div className="space-y-1.5">
            <Label className="text-xs">내용</Label>
            <Input
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="배정 내용 (예: 근무, 당직 등)"
              className="h-8 text-xs"
            />
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-2 pt-2">
            <Button size="sm" variant="ghost" className="text-xs h-8" onClick={() => onOpenChange(false)}>
              취소
            </Button>
            <Button size="sm" className="text-xs h-8" onClick={handleSave} disabled={saving}>
              {saving ? "저장 중..." : "배정하기"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default AssignTaskDialog;
