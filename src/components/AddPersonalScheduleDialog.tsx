import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { ko } from "date-fns/locale";

interface Project {
  id: string;
  name: string;
  group_id: string;
  survey_type: string;
}

interface Tag {
  id: string;
  name: string;
  project_id: string;
}

interface AddPersonalScheduleDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  date: string; // yyyy-MM-dd
  groups: { id: string; name: string }[];
  onAdded: () => void;
}

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
const MINUTES = ["00", "30"];

const AddPersonalScheduleDialog = ({ open, onOpenChange, date, groups, onAdded }: AddPersonalScheduleDialogProps) => {
  const { user } = useAuth();
  const [selectedGroupId, setSelectedGroupId] = useState("");
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [tags, setTags] = useState<Tag[]>([]);
  const [selectedTag, setSelectedTag] = useState("");
  const [startHour, setStartHour] = useState("09");
  const [startMin, setStartMin] = useState("00");
  const [endHour, setEndHour] = useState("10");
  const [endMin, setEndMin] = useState("00");
  const [content, setContent] = useState("");
  const [saving, setSaving] = useState(false);

  // Fetch projects when group changes
  useEffect(() => {
    if (!selectedGroupId) {
      setProjects([]);
      setSelectedProjectId("");
      return;
    }
    const fetch = async () => {
      const { data } = await supabase
        .from("projects")
        .select("id, name, group_id, survey_type")
        .eq("group_id", selectedGroupId)
        .eq("hidden", false)
        .in("status", ["수집 중", "마감"]);
      setProjects(data || []);
      setSelectedProjectId("");
      setTags([]);
      setSelectedTag("");
    };
    fetch();
  }, [selectedGroupId]);

  // Fetch tags when project changes
  useEffect(() => {
    if (!selectedProjectId) {
      setTags([]);
      setSelectedTag("");
      return;
    }
    const fetch = async () => {
      const { data } = await supabase
        .from("project_tags")
        .select("id, name, project_id")
        .eq("project_id", selectedProjectId);
      setTags(data || []);
      setSelectedTag("");
    };
    fetch();
  }, [selectedProjectId]);

  // Reset on open
  useEffect(() => {
    if (open) {
      setSelectedGroupId("");
      setSelectedProjectId("");
      setTags([]);
      setSelectedTag("");
      setStartHour("09");
      setStartMin("00");
      setEndHour("10");
      setEndMin("00");
    }
  }, [open]);

  const handleSave = async () => {
    if (!user || !selectedProjectId) return;
    const startTime = `${startHour}:${startMin}`;
    const endTime = `${endHour}:${endMin}`;
    if (startTime >= endTime) {
      toast({ title: "시간 오류", description: "종료 시간이 시작 시간보다 늦어야 합니다.", variant: "destructive" });
      return;
    }

    setSaving(true);
    try {
      // Create time slot
      const { data: slot, error: slotErr } = await supabase
        .from("time_slots")
        .insert({
          project_id: selectedProjectId,
          date,
          start_time: startTime,
          end_time: endTime,
          tag: selectedTag || content || null,
          created_by: user.id,
        })
        .select("id")
        .single();

      if (slotErr) throw slotErr;

      // Self-assign
      const { error: assignErr } = await supabase
        .from("assignments")
        .insert({
          time_slot_id: slot.id,
          user_id: user.id,
          assigned_by: "self",
          self_registered: true,
        });

      if (assignErr) throw assignErr;

      toast({ title: "일정이 등록되었습니다" });
      onAdded();
      onOpenChange(false);
    } catch (e: any) {
      toast({ title: "오류", description: e.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const dateFormatted = (() => {
    try {
      return format(new Date(date + "T00:00:00"), "M월 d일 (EEE)", { locale: ko });
    } catch {
      return date;
    }
  })();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="text-base">일정 등록 · {dateFormatted}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {/* Group select */}
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1.5 block">그룹</label>
            <Select value={selectedGroupId} onValueChange={setSelectedGroupId}>
              <SelectTrigger className="h-9 text-sm">
                <SelectValue placeholder="그룹 선택" />
              </SelectTrigger>
              <SelectContent>
                {groups.map((g) => (
                  <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Project select */}
          {selectedGroupId && (
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">프로젝트</label>
              <Select value={selectedProjectId} onValueChange={setSelectedProjectId}>
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue placeholder="프로젝트 선택" />
                </SelectTrigger>
                <SelectContent>
                  {projects.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name} {p.survey_type === "long_term" ? "📅" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Tag select */}
          {selectedProjectId && tags.length > 0 && (
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">태그</label>
              <Select value={selectedTag} onValueChange={setSelectedTag}>
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue placeholder="태그 선택 (선택사항)" />
                </SelectTrigger>
                <SelectContent>
                  {tags.map((t) => (
                    <SelectItem key={t.id} value={t.name}>{t.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Time */}
          {selectedProjectId && (
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">시간</label>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1">
                  <Select value={startHour} onValueChange={setStartHour}>
                    <SelectTrigger className="h-8 w-14 sm:w-16 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>{HOURS.map((h) => <SelectItem key={h} value={h}>{h}</SelectItem>)}</SelectContent>
                  </Select>
                  <span className="text-xs text-muted-foreground">:</span>
                  <Select value={startMin} onValueChange={setStartMin}>
                    <SelectTrigger className="h-8 w-14 sm:w-16 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>{MINUTES.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <span className="text-xs text-muted-foreground">~</span>
                <div className="flex items-center gap-1">
                  <Select value={endHour} onValueChange={setEndHour}>
                    <SelectTrigger className="h-8 w-14 sm:w-16 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>{HOURS.map((h) => <SelectItem key={h} value={h}>{h}</SelectItem>)}</SelectContent>
                  </Select>
                  <span className="text-xs text-muted-foreground">:</span>
                  <Select value={endMin} onValueChange={setEndMin}>
                    <SelectTrigger className="h-8 w-14 sm:w-16 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>{MINUTES.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>
            </div>
          )}

          {/* Content */}
          {selectedProjectId && (
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">내용</label>
              <Input
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="배정 내용 (예: 2차 미팅, 후속 작업 등)"
                className="h-9 text-sm"
              />
            </div>
          )}

          <Button
            onClick={handleSave}
            disabled={!selectedProjectId || saving}
            className="w-full"
            size="sm"
          >
            {saving ? "저장 중..." : "등록"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default AddPersonalScheduleDialog;
