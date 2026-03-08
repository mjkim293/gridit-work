import { useState } from "react";
import { motion } from "framer-motion";
import { Plus, Users, FolderOpen, Clock, ChevronRight, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import ProjectView from "@/components/ProjectView";

interface Project {
  id: string;
  name: string;
  memberCount: number;
  slotCount: number;
  status: "수집 중" | "배정 완료";
}

interface Group {
  id: string;
  name: string;
  members: number;
  projects: Project[];
}

const mockGroups: Group[] = [
  {
    id: "1",
    name: "이화 CLL",
    members: 20,
    projects: [
      { id: "p1", name: "3월 정기 프로젝트", memberCount: 18, slotCount: 12, status: "수집 중" },
      { id: "p2", name: "4월 특별 프로젝트", memberCount: 15, slotCount: 8, status: "배정 완료" },
    ],
  },
  {
    id: "2",
    name: "연구실 세미나",
    members: 8,
    projects: [
      { id: "p3", name: "주간 발표", memberCount: 8, slotCount: 5, status: "수집 중" },
    ],
  },
];

const Dashboard = () => {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const [selectedProject, setSelectedProject] = useState<string | null>(null);

  const displayName = user?.user_metadata?.full_name || user?.user_metadata?.name || user?.email || "";
  const avatarUrl = user?.user_metadata?.avatar_url || "";

  if (selectedProject) {
    return (
      <ProjectView
        projectId={selectedProject}
        onBack={() => setSelectedProject(null)}
      />
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b bg-card/80 backdrop-blur-md sticky top-0 z-40">
        <div className="container mx-auto flex items-center justify-between h-14 px-6">
          <button onClick={() => navigate("/")} className="flex items-center gap-2 text-foreground">
            <Clock className="h-5 w-5 text-primary" />
            <span className="font-bold">TimeSync</span>
          </button>
          <div className="flex items-center gap-3">
            <Button size="sm" variant="outline" className="gap-1.5">
              <Plus className="h-4 w-4" /> 새 그룹
            </Button>
            <div className="flex items-center gap-2">
              <Avatar className="h-7 w-7">
                <AvatarImage src={avatarUrl} />
                <AvatarFallback className="text-xs">{displayName.charAt(0)}</AvatarFallback>
              </Avatar>
              <Button size="sm" variant="ghost" onClick={signOut} className="gap-1 text-xs text-muted-foreground">
                <LogOut className="h-3.5 w-3.5" /> 로그아웃
              </Button>
            </div>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-6 py-8 max-w-4xl">
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          <h1 className="text-2xl font-bold text-foreground mb-1">대시보드</h1>
          <p className="text-muted-foreground mb-8">그룹과 프로젝트를 관리하세요</p>

          <div className="space-y-8">
            {mockGroups.map((group) => (
              <section key={group.id}>
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-8 h-8 rounded-lg bg-accent flex items-center justify-center">
                    <Users className="h-4 w-4 text-accent-foreground" />
                  </div>
                  <div>
                    <h2 className="font-semibold text-foreground">{group.name}</h2>
                    <p className="text-xs text-muted-foreground">{group.members}명의 구성원</p>
                  </div>
                  <Button size="sm" variant="ghost" className="ml-auto gap-1 text-xs">
                    <Plus className="h-3 w-3" /> 프로젝트 추가
                  </Button>
                </div>

                <div className="grid gap-3">
                  {group.projects.map((project) => (
                    <Card
                      key={project.id}
                      className="p-4 cursor-pointer hover:shadow-elevated transition-all group border"
                      onClick={() => setSelectedProject(project.id)}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-lg bg-secondary flex items-center justify-center">
                            <FolderOpen className="h-4 w-4 text-muted-foreground" />
                          </div>
                          <div>
                            <h3 className="font-medium text-foreground text-sm">{project.name}</h3>
                            <div className="flex items-center gap-3 text-xs text-muted-foreground mt-0.5">
                              <span>{project.memberCount}명 참여</span>
                              <span>{project.slotCount}개 슬롯</span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span
                            className={`text-xs px-2.5 py-1 rounded-full font-medium ${
                              project.status === "수집 중"
                                ? "bg-accent text-accent-foreground"
                                : "bg-primary/10 text-primary"
                            }`}
                          >
                            {project.status}
                          </span>
                          <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-foreground transition-colors" />
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </motion.div>
      </main>
    </div>
  );
};

export default Dashboard;
