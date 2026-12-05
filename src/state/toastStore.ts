import { create } from 'zustand';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface Toast {
  id: number;
  title: string;
  description?: string;
  kind: 'achievement' | 'info';
  persistent?: boolean;
  action?: ToastAction;
}

let nextId = 1;
const MAX_TOASTS = 3;

interface ToastStore {
  toasts: Toast[];
  push(t: Omit<Toast, 'id'>): void;
  dismiss(id: number): void;
}

export const useToasts = create<ToastStore>((set) => ({
  toasts: [],
  push(t) {
    const id = nextId++;
    // caps the stack: beyond MAX_TOASTS, the oldest ones are evicted
    set((s) => ({ toasts: [...s.toasts.slice(-(MAX_TOASTS - 1)), { ...t, id }] }));
    if (!t.persistent) {
      setTimeout(() => {
        set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) }));
      }, 5000);
    }
  },
  dismiss(id) {
    set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) }));
  },
}));
