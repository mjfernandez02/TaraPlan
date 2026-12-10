import type { Screen } from "./appTypes";

export function redirectToSignIn(
  path: string,
  rememberPath: (path: string) => void,
  navigate: (path: string, screen: Screen) => void,
) {
  rememberPath(path);
  navigate("/signin", "signin");
}
