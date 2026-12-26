// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, type LucideIcon } from 'lucide-react';
import { ToolLauncher, type LauncherItem } from './ToolLauncher';

export function ModuleLauncher({ title, description, icon: Icon, items, initialAction, children }: {
  title: string;
  description: string;
  icon: LucideIcon;
  items: readonly LauncherItem<string>[];
  initialAction?: string;
  children: (action?: string) => ReactNode;
}) {
  const [action, setAction] = useState(initialAction);
  const [open, setOpen] = useState(Boolean(initialAction));
  const work = useRef<HTMLDivElement>(null);
  const landing = useRef<HTMLDivElement>(null);
  const current = items.find((item) => item.id === action);

  useEffect(() => {
    if (!open || !action || !work.current) return;
    const root = work.current;
    root.focus({ preventScroll: true });
    const reveal = () => {
      const target = root.querySelector(`[data-launch-target="${action}"]`);
      if (!target) return;
      if (target instanceof HTMLDetailsElement) target.open = true;
      target.scrollIntoView?.({ block: 'nearest' });
      return true;
    };
    if (reveal()) return;
    const observer = new MutationObserver(() => { if (reveal()) observer.disconnect(); });
    observer.observe(root, { subtree: true, childList: true });
    return () => observer.disconnect();
  }, [action, open]);

  return <div className="module-page launch-page">
    <div className="module-scroll launch-scroll" hidden={open} ref={landing} tabIndex={-1}>
      <div className="launch-shell">
        <header className="launch-hero launch-module-hero" data-tone={items[0]?.color}>
          <div><h1>{title}</h1><p>{description}</p></div>
          <span className="module-hero-icon"><Icon size={44} strokeWidth={1.55} aria-hidden /></span>
        </header>
        <ToolLauncher label={title} items={items} onOpen={(id) => { setAction(id); setOpen(true); }} />
      </div>
    </div>
    {action && <div className="launch-workbench" ref={work} hidden={!open} tabIndex={-1}>
      <div className="launch-workbar">
        <button className="launch-back" type="button" onClick={() => {
          setOpen(false);
          requestAnimationFrame(() => landing.current?.focus({ preventScroll: true }));
        }}><ArrowLeft size={16} aria-hidden /> Tất cả công cụ</button>
        <span>{current?.title}</span>
      </div>
      {children(open ? action : undefined)}
    </div>}
  </div>;
}
