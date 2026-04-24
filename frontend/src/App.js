import "@/App.css";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import Login from "@/pages/Login";
import ERPDashboard from "@/pages/ERPDashboard";
import Dashboard from "@/pages/Dashboard";
import StyleCreate from "@/pages/StyleCreate";
import StyleDetail from "@/pages/StyleDetail";
import Admin from "@/pages/Admin";
import Fabrics from "@/pages/Fabrics";
import FabricOrders from "@/pages/FabricOrders";
import Warehouse from "@/pages/Warehouse";
import Production from "@/pages/Production";
import CustomerOrders from "@/pages/CustomerOrders";
import Shipments from "@/pages/Shipments";
import Traceability from "@/pages/Traceability";
import AppLayout from "@/components/layout/AppLayout";

// Roles that can create/edit styles — defined outside component to avoid inline array re-creation.
const EDITOR_ROLES = ["admin", "designer", "merchandiser"];

function ProtectedRoute({ children, roles }) {
  const { user, loading } = useAuth();
  if (loading) return (
    <div className="min-h-screen bg-zinc-50 flex items-center justify-center">
      <div className="text-zinc-400 text-xs font-mono tracking-widest uppercase">Loading...</div>
    </div>
  );
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}

function AppRoutes() {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen bg-zinc-50 flex items-center justify-center"><div className="text-zinc-400 text-xs font-mono">Loading...</div></div>;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to="/erp" replace />;
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/" element={<AppRoutes />} />

          {/* ERP Dashboard */}
          <Route path="/erp" element={<ProtectedRoute><AppLayout><ERPDashboard /></AppLayout></ProtectedRoute>} />

          {/* PLM */}
          <Route path="/dashboard" element={<ProtectedRoute><AppLayout><Dashboard /></AppLayout></ProtectedRoute>} />
          <Route path="/styles/new" element={<ProtectedRoute roles={EDITOR_ROLES}><AppLayout><StyleCreate /></AppLayout></ProtectedRoute>} />
          <Route path="/styles/:id" element={<ProtectedRoute><AppLayout><StyleDetail /></AppLayout></ProtectedRoute>} />

          {/* Supply Chain */}
          <Route path="/fabrics" element={<ProtectedRoute><AppLayout><Fabrics /></AppLayout></ProtectedRoute>} />
          <Route path="/fabric-orders" element={<ProtectedRoute><AppLayout><FabricOrders /></AppLayout></ProtectedRoute>} />
          <Route path="/warehouse" element={<ProtectedRoute><AppLayout><Warehouse /></AppLayout></ProtectedRoute>} />

          {/* Production & Commercial */}
          <Route path="/production" element={<ProtectedRoute><AppLayout><Production /></AppLayout></ProtectedRoute>} />
          <Route path="/customer-orders" element={<ProtectedRoute><AppLayout><CustomerOrders /></AppLayout></ProtectedRoute>} />
          <Route path="/shipments" element={<ProtectedRoute><AppLayout><Shipments /></AppLayout></ProtectedRoute>} />

          {/* Tools */}
          <Route path="/traceability" element={<ProtectedRoute><AppLayout><Traceability /></AppLayout></ProtectedRoute>} />
          <Route path="/admin" element={<ProtectedRoute roles={["admin"]}><AppLayout><Admin /></AppLayout></ProtectedRoute>} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
