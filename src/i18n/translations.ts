export type Locale = "ko" | "en";

export const translations = {
  ko: {
    // Nav
    "nav.start": "시작하기",

    // Hero
    "hero.badge": "팀 스케줄링을 더 쉽게",
    "hero.title.line1": "복잡한 팀 일정,",
    "hero.title.line2": "그리드 한 장이면 끝.",
    "hero.subtitle": "가용 시간 수집부터 자동 배정까지, 번거로운 조율 과정을 한 번에 해결합니다.",
    "hero.cta": "무료로 시작하기",

    // Features section
    "features.heading": "필요한 기능, 전부 담았습니다",
    "features.subheading": "복잡했던 스케줄링 과정을 하나의 흐름으로",
    "feature.grid.title": "직관적인 시간표",
    "feature.grid.desc": "그리드 기반으로 가용 시간을 한눈에 파악하고, 클릭 한 번으로 응답할 수 있습니다.",
    "feature.auto.title": "자동 배정",
    "feature.auto.desc": "공정한 알고리즘이 가용 인원을 분석해 최적의 배치를 자동으로 생성합니다.",
    "feature.meeting.title": "회의 시간 찾기",
    "feature.meeting.desc": "모두가 가능한 시간대를 겹쳐 보며, 최적의 미팅 타임을 빠르게 찾아냅니다.",
    "feature.group.title": "그룹 & 프로젝트",
    "feature.group.desc": "팀별로 그룹을 만들고 프로젝트 단위로 일정을 체계적으로 관리하세요.",
    "feature.role.title": "역할 기반 관리",
    "feature.role.desc": "관리자와 멤버 역할을 분리해 권한을 명확히 나누고, 체계적으로 운영합니다.",
    "feature.stats.title": "실시간 현황 파악",
    "feature.stats.desc": "미응답자 추적과 응답률 확인으로 수집 상황을 실시간으로 모니터링합니다.",

    // Steps
    "steps.heading": "4단계면 충분합니다",
    "steps.subheading": "누구나 쉽게, 바로 시작할 수 있어요",
    "step.1.title": "그룹 생성",
    "step.1.desc": "프로젝트 그룹을 만들고 초대 링크로 팀원을 초대하세요.",
    "step.2.title": "프로젝트 개설",
    "step.2.desc": "일정 조율, 회의 시간 찾기, 장기 스케줄 중 목적에 맞게 선택합니다.",
    "step.3.title": "가용 시간 수집",
    "step.3.desc": "팀원들이 각자 가능한 시간을 그리드에서 직접 체크합니다.",
    "step.4.title": "자동 배정 & 공유",
    "step.4.desc": "최적의 결과를 자동 생성하고, 한 번에 공유하세요.",

    // Stats
    "stat.free.value": "무료",
    "stat.free.label": "가입 · 이용 모두 무료",
    "stat.fast.value": "30초",
    "stat.fast.label": "프로젝트 개설까지",
    "stat.unlimited.label": "그룹 · 프로젝트 무제한",

    // Final CTA
    "cta.heading": "지금 바로 시작하세요",
    "cta.subheading": "팀의 시간을 Gridit이 정리해 드립니다",

    // Footer
    "footer.tagline": "팀 스케줄링을 더 쉽게.",
    "footer.contact": "문의",
    "footer.rights": "All rights reserved.",
  },
  en: {
    // Nav
    "nav.start": "Get Started",

    // Hero
    "hero.badge": "Team scheduling, simplified",
    "hero.title.line1": "Complex team schedules,",
    "hero.title.line2": "solved with a single grid.",
    "hero.subtitle": "From collecting availability to automatic assignment — handle the entire coordination process in one place.",
    "hero.cta": "Start free",

    // Features section
    "features.heading": "Everything you need, in one place",
    "features.subheading": "Turn complex scheduling into a single, smooth flow",
    "feature.grid.title": "Intuitive time grid",
    "feature.grid.desc": "See availability at a glance on a grid and respond with a single click.",
    "feature.auto.title": "Automatic assignment",
    "feature.auto.desc": "A fair algorithm analyzes availability and generates the optimal allocation automatically.",
    "feature.meeting.title": "Find meeting times",
    "feature.meeting.desc": "Overlay everyone's availability to quickly spot the best time to meet.",
    "feature.group.title": "Groups & projects",
    "feature.group.desc": "Create groups for each team and organize schedules cleanly by project.",
    "feature.role.title": "Role-based control",
    "feature.role.desc": "Separate admin and member roles to keep permissions clear and operations smooth.",
    "feature.stats.title": "Real-time visibility",
    "feature.stats.desc": "Track non-respondents and monitor response rates as they come in.",

    // Steps
    "steps.heading": "Just 4 steps",
    "steps.subheading": "Anyone can get started in seconds",
    "step.1.title": "Create a group",
    "step.1.desc": "Make a project group and invite teammates with a shareable link.",
    "step.2.title": "Open a project",
    "step.2.desc": "Pick the right type: scheduling, meeting finder, or long-term roster.",
    "step.3.title": "Collect availability",
    "step.3.desc": "Teammates fill in the times they're free directly on the grid.",
    "step.4.title": "Auto-assign & share",
    "step.4.desc": "Generate the best result automatically and share it in one tap.",

    // Stats
    "stat.free.value": "Free",
    "stat.free.label": "Sign up & use, all free",
    "stat.fast.value": "30s",
    "stat.fast.label": "To launch a project",
    "stat.unlimited.label": "Unlimited groups & projects",

    // Final CTA
    "cta.heading": "Get started right now",
    "cta.subheading": "Let Gridit organize your team's time",

    // Footer
    "footer.tagline": "Team scheduling, simplified.",
    "footer.contact": "Contact",
    "footer.rights": "All rights reserved.",
  },
} as const;

export type TranslationKey = keyof (typeof translations)["ko"];
