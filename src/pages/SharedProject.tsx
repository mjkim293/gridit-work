import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Clock, FolderOpen, Users, CalendarDays } from "lucide-react";
import { Card } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import AvailabilityGrid from "@/components/AvailabilityGrid";
import MyScheduleView from "@/components/MyScheduleView";

const SharedProject = () => {
  const { shareCode } = useParams<{ shareCode: string }>();
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [project, setProject] = useState<any>(null);
  const [members, setMembers] = useState<any[]>([]);
  const [slotCount, setSlotCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      // Redirect to login, preserving the share link
      navigate(`/login?redirect=/p/${shareCode}`);
      return;
    }

    const fetchProject = async () => {
      try {
        // Use RPC to fetch project by share code (bypasses RLS)
        const { data: projRows } = await supabase
          .rpc("get_project_by_share_code", { _code: shareCode! });

        const proj = projRows?.[0];
        if (!proj) {
          setNotFound(true);
          return;
        }
        setProject(proj);

        // Auto-join user as project member so scoped RLS policies grant access
        await supabase.rpc("join_project_by_share_code", { _code: shareCode! });

        // Fetch members
        const { data: groupMembers } = await supabase
          .from("group_members")
          .select("user_id, role, display_name")
          .eq("group_id", proj.group_id);

        if (groupMembers && groupMembers.length > 0) {
          const userIds = groupMembers.map((m) => m.user_id);
          const { data: profiles } = await supabase
            .from("profiles")
            .select("user_id, display_name")
            .in("user_id", userIds);

          setMembers(
            groupMembers.map((m) => ({
              user_id: m.user_id,
              display_name: m.display_name || profiles?.find((p) => p.user_id === m.user_id)?.display_name || "이름 없음",
              role: m.role,
            }))
          );
        }

        // Count slots
        const { count } = await supabase
          .from("time_slots")
          .select("id", { count: "exact", head: true })
          .eq("project_id", proj.id);

        setSlotCount(count || 0);
      } catch (e) {
        console.error(e);
        setNotFound(true);
      } finally {
        setLoading(false);
      }
    };

    fetchProject();
  }, [shareCode, user, authLoading]);

  if (authLoading || loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="animate-pulse text-muted-foreground">로딩 중...</div>
      </div>
    );
  }

  if (notFound || !project) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Card className="p-8 text-center border max-w-sm">
          <FolderOpen className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
          <p className="text-sm text-muted-foreground">프로젝트를 찾을 수 없습니다</p>
          <p className="text-xs text-muted-foreground/60 mt-1">링크가 올바른지 확인해주세요</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card/80 backdrop-blur-md sticky top-0 z-40">
        <div className="container mx-auto flex items-center h-14 px-4 sm:px-6 gap-3">
          <Clock className="h-5 w-5 text-primary shrink-0" />
          <div className="flex items-center gap-2 min-w-0">
            <FolderOpen className="h-4 w-4 text-primary shrink-0" />
            <span className="font-bold text-foreground truncate">{project.name}</span>
          </div>
          <span
            className={`shrink-0 text-xs px-2 py-0.5 rounded-full font-medium ${
              project.status === "수집 중"
                ? "bg-primary/10 text-primary border border-primary/20"
                : project.status === "배정 중"
                ? "bg-slot-conflict/10 text-slot-conflict border border-slot-conflict/20"
                : "bg-primary text-primary-foreground"
            }`}
          >
            {project.status}
          </span>
        </div>
      </header>

      <main className="container mx-auto px-4 sm:px-6 py-6 sm:py-8 max-w-6xl">
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          {/* Description */}
          {project.description && (
            <Card className="p-4 border mb-6">
              <p className="text-sm text-muted-foreground">{project.description}</p>
            </Card>
          )}

          {/* Deadline */}
          {project.response_deadline && (
            <div className="mb-6 flex items-center gap-2 text-sm text-muted-foreground">
              <Clock className="h-4 w-4" />
              <span>응답 마감: {new Date(project.response_deadline).toLocaleString("ko-KR")}</span>
            </div>
          )}

          {/* Availability Grid */}
          {slotCount > 0 ? (
            <div className="mb-8">
              <AvailabilityGrid
                projectId={project.id}
                usePreference={project.use_preference}
                useUnavailable={project.use_unavailable ?? false}
                isAdmin={false}
                responseDeadline={project.response_deadline}
                allowLateResponse={project.allow_late_response ?? true}
              />

              {/* Schedule view if assignment done */}
              {project.status === "배정 완료" && (
                <div className="mt-6">
                  <MyScheduleView
                    projectId={project.id}
                    showAllAssignments={project.show_all_assignments}
                    projectName={project.name}
                  />
                </div>
              )}
            </div>
          ) : (
            <Card className="p-8 text-center border mb-8">
              <CalendarDays className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
              <p className="text-sm text-muted-foreground">아직 등록된 시간 슬롯이 없습니다</p>
            </Card>
          )}

          {/* Members */}
          <div>
            <h3 className="font-semibold text-foreground mb-3 flex items-center gap-2">
              <Users className="h-4 w-4" /> 구성원 ({members.length}명)
            </h3>
            <div className="flex flex-wrap gap-2">
              {members.map((m) => (
                <span
                  key={m.user_id}
                  className="px-3 py-1.5 text-xs font-medium rounded-full bg-secondary text-secondary-foreground"
                >
                  {m.display_name}
                </span>
              ))}
            </div>
          </div>
        </motion.div>
      </main>
    </div>
  );
};

export default SharedProject;
