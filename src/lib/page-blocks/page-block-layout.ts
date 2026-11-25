import type { PageLayoutSlot, ResolvedPageBlock } from "./types";
import { PAGE_COMPOSITION_POSITIONS } from "../page-composition/positions";
import { comparePageAssignmentOrder } from "../page-composition/page-assignment-contract";

function sortBlocks(a: ResolvedPageBlock, b: ResolvedPageBlock) {
  if (a.slot !== b.slot) {
    return (PAGE_COMPOSITION_POSITIONS as readonly string[]).indexOf(a.slot)
      - (PAGE_COMPOSITION_POSITIONS as readonly string[]).indexOf(b.slot);
  }
  return comparePageAssignmentOrder(
    { sortOrder: a.sortOrder, moduleKind: a.blockType, assignmentId: a.assignmentId },
    { sortOrder: b.sortOrder, moduleKind: b.blockType, assignmentId: b.assignmentId },
  );
}

export function groupPageBlocksBySlot(blocks: ResolvedPageBlock[]) {
  return blocks.reduce<Record<string, ResolvedPageBlock[]>>((groups, block) => {
    const key = block.slot;
    groups[key] = groups[key] ?? [];
    groups[key].push(block);
    return groups;
  }, {});
}

export function getPageBlocksForSlot(blocks: ResolvedPageBlock[], slot: PageLayoutSlot) {
  return blocks.filter((block) => block.slot === slot).sort(sortBlocks);
}

export function hasPageBlocks(blocks: ResolvedPageBlock[]) {
  return blocks.length > 0;
}

export function sortPageBlocks(blocks: ResolvedPageBlock[]) {
  return [...blocks].sort(sortBlocks);
}
