import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ArrowLeft, Smartphone, Share, MoreVertical, Plus, Check, Download } from "lucide-react";
import griditLogo from "@/assets/gridit-logo.png";

type Device = "ios" | "android" | "desktop";

const detectDevice = (): Device => {
  if (typeof navigator === "undefined") return "desktop";
  const ua = navigator.userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return "ios";
  if (/android/.test(ua)) return "android";
  return "desktop";
};

const isStandalone = () =>
  typeof window !== "undefined" &&
  (window.matchMedia("(display-mode: standalone)").matches ||
    // iOS Safari
    (window.navigator as any).standalone === true);

const Install = () => {
  const navigate = useNavigate();
  const [device, setDevice] = useState<Device>("desktop");
  const [installed, setInstalled] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);

  useEffect(() => {
    setDevice(detectDevice());
    setInstalled(isStandalone());
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener("beforeinstallprompt", handler as any);
    return () => window.removeEventListener("beforeinstallprompt", handler as any);
  }, []);

  const promptInstall = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") setInstalled(true);
    setDeferredPrompt(null);
  };

  return (
    <div className="min-h-screen bg-background pt-safe pb-safe">
      <header className="border-b bg-card/80 backdrop-blur-md sticky top-0 z-40">
        <div className="container mx-auto flex items-center h-14 px-4 max-w-2xl">
          <button
            onClick={() => navigate(-1)}
            className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" /> 뒤로
          </button>
        </div>
      </header>

      <main className="container mx-auto px-4 py-6 max-w-2xl">
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-16 h-16 rounded-2xl overflow-hidden mb-3 shadow-elevated">
            <img src={griditLogo} alt="Gridit" className="w-full h-full object-cover scale-[1.25]" />
          </div>
          <h1 className="text-2xl font-bold mb-1">홈 화면에 추가</h1>
          <p className="text-sm text-muted-foreground">
            Gridit을 앱처럼 한 번에 열어보세요. 데이터 사용량도 줄어들어요.
          </p>
        </div>

        {installed && (
          <Card className="p-4 mb-4 border-primary/30 bg-primary/5">
            <div className="flex items-center gap-2 text-primary">
              <Check className="h-5 w-5" />
              <p className="text-sm font-medium">이미 앱처럼 설치되어 있어요!</p>
            </div>
          </Card>
        )}

        {device === "android" && deferredPrompt && (
          <Button
            onClick={promptInstall}
            size="lg"
            className="w-full mb-4 gap-2 min-h-touch"
          >
            <Download className="h-4 w-4" /> 지금 설치하기
          </Button>
        )}

        {/* iOS */}
        {device === "ios" && (
          <Card className="p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Smartphone className="h-4 w-4 text-primary" /> iPhone / iPad (Safari)
            </div>
            <Step
              n={1}
              icon={<Share className="h-4 w-4" />}
              title="하단의 공유 버튼을 누르세요"
              desc="Safari 화면 아래쪽 가운데에 있는 사각형+화살표 아이콘이에요."
            />
            <Step
              n={2}
              icon={<Plus className="h-4 w-4" />}
              title="“홈 화면에 추가”를 선택"
              desc="공유 메뉴를 아래로 스크롤하면 보입니다."
            />
            <Step
              n={3}
              icon={<Check className="h-4 w-4" />}
              title="우측 상단 “추가”를 누르면 끝!"
              desc="이제 홈 화면 아이콘에서 바로 열 수 있어요."
            />
            <p className="text-xs text-muted-foreground border-t pt-3">
              ※ Chrome/Firefox 등 다른 브라우저로는 설치되지 않아요. 반드시 <b>Safari</b>로 열어주세요.
            </p>
          </Card>
        )}

        {/* Android */}
        {device === "android" && (
          <Card className="p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Smartphone className="h-4 w-4 text-primary" /> Android (Chrome / Samsung Internet)
            </div>
            <Step
              n={1}
              icon={<MoreVertical className="h-4 w-4" />}
              title="우측 상단 ⋮ 메뉴를 누르세요"
              desc="Chrome은 점 세 개, Samsung Internet은 = 메뉴예요."
            />
            <Step
              n={2}
              icon={<Download className="h-4 w-4" />}
              title="“앱 설치” 또는 “홈 화면에 추가”"
              desc="브라우저에 따라 표현이 조금 달라요."
            />
            <Step
              n={3}
              icon={<Check className="h-4 w-4" />}
              title="설치를 누르면 완료!"
              desc="홈 화면에 Gridit 아이콘이 생깁니다."
            />
          </Card>
        )}

        {/* Desktop */}
        {device === "desktop" && (
          <Card className="p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Smartphone className="h-4 w-4 text-primary" /> 데스크톱
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Chrome / Edge에서는 주소창 우측의 <b>설치</b> 아이콘을 누르면 데스크톱 앱처럼 사용할 수 있어요.
              모바일에서 이 페이지를 열면 단계별 안내가 표시됩니다.
            </p>
          </Card>
        )}

        <p className="text-center text-xs text-muted-foreground mt-6 leading-relaxed">
          홈 화면에 추가해도 일반 웹사이트처럼 항상 최신 버전이 자동으로 열립니다.
        </p>
      </main>
    </div>
  );
};

const Step = ({
  n,
  icon,
  title,
  desc,
}: {
  n: number;
  icon: React.ReactNode;
  title: string;
  desc: string;
}) => (
  <div className="flex gap-3">
    <div className="shrink-0 w-7 h-7 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xs font-bold">
      {n}
    </div>
    <div className="flex-1 min-w-0">
      <div className="flex items-center gap-1.5 text-sm font-medium text-foreground">
        {icon} {title}
      </div>
      <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{desc}</p>
    </div>
  </div>
);

export default Install;
