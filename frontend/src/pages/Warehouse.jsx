import { useState, useEffect, useCallback } from "react";
import client from "@/api/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Plus, Package, AlertTriangle } from "lucide-react";

/** Returns Tailwind color class for the available-quantity cell. */
function availableQtyClass(available, isLow) {
  if (available < 0) return "text-red-600";
  if (isLow) return "text-amber-600";
  return "text-emerald-600";
}

/** Returns Tailwind badge classes for a fabric receipt quality status. */
function qualityStatusClass(status) {
  if (status === "passed") return "bg-emerald-50 text-emerald-700";
  if (status === "failed") return "bg-red-50 text-red-600";
  return "bg-zinc-100 text-zinc-600";
}

/** Returns Tailwind badge classes for a fabric allocation status. */
function allocationStatusClass(status) {
  if (status === "completed") return "bg-emerald-50 text-emerald-700";
  if (status === "in_use") return "bg-blue-50 text-blue-700";
  return "bg-zinc-100 text-zinc-600";
}

export default function Warehouse() {
  const [inventory, setInventory] = useState([]);
  const [receipts, setReceipts] = useState([]);
  const [allocations, setAllocations] = useState([]);
  const [fabrics, setFabrics] = useState([]);
  const [styles, setStyles] = useState([]);
  const [showAllocModal, setShowAllocModal] = useState(false);
  const [allocForm, setAllocForm] = useState({ fabric_id: "", style_id: "", allocated_qty: "", yield_ratio: "", notes: "" });
  const [saving, setSaving] = useState(false);

  // `client` is a stable module singleton; `setX` setters from useState are stable references.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const load = useCallback(() => {
    client.get("/warehouse/inventory").then(r => setInventory(r.data)).catch(() => {});
    client.get("/warehouse/receipts").then(r => setReceipts(r.data)).catch(() => {});
    client.get("/warehouse/allocations").then(r => setAllocations(r.data)).catch(() => {});
  }, []);

  useEffect(() => {
    load();
    client.get("/fabrics").then(r => setFabrics(r.data));
    client.get("/styles").then(r => setStyles(r.data));
  }, [load]);

  const handleAllocate = async (e) => {
    e.preventDefault(); setSaving(true);
    try {
      const payload = { fabric_id: parseInt(allocForm.fabric_id), style_id: parseInt(allocForm.style_id), allocated_qty: parseFloat(allocForm.allocated_qty), yield_ratio: parseFloat(allocForm.yield_ratio) || null, notes: allocForm.notes };
      await client.post("/warehouse/allocations", payload);
      setShowAllocModal(false); load();
    } catch (e) { alert(e.userMessage || "Error"); }
    setSaving(false);
  };

  const lowStock = inventory.filter(inv => {
    const available = parseFloat(inv.total_received) - parseFloat(inv.allocated_qty);
    return inv.fabric?.min_stock_level && available < parseFloat(inv.fabric.min_stock_level);
  });

  return (
    <div className="p-6 max-w-7xl mx-auto animate-fade-in" data-testid="warehouse-page">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-2xl font-bold text-zinc-950 font-heading">Warehouse</h1>
          <p className="text-zinc-500 text-sm mt-0.5">{inventory.length} fabrics in stock{lowStock.length > 0 ? ` · ${lowStock.length} low stock alerts` : ""}</p>
        </div>
        <Button onClick={() => setShowAllocModal(true)} className="h-9 bg-zinc-950 hover:bg-zinc-800 text-white rounded-sm text-sm gap-1.5" data-testid="allocate-btn">
          <Plus size={14} strokeWidth={2} />Allocate Fabric
        </Button>
      </div>

      {lowStock.length > 0 && (
        <div className="mb-4 bg-amber-50 border border-amber-200 rounded-sm p-3 flex items-center gap-2 text-amber-700 text-sm" data-testid="low-stock-alert">
          <AlertTriangle size={14} strokeWidth={1.5} />
          <span>{lowStock.map(i => i.fabric?.name).join(", ")} below minimum stock level</span>
        </div>
      )}

      <Tabs defaultValue="inventory">
        <TabsList className="mb-4 bg-zinc-100 rounded-sm p-0.5 h-auto">
          <TabsTrigger value="inventory" className="rounded-sm text-xs px-4 py-2 data-[state=active]:bg-white data-[state=active]:shadow-sm" data-testid="tab-inventory">Stock ({inventory.length})</TabsTrigger>
          <TabsTrigger value="receipts" className="rounded-sm text-xs px-4 py-2 data-[state=active]:bg-white data-[state=active]:shadow-sm" data-testid="tab-receipts">Receipts ({receipts.length})</TabsTrigger>
          <TabsTrigger value="allocations" className="rounded-sm text-xs px-4 py-2 data-[state=active]:bg-white data-[state=active]:shadow-sm" data-testid="tab-allocations">Allocations ({allocations.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="inventory">
          <div className="bg-white border border-zinc-200 rounded-sm overflow-hidden">
            <table className="w-full text-sm" data-testid="inventory-table">
              <thead><tr className="border-b border-zinc-200 bg-zinc-50">
                {["Fabric", "Code", "Total Received", "Allocated", "Used", "Available", "Location", "Status"].map(h => (
                  <th key={h} className={`px-4 py-3 text-xs font-semibold uppercase tracking-widest text-zinc-400 ${["Total Received","Allocated","Used","Available"].includes(h) ? "text-right" : "text-left"}`}>{h}</th>
                ))}
              </tr></thead>
              <tbody>
                {inventory.length === 0 ? <tr><td colSpan={8} className="text-center py-10 text-zinc-400 text-sm">No inventory data. Receive fabric orders to populate stock.</td></tr>
                : inventory.map((inv, i) => {
                  const available = parseFloat(inv.total_received) - parseFloat(inv.allocated_qty);
                  const isLow = inv.fabric?.min_stock_level && available < parseFloat(inv.fabric.min_stock_level);
                  return (
                    <tr key={inv.id} className={`border-b border-zinc-100 hover:bg-zinc-50 ${i % 2 !== 0 ? "bg-zinc-50/30" : ""}`} data-testid={`inv-row-${inv.id}`}>
                      <td className="px-4 py-3 font-medium text-zinc-900">{inv.fabric?.name || `Fabric #${inv.fabric_id}`}</td>
                      <td className="px-4 py-3 font-mono text-xs text-zinc-500">{inv.fabric?.fabric_code}</td>
                      <td className="px-4 py-3 text-right font-mono text-zinc-700">{parseFloat(inv.total_received).toFixed(2)}</td>
                      <td className="px-4 py-3 text-right font-mono text-amber-700">{parseFloat(inv.allocated_qty).toFixed(2)}</td>
                      <td className="px-4 py-3 text-right font-mono text-zinc-500">{parseFloat(inv.used_qty).toFixed(2)}</td>
                      <td className={`px-4 py-3 text-right font-mono font-semibold ${availableQtyClass(available, isLow)}`}>{available.toFixed(2)}</td>
                      <td className="px-4 py-3 text-zinc-500">{inv.warehouse_location || "—"}</td>
                      <td className="px-4 py-3">{isLow ? <span className="text-xs bg-amber-50 text-amber-700 border border-amber-200 px-2 py-0.5 rounded-sm font-medium">LOW STOCK</span> : <span className="text-xs bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-sm font-medium">OK</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </TabsContent>

        <TabsContent value="receipts">
          <div className="bg-white border border-zinc-200 rounded-sm overflow-hidden">
            <table className="w-full text-sm" data-testid="receipts-table">
              <thead><tr className="border-b border-zinc-200 bg-zinc-50">{["Fabric", "PO Ref", "Qty Received", "Date", "Location", "Batch", "Quality"].map(h => <th key={h} className={`px-4 py-3 text-xs font-semibold uppercase tracking-widest text-zinc-400 ${h === "Qty Received" ? "text-right" : "text-left"}`}>{h}</th>)}</tr></thead>
              <tbody>
                {receipts.length === 0 ? <tr><td colSpan={7} className="text-center py-10 text-zinc-400 text-sm">No receipts yet</td></tr>
                : receipts.map((r, i) => (
                  <tr key={r.id} className={`border-b border-zinc-100 ${i % 2 !== 0 ? "bg-zinc-50/30" : ""}`} data-testid={`receipt-row-${r.id}`}>
                    <td className="px-4 py-3 text-zinc-900">Fabric #{r.fabric_id}</td>
                    <td className="px-4 py-3 font-mono text-xs text-zinc-500">PO #{r.fabric_order_id}</td>
                    <td className="px-4 py-3 text-right font-mono font-medium text-emerald-700">{parseFloat(r.received_qty).toFixed(2)}</td>
                    <td className="px-4 py-3 text-zinc-500 text-xs">{r.received_date || "—"}</td>
                    <td className="px-4 py-3 text-zinc-600">{r.warehouse_location || "—"}</td>
                    <td className="px-4 py-3 font-mono text-xs text-zinc-500">{r.batch_number || "—"}</td>
                    <td className="px-4 py-3"><span className={`text-xs px-2 py-0.5 rounded-sm font-medium ${qualityStatusClass(r.quality_status)}`}>{r.quality_status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </TabsContent>

        <TabsContent value="allocations">
          <div className="bg-white border border-zinc-200 rounded-sm overflow-hidden">
            <table className="w-full text-sm" data-testid="allocations-table">
              <thead><tr className="border-b border-zinc-200 bg-zinc-50">{["Fabric", "Style", "Allocated Qty", "Used Qty", "Remaining", "Yield Ratio", "Status", ""].map(h => <th key={h} className={`px-4 py-3 text-xs font-semibold uppercase tracking-widest text-zinc-400 ${["Allocated Qty","Used Qty","Remaining"].includes(h) ? "text-right" : "text-left"}`}>{h}</th>)}</tr></thead>
              <tbody>
                {allocations.length === 0 ? <tr><td colSpan={8} className="text-center py-10 text-zinc-400 text-sm">No allocations yet</td></tr>
                : allocations.map((a, i) => {
                  const remaining = parseFloat(a.allocated_qty) - parseFloat(a.used_qty);
                  return (
                    <tr key={a.id} className={`border-b border-zinc-100 ${i % 2 !== 0 ? "bg-zinc-50/30" : ""}`} data-testid={`alloc-row-${a.id}`}>
                      <td className="px-4 py-3 text-zinc-900">{a.fabric?.name || `Fabric #${a.fabric_id}`}</td>
                      <td className="px-4 py-3 text-zinc-600">{a.style?.style_number || `Style #${a.style_id}`}</td>
                      <td className="px-4 py-3 text-right font-mono text-amber-700">{parseFloat(a.allocated_qty).toFixed(2)}</td>
                      <td className="px-4 py-3 text-right font-mono text-zinc-600">{parseFloat(a.used_qty).toFixed(2)}</td>
                      <td className="px-4 py-3 text-right font-mono font-medium text-zinc-900">{remaining.toFixed(2)}</td>
                      <td className="px-4 py-3 text-right font-mono text-zinc-500">{a.yield_ratio ? `${a.yield_ratio}m/pc` : "—"}</td>
                      <td className="px-4 py-3"><span className={`text-xs px-2 py-0.5 rounded-sm font-medium ${allocationStatusClass(a.status)}`}>{a.status}</span></td>
                      <td className="px-4 py-3 text-right">
                        <Select value={a.status} onValueChange={v => client.put(`/warehouse/allocations/${a.id}`, { status: v }).then(load)}>
                          <SelectTrigger className="h-6 text-xs rounded-sm border-zinc-200 w-24"><SelectValue /></SelectTrigger>
                          <SelectContent>{["reserved","in_use","completed","released"].map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                        </Select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </TabsContent>
      </Tabs>

      <Dialog open={showAllocModal} onOpenChange={setShowAllocModal}>
        <DialogContent className="max-w-sm rounded-sm" data-testid="allocate-modal">
          <DialogHeader><DialogTitle className="font-heading">Allocate Fabric to Style</DialogTitle></DialogHeader>
          <form onSubmit={handleAllocate} className="space-y-3 mt-2">
            <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Fabric *</Label>
              <Select value={allocForm.fabric_id} onValueChange={v => setAllocForm(f => ({ ...f, fabric_id: v }))}><SelectTrigger className="rounded-sm h-8 text-sm border-zinc-200" data-testid="alloc-fabric-select"><SelectValue placeholder="Select fabric" /></SelectTrigger><SelectContent>{fabrics.map(f => <SelectItem key={f.id} value={String(f.id)}>{f.name} ({f.fabric_code})</SelectItem>)}</SelectContent></Select>
            </div>
            <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Style *</Label>
              <Select value={allocForm.style_id} onValueChange={v => setAllocForm(f => ({ ...f, style_id: v }))}><SelectTrigger className="rounded-sm h-8 text-sm border-zinc-200" data-testid="alloc-style-select"><SelectValue placeholder="Select style" /></SelectTrigger><SelectContent>{styles.map(s => <SelectItem key={s.id} value={String(s.id)}>{s.style_number} — {s.name}</SelectItem>)}</SelectContent></Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Qty *</Label><Input value={allocForm.allocated_qty} onChange={e => setAllocForm(f => ({ ...f, allocated_qty: e.target.value }))} required type="number" step="0.001" className="rounded-sm h-8 text-sm border-zinc-200 text-right font-mono" data-testid="alloc-qty-input" /></div>
              <div className="space-y-1"><Label className="text-xs text-zinc-400 uppercase tracking-widest">Yield (m/pc)</Label><Input value={allocForm.yield_ratio} onChange={e => setAllocForm(f => ({ ...f, yield_ratio: e.target.value }))} type="number" step="0.0001" className="rounded-sm h-8 text-sm border-zinc-200 text-right font-mono" /></div>
            </div>
            <div className="flex gap-2 pt-1">
              <Button type="submit" disabled={saving} className="h-8 bg-zinc-950 text-white rounded-sm text-sm" data-testid="confirm-alloc-btn">{saving ? "Allocating..." : "Allocate"}</Button>
              <Button type="button" variant="outline" onClick={() => setShowAllocModal(false)} className="h-8 rounded-sm text-sm border-zinc-200">Cancel</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
