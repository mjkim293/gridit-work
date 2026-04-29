import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.lovable.39f6611f79824f058b41c492f5a84eca',
  appName: 'gridit-work',
  webDir: 'dist',
  server: {
    // 핫리로드: Lovable 샌드박스 프리뷰를 직접 로드 (개발 시 편리)
    // 실제 스토어 빌드 시에는 server 블록을 주석 처리하거나 제거하세요.
    url: 'https://39f6611f-7982-4f05-8b41-c492f5a84eca.lovableproject.com?forceHideBadge=true',
    cleartext: true,
  },
  ios: {
    contentInset: 'always',
  },
  android: {
    backgroundColor: '#0f1f2a',
  },
};

export default config;
