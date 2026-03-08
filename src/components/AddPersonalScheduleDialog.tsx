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
import { cn } from "@/lib/utils";
import { MapPin, Clock, Check } from "lucide-react";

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

interface TimeSlot {
  id: string;
  date: string;
  start_time: string;
  end_time: string;
  tag: string | null;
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

  // Track which slots user is already assigned to
  const [assignedSlotIds, setAssignedSlotIds] = useState<Set<string>>(new Set());
  const [existingSlots, setExistingSlots] = useState<TimeSlot[]>([]);
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);

  const selectedProject = projects.find((p) => p.id === selectedProjectId);
  const isLongTerm = selectedProject?.survey_type === "long_term";
  const isSlotBased = selectedProject && !isLongTerm;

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
        .eq("hidden", false);
      setProjects(data || []);
      setSelectedProjectId("");
      setTags([]);
      setSelectedTag("");
      setExistingSlots([]);
      setSelectedSlotId(null);
    };
    fetch();
  }, [selectedGroupId]);

  // Fetch tags (for long_term) or existing slots (for other types) when project changes
  useEffect(() => {
    if (!selectedProjectId) {
      setTags([]);
      setSelectedTag("");
      setExistingSlots([]);
      setSelectedSlotId(null);
      return;
    }

    const proj = projects.find((p) => p.id === selectedProjectId);

    if (proj?.survey_type === "long_term") {
      // Fetch tags for long-term
      const fetchTags = async () => {
        const { data } = await supabase
          .from("project_tags")
          .select("id, name, project_id")
          .eq("project_id", selectedProjectId);
        setTags(data || []);
        setSelectedTag("");
      };
      fetchTags();
      setExistingSlots([]);
      setSelectedSlotId(null);
    } else {
      // Fetch existing time slots + check which ones user is already assigned to
      setLoadingSlots(true);
      const fetchSlots = async () => {
        const { data: slotsData } = await supabase
          .from("time_slots")
          .select("id, date, start_time, end_time, tag, project_id")
          .eq("project_id", selectedProjectId)
          .eq("date", date)
          .order("start_time");

        const slots = slotsData || [];
        setExistingSlots(slots);

        // Check existing assignments
        if (slots.length > 0 && user) {
          const slotIds = slots.map((s) => s.id);
          const { data: myAssigns } = await supabase
            .from("assignments")
            .select("time_slot_id")
            .eq("user_id", user.id)
            .in("time_slot_id", slotIds);
          setAssignedSlotIds(new Set((myAssigns || []).map((a) => a.time_slot_id)));
        } else {
          setAssignedSlotIds(new Set());
        }

        setSelectedSlotId(null);
        setLoadingSlots(false);
      };
      fetchSlots();
      setTags([]);
      setSelectedTag("");
    }
  }, [selectedProjectId, date, projects]);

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
      setContent("");
      setExistingSlots([]);
      setSelectedSlotId(null);
    }
  }, [open]);

  const handleSave = async () => {
    if (!user || !selectedProjectId) return;

    // Slot-based: self-assign to existing slot
    if (isSlotBased) {
      if (!selectedSlotId) {
        toast({ title: "슬롯을 선택해주세요", variant: "destructive" });
        return;
      }
      setSaving(true);
      try {
        const { error } = await supabase
          .from("assignments")
          .insert({
            time_slot_id: selectedSlotId,
            user_id: user.id,
            assigned_by: "self",
            self_registered: true,
          });
        if (error) throw error;
        toast({ title: "일정이 등록되었습니다" });
        onAdded();
        onOpenChange(false);
      } catch (e: any) {
        toast({ title: "오류", description: e.message, variant: "destructive" });
      } finally {
        setSaving(false);
      }
      return;
    }

    // Long-term: create slot + self-assign
    const startTime = `${startHour}:${startMin}`;
    const endTime = `${endHour}:${endMin}`;
    if (startTime >= endTime) {
      toast({ title: "시간 오류", description: "종료 시간이 시작 시간보다 늦어야 합니다.", variant: "destructive" });
      return;
    }

    setSaving(true);
    try {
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

  const formatSlotTime = (t: string) => t.slice(0, 5);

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
                      {p.name}
                      {p.survey_type === "long_term" ? " 📅" : p.survey_type === "meeting" ? " 🤝" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Slot-based projects: show existing slots to pick */}
          {isSlotBased && (
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">
                시간대 선택
              </label>
              {loadingSlots ? (
                <p className="text-xs text-muted-foreground py-3 text-center">로딩 중...</p>
              ) : existingSlots.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border p-4 text-center">
                  <p className="text-xs text-muted-foreground">해당 날짜에 등록된 시간대가 없습니다</p>
                </div>
              ) : (
                <div className="space-y-1.5 max-h-[200px] overflow-y-auto">
                  {existingSlots.map((slot) => {
                    const isSelected = selectedSlotId === slot.id;
                    const isAlreadyAssigned = assignedSlotIds.has(slot.id);
                    return (
                      <button
                        key={slot.id}
                        type="button"
                        disabled={isAlreadyAssigned}
                        onClick={() => !isAlreadyAssigned && setSelectedSlotId(isSelected ? null : slot.id)}
                        className={cn(
                          "w-full flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-all",
                          isAlreadyAssigned
                            ? "border-border bg-muted/30 opacity-60 cursor-not-allowed"
                            : isSelected
                            ? "border-primary bg-primary/5 ring-1 ring-primary/20"
                            : "border-border hover:border-primary/30 hover:bg-muted/30"
                        )}
                      >
                        <div className={cn(
                          "w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors",
                          isAlreadyAssigned
                            ? "border-muted-foreground/30 bg-muted-foreground/20"
                            : isSelected ? "border-primary bg-primary" : "border-muted-foreground/30"
                        )}>
                          {(isSelected || isAlreadyAssigned) && <Check className={cn("h-3 w-3", isAlreadyAssigned ? "text-muted-foreground" : "text-primary-foreground")} />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5">
                            <Clock className="h-3 w-3 text-muted-foreground shrink-0" />
                            <span className={cn(
                              "text-sm font-medium",
                              isAlreadyAssigned ? "text-muted-foreground" : isSelected ? "text-primary" : "text-foreground"
                            )}>
                              {formatSlotTime(slot.start_time)} - {formatSlotTime(slot.end_time)}
                            </span>
                            {isAlreadyAssigned && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground font-medium">등록됨</span>
                            )}
                          </div>
                          {slot.tag && (
                            <div className="flex items-center gap-1 mt-0.5">
                              <MapPin className="h-2.5 w-2.5 text-muted-foreground shrink-0" />
                              <span className="text-[11px] text-muted-foreground truncate">{slot.tag}</span>
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Long-term: tag select */}
          {isLongTerm && tags.length > 0 && (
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

          {/* Long-term: manual time entry */}
          {isLongTerm && (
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

          {/* Long-term: content */}
          {isLongTerm && (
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
            disabled={!selectedProjectId || saving || (isSlotBased && !selectedSlotId)}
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
