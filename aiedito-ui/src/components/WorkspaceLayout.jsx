import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  FileText,
  Clock,
  Settings,
  HelpCircle,
  UploadCloud,
  Sparkles,
  Menu,
  X
} from "lucide-react";
import "./WorkspaceLayout.css";

const NAV_ITEMS = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/documents", label: "My Documents", icon: FileText },
  { to: "/recent", label: "Recent Files", icon: Clock },
  { to: "/upload", label: "Upload & Scan", icon: UploadCloud },
  { to: "/settings", label: "Settings", icon: Settings },
];

export default function WorkspaceLayout({
  children,
  pageClass = "",
  userProfile = null,
}) {
  const location = useLocation();
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const isActivePath = (path) => location.pathname === path;

  return (
    <div className={`ws-shell ${pageClass}`}>
      {/* Mobile Backdrop */}
      {mobileDrawerOpen && (
        <div
          className="ws-mobile-backdrop"
          onClick={() => setMobileDrawerOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Deep Slate Sidebar */}
      <aside className={`ws-sidebar ${mobileDrawerOpen ? "open" : ""}`}>
        <div className="ws-sidebar-top">
          <Link
            to="/dashboard"
            className="ws-brand"
            onClick={() => setMobileDrawerOpen(false)}
          >
            <span className="ws-brand-mark" aria-hidden="true">
              <Sparkles size={17} />
            </span>
            <span className="ws-brand-text">
              AI<span>Edito</span>
            </span>
            <span className="ws-brand-badge">Studio</span>
          </Link>

          <button
            type="button"
            className="ws-drawer-close"
            onClick={() => setMobileDrawerOpen(false)}
            aria-label="Close navigation menu"
          >
            <X size={18} />
          </button>
        </div>

        <div className="ws-sidebar-section-label">WORKSPACE</div>

        <nav className="ws-nav" aria-label="Workspace navigation">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
            const active = isActivePath(to);
            return (
              <Link
                key={to}
                to={to}
                className={`ws-nav-link ${active ? "active" : ""}`}
                onClick={() => setMobileDrawerOpen(false)}
              >
                <Icon size={18} className="ws-nav-icon" />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="ws-sidebar-spacer" />

        <div className="ws-sidebar-footer">
          <Link
            to="/help"
            className={`ws-nav-link ws-help-link ${isActivePath("/help") ? "active" : ""}`}
            onClick={() => setMobileDrawerOpen(false)}
          >
            <HelpCircle size={18} className="ws-nav-icon" />
            <span>Help &amp; Support</span>
          </Link>

          {userProfile?.name && (
            <Link
              to="/settings"
              className="ws-sidebar-user"
              onClick={() => setMobileDrawerOpen(false)}
            >
              <span className="ws-sidebar-avatar">
                {userProfile.name.charAt(0).toUpperCase()}
              </span>
              <span className="ws-sidebar-user-name">{userProfile.name}</span>
            </Link>
          )}
        </div>
      </aside>

      {/* Main Content Area (Light Grey Workspace) */}
      <div className="ws-content-wrap">
        <header className="ws-mobile-bar">
          <button
            type="button"
            className="ws-menu-toggle"
            onClick={() => setMobileDrawerOpen(true)}
            aria-label="Open navigation menu"
          >
            <Menu size={20} />
          </button>

          <Link to="/dashboard" className="ws-mobile-brand">
            AI<span>Edito</span>
          </Link>

          <Link to="/settings" className="ws-mobile-settings" aria-label="Account Settings">
            <Settings size={18} />
          </Link>
        </header>

        {children}
      </div>
    </div>
  );
}
