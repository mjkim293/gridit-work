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
  const [loading, setLoading] = useState(false);

  const handleJoin = async () => {
    if (!code.trim() || !user) return;
    setLoading(true);
    try {
      // Find group by invite code
      const { data: group, error: findError } = await supabase
        .from("groups")
        .select("id, name")
        .eq("invite_code", code.trim())
        .single();

      if (findError || !group) {
        toast({ title: "그룹을 찾을 수 없습니다", description: "초대 코드를 다시 확인해주세요.", variant: "destructive" });
        return;
      }

      // Check if already a member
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

      const { error: joinError } = await supabase
        .from("group_members")
        .insert({ group_id: group.id, user_id: user.id, role: "member" });

      if (joinError) throw joinError;

      toast({ title: `'${group.name}' 그룹에 참여했습니다` });
      setCode("");
      setOpen(false);
      onJoined();
    } catch (e: any) {
      toast({ title: "오류", description: e.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="ghost" className="gap-1.5">
          <UserPlus className="h-4 w-4" /> 참여하기
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>초대 코드로 참여</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 pt-2">
          <div className="space-y-2">
            <Label htmlFor="invite-code">초대 코드</Label>
            <Input
              id="invite-code"
              placeholder="8자리 초대 코드 입력"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleJoin()}
            />
          </div>
          <Button onClick={handleJoin} disabled={loading || !code.trim()} className="w-full">
            {loading ? "참여 중..." : "그룹 참여"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default JoinGroupDialog;
