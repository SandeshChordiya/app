import { useState, useEffect, useCallback } from "react";
import client from "@/api/client";
import { FileDown, AlertTriangle } from "lucide-react";
import { Input } from "@/components/ui/input";

const API_URL = process.env.REACT_APP_BACKEND_URL;
const STATUS_COLORS = {
  "On Track": "bg-emerald-100 text-emerald-800",
  "At Risk":  "bg-amber-100 text-amber-800",
  "Delayed":  "bg-red-100 text-red-800",
};
const STAGE_COLORS = { pending: "bg-zinc-100 text-zinc-400", submitted: "bg-blue-50 text-blue-600", approved: "bg-emerald-100 text-emerald-700", in_progress: "bg-amber-50 text-amber-600", completed: "bg-emerald-200 text-emerald-800", delayed: "bg-red-100 text-red-700" };

/** Returns Tailwind class for days-left cell coloring. */
function daysLeftClass(days) {
  if (days == null) return "text-zinc-600";
  if (days < 0) return "text-red-700 bg-red-50";
  if (days < 14) return "text-amber-600";
  return "text-zinc-600";
}

export default function Reports() {
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [exportError, setExportError] = useState(false);
  const [customerFilter, setCustomerFilter] = useState("");
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const r = await client.get("/reports/wip/garment", { params: customerFilter ? { customer: customerFilter } : {} });
      setGroups(r.data);
    } catch (err) {
      console.error("WIP report load failed:", err);
      setLoadError(true);
    }
    setLoading(false);
  }, [customerFilter]);

  useEffect(() => { load(); }, [load]);

  const exportExcel = async () => {
    setExporting(true);
    setExportError(false);
    try {
      const params = new URLSearchParams();
      if (customerFilter) params.set("customer", customerFilter);
      const url = `${API_URL}/api/reports/wip/garment/export?${params}`;
      const a = document.createElement("a");
      a.href = url; a.download = "garment_wip.xlsx"; document.body.appendChild(a);
      a.click(); document.body.removeChild(a);
    } catch (err) {
      console.error("Excel export failed:", err);
      setExportError(true);
    }
    setExporting(false);
  };

  const allRows = groups.flatMap(g => g.orders);
  const delayed = allRows.filter(r => r.overall_status === "Delayed").length;
  const atRisk = allRows.filter(r => r.overall_status === "At Risk").length;
  const allStages = allRows[0]?.stages?.map(s => s.stage_name) || [];

  return (
    <div className="p-6 max-w-[1600px] mx-auto" data-testid="reports-page">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 font-heading">WIP Reports</h1>
          <p className="text-zinc-500 text-sm mt-0.5">Garment WIP — real-time, grouped by customer</p>
        </div>
        <div className="flex items-center gap-3">
          <Input value={customerFilter} onChange={e => setCustomerFilter(e.target.value)} placeholder="Filter by customer…" className="w-48 h-9 text-sm rounded-md border-zinc-200" data-testid="report-customer-filter" />
          <button onClick={exportExcel} disabled={exporting}
            className="flex items-center gap-2 h-9 px-4 bg-white border-2 border-emerald-600 text-emerald-700 font-semibold rounded-md text-sm hover:bg-emerald-50 transition-colors disabled:opacity-60"
            data-testid="export-excel-button">
            <FileDown size={15} strokeWidth={2} />
            {exporting ? "Exporting…" : "Export to Excel"}
          </button>
        </div>
      </div>

      {/* Alert strip */}
      {(delayed > 0 || atRisk > 0) && (
        <div className="flex items-center gap-3 bg-red-50 border border-red-200 rounded-lg px-4 py-3 mb-5 text-sm text-red-700" data-testid="alert-strip">
          <AlertTriangle size={15} strokeWidth={1.5} />
          <span>{delayed > 0 && <strong>{delayed} Delayed</strong>}{delayed > 0 && atRisk > 0 && " · "}{atRisk > 0 && <strong>{atRisk} At Risk</strong>} — requires attention</span>
        </div>
      )}

      {exportError && (
        <div className="mb-4 bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700 flex items-center gap-2" data-testid="export-error">
          <AlertTriangle size={14} strokeWidth={1.5} />
          Export failed. Please try again or contact support.
        </div>
      )}

      {loading ? <div className="text-center py-10 text-zinc-400 text-sm">Loading report…</div>
      : loadError ? (
        <div className="bg-red-50 border border-red-200 rounded-lg flex items-center justify-between px-5 py-4" data-testid="report-load-error">
          <div className="flex items-center gap-2 text-red-700 text-sm"><AlertTriangle size={14} strokeWidth={1.5} />Failed to load report data.</div>
          <button onClick={load} className="text-xs text-red-700 underline hover:no-underline">Retry</button>
        </div>
      )
      : groups.length === 0 ? <div className="bg-white border border-zinc-200 rounded-lg flex items-center justify-center h-40 text-zinc-400 text-sm">No active orders to report</div>
      : (
        <div className="bg-white border border-zinc-200 rounded-lg overflow-auto">
          <table className="w-full text-xs whitespace-nowrap" data-testid="wip-report-table">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-900 text-white">
                <th className="text-left px-3 py-3 font-semibold uppercase tracking-widest">Customer</th>
                <th className="text-left px-3 py-3 font-semibold uppercase tracking-widest">Order ID</th>
                <th className="text-left px-3 py-3 font-semibold uppercase tracking-widest">Style No</th>
                <th className="text-left px-3 py-3 font-semibold uppercase tracking-widest">Style Name</th>
                <th className="text-right px-3 py-3 font-semibold uppercase tracking-widest">Qty</th>
                <th className="text-left px-3 py-3 font-semibold uppercase tracking-widest">Order Date</th>
                <th className="text-left px-3 py-3 font-semibold uppercase tracking-widest">Plan Ship</th>
                <th className="text-left px-3 py-3 font-semibold uppercase tracking-widest">Ex-Factory</th>
                <th className="text-left px-3 py-3 font-semibold uppercase tracking-widest">Destination</th>
                <th className="text-center px-3 py-3 font-semibold uppercase tracking-widest">Days Left</th>
                {allStages.map(s => <th key={s} className="text-center px-2 py-3 font-semibold uppercase tracking-widest">{s}</th>)}
                <th className="text-center px-3 py-3 font-semibold uppercase tracking-widest">Status</th>
              </tr>
            </thead>
            <tbody>
              {groups.map(group => group.orders.map((order, i) => (
                <tr key={order.order_id}
                  className={`border-b border-zinc-100 hover:bg-zinc-50 ${i === 0 ? "border-t-2 border-t-zinc-300" : ""}`}
                  data-testid={`report-row-${order.order_id}`}>
                  <td className="px-3 py-2.5 font-semibold text-zinc-900">{i === 0 ? group.customer : ""}</td>
                  <td className="px-3 py-2.5 font-mono font-bold text-zinc-900">{order.order_id}</td>
                  <td className="px-3 py-2.5 font-mono font-bold text-zinc-800">{order.style_no}</td>
                  <td className="px-3 py-2.5 text-zinc-600 max-w-32 truncate">{order.style_name}</td>
                  <td className="px-3 py-2.5 text-right font-mono text-zinc-700">{order.quantity?.toLocaleString()}</td>
                  <td className="px-3 py-2.5 font-mono text-zinc-500">{order.order_date || "—"}</td>
                  <td className="px-3 py-2.5 font-mono text-zinc-600 font-medium">{order.planned_ship_date || "—"}</td>
                  <td className="px-3 py-2.5 font-mono text-zinc-500">{order.ex_factory_date || "—"}</td>
                  <td className="px-3 py-2.5 text-zinc-500">{order.destination || "—"}</td>
                  <td className={`px-3 py-2.5 text-center font-mono font-bold ${daysLeftClass(order.days_to_ship)}`}>
                    {order.days_to_ship != null ? `${order.days_to_ship}d` : "—"}
                  </td>
                  {allStages.map(sn => {
                    const s = order.stages?.find(st => st.stage_name === sn);
                    return <td key={sn} className="px-1.5 py-2.5 text-center"><span className={`text-xs px-1.5 py-0.5 rounded-sm font-medium ${STAGE_COLORS[s?.status || "pending"]}`}>{(s?.status || "pending").replace("_"," ")}</span></td>;
                  })}
                  <td className="px-3 py-2.5 text-center"><span className={`text-xs px-2 py-0.5 rounded-md font-semibold ${STATUS_COLORS[order.overall_status] || ""}`}>{order.overall_status}</span></td>
                </tr>
              )))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
