import type { ComponentChildren, VNode } from "preact";
import { useEffect, useState } from "preact/hooks";

interface Entry {
  id: number;
  render: () => VNode;
  /** 背景を押して閉じられるか */
  dismissable: boolean;
  onClose?: () => void;
}

let stack: Entry[] = [];
let seq = 0;
const ls = new Set<() => void>();
const notify = () => ls.forEach((l) => l());

export function openModal(render: () => VNode, opt: { dismissable?: boolean; onClose?: () => void } = {}): number {
  const id = ++seq;
  stack = [...stack, { id, render, dismissable: opt.dismissable ?? true, onClose: opt.onClose }];
  notify();
  return id;
}

export function closeModal(id?: number) {
  const target = id ?? stack[stack.length - 1]?.id;
  const e = stack.find((x) => x.id === target);
  stack = stack.filter((x) => x.id !== target);
  notify();
  e?.onClose?.();
}

export function closeAll() {
  const old = stack;
  stack = [];
  notify();
  old.forEach((e) => e.onClose?.());
}

export function modalCount() {
  return stack.length;
}

export function ModalHost() {
  const [, setN] = useState(0);
  const force = () => setN((n) => n + 1);
  useEffect(() => {
    ls.add(force);
    return () => {
      ls.delete(force);
    };
  }, []);
  return (
    <>
      {stack.map((e) => (
        <div key={e.id} class="modal-back" onClick={(ev) => e.dismissable && ev.target === ev.currentTarget && closeModal(e.id)}>
          {e.render()}
        </div>
      ))}
    </>
  );
}

export function Sheet({ title, children, onClose, class: cls }: { title?: ComponentChildren; children: ComponentChildren; onClose?: () => void; class?: string }) {
  return (
    <div class={`sheet ${cls ?? ""}`}>
      {title && (
        <div class="sheet-head">
          <div class="sheet-title">{title}</div>
          <button class="x" onClick={() => (onClose ? onClose() : closeModal())}>
            ✕
          </button>
        </div>
      )}
      <div class="sheet-body">{children}</div>
    </div>
  );
}
