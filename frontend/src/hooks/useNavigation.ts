import type { Dispatch, SetStateAction } from "react";
import type { Screen } from "../appTypes";

export default function useNavigation(
  setScreen: Dispatch<SetStateAction<Screen>>,
) {
  return (path: string, next: Screen) => {
    window.history.pushState({}, "", path);
    setScreen(next);
    window.scrollTo(0, 0);
  };
}
