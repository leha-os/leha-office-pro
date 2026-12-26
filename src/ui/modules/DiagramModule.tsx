// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { useEffect, useRef, useState } from 'react';
import {
  ReactFlow, Background, Controls, Handle, Position, MarkerType,
  addEdge, useEdgesState, useNodesState,
  type Node, type Edge, type NodeProps,
} from '@xyflow/react';
import { Circle, Diamond, FileDown, Image, Square, Trash2, Upload, ZoomIn } from 'lucide-react';
import { useAppStore } from '@application/appStore';
import { downloadText } from '@infrastructure/fileAdapters';
import {
  blankDiagram, DIAGRAM_TEMPLATES, diagramColors, diagramSvg, makeNode, openDrawio, toDrawio,
  type Diagram, type DiagramNode, type Shape,
} from '@domain/diagram/diagram';
import '@xyflow/react/dist/style.css';
import './diagram.css';

type FlowNode = Node<Pick<DiagramNode, 'text' | 'shape' | 'color'>, 'leha'>;
type FlowEdge = Edge<{ text: string }>;

function DiagramBlock({ data }: NodeProps<FlowNode>) {
  return <div className={`diagram-block shape-${data.shape}`}>
    <div className="diagram-block-body" style={{ backgroundColor: data.color }} />
    <span>{data.text}</span>
    <Handle type="target" position={Position.Left} id="left" />
    <Handle type="target" position={Position.Top} id="top" />
    <Handle type="source" position={Position.Right} id="right" />
    <Handle type="source" position={Position.Bottom} id="bottom" />
  </div>;
}

const nodeTypes = { leha: DiagramBlock };
const arrow = { type: MarkerType.ArrowClosed, color: '#52647C' };
const edgeStyle = { stroke: '#52647C', strokeWidth: 1.6 };

function asFlowNodes(diagram: Diagram): FlowNode[] {
  return diagram.nodes.map(({ id, text, shape, color, x, y, width, height }) => ({
    id, position: { x, y }, type: 'leha', data: { text, shape, color },
    style: { width, height }, ariaLabel: text || 'Khối sơ đồ',
  }));
}

function asFlowEdges(diagram: Diagram): FlowEdge[] {
  const nodes = new Map(diagram.nodes.map((node) => [node.id, node]));
  return diagram.edges.map(({ id, text, source, target }) => {
    const a = nodes.get(source);
    const b = nodes.get(target);
    const vertical = a && b && b.y > a.y && Math.abs(a.x - b.x) < 200;
    return {
      id, source, target, sourceHandle: vertical ? 'bottom' : 'right', targetHandle: vertical ? 'top' : 'left',
      data: { text }, label: text, type: 'smoothstep', markerEnd: arrow, style: edgeStyle,
    };
  });
}

function initialDiagram(storageKey: string, action?: string): Diagram {
  try {
    const value = localStorage.getItem(storageKey);
    if (value) return JSON.parse(value) as Diagram;
  } catch { /* Start from a template if the local draft cannot be read. */ }
  return DIAGRAM_TEMPLATES[action ?? ''] ?? blankDiagram();
}

export function DiagramModule({ action, launchFile }: { action?: string; launchFile?: File }) {
  const company = useAppStore((s) => s.activeCompanyId);
  return <DiagramEditor key={company} storageKey={`leha-diagram-${company}`} action={action} launchFile={launchFile} />;
}

function DiagramEditor({ storageKey, action, launchFile }: { storageKey: string; action?: string; launchFile?: File }) {
  const [initial] = useState(() => initialDiagram(storageKey, action));
  const [nodes, setNodes, onNodesChange] = useNodesState(asFlowNodes(initial));
  const [edges, setEdges, onEdgesChange] = useEdgesState(asFlowEdges(initial));
  const [title, setTitle] = useState(initial.title);
  const [revision, setRevision] = useState(0);
  const [status, setStatus] = useState('');
  const [importing, setImporting] = useState(false);
  const [pages, setPages] = useState<ReturnType<typeof openDrawio>>([]);
  const [page, setPage] = useState(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const importedFile = useRef<File>(null);
  const flow = useRef<{ fitView: () => unknown; screenToFlowPosition: (point: { x: number; y: number }) => { x: number; y: number } }>(null);
  const board = useRef<HTMLDivElement>(null);
  const selectedNode = nodes.find((node) => node.selected);
  const selectedEdge = edges.find((edge) => edge.selected);
  const actionTemplate = action ? DIAGRAM_TEMPLATES[action] : undefined;

  function document(): Diagram {
    return {
      title: title.trim() || 'Sơ đồ mới',
      nodes: nodes.map(({ id, data, position, style }) => ({
        id, ...data, ...position, width: Number(style?.width) || 168, height: Number(style?.height) || 66,
      })),
      edges: edges.map(({ id, source, target, data }) => ({ id, source, target, text: data?.text ?? '' })),
    };
  }

  useEffect(() => {
    if (nodes.some((node) => node.dragging)) return;
    try { localStorage.setItem(storageKey, JSON.stringify(document())); }
    catch { setStatus('Chưa lưu được bản nháp. Hãy xuất tệp .drawio.'); }
  }, [storageKey, title, nodes, edges]);
  useEffect(() => {
    if (launchFile && importedFile.current !== launchFile) {
      importedFile.current = launchFile;
      void chooseFile(launchFile);
    }
  }, [launchFile]);

  function load(diagram: Diagram) {
    setNodes(asFlowNodes(diagram));
    setEdges(asFlowEdges(diagram));
    setTitle(diagram.title);
    setRevision((value) => value + 1);
    setStatus(`Đã mở ${diagram.title}.`);
  }

  async function chooseFile(file?: File) {
    if (!file) return;
    setStatus('');
    setPages([]);
    setImporting(true);
    try {
      if (file.size > 4 * 1024 * 1024) throw new Error('Tệp diagrams.net tối đa 4 MiB.');
      const loaded = openDrawio(await file.text());
      if (loaded.length === 1) load(await loaded[0].read());
      else {
        setPages(loaded);
        setPage(0);
      }
    } catch (error) { setStatus(error instanceof Error ? error.message : String(error)); }
    finally { setImporting(false); }
  }

  async function openPage() {
    setImporting(true);
    try {
      load(await pages[page].read());
      setPages([]);
    } catch (error) { setStatus(error instanceof Error ? error.message : String(error)); }
    finally { setImporting(false); }
  }

  function add(shape: Shape) {
    if (nodes.length >= 300) {
      setStatus('Bản vẽ đã có 300 khối.');
      return;
    }
    const rect = board.current?.getBoundingClientRect();
    const point = rect ? flow.current?.screenToFlowPosition({ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }) : undefined;
    const item = makeNode(shape, `n-${crypto.randomUUID()}`, (point?.x ?? 130) - 84, (point?.y ?? 70) - 33);
    const first = asFlowNodes({ title, nodes: [item], edges: [] })[0];
    setEdges((items) => items.map((edge) => ({ ...edge, selected: false })));
    setNodes((items) => [...items.map((node) => ({ ...node, selected: false })), { ...first, selected: true }]);
  }

  function changeNode(patch: Partial<FlowNode['data']>) {
    setNodes((items) => items.map((node) => node.id === selectedNode?.id ? {
      ...node, data: { ...node.data, ...patch }, ariaLabel: patch.text ?? node.ariaLabel,
    } : node));
  }

  function deleteSelected() {
    const removed = new Set(nodes.filter((node) => node.selected).map((node) => node.id));
    setNodes((items) => items.filter((node) => !removed.has(node.id)));
    setEdges((items) => items.filter((edge) => !edge.selected && !removed.has(edge.source) && !removed.has(edge.target)));
  }

  function exportFile(format: 'drawio' | 'svg') {
    const model = document();
    const filename = model.title.replace(/[<>:"/\\|?*]/g, '-');
    downloadText(format === 'drawio' ? toDrawio(model) : diagramSvg(model), `${filename}.${format}`,
      format === 'drawio' ? 'application/xml' : 'image/svg+xml');
  }

  return <section className="module-page diagram-editor">
    <header className="diagram-toolbar">
      <input aria-label="Tên sơ đồ" value={title} maxLength={120} onChange={(event) => setTitle(event.target.value)} />
      <div className="diagram-toolgroup" role="group" aria-label="Thêm khối">
        <button type="button" className="tool-btn bordered" onClick={() => add('step')}><Square size={14} /> Xử lý</button>
        <button type="button" className="tool-btn bordered" onClick={() => add('decision')}><Diamond size={14} /> Điều kiện</button>
        <button type="button" className="tool-btn bordered" onClick={() => add('terminal')}><Circle size={14} /> Điểm đầu/cuối</button>
      </div>
      <div className="diagram-toolgroup" role="group" aria-label="Tệp sơ đồ">
        <input ref={fileInput} type="file" accept=".drawio,.xml" hidden onChange={(event) => {
          void chooseFile(event.target.files?.[0]);
          event.target.value = '';
        }} />
        <button type="button" className="tool-btn bordered" disabled={importing} onClick={() => fileInput.current?.click()}><Upload size={14} /> Mở .drawio</button>
        <button type="button" className="tool-btn bordered" disabled={!nodes.length} onClick={() => exportFile('svg')}><Image size={14} /> SVG</button>
        <button type="button" className="tool-btn primary" disabled={!nodes.length} onClick={() => exportFile('drawio')}><FileDown size={14} /> Lưu .drawio</button>
      </div>
    </header>
    {(actionTemplate && title !== actionTemplate.title || action === 'new' && !!nodes.length) && <div className="diagram-action">
      <button type="button" className="tool-btn bordered" onClick={() => {
        if (nodes.length && !window.confirm('Thay bản vẽ đang mở? Hãy lưu tệp .drawio nếu cần giữ lại.')) return;
        load(actionTemplate ?? blankDiagram());
      }}>{actionTemplate ? `Dùng mẫu ${actionTemplate.title}` : 'Tạo sơ đồ trống'}</button>
    </div>}
    {pages.length > 0 && <div className="diagram-action">
      <label>Chọn trang từ tệp diagrams.net <select value={page} disabled={importing} onChange={(event) => setPage(Number(event.target.value))}>
        {pages.map((item, i) => <option value={i} key={i}>{item.name}</option>)}
      </select></label>
      <button className="tool-btn primary" type="button" disabled={importing} onClick={() => void openPage()}>Mở trang</button>
      <button className="tool-btn" type="button" onClick={() => setPages([])}>Hủy</button>
    </div>}
    <div className="diagram-area">
      <div className="diagram-canvas" ref={board} aria-label="Khung vẽ sơ đồ">
        <ReactFlow key={revision} nodes={nodes} edges={edges} nodeTypes={nodeTypes} onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange} onInit={(instance) => { flow.current = instance; }}
          onConnect={(connection) => {
            if (connection.source === connection.target) return;
            setEdges((items) => items.length < 600 ? addEdge({
              ...connection, id: `e-${crypto.randomUUID()}`, type: 'smoothstep', data: { text: '' }, markerEnd: arrow, style: edgeStyle,
            }, items) : items);
          }}
          fitView fitViewOptions={{ padding: 0.22, maxZoom: 1.2 }} snapToGrid snapGrid={[12, 12]} minZoom={0.18} maxZoom={2.5}
          proOptions={{ hideAttribution: true }}>
          <Background gap={24} size={1} />
          <Controls showInteractive={false} />
        </ReactFlow>
        {!nodes.length && <div className="diagram-empty">Thêm một khối hoặc mở tệp .drawio để bắt đầu.</div>}
      </div>
      <aside className="diagram-inspector" aria-label="Thuộc tính sơ đồ">
        <button className="tool-btn bordered" type="button" onClick={() => void flow.current?.fitView()}><ZoomIn size={14} /> Vừa khung</button>
        {selectedNode && <>
          <label className="field">Nội dung khối
            <textarea value={selectedNode.data.text} maxLength={180} rows={3} onChange={(event) => changeNode({ text: event.target.value })} />
          </label>
          <div className="diagram-toolgroup" role="group" aria-label="Màu khối">
            {diagramColors.map((color, index) => <button key={color} type="button" className="diagram-swatch" style={{ backgroundColor: color }}
              aria-label={`Màu ${['xanh lam', 'xanh ngọc', 'vàng', 'tím', 'hồng', 'xám'][index]}`}
              aria-pressed={selectedNode.data.color.toUpperCase() === color} onClick={() => changeNode({ color })} />)}
          </div>
        </>}
        {!selectedNode && selectedEdge && <label className="field">Nhãn đường nối
          <input value={selectedEdge.data?.text ?? ''} maxLength={80} onChange={(event) => {
            const text = event.target.value;
            setEdges((items) => items.map((edge) => edge.id === selectedEdge.id ? { ...edge, data: { text }, label: text } : edge));
          }} />
        </label>}
        {(selectedNode || selectedEdge) ? <button className="tool-btn bordered" type="button" onClick={deleteSelected}><Trash2 size={14} /> Xóa lựa chọn</button>
          : <p>Kéo từ chấm bên phải hoặc dưới một khối sang chấm bên trái hoặc trên khối khác để nối.</p>}
      </aside>
    </div>
    <footer className="diagram-status" role="status">{status || `${nodes.length} khối · ${edges.length} đường nối · Bản nháp trên máy`}</footer>
  </section>;
}
