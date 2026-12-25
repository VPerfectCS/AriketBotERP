import "server-only";

const maxGroups = 80;
const smallestKept = 20;

type Group = { group: string; count: number; sum?: number };

/**
 * The groups worth giving to the AI. Odoo returns them by name, so they are ranked before the list is cut: the largest
 * first, and the smallest at the end. Periods stay in order of time, the latest ones.
 */
export const rankGroups = (
  groups: Group[],
  isPeriod: boolean,
): { groups: Group[]; groupsNote?: string } => {
  const left = groups.length - maxGroups;
  if (isPeriod)
    return {
      groups: groups.slice(-maxGroups),
      ...(left > 0 && {
        groupsNote: `Only the latest ${maxGroups} periods are listed; ${left} earlier ones are left out. For those, limit the domain to their dates.`,
      }),
    };
  const size = ({ sum, count }: Group) => sum ?? count;
  const ranked = [...groups].sort((a, b) => size(b) - size(a));
  if (left <= 0) return { groups: ranked };
  const largest = maxGroups - smallestKept;
  return {
    groups: [...ranked.slice(0, largest), ...ranked.slice(-smallestKept)],
    groupsNote: `Ranked over all groups: the ${largest} largest, then the ${smallestKept} smallest. The ${left} groups in between are left out; to see one of them, filter on it.`,
  };
};
