import { useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import { ko } from "date-fns/locale";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card";
import { CalendarCheck, Clock3 } from "lucide-react";
import type { SlotInfo, AvailEntry } from "@/lib/autoAssign";

interface MemberAvailabilityPopoverProps {
  userId: string;
  displayName: string;
  slots: SlotInfo[];
  availability: AvailEntry[];
  usePreference?: boolean;
  useUnavailable?: boolean;
  className?: string;
  children?: React.ReactNode;
}

/**
 * 멤버 이름을 클릭하면 그 사람이 신청한 (가능/선호) 슬롯 목록과 총 횟수를 보여주는 팝오버.
 */
const MemberAvailabilityPopover = ({
  userId,
  displayName,
  slots,
  availability,
  usePreference = false,
  useUnavailable = false,
  className,
  children,
}: MemberAvailabilityPopoverProps) => {
  const slotMap = useMemo(() => {
    const m = new Map<string, SlotInfo>();
    slots.forEach((s) => m.set(s.id, s));
    return m;
  }, [slots]);

  const userSlots = useMemo(() => {
    const entries = availability.filter((a) => {
      if (a.user_id !== userId) return false;
      // "불가"는 신청이 아님
      if (a.status === "불가") return false;
      return true;
    });
    const list = entries
      .map((a) => ({ slot: slotMap.get(a.time_slot_id), status: a.status }))
      .filter((x): x is { slot: SlotInfo; status: string } => !!x.slot);
    list.sort((a, b) => {
      if (a.slot.date !== b.slot.date) return a.slot.date.localeCompare(b.slot.date);
      return a.slot.start_time.localeCompare(b.slot.start_time);
    });
    return list;
  }, [availability, userId, slotMap]);

  const groupedByDate = useMemo(() => {
    const groups: { date: string; items: { slot: SlotInfo; status: string }[] }[] = [];
    const map = new Map<string, { slot: SlotInfo; status: string }[]>();
    userSlots.forEach((entry) => {
      const arr = map.get(entry.slot.date) ?? [];
      arr.push(entry);
      map.set(entry.slot.date, arr);
    });
    Array.from(map.keys())
      .sort((a, b) => a.localeCompare(b))
      .forEach((date) => groups.push({ date, items: map.get(date)! }));
    return groups;
  }, [userSlots]);

  const totalCount = userSlots.length;
  const preferCount = userSlots.filter((x) => x.status === "선호").length;

  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={
            className ??
            "underline-offset-2 hover:underline cursor-pointer"
          }
          onClick={(e) => e.stopPropagation()}
          onMouseLeave={() => setOpen(false)}
        >
          {children ?? displayName}
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="w-[20rem] p-0 rounded-lg border-border shadow-elevated"
        align="start"
        sideOffset={8}
        onClick={(e) => e.stopPropagation()}
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <div className="px-4 py-3 border-b border-border bg-muted/25">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-foreground truncate">
              {displayName}
            </span>
            <span className="text-xs text-muted-foreground shrink-0 whitespace-nowrap">
              총 <span className="font-semibold text-primary">{totalCount}</span>회 신청
              {usePreference && preferCount > 0 && (
                <span className="ml-1 text-primary/70">(선호 {preferCount})</span>
              )}
            </span>
          </div>
        </div>
        <div className="max-h-[26rem] overflow-y-auto px-3 py-3">
          {groupedByDate.length === 0 ? (
            <div className="px-3 py-8 text-center text-xs text-muted-foreground">
              신청한 일정이 없습니다
            </div>
          ) : (
            <ul className="space-y-3">
              {groupedByDate.map(({ date, items }) => (
                <li key={date} className="rounded-lg border border-border bg-card px-3 py-3 shadow-sm">
                  <div className="flex items-center gap-1.5 mb-2">
                    <CalendarCheck className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    <span className="text-sm font-semibold text-foreground">
                      {format(parseISO(date), "M/d (E)", { locale: ko })}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      · {items.length}건
                    </span>
                  </div>
                  <ul className="flex flex-wrap gap-2">
                    {items.map(({ slot, status }) => (
                      <li
                        key={slot.id}
                        className="inline-flex items-center gap-1.5 rounded-md bg-muted/65 px-2.5 py-1.5 text-xs text-foreground"
                      >
                        <Clock3 className="h-3 w-3 text-muted-foreground shrink-0" />
                        <span className="font-medium text-foreground/90">
                          {slot.start_time.slice(0, 5)}–{slot.end_time.slice(0, 5)}
                        </span>
                        {usePreference && status === "선호" && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-primary/12 text-primary font-medium shrink-0 border border-primary/15">
                            선호
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
};

export default MemberAvailabilityPopover;
