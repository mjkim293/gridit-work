import { useState, useMemo, useEffect, useRef } from "react";
import { cn, getUserMemo } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { format, parseISO } from "date-fns";
import { ko } from "date-fns/locale";
import {
  Wand2,
  Save,
  RotateCcw,
  X,
  Plus,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  UserMinus,
  Minus,
  Settings2,
  MapPin,
  Info,
  Check } from
"lucide-react";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger } from
"@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger } from
"@/components/ui/tooltip";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger } from
"@/components/ui/collapsible";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue } from
"@/components/ui/select";
import {
  autoAssign,
  computeStats,
  type SlotInfo,
  type AvailEntry,
  type MemberInfo,
  type Assignment,
  type AssignOptions,
  type ExternalConflict } from
"@/lib/autoAssign";
import { useAuth } from "@/contexts/AuthContext";
import AssignmentExportButtons from "./AssignmentExportButtons";
import MemberAvailabilityPopover from "./MemberAvailabilityPopover";

interface AssignmentEditorProps {
  slots: SlotInfo[];
  availability: AvailEntry[];
  members: MemberInfo[];
  projectId: string;
  projectName?: string;
  groupId: string;
  projectTags?: {id: string;name: string;}[];
  onTagsChanged?: () => void;
  usePreference?: boolean;
  useUnavailable?: boolean;
  onSaved: () => void;
}

type WizardStep = "configure" | "preview" | "edit";

const AssignmentEditor = ({
  slots,
  availability,
  members,
  projectId,
  projectName = "프로젝트",
  groupId,
  projectTags: initialProjectTags = [],
  usePreference = false,
  useUnavailable = false,
  onTagsChanged,
  onSaved
}: AssignmentEditorProps) => {
  const { user } = useAuth();
  const gridRef = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState<WizardStep>("configure");
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [saving, setSaving] = useState(false);
  const [addingSlot, setAddingSlot] = useState<string | null>(null);
  const [pendingSelections, setPendingSelections] = useState<Set<string>>(new Set());
  const [projectTags, setProjectTags] = useState(initialProjectTags);
  const [newTagName, setNewTagName] = useState("");
  const [slotTags, setSlotTags] = useState<Map<string, string>>(() => {
    const m = new Map<string, string>();
    slots.forEach((s) => {if ((s as any).tag) m.set(s.id, (s as any).tag);});
    return m;
  });

  const [preventConsecutive, setPreventConsecutive] = useState(false);
  const [maxPerDayEnabled, setMaxPerDayEnabled] = useState(false);
  const [maxPerDay, setMaxPerDay] = useState(3);
  const [clusterEnabled, setClusterEnabled] = useState(false);
  const [clusterMaxGap, setClusterMaxGap] = useState(1);
  const [excludedMembers, setExcludedMembers] = useState<Set<string>>(new Set());
  const [responseSortByCount, setResponseSortByCount] = useState(true);
  const [responseSummaryOpen, setResponseSummaryOpen] = useState(false);

  const memberResponseSummary = useMemo(() => {
    const map = new Map<string, { available: number; prefer: number; unavailable: number }>();
    members.forEach((m) => map.set(m.user_id, { available: 0, prefer: 0, unavailable: 0 }));
    availability.forEach((a) => {
      const row = map.get(a.user_id);
      if (!row) return;
      if (a.status === "선호") row.prefer += 1;
      else if (a.status === "가능") row.available += 1;
      else if (a.status === "불가") row.unavailable += 1;
    });
    const totalSlots = slots.length;
    const rows = members.map((m) => {
      const r = map.get(m.user_id)!;
      const responded = r.available + r.prefer + r.unavailable;
      const availableCount = r.available + r.prefer;
      return {
        user_id: m.user_id,
        display_name: m.display_name,
        available: r.available,
        prefer: r.prefer,
        unavailable: r.unavailable,
        responded,
        availableCount,
        unresponded: Math.max(0, totalSlots - responded),
      };
    });
    if (responseSortByCount) {
      rows.sort((a, b) => a.availableCount - b.availableCount || a.display_name.localeCompare(b.display_name, "ko"));
    } else {
      rows.sort((a, b) => a.display_name.localeCompare(b.display_name, "ko"));
    }
    return { rows, totalSlots };
  }, [members, availability, slots, responseSortByCount]);

  const renderResponseSummaryGrid = () => (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1">
      {memberResponseSummary.rows.map((r) => {
        const excluded = excludedMembers.has(r.user_id);
        const total = memberResponseSummary.totalSlots;
        const ratio = total > 0 ? r.availableCount / total : 0;
        const low = responseSortByCount && r.availableCount <= Math.max(1, Math.floor(total * 0.3));
        return (
          <div
            key={r.user_id}
            title={`가용 ${r.availableCount} / 전체 ${total}${r.prefer ? ` · 선호 ${r.prefer}` : ""}${r.unavailable ? ` · 불가 ${r.unavailable}` : ""}${r.unresponded ? ` · 미응답 ${r.unresponded}` : ""}`}
            className={cn(
              "flex items-center gap-2 rounded-md px-2 py-1",
              excluded ? "opacity-40" : "",
              low && !excluded && "bg-primary/5"
            )}
          >
            <span className="text-xs font-medium text-foreground w-20 truncate shrink-0">
              {r.display_name}
            </span>
            <div className="flex-1 h-1 rounded-full bg-muted/40 overflow-hidden min-w-[24px]">
              <div
                className={cn("h-full rounded-full", low && !excluded ? "bg-primary" : "bg-primary/60")}
                style={{ width: `${ratio * 100}%` }}
              />
            </div>
            <span className="text-[11px] tabular-nums text-muted-foreground shrink-0">
              <span className="font-semibold text-foreground">{r.availableCount}</span>
              <span className="opacity-60">/{total}</span>
            </span>
          </div>
        );
      })}
    </div>
  );

  const ResponseSummaryHeader = ({ collapsible }: { collapsible?: boolean }) => (
    <div className="flex items-center justify-between gap-2 flex-wrap">
      <div>
        <h4 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
          <Info className="h-3.5 w-3.5 text-primary" /> 멤버별 응답 현황
        </h4>
        <p className="text-xs text-muted-foreground mt-0.5">
          전체 {memberResponseSummary.totalSlots}개 슬롯 기준 · 가용 = 가능 + 선호
        </p>
      </div>
      {collapsible ?
        <ChevronDown className={cn("h-4 w-4 text-muted-foreground transition-transform", responseSummaryOpen && "rotate-180")} /> :
        <button
          onClick={() => setResponseSortByCount((v) => !v)}
          className="text-[11px] px-2.5 h-7 rounded-md border border-border text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors whitespace-nowrap"
        >
          정렬: {responseSortByCount ? "가용 적은 순" : "이름순 (ㄱㄴㄷ)"}
        </button>
      }
    </div>
  );

  const [conflicts, setConflicts] = useState<ExternalConflict[]>([]);
  const [slotRequirements, setSlotRequirements] = useState<Map<string, number>>(() => {
    const m = new Map<string, number>();
    slots.forEach((s) => m.set(s.id, s.required_members));
    return m;
  });
  const [slotDateIdx, setSlotDateIdx] = useState(0);
  const [bulkReq, setBulkReq] = useState(1);
  const [allowUnresponded, setAllowUnresponded] = useState(false);
  const [gridDateIdx, setGridDateIdx] = useState(0);
  // Hardcoded priorities: fairness > scarcity (+ preference if enabled)
  const priorities = useMemo(() => {
    const base: ("fairness" | "scarcity" | "preference")[] = ["fairness", "scarcity"];
    if (usePreference) base.push("preference");
    return base;
  }, [usePreference]);

  // Memo state: global per member and per slot+member
  const [globalMemos, setGlobalMemos] = useState<Map<string, string>>(new Map());
  const [slotMemos, setSlotMemos] = useState<Map<string, string>>(new Map());
  const [memoInput, setMemoInput] = useState("");
  const [memoScope, setMemoScope] = useState<"global" | "slot">("slot");
  const [editingMemo, setEditingMemo] = useState<{slotId: string;userId: string;} | null>(null);
  const [showLocationTags, setShowLocationTags] = useState(false);

  const getMemo = (slotId: string, userId: string): string => {
    const slotKey = `${slotId}|${userId}`;
    return slotMemos.get(slotKey) || globalMemos.get(userId) || "";
  };

  const saveMemo = () => {
    if (!editingMemo) return;
    const { slotId, userId } = editingMemo;
    if (memoScope === "global") {
      setGlobalMemos((prev) => {
        const next = new Map(prev);
        if (memoInput.trim()) next.set(userId, memoInput.trim());else
        next.delete(userId);
        return next;
      });
      // Clear any slot-specific memos for this user when setting global
      setSlotMemos((prev) => {
        const next = new Map(prev);
        for (const key of next.keys()) {
          if (key.endsWith(`|${userId}`)) next.delete(key);
        }
        return next;
      });
    } else {
      setSlotMemos((prev) => {
        const next = new Map(prev);
        const key = `${slotId}|${userId}`;
        if (memoInput.trim()) next.set(key, memoInput.trim());else
        next.delete(key);
        return next;
      });
    }
    setEditingMemo(null);
  };

  const openMemoEditor = (slotId: string, userId: string) => {
    const slotKey = `${slotId}|${userId}`;
    const existing = slotMemos.get(slotKey) || globalMemos.get(userId) || "";
    setMemoInput(existing);
    setMemoScope("slot");
    setEditingMemo({ slotId, userId });
  };

  // Fetch cross-project conflicts from same group
  useEffect(() => {
    const fetchConflicts = async () => {
      // Get all other projects in same group
      const { data: otherProjects } = await supabase.
      from("projects").
      select("id, name").
      eq("group_id", groupId).
      neq("id", projectId).
      eq("status", "배정 완료");

      if (!otherProjects || otherProjects.length === 0) {
        setConflicts([]);
        return;
      }

      const otherProjectIds = otherProjects.map((p) => p.id);
      const projectNameMap = new Map(otherProjects.map((p) => [p.id, p.name]));

      // Get time slots for those projects
      const { data: otherSlots } = await supabase.
      from("time_slots").
      select("id, project_id, date, start_time, end_time").
      in("project_id", otherProjectIds);

      if (!otherSlots || otherSlots.length === 0) {
        setConflicts([]);
        return;
      }

      const slotIds = otherSlots.map((s) => s.id);
      const slotMap = new Map(otherSlots.map((s) => [s.id, s]));

      // Get assignments for those slots
      const { data: otherAssignments } = await supabase.
      from("assignments").
      select("user_id, time_slot_id").
      in("time_slot_id", slotIds);

      const externalConflicts: ExternalConflict[] = (otherAssignments || []).map((a) => {
        const slot = slotMap.get(a.time_slot_id)!;
        return {
          user_id: a.user_id,
          date: slot.date,
          start_time: slot.start_time,
          end_time: slot.end_time,
          project_name: projectNameMap.get(slot.project_id) || ""
        };
      });

      setConflicts(externalConflicts);
    };

    fetchConflicts();
  }, [groupId, projectId]);

  // Load existing assignments from DB so admin can keep editing after publishing
  const [didInitFromDb, setDidInitFromDb] = useState(false);
  useEffect(() => {
    if (didInitFromDb) return;
    if (!slots || slots.length === 0) return;
    const loadExisting = async () => {
      const slotIds = slots.map((s) => s.id);
      const { data, error } = await supabase
        .from("assignments")
        .select("time_slot_id, user_id, reason")
        .in("time_slot_id", slotIds);
      if (error) {
        setDidInitFromDb(true);
        return;
      }
      if (data && data.length > 0) {
        setAssignments(
          data.map((a) => ({
            time_slot_id: a.time_slot_id,
            user_id: a.user_id,
            reason: a.reason || "수동 배정",
          }))
        );
        // Restore per-slot memos from reason field (user-written notes)
        const slotMemoMap = new Map<string, string>();
        for (const a of data) {
          const memo = getUserMemo(a.reason);
          if (memo) slotMemoMap.set(`${a.time_slot_id}|${a.user_id}`, memo);
        }
        if (slotMemoMap.size > 0) setSlotMemos(slotMemoMap);
        setStep("edit");
      }
      setDidInitFromDb(true);
    };
    loadExisting();
  }, [slots, didInitFromDb]);

  const dates = useMemo(() => [...new Set(slots.map((s) => s.date))].sort(), [slots]);
  const allTimes = useMemo(
    () => [...new Set(slots.map((s) => `${s.start_time}|${s.end_time}`))].sort(),
    [slots]
  );

  const activeMembers = useMemo(
    () => members.filter((m) => !excludedMembers.has(m.user_id)),
    [members, excludedMembers]
  );

  const stats = useMemo(
    () => computeStats(assignments, members, availability, excludedMembers),
    [assignments, members, availability, excludedMembers]
  );

  const formatDate = (d: string) => {
    try {
      return format(parseISO(d), "M/d (EEE)", { locale: ko });
    } catch {
      return d;
    }
  };
  const formatTime = (t: string) => t.slice(0, 5);

  const toggleExclude = (userId: string) => {
    setExcludedMembers((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) next.delete(userId);else
      next.add(userId);
      return next;
    });
  };

  const updateRequired = (slotId: string, delta: number) => {
    setSlotRequirements((prev) => {
      const next = new Map(prev);
      const current = next.get(slotId) ?? 1;
      next.set(slotId, Math.max(0, current + delta));
      return next;
    });
  };

  // Slots with zero availability responses
  const slotsWithNoResponse = useMemo(() => {
    const set = new Set<string>();
    for (const slot of slots) {
      const hasResponse = availability.some(
        (a) => a.time_slot_id === slot.id && a.status !== "불가"
      );
      if (!hasResponse) set.add(slot.id);
    }
    return set;
  }, [slots, availability]);

  const handleRun = (shuffle = false) => {
    const options: AssignOptions = {
      preventConsecutive,
      excludedMembers,
      slotRequirements,
      shuffle,
      conflicts,
      usePreference,
      useUnavailable,
      allowUnresponded: useUnavailable && allowUnresponded,
      maxPerDay: maxPerDayEnabled ? maxPerDay : undefined,
      clusterMaxGap: clusterEnabled ? clusterMaxGap : undefined,
      priorities
    };
    const result = autoAssign(slots, availability, members, options);
    setAssignments(result);
    setStep("edit");
    toast({ title: shuffle ? "셔플 완료" : "자동 배정 완료", description: `${result.length}건 배정됨` });
  };

  const handleReset = () => {
    setAssignments([]);
    setStep("configure");
  };

  const addTag = async () => {
    if (!newTagName.trim()) return;
    const { data, error } = await supabase.
    from("project_tags").
    insert({ project_id: projectId, name: newTagName.trim() } as any).
    select().
    single();
    if (error) {
      toast({ title: "오류", description: error.message, variant: "destructive" });
      return;
    }
    if (data) setProjectTags((prev) => [...prev, data as any]);
    setNewTagName("");
    onTagsChanged?.();
  };

  const removeTag = async (tagId: string) => {
    const tag = projectTags.find((t) => t.id === tagId);
    if (tag) {
      await supabase.from("time_slots").update({ tag: null }).eq("project_id", projectId).eq("tag", tag.name);
      // Also clear from local slotTags
      setSlotTags((prev) => {
        const next = new Map(prev);
        for (const [k, v] of next) {if (v === tag.name) next.delete(k);}
        return next;
      });
    }
    await supabase.from("project_tags").delete().eq("id", tagId);
    setProjectTags((prev) => prev.filter((t) => t.id !== tagId));
    onTagsChanged?.();
  };

  const removeAssignment = (slotId: string, userId: string) => {
    setAssignments((prev) =>
    prev.filter((a) => !(a.time_slot_id === slotId && a.user_id === userId))
    );
  };

  const addAssignment = (slotId: string, userId: string) => {
    setAssignments((prev) => [
    ...prev,
    { time_slot_id: slotId, user_id: userId, reason: "수동 배정" }]
    );
  };

  const addMultipleAssignments = (slotId: string, userIds: string[]) => {
    setAssignments((prev) => [
    ...prev,
    ...userIds.map((uid) => ({ time_slot_id: slotId, user_id: uid, reason: "수동 배정" }))]
    );
    setAddingSlot(null);
    setPendingSelections(new Set());
  };

  const togglePendingSelection = (userId: string) => {
    setPendingSelections((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) next.delete(userId);else
      next.add(userId);
      return next;
    });
  };

  const openAddMenu = (slotKey: string) => {
    setAddingSlot(slotKey);
    setPendingSelections(new Set());
  };

  const getSlotAssignments = (slotId: string) =>
  assignments.filter((a) => a.time_slot_id === slotId);

  const getUnassignedForSlot = (slotId: string) => {
    const assigned = new Set(getSlotAssignments(slotId).map((a) => a.user_id));

    // Members who marked available for this slot
    const availableSet = new Set(
      availability.
      filter((a) => a.time_slot_id === slotId && a.status !== "불가").
      map((a) => a.user_id)
    );

    return activeMembers.
    filter((m) => !assigned.has(m.user_id)).
    map((m) => ({
      user_id: m.user_id,
      display_name: m.display_name,
      isAvailable: availableSet.has(m.user_id)
    })).
    sort((a, b) => a.isAvailable === b.isAvailable ? 0 : a.isAvailable ? -1 : 1);
  };

  const saveAssignments = async (targetStatus: "배정 중" | "배정 완료") => {
    if (assignments.length === 0) return;
    setSaving(true);
    try {
      const slotIds = slots.map((s) => s.id);
      await supabase.from("assignments").delete().in("time_slot_id", slotIds);

      const rows = assignments.map((a) => {
        const memo = getMemo(a.time_slot_id, a.user_id);
        return {
          time_slot_id: a.time_slot_id,
          user_id: a.user_id,
          reason: memo || a.reason,
          assigned_by: "auto"
        };
      });

      const { error } = await supabase.from("assignments").insert(rows);
      if (error) throw error;

      // Also save updated required_members and tags
      for (const [slotId, req] of slotRequirements) {
        const tag = slotTags.get(slotId) || null;
        await supabase.from("time_slots").update({ required_members: req, tag }).eq("id", slotId);
      }

      await supabase.
      from("projects").
      update({ status: targetStatus }).
      eq("id", projectId);

      if (targetStatus === "배정 완료") {
        toast({ title: "배정 확정 완료", description: `${assignments.length}건이 확정되었습니다. 멤버들이 볼 수 있습니다.` });
      } else {
        toast({ title: "임시 저장 완료", description: `${assignments.length}건이 저장되었습니다. 아직 멤버에게 공개되지 않았습니다.` });
      }
      onSaved();
    } catch (e: any) {
      toast({ title: "저장 오류", description: e.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handleDraftSave = () => saveAssignments("배정 중");
  const handlePublish = () => saveAssignments("배정 완료");

  // Fairness indicators
  const fairnessInfo = useMemo(() => {
    if (stats.length === 0) return null;
    const counts = stats.map((s) => s.count);
    const min = Math.min(...counts);
    const max = Math.max(...counts);
    const avg = counts.reduce((s, c) => s + c, 0) / counts.length;
    const variance = counts.reduce((s, c) => s + (c - avg) ** 2, 0) / counts.length;
    return { min, max, avg: avg.toFixed(1), stdDev: Math.sqrt(variance).toFixed(1), diff: max - min };
  }, [stats]);

  const exportSlotAssignments = useMemo(() => {
    return slots.map((slot) => {
      const assigned = assignments.filter((a) => a.time_slot_id === slot.id);
      return {
        date: slot.date,
        startTime: slot.start_time,
        endTime: slot.end_time,
        tag: slotTags.get(slot.id) || (slot as any).tag || null,
        members: assigned.map((a) => ({
          name: members.find((m) => m.user_id === a.user_id)?.display_name || "?",
          memo: getMemo(slot.id, a.user_id),
        })),
      };
    }).filter((s) => s.members.length > 0);
  }, [slots, assignments, members, slotTags, slotMemos, globalMemos]);

  // ============ RENDER ============

  // Step indicator
  const stepLabels = [
  { key: "configure", label: "설정" },
  { key: "preview", label: "미리보기" },
  { key: "edit", label: "수정" }];


  return (
    <Card className="border p-0 overflow-hidden">
      {/* Header with step indicator */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 pt-5 pb-4 border-b border-border/50 bg-secondary/30">
        <h3 className="font-semibold text-foreground flex items-center gap-2 shrink-0 text-base">
          <Wand2 className="h-4 w-4 text-primary" /> 배정 마법사
          <TooltipProvider delayDuration={200}>
            <Tooltip>
              <TooltipTrigger asChild>
                <Info className="h-3.5 w-3.5 text-muted-foreground/50 cursor-help" />
              </TooltipTrigger>
              <TooltipContent side="bottom" className="max-w-[240px] text-[11px] leading-relaxed text-muted-foreground">
                <p className="font-medium mb-0.5 text-muted-foreground/80">배정 로직</p>
                <p className="text-muted-foreground/70">가용 인원이 적은 슬롯부터 우선 배정하고,<br />배정 횟수가 적은 멤버를 먼저 선택하여<br />공정하고 균등한 스케줄을 만듭니다.</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </h3>
        {/* Step indicator - pill style */}
        <div className="flex items-center gap-0.5 bg-muted/60 rounded-full p-0.5">
          {stepLabels.map((s, i) =>
          <button
            key={s.key}
            onClick={() => {
              if (s.key === "configure") handleReset();else
              if (s.key === "preview" && assignments.length > 0) setStep("preview");else
              if (s.key === "edit" && assignments.length > 0) setStep("edit");
            }}
            disabled={s.key !== "configure" && assignments.length === 0}
            className={cn(
              "flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium transition-all whitespace-nowrap",
              step === s.key ?
              "bg-primary text-primary-foreground shadow-sm" :
              assignments.length > 0 || s.key === "configure" ?
              "text-muted-foreground hover:text-foreground cursor-pointer" :
              "text-muted-foreground/40 cursor-not-allowed"
            )}>
            
              <span className={cn(
              "w-4 h-4 rounded-full text-[10px] flex items-center justify-center font-bold shrink-0",
              step === s.key ? "bg-primary-foreground/20" : "bg-muted-foreground/10"
            )}>
                {i + 1}
              </span>
              {s.label}
            </button>
          )}
        </div>
      </div>

      <div className="p-5">
      {/* ====== STEP 1: CONFIGURE ====== */}
      {step === "configure" &&
        <div className="space-y-4">

          {/* Section 1: 연속 슬롯 + 하루 최대 배정 */}
          <div className="rounded-xl border border-border/60 bg-card p-3 space-y-2.5">
            <h4 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
              <Settings2 className="h-3.5 w-3.5 text-primary" /> 배정 규칙
            </h4>

            {/* Prevent consecutive */}
            <div className="flex items-start gap-3">
              <Switch
                id="prevent-consecutive"
                checked={preventConsecutive}
                onCheckedChange={(v) => {setPreventConsecutive(v);if (v) setClusterEnabled(false);}}
                className="mt-0.5 shrink-0" />
              <div>
                <Label htmlFor="prevent-consecutive" className="text-[13px] cursor-pointer">
                  연속 슬롯 금지
                </Label>
                <p className="text-xs text-muted-foreground mt-0.5">
                  같은 사람이 연속된 시간대에 배정되지 않도록 합니다
                </p>
              </div>
            </div>

            <div className="border-t border-border/40" />

            {/* Cluster preference */}
            <div className="flex items-start gap-3">
              <Switch
                id="cluster-prefer"
                checked={clusterEnabled}
                onCheckedChange={(v) => {setClusterEnabled(v);if (v) setPreventConsecutive(false);}}
                className="mt-0.5 shrink-0" />
              <div className="flex-1">
                <Label htmlFor="cluster-prefer" className="text-[13px] cursor-pointer">
                  연속 배정 선호
                </Label>
                <p className="text-xs text-muted-foreground mt-0.5">
                  같은 사람을 가까운 시간대에 몰아서 배정합니다
                </p>
                {clusterEnabled &&
                <div className="flex items-center gap-0.5 mt-1.5">
                    <span className="text-[11px] text-muted-foreground mr-1">최대 간격:</span>
                    <button
                    onClick={() => setClusterMaxGap(Math.max(1, clusterMaxGap - 1))}
                    className="h-6 w-6 flex items-center justify-center rounded border border-border text-muted-foreground hover:text-foreground">
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="text-xs font-semibold text-foreground w-6 text-center">{clusterMaxGap}</span>
                    <button
                    onClick={() => setClusterMaxGap(clusterMaxGap + 1)}
                    className="h-6 w-6 flex items-center justify-center rounded border border-border text-muted-foreground hover:text-foreground">
                      <Plus className="h-3 w-3" />
                    </button>
                    <span className="text-[10px] text-muted-foreground ml-1">칸</span>
                  </div>
                }
              </div>
            </div>

            <div className="border-t border-border/40" />

            {/* Max per day */}
            <div className="flex items-start gap-3">
              <Switch
                id="max-per-day"
                checked={maxPerDayEnabled}
                onCheckedChange={setMaxPerDayEnabled}
                className="mt-0.5 shrink-0" />
              <div className="flex-1">
                <Label htmlFor="max-per-day" className="text-[13px] cursor-pointer">
                  하루 최대 배정 횟수 제한
                </Label>
                <p className="text-xs text-muted-foreground mt-0.5">
                  개인별 하루 최대 배정 횟수를 정합니다
                </p>
                {maxPerDayEnabled &&
                <div className="flex items-center gap-0.5 mt-1.5">
                    <button
                    onClick={() => setMaxPerDay(Math.max(1, maxPerDay - 1))}
                    className="h-6 w-6 flex items-center justify-center rounded border border-border text-muted-foreground hover:text-foreground">
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="text-xs font-semibold text-foreground w-6 text-center">{maxPerDay}</span>
                    <button
                    onClick={() => setMaxPerDay(maxPerDay + 1)}
                    className="h-6 w-6 flex items-center justify-center rounded border border-border text-muted-foreground hover:text-foreground">
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                }
              </div>
            </div>

            {/* Allow unresponded */}
            {useUnavailable &&
            <>
                <div className="border-t border-border/40" />
                <div className="flex items-start gap-3">
                  <Switch
                  id="allow-unresponded"
                  checked={allowUnresponded}
                  onCheckedChange={setAllowUnresponded}
                  className="mt-0.5 shrink-0" />
                  <div>
                    <Label htmlFor="allow-unresponded" className="text-[13px] cursor-pointer">
                      미응답 슬롯에도 배정
                    </Label>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      응답하지 않은 멤버도 인원이 부족하면 배정합니다 (불가 표시된 곳은 제외)
                    </p>
                  </div>
                </div>
              </>
            }
          </div>


          {/* Section 2: Member response summary */}
          <div className="rounded-xl border border-border/60 bg-card p-4">
            <div className="flex items-center justify-between mb-3 gap-2 flex-wrap">
              <div>
                <h4 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                  <Info className="h-3.5 w-3.5 text-primary" /> 멤버별 응답 현황
                </h4>
                <p className="text-xs text-muted-foreground mt-0.5">
                  전체 {memberResponseSummary.totalSlots}개 슬롯 기준 · 가용 = 가능 + 선호
                </p>
              </div>
              <button
                onClick={() => setResponseSortByCount((v) => !v)}
                className="text-[11px] px-2.5 h-7 rounded-md border border-border text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors whitespace-nowrap"
              >
                정렬: {responseSortByCount ? "가용 적은 순" : "이름순 (ㄱㄴㄷ)"}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1">
              {memberResponseSummary.rows.map((r) => {
                const excluded = excludedMembers.has(r.user_id);
                const total = memberResponseSummary.totalSlots;
                const ratio = total > 0 ? r.availableCount / total : 0;
                const low = responseSortByCount && r.availableCount <= Math.max(1, Math.floor(total * 0.3));
                return (
                  <div
                    key={r.user_id}
                    title={`가용 ${r.availableCount} / 전체 ${total}${r.prefer ? ` · 선호 ${r.prefer}` : ""}${r.unavailable ? ` · 불가 ${r.unavailable}` : ""}${r.unresponded ? ` · 미응답 ${r.unresponded}` : ""}`}
                    className={cn(
                      "flex items-center gap-2 rounded-md px-2 py-1",
                      excluded ? "opacity-40" : "",
                      low && !excluded && "bg-primary/5"
                    )}
                  >
                    <span className="text-xs font-medium text-foreground w-20 truncate shrink-0">
                      {r.display_name}
                    </span>
                    <div className="flex-1 h-1 rounded-full bg-muted/40 overflow-hidden min-w-[24px]">
                      <div
                        className={cn("h-full rounded-full", low && !excluded ? "bg-primary" : "bg-primary/60")}
                        style={{ width: `${ratio * 100}%` }}
                      />
                    </div>
                    <span className="text-[11px] tabular-nums text-muted-foreground shrink-0">
                      <span className="font-semibold text-foreground">{r.availableCount}</span>
                      <span className="opacity-60">/{total}</span>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Section 3: Slot requirements */}
          <div className="rounded-xl border border-border/60 bg-card p-4">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                <Settings2 className="h-3.5 w-3.5 text-primary" /> 슬롯별 필요 인원
              </h4>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] sm:text-xs text-muted-foreground whitespace-nowrap">일괄</span>
                <div className="flex items-center border border-border rounded-md overflow-hidden">
                  <button
                    onClick={() => setBulkReq((v) => Math.max(0, v - 1))}
                    className="h-7 px-2 text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors">
                    <Minus className="h-3 w-3" />
                  </button>
                  <span className="h-7 w-8 flex items-center justify-center text-xs font-semibold text-foreground border-x border-border">
                    {bulkReq}
                  </span>
                  <button
                    onClick={() => setBulkReq((v) => v + 1)}
                    className="h-7 px-2 text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors">
                    <Plus className="h-3 w-3" />
                  </button>
                </div>
                <button
                  onClick={() => {
                    setSlotRequirements((prev) => {
                      const next = new Map(prev);
                      slots.forEach((s) => next.set(s.id, bulkReq));
                      return next;
                    });
                    toast({ title: `전체 슬롯 ${bulkReq}명으로 설정` });
                  }}
                  className="h-7 px-2.5 text-[11px] sm:text-xs font-medium rounded-md border border-primary/30 text-primary hover:bg-primary/10 transition-colors whitespace-nowrap">
                  적용
                </button>
              </div>
            </div>

            {/* Mobile: single date view */}
            <div className="sm:hidden">
              <div className="flex items-center justify-between mb-2">
                <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => setSlotDateIdx((i) => Math.max(0, i - 1))} disabled={slotDateIdx === 0}>
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="text-xs font-semibold text-foreground">
                  {formatDate(dates[slotDateIdx] || "")} ({slotDateIdx + 1}/{dates.length})
                </span>
                <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => setSlotDateIdx((i) => Math.min(dates.length - 1, i + 1))} disabled={slotDateIdx >= dates.length - 1}>
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
              <div className="space-y-1">
                {allTimes.map((timeKey) => {
                  const [start, end] = timeKey.split("|");
                  const date = dates[slotDateIdx];
                  const slot = slots.find((s) => s.date === date && s.start_time === start && s.end_time === end);
                  if (!slot) return null;
                  const req = slotRequirements.get(slot.id) ?? 1;
                  const noResponse = slotsWithNoResponse.has(slot.id);
                  return (
                    <div key={timeKey} className={`flex items-center justify-between rounded-lg border px-3 h-9 ${noResponse ? "bg-transparent border-dashed border-muted-foreground/50" : "bg-secondary/85 border-border/50"}`}>
                      <span className="text-xs text-muted-foreground font-medium">{formatTime(start)}-{formatTime(end)}</span>
                      <div className="flex items-center gap-2">
                        <button onClick={() => updateRequired(slot.id, -1)} className="text-muted-foreground hover:text-foreground p-1"><Minus className="h-3.5 w-3.5" /></button>
                        <span className="text-sm font-semibold text-foreground w-4 text-center">{req}</span>
                        <button onClick={() => updateRequired(slot.id, 1)} className="text-muted-foreground hover:text-foreground p-1"><Plus className="h-3.5 w-3.5" /></button>
                      </div>
                    </div>);
                })}
              </div>
            </div>

            {/* Desktop: grid view */}
            <div className="hidden sm:block overflow-x-auto">
              <div
                className="grid gap-1"
                style={{
                  gridTemplateColumns: `100px repeat(${dates.length}, minmax(64px, 1fr))`
                }}>
                <div />
                {dates.map((d) =>
                <div key={d} className="text-center text-[10px] sm:text-xs font-semibold text-foreground py-1">
                    {formatDate(d)}
                  </div>
                )}
                {allTimes.map((timeKey) => {
                  const [start, end] = timeKey.split("|");
                  return (
                    <div key={timeKey} className="contents">
                      <div className="text-[11px] sm:text-sm text-muted-foreground flex items-center justify-end pr-2 font-medium whitespace-nowrap">
                        {formatTime(start)}-{formatTime(end)}
                      </div>
                      {dates.map((date) => {
                        const slot = slots.find(
                          (s) => s.date === date && s.start_time === start && s.end_time === end
                        );
                        if (!slot)
                        return <div key={`${date}-${timeKey}`} className="rounded bg-muted/20 h-8" />;

                        const req = slotRequirements.get(slot.id) ?? 1;
                        const noResponse = slotsWithNoResponse.has(slot.id);
                        return (
                          <div
                            key={slot.id}
                            className={`flex items-center justify-center gap-1 rounded-lg border h-8 ${
                            noResponse ?
                            "bg-transparent border-dashed border-muted-foreground/50" :
                            "bg-secondary/85 border-border/50"}`
                            }
                            title={noResponse ? "응답 없음" : undefined}>
                            <button
                              onClick={() => updateRequired(slot.id, -1)}
                              className="text-muted-foreground hover:text-foreground p-0.5">
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="text-xs font-semibold text-foreground w-4 text-center">
                              {req}
                            </span>
                            <button
                              onClick={() => updateRequired(slot.id, 1)}
                              className="text-muted-foreground hover:text-foreground p-0.5">
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>);
                      })}
                    </div>);
                })}
              </div>
            </div>
            <p className="text-xs text-muted-foreground mt-4 flex items-center justify-end gap-2">
              <span className="inline-block w-5 h-4 rounded border border-dashed border-muted-foreground/50 shrink-0" />
              아무도 일정을 기입하지 않은 슬롯입니다
            </p>
          </div>

          {/* Section 5: Member selection */}
          <div className="rounded-xl border border-border/60 bg-card p-4">
            <h4 className="text-sm font-semibold text-foreground mb-1 flex items-center gap-1.5">
              <UserMinus className="h-3.5 w-3.5 text-primary" /> 참여 멤버 선택
            </h4>
            <p className="text-xs text-muted-foreground mb-3">
              배정 대상에서 제외할 멤버를 클릭하세요
            </p>
            <div className="flex flex-wrap gap-2">
              {members.map((m) => {
                const excluded = excludedMembers.has(m.user_id);
                return (
                  <button
                    key={m.user_id}
                    onClick={() => toggleExclude(m.user_id)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all border ${
                    excluded ?
                    "bg-muted/50 text-muted-foreground border-border line-through opacity-50" :
                    "bg-secondary text-secondary-foreground border-transparent"}`
                    }>
                    {m.display_name}
                  </button>);
              })}
            </div>
          </div>

          {/* Conflicts warning */}
          {conflicts.length > 0 &&
          <div className="rounded-xl bg-amber-500/10 border border-amber-500/20 p-3">
              <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
                ⚠ 다른 프로젝트에서 {conflicts.length}건의 기존 배정이 감지되었습니다.
                자동 배정 시 시간이 겹치는 멤버는 자동으로 제외됩니다.
              </p>
            </div>
          }

          {/* Run button */}
          <div className="flex justify-end pt-1">
            <Button className="gap-1.5" onClick={() => handleRun()}>
              <Wand2 className="h-4 w-4" /> 자동 배정 실행
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
        }

      {/* ====== STEP 2: PREVIEW ====== */}
      {step === "preview" &&
        <div className="space-y-4">
          {/* Fairness dashboard */}
          {fairnessInfo &&
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="rounded-lg bg-secondary/50 border border-border/50 p-2.5 text-center">
                <p className="text-lg font-bold text-foreground">{assignments.length}</p>
                <p className="text-[10px] sm:text-xs text-muted-foreground">총 배정</p>
              </div>
              <div className="rounded-lg bg-secondary/50 border border-border/50 p-2.5 text-center">
                <p className="text-lg font-bold text-foreground">{fairnessInfo.avg}</p>
                <p className="text-[10px] sm:text-xs text-muted-foreground">인당 평균</p>
              </div>
              <div className="rounded-lg bg-secondary/50 border border-border/50 p-2.5 text-center">
                <p className={`text-lg font-bold ${fairnessInfo.diff <= 1 ? "text-primary" : "text-slot-conflict"}`}>
                  {fairnessInfo.diff}
                </p>
                <p className="text-[10px] sm:text-xs text-muted-foreground">최대 편차</p>
              </div>
              <div className="rounded-lg bg-secondary/50 border border-border/50 p-2.5 text-center">
                <p className="text-lg font-bold text-foreground">{activeMembers.length}</p>
                <p className="text-[10px] sm:text-xs text-muted-foreground">참여 인원</p>
              </div>
            </div>
          }

          {/* Per-member stats */}
          <div className="flex flex-wrap gap-2">
            {stats.map((s) =>
            <MemberAvailabilityPopover
              key={s.user_id}
              userId={s.user_id}
              displayName={s.display_name}
              slots={slots}
              availability={availability}
              usePreference={usePreference}
              useUnavailable={useUnavailable}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs border transition-colors ${
              s.count > 0 ?
              "bg-card text-foreground border-border shadow-sm hover:bg-accent/35 hover:border-primary/20" :
              "bg-background text-muted-foreground border-dashed border-border hover:bg-muted/30"}`
              }>
              <span className="font-medium">{s.display_name}</span>
              <Badge variant="outline" className="rounded-md border-border bg-muted/70 text-[10px] sm:text-xs px-1.5 py-0 text-foreground/85">
                {s.count}회
              </Badge>
            </MemberAvailabilityPopover>
            )}
          </div>

          {/* Unassigned members */}
          {(() => {
            const unassigned = stats.filter((s) => s.count === 0);
            if (unassigned.length === 0) return null;
            return (
              <div className="rounded-lg bg-transparent border border-dashed border-muted-foreground/40 p-3">
                <p className="text-xs font-medium text-muted-foreground mb-1.5">
                  미배정 멤버 ({unassigned.length}명)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {unassigned.map((s) =>
                  <MemberAvailabilityPopover
                    key={s.user_id}
                    userId={s.user_id}
                    displayName={s.display_name}
                    slots={slots}
                    availability={availability}
                    usePreference={usePreference}
                    useUnavailable={useUnavailable}
                    className="text-xs text-foreground/50 underline-offset-2 hover:underline hover:text-foreground cursor-pointer"
                  />
                  )}
                </div>
              </div>);

          })()}

          {/* Location tag toggle */}
          <div className="flex items-center justify-end gap-2">
            <label htmlFor="show-location-tags-preview" className="text-xs text-muted-foreground cursor-pointer">
              장소 태그 표시
            </label>
            <Switch
              id="show-location-tags-preview"
              checked={showLocationTags}
              onCheckedChange={setShowLocationTags}
            />
          </div>

          {/* Grid preview */}
          <div ref={gridRef}>
            {renderGrid(false)}
          </div>

          {/* Export buttons */}
          <div className="flex justify-end">
            <AssignmentExportButtons
              projectName={projectName}
              slotAssignments={exportSlotAssignments}
              captureRef={gridRef}
            />
          </div>

          {/* Nav buttons */}
          <div className="flex justify-between pt-2">
            <Button variant="ghost" className="gap-1 text-xs" onClick={handleReset}>
              <ChevronLeft className="h-4 w-4" /> 다시 설정
            </Button>
            <div className="flex gap-2">
              <Button variant="outline" className="gap-1 text-xs" onClick={() => handleRun(true)}>
                <RotateCcw className="h-3.5 w-3.5" /> 셔플
              </Button>
              <Button className="gap-1 text-xs font-semibold bg-accent/40 text-accent-foreground hover:bg-accent/60 border border-accent" variant="ghost" onClick={() => setStep("edit")}>
                수정하기 <ChevronRight className="h-4 w-4" />
              </Button>
              <Button variant="outline" className="gap-1 text-xs" onClick={handleDraftSave} disabled={saving}>
                <Save className="h-3.5 w-3.5" /> {saving ? "저장 중..." : "임시 저장"}
              </Button>
              <Button className="gap-1 text-xs" onClick={handlePublish} disabled={saving}>
                <Check className="h-3.5 w-3.5" /> 배정 확정
              </Button>
            </div>
          </div>
        </div>
        }

      {/* ====== STEP 3: EDIT ====== */}
      {step === "edit" &&
        <div className="space-y-4">
          <p className="text-xs text-muted-foreground">
            이름의 ✕ 버튼으로 제거하거나, + 추가 버튼으로 멤버를 수동 배정하세요.
          </p>

          {/* Location tag toggle */}
          <div className="flex items-center justify-end gap-2">
            <label htmlFor="show-location-tags-edit" className="text-xs text-muted-foreground cursor-pointer">
              장소 태그 표시
            </label>
            <Switch
              id="show-location-tags-edit"
              checked={showLocationTags}
              onCheckedChange={setShowLocationTags}
            />
          </div>

          {/* Location tag management */}
          {showLocationTags && (
            <div className="rounded-xl border border-border/60 bg-card p-3">
              <h4 className="font-semibold mb-2 flex items-center gap-1.5 text-sm text-secondary-foreground">
                <MapPin className="h-3.5 w-3.5 text-primary" /> 태그 관리
              </h4>
              <div className="flex flex-wrap items-center gap-1.5">
                {projectTags.map((tag) =>
                <span
                  key={tag.id}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-accent text-accent-foreground text-xs font-medium">
                    {tag.name}
                    <button onClick={() => removeTag(tag.id)} className="opacity-60 hover:opacity-100">
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                )}
                <div className="flex gap-1.5">
                  <Input
                    placeholder="새 태그"
                    value={newTagName}
                    onChange={(e) => setNewTagName(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && addTag()}
                    className="h-7 text-xs w-24" />
                  <Button size="sm" variant="outline" className="h-7 text-xs gap-1 px-2" onClick={addTag} disabled={!newTagName.trim()}>
                    <Plus className="h-3 w-3" /> 추가
                  </Button>
                </div>
              </div>
            </div>
          )}

          <div ref={step === "edit" ? gridRef : undefined}>
            {renderGrid(true)}
          </div>

          {/* Export buttons */}
          <div className="flex justify-end">
            <AssignmentExportButtons
              projectName={projectName}
              slotAssignments={exportSlotAssignments}
              captureRef={gridRef}
            />
          </div>

          {/* Stats */}
          <div className="flex flex-wrap gap-2">
            {stats.map((s) =>
            <MemberAvailabilityPopover
              key={s.user_id}
              userId={s.user_id}
              displayName={s.display_name}
              slots={slots}
              availability={availability}
              usePreference={usePreference}
              useUnavailable={useUnavailable}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs border transition-colors ${
              s.count > 0 ?
              "bg-card text-foreground border-border shadow-sm hover:bg-accent/35 hover:border-primary/20" :
              "bg-background text-muted-foreground border-dashed border-border hover:bg-muted/30"}`
              }>
              <span className="font-medium">{s.display_name}</span>
              <Badge variant="outline" className="rounded-md border-border bg-muted/70 text-[10px] sm:text-xs px-1.5 py-0 text-foreground/85">
                {s.count}회
              </Badge>
            </MemberAvailabilityPopover>
            )}
          </div>

          {/* Unassigned members warning */}
          {(() => {
            const unassigned = stats.filter((s) => s.count === 0);
            if (unassigned.length === 0) return null;
            return (
              <div className="rounded-lg bg-transparent border border-dashed border-muted-foreground/40 p-3">
                <p className="text-xs font-medium text-muted-foreground mb-1.5">
                  미배정 멤버 ({unassigned.length}명)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {unassigned.map((s) =>
                  <MemberAvailabilityPopover
                    key={s.user_id}
                    userId={s.user_id}
                    displayName={s.display_name}
                    slots={slots}
                    availability={availability}
                    usePreference={usePreference}
                    useUnavailable={useUnavailable}
                    className="text-xs text-foreground/50 underline-offset-2 hover:underline hover:text-foreground cursor-pointer"
                  />
                  )}
                </div>
              </div>);

          })()}

          <div className="flex justify-between pt-2">
            <Button variant="ghost" className="gap-1 text-xs" onClick={handleReset}>
              <ChevronLeft className="h-4 w-4" /> 다시 설정
            </Button>
            <div className="flex gap-2">
              <Button variant="outline" className="gap-1 text-xs" onClick={() => handleRun(true)}>
                <RotateCcw className="h-3.5 w-3.5" /> 셔플
              </Button>
              <Button variant="outline" className="gap-1 text-xs" onClick={handleDraftSave} disabled={saving}>
                <Save className="h-3.5 w-3.5" /> {saving ? "저장 중..." : "임시 저장"}
              </Button>
              <Button className="gap-1 text-xs" onClick={handlePublish} disabled={saving}>
                <Check className="h-3.5 w-3.5" /> 배정 확정
              </Button>
            </div>
          </div>
        </div>
        }
    </div>
    </Card>);


  // Shared cell renderer for a single slot
  function renderSlotCell(slot: SlotInfo | undefined, date: string, timeKey: string, editable: boolean) {
    const [start, end] = timeKey.split("|");
    if (!slot) {
      if (!editable) {
        return <div key={`${date}-${timeKey}`} className="rounded-lg bg-muted/20 min-h-[56px]" />;
      }
      const cellKey = `${date}-${timeKey}`;
      return (
        <div key={cellKey} className="rounded-lg p-2 min-h-[56px] text-xs border bg-muted/20 border-dashed border-muted-foreground/20">
          {addingSlot === cellKey ?
          <div className="flex flex-wrap gap-1 max-h-32 overflow-y-auto">
              {activeMembers.map((m) => {
              const selected = pendingSelections.has(m.user_id);
              return (
                <button key={m.user_id} onClick={() => togglePendingSelection(m.user_id)}
                className={`px-1.5 py-0.5 rounded text-[10px] sm:text-xs font-medium border transition-colors ${selected ? "bg-primary text-primary-foreground border-primary" : "bg-muted/50 text-muted-foreground border-dashed border-border hover:ring-1 hover:ring-primary/30"}`}>
                    {selected ? "✓ " : "+ "}{m.display_name}
                  </button>);

            })}
              <div className="w-full flex gap-1 mt-1">
                {pendingSelections.size > 0 &&
              <button onClick={async () => {
                const { data: newSlot, error } = await supabase.from("time_slots").insert({ project_id: projectId, date, start_time: start, end_time: end, required_members: slotRequirements.values().next().value || 1 }).select().single();
                if (error || !newSlot) {toast({ title: "슬롯 생성 오류", description: error?.message, variant: "destructive" });return;}
                onSaved();
              }} className="px-2 py-0.5 rounded text-[10px] sm:text-xs font-semibold bg-primary text-primary-foreground">완료 ({pendingSelections.size}명)</button>
              }
                <button onClick={() => setAddingSlot(null)} className="text-[10px] sm:text-xs text-muted-foreground hover:text-foreground">취소</button>
              </div>
            </div> :

          <button onClick={() => openAddMenu(cellKey)} className="mt-1 text-[10px] sm:text-xs text-muted-foreground hover:text-primary flex items-center gap-0.5">
              <Plus className="h-3 w-3" /> 추가
            </button>
          }
        </div>);

    }

    const assigned = getSlotAssignments(slot.id);
    const req = slotRequirements.get(slot.id) || 1;
    const isFull = assigned.length >= req;

    return (
      <div key={slot.id} className={`rounded-lg p-2 min-h-[56px] text-xs border transition-all ${assigned.length > 0 ? isFull ? "bg-primary/10 border-primary/30" : "bg-slot-conflict/10 border-slot-conflict/30" : "bg-muted/30 border-transparent"}`}>
        <div className="flex items-center justify-between gap-1 mb-1 min-w-0">
          <span className="text-[11px] font-medium text-muted-foreground whitespace-nowrap shrink-0">{assigned.length}/{req}명</span>
          {slotTags.get(slot.id) && !editable && showLocationTags &&
          <span className="text-[9px] font-medium text-primary flex items-center gap-0.5 max-w-[100px] truncate" title={slotTags.get(slot.id)}>
              <MapPin className="h-2.5 w-2.5 shrink-0" /><span className="truncate">{slotTags.get(slot.id)}</span>
            </span>
          }
        </div>
        {editable && showLocationTags &&
        <div className="mb-1">
            {projectTags.length > 0 ?
          <Select value={slotTags.get(slot.id) || "__none__"} onValueChange={(v) => {setSlotTags((prev) => {const next = new Map(prev);if (v === "__none__") next.delete(slot.id);else next.set(slot.id, v);return next;});}}>
                <SelectTrigger className="h-6 text-[10px] w-full"><SelectValue placeholder="장소 태그" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">태그 없음</SelectItem>
                  {projectTags.map((t) => <SelectItem key={t.id} value={t.name}>{t.name}</SelectItem>)}
                </SelectContent>
              </Select> :

          <Input placeholder="장소 태그" value={slotTags.get(slot.id) || ""} onChange={(e) => {const val = e.target.value;setSlotTags((prev) => {const next = new Map(prev);if (val) next.set(slot.id, val);else next.delete(slot.id);return next;});}} className="h-6 text-[10px]" />
          }
          </div>
        }
        <div className="flex flex-wrap gap-1">
          {assigned.map((a) => {
            const name = members.find((m) => m.user_id === a.user_id)?.display_name || "?";
            const memo = getMemo(slot.id, a.user_id);
            const isEditingThis = editingMemo?.slotId === slot.id && editingMemo?.userId === a.user_id;
            return (
              <Popover key={a.user_id} open={isEditingThis} onOpenChange={(open) => {if (!open) setEditingMemo(null);}}>
                <PopoverTrigger asChild>
                  <span
                    className={`inline-flex flex-col px-2 py-1 rounded-md bg-card text-foreground border border-border/70 text-[11px] font-medium max-w-full overflow-hidden shadow-sm ${editable ? "cursor-pointer hover:border-border hover:shadow transition-all" : ""}`}
                    title={memo || undefined}
                    onClick={(e) => {if (editable) {e.stopPropagation();openMemoEditor(slot.id, a.user_id);}}}>
                    <span className="inline-flex items-center gap-0.5 overflow-hidden">
                      <span className="truncate">{name}</span>
                      {editable && <button onClick={(e) => {e.stopPropagation();removeAssignment(slot.id, a.user_id);}} className="ml-0.5 text-muted-foreground hover:text-foreground"><X className="h-3 w-3" /></button>}
                    </span>
                    {memo && <span className="text-muted-foreground text-[9px] truncate max-w-[80px]">{memo}</span>}
                  </span>
                </PopoverTrigger>
                <PopoverContent className="w-64 p-3" align="start" onClick={(e) => e.stopPropagation()}>
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-foreground">{name} 메모</p>
                    <Textarea
                      value={memoInput}
                      onChange={(e) => setMemoInput(e.target.value)}
                      onKeyDown={(e) => {if (e.key === "Enter" && !e.shiftKey) {e.preventDefault();saveMemo();}}}
                      placeholder="메모 입력 (예: 장비 담당, 조기 퇴근)"
                      className="text-xs min-h-[60px]" />
                    
                    <div className="flex gap-2">
                      <button
                        onClick={() => setMemoScope("slot")}
                        className={`flex-1 text-[10px] py-1.5 rounded border transition-colors ${memoScope === "slot" ? "border-primary bg-primary/10 text-primary font-medium" : "border-border text-muted-foreground"}`}>
                        
                        이 슬롯만
                      </button>
                      <button
                        onClick={() => setMemoScope("global")}
                        className={`flex-1 text-[10px] py-1.5 rounded border transition-colors ${memoScope === "global" ? "border-primary bg-primary/10 text-primary font-medium" : "border-border text-muted-foreground"}`}>
                        
                        {name} 전체 적용
                      </button>
                    </div>
                    <div className="flex justify-end gap-1.5">
                      {memoInput &&
                      <button onClick={() => {setMemoInput("");}} className="text-[10px] text-muted-foreground hover:text-foreground px-2 py-1">
                          지우기
                        </button>
                      }
                      <button onClick={saveMemo} className="text-[10px] px-3 py-1 rounded bg-primary text-primary-foreground font-medium">
                        확인
                      </button>
                    </div>
                  </div>
                </PopoverContent>
              </Popover>);

          })}
        </div>
        {editable &&
        <>
            {addingSlot === slot.id ?
          <div className="mt-1.5 max-h-40 overflow-y-auto space-y-1.5">
                {(() => {
              const list = getUnassignedForSlot(slot.id);
              if (list.length === 0) {
                return <span className="text-[10px] text-muted-foreground">없음</span>;
              }
              const available = list.filter((u) => u.isAvailable);
              const unavailable = list.filter((u) => !u.isAvailable);
              const renderBtn = (u: typeof list[number]) => {
                const selected = pendingSelections.has(u.user_id);
                return (
                  <button
                    key={u.user_id}
                    onClick={() => togglePendingSelection(u.user_id)}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-medium border transition-colors ${
                    selected ?
                    "bg-primary text-primary-foreground border-primary" :
                    u.isAvailable ?
                    "bg-primary/10 text-primary border-primary/40 hover:bg-primary/20" :
                    "bg-transparent text-muted-foreground/70 border-dashed border-muted-foreground/30 hover:border-muted-foreground/60"}`
                    }>
                    {selected ? "✓ " : "+ "}{u.display_name}
                  </button>);

              };
              return (
                <>
                  {available.length > 0 &&
                  <div>
                      <p className="text-[9px] font-semibold uppercase tracking-wide text-primary/70 mb-1">
                        가능 ({available.length})
                      </p>
                      <div className="flex flex-wrap gap-1">{available.map(renderBtn)}</div>
                    </div>
                  }
                  {unavailable.length > 0 &&
                  <div>
                      <p className="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground/70 mb-1">
                        해당 시간 미신청 ({unavailable.length})
                      </p>
                      <div className="flex flex-wrap gap-1">{unavailable.map(renderBtn)}</div>
                    </div>
                  }
                </>);

            })()}
                <div className="w-full flex gap-1 mt-1">
                  {pendingSelections.size > 0 &&
              <button onClick={() => addMultipleAssignments(slot.id, [...pendingSelections])} className="px-2 py-0.5 rounded text-[10px] font-semibold text-primary-foreground bg-[#1c8278]">완료 ({pendingSelections.size}명)</button>
              }
                  <button onClick={() => setAddingSlot(null)} className="text-[10px] text-muted-foreground hover:text-foreground">취소</button>
                </div>
              </div> :

          <button onClick={() => openAddMenu(slot.id)} className="mt-1 text-[10px] text-muted-foreground hover:text-primary flex items-center gap-0.5">
                <Plus className="h-3 w-3" /> 추가
              </button>
          }
          </>
        }
        {assigned.length === 0 && !editable &&
        <span className="text-[10px] text-muted-foreground/50">배정 없음</span>
        }
      </div>);

  }

  // Shared grid renderer
  function renderGrid(editable: boolean) {
    return (
      <>
        {/* Mobile: single date view */}
        <div className="sm:hidden">
          <div className="flex items-center justify-between mb-2">
            <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => setGridDateIdx((i) => Math.max(0, i - 1))} disabled={gridDateIdx === 0}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="text-xs font-semibold text-foreground">
              {formatDate(dates[gridDateIdx] || "")} ({gridDateIdx + 1}/{dates.length})
            </span>
            <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => setGridDateIdx((i) => Math.min(dates.length - 1, i + 1))} disabled={gridDateIdx >= dates.length - 1}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          <div className="space-y-1.5">
            {allTimes.map((timeKey) => {
              const [start, end] = timeKey.split("|");
              const date = dates[gridDateIdx];
              const slot = slots.find((s) => s.date === date && s.start_time === start && s.end_time === end);
              if (!slot && !editable) return null;
              return (
                <div key={timeKey}>
                  <div className="text-[10px] text-muted-foreground font-medium mb-0.5">
                    {formatTime(start)}-{formatTime(end)}
                  </div>
                  {renderSlotCell(slot, date, timeKey, editable)}
                </div>);

            })}
          </div>
        </div>

        {/* Desktop: grid view */}
        <div className="hidden sm:block overflow-x-auto">
          <div className="grid gap-1" style={{ gridTemplateColumns: `72px repeat(${dates.length}, minmax(110px, 1fr))` }}>
            <div />
            {dates.map((d) =>
            <div key={d} className="text-center text-xs font-semibold text-foreground py-2">{formatDate(d)}</div>
            )}
            {allTimes.map((timeKey) => {
              const [start, end] = timeKey.split("|");
              return (
                <div key={timeKey} className="contents">
                  <div className="text-[11px] text-muted-foreground flex items-start justify-end pr-2 pt-2 font-medium whitespace-nowrap">
                    {formatTime(start)}-{formatTime(end)}
                  </div>
                  {dates.map((date) => {
                    const slot = slots.find((s) => s.date === date && s.start_time === start && s.end_time === end);
                    return renderSlotCell(slot, date, timeKey, editable);
                  })}
                </div>);

            })}
          </div>
        </div>
      </>);

  }
};

export default AssignmentEditor;