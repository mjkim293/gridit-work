import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Repeat, Plus, Hand, Check, X, ShieldCheck, Settings2, Loader2 } from "lucide-react";
import { format, parseISO } from "date-fns";
import { ko } from "date-fns/locale";
import { cn } from "@/lib/utils";

interface Props {
  projectId: string;
  isAdmin: boolean;
  swapMode: "admin_approval" | "auto";
  onModeChanged?: (m: "admin_approval" | "auto") => void;
}

interface MyAssignment {
  id: string;
  time_slot_id: string;
  date: string;
  start_time: string;
  end_time: string;
  tag: string | null;
}

interface SwapRow {
  id: string;
  project_id: string;
  requester_id: string;
  original_assignment_id: string;
  original_time_slot_id: string;
  reason: string | null;
  status: string;
  accepted_by: string | null;
  created_at: string;
  // Hydrated:
  date: string;
  start_time: string;
  end_time: string;
  tag: string | null;
  requester_name: string;
  acceptor_name: string | null;
}

const formatSlot = (date: string, start: string, end: string, tag: string | null) => {
  const d = format(parseISO(date), "M월 d일 (EEE)", { locale: ko });
  return `${d} ${start.slice(0, 5)}~${end.slice(0, 5)}${tag ? ` · ${tag}` : ""}`;
};

const SwapRequestsSection = ({ projectId, isAdmin, swapMode, onModeChanged }: Props) => {
  const { user } = useAuth();
  const [swaps, setSwaps] = useState<SwapRow[]>([]);
  const [myAssignments, setMyAssignments] = useState<MyAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedAssignmentId, setSelectedAssignmentId] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      // Fetch open/pending swap requests for this project (not completed/cancelled)
      const { data: rows } = await supabase
        .from("assignment_swap_requests" as any)
        .select("*")
        .eq("project_id", projectId)
        .in("status", ["open", "accepted", "pending_admin"])
        .order("created_at", { ascending: false });

      // My current assignments in this project
      const { data: ts } = await supabase
        .from("time_slots")
        .select("id, date, start_time, end_time, tag, project_id")
        .eq("project_id", projectId);
      const slotMap = new Map((ts || []).map((s: any) => [s.id, s]));

      const { data: ma } = await supabase
        .from("assignments")
        .select("id, time_slot_id, user_id")
        .eq("user_id", user.id)
        .in("time_slot_id", (ts || []).map((s: any) => s.id));

      const mine: MyAssignment[] = (ma || [])
        .map((a: any) => {
          const s: any = slotMap.get(a.time_slot_id);
          if (!s) return null;
          return {
            id: a.id,
            time_slot_id: a.time_slot_id,
            date: s.date,
            start_time: s.start_time,
            end_time: s.end_time,
            tag: s.tag,
          };
        })
        .filter(Boolean) as MyAssignment[];
      mine.sort((a, b) => (a.date + a.start_time).localeCompare(b.date + b.start_time));
      setMyAssignments(mine);

      // Hydrate swap rows
      const userIds = Array.from(new Set([...(rows || []).flatMap((r: any) => [r.requester_id, r.accepted_by]).filter(Boolean)]));
      let nameMap = new Map<string, string>();
      if (userIds.length > 0) {
        const { data: members } = await supabase
          .from("project_members")
          .select("user_id, display_name")
          .eq("project_id", projectId)
          .in("user_id", userIds as string[]);
        const { data: gms } = await supabase
          .from("group_members")
          .select("user_id, display_name, group_id")
          .in("user_id", userIds as string[]);
        const { data: profs } = await supabase
          .from("profiles")
          .select("user_id, display_name")
          .in("user_id", userIds as string[]);
        for (const p of profs || []) nameMap.set(p.user_id, p.display_name || "사용자");
        for (const g of gms || []) if (g.display_name) nameMap.set(g.user_id, g.display_name);
        for (const m of members || []) if (m.display_name) nameMap.set(m.user_id, m.display_name);
      }

      const hydrated: SwapRow[] = (rows || []).map((r: any) => {
        const s: any = slotMap.get(r.original_time_slot_id) || {};
        return {
          ...r,
          date: s.date || "",
          start_time: s.start_time || "",
          end_time: s.end_time || "",
          tag: s.tag || null,
          requester_name: nameMap.get(r.requester_id) || "사용자",
          acceptor_name: r.accepted_by ? nameMap.get(r.accepted_by) || "사용자" : null,
        };
      });
      setSwaps(hydrated);
    } catch (e: any) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [projectId, user]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Realtime
  useEffect(() => {
    const channel = supabase
      .channel(`swap-${projectId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "assignment_swap_requests", filter: `project_id=eq.${projectId}` }, () => fetchData())
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [projectId, fetchData]);

  const myAssignmentIds = new Set(myAssignments.map((a) => a.id));
  const availableForSwap = myAssignments.filter(
    (a) => !swaps.some((s) => s.original_assignment_id === a.id)
  );

  const handleCreate = async () => {
    if (!selectedAssignmentId || !user) return;
    const a = myAssignments.find((x) => x.id === selectedAssignmentId);
    if (!a) return;
    setSubmitting(true);
    try {
      const { error } = await supabase.from("assignment_swap_requests" as any).insert({
        project_id: projectId,
        requester_id: user.id,
        original_assignment_id: a.id,
        original_time_slot_id: a.time_slot_id,
        reason: reason.trim() || null,
        status: "open",
      });
      if (error) throw error;
      toast({ title: "교환 요청을 등록했어요", description: swapMode === "admin_approval" ? "다른 분이 수락하면 관리자 승인 후 자리가 바뀌어요." : "다른 분이 수락하는 즉시 자리가 바뀝니다." });
      setCreateOpen(false);
      setSelectedAssignmentId("");
      setReason("");
      fetchData();
    } catch (e: any) {
      toast({ title: "오류", description: e.message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  const handleAccept = async (swap: SwapRow) => {
    if (!user) return;
    try {
      const { error } = await supabase
        .from("assignment_swap_requests" as any)
        .update({
          accepted_by: user.id,
          accepted_at: new Date().toISOString(),
          status: swapMode === "auto" ? "accepted" : "pending_admin",
        })
        .eq("id", swap.id)
        .eq("status", "open");
      if (error) throw error;

      if (swapMode === "auto") {
        // Auto execute
        const { error: rpcErr } = await supabase.rpc("execute_swap" as any, { _swap_id: swap.id });
        if (rpcErr) throw rpcErr;
        toast({ title: "교환이 완료됐어요!", description: "자리가 바로 바뀌었습니다." });
      } else {
        toast({ title: "수락했어요", description: "관리자가 확인한 뒤 자리가 바뀌어요." });
      }
      fetchData();
    } catch (e: any) {
      toast({ title: "오류", description: e.message, variant: "destructive" });
    }
  };

  const handleApprove = async (swap: SwapRow) => {
    try {
      const { error } = await supabase.rpc("execute_swap" as any, { _swap_id: swap.id });
      if (error) throw error;
      toast({ title: "교환을 승인했어요" });
      fetchData();
    } catch (e: any) {
      toast({ title: "오류", description: e.message, variant: "destructive" });
    }
  };

  const handleReject = async (swap: SwapRow) => {
    try {
      const { error } = await supabase
        .from("assignment_swap_requests" as any)
        .update({ status: "rejected" })
        .eq("id", swap.id);
      if (error) throw error;
      toast({ title: "거절했어요" });
      fetchData();
    } catch (e: any) {
      toast({ title: "오류", description: e.message, variant: "destructive" });
    }
  };

  const handleCancel = async (swapId: string) => {
    try {
      const { error } = await supabase.from("assignment_swap_requests" as any).delete().eq("id", swapId);
      if (error) throw error;
      toast({ title: "요청을 취소했어요" });
      setConfirmId(null);
      fetchData();
    } catch (e: any) {
      toast({ title: "오류", description: e.message, variant: "destructive" });
    }
  };

  const handleModeToggle = async (auto: boolean) => {
    const newMode = auto ? "auto" : "admin_approval";
    try {
      const { error } = await supabase
        .from("projects")
        .update({ swap_mode: newMode } as any)
        .eq("id", projectId);
      if (error) throw error;
      onModeChanged?.(newMode);
      toast({ title: auto ? "자동 교체 모드로 변경됨" : "관리자 승인 모드로 변경됨" });
    } catch (e: any) {
      toast({ title: "오류", description: e.message, variant: "destructive" });
    }
  };

  if (loading) return null;
  // Hide section entirely if no assignments and no swap activity
  if (myAssignments.length === 0 && swaps.length === 0 && !isAdmin) return null;

  return (
    <Card className="p-4 sm:p-5 border space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h3 className="font-semibold text-foreground flex items-center gap-2 text-sm sm:text-base">
          <Repeat className="h-4 w-4 text-teal-600" />
          배정 교환 게시판
          {swaps.length > 0 && (
            <span className="text-xs font-medium text-muted-foreground">({swaps.length})</span>
          )}
        </h3>
        <div className="flex items-center gap-2">
          {isAdmin && (
            <Dialog>
              <DialogTrigger asChild>
                <Button size="sm" variant="ghost" className="h-7 px-2 gap-1 text-xs">
                  <Settings2 className="h-3.5 w-3.5" /> 모드
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-sm">
                <DialogHeader>
                  <DialogTitle>교환 흐름 설정</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 pt-2">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex-1">
                      <Label className="text-sm font-medium">자동 교체 모드</Label>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        켜두면 다른 분이 수락하는 즉시 자리가 바뀌고, 관리자에게는 알림만 갑니다.
                      </p>
                    </div>
                    <Switch checked={swapMode === "auto"} onCheckedChange={handleModeToggle} />
                  </div>
                  <div className="text-xs text-muted-foreground border-t pt-3 space-y-1">
                    <p className="font-medium text-foreground">지금 흐름</p>
                    {swapMode === "auto"
                      ? <p>요청 → 다른 분 수락 → <span className="text-teal-600 dark:text-teal-400 font-medium">바로 교체</span></p>
                      : <p>요청 → 다른 분 수락 → 관리자 승인 → <span className="text-teal-600 dark:text-teal-400 font-medium">교체</span> <span className="text-muted-foreground">(기본)</span></p>}
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          )}
          {availableForSwap.length > 0 && (
            <Dialog open={createOpen} onOpenChange={setCreateOpen}>
              <DialogTrigger asChild>
                <Button size="sm" className="h-7 px-2.5 gap-1 text-xs bg-teal-600 hover:bg-teal-700 text-white">
                  <Plus className="h-3.5 w-3.5" /> 교환 요청
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-md">
                <DialogHeader>
                  <DialogTitle>배정 교환 요청</DialogTitle>
                </DialogHeader>
                <div className="space-y-3 pt-2">
                  <p className="text-xs text-muted-foreground bg-muted/50 rounded-lg px-3 py-2 leading-relaxed">
                    바꾸고 싶은 내 배정을 골라 올려두면, 같은 프로젝트 멤버 중 누군가 “내가 바꿀게요”를 눌러줄 수 있어요.
                    {swapMode === "admin_approval"
                      ? " 수락이 들어오면 관리자가 확인 후 자리를 바꿔드립니다."
                      : " 누군가 수락하는 즉시 자리가 바로 바뀝니다."}
                  </p>
                  <div>
                    <Label className="text-xs text-muted-foreground">바꾸고 싶은 내 배정</Label>
                    <div className="mt-1.5 space-y-1.5 max-h-48 overflow-y-auto">
                      {availableForSwap.map((a) => (
                        <button
                          key={a.id}
                          onClick={() => setSelectedAssignmentId(a.id)}
                          className={cn(
                            "w-full text-left px-3 py-2 rounded-lg border text-sm transition-colors",
                            selectedAssignmentId === a.id
                              ? "border-teal-500 bg-teal-50 dark:bg-teal-950/30"
                              : "border-border hover:border-teal-500/50"
                          )}
                        >
                          {formatSlot(a.date, a.start_time, a.end_time, a.tag)}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">사유 (선택)</Label>
                    <Textarea
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="간단히 적어주시면 다른 분들이 도와주기 쉬워요. 예: 그날 갑자기 일이 생겼어요"
                      rows={2}
                      className="mt-1.5 text-sm resize-none"
                    />
                  </div>
                  <Button
                    onClick={handleCreate}
                    disabled={!selectedAssignmentId || submitting}
                    className="w-full bg-teal-600 hover:bg-teal-700 text-white"
                  >
                    {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "요청 등록"}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>

      {swaps.length === 0 ? (
        <p className="text-xs text-muted-foreground py-2 leading-relaxed">
          {availableForSwap.length === 0 && myAssignments.length === 0
            ? "아직 내 배정이 없어요. 배정이 생기면 여기서 다른 분과 자리를 바꿀 수 있어요."
            : "지금은 올라온 교환 요청이 없어요. 일정이 어려운 자리가 있다면 “교환 요청” 버튼으로 올려보세요."}
        </p>
      ) : (
        <div className="space-y-2">
          {swaps.map((s) => {
            const isMine = s.requester_id === user?.id;
            const isMyAssignment = myAssignmentIds.has(s.original_assignment_id);
            const canAccept = !isMine && s.status === "open" && !isMyAssignment;
            return (
              <div
                key={s.id}
                className="rounded-lg border bg-muted/30 p-3 space-y-2"
              >
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-foreground">
                      {formatSlot(s.date, s.start_time, s.end_time, s.tag)}
                    </div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      <span className="font-medium">{s.requester_name}</span> 님의 요청
                      {s.reason && <span className="ml-1">· “{s.reason}”</span>}
                    </div>
                    {s.acceptor_name && (
                      <div className="text-xs text-teal-700 dark:text-teal-400 mt-1 flex items-center gap-1">
                        <Hand className="h-3 w-3" />
                        <span className="font-medium">{s.acceptor_name}</span> 님이 수락
                        {s.status === "pending_admin" && <span className="text-amber-600 dark:text-amber-400 ml-1">· 관리자 승인 대기</span>}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {canAccept && (
                      <Button
                        size="sm"
                        onClick={() => handleAccept(s)}
                        className="h-7 px-2.5 text-xs bg-teal-600 hover:bg-teal-700 text-white gap-1"
                      >
                        <Hand className="h-3 w-3" /> 내가 바꿀게요
                      </Button>
                    )}
                    {isAdmin && s.status === "pending_admin" && s.accepted_by && (
                      <>
                        <Button
                          size="sm"
                          onClick={() => handleApprove(s)}
                          className="h-7 px-2.5 text-xs bg-teal-600 hover:bg-teal-700 text-white gap-1"
                        >
                          <ShieldCheck className="h-3 w-3" /> 승인
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleReject(s)}
                          className="h-7 px-2 text-xs"
                        >
                          <X className="h-3 w-3" />
                        </Button>
                      </>
                    )}
                    {isMine && s.status === "open" && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setConfirmId(s.id)}
                        className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
                      >
                        취소
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <AlertDialog open={!!confirmId} onOpenChange={(o) => !o && setConfirmId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>교환 요청을 취소할까요?</AlertDialogTitle>
            <AlertDialogDescription>이 작업은 되돌릴 수 없습니다.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>닫기</AlertDialogCancel>
            <AlertDialogAction onClick={() => confirmId && handleCancel(confirmId)} className="bg-destructive hover:bg-destructive/90">
              취소하기
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
};

export default SwapRequestsSection;
