/**
 * @deprecated This component is no longer used in v3.
 * StyleDetail.jsx (pages/StyleDetail.jsx) now contains all tab logic inline.
 * These files are kept for reference only and will be removed in a future cleanup.
 */
import { useState, useEffect } from "react";
import client from "@/api/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Plus, Pencil, Trash2, CheckCircle, Clock, AlertCircle, Circle } from "lucide-react";

const STATUS_CONFIG = {
  pending: { icon: Circle, color: "text-zinc-400", bg: "bg-zinc-100 text-zinc-600" },
  in_progress: { icon: Clock, color: "text-blue-500", bg: "bg-blue-50 text-blue-700" },
  completed: { icon: CheckCircle, color: "text-emerald-500", bg: "bg-emerald-50 text-emerald-700" },
  delayed: { icon: AlertCircle, color: "text-red-500", bg: "bg-red-50 text-red-600" },
};

const EMPTY = { name: "", due_date: "", status: "pending", notes: "" };

export default function TimelineTab({ styleId, canEdit }) {
  const [milestones, setMilestones] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [form, setForm] = useState(EMPTY);

  useEffect(() => {
    client.get(`/styles/${styleId}/milestones`).then(r => setMilestones(r.data)).catch(() => {});
  }, [styleId]);

  const openCreate = () => { setEditItem(null); setForm(EMPTY); setShowModal(true); };
  const openEdit = (m) => { setEditItem(m); setForm({ name: m.name, due_date: m.due_date || "", status: m.status, notes: m.notes || "" }); setShowModal(true); };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      const payload = { ...form, due_date: form.due_date || null };
      if (editItem) {
        const res = await client.put(`/styles/${styleId}/milestones/${editItem.id}`, payload);
        setMilestones(m => m.map(x => x.id === editItem.id ? res.data : x));
      } else {
        const res = await client.post(`/styles/${styleId}/milestones`, payload);
        setMilestones(m => [...m, res.data]);
      }
      setShowModal(false);
    } catch (e) { console.error(e); }
  };

  const handleDelete = async (id) => {
    await client.delete(`/styles/${styleId}/milestones/${id}`);
    setMilestones(m => m.filter(x => x.id !== id));
  };

  const markComplete = async (m) => {
    const today = new Date().toISOString().split("T")[0];
    const res = await client.put(`/styles/${styleId}/milestones/${m.id}`, { status: "completed", completed_date: today });
    setMilestones(ms => ms.map(x => x.id === m.id ? res.data : x));
  };

  const completed = milestones.filter(m => m.status === "completed").length;
  const progress = milestones.length ? Math.round((completed / milestones.length) * 100) : 0;

  return (
    <div className="p-6" data-testid="timeline-tab">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="font-semibold text-zinc-900 font-heading">Time & Action</h3>
          {milestones.length > 0 && (
            <p className="text-xs text-zinc-400 mt-0.5">{completed}/{milestones.length} milestones complete</p>
          )}
        </div>
        {canEdit && (
          <Button onClick={openCreate} size="sm" className="h-8 bg-zinc-950 hover:bg-zinc-800 text-white rounded-sm text-xs gap-1.5" data-testid="add-milestone-btn">
            <Plus size={12} strokeWidth={2} />Add Milestone
          </Button>
        )}
      </div>

      {/* Progress bar */}
      {milestones.length > 0 && (
        <div className="mb-5 bg-white border border-zinc-200 rounded-sm p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-zinc-500">Overall Progress</span>
            <span className="text-sm font-bold font-mono text-zinc-900" data-testid="progress-percent">{progress}%</span>
          </div>
          <div className="h-2 bg-zinc-100 rounded-sm overflow-hidden">
            <div className="h-full bg-zinc-950 transition-all duration-500" style={{ width: `${progress}%` }} />
          </div>
        </div>
      )}

      {/* Timeline list */}
      <div className="space-y-2">
        {milestones.length === 0 ? (
          <div className="bg-white border border-zinc-200 rounded-sm flex items-center justify-center h-32 text-zinc-400 text-sm" data-testid="empty-milestones">
            No milestones defined
          </div>
        ) : milestones.map((m) => {
          const cfg = STATUS_CONFIG[m.status] || STATUS_CONFIG.pending;
          const Icon = cfg.icon;
          const isOverdue = m.due_date && m.status !== "completed" && new Date(m.due_date) < new Date();

          return (
            <div key={m.id} className={`bg-white border rounded-sm p-4 flex items-start gap-3 ${isOverdue ? "border-red-200" : "border-zinc-200"}`} data-testid={`milestone-${m.id}`}>
              <Icon size={16} className={`mt-0.5 shrink-0 ${isOverdue && m.status !== "completed" ? "text-red-500" : cfg.color}`} strokeWidth={1.5} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="font-medium text-zinc-900 text-sm">{m.name}</p>
                  <span className={`text-xs px-1.5 py-0.5 rounded-sm font-medium ${cfg.bg}`}>{m.status.replace("_", " ")}</span>
                  {isOverdue && m.status !== "completed" && <span className="text-xs text-red-600 font-medium">OVERDUE</span>}
                </div>
                <div className="flex items-center gap-3 mt-1">
                  {m.due_date && <span className="text-xs text-zinc-400">Due: {m.due_date}</span>}
                  {m.completed_date && <span className="text-xs text-emerald-600">Completed: {m.completed_date}</span>}
                </div>
                {m.notes && <p className="text-xs text-zinc-500 mt-1">{m.notes}</p>}
              </div>
              {canEdit && (
                <div className="flex items-center gap-2 shrink-0">
                  {m.status !== "completed" && (
                    <button onClick={() => markComplete(m)} className="text-xs text-emerald-600 hover:text-emerald-700 font-medium" data-testid={`complete-milestone-${m.id}`}>Done</button>
                  )}
                  <button onClick={() => openEdit(m)} className="text-zinc-400 hover:text-zinc-900"><Pencil size={12} strokeWidth={1.5} /></button>
                  <button onClick={() => handleDelete(m.id)} className="text-zinc-400 hover:text-red-500"><Trash2 size={12} strokeWidth={1.5} /></button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="max-w-md rounded-sm" data-testid="milestone-modal">
          <DialogHeader><DialogTitle className="font-heading">{editItem ? "Edit Milestone" : "Add Milestone"}</DialogTitle></DialogHeader>
          <form onSubmit={handleSave} className="space-y-3 mt-2">
            <div className="space-y-1.5"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Milestone Name *</Label><Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required placeholder="e.g. Fabric approval" className="rounded-sm h-8 text-sm border-zinc-200" data-testid="milestone-name-input" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Due Date</Label><Input value={form.due_date} onChange={e => setForm(f => ({ ...f, due_date: e.target.value }))} type="date" className="rounded-sm h-8 text-sm border-zinc-200" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Status</Label>
                <Select value={form.status} onValueChange={v => setForm(f => ({ ...f, status: v }))}>
                  <SelectTrigger className="rounded-sm h-8 text-sm border-zinc-200"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="pending">Pending</SelectItem><SelectItem value="in_progress">In Progress</SelectItem><SelectItem value="completed">Completed</SelectItem><SelectItem value="delayed">Delayed</SelectItem></SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Notes</Label><Textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={2} className="rounded-sm text-sm border-zinc-200 resize-none" /></div>
            <div className="flex gap-2 pt-1">
              <Button type="submit" className="h-8 bg-zinc-950 text-white rounded-sm text-sm" data-testid="save-milestone-btn">{editItem ? "Save" : "Add"}</Button>
              <Button type="button" variant="outline" onClick={() => setShowModal(false)} className="h-8 rounded-sm border-zinc-200 text-sm">Cancel</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
