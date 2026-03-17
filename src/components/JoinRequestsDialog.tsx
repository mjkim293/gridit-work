import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { UserCheck, UserX, Bell } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";

interface JoinRequestsDialogProps {
  groupId: string;
  groupName: string;
  onUpdated: () => void;
}

interface JoinRequest {
  id: string;
  user_id: string;
  display_name: string | null;
  status: string;
  created_at: string;
}

const JoinRequestsDialog = ({ groupId, groupName, onUpdated }: JoinRequestsDialogProps) => {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [requests, setRequests] = useState<JoinRequest[]>([]);
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState<string | null>(null);
  const [pendingCount, setPendingCount] = useState(0);

  const fetchRequests = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("group_join_requests")
        .select("id, user_id, display_name, status, created_at")
        .eq("group_id", groupId)
        .eq("status", "pending")
        .order("created_at", { ascending: true });

      if (error) throw error;
      setRequests(data || []);
      setPendingCount(data?.length || 0);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  // Fetch count on mount (for badge)
  useEffect(() => {
    fetchRequests();
  }, [groupId]);

  useEffect(() => {
    if (open) fetchRequests();
  }, [open]);

  const handleApprove = async (request: JoinRequest) => {
    if (!user) return;
    setProcessing(request.id);
    try {
      // Add as group member
      const { error: memberError } = await supabase
        .from("group_members")
        .insert({
          group_id: groupId,
          user_id: request.user_id,
          role: "member",
          display_name: request.display_name,
        });

      if (memberError) throw memberError;

      // Update request status
      const { error: updateError } = await supabase
        .from("group_join_requests")
        .update({ status: "approved", reviewed_by: user.id, reviewed_at: new Date().toISOString() })
        .eq("id", request.id);

      if (updateError) throw updateError;

      setRequests((prev) => prev.filter((r) => r.id !== request.id));
      setPendingCount((c) => Math.max(0, c - 1));
      toast({ title: `${request.display_name || "사용자"}의 가입을 승인했습니다` });
      onUpdated();
    } catch (e: any) {
      toast({ title: "오류", description: e.message, variant: "destructive" });
    } finally {
      setProcessing(null);
    }
  };

  const handleReject = async (request: JoinRequest) => {
    if (!user) return;
    setProcessing(request.id);
    try {
      const { error } = await supabase
        .from("group_join_requests")
        .update({ status: "rejected", reviewed_by: user.id, reviewed_at: new Date().toISOString() })
        .eq("id", request.id);

      if (error) throw error;

      setRequests((prev) => prev.filter((r) => r.id !== request.id));
      setPendingCount((c) => Math.max(0, c - 1));
      toast({ title: `${request.display_name || "사용자"}의 가입을 거절했습니다` });
    } catch (e: any) {
      toast({ title: "오류", description: e.message, variant: "destructive" });
    } finally {
      setProcessing(null);
    }
  };

  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr);
    return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours().toString().padStart(2, "0")}:${d.getMinutes().toString().padStart(2, "0")}`;
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="ghost" className="gap-1 text-xs px-2 relative">
          <Bell className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">가입 요청</span>
          {pendingCount > 0 && (
            <Badge
              variant="destructive"
              className="absolute -top-1 -right-1 h-4 min-w-4 px-1 text-[10px] flex items-center justify-center"
            >
              {pendingCount}
            </Badge>
          )}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-primary" />
            {groupName} — 가입 요청
          </DialogTitle>
        </DialogHeader>

        {loading ? (
          <div className="py-8 text-center text-sm text-muted-foreground">로딩 중...</div>
        ) : requests.length === 0 ? (
          <div className="py-8 text-center text-sm text-muted-foreground">대기 중인 가입 요청이 없습니다</div>
        ) : (
          <div className="space-y-2 max-h-[60vh] overflow-y-auto">
            {requests.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between px-3 py-3 rounded-lg bg-secondary/50 border border-border/50"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground truncate">
                    {r.display_name || "이름 없음"}
                  </p>
                  <p className="text-[11px] text-muted-foreground">{formatDate(r.created_at)}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    size="sm"
                    variant="default"
                    className="h-7 px-2.5 text-xs gap-1"
                    disabled={processing === r.id}
                    onClick={() => handleApprove(r)}
                  >
                    <UserCheck className="h-3.5 w-3.5" />
                    승인
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs text-destructive hover:text-destructive gap-1"
                    disabled={processing === r.id}
                    onClick={() => handleReject(r)}
                  >
                    <UserX className="h-3.5 w-3.5" />
                    거절
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default JoinRequestsDialog;
