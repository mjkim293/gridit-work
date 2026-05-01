import { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import { Users, FolderOpen, Clock, ChevronRight, LogOut, Copy, Check, DoorOpen, Link2, EyeOff, Eye, Pencil, CalendarDays, Trash2, Share2, Bell, X, Search, Star, Palette, Repeat, Menu, Smartphone, MoreVertical } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import ThemeToggle from "@/components/ThemeToggle";
import { Input } from "@/components/ui/input";
import { PROJECT_COLORS, projectColorBg } from "@/lib/projectColors";
import griditLogo from "@/assets/gridit-logo.png";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import CreateGroupDialog from "@/components/CreateGroupDialog";
import JoinGroupDialog from "@/components/JoinGroupDialog";
import CreateProjectDialog from "@/components/CreateProjectDialog";
import ProjectView from "@/components/ProjectView";
import ManageMembersDialog from "@/components/ManageMembersDialog";
import GroupCalendarView from "@/components/GroupCalendarView";
import GroupEventsDialog from "@/components/GroupEventsDialog";
import MyOverview from "@/components/MyOverview";
import JoinRequestsDialog from "@/components/JoinRequestsDialog";
import RotateCodeButton from "@/components/RotateCodeButton";
import GroupInsightsDialog from "@/components/GroupInsightsDialog";

interface Project {
  id: string;
  name: string;
  status: string;
  description: string | null;
  response_deadline: string | null;
  group_id: string;
  hidden: boolean;
  survey_type: string;
  color_label?: string | null;
  latest_slot_date?: string | null;
  responded_count?: number;
  expected_count?: number;
}

interface Group {
  id: string;
  name: string;
  invite_code: string | null;
  myRole: "admin" | "member";
  memberCount: number;
  projects: Project[];
}

const Dashboard = () => {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const [selectedProject, setSelectedProject] = useState<string | null>(null);
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [calendarRefreshKey, setCalendarRefreshKey] = useState(0);
  const [showHidden, setShowHidden] = useState<Record<string, boolean>>({});
  const [profileName, setProfileName] = useState("");
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState("");
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [projectNameInput, setProjectNameInput] = useState("");
  const [unrespondedProjects, setUnrespondedProjects] = useState<{ id: string; name: string; group_id: string; deadline: string | null }[]>([]);
  const [pendingSwaps, setPendingSwaps] = useState<{ id: string; project_id: string; project_name: string; group_id: string }[]>([]);
  const [dismissedAlert, setDismissedAlert] = useState(false);
  const [dismissedSwapAlert, setDismissedSwapAlert] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [favorites, setFavorites] = useState<Set<string>>(new Set());

  const toggleFavorite = async (projectId: string) => {
    if (!user) return;
    const isFav = favorites.has(projectId);
    if (isFav) {
      await supabase.from("user_favorite_projects").delete().eq("user_id", user.id).eq("project_id", projectId);
      setFavorites((prev) => {
        const next = new Set(prev);
        next.delete(projectId);
        return next;
      });
    } else {
      await supabase.from("user_favorite_projects").insert({ user_id: user.id, project_id: projectId });
      setFavorites((prev) => new Set(prev).add(projectId));
    }
  };

  const setProjectColor = async (projectId: string, colorId: string | null) => {
    const { error } = await supabase.from("projects").update({ color_label: colorId }).eq("id", projectId);
    if (error) {
      toast({ title: "색상 변경 실패", description: error.message, variant: "destructive" });
    } else {
      fetchData();
    }
  };

  const toggleProjectHidden = async (projectId: string, currentHidden: boolean) => {
    const { error } = await supabase.from("projects").update({ hidden: !currentHidden }).eq("id", projectId);
    if (error) {
      toast({ title: "오류", description: error.message, variant: "destructive" });
    } else {
      toast({ title: currentHidden ? "프로젝트가 표시됩니다" : "프로젝트가 숨겨졌습니다" });
      fetchData();
    }
  };

  const saveProjectName = async (projectId: string) => {
    const trimmed = projectNameInput.trim();
    if (!trimmed) { setEditingProjectId(null); return; }
    const { error } = await supabase.from("projects").update({ name: trimmed }).eq("id", projectId);
    if (error) {
      toast({ title: "이름 변경 실패", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "프로젝트 이름이 변경되었습니다" });
      fetchData();
    }
    setEditingProjectId(null);
  };

  const deleteProject = async (projectId: string, projectName: string) => {
    // First delete all related data to avoid FK issues
    try {
      // Delete assignments via time_slots
      const { data: slotIds } = await supabase
        .from("time_slots")
        .select("id")
        .eq("project_id", projectId);
      
      if (slotIds && slotIds.length > 0) {
        const ids = slotIds.map(s => s.id);
        await supabase.from("assignments").delete().in("time_slot_id", ids);
        await supabase.from("availability").delete().in("time_slot_id", ids);
      }
      
      // Delete other related data
      await Promise.all([
        supabase.from("time_slots").delete().eq("project_id", projectId),
        supabase.from("project_members").delete().eq("project_id", projectId),
        supabase.from("project_tags").delete().eq("project_id", projectId),
        supabase.from("meeting_availability").delete().eq("project_id", projectId),
        supabase.from("weekly_availability").delete().eq("project_id", projectId),
        supabase.from("blocked_dates").delete().eq("project_id", projectId),
      ]);
      
      // Finally delete the project
      const { error } = await supabase.from("projects").delete().eq("id", projectId);
      if (error) {
        toast({ title: "삭제 실패", description: error.message, variant: "destructive" });
      } else {
        toast({ title: `"${projectName}" 프로젝트가 삭제되었습니다` });
        if (selectedProject === projectId) setSelectedProject(null);
        setCalendarRefreshKey((k) => k + 1);
        fetchData();
      }
    } catch (err: any) {
      toast({ title: "삭제 실패", description: err.message || "알 수 없는 오류", variant: "destructive" });
    }
  };


  const avatarUrl = user?.user_metadata?.avatar_url || "";

  // Fetch profile display_name from DB
  useEffect(() => {
    if (!user) return;
    supabase.
    from("profiles").
    select("display_name").
    eq("user_id", user.id).
    single().
    then(({ data }) => {
      const name = data?.display_name || user.user_metadata?.full_name || user.email || "";
      setProfileName(name);
    });
  }, [user]);

  const saveProfileName = async () => {
    const trimmed = nameInput.trim();
    if (!trimmed || !user) return;
    const { error } = await supabase
      .from("profiles")
      .update({ display_name: trimmed })
      .eq("user_id", user.id);
    if (error) {
      toast({ title: "이름 변경 실패", description: error.message, variant: "destructive" });
    } else {
      // Propagate name change to all group_members and project_members
      await Promise.all([
        supabase
          .from("group_members")
          .update({ display_name: trimmed })
          .eq("user_id", user.id),
        supabase
          .from("project_members")
          .update({ display_name: trimmed })
          .eq("user_id", user.id),
      ]);
      setProfileName(trimmed);
      toast({ title: "이름이 변경되었습니다" });
      // Refresh data to reflect changes
      fetchData();
    }
    setEditingName(false);
  };

  const fetchData = useCallback(async () => {
    if (!user) return;
    try {
      // Get groups I'm a member of
      const { data: memberships, error: memError } = await supabase.
      from("group_members").
      select("group_id, role").
      eq("user_id", user.id);

      if (memError) throw memError;
      if (!memberships || memberships.length === 0) {
        setGroups([]);
        setLoading(false);
        return;
      }

      const groupIds = memberships.map((m) => m.group_id);
      const roleMap = Object.fromEntries(memberships.map((m) => [m.group_id, m.role]));

      // Get groups
      const { data: groupsData, error: gError } = await supabase.
      from("groups").
      select("id, name, invite_code").
      in("id", groupIds);

      if (gError) throw gError;

      // Get member counts
      const { data: allMembers } = await supabase.
      from("group_members").
      select("group_id").
      in("group_id", groupIds);

      const memberCounts: Record<string, number> = {};
      allMembers?.forEach((m) => {
        memberCounts[m.group_id] = (memberCounts[m.group_id] || 0) + 1;
      });

      // Get projects
      const { data: projectsData } = await supabase.
      from("projects").
      select("id, name, status, description, response_deadline, group_id, hidden, survey_type, color_label").
      in("group_id", groupIds).
      order("created_at", { ascending: false });

      // Fetch favorites
      const { data: favData } = await supabase
        .from("user_favorite_projects")
        .select("project_id")
        .eq("user_id", user.id);
      setFavorites(new Set((favData || []).map((f) => f.project_id)));

      // For meeting projects, fetch the latest time_slot date
      const meetingProjectIds = (projectsData || []).filter((p) => p.survey_type === "meeting").map((p) => p.id);
      let latestSlotMap: Record<string, string> = {};
      if (meetingProjectIds.length > 0) {
        const { data: slots } = await supabase.
        from("time_slots").
        select("project_id, date, end_time").
        in("project_id", meetingProjectIds).
        order("date", { ascending: false });
        slots?.forEach((s) => {
          if (!latestSlotMap[s.project_id] || s.date > latestSlotMap[s.project_id]) {
            latestSlotMap[s.project_id] = `${s.date}T${s.end_time}`;
          }
        });
      }

      // Compute response progress per project (only for "수집 중" projects)
      const collectingProjects = (projectsData || []).filter((p) => p.status === "수집 중");
      const respondedCountMap: Record<string, number> = {};
      const expectedCountMap: Record<string, number> = {};

      // Expected = group member count
      collectingProjects.forEach((p) => {
        expectedCountMap[p.id] = memberCounts[p.group_id] || 0;
      });

      // Time/date projects: count distinct user_ids in availability via time_slots
      const timeProjectIds = collectingProjects
        .filter((p) => p.survey_type === "time" || p.survey_type === "date")
        .map((p) => p.id);
      if (timeProjectIds.length > 0) {
        const { data: tSlots } = await supabase
          .from("time_slots")
          .select("id, project_id")
          .in("project_id", timeProjectIds);
        const slotToProj = new Map<string, string>();
        (tSlots || []).forEach((s) => slotToProj.set(s.id, s.project_id));
        const sIds = (tSlots || []).map((s) => s.id);
        if (sIds.length > 0) {
          const { data: avail } = await supabase
            .from("availability")
            .select("user_id, time_slot_id")
            .in("time_slot_id", sIds);
          const perProj = new Map<string, Set<string>>();
          (avail || []).forEach((a) => {
            const pid = slotToProj.get(a.time_slot_id);
            if (!pid) return;
            if (!perProj.has(pid)) perProj.set(pid, new Set());
            perProj.get(pid)!.add(a.user_id);
          });
          perProj.forEach((s, pid) => { respondedCountMap[pid] = s.size; });
        }
      }

      // Meeting (free mode counts via meeting_availability; vote mode via availability already covered above only if has slots)
      const meetingIds2 = collectingProjects.filter((p) => p.survey_type === "meeting").map((p) => p.id);
      if (meetingIds2.length > 0) {
        const { data: ma } = await supabase
          .from("meeting_availability")
          .select("user_id, project_id")
          .in("project_id", meetingIds2);
        const perProj = new Map<string, Set<string>>();
        (ma || []).forEach((a) => {
          if (!perProj.has(a.project_id)) perProj.set(a.project_id, new Set());
          perProj.get(a.project_id)!.add(a.user_id);
        });
        // Also check vote mode via availability/time_slots (already done above for non-meeting; meeting may also have time_slots)
        const { data: mSlots } = await supabase
          .from("time_slots")
          .select("id, project_id")
          .in("project_id", meetingIds2);
        const mSlotToProj = new Map<string, string>();
        (mSlots || []).forEach((s) => mSlotToProj.set(s.id, s.project_id));
        const mSIds = (mSlots || []).map((s) => s.id);
        if (mSIds.length > 0) {
          const { data: mAvail } = await supabase
            .from("availability")
            .select("user_id, time_slot_id")
            .in("time_slot_id", mSIds);
          (mAvail || []).forEach((a) => {
            const pid = mSlotToProj.get(a.time_slot_id);
            if (!pid) return;
            if (!perProj.has(pid)) perProj.set(pid, new Set());
            perProj.get(pid)!.add(a.user_id);
          });
        }
        perProj.forEach((s, pid) => { respondedCountMap[pid] = Math.max(respondedCountMap[pid] || 0, s.size); });
      }

      // Long term: weekly_availability
      const longIds2 = collectingProjects.filter((p) => p.survey_type === "long_term").map((p) => p.id);
      if (longIds2.length > 0) {
        const { data: wa } = await supabase
          .from("weekly_availability")
          .select("user_id, project_id")
          .in("project_id", longIds2);
        const perProj = new Map<string, Set<string>>();
        (wa || []).forEach((a) => {
          if (!perProj.has(a.project_id)) perProj.set(a.project_id, new Set());
          perProj.get(a.project_id)!.add(a.user_id);
        });
        perProj.forEach((s, pid) => { respondedCountMap[pid] = s.size; });
      }

      const projectsByGroup: Record<string, Project[]> = {};
      projectsData?.forEach((p) => {
        if (!projectsByGroup[p.group_id]) projectsByGroup[p.group_id] = [];
        projectsByGroup[p.group_id].push({
          ...p,
          latest_slot_date: latestSlotMap[p.id] || null,
          responded_count: respondedCountMap[p.id] ?? 0,
          expected_count: expectedCountMap[p.id] ?? 0,
        });
      });

      setGroups(
        (groupsData || []).map((g) => ({
          ...g,
          myRole: roleMap[g.id] as "admin" | "member",
          memberCount: memberCounts[g.id] || 0,
          projects: projectsByGroup[g.id] || []
        }))
      );
    } catch (e: any) {
      toast({ title: "데이터 로딩 오류", description: e.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Check for approaching response deadlines and show toast reminders
  useEffect(() => {
    if (!user || groups.length === 0) return;

    const checkDeadlines = async () => {
      const now = new Date();
      const allProjects = groups.flatMap((g) => g.projects);
      const approachingProjects = allProjects.filter((p) => {
        if (!p.response_deadline || p.status !== "수집 중") return false;
        const deadline = new Date(p.response_deadline);
        const hoursLeft = (deadline.getTime() - now.getTime()) / (1000 * 60 * 60);
        return hoursLeft > 0 && hoursLeft <= 12;
      });

      if (approachingProjects.length === 0) return;

      const projectIds = approachingProjects.map((p) => p.id);

      // Check availability responses (time/date projects)
      const { data: availSlots } = await supabase.
      from("time_slots").
      select("id, project_id").
      in("project_id", projectIds);

      const slotIds = (availSlots || []).map((s) => s.id);
      const slotProjectMap = new Map<string, string>();
      (availSlots || []).forEach((s) => slotProjectMap.set(s.id, s.project_id));

      const respondedProjectIds = new Set<string>();

      if (slotIds.length > 0) {
        const { data: myAvail } = await supabase.
        from("availability").
        select("time_slot_id").
        eq("user_id", user.id).
        in("time_slot_id", slotIds);
        (myAvail || []).forEach((a) => {
          const pid = slotProjectMap.get(a.time_slot_id);
          if (pid) respondedProjectIds.add(pid);
        });
      }

      // Check meeting availability
      const meetingIds = approachingProjects.filter((p) => p.survey_type === "meeting").map((p) => p.id);
      if (meetingIds.length > 0) {
        const { data: myMeeting } = await supabase.
        from("meeting_availability").
        select("project_id").
        eq("user_id", user.id).
        in("project_id", meetingIds);
        (myMeeting || []).forEach((a) => respondedProjectIds.add(a.project_id));
      }

      // Check weekly availability (long_term)
      const longTermIds = approachingProjects.filter((p) => p.survey_type === "long_term").map((p) => p.id);
      if (longTermIds.length > 0) {
        const { data: myWeekly } = await supabase.
        from("weekly_availability").
        select("project_id").
        eq("user_id", user.id).
        in("project_id", longTermIds);
        (myWeekly || []).forEach((a) => respondedProjectIds.add(a.project_id));
      }

      // Show toasts (deduplicate per session)
      const shownKey = "deadline-toast-shown";
      const shownRaw = sessionStorage.getItem(shownKey);
      const shownSet = new Set<string>(shownRaw ? JSON.parse(shownRaw) : []);

      approachingProjects.forEach((p) => {
        if (respondedProjectIds.has(p.id)) return;
        const deadline = new Date(p.response_deadline!);
        const hoursLeft = (deadline.getTime() - now.getTime()) / (1000 * 60 * 60);
        const bracket = hoursLeft <= 6 ? "6h" : "12h";
        const toastKey = `${p.id}-${bracket}`;
        if (shownSet.has(toastKey)) return;

        shownSet.add(toastKey);
        const hoursText = hoursLeft <= 6 ? "6시간" : "12시간";
        const groupName = groups.find((g) => g.id === p.group_id)?.name || "";

        toast({
          title: `⏰ 응답 마감 ${hoursText} 전`,
          description: `[${groupName}] ${p.name} — 아직 응답하지 않았습니다`,
          variant: "destructive",
          duration: 8000
        });
      });

      sessionStorage.setItem(shownKey, JSON.stringify([...shownSet]));
    };

    checkDeadlines();
  }, [user, groups]);

  // Find "수집 중" projects the user has not yet responded to
  useEffect(() => {
    if (!user || groups.length === 0) {
      setUnrespondedProjects([]);
      return;
    }
    let cancelled = false;
    (async () => {
      const collecting = groups.flatMap((g) =>
        g.projects.filter((p) => p.status === "수집 중" && !p.hidden)
      );
      if (collecting.length === 0) {
        if (!cancelled) setUnrespondedProjects([]);
        return;
      }
      const projectIds = collecting.map((p) => p.id);
      const responded = new Set<string>();

      // time/date projects via availability -> time_slots
      const { data: slots } = await supabase
        .from("time_slots")
        .select("id, project_id")
        .in("project_id", projectIds);
      const slotMap = new Map<string, string>();
      (slots || []).forEach((s) => slotMap.set(s.id, s.project_id));
      const slotIds = (slots || []).map((s) => s.id);
      if (slotIds.length > 0) {
        const { data: avail } = await supabase
          .from("availability")
          .select("time_slot_id")
          .eq("user_id", user.id)
          .in("time_slot_id", slotIds);
        (avail || []).forEach((a) => {
          const pid = slotMap.get(a.time_slot_id);
          if (pid) responded.add(pid);
        });
      }

      // meeting projects
      const meetingIds = collecting.filter((p) => p.survey_type === "meeting").map((p) => p.id);
      if (meetingIds.length > 0) {
        const { data: m } = await supabase
          .from("meeting_availability")
          .select("project_id")
          .eq("user_id", user.id)
          .in("project_id", meetingIds);
        (m || []).forEach((a) => responded.add(a.project_id));
      }

      // long_term projects
      const longIds = collecting.filter((p) => p.survey_type === "long_term").map((p) => p.id);
      if (longIds.length > 0) {
        const { data: w } = await supabase
          .from("weekly_availability")
          .select("project_id")
          .eq("user_id", user.id)
          .in("project_id", longIds);
        (w || []).forEach((a) => responded.add(a.project_id));
      }

      if (cancelled) return;
      const pending = collecting
        .filter((p) => !responded.has(p.id))
        .map((p) => ({ id: p.id, name: p.name, group_id: p.group_id, deadline: p.response_deadline }));
      setUnrespondedProjects(pending);
    })();
    return () => {
      cancelled = true;
    };
  }, [user, groups]);

  // Find swap requests pending admin approval (only in projects where user is admin)
  useEffect(() => {
    if (!user || groups.length === 0) {
      setPendingSwaps([]);
      return;
    }
    let cancelled = false;
    (async () => {
      // Identify projects where user is admin (group admin)
      const adminProjects: { id: string; name: string; group_id: string }[] = [];
      for (const g of groups) {
        if (g.myRole !== "admin") continue;
        for (const p of g.projects) {
          if (p.hidden) continue;
          adminProjects.push({ id: p.id, name: p.name, group_id: p.group_id });
        }
      }
      if (adminProjects.length === 0) {
        if (!cancelled) setPendingSwaps([]);
        return;
      }
      const projectIds = adminProjects.map((p) => p.id);
      const { data } = await supabase
        .from("assignment_swap_requests" as any)
        .select("id, project_id, status")
        .in("project_id", projectIds)
        .eq("status", "pending_admin");
      if (cancelled) return;
      const projMap = new Map(adminProjects.map((p) => [p.id, p]));
      const rows = ((data as any) || []).map((r: any) => {
        const p = projMap.get(r.project_id)!;
        return { id: r.id, project_id: r.project_id, project_name: p.name, group_id: p.group_id };
      });
      setPendingSwaps(rows);
    })();
    return () => {
      cancelled = true;
    };
  }, [user, groups]);

  const copyInviteLink = (code: string) => {
    const link = `${window.location.origin}/invite/${code}`;
    navigator.clipboard.writeText(link);
    setCopiedCode(code);
    toast({ title: "초대 링크가 복사되었습니다" });
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const copyInviteCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode("code-" + code);
    toast({ title: "초대 코드가 복사되었습니다", description: code });
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const leaveGroup = async (groupId: string, groupName: string, role: "admin" | "member", memberCount: number) => {
    // Solo admin in their own group → delete the entire group instead of leaving
    if (role === "admin" && memberCount <= 1) {
      try {
        const { error } = await supabase.rpc("delete_group_cascade", { _group_id: groupId });
        if (error) throw error;
        toast({ title: `"${groupName}" 그룹이 삭제되었습니다` });
        fetchData();
      } catch (e: any) {
        toast({ title: "삭제 실패", description: e.message, variant: "destructive" });
      }
      return;
    }

    if (role === "admin" && memberCount > 1) {
      const { data: admins } = await supabase.
      from("group_members").
      select("id").
      eq("group_id", groupId).
      eq("role", "admin");
      if (admins && admins.length <= 1) {
        toast({
          title: "마지막 관리자는 탈퇴할 수 없습니다",
          description: "다른 멤버를 관리자로 지정한 후 탈퇴하세요.",
          variant: "destructive"
        });
        return;
      }
    }
    try {
      const { error } = await supabase.
      from("group_members").
      delete().
      eq("group_id", groupId).
      eq("user_id", user!.id);
      if (error) throw error;
      toast({ title: `"${groupName}" 그룹에서 탈퇴했습니다` });
      fetchData();
    } catch (e: any) {
      toast({ title: "오류", description: e.message, variant: "destructive" });
    }
  };

  if (selectedProject) {
    return (
      <ProjectView
        projectId={selectedProject}
        onBack={() => setSelectedProject(null)} />);


  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card/80 backdrop-blur-md sticky top-0 z-40 pt-safe">
        <div className="container mx-auto flex items-center justify-between h-14 px-4 sm:px-6 max-w-4xl">
          <button onClick={() => navigate("/")} className="flex items-center gap-2 text-foreground min-h-touch">
            <div className="w-7 h-7 rounded-md overflow-hidden shrink-0 flex items-center justify-center">
              <img src={griditLogo} alt="Gridit" className="w-full h-full object-cover scale-[1.25]" />
            </div>
            <span className="font-extrabold tracking-tight text-lg">Gridit</span>
          </button>
          <div className="flex items-center gap-1.5 sm:gap-3">
            <JoinGroupDialog onJoined={fetchData} />
            <CreateGroupDialog onCreated={fetchData} />

            {/* 데스크톱: 이름 편집 + 테마 + 로그아웃 */}
            <div className="hidden sm:flex items-center gap-2">
              <Avatar className="h-7 w-7">
                <AvatarImage src={avatarUrl} />
                <AvatarFallback className="text-xs">{profileName.charAt(0)}</AvatarFallback>
              </Avatar>
              {editingName ? (
                <form onSubmit={(e) => { e.preventDefault(); saveProfileName(); }} className="flex items-center gap-1">
                  <input
                    autoFocus
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    onBlur={saveProfileName}
                    className="h-7 w-32 rounded-md border border-input bg-background px-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </form>
              ) : (
                <button
                  onClick={() => { setNameInput(profileName); setEditingName(true); }}
                  className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
                  title="이름 수정"
                >
                  <span className="max-w-[100px] truncate">{profileName}</span>
                  <Pencil className="h-3 w-3" />
                </button>
              )}
              <ThemeToggle />
              <Button size="sm" variant="ghost" onClick={signOut} className="gap-1 text-xs text-muted-foreground px-2">
                <LogOut className="h-3.5 w-3.5" /> <span>로그아웃</span>
              </Button>
            </div>

            {/* 모바일: 햄버거 메뉴 */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild className="sm:hidden">
                <Button size="sm" variant="ghost" className="h-9 w-9 p-0" aria-label="메뉴">
                  <Menu className="h-5 w-5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="flex items-center gap-2">
                  <Avatar className="h-6 w-6">
                    <AvatarImage src={avatarUrl} />
                    <AvatarFallback className="text-[10px]">{profileName.charAt(0)}</AvatarFallback>
                  </Avatar>
                  <span className="truncate">{profileName}</span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => { setNameInput(profileName); setEditingName(true); }}
                  className="gap-2"
                >
                  <Pencil className="h-4 w-4" /> 이름 수정
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate("/install")} className="gap-2">
                  <Smartphone className="h-4 w-4" /> 홈 화면에 추가
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <div className="px-2 py-1.5 flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">테마</span>
                  <ThemeToggle />
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={signOut} className="gap-2 text-destructive focus:text-destructive">
                  <LogOut className="h-4 w-4" /> 로그아웃
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            {/* 모바일에서 이름 편집 모드일 때 인라인 입력 */}
            {editingName && (
              <form
                onSubmit={(e) => { e.preventDefault(); saveProfileName(); }}
                className="sm:hidden absolute left-0 right-0 top-full bg-card border-b px-4 py-2"
              >
                <input
                  autoFocus
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  onBlur={saveProfileName}
                  placeholder="이름"
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </form>
            )}
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 sm:px-6 py-6 sm:py-8 max-w-4xl">
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          <div className="flex items-center justify-between gap-3 mb-6">
            <div>
              <h1 className="font-bold text-foreground mb-1 text-xl">대시보드</h1>
              <p className="text-muted-foreground text-sm">그룹과 프로젝트를 관리하세요</p>
            </div>
            {groups.length > 0 && (
              <div className="relative w-full max-w-[220px]">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
                <Input
                  type="text"
                  placeholder="그룹 · 프로젝트 검색"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-8 pl-8 pr-7 text-xs"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    title="지우기"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>
          {loading ?
          <div className="text-center py-20 text-muted-foreground">로딩 중...</div> :
          groups.length === 0 ?
          <Card className="p-12 text-center border">
              <Users className="h-12 w-12 text-muted-foreground/40 mx-auto mb-4" />
              <h3 className="font-semibold text-foreground mb-2">아직 참여 중인 그룹이 없습니다</h3>
              <p className="text-sm text-muted-foreground mb-6">새 그룹을 만들거나 초대 코드로 참여하세요</p>
              <div className="flex justify-center gap-3">
                <JoinGroupDialog onJoined={fetchData} />
                <CreateGroupDialog onCreated={fetchData} />
              </div>
            </Card> :

          <div className="space-y-8">
              {unrespondedProjects.length > 0 && !dismissedAlert && (
                <Card className="border-primary/30 bg-primary/5 p-4 flex items-start gap-3">
                  <div className="shrink-0 w-8 h-8 rounded-lg bg-primary/15 flex items-center justify-center">
                    <Bell className="h-4 w-4 text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-foreground mb-1">
                      미응답 프로젝트가 {unrespondedProjects.length}개 있습니다
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {unrespondedProjects.slice(0, 6).map((p) => {
                        const groupName = groups.find((g) => g.id === p.group_id)?.name || "";
                        return (
                          <button
                            key={p.id}
                            onClick={() => setSelectedProject(p.id)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-background border border-primary/20 text-xs text-foreground hover:bg-primary/10 hover:border-primary/40 transition-colors"
                          >
                            <span className="text-muted-foreground">[{groupName}]</span>
                            <span className="font-medium">{p.name}</span>
                            <ChevronRight className="h-3 w-3 text-muted-foreground" />
                          </button>
                        );
                      })}
                      {unrespondedProjects.length > 6 && (
                        <span className="inline-flex items-center px-2 py-1 text-xs text-muted-foreground">
                          외 {unrespondedProjects.length - 6}개
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() => setDismissedAlert(true)}
                    className="shrink-0 text-muted-foreground hover:text-foreground transition-colors"
                    title="닫기"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </Card>
              )}
              {pendingSwaps.length > 0 && !dismissedSwapAlert && (
                <Card className="border-teal-500/30 bg-teal-500/5 p-4 flex items-start gap-3">
                  <div className="shrink-0 w-8 h-8 rounded-lg bg-teal-500/15 flex items-center justify-center">
                    <Repeat className="h-4 w-4 text-teal-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-foreground mb-1">
                      승인 대기 중인 교환 요청 {pendingSwaps.length}건
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {Array.from(new Map(pendingSwaps.map((s) => [s.project_id, s])).values())
                        .slice(0, 6)
                        .map((s) => {
                          const groupName = groups.find((g) => g.id === s.group_id)?.name || "";
                          const count = pendingSwaps.filter((x) => x.project_id === s.project_id).length;
                          return (
                            <button
                              key={s.project_id}
                              onClick={() => setSelectedProject(s.project_id)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-background border border-teal-500/20 text-xs text-foreground hover:bg-teal-500/10 hover:border-teal-500/40 transition-colors"
                            >
                              <span className="text-muted-foreground">[{groupName}]</span>
                              <span className="font-medium">{s.project_name}</span>
                              {count > 1 && <span className="text-teal-700 dark:text-teal-400 font-semibold">·{count}</span>}
                              <ChevronRight className="h-3 w-3 text-muted-foreground" />
                            </button>
                          );
                        })}
                    </div>
                  </div>
                  <button
                    onClick={() => setDismissedSwapAlert(true)}
                    className="shrink-0 text-muted-foreground hover:text-foreground transition-colors"
                    title="닫기"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </Card>
              )}
              <MyOverview
              key={`overview-${calendarRefreshKey}`}
              groupIds={groups.map((g) => g.id)}
              groupNames={Object.fromEntries(groups.map((g) => [g.id, g.name]))}
              onScheduleAdded={() => setCalendarRefreshKey((k) => k + 1)}
              onSelectProject={(projectId) => setSelectedProject(projectId)} />
            
              {(() => {
                const q = searchQuery.trim().toLowerCase();
                const filteredGroups = !q
                  ? groups
                  : groups
                      .map((g) => {
                        const groupMatch = g.name.toLowerCase().includes(q);
                        const filteredProjects = groupMatch
                          ? g.projects
                          : g.projects.filter((p) => p.name.toLowerCase().includes(q));
                        if (!groupMatch && filteredProjects.length === 0) return null;
                        return { ...g, projects: filteredProjects };
                      })
                      .filter((g): g is typeof groups[number] => !!g);
                if (q && filteredGroups.length === 0) {
                  return (
                    <Card className="p-8 text-center border">
                      <Search className="h-8 w-8 text-muted-foreground/40 mx-auto mb-2" />
                      <p className="text-sm text-muted-foreground">"{searchQuery}"에 해당하는 결과가 없습니다</p>
                    </Card>
                  );
                }
                return filteredGroups.map((group) =>
            <section key={group.id}>
                  <div className="flex flex-wrap items-center gap-2 sm:gap-3 mb-4">
                    <div className="w-8 h-8 rounded-lg bg-accent flex items-center justify-center shrink-0">
                      <Users className="text-accent-foreground w-[17px] h-[17px]" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h2 className="font-semibold text-foreground truncate text-lg">{group.name}</h2>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span>{group.memberCount}명</span>
                        {group.myRole === "admin" &&
                    <span className="px-1.5 py-0.5 rounded bg-primary/10 text-primary text-[10px] sm:text-xs font-medium">관리자</span>
                    }
                      </div>
                    </div>
                    <div className="flex flex-nowrap items-center gap-0.5 sm:gap-1.5 w-full sm:w-auto sm:ml-auto justify-end overflow-x-auto -mx-1 px-1 sm:mx-0 sm:px-0 sm:overflow-visible scrollbar-none">
                      <style>{`.scrollbar-none::-webkit-scrollbar{display:none}`}</style>
                     {group.invite_code &&
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button size="sm" variant="ghost" className="gap-1 text-xs text-muted-foreground px-2">
                        <Share2 className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">초대</span>
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-2 space-y-1.5" align="start">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="w-full justify-start gap-2 text-xs h-8"
                        onClick={() => copyInviteCode(group.invite_code!)}>
                        {copiedCode === "code-" + group.invite_code ?
                          <Check className="h-3 w-3 text-primary" /> :
                          <Copy className="h-3 w-3" />
                        }
                        <span>코드 복사</span>
                        <span className="font-mono text-muted-foreground ml-auto">{group.invite_code}</span>
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="w-full justify-start gap-2 text-xs h-8"
                        onClick={() => copyInviteLink(group.invite_code!)}>
                        {copiedCode === group.invite_code ?
                          <Check className="h-3 w-3 text-primary" /> :
                          <Link2 className="h-3 w-3" />
                        }
                        <span>링크 복사</span>
                      </Button>
                      {group.myRole === "admin" && (
                        <RotateCodeButton
                          kind="group"
                          targetId={group.id}
                          targetName={group.name}
                          variant="ghost"
                          className="w-full justify-start gap-2 text-xs h-8 text-muted-foreground hover:text-destructive"
                          label="코드 재발급"
                          onRotated={() => fetchData()}
                        />
                      )}
                    </PopoverContent>
                  </Popover>
                  }
                      {group.myRole === "admin" &&
                  <>
                    <JoinRequestsDialog
                      groupId={group.id}
                      groupName={group.name}
                      onUpdated={fetchData} />
                    <ManageMembersDialog
                      groupId={group.id}
                      groupName={group.name}
                      onUpdated={fetchData} />
                    <GroupInsightsDialog
                      groupId={group.id}
                      groupName={group.name} />
                  </>
                  }
                      <CreateProjectDialog groupId={group.id} onCreated={fetchData} />
                      <GroupEventsDialog groupId={group.id} isAdmin={group.myRole === "admin"} onUpdated={() => setCalendarRefreshKey((k) => k + 1)} />
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button
                        size="sm"
                        variant="ghost"
                        className="gap-1 text-xs text-destructive hover:text-destructive px-2"
                        title={group.myRole === "admin" && group.memberCount <= 1 ? "그룹 삭제" : "그룹 탈퇴"}>
                        
                            {group.myRole === "admin" && group.memberCount <= 1 ? (
                              <Trash2 className="h-3.5 w-3.5" />
                            ) : (
                              <DoorOpen className="h-3.5 w-3.5" />
                            )}
                            <span className="hidden sm:inline">
                              {group.myRole === "admin" && group.memberCount <= 1 ? "삭제" : "탈퇴"}
                            </span>
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>
                              {group.myRole === "admin" && group.memberCount <= 1 ? "그룹 삭제" : "그룹 탈퇴"}
                            </AlertDialogTitle>
                            <AlertDialogDescription>
                              {group.myRole === "admin" && group.memberCount <= 1
                                ? `"${group.name}" 그룹과 그 안의 모든 프로젝트, 시간대, 응답, 배정 데이터가 영구 삭제됩니다. 계속하시겠습니까?`
                                : `정말 ${group.name} 그룹에서 탈퇴하시겠습니까? 탈퇴 후에는 다시 초대 코드로 참여해야 합니다.`}
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>취소</AlertDialogCancel>
                            <AlertDialogAction
                          className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                          onClick={() => leaveGroup(group.id, group.name, group.myRole, group.memberCount)}>
                          
                              {group.myRole === "admin" && group.memberCount <= 1 ? "삭제" : "탈퇴"}
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  </div>

                  {group.projects.length === 0 ?
              <>
                      <GroupCalendarView key={`cal-${calendarRefreshKey}`} groupId={group.id} projects={[]} />
                      <Card className="p-6 text-center border">
                        <p className="text-sm text-muted-foreground">아직 프로젝트가 없습니다</p>
                      </Card>
                    </> :

              <>
                      <GroupCalendarView key={`cal-${calendarRefreshKey}`} groupId={group.id} projects={group.projects} />
                      {(() => {
                  const now = new Date().toISOString();
                   const visibleProjects = group.projects.
                   filter((p) => !p.hidden && !(p.survey_type === "meeting" && p.latest_slot_date && p.latest_slot_date < now)).
                   sort((a, b) => {
                     const af = favorites.has(a.id) ? 1 : 0;
                     const bf = favorites.has(b.id) ? 1 : 0;
                     if (af !== bf) return bf - af;
                     return a.survey_type === "long_term" ? -1 : b.survey_type === "long_term" ? 1 : 0;
                   });
                  const hiddenProjects = group.projects.filter((p) => p.hidden || p.survey_type === "meeting" && p.latest_slot_date && p.latest_slot_date < now);
                  const isShowingHidden = showHidden[group.id];

                  return (
                    <>
                            <div className="grid gap-3">
                              {visibleProjects.map((project) =>
                         <Card
                           key={project.id}
                           className="relative p-4 pl-5 cursor-pointer hover:shadow-elevated transition-all group border overflow-hidden"
                           onClick={() => setSelectedProject(project.id)}>
                           {project.color_label && (
                             <span
                               className="absolute left-0 top-0 bottom-0 w-1.5"
                               style={projectColorBg(project.color_label)}
                               aria-hidden="true"
                             />
                           )}
                                   <div className="flex items-center justify-between gap-2">
                                     <div className="flex items-center gap-3 min-w-0 flex-1">
                                       <div className={cn("w-9 h-9 rounded-lg flex items-center justify-center shrink-0", project.survey_type === "long_term" ? "bg-primary/10" : "bg-secondary")}>
                                        {project.survey_type === "long_term" ?
                                <CalendarDays className="h-4 w-4 text-primary" /> :
                                project.survey_type === "meeting" ?
                                <Users className="h-4 w-4 text-muted-foreground" /> :
                                <FolderOpen className="h-4 w-4 text-muted-foreground" />
                                }
                                      </div>
                                      <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-1.5">
                                          {editingProjectId === project.id ? (
                                            <form onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); saveProjectName(project.id); }} onClick={(e) => e.stopPropagation()} className="flex-1 min-w-0">
                                              <input
                                                autoFocus
                                                value={projectNameInput}
                                                onChange={(e) => setProjectNameInput(e.target.value)}
                                                onBlur={() => saveProjectName(project.id)}
                                                onKeyDown={(e) => { if (e.key === "Escape") setEditingProjectId(null); }}
                                                className="h-7 w-full rounded-md border border-input bg-background px-2 text-sm font-medium focus:outline-none focus:ring-1 focus:ring-primary"
                                              />
                                            </form>
                                          ) : (
                                            <h3 className="font-medium text-foreground truncate text-base flex items-center gap-1">
                                              {project.name}
                                              {group.myRole === "admin" && (
                                                <button
                                                  onClick={(e) => { e.stopPropagation(); setEditingProjectId(project.id); setProjectNameInput(project.name); }}
                                                  className="opacity-0 group-hover:opacity-100 transition-opacity"
                                                  title="이름 수정">
                                                  <Pencil className="h-3 w-3 text-muted-foreground hover:text-foreground" />
                                                </button>
                                              )}
                                            </h3>
                                          )}
                                           {project.survey_type === "long_term" &&
                                   <span className="hidden sm:inline text-[10px] sm:text-xs px-1.5 py-0.5 rounded bg-primary/10 text-primary font-medium shrink-0">장기</span>
                                   }
                                           {project.survey_type === "meeting" &&
                                   <span className="hidden sm:inline text-[10px] sm:text-xs px-1.5 py-0.5 rounded bg-muted text-muted-foreground font-medium shrink-0">회의</span>
                                   }
                                        </div>
                                        {project.description &&
                                <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{project.description}</p>
                                }
                                        {project.status === "수집 중" && (project.expected_count ?? 0) > 0 && (
                                          <div className="mt-1.5 flex items-center gap-2">
                                            <div className="flex-1 h-1 bg-muted rounded-full overflow-hidden max-w-[160px]">
                                              <div
                                                className="h-full bg-primary transition-all"
                                                style={{ width: `${Math.min(100, ((project.responded_count ?? 0) / (project.expected_count || 1)) * 100)}%` }}
                                              />
                                            </div>
                                            <span className="text-[10px] text-muted-foreground tabular-nums whitespace-nowrap">
                                              응답 {project.responded_count ?? 0}/{project.expected_count}
                                            </span>
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0">
                                      <button
                                        onClick={(e) => { e.stopPropagation(); toggleFavorite(project.id); }}
                                        className={cn(
                                          "h-7 w-7 rounded-md hidden sm:flex items-center justify-center transition-colors",
                                          favorites.has(project.id)
                                            ? "text-amber-500"
                                            : "text-muted-foreground/40 opacity-0 group-hover:opacity-100 hover:text-amber-500"
                                        )}
                                        title={favorites.has(project.id) ? "즐겨찾기 해제" : "즐겨찾기"}
                                      >
                                        <Star className={cn("h-4 w-4", favorites.has(project.id) && "fill-current")} />
                                      </button>
                                      <span
                                className={`text-[10px] sm:text-xs px-1.5 sm:px-2 py-0.5 rounded-full font-medium whitespace-nowrap ${
                                project.status === "수집 중" ?
                                "bg-primary/10 text-primary border border-primary/20" :
                                project.status === "배정 중" ?
                                "bg-slot-conflict/10 text-slot-conflict border border-slot-conflict/20" :
                                "bg-primary text-primary-foreground"}`
                                }>
                                
                                        {project.status}
                                      </span>
                                      {group.myRole === "admin" && (
                                        <Popover>
                                          <PopoverTrigger asChild>
                                            <Button
                                              size="sm"
                                              variant="ghost"
                                              className="h-7 w-7 p-0 opacity-0 group-hover:opacity-100 transition-opacity"
                                              onClick={(e) => e.stopPropagation()}
                                              title="색상 라벨"
                                            >
                                              {project.color_label ? (
                                                <span className="h-3.5 w-3.5 rounded-full border border-border" style={projectColorBg(project.color_label)} />
                                              ) : (
                                                <Palette className="h-3.5 w-3.5 text-muted-foreground" />
                                              )}
                                            </Button>
                                          </PopoverTrigger>
                                          <PopoverContent className="w-auto p-2" align="end" onClick={(e) => e.stopPropagation()}>
                                            <div className="grid grid-cols-4 gap-1.5">
                                              {PROJECT_COLORS.map((c) => (
                                                <button
                                                  key={c.id}
                                                  onClick={() => setProjectColor(project.id, c.id)}
                                                  className={cn(
                                                    "h-7 w-7 rounded-full border-2 transition-transform hover:scale-110",
                                                    project.color_label === c.id ? "border-foreground" : "border-transparent"
                                                  )}
                                                  style={{ backgroundColor: `hsl(${c.hsl})` }}
                                                  title={c.label}
                                                />
                                              ))}
                                              <button
                                                onClick={() => setProjectColor(project.id, null)}
                                                className={cn(
                                                  "h-7 w-7 rounded-full border-2 flex items-center justify-center bg-muted transition-transform hover:scale-110",
                                                  !project.color_label ? "border-foreground" : "border-transparent"
                                                )}
                                                title="색상 없음"
                                              >
                                                <X className="h-3 w-3 text-muted-foreground" />
                                              </button>
                                            </div>
                                          </PopoverContent>
                                        </Popover>
                                      )}
                                      {group.myRole === "admin" &&
                              <>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 w-7 p-0 opacity-0 group-hover:opacity-100 transition-opacity"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleProjectHidden(project.id, false);
                                  }}
                                  title="프로젝트 숨기기">
                                  <EyeOff className="h-3.5 w-3.5 text-muted-foreground" />
                                </Button>
                                <AlertDialog>
                                  <AlertDialogTrigger asChild>
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      className="h-7 w-7 p-0 opacity-0 group-hover:opacity-100 transition-opacity"
                                      onClick={(e) => e.stopPropagation()}
                                      title="프로젝트 삭제">
                                      <Trash2 className="h-3.5 w-3.5 text-destructive" />
                                    </Button>
                                  </AlertDialogTrigger>
                                  <AlertDialogContent onClick={(e) => e.stopPropagation()}>
                                    <AlertDialogHeader>
                                      <AlertDialogTitle>프로젝트 삭제</AlertDialogTitle>
                                      <AlertDialogDescription>
                                        {project.name} 프로젝트를 삭제하시겠습니까? 모든 시간대, 응답, 배정 데이터가 영구 삭제됩니다.
                                      </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                      <AlertDialogCancel>취소</AlertDialogCancel>
                                      <AlertDialogAction
                                        className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                        onClick={() => deleteProject(project.id, project.name)}>
                                        삭제
                                      </AlertDialogAction>
                                    </AlertDialogFooter>
                                  </AlertDialogContent>
                                </AlertDialog>
                              </>
                              }
                                      <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-foreground transition-colors" />
                                    </div>
                                  </div>
                                </Card>
                        )}
                            </div>

                            {group.myRole === "admin" && hiddenProjects.length > 0 &&
                      <>
                                <Button
                          variant="ghost"
                          size="sm"
                          className="mt-2 text-xs text-muted-foreground gap-1"
                          onClick={() => setShowHidden((prev) => ({ ...prev, [group.id]: !prev[group.id] }))}>
                          
                                  {isShowingHidden ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                                  숨긴 프로젝트 {hiddenProjects.length}개 {isShowingHidden ? "접기" : "보기"}
                                </Button>

                                {isShowingHidden &&
                        <div className="grid gap-2 mt-1">
                                    {hiddenProjects.map((project) =>
                          <Card
                            key={project.id}
                            className="p-3 cursor-pointer hover:shadow-sm transition-all group border border-dashed opacity-60"
                            onClick={() => setSelectedProject(project.id)}>
                            
                                        <div className="flex items-center justify-between">
                                          <div className="flex items-center gap-3">
                                            <div className="w-8 h-8 rounded-lg bg-muted flex items-center justify-center">
                                              <FolderOpen className="h-3.5 w-3.5 text-muted-foreground" />
                                            </div>
                                            <div>
                                              <h3 className="font-medium text-muted-foreground text-sm">{project.name}</h3>
                                            </div>
                                          </div>
                                          <div className="flex items-center gap-1">
                                            <Button
                                              size="sm"
                                              variant="ghost"
                                              className="h-7 px-2 text-xs gap-1"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                toggleProjectHidden(project.id, true);
                                              }}>
                                              <Eye className="h-3 w-3" />
                                              표시
                                            </Button>
                                            <AlertDialog>
                                              <AlertDialogTrigger asChild>
                                                <Button
                                                  size="sm"
                                                  variant="ghost"
                                                  className="h-7 w-7 p-0"
                                                  onClick={(e) => e.stopPropagation()}
                                                  title="프로젝트 삭제">
                                                  <Trash2 className="h-3.5 w-3.5 text-destructive" />
                                                </Button>
                                              </AlertDialogTrigger>
                                              <AlertDialogContent onClick={(e) => e.stopPropagation()}>
                                                <AlertDialogHeader>
                                                  <AlertDialogTitle>프로젝트 삭제</AlertDialogTitle>
                                                  <AlertDialogDescription>
                                                    {project.name} 프로젝트를 삭제하시겠습니까? 모든 시간대, 응답, 배정 데이터가 영구 삭제됩니다.
                                                  </AlertDialogDescription>
                                                </AlertDialogHeader>
                                                <AlertDialogFooter>
                                                  <AlertDialogCancel>취소</AlertDialogCancel>
                                                  <AlertDialogAction
                                                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                                    onClick={() => deleteProject(project.id, project.name)}>
                                                    삭제
                                                  </AlertDialogAction>
                                                </AlertDialogFooter>
                                              </AlertDialogContent>
                                            </AlertDialog>
                                          </div>
                                        </div>
                                      </Card>
                          )}
                                  </div>
                        }
                              </>
                      }
                          </>);

                })()}
                    </>
              }
                </section>
            );
              })()}
            </div>
          }
        </motion.div>
      </main>
    </div>);

};

export default Dashboard;