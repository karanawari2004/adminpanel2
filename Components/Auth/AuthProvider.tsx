"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  getAuthSnapshot,
  logoutUser,
  subscribeAuthStore,
} from "@/lib/authStore";
import {
  ClubRecord,
  clubsMatch,
  isAllClubs,
  useClubs,
} from "@/lib/clubStore";
import {
  Action,
  getFirstPermittedRoute,
  getRouteRequirement,
  hasPermission,
  MODULE_LABEL_MAP,
  ModuleKey,
  PublicUser,
} from "@/lib/rbac";

const SELECTED_CLUB_KEY = "rz-selected-club";

type AuthContextValue = {
  user: PublicUser | null;
  loading: boolean;
  needsSetup: boolean;
  can: (moduleKey: ModuleKey, action?: Action) => boolean;
  clubs: ClubRecord[];
  accessibleClubs: ClubRecord[];
  isClubRestricted: boolean;
  selectedClub: string;
  setSelectedClub: (clubName: string) => void;
  canAccessClub: (clubName?: string | null) => boolean;
  refreshSession: () => void;
  logout: () => void;
};

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  needsSetup: false,
  can: () => false,
  clubs: [],
  accessibleClubs: [],
  isClubRestricted: false,
  selectedClub: "",
  setSelectedClub: () => {},
  canAccessClub: () => false,
  refreshSession: () => {},
  logout: () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}

const CHANNEL_NAME = "rz-auth-sync";

export default function AuthProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const clubs = useClubs();
  const [storedSelectedClub, setStoredSelectedClub] = useState("");
  const [state, setState] = useState<{
    loaded: boolean;
    needsSetup: boolean;
    user: PublicUser | null;
  }>({
    loaded: false,
    needsSetup: false,
    user: null,
  });

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SELECTED_CLUB_KEY);
      if (saved) {
        const t = window.setTimeout(() => setStoredSelectedClub(saved), 0);
        return () => window.clearTimeout(t);
      }
    } catch {
      // storage blocked
    }
  }, []);

  const isLoginPage = pathname === "/Login";

  const refreshSession = useCallback(() => {
    const snap = getAuthSnapshot();
    setState({
      loaded: true,
      needsSetup: snap.needsSetup,
      user: snap.user,
    });
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      refreshSession();
    }, 0);

    const unsubscribe = subscribeAuthStore(refreshSession);

    const onStorage = () => refreshSession();
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", onStorage);

    let ch: BroadcastChannel | null = null;
    try {
      ch = new BroadcastChannel(CHANNEL_NAME);
      ch.onmessage = () => refreshSession();
    } catch {
      // BroadcastChannel unavailable
    }

    return () => {
      window.clearTimeout(timer);
      unsubscribe();
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", onStorage);
      ch?.close();
    };
  }, [refreshSession]);

  const logout = useCallback(() => {
    logoutUser();
    router.replace("/Login");
  }, [router]);

  // Guard routes immediately when auth state resolves
  useEffect(() => {
    if (!state.loaded) return;
    if (!state.user && !isLoginPage) {
      const next =
        pathname && pathname !== "/"
          ? `?next=${encodeURIComponent(pathname)}`
          : "";
      router.replace(`/Login${next}`);
      return;
    }
    if (state.user && pathname === "/") {
      router.replace(getFirstPermittedRoute(state.user.permissions));
    }
  }, [state.loaded, state.user, isLoginPage, pathname, router]);

  const can = useCallback(
    (moduleKey: ModuleKey, action: Action = "view") => {
      if (!state.user) return false;
      if (state.user.isSuperAdmin) return true;
      return hasPermission(state.user.permissions, moduleKey, action);
    },
    [state.user]
  );

  const isClubRestricted = Boolean(
    state.user && !state.user.isSuperAdmin && !isAllClubs(state.user.club)
  );

  const accessibleClubs = useMemo(() => {
    if (!state.user) return [];
    if (!isClubRestricted) return clubs;
    const assigned = clubs.filter((c) => clubsMatch(c.name, state.user?.club));
    if (assigned.length > 0) return assigned;
    return [
      {
        id: -1,
        name: state.user.club,
        city: "",
        venue: "",
        capacity: 0,
      },
    ];
  }, [state.user, isClubRestricted, clubs]);

  const selectedClub = useMemo(() => {
    if (!state.user) return "";
    if (isClubRestricted) {
      return accessibleClubs[0]?.name ?? state.user.club;
    }
    if (
      storedSelectedClub &&
      clubs.some((c) => clubsMatch(c.name, storedSelectedClub))
    ) {
      return (
        clubs.find((c) => clubsMatch(c.name, storedSelectedClub))?.name ?? ""
      );
    }
    return "";
  }, [state.user, isClubRestricted, accessibleClubs, storedSelectedClub, clubs]);

  const setSelectedClub = useCallback(
    (clubName: string) => {
      if (isClubRestricted) return;
      setStoredSelectedClub(clubName);
      try {
        if (clubName) {
          window.localStorage.setItem(SELECTED_CLUB_KEY, clubName);
        } else {
          window.localStorage.removeItem(SELECTED_CLUB_KEY);
        }
      } catch {
        // storage blocked
      }
    },
    [isClubRestricted]
  );

  const canAccessClub = useCallback(
    (clubName?: string | null) => {
      if (!state.user) return false;
      if (!isClubRestricted) return true;
      return clubsMatch(clubName, state.user.club);
    },
    [state.user, isClubRestricted]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user: state.user,
      loading: !state.loaded,
      needsSetup: state.needsSetup,
      can,
      clubs,
      accessibleClubs,
      isClubRestricted,
      selectedClub,
      setSelectedClub,
      canAccessClub,
      refreshSession,
      logout,
    }),
    [
      state,
      can,
      clubs,
      accessibleClubs,
      isClubRestricted,
      selectedClub,
      setSelectedClub,
      canAccessClub,
      refreshSession,
      logout,
    ]
  );

  const requirement = getRouteRequirement(pathname);
  const forbidden =
    Boolean(state.user) &&
    !isLoginPage &&
    Boolean(requirement) &&
    !can(requirement!.module, requirement!.action);

  const showLoadingGate =
    !isLoginPage && (!state.loaded || !state.user || pathname === "/");

  const hideChildren = showLoadingGate || forbidden;

  return (
    <AuthContext.Provider value={value}>
      <div
        style={
          hideChildren
            ? {
                position: "fixed",
                inset: 0,
                overflow: "hidden",
                visibility: "hidden",
                pointerEvents: "none",
              }
            : { display: "contents" }
        }
        aria-hidden={hideChildren ? true : undefined}
      >
        {children}
      </div>

      {showLoadingGate && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "#f7f6fd",
            color: "#34344a",
            fontFamily: "Inter, system-ui, sans-serif",
            fontSize: 15,
            fontWeight: 500,
          }}
        >
          Loading workspace...
        </div>
      )}

      {!showLoadingGate && forbidden && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 24,
            background: "#f7f6fd",
            color: "#14103a",
            fontFamily: "Inter, system-ui, sans-serif",
          }}
        >
          <div
            style={{
              maxWidth: 460,
              width: "100%",
              padding: 32,
              background: "#ffffff",
              border: "1px solid #e4e1f6",
              borderRadius: 16,
              textAlign: "center",
              boxShadow: "0 12px 32px rgba(40, 30, 100, 0.08)",
            }}
          >
            <h1 style={{ margin: 0, fontSize: 24, fontWeight: 700 }}>
              Access Denied
            </h1>
            <p
              style={{
                margin: "12px 0 24px",
                color: "#565275",
                fontSize: 14,
                lineHeight: 1.6,
              }}
            >
              Your role (<strong>{state.user?.roleName}</strong>) does not have
              permission to <strong>{requirement?.action}</strong>{" "}
              <strong>{MODULE_LABEL_MAP[requirement!.module]}</strong>.
            </p>
            <div
              style={{
                display: "flex",
                gap: 10,
                justifyContent: "center",
                flexWrap: "wrap",
              }}
            >
              <button
                type="button"
                onClick={() =>
                  router.replace(getFirstPermittedRoute(state.user?.permissions))
                }
                style={{
                  height: 42,
                  padding: "0 18px",
                  border: 0,
                  borderRadius: 10,
                  background: "#4f35e0",
                  color: "#fff",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Go to Permitted Page
              </button>
              <button
                type="button"
                onClick={logout}
                style={{
                  height: 42,
                  padding: "0 18px",
                  border: "1px solid #cfcbe8",
                  borderRadius: 10,
                  background: "#fff",
                  color: "#34344a",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Sign out
              </button>
            </div>
          </div>
        </div>
      )}
    </AuthContext.Provider>
  );
}
