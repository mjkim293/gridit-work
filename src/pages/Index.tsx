import { motion } from "framer-motion";
import { ArrowRight, Users, CalendarCheck, Zap, Grid3X3, Shield, BarChart3, CheckCircle2 } from "lucide-react";
import griditLogo from "@/assets/gridit-logo.png";
import { Button } from "@/components/ui/button";
import { useNavigate } from "react-router-dom";
import { TimeSlotPreview } from "@/components/landing/TimeSlotPreview";

const features = [
  {
    icon: Grid3X3,
    title: "직관적인 시간표",
    description: "그리드 기반으로 가용 시간을 한눈에 파악하고, 클릭 한 번으로 응답할 수 있습니다.",
  },
  {
    icon: Zap,
    title: "자동 배정",
    description: "공정한 알고리즘이 가용 인원을 분석해 최적의 배치를 자동으로 생성합니다.",
  },
  {
    icon: CalendarCheck,
    title: "회의 시간 찾기",
    description: "모두가 가능한 시간대를 겹쳐 보며, 최적의 미팅 타임을 빠르게 찾아냅니다.",
  },
  {
    icon: Users,
    title: "그룹 & 프로젝트",
    description: "팀별로 그룹을 만들고 프로젝트 단위로 일정을 체계적으로 관리하세요.",
  },
  {
    icon: Shield,
    title: "역할 기반 관리",
    description: "관리자와 멤버 역할을 분리해 권한을 명확히 나누고, 체계적으로 운영합니다.",
  },
  {
    icon: BarChart3,
    title: "실시간 현황 파악",
    description: "미응답자 추적과 응답률 확인으로 수집 상황을 실시간으로 모니터링합니다.",
  },
];

const steps = [
  { title: "그룹 생성", desc: "프로젝트 그룹을 만들고 초대 링크로 팀원을 초대하세요." },
  { title: "프로젝트 개설", desc: "일정 조율, 회의 시간 찾기, 장기 스케줄 중 목적에 맞게 선택합니다." },
  { title: "가용 시간 수집", desc: "팀원들이 각자 가능한 시간을 그리드에서 직접 체크합니다." },
  { title: "자동 배정 & 공유", desc: "최적의 결과를 자동 생성하고, 한 번에 공유하세요." },
];

const fadeUp = {
  hidden: { opacity: 0, y: 24 },
  visible: (i: number = 0) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.5, delay: 0.06 * i, ease: [0.25, 0.1, 0.25, 1] as const },
  }),
};

const Index = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-background overflow-hidden">
      {/* Nav */}
      <nav className="fixed top-0 w-full z-50 bg-background/70 backdrop-blur-xl border-b">
        <div className="container mx-auto flex items-center justify-between h-14 px-6">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-md overflow-hidden shrink-0 flex items-center justify-center">
              <img src={griditLogo} alt="Gridit" className="w-full h-full object-cover scale-[1.25]" />
            </div>
            <span className="text-lg font-extrabold tracking-tight text-foreground">Gridit</span>
          </div>
          <Button onClick={() => navigate("/login")} size="sm" className="rounded-full px-5 text-sm">
            시작하기
          </Button>
        </div>
      </nav>

      {/* Hero */}
      <section className="pt-32 pb-12 sm:pt-40 sm:pb-20 px-6 relative">
        <div className="absolute top-16 left-1/3 w-[480px] h-[480px] bg-primary/5 rounded-full blur-[100px] -z-10" />
        <div className="absolute top-32 right-1/4 w-[360px] h-[360px] bg-primary/3 rounded-full blur-[80px] -z-10" />

        <div className="container mx-auto max-w-3xl text-center">
          <motion.div initial="hidden" animate="visible" variants={fadeUp}>
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-accent border border-primary/10 text-accent-foreground text-xs font-semibold mb-7 tracking-wide">
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
              팀 스케줄링을 더 쉽게
            </div>
            <h1 className="text-3xl sm:text-5xl md:text-[3.5rem] font-extrabold text-foreground leading-[1.25] sm:leading-[1.2] mb-5 tracking-tight">
              복잡한 팀 일정,
              <br />
              <span className="text-primary">그리드 한 장이면 끝.</span>
            </h1>
            <p className="text-sm sm:text-lg text-muted-foreground max-w-md mx-auto mb-10 leading-relaxed">
              가용 시간 수집부터 자동 배정까지,
              <br className="hidden sm:block" />
              번거로운 조율 과정을 한 번에 해결합니다.
            </p>
            <Button
              size="lg"
              className="text-sm sm:text-base px-7 sm:px-8 h-11 sm:h-12 gap-2 rounded-full shadow-lg shadow-primary/20"
              onClick={() => navigate("/login")}
            >
              무료로 시작하기 <ArrowRight className="h-4 w-4" />
            </Button>
          </motion.div>
        </div>
      </section>

      {/* Preview */}
      <section className="pb-16 sm:pb-24 px-6">
        <div className="container mx-auto max-w-3xl">
          <motion.div
            initial={{ opacity: 0, y: 36 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.35 }}
            className="rounded-2xl border bg-card shadow-elevated overflow-hidden"
          >
            <div className="px-4 pt-3 pb-1 flex items-center gap-2">
              <div className="flex gap-1.5">
                <div className="w-2.5 h-2.5 rounded-full bg-destructive/40" />
                <div className="w-2.5 h-2.5 rounded-full bg-slot-conflict/40" />
                <div className="w-2.5 h-2.5 rounded-full bg-primary/25" />
              </div>
              <div className="flex-1 mx-8">
                <div className="h-5 bg-secondary rounded-md flex items-center justify-center">
                  <span className="text-[10px] text-muted-foreground/50 font-medium">gridit.work</span>
                </div>
              </div>
            </div>
            <div className="p-3">
              <div className="bg-secondary/30 rounded-xl p-4 sm:p-5">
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
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
            variants={fadeUp}
            className="text-center mb-12 sm:mb-16"
          >
            <h2 className="text-2xl sm:text-4xl font-bold text-foreground mb-2.5">
              필요한 기능, 전부 담았습니다
            </h2>
            <p className="text-sm sm:text-base text-muted-foreground">복잡했던 스케줄링 과정을 하나의 흐름으로</p>
          </motion.div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {features.map((f, i) => (
              <motion.div
                key={f.title}
                custom={i}
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true }}
                variants={fadeUp}
                className="group bg-card rounded-xl p-5 border hover:border-primary/20 hover:shadow-card transition-all duration-300"
              >
                <div className="w-9 h-9 rounded-lg bg-accent flex items-center justify-center mb-3 group-hover:scale-105 transition-transform duration-300">
                  <f.icon className="h-[18px] w-[18px] text-primary" />
                </div>
                <h3 className="text-[15px] font-bold text-foreground mb-1">{f.title}</h3>
                <p className="text-xs text-muted-foreground leading-relaxed">{f.description}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Steps */}
      <section className="py-20 sm:py-28 px-6 bg-secondary/30">
        <div className="container mx-auto max-w-2xl">
          <motion.div
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
            variants={fadeUp}
            className="text-center mb-12 sm:mb-14"
          >
            <h2 className="text-2xl sm:text-4xl font-bold text-foreground mb-2.5">
              4단계면 충분합니다
            </h2>
            <p className="text-sm sm:text-base text-muted-foreground">누구나 쉽게, 바로 시작할 수 있어요</p>
          </motion.div>
          <div className="space-y-3">
            {steps.map((s, i) => (
              <motion.div
                key={i}
                custom={i}
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true }}
                variants={fadeUp}
                className="flex items-start gap-4 bg-card rounded-xl p-5 border"
              >
                <span className="w-8 h-8 rounded-full gradient-hero flex items-center justify-center text-sm font-bold text-primary-foreground shrink-0">
                  {i + 1}
                </span>
                <div className="min-w-0">
                  <h3 className="font-semibold text-foreground mb-0.5 text-[15px]">{s.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">{s.desc}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Social proof / value props */}
      <section className="py-16 sm:py-24 px-6">
        <div className="container mx-auto max-w-3xl">
          <div className="grid sm:grid-cols-3 gap-6 text-center">
            {[
              { value: "무료", label: "가입 · 이용 모두 무료" },
              { value: "30초", label: "프로젝트 개설까지" },
              { value: "∞", label: "그룹 · 프로젝트 무제한" },
            ].map((item, i) => (
              <motion.div
                key={i}
                custom={i}
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true }}
                variants={fadeUp}
              >
                <div className="text-3xl sm:text-4xl font-extrabold text-primary mb-1">{item.value}</div>
                <div className="text-sm text-muted-foreground">{item.label}</div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-16 sm:py-24 px-6">
        <div className="container mx-auto max-w-2xl text-center">
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="gradient-hero rounded-2xl p-10 sm:p-14 relative overflow-hidden"
          >
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.12),transparent_60%)]" />
            <div className="relative">
              <h2 className="text-xl sm:text-3xl font-bold text-primary-foreground mb-2.5">
                지금 바로 시작하세요
              </h2>
              <p className="text-primary-foreground/70 mb-8 text-xs sm:text-base">
                팀의 시간을 Gridit이 정리해 드립니다
              </p>
              <Button
                size="lg"
                variant="secondary"
                className="text-sm sm:text-base px-8 h-11 sm:h-12 gap-2 rounded-full font-bold"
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
        <div className="container mx-auto flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <div className="w-4 h-4 rounded overflow-hidden shrink-0 flex items-center justify-center">
            <img src={griditLogo} alt="Gridit" className="w-full h-full object-cover scale-[1.25]" />
          </div>
          <span>© 2026 Gridit. 팀 스케줄링을 더 쉽게.</span>
        </div>
      </footer>
    </div>
  );
};

export default Index;
