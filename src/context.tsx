import { createContext, useContext } from "react";
import type { State, User } from "./types";
export interface AppContext {
  data: State;
  user: User;
  demo: boolean;
  refresh: () => Promise<void>;
  notify: (text: string, error?: boolean) => void;
  logout: () => Promise<void>;
}
export const Context = createContext<AppContext | null>(null);
export function useApp() {
  const context = useContext(Context);
  if (!context) throw new Error("Workspace not loaded");
  return context;
}
