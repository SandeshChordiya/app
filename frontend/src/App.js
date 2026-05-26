import "@/App.css";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import Login from "@/pages/Login";
import StylesList from "@/pages/StylesList";
import StyleCreate from "@/pages/StyleCreate";
import StyleDetail from "@/pages/StyleDetail";
import OrderDetail from "@/pages/OrderDetail";
import WIPDashboard from "@/pages/WIPDashboard";
import Reports from "@/pages/Reports";
import StageConfig from "@/pages/StageConfig";
import Admin from "@/pages/Admin";
import Inventory from "@/pages/Inventory";
import SalesOrders from "@/pages/SalesOrders";
import Imports from "@/pages/Imports";
import AppLayout from "@/components/layout/AppLayout";

const EDITOR_ROLES = ["admin", "designer", "merchandiser"];

function Guard({ children, roles }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen bg-zinc-100 flex items-center justify-center"><span className="text-zinc-400 text-xs font-mono uppercase tracking-widest">Loading…</span></div>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}

function Root() {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen bg-zinc-100 flex items-center justify-center"><span className="text-zinc-400 text-xs font-mono">Loading…</span></div>;
  return user ? <Navigate to="/styles" replace /> : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/" element={<Root />} />
          <Route path="/styles" element={<Guard><AppLayout><StylesList /></AppLayout></Guard>} />
          <Route path="/styles/new" element={<Guard roles={EDITOR_ROLES}><AppLayout><StyleCreate /></AppLayout></Guard>} />
          <Route path="/styles/:styleNo" element={<Guard><AppLayout><StyleDetail /></AppLayout></Guard>} />
          <Route path="/orders/:orderId" element={<Guard><AppLayout><OrderDetail /></AppLayout></Guard>} />
          <Route path="/wip" element={<Guard><AppLayout><WIPDashboard /></AppLayout></Guard>} />
          <Route path="/reports" element={<Guard><AppLayout><Reports /></AppLayout></Guard>} />
          <Route path="/inventory" element={<Guard><AppLayout><Inventory /></AppLayout></Guard>} />
          <Route path="/sales-orders" element={<Guard><AppLayout><SalesOrders /></AppLayout></Guard>} />
          <Route path="/imports" element={<Guard roles={EDITOR_ROLES}><AppLayout><Imports /></AppLayout></Guard>} />
          <Route path="/settings/stages" element={<Guard roles={["admin"]}><AppLayout><StageConfig /></AppLayout></Guard>} />
          <Route path="/admin" element={<Guard roles={["admin"]}><AppLayout><Admin /></AppLayout></Guard>} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
