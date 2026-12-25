// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
export interface ProjectTask {
  id: number;
  name: string;
  owner: string;
  days: number;
  predecessors: number[];
  progress: number;
}

export interface ScheduledTask extends ProjectTask {
  start: string;
  finish: string;
  critical: boolean;
}

const DAY_MS = 86_400_000;

export function scheduleProject(start: string, tasks: ProjectTask[]): ScheduledTask[] {
  const startDay = Date.parse(start + 'T00:00:00Z') / DAY_MS;
  if (!Number.isInteger(startDay) || new Date(startDay * DAY_MS).toISOString().slice(0, 10) !== start) {
    throw new Error('Chọn ngày bắt đầu hợp lệ.');
  }
  const taskById = new Map(tasks.map((task) => [task.id, task]));
  if (taskById.size !== tasks.length) throw new Error('Mã công việc phải duy nhất.');
  const path = new Set<number>();
  const spans = new Map<number, { start: number; end: number }>();

  function visit(id: number): { start: number; end: number } {
    const existing = spans.get(id);
    if (existing) return existing;
    const task = taskById.get(id);
    if (!task) throw new Error(`Không tìm thấy công việc #${id}.`);
    if (path.has(id)) throw new Error(`Công việc #${id} tạo vòng lặp phụ thuộc.`);
    if (!Number.isInteger(task.days) || task.days < 0 || task.days > 1000) {
      throw new Error(`Công việc #${id} cần thời lượng 0–1.000 ngày làm việc.`);
    }
    if (task.predecessors.some((id) => !Number.isInteger(id) || id <= 0)) {
      throw new Error(`Mã phụ thuộc của công việc #${id} phải là số nguyên dương.`);
    }
    path.add(id);
    const begin = Math.max(0, ...task.predecessors.map((prev) => visit(prev).end));
    const span = { start: begin, end: begin + task.days };
    path.delete(id);
    spans.set(id, span);
    return span;
  }

  tasks.forEach(({ id }) => visit(id));
  const finish = Math.max(0, ...Array.from(spans.values(), (span) => span.end));
  const critical = new Set<number>();
  function markCritical(id: number) {
    if (critical.has(id)) return;
    critical.add(id);
    const { start } = spans.get(id)!;
    taskById.get(id)!.predecessors.filter((prev) => spans.get(prev)!.end === start).forEach(markCritical);
  }
  for (const [id, span] of spans) if (span.end === finish) markCritical(id);
  const weekday = (day: number) => ((day + 3) % 7 + 7) % 7;
  const startWeekday = weekday(startDay);
  const first = startDay + (startWeekday >= 5 ? 7 - startWeekday : 0);
  function dateAt(workdays: number) {
    const weeks = Math.floor((weekday(first) + workdays) / 5);
    return new Date((first + workdays + 2 * weeks) * DAY_MS).toISOString().slice(0, 10);
  }
  return tasks.map((task) => {
    const span = spans.get(task.id)!;
    return { ...task, start: dateAt(span.start), finish: dateAt(task.days ? span.end - 1 : span.start), critical: critical.has(task.id) };
  });
}

function escapeXml(value: string) {
  return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;',
  })[c]!);
}

export function exportProjectXml(title: string, tasks: ScheduledTask[]): string {
  const taskXml = tasks.map((task, index) => {
    const links = [...new Set(task.predecessors)].map((id) =>
      `<PredecessorLink><PredecessorUID>${id}</PredecessorUID><Type>1</Type><LinkLag>0</LinkLag><LagFormat>7</LagFormat></PredecessorLink>`,
    ).join('');
    return `<Task><UID>${task.id}</UID><ID>${index + 1}</ID><Name>${escapeXml(task.name)}</Name><Type>0</Type><Start>${task.start}T08:00:00</Start><Finish>${task.finish}T${task.days ? '17' : '08'}:00:00</Finish><Duration>PT${task.days * 8}H0M0S</Duration><DurationFormat>7</DurationFormat><Milestone>${task.days === 0 ? 1 : 0}</Milestone><Summary>0</Summary><Critical>${Number(task.critical)}</Critical><PercentComplete>${task.progress}</PercentComplete><Notes>${escapeXml(task.owner)}</Notes>${links}</Task>`;
  }).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<Project xmlns="http://schemas.microsoft.com/project"><SaveVersion>14</SaveVersion><Name>${escapeXml(title)}</Name><Title>${escapeXml(title)}</Title><ScheduleFromStart>1</ScheduleFromStart><MinutesPerDay>480</MinutesPerDay><MinutesPerWeek>2400</MinutesPerWeek><Tasks>${taskXml}</Tasks></Project>`;
}
