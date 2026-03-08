import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Plus, Clock, CalendarDays, CalendarIcon, Repeat } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { format } from "date-fns";
import { ko } from "date-fns/locale";

interface CreateProjectDialogProps {
  groupId: string;
  onCreated: () => void;
}

const CreateProjectDialog = ({ groupId, onCreated }: CreateProjectDialogProps) => {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [deadlinePopoverOpen, setDeadlinePopoverOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [deadlineDate, setDeadlineDate] = useState<Date | undefined>();
  const [deadlineTime, setDeadlineTime] = useState("23:59");
  const [surveyType, setSurveyType] = useState<"time" | "date" | "long_term">("time");
  const [loading, setLoading] = useState(false);

  const handleCreate = async () => {
    if (!name.trim() || !user) return;
    setLoading(true);
    try {
      let deadlineISO: string | null = null;
      if (deadlineDate) {
        const [h, m] = deadlineTime.split(":").map(Number);
        const d = new Date(deadlineDate);
        d.setHours(h || 23, m || 59, 0, 0);
        deadlineISO = d.toISOString();
      }

      const { error } = await supabase.from("projects").insert({
        group_id: groupId,
        name: name.trim(),
        description: description.trim() || null,
        response_deadline: deadlineISO,
        created_by: user.id,
        survey_type: surveyType,
      } as any);

      if (error) throw error;

      toast({ title: "프로젝트가 생성되었습니다" });
      setName("");
      setDescription("");
      setDeadlineDate(undefined);
      setDeadlineTime("23:59");
      setSurveyType("time");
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
        <Button size="sm" variant="ghost" className="gap-1 text-xs">
          <Plus className="h-3 w-3" /> 프로젝트 추가
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>새 프로젝트 만들기</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 pt-2">
          <div className="space-y-2">
            <Label>조사 단위</Label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setSurveyType("time")}
                className={cn(
                  "flex flex-col items-center gap-1.5 p-3 rounded-lg border-2 transition-colors text-sm",
                  surveyType === "time"
                    ? "border-primary bg-primary/5 text-primary"
                    : "border-border text-muted-foreground hover:border-primary/30"
                )}
              >
                <Clock className="h-5 w-5" />
                <span className="font-medium text-xs">시간 단위</span>
                <span className="text-[10px] text-muted-foreground">날짜+시간대별</span>
              </button>
              <button
                type="button"
                onClick={() => setSurveyType("date")}
                className={cn(
                  "flex flex-col items-center gap-1.5 p-3 rounded-lg border-2 transition-colors text-sm",
                  surveyType === "date"
                    ? "border-primary bg-primary/5 text-primary"
                    : "border-border text-muted-foreground hover:border-primary/30"
                )}
              >
                <CalendarDays className="h-5 w-5" />
                <span className="font-medium text-xs">날짜 단위</span>
                <span className="text-[10px] text-muted-foreground">날짜만 조사</span>
              </button>
              <button
                type="button"
                onClick={() => setSurveyType("long_term")}
                className={cn(
                  "flex flex-col items-center gap-1.5 p-3 rounded-lg border-2 transition-colors text-sm",
                  surveyType === "long_term"
                    ? "border-primary bg-primary/5 text-primary"
                    : "border-border text-muted-foreground hover:border-primary/30"
                )}
              >
                <Repeat className="h-5 w-5" />
                <span className="font-medium text-xs">장기 프로젝트</span>
                <span className="text-[10px] text-muted-foreground">주간 가용시간</span>
              </button>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="project-name">프로젝트 이름</Label>
            <Input
              id="project-name"
              placeholder="예: 3월 정기 프로젝트"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="project-desc">설명 (선택)</Label>
            <Textarea
              id="project-desc"
              placeholder="프로젝트에 대한 간단한 설명"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
            />
          </div>
          <div className="space-y-2">
            <Label>응답 마감일 (선택)</Label>
            <div className="flex items-center gap-2">
              <Popover open={deadlinePopoverOpen} onOpenChange={setDeadlinePopoverOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      "flex-1 justify-start text-left font-normal",
                      !deadlineDate && "text-muted-foreground"
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {deadlineDate
                      ? `${format(deadlineDate, "M월 d일 (EEE)", { locale: ko })} ${deadlineTime}`
                      : "날짜 선택"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={deadlineDate}
                    onSelect={setDeadlineDate}
                    className={cn("p-3 pointer-events-auto")}
                    locale={ko}
                  />
                  {deadlineDate && (
                    <div className="border-t px-3 py-2 space-y-2">
                      <Label className="text-xs text-muted-foreground block">마감 시간</Label>
                      <div className="flex flex-wrap gap-1.5">
                        {["09:00", "12:00", "18:00", "21:00", "23:59"].map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setDeadlineTime(t)}
                            className={cn(
                              "px-2 py-1 rounded text-xs border transition-colors",
                              deadlineTime === t
                                ? "border-primary bg-primary/10 text-primary"
                                : "border-border text-muted-foreground hover:border-primary/30"
                            )}
                          >
                            {t}
                          </button>
                        ))}
                      </div>
                      <Input
                        type="time"
                        value={deadlineTime}
                        onChange={(e) => setDeadlineTime(e.target.value)}
                        className="w-full h-8 text-sm"
                      />
                      <Button
                        size="sm"
                        className="w-full"
                        onClick={() => setDeadlinePopoverOpen(false)}
                      >
                        확인
                      </Button>
                    </div>
                  )}
                </PopoverContent>
              </Popover>
              {deadlineDate && (
                <button
                  type="button"
                  onClick={() => { setDeadlineDate(undefined); setDeadlineTime("23:59"); }}
                  className="text-xs text-muted-foreground hover:text-destructive whitespace-nowrap"
                >
                  삭제
                </button>
              )}
            </div>
          </div>
          <Button onClick={handleCreate} disabled={loading || !name.trim()} className="w-full">
            {loading ? "생성 중..." : "프로젝트 생성"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default CreateProjectDialog;
