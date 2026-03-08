import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Plus, X, CalendarPlus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";

interface AddTimeSlotsDialogProps {
  projectId: string;
  onCreated: () => void;
}

interface SlotEntry {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
}

let entryId = 0;
const createEntry = (): SlotEntry => ({
  id: String(++entryId),
  date: "",
  startTime: "",
  endTime: "",
});

const AddTimeSlotsDialog = ({ projectId, onCreated }: AddTimeSlotsDialogProps) => {
  const [open, setOpen] = useState(false);
  const [entries, setEntries] = useState<SlotEntry[]>([createEntry()]);
  const [loading, setLoading] = useState(false);
  const [requiredMembers, setRequiredMembers] = useState(1);

  const updateEntry = (id: string, field: keyof SlotEntry, value: string) => {
    setEntries((prev) =>
      prev.map((e) => (e.id === id ? { ...e, [field]: value } : e))
    );
  };

  const addEntry = () => setEntries((prev) => [...prev, createEntry()]);

  const removeEntry = (id: string) => {
    if (entries.length <= 1) return;
    setEntries((prev) => prev.filter((e) => e.id !== id));
  };

  // Auto-generate hourly slots between start and end
  const autoFillTimes = (id: string) => {
    const entry = entries.find((e) => e.id === id);
    if (!entry?.date || !entry.startTime || !entry.endTime) return;

    const startH = parseInt(entry.startTime.split(":")[0]);
    const endH = parseInt(entry.endTime.split(":")[0]);
    if (endH <= startH + 1) return; // Already one slot

    const newEntries: SlotEntry[] = [];
    for (let h = startH; h < endH; h++) {
      const st = `${String(h).padStart(2, "0")}:00`;
      const et = `${String(h + 1).padStart(2, "0")}:00`;
      newEntries.push({ id: String(++entryId), date: entry.date, startTime: st, endTime: et });
    }

    setEntries((prev) => {
      const filtered = prev.filter((e) => e.id !== id);
      return [...filtered, ...newEntries];
    });
  };

  const handleSubmit = async () => {
    const valid = entries.filter((e) => e.date && e.startTime && e.endTime);
    if (valid.length === 0) {
      toast({ title: "시간대를 입력해주세요", variant: "destructive" });
      return;
    }

    setLoading(true);
    try {
      const rows = valid.map((e) => ({
        project_id: projectId,
        date: e.date,
        start_time: e.startTime,
        end_time: e.endTime,
        required_members: requiredMembers,
      }));

      const { error } = await supabase.from("time_slots").insert(rows);
      if (error) throw error;

      toast({ title: `${valid.length}개 시간 슬롯이 등록되었습니다` });
      setEntries([createEntry()]);
      setOpen(false);
      onCreated();
    } catch (e: any) {
      toast({ title: "오류", description: e.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" className="gap-1.5">
          <CalendarPlus className="h-4 w-4" /> 시간 슬롯 추가
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>시간 슬롯 등록</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 pt-2">
          <div className="space-y-2">
            <Label>슬롯당 필요 인원</Label>
            <Input
              type="number"
              min={1}
              value={requiredMembers}
              onChange={(e) => setRequiredMembers(Math.max(1, parseInt(e.target.value) || 1))}
              className="w-24"
            />
          </div>

          <div className="space-y-3">
            {entries.map((entry) => (
              <div key={entry.id} className="flex items-end gap-2 p-3 rounded-lg bg-secondary/50 border">
                <div className="flex-1 space-y-1">
                  <Label className="text-xs">날짜</Label>
                  <Input
                    type="date"
                    value={entry.date}
                    onChange={(e) => updateEntry(entry.id, "date", e.target.value)}
                    className="text-sm"
                  />
                </div>
                <div className="w-24 space-y-1">
                  <Label className="text-xs">시작</Label>
                  <Input
                    type="time"
                    value={entry.startTime}
                    onChange={(e) => updateEntry(entry.id, "startTime", e.target.value)}
                    className="text-sm"
                  />
                </div>
                <div className="w-24 space-y-1">
                  <Label className="text-xs">종료</Label>
                  <Input
                    type="time"
                    value={entry.endTime}
                    onChange={(e) => updateEntry(entry.id, "endTime", e.target.value)}
                    className="text-sm"
                    onBlur={() => autoFillTimes(entry.id)}
                  />
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-9 w-9 shrink-0"
                  onClick={() => removeEntry(entry.id)}
                  disabled={entries.length <= 1}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>

          <Button variant="outline" onClick={addEntry} className="w-full gap-1 text-sm">
            <Plus className="h-3.5 w-3.5" /> 시간대 추가
          </Button>

          <p className="text-xs text-muted-foreground">
            💡 시작~종료 시간이 2시간 이상이면 자동으로 1시간 단위로 분할됩니다
          </p>

          <Button onClick={handleSubmit} disabled={loading} className="w-full">
            {loading ? "등록 중..." : "시간 슬롯 등록"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default AddTimeSlotsDialog;
