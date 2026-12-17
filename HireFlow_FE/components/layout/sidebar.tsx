
"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  BriefcaseBusiness,
  FileText,
  UserCog,
  LogOut,
} from "lucide-react";

import { useAuth } from "../../context/authContext";

const navigation = [
  { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { name: "Candidates", href: "/candidates", icon: Users },
  { name: "Jobs", href: "/jobs", icon: BriefcaseBusiness },
  { name: "Applications", href: "/applications", icon: FileText },
  {
    name: "Users",
    href: "/users",
    icon: UserCog,
    adminOnly: true,
  },
];

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user } = useAuth();

  const isAdmin = user?.role === "admin";

  const visibleNavigation = navigation.filter(
    (item) => !item.adminOnly || isAdmin
  );

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    router.push("/login");
  };

  return (
    <aside className="flex min-h-screen w-64 flex-col bg-slate-900 text-white">
      <div className="border-b border-slate-700 p-6">
        <h1 className="text-2xl font-bold">HireFlow</h1>
        <p className="mt-1 text-xs text-slate-400">
          Recruitment Management
        </p>
      </div>

      <nav className="flex-1 space-y-2 p-4">
        {visibleNavigation.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 rounded-lg px-4 py-3 text-sm transition ${
                active
                  ? "bg-blue-600 text-white"
                  : "text-slate-300 hover:bg-slate-800"
              }`}
            >
              <Icon size={19} />
              {item.name}
            </Link>
          );
        })}
      </nav>

      <button
        onClick={handleLogout}
        className="flex items-center gap-3 border-t border-slate-700 p-5 text-sm text-slate-300 hover:bg-slate-800"
      >
        <LogOut size={19} />
        Logout
      </button>
    </aside>
  );
}
