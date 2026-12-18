"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ICONS: Record<string, React.ReactNode> = {
  dashboard: <path d="M3 13h8V3H3zm0 8h8v-6H3zm10 0h8V11h-8zm0-18v6h8V3z" />,
  jobs: <path d="M10 4h4a2 2 0 0 1 2 2v1h4a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h4V6a2 2 0 0 1 2-2zm0 3h4V6h-4z" />,
  deadlines: <path d="M7 2v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2V2h-2v2H9V2zM5 9h14v11H5zm2 2v2h2v-2zm4 0v2h2v-2zm4 0v2h2v-2z" />,
  settings: <path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm9 3h-1.6a7.5 7.5 0 0 0-.9-2.2l1.1-1.1-1.4-1.4-1.1 1.1A7.5 7.5 0 0 0 13 6.6V5h-2v1.6a7.5 7.5 0 0 0-2.2.9L7.7 6.4 6.3 7.8l1.1 1.1A7.5 7.5 0 0 0 6.6 11H5v2h1.6c.2.8.5 1.5.9 2.2l-1.1 1.1 1.4 1.4 1.1-1.1c.7.4 1.4.7 2.2.9V19h2v-1.6c.8-.2 1.5-.5 2.2-.9l1.1 1.1 1.4-1.4-1.1-1.1c.4-.7.7-1.4.9-2.2H21z" />,
  add: <path d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z" />,
  billing: <path d="M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zm2 2v2h14V8zm0 6v4h14v-4z" />,
  rules: <path d="M5 3h10l4 4v14H5zm9 1.5V8h3.5zM8 12v2h8v-2zm0 4v2h8v-2z" />,
};

function Icon({ name, className = "h-6 w-6" }: { name: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}

const MAIN = [
  { href: "/dashboard", label: "Dashboard", icon: "dashboard" },
  { href: "/jobs", label: "Jobs", icon: "jobs" },
  { href: "/deadlines", label: "Deadlines", icon: "deadlines" },
  { href: "/settings", label: "Settings", icon: "settings" },
];
const EXTRA = [
  { href: "/billing", label: "Plan and billing", icon: "billing" },
  { href: "/rules", label: "How dates are worked out", icon: "rules" },
];

function isActive(path: string, href: string) {
  return path === href || path.startsWith(href + "/");
}

export function Sidebar() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="flex flex-col gap-1">
      <Link href="/jobs/new" className="btn-primary mb-4 w-full">
        <Icon name="add" className="h-5 w-5" /> Add a job
      </Link>
      {[...MAIN, ...EXTRA].map((item) => {
        const active = isActive(path, item.href) && !(item.href === "/jobs" && path === "/jobs/new");
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`flex min-h-11 items-center gap-3 rounded-md px-3 py-2 font-semibold ${
              active ? "bg-okbg text-okink" : "text-ink hover:bg-hov"
            }`}
          >
            <Icon name={item.icon} className="h-5 w-5" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Phone navigation: fixed tab bar at the bottom, within thumb reach. */
export function BottomNav() {
  const path = usePathname();
  const items = [MAIN[0], MAIN[1], { href: "/jobs/new", label: "Add job", icon: "add" }, MAIN[2], MAIN[3]];
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-panel/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <ul className="grid grid-cols-5">
        {items.map((item) => {
          const active = item.href === "/jobs" ? isActive(path, "/jobs") && path !== "/jobs/new" : isActive(path, item.href);
          const add = item.icon === "add";
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-16 flex-col items-center justify-center gap-0.5 text-xs font-semibold ${
                  active ? "text-brand2" : "text-mute"
                }`}
              >
                {add ? (
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-acc text-[#1a1a1a]">
                    <Icon name="add" className="h-6 w-6" />
                  </span>
                ) : (
                  <Icon name={item.icon} />
                )}
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
