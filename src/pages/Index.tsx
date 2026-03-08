import { motion } from "framer-motion";
import { ArrowRight, Users, Calendar, Zap, Clock, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useNavigate } from "react-router-dom";

const features = [
  {
    icon: Users,
    title: "그룹 관리",
    description: "구성원을 초대하고 프로젝트별로 팀을 구성하세요",
  },
  {
    icon: Calendar,
    title: "가용 시간 수집",
    description: "각 구성원이 가능한 시간을 간편하게 체크합니다",
  },
  {
    icon: Zap,
    title: "자동 스케줄링",
    description: "공정한 배분 로직으로 최적의 배치를 자동 생성합니다",
  },
];

const steps = [
  { num: "01", title: "그룹 생성", desc: "프로젝트 그룹을 만들고 구성원을 초대하세요" },
  { num: "02", title: "시간 설정", desc: "관리자가 가능한 날짜와 시간대를 설정합니다" },
  { num: "03", title: "가용 시간 입력", desc: "구성원들이 각자 가능한 시간을 선택합니다" },
  { num: "04", title: "자동 배정", desc: "공정한 알고리즘으로 최적의 스케줄을 생성합니다" },
];

const Index = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-background relative overflow-hidden">
      {/* Mesh gradient background */}
      <div className="fixed inset-0 gradient-mesh pointer-events-none" />
      {/* Floating orbs */}
      <div className="fixed top-20 left-[10%] w-72 h-72 rounded-full bg-primary/8 blur-3xl pointer-events-none animate-pulse" />
      <div className="fixed bottom-20 right-[15%] w-96 h-96 rounded-full bg-primary/5 blur-3xl pointer-events-none" />
      <div className="fixed top-[40%] right-[30%] w-48 h-48 rounded-full bg-accent/30 blur-3xl pointer-events-none" />

      {/* Nav */}
      <nav className="fixed top-0 w-full z-50">
        <div className="mx-4 mt-3">
          <div className="glass rounded-2xl">
            <div className="container mx-auto flex items-center justify-between h-14 px-6">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl gradient-hero flex items-center justify-center">
                  <Clock className="h-4 w-4 text-primary-foreground" />
                </div>
                <span className="text-lg font-bold text-foreground">TimeSync</span>
              </div>
              <Button onClick={() => navigate("/dashboard")} size="sm" className="rounded-xl">
                시작하기
              </Button>
            </div>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="pt-36 pb-20 px-6 relative">
        <div className="container mx-auto max-w-4xl text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full glass text-sm font-medium mb-6 text-accent-foreground">
              <CheckCircle2 className="h-4 w-4 text-primary" />
              팀 스케줄링을 한 번에
            </div>
            <h1 className="text-4xl md:text-6xl font-extrabold text-foreground leading-tight mb-6 tracking-tight">
              복잡한 스케줄링,
              <br />
              <span className="text-primary">자동으로 해결하세요</span>
            </h1>
            <p className="text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto mb-10 leading-relaxed">
              구성원들의 가용 시간을 수집하고, 공정한 배분 알고리즘으로
              최적의 인원 배치를 자동 생성합니다.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Button
                size="lg"
                className="text-base px-8 h-12 gap-2 rounded-xl shadow-lg"
                onClick={() => navigate("/dashboard")}
              >
                무료로 시작하기 <ArrowRight className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                size="lg"
                className="text-base px-8 h-12 rounded-xl glass border-none"
              >
                데모 보기
              </Button>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Preview */}
      <section className="pb-20 px-6 relative">
        <div className="container mx-auto max-w-5xl">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.2 }}
            className="rounded-3xl glass-elevated overflow-hidden glass-shine"
          >
            <div className="p-2 relative z-10">
              <div className="flex gap-1.5 mb-3 px-4 pt-3">
                <div className="w-3 h-3 rounded-full bg-destructive/60" />
                <div className="w-3 h-3 rounded-full bg-slot-conflict/60" />
                <div className="w-3 h-3 rounded-full bg-primary/40" />
              </div>
              <div className="glass-subtle rounded-2xl p-6 m-1">
                <TimeSlotPreview />
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Features */}
      <section className="py-20 px-6 relative">
        <div className="container mx-auto max-w-5xl">
          <div className="text-center mb-14">
            <h2 className="text-3xl font-bold text-foreground mb-3">핵심 기능</h2>
            <p className="text-muted-foreground">스케줄링의 모든 과정을 간소화합니다</p>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {features.map((f, i) => (
              <motion.div
                key={f.title}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.1 * i }}
                className="glass rounded-2xl p-6 hover:glass-elevated transition-all duration-300 glass-shine group"
              >
                <div className="relative z-10">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center mb-4 group-hover:bg-primary/15 transition-colors">
                    <f.icon className="h-5 w-5 text-primary" />
                  </div>
                  <h3 className="text-lg font-semibold text-foreground mb-2">{f.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">{f.description}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Steps */}
      <section className="py-20 px-6 relative">
        <div className="container mx-auto max-w-4xl">
          <div className="text-center mb-14">
            <h2 className="text-3xl font-bold text-foreground mb-3">사용 방법</h2>
            <p className="text-muted-foreground">4단계로 간단하게 스케줄링을 완료하세요</p>
          </div>
          <div className="grid sm:grid-cols-2 gap-6">
            {steps.map((s, i) => (
              <motion.div
                key={s.num}
                initial={{ opacity: 0, x: i % 2 === 0 ? -20 : 20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.5, delay: 0.1 * i }}
                className="flex gap-4 glass rounded-2xl p-5 glass-shine"
              >
                <div className="relative z-10 flex gap-4">
                  <span className="text-3xl font-extrabold text-primary/25">{s.num}</span>
                  <div>
                    <h3 className="font-semibold text-foreground mb-1">{s.title}</h3>
                    <p className="text-sm text-muted-foreground">{s.desc}</p>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 px-6 relative">
        <div className="container mx-auto max-w-3xl text-center">
          <div className="rounded-3xl p-12 relative overflow-hidden">
            <div className="absolute inset-0 gradient-hero opacity-90 rounded-3xl" />
            <div className="absolute inset-0 glass-subtle rounded-3xl" />
            <div className="relative z-10">
              <h2 className="text-3xl font-bold text-primary-foreground mb-4">
                지금 바로 시작하세요
              </h2>
              <p className="text-primary-foreground/80 mb-8">
                수동 스케줄링에서 벗어나 효율적인 팀 관리를 경험하세요
              </p>
              <Button
                size="lg"
                variant="secondary"
                className="text-base px-8 h-12 gap-2 rounded-xl"
                onClick={() => navigate("/dashboard")}
              >
                무료로 시작하기 <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-8 px-6 relative">
        <div className="container mx-auto text-center text-sm text-muted-foreground">
          © 2026 TimeSync. 팀 스케줄링을 더 쉽게.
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
      <div className="grid grid-cols-[80px_repeat(3,1fr)] gap-2 min-w-[500px]">
        <div />
        {days.map((d) => (
          <div key={d} className="text-center text-xs font-semibold text-foreground py-2">
            {d}
          </div>
        ))}
        {times.map((t, ti) => (
          <>
            <div key={t} className="text-xs text-muted-foreground flex items-center justify-end pr-2">
              {t}
            </div>
            {days.map((_, di) => {
              const key = `${di}-${ti}`;
              const people = filled[key] || [];
              return (
                <div
                  key={key}
                  className={`rounded-xl p-2 min-h-[48px] text-xs transition-colors ${
                    people.length > 0
                      ? "glass border-primary/15"
                      : "bg-muted/20 border border-transparent"
                  }`}
                >
                  <div className="flex flex-wrap gap-1">
                    {people.map((n) => (
                      <span
                        key={n}
                        className="inline-block px-1.5 py-0.5 rounded-lg bg-primary/10 text-primary text-[10px] font-medium"
                      >
                        {n}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </>
        ))}
      </div>
    </div>
  );
};

export default Index;
