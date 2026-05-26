import { useState, useEffect, useRef, useCallback } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import client from "@/api/client";
import AIAssistant from "@/components/AIAssistant";
import {
  Package, Factory, BarChart2, FileText, Settings, Users,
  Bell, Search, ChevronLeft, ChevronRight, LogOut, Layers, ShoppingBag, Upload
} from "lucide-react";

const NAV = [
  { label: "Styles", icon: Package, path: "/styles", roles: ["admin","designer","pattern_maker","merchandiser","production","vendor"] },
  { label: "WIP Dashboard", icon: Factory, path: "/wip", roles: ["admin","merchandiser","production"] },
  { label: "Inventory", icon: Layers, path: "/inventory", roles: ["admin","merchandiser","production"] },
  { label: "Sales Orders", icon: ShoppingBag, path: "/sales-orders", roles: ["admin","merchandiser"] },
  { label: "Imports", icon: Upload, path: "/imports", roles: ["admin","designer","merchandiser"] },
  { label: "Reports", icon: FileText, path: "/reports", roles: ["admin","merchandiser","production"] },
  { label: "Stage Config", icon: Settings, path: "/settings/stages", roles: ["admin"] },
  { label: "Admin", icon: Users, path: "/admin", roles: ["admin"] },
];

const STATUS_STYLE = {
  "On Track": "bg-emerald-100 text-emerald-800",
  "At Risk": "bg-amber-100 text-amber-800",
  "Delayed": "bg-red-100 text-red-800",
};

function SearchBar({ onClose }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const ref = useRef();
  useEffect(() => { ref.current?.focus(); }, []);

  const doSearch = useCallback(async (val) => {
    setQ(val);
    if (val.length < 2) { setResults([]); return; }
    setLoading(true);
    try {
      const r = await client.get("/styles", { params: { q: val, limit: 5 } });
      setResults(r.data);
    } catch (e) { console.error("Search error:", e); }
    setLoading(false);
  }, []);

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-start justify-center pt-20" onClick={onClose} data-testid="search-overlay">
      <div className="bg-white rounded-lg border border-zinc-200 w-full max-w-lg shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-2 px-4 py-3 border-b border-zinc-200">
          <Search size={14} className="text-zinc-400" />
          <input ref={ref} value={q} onChange={e => doSearch(e.target.value)}
            placeholder="Search styles by number, name, customer…"
            className="flex-1 outline-none text-sm text-zinc-900"
            data-testid="search-input" />
          <kbd className="text-xs text-zinc-400 font-mono">ESC</kbd>
        </div>
        {loading && <div className="px-4 py-4 text-sm text-zinc-400 text-center">Searching…</div>}
        {!loading && results.length === 0 && q.length >= 2 && <div className="px-4 py-4 text-sm text-zinc-400 text-center">No results</div>}
        {results.map(s => (
          <button key={s.id} onClick={() => { navigate(`/styles/${s.style_no}`); onClose(); }}
            className="w-full text-left px-4 py-3 hover:bg-zinc-50 flex items-center gap-3 border-b border-zinc-100 last:border-0"
            data-testid={`search-result-${s.style_no}`}>
            <span className="font-mono text-xs font-bold text-zinc-900">{s.style_no}</span>
            <span className="text-sm text-zinc-600">{s.style_name}</span>
            {s.customer && <span className="ml-auto text-xs text-zinc-400">{s.customer}</span>}
          </button>
        ))}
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
    const t = setInterval(fetchCount, 30000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const handler = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") { e.preventDefault(); setShowSearch(true); }
      if (e.key === "Escape") setShowSearch(false);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const visibleNav = NAV.filter(n => n.roles.includes(user?.role));

  return (
    <div className="flex h-screen bg-zinc-100 overflow-hidden" data-testid="app-layout">
      {showSearch && <SearchBar onClose={() => setShowSearch(false)} />}

      {/* Sidebar */}
      <aside className={`flex flex-col bg-zinc-900 transition-all duration-200 shrink-0 ${collapsed ? "w-14" : "w-56"}`} data-testid="sidebar">
        <div className={`flex items-center h-14 px-3 border-b border-zinc-800 ${collapsed ? "justify-center" : "gap-2.5"}`}>
          <div className="w-5 h-5 bg-white rounded-sm shrink-0" />
          {!collapsed && <div><p className="text-white font-bold text-sm font-heading leading-none">Line Apparel</p><p className="text-zinc-500 text-xs">ERP + PLM</p></div>}
        </div>

        <nav className="flex-1 py-3 space-y-0.5 px-1.5 overflow-y-auto">
          {visibleNav.map(item => {
            const active = location.pathname.startsWith(item.path) && (item.path !== "/styles" || location.pathname === "/styles" || location.pathname.startsWith("/styles/"));
            return (
              <Link key={item.path} to={item.path}
                className={`flex items-center gap-2.5 px-2.5 py-2 rounded-sm text-xs transition-colors ${active ? "bg-zinc-700 text-white font-medium" : "text-zinc-400 hover:bg-zinc-800 hover:text-white"} ${collapsed ? "justify-center" : ""}`}
                data-testid={`nav-${item.label.toLowerCase().replace(/ /g, "-")}`}>
                <item.icon size={14} strokeWidth={1.5} className="shrink-0" />
                {!collapsed && item.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-zinc-800 p-2 space-y-1">
          {!collapsed && <div className="px-2 py-1"><p className="text-white text-xs font-medium truncate">{user?.name}</p><p className="text-zinc-500 text-xs capitalize">{user?.role}</p></div>}
          <button onClick={() => logout().then(() => navigate("/login"))}
            className={`flex items-center gap-2 w-full px-2.5 py-2 rounded-sm text-zinc-400 hover:text-white hover:bg-zinc-800 text-xs ${collapsed ? "justify-center" : ""}`}
            data-testid="logout-button"><LogOut size={13} />{!collapsed && "Sign out"}</button>
          <button onClick={() => setCollapsed(c => !c)} className="flex items-center justify-center w-full py-1 text-zinc-600 hover:text-zinc-400">
            {collapsed ? <ChevronRight size={13} /> : <ChevronLeft size={13} />}
          </button>
        </div>
      </aside>

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="h-14 bg-white border-b border-zinc-200 flex items-center gap-3 px-5 shrink-0">
          <button onClick={() => setShowSearch(true)}
            className="flex items-center gap-2 h-8 px-3 rounded-md border border-zinc-200 bg-zinc-50 text-zinc-400 text-xs hover:border-zinc-400 transition-colors flex-1 max-w-xs"
            data-testid="search-trigger">
            <Search size={12} /><span>Search… (⌘K)</span>
          </button>
          <div className="ml-auto flex items-center gap-3">
            {["admin","designer","merchandiser"].includes(user?.role) && (
              <Link to="/styles/new" className="h-8 px-3 bg-zinc-900 hover:bg-zinc-700 text-white rounded-md text-xs flex items-center font-medium transition-colors" data-testid="new-style-btn">+ New Style</Link>
            )}
            <div className="relative">
              <Bell size={16} className="text-zinc-400 hover:text-zinc-900 cursor-pointer" strokeWidth={1.5} />
              {notifCount > 0 && <span className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-red-500 text-white text-xs rounded-full flex items-center justify-center font-mono">{notifCount > 9 ? "9+" : notifCount}</span>}
            </div>
            <div className="w-7 h-7 bg-zinc-900 rounded-md flex items-center justify-center text-white text-xs font-bold">{user?.name?.[0]?.toUpperCase()}</div>
          </div>
        </header>
        <main className="flex-1 overflow-auto">{children}</main>
      </div>
      {/* AI Assistant floating button — available on every page */}
      <AIAssistant />
    </div>
  );
}
