import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, Clock, Users, FolderOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

interface ProjectViewProps {
  projectId: string;
  onBack: () => void;
}

interface ProjectData {
  id: string;
  name: string;
  description: string | null;
  status: string;
  response_deadline: string | null;
  group_id: string;
}

interface MemberProfile {
  user_id: string;
  display_name: string | null;
  avatar_url: string | null;
  role: string;
}

const ProjectView = ({ projectId, onBack }: ProjectViewProps) => {
  const { user } = useAuth();
  const [project, setProject] = useState<ProjectData | null>(null);
  const [members, setMembers] = useState<MemberProfile[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchProject = async () => {
      try {
        const { data: proj } = await supabase
          .from("projects")
          .select("id, name, description, status, response_deadline, group_id")
          .eq("id", projectId)
          .single();

        if (proj) {
          setProject(proj);

          // Fetch group members with profiles
          const { data: groupMembers } = await supabase
            .from("group_members")
            .select("user_id, role")
            .eq("group_id", proj.group_id);

          if (groupMembers && groupMembers.length > 0) {
            const userIds = groupMembers.map((m) => m.user_id);
            const { data: profiles } = await supabase
              .from("profiles")
              .select("user_id, display_name, avatar_url")
              .in("user_id", userIds);

            const merged: MemberProfile[] = groupMembers.map((m) => {
              const profile = profiles?.find((p) => p.user_id === m.user_id);
              return {
                user_id: m.user_id,
                display_name: profile?.display_name || "이름 없음",
                avatar_url: profile?.avatar_url || null,
                role: m.role,
              };
            });
            setMembers(merged);
          }
        }
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };

    fetchProject();
  }, [projectId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="animate-pulse text-muted-foreground">로딩 중...</div>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-muted-foreground">프로젝트를 찾을 수 없습니다</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card/80 backdrop-blur-md sticky top-0 z-40">
        <div className="container mx-auto flex items-center h-14 px-6 gap-4">
          <button onClick={onBack} className="text-muted-foreground hover:text-foreground transition-colors">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-2">
            <FolderOpen className="h-5 w-5 text-primary" />
            <span className="font-bold text-foreground">{project.name}</span>
          </div>
          <span
            className={`ml-3 text-xs px-2.5 py-1 rounded-full font-medium ${
              project.status === "수집 중"
                ? "bg-accent text-accent-foreground"
                : project.status === "배정 중"
                ? "bg-slot-conflict/10 text-slot-conflict"
                : "bg-primary/10 text-primary"
            }`}
          >
            {project.status}
          </span>
        </div>
      </header>

      <main className="container mx-auto px-6 py-8 max-w-4xl">
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          {/* Stats */}
          <div className="grid grid-cols-2 gap-4 mb-8 max-w-md">
            <Card className="p-4 text-center border">
              <p className="text-2xl font-bold text-foreground">{members.length}</p>
              <p className="text-xs text-muted-foreground">참여 인원</p>
            </Card>
            <Card className="p-4 text-center border">
              <p className="text-2xl font-bold text-foreground">0</p>
              <p className="text-xs text-muted-foreground">시간 슬롯</p>
            </Card>
          </div>

          {/* Description */}
          {project.description && (
            <Card className="p-4 border mb-8">
              <p className="text-sm text-muted-foreground">{project.description}</p>
            </Card>
          )}

          {/* Deadline */}
          {project.response_deadline && (
            <div className="mb-8 flex items-center gap-2 text-sm text-muted-foreground">
              <Clock className="h-4 w-4" />
              <span>응답 마감: {new Date(project.response_deadline).toLocaleString("ko-KR")}</span>
            </div>
          )}

          {/* Time slots placeholder */}
          <Card className="p-8 text-center border mb-8">
            <Clock className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
            <p className="text-sm text-muted-foreground">아직 등록된 시간 슬롯이 없습니다</p>
            <p className="text-xs text-muted-foreground/60 mt-1">관리자가 가능한 시간대를 등록하면 여기에 표시됩니다</p>
          </Card>

          {/* Member list */}
          <div>
            <h3 className="font-semibold text-foreground mb-3 flex items-center gap-2">
              <Users className="h-4 w-4" /> 구성원 ({members.length}명)
            </h3>
            <div className="flex flex-wrap gap-2">
              {members.map((m) => (
                <span
                  key={m.user_id}
                  className="px-3 py-1.5 text-xs font-medium rounded-full bg-secondary text-secondary-foreground flex items-center gap-1.5"
                >
                  {m.display_name}
                  {m.role === "admin" && (
                    <span className="text-[10px] text-primary">관리자</span>
                  )}
                </span>
              ))}
            </div>
          </div>
        </motion.div>
      </main>
    </div>
  );
};

export default ProjectView;
