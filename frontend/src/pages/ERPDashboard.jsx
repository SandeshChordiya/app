import { useState, useEffect } from "react";
import client from "@/api/client";
import { Link } from "react-router-dom";
import {
  BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis,
  CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from "recharts";
import { AlertTriangle, Package, Factory, Ship, Scissors, CheckCircle } from "lucide-react";

const CHART_COLORS = { ordered: "#09090B", received: "#16A34A", shortage: "#DC2626", in_transit: "#2563EB", delivered: "#D97706" };
const ORDER_STATUS_COLORS = { new: "#A1A1AA", confirmed: "#2563EB", in_production: "#D97706", ready: "#7C3AED", shipped: "#16A34A", delivered: "#059669", cancelled: "#DC2626" };

// Extracted chart config constants to prevent inline object re-creation on every render.
const CHART_MARGIN = { top: 0, right: 0, bottom: 0, left: 0 };
const AXIS_TICK_STYLE = { fontSize: 10, fontFamily: "IBM Plex Mono" };
const Y_AXIS_TICK = { fontSize: 10 };
const TOOLTIP_STYLE = { fontSize: 12, borderRadius: 2, border: "1px solid #e4e4e7" };
const LEGEND_STYLE = { fontSize: 11 };
const PIE_TOOLTIP_STYLE = { fontSize: 11, borderRadius: 2 };
const BAR_RADIUS = [2, 2, 0, 0];

function KPICard({ label, value, sub, icon: Icon, color = "text-zinc-950", alert }) {
  return (
    <div className={`bg-white border rounded-sm p-5 ${alert ? "border-red-200 bg-red-50" : "border-zinc-200"}`} data-testid={`kpi-${label.toLowerCase().replace(/ /g, "-")}`}>
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-semibold uppercase tracking-widest text-zinc-500">{label}</span>
        {Icon && <Icon size={14} className={`${alert ? "text-red-500" : "text-zinc-300"}`} strokeWidth={1.5} />}
      </div>
      <p className={`text-3xl font-bold font-mono ${color} ${alert ? "text-red-600" : ""}`}>{value}</p>
      {sub && <p className="text-xs text-zinc-400 mt-1">{sub}</p>}
    </div>
  );
}

export default function ERPDashboard() {
  const [kpi, setKpi] = useState(null);
  const [fabricChart, setFabricChart] = useState([]);
  const [prodChart, setProdChart] = useState([]);
  const [orderChart, setOrderChart] = useState([]);
  const [shipTimeline, setShipTimeline] = useState([]);
  const [loading, setLoading] = useState(true);

  // Fetch all dashboard data once on mount — no reactive dependencies needed.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    Promise.all([
      client.get("/dashboard/kpi"),
      client.get("/dashboard/fabric-chart"),
      client.get("/dashboard/production-chart"),
      client.get("/dashboard/order-status-chart"),
      client.get("/dashboard/shipment-timeline"),
    ]).then(([k, f, p, o, s]) => {
      setKpi(k.data);
      setFabricChart(f.data);
      setProdChart(p.data);
      setOrderChart(o.data);
      setShipTimeline(s.data);
    }).catch(console.error).finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="flex items-center justify-center h-64 text-zinc-400 text-sm">Loading dashboard...</div>;

  const hasFabricShortage = kpi?.alerts?.fabric_shortages > 0;

  return (
    <div className="p-6 max-w-[1600px] mx-auto space-y-6 animate-fade-in" data-testid="erp-dashboard">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-zinc-950 font-heading">Operations Dashboard</h1>
          <p className="text-zinc-500 text-sm mt-0.5">Line Apparel · Live overview</p>
        </div>
        {hasFabricShortage && (
          <div className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-sm px-3 py-2 text-red-700 text-sm" data-testid="shortage-alert">
            <AlertTriangle size={14} strokeWidth={1.5} />
            <span>{kpi.alerts.fabric_shortages} fabric shortage{kpi.alerts.fabric_shortages > 1 ? "s" : ""} detected</span>
          </div>
        )}
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
        <KPICard label="Fabric Orders" value={kpi?.fabric?.total_orders || 0} sub={`${kpi?.fabric?.receipt_rate || 0}% received`} icon={Package} />
        <KPICard label="Fabric Shortage" value={kpi?.alerts?.fabric_shortages || 0} icon={AlertTriangle} alert={hasFabricShortage} />
        <KPICard label="Active Production" value={kpi?.production?.active_orders || 0} sub={`${kpi?.production?.total_planned || 0} planned`} icon={Factory} />
        <KPICard label="Cutting Loss" value={`${kpi?.production?.cutting_loss_pct || 0}%`} sub="avg across orders" icon={Scissors} color={parseFloat(kpi?.production?.cutting_loss_pct || 0) > 5 ? "text-amber-600" : "text-emerald-600"} />
        <KPICard label="In Transit" value={kpi?.shipments?.in_transit || 0} sub={`${kpi?.shipments?.total || 0} total shipments`} icon={Ship} color="text-blue-600" />
        <KPICard label="Delivered" value={kpi?.shipments?.delivered || 0} sub={`${kpi?.orders?.fulfillment_rate || 0}% fulfillment`} icon={CheckCircle} color="text-emerald-600" />
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Fabric Chart */}
        <div className="bg-white border border-zinc-200 rounded-sm p-5" data-testid="fabric-chart">
          <h3 className="text-sm font-semibold text-zinc-900 font-heading mb-4">Fabric Orders vs Received</h3>
          {fabricChart.length === 0 ? (
            <div className="h-48 flex items-center justify-center text-zinc-400 text-sm">No fabric order data yet</div>
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={fabricChart} margin={CHART_MARGIN}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f4f4f5" />
                <XAxis dataKey="name" tick={AXIS_TICK_STYLE} />
                <YAxis tick={Y_AXIS_TICK} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={LEGEND_STYLE} />
                <Bar dataKey="ordered" name="Ordered" fill={CHART_COLORS.ordered} radius={BAR_RADIUS} />
                <Bar dataKey="received" name="Received" fill={CHART_COLORS.received} radius={BAR_RADIUS} />
                <Bar dataKey="shortage" name="Shortage" fill={CHART_COLORS.shortage} radius={BAR_RADIUS} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Production Chart */}
        <div className="bg-white border border-zinc-200 rounded-sm p-5" data-testid="production-chart">
          <h3 className="text-sm font-semibold text-zinc-900 font-heading mb-4">Production: Planned vs Finished</h3>
          {prodChart.length === 0 ? (
            <div className="h-48 flex items-center justify-center text-zinc-400 text-sm">No production data yet</div>
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={prodChart} margin={CHART_MARGIN}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f4f4f5" />
                <XAxis dataKey="name" tick={AXIS_TICK_STYLE} />
                <YAxis tick={Y_AXIS_TICK} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={LEGEND_STYLE} />
                <Bar dataKey="planned" name="Planned" fill={CHART_COLORS.ordered} radius={BAR_RADIUS} />
                <Bar dataKey="finished" name="Finished" fill={CHART_COLORS.received} radius={BAR_RADIUS} />
                <Bar dataKey="rejected" name="Rejected" fill={CHART_COLORS.shortage} radius={BAR_RADIUS} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Order Status Donut */}
        <div className="bg-white border border-zinc-200 rounded-sm p-5" data-testid="order-status-chart">
          <h3 className="text-sm font-semibold text-zinc-900 font-heading mb-4">Order Status Breakdown</h3>
          {orderChart.length === 0 ? (
            <div className="h-40 flex items-center justify-center text-zinc-400 text-sm">No order data</div>
          ) : (
            <ResponsiveContainer width="100%" height={180}>
              <PieChart>
                <Pie data={orderChart} cx="50%" cy="50%" innerRadius={50} outerRadius={75} dataKey="value" label={({ name, value }) => `${name}: ${value}`} labelLine={false} fontSize={10}>
                  {orderChart.map((entry) => (
                    <Cell key={entry.name} fill={ORDER_STATUS_COLORS[entry.name] || "#a1a1aa"} />
                  ))}
                </Pie>
                <Tooltip contentStyle={PIE_TOOLTIP_STYLE} />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Production Stats */}
        <div className="bg-white border border-zinc-200 rounded-sm p-5">
          <h3 className="text-sm font-semibold text-zinc-900 font-heading mb-4">Production Summary</h3>
          <div className="space-y-3">
            {[
              { label: "Completion Rate", value: kpi?.production?.completion_rate, color: "bg-emerald-500" },
              { label: "Receipt Rate", value: kpi?.fabric?.receipt_rate, color: "bg-blue-500" },
              { label: "Fulfillment Rate", value: kpi?.orders?.fulfillment_rate, color: "bg-zinc-900" },
            ].map(({ label, value, color }) => (
              <div key={label}>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs text-zinc-500">{label}</span>
                  <span className="text-xs font-mono font-bold text-zinc-900">{value || 0}%</span>
                </div>
                <div className="h-1.5 bg-zinc-100 rounded-sm overflow-hidden">
                  <div className={`h-full ${color} transition-all duration-500`} style={{ width: `${Math.min(value || 0, 100)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Shipments */}
        <div className="bg-white border border-zinc-200 rounded-sm p-5" data-testid="shipment-timeline">
          <h3 className="text-sm font-semibold text-zinc-900 font-heading mb-4">Active Shipments</h3>
          {shipTimeline.length === 0 ? (
            <div className="text-center py-6 text-zinc-400 text-sm">No shipments yet</div>
          ) : (
            <div className="space-y-3">
              {shipTimeline.map(s => (
                <Link key={s.id} to="/shipments" className="flex items-center gap-2 p-2 rounded-sm hover:bg-zinc-50 transition-colors">
                  <div className={`w-2 h-2 rounded-full shrink-0 ${s.status === "in_transit" ? "bg-blue-500" : s.status === "delivered" ? "bg-emerald-500" : "bg-zinc-300"}`} />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-mono text-zinc-700 truncate">{s.number}</p>
                    <p className="text-xs text-zinc-400">{s.origin} → {s.destination}</p>
                  </div>
                  <span className={`text-xs px-1.5 py-0.5 rounded-sm font-medium shrink-0 ${s.status === "in_transit" ? "bg-blue-50 text-blue-700" : "bg-zinc-100 text-zinc-600"}`}>{s.status}</span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Quick Links */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: "New Fabric Order", path: "/fabric-orders", color: "bg-zinc-950 text-white" },
          { label: "New Production Order", path: "/production", color: "bg-white border border-zinc-200 text-zinc-900" },
          { label: "New Customer Order", path: "/customer-orders", color: "bg-white border border-zinc-200 text-zinc-900" },
          { label: "Trace an Item", path: "/traceability", color: "bg-white border border-zinc-200 text-zinc-900" },
        ].map(({ label, path, color }) => (
          <Link key={label} to={path} className={`${color} rounded-sm px-4 py-3 text-sm font-medium text-center hover:opacity-90 transition-opacity`} data-testid={`quick-link-${label.toLowerCase().replace(/ /g, "-")}`}>
            {label}
          </Link>
        ))}
      </div>
    </div>
  );
}
