/**
 * Local auto-assignment algorithm.
 * No external API calls — pure function that runs in the browser.
 *
 * Strategy (greedy, constraint-first):
 * 1. Sort slots by number of available members (ascending) — most constrained first.
 * 2. For each slot, pick `required_members` people from the available pool.
 * 3. Preference priority: "선호" > "가능".
 * 4. Among equal preference, pick whoever has the fewest assignments so far (fairness).
 */

export interface SlotInfo {
  id: string;
  date: string;
  start_time: string;
  end_time: string;
  required_members: number;
}

export interface AvailEntry {
  time_slot_id: string;
  user_id: string;
  status: string; // "가능" | "선호" | "불가"
}

export interface MemberInfo {
  user_id: string;
  display_name: string;
}

export interface Assignment {
  time_slot_id: string;
  user_id: string;
  reason: string;
}

const STATUS_PRIORITY: Record<string, number> = {
  "선호": 2,
  "가능": 1,
};

export function autoAssign(
  slots: SlotInfo[],
  availability: AvailEntry[],
  members: MemberInfo[]
): Assignment[] {
  // Build availability lookup: slotId -> [{user_id, status}]
  const slotAvail = new Map<string, { user_id: string; status: string }[]>();
  for (const a of availability) {
    if (a.status === "불가") continue;
    const list = slotAvail.get(a.time_slot_id) || [];
    list.push({ user_id: a.user_id, status: a.status });
    slotAvail.set(a.time_slot_id, list);
  }

  // Sort slots: most constrained (fewest available / highest required) first
  const sortedSlots = [...slots].sort((a, b) => {
    const aAvail = slotAvail.get(a.id)?.length || 0;
    const bAvail = slotAvail.get(b.id)?.length || 0;
    const aRatio = aAvail === 0 ? Infinity : aAvail / a.required_members;
    const bRatio = bAvail === 0 ? Infinity : bAvail / b.required_members;
    return aRatio - bRatio;
  });

  const assignmentCounts: Record<string, number> = {};
  members.forEach((m) => (assignmentCounts[m.user_id] = 0));

  const results: Assignment[] = [];

  for (const slot of sortedSlots) {
    const candidates = slotAvail.get(slot.id) || [];
    if (candidates.length === 0) continue;

    // Sort candidates: higher preference first, then fewer assignments
    const sorted = [...candidates].sort((a, b) => {
      const prefDiff = (STATUS_PRIORITY[b.status] || 0) - (STATUS_PRIORITY[a.status] || 0);
      if (prefDiff !== 0) return prefDiff;
      return (assignmentCounts[a.user_id] || 0) - (assignmentCounts[b.user_id] || 0);
    });

    const picked = sorted.slice(0, slot.required_members);
    for (const p of picked) {
      const memberName = members.find((m) => m.user_id === p.user_id)?.display_name || "";
      const reason =
        p.status === "선호"
          ? `선호 시간대 (배정 ${(assignmentCounts[p.user_id] || 0) + 1}회차)`
          : `가능 시간대 (배정 ${(assignmentCounts[p.user_id] || 0) + 1}회차)`;

      results.push({
        time_slot_id: slot.id,
        user_id: p.user_id,
        reason,
      });
      assignmentCounts[p.user_id] = (assignmentCounts[p.user_id] || 0) + 1;
    }
  }

  return results;
}

/** Compute fairness stats */
export function computeStats(
  assignments: Assignment[],
  members: MemberInfo[]
): { user_id: string; display_name: string; count: number }[] {
  const counts: Record<string, number> = {};
  members.forEach((m) => (counts[m.user_id] = 0));
  assignments.forEach((a) => {
    counts[a.user_id] = (counts[a.user_id] || 0) + 1;
  });
  return members.map((m) => ({
    user_id: m.user_id,
    display_name: m.display_name,
    count: counts[m.user_id] || 0,
  }));
}
