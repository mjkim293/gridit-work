import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Plus, Clock, CalendarDays, CalendarIcon, Repeat, Users, EyeOff, Lock } from "lucide-react";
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

interface GroupMember {
  user_id: string;
  display_name: string | null;
  role: string;
}

const CreateProjectDialog = ({ groupId, onCreated }: CreateProjectDialogProps) => {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [deadlinePopoverOpen, setDeadlinePopoverOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [deadlineDate, setDeadlineDate] = useState<Date | undefined>();
  const [deadlineTime, setDeadlineTime] = useState("23:59");
  const [surveyType, setSurveyType] = useState<"time" | "date" | "long_term" | "meeting">("time");
  const [meetingMode, setMeetingMode] = useState<"vote" | "free">("vote");
  const [anonymousResults, setAnonymousResults] = useState(false);
  const [allowVisibilityChange, setAllowVisibilityChange] = useState(true);
  const [loading, setLoading] = useState(false);

  // Member selection
  const [groupMembers, setGroupMembers] = useState<GroupMember[]>([]);
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);
  const [allSelected, setAllSelected] = useState(true);
  const [memberSearch, setMemberSearch] = useState("");

  useEffect(() => {
    if (open && groupId) {
      fetchGroupMembers();
    }
  }, [open, groupId]);

  const fetchGroupMembers = async () => {
    const { data: gm } = await supabase
      .from("group_members")
      .select("user_id, display_name, role")
      .eq("group_id", groupId);

    if (gm) {
      const userIds = gm.map((m) => m.user_id);
      const { data: profiles } = await supabase
        .from("profiles")
        .select("user_id, display_name")
        .in("user_id", userIds);

      const members = gm.map((m) => ({
        user_id: m.user_id,
        display_name: m.display_name || profiles?.find((p) => p.user_id === m.user_id)?.display_name || "이름 없음",
        role: m.role,
      }));
      setGroupMembers(members);
      setSelectedMembers(members.map((m) => m.user_id));
      setAllSelected(true);
    }
  };

  const toggleAll = () => {
    if (allSelected) {
      setSelectedMembers([]);
      setAllSelected(false);
    } else {
      setSelectedMembers(groupMembers.map((m) => m.user_id));
      setAllSelected(true);
    }
  };

  const toggleMember = (userId: string) => {
    setSelectedMembers((prev) => {
      const next = prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId];
      setAllSelected(next.length === groupMembers.length);
      return next;
    });
  };

  const handleCreate = async () => {
    if (!name.trim() || !user || selectedMembers.length === 0) return;
    setLoading(true);
    try {
      let deadlineISO: string | null = null;
      if (deadlineDate) {
        const [h, m] = deadlineTime.split(":").map(Number);
        const d = new Date(deadlineDate);
        d.setHours(h || 23, m || 59, 0, 0);
        deadlineISO = d.toISOString();
      }

      const { data: proj, error } = await supabase.from("projects").insert({
        group_id: groupId,
        name: name.trim(),
        description: description.trim() || null,
        response_deadline: deadlineISO,
        created_by: user.id,
        survey_type: surveyType,
        meeting_mode: surveyType === "meeting" ? meetingMode : "vote",
        anonymous_results: surveyType === "meeting" ? anonymousResults : false,
        allow_visibility_change: surveyType === "meeting" ? allowVisibilityChange : true,
      } as any).select("id").single();

      if (error) throw error;

      // Insert project members
      if (proj) {
        const memberRows = selectedMembers.map((uid) => ({
          project_id: proj.id,
          user_id: uid,
        }));
        const { error: memErr } = await supabase.from("project_members").insert(memberRows);
        if (memErr) console.error("Failed to insert project members:", memErr);
      }

      toast({ title: "프로젝트가 생성되었습니다" });
      setName("");
      setDescription("");
      setDeadlineDate(undefined);
      setDeadlineTime("23:59");
      setSurveyType("time");
      setMeetingMode("vote");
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
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>새 프로젝트 만들기</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 pt-2">
          <div className="space-y-2">
            <Label>조사 단위</Label>
            <div className="grid grid-cols-2 gap-2">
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
                <span className="text-[10px] text-muted-foreground">날짜+시간대별 배정</span>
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
              <button
                type="button"
                onClick={() => setSurveyType("meeting")}
                className={cn(
                  "flex flex-col items-center gap-1.5 p-3 rounded-lg border-2 transition-colors text-sm",
                  surveyType === "meeting"
                    ? "border-primary bg-primary/5 text-primary"
                    : "border-border text-muted-foreground hover:border-primary/30"
                )}
              >
                <Users className="h-5 w-5" />
                <span className="font-medium text-xs">회의시간 찾기</span>
                <span className="text-[10px] text-muted-foreground">모두 가능한 시간</span>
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

          {/* Meeting mode & anonymity options */}
          {surveyType === "meeting" && (
            <div className="space-y-3 rounded-lg border border-border bg-secondary/30 p-3">
              <div>
                <p className="text-xs font-medium text-foreground mb-2">입력 모드</p>
                <div className="flex items-center bg-muted/50 rounded-md p-0.5">
                  <button
                    type="button"
                    onClick={() => setMeetingMode("vote")}
                    className={cn("flex-1 font-medium px-3 py-1.5 rounded transition-colors text-xs",
                      meetingMode === "vote"
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    )}>
                    후보 투표
                  </button>
                  <button
                    type="button"
                    onClick={() => setMeetingMode("free")}
                    className={cn("flex-1 font-medium px-3 py-1.5 rounded transition-colors text-xs",
                      meetingMode === "free"
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    )}>
                    자유 입력
                  </button>
                </div>
                <p className="text-[11px] text-muted-foreground mt-1.5">
                  {meetingMode === "vote"
                    ? "관리자가 후보 시간대를 등록하면 멤버가 가능 여부를 투표합니다"
                    : "멤버가 자유롭게 가능한 시간을 드래그하여 입력합니다"}
                </p>
              </div>
              <p className="text-xs font-medium text-foreground flex items-center gap-1.5">
                <EyeOff className="h-3.5 w-3.5" /> 결과 공개 설정
              </p>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <Label htmlFor="anon-results" className="text-xs cursor-pointer">무기명 결과</Label>
                  <p className="text-[11px] text-muted-foreground">누가 가능한지 이름을 숨깁니다 (인원수만 표시)</p>
                </div>
                <Switch id="anon-results" checked={anonymousResults} onCheckedChange={setAnonymousResults} />
              </div>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <Label htmlFor="allow-change" className="text-xs cursor-pointer flex items-center gap-1">
                    <Lock className="h-3 w-3" /> 설정 변경 허용
                  </Label>
                  <p className="text-[11px] text-muted-foreground">프로젝트 생성 후 관리자가 공개/비공개를 변경할 수 있습니다</p>
                </div>
                <Switch id="allow-change" checked={allowVisibilityChange} onCheckedChange={setAllowVisibilityChange} />
              </div>
            </div>
          )}

          {/* Member selection */}
          <div className="space-y-2">
            <Label className="flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5" /> 참여 인원
            </Label>
            <div className="border rounded-lg p-3 space-y-2 max-h-[200px] overflow-y-auto">
              <div className="flex items-center gap-2 pb-2 border-b border-border">
                <Checkbox
                  id="select-all"
                  checked={allSelected}
                  onCheckedChange={toggleAll}
                />
                <label htmlFor="select-all" className="text-xs font-medium cursor-pointer">
                  전체 선택 ({selectedMembers.length}/{groupMembers.length})
                </label>
              </div>
              <Input
                placeholder="이름 검색..."
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                className="h-7 text-xs"
              />
              {groupMembers
                .filter((m) => !memberSearch || (m.display_name || "").toLowerCase().includes(memberSearch.toLowerCase()))
                .map((m) => (
                <div key={m.user_id} className="flex items-center gap-2">
                  <Checkbox
                    id={`member-${m.user_id}`}
                    checked={selectedMembers.includes(m.user_id)}
                    onCheckedChange={() => toggleMember(m.user_id)}
                  />
                  <label htmlFor={`member-${m.user_id}`} className="text-xs cursor-pointer flex items-center gap-1.5">
                    {m.display_name}
                    {m.role === "admin" && (
                      <span className="text-[10px] text-primary">관리자</span>
                    )}
                  </label>
                </div>
              ))}
            </div>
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
          <Button onClick={handleCreate} disabled={loading || !name.trim() || selectedMembers.length === 0} className="w-full">
            {loading ? "생성 중..." : `프로젝트 생성 (${selectedMembers.length}명 참여)`}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default CreateProjectDialog;
