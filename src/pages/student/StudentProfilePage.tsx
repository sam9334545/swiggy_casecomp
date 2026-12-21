import { useState, type FormEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Check, CreditCard, User } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { apiRequest, ApiClientError } from '@/lib/api';
import { notifyGuideDone } from '@/lib/guide';
import { formatInr } from '@shared/money';
import { formatDateTimeInTz } from '@shared/dates';
import type { Hostel, PaymentRecord } from '@shared/types';
import { ErrorCallout, ProvenanceBadge } from '@/components/ui/Badges';

const DIET_OPTIONS = ['veg', 'non-veg', 'vegan', 'high-protein', 'light', 'gluten-free'];

export default function StudentProfilePage() {
  const { studentProfile, refreshMe } = useAuth();
  const [fullName, setFullName] = useState(studentProfile?.fullName ?? '');
  const [phone, setPhone] = useState(studentProfile?.phone ?? '');
  const [hostelId, setHostelId] = useState(studentProfile?.hostelId ?? 'hostel-b');
  const [spicePreference, setSpicePreference] = useState<'mild' | 'medium' | 'spicy'>(
    studentProfile?.spicePreference ?? 'medium'
  );
  const [allergies, setAllergies] = useState(studentProfile?.allergies ?? '');
  const [dietary, setDietary] = useState<string[]>(studentProfile?.dietaryPreferences ?? ['veg']);
  const [savedMsg, setSavedMsg] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hostelsQuery = useQuery({
    queryKey: ['hostels', studentProfile?.campusId],
    queryFn: () =>
      apiRequest<{ deliveryPoints: Hostel[] }>(
        `/api/campuses/${studentProfile?.campusId || 'campus-nitjsr'}/delivery-points`
      ),
  });

  const paymentsQuery = useQuery({
    queryKey: ['my-payments'],
    queryFn: () => apiRequest<{ payments: PaymentRecord[] }>('/api/me/payments'),
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      apiRequest('/api/me', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName,
          phone,
          hostelId,
          spicePreference,
          allergies,
          dietaryPreferences: dietary,
        }),
      }),
    onSuccess: async () => {
      setError(null);
      setSavedMsg(true);
      notifyGuideDone('profile-saved');
      await refreshMe();
      setTimeout(() => setSavedMsg(false), 3000);
    },
    onError: (e) => setError((e as ApiClientError).message),
  });

  const toggleDiet = (tag: string) =>
    setDietary((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    saveMutation.mutate();
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <div className="lg:col-span-7">
        <form onSubmit={onSubmit} className="space-y-5 rounded-3xl border border-[#E9E9EB] bg-white p-6">
          <div className="flex items-center gap-3 border-b border-[#E9E9EB] pb-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FFF3EC] text-[#FF5200]">
              <User className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-xl font-extrabold text-[#02060C]">
                Student Profile &amp; Preferences
              </h1>
              <p className="text-xs text-[#686B78]">
                {studentProfile?.campusName} • {studentProfile?.email}
              </p>
            </div>
          </div>

          {error && <ErrorCallout message={error} />}
          {savedMsg && (
            <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
              <Check className="h-4 w-4" /> Profile saved.
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-700" htmlFor="prof-name">
                Full Name
              </label>
              <input
                id="prof-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-xl border border-[#D4D5D9] px-3 py-2 text-sm outline-none focus:border-[#FF5200]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-700" htmlFor="prof-phone">
                Contact Phone (Synthetic)
              </label>
              <input
                id="prof-phone"
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-xl border border-[#D4D5D9] px-3 py-2 text-sm outline-none focus:border-[#FF5200]"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-700" htmlFor="prof-hostel">
                Default Hostel Delivery Point
              </label>
              <select
                id="prof-hostel"
                value={hostelId}
                onChange={(e) => setHostelId(e.target.value)}
                className="w-full rounded-xl border border-[#D4D5D9] bg-white px-3 py-2 text-sm outline-none focus:border-[#FF5200]"
              >
                {(hostelsQuery.data?.deliveryPoints ?? []).map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-700" htmlFor="prof-spice">
                Spice Preference
              </label>
              <select
                id="prof-spice"
                value={spicePreference}
                onChange={(e) => setSpicePreference(e.target.value as 'mild' | 'medium' | 'spicy')}
                className="w-full rounded-xl border border-[#D4D5D9] bg-white px-3 py-2 text-sm outline-none focus:border-[#FF5200]"
              >
                <option value="mild">Mild</option>
                <option value="medium">Medium</option>
                <option value="spicy">Spicy</option>
              </select>
            </div>
          </div>

          <div>
            <div className="mb-2 text-xs font-semibold text-zinc-700">Dietary Preferences</div>
            <div className="flex flex-wrap gap-2">
              {DIET_OPTIONS.map((tag) => {
                const active = dietary.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleDiet(tag)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium capitalize transition ${
                      active
                        ? 'border-[#FF5200] bg-[#FFF3EC] text-[#CC4200]'
                        : 'border-[#E9E9EB] bg-white text-[#686B78]'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-700" htmlFor="prof-allergies">
              Allergies
            </label>
            <input
              id="prof-allergies"
              type="text"
              value={allergies}
              onChange={(e) => setAllergies(e.target.value)}
              placeholder="e.g., Peanuts, Dairy, None"
              className="w-full rounded-xl border border-[#D4D5D9] px-3 py-2 text-sm outline-none focus:border-[#FF5200]"
            />
          </div>

          <button
            type="submit"
            data-guide="profile-save-btn"
            disabled={saveMutation.isPending}
            className="rounded-xl bg-[#FF5200] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#E04800] disabled:opacity-60"
          >
            {saveMutation.isPending ? 'Saving...' : 'Save Preferences'}
          </button>
        </form>
      </div>

      <div className="lg:col-span-5">
        <div className="rounded-3xl border border-[#E9E9EB] bg-white p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#02060C]">
              <CreditCard className="h-4 w-4 text-[#FF5200]" /> Payment History
            </h2>
            <ProvenanceBadge kind="simulated" label="Demo payments" />
          </div>
          <div className="space-y-2.5">
            {(paymentsQuery.data?.payments ?? []).map((p) => (
              <div key={p.id} className="rounded-xl border border-[#E9E9EB] bg-[#F2F2F3] p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#02060C] tabular-nums">
                    {formatInr(p.amountMinor)}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                      p.status === 'succeeded'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {p.status}
                  </span>
                </div>
                <div className="mt-1 text-[#686B78]">
                  Ref: {p.providerPaymentId ?? 'N/A (failed)'} •{' '}
                  {formatDateTimeInTz(p.createdAt, studentProfile?.campusTimezone ?? 'Asia/Kolkata')}
                </div>
                {p.failureReason && <div className="mt-1 text-rose-700">{p.failureReason}</div>}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
