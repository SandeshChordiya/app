import { useState } from "react";
import client from "@/api/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Search, GitMerge, CheckCircle, Clock, Circle, AlertCircle, ArrowRight } from "lucide-react";

const ENTITY_TYPES = [
  { value: "fabric", label: "Fabric" },
  { value: "production_order", label: "Production Order" },
  { value: "customer_order", label: "Customer Order" },
];

const STAGE_ICONS = {
  completed: CheckCircle,
  active: Circle,
  pending: Clock,
  error: AlertCircle,
};

const STAGE_NODE_COLORS = {
  completed: "bg-zinc-950 border-zinc-950",
  active: "bg-blue-600 border-blue-600 shadow-[0_0_0_4px_rgba(37,99,235,0.2)]",
  pending: "bg-zinc-200 border-zinc-200",
  error: "bg-red-600 border-red-600",
};

export default function Traceability() {
  const [entityType, setEntityType] = useState("fabric");
  const [entityId, setEntityId] = useState("");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!entityId.trim()) return;
    setLoading(true); setError(""); setResult(null);
    try {
      const res = await client.get(`/search/trace/${entityType}/${entityId}`);
      setResult(res.data);
    } catch (err) {
      setError(err.userMessage || "Entity not found or access denied");
    }
    setLoading(false);
  };

  const getNodeStatus = (stage) => {
    if (["completed", "received", "approved", "delivered"].includes(stage.status)) return "completed";
    if (["active", "in_transit", "in_use"].includes(stage.status)) return "active";
    if (["failed", "rejected", "cancelled"].includes(stage.status)) return "error";
    return "pending";
  };

  return (
    <div className="p-6 max-w-4xl mx-auto animate-fade-in" data-testid="traceability-page">
      <div className="mb-6">
        <div className="flex items-center gap-2 mb-2">
          <GitMerge size={20} className="text-zinc-400" strokeWidth={1.5} />
          <h1 className="text-2xl font-bold text-zinc-950 font-heading">Traceability</h1>
        </div>
        <p className="text-zinc-500 text-sm">Trace the complete lifecycle of any fabric, production order, or customer order forward and backward.</p>
      </div>

      <form onSubmit={handleSearch} className="flex gap-2 mb-8" data-testid="trace-form">
        <Select value={entityType} onValueChange={setEntityType}>
          <SelectTrigger className="w-44 h-10 rounded-sm border-zinc-200 text-sm" data-testid="trace-type-select">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ENTITY_TYPES.map(t => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <div className="flex-1 relative">
          <Input
            value={entityId}
            onChange={e => setEntityId(e.target.value)}
            placeholder="Enter ID number..."
            className="h-10 rounded-sm border-zinc-200 font-mono text-sm"
            data-testid="trace-id-input"
          />
        </div>
        <Button type="submit" disabled={loading || !entityId.trim()} className="h-10 bg-zinc-950 hover:bg-zinc-800 text-white rounded-sm px-6 gap-2" data-testid="trace-search-btn">
          <Search size={14} strokeWidth={2} />
          {loading ? "Tracing..." : "Trace"}
        </Button>
      </form>

      {error && <div className="bg-red-50 border border-red-200 rounded-sm px-4 py-3 text-red-700 text-sm mb-4" data-testid="trace-error">{error}</div>}

      {result && (
        <div className="animate-fade-in" data-testid="trace-result">
          {/* Entity header */}
          <div className="bg-white border border-zinc-200 rounded-sm p-4 mb-6">
            <p className="text-xs font-semibold uppercase tracking-widest text-zinc-400 mb-1">{result.entity_type.replace("_", " ")}</p>
            {result.entity && (
              <div className="flex items-center gap-4">
                {result.entity.name && <span className="text-xl font-bold font-heading text-zinc-950">{result.entity.name}</span>}
                {result.entity.code && <span className="font-mono text-sm text-zinc-500 bg-zinc-100 px-2 py-0.5 rounded-sm">{result.entity.code}</span>}
                {result.entity.order_number && <span className="font-mono text-sm text-zinc-700 font-bold">{result.entity.order_number}</span>}
                {result.entity.status && <span className="text-xs bg-zinc-100 text-zinc-600 px-2 py-0.5 rounded-sm capitalize">{result.entity.status}</span>}
                {result.entity.customer && <span className="text-sm text-zinc-600">{result.entity.customer}</span>}
              </div>
            )}
          </div>

          {/* Timeline */}
          <div className="relative pl-8 border-l-2 border-zinc-200 space-y-6" data-testid="trace-timeline">
            {result.timeline.map((stage, index) => {
              const nodeStatus = getNodeStatus(stage);
              const NodeIcon = STAGE_ICONS[nodeStatus] || Circle;
              const isLast = index === result.timeline.length - 1;
              return (
                <div key={index} className="relative" data-testid={`trace-stage-${index}`}>
                  {/* Node dot */}
                  <div className={`absolute -left-[41px] w-4 h-4 rounded-full border-2 border-white ${STAGE_NODE_COLORS[nodeStatus]}`} />

                  {/* Content */}
                  <div className={`bg-white border rounded-sm p-4 ${nodeStatus === "active" ? "border-blue-200 shadow-sm" : nodeStatus === "error" ? "border-red-200" : "border-zinc-200"}`}>
                    <div className="flex items-start justify-between mb-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold uppercase tracking-widest text-zinc-400">{stage.stage}</span>
                        {stage.ref && <span className="font-mono text-xs text-zinc-500 bg-zinc-50 px-1.5 py-0.5 rounded-sm">{stage.ref}</span>}
                      </div>
                      <div className="flex items-center gap-2">
                        {stage.date && <span className="text-xs font-mono text-zinc-400">{stage.date}</span>}
                        <span className={`text-xs px-1.5 py-0.5 rounded-sm font-medium capitalize ${
                          nodeStatus === "completed" ? "bg-emerald-50 text-emerald-700" :
                          nodeStatus === "active" ? "bg-blue-50 text-blue-700" :
                          nodeStatus === "error" ? "bg-red-50 text-red-600" :
                          "bg-zinc-100 text-zinc-500"
                        }`}>{stage.status || "—"}</span>
                      </div>
                    </div>
                    {stage.details && <p className="text-sm text-zinc-600 mt-1">{stage.details}</p>}
                    {stage.entity_type && stage.entity_id && (
                      <div className="mt-2 flex items-center gap-1 text-xs text-blue-600">
                        <ArrowRight size={10} />
                        <span className="font-mono">{stage.entity_type.replace("_"," ")} #{stage.entity_id}</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {!result && !loading && !error && (
        <div className="text-center py-16 text-zinc-400" data-testid="trace-empty">
          <GitMerge size={32} className="mx-auto mb-3 text-zinc-200" strokeWidth={1} />
          <p className="text-sm">Select an entity type and enter its ID to trace its full lifecycle</p>
          <p className="text-xs mt-1 text-zinc-300">e.g., Fabric ID: 1, Production Order ID: 1</p>
        </div>
      )}
    </div>
  );
}
