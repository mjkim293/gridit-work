import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";

interface RotateCodeButtonProps {
  /** "group" rotates invite_code via rotate_group_invite_code, "project" rotates share_code */
  kind: "group" | "project";
  /** group_id or project_id */
  targetId: string;
  /** Friendly name shown in the warning text */
  targetName?: string;
  onRotated?: (newCode: string) => void;
  size?: "sm" | "default";
  variant?: "outline" | "ghost" | "default";
  className?: string;
  label?: string;
}

const RotateCodeButton = ({
  kind,
  targetId,
  targetName,
  onRotated,
  size = "sm",
  variant = "ghost",
  className,
  label = "재발급",
}: RotateCodeButtonProps) => {
  const [loading, setLoading] = useState(false);

  const handleRotate = async () => {
    setLoading(true);
    const fnName =
      kind === "group" ? "rotate_group_invite_code" : "rotate_project_share_code";
    const arg =
      kind === "group" ? { _group_id: targetId } : { _project_id: targetId };

    const { data, error } = await supabase.rpc(fnName as any, arg as any);
    setLoading(false);

    if (error) {
      toast({
        title: "재발급 실패",
        description: error.message,
        variant: "destructive",
      });
      return;
    }

    toast({
      title: "코드가 재발급되었습니다",
      description: "기존 코드는 더 이상 사용할 수 없습니다.",
    });
    onRotated?.(data as string);
  };

  const codeKindLabel = kind === "group" ? "초대 코드" : "공유 코드";

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          size={size}
          variant={variant}
          className={className}
          disabled={loading}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          {label && <span className="ml-1">{label}</span>}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{codeKindLabel}를 재발급하시겠어요?</AlertDialogTitle>
          <AlertDialogDescription>
            {targetName && (
              <span className="font-medium text-foreground">{targetName}</span>
            )}
            {targetName ? "의 " : ""}
            기존 {codeKindLabel}는 즉시 무효화되며, 해당 코드를 가진 사람은 더 이상
            사용할 수 없습니다. 새 코드를 다시 공유해야 합니다.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>취소</AlertDialogCancel>
          <AlertDialogAction onClick={handleRotate}>재발급</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

export default RotateCodeButton;
