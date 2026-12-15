import type { User } from "./planTypes";

export function readDemoUser(): User | null {
  try {
    return JSON.parse(
      localStorage.getItem("taraplano-demo-user") ?? "null",
    ) as User | null;
  } catch {
    return null;
  }
}
