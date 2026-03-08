export const TimeSlotPreview = () => {
  const days = ["3/21 (금)", "3/22 (토)", "3/24 (월)"];
  const times = ["13:00", "14:00", "15:00", "16:00"];

  const filled: Record<string, string[]> = {
    "0-0": ["김민수", "이서연"],
    "0-1": ["박지훈"],
    "0-2": ["김민수", "최유진", "정하늘"],
    "1-0": ["이서연", "정하늘"],
    "1-2": ["박지훈", "최유진"],
    "1-3": ["김민수"],
    "2-1": ["이서연", "박지훈", "최유진"],
    "2-3": ["정하늘"],
  };

  return (
    <div className="overflow-x-auto">
      <div className="grid grid-cols-[56px_repeat(3,1fr)] gap-1.5 min-w-[400px]">
        <div />
        {days.map((d) => (
          <div key={d} className="text-center text-[11px] font-semibold text-foreground py-1.5">
            {d}
          </div>
        ))}
        {times.map((t, ti) => (
          <div key={t} className="contents">
            <div className="text-[11px] text-muted-foreground flex items-center justify-end pr-2">
              {t}
            </div>
            {days.map((_, di) => {
              const key = `${di}-${ti}`;
              const people = filled[key] || [];
              return (
                <div
                  key={key}
                  className={`rounded-lg p-1.5 min-h-[38px] text-xs transition-colors ${
                    people.length > 0
                      ? "bg-accent border border-primary/15"
                      : "bg-muted/30 border border-transparent"
                  }`}
                >
                  <div className="flex flex-wrap gap-0.5">
                    {people.map((n) => (
                      <span
                        key={n}
                        className="inline-block px-1.5 py-0.5 rounded bg-primary/10 text-primary text-[9px] font-medium"
                      >
                        {n}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
};
