# 📱 Gridit 모바일 앱 빌드 가이드

이 프로젝트는 **Capacitor**로 iOS/Android 네이티브 앱 빌드 준비가 되어 있습니다.
Lovable 웹 프리뷰는 그대로 두고, 본인 컴퓨터에서 아래 절차를 따라 실제 디바이스 빌드를 만들 수 있어요.

---

## 0. 준비물

| 플랫폼 | 필요한 것 |
|--------|-----------|
| **iOS** | macOS + 최신 Xcode + Apple Developer 계정(스토어 배포 시) |
| **Android** | Android Studio (Mac/Windows/Linux 모두 가능) |

Node.js 18+ 와 npm/bun 도 필요합니다.

---

## 1. 프로젝트 내려받기

GitHub로 export(우상단 GitHub 버튼) 후 본인 PC에서:

```bash
git clone <your-repo>
cd <your-repo>
npm install
```

---

## 2. 네이티브 플랫폼 추가 (최초 1회)

```bash
# 둘 중 필요한 것만
npx cap add ios
npx cap add android

# 네이티브 의존성 업데이트
npx cap update ios
npx cap update android
```

---

## 3. 빌드 + 동기화

코드를 수정한 후:

```bash
npm run build      # dist/ 생성
npx cap sync       # dist/ 를 iOS/Android 프로젝트에 복사
```

> 💡 `git pull`로 코드 받은 직후에도 항상 `npx cap sync`를 실행하세요.

---

## 4. 실행

### iOS (macOS만)
```bash
npx cap run ios
# 또는 Xcode에서 직접 열기
npx cap open ios
```

### Android
```bash
npx cap run android
# 또는 Android Studio에서 직접 열기
npx cap open android
```

---

## 5. 핫리로드 모드 vs 배포 모드

`capacitor.config.ts`의 `server.url`이 Lovable 샌드박스를 가리키도록 설정되어 있어요.
이 상태에서는 **앱이 실제로는 Lovable 서버를 로드**하므로, 코드를 Lovable에서 수정하면 모바일 앱에서도 즉시 반영됩니다 (개발용).

### 스토어 배포 시 반드시 변경

`capacitor.config.ts`에서 `server` 블록을 **주석 처리**하거나 **삭제**한 뒤 다시 빌드하세요:

```ts
const config: CapacitorConfig = {
  appId: 'app.lovable.39f6611f79824f058b41c492f5a84eca',
  appName: 'gridit-work',
  webDir: 'dist',
  // server: { ... }  ← 주석 처리
};
```

그 후:

```bash
npm run build
npx cap sync
```

이러면 앱에 `dist/` 가 번들되어 오프라인에서도 실행됩니다.

---

## 6. 앱 아이콘 / 스플래시

[`@capacitor/assets`](https://github.com/ionic-team/capacitor-assets)로 한 번에 생성 가능:

```bash
npm install -D @capacitor/assets
mkdir assets
# assets/icon.png (1024x1024) 와 assets/splash.png (2732x2732) 준비 후
npx capacitor-assets generate
```

---

## 7. Google 로그인 (네이티브에서 추가 설정 필요)

현재 OAuth 리디렉션은 웹 기준입니다. 네이티브에서 Google Sign-In을 쓰려면:
- iOS: GoogleService-Info.plist + URL scheme 등록
- Android: SHA-1 fingerprint를 Google Cloud Console에 추가

자세한 건 Supabase + Capacitor OAuth 가이드를 참고하세요.

---

## 자주 묻는 질문

**Q. Lovable에서 코드 바꾸면 앱에도 자동 반영되나요?**
- 개발 모드(`server.url` 활성): **네**, 앱 재시작만 하면 됩니다.
- 배포 모드: 다시 빌드(`npm run build && npx cap sync`)해야 합니다.

**Q. 꼭 Mac이 있어야 하나요?**
- Android만 만들면 Mac 필요 없습니다.
- iOS는 Xcode가 필수라 macOS 가 있어야 합니다.

**Q. PWA만 써도 되지 않나요?**
- 가능합니다. `/install` 페이지에서 홈 화면 추가를 안내하고 있어요.
- 단, 카메라/푸시 알림/스토어 배포가 필요하면 네이티브 앱이 유리합니다.

---

📖 더 자세한 내용: [Lovable Mobile 블로그 포스트](https://lovable.dev/blog/2025-08-21-the-complete-guide-to-building-mobile-apps-with-lovable)
