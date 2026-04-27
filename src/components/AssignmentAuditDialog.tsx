import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { History, UserPlus, UserMinus, Pencil } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { format, parseISO } from "date-fns";
import { ko } from "date-fns/locale";
import { toast } from "@/hooks/use-toast";

interface AssignmentAuditDialogProps {
  projectId: string;
  triggerVariant?: "outline" | "ghost";
}

interface AuditRow {
  id: string;
  action: "insert" | "update" | "delete";
  target_user_id: string;
  actor_user_id: string | null;
  time_slot_id: string;
  old_data: any;
  new_data: any;
  created_at: string;
}

interface NameMap {
  [userId: string]: string;
}

interface SlotMap {
  [slotId: string]: { date: string; start_time: string; end_time: string };
}

const AssignmentAuditDialog = ({
  projectId,
  triggerVariant = "outline",
}: AssignmentAuditDialogProps) => {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [names, setNames] = useState<NameMap>({});
  const [slots, setSlots] = useState<SlotMap>({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      const { data, error } = await supabase
        .from("assignment_audit" as any)
        .select("*")
        .eq("project_id", projectId)
        .order("created_at", { ascending: false })
        .limit(200);
      if (cancelled) return;
      if (error) {
        toast({
          title: "이력 조회 실패",
          description: error.message,
          variant: "destructive",
        });
        setLoading(false);
        return;
      }
      const auditRows = (data ?? []) as unknown as AuditRow[];
      setRows(auditRows);

      // Collect related ids
      const userIds = new Set<string>();
      const slotIds = new Set<string>();
      auditRows.forEach((r) => {
        userIds.add(r.target_user_id);
        if (r.actor_user_id) userIds.add(r.actor_user_id);
        slotIds.add(r.time_slot_id);
      });

      const [profilesRes, slotsRes] = await Promise.all([
        userIds.size > 0
          ? supabase
              .from("profiles")
              .select("user_id, display_name")
              .in("user_id", Array.from(userIds))
          : Promise.resolve({ data: [], error: null } as any),
        slotIds.size > 0
          ? supabase
              .from("time_slots")
              .select("id, date, start_time, end_time")
              .in("id", Array.from(slotIds))
          : Promise.resolve({ data: [], error: null } as any),
      ]);

      if (cancelled) return;

      const nm: NameMap = {};
      (profilesRes.data ?? []).forEach((p: any) => {
        nm[p.user_id] = p.display_name || "이름 없음";
      });
      setNames(nm);

      const sm: SlotMap = {};
      (slotsRes.data ?? []).forEach((s: any) => {
        sm[s.id] = {
          date: s.date,
          start_time: s.start_time,
          end_time: s.end_time,
        };
      });
      setSlots(sm);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [open, projectId]);

  const renderAction = (r: AuditRow) => {
    if (r.action === "insert")
      return (
        <span className="inline-flex items-center gap-1 text-primary text-xs font-medium">
          <UserPlus className="h-3 w-3" /> 배정 추가
        </span>
      );
    if (r.action === "delete")
      return (
        <span className="inline-flex items-center gap-1 text-destructive text-xs font-medium">
          <UserMinus className="h-3 w-3" /> 배정 삭제
        </span>
      );
    return (
      <span className="inline-flex items-center gap-1 text-muted-foreground text-xs font-medium">
        <Pencil className="h-3 w-3" /> 수정
      </span>
    );
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant={triggerVariant} className="gap-1 text-xs h-7 sm:h-8">
          <History className="h-3.5 w-3.5" />
          변경 이력
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl max-h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <History className="h-4 w-4" /> 배정 변경 이력
          </DialogTitle>
        </DialogHeader>
        <div className="flex-1 overflow-y-auto -mx-2 px-2">
          {loading ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              불러오는 중...
            </div>
          ) : rows.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              아직 변경 이력이 없습니다
            </div>
          ) : (
            <ul className="divide-y divide-border/40">
              {rows.map((r) => {
                const slot = slots[r.time_slot_id];
                const targetName = names[r.target_user_id] || "(알 수 없음)";
                const actorName = r.actor_user_id
                  ? names[r.actor_user_id] || "(알 수 없음)"
                  : "자동 배정";
                const reason =
                  (r.action === "delete" ? r.old_data?.reason : r.new_data?.reason) ||
                  "";
                const selfRegistered =
                  r.action === "delete"
                    ? r.old_data?.self_registered
                    : r.new_data?.self_registered;
                return (
                  <li key={r.id} className="py-2.5 px-1">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          {renderAction(r)}
                          <span className="text-sm font-medium text-foreground">
                            {targetName}
                          </span>
                          {selfRegistered && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-secondary text-secondary-foreground">
                              본인 신청
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {slot ? (
                            <>
                              {format(parseISO(slot.date), "M/d (E)", { locale: ko })}{" "}
                              {slot.start_time.slice(0, 5)}–
                              {slot.end_time.slice(0, 5)}
                            </>
                          ) : (
                            "(삭제된 슬롯)"
                          )}
                          {reason && reason !== "auto" && (
                            <span className="ml-2 text-muted-foreground/70">
                              · {reason}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-muted-foreground/80">
                          작업자: {actorName}
                        </div>
                      </div>
                      <div className="text-[11px] text-muted-foreground shrink-0 text-right">
                        {format(parseISO(r.created_at), "M/d HH:mm", { locale: ko })}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <p className="text-[10px] text-muted-foreground text-center pt-2 border-t border-border/40">
          최근 200건까지 표시됩니다
        </p>
      </DialogContent>
    </Dialog>
  );
};

export default AssignmentAuditDialog;
