import { useState, useEffect, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import client from "@/api/client";
import {
  LayoutDashboard, Package, Factory, ShoppingCart, Ship, Warehouse,
  Users, GitMerge, Bell, Search, ChevronLeft, ChevronRight,
  LogOut, Layers, Scissors, Box, ChevronDown, ChevronRight as CR
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const NAV_GROUPS = [
  {
    label: "Overview",
    items: [
      { label: "ERP Dashboard", icon: LayoutDashboard, path: "/erp", roles: ["admin","designer","merchandiser","vendor"] },
    ]
  },
  {
    label: "PLM",
    items: [
      { label: "Style Library", icon: Package, path: "/dashboard", roles: ["admin","designer","merchandiser","vendor"] },
    ]
  },
  {
    label: "Supply Chain",
    items: [
      { label: "Fabric Library", icon: Layers, path: "/fabrics", roles: ["admin","designer","merchandiser"] },
      { label: "Fabric Orders", icon: Box, path: "/fabric-orders", roles: ["admin","merchandiser"] },
      { label: "Warehouse", icon: Warehouse, path: "/warehouse", roles: ["admin","merchandiser"] },
    ]
  },
  {
    label: "Production",
    items: [
      { label: "Production Orders", icon: Factory, path: "/production", roles: ["admin","designer","merchandiser"] },
    ]
  },
  {
    label: "Commercial",
    items: [
      { label: "Customer Orders", icon: ShoppingCart, path: "/customer-orders", roles: ["admin","merchandiser"] },
      { label: "Shipments", icon: Ship, path: "/shipments", roles: ["admin","merchandiser"] },
    ]
  },
  {
    label: "Tools",
    items: [
      { label: "Traceability", icon: GitMerge, path: "/traceability", roles: ["admin","designer","merchandiser"] },
      { label: "Admin", icon: Users, path: "/admin", roles: ["admin"] },
    ]
  }
];

function SearchPopup({ onClose }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const inputRef = useRef();

  useEffect(() => { inputRef.current?.focus(); }, []);

  const search = async (val) => {
    setQ(val);
    if (val.length < 2) { setResults(null); return; }
    setLoading(true);
    try {
      const res = await client.get(`/search?q=${encodeURIComponent(val)}`);
      setResults(res.data.results);
    } catch (e) {
      console.error("Search error:", e);
    }
    setLoading(false);
  };

  const allResults = results ? Object.values(results).flat() : [];

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-start justify-center pt-24" onClick={onClose} data-testid="search-popup">
      <div className="bg-white rounded-sm border border-zinc-200 w-full max-w-xl shadow-xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center border-b border-zinc-200 px-4 py-3 gap-2">
          <Search size={14} className="text-zinc-400" strokeWidth={1.5} />
          <input ref={inputRef} value={q} onChange={e => search(e.target.value)} placeholder="Search styles, fabrics, orders, shipments..." className="flex-1 outline-none text-sm text-zinc-900 font-body" data-testid="global-search-field" />
          <span className="text-xs text-zinc-400 font-mono">ESC</span>
        </div>
        {loading && <div className="px-4 py-6 text-sm text-zinc-400 text-center">Searching...</div>}
        {!loading && allResults.length === 0 && q.length >= 2 && <div className="px-4 py-6 text-sm text-zinc-400 text-center">No results found</div>}
        {!loading && allResults.length > 0 && (
          <div className="py-2 max-h-80 overflow-auto">
            {allResults.map((item) => (
              <button key={item.url || item.id} onClick={() => { navigate(item.url); onClose(); }} className="w-full text-left px-4 py-2.5 hover:bg-zinc-50 flex items-center gap-3" data-testid={`search-result-${item.type}-${item.id}`}>
                <span className="text-xs font-mono bg-zinc-100 text-zinc-500 px-1.5 py-0.5 rounded-sm uppercase tracking-widest">{item.type?.replace("_"," ")}</span>
                <span className="text-sm text-zinc-900">{item.name || item.po_number || item.order_number || item.shipment_number || item.code}</span>
                {item.status && <span className="ml-auto text-xs text-zinc-400 capitalize">{item.status}</span>}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function AppLayout({ children }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [notifCount, setNotifCount] = useState(0);

  useEffect(() => {
    const fetchCount = () => client.get("/notifications/count").then(r => setNotifCount(r.data.count)).catch(() => {});
    fetchCount();
    const interval = setInterval(fetchCount, 30000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const handler = (e) => { if (e.key === "k" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); setShowSearch(true); } if (e.key === "Escape") setShowSearch(false); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  return (
    <div className="flex h-screen bg-zinc-50 overflow-hidden" data-testid="app-layout">
      {showSearch && <SearchPopup onClose={() => setShowSearch(false)} />}

      {/* Sidebar */}
      <aside className={`flex flex-col bg-zinc-950 transition-all duration-200 ${collapsed ? "w-14" : "w-56"} shrink-0`} data-testid="sidebar">
        {/* Logo */}
        <div className={`flex items-center h-14 px-3 border-b border-zinc-800 ${collapsed ? "justify-center" : "gap-2"}`}>
          <div className="w-5 h-5 bg-white rounded-sm shrink-0" />
          {!collapsed && <div>
            <span className="text-white font-bold text-sm font-heading block leading-tight">Line Apparel</span>
            <span className="text-zinc-500 text-xs">ERP + PLM</span>
          </div>}
        </div>

        {/* Nav Groups */}
        <nav className="flex-1 py-3 overflow-y-auto overflow-x-hidden">
          {NAV_GROUPS.map(group => {
            const visible = group.items.filter(i => i.roles.includes(user?.role));
            if (visible.length === 0) return null;
            return (
              <div key={group.label} className="mb-3">
                {!collapsed && <p className="px-3 mb-1 text-zinc-600 text-xs font-semibold uppercase tracking-widest">{group.label}</p>}
                {visible.map(item => {
                  const isActive = location.pathname === item.path;
                  return (
                    <Link key={item.path} to={item.path}
                      className={`flex items-center gap-2.5 mx-1.5 px-2 py-2 rounded-sm text-xs transition-colors duration-150 ${isActive ? "bg-zinc-800 text-white font-medium" : "text-zinc-400 hover:text-white hover:bg-zinc-900"} ${collapsed ? "justify-center" : ""}`}
                      data-testid={`nav-${item.label.toLowerCase().replace(/ /g, "-")}`}
                    >
                      <item.icon size={14} strokeWidth={1.5} className="shrink-0" />
                      {!collapsed && <span>{item.label}</span>}
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </nav>

        {/* User footer */}
        <div className="border-t border-zinc-800 p-2 space-y-1">
          {!collapsed && <div className="px-2 py-1">
            <p className="text-white text-xs font-medium truncate">{user?.name}</p>
            <p className="text-zinc-500 text-xs capitalize">{user?.role}</p>
          </div>}
          <button onClick={() => logout().then(() => navigate("/login"))} className={`flex items-center gap-2 w-full px-2 py-2 rounded-sm text-zinc-400 hover:text-white hover:bg-zinc-900 text-xs transition-colors ${collapsed ? "justify-center" : ""}`} data-testid="logout-button">
            <LogOut size={13} strokeWidth={1.5} />
            {!collapsed && "Sign out"}
          </button>
          <button onClick={() => setCollapsed(!collapsed)} className="flex items-center justify-center w-full py-1 text-zinc-600 hover:text-zinc-400" data-testid="sidebar-toggle">
            {collapsed ? <CR size={13} /> : <ChevronLeft size={13} />}
          </button>
        </div>
      </aside>

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Topbar */}
        <header className="h-14 bg-white border-b border-zinc-200 flex items-center gap-3 px-5 shrink-0">
          <button onClick={() => setShowSearch(true)} className="flex items-center gap-2 flex-1 max-w-xs h-8 px-3 rounded-sm border border-zinc-200 bg-zinc-50 text-zinc-400 text-xs hover:border-zinc-400 transition-colors" data-testid="search-trigger">
            <Search size={12} strokeWidth={1.5} />
            <span>Search... (⌘K)</span>
          </button>
          <div className="ml-auto flex items-center gap-3">
            {["admin","designer","merchandiser"].includes(user?.role) && (
              <Link to="/styles/new"><Button size="sm" className="h-8 bg-zinc-950 hover:bg-zinc-800 text-white rounded-sm text-xs" data-testid="new-style-btn">+ New Style</Button></Link>
            )}
            <Link to="/notifications" className="relative p-1.5 text-zinc-500 hover:text-zinc-900 transition-colors" data-testid="notifications-btn">
              <Bell size={16} strokeWidth={1.5} />
              {notifCount > 0 && <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-red-600 text-white text-xs rounded-full flex items-center justify-center font-mono">{notifCount > 9 ? "9+" : notifCount}</span>}
            </Link>
            <div className="w-7 h-7 bg-zinc-950 rounded-sm flex items-center justify-center text-white text-xs font-bold shrink-0" data-testid="user-avatar">
              {user?.name?.[0]?.toUpperCase()}
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-auto">{children}</main>
      </div>
    </div>
  );
}
