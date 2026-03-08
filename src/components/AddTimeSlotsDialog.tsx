import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { CalendarPlus, X } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { ko } from "date-fns/locale";
import { cn } from "@/lib/utils";

interface AddTimeSlotsDialogProps {
  projectId: string;
  onCreated: () => void;
}

const HOURS = Array.from({ length: 13 }, (_, i) => i + 8); // 8:00 ~ 20:00

const AddTimeSlotsDialog = ({ projectId, onCreated }: AddTimeSlotsDialogProps) => {
  const [open, setOpen] = useState(false);
  const [selectedDates, setSelectedDates] = useState<Date[]>([]);
  const [selectedHours, setSelectedHours] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState<"dates" | "times">("dates");

  const toggleHour = (hour: number) => {
    setSelectedHours((prev) => {
      const next = new Set(prev);
      if (next.has(hour)) next.delete(hour);
      else next.add(hour);
      return next;
    });
  };

  const handleSubmit = async () => {
    if (selectedDates.length === 0 || selectedHours.size === 0) {
      toast({ title: "날짜와 시간을 모두 선택해주세요", variant: "destructive" });
      return;
    }

    setLoading(true);
    try {
      const sortedHours = [...selectedHours].sort((a, b) => a - b);
      const rows = selectedDates.flatMap((date) =>
        sortedHours.map((hour) => ({
          project_id: projectId,
          date: format(date, "yyyy-MM-dd"),
          start_time: `${String(hour).padStart(2, "0")}:00`,
          end_time: `${String(hour + 1).padStart(2, "0")}:00`,
          required_members: 1,
        }))
      );

      const { error } = await supabase.from("time_slots").insert(rows);
      if (error) throw error;

      toast({ title: `${rows.length}개 시간 슬롯이 등록되었습니다` });
      resetState();
      setOpen(false);
      onCreated();
    } catch (e: any) {
      toast({ title: "오류", description: e.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const resetState = () => {
    setSelectedDates([]);
    setSelectedHours(new Set());
    setStep("dates");
  };

  const handleDateSelect = (dates: Date[] | undefined) => {
    setSelectedDates(dates || []);
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) resetState(); }}>
      <DialogTrigger asChild>
        <Button size="sm" className="gap-1.5">
          <CalendarPlus className="h-4 w-4" /> 시간 슬롯 추가
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {step === "dates" ? "1단계: 날짜 선택" : "2단계: 시간대 선택"}
          </DialogTitle>
        </DialogHeader>

        {step === "dates" ? (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">가능한 날짜를 클릭해서 여러 개 선택하세요</p>
            <div className="flex justify-center">
              <Calendar
                mode="multiple"
                selected={selectedDates}
                onSelect={handleDateSelect}
                className={cn("p-3 pointer-events-auto")}
                locale={ko}
              />
            </div>
            {selectedDates.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {selectedDates
                  .sort((a, b) => a.getTime() - b.getTime())
                  .map((d) => (
                    <span
                      key={d.toISOString()}
                      className="px-2 py-1 rounded-md bg-primary/10 text-primary text-xs font-medium flex items-center gap-1"
                    >
                      {format(d, "M/d (EEE)", { locale: ko })}
                      <button
                        onClick={() => setSelectedDates((prev) => prev.filter((pd) => pd.getTime() !== d.getTime()))}
                        className="hover:text-destructive"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
              </div>
            )}
            <Button
              onClick={() => setStep("times")}
              disabled={selectedDates.length === 0}
              className="w-full"
            >
              다음 ({selectedDates.length}개 날짜 선택됨)
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              선택한 {selectedDates.length}개 날짜에 적용할 시간대를 선택하세요
            </p>
            <div className="grid grid-cols-4 gap-2">
              {HOURS.map((hour) => {
                const isSelected = selectedHours.has(hour);
                return (
                  <button
                    key={hour}
                    onClick={() => toggleHour(hour)}
                    className={cn(
                      "py-2.5 px-3 rounded-lg text-sm font-medium transition-all border",
                      isSelected
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-secondary/50 text-secondary-foreground border-transparent hover:bg-secondary"
                    )}
                  >
                    {hour}:00
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-muted-foreground">
              총 {selectedDates.length} × {selectedHours.size} = {selectedDates.length * selectedHours.size}개 슬롯
            </p>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setStep("dates")} className="flex-1">
                이전
              </Button>
              <Button
                onClick={handleSubmit}
                disabled={loading || selectedHours.size === 0}
                className="flex-1"
              >
                {loading ? "등록 중..." : "시간 슬롯 등록"}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default AddTimeSlotsDialog;
