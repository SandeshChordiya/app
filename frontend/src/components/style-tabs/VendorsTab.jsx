import { useState, useEffect } from "react";
import client from "@/api/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Plus, Trash2, Building2, Link } from "lucide-react";

export default function VendorsTab({ styleId, canEdit }) {
  const [styleVendors, setStyleVendors] = useState([]);
  const [allVendors, setAllVendors] = useState([]);
  const [showAssign, setShowAssign] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [assignForm, setAssignForm] = useState({ vendor_id: "", role: "primary" });
  const [createForm, setCreateForm] = useState({ name: "", email: "", contact_person: "", country: "", category: "" });

  useEffect(() => {
    client.get(`/styles/${styleId}/vendors`).then(r => setStyleVendors(r.data)).catch(() => {});
    client.get("/vendors").then(r => setAllVendors(r.data)).catch(() => {});
  }, [styleId]);

  const handleAssign = async (e) => {
    e.preventDefault();
    const res = await client.post(`/styles/${styleId}/vendors`, { ...assignForm, vendor_id: parseInt(assignForm.vendor_id) });
    setStyleVendors(v => [...v, res.data]);
    setShowAssign(false);
    setAssignForm({ vendor_id: "", role: "primary" });
  };

  const handleCreateVendor = async (e) => {
    e.preventDefault();
    const res = await client.post("/vendors", createForm);
    setAllVendors(v => [...v, res.data]);
    setShowCreate(false);
    setCreateForm({ name: "", email: "", contact_person: "", country: "", category: "" });
  };

  const handleRemove = async (svId) => {
    if (!window.confirm("Remove this vendor from the style?")) return;
    await client.delete(`/styles/${styleId}/vendors/${svId}`);
    setStyleVendors(v => v.filter(x => x.id !== svId));
  };

  const assignedIds = new Set(styleVendors.map(sv => sv.vendor_id));
  const unassigned = allVendors.filter(v => !assignedIds.has(v.id));

  return (
    <div className="p-6" data-testid="vendors-tab">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-semibold text-zinc-900 font-heading">Assigned Vendors</h3>
        {canEdit && (
          <div className="flex gap-2">
            <Button onClick={() => setShowCreate(true)} size="sm" variant="outline" className="h-8 rounded-sm border-zinc-200 text-xs gap-1" data-testid="create-vendor-btn">
              <Plus size={11} />New Vendor
            </Button>
            <Button onClick={() => setShowAssign(true)} size="sm" className="h-8 bg-zinc-950 hover:bg-zinc-800 text-white rounded-sm text-xs gap-1" data-testid="assign-vendor-btn">
              <Link size={11} />Assign
            </Button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
        {styleVendors.length === 0 ? (
          <div className="col-span-2 bg-white border border-zinc-200 rounded-sm flex items-center justify-center h-24 text-zinc-400 text-sm" data-testid="empty-vendors">
            No vendors assigned
          </div>
        ) : styleVendors.map(sv => (
          <div key={sv.id} className="bg-white border border-zinc-200 rounded-sm p-4 flex items-start justify-between" data-testid={`vendor-card-${sv.id}`}>
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 bg-zinc-100 rounded-sm flex items-center justify-center shrink-0">
                <Building2 size={14} className="text-zinc-500" strokeWidth={1.5} />
              </div>
              <div>
                <p className="font-medium text-zinc-900 text-sm">{sv.vendor?.name || "Unknown"}</p>
                {sv.vendor?.email && <p className="text-xs text-zinc-500 font-mono">{sv.vendor.email}</p>}
                {sv.vendor?.country && <p className="text-xs text-zinc-400">{sv.vendor.country}</p>}
                <span className={`text-xs px-1.5 py-0.5 rounded-sm mt-1 inline-block font-medium ${sv.role === "primary" ? "bg-zinc-950 text-white" : "bg-zinc-100 text-zinc-600"}`}>
                  {sv.role}
                </span>
              </div>
            </div>
            {canEdit && (
              <button onClick={() => handleRemove(sv.id)} className="text-zinc-300 hover:text-red-500 shrink-0" data-testid={`remove-vendor-${sv.id}`}>
                <Trash2 size={12} strokeWidth={1.5} />
              </button>
            )}
          </div>
        ))}
      </div>

      {/* All vendors directory */}
      <div className="bg-white border border-zinc-200 rounded-sm">
        <div className="px-4 py-3 border-b border-zinc-100">
          <h4 className="text-sm font-semibold text-zinc-900 font-heading">Vendor Directory ({allVendors.length})</h4>
        </div>
        <table className="w-full text-sm" data-testid="vendors-table">
          <thead>
            <tr className="border-b border-zinc-100 bg-zinc-50/50">
              {["Name", "Contact", "Country", "Category"].map(h => <th key={h} className="text-left px-4 py-2 text-xs font-semibold uppercase tracking-widest text-zinc-400">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {allVendors.map(v => (
              <tr key={v.id} className="border-b border-zinc-50" data-testid={`all-vendor-${v.id}`}>
                <td className="px-4 py-2.5 font-medium text-zinc-900">{v.name}</td>
                <td className="px-4 py-2.5 text-zinc-500 text-xs">{v.contact_person || v.email || "—"}</td>
                <td className="px-4 py-2.5 text-zinc-600">{v.country || "—"}</td>
                <td className="px-4 py-2.5 text-zinc-600">{v.category || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Assign Modal */}
      <Dialog open={showAssign} onOpenChange={setShowAssign}>
        <DialogContent className="max-w-sm rounded-sm" data-testid="assign-vendor-modal">
          <DialogHeader><DialogTitle className="font-heading">Assign Vendor</DialogTitle></DialogHeader>
          <form onSubmit={handleAssign} className="space-y-3 mt-2">
            <div className="space-y-1.5"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Vendor</Label>
              <Select value={assignForm.vendor_id} onValueChange={v => setAssignForm(f => ({ ...f, vendor_id: v }))}>
                <SelectTrigger className="rounded-sm h-8 text-sm border-zinc-200"><SelectValue placeholder="Select vendor" /></SelectTrigger>
                <SelectContent>{unassigned.map(v => <SelectItem key={v.id} value={String(v.id)}>{v.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Role</Label>
              <Select value={assignForm.role} onValueChange={v => setAssignForm(f => ({ ...f, role: v }))}>
                <SelectTrigger className="rounded-sm h-8 text-sm border-zinc-200"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="primary">Primary</SelectItem><SelectItem value="secondary">Secondary</SelectItem></SelectContent>
              </Select>
            </div>
            <div className="flex gap-2 pt-1">
              <Button type="submit" className="h-8 bg-zinc-950 text-white rounded-sm text-sm" disabled={!assignForm.vendor_id} data-testid="confirm-assign-btn">Assign</Button>
              <Button type="button" variant="outline" onClick={() => setShowAssign(false)} className="h-8 rounded-sm border-zinc-200 text-sm">Cancel</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Create Vendor Modal */}
      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent className="max-w-md rounded-sm" data-testid="create-vendor-modal">
          <DialogHeader><DialogTitle className="font-heading">New Vendor</DialogTitle></DialogHeader>
          <form onSubmit={handleCreateVendor} className="space-y-3 mt-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2 space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Vendor Name *</Label><Input value={createForm.name} onChange={e => setCreateForm(f => ({ ...f, name: e.target.value }))} required className="rounded-sm h-8 text-sm border-zinc-200" data-testid="vendor-name-input" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Email</Label><Input value={createForm.email} onChange={e => setCreateForm(f => ({ ...f, email: e.target.value }))} type="email" className="rounded-sm h-8 text-sm border-zinc-200" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Contact Person</Label><Input value={createForm.contact_person} onChange={e => setCreateForm(f => ({ ...f, contact_person: e.target.value }))} className="rounded-sm h-8 text-sm border-zinc-200" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Country</Label><Input value={createForm.country} onChange={e => setCreateForm(f => ({ ...f, country: e.target.value }))} className="rounded-sm h-8 text-sm border-zinc-200" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Category</Label><Input value={createForm.category} onChange={e => setCreateForm(f => ({ ...f, category: e.target.value }))} placeholder="e.g. CMT, Fabric" className="rounded-sm h-8 text-sm border-zinc-200" /></div>
            </div>
            <div className="flex gap-2 pt-1">
              <Button type="submit" className="h-8 bg-zinc-950 text-white rounded-sm text-sm" data-testid="save-vendor-btn">Create Vendor</Button>
              <Button type="button" variant="outline" onClick={() => setShowCreate(false)} className="h-8 rounded-sm border-zinc-200 text-sm">Cancel</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
