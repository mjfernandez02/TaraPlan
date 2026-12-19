import { useCallback, useEffect, useState, type FormEvent } from "react";
import { postJson as json, request } from "../api";
import type { Plan, User } from "../planTypes";
import type { Screen } from "../appTypes";
import { shareInvite } from "../inviteLinks";
import { readDemoUser } from "../demoSession";
import useNoticeTimeout from "./useNoticeTimeout";
import useNavigation from "./useNavigation";
import { redirectToSignIn } from "../signInFlow";
import { supabase } from "../supabase";

export default function useAppController() {
  const [user, setUser] = useState<User | null>(() =>
    supabase || !import.meta.env.DEV ? null : readDemoUser(),
  );
  const [screen, setScreen] = useState<Screen>(() =>
    window.location.pathname === "/auth/callback" ? "callback" : "home",
  );
  const navigate = useNavigation(setScreen);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [activePlan, setActivePlan] = useState<Plan | null>(null);
  const [invite, setInvite] = useState<Plan | null>(null);
  const [inviteToken, setInviteToken] = useState("");
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState("");
  const [afterSignIn, setAfterSignIn] = useState("");
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    const subscription = supabase.auth.onAuthStateChange((event, session) => {
      window.setTimeout(() => {
        if (event === "SIGNED_OUT" || !session) {
          setUser(null);
          if (window.location.pathname === "/auth/callback") {
            window.history.replaceState({}, "", "/signin");
            setScreen("signin");
            setNotice(
              "This sign-in link could not be verified. It may have expired or already been used. Request a fresh link and open it in the same browser.",
            );
          }
          return;
        }
        if (event !== "SIGNED_IN" && event !== "INITIAL_SESSION") return;
        void request<{ user: User }>("/auth/me")
          .then(({ user: signedInUser }) => {
            if (window.location.pathname === "/auth/callback") {
              const queryTarget = new URLSearchParams(window.location.search).get("next");
              const storedTarget = sessionStorage.getItem("taraplano-return-to");
              const target = queryTarget ?? storedTarget ?? "/plans";
              const safeTarget = target.startsWith("/") && !target.startsWith("//")
                ? target
                : "/plans";
              sessionStorage.removeItem("taraplano-return-to");
              window.history.replaceState({}, "", safeTarget);
              const targetPath = new URL(safeTarget, window.location.origin).pathname;
              if (targetPath === "/plans/new") setScreen("create");
              else if (targetPath === "/settings") setScreen("settings");
              else if (targetPath.startsWith("/plans/")) setScreen("plans");
              else if (targetPath.startsWith("/invite/")) setScreen("invite");
              else if (targetPath === "/plans") setScreen("plans");
              else setScreen("home");
            }
            setUser(signedInUser);
            setNotice(`Welcome, ${signedInUser.displayName.split(" ")[0]}.`);
          })
          .catch((error) => {
            setUser(null);
            if (window.location.pathname === "/auth/callback") {
              window.history.replaceState({}, "", "/signin");
              setScreen("signin");
              setNotice(
                error instanceof Error
                  ? `Your email link was verified, but TaraPlan could not load your account: ${error.message}`
                  : "Your email link was verified, but TaraPlan could not load your account. Please try again shortly.",
              );
              return;
            }
            setNotice(error instanceof Error ? error.message : "Could not finish signing in.");
          });
      }, 0);
    });
    return () => subscription.data.subscription.unsubscribe();
  }, []);

  const loadInvite = useCallback(async (token: string, userId?: string) => {
    setInviteToken(token);
    setLoading(true);
    try {
      const result = await request<{ plan: Plan }>(
        `/invites/${encodeURIComponent(token)}${userId ? `?userId=${encodeURIComponent(userId)}` : ""}`,
      );
      setInvite(result.plan);
      setScreen("invite");
    } catch (error) {
      setInvite(null);
      setNotice(
        error instanceof Error
          ? error.message
          : "Could not open this invitation.",
      );
      setScreen("invite");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const syncRoute = () => {
      const path = window.location.pathname;
      if (path === "/auth/callback") {
        setScreen("callback");
        return;
      }
      const token = path.match(/^\/invite\/([^/]+)/)?.[1];
      const planId = path.match(/^\/plans\/([^/]+)/)?.[1];
      const isEvent = Boolean(planId && path.endsWith("/event"));
      if (token) {
        void loadInvite(decodeURIComponent(token), user?.id);
        return;
      }
      if (planId && user) {
        setLoading(true);
        void request<{ plan: Plan }>(
          `/plans/${encodeURIComponent(planId)}?userId=${encodeURIComponent(user.id)}`,
        )
          .then(({ plan }) => {
            setActivePlan(plan);
            const showEvent = Boolean(plan.finalizedAt);
            setScreen(showEvent ? "event" : "plan");
            if (showEvent && !isEvent)
              window.history.replaceState({}, "", `/plans/${plan.id}/event`);
            if (!showEvent && isEvent)
              window.history.replaceState({}, "", `/plans/${plan.id}`);
          })
          .catch((error) =>
            setNotice(
              error instanceof Error
                ? error.message
                : "Could not open this plan.",
            ),
          )
          .finally(() => setLoading(false));
        return;
      }
      if (path === "/settings") setScreen(user ? "settings" : "signin");
      else if (path === "/plans") setScreen(user ? "plans" : "signin");
      else if (path === "/plans/new") setScreen(user ? "create" : "signin");
      else setScreen(user ? "plans" : "home");
    };
    syncRoute();
    window.addEventListener("popstate", syncRoute);
    return () => window.removeEventListener("popstate", syncRoute);
  }, [loadInvite, user]);

  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    void request<{ plans: Plan[] }>(
      `/plans?userId=${encodeURIComponent(user.id)}`,
      { signal: controller.signal },
    )
      .then(({ plans: nextPlans }) => {
        if (!controller.signal.aborted) setPlans(nextPlans);
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        setNotice(
          error instanceof Error ? error.message : "Could not load your plans.",
        );
      });
    return () => controller.abort();
  }, [user]);
  useNoticeTimeout(notice, setNotice);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setLoading(true);
    try {
      if (supabase) {
        const email = String(form.get("email") ?? "").trim().toLowerCase();
        const displayName = String(form.get("name") ?? "").trim();
        const target = sessionStorage.getItem("taraplano-return-to") ?? "/plans";
        const callback = new URL("/auth/callback", window.location.origin);
        callback.searchParams.set("next", target);
        const { error } = await supabase.auth.signInWithOtp({
          email,
          options: {
            emailRedirectTo: callback.toString(),
            shouldCreateUser: true,
            data: { display_name: displayName },
          },
        });
        if (error) throw error;
        setNotice("A sign-in link is on its way. Check your email to continue.");
        return;
      }
      if (!import.meta.env.DEV)
        throw new Error("Sign-in is not configured yet. Ask the app owner to finish Supabase Auth setup.");
      const result = await request<{ user: User }>(
        "/dev/sign-in",
        json({ displayName: form.get("name"), email: form.get("email") }),
      );
      setUser(result.user);
      localStorage.setItem("taraplano-demo-user", JSON.stringify(result.user));
      localStorage.setItem("ambagan-demo-user", JSON.stringify(result.user));
      if (afterSignIn) {
        const target = afterSignIn;
        setAfterSignIn("");
        window.history.replaceState({}, "", target);
        if (target.startsWith("/invite/"))
          void loadInvite(
            decodeURIComponent(target.split("/").pop() ?? ""),
            result.user.id,
          );
        else navigate("/plans", "plans");
      } else navigate("/plans", "plans");
      setNotice(`Welcome, ${result.user.displayName.split(" ")[0]}.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not sign in.");
    } finally {
      setLoading(false);
    }
  }
  const requireSignIn = (path = window.location.pathname) => {
    sessionStorage.setItem("taraplano-return-to", path);
    redirectToSignIn(path, setAfterSignIn, navigate);
  };
  async function createPlan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;
    const form = new FormData(event.currentTarget);
    const mode = String(form.get("dateMode")) as "poll" | "fixed";
    const dates =
      mode === "poll"
        ? [...new Set(form.getAll("dates").map(String).filter(Boolean))]
        : [];
    setLoading(true);
    try {
      const result = await request<{ plan: Plan }>(
        "/plans",
        json({
          userId: user.id,
          title: form.get("title"),
          note: form.get("note"),
          dateMode: mode,
          dates,
          fixedDate: form.get("fixedDate"),
          votingDeadline: form.get("votingDeadline"),
        }),
      );
      setPlans((old) => [result.plan, ...old]);
      setActivePlan(result.plan);
      navigate(`/plans/${result.plan.id}`, "plan");
      setNotice("Your plan is ready. Share the invite when you’re ready.");
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Could not create the plan.",
      );
    } finally {
      setLoading(false);
    }
  }
  async function respond(response: "joined" | "declined") {
    if (!user) {
      requireSignIn(`/invite/${inviteToken}`);
      return;
    }
    setLoading(true);
    try {
      const result = await request<{ plan: Plan }>(
        `/invites/${encodeURIComponent(inviteToken)}/respond`,
        json({ userId: user.id, response }),
      );
      if (response === "joined") {
        setActivePlan(result.plan);
        setPlans((old) => [
          result.plan,
          ...old.filter((p) => p.id !== result.plan.id),
        ]);
        navigate(
          `/plans/${result.plan.id}${result.plan.finalizedAt ? "/event" : ""}`,
          result.plan.finalizedAt ? "event" : "plan",
        );
        setNotice(
          result.plan.finalizedAt
            ? "You joined the event."
            : "You joined the plan. Pick every date you’re free.",
        );
      } else {
        setInvite({ ...invite!, viewerResponse: "declined" });
        setNotice(
          "You declined the invitation. You can change your response from this link.",
        );
      }
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "Could not save your response.",
      );
    } finally {
      setLoading(false);
    }
  }
  async function saveAvailability(dates: string[], times: string[] = []) {
    if (!user || !activePlan) return;
    setLoading(true);
    try {
      const result = await request<{ plan: Plan }>(
        `/plans/${activePlan.id}/availability`,
        json({ userId: user.id, dates, times }),
      );
      setActivePlan(result.plan);
      setPlans((old) =>
        old.map((item) => (item.id === result.plan.id ? result.plan : item)),
      );
      setNotice("Your availability is saved.");
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Could not save your dates.",
      );
    } finally {
      setLoading(false);
    }
  }
  async function suggestTime(time: string) {
    if (!user || !activePlan) return;
    setLoading(true);
    try {
      const result = await request<{ plan: Plan }>(
        `/plans/${activePlan.id}/time-suggestions`,
        json({ userId: user.id, time }),
      );
      setActivePlan(result.plan);
      setPlans((old) =>
        old.map((item) => (item.id === result.plan.id ? result.plan : item)),
      );
      setNotice("Time suggestion added. Vote for it if it works for you.");
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Could not suggest that time.",
      );
    } finally {
      setLoading(false);
    }
  }
  async function editTimeSuggestion(oldTime: string, newTime: string) {
    if (!user || !activePlan) return false;
    setLoading(true);
    try {
      const result = await request<{ plan: Plan }>(
        `/plans/${activePlan.id}/time-suggestions/edit`,
        json({ userId: user.id, oldTime, newTime }),
      );
      setActivePlan(result.plan);
      setPlans((old) => old.map((item) => item.id === result.plan.id ? result.plan : item));
      setNotice("Time suggestion updated. Everyone can vote for the new time.");
      return true;
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not edit that time suggestion.");
      return false;
    } finally {
      setLoading(false);
    }
  }
  async function deleteTimeSuggestion(time: string) {
    if (!user || !activePlan) return;
    setLoading(true);
    try {
      const result = await request<{ plan: Plan }>(
        `/plans/${activePlan.id}/time-suggestions/delete`,
        json({ userId: user.id, time }),
      );
      setActivePlan(result.plan);
      setPlans((old) => old.map((item) => item.id === result.plan.id ? result.plan : item));
      setNotice("Time suggestion removed. Votes for it were cleared.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not delete that time suggestion.");
    } finally {
      setLoading(false);
    }
  }
  const copyInvite = (plan: Plan) => shareInvite(plan, setNotice);

  return {
    user,
    setUser,
    screen,
    setScreen,
    plans,
    setPlans,
    activePlan,
    setActivePlan,
    invite,
    inviteToken,
    loading,
    setLoading,
    notice,
    setNotice,
    accountMenuOpen,
    setAccountMenuOpen,
    confirmLogout,
    setConfirmLogout,
    navigate,
    signIn,
    requireSignIn,
    createPlan,
    respond,
    saveAvailability,
    suggestTime,
    editTimeSuggestion,
    deleteTimeSuggestion,
    copyInvite,
    loadInvite,
  };
}
