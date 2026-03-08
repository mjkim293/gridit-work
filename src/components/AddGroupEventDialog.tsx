import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { CalendarPlus, CalendarIcon } from "lucide-react";
import { addDays, addWeeks, format, parseISO } from "date-fns";
import { ko } from "date-fns/locale";

// Generate time options every 30 minutes
const TIME_OPTIONS: string[] = [];
for (let h = 0; h < 24; h++) {
  for (const m of [0, 30]) {
    TIME_OPTIONS.push(`${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`);
  }
}

const formatDateDisplay = (d: string) => {
  try {
    return format(parseISO(d), "M월 d일 (EEE)", { locale: ko });
  } catch {
    return d;
  }
};

const formatDateValue = (d: Date) => format(d, "yyyy-MM-dd");

const formatTimeInput = (raw: string): string => {
  const digits = raw.replace(/\D/g, "").slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}:${digits.slice(2)}`;
};

interface AddGroupEventDialogProps {
  groupId: string;
  onCreated: () => void;
}

const AddGroupEventDialog = ({ groupId, onCreated }: AddGroupEventDialogProps) => {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [location, setLocation] = useState("");
  const [memo, setMemo] = useState("");
  const [category, setCategory] = useState("");
  const [recurrence, setRecurrence] = useState("none");
  const [recurrenceEndDate, setRecurrenceEndDate] = useState("");
  const [saving, setSaving] = useState(false);
  const [existingCategories, setExistingCategories] = useState<string[]>([]);
  const [showCategoryInput, setShowCategoryInput] = useState(false);

  useEffect(() => {
    if (open) {
      supabase
        .from("group_events")
        .select("category")
        .eq("group_id", groupId)
        .then(({ data }) => {
          if (data) {
            const unique = [...new Set(data.map((d) => d.category).filter(Boolean))] as string[];
            setExistingCategories(unique);
          }
        });
    }
  }, [open, groupId]);

  const reset = () => {
    setTitle("");
    setDate("");
    setStartTime("");
    setEndTime("");
    setLocation("");
    setMemo("");
    setCategory("");
    setShowCategoryInput(false);
    setRecurrence("none");
    setRecurrenceEndDate("");
  };

  const generateDates = (): string[] => {
    if (!date) return [];
    if (recurrence === "none") return [date];

    const start = parseISO(date);
    const end = recurrenceEndDate ? parseISO(recurrenceEndDate) : addWeeks(start, 12);
    const dates: string[] = [];
    let current = start;

    while (current <= end) {
      dates.push(format(current, "yyyy-MM-dd"));
      if (recurrence === "weekly") {
        current = addWeeks(current, 1);
      } else if (recurrence === "biweekly") {
        current = addWeeks(current, 2);
      } else if (recurrence === "daily") {
        current = addDays(current, 1);
      } else {
        break;
      }
    }
    return dates;
  };

  const handleSubmit = async () => {
    if (!user || !title.trim() || !date || !startTime) {
      toast({ title: "필수 항목을 입력해 주세요", variant: "destructive" });
      return;
    }

    setSaving(true);
    try {
      const dates = generateDates();
      const rows = dates.map((d) => ({
        group_id: groupId,
        created_by: user.id,
        title: title.trim(),
        date: d,
        start_time: startTime,
        end_time: endTime || startTime,
        location: location.trim() || null,
        memo: memo.trim() || null,
        category: category.trim() || "그룹 일정",
        recurrence,
        recurrence_end_date: recurrence !== "none" && recurrenceEndDate ? recurrenceEndDate : null,
      }));

      const { error } = await supabase.from("group_events").insert(rows as any);
      if (error) throw error;

      toast({ title: `${dates.length}개 일정이 추가되었습니다` });
      reset();
      setOpen(false);
      onCreated();
    } catch (e: any) {
      toast({ title: "오류", description: e.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" className="gap-1 text-xs px-2 sm:px-3">
          <CalendarPlus className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">일정</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="text-base">그룹 일정 추가</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 mt-2">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">제목 *</Label>
              <Input
                placeholder="일정 제목"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="h-9 text-sm mt-1"
              />
            </div>
            <div>
              <Label className="text-xs">범주</Label>
              {showCategoryInput ? (
                <div className="flex gap-1 mt-1">
                  <Input
                    placeholder="새 범주 입력"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="h-9 text-sm"
                    autoFocus
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-9 px-2 text-xs shrink-0"
                    onClick={() => { setShowCategoryInput(false); setCategory(""); }}
                  >
                    목록
                  </Button>
                </div>
              ) : (
                <Select
                  value={category}
                  onValueChange={(v) => {
                    if (v === "__new__") {
                      setShowCategoryInput(true);
                      setCategory("");
                    } else {
                      setCategory(v);
                    }
                  }}
                >
                  <SelectTrigger className="h-9 text-sm mt-1">
                    <SelectValue placeholder="그룹 일정" />
                  </SelectTrigger>
                  <SelectContent>
                    {existingCategories.map((c) => (
                      <SelectItem key={c} value={c}>{c}</SelectItem>
                    ))}
                    <SelectItem value="__new__">+ 새 범주 입력</SelectItem>
                  </SelectContent>
                </Select>
              )}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">날짜 *</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      "w-full h-9 text-sm mt-1 justify-start text-left font-normal",
                      !date && "text-muted-foreground"
                    )}
                  >
                    <CalendarIcon className="mr-2 h-3.5 w-3.5" />
                    {date ? formatDateDisplay(date) : "날짜 선택"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={date ? parseISO(date) : undefined}
                    onSelect={(d) => d && setDate(formatDateValue(d))}
                    initialFocus
                    className={cn("p-3 pointer-events-auto")}
                  />
                </PopoverContent>
              </Popover>
            </div>
            <div>
              <Label className="text-xs">반복</Label>
              <Select value={recurrence} onValueChange={setRecurrence}>
                <SelectTrigger className="h-9 text-sm mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">반복 없음</SelectItem>
                  <SelectItem value="daily">매일</SelectItem>
                  <SelectItem value="weekly">매주</SelectItem>
                  <SelectItem value="biweekly">격주</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          {recurrence !== "none" && (
            <div>
              <Label className="text-xs">반복 종료일</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      "w-full h-9 text-sm mt-1 justify-start text-left font-normal",
                      !recurrenceEndDate && "text-muted-foreground"
                    )}
                  >
                    <CalendarIcon className="mr-2 h-3.5 w-3.5" />
                    {recurrenceEndDate ? formatDateDisplay(recurrenceEndDate) : "미입력 시 12주"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={recurrenceEndDate ? parseISO(recurrenceEndDate) : undefined}
                    onSelect={(d) => d && setRecurrenceEndDate(formatDateValue(d))}
                    initialFocus
                    className={cn("p-3 pointer-events-auto")}
                  />
                </PopoverContent>
              </Popover>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">시작 시간 *</Label>
              <Input
                type="text"
                inputMode="numeric"
                value={startTime}
                onChange={(e) => setStartTime(formatTimeInput(e.target.value))}
                placeholder="14:00"
                maxLength={5}
                className="h-9 text-sm mt-1"
              />
            </div>
            <div>
              <Label className="text-xs">종료 시간</Label>
              <Input
                type="text"
                inputMode="numeric"
                value={endTime}
                onChange={(e) => setEndTime(formatTimeInput(e.target.value))}
                placeholder="15:00"
                maxLength={5}
                className="h-9 text-sm mt-1"
              />
            </div>
          </div>
          <div>
            <Label className="text-xs">장소</Label>
            <Input
              placeholder="장소 입력"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="h-9 text-sm mt-1"
            />
          </div>
          <div>
            <Label className="text-xs">메모</Label>
            <Textarea
              placeholder="간단한 메모"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              className="text-sm mt-1 min-h-[60px]"
            />
          </div>
          <Button onClick={handleSubmit} disabled={saving} className="w-full h-9 text-sm">
            {saving ? "추가 중..." : "일정 추가"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default AddGroupEventDialog;
