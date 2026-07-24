import { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, Clock, Users, FolderOpen, Settings2, Link2, Check, MapPin, X, Plus, UserPlus, UserMinus, CalendarDays, AlertTriangle, Pencil, Hourglass, CircleDashed } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Checkbox } from "@/components/ui/checkbox";
import { Card } from "@/components/ui/card";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { format, parseISO } from "date-fns";
import { ko } from "date-fns/locale";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";
import AddTimeSlotsDialog from "./AddTimeSlotsDialog";
import ManageTimeSlotsDialog from "./ManageTimeSlotsDialog";
import AvailabilityGrid from "./AvailabilityGrid";
import AssignmentEditor from "./AssignmentEditor";
import MyScheduleView from "./MyScheduleView";
import WeeklyAvailabilityInput from "./WeeklyAvailabilityInput";
import LongTermQueryView from "./LongTermQueryView";
import MeetingResultView from "./MeetingResultView";
import MeetingFreeInputGrid from "./MeetingFreeInputGrid";
import MeetingOverlapWizard from "./MeetingOverlapWizard";
import NonRespondentSection from "./NonRespondentSection";
import MemberAvailabilitySheet from "./MemberAvailabilitySheet";
import RotateCodeButton from "./RotateCodeButton";
import AssignmentAuditDialog from "./AssignmentAuditDialog";
import SwapRequestsSection from "./SwapRequestsSection";

interface ProjectViewProps {
  projectId: string;
  onBack: () => void;
}

interface ProjectData {
  id: string;
  name: string;
  description: string | null;
  status: string;
  response_deadline: string | null;
  group_id: string;
  use_preference: boolean;
  use_unavailable: boolean;
  show_all_assignments: boolean;
  share_code: string | null;
  survey_type: string;
  allow_late_response: boolean;
  created_by: string;
  meeting_mode: string;
  meeting_date_start: string | null;
  meeting_date_end: string | null;
  meeting_dates: string[] | null;
  show_non_respondents: boolean;
  non_respondent_admin_only: boolean;
  swap_mode?: string;
}

interface MemberProfile {
  user_id: string;
  display_name: string | null;
  role: string;
}

interface AllGroupMember {
  user_id: string;
  display_name: string | null;
  role: string;
}

const hasMeetingDates = (p: ProjectData) =>
  (p.meeting_date_start && p.meeting_date_end) || (p.meeting_dates && p.meeting_dates.length > 0);

/* ---------- Sub-component: dual-mode date picker ---------- */
const MeetingDateSetup = ({ project, setProject, startPopoverOpen, setStartPopoverOpen, endPopoverOpen, setEndPopoverOpen }: {
  project: ProjectData;
  setProject: (p: ProjectData) => void;
  startPopoverOpen: boolean;
  setStartPopoverOpen: (v: boolean) => void;
  endPopoverOpen: boolean;
  setEndPopoverOpen: (v: boolean) => void;
}) => {
  const [mode, setMode] = useState<"range" | "individual">("range");
  const [pickedDates, setPickedDates] = useState<Date[]>([]);
  const [calOpen, setCalOpen] = useState(false);

  const toggleDate = (date: Date) => {
    const key = format(date, "yyyy-MM-dd");
    setPickedDates(prev => {
      const exists = prev.find(d => format(d, "yyyy-MM-dd") === key);
      return exists ? prev.filter(d => format(d, "yyyy-MM-dd") !== key) : [...prev, date];
    });
  };

  const saveIndividualDates = async () => {
    if (pickedDates.length === 0) return;
    const sorted = pickedDates.map(d => format(d, "yyyy-MM-dd")).sort();
    const { error } = await supabase.from("projects").update({ meeting_dates: sorted, meeting_date_start: sorted[0], meeting_date_end: sorted[sorted.length - 1] } as any).eq("id", project.id);
    if (!error) {
      setProject({ ...project, meeting_dates: sorted, meeting_date_start: sorted[0], meeting_date_end: sorted[sorted.length - 1] });
    }
  };

  return (
    <Card className="p-4 border">
      <h4 className="text-sm font-semibold text-foreground mb-3">후보 날짜 설정</h4>
      <div className="flex items-center gap-1.5 mb-3">
        <button onClick={() => setMode("range")} className={cn("text-xs font-medium px-2.5 py-1 rounded-full border transition-colors", mode === "range" ? "bg-primary text-primary-foreground border-primary" : "bg-secondary text-foreground border-border")}>기간 선택</button>
        <button onClick={() => setMode("individual")} className={cn("text-xs font-medium px-2.5 py-1 rounded-full border transition-colors", mode === "individual" ? "bg-primary text-primary-foreground border-primary" : "bg-secondary text-foreground border-border")}>날짜 개별 선택</button>
      </div>

      {mode === "range" ? (
        <div className="flex flex-wrap items-center gap-2">
          <Popover open={startPopoverOpen} onOpenChange={setStartPopoverOpen}>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" className={cn("h-9 text-xs gap-1.5 min-w-[130px] justify-start", !project.meeting_date_start && "text-muted-foreground")}>
                <CalendarDays className="h-3.5 w-3.5" />
                {project.meeting_date_start ? format(parseISO(project.meeting_date_start), "M월 d일 (EEE)", { locale: ko }) : "시작일 선택"}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar mode="single" selected={project.meeting_date_start ? parseISO(project.meeting_date_start) : undefined}
                onSelect={(date) => {
                  if (!date) return;
                  const val = format(date, "yyyy-MM-dd");
                  supabase.from("projects").update({ meeting_date_start: val, meeting_dates: null } as any).eq("id", project.id).then(() => {
                    setProject({ ...project, meeting_date_start: val, meeting_dates: null });
                  });
                  setStartPopoverOpen(false);
                }}
                className={cn("p-3 pointer-events-auto")} />
            </PopoverContent>
          </Popover>
          <span className="text-xs text-muted-foreground">~</span>
          <Popover open={endPopoverOpen} onOpenChange={setEndPopoverOpen}>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" className={cn("h-9 text-xs gap-1.5 min-w-[130px] justify-start", !project.meeting_date_end && "text-muted-foreground")}>
                <CalendarDays className="h-3.5 w-3.5" />
                {project.meeting_date_end ? format(parseISO(project.meeting_date_end), "M월 d일 (EEE)", { locale: ko }) : "종료일 선택"}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar mode="single" selected={project.meeting_date_end ? parseISO(project.meeting_date_end) : undefined}
                onSelect={(date) => {
                  if (!date) return;
                  const val = format(date, "yyyy-MM-dd");
                  supabase.from("projects").update({ meeting_date_end: val, meeting_dates: null } as any).eq("id", project.id).then(() => {
                    setProject({ ...project, meeting_date_end: val, meeting_dates: null });
                  });
                  setEndPopoverOpen(false);
                }}
                disabled={(date) => project.meeting_date_start ? date < parseISO(project.meeting_date_start) : false}
                className={cn("p-3 pointer-events-auto")} />
            </PopoverContent>
          </Popover>
        </div>
      ) : (
        <div className="space-y-3">
          <Popover open={calOpen} onOpenChange={setCalOpen}>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" className="h-9 text-xs gap-1.5">
                <CalendarDays className="h-3.5 w-3.5" />
                캘린더에서 날짜 선택
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                mode="multiple"
                selected={pickedDates}
                onSelect={(dates) => { if (dates) setPickedDates(dates); }}
                className={cn("p-3 pointer-events-auto")} />
            </PopoverContent>
          </Popover>
          {pickedDates.length > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-1.5">
                {pickedDates.sort((a, b) => a.getTime() - b.getTime()).map(d => (
                  <span key={format(d, "yyyy-MM-dd")} className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full bg-primary/10 text-primary border border-primary/20">
                    {format(d, "M/d (EEE)", { locale: ko })}
                    <button onClick={() => toggleDate(d)} className="hover:text-destructive"><X className="h-3 w-3" /></button>
                  </span>
                ))}
              </div>
              <Button size="sm" className="text-xs" onClick={saveIndividualDates}>
                {pickedDates.length}일 확정
              </Button>
            </div>
          )}
        </div>
      )}
    </Card>
  );
};

const ProjectView = ({ projectId, onBack }: ProjectViewProps) => {
  const { user } = useAuth();
  const [project, setProject] = useState<ProjectData | null>(null);
  const [members, setMembers] = useState<MemberProfile[]>([]);
  const [slotCount, setSlotCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [copiedLink, setCopiedLink] = useState(false);
  const [gridSlots, setGridSlots] = useState<any[]>([]);
  const [gridAvailability, setGridAvailability] = useState<any[]>([]);
  const [gridMembers, setGridMembers] = useState<any[]>([]);
  const [projectTags, setProjectTags] = useState<{id: string;name: string;}[]>([]);
  const [newTagName, setNewTagName] = useState("");
  const [showMemberManage, setShowMemberManage] = useState(false);
  const [selectedMember, setSelectedMember] = useState<{user_id: string;display_name: string;} | null>(null);
  const [startPopoverOpen, setStartPopoverOpen] = useState(false);
  const [endPopoverOpen, setEndPopoverOpen] = useState(false);
  const [allGroupMembers, setAllGroupMembers] = useState<AllGroupMember[]>([]);
  const [pendingModeSwitch, setPendingModeSwitch] = useState<"vote" | "free" | null>(null);
  const [editingMyName, setEditingMyName] = useState(false);
  const [myProjectName, setMyProjectName] = useState("");
  const [editingProjectName, setEditingProjectName] = useState(false);
  const [projectNameInput, setProjectNameInput] = useState("");
  const [editorExpanded, setEditorExpanded] = useState(false);

  const handleDataLoaded = useCallback((slots: any[], avail: any[], mems: any[]) => {
    setGridSlots(slots);
    setGridAvailability(avail);
    setGridMembers(mems.map((m: any) => ({ user_id: m.user_id, display_name: m.display_name || "이름 없음" })));
  }, []);

  const fetchProject = async () => {
    try {
      const { data: proj } = await supabase.
      from("projects").
      select("id, name, description, status, response_deadline, group_id, use_preference, use_unavailable, show_all_assignments, share_code, survey_type, allow_late_response, created_by, meeting_mode, meeting_date_start, meeting_date_end, meeting_dates, show_non_respondents, non_respondent_admin_only, swap_mode").
      eq("id", projectId).
      single();

      if (proj) {
        setProject(proj);

        // Check if current user is project admin (creator or group admin)
        if (user) {
          const { data: membership } = await supabase.
          from("group_members").
          select("role").
          eq("group_id", proj.group_id).
          eq("user_id", user.id).
          single();

          const isGroupAdmin = membership?.role === "admin";
          const isProjectCreator = proj.created_by === user.id;
          setIsAdmin(isGroupAdmin || isProjectCreator);
        }

        // Fetch group members with profiles (for admin management)
        const { data: groupMembers } = await supabase.
        from("group_members").
        select("user_id, role, display_name").
        eq("group_id", proj.group_id);

        const userIds = (groupMembers || []).map((m) => m.user_id);
        const { data: profiles } = userIds.length > 0 ?
        await supabase.from("profiles").select("user_id, display_name").in("user_id", userIds) :
        { data: [] };

        const allGM = (groupMembers || []).map((m) => ({
          user_id: m.user_id,
          display_name: m.display_name || profiles?.find((p) => p.user_id === m.user_id)?.display_name || "이름 없음",
          role: m.role
        }));
        setAllGroupMembers(allGM);

        // Fetch project members (with display_name)
        const { data: projMembers } = await supabase.
        from("project_members").
        select("user_id, display_name").
        eq("project_id", proj.id);

        if (projMembers && projMembers.length > 0) {
          const projMemberIds = projMembers.map((pm: any) => pm.user_id);
          // Project-level display_name > group-level > profile-level
          setMembers(allGM.filter((m) => projMemberIds.includes(m.user_id)).map((m) => {
            const pmName = (projMembers as any[]).find((pm: any) => pm.user_id === m.user_id)?.display_name;
            return pmName ? { ...m, display_name: pmName } : m;
          }));
        } else {
          // Fallback: if no project_members rows, show all group members (backward compat)
          setMembers(allGM);
        }

        // Count time slots
        const { count } = await supabase.
        from("time_slots").
        select("id", { count: "exact", head: true }).
        eq("project_id", proj.id);

        setSlotCount(count || 0);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const fetchTags = async () => {
    if (!project) return;
    const { data } = await supabase.
    from("project_tags").
    select("id, name").
    eq("project_id", project.id).
    order("name");
    setProjectTags(data || []);
  };

  useEffect(() => {
    fetchProject();
  }, [projectId, refreshKey]);

  useEffect(() => {
    if (project) fetchTags();
  }, [project?.id]);

  const togglePreference = async () => {
    if (!project) return;
    const newVal = !project.use_preference;
    const { error } = await supabase.
    from("projects").
    update({ use_preference: newVal }).
    eq("id", project.id);

    if (error) {
      toast({ title: "오류", description: error.message, variant: "destructive" });
      return;
    }
    setProject({ ...project, use_preference: newVal });
    toast({ title: newVal ? "'선호' 옵션을 활성화했습니다" : "'선호' 옵션을 비활성화했습니다" });
  };

  const toggleShowAll = async () => {
    if (!project) return;
    const newVal = !project.show_all_assignments;
    const { error } = await supabase.
    from("projects").
    update({ show_all_assignments: newVal }).
    eq("id", project.id);

    if (error) {
      toast({ title: "오류", description: error.message, variant: "destructive" });
      return;
    }
    setProject({ ...project, show_all_assignments: newVal });
    toast({ title: newVal ? "전체 일정 공개 활성화" : "전체 일정 공개 비활성화" });
  };

  const toggleAllowLateResponse = async () => {
    if (!project) return;
    const newVal = !project.allow_late_response;
    const { error } = await supabase.
    from("projects").
    update({ allow_late_response: newVal }).
    eq("id", project.id);

    if (error) {
      toast({ title: "오류", description: error.message, variant: "destructive" });
      return;
    }
    setProject({ ...project, allow_late_response: newVal });
    toast({ title: newVal ? "마감일 이후에도 응답 가능" : "마감일 이후 응답 차단" });
  };
  const addTag = async () => {
    if (!project || !newTagName.trim()) return;
    const { error } = await supabase.
    from("project_tags").
    insert({ project_id: project.id, name: newTagName.trim() } as any);
    if (error) {
      toast({ title: "오류", description: error.message, variant: "destructive" });
      return;
    }
    setNewTagName("");
    fetchTags();
  };

  const removeTag = async (tagId: string) => {
    const tag = projectTags.find((t) => t.id === tagId);
    if (tag && project) {
      // Clear this tag from all time_slots that use it
      await supabase.
      from("time_slots").
      update({ tag: null }).
      eq("project_id", project.id).
      eq("tag", tag.name);
    }
    await supabase.from("project_tags").delete().eq("id", tagId);
    fetchTags();
  };


  const copyShareLink = () => {
    if (!project?.share_code) return;
    const url = `${window.location.origin}/p/${project.share_code}`;
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    toast({ title: "공유 링크가 복사되었습니다" });
    setTimeout(() => setCopiedLink(false), 2000);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="animate-pulse text-muted-foreground">로딩 중...</div>
      </div>);

  }

  if (!project) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-muted-foreground">프로젝트를 찾을 수 없습니다</div>
      </div>);

  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card/80 backdrop-blur-md sticky top-0 z-40">
        <div className="container mx-auto px-4 sm:px-6">
          {/* Row 1: Back + Title + Status */}
          <div className="flex items-center gap-2 sm:gap-3 h-12 sm:h-14">
            <button onClick={onBack} className="text-muted-foreground hover:text-foreground transition-colors shrink-0">
              <ArrowLeft className="h-5 w-5" />
            </button>
            <FolderOpen className="text-primary shrink-0 hidden sm:block w-[17px] h-[17px]" />
            {editingProjectName ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const trimmed = projectNameInput.trim();
                  if (!trimmed || !project) return;
                  const { error } = await supabase.from("projects").update({ name: trimmed }).eq("id", project.id);
                  if (error) {
                    toast({ title: "이름 변경 실패", description: error.message, variant: "destructive" });
                  } else {
                    setProject({ ...project, name: trimmed });
                    toast({ title: "프로젝트 이름이 변경되었습니다" });
                  }
                  setEditingProjectName(false);
                }}
                className="flex items-center gap-1 min-w-0 flex-1"
              >
                <Input
                  autoFocus
                  value={projectNameInput}
                  onChange={(e) => setProjectNameInput(e.target.value)}
                  onBlur={async () => {
                    const trimmed = projectNameInput.trim();
                    if (!trimmed || !project) { setEditingProjectName(false); return; }
                    const { error } = await supabase.from("projects").update({ name: trimmed }).eq("id", project.id);
                    if (error) {
                      toast({ title: "이름 변경 실패", description: error.message, variant: "destructive" });
                    } else {
                      setProject({ ...project, name: trimmed });
                      toast({ title: "프로젝트 이름이 변경되었습니다" });
                    }
                    setEditingProjectName(false);
                  }}
                  className="h-7 sm:h-8 text-sm sm:text-lg font-bold px-2"
                />
              </form>
            ) : (
              <span
                className={cn("font-bold text-foreground text-sm truncate min-w-0 flex-1 sm:text-lg", isAdmin && "cursor-pointer hover:text-primary transition-colors")}
                onClick={() => {
                  if (isAdmin && project) {
                    setProjectNameInput(project.name);
                    setEditingProjectName(true);
                  }
                }}
                title={isAdmin ? "클릭하여 이름 수정" : undefined}
              >
                {project.name}
                {isAdmin && <Pencil className="inline h-3 w-3 ml-1.5 opacity-40" />}
              </span>
            )}
            <span
              className={`text-[10px] sm:text-xs px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full font-medium whitespace-nowrap shrink-0 ${
              project.status === "수집 중" ?
              "bg-primary/10 text-primary border border-primary/20" :
              project.status === "배정 중" ?
              "bg-slot-conflict/10 text-slot-conflict border border-slot-conflict/20" :
              "bg-primary text-primary-foreground"}`
              }>
              
              {project.status}
            </span>
          </div>
          {/* Row 2: Action buttons (mobile: scrollable row below title) */}
          <div className="flex items-center gap-1.5 sm:gap-2 pb-4 sm:pb-3 sm:-mt-1 overflow-x-auto">
            {isAdmin &&
            <>
                <Button
                size="sm"
                variant="ghost"
                className="gap-1 text-xs px-2 h-7 sm:h-8 shrink-0"
                onClick={() => setShowSettings(!showSettings)}>
                
                  <Settings2 className="h-3.5 w-3.5" />
                  <span>설정</span>
                </Button>
                {project.survey_type !== "long_term" && project.meeting_mode !== "free" &&
              <>
                <AddTimeSlotsDialog
                  projectId={project.id}
                  surveyType={(project as any).survey_type || "time"}
                  onCreated={() => setRefreshKey((k) => k + 1)} />
                <ManageTimeSlotsDialog
                  projectId={project.id}
                  surveyType={(project as any).survey_type || "time"}
                  onUpdated={() => setRefreshKey((k) => k + 1)} />
              </>
              }
              </>
            }
            <Button
              size="sm"
              variant="outline"
              className="gap-1 text-xs px-2 h-7 sm:h-8 shrink-0"
              onClick={copyShareLink}>
              
              {copiedLink ? <Check className="h-3 w-3" /> : <Link2 className="h-3 w-3" />}
              {copiedLink ? "복사됨" : "공유"}
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 sm:px-6 py-6 sm:py-8 max-w-6xl">
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          {/* Admin settings panel */}
          {isAdmin && showSettings &&
          <Card className="p-4 border mb-6">
              <h4 className="text-sm font-semibold text-foreground mb-3">프로젝트 설정</h4>
              <div className="space-y-2.5">
                {/* Row template: Switch + Label (shrink-0) + Description */}
                <div className="flex items-start gap-2">
                    <Switch id="non-respondent-admin-only" checked={project.non_respondent_admin_only} onCheckedChange={async () => {
                  const newVal = !project.non_respondent_admin_only;
                  const { error } = await supabase.from("projects").update({ non_respondent_admin_only: newVal } as any).eq("id", project.id);
                  if (error) {toast({ title: "오류", description: error.message, variant: "destructive" });return;}
                  setProject({ ...project, non_respondent_admin_only: newVal });
                }} className="mt-0.5 shrink-0" />
                    <Label htmlFor="non-respondent-admin-only" className="text-[13px] cursor-pointer shrink-0 whitespace-nowrap">관리자 전용</Label>
                    <span className="text-[11px] sm:text-xs text-muted-foreground truncate">
                      {project.non_respondent_admin_only ? "관리자만 볼 수 있음" : "모든 구성원이 볼 수 있음"}
                    </span>
                  </div>
                <div className="flex items-start gap-2">
                  <Switch id="use-preference" checked={project.use_preference} onCheckedChange={togglePreference} className="mt-0.5 shrink-0" />
                  <Label htmlFor="use-preference" className="text-[13px] cursor-pointer shrink-0 whitespace-nowrap">'선호' 옵션</Label>
                  <span className="text-[11px] sm:text-xs text-muted-foreground truncate">선호 표시 가능</span>
                </div>
                <div className="flex items-start gap-2">
                  <Switch id="use-unavailable" checked={project.use_unavailable} onCheckedChange={async () => {
                  const newVal = !project.use_unavailable;
                  const { error } = await supabase.from("projects").update({ use_unavailable: newVal } as any).eq("id", project.id);
                  if (error) {toast({ title: "오류", description: error.message, variant: "destructive" });return;}
                  setProject({ ...project, use_unavailable: newVal });
                }} />
                  <Label htmlFor="use-unavailable" className="text-[13px] cursor-pointer shrink-0 whitespace-nowrap">'불가' 옵션</Label>
                  <span className="text-[11px] sm:text-xs text-muted-foreground truncate">불가 표시 가능</span>
                </div>
                <div className="flex items-start gap-2">
                  <Switch id="show-all" checked={project.show_all_assignments} onCheckedChange={toggleShowAll} className="mt-0.5 shrink-0" />
                  <Label htmlFor="show-all" className="text-[13px] cursor-pointer shrink-0 whitespace-nowrap">전체 일정 공개</Label>
                  <span className="text-[11px] sm:text-xs text-muted-foreground truncate">
                    {project.show_all_assignments ? "모든 구성원이 전체 배정을 볼 수 있음" : "각자 자신의 배정만 볼 수 있음"}
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <Switch id="allow-late" checked={project.allow_late_response} onCheckedChange={toggleAllowLateResponse} className="mt-0.5 shrink-0" />
                  <Label htmlFor="allow-late" className="text-[13px] cursor-pointer shrink-0 whitespace-nowrap">마감 후 응답</Label>
                  <span className="text-[11px] sm:text-xs text-muted-foreground truncate">
                    {project.allow_late_response ? "마감일이 지나도 응답 가능" : "마감일이 지나면 응답 불가"}
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <Switch id="show-non-respondents" checked={project.show_non_respondents} onCheckedChange={async () => {
                  const newVal = !project.show_non_respondents;
                  const { error } = await supabase.from("projects").update({ show_non_respondents: newVal } as any).eq("id", project.id);
                  if (error) {toast({ title: "오류", description: error.message, variant: "destructive" });return;}
                  setProject({ ...project, show_non_respondents: newVal });
                }} className="mt-0.5 shrink-0" />
                  <Label htmlFor="show-non-respondents" className="text-[13px] cursor-pointer shrink-0 whitespace-nowrap">미응답자 표시</Label>
                  <span className="text-[11px] sm:text-xs text-muted-foreground truncate">미응답자 목록을 표시합니다</span>
                </div>
                {/* Admin tools: rotate share code, view audit log */}
                <div className="pt-3 mt-3 border-t border-border/40 flex flex-wrap items-center gap-2">
                  <span className="text-[11px] text-muted-foreground mr-1">관리자 도구</span>
                  <AssignmentAuditDialog projectId={project.id} />
                  {project.share_code && (
                    <RotateCodeButton
                      kind="project"
                      targetId={project.id}
                      targetName={project.name}
                      variant="outline"
                      className="gap-1 text-xs h-7 sm:h-8 text-muted-foreground hover:text-destructive"
                      label="공유 코드 재발급"
                      onRotated={(newCode) => setProject({ ...project, share_code: newCode })}
                    />
                  )}
                </div>
              </div>
            </Card>
          }

          {/* Stats */}
          <div className="grid grid-cols-3 gap-2 sm:gap-4 mb-6 sm:mb-8 max-w-lg">
            <Card className="p-3 text-center border">
              <p className="text-2xl font-bold text-foreground">{members.length}</p>
              <p className="text-xs text-muted-foreground">참여 인원</p>
            </Card>
            <Card className="p-3 text-center border">
              <p className="text-2xl font-bold text-foreground">{slotCount}</p>
              <p className="text-xs text-muted-foreground">
                {(project as any).survey_type === "date" ? "날짜 슬롯" : "시간 슬롯"}
              </p>
            </Card>
            <Card className="p-3 text-center border">
              <div className="flex items-center justify-center h-8">
                {project.status === "배정 완료" ? (
                  <Check className="h-7 w-7 text-primary" strokeWidth={2.5} />
                ) : project.status === "배정 중" ? (
                  <Hourglass className="h-6 w-6 text-primary" strokeWidth={2} />
                ) : (
                  <CircleDashed className="h-6 w-6 text-muted-foreground" strokeWidth={2} />
                )}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                {project.status === "배정 중" ? "배정 임시저장" : "배정 상태"}
              </p>
            </Card>
          </div>

          {/* Description */}
          {project.description &&
          <Card className="p-4 border mb-6">
              <p className="text-sm text-muted-foreground">{project.description}</p>
            </Card>
          }

          {/* Deadline */}
          {project.response_deadline &&
          <Card className="mb-6 p-3 border border-primary/20 bg-primary/5 inline-flex">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-full bg-primary/10">
                  <Clock className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">응답 마감</p>
                  <p className="text-sm font-semibold text-foreground">
                    {new Date(project.response_deadline).toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric", weekday: "long" })}
                    {" "}
                    <span className="text-primary">
                      {new Date(project.response_deadline).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", hour12: false })}
                    </span>
                  </p>
                </div>
              </div>
            </Card>
          }

          {/* Long-term project view */}
          {project.survey_type === "long_term" ?
          <div className="mb-8 space-y-6">
              {/* Member input */}
              <WeeklyAvailabilityInput projectId={project.id} onSaved={() => setRefreshKey((k) => k + 1)} />

              {/* Admin query view */}
              {isAdmin &&
            <LongTermQueryView
              projectId={project.id}
              groupId={project.group_id}
              isAdmin={isAdmin}
              key={refreshKey} />

            }
            </div> :
          project.survey_type === "meeting" ? (
          /* Meeting time finder view */
          <>
              {/* Mode toggle for admin */}
              {isAdmin &&
            <div className="flex items-center gap-2 mb-4">
                  <span className="font-medium text-muted-foreground text-sm">모드:</span>
                  <div className="flex items-center bg-muted/50 rounded-md p-0.5">
                    <button
                  onClick={() => {
                    if (project.meeting_mode === "vote" || !project.meeting_mode) return;
                    setPendingModeSwitch("vote");
                  }}
                  className={cn("font-medium px-3 py-1.5 rounded transition-colors text-sm",
                  project.meeting_mode === "vote" || !project.meeting_mode ?
                  "bg-background text-foreground shadow-sm" :
                  "text-muted-foreground hover:text-foreground"
                  )}>
                  후보 투표</button>
                    <button
                  onClick={() => {
                    if (project.meeting_mode === "free") return;
                    setPendingModeSwitch("free");
                  }}
                  className={cn("font-medium px-3 py-1.5 rounded transition-colors text-sm",
                  project.meeting_mode === "free" ?
                  "bg-background text-foreground shadow-sm" :
                  "text-muted-foreground hover:text-foreground"
                  )}>
                  자유 입력</button>
                  </div>
                </div>
            }

              {/* Mode switch confirmation dialog */}
              <AlertDialog open={!!pendingModeSwitch} onOpenChange={(open) => !open && setPendingModeSwitch(null)}>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle className="flex items-center gap-2">
                      <AlertTriangle className="h-5 w-5 text-destructive" />
                      모드 변경 확인
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                      {pendingModeSwitch === "vote"
                        ? "후보 투표 모드로 변경하면 기존 자유 입력 응답 데이터가 모두 초기화됩니다."
                        : "자유 입력 모드로 변경하면 기존 후보 투표 시간대와 응답 데이터가 모두 초기화됩니다."}
                      {" "}이 작업은 되돌릴 수 없습니다.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>취소</AlertDialogCancel>
                    <AlertDialogAction
                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                      onClick={async () => {
                        const newMode = pendingModeSwitch!;
                        setPendingModeSwitch(null);

                        // Delete existing data based on current mode
                        if (newMode === "free") {
                          // Switching to free: delete vote-mode time_slots (and cascading availability/assignments)
                          await supabase.from("time_slots").delete().eq("project_id", project.id);
                        } else {
                          // Switching to vote: delete free-mode meeting_availability and date config
                          await supabase.from("meeting_availability").delete().eq("project_id", project.id);
                          await supabase.from("projects").update({ meeting_date_start: null, meeting_date_end: null, meeting_dates: null } as any).eq("id", project.id);
                        }

                        // Update mode
                        await supabase.from("projects").update({ meeting_mode: newMode } as any).eq("id", project.id);
                        setProject({ ...project, meeting_mode: newMode, ...(newMode === "vote" ? { meeting_date_start: null, meeting_date_end: null, meeting_dates: null } : {}) });
                        setRefreshKey((k) => k + 1);
                        toast({ title: `${newMode === "vote" ? "후보 투표" : "자유 입력"} 모드로 변경되었습니다` });
                      }}>
                      모드 변경
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>

              {/* Non-admin: show current mode label */}
              {!isAdmin && project.meeting_mode === "free" &&
            <div className="mb-4">
                  <span className="text-[10px] px-2 py-1 rounded bg-muted text-muted-foreground font-medium">자유 입력 모드</span>
                </div>
            }

              {project.meeting_mode === "vote" || !project.meeting_mode ? (
            /* Mode 1: Vote mode (existing) */
            <>
                  {slotCount > 0 ?
              <div className="mb-8 space-y-6">
                      <AvailabilityGrid
                  key={refreshKey}
                  projectId={project.id}
                  usePreference={false}
                  useUnavailable={project.use_unavailable}
                  isAdmin={isAdmin}
                  surveyType="time"
                  responseDeadline={project.response_deadline}
                  allowLateResponse={project.allow_late_response}
                  onDataLoaded={handleDataLoaded} />
                
                      <MeetingResultView
                  key={`meeting-${refreshKey}`}
                  projectId={project.id}
                  groupId={project.group_id}
                  isAdmin={isAdmin}
                  anonymousResults={(project as any).anonymous_results ?? false}
                  allowVisibilityChange={(project as any).allow_visibility_change ?? true} />
                
                    </div> :

              <Card className="p-8 text-center border mb-8">
                      <Users className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
                      <p className="text-sm text-muted-foreground">후보 시간대를 등록해주세요</p>
                      {isAdmin &&
                <p className="text-xs text-muted-foreground/60 mt-1">
                          상단의 "시간 슬롯 추가" 버튼으로 후보 시간대를 등록하세요
                        </p>
                }
                    </Card>
              }
                </>) : (

            /* Mode 2: Free input mode */
            <div className="mb-8 space-y-6">
                  {/* Date setup (admin) */}
                  {isAdmin && !hasMeetingDates(project) &&
              <MeetingDateSetup project={project} setProject={setProject} startPopoverOpen={startPopoverOpen} setStartPopoverOpen={setStartPopoverOpen} endPopoverOpen={endPopoverOpen} setEndPopoverOpen={setEndPopoverOpen} />
              }

                  {hasMeetingDates(project) ?
              <>
                      {/* Admin: show date summary & change */}
                      {isAdmin &&
                <div className="flex items-center gap-2 text-xs text-muted-foreground flex-wrap">
                          <span className="text-sm">
                            {project.meeting_dates && project.meeting_dates.length > 0
                              ? `선택 날짜: ${project.meeting_dates.sort().map(d => format(parseISO(d), "M/d", { locale: ko })).join(", ")}`
                              : `기간: ${project.meeting_date_start} ~ ${project.meeting_date_end}`}
                          </span>
                          <button
                    className="text-primary hover:underline text-sm"
                    onClick={async () => {
                      await supabase.from("projects").update({ meeting_date_start: null, meeting_date_end: null, meeting_dates: null } as any).eq("id", project.id);
                      setProject({ ...project, meeting_date_start: null, meeting_date_end: null, meeting_dates: null });
                    }}>
                    
                            변경
                          </button>
                        </div>
                }

                      <MeetingFreeInputGrid
                  key={`free-${refreshKey}`}
                  projectId={project.id}
                  dateStart={project.meeting_date_start}
                  dateEnd={project.meeting_date_end}
                  meetingDates={project.meeting_dates}
                  onSaved={() => setRefreshKey((k) => k + 1)} />
                

                      {isAdmin && (
                      <MeetingOverlapWizard
                  key={`overlap-${refreshKey}`}
                  projectId={project.id}
                  groupId={project.group_id} />
                      )}
                
                    </> :

              <Card className="p-8 text-center border">
                      <Users className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
                      <p className="text-sm text-muted-foreground">
                        {isAdmin ? "먼저 후보 날짜를 설정해주세요" : "관리자가 날짜를 설정 중입니다"}
                      </p>
                    </Card>
              }
                </div>)
            }
            </>) : (

          /* Regular project view */
          <>
              {slotCount > 0 ?
            <div className="mb-8">
                  <AvailabilityGrid
                key={refreshKey}
                projectId={project.id}
                usePreference={project.use_preference}
                useUnavailable={project.use_unavailable}
                isAdmin={isAdmin}
                surveyType={(project as any).survey_type || "time"}
                responseDeadline={project.response_deadline}
                allowLateResponse={project.allow_late_response}
                onDataLoaded={handleDataLoaded} />
              
                  {isAdmin && gridSlots.length > 0 &&
              <div className="mt-6">
                      {project.status === "배정 완료" && !editorExpanded ? (
                        <button
                          onClick={() => setEditorExpanded(true)}
                          className="w-full flex items-center justify-between px-4 py-3 rounded-lg border border-border bg-card hover:bg-accent/30 transition-colors text-sm font-medium text-foreground"
                        >
                          <span className="flex items-center gap-2">
                            <Pencil className="h-3.5 w-3.5 text-primary" />
                            배정 편집하기 (마법사)
                          </span>
                          <span className="text-xs text-muted-foreground">펼치기</span>
                        </button>
                      ) : (
                        <>
                          {project.status === "배정 완료" && (
                            <div className="mb-2 flex justify-end">
                              <button
                                onClick={() => setEditorExpanded(false)}
                                className="text-xs text-muted-foreground hover:text-foreground px-2 py-1 rounded transition-colors"
                              >
                                접기 ▲
                              </button>
                            </div>
                          )}
                          <AssignmentEditor
                            slots={gridSlots}
                            availability={gridAvailability}
                            members={gridMembers}
                            projectId={project.id}
                            projectName={project.name}
                            groupId={project.group_id}
                            projectTags={projectTags}
                            usePreference={project.use_preference}
                            useUnavailable={project.use_unavailable}
                            onTagsChanged={fetchTags}
                            onSaved={() => setRefreshKey((k) => k + 1)} />
                        </>
                      )}
                    </div>
              }
                  {(project.status === "배정 완료" || (project.status === "배정 중" && isAdmin)) &&
              <div className="mt-6">
                      {project.status === "배정 중" && isAdmin && (
                        <div className="mb-3 rounded-lg bg-amber-500/10 border border-amber-500/20 p-3 flex items-center gap-2">
                          <Hourglass className="h-3.5 w-3.5 text-amber-700 dark:text-amber-400 flex-shrink-0" strokeWidth={2} />
                          <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
                            임시 저장 상태입니다. 멤버들에게는 아직 공개되지 않았습니다.
                          </p>
                        </div>
                      )}
                      <MyScheduleView
                  key={`schedule-${refreshKey}`}
                  projectId={project.id}
                  showAllAssignments={isAdmin || project.show_all_assignments}
                  projectName={project.name} />

                      {project.status === "배정 완료" && (
                        <div className="mt-6">
                          <SwapRequestsSection
                            projectId={project.id}
                            isAdmin={isAdmin}
                            swapMode={(project.swap_mode as "admin_approval" | "auto") || "admin_approval"}
                            onModeChanged={(m) => setProject({ ...project, swap_mode: m })}
                          />
                        </div>
                      )}
                    </div>
              }
                </div> :

            <Card className="p-8 text-center border mb-8">
                  <Clock className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
                  <p className="text-sm text-muted-foreground">아직 등록된 시간 슬롯이 없습니다</p>
                  {isAdmin &&
              <p className="text-xs text-muted-foreground/60 mt-1">
                      상단의 "시간 슬롯 추가" 버튼으로 시간대를 등록하세요
                    </p>
              }
                </Card>
            }
            </>)
          }

          {/* Non-respondent list - admins always see it; members see it only when enabled */}
          {members.length > 0 && (isAdmin || (project.show_non_respondents && !project.non_respondent_admin_only)) &&
          <NonRespondentSection
            project={project}
            members={members}
            gridAvailability={gridAvailability}
            refreshKey={refreshKey} />

          }

          {/* Member list */}
          <div>
            <h3 className="font-semibold text-foreground mb-3 flex items-center gap-2 text-base">
              <Users className="h-4 w-4" /> 참여 인원 ({members.length}명)
              {isAdmin &&
              <Button
                size="sm"
                variant="ghost"
                className="h-6 px-2 text-[10px] gap-0.5"
                onClick={() => setShowMemberManage(!showMemberManage)}>
                
                  <UserPlus className="h-3 w-3" /> 관리
                </Button>
              }
            </h3>
            <div className="flex flex-wrap gap-2">
              {members.map((m) => {
                const isMe = m.user_id === user?.id;
                const isClickable = isAdmin && project.survey_type === "long_term";
                return (
                  <button
                    key={m.user_id}
                    disabled={!isClickable && !isMe}
                    onClick={() => {
                      if (isMe) {
                        setMyProjectName(m.display_name || "");
                        setEditingMyName(true);
                      } else if (isClickable) {
                        setSelectedMember({ user_id: m.user_id, display_name: m.display_name });
                      }
                    }}
                    className={cn(
                      "px-3 py-1.5 text-xs font-medium rounded-full bg-secondary text-secondary-foreground flex items-center gap-1.5 transition-colors",
                      (isClickable || isMe) && "hover:bg-primary/10 hover:text-primary cursor-pointer",
                      isMe && "ring-1 ring-primary/30"
                    )}>
                    
                    {m.display_name}
                    {isMe && <Pencil className="h-2.5 w-2.5 opacity-50" />}
                    {m.role === "admin" &&
                    <span className="text-[10px] text-primary">관리자</span>
                    }
                  </button>);

              })}
            </div>

            {/* Edit my project display name */}
            {editingMyName && (
              <Card className="mt-3 p-4 border">
                <h4 className="text-sm font-semibold text-foreground mb-2">이 프로젝트에서 사용할 이름</h4>
                <p className="text-xs text-muted-foreground mb-3">
                  이 프로젝트에서만 적용되는 표시 이름을 설정합니다. 비워두면 그룹 이름이 사용됩니다.
                </p>
                <div className="flex gap-2">
                  <Input
                    value={myProjectName}
                    onChange={(e) => setMyProjectName(e.target.value)}
                    placeholder="프로젝트 표시 이름"
                    className="text-sm"
                    onKeyDown={(e) => e.key === "Enter" && (async () => {
                      const nameVal = myProjectName.trim() || null;
                      await supabase
                        .from("project_members")
                        .update({ display_name: nameVal } as any)
                        .eq("project_id", project.id)
                        .eq("user_id", user!.id);
                      setEditingMyName(false);
                      setRefreshKey((k) => k + 1);
                      toast({ title: nameVal ? "프로젝트 이름이 변경되었습니다" : "그룹 이름으로 초기화되었습니다" });
                    })()}
                  />
                  <Button
                    size="sm"
                    onClick={async () => {
                      const nameVal = myProjectName.trim() || null;
                      await supabase
                        .from("project_members")
                        .update({ display_name: nameVal } as any)
                        .eq("project_id", project.id)
                        .eq("user_id", user!.id);
                      setEditingMyName(false);
                      setRefreshKey((k) => k + 1);
                      toast({ title: nameVal ? "프로젝트 이름이 변경되었습니다" : "그룹 이름으로 초기화되었습니다" });
                    }}
                  >저장</Button>
                  <Button size="sm" variant="ghost" onClick={() => setEditingMyName(false)}>취소</Button>
                </div>
              </Card>
            )}

            {/* Admin member management */}
            {isAdmin && showMemberManage && project &&
            <Card className="mt-3 p-4 border">
                <h4 className="text-sm font-semibold text-foreground mb-2">참여 인원 관리</h4>
                <p className="text-xs text-muted-foreground mb-3">
                  그룹 멤버 중 이 프로젝트에 참여할 인원을 선택하세요.
                </p>
                <div className="space-y-1.5">
                  {allGroupMembers.map((gm) => {
                  const isInProject = members.some((m) => m.user_id === gm.user_id);
                  return (
                    <div key={gm.user_id} className="flex items-center justify-between py-1.5 px-2 rounded-lg hover:bg-secondary/50">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-medium">{gm.display_name}</span>
                          {gm.role === "admin" &&
                        <span className="text-[10px] text-primary">관리자</span>
                        }
                        </div>
                        {isInProject ?
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 px-2 text-[10px] gap-0.5 text-muted-foreground hover:text-destructive"
                        onClick={async () => {
                          await supabase.
                          from("project_members").
                          delete().
                          eq("project_id", project.id).
                          eq("user_id", gm.user_id);
                          setRefreshKey((k) => k + 1);
                        }}>
                        
                            <UserMinus className="h-3 w-3" /> 제외
                          </Button> :

                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 px-2 text-[10px] gap-0.5 text-primary"
                        onClick={async () => {
                          await supabase.
                          from("project_members").
                          insert({ project_id: project.id, user_id: gm.user_id });
                          setRefreshKey((k) => k + 1);
                        }}>
                        
                            <UserPlus className="h-3 w-3" /> 추가
                          </Button>
                      }
                      </div>);

                })}
                </div>
              </Card>
            }
          </div>
        </motion.div>
      </main>

      {/* Member availability sheet for long-term projects */}
      {selectedMember && project &&
      <MemberAvailabilitySheet
        open={!!selectedMember}
        onOpenChange={(open) => !open && setSelectedMember(null)}
        userId={selectedMember.user_id}
        displayName={selectedMember.display_name}
        projectId={project.id} />

      }
    </div>);

};

export default ProjectView;