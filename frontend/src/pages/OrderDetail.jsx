import { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import client from "@/api/client";
import { useAuth } from "@/contexts/AuthContext";
import { ArrowLeft, CheckCircle, Clock, Circle, AlertCircle } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const STAGE_STATUS = ["pending", "submitted", "approved", "in_progress", "completed", "delayed"];
const STATUS_CONFIG = {
  pending:     { color: "text-zinc-400", bg: "bg-zinc-100",    dot: "bg-zinc-300" },
  submitted:   { color: "text-blue-600", bg: "bg-blue-50",     dot: "bg-blue-400" },
  approved:    { color: "text-emerald-700", bg: "bg-emerald-50", dot: "bg-emerald-500" },
  in_progress: { color: "text-amber-700", bg: "bg-amber-50",   dot: "bg-amber-400" },
  completed:   { color: "text-emerald-700", bg: "bg-emerald-100", dot: "bg-emerald-600" },
  delayed:     { color: "text-red-700", bg: "bg-red-50",       dot: "bg-red-500" },
};

/** Renders the correct icon for a production stage status — extracted to avoid nested ternaries. */
function StageIcon({ status }) {
  if (status === "completed")   return <CheckCircle size={14} className="text-white" strokeWidth={2} />;
  if (status === "delayed")     return <AlertCircle size={14} className="text-red-600" strokeWidth={2} />;
  if (status === "in_progress") return <Clock size={14} className="text-amber-600" strokeWidth={1.5} />;
  return <Circle size={14} className="text-zinc-400" strokeWidth={1.5} />;
}

export default function OrderDetail() {
  const { orderId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [order, setOrder] = useState(null);
  const [tracking, setTracking] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editStage, setEditStage] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [saving, setSaving] = useState(false);

  const canUpdate = ["admin", "production", "merchandiser"].includes(user?.role);

  const load = useCallback(async () => {
    try {
      const [o, t] = await Promise.all([
        client.get(`/orders/${orderId}`),
        client.get(`/orders/${orderId}/tracking`),
      ]);
      setOrder(o.data);
      setTracking(t.data);
    } catch { /* load failed — redirect */ navigate("/styles"); }
    setLoading(false);
  }, [orderId, navigate]);

  useEffect(() => { load(); }, [load]);

  const openEdit = (stage) => {
    setEditStage(stage);
    setEditForm({ status: stage.status, submission_date: stage.submission_date || "", approval_date: stage.approval_date || "", planned_date: stage.planned_date || "", remarks: stage.remarks || "" });
  };

  const saveStage = async (e) => {
    e.preventDefault(); setSaving(true);
    try {
      await client.put(`/tracking/${editStage.id}`, { ...editForm, submission_date: editForm.submission_date || null, approval_date: editForm.approval_date || null, planned_date: editForm.planned_date || null });
      setEditStage(null); load();
    } catch (err) { console.error(err); }
    setSaving(false);
  };

  const completedCount = tracking.filter(s => s.status === "completed").length;
  const progress = tracking.length ? Math.round((completedCount / tracking.length) * 100) : 0;

  if (loading) return <div className="flex items-center justify-center h-64 text-zinc-400 text-sm">Loading…</div>;
  if (!order) return null;

  return (
    <div className="p-6 max-w-5xl mx-auto" data-testid="order-detail-page">
      <button onClick={() => navigate(`/styles/${order.style_no}`)} className="flex items-center gap-1.5 text-zinc-400 hover:text-zinc-900 text-xs mb-4 transition-colors">
        <ArrowLeft size={12} />Back to {order.style_no}
      </button>

      {/* Order Header */}
      <div className="bg-white border border-zinc-200 rounded-lg p-5 mb-5">
        <div className="flex items-start justify-between mb-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="font-mono text-base font-bold text-zinc-900">{order.order_id}</span>
              <span className="text-xs bg-zinc-100 text-zinc-600 px-2 py-0.5 rounded-md font-medium">{order.status}</span>
            </div>
            <p className="text-zinc-500 text-sm">{order.customer} · Style: <span className="font-mono font-bold text-zinc-800">{order.style_no}</span> · {order.style?.style_name}</p>
          </div>
          <div className="text-right">
            <p className="text-xs text-zinc-400 uppercase tracking-widest mb-1">Progress</p>
            <p className="text-2xl font-bold font-mono text-zinc-900" data-testid="progress-pct">{progress}%</p>
          </div>
        </div>
        <div className="grid grid-cols-4 gap-4 text-xs border-t border-zinc-100 pt-4">
          {[["Quantity", order.quantity?.toLocaleString()], ["Plan Ship", order.planned_ship_date || "—"], ["Ex-Factory", order.ex_factory_date || "—"], ["Destination", order.destination || "—"]].map(([l, v]) => (
            <div key={l}><span className="text-zinc-400 uppercase tracking-widest block mb-0.5">{l}</span><span className="font-medium text-zinc-800">{v}</span></div>
          ))}
        </div>
        {/* Progress bar */}
        <div className="mt-4 h-2 bg-zinc-100 rounded-full overflow-hidden">
          <div className="h-full bg-zinc-900 transition-all duration-700" style={{ width: `${progress}%` }} />
        </div>
      </div>

      {/* Stage Pipeline */}
      <div className="bg-white border border-zinc-200 rounded-lg p-5">
        <h3 className="font-semibold text-zinc-900 mb-5 font-heading">Production Stages</h3>

        {/* Visual pipeline */}
        <div className="flex items-start gap-0 mb-6 overflow-x-auto pb-2">
          {tracking.map((stage, idx) => {
            const cfg = STATUS_CONFIG[stage.status] || STATUS_CONFIG.pending;
            const isLast = idx === tracking.length - 1;
            return (
              <div key={stage.id} className="flex items-center shrink-0">
                <div className={`flex flex-col items-center w-24 cursor-pointer group ${canUpdate ? "hover:opacity-80" : ""}`} onClick={() => canUpdate && openEdit(stage)} data-testid={`stage-${stage.stage_name.replace(/ /g, "-")}`}>
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center mb-1.5 ${stage.status === "completed" ? "bg-zinc-900" : cfg.bg} transition-colors`}>
                    <StageIcon status={stage.status} />
                  </div>
                  <span className="text-xs text-center text-zinc-600 leading-tight">{stage.stage_name}</span>
                  <span className={`text-xs font-medium mt-0.5 ${cfg.color}`}>{stage.status.replace("_", " ")}</span>
                </div>
                {!isLast && <div className={`w-6 h-0.5 mb-6 shrink-0 ${stage.status === "completed" ? "bg-zinc-900" : "bg-zinc-200"}`} />}
              </div>
            );
          })}
        </div>

        {/* Stage details table */}
        <table className="w-full text-sm" data-testid="stages-table">
          <thead><tr className="border-b border-zinc-200 bg-zinc-50">
            {["Stage", "Status", "Planned", "Submitted", "Approved", "Remarks", ""].map(h => <th key={h} className="text-left px-3 py-2 text-xs font-semibold uppercase tracking-widest text-zinc-400">{h}</th>)}
          </tr></thead>
          <tbody>
            {tracking.map(s => {
              const cfg = STATUS_CONFIG[s.status] || STATUS_CONFIG.pending;
              return (
                <tr key={s.id} className="border-b border-zinc-100 hover:bg-zinc-50" data-testid={`stage-row-${s.id}`}>
                  <td className="px-3 py-2.5 font-medium text-zinc-900 text-xs">{s.stage_name}</td>
                  <td className="px-3 py-2.5"><span className={`text-xs px-2 py-0.5 rounded-md font-medium ${cfg.bg} ${cfg.color}`}>{s.status.replace("_"," ")}</span></td>
                  <td className="px-3 py-2.5 text-zinc-500 text-xs font-mono">{s.planned_date || "—"}</td>
                  <td className="px-3 py-2.5 text-zinc-500 text-xs font-mono">{s.submission_date || "—"}</td>
                  <td className="px-3 py-2.5 text-zinc-500 text-xs font-mono">{s.approval_date || "—"}</td>
                  <td className="px-3 py-2.5 text-zinc-500 text-xs max-w-xs truncate">{s.remarks || "—"}</td>
                  <td className="px-3 py-2.5">{canUpdate && <button onClick={() => openEdit(s)} className="text-xs text-blue-600 hover:text-blue-700" data-testid={`update-stage-${s.id}`}>Update</button>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Update Stage Modal */}
      <Dialog open={!!editStage} onOpenChange={() => setEditStage(null)}>
        <DialogContent className="max-w-sm rounded-lg" data-testid="update-stage-modal">
          <DialogHeader><DialogTitle className="font-heading">Update: {editStage?.stage_name}</DialogTitle></DialogHeader>
          <form onSubmit={saveStage} className="space-y-3 mt-2">
            <div>
              <label className="text-xs text-zinc-400 uppercase tracking-widest">Status</label>
              <Select value={editForm.status} onValueChange={v => setEditForm(f => ({ ...f, status: v }))}>
                <SelectTrigger className="rounded-md h-8 text-sm border-zinc-200 mt-1" data-testid="stage-status-select"><SelectValue /></SelectTrigger>
                <SelectContent>{STAGE_STATUS.map(s => <SelectItem key={s} value={s}>{s.replace("_"," ")}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div><label className="text-xs text-zinc-400 uppercase tracking-widest">Planned Date</label><Input value={editForm.planned_date} onChange={e => setEditForm(f => ({ ...f, planned_date: e.target.value }))} type="date" className="rounded-md h-8 text-sm border-zinc-200 mt-1" /></div>
              <div><label className="text-xs text-zinc-400 uppercase tracking-widest">Submission Date</label><Input value={editForm.submission_date} onChange={e => setEditForm(f => ({ ...f, submission_date: e.target.value }))} type="date" className="rounded-md h-8 text-sm border-zinc-200 mt-1" /></div>
              <div><label className="text-xs text-zinc-400 uppercase tracking-widest">Approval Date</label><Input value={editForm.approval_date} onChange={e => setEditForm(f => ({ ...f, approval_date: e.target.value }))} type="date" className="rounded-md h-8 text-sm border-zinc-200 mt-1" /></div>
            </div>
            <div><label className="text-xs text-zinc-400 uppercase tracking-widest">Remarks</label><Textarea value={editForm.remarks} onChange={e => setEditForm(f => ({ ...f, remarks: e.target.value }))} rows={2} className="rounded-md text-sm border-zinc-200 resize-none mt-1" /></div>
            <div className="flex gap-2 pt-1">
              <button type="submit" disabled={saving} className="h-8 px-4 bg-zinc-900 text-white rounded-md text-sm" data-testid="save-stage-btn">{saving ? "Saving…" : "Update Stage"}</button>
              <button type="button" onClick={() => setEditStage(null)} className="h-8 px-3 border border-zinc-200 rounded-md text-sm">Cancel</button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
