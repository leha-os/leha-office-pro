// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
export interface PositionedText {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export function groupPdfTextRows(items: PositionedText[]): string[][] {
  const lines: Array<{ y: number; height: number; items: PositionedText[] }> = [];
  const ordered = items.filter((item) => item.text.trim()).sort((a, b) => a.y - b.y || a.x - b.x);
  for (const item of ordered) {
    const last = lines.at(-1);
    if (last && Math.abs(last.y - item.y) <= Math.max(1.5, Math.min(item.height, last.height) * 0.32)) {
      last.items.push(item);
    } else {
      lines.push({ y: item.y, height: item.height, items: [item] });
    }
  }

  return lines.map((line) => {
    const cells: string[] = [];
    let right = -Infinity;
    for (const item of line.items.sort((a, b) => a.x - b.x)) {
      const distance = item.x - right;
      if (distance > Math.max(9, line.height * 0.8)) {
        cells.push(item.text.trim());
      } else {
        const join = distance < line.height * 0.12 ? '' : ' ';
        cells[cells.length - 1] += join + item.text.trim();
      }
      right = Math.max(right, item.x + item.width);
    }
    return cells;
  });
}
