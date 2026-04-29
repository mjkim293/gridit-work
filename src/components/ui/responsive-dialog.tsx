import * as React from "react";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogTrigger,
  DialogClose,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
  SheetTrigger,
  SheetClose,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

/**
 * 모바일에서는 하단 시트, 데스크톱에서는 중앙 다이얼로그.
 * 기존 Dialog API와 호환되도록 만든 래퍼.
 */
interface ResponsiveDialogProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: React.ReactNode;
}

export const ResponsiveDialog = ({ open, onOpenChange, children }: ResponsiveDialogProps) => {
  const isMobile = useIsMobile();
  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        {children}
      </Sheet>
    );
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {children}
    </Dialog>
  );
};

export const ResponsiveDialogTrigger = React.forwardRef<
  HTMLButtonElement,
  React.ComponentProps<typeof DialogTrigger>
>((props, ref) => {
  const isMobile = useIsMobile();
  const Comp: any = isMobile ? SheetTrigger : DialogTrigger;
  return <Comp ref={ref} {...props} />;
});
ResponsiveDialogTrigger.displayName = "ResponsiveDialogTrigger";

interface ContentProps extends React.HTMLAttributes<HTMLDivElement> {
  className?: string;
  children?: React.ReactNode;
  /** Sheet 측면 (모바일 전용). 기본 bottom */
  side?: "top" | "bottom" | "left" | "right";
}

export const ResponsiveDialogContent = React.forwardRef<HTMLDivElement, ContentProps>(
  ({ className, children, side = "bottom", ...props }, ref) => {
    const isMobile = useIsMobile();
    if (isMobile) {
      return (
        <SheetContent
          ref={ref as any}
          side={side}
          className={cn(
            "max-h-[92svh] overflow-y-auto rounded-t-2xl px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+1rem)]",
            className,
          )}
          {...props}
        >
          {/* 손잡이 */}
          <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-muted-foreground/30" aria-hidden />
          {children}
        </SheetContent>
      );
    }
    return (
      <DialogContent ref={ref as any} className={className} {...props}>
        {children}
      </DialogContent>
    );
  },
);
ResponsiveDialogContent.displayName = "ResponsiveDialogContent";

export const ResponsiveDialogHeader = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => {
  const isMobile = useIsMobile();
  const Comp: any = isMobile ? SheetHeader : DialogHeader;
  return <Comp className={cn(isMobile ? "text-left" : "", className)} {...props} />;
};

export const ResponsiveDialogTitle = React.forwardRef<
  HTMLHeadingElement,
  React.HTMLAttributes<HTMLHeadingElement>
>((props, ref) => {
  const isMobile = useIsMobile();
  const Comp: any = isMobile ? SheetTitle : DialogTitle;
  return <Comp ref={ref} {...props} />;
});
ResponsiveDialogTitle.displayName = "ResponsiveDialogTitle";

export const ResponsiveDialogDescription = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>((props, ref) => {
  const isMobile = useIsMobile();
  const Comp: any = isMobile ? SheetDescription : DialogDescription;
  return <Comp ref={ref} {...props} />;
});
ResponsiveDialogDescription.displayName = "ResponsiveDialogDescription";

export const ResponsiveDialogFooter = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => {
  const isMobile = useIsMobile();
  const Comp: any = isMobile ? SheetFooter : DialogFooter;
  return <Comp className={className} {...props} />;
};

export const ResponsiveDialogClose = SheetClose; // both expose same Radix Close primitive
