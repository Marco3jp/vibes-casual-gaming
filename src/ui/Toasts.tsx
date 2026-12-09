import { useEffect, useState } from "preact/hooks";
import { ui } from "../core/economy";

interface T {
  id: number;
  text: string;
  icon?: string;
}
let seq = 0;

export function Toasts() {
  const [list, setList] = useState<T[]>([]);
  useEffect(
    () =>
      ui.on("toast", (e) => {
        const id = ++seq;
        setList((l) => [...l.slice(-2), { id, ...e }]);
        setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), 2600);
      }),
    [],
  );
  return (
    <div class="toasts">
      {list.map((t) => (
        <div class="toast" key={t.id}>
          {t.icon && <span>{t.icon}</span>} {t.text}
        </div>
      ))}
    </div>
  );
}
