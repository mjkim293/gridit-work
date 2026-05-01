import { useI18n } from "@/contexts/I18nContext";
import { Languages } from "lucide-react";

interface Props {
  className?: string;
}

const LanguageToggle = ({ className = "" }: Props) => {
  const { locale, setLocale } = useI18n();

  return (
    <div
      className={`inline-flex items-center gap-1 rounded-full border border-border bg-background/60 backdrop-blur px-1 py-0.5 text-[10px] font-semibold ${className}`}
      role="group"
      aria-label="Language"
    >
      <Languages className="h-3 w-3 text-muted-foreground ml-1.5 mr-0.5" aria-hidden />
      <button
        type="button"
        onClick={() => setLocale("ko")}
        className={`px-2 py-0.5 rounded-full transition-colors ${
          locale === "ko" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
        }`}
        aria-pressed={locale === "ko"}
      >
        KO
      </button>
      <button
        type="button"
        onClick={() => setLocale("en")}
        className={`px-2 py-0.5 rounded-full transition-colors ${
          locale === "en" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
        }`}
        aria-pressed={locale === "en"}
      >
        EN
      </button>
    </div>
  );
};

export default LanguageToggle;
