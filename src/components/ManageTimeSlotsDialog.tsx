import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Settings2, Trash2, Save } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { format, parseISO } from "date-fns";
import { ko } from "date-fns/locale";
import { cn } from "@/lib/utils";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface ManageTimeSlotsDialogProps {
  projectId: string;
  surveyType?: "time" | "date";
  onUpdated: () => void;
}

interface SlotRow {
  id: string;
  date: string;
  start_time: string;
  end_time: string;
  required_members: number;
  tag: string | null;
}

const ManageTimeSlotsDialog = ({ projectId, surveyType = "time", onUpdated }: ManageTimeSlotsDialogProps) => {
  const [open, setOpen] = useState(false);
  const [slots, setSlots] = useState<SlotRow[]>([]);
  const [editedSlots, setEditedSlots] = useState<Map<string, Partial<SlotRow>>>(new Map());
  const [loading, setLoading] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);

  const isDateOnly = surveyType === "date";

  const fetchSlots = async () => {
    const { data } = await supabase
      .from("time_slots")
      .select("id, date, start_time, end_time, required_members, tag")
      .eq("project_id", projectId)
      .order("date")
      .order("start_time");
    setSlots(data || []);
    setEditedSlots(new Map());
  };

  useEffect(() => {
    if (open) fetchSlots();
  }, [open, projectId]);

  const formatDate = (d: string) => {
    try { return format(parseISO(d), "M/d (EEE)", { locale: ko }); }
    catch { return d; }
  };

  const getEdited = (slotId: string): Partial<SlotRow> => editedSlots.get(slotId) || {};

  const updateField = (slotId: string, field: keyof SlotRow, value: string | number) => {
    setEditedSlots((prev) => {
      const next = new Map(prev);
      const existing = next.get(slotId) || {};
      next.set(slotId, { ...existing, [field]: value });
      return next;
    });
  };

  const hasChanges = (slotId: string) => {
    const edits = editedSlots.get(slotId);
    if (!edits) return false;
    const slot = slots.find((s) => s.id === slotId);
    if (!slot) return false;
    return Object.entries(edits).some(([key, val]) => slot[key as keyof SlotRow] !== val);
  };

  const autoCompleteTime = (value: string): string => {
    const v = value.trim();
    if (!v) return v;
    if (/^\d{1,2}$/.test(v)) return v.padStart(2, "0") + ":00";
    if (/^\d{1,2}:\d$/.test(v)) return v + "0";
    return v;
  };

  const saveSlot = async (slotId: string) => {
    const edits = editedSlots.get(slotId);
    if (!edits) return;

    // Auto-complete times
    const updates: Record<string, any> = { ...edits };
    if (updates.start_time) updates.start_time = autoCompleteTime(updates.start_time);
    if (updates.end_time) updates.end_time = autoCompleteTime(updates.end_time);

    setLoading(true);
    const { error } = await supabase.from("time_slots").update(updates).eq("id", slotId);
    setLoading(false);

    if (error) {
      toast({ title: "수정 실패", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "슬롯이 수정되었습니다" });
      await fetchSlots();
      onUpdated();
    }
  };

  const deleteSlot = async (slotId: string) => {
    setLoading(true);
    const { error } = await supabase.from("time_slots").delete().eq("id", slotId);
    setLoading(false);
    setDeleteConfirm(null);

    if (error) {
      toast({ title: "삭제 실패", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "슬롯이 삭제되었습니다" });
      setSlots((prev) => prev.filter((s) => s.id !== slotId));
      onUpdated();
    }
  };

  const deleteAllSlots = async () => {
    setLoading(true);
    const { error } = await supabase.from("time_slots").delete().eq("project_id", projectId);
    setLoading(false);
    setDeleteConfirm(null);

    if (error) {
      toast({ title: "삭제 실패", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "모든 슬롯이 삭제되었습니다" });
      setSlots([]);
      onUpdated();
    }
  };

  // Group slots by date
  const slotsByDate = slots.reduce<Record<string, SlotRow[]>>((acc, s) => {
    if (!acc[s.date]) acc[s.date] = [];
    acc[s.date].push(s);
    return acc;
  }, {});
  const sortedDates = Object.keys(slotsByDate).sort();

  return (
    <>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button size="sm" variant="ghost" className="gap-1 text-xs px-2 h-7 sm:h-8 shrink-0">
            <Settings2 className="h-3.5 w-3.5" />
            <span>슬롯 관리</span>
          </Button>
        </DialogTrigger>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>시간 슬롯 관리</DialogTitle>
          </DialogHeader>

          {slots.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">등록된 슬롯이 없습니다</p>
          ) : (
            <div className="space-y-4 pt-2">
              {sortedDates.map((date) => (
                <div key={date}>
                  <h4 className="text-sm font-semibold text-foreground mb-2">{formatDate(date)}</h4>
                  <div className="space-y-1.5">
                    {slotsByDate[date].map((slot) => {
                      const edits = getEdited(slot.id);
                      const startVal = edits.start_time ?? slot.start_time.slice(0, 5);
                      const endVal = edits.end_time ?? slot.end_time.slice(0, 5);
                      const changed = hasChanges(slot.id);

                      return (
                        <div key={slot.id} className="flex items-center gap-1.5 group">
                          {!isDateOnly && (
                            <>
                              <Input
                                className="h-7 text-xs w-[70px] text-center"
                                value={startVal}
                                placeholder="시작"
                                onChange={(e) => updateField(slot.id, "start_time", e.target.value)}
                                onBlur={(e) => {
                                  const completed = autoCompleteTime(e.target.value);
                                  if (completed !== e.target.value) updateField(slot.id, "start_time", completed);
                                }}
                              />
                              <span className="text-xs text-muted-foreground">~</span>
                              <Input
                                className="h-7 text-xs w-[70px] text-center"
                                value={endVal}
                                placeholder="종료"
                                onChange={(e) => updateField(slot.id, "end_time", e.target.value)}
                                onBlur={(e) => {
                                  const completed = autoCompleteTime(e.target.value);
                                  if (completed !== e.target.value) updateField(slot.id, "end_time", completed);
                                }}
                              />
                            </>
                          )}
                          {isDateOnly && (
                            <span className="text-xs text-muted-foreground flex-1">날짜 슬롯</span>
                          )}
                          {changed && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 w-7 p-0 text-primary"
                              onClick={() => saveSlot(slot.id)}
                              disabled={loading}
                              title="저장">
                              <Save className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 transition-opacity"
                            onClick={() => setDeleteConfirm(slot.id)}
                            disabled={loading}
                            title="삭제">
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}

              <div className="pt-2 border-t">
                <Button
                  size="sm"
                  variant="outline"
                  className="text-xs text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive w-full"
                  onClick={() => setDeleteConfirm("__all__")}
                  disabled={loading}>
                  전체 슬롯 삭제 ({slots.length}개)
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteConfirm} onOpenChange={(open) => !open && setDeleteConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>슬롯 삭제</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteConfirm === "__all__"
                ? `모든 슬롯(${slots.length}개)과 관련된 응답, 배정 데이터가 영구 삭제됩니다.`
                : "이 슬롯과 관련된 응답, 배정 데이터가 영구 삭제됩니다."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>취소</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (deleteConfirm === "__all__") deleteAllSlots();
                else if (deleteConfirm) deleteSlot(deleteConfirm);
              }}>
              삭제
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default ManageTimeSlotsDialog;
