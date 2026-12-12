import { parseTimeToMinutes } from './booking-logic.ts';
import type { StaffMember } from './types.ts';

/** One closed window in the studio diary. A null staffId shuts the studio. */
export interface TimeOffBlock {
  id?: number;
  staffId: number | null;
  date: string;
  startTime: string;
  endTime: string;
  reason?: string;
}

/**
 * True when a visit of this length would run into a closed window.
 *
 * A block for one groomer only stops that groomer. The same visit can still go
 * to another groomer, so the studio stays open. Pass staffId to ask about one
 * groomer, or leave it out to ask about the studio as a whole.
 */
export function slotIsBlocked(params: {
  date: string;
  time: string;
  durationMinutes: number;
  blocks: TimeOffBlock[];
  staffId?: number | null;
}): boolean {
  const start = parseTimeToMinutes(params.time);
  const duration = Math.max(1, Math.round(params.durationMinutes));
  const end = start + duration;

  return params.blocks.some((block) => {
    if (block.date !== params.date) return false;
    const wholeStudio = block.staffId === null || block.staffId === undefined;
    if (!wholeStudio && block.staffId !== params.staffId) return false;

    const blockStart = parseTimeToMinutes(block.startTime);
    const blockEnd = parseTimeToMinutes(block.endTime);
    if (blockEnd <= blockStart) return false;
    // Two windows clash when each starts before the other one ends.
    return start < blockEnd && blockStart < end;
  });
}

/**
 * True when the studio has no groomer free for this slot. With no active
 * groomer at all the diary is run as one team, so only studio-wide blocks
 * count.
 */
export function studioIsShut(params: {
  date: string;
  time: string;
  durationMinutes: number;
  blocks: TimeOffBlock[];
  activeStaff: Array<Pick<StaffMember, 'id'>>;
}): boolean {
  const studioBlocked = slotIsBlocked({
    date: params.date,
    time: params.time,
    durationMinutes: params.durationMinutes,
    blocks: params.blocks,
  });
  if (studioBlocked) return true;
  if (params.activeStaff.length === 0) return false;

  return params.activeStaff.every((member) =>
    slotIsBlocked({
      date: params.date,
      time: params.time,
      durationMinutes: params.durationMinutes,
      blocks: params.blocks,
      staffId: member.id,
    }),
  );
}

/** The first groomer who is free at this time, or null when nobody is free. */
export function staffForSlot(params: {
  date: string;
  time: string;
  durationMinutes: number;
  blocks: TimeOffBlock[];
  activeStaff: StaffMember[];
}): StaffMember | null {
  return (
    params.activeStaff.find(
      (member) =>
        !slotIsBlocked({
          date: params.date,
          time: params.time,
          durationMinutes: params.durationMinutes,
          blocks: params.blocks,
          staffId: member.id,
        }),
    ) ?? null
  );
}
