import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Users, Loader2 } from "lucide-react";

const PENDING_INVITE_KEY = "pending_invite_code";

const InvitePage = () => {
  const { code } = useParams<{ code: string }>();
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [status, setStatus] = useState<"loading" | "joining" | "not_found" | "already_member" | "requested" | "already_requested">("loading");
  const [groupName, setGroupName] = useState("");

  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      // Save invite code and redirect to login
      if (code) localStorage.setItem(PENDING_INVITE_KEY, code);
      navigate("/login", { replace: true });
      return;
    }

    if (!code) {
      navigate("/dashboard", { replace: true });
      return;
    }

    const joinGroup = async () => {
      // Find group by invite code via secure RPC
      const { data: groups } = await supabase
        .rpc("get_group_by_invite_code", { _code: code });
      const group = groups && groups.length > 0 ? groups[0] : null;

      if (!group) {
        setStatus("not_found");
        return;
      }

      setGroupName(group.name);

      // Check if already a member
      const { data: existing } = await supabase
        .from("group_members")
        .select("id")
        .eq("group_id", group.id)
        .eq("user_id", user.id)
        .maybeSingle();

      if (existing) {
        setStatus("already_member");
        setTimeout(() => navigate("/dashboard", { replace: true }), 1500);
        return;
      }

      // Check if already has a request
      const { data: existingRequest } = await supabase
        .from("group_join_requests")
        .select("id, status")
        .eq("group_id", group.id)
        .eq("user_id", user.id)
        .maybeSingle();

      if (existingRequest) {
        if (existingRequest.status === "pending") {
          setStatus("already_requested");
          return;
        }
        // Delete old non-pending request so we can create a new one
        await supabase
          .from("group_join_requests")
          .delete()
          .eq("id", existingRequest.id);
      }

      setStatus("joining");

      // Get profile name as default group display name
      const { data: profile } = await supabase
        .from("profiles")
        .select("display_name")
        .eq("user_id", user.id)
        .single();

      const displayName = profile?.display_name || user.user_metadata?.full_name || user.email;

      // Create a join request instead of directly joining
      const { error } = await supabase.from("group_join_requests").insert({
        group_id: group.id,
        user_id: user.id,
        display_name: displayName,
        status: "pending",
      });

      if (error) {
        toast({ title: "가입 요청 실패", description: error.message, variant: "destructive" });
        navigate("/dashboard", { replace: true });
        return;
      }

      localStorage.removeItem(PENDING_INVITE_KEY);
      setStatus("requested");
    };

    joinGroup();
  }, [user, authLoading, code, navigate]);

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4">
      <Card className="p-8 max-w-sm w-full text-center border">
        {status === "loading" || status === "joining" ? (
          <>
            <Loader2 className="h-8 w-8 animate-spin text-primary mx-auto mb-4" />
            <p className="text-sm text-muted-foreground">
              {status === "joining" ? "그룹에 참여하는 중..." : "확인 중..."}
            </p>
          </>
        ) : status === "already_member" ? (
          <>
            <Users className="h-8 w-8 text-primary mx-auto mb-4" />
            <h2 className="font-semibold text-foreground mb-1">이미 참여 중입니다</h2>
            <p className="text-sm text-muted-foreground">{groupName} 그룹의 멤버입니다. 대시보드로 이동합니다.</p>
          </>
        ) : status === "requested" ? (
          <>
            <Users className="h-8 w-8 text-primary mx-auto mb-4" />
            <h2 className="font-semibold text-foreground mb-1">가입 요청 완료</h2>
            <p className="text-sm text-muted-foreground mb-4">{groupName} 그룹 관리자의 승인을 기다리고 있습니다.</p>
            <Button onClick={() => navigate("/dashboard")} variant="outline" size="sm">
              대시보드로 이동
            </Button>
          </>
        ) : status === "already_requested" ? (
          <>
            <Users className="h-8 w-8 text-muted-foreground/60 mx-auto mb-4" />
            <h2 className="font-semibold text-foreground mb-1">이미 요청 중입니다</h2>
            <p className="text-sm text-muted-foreground mb-4">{groupName} 그룹에 이미 가입 요청을 보냈습니다. 관리자의 승인을 기다려주세요.</p>
            <Button onClick={() => navigate("/dashboard")} variant="outline" size="sm">
              대시보드로 이동
            </Button>
          </>
        ) : (
          <>
            <Users className="h-8 w-8 text-muted-foreground/40 mx-auto mb-4" />
            <h2 className="font-semibold text-foreground mb-1">유효하지 않은 초대 링크</h2>
            <p className="text-sm text-muted-foreground mb-4">초대 링크가 만료되었거나 올바르지 않습니다.</p>
            <Button onClick={() => navigate("/dashboard")} variant="outline" size="sm">
              대시보드로 이동
            </Button>
          </>
        )}
      </Card>
    </div>
  );
};

export default InvitePage;
