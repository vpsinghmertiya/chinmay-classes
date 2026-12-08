import Link from "next/link";
import { logout } from "@/app/login/actions";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: "home" },
  { href: "/students", label: "Students", icon: "users" },
  { href: "/topics", label: "Topics", icon: "book-open" },
  { href: "/attendance", label: "Attendance", icon: "calendar-check" },
  { href: "/fees", label: "Fees", icon: "credit-card" },
  { href: "/reports", label: "Reports", icon: "bar-chart-2" },
  { href: "/tests", label: "Weekly tests", icon: "file-text" },
  { href: "/class-progress", label: "Class Progress", icon: "graduation-cap" },
  { href: "/class-tests", label: "Class Tests", icon: "clipboard-list" },
  { href: "/expenses", label: "Expenses", icon: "receipt" },
];

const ICONS = {
  home: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>,
  users: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>,
  "book-open": <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>,
  "calendar-check": <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><polyline points="9 14 13 18 19 12"/></svg>,
  "credit-card": <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>,
  "bar-chart-2": <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>,
  "file-text": <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>,
  "graduation-cap": <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 21V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v13"/><path d="M22 10v10"/><path d="M6 10v10"/><path d="M10 10v10"/><path d="M14 10v10"/><path d="M18 10v10"/></svg>,
  "clipboard-list": <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M16 4v4"/><path d="M8 4v4"/><path d="M12 4v4"/><line x1="8" y1="10" x2="8" y2="14"/><line x1="16" y1="10" x2="16" y2="14"/></svg>,
  receipt: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4v16l6-4 6 4V4"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>,
};

export default function AppLayout({ children, searchParams }) {
  const currentPath = searchParams?.pathname || "/";

  return (
    <>
      <header className="app-header">
        <Link href="/" className="app-header__brand">CHINMAY CLASSES</Link>
        <nav className="app-header__nav" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`app-header__nav-link ${currentPath === item.href ? "app-header__nav-link--active" : ""}`}
              aria-current={currentPath === item.href ? "page" : undefined}
            >
              {ICONS[item.icon]}
              <span>{item.label}</span>
            </Link>
          ))}
          <form action={logout} style={{ display: "inline" }}>
            <button type="submit" className="app-header__logout">Logout</button>
          </form>
        </nav>
      </header>

      <main className="main-content" role="main">
        {children}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="bottom-nav" aria-label="Mobile navigation">
        <Link href="/" className="bottom-nav__item" aria-current={currentPath === "/" ? "page" : undefined}>
          {ICONS.home}
          <span>Dashboard</span>
        </Link>
        <Link href="/students" className="bottom-nav__item" aria-current={currentPath === "/students" ? "page" : undefined}>
          {ICONS.users}
          <span>Students</span>
        </Link>
        <Link href="/attendance" className="bottom-nav__item" aria-current={currentPath === "/attendance" ? "page" : undefined}>
          {ICONS["calendar-check"]}
          <span>Attendance</span>
        </Link>
        <Link href="/fees" className="bottom-nav__item" aria-current={currentPath === "/fees" ? "page" : undefined}>
          {ICONS["credit-card"]}
          <span>Fees</span>
        </Link>
        <Link href="/reports" className="bottom-nav__item" aria-current={currentPath === "/reports" ? "page" : undefined}>
          {ICONS["bar-chart-2"]}
          <span>More</span>
        </Link>
      </nav>
    </>
  );
}