import { motion } from "framer-motion";
import { ArrowRight, Users, CalendarCheck, Zap, Grid3X3, Clock, Shield, BarChart3 } from "lucide-react";
import griditLogo from "@/assets/gridit-logo.png";
import { Button } from "@/components/ui/button";
import { useNavigate } from "react-router-dom";

const features = [
  {
    icon: Grid3X3,
    title: "직관적인 시간표",
    description: "그리드 기반 UI로 가용 시간을 한눈에 파악하고 클릭 한 번으로 응답합니다",
  },
  {
    icon: Zap,
    title: "자동 배정",
    description: "공정한 알고리즘이 최적의 인원 배치를 자동으로 생성합니다",
  },
  {
    icon: CalendarCheck,
    title: "회의 시간 찾기",
    description: "모두가 가능한 시간을 겹쳐 보며 최적의 미팅 타임을 찾아냅니다",
  },
  {
    icon: Users,
    title: "그룹 & 프로젝트",
    description: "팀별로 그룹을 만들고, 프로젝트 단위로 스케줄을 관리하세요",
  },
  {
    icon: Shield,
    title: "역할 기반 관리",
    description: "관리자와 멤버 역할로 권한을 분리해 체계적으로 운영합니다",
  },
  {
    icon: BarChart3,
    title: "실시간 현황",
    description: "미응답자 추적, 응답률 확인으로 수집 상황을 한눈에 파악합니다",
  },
];

const steps = [
  { num: "1", title: "그룹 생성", desc: "프로젝트 그룹을 만들고 초대 링크로 구성원을 모으세요" },
  { num: "2", title: "프로젝트 개설", desc: "일정 조율, 회의 시간 찾기, 장기 스케줄 중 선택합니다" },
  { num: "3", title: "가용 시간 수집", desc: "구성원들이 각자 가능한 시간을 직접 체크합니다" },
  { num: "4", title: "자동 배정 & 공유", desc: "최적의 결과를 생성하고 한 번에 공유하세요" },
];

const Index = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-background overflow-hidden">
      {/* Nav */}
      <nav className="fixed top-0 w-full z-50 bg-background/60 backdrop-blur-xl border-b">
        <div className="container mx-auto flex items-center justify-between h-14 px-6">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg gradient-hero flex items-center justify-center">
              <Clock className="h-4 w-4 text-primary-foreground" />
            </div>
            <span className="text-xl font-extrabold tracking-tight text-foreground">Gridit</span>
          </div>
          <Button onClick={() => navigate("/login")} size="sm" className="rounded-full px-5">
            시작하기
          </Button>
        </div>
      </nav>

      {/* Hero */}
      <section className="pt-28 pb-16 sm:pt-36 sm:pb-24 px-6 relative">
        {/* Subtle gradient orbs */}
        <div className="absolute top-20 left-1/4 w-[500px] h-[500px] bg-primary/5 rounded-full blur-3xl -z-10" />
        <div className="absolute top-40 right-1/4 w-[400px] h-[400px] bg-primary/3 rounded-full blur-3xl -z-10" />

        <div className="container mx-auto max-w-4xl text-center">
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: "easeOut" }}
          >
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/8 border border-primary/15 text-primary text-sm font-medium mb-8">
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
              팀 스케줄링, 그리드 위에서
            </div>
            <h1 className="text-[1.75rem] sm:text-5xl md:text-6xl font-extrabold text-foreground leading-[1.2] sm:leading-[1.15] mb-5 sm:mb-6 tracking-tight">
              복잡한 팀 일정관리,
              <br />
              <span className="text-primary">한번에 끝!</span>
            </h1>
            <p className="text-xs sm:text-lg text-muted-foreground max-w-xl mx-auto mb-10 leading-relaxed">
              가용 시간 수집부터 자동 배정까지.
              <br />
              그리드 한 장이면 조율 끝.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <Button
                size="lg"
                className="text-base px-8 h-12 gap-2 rounded-full shadow-lg shadow-primary/20"
                onClick={() => navigate("/login")}
              >
                무료로 시작하기 <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Preview */}
      <section className="pb-20 sm:pb-28 px-6">
        <div className="container mx-auto max-w-4xl">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.3 }}
            className="rounded-2xl border bg-card shadow-elevated overflow-hidden"
          >
            <div className="px-4 pt-3 pb-1 flex items-center gap-2">
              <div className="flex gap-1.5">
                <div className="w-3 h-3 rounded-full bg-destructive/50" />
                <div className="w-3 h-3 rounded-full bg-slot-conflict/50" />
                <div className="w-3 h-3 rounded-full bg-primary/30" />
              </div>
              <div className="flex-1 mx-8">
                <div className="h-5 bg-secondary rounded-md flex items-center justify-center">
                  <span className="text-[10px] text-muted-foreground/60">gridit.app</span>
                </div>
              </div>
            </div>
            <div className="p-3">
              <div className="bg-secondary/40 rounded-xl p-5">
                <TimeSlotPreview />
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Features */}
      <section className="py-20 sm:py-28 px-6">
        <div className="container mx-auto max-w-5xl">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="text-center mb-14"
          >
            <h2 className="text-3xl sm:text-4xl font-bold text-foreground mb-3">
              필요한 기능,<br className="sm:hidden" /> 전부 담았습니다
            </h2>
            <p className="text-muted-foreground">복잡했던 스케줄링 과정을 하나의 흐름으로</p>
          </motion.div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {features.map((f, i) => (
              <motion.div
                key={f.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: 0.06 * i }}
                className="group bg-card rounded-xl p-5 border hover:border-primary/20 hover:shadow-card transition-all duration-300"
              >
                <div className="w-9 h-9 rounded-lg bg-accent flex items-center justify-center mb-3 group-hover:scale-110 transition-transform duration-300">
                  <f.icon className="h-4.5 w-4.5 text-primary" />
                </div>
                <h3 className="text-sm font-bold text-foreground mb-1.5">{f.title}</h3>
                <p className="text-xs text-muted-foreground leading-relaxed">{f.description}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Steps */}
      <section className="py-20 sm:py-28 px-6 bg-secondary/30">
        <div className="container mx-auto max-w-3xl">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-14"
          >
            <h2 className="text-3xl sm:text-4xl font-bold text-foreground mb-3">
              4단계면 끝
            </h2>
            <p className="text-muted-foreground">누구나 쉽게, 바로 시작할 수 있습니다</p>
          </motion.div>
          <div className="space-y-3">
            {steps.map((s, i) => (
              <motion.div
                key={s.num}
                initial={{ opacity: 0, x: -20 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: 0.08 * i }}
                className="flex items-start gap-4 bg-card rounded-xl p-5 border"
              >
                <span className="w-8 h-8 rounded-full gradient-hero flex items-center justify-center text-sm font-bold text-primary-foreground shrink-0">
                  {s.num}
                </span>
                <div>
                  <h3 className="font-semibold text-foreground mb-0.5">{s.title}</h3>
                  <p className="text-sm text-muted-foreground">{s.desc}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 sm:py-28 px-6">
        <div className="container mx-auto max-w-2xl text-center">
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            className="gradient-hero rounded-2xl p-10 sm:p-14 relative overflow-hidden"
          >
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.15),transparent_60%)]" />
            <div className="relative">
              <h2 className="text-xl sm:text-3xl font-bold text-primary-foreground mb-3">
                지금 바로 시작하세요
              </h2>
              <p className="text-primary-foreground/75 mb-8 text-xs sm:text-base">
                팀의 시간을 Gridit이 정리합니다
              </p>
              <Button
                size="lg"
                variant="secondary"
                className="text-base px-8 h-12 gap-2 rounded-full font-bold"
                onClick={() => navigate("/login")}
              >
                무료로 시작하기 <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-8 px-6 border-t">
        <div className="container mx-auto flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <div className="w-5 h-5 rounded gradient-hero flex items-center justify-center">
            <Clock className="h-3 w-3 text-primary-foreground" />
          </div>
          <span>© 2026 Gridit. 팀 스케줄링을 더 쉽게.</span>
        </div>
      </footer>
    </div>
  );
};

/* Mini preview component for hero section */
const TimeSlotPreview = () => {
  const days = ["3/21 (금)", "3/22 (토)", "3/24 (월)"];
  const times = ["13:00", "14:00", "15:00", "16:00"];

  const filled: Record<string, string[]> = {
    "0-0": ["김민수", "이서연"],
    "0-1": ["박지훈"],
    "0-2": ["김민수", "최유진", "정하늘"],
    "1-0": ["이서연", "정하늘"],
    "1-2": ["박지훈", "최유진"],
    "1-3": ["김민수"],
    "2-1": ["이서연", "박지훈", "최유진"],
    "2-3": ["정하늘"],
  };

  return (
    <div className="overflow-x-auto">
      <div className="grid grid-cols-[60px_repeat(3,1fr)] gap-1.5 min-w-[420px]">
        <div />
        {days.map((d) => (
          <div key={d} className="text-center text-[11px] font-semibold text-foreground py-2">
            {d}
          </div>
        ))}
        {times.map((t, ti) => (
          <div key={t} className="contents">
            <div className="text-[11px] text-muted-foreground flex items-center justify-end pr-2">
              {t}
            </div>
            {days.map((_, di) => {
              const key = `${di}-${ti}`;
              const people = filled[key] || [];
              return (
                <div
                  key={key}
                  className={`rounded-lg p-1.5 min-h-[40px] text-xs transition-colors ${
                    people.length > 0
                      ? "bg-accent border border-primary/15"
                      : "bg-muted/40 border border-transparent"
                  }`}
                >
                  <div className="flex flex-wrap gap-0.5">
                    {people.map((n) => (
                      <span
                        key={n}
                        className="inline-block px-1.5 py-0.5 rounded bg-primary/10 text-primary text-[9px] font-medium"
                      >
                        {n}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
};

export default Index;
