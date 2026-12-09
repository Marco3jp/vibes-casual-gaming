import { useEffect, useState } from "preact/hooks";
import type { GameId } from "../core/items";

export type Route =
  | { name: "home" }
  | { name: "missions" }
  | { name: "pass" }
  | { name: "shop"; section?: string }
  | { name: "inventory" }
  | { name: "profile" }
  | { name: "catalog" }
  | { name: "settings" }
  | { name: "savedata" }
  | { name: "dev" }
  | { name: "game"; id: GameId };

let route: Route = { name: "home" };
const ls = new Set<() => void>();

export function go(r: Route) {
  route = r;
  for (const l of ls) l();
  window.scrollTo(0, 0);
}

export function current(): Route {
  return route;
}

export function useRoute(): Route {
  const [, setN] = useState(0);
  const force = () => setN((n) => n + 1);
  useEffect(() => {
    ls.add(force);
    return () => {
      ls.delete(force);
    };
  }, []);
  return route;
}
