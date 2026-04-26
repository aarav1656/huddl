"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Briefcase, Plus, User } from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "Home", Icon: Home },
  { href: "/my-deals", label: "My Deals", Icon: Briefcase },
  { href: "/create", label: "Create", Icon: Plus },
  { href: "/profile", label: "Profile", Icon: User },
];

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav className="bottom-nav">
      <div className="grid grid-cols-4 max-w-md mx-auto">
        {NAV_ITEMS.map(({ href, label, Icon }) => {
          const isActive =
            href === "/" ? pathname === "/" : pathname.startsWith(href);
          const isCreate = href === "/create";

          return (
            <Link
              key={href}
              href={href}
              className={`flex flex-col items-center justify-center py-3 gap-0.5 transition-colors ${
                isCreate
                  ? "relative"
                  : isActive
                  ? "text-lime"
                  : "text-warm-600"
              }`}
            >
              {isCreate ? (
                <div className="w-10 h-10 rounded-full bg-lime flex items-center justify-center shadow-lg -mt-5">
                  <Icon size={18} className="text-navy" strokeWidth={2.5} />
                </div>
              ) : (
                <Icon
                  size={20}
                  strokeWidth={isActive ? 2.5 : 1.8}
                  className={isActive ? "text-lime" : "text-warm-600"}
                />
              )}
              <span
                className={`text-[10px] font-medium ${
                  isCreate
                    ? "text-lime"
                    : isActive
                    ? "text-lime"
                    : "text-warm-600"
                }`}
              >
                {label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
