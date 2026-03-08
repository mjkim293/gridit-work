import { useMemo } from "react";

interface TimeSlotGridProps {
  members: string[];
  autoScheduled: boolean;
}

interface Slot {
  day: string;
  time: string;
  available: string[];
}

const generateMockData = (members: string[]): Slot[] => {
  const days = ["3/21 (금)", "3/22 (토)", "3/24 (월)", "3/25 (화)", "3/28 (금)"];
  const times = ["13:00-14:00", "14:00-15:00", "15:00-16:00", "16:00-17:00"];

  const slots: Slot[] = [];
  days.forEach((day, di) => {
    times.forEach((time, ti) => {
      const available = members.filter((_, mi) => {
        const hash = (di * 7 + ti * 13 + mi * 3) % 5;
        return hash < 2;
      });
      slots.push({ day, time, available });
    });
  });
  return slots;
};

const autoAssign = (slots: Slot[], members: string[]): Map<string, string> => {
  const assignments = new Map<string, string>();
  const memberCounts: Record<string, number> = {};
  members.forEach((m) => (memberCounts[m] = 0));

  const sortedSlots = [...slots]
    .filter((s) => s.available.length > 0)
    .sort((a, b) => a.available.length - b.available.length);

  for (const slot of sortedSlots) {
    const key = `${slot.day}|${slot.time}`;
    const candidate = slot.available
      .filter((m) => members.includes(m))
      .sort((a, b) => (memberCounts[a] || 0) - (memberCounts[b] || 0))[0];

    if (candidate) {
      assignments.set(key, candidate);
      memberCounts[candidate] = (memberCounts[candidate] || 0) + 1;
    }
  }
  return assignments;
};

const TimeSlotGrid = ({ members, autoScheduled }: TimeSlotGridProps) => {
  const slots = useMemo(() => generateMockData(members), [members]);

  const days = [...new Set(slots.map((s) => s.day))];
  const times = [...new Set(slots.map((s) => s.time))];

  const assignments = useMemo(() => {
    if (!autoScheduled) return new Map<string, string>();
    return autoAssign(slots, members);
  }, [autoScheduled, slots, members]);

  const getSlot = (day: string, time: string) =>
    slots.find((s) => s.day === day && s.time === time);

  return (
    <div className="glass-elevated rounded-2xl overflow-x-auto glass-shine">
      <div className="p-4 relative z-10">
        <div className="grid gap-1.5" style={{ gridTemplateColumns: `100px repeat(${days.length}, minmax(120px, 1fr))` }}>
          {/* Header */}
          <div />
          {days.map((d) => (
            <div key={d} className="text-center text-xs font-semibold text-foreground py-2 px-1">
              {d}
            </div>
          ))}

          {/* Rows */}
          {times.map((time) => (
            <>
              <div
                key={`label-${time}`}
                className="text-xs text-muted-foreground flex items-start justify-end pr-3 pt-2 font-medium"
              >
                {time}
              </div>
              {days.map((day) => {
                const slot = getSlot(day, time);
                const people = slot?.available || [];
                const key = `${day}|${time}`;
                const assigned = assignments.get(key);

                return (
                  <div
                    key={`${day}-${time}`}
                    className={`rounded-xl p-2 min-h-[56px] text-xs transition-all duration-200 ${
                      autoScheduled && assigned
                        ? "bg-primary/12 border border-primary/25"
                        : people.length > 0
                        ? "glass-subtle"
                        : "bg-muted/15 border border-transparent"
                    }`}
                  >
                    {autoScheduled && assigned ? (
                      <div className="flex items-center gap-1">
                        <span className="inline-block px-2 py-1 rounded-lg bg-primary text-primary-foreground text-[11px] font-semibold shadow-sm">
                          ✓ {assigned}
                        </span>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {people.map((n) => (
                          <span
                            key={n}
                            className="inline-block px-1.5 py-0.5 rounded-lg bg-primary/8 text-primary text-[10px] font-medium"
                          >
                            {n}
                          </span>
                        ))}
                        {people.length === 0 && (
                          <span className="text-muted-foreground/40 text-[10px]">비어있음</span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </>
          ))}
        </div>
      </div>
    </div>
  );
};

export default TimeSlotGrid;
