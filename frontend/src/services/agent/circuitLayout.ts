/**
 * Circuit Layout Engine for AI Agent
 *
 * Automatically calculates coordinate positioning for boards and components
 * to prevent overlaps, maintain aesthetic alignment, and provide clean wire paths.
 */

import type { BoardInstance } from '../../types/board';

export interface LayoutPosition {
  x: number;
  y: number;
}

/** Default coordinates for initial board placement */
export const DEFAULT_BOARD_POSITION: LayoutPosition = { x: 100, y: 100 };

/** Clearance between component bounding boxes */
const COL_WIDTH = 140;
const ROW_HEIGHT = 120;
const START_OFFSET_X = 380;
const MAX_ROWS_PER_COL = 4;

/**
 * Calculates a clean, non-overlapping canvas position for a new component.
 * Lays out parts in vertical columns to the right of the active board.
 */
export function getNextComponentPosition(
  existingComponents: Array<{ x: number; y: number }>,
  board?: BoardInstance | null,
): LayoutPosition {
  const originX = board ? board.x + START_OFFSET_X : 500;
  const originY = board ? board.y : 100;

  const count = existingComponents.length;
  const col = Math.floor(count / MAX_ROWS_PER_COL);
  const row = count % MAX_ROWS_PER_COL;

  let candidateX = originX + col * COL_WIDTH;
  let candidateY = originY + row * ROW_HEIGHT;

  // Verify against existing components to prevent exact overlaps
  let attempts = 0;
  while (attempts < 20) {
    const hasOverlap = existingComponents.some(
      (c) => Math.abs(c.x - candidateX) < 80 && Math.abs(c.y - candidateY) < 70,
    );
    if (!hasOverlap) break;

    // Shift to next slot
    candidateY += ROW_HEIGHT;
    if (candidateY > originY + (MAX_ROWS_PER_COL - 1) * ROW_HEIGHT + 100) {
      candidateX += COL_WIDTH;
      candidateY = originY;
    }
    attempts++;
  }

  // Snap to 10px grid
  return {
    x: Math.round(candidateX / 10) * 10,
    y: Math.round(candidateY / 10) * 10,
  };
}
