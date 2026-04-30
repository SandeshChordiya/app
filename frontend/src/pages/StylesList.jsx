import { useState, useEffect, useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import client from "@/api/client";
import { useAuth } from "@/contexts/AuthContext";
import { Plus, Search, Package, AlertTriangle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const STATUS_TAG = { draft: "bg-zinc-100 text-zinc-600", active: "bg-emerald-50 text-emerald-700", discontinued: "bg-red-50 text-red-500" };
const SEASONS = ["All", "SS25", "AW25", "SS26", "AW26", "Resort 2026", "Pre-Fall 2026"];
const CATEGORIES = ["All", "Tops", "Bottoms", "Outerwear", "Dresses", "Knitwear", "Accessories"];

export default function StylesList() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [styles, setStyles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [q, setQ] = useState("");
  const [season, setSeason] = useState("All");
  const [category, setCategory] = useState("All");
  const [status, setStatus] = useState("all");

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const params = {};
      if (q) params.q = q;
      if (season !== "All") params.season = season;
      if (category !== "All") params.category = category;
      if (status !== "all") params.status = status;
      const r = await client.get("/styles", { params });
      setStyles(r.data);
    } catch (err) {
      console.error("StylesList load failed:", err);
      setLoadError(true);
    }
    setLoading(false);
  }, [q, season, category, status]);

  useEffect(() => { load(); }, [load]);

  const stats = { total: styles.length, active: styles.filter(s => s.status === "active").length, draft: styles.filter(s => s.status === "draft").length };

  return (
    <div className="p-6 max-w-7xl mx-auto" data-testid="styles-list">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 font-heading">Style Library</h1>
          <p className="text-zinc-500 text-sm mt-0.5">All styles — single source of truth</p>
        </div>
        {["admin","designer","merchandiser"].includes(user?.role) && (
          <Link to="/styles/new" className="flex items-center gap-1.5 h-9 px-4 bg-zinc-900 hover:bg-zinc-700 text-white rounded-md text-sm font-medium transition-colors" data-testid="create-style-btn">
            <Plus size={14} strokeWidth={2} />New Style
          </Link>
        )}
      </div>

      <div className="grid grid-cols-3 gap-3 mb-5">
        {[{ l: "Total Styles", v: stats.total, t: "stat-total" }, { l: "Active", v: stats.active, t: "stat-active" }, { l: "Draft", v: stats.draft, t: "stat-draft" }].map(s => (
          <div key={s.l} className="bg-white border border-zinc-200 rounded-lg p-4" data-testid={s.t}>
            <p className="text-xs font-semibold uppercase tracking-widest text-zinc-400 mb-1">{s.l}</p>
            <p className="text-2xl font-bold text-zinc-900 font-heading">{s.v}</p>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-2 mb-4 flex-wrap">
        <div className="relative min-w-52">
          <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
          <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Style no, name, customer…" className="pl-7 h-9 text-sm rounded-md border-zinc-200" data-testid="search-input" />
        </div>
        <Select value={season} onValueChange={setSeason}><SelectTrigger className="w-32 h-9 text-sm rounded-md border-zinc-200" data-testid="season-filter"><SelectValue /></SelectTrigger><SelectContent>{SEASONS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select>
        <Select value={category} onValueChange={setCategory}><SelectTrigger className="w-36 h-9 text-sm rounded-md border-zinc-200" data-testid="category-filter"><SelectValue /></SelectTrigger><SelectContent>{CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select>
        <Select value={status} onValueChange={setStatus}><SelectTrigger className="w-28 h-9 text-sm rounded-md border-zinc-200" data-testid="status-filter"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All</SelectItem><SelectItem value="draft">Draft</SelectItem><SelectItem value="active">Active</SelectItem></SelectContent></Select>
      </div>

      <div className="bg-white border border-zinc-200 rounded-lg overflow-hidden">
        <table className="w-full text-sm" data-testid="styles-table">
          <thead>
            <tr className="border-b border-zinc-200 bg-zinc-50">
              {["Style No", "Style Name", "Customer", "Season", "Category", "Status", "Updated"].map(h => (
                <th key={h} className="text-left px-4 py-3 text-xs font-semibold uppercase tracking-widest text-zinc-400 whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? <tr><td colSpan={7} className="text-center py-12 text-zinc-400 text-sm">Loading…</td></tr>
            : loadError ? (
              <tr><td colSpan={7} className="text-center py-10">
                <div className="inline-flex items-center gap-2 text-red-600 text-sm bg-red-50 border border-red-200 rounded-lg px-4 py-3">
                  <AlertTriangle size={14} strokeWidth={1.5} />
                  Failed to load styles.
                  <button onClick={load} className="underline hover:no-underline ml-1">Retry</button>
                </div>
              </td></tr>
            )
            : styles.length === 0 ? (
              <tr><td colSpan={7} className="text-center py-14">
                <Package size={28} className="mx-auto mb-2 text-zinc-200" strokeWidth={1} />
                <p className="text-zinc-400 text-sm">No styles yet. Create your first style.</p>
              </td></tr>
            ) : styles.map((s, i) => (
              <tr key={s.id} className={`border-b border-zinc-100 hover:bg-zinc-50 cursor-pointer ${i % 2 !== 0 ? "bg-zinc-50/30" : ""}`}
                onClick={() => navigate(`/styles/${s.style_no}`)} data-testid={`style-row-${s.style_no}`}>
                <td className="px-4 py-3 font-mono text-sm font-bold text-zinc-900">{s.style_no}</td>
                <td className="px-4 py-3 font-medium text-zinc-900">{s.style_name}</td>
                <td className="px-4 py-3 text-zinc-600">{s.customer || "—"}</td>
                <td className="px-4 py-3 text-zinc-500 font-mono text-xs">{s.season || "—"}</td>
                <td className="px-4 py-3 text-zinc-600">{s.category || "—"}</td>
                <td className="px-4 py-3"><span className={`text-xs px-2 py-0.5 rounded-md font-medium ${STATUS_TAG[s.status] || "bg-zinc-100 text-zinc-600"}`}>{s.status}</span></td>
                <td className="px-4 py-3 text-zinc-400 text-xs">{new Date(s.updated_at).toLocaleDateString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
