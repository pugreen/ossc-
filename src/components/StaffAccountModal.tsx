import React, { useEffect, useState } from 'react';
import { KeyRound, Shield, Trash2, UserPlus, Users } from 'lucide-react';
import { api } from '../api';
import type { StaffUser } from '../types';
import { Modal } from './Modal';

interface StaffAccountModalProps {
  open: boolean;
  onClose: () => void;
  currentUser: StaffUser;
  onNotify: (msg: string) => void;
}

export function StaffAccountModal({ open, onClose, currentUser, onNotify }: StaffAccountModalProps) {
  const [tab, setTab] = useState<'password' | 'users'>('password');

  // Change password state
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwErr, setPwErr] = useState('');

  // Staff list state
  const [users, setUsers] = useState<StaffUser[]>([]);
  const [newUsername, setNewUsername] = useState('');
  const [newDisplay, setNewDisplay] = useState('');
  const [newStaffPw, setNewStaffPw] = useState('');
  const [newRole, setNewRole] = useState<'staff' | 'admin'>('staff');
  const [staffSaving, setStaffSaving] = useState(false);
  const [staffErr, setStaffErr] = useState('');

  useEffect(() => {
    if (!open) return;
    setPwErr('');
    setStaffErr('');
    setCurPw('');
    setNewPw('');
    setConfirmPw('');
    if (currentUser.role === 'admin') {
      api
        .getStaffUsers()
        .then((res) => setUsers(res.users))
        .catch(() => {});
    }
  }, [open, currentUser.role]);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwErr('');
    if (newPw.length < 6) {
      setPwErr('รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร');
      return;
    }
    if (newPw !== confirmPw) {
      setPwErr('ยืนยันรหัสผ่านใหม่ไม่ตรงกัน');
      return;
    }
    setPwSaving(true);
    try {
      await api.changePassword(curPw, newPw);
      setCurPw('');
      setNewPw('');
      setConfirmPw('');
      onNotify('เปลี่ยนรหัสผ่านเรียบร้อยแล้ว');
      onClose();
    } catch (err) {
      setPwErr((err as Error).message);
    } finally {
      setPwSaving(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setStaffErr('');
    setStaffSaving(true);
    try {
      const res = await api.createStaffUser({
        username: newUsername.trim(),
        display_name: newDisplay.trim() || newUsername.trim(),
        password: newStaffPw,
        role: newRole,
      });
      setUsers(res.users);
      setNewUsername('');
      setNewDisplay('');
      setNewStaffPw('');
      setNewRole('staff');
      onNotify('เพิ่มบัญชีเจ้าหน้าที่เรียบร้อยแล้ว');
    } catch (err) {
      setStaffErr((err as Error).message);
    } finally {
      setStaffSaving(false);
    }
  };

  const handleDeleteUser = async (u: StaffUser) => {
    if (!window.confirm(`ยืนยันลบบัญชีเจ้าหน้าที่ "${u.username}" (${u.display_name})?`)) return;
    try {
      const res = await api.deleteStaffUser(u.id);
      setUsers(res.users);
      onNotify(`ลบบัญชี "${u.username}" แล้ว`);
    } catch (err) {
      setStaffErr((err as Error).message);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="จัดการบัญชีเจ้าหน้าที่และรหัสผ่าน"
      subtitle={`เข้าสู่ระบบในชื่อ ${currentUser.display_name} (@${currentUser.username})`}
      maxWidth="xl"
    >
      <div className="space-y-5">
        {currentUser.role === 'admin' && (
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setTab('password')}
              className={`rounded-lg py-2 px-3 text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                tab === 'password' ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-600'
              }`}
            >
              <KeyRound className="w-4 h-4" /> เปลี่ยนรหัสผ่านของฉัน
            </button>
            <button
              type="button"
              onClick={() => setTab('users')}
              className={`rounded-lg py-2 px-3 text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                tab === 'users' ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-600'
              }`}
            >
              <Users className="w-4 h-4" /> บัญชีเจ้าหน้าที่ทั้งหมด ({users.length})
            </button>
          </div>
        )}

        {tab === 'password' ? (
          <form onSubmit={handleChangePassword} className="space-y-4">
            {pwErr && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-sm text-rose-700">
                {pwErr}
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">รหัสผ่านเดิม</label>
              <input
                type="password"
                required
                value={curPw}
                onChange={(e) => setCurPw(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                รหัสผ่านใหม่ (อย่างน้อย 6 ตัวอักษร)
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">ยืนยันรหัสผ่านใหม่</label>
              <input
                type="password"
                required
                minLength={6}
                value={confirmPw}
                onChange={(e) => setConfirmPw(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                ปิด
              </button>
              <button
                type="submit"
                disabled={pwSaving}
                className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
              >
                {pwSaving ? 'กำลังบันทึก...' : 'บันทึกรหัสผ่านใหม่'}
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-5">
            {staffErr && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-sm text-rose-700">
                {staffErr}
              </div>
            )}

            <form onSubmit={handleCreateUser} className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3">
              <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <UserPlus className="w-4 h-4 text-teal-700" />
                เพิ่มบัญชีเจ้าหน้าที่ใหม่
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  placeholder="ชื่อผู้ใช้ (ภาษาอังกฤษ เช่น fda01)"
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  value={newDisplay}
                  onChange={(e) => setNewDisplay(e.target.value)}
                  placeholder="ชื่อ-สกุล / ตำแหน่งเจ้าหน้าที่"
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newStaffPw}
                  onChange={(e) => setNewStaffPw(e.target.value)}
                  placeholder="รหัสผ่าน (อย่างน้อย 6 ตัวอักษร)"
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                />
                <div className="flex gap-2">
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value as 'staff' | 'admin')}
                    className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                  >
                    <option value="staff">เจ้าหน้าที่ทั่วไป</option>
                    <option value="admin">ผู้ดูแลระบบ (Admin)</option>
                  </select>
                  <button
                    type="submit"
                    disabled={staffSaving}
                    className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 cursor-pointer shrink-0"
                  >
                    เพิ่ม
                  </button>
                </div>
              </div>
            </form>

            <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 overflow-hidden">
              {users.map((u) => (
                <div key={u.id} className="flex items-center justify-between gap-3 px-4 py-3 bg-white text-sm">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 flex items-center gap-2">
                      <span>{u.display_name}</span>
                      <span className="text-xs font-normal text-slate-500">@{u.username}</span>
                      {u.role === 'admin' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 border border-teal-200 px-2 py-0.5 text-[10px] font-semibold text-teal-800">
                          <Shield className="w-2.5 h-2.5" /> Admin
                        </span>
                      )}
                    </div>
                  </div>
                  {u.username !== 'admin' && u.id !== currentUser.id && (
                    <button
                      type="button"
                      onClick={() => handleDeleteUser(u)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                      title="ลบบัญชีนี้"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
