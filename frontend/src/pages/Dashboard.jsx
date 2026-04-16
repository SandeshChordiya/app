import { useState, useEffect, useCallback } from "react";
import { Link, useSearchParams } from "react-router-dom";
import client from "@/api/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Search, Package, Filter } from "lucide-react";

const STATUS_COLORS = {
  draft: "bg-zinc-100 text-zinc-600",
  active: "bg-emerald-50 text-emerald-700 border border-emerald-200",
  archived: "bg-red-50 text-red-600",
};

const CATEGORIES = ["All", "Tops", "Bottoms", "Outerwear", "Dresses", "Knitwear", "Accessories"];
const SEASONS = ["All", "SS25", "AW25", "SS26", "AW26", "Resort 2026"];

export default function Dashboard() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [styles, setStyles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(searchParams.get("q") || "");
  const [status, setStatus] = useState("all");
  const [category, setCategory] = useState("All");

  const fetchStyles = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (search) params.q = search;
      if (status !== "all") params.status = status;
      if (category !== "All") params.category = category;
      const res = await client.get("/styles", { params });
      setStyles(res.data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [search, status, category]);

  useEffect(() => { fetchStyles(); }, [fetchStyles]);

  const stats = {
    total: styles.length,
    active: styles.filter(s => s.status === "active").length,
    draft: styles.filter(s => s.status === "draft").length,
  };

  return (
    <div className="p-6 max-w-7xl mx-auto animate-fade-in" data-testid="dashboard-page">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-zinc-950 font-heading">Style Library</h1>
          <p className="text-zinc-500 text-sm mt-0.5">All styles across seasons</p>
        </div>
        {["admin", "designer", "merchandiser"].includes(user?.role) && (
          <Link to="/styles/new">
            <Button className="h-9 bg-zinc-950 hover:bg-zinc-800 text-white rounded-sm text-sm gap-1.5" data-testid="create-style-btn">
              <Plus size={14} strokeWidth={2} />
              New Style
            </Button>
          </Link>
        )}
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3 mb-6">
        {[
          { label: "Total Styles", value: stats.total, testid: "stat-total" },
          { label: "Active", value: stats.active, testid: "stat-active" },
          { label: "Draft", value: stats.draft, testid: "stat-draft" },
        ].map((stat) => (
          <div key={stat.label} className="bg-white border border-zinc-200 rounded-sm p-4" data-testid={stat.testid}>
            <p className="text-xs font-semibold uppercase tracking-widest text-zinc-400 mb-1">{stat.label}</p>
            <p className="text-2xl font-bold text-zinc-950 font-heading">{stat.value}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex items-center gap-2 mb-4 flex-wrap">
        <div className="relative flex-1 min-w-48 max-w-xs">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" strokeWidth={1.5} />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && fetchStyles()}
            placeholder="Search styles..."
            className="pl-8 h-9 text-sm rounded-sm border-zinc-200"
            data-testid="dashboard-search-input"
          />
        </div>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-32 h-9 text-sm rounded-sm border-zinc-200" data-testid="status-filter">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Status</SelectItem>
            <SelectItem value="draft">Draft</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="archived">Archived</SelectItem>
          </SelectContent>
        </Select>
        <Select value={category} onValueChange={setCategory}>
          <SelectTrigger className="w-36 h-9 text-sm rounded-sm border-zinc-200" data-testid="category-filter">
            <SelectValue placeholder="Category" />
          </SelectTrigger>
          <SelectContent>
            {CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {/* Table */}
      <div className="bg-white border border-zinc-200 rounded-sm overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center h-48 text-zinc-400 text-sm" data-testid="loading-styles">
            Loading styles...
          </div>
        ) : styles.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-48 text-zinc-400" data-testid="empty-styles">
            <Package size={32} strokeWidth={1} className="mb-3 text-zinc-300" />
            <p className="text-sm font-medium">No styles found</p>
            <p className="text-xs mt-1">Create your first style to get started</p>
          </div>
        ) : (
          <table className="w-full text-sm" data-testid="styles-table">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50">
                <th className="text-left px-4 py-3 text-xs font-semibold uppercase tracking-widest text-zinc-500">Style #</th>
                <th className="text-left px-4 py-3 text-xs font-semibold uppercase tracking-widest text-zinc-500">Name</th>
                <th className="text-left px-4 py-3 text-xs font-semibold uppercase tracking-widest text-zinc-500">Category</th>
                <th className="text-left px-4 py-3 text-xs font-semibold uppercase tracking-widest text-zinc-500">Season</th>
                <th className="text-left px-4 py-3 text-xs font-semibold uppercase tracking-widest text-zinc-500">Status</th>
                <th className="text-left px-4 py-3 text-xs font-semibold uppercase tracking-widest text-zinc-500">Updated</th>
              </tr>
            </thead>
            <tbody>
              {styles.map((style, idx) => (
                <tr
                  key={style.id}
                  className={`border-b border-zinc-100 hover:bg-zinc-50 cursor-pointer transition-colors ${idx % 2 === 0 ? "" : "bg-zinc-50/50"}`}
                  onClick={() => window.location.href = `/styles/${style.id}`}
                  data-testid={`style-row-${style.id}`}
                >
                  <td className="px-4 py-3 font-mono text-xs text-zinc-600">{style.style_number}</td>
                  <td className="px-4 py-3 font-medium text-zinc-900">
                    <Link to={`/styles/${style.id}`} className="hover:underline" onClick={e => e.stopPropagation()}>
                      {style.name}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-zinc-600">{style.category || "—"}</td>
                  <td className="px-4 py-3 text-zinc-600">{style.season || "—"}</td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded-sm font-medium ${STATUS_COLORS[style.status] || "bg-zinc-100 text-zinc-600"}`}>
                      {style.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-zinc-400 text-xs">
                    {new Date(style.updated_at).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
