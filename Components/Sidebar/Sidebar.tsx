"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { LucideIcon } from "lucide-react";

import {
  CalendarDays,
  PlusCircle,
  Smartphone,
  Settings,
  ScanLine,
  Ticket,
  Receipt,
  FileText,
  FileBarChart2,
  Armchair,
  Library,
  Users,
  Building2,
  FileCheck,
  KeyRound,
  LogOut,
  ChevronDown,
  X,
  Menu,
  PanelLeftOpen,
  PanelLeftClose,
} from "lucide-react";

import { useAuth } from "@/Components/Auth/AuthProvider";
import { getFirstPermittedRoute, ModuleKey, Action } from "@/lib/rbac";
import { ClubRecord, saveClubs, useClubs } from "@/lib/clubStore";
import styles from "./sidebar.module.css";

const API_URL = process.env.NEXT_PUBLIC_API_URL;

/* active club names from the backend */
async function fetchClubNames(token: string): Promise<string[]> {
  const response = await fetch(`${API_URL}/club/list`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const json = await response.json().catch(() => null);
  if (!response.ok || json?.success === false) {
    throw new Error(json?.message || `Request failed (${response.status})`);
  }
  const list = [json, json?.data, json?.clubs, json?.data?.clubs, json?.data?.data].find(Array.isArray);
  if (!list) throw new Error("Unexpected club list response.");
  const names: string[] = list
    .filter((club: { isactive?: boolean }) => club.isactive !== false)
    .map((club: { name?: string }) => String(club.name ?? ""))
    .filter(Boolean);
  return Array.from(new Set(names));
}

interface Club {
  _id?: string;
  id?: string;
  clubName?: string;
  name?: string;
}

interface SidebarProps {
  collapsed?: boolean;
  isOpen?: boolean;
  onClose?: () => void;
  onLogout?: () => void;
  clubs?: Club[];
  selectedClub?: string;
  onClubChange?: (clubId: string) => void;
}

type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  module?: ModuleKey;
  action?: Action;
};

type NavSection = {
  title: string;
  items: NavItem[];
};

const NAV_SECTIONS: NavSection[] = [
  {
    title: "Workspace",
    items: [
      { label: "All Events", href: "/Events", icon: CalendarDays, module: "events", action: "view" },
      { label: "Create Event", href: "/Events/Add", icon: PlusCircle, module: "events", action: "create" },
      { label: "Devices", href: "/devices", icon: Smartphone, module: "devices", action: "view" },
      { label: "Venue & Table Booking", href: "/VenueandTableBooking", icon: Armchair, module: "bookings", action: "view" },
      { label: "Configurations", href: "/Configurations", icon: Settings, module: "settings", action: "view" },
    ],
  },
  {
    title: "Operations",
    items: [
      { label: "Activity Logs", href: "/Logs", icon: ScanLine, module: "logs", action: "view" },
      { label: "Ticket History", href: "/TicketHistory", icon: Ticket, module: "ticketHistory", action: "view" },
      { label: "Transaction History", href: "/TransactionHistory", icon: Receipt, module: "transactions", action: "view" },
      { label: "Reports", href: "/Report", icon: FileText, module: "reports", action: "view" },
      { label: "Event End Report", href: "/EventEndRport", icon: FileBarChart2, module: "reports", action: "view" },
    ],
  },
  {
    title: "Management",
    items: [
      { label: "Library", href: "/Library", icon: Library, module: "library", action: "view" },
      { label: "Team & Access", href: "/TeamAndAccess", icon: Users, module: "users", action: "view" },
      { label: "Clubs", href: "/Clubs", icon: Building2, module: "clubs", action: "view" },
      { label: "Confirm Paid Booking", href: "/ConformPaidBooking", icon: FileCheck, module: "bookings", action: "view" },
      { label: "Change Password", href: "/ChangePassword", icon: KeyRound },
    ],
  },
];

const isDesktopViewport = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(min-width: 768px)").matches;

/* Small logo for the closed sidebar: a ticket with a barcode */
const LogoMark = () => (
  <svg width="48" height="34" viewBox="0 0 48 34" fill="none" aria-hidden="true">
    <path
      d="M2 2H46V6L43 8.5L46 11V15L43 17L46 19V23L43 25.5L46 28V32H2V28L5 25.5L2 23V19L5 17L2 15V11L5 8.5L2 6Z"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <path
      d="M10 8h4v18h-4zM16 8h1.5v18H16zM20 8h5v18h-5zM27 8h1.5v18H27zM31 8h3v18h-3zM36 8h2v18h-2z"
      fill="currentColor"
    />
  </svg>
);

export default function Sidebar({
  isOpen: isOpenProp,
  onClose,
  onLogout,
  clubs = [],
  selectedClub = "",
  onClubChange,
}: SidebarProps) {
  const pathname = usePathname();
  const {
    user,
    can,
    logout,
    accessibleClubs,
    isClubRestricted,
    selectedClub: authSelectedClub,
    setSelectedClub: setAuthSelectedClub,
  } = useAuth();

  const [internalOpen, setInternalOpen] = useState(false);
  const [desktopExpanded, setDesktopExpanded] = useState(false);
  const [clubOpen, setClubOpen] = useState(false);

  const [profileOpen, setProfileOpen] = useState(false);

  const [confirmLogout, setConfirmLogout] = useState(false);
  const logoutDialog = useRef<HTMLDialogElement>(null);

  const sidebarRef = useRef<HTMLElement>(null);

  const [apiClubs, setApiClubs] = useState<string[]>([]);
  const signedIn = Boolean(user);

  // Reload on page change and when the club menu opens, so new clubs appear
  useEffect(() => {
    const token = signedIn ? window.localStorage.getItem("accessToken") : null;
    if (!token) return;
    let cancelled = false;
    fetchClubNames(token)
      .then((names) => {
        if (!cancelled) setApiClubs(names);
      })
      .catch((error) => console.error("Club list error:", error));
    return () => {
      cancelled = true;
    };
  }, [signedIn, pathname, clubOpen]);

  // AuthProvider only selects clubs it knows, so add the missing API clubs to its list
  const knownClubs = useClubs();
  useEffect(() => {
    const known = new Set(knownClubs.map((club) => club.name));
    const missing = apiClubs.filter((name) => !known.has(name));
    if (!missing.length) return;
    const added = missing.map(
      (name, index) =>
        ({ id: Date.now() + index, name, city: "", venue: "", capacity: 0 }) as ClubRecord
    );
    try {
      saveClubs([...knownClubs, ...added]);
    } catch (error) {
      console.error("Could not update the club list:", error);
    }
  }, [apiClubs, knownClubs]);

  /* The sidebar opens and closes only by clicking. Mouse movement does nothing. */
  const toggleDesktopSidebar = () => {
    if (!isDesktopViewport()) return;
    if (desktopExpanded) {
      setClubOpen(false);
      setProfileOpen(false);
    }
    setDesktopExpanded(!desktopExpanded);
  };

  const mobileOpen = Boolean(isOpenProp) || internalOpen;

  // Lock background scroll and allow Escape to close the mobile drawer
  useEffect(() => {
    if (!mobileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setInternalOpen(false);
        onClose?.();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [mobileOpen, onClose]);

  // Close mobile drawer whenever viewport switches to desktop
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const onChange = () => {
      if (mq.matches) {
        setInternalOpen(false);
        onClose?.();
      } else {
        setDesktopExpanded(false);
      }
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [onClose]);

  // Close the club and profile menus on an outside click or Escape
  useEffect(() => {
    if (!clubOpen && !profileOpen) return;
    const closeMenus = () => {
      setClubOpen(false);
      setProfileOpen(false);
    };
    const onDown = (e: PointerEvent) => {
      if (!sidebarRef.current?.contains(e.target as Node)) closeMenus();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeMenus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [clubOpen, profileOpen]);

  // showModal keeps focus inside the dialog and draws it above the sidebar
  useEffect(() => {
    const dialog = logoutDialog.current;
    if (confirmLogout && dialog && !dialog.open) dialog.showModal();
  }, [confirmLogout]);

  // Full view: opened by button click on desktop, or mobile drawer
  const expanded = desktopExpanded || mobileOpen;

  // Prefer parent-controlled clubs if passed; otherwise live clubs from AuthProvider / Clubs page
  const usingParentClubs = Boolean(onClubChange && clubs.length > 0);
  const clubValue = usingParentClubs ? selectedClub : authSelectedClub;

  if (pathname === "/Login" || !user) return null;

  const closeSidebar = () => {
    setInternalOpen(false);
    setProfileOpen(false);
    setClubOpen(false);
    onClose?.();
  };

  const askLogout = () => {
    setProfileOpen(false);
    setConfirmLogout(true);
  };

  const handleLogout = () => {
    setConfirmLogout(false);
    closeSidebar();

    if (onLogout) {
      onLogout();
    } else {
      logout();
    }
  };

  const handleClubChange = (clubId: string) => {
    if (isClubRestricted && !usingParentClubs) return;
    if (usingParentClubs) {
      onClubChange?.(clubId);
    } else {
      setAuthSelectedClub(clubId);
    }
  };

  const isActive = (href: string) => {
    if (href === "/Events") {
      return (
        (pathname === "/Events" || pathname.startsWith("/Events/")) &&
        !pathname.startsWith("/Events/Add")
      );
    }

    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const homeHref = getFirstPermittedRoute(user.permissions);

  const clubOptions = usingParentClubs
    ? [
        { id: "", name: "All clubs" },
        ...clubs
          .map((club) => ({
            id: club._id || club.id || "",
            name: club.clubName || club.name || "Unnamed Club",
          }))
          .filter((club) => club.id),
      ]
    : isClubRestricted
      ? accessibleClubs.map((club) => ({
          id: club.name,
          name: club.name,
        }))
      : [
          { id: "", name: "All clubs" },
          ...apiClubs.map((name) => ({ id: name, name })),
        ];

  const selectedName =
    clubOptions.find((option) => option.id === clubValue)?.name ??
    (isClubRestricted ? accessibleClubs[0]?.name ?? user.club : "All clubs");

  const visibleSections = NAV_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter(
      (item) => !item.module || can(item.module, item.action ?? "view")
    ),
  })).filter((section) => section.items.length > 0);

  return (
    <>
      {/* Mobile Top Bar (in document flow so it never overlaps page content) */}
      <header className={styles["mobile-topbar"]}>
        <button
          type="button"
          className={styles["mobile-menu-btn"]}
          onClick={() => setInternalOpen(true)}
          aria-label="Open navigation menu"
          aria-expanded={mobileOpen}
        >
          <Menu size={22} />
        </button>

        <Link
          href={homeHref}
          className={styles["mobile-topbar-brand"]}
          onClick={closeSidebar}
          aria-label="RizzTix home"
        >
          <span className={styles["mobile-topbar-logo"]} />
        </Link>

        <button
          type="button"
          className={styles["mobile-topbar-avatar"]}
          onClick={() => {
            setInternalOpen(true);
            setProfileOpen(true);
          }}
          aria-label={`Account: ${user.name}`}
        >
          {user.name?.charAt(0)?.toUpperCase() || "A"}
        </button>
      </header>

      {/* Mobile Overlay */}
      <div
        className={`${styles["mini-sidebar-overlay"]} ${
          mobileOpen ? styles["visible"] : ""
        }`}
        onClick={closeSidebar}
      />

      {/* Sidebar */}
      <aside
        ref={sidebarRef}
        className={`${styles["mini-sidebar"]} ${
          expanded ? styles["expanded"] : ""
        } ${
          mobileOpen ? styles["mobile-open"] : ""
        }`}
      >
        <div className={styles["sidebar-panel"]}>
          {/* LOGO */}
          <div className={styles["mini-sidebar-header"]}>
            <Link
              href={homeHref}
              className={styles["mini-sidebar-brand"]}
              onClick={closeSidebar}
              aria-label="RizzTix home"
            >
              <span className={styles["mini-sidebar-logo"]} />

              <span className={styles["mini-sidebar-brand-icon"]}>
                <LogoMark />
              </span>
            </Link>

            <button
              type="button"
              className={styles["desktop-toggle-btn"]}
              onClick={toggleDesktopSidebar}
              aria-expanded={desktopExpanded}
              aria-label={desktopExpanded ? "Collapse sidebar" : "Expand sidebar"}
              title={desktopExpanded ? "Collapse sidebar" : "Expand sidebar"}
            >
              {desktopExpanded ? (
                <PanelLeftClose size={18} />
              ) : (
                <PanelLeftOpen size={18} />
              )}
            </button>

            <button
              type="button"
              className={styles["mobile-close-btn"]}
              onClick={closeSidebar}
              aria-label="Close sidebar"
            >
              <X size={20} />
            </button>
          </div>

          {/* CLUB SELECTOR (below logo) */}
          <div className={styles["mini-sidebar-club"]}>
            <span className={styles["club-selector-label"]}>SELECT CLUB</span>

            <div className={styles["club-select-wrapper"]}>
              <button
                type="button"
                className={styles["club-btn"]}
                onClick={() => {
                  if (isClubRestricted && !usingParentClubs) return;
                  setProfileOpen(false);
                  // collapsed rail: open the sidebar so the list can be seen
                  if (!expanded) {
                    setDesktopExpanded(true);
                    setClubOpen(true);
                    return;
                  }
                  setClubOpen(!clubOpen);
                }}
                disabled={isClubRestricted && !usingParentClubs}
                aria-expanded={clubOpen}
                aria-label={`Select club: ${selectedName}`}
                title={
                  isClubRestricted && !usingParentClubs
                    ? `Assigned to ${selectedName}`
                    : `Select club: ${selectedName}`
                }
              >
                <Building2 size={18} className={styles["mini-sidebar-club-icon"]} />
                <span className={styles["club-name"]}>{selectedName}</span>
                {(!isClubRestricted || usingParentClubs) && (
                  <ChevronDown size={17} className={styles["mini-sidebar-club-arrow"]} />
                )}
              </button>

              {clubOpen && expanded && (!isClubRestricted || usingParentClubs) && (
                <ul className={styles["club-menu"]}>
                  {clubOptions.map((option) => (
                    <li key={option.id}>
                      <button
                        type="button"
                        className={
                          option.id === clubValue ? styles["selected"] : ""
                        }
                        onClick={() => {
                          handleClubChange(option.id);
                          setClubOpen(false);
                        }}
                      >
                        {option.name}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* NAVIGATION */}
          <div className={styles["mini-sidebar-scroll"]}>
            {visibleSections.map((section) => (
              <div className={styles["mini-sidebar-section"]} key={section.title}>
                <div className={styles["mini-sidebar-section-title"]}>
                  <span>{section.title}</span>
                </div>

                <nav>
                  {section.items.map((item) => {
                    const Icon = item.icon;
                    const active = isActive(item.href);

                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={closeSidebar}
                        aria-label={item.label}
                        aria-current={active ? "page" : undefined}
                        className={`${styles["mini-nav-link"]} ${
                          active ? styles["active"] : ""
                        }`}
                      >
                        <span className={styles["nav-icon"]}>
                          <Icon size={19} />
                        </span>

                        <span className={styles["nav-label"]}>{item.label}</span>
                      </Link>
                    );
                  })}
                </nav>
              </div>
            ))}
          </div>

          {/* FOOTER: profile button with logout inside */}
          <div className={styles["mini-sidebar-footer"]}>
            {profileOpen && expanded && (
              <div className={styles["profile-menu"]}>
                <div className={styles["profile-menu-header"]}>
                  <strong>{user.name}</strong>
                  <span>{user.roleName}</span>
                </div>

                <button
                  type="button"
                  className={styles["logout-btn"]}
                  onClick={askLogout}
                >
                  <LogOut size={18} />
                  Logout
                </button>
              </div>
            )}

            <button
              type="button"
              className={styles["profile-btn"]}
              onClick={() => {
                setClubOpen(false);
                if (!expanded) {
                  setDesktopExpanded(true);
                  setProfileOpen(true);
                  return;
                }
                setProfileOpen(!profileOpen);
              }}
              aria-expanded={profileOpen}
              aria-label={`Profile: ${user.name}`}
            >
              <span className={styles["user-avatar"]}>
                {user.name?.charAt(0)?.toUpperCase() || "A"}
              </span>

              <span className={styles["user-details"]}>
                <strong>{user.name}</strong>
                <span>{user.roleName}</span>
              </span>

              <ChevronDown size={17} className={styles["profile-arrow"]} />
            </button>
          </div>
        </div>
      </aside>

      {/* LOGOUT CONFIRMATION */}
      {confirmLogout && (
        <dialog
          ref={logoutDialog}
          className={styles["logout-dialog"]}
          aria-labelledby="logout-title"
          aria-describedby="logout-text"
          onClose={() => setConfirmLogout(false)}
          onKeyDown={(e) => {
            // Escape closes only this dialog, not the mobile drawer behind it
            if (e.key === "Escape") e.stopPropagation();
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmLogout(false);
          }}
        >
          <div className={styles["logout-dialog-body"]}>
            <h2 id="logout-title">Log out?</h2>
            <p id="logout-text">You will need to sign in again to continue.</p>

            <div className={styles["logout-dialog-actions"]}>
              <button
                type="button"
                autoFocus
                className={styles["dialog-cancel"]}
                onClick={() => setConfirmLogout(false)}
              >
                Cancel
              </button>
              <button type="button" className={styles["dialog-confirm"]} onClick={handleLogout}>
                Logout
              </button>
            </div>
          </div>
        </dialog>
      )}
    </>
  );
}
