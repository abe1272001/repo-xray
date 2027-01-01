export interface CancelStore {
  register(runId: string, controller: AbortController): void;
  cancel(runId: string): boolean;
  unregister(runId: string): void;
  has(runId: string): boolean;
}

export class InMemoryCancelStore implements CancelStore {
  private readonly controllers = new Map<string, AbortController>();

  register(runId: string, controller: AbortController): void {
    this.controllers.set(runId, controller);
  }

  cancel(runId: string): boolean {
    const controller = this.controllers.get(runId);
    if (!controller) {
      return false;
    }
    controller.abort(new Error("Run cancelled by user."));
    this.controllers.delete(runId);
    return true;
  }

  unregister(runId: string): void {
    this.controllers.delete(runId);
  }

  has(runId: string): boolean {
    return this.controllers.has(runId);
  }
}

export const defaultCancelStore: CancelStore = new InMemoryCancelStore();
