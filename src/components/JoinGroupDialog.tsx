import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { UserPlus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";

interface JoinGroupDialogProps {
  onJoined: () => void;
}

const JoinGroupDialog = ({ onJoined }: JoinGroupDialogProps) => {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState<"code" | "name">("code");
  const [groupInfo, setGroupInfo] = useState<{ id: string; name: string } | null>(null);

  const handleFindGroup = async () => {
    if (!code.trim() || !user) return;
    setLoading(true);
    try {
      const { data: groups, error } = await supabase
        .rpc("get_group_by_invite_code", { _code: code.trim() });
      const group = groups && groups.length > 0 ? groups[0] : null;

      if (error || !group) {
        toast({ title: "그룹을 찾을 수 없습니다", description: "초대 코드를 다시 확인해주세요.", variant: "destructive" });
        return;
      }

      const { data: existing } = await supabase
        .from("group_members")
        .select("id")
        .eq("group_id", group.id)
        .eq("user_id", user.id)
        .maybeSingle();

      if (existing) {
        toast({ title: "이미 참여 중인 그룹입니다" });
        setOpen(false);
        return;
      }

      setGroupInfo(group);
      // Pre-fill with current profile name
      const currentName = user.user_metadata?.full_name || user.user_metadata?.name || user.email || "";
      setDisplayName(currentName);
      setStep("name");
    } catch (e: any) {
      toast({ title: "오류", description: e.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const handleJoin = async () => {
    if (!groupInfo || !user || !displayName.trim()) return;
    setLoading(true);
    try {
      // Check if already has a pending request
      const { data: existingRequest } = await supabase
        .from("group_join_requests")
        .select("id, status")
        .eq("group_id", groupInfo.id)
        .eq("user_id", user.id)
        .maybeSingle();

      if (existingRequest) {
        if (existingRequest.status === "pending") {
          toast({ title: "이미 가입 요청을 보냈습니다", description: "관리자의 승인을 기다려주세요." });
          resetState();
          setOpen(false);
          return;
        }
        // Delete old non-pending request so we can create a new one
        await supabase
          .from("group_join_requests")
          .delete()
          .eq("id", existingRequest.id);
      }

      // Update profile display name as fallback
      await supabase
        .from("profiles")
        .update({ display_name: displayName.trim() })
        .eq("user_id", user.id);

      // Create join request instead of directly joining
      const { error: joinError } = await supabase
        .from("group_join_requests")
        .insert({
          group_id: groupInfo.id,
          user_id: user.id,
          display_name: displayName.trim(),
          status: "pending",
        });

      if (joinError) throw joinError;

      toast({ title: `'${groupInfo.name}' 그룹에 가입 요청을 보냈습니다`, description: "관리자가 승인하면 참여됩니다." });
      resetState();
      setOpen(false);
      onJoined();
    } catch (e: any) {
      toast({ title: "오류", description: e.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const resetState = () => {
    setCode("");
    setDisplayName("");
    setStep("code");
    setGroupInfo(null);
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) resetState(); }}>
      <DialogTrigger asChild>
        <Button size="sm" variant="ghost" className="gap-1.5 px-2.5 sm:px-3" aria-label="그룹 참여하기">
          <UserPlus className="h-4 w-4" /> <span className="hidden xs:inline sm:inline">참여하기</span>
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{step === "code" ? "초대 코드로 참여" : "이름 설정"}</DialogTitle>
        </DialogHeader>
        {step === "code" ? (
          <div className="space-y-4 pt-2">
            <div className="space-y-2">
              <Label htmlFor="invite-code">초대 코드</Label>
              <Input
                id="invite-code"
                placeholder="8자리 초대 코드 입력"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleFindGroup()}
              />
            </div>
            <Button onClick={handleFindGroup} disabled={loading || !code.trim()} className="w-full">
              {loading ? "확인 중..." : "다음"}
            </Button>
          </div>
        ) : (
          <div className="space-y-4 pt-2">
            <p className="text-sm text-muted-foreground">
              <span className="font-medium text-foreground">{groupInfo?.name}</span> 그룹에 참여합니다. 다른 구성원에게 보일 이름을 설정하세요.
            </p>
            <div className="space-y-2">
              <Label htmlFor="display-name">표시 이름</Label>
              <Input
                id="display-name"
                placeholder="예: 김민지"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleJoin()}
              />
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setStep("code")} className="flex-1">
                이전
              </Button>
              <Button onClick={handleJoin} disabled={loading || !displayName.trim()} className="flex-1">
                {loading ? "참여 중..." : "참여하기"}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default JoinGroupDialog;
