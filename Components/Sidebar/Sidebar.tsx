"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { LucideIcon } from "lucide-react";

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
  Menu,
} from "lucide-react";

import { useAuth } from "@/Components/Auth/AuthProvider";
import { getFirstPermittedRoute, ModuleKey, Action } from "@/lib/rbac";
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
      { label: "Configurations", href: "/configurations", icon: Settings, module: "settings", action: "view" },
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

export default function Sidebar({
  collapsed = false,
  isOpen: isOpenProp,
  onClose,
  onLogout,
  clubs = [],
  selectedClub = "",
  onClubChange,
}: SidebarProps) {
  const pathname = usePathname();
  const { user, can, logout } = useAuth();

  const [internalOpen, setInternalOpen] = useState(false);

  // Supports both parent-controlled and internal mobile opening.
  const mobileOpen = Boolean(isOpenProp) || internalOpen;

  if (pathname === "/Login" || !user) return null;

  const closeSidebar = () => {
    setInternalOpen(false);
    onClose?.();
  };

  const handleLogout = () => {
    closeSidebar();

    if (onLogout) {
      onLogout();
    } else {
      logout();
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

  const visibleSections = NAV_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter(
      (item) => !item.module || can(item.module, item.action ?? "view")
    ),
  })).filter((section) => section.items.length > 0);

  const selectedClubName =
    clubs.find((club) => club._id === selectedClub || club.id === selectedClub)?.clubName ||
    clubs.find((club) => club._id === selectedClub || club.id === selectedClub)?.name ||
    "Select Club";

  return (
    <>
      {/* Mobile Menu Button */}
      <button
        type="button"
        className={styles["mobile-menu-btn"]}
        onClick={() => setInternalOpen(true)}
        aria-label="Open navigation menu"
      >
        <Menu size={23} />
      </button>

      {/* Mobile Overlay */}
      <div
        className={`${styles["mini-sidebar-overlay"]} ${
          mobileOpen ? styles["visible"] : ""
        }`}
        onClick={closeSidebar}
      />

      {/* Sidebar */}
      <aside
        className={`${styles["mini-sidebar"]} ${
          collapsed ? styles["collapsed"] : ""
        } ${mobileOpen ? styles["mobile-open"] : ""}`}
      >
        {/* Header */}
        <div className={styles["mini-sidebar-header"]}>
          <Link
            href={homeHref}
            className={styles["mini-sidebar-brand"]}
            onClick={closeSidebar}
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

          <button
            type="button"
            className={styles["mobile-close-btn"]}
            onClick={closeSidebar}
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
              <option value="">{selectedClubName}</option>

              {clubs.map((club, index) => {
                const clubId = club._id || club.id || "";

                return (
                  <option key={clubId || index} value={clubId}>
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
          {visibleSections.map((section) => (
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
                      onClick={closeSidebar}
                      title={collapsed ? item.label : undefined}
                      className={`${styles["mini-nav-link"]} ${
                        active ? styles["active"] : ""
                      }`}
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
          {!collapsed && (
            <div className={styles["mini-sidebar-user"]}>
              <strong>{user.name}</strong>
              <span>{user.roleName}</span>
            </div>
          )}

          <button
            type="button"
            className={styles["mini-nav-link"]}
            onClick={handleLogout}
            title={collapsed ? "Logout" : undefined}
          >
            <LogOut size={19} />
            {!collapsed && <span className={styles["nav-label"]}>Logout</span>}
          </button>
        </div>
      </aside>
    </>
  );
}