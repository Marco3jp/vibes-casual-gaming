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

/**
 * dismissable（外側のタップで閉じる）は、見るだけ・選ばずに閉じても何も失わないものだけ true にする。
 * 演出の途中のもの（ルーレット）、受け取るか選ぶまで閉じてはいけないもの（ログボ・コンティニュー）は false にし、
 * 閉じる手段は ✕ かボタンにする
 */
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

/** foot はシートの下に貼り付けて、中身が長くてもいつも見えるようにする（購入のボタンなど） */
export function Sheet({ title, children, foot, onClose, class: cls, closable = true }: { title?: ComponentChildren; children: ComponentChildren; foot?: ComponentChildren; onClose?: () => void; class?: string; closable?: boolean }) {
  return (
    <div class={`sheet ${cls ?? ""}`}>
      {title && (
        <div class="sheet-head">
          <div class="sheet-title">{title}</div>
          {closable && (
            <button class="x" onClick={() => (onClose ? onClose() : closeModal())}>
              ✕
            </button>
          )}
        </div>
      )}
      <div class="sheet-body">{children}</div>
      {foot && <div class="sheet-foot">{foot}</div>}
    </div>
  );
}
