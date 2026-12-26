// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { useState } from 'react';
import { ArrowUpRight, Pin, Search, X, type LucideIcon } from 'lucide-react';
import { foldSearch } from '@domain/accounting/scanReview';

export interface LauncherItem<Id extends string> {
  id: Id;
  title: string;
  description: string;
  category: string;
  color: 'blue' | 'green' | 'rose' | 'violet' | 'teal' | 'amber';
  icon: LucideIcon;
  keywords?: string;
}

export function ToolLauncher<Id extends string>({ items, label, onOpen, pinned, onPin }: {
  items: readonly LauncherItem<Id>[];
  label: string;
  onOpen: (id: Id) => void;
  pinned?: ReadonlySet<Id>;
  onPin?: (id: Id) => void;
}) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const terms = foldSearch(query.trim()).split(/\s+/).filter(Boolean);
  const categories = [...new Set(items.map((item) => item.category))];
  const filtered = items.filter((item) => {
    if (category === 'Ghim' && !pinned?.has(item.id)) return false;
    if (category && category !== 'Ghim' && item.category !== category) return false;
    const searchable = foldSearch([item.title, item.description, item.category, item.keywords].join(' '));
    return terms.every((term) => searchable.includes(term));
  });

  return <section className="launch-tools" aria-label={label}>
    <div className="launch-controls">
      <div className="launch-filters" role="group" aria-label="Lọc công cụ">
        {['', ...categories, ...(pinned ? ['Ghim'] : [])].map((group) => <button type="button" key={group} aria-pressed={category === group}
          className={`launch-filter${category === group ? ' is-current' : ''}`} onClick={() => setCategory(group)}>
          {group === 'Ghim' && <Pin size={13} aria-hidden />}{group || 'Tất cả'}
        </button>)}
      </div>
      <label className="launch-search">
        <Search aria-hidden size={17} />
        <input type="search" placeholder="Tìm công cụ…" aria-label="Tìm công cụ" value={query} onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && filtered.length === 1) onOpen(filtered[0].id); }} />
        {query && <button type="button" aria-label="Xóa từ khóa" onClick={() => setQuery('')}><X size={16} /></button>}
      </label>
    </div>
    {filtered.length ? <ul className="launch-grid">{filtered.map(({ id, title, description, color, icon: Icon }) => {
      const isPinned = pinned?.has(id) ?? false;
      return <li className="launch-tile" data-tone={color} key={id}>
        <button className="launch-open" type="button" onClick={() => onOpen(id)}>
          <span className="launch-icon"><Icon aria-hidden size={23} strokeWidth={1.8} /></span>
          <span className="launch-text"><strong>{title}</strong><span>{description}</span></span>
          <ArrowUpRight className="launch-arrow" aria-hidden size={17} />
        </button>
        {onPin && <button className={`launch-pin${isPinned ? ' is-pinned' : ''}`} type="button" aria-pressed={isPinned}
          aria-label={`${isPinned ? 'Bỏ ghim' : 'Ghim'} ${title}`} onClick={() => onPin(id)}><Pin size={15} aria-hidden /></button>}
      </li>;
    })}</ul> : <p className="launch-empty" role="status">{category === 'Ghim' && !terms.length ? 'Chưa ghim công cụ nào.' : 'Không tìm thấy công cụ phù hợp.'}</p>}
  </section>;
}
