import { useState, useEffect } from "react";
import client from "@/api/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Pencil, Trash2, Plus, Users } from "lucide-react";

const ROLES = ["admin", "designer", "merchandiser", "vendor"];
const ROLE_COLORS = {
  admin: "bg-purple-50 text-purple-700",
  designer: "bg-blue-50 text-blue-700",
  merchandiser: "bg-amber-50 text-amber-700",
  vendor: "bg-zinc-100 text-zinc-600",
};

export default function Admin() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editUser, setEditUser] = useState(null);
  const [form, setForm] = useState({ email: "", name: "", password: "", role: "designer" });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => { fetchUsers(); }, []);

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const res = await client.get("/auth/users");
      setUsers(res.data);
    } finally {
      setLoading(false);
    }
  };

  const openCreate = () => {
    setEditUser(null);
    setForm({ email: "", name: "", password: "", role: "designer" });
    setError("");
    setShowModal(true);
  };

  const openEdit = (user) => {
    setEditUser(user);
    setForm({ email: user.email, name: user.name, password: "", role: user.role });
    setError("");
    setShowModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      if (editUser) {
        const payload = { name: form.name, role: form.role };
        if (form.password) payload.password = form.password;
        await client.put(`/auth/users/${editUser.id}`, payload);
      } else {
        await client.post("/auth/users", form);
      }
      setShowModal(false);
      fetchUsers();
    } catch (err) {
      setError(err.userMessage || "Failed to save user");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (userId, userName) => {
    if (!window.confirm(`Delete user "${userName}"? This cannot be undone.`)) return;
    try {
      await client.delete(`/auth/users/${userId}`);
      fetchUsers();
    } catch (err) {
      alert(err.userMessage || "Failed to delete user");
    }
  };

  const handleToggleActive = async (user) => {
    try {
      await client.put(`/auth/users/${user.id}`, { is_active: !user.is_active });
      fetchUsers();
    } catch (err) {
      alert(err.userMessage || "Failed to update user");
    }
  };

  return (
    <div className="p-6 max-w-5xl mx-auto animate-fade-in" data-testid="admin-page">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-zinc-950 font-heading">User Management</h1>
          <p className="text-zinc-500 text-sm mt-0.5">{users.length} users in your workspace</p>
        </div>
        <Button onClick={openCreate} className="h-9 bg-zinc-950 hover:bg-zinc-800 text-white rounded-sm text-sm gap-1.5" data-testid="add-user-btn">
          <Plus size={14} strokeWidth={2} />
          Add User
        </Button>
      </div>

      <div className="bg-white border border-zinc-200 rounded-sm overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center h-32 text-zinc-400 text-sm">Loading...</div>
        ) : (
          <table className="w-full text-sm" data-testid="users-table">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50">
                <th className="text-left px-4 py-3 text-xs font-semibold uppercase tracking-widest text-zinc-500">Name</th>
                <th className="text-left px-4 py-3 text-xs font-semibold uppercase tracking-widest text-zinc-500">Email</th>
                <th className="text-left px-4 py-3 text-xs font-semibold uppercase tracking-widest text-zinc-500">Role</th>
                <th className="text-left px-4 py-3 text-xs font-semibold uppercase tracking-widest text-zinc-500">Status</th>
                <th className="text-left px-4 py-3 text-xs font-semibold uppercase tracking-widest text-zinc-500">Joined</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {users.map((user, idx) => (
                <tr key={user.id} className={`border-b border-zinc-100 ${idx % 2 !== 0 ? "bg-zinc-50/50" : ""}`} data-testid={`user-row-${user.id}`}>
                  <td className="px-4 py-3 font-medium text-zinc-900">{user.name}</td>
                  <td className="px-4 py-3 text-zinc-600 font-mono text-xs">{user.email}</td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded-sm font-medium ${ROLE_COLORS[user.role] || "bg-zinc-100 text-zinc-600"}`}>
                      {user.role}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <button onClick={() => handleToggleActive(user)} className={`text-xs px-2 py-0.5 rounded-sm font-medium ${user.is_active ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-600"}`} data-testid={`toggle-active-${user.id}`}>
                      {user.is_active ? "Active" : "Inactive"}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-zinc-400 text-xs">{new Date(user.created_at).toLocaleDateString()}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2 justify-end">
                      <button onClick={() => openEdit(user)} className="text-zinc-400 hover:text-zinc-900 transition-colors" data-testid={`edit-user-${user.id}`}>
                        <Pencil size={13} strokeWidth={1.5} />
                      </button>
                      <button onClick={() => handleDelete(user.id, user.name)} className="text-zinc-400 hover:text-red-600 transition-colors" data-testid={`delete-user-${user.id}`}>
                        <Trash2 size={13} strokeWidth={1.5} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="max-w-md rounded-sm" data-testid="user-modal">
          <DialogHeader>
            <DialogTitle className="font-heading">{editUser ? "Edit User" : "Add New User"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4 mt-2">
            {!editUser && (
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Email *</Label>
                <Input value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} type="email" required className="rounded-sm h-9 text-sm border-zinc-200" data-testid="user-email-input" />
              </div>
            )}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Full Name *</Label>
              <Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required className="rounded-sm h-9 text-sm border-zinc-200" data-testid="user-name-input" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Password {editUser ? "(leave blank to keep)" : "*"}</Label>
              <Input value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} type="password" required={!editUser} className="rounded-sm h-9 text-sm border-zinc-200" data-testid="user-password-input" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Role *</Label>
              <Select value={form.role} onValueChange={v => setForm(f => ({ ...f, role: v }))}>
                <SelectTrigger className="rounded-sm h-9 text-sm border-zinc-200" data-testid="user-role-select">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ROLES.map(r => <SelectItem key={r} value={r} className="capitalize">{r}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            {error && <div className="text-red-600 text-sm bg-red-50 border border-red-200 rounded-sm px-3 py-2" data-testid="user-error">{error}</div>}
            <div className="flex gap-2 pt-1">
              <Button type="submit" disabled={saving} className="h-9 bg-zinc-950 hover:bg-zinc-800 text-white rounded-sm text-sm" data-testid="save-user-btn">
                {saving ? "Saving..." : editUser ? "Save Changes" : "Create User"}
              </Button>
              <Button type="button" variant="outline" onClick={() => setShowModal(false)} className="h-9 rounded-sm border-zinc-200 text-sm">
                Cancel
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
