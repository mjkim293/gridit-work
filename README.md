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



## Copyright

© 2026 Minji Kim. All rights reserved.

No separate open-source license has been added. Choose an appropriate license before permitting reuse or external contributions.
