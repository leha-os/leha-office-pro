// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { useEffect, useMemo, useState } from 'react';
import { useAppStore } from '@application/appStore';
import { exportProjectXml, scheduleProject, type ProjectTask } from '@domain/project/schedule';
import { downloadText, exportRecordsToXlsx } from '@infrastructure/fileAdapters';

const TEMPLATES = [
  { name: 'Chốt sổ tháng', tasks: ['Thu thập chứng từ', 'Đối chiếu sổ và sao kê', 'Rà soát điều chỉnh', 'Duyệt và khóa sổ'] },
  { name: 'Tuyển dụng và onboarding', tasks: ['Duyệt nhu cầu', 'Đăng tuyển và sàng lọc', 'Phỏng vấn', 'Nhận việc'] },
  { name: 'Triển khai dự án nội bộ', tasks: ['Chốt phạm vi', 'Hoàn thành thiết kế', 'Thực hiện và kiểm thử', 'Bàn giao'] },
  { name: 'Chuẩn bị quyết toán năm', tasks: ['Chốt chứng từ', 'Rà soát số dư', 'Lập hồ sơ', 'Phê duyệt và lưu'] },
  { name: 'Kiểm kê tài sản', tasks: ['Chốt danh mục', 'Kiểm đếm hiện trường', 'Đối chiếu chênh lệch', 'Ký biên bản'] },
  { name: 'Bàn giao nhân sự', tasks: ['Lập danh sách hồ sơ', 'Chuyển đầu việc và thiết bị', 'Xác nhận đầu mối', 'Hoàn tất bàn giao'] },
  { name: 'Tổ chức đào tạo nội bộ', tasks: ['Chốt mục tiêu', 'Soạn tài liệu và mời tham dự', 'Tổ chức và đánh giá', 'Tổng kết'] },
  { name: 'Chuẩn bị sự kiện công ty', tasks: ['Duyệt kế hoạch', 'Chốt địa điểm và nhà cung cấp', 'Tổng duyệt', 'Tổ chức sự kiện'] },
];

function fromTemplate(index: number) {
  const template = TEMPLATES[index];
  return {
    title: template.name,
    start: new Date().toLocaleDateString('sv-SE'),
    tasks: template.tasks.map((name, i): ProjectTask => ({
      id: i + 1, name, owner: '', days: [2, 5, 4, 0][i], predecessors: i ? [i] : [], progress: 0,
    })),
  };
}

export function ProjectModule() {
  const company = useAppStore((s) => s.activeCompanyId);
  return <ProjectEditor key={company} storageKey={`leha-project-${company}`} />;
}

function ProjectEditor({ storageKey }: { storageKey: string }) {
  const showToast = useAppStore((s) => s.showToast);
  const [plan, setPlan] = useState((): ReturnType<typeof fromTemplate> => {
    try { return JSON.parse(localStorage.getItem(storageKey) ?? 'null') ?? fromTemplate(0); }
    catch { return fromTemplate(0); }
  });
  const [template, setTemplate] = useState(0);
  const { tasks, title, start } = plan;
  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(plan)); }
    catch { showToast('Không thể lưu kế hoạch trên máy. Hãy xuất tệp để giữ bản hiện tại.'); }
  }, [plan, storageKey, showToast]);

  const result = useMemo(() => {
    try { return { rows: scheduleProject(start, tasks), error: '' }; }
    catch (error) { return { rows: [], error: error instanceof Error ? error.message : String(error) }; }
  }, [start, tasks]);
  const { rows, error } = result;
  const rowById = new Map(rows.map((task) => [task.id, task]));
  const dates = rows.flatMap((task) => [Date.parse(task.start), Date.parse(task.finish)]);
  const first = Math.min(...dates);
  const day = 86400000;
  const span = Math.max(...dates) - first + day;

  function update(id: number, patch: Partial<ProjectTask>) {
    setPlan({ ...plan, tasks: tasks.map((task) => task.id === id ? { ...task, ...patch } : task) });
  }

  function deleteTask(id: number) {
    if (!window.confirm(`Xóa việc #${id} và các liên kết tới việc này?`)) return;
    setPlan({ ...plan, tasks: tasks.filter((task) => task.id !== id).map((task) => ({
      ...task, predecessors: task.predecessors.filter((prev) => prev !== id),
    })) });
  }

  return <div className="module-page">
    <div className="module-header">
      <div><h1 className="module-title">Quản lý dự án</h1><p className="module-subtitle">Lịch thứ Hai đến thứ Sáu · Phụ thuộc hoàn thành–bắt đầu · 0 ngày là mốc</p></div>
      <div data-launch-target="templates" className="form-row" style={{ margin: 0 }}>
        <button type="button" className="tool-btn bordered" disabled={!rows.length} onClick={() => exportRecordsToXlsx(rows.map((task) => ({
          'Mã': task.id, 'Công việc': task.name, 'Phụ trách': task.owner, 'Bắt đầu': task.start, 'Kết thúc': task.finish,
          'Ngày làm việc': task.days, 'Phụ thuộc': task.predecessors.join(', '), 'Hoàn thành (%)': task.progress, 'Đường găng': task.critical ? 'Có' : '',
        })), 'TienDo', 'Tien-do.xlsx')}>Xuất Excel</button>
        <button type="button" className="tool-btn primary" disabled={!rows.length} onClick={() => downloadText(exportProjectXml(title, rows), 'Ke-hoach-Project.xml', 'application/xml')}>Xuất Project XML</button>
      </div>
    </div>
    <div className="module-scroll">
      <div className="card">
        <div className="form-row">
          <label className="field">Tên kế hoạch<input value={title} onChange={(e) => setPlan({ ...plan, title: e.target.value })} /></label>
          <label className="field">Ngày bắt đầu<input type="date" value={start} onChange={(e) => setPlan({ ...plan, start: e.target.value })} /></label>
          <label className="field">Mẫu kế hoạch<select value={template} onChange={(e) => setTemplate(Number(e.target.value))}>
            {TEMPLATES.map((item, i) => <option key={item.name} value={i}>{item.name}</option>)}
          </select></label>
          <button type="button" className="tool-btn bordered" onClick={() => {
            if (window.confirm('Thay kế hoạch đang mở bằng mẫu đã chọn?')) setPlan(fromTemplate(template));
          }}>Dùng mẫu</button>
        </div>
      </div>
      <div className="card">
        <div className="form-row">
          <h2 data-launch-target="tasks" className="card-title">Công việc</h2>
          <button type="button" className="tool-btn primary" style={{ marginLeft: 'auto' }} disabled={tasks.length >= 500} onClick={() => setPlan({
            ...plan, tasks: [...tasks, { id: Math.max(0, ...tasks.map((task) => task.id)) + 1, name: 'Công việc mới', owner: '', days: 1, predecessors: [], progress: 0 }],
          })}>Thêm việc</button>
        </div>
        {error && <p role="alert" className="tag err">{error}</p>}
        <div className="data-table-wrap"><table className="data-table project-table">
          <thead><tr><th>Mã</th><th>Công việc</th><th>Phụ trách</th><th>Ngày</th><th>Mã phụ thuộc</th><th>% xong</th><th>Bắt đầu</th><th>Kết thúc</th><th /></tr></thead>
          <tbody>{tasks.map((task) => <tr key={task.id}>
            <td>#{task.id}</td>
            <td><input aria-label={`Tên việc ${task.id}`} value={task.name} onChange={(e) => update(task.id, { name: e.target.value })} /></td>
            <td><input aria-label={`Phụ trách việc ${task.id}`} value={task.owner} onChange={(e) => update(task.id, { owner: e.target.value })} /></td>
            <td><input aria-label={`Số ngày việc ${task.id}`} type="number" min={0} max={1000} value={task.days} onChange={(e) => update(task.id, { days: Number(e.target.value) })} /></td>
            <td><input key={`deps-${task.predecessors.join(',')}`} aria-label={`Phụ thuộc việc ${task.id}`} defaultValue={task.predecessors.join(', ')} placeholder="1, 2" onBlur={(e) => update(task.id, {
              predecessors: e.target.value.split(',').map((value) => value.trim()).filter(Boolean).map((value) => /^\d+$/.test(value) ? Number(value) : -1),
            })} /></td>
            <td><input aria-label={`Tiến độ việc ${task.id}`} type="number" min={0} max={100} value={task.progress} onChange={(e) => update(task.id, { progress: Math.max(0, Math.min(100, Math.round(Number(e.target.value)))) })} /></td>
            <td>{rowById.get(task.id)?.start ?? '—'}</td><td>{rowById.get(task.id)?.finish ?? '—'}</td>
            <td><button type="button" className="tool-btn bordered" onClick={() => deleteTask(task.id)}>Xóa</button></td>
          </tr>)}</tbody>
        </table></div>
      </div>
      {rows.length > 0 && <div className="card">
        <h2 data-launch-target="gantt" className="card-title">Biểu đồ Gantt</h2>
        <p>Đỏ: đường găng · Xanh: công việc khác · Dấu chấm: mốc bàn giao</p>
        {rows.map((task) => <div className="project-gantt-row" key={task.id}>
          <span title={task.name}>#{task.id} {task.name}</span>
          <div className="project-gantt-track">
            <div title={`${task.start} → ${task.finish} · ${task.progress}%`} style={{
              position: 'absolute', left: `${(Date.parse(task.start) - first) * 100 / span}%`,
              height: '100%', minWidth: task.days ? 2 : 8, width: task.days ? `${(Date.parse(task.finish) - Date.parse(task.start) + day) * 100 / span}%` : 8,
              background: task.critical ? '#ba3443' : '#2b67b0', borderRadius: 4, overflow: 'hidden',
            }}><div style={{ width: `${task.progress}%`, height: '100%', background: '#ffffff64' }} /></div>
          </div>
          <span>{task.start} → {task.finish}</span>
        </div>)}
      </div>}
    </div>
  </div>;
}
