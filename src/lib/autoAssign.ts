/**
 * Enhanced auto-assignment algorithm.
 * Runs entirely in the browser — no external API calls.
 *
 * Strategy (when preference is enabled):
 * 1. Slot-constraint priority: slots with fewer candidates are filled first.
 * 2. Fairness first: balance total assignments across members (everyone gets assigned).
 * 3. Person-scarcity: people with fewer available slots get priority.
 * 4. Preference last: "선호" > "가능" as final tie-breaker.
 *
 * Strategy (when preference is disabled — legacy):
 * 1. Person-scarcity priority: people with fewer available slots are assigned first.
 * 2. Fairness: balance total assignments across members.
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

export interface ExternalConflict {
  user_id: string;
  date: string;
  start_time: string;
  end_time: string;
  project_name?: string;
}

export type PriorityFactor = "fairness" | "scarcity" | "preference";

export const PRIORITY_FACTOR_LABELS: Record<PriorityFactor, string> = {
  fairness: "공정성 (배정 횟수 균등)",
  scarcity: "희소성 (가용 슬롯 적은 사람 우선)",
  preference: "선호도 (선호 > 가능)",
};

export const DEFAULT_PRIORITIES: PriorityFactor[] = ["fairness", "scarcity", "preference"];

export interface AssignOptions {
  preventConsecutive: boolean;
  excludedMembers: Set<string>;
  slotRequirements: Map<string, number>;
  shuffle?: boolean;
  conflicts?: ExternalConflict[]; // cross-project conflicts
  usePreference?: boolean; // when true, preference is last tiebreaker
  useUnavailable?: boolean; // when true, "불가" responses exist and are respected
  allowUnresponded?: boolean; // when true + useUnavailable, unresponded members can be assigned
  maxPerDay?: number; // max assignments per person per day
  clusterMaxGap?: number; // max allowed gap (in slots) between assigned slots for same person on same day
  priorities?: PriorityFactor[]; // custom priority ordering
}

const STATUS_PRIORITY: Record<string, number> = {
  "선호": 3,
  "가능": 2,
  "미응답": 1,
};

/**
 * Check if two slots are consecutive (same date, end_time of one equals start_time of other)
 */
function areConsecutive(a: SlotInfo, b: SlotInfo): boolean {
  return a.date === b.date && (a.end_time === b.start_time || b.end_time === a.start_time);
}

/**
 * Check if a slot overlaps with any external conflict for a user
 */
function hasConflict(slot: SlotInfo, userId: string, conflictMap: Map<string, ExternalConflict[]>): boolean {
  const userConflicts = conflictMap.get(userId);
  if (!userConflicts) return false;
  return userConflicts.some((c) => {
    if (c.date !== slot.date) return false;
    // Overlap check: starts before other ends AND ends after other starts
    return c.start_time < slot.end_time && c.end_time > slot.start_time;
  });
}

export function autoAssign(
  slots: SlotInfo[],
  availability: AvailEntry[],
  members: MemberInfo[],
  options: AssignOptions
): Assignment[] {
  const { preventConsecutive, excludedMembers, slotRequirements, conflicts = [] } = options;

  // Build conflict lookup: user_id -> [{date, start_time, end_time}]
  const conflictMap = new Map<string, ExternalConflict[]>();
  for (const c of conflicts) {
    const list = conflictMap.get(c.user_id) || [];
    list.push(c);
    conflictMap.set(c.user_id, list);
  }


  // Filter out excluded members from availability
  const filteredAvail = availability.filter(
    (a) => a.status !== "불가" && !excludedMembers.has(a.user_id)
  );
  const activeMemberIds = new Set(
    members.filter((m) => !excludedMembers.has(m.user_id)).map((m) => m.user_id)
  );

  // Build set of users who explicitly marked "불가" per slot
  const unavailableMap = new Map<string, Set<string>>();
  if (options.useUnavailable) {
    for (const a of availability) {
      if (a.status === "불가") {
        if (!unavailableMap.has(a.time_slot_id)) unavailableMap.set(a.time_slot_id, new Set());
        unavailableMap.get(a.time_slot_id)!.add(a.user_id);
      }
    }
  }

  // Build set of users who responded (any status) per slot
  const respondedMap = new Map<string, Set<string>>();
  for (const a of availability) {
    if (!respondedMap.has(a.time_slot_id)) respondedMap.set(a.time_slot_id, new Set());
    respondedMap.get(a.time_slot_id)!.add(a.user_id);
  }

  // Compute person scarcity: how many slots each person is available for
  const personAvailCount: Record<string, number> = {};
  for (const a of filteredAvail) {
    if (activeMemberIds.has(a.user_id)) {
      personAvailCount[a.user_id] = (personAvailCount[a.user_id] || 0) + 1;
    }
  }

  // Build availability lookup: slotId -> candidates
  const slotAvail = new Map<string, { user_id: string; status: string }[]>();
  for (const a of filteredAvail) {
    if (!activeMemberIds.has(a.user_id)) continue;
    const list = slotAvail.get(a.time_slot_id) || [];
    list.push({ user_id: a.user_id, status: a.status });
    slotAvail.set(a.time_slot_id, list);
  }

  // When allowUnresponded is true, add unresponded members as low-priority candidates
  if (options.useUnavailable && options.allowUnresponded) {
    for (const slot of slots) {
      const responded = respondedMap.get(slot.id) || new Set();
      const unavailable = unavailableMap.get(slot.id) || new Set();
      const list = slotAvail.get(slot.id) || [];
      for (const uid of activeMemberIds) {
        if (!responded.has(uid) && !unavailable.has(uid) && !excludedMembers.has(uid)) {
          list.push({ user_id: uid, status: "미응답" });
          // Count for scarcity
          personAvailCount[uid] = (personAvailCount[uid] || 0) + 1;
        }
      }
      slotAvail.set(slot.id, list);
    }
  }

  // Get required members for each slot
  const getRequired = (slot: SlotInfo): number => {
    return slotRequirements.get(slot.id) ?? slot.required_members;
  };

  // Sort slots: most constrained first (fewest candidates / highest required ratio)
  const sortedSlots = [...slots].sort((a, b) => {
    const aAvail = slotAvail.get(a.id)?.length || 0;
    const bAvail = slotAvail.get(b.id)?.length || 0;
    const aRatio = aAvail === 0 ? Infinity : aAvail / getRequired(a);
    const bRatio = bAvail === 0 ? Infinity : bAvail / getRequired(b);
    return aRatio - bRatio;
  });

  const assignmentCounts: Record<string, number> = {};
  activeMemberIds.forEach((id) => (assignmentCounts[id] = 0));

  // Track daily assignment counts per person (for maxPerDay)
  const dailyCounts = new Map<string, number>(); // key: `${userId}|${date}`

  const results: Assignment[] = [];

  // Track which slots each person is assigned to (for consecutive check)
  const personSlots = new Map<string, SlotInfo[]>();

  for (const slot of sortedSlots) {
    let candidates = slotAvail.get(slot.id) || [];
    if (candidates.length === 0) continue;

    // Filter out candidates with cross-project conflicts
    if (conflicts.length > 0) {
      const nonConflicting = candidates.filter((c) => !hasConflict(slot, c.user_id, conflictMap));
      // Only filter if there are enough non-conflicting candidates
      if (nonConflicting.length > 0) {
        candidates = nonConflicting;
      }
      // If all candidates have conflicts, keep them but they'll be flagged
    }

    const required = getRequired(slot);

    // Filter candidates if consecutive prevention is on
    let validCandidates = candidates;
    if (preventConsecutive) {
      validCandidates = candidates.filter((c) => {
        const assigned = personSlots.get(c.user_id) || [];
        return !assigned.some((s) => areConsecutive(s, slot));
      });
      // If too few valid candidates, fall back to all candidates
      if (validCandidates.length < required) {
        validCandidates = candidates;
      }
    }

    // Filter candidates if maxPerDay is set
    if (options.maxPerDay != null) {
      const filtered = validCandidates.filter((c) => {
        const key = `${c.user_id}|${slot.date}`;
        return (dailyCounts.get(key) || 0) < options.maxPerDay!;
      });
      if (filtered.length >= required) {
        validCandidates = filtered;
      }
    }

    // Cluster preference: prefer candidates already assigned nearby on same day
    // and exclude those whose nearest same-day assignment exceeds maxGap
    if (options.clusterMaxGap != null) {
      const sameDaySlots = slots.filter(s => s.date === slot.date);
      const slotIndex = sameDaySlots.findIndex(s => s.id === slot.id);

      const getMinGap = (userId: string): number | null => {
        const assigned = personSlots.get(userId) || [];
        const sameDayAssigned = assigned.filter(s => s.date === slot.date);
        if (sameDayAssigned.length === 0) return null; // no same-day assignments yet
        let minGap = Infinity;
        for (const a of sameDayAssigned) {
          const aIdx = sameDaySlots.findIndex(s => s.id === a.id);
          if (aIdx >= 0) minGap = Math.min(minGap, Math.abs(slotIndex - aIdx));
        }
        return minGap;
      };

      // Separate candidates into: those with nearby assignments (preferred) and those without
      const withGap = validCandidates.map(c => ({ ...c, gap: getMinGap(c.user_id) }));
      // Filter out those exceeding max gap (but only if they already have same-day assignments)
      const filtered = withGap.filter(c => c.gap === null || c.gap <= options.clusterMaxGap!);
      if (filtered.length >= required) {
        validCandidates = filtered;
      }

      // Sort: candidates with existing nearby assignments first (cluster preference)
      validCandidates.sort((a, b) => {
        const aGap = getMinGap(a.user_id);
        const bGap = getMinGap(b.user_id);
        // Those with nearby assignments come first
        if (aGap !== null && bGap === null) return -1;
        if (aGap === null && bGap !== null) return 1;
        if (aGap !== null && bGap !== null) return aGap - bGap;
        return 0;
      });
    }

    // Sort candidates based on whether preference mode is active
    const sorted = [...validCandidates].sort((a, b) => {
      if (options.usePreference) {
        // When preference enabled:
        // 1. Fairness first (fewer assignments = higher priority → everyone gets in)
        const fairnessDiff = (assignmentCounts[a.user_id] || 0) - (assignmentCounts[b.user_id] || 0);
        if (fairnessDiff !== 0) return fairnessDiff;

        // 2. Person scarcity (fewer available slots = higher priority)
        const scarcityDiff =
          (personAvailCount[a.user_id] || 0) - (personAvailCount[b.user_id] || 0);
        if (scarcityDiff !== 0) return scarcityDiff;

        // 3. Preference last (선호 > 가능)
        const prefDiff =
          (STATUS_PRIORITY[b.status] || 0) - (STATUS_PRIORITY[a.status] || 0);
        if (prefDiff !== 0) return prefDiff;
      } else {
        // Legacy: scarcity → fairness
        const scarcityDiff =
          (personAvailCount[a.user_id] || 0) - (personAvailCount[b.user_id] || 0);
        if (scarcityDiff !== 0) return scarcityDiff;

        const fairnessDiff = (assignmentCounts[a.user_id] || 0) - (assignmentCounts[b.user_id] || 0);
        if (fairnessDiff !== 0) return fairnessDiff;
      }

      // Random tie-break when shuffle is enabled
      if (options.shuffle) return Math.random() - 0.5;
      return 0;
    });

    const picked = sorted.slice(0, required);
    for (const p of picked) {
      const scarcity = personAvailCount[p.user_id] || 0;
      const count = (assignmentCounts[p.user_id] || 0) + 1;
      const prefLabel = p.status === "선호" ? "선호" : "가능";
      const reason = `${prefLabel} | 가용${scarcity}개 | ${count}회차`;

      results.push({
        time_slot_id: slot.id,
        user_id: p.user_id,
        reason,
      });
      assignmentCounts[p.user_id] = count;

      // Track daily count
      const dayKey = `${p.user_id}|${slot.date}`;
      dailyCounts.set(dayKey, (dailyCounts.get(dayKey) || 0) + 1);

      // Track for consecutive check
      const existing = personSlots.get(p.user_id) || [];
      existing.push(slot);
      personSlots.set(p.user_id, existing);
    }
  }

  return results;
}

/** Compute fairness stats */
export interface MemberStat {
  user_id: string;
  display_name: string;
  count: number;
  availableSlots: number;
}

export function computeStats(
  assignments: Assignment[],
  members: MemberInfo[],
  availability: AvailEntry[],
  excludedMembers: Set<string>
): MemberStat[] {
  const counts: Record<string, number> = {};
  const availCounts: Record<string, number> = {};

  members
    .filter((m) => !excludedMembers.has(m.user_id))
    .forEach((m) => {
      counts[m.user_id] = 0;
      availCounts[m.user_id] = 0;
    });

  assignments.forEach((a) => {
    counts[a.user_id] = (counts[a.user_id] || 0) + 1;
  });

  availability.forEach((a) => {
    if (a.status !== "불가" && !excludedMembers.has(a.user_id)) {
      availCounts[a.user_id] = (availCounts[a.user_id] || 0) + 1;
    }
  });

  return members
    .filter((m) => !excludedMembers.has(m.user_id))
    .map((m) => ({
      user_id: m.user_id,
      display_name: m.display_name,
      count: counts[m.user_id] || 0,
      availableSlots: availCounts[m.user_id] || 0,
    }))
    .sort((a, b) => b.count - a.count);
}
