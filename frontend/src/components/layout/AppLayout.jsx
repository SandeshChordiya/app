import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useState } from "react";
import {
  LayoutDashboard, Package, Users, Settings, LogOut, ChevronLeft, ChevronRight, Search
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const navItems = [
  { label: "Dashboard", icon: LayoutDashboard, path: "/dashboard", roles: ["admin", "designer", "merchandiser", "vendor"] },
  { label: "Styles", icon: Package, path: "/dashboard", roles: ["admin", "designer", "merchandiser", "vendor"] },
  { label: "Admin", icon: Users, path: "/admin", roles: ["admin"] },
];

export default function AppLayout({ children }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [search, setSearch] = useState("");

  const handleSearch = (e) => {
    if (e.key === "Enter" && search.trim()) {
      navigate(`/dashboard?q=${encodeURIComponent(search.trim())}`);
      setSearch("");
    }
  };

  const visibleNav = navItems.filter(item => item.roles.includes(user?.role));

  return (
    <div className="flex h-screen bg-zinc-50 overflow-hidden" data-testid="app-layout">
      {/* Sidebar */}
      <aside
        className={`flex flex-col bg-zinc-950 transition-all duration-200 ease-in-out ${collapsed ? "w-14" : "w-56"} shrink-0`}
        data-testid="sidebar"
      >
        {/* Logo */}
        <div className={`flex items-center h-14 px-3 border-b border-zinc-800 ${collapsed ? "justify-center" : "gap-2"}`}>
          <div className="w-5 h-5 bg-white rounded-sm shrink-0"></div>
          {!collapsed && <span className="text-white font-bold text-sm font-heading">ThreadCore</span>}
        </div>

        {/* Nav */}
        <nav className="flex-1 py-4 space-y-0.5 px-1.5">
          {visibleNav.map((item) => {
            const isActive = location.pathname === item.path;
            return (
              <Link
                key={item.path + item.label}
                to={item.path}
                className={`flex items-center gap-2.5 px-2.5 py-2 rounded-sm text-sm transition-colors duration-150 ${
                  isActive
                    ? "bg-white text-zinc-950 font-medium"
                    : "text-zinc-400 hover:text-white hover:bg-zinc-800"
                } ${collapsed ? "justify-center" : ""}`}
                data-testid={`nav-${item.label.toLowerCase()}`}
              >
                <item.icon size={15} strokeWidth={1.5} className="shrink-0" />
                {!collapsed && <span>{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        {/* User + Collapse */}
        <div className="border-t border-zinc-800 p-2 space-y-1">
          {!collapsed && (
            <div className="px-2 py-1.5">
              <p className="text-white text-xs font-medium truncate">{user?.name}</p>
              <p className="text-zinc-500 text-xs capitalize">{user?.role}</p>
            </div>
          )}
          <button
            onClick={() => logout().then(() => navigate("/login"))}
            className={`flex items-center gap-2 w-full px-2.5 py-2 rounded-sm text-zinc-400 hover:text-white hover:bg-zinc-800 text-sm transition-colors ${collapsed ? "justify-center" : ""}`}
            data-testid="logout-button"
          >
            <LogOut size={14} strokeWidth={1.5} />
            {!collapsed && <span>Sign out</span>}
          </button>
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="flex items-center justify-center w-full py-1.5 text-zinc-600 hover:text-zinc-400 transition-colors"
            data-testid="sidebar-toggle"
          >
            {collapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
          </button>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top bar */}
        <header className="h-14 bg-white border-b border-zinc-200 flex items-center gap-4 px-6 shrink-0">
          <div className="flex-1 max-w-sm relative">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" strokeWidth={1.5} />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={handleSearch}
              placeholder="Search styles... (Enter)"
              className="pl-8 h-8 text-sm rounded-sm border-zinc-200 bg-zinc-50 focus:bg-white focus:border-zinc-950"
              data-testid="global-search-input"
            />
          </div>
          <div className="ml-auto flex items-center gap-3">
            {["admin", "designer", "merchandiser"].includes(user?.role) && (
              <Link to="/styles/new">
                <Button size="sm" className="h-8 bg-zinc-950 hover:bg-zinc-800 text-white rounded-sm text-xs font-medium" data-testid="new-style-button">
                  New Style
                </Button>
              </Link>
            )}
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 bg-zinc-950 rounded-sm flex items-center justify-center text-white text-xs font-bold">
                {user?.name?.[0]?.toUpperCase()}
              </div>
              <span className="text-sm text-zinc-700 hidden sm:block">{user?.name}</span>
            </div>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
