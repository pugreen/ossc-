import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, Landmark, Lock, ShieldCheck, User } from 'lucide-react';
import { api } from '../api';
import type { StaffUser } from '../types';

interface LoginPageProps {
  onLoginSuccess: (user: StaffUser) => void;
}

export function LoginPage({ onLoginSuccess }: LoginPageProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError('กรุณากรอกชื่อผู้ใช้งานและรหัสผ่าน');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const res = await api.login(username.trim(), password);
      onLoginSuccess(res.user);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0A2E2A] via-[#0F4942] to-[#13655B] flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="rounded-3xl bg-white shadow-2xl border border-white/20 overflow-hidden">
          {/* Top Brand Header */}
          <div className="bg-gradient-to-r from-[#0D3B36] to-[#145C53] px-7 py-7 text-white text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15 border border-white/25 shadow-inner mb-3">
              <Landmark className="w-7 h-7 text-teal-200" />
            </div>
            <h1 className="text-xl font-bold tracking-tight">ระบบบัญชีคุมยอดและตัดงบประมาณ</h1>
            <p className="text-xs text-teal-100/85 mt-1">
              สำนักงานสาธารณสุขจังหวัดนนทบุรี (กลุ่มงานคุ้มครองผู้บริโภคฯ)
            </p>
          </div>

          {/* Login Form */}
          <form onSubmit={handleSubmit} className="p-7 space-y-5">
            <div className="flex items-center gap-2 rounded-xl bg-teal-50 border border-teal-100 px-3.5 py-2.5 text-xs text-teal-900">
              <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
              <span>เข้าสู่ระบบสำหรับเจ้าหน้าที่เพื่อดูและจัดการข้อมูลงบประมาณ</span>
            </div>

            {error && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700 font-medium">
                {error}
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  ชื่อผู้ใช้งาน (Username)
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    autoComplete="username"
                    autoFocus
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="กรอกชื่อผู้ใช้งานเจ้าหน้าที่"
                    className="w-full rounded-xl border border-slate-200 pl-10 pr-4 py-2.5 text-sm focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  รหัสผ่าน (Password)
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="กรอกรหัสผ่าน"
                    className="w-full rounded-xl border border-slate-200 pl-10 pr-11 py-2.5 text-sm focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                    aria-label={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold py-2.5 px-4 text-sm shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
            >
              <KeyRound className="w-4 h-4" />
              {submitting ? 'กำลังตรวจสอบสิทธิ์...' : 'เข้าสู่ระบบเจ้าหน้าที่'}
            </button>
          </form>
        </div>

        <p className="text-center text-[11px] text-teal-100/70 mt-4">
          ระบบตัดงบประมาณและแจ้งเตือนปิดโครงการ / เบิกจ่ายครบ 30 วัน
        </p>
      </div>
    </div>
  );
}
