## Step 1: 모바일 웹 최적화 + /install 안내

전체 흐름은 기능 변경 없이, **모바일에서의 사용감**만 끌어올리는 것이 목표입니다. 데스크톱 레이아웃은 건드리지 않습니다.

---

### 1. 전역 기반 다지기

- `index.html`
  - viewport 메타에 `viewport-fit=cover` 추가 (iOS 노치/홈 인디케이터 영역 활용)
  - `format-detection` (전화번호 자동 링크 끔), `mobile-web-app-capable` 추가
  - 상태바 색상 `theme-color`를 라이트/다크 모두 대응
- `src/index.css`
  - safe-area inset 유틸리티 추가 (`pt-safe`, `pb-safe`, `px-safe`)
  - body에 `overscroll-behavior-y: none` (당겨서 새로고침 방해 방지)
  - 입력창 `font-size: 16px` 보장 (iOS 자동 확대 방지)
  - 터치 하이라이트 제거 (`-webkit-tap-highlight-color: transparent`)
  - 모바일 한정 폰트/간격 미세조정

### 2. 대시보드 헤더 모바일 압축

현재 모바일에서 헤더 우측이 비좁고, 그룹별 액션 버튼 6개(초대·가입요청·멤버관리·프로젝트추가·일정·탈퇴)가 줄바꿈되어 지저분합니다.

- `src/pages/Dashboard.tsx`
  - **헤더 우측**: 모바일에서 `이름·로그아웃·테마`를 우측 상단 햄버거(드롭다운) 메뉴로 통합. 모바일 헤더에는 로고 + "+그룹/참가" 핵심만 노출
  - **그룹 액션 바**: 모바일에서는 핵심 1~2개(`프로젝트 추가`)만 노출, 나머지는 `⋯ 더보기` DropdownMenu로 통합
  - 검색창은 모바일에서 헤더 아래 한 줄로 별도 배치(전폭)

### 3. 다이얼로그 → 모바일 바텀시트 패턴

작은 화면에서 Dialog가 가운데 떠서 잘리거나 스크롤이 어색한 문제 해결.

- 신규 `src/components/ui/responsive-dialog.tsx` 컴포넌트
  - `useIsMobile()` 훅 기반, 모바일에서는 Sheet(side="bottom") + 손잡이(grip) 표시, 데스크톱에서는 기존 Dialog 그대로
- 적용 대상 (사용 빈도 높은 순):
  - `AddTimeSlotsDialog`, `CreateProjectDialog`, `CreateGroupDialog`,
  - `JoinGroupDialog`, `ManageMembersDialog`, `GroupEventsDialog`
- 기존 호출부는 동일 인터페이스 유지(props 그대로)

### 4. 응답 입력(AvailabilityGrid) 모바일 개선

핵심 사용 흐름이라 가장 신경 씁니다.

- `src/components/AvailabilityGrid.tsx`
  - 셀 최소 높이 44px, 한 손 엄지로 누르기 쉬운 간격
  - 모바일에서 주(week) 네비게이션을 화면 하단 sticky 바로(이전/다음·오늘) → 한 손 조작
  - 상태 토글(가능/선호/불가)이 셀 하단 바닥에 sticky로 떠 있게(현재 선택 중인 셀 미리보기 포함)
  - 가로 스크롤 필요 시 첫 컬럼(시간) 고정
  - 글자 크기 11px → 12.5px로 약간 상향, 다크모드 대비 보강

### 5. 카드/리스트 항목 터치 타겟 확보

- 프로젝트 카드의 작은 아이콘(별·색상·숨김·삭제)이 모바일에서 눌리기 어려움 → 최소 36px 영역 보장 + 간격 살짝 ↑
- 모달 내 닫기(X) 버튼 우측 상단 44px 보장

### 6. /install PWA 설치 안내 페이지

- 신규 `src/pages/Install.tsx`
  - 디바이스 자동 감지(iOS Safari / Android Chrome / 데스크톱)
  - 디바이스별 단계별 스크린샷 가이드(공유 → 홈 화면에 추가 / 메뉴 → 앱 설치)
  - Android의 `beforeinstallprompt` 이벤트가 있으면 "지금 설치" 버튼 노출
  - 이미 설치된 경우(`display-mode: standalone`) 감지해 안내 문구 변경
  - 다크모드 대응, gridit 톤 유지
- `src/App.tsx`에 `/install` 라우트 추가
- 대시보드 우상단 더보기 메뉴에 "📲 홈 화면에 추가" 항목으로 진입

### 7. 스크롤·제스처 디테일

- sticky 헤더가 노치 영역까지 확장되도록 `pt-[env(safe-area-inset-top)]`
- 다이얼로그(Sheet) 하단에 `pb-[env(safe-area-inset-bottom)]`로 홈 인디케이터 가림 방지
- 모달이 열렸을 때 배경 스크롤 잠금 (Radix 기본이지만 iOS 백그라운드 바운스 추가 보강)

### 8. 검증

- 도입 후 Lovable 미리보기에서 360x800(Android), 390x844(iPhone 13), 414x896 뷰포트로 자동 점검
- 다크/라이트 양쪽 캡처 비교

---

## 기술 메모

- 새 라우트: `/install`
- 새 컴포넌트: `ResponsiveDialog`, `Install` 페이지
- 신규 의존성 없음 (기존 Sheet/Dialog/DropdownMenu/useIsMobile 재사용)
- service worker 추가 안 함 (Lovable 미리보기 충돌 방지). 매니페스트 기반 설치만
- 데스크톱 동작·디자인 변경 없음 (`useIsMobile()` 분기로 격리)

## 영향 범위

- 편집: `index.html`, `src/index.css`, `src/App.tsx`, `src/pages/Dashboard.tsx`,
  `src/components/AvailabilityGrid.tsx`,
  `AddTimeSlotsDialog.tsx`, `CreateProjectDialog.tsx`, `CreateGroupDialog.tsx`,
  `JoinGroupDialog.tsx`, `ManageMembersDialog.tsx`, `GroupEventsDialog.tsx`
- 신규: `src/components/ui/responsive-dialog.tsx`, `src/pages/Install.tsx`

## 비포함

- service worker / 오프라인 지원 (Step 2 PWA 본격 도입 시)
- Capacitor 네이티브 빌드 (Step 3)
- 추가 기능 변경 (스케줄 로직·DB 무변경)
