import { useCallback, useEffect, useState, type FormEvent } from "react";
import { postJson as json, request } from "../api";
import type { Plan, User } from "../planTypes";
import type { Screen } from "../appTypes";
import { shareInvite } from "../inviteLinks";
import { readDemoUser } from "../demoSession";
import useNoticeTimeout from "./useNoticeTimeout";
import useNavigation from "./useNavigation";
import { redirectToSignIn } from "../signInFlow";

export default function useAppController() {
  const [user, setUser] = useState<User | null>(readDemoUser);
  const [screen, setScreen] = useState<Screen>("home");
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
      const result = await request<{ user: User }>(
        "/dev/sign-in",
        json({ displayName: form.get("name"), email: form.get("email") }),
      );
      setUser(result.user);
      localStorage.setItem("taraplan-demo-user", JSON.stringify(result.user));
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
  const requireSignIn = (path = window.location.pathname) =>
    redirectToSignIn(path, setAfterSignIn, navigate);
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
  async function saveAvailability(dates: string[]) {
    if (!user || !activePlan) return;
    setLoading(true);
    try {
      const result = await request<{ plan: Plan }>(
        `/plans/${activePlan.id}/availability`,
        json({ userId: user.id, dates }),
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
  async function addDates(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !activePlan) return;
    const data = new FormData(event.currentTarget);
    const dates = data.getAll("moreDates").map(String).filter(Boolean);
    setLoading(true);
    const formElement = event.currentTarget;
    const votingDeadline = String(data.get("votingDeadline") ?? "");
    try {
      const result = await request<{ plan: Plan }>(
        `/plans/${activePlan.id}/dates`,
        json({ userId: user.id, dates, votingDeadline }),
      );
      setActivePlan(result.plan);
      setPlans((old) =>
        old.map((item) => (item.id === result.plan.id ? result.plan : item)),
      );
      formElement.reset();
      setNotice("New date options added. Ask everyone to review them.");
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Could not add dates.",
      );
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
    addDates,
    copyInvite,
    loadInvite,
  };
}

