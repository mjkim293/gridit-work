import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Users, Shield, ShieldOff, UserMinus, Pencil, Check, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";

interface ManageMembersDialogProps {
  groupId: string;
  groupName: string;
  onUpdated: () => void;
}

interface MemberRow {
  id: string;
  user_id: string;
  role: "admin" | "member";
  display_name: string;
}

const ManageMembersDialog = ({ groupId, groupName, onUpdated }: ManageMembersDialogProps) => {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [updating, setUpdating] = useState<string | null>(null);
  const [editingNameId, setEditingNameId] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState("");

  const fetchMembers = async () => {
    setLoading(true);
    try {
      const { data: gm } = await supabase
        .from("group_members")
        .select("id, user_id, role, display_name")
        .eq("group_id", groupId);

      if (gm && gm.length > 0) {
        const userIds = gm.map((m) => m.user_id);
        const { data: profiles } = await supabase
          .from("profiles")
          .select("user_id, display_name")
          .in("user_id", userIds);

        setMembers(
          gm.map((m) => ({
            ...m,
            role: m.role as "admin" | "member",
            display_name:
              m.display_name || profiles?.find((p) => p.user_id === m.user_id)?.display_name || "이름 없음",
          }))
        );
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) fetchMembers();
  }, [open]);

  const toggleRole = async (memberId: string, currentRole: "admin" | "member") => {
    const newRole = currentRole === "admin" ? "member" : "admin";

    // Prevent removing last admin
    if (currentRole === "admin") {
      const adminCount = members.filter((m) => m.role === "admin").length;
      if (adminCount <= 1) {
        toast({
          title: "마지막 관리자입니다",
          description: "최소 한 명의 관리자가 필요합니다. 다른 멤버를 먼저 관리자로 지정하세요.",
          variant: "destructive",
        });
        return;
      }
    }

    setUpdating(memberId);
    try {
      const { error } = await supabase
        .from("group_members")
        .update({ role: newRole })
        .eq("id", memberId);

      if (error) throw error;

      setMembers((prev) =>
        prev.map((m) => (m.id === memberId ? { ...m, role: newRole as "admin" | "member" } : m))
      );
      toast({
        title: newRole === "admin" ? "관리자로 지정되었습니다" : "일반 멤버로 변경되었습니다",
      });
      onUpdated();
    } catch (e: any) {
      toast({ title: "오류", description: e.message, variant: "destructive" });
    } finally {
      setUpdating(null);
    }
  };

  const removeMember = async (memberId: string, memberUserId: string) => {
    if (memberUserId === user?.id) {
      toast({ title: "자기 자신은 내보낼 수 없습니다", variant: "destructive" });
      return;
    }

    const member = members.find((m) => m.id === memberId);
    if (member?.role === "admin") {
      const adminCount = members.filter((m) => m.role === "admin").length;
      if (adminCount <= 1) {
        toast({ title: "마지막 관리자는 내보낼 수 없습니다", variant: "destructive" });
        return;
      }
    }

    setUpdating(memberId);
    try {
      const { error } = await supabase
        .from("group_members")
        .delete()
        .eq("id", memberId);

      if (error) throw error;

      setMembers((prev) => prev.filter((m) => m.id !== memberId));
      toast({ title: "멤버가 그룹에서 제거되었습니다" });
      onUpdated();
    } catch (e: any) {
      toast({ title: "오류", description: e.message, variant: "destructive" });
    } finally {
      setUpdating(null);
    }
  };
  const saveGroupName = async (memberId: string) => {
    const trimmed = nameInput.trim();
    if (!trimmed) { setEditingNameId(null); return; }
    setUpdating(memberId);
    try {
      const { error } = await supabase
        .from("group_members")
        .update({ display_name: trimmed })
        .eq("id", memberId);
      if (error) throw error;
      setMembers((prev) => prev.map((m) => m.id === memberId ? { ...m, display_name: trimmed } : m));
      toast({ title: "이름이 변경되었습니다" });
      onUpdated();
    } catch (e: any) {
      toast({ title: "오류", description: e.message, variant: "destructive" });
    } finally {
      setUpdating(null);
      setEditingNameId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="ghost" className="gap-1 text-xs px-2">
          <Users className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">멤버 관리</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users className="h-5 w-5 text-primary" />
            {groupName} — 멤버 관리
          </DialogTitle>
        </DialogHeader>

        {loading ? (
          <div className="py-8 text-center text-sm text-muted-foreground">로딩 중...</div>
        ) : (
          <div className="space-y-2 max-h-[60vh] overflow-y-auto">
            {(() => {
              const myRole = members.find((m) => m.user_id === user?.id)?.role;
              const iAmAdmin = myRole === "admin";
              return members.map((m) => {
              const isMe = m.user_id === user?.id;
              const canEditName = isMe || iAmAdmin;
              return (
                <div
                  key={m.id}
                  className="flex items-center justify-between px-3 py-2.5 rounded-lg bg-secondary/50 border border-border/50"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {editingNameId === m.id ? (
                      <form
                        onSubmit={(e) => { e.preventDefault(); saveGroupName(m.id); }}
                        className="flex items-center gap-1"
                      >
                        <Input
                          autoFocus
                          value={nameInput}
                          onChange={(e) => setNameInput(e.target.value)}
                          onBlur={() => saveGroupName(m.id)}
                          className="h-7 w-28 text-xs"
                        />
                      </form>
                    ) : (
                      <button
                        onClick={() => { if (canEditName) { setNameInput(m.display_name); setEditingNameId(m.id); } }}
                        className={`text-sm font-medium text-foreground truncate flex items-center gap-1 ${canEditName ? "hover:text-primary cursor-pointer" : ""}`}
                      >
                        {m.display_name}
                        {canEditName && <Pencil className="h-3 w-3 text-muted-foreground" />}
                      </button>
                    )}
                    {isMe && editingNameId !== m.id && (
                      <span className="text-[10px] text-muted-foreground">(나)</span>
                    )}
                    <Badge
                      variant={m.role === "admin" ? "default" : "secondary"}
                      className="text-[10px] px-1.5 py-0"
                    >
                      {m.role === "admin" ? "관리자" : "멤버"}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs gap-1"
                      disabled={updating === m.id}
                      onClick={() => toggleRole(m.id, m.role)}
                      title={m.role === "admin" ? "관리자 해제" : "관리자로 지정"}
                    >
                      {m.role === "admin" ? (
                        <ShieldOff className="h-3.5 w-3.5" />
                      ) : (
                        <Shield className="h-3.5 w-3.5" />
                      )}
                    </Button>
                    {!isMe && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-xs text-destructive hover:text-destructive"
                        disabled={updating === m.id}
                        onClick={() => removeMember(m.id, m.user_id)}
                        title="그룹에서 내보내기"
                      >
                        <UserMinus className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              );
            });
            })()}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default ManageMembersDialog;
