import Link from "next/link";
import { logout } from "@/app/login/actions";
export default function AppLayout({ children }) {
  return (
    <>
      <header className="top">
        <b>CHINMAY CLASSES</b>
        <nav>
          <Link href="/">Dashboard</Link>
          <Link href="/students">Students</Link>
          <Link href="/topics">Topics</Link>
          <Link href="/attendance">Attendance</Link>
          <Link href="/fees">Fees</Link>
          <Link href="/reports">Reports</Link>
          <Link href="/tests">Weekly tests</Link>
          <Link href="/class-progress">Class Progress</Link>
          <Link href="/class-tests">Class Tests</Link>
          <Link href="/expenses">Expenses</Link>
          <form action={logout} style={{ display: "inline" }}><button>Logout</button></form>
        </nav>
      </header>
      <main>{children}</main>
    </>
  );
}
