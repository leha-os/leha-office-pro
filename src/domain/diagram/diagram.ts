// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
export type Shape = 'step' | 'decision' | 'terminal';
export interface DiagramNode {
  id: string; text: string; shape: Shape; color: string; x: number; y: number; width: number; height: number;
}
export interface DiagramEdge { id: string; source: string; target: string; text: string }
export interface Diagram { title: string; nodes: DiagramNode[]; edges: DiagramEdge[] }

export const diagramColors = ['#DBEAFE', '#CCFBF1', '#FEF3C7', '#EDE9FE', '#FCE7F3', '#E2E8F0'];
const STROKE = '#52647C';
const MAX_XML = 4 * 1024 * 1024;
const MAX_NODES = 300;
const MAX_EDGES = 600;
const defaultSize = { width: 168, height: 66 };
type TemplateNode = [string, number, number, Shape?];
type TemplateEdge = [number, number, string?];

function template(title: string, items: TemplateNode[], connections: TemplateEdge[]): Diagram {
  return {
    title,
    nodes: items.map(([text, x, y, shape = 'step'], i) => ({
      id: `n${i + 1}`, text, x: x * 210, y: y * 105, shape, ...defaultSize,
      color: diagramColors[shape === 'decision' ? 2 : shape === 'terminal' ? 1 : 0],
    })),
    edges: connections.map(([source, target, text = ''], i) => ({ id: `e${i + 1}`, source: `n${source}`, target: `n${target}`, text })),
  };
}

export const DIAGRAM_TEMPLATES: Record<string, Diagram> = {
  org: template('Sơ đồ tổ chức', [
    ['Ban giám đốc', 1.5, 0, 'terminal'], ['Kế toán', 0, 1], ['Nhân sự', 1, 1], ['Hành chính', 2, 1], ['Vận hành', 3, 1],
  ], [[1, 2], [1, 3], [1, 4], [1, 5]]),
  approval: template('Quy trình duyệt chi', [
    ['Gửi đề nghị thanh toán', 0, 0, 'terminal'], ['Kế toán kiểm tra', 1, 0],
    ['Đủ hồ sơ?', 2, 0, 'decision'], ['Trình duyệt và chi', 3.2, 0],
    ['Bổ sung chứng từ', 2, 1], ['Lưu hồ sơ', 4.2, 0, 'terminal'],
  ], [[1, 2], [2, 3], [3, 4, 'Có'], [3, 5, 'Chưa'], [5, 2], [4, 6]]),
  invoices: template('Luồng xử lý hóa đơn', [
    ['Tiếp nhận XML/PDF', 0, 0, 'terminal'], ['Kiểm tra MST và số hóa đơn', 1, 0],
    ['Đối chiếu sổ sách', 2, 0], ['Khớp dữ liệu?', 3, 0, 'decision'],
    ['Rà soát sai lệch', 3, 1], ['Lưu hồ sơ theo kỳ', 4.2, 0, 'terminal'],
  ], [[1, 2], [2, 3], [3, 4], [4, 6, 'Khớp'], [4, 5, 'Lệch'], [5, 3]]),
  onboarding: template('Quy trình onboarding', [
    ['Xác nhận nhận việc', 0, 0, 'terminal'], ['Chuẩn bị hồ sơ và thiết bị', 1, 0],
    ['Giới thiệu quy trình', 2, 0], ['Theo dõi thử việc', 3, 0], ['Đánh giá và bàn giao', 4, 0, 'terminal'],
  ], [[1, 2], [2, 3], [3, 4], [4, 5]]),
  handover: template('Bàn giao hồ sơ', [
    ['Lập danh mục', 0, 0, 'terminal'], ['Kiểm tra số lượng', 1, 0],
    ['Đẩy hồ sơ tới đầu mối', 2, 0], ['Ký biên bản', 3, 0], ['Lưu nhật ký bàn giao', 4, 0, 'terminal'],
  ], [[1, 2], [2, 3], [3, 4], [4, 5]]),
};

export function blankDiagram(): Diagram {
  return { title: 'Sơ đồ mới', nodes: [], edges: [] };
}

export function makeNode(shape: Shape, id: string, x: number, y: number): DiagramNode {
  return { id, shape, text: { step: 'Bước xử lý', decision: 'Điều kiện?', terminal: 'Bắt đầu/Kết thúc' }[shape],
    color: diagramColors[shape === 'decision' ? 2 : shape === 'terminal' ? 1 : 0], x, y, ...defaultSize };
}

const symbols: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;', '\n': '&#10;' };
const xmlText = (text: string) => text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/[&<>"'\n]/g, (char) => symbols[char]);

export function toDrawio(diagram: Diagram): string {
  const cells = diagram.nodes.map((node) => {
    const base = { step: 'rounded=1;', terminal: 'ellipse;', decision: 'rhombus;' }[node.shape];
    return `<mxCell id="${xmlText(node.id)}" value="${xmlText(node.text)}" style="${base}whiteSpace=wrap;html=0;fillColor=${node.color};strokeColor=${STROKE};" vertex="1" parent="1"><mxGeometry x="${node.x}" y="${node.y}" width="${node.width}" height="${node.height}" as="geometry"/></mxCell>`;
  });
  const links = diagram.edges.map((edge) => `<mxCell id="${xmlText(edge.id)}" value="${xmlText(edge.text)}" style="edgeStyle=orthogonalEdgeStyle;html=0;endArrow=block;endFill=1;" edge="1" parent="1" source="${xmlText(edge.source)}" target="${xmlText(edge.target)}"><mxGeometry relative="1" as="geometry"/></mxCell>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<mxfile host="LEHA Office Pro" compressed="false"><diagram id="leha-page" name="${xmlText(diagram.title)}"><mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>${cells.join('')}${links.join('')}</root></mxGraphModel></diagram></mxfile>`;
}

function parseXml(raw: string): Element {
  if (raw.length > MAX_XML || /<!DOCTYPE|<!ENTITY/i.test(raw)) throw new Error('Tệp sơ đồ vượt giới hạn hoặc có khai báo XML không hỗ trợ.');
  const root = new DOMParser().parseFromString(raw, 'application/xml');
  if (root.querySelector('parsererror')) throw new Error('Không đọc được XML sơ đồ.');
  return root.documentElement;
}

async function inflatePage(data: string): Promise<Element> {
  const bytes = Uint8Array.from(atob(data.replace(/\s/g, '')), (item) => item.charCodeAt(0));
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const decoder = new TextDecoder();
  let raw = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      raw += decoder.decode(value, { stream: true });
      if (raw.length > MAX_XML) throw new Error('Trang sơ đồ vượt giới hạn giải nén 4 MiB.');
    }
    return parseXml(decodeURIComponent(raw + decoder.decode()));
  } finally {
    await reader.cancel();
  }
}

const readNumber = (el: Element, name: string, fallback: number, min: number, max: number) => {
  const value = Number(el.getAttribute(name) ?? fallback);
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
};

function readGraph(graph: Element, title: string): Diagram {
  if (graph.tagName !== 'mxGraphModel' || !graph.querySelector(':scope > root')) throw new Error('Không tìm thấy trang diagrams.net.');
  const nodes: DiagramNode[] = [];
  const edges: DiagramEdge[] = [];
  const ids = new Map<string, string>();
  const cells = Array.from(graph.querySelectorAll('mxCell'));
  for (const cell of cells.filter((item) => item.getAttribute('vertex') === '1').slice(0, MAX_NODES)) {
    const geometry = cell.querySelector(':scope > mxGeometry');
    const sourceId = cell.getAttribute('id') ?? cell.parentElement?.getAttribute('id');
    if (!geometry || !sourceId || ids.has(sourceId)) continue;
    if (geometry.getAttribute('relative') === '1') continue;
    const style = cell.getAttribute('style') ?? '';
    const shape = /(?:^|;)(?:shape=)?rhombus(?:;|$)/.test(style) ? 'decision'
      : /(?:^|;)(?:shape=)?ellipse(?:;|$)/.test(style) ? 'terminal' : 'step';
    const color = /(?:^|;)fillColor=(#[\da-f]{6})(?:;|$)/i.exec(style)?.[1] ?? diagramColors[0];
    const id = `n${nodes.length + 1}`;
    ids.set(sourceId, id);
    const label = cell.getAttribute('value') ?? cell.parentElement?.getAttribute('label') ?? '';
    nodes.push({
      id, shape, color, text: cleanLabel(label, style),
      x: readNumber(geometry, 'x', 0, -20000, 20000), y: readNumber(geometry, 'y', 0, -20000, 20000),
      width: readNumber(geometry, 'width', defaultSize.width, 48, 500), height: readNumber(geometry, 'height', defaultSize.height, 40, 350),
    });
  }
  for (const cell of cells.filter((item) => item.getAttribute('edge') === '1').slice(0, MAX_EDGES)) {
    const source = ids.get(cell.getAttribute('source') ?? '');
    const target = ids.get(cell.getAttribute('target') ?? '');
    if (source && target) edges.push({ id: `e${edges.length + 1}`, source, target, text: cleanLabel(cell.getAttribute('value') ?? '', cell.getAttribute('style') ?? '') });
  }
  return { title: title.slice(0, 120), nodes, edges };
}

function cleanLabel(label: string, style: string) {
  if (!/(?:^|;)html=1(?:;|$)/.test(style)) return label.slice(0, 180);
  return label.replace(/<br\s*\/?>|<\/(?:div|p)>/gi, '\n').replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim().slice(0, 180);
}

export function openDrawio(raw: string) {
  const root = parseXml(raw);
  if (root.tagName === 'mxGraphModel') return [{ name: 'Sơ đồ đã nhập', read: async () => readGraph(root, 'Sơ đồ đã nhập') }];
  if (root.tagName !== 'mxfile') throw new Error('Chọn tệp .drawio hoặc XML của diagrams.net.');
  const pages = Array.from(root.children).filter((element) => element.tagName === 'diagram');
  if (!pages.length) throw new Error('Tệp chưa có trang sơ đồ.');
  return pages.map((page, index) => {
    const name = page.getAttribute('name') || `Trang ${index + 1}`;
    return {
      name,
      async read() {
        const graph = page.querySelector(':scope > mxGraphModel') ?? await inflatePage(page.textContent ?? '');
        return readGraph(graph, name);
      },
    };
  });
}

export function diagramSvg(diagram: Diagram): string {
  const bounds = {
    left: Math.min(0, ...diagram.nodes.map((node) => node.x)) - 24,
    top: Math.min(0, ...diagram.nodes.map((node) => node.y)) - 24,
    right: Math.max(80, ...diagram.nodes.map((node) => node.x + node.width)) + 24,
    bottom: Math.max(80, ...diagram.nodes.map((node) => node.y + node.height)) + 24,
  };
  const nodes = new Map(diagram.nodes.map((node) => [node.id, node]));
  function rim(node: DiagramNode, other: DiagramNode) {
    const centerX = node.x + node.width / 2;
    const centerY = node.y + node.height / 2;
    const dx = other.x + other.width / 2 - centerX;
    const dy = other.y + other.height / 2 - centerY;
    const scale = Math.max(Math.abs(dx) / (node.width / 2), Math.abs(dy) / (node.height / 2), 1);
    return [centerX + dx / scale, centerY + dy / scale];
  }
  const edges = diagram.edges.flatMap((edge) => {
    const source = nodes.get(edge.source);
    const target = nodes.get(edge.target);
    if (!source || !target) return [];
    const [x1, y1] = rim(source, target);
    const [x2, y2] = rim(target, source);
    return [`<path d="M ${x1} ${y1} L ${x2} ${y2}" stroke="${STROKE}" stroke-width="2" marker-end="url(#arrow)"/><text x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2 - 7}" text-anchor="middle" fill="#334155">${xmlText(edge.text)}</text>`];
  });
  const shapes = diagram.nodes.map(({ x, y, width, height, shape, color, text }) => {
    const cx = x + width / 2;
    const cy = y + height / 2;
    const paint = `fill="${color}" stroke="${STROKE}" stroke-width="1.4"`;
    const body = shape === 'decision' ? `<polygon points="${cx},${y} ${x + width},${cy} ${cx},${y + height} ${x},${cy}" ${paint}/>`
      : shape === 'terminal' ? `<ellipse cx="${cx}" cy="${cy}" rx="${width / 2}" ry="${height / 2}" ${paint}/>`
        : `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="9" ${paint}/>`;
    const wrap = Math.max(6, Math.floor(width / (shape === 'decision' ? 12 : 8)));
    const lines = text.match(new RegExp(`.{1,${wrap}}(?:\\s|$)|.{1,${wrap}}`, 'gu')) ?? [''];
    const rows = lines.map((line, index) => `<tspan x="${cx}" y="${cy + (index - (lines.length - 1) / 2) * 15 + 4}">${xmlText(line.trim())}</tspan>`);
    return `${body}<text text-anchor="middle" fill="#17243B">${rows.join('')}</text>`;
  });
  const { left, top, right, bottom } = bounds;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${left} ${top} ${right - left} ${bottom - top}" width="${right - left}" height="${bottom - top}" font-family="Arial,sans-serif" font-size="12"><title>${xmlText(diagram.title)}</title><defs><marker id="arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0,0 L7,3.5 L0,7 Z" fill="${STROKE}"/></marker></defs><rect x="${left}" y="${top}" width="${right - left}" height="${bottom - top}" fill="#fff"/>${edges.join('')}${shapes.join('')}</svg>`;
}
