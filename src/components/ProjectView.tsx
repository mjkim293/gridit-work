import { useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, Wand2, Clock, Users, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import TimeSlotGrid from "./TimeSlotGrid";

interface ProjectViewProps {
  projectId: string;
  onBack: () => void;
}

const members = [
  "김민수", "이서연", "박지훈", "최유진", "정하늘",
  "한소희", "오준서", "윤다은", "강태우", "임채린",
  "서지민", "노현우", "문예슬", "배성준", "조하영",
  "황민지", "신동현", "류지아", "홍승우", "전나영",
];

const ProjectView = ({ projectId, onBack }: ProjectViewProps) => {
  const [autoScheduled, setAutoScheduled] = useState(false);

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card/80 backdrop-blur-md sticky top-0 z-40">
        <div className="container mx-auto flex items-center h-14 px-6 gap-4">
          <button onClick={onBack} className="text-muted-foreground hover:text-foreground transition-colors">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-primary" />
            <span className="font-bold text-foreground">3월 정기 프로젝트</span>
          </div>
          <div className="ml-auto flex gap-2">
            <Button
              size="sm"
              variant={autoScheduled ? "outline" : "default"}
              className="gap-1.5"
              onClick={() => setAutoScheduled(!autoScheduled)}
            >
              <Wand2 className="h-4 w-4" />
              {autoScheduled ? "원본 보기" : "자동 배정"}
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-6 py-8 max-w-6xl">
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          {/* Stats */}
          <div className="grid grid-cols-3 gap-4 mb-8 max-w-lg">
            <Card className="p-3 text-center border">
              <p className="text-2xl font-bold text-foreground">18</p>
              <p className="text-xs text-muted-foreground">참여 인원</p>
            </Card>
            <Card className="p-3 text-center border">
              <p className="text-2xl font-bold text-foreground">12</p>
              <p className="text-xs text-muted-foreground">시간 슬롯</p>
            </Card>
            <Card className="p-3 text-center border">
              <p className="text-2xl font-bold text-primary">
                {autoScheduled ? <Check className="h-6 w-6 mx-auto" /> : "—"}
              </p>
              <p className="text-xs text-muted-foreground">배정 상태</p>
            </Card>
          </div>

          {/* Time Slot Grid */}
          <TimeSlotGrid
            members={members}
            autoScheduled={autoScheduled}
          />

          {/* Member list */}
          <div className="mt-8">
            <h3 className="font-semibold text-foreground mb-3 flex items-center gap-2">
              <Users className="h-4 w-4" /> 구성원 ({members.length}명)
            </h3>
            <div className="flex flex-wrap gap-2">
              {members.map((name) => (
                <span
                  key={name}
                  className="px-3 py-1.5 text-xs font-medium rounded-full bg-secondary text-secondary-foreground"
                >
                  {name}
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
