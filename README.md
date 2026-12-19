# Gridit

**흩어진 가능 시간을 모아, 공정한 배정표까지.**

Gridit은 그룹 구성원의 가능 시간을 수집하고, 관리자가 자동 배정과 수동 조정을 통해 일정을 확정할 수 있게 돕는 웹 애플리케이션입니다. 엑셀에 이름을 일일이 적고 눈으로 비교하던 일정 조율 과정을 하나의 흐름으로 정리합니다.

- **서비스**: [gridit.work](https://gridit.work)
- **주요 사용자**: 동아리, 학생 조직, 봉사단, 프로젝트 팀 등 반복적인 인원 배정이 필요한 그룹
- **지원 언어**: 한국어, 영어
- **개발**: [Lovable](https://lovable.dev)에서 제작

[English version](#gridit-english)

---

## 목차

- [핵심 기능](#핵심-기능)
- [사용 흐름](#사용-흐름)
- [기술 스택](#기술-스택)
- [로컬 개발](#로컬-개발)
- [프로젝트 구조](#프로젝트-구조)
- [환경 변수와 보안](#환경-변수와-보안)
- [모바일과 설치](#모바일과-설치)
- [배포와 동기화](#배포와-동기화)
- [저장소 공개 여부](#저장소-공개-여부)
- [저작권](#저작권)

## 핵심 기능

### 그룹과 프로젝트

- 그룹 생성, 초대 코드, 가입 요청 및 관리자 승인
- 그룹 안에 여러 프로젝트를 만들어 일정 분리
- 프로젝트별 참여 멤버, 장소 태그, 공개 설정 관리
- 그룹 일정과 개인 일정을 함께 확인

### 가능 시간 수집

- 날짜·시간 범위를 선택해 여러 시간대를 한 번에 등록
- 캘린더 격자에서 본인의 가능 시간을 직접 선택
- 가능한 시간이 전혀 없을 때 별도로 응답
- AI 자연어 입력으로 날짜와 시간 후보 생성
- 프로젝트 공유 링크를 통한 일정 확인과 응답

### 자동 배정과 편집

- 가능한 시간이 적은 멤버를 우선하는 희소성 기반 추천
- 멤버별 배정량을 비교하는 공정성 기반 추천
- 동점 상황을 바꿔 보는 무작위 재배정
- 같은 그룹의 다른 프로젝트와 중복 배정 감지
- 자동 배정 후 관리자가 직접 수정하고 확정
- 확정 후에도 배정과 개인별 메모 수정 가능
- 장기 프로젝트의 주간 반복 패턴과 간트 차트 보기

### 진행 상황과 인사이트

- 프로젝트별 응답 진행률 표시
- 미응답 멤버 확인
- 관리자 전용 멤버별 누적 배정 시간 통계
- 관리자 전용 낮은 응답률 멤버 확인
- 멤버별 응답 현황을 이름순 또는 가용 시간이 적은 순으로 정렬

### 결과 공유와 협업

- 배정 결과를 텍스트 또는 PNG로 내보내기
- 지원 브라우저에서 Web Share API로 공유
- Google 캘린더 추가 및 ICS 내보내기
- 배정 교환 요청과 관리자 승인 흐름
- 배정 변경 이력 확인

### 사용성

- 한국어·영어 전환
- 라이트·다크·시스템 테마
- 모바일 하단 시트와 안전 영역 대응
- 홈 화면 추가를 위한 설치 안내 페이지
- 접근성을 고려한 키보드 및 터치 조작

## 사용 흐름

```text
그룹 생성 및 멤버 초대
        ↓
프로젝트 생성 및 시간대 등록
        ↓
멤버별 가능 시간 응답
        ↓
응답률·중복 일정 확인
        ↓
자동 배정 → 미리보기 → 수동 조정
        ↓
배정 확정 및 결과 공유
```

## 기술 스택

| 영역 | 기술 |
| --- | --- |
| Frontend | React 18, TypeScript, Vite |
| UI | Tailwind CSS, shadcn/ui, Radix UI, Lucide |
| Routing | React Router |
| Server state | TanStack Query |
| Backend | Lovable Cloud — Auth, PostgreSQL, Row Level Security, Edge Functions |
| AI | Lovable AI Gateway |
| Charts | Recharts |
| Export | html2canvas, Web Share API, ICS |
| Mobile | PWA manifest, Capacitor |
| Test | Vitest, Testing Library |

## 로컬 개발

### 준비물

- Node.js 20 이상 권장
- npm 또는 Bun
- 실제 데이터와 로그인을 사용하려면 Lovable Cloud 연결 설정

### 설치와 실행

```bash
git clone <this-repository-url>
cd <repository-name>
npm install
npm run dev
```

Vite가 출력하는 로컬 주소에서 개발 서버를 확인할 수 있습니다.

### 주요 명령어

```bash
npm run dev       # 개발 서버
npm run build     # 프로덕션 빌드
npm run preview   # 빌드 결과 미리보기
npm run lint      # ESLint 검사
npm test          # Vitest 테스트 실행
```

> 로그인·그룹·일정 등 클라우드 기능은 환경 변수가 연결되지 않은 로컬 환경에서 정상 동작하지 않을 수 있습니다.

## 프로젝트 구조

```text
src/
├── pages/                 # 랜딩, 로그인, 대시보드, 초대·공유, 설치 페이지
├── components/            # 가용성 격자, 배정 마법사, 캘린더, 통계 등
├── contexts/              # 인증, 테마, 다국어 상태
├── hooks/                 # 공통 React 훅
├── lib/                   # 공통 유틸리티
├── integrations/supabase/ # 생성된 Lovable Cloud 클라이언트와 타입
└── test/                  # 프런트엔드 테스트

supabase/
├── functions/             # 서버리스 함수
└── migrations/            # 데이터 구조, 접근 정책, 함수 변경 이력

public/                    # 아이콘과 PWA manifest
capacitor.config.ts        # 네이티브 앱 빌드 설정
MOBILE_APP.md              # iOS·Android 로컬 빌드 가이드
```

### 주요 경로

| 경로 | 설명 |
| --- | --- |
| `/` | 서비스 소개 |
| `/login` | 로그인 |
| `/dashboard` | 로그인 후 대시보드 |
| `/invite/:code` | 그룹 초대 |
| `/p/:shareCode` | 프로젝트 공유 |
| `/install` | 홈 화면 추가 안내 |

## 환경 변수와 보안

클라이언트는 Lovable Cloud가 제공하는 연결 값을 사용합니다. 실제 값은 공개 문서에 적지 않으며, 로컬·배포 환경에서 안전하게 주입해야 합니다.

```text
VITE_SUPABASE_URL
VITE_SUPABASE_PUBLISHABLE_KEY
VITE_SUPABASE_PROJECT_ID
```

- 서비스 역할 키나 데이터베이스 비밀번호 같은 비밀 값을 브라우저 코드나 `VITE_` 변수에 넣지 않습니다.
- 데이터 접근은 Row Level Security와 서버 측 함수로 제한합니다.
- 공유 링크 전용 조회는 제한된 함수를 통해 처리합니다.
- 새로운 비밀 값을 발견하면 즉시 폐기·교체하고 Git 이력도 정리해야 합니다.
- 보안 점검 결과가 없다는 이유만으로 안전을 보장하지 않습니다.

## 모바일과 설치

- `/install`에서 iOS, Android, 데스크톱별 홈 화면 추가 방법을 안내합니다.
- 현재 PWA는 manifest 중심으로 구성되어 있으며, 오프라인 모드를 제공하지 않습니다.
- Capacitor 설정은 포함되어 있지만, 이 저장소의 설정만으로 App Store나 Play Store 배포가 완료되는 것은 아닙니다.
- 네이티브 빌드는 로컬의 Xcode 또는 Android Studio가 필요하며, 스토어 배포 전 개발용 서버 주소를 제거해야 합니다.

자세한 절차는 [MOBILE_APP.md](./MOBILE_APP.md)를 참고하세요.

## 배포와 동기화

- Lovable에서 사이트를 게시하면 웹 애플리케이션이 배포됩니다.
- GitHub 저장소 연결과 사이트 공개는 서로 다른 작업입니다.
- 코드가 동기화되어도 실제 계정, 일정, 그룹 데이터는 GitHub에 복제되지 않습니다.
- Lovable Cloud의 데이터 구조 변경은 코드 push만으로 적용되지 않으며, 별도로 적용해야 합니다.

## 저장소 공개 여부

### 현재 권장: **비공개 유지**

공개 저장소는 포트폴리오, 외부 피드백, 협업에 유용하지만 지금은 다음 준비가 먼저 필요합니다.

1. **연결 설정 점검**: 현재 `.env`가 Git 추적 대상이므로 내용과 과거 이력을 먼저 확인해야 합니다.
2. **비밀 정보 점검**: 코드, 설정, 마이그레이션, 문서와 Git 이력에 키·토큰·개인정보가 없는지 확인해야 합니다.
3. **라이선스 결정**: 현재 오픈소스 라이선스 파일이 없어 다른 사람의 수정·재사용·배포 조건이 명확하지 않습니다.
4. **운영 구조 공개**: 서비스의 데이터 구조와 접근 정책 변경 이력까지 공개되므로, 운영 중인 서비스에 맞는 보안 검토가 필요합니다.

공개 전환은 실제 사용자 데이터를 공개하는 것과 다릅니다. 다만 공개된 코드와 이력은 되돌리기 어려우므로, 위 점검을 마친 뒤 포트폴리오 또는 오픈소스 협업이 목적일 때 전환하는 편이 좋습니다.

## 저작권

© 2026 Minji Kim. All rights reserved.

현재 별도의 오픈소스 라이선스는 추가되어 있지 않습니다. 코드 재사용이나 외부 기여를 허용하려면 목적에 맞는 라이선스를 별도로 선택해야 합니다.

---

<a id="gridit-english"></a>

# Gridit — English

**Collect everyone's availability. Build a fair assignment schedule.**

Gridit is a web application that helps groups gather member availability, generate assignment suggestions, and refine the final schedule. It replaces manually comparing names across spreadsheets with one coordinated workflow.

- **Live service**: [gridit.work](https://gridit.work)
- **Built for**: Clubs, student organizations, volunteer groups, and project teams with recurring staffing needs
- **Languages**: Korean and English
- **Developed with**: [Lovable](https://lovable.dev)

## Key features

### Groups and projects

- Group creation, invite codes, join requests, and admin approval
- Multiple projects within each group
- Project membership, location tags, and visibility settings
- Group events alongside personal schedules

### Availability collection

- Bulk date and time-range entry
- Direct selection on a calendar grid
- An explicit “no availability” response
- Natural-language time-slot suggestions powered by AI
- Project sharing links for schedule access and responses

### Assignment and editing

- Scarcity-based recommendations that prioritize members with fewer options
- Fairness-based recommendations using each member's assignment load
- Randomized tie-breaking and reshuffling
- Conflict detection across projects in the same group
- Manual editing before and after schedule confirmation
- Per-member notes and weekly patterns for long-term projects
- Gantt-style views for long-term assignments

### Progress and insights

- Per-project response progress
- Non-respondent lists
- Admin-only cumulative assignment statistics
- Admin-only low-response indicators
- Member response summaries sorted by name or availability

### Sharing and collaboration

- Text and PNG export
- Native sharing through the Web Share API where supported
- Google Calendar links and ICS export
- Assignment swap requests with an approval flow
- Assignment change history

### User experience

- Korean and English interface
- Light, dark, and system themes
- Mobile bottom sheets and safe-area support
- An installation guide for adding Gridit to the home screen

## Workflow

```text
Create a group and invite members
        ↓
Create a project and add time slots
        ↓
Members submit their availability
        ↓
Review responses and scheduling conflicts
        ↓
Auto-assign → Preview → Edit manually
        ↓
Confirm and share the schedule
```

## Tech stack

| Area | Technology |
| --- | --- |
| Frontend | React 18, TypeScript, Vite |
| UI | Tailwind CSS, shadcn/ui, Radix UI, Lucide |
| Routing | React Router |
| Server state | TanStack Query |
| Backend | Lovable Cloud — Auth, PostgreSQL, Row Level Security, Edge Functions |
| AI | Lovable AI Gateway |
| Charts | Recharts |
| Export | html2canvas, Web Share API, ICS |
| Mobile | PWA manifest, Capacitor |
| Tests | Vitest, Testing Library |

## Local development

### Prerequisites

- Node.js 20 or later recommended
- npm or Bun
- Lovable Cloud connection settings for live data and authentication

### Install and run

```bash
git clone <this-repository-url>
cd <repository-name>
npm install
npm run dev
```

Open the local address printed by Vite.

### Commands

```bash
npm run dev       # Start the development server
npm run build     # Create a production build
npm run preview   # Preview the production build
npm run lint      # Run ESLint
npm test          # Run Vitest
```

> Authentication, groups, schedules, and other cloud-backed features require valid environment settings.

## Project structure

```text
src/
├── pages/                 # Landing, login, dashboard, invite/share, install
├── components/            # Availability, assignment, calendar, insights, etc.
├── contexts/              # Auth, theme, and internationalization
├── hooks/                 # Shared React hooks
├── lib/                   # Shared utilities
├── integrations/supabase/ # Generated Lovable Cloud client and types
└── test/                  # Frontend tests

supabase/
├── functions/             # Serverless functions
└── migrations/            # Schema, access policy, and function history

public/                    # Icons and PWA manifest
capacitor.config.ts        # Native app build configuration
MOBILE_APP.md              # Local iOS and Android build guide
```

### Main routes

| Route | Purpose |
| --- | --- |
| `/` | Product landing page |
| `/login` | Sign in |
| `/dashboard` | Signed-in dashboard |
| `/invite/:code` | Group invitation |
| `/p/:shareCode` | Shared project |
| `/install` | Home-screen installation guide |

## Environment and security

The client uses connection values provided by Lovable Cloud. Do not publish real values in documentation; inject them safely in local and deployment environments.

```text
VITE_SUPABASE_URL
VITE_SUPABASE_PUBLISHABLE_KEY
VITE_SUPABASE_PROJECT_ID
```

- Never place service-role keys, database passwords, or other secrets in browser code or `VITE_` variables.
- Row Level Security and server-side functions restrict data access.
- Dedicated, limited functions handle shared-link lookups.
- Rotate exposed secrets immediately and remove them from Git history.
- Passing a security scan alone does not guarantee that the application is secure.

## Mobile and installation

- `/install` provides instructions for iOS, Android, and desktop.
- The current PWA setup is manifest-based and does not provide an offline mode.
- Capacitor configuration is included, but it does not by itself complete an App Store or Play Store release.
- Native builds require local Xcode or Android Studio tooling. Remove the development server address before store builds.

See [MOBILE_APP.md](./MOBILE_APP.md) for the full guide.

## Deployment and synchronization

- Publishing from Lovable deploys the web application.
- Connecting a GitHub repository and publishing the site are separate actions.
- Code synchronization does not copy user accounts, schedules, or group data into GitHub.
- Lovable Cloud schema changes are not applied by a code push alone and must be applied separately.

## Should this repository be public?

### Current recommendation: **Keep it private for now**

A public repository can help with a portfolio, outside feedback, and collaboration, but this project needs a few checks first:

1. **Connection settings**: `.env` is currently tracked by Git, so its contents and history need review.
2. **Sensitive information**: Check code, configuration, migrations, documentation, and Git history for keys, tokens, and personal data.
3. **Licensing**: No open-source license file is present, so reuse, modification, and redistribution terms are not defined.
4. **Operational exposure**: The public history would reveal schema and access-policy changes for a live service, so it deserves a dedicated security review.

Making the repository public does not publish the application's user data. However, public code and history are difficult to retract. A public release makes more sense after these checks, when the goal is a portfolio or open-source collaboration.

## Copyright

© 2026 Minji Kim. All rights reserved.

No separate open-source license has been added. Choose an appropriate license before permitting reuse or external contributions.
