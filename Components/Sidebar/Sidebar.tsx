"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import {
  LayoutDashboard,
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
} from "lucide-react";

import styles from "./sidebar.module.css";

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

/* Folder names decide the URL, and capital letters matter:
   app/Events/page.tsx          -> /Events
   app/Events/Add/page.tsx      -> /Events/Add
   app/Events/Details/page.tsx  -> /Events/Details?id=1 */
const NAV_SECTIONS = [
  {
    title: "Workspace",
    items: [
      {
        label: "All Events",
        href: "/Events",
        icon: CalendarDays,
      },
      {
        label: "Create Event",
        href: "/Events/Add",
        icon: PlusCircle,
      },
      {
        label: "Devices",
        href: "/devices",
        icon: Smartphone,
      },
      {
        label: "Venue & Table Booking",
        href: "/VenueandTableBooking",
        icon: Armchair,
      },
      {
        label: "Configurations",
        href: "/configurations",
        icon: Settings,
      },
    ],
  },

  {
    title: "Operations",
    items: [
      {
        label: " Logs",
        href: "/Logs",
        icon: ScanLine,
      },
      {
        label: "Ticket History",
        href: "/TicketHistory",
        icon: Ticket,
      },
      {
        label: "Transaction History",
        href: "/TransactionHistory",
        icon: Receipt,
      },
      {
        label: "Reports",
        href: "/Report",
        icon: FileText,
      },
      {
        label: "Event End Report",
        href: "/EventEndRport",
        icon: FileBarChart2,
      },
    ],
  },

  {
    title: "Management",
    items: [
      {
        label: "Library",
        href: "/Library",
        icon: Library,
      },
      {
        label: "Team & Access",
        href: "/TeamAndAccess",
        icon: Users,
      },
      {
        label: "Clubs",
        href: "/Clubs",
        icon: Building2,
      },
      {
        label: "Confirm Paid Booking",
        href: "/ConformPaidBooking",
        icon: FileCheck,
      },
      {
        label: "Change Password",
        href: "/ChangePassword",
        icon: KeyRound,
      },
    ],
  },
];

export default function Sidebar({
  collapsed = false,
  isOpen = false,
  onClose,
  onLogout,
  clubs = [],
  selectedClub = "",
  onClubChange,
}: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();

  // "All Events" also covers Event Details, but not Create Event
  const isActive = (href: string) => {
    if (href === "/Events") {
      return (
        (pathname === "/Events" || pathname.startsWith("/Events/")) &&
        !pathname.startsWith("/Events/Add")
      );
    }

    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const handleLogout = () => {
    try {
      localStorage.removeItem("rz-user");
    } catch {
      // storage blocked: nothing was saved
    }

    onClose?.();

    if (onLogout) {
      onLogout();
    } else {
      router.push("/Login");
    }
  };

  const handleNavigation = () => {
    onClose?.();
  };

  // no sidebar on the login page
  if (pathname === "/Login") return null;

  const selectedClubName =
    clubs.find(
      (club) =>
        club._id === selectedClub ||
        club.id === selectedClub
    )?.clubName ||
    clubs.find(
      (club) =>
        club._id === selectedClub ||
        club.id === selectedClub
    )?.name ||
    "Select Club";

  return (
    <>
      {/* Mobile Overlay */}
      <div
        className={`
          ${styles["mini-sidebar-overlay"]}
          ${isOpen ? styles["visible"] : ""}
        `}
        onClick={onClose}
      />

      {/* Sidebar */}
      <aside
        className={`
          ${styles["mini-sidebar"]}
          ${collapsed ? styles["collapsed"] : ""}
          ${isOpen ? styles["mobile-open"] : ""}
        `}
      >
        {/* Header / Logo */}
        <div className={styles["mini-sidebar-header"]}>
          <Link
            href="/Events"
            className={styles["mini-sidebar-brand"]}
            onClick={handleNavigation}
          >
            <img
              src="/RIZZTIX_LOGO.png"
              alt="RizzTix"
              className={styles["mini-sidebar-logo"]}
            />

            <span className={styles["mini-sidebar-brand-icon"]}>
              <LayoutDashboard size={23} />
            </span>
          </Link>

          {/* Mobile Close Button */}
          <button
            type="button"
            className={styles["mobile-close-btn"]}
            onClick={onClose}
            aria-label="Close sidebar"
          >
            <X size={20} />
          </button>
        </div>

        {/* Club Selector */}
        {!collapsed && clubs.length > 0 && (
          <div className={styles["mini-sidebar-club"]}>
            <Building2
              size={17}
              className={styles["mini-sidebar-club-icon"]}
            />

            <select
              value={selectedClub}
              onChange={(e) => onClubChange?.(e.target.value)}
              aria-label="Select club"
            >
              <option value="">
                {selectedClubName}
              </option>

              {clubs.map((club, index) => {
                const clubId = club._id || club.id || "";

                return (
                  <option
                    key={clubId || index}
                    value={clubId}
                  >
                    {club.clubName || club.name || "Unnamed Club"}
                  </option>
                );
              })}
            </select>

            <ChevronDown
              size={15}
              className={styles["mini-sidebar-club-arrow"]}
            />
          </div>
        )}

        {/* Navigation */}
        <div className={styles["mini-sidebar-scroll"]}>
          {NAV_SECTIONS.map((section) => (
            <div
              className={styles["mini-sidebar-section"]}
              key={section.title}
            >
              {!collapsed && (
                <div className={styles["mini-sidebar-section-title"]}>
                  {section.title}
                </div>
              )}

              <nav>
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item.href);

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={handleNavigation}
                      title={collapsed ? item.label : undefined}
                      className={`
                        ${styles["mini-nav-link"]}
                        ${active ? styles["active"] : ""}
                      `}
                    >
                      <Icon size={19} />

                      {!collapsed && (
                        <span className={styles["nav-label"]}>
                          {item.label}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </nav>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className={styles["mini-sidebar-footer"]}>
          <button
            type="button"
            className={styles["mini-nav-link"]}
            onClick={handleLogout}
            title={collapsed ? "Logout" : undefined}
          >
            <LogOut size={19} />

            {!collapsed && (
              <span className={styles["nav-label"]}>
                Logout
              </span>
            )}
          </button>
        </div>
      </aside>
    </>
  );
}