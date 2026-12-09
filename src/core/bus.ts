type Handler<T> = (payload: T) => void;

/** 画面の外（経済やミッションの処理）から UI に知らせるための小さな通知の仕組み */
export class Bus<Events extends Record<string, unknown>> {
  private handlers = new Map<keyof Events, Set<Handler<never>>>();
  on<K extends keyof Events>(name: K, h: Handler<Events[K]>): () => void {
    let set = this.handlers.get(name);
    if (!set) this.handlers.set(name, (set = new Set()));
    set.add(h as Handler<never>);
    return () => set!.delete(h as Handler<never>);
  }
  emit<K extends keyof Events>(name: K, payload: Events[K]) {
    for (const h of this.handlers.get(name) ?? []) (h as Handler<Events[K]>)(payload);
  }
}
