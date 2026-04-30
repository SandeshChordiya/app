import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import client from "@/api/client";
import { AlertTriangle, CheckCircle, Clock, ExternalLink } from "lucide-react";
import { Input } from "@/components/ui/input";

const STATUS_CONFIG = {
  "On Track": { bg: "bg-emerald-100 text-emerald-800", dot: "bg-emerald-500", icon: CheckCircle },
  "At Risk":  { bg: "bg-amber-100 text-amber-800",   dot: "bg-amber-500",   icon: Clock },
  "Delayed":  { bg: "bg-red-100 text-red-800",       dot: "bg-red-500",     icon: AlertTriangle },
};
const STAGE_STATUS_COLORS = {
  pending:     "bg-zinc-100 text-zinc-400",
  submitted:   "bg-blue-50 text-blue-600",
  approved:    "bg-emerald-100 text-emerald-700",
  in_progress: "bg-amber-50 text-amber-600",
  completed:   "bg-emerald-200 text-emerald-800",
  delayed:     "bg-red-100 text-red-700",
};

/** Returns the correct Tailwind class for a "days left" value. */
function daysLeftClass(days) {
  if (days == null) return "text-zinc-600";
  if (days < 0) return "text-red-700";
  if (days < 14) return "text-amber-600";
  return "text-zinc-600";
}

export default function WIPDashboard() {
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [customerFilter, setCustomerFilter] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const r = await client.get("/reports/wip/garment", { params: customerFilter ? { customer: customerFilter } : {} });
      setGroups(r.data);
    } catch (err) {
      console.error("WIP Dashboard load failed:", err);
      setLoadError(true);
    }
    setLoading(false);
  }, [customerFilter]);

  useEffect(() => { load(); }, [load]);

  const totals = groups.reduce((acc, g) => ({
    total: acc.total + g.total_orders,
    delayed: acc.delayed + g.delayed,
    at_risk: acc.at_risk + g.at_risk,
    on_track: acc.on_track + g.on_track,
  }), { total: 0, delayed: 0, at_risk: 0, on_track: 0 });

  return (
    <div className="p-6 max-w-[1600px] mx-auto" data-testid="wip-dashboard">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 font-heading">WIP Dashboard</h1>
          <p className="text-zinc-500 text-sm mt-0.5">Production overview — grouped by customer</p>
        </div>
        <Input value={customerFilter} onChange={e => setCustomerFilter(e.target.value)} placeholder="Filter by customer…" className="w-52 h-9 text-sm rounded-md border-zinc-200" data-testid="customer-filter" />
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-4 gap-3 mb-6">
        {[["Total Orders", totals.total, "text-zinc-900", "kpi-total"], ["On Track", totals.on_track, "text-emerald-700", "kpi-on-track"], ["At Risk", totals.at_risk, "text-amber-600", "kpi-at-risk"], ["Delayed", totals.delayed, "text-red-700", "kpi-delayed"]].map(([l, v, c, t]) => (
          <div key={l} className="bg-white border border-zinc-200 rounded-lg p-4" data-testid={t}>
            <p className="text-xs font-semibold uppercase tracking-widest text-zinc-400 mb-1">{l}</p>
            <p className={`text-2xl font-bold font-mono ${c}`}>{v}</p>
          </div>
        ))}
      </div>

      {loading ? <div className="text-center py-12 text-zinc-400 text-sm">Loading WIP data…</div>
      : loadError ? (
        <div className="bg-red-50 border border-red-200 rounded-lg flex items-center justify-between px-5 py-4" data-testid="wip-load-error">
          <div className="flex items-center gap-2 text-red-700 text-sm">
            <AlertTriangle size={14} strokeWidth={1.5} />
            Failed to load WIP data. Check your connection.
          </div>
          <button onClick={load} className="text-xs text-red-700 underline hover:no-underline">Retry</button>
        </div>
      )
      : groups.length === 0 ? <div className="bg-white border border-zinc-200 rounded-lg flex items-center justify-center h-40 text-zinc-400 text-sm">No active orders</div>
      : groups.map(group => (
        <div key={group.customer} className="mb-6" data-testid={`customer-group-${group.customer}`}>
          <div className="flex items-center gap-3 mb-3">
            <h2 className="text-base font-bold text-zinc-900 font-heading">{group.customer}</h2>
            <div className="flex items-center gap-2 text-xs">
              {group.delayed > 0 && <span className="bg-red-50 text-red-700 px-2 py-0.5 rounded-md font-medium">{group.delayed} Delayed</span>}
              {group.at_risk > 0 && <span className="bg-amber-50 text-amber-700 px-2 py-0.5 rounded-md font-medium">{group.at_risk} At Risk</span>}
              {group.on_track > 0 && <span className="bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-md font-medium">{group.on_track} On Track</span>}
            </div>
          </div>
          <div className="bg-white border border-zinc-200 rounded-lg overflow-hidden">
            <table className="w-full text-xs" data-testid={`wip-table-${group.customer}`}>
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50">
                  <th className="text-left px-3 py-2.5 font-semibold uppercase tracking-widest text-zinc-400 whitespace-nowrap">Order</th>
                  <th className="text-left px-3 py-2.5 font-semibold uppercase tracking-widest text-zinc-400">Style</th>
                  <th className="text-right px-3 py-2.5 font-semibold uppercase tracking-widest text-zinc-400">Qty</th>
                  <th className="text-left px-3 py-2.5 font-semibold uppercase tracking-widest text-zinc-400">Plan Ship</th>
                  <th className="text-left px-3 py-2.5 font-semibold uppercase tracking-widest text-zinc-400">Days Left</th>
                  {group.orders[0]?.stages?.map(s => (
                    <th key={s.stage_name} className="text-center px-2 py-2.5 font-semibold uppercase tracking-widest text-zinc-400 whitespace-nowrap">{s.stage_name.replace(" ", "\n")}</th>
                  ))}
                  <th className="text-center px-3 py-2.5 font-semibold uppercase tracking-widest text-zinc-400">Status</th>
                  <th className="px-2 py-2.5"></th>
                </tr>
              </thead>
              <tbody>
                {group.orders.map((order, i) => {
                  const statusCfg = STATUS_CONFIG[order.overall_status] || STATUS_CONFIG["On Track"];
                  return (
                    <tr key={order.order_id} className={`border-b border-zinc-100 hover:bg-zinc-50 ${i % 2 !== 0 ? "bg-zinc-50/30" : ""}`} data-testid={`wip-row-${order.order_id}`}>
                      <td className="px-3 py-2.5 font-mono font-bold text-zinc-900">{order.order_id}</td>
                      <td className="px-3 py-2.5">
                        <span className="font-mono font-semibold text-zinc-700">{order.style_no}</span>
                        <span className="text-zinc-400 ml-1">{order.style_name}</span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-zinc-700">{order.quantity?.toLocaleString()}</td>
                      <td className="px-3 py-2.5 font-mono text-zinc-600">{order.planned_ship_date || "—"}</td>
                      <td className={`px-3 py-2.5 font-mono font-bold ${daysLeftClass(order.days_to_ship)}`}>
                        {order.days_to_ship != null ? `${order.days_to_ship}d` : "—"}
                      </td>
                      {order.stages?.map(s => (
                        <td key={s.stage_name} className="px-1.5 py-2.5 text-center">
                          <span className={`text-xs px-1.5 py-0.5 rounded-sm font-medium whitespace-nowrap ${STAGE_STATUS_COLORS[s.status] || "bg-zinc-100 text-zinc-400"}`}>
                            {s.status.replace("_"," ")}
                          </span>
                        </td>
                      ))}
                      <td className="px-3 py-2.5 text-center">
                        <span className={`text-xs px-2 py-0.5 rounded-md font-semibold ${statusCfg.bg}`}>{order.overall_status}</span>
                      </td>
                      <td className="px-2 py-2.5">
                        <Link to={`/orders/${order.order_id}`} className="text-blue-500 hover:text-blue-700" data-testid={`wip-view-${order.order_id}`}>
                          <ExternalLink size={12} />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}
