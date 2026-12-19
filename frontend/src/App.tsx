import { useMemo } from "react";
import "./App.css";
import EventDetails from "./EventDetails";
import Settings, { MenuIcon } from "./Settings";
import Brand from "./components/Brand";
import useAppController from "./hooks/useAppController";
import CreatePlanPage from "./pages/CreatePlanPage";
import HomePage from "./pages/HomePage";
import InvitationPage from "./pages/InvitationPage";
import PlanPage from "./pages/PlanPage";
import PlansPage from "./pages/PlansPage";
import SignInPage from "./pages/SignInPage";
import type { Plan, User } from "./planTypes";
import { supabase } from "./supabase";

export default function App() {
  const app = useAppController();
  const heading = useMemo(
    () =>
      app.screen === "create"
        ? "Start with the basics"
        : "Plans worth looking forward to.",
    [app.screen],
  );

  const openPlan = (plan: Plan) => {
    app.setActivePlan(plan);
    app.navigate(
      `/plans/${plan.id}${plan.finalizedAt ? "/event" : ""}`,
      plan.finalizedAt ? "event" : "plan",
    );
  };
  const updatePlan = (plan: Plan) => {
    app.setActivePlan(plan);
    app.setPlans((current) =>
      current.map((item) => (item.id === plan.id ? plan : item)),
    );
  };
  const leavePlan = () => {
    if (app.activePlan) {
      app.setPlans((current) => current.filter((item) => item.id !== app.activePlan?.id));
      app.setActivePlan(null);
      app.navigate("/plans", "plans");
      app.setNotice("You left the plan.");
    }
  };
  const updateUser = (user: User) => {
    app.setUser(user);
  };

  if (app.screen === "callback")
    return (
      <main className="auth-screen">
        <section className="auth-card" aria-live="polite">
          <span className="eyebrow">SECURE SIGN IN</span>
          <h1>Finishing your sign in…</h1>
          <p>We’re checking your email link and loading your TaraPlan account.</p>
        </section>
      </main>
    );

  if (app.screen === "signin")
    return (
      <SignInPage
        loading={app.loading}
        notice={app.notice}
        onSignIn={app.signIn}
        onHome={() => app.navigate("/", "home")}
      />
    );
  if (app.screen === "home")
    return (
      <HomePage
        signedIn={Boolean(app.user)}
        notice={app.notice}
        onHome={() => app.navigate("/", "home")}
        onSignIn={() =>
          app.user
            ? app.navigate("/plans", "plans")
            : app.navigate("/signin", "signin")
        }
        onMakePlan={() =>
          app.user
            ? app.navigate("/plans/new", "create")
            : app.requireSignIn("/plans/new")
        }
        onSeePlans={() =>
          app.user
            ? app.navigate("/plans", "plans")
            : app.requireSignIn("/plans")
        }
      />
    );
  if (app.screen === "invite")
    return (
      <InvitationPage
        plan={app.invite}
        loading={app.loading}
        notice={app.notice}
        onHome={() => app.navigate("/", "home")}
        onJoin={() => void app.respond("joined")}
        onDecline={() => void app.respond("declined")}
        onOpenPlan={openPlan}
      />
    );

  const deleteAccount = () => {
    void supabase?.auth.signOut();
    app.setUser(null);
    app.setPlans([]);
    app.setActivePlan(null);
    localStorage.removeItem("taraplano-demo-user");
    localStorage.removeItem("ambagan-demo-user");
    app.navigate("/", "home");
    app.setNotice("The demo account and its plans were deleted.");
  };
  const signOut = () => {
    app.setConfirmLogout(false);
    void supabase?.auth.signOut();
    app.setUser(null);
    localStorage.removeItem("taraplano-demo-user");
    localStorage.removeItem("ambagan-demo-user");
    app.navigate("/", "home");
    app.setNotice("You’re signed out.");
  };

  return (
    <main className="workspace">
      <header className="workspace-header">
        <Brand onClick={() => app.navigate("/plans", "plans")} />
        <nav>
          <button
            className={app.screen === "plans" ? "nav-active" : ""}
            onClick={() => app.navigate("/plans", "plans")}
          >
            My plans
          </button>
        </nav>
        <div className="user-menu">
          <button
            className="profile-trigger"
            aria-haspopup="menu"
            aria-expanded={app.accountMenuOpen}
            onClick={() => app.setAccountMenuOpen((open) => !open)}
          >
            <span>{app.user?.displayName}</span>
            <span className="avatar">
              <MenuIcon name="person" />
            </span>
          </button>
          {app.accountMenuOpen && (
            <div className="account-menu" role="menu">
              <div className="account-menu-person">
                <strong>{app.user?.displayName}</strong>
                <span>{app.user?.email}</span>
              </div>
              <button
                role="menuitem"
                onClick={() => {
                  app.setAccountMenuOpen(false);
                  app.navigate("/", "home");
                }}
              >
                <MenuIcon name="home" />
                <span>Go home</span>
              </button>
              <button
                role="menuitem"
                onClick={() => {
                  app.setAccountMenuOpen(false);
                  app.navigate("/settings", "settings");
                }}
              >
                <MenuIcon name="settings" />
                <span>Settings</span>
              </button>
              <button
                role="menuitem"
                className="account-logout"
                onClick={() => {
                  app.setAccountMenuOpen(false);
                  app.setConfirmLogout(true);
                }}
              >
                <MenuIcon name="logout" />
                <span>Log out</span>
              </button>
              <button
                className="account-delete-link"
                role="menuitem"
                onClick={() => {
                  app.setAccountMenuOpen(false);
                  app.navigate("/settings?delete=1", "settings");
                }}
              >
                <MenuIcon name="trash" />
                <span>Delete account</span>
              </button>
            </div>
          )}
        </div>
      </header>
      {app.screen === "event" && app.activePlan && app.user ? (
        <EventDetails
          plan={app.activePlan}
          user={app.user}
          onPlanChange={updatePlan}
          onBack={() => app.navigate("/plans", "plans")}
          onDelete={() => {
            app.setPlans((items) =>
              items.filter((item) => item.id !== app.activePlan?.id),
            );
            app.setActivePlan(null);
            app.navigate("/plans", "plans");
          }}
          onLeave={leavePlan}
          notify={app.setNotice}
        />
      ) : (
        <div className="workspace-content">
          {app.screen === "plans" && (
            <PlansPage
              heading={heading}
              loading={app.loading}
              plans={app.plans}
              onNewPlan={() => app.navigate("/plans/new", "create")}
              onOpenPlan={openPlan}
            />
          )}
          {app.screen === "create" && (
            <CreatePlanPage
              heading={heading}
              loading={app.loading}
              onBack={() => app.navigate("/plans", "plans")}
              onCreate={app.createPlan}
            />
          )}
          {app.screen === "settings" && app.user && (
            <Settings
              user={app.user}
              onUserChange={updateUser}
              onDeleteAccount={deleteAccount}
              onBack={() => app.navigate("/plans", "plans")}
              notify={app.setNotice}
              openDeleteOnLoad={window.location.search.includes("delete=1")}
            />
          )}
          {app.screen === "plan" && app.activePlan && app.user && (
            <PlanPage
              plan={app.activePlan}
              user={app.user}
              loading={app.loading}
              onBack={() => app.navigate("/plans", "plans")}
              onInvite={app.copyInvite}
              onSaveAvailability={app.saveAvailability}
              onSuggestTime={app.suggestTime}
              onEditTimeSuggestion={app.editTimeSuggestion}
              onDeleteTimeSuggestion={app.deleteTimeSuggestion}
              onPlanChange={updatePlan}
              onOpenEvent={() =>
                app.navigate(`/plans/${app.activePlan!.id}/event`, "event")
              }
              notify={app.setNotice}
              onLeave={leavePlan}
            />
          )}
        </div>
      )}
      {app.notice && (
        <div className="toast" role="status">
          {app.notice}
        </div>
      )}
      {app.confirmLogout && (
        <div
          className="dialog-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget)
              app.setConfirmLogout(false);
          }}
        >
          <section
            className="dialog-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="logout-title"
          >
            <h2 id="logout-title">Log out?</h2>
            <p>You can sign back in to see your plans again.</p>
            <div className="dialog-actions">
              <button
                className="button quiet"
                onClick={() => app.setConfirmLogout(false)}
              >
                Stay signed in
              </button>
              <button className="button primary" onClick={signOut}>
                Log out
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
