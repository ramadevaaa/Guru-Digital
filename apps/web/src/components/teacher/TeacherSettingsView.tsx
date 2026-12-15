import { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  HardDrive,
  LogOut,
  Save,
  User as UserIcon,
} from 'lucide-react';
import { api } from '../../lib/api';

interface TeacherSettingsUser {
  id: number;
  name: string;
  email: string;
  role: string;
  school_name: string;
  drive_connected: boolean;
  drive_email?: string;
}

export function TeacherSettingsView({
  user,
  aiStatus,
  onUserUpdated,
  onLogout,
  onNotify,
}: {
  user: TeacherSettingsUser;
  aiStatus: any;
  onUserUpdated: (updated: any) => void;
  onLogout: () => void;
  onNotify: (msg: string) => void;
}) {
  const [name, setName] = useState(user.name);
  const [schoolName, setSchoolName] = useState(user.school_name);
  const [savingProfile, setSavingProfile] = useState(false);

  const [driveEmail, setDriveEmail] = useState(user.drive_email || user.email);
  const [connectingDrive, setConnectingDrive] = useState(false);

  const [showSystemInfo, setShowSystemInfo] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !schoolName.trim()) return;
    setSavingProfile(true);
    try {
      const updated = await api('/api/v1/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ name: name.trim(), school_name: schoolName.trim() }),
      });
      onUserUpdated(updated);
      onNotify('Profil guru berhasil disimpan.');
    } catch (err: any) {
      onNotify(err.message || 'Gagal menyimpan profil.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleConnectDrive = async (e: React.FormEvent) => {
    e.preventDefault();
    setConnectingDrive(true);
    try {
      const q = driveEmail.trim() ? `?drive_email=${encodeURIComponent(driveEmail.trim())}` : '';
      const res = await api(`/api/v1/drive/connect${q}`, { method: 'POST' });
      onUserUpdated({ ...user, drive_connected: true, drive_email: res.drive_email });
      onNotify(`Google Drive terhubung ke ${res.drive_email}.`);
    } catch (err: any) {
      onNotify(err.message || 'Gagal menghubungkan Google Drive.');
    } finally {
      setConnectingDrive(false);
    }
  };

  const slots = aiStatus?.pool?.slots || [];
  const activeCount = slots.filter((s: any) => s.status === 'ready').length;

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Pengaturan</h1>
        <p className="text-[15px] text-slate-600 mt-1">
          Kelola data diri Anda, sambungan Google Drive, info kuota AI, serta keluar dari akun.
        </p>
      </div>

      {/* 1. Profil Saya */}
      <section className="rounded-2xl bg-white border border-slate-200 p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
            <UserIcon className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Profil Saya</h2>
            <p className="text-sm text-slate-500">Nama dan sekolah ini otomatis tampil pada dokumen RPS dan E-Book Anda.</p>
          </div>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-4 pt-2">
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
              Nama Lengkap (beserta gelar)
            </label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-300 px-4 py-2.5 text-[15px] text-slate-900 focus:outline-none focus:border-teal-700"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
              Nama Sekolah / Institusi
            </label>
            <input
              value={schoolName}
              onChange={(e) => setSchoolName(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-300 px-4 py-2.5 text-[15px] text-slate-900 focus:outline-none focus:border-teal-700"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
              Email Akun
            </label>
            <input
              value={user.email}
              disabled
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-[15px] text-slate-500"
            />
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-teal-700 px-5 py-2.5 text-[15px] font-semibold text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {savingProfile ? 'Menyimpan...' : 'Simpan Perubahan Profil'}
          </button>
        </form>
      </section>

      {/* 2. Google Drive Guru */}
      <section className="rounded-2xl bg-white border border-slate-200 p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
            <HardDrive className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Google Drive Guru</h2>
            <p className="text-sm text-slate-500">
              Dokumen RPS dan E-Book yang Anda buat disimpan rapi ke penyimpanan pribadi Anda.
            </p>
          </div>
        </div>

        <div
          className={`rounded-xl border px-4 py-3 text-[15px] flex items-center gap-2.5 ${
            user.drive_connected
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-slate-50 border-slate-200 text-slate-700'
          }`}
        >
          <CheckCircle2 className={`w-5 h-5 shrink-0 ${user.drive_connected ? 'text-emerald-700' : 'text-slate-400'}`} />
          <span>
            {user.drive_connected
              ? `Terhubung ke akun ${user.drive_email || user.email}`
              : 'Belum terhubung ke Google Drive.'}
          </span>
        </div>

        <form onSubmit={handleConnectDrive} className="flex flex-col sm:flex-row gap-3">
          <input
            type="email"
            value={driveEmail}
            onChange={(e) => setDriveEmail(e.target.value)}
            placeholder="Email Google Drive / belajar.id"
            className="flex-1 min-h-[44px] rounded-xl border border-slate-300 px-4 py-2.5 text-[15px] text-slate-900 focus:outline-none focus:border-teal-700"
            required
          />
          <button
            type="submit"
            disabled={connectingDrive}
            className="min-h-[44px] rounded-xl border border-teal-700 bg-white px-5 py-2.5 text-[15px] font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-50 cursor-pointer shrink-0"
          >
            {connectingDrive ? 'Menyambungkan...' : user.drive_connected ? 'Perbarui Akun Drive' : 'Hubungkan Google Drive'}
          </button>
        </form>
      </section>

      {/* 3. Info Sistem & Penghematan AI */}
      <section className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowSystemInfo(!showSystemInfo)}
          className="w-full px-6 py-5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">Info Sistem & Kuota AI</h2>
              <p className="text-sm text-slate-500">
                Status kesiapan mesin AI ({activeCount} dari {slots.length || 0} jalur siap) dan penghematan otomatis.
              </p>
            </div>
          </div>
          {showSystemInfo ? <ChevronUp className="w-5 h-5 text-slate-500" /> : <ChevronDown className="w-5 h-5 text-slate-500" />}
        </button>

        {showSystemInfo && (
          <div className="px-6 pb-6 pt-2 border-t border-slate-100 space-y-4 text-[15px]">
            <div className="grid sm:grid-cols-3 gap-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="text-sm text-slate-600">Total Pemakaian AI</div>
                <div className="text-xl font-bold text-slate-900 mt-1">
                  {(aiStatus?.tokens?.total_tokens || 0).toLocaleString('id-ID')} token
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="text-sm text-slate-600">Jawaban dari Memori Hemat</div>
                <div className="text-xl font-bold text-emerald-700 mt-1">
                  {aiStatus?.tokens?.cache_hit_rate_pct || 0}%
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="text-sm text-slate-600">Generator Gambar AI</div>
                <div className="text-base font-bold text-slate-900 mt-1.5">
                  {aiStatus?.image_gen_configured ? 'Aktif (Kunci Khusus)' : 'Mode Unggah Manual'}
                </div>
              </div>
            </div>

            {slots.length > 0 && (
              <div className="space-y-2">
                <div className="text-sm font-semibold text-slate-700">Status Jalur Kunci AI:</div>
                <div className="flex flex-wrap gap-2">
                  {slots.map((s: any) => (
                    <span
                      key={s.slot}
                      className={`rounded-lg border px-3 py-1.5 text-sm font-semibold ${
                        s.status === 'ready'
                          ? 'bg-teal-50 border-teal-200 text-teal-800'
                          : 'bg-amber-50 border-amber-200 text-amber-800'
                      }`}
                    >
                      Jalur #{s.slot}: {s.status === 'ready' ? 'Siap' : 'Istirahat Sebentar'}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 4. Keluar Akun */}
      <section className="rounded-2xl bg-white border border-rose-200 p-6 space-y-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Keluar dari Akun</h2>
          <p className="text-[15px] text-slate-600 mt-1">
            Gunakan tombol di bawah ini jika Anda selesai mengajar atau ingin berganti akun di perangkat ini.
          </p>
        </div>

        {!confirmLogout ? (
          <button
            type="button"
            onClick={() => setConfirmLogout(true)}
            className="inline-flex items-center justify-center gap-2 min-h-[46px] rounded-xl border border-rose-300 bg-rose-50 px-5 py-2.5 text-[15px] font-semibold text-rose-800 hover:bg-rose-100 cursor-pointer"
          >
            <LogOut className="w-5 h-5" />
            Keluar dari Akun
          </button>
        ) : (
          <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 flex flex-wrap items-center justify-between gap-3">
            <span className="text-[15px] font-semibold text-rose-900">
              Apakah Anda yakin ingin keluar dari akun sekarang?
            </span>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmLogout(false)}
                className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-[15px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-2 min-h-[44px] rounded-xl bg-rose-700 px-5 py-2 text-[15px] font-semibold text-white hover:bg-rose-800 cursor-pointer"
              >
                <LogOut className="w-4 h-4" /> Ya, Keluar
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
