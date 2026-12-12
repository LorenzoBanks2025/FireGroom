'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarOff, Plus, Trash2, Users } from 'lucide-react';
import { formatTimeDisplay } from '../../lib/booking-logic.ts';
import type { SiteSettingsData, StaffMember } from '../../lib/types.ts';

interface TimeOffRow {
  id: number;
  staffId: number | null;
  date: string;
  startTime: string;
  endTime: string;
  reason: string;
}

interface StaffTabProps {
  settings: SiteSettingsData;
  bearerToken: string;
  onSettingsUpdated: (next: SiteSettingsData) => void;
}

const EMPTY_FORM = {
  name: '',
  email: '',
  phone: '',
  colorHex: '#0f766e',
  commissionPercent: 0,
  notes: '',
};

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function StaffTab({ settings, bearerToken }: StaffTabProps) {
  const [members, setMembers] = useState<StaffMember[]>([]);
  const [blocks, setBlocks] = useState<TimeOffRow[]>([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [offForm, setOffForm] = useState({
    staffId: '',
    date: todayIso(),
    startTime: '12:00',
    endTime: '13:00',
    reason: '',
  });
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const authHeaders = useMemo(
    () => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${bearerToken}`,
    }),
    [bearerToken],
  );

  // Reads the diary only. The caller puts the answer into state, so the effect
  // below does not set state during the render pass.
  const fetchAll = useCallback(async () => {
    const from = new Date();
    from.setDate(from.getDate() - 14);
    const to = new Date();
    to.setDate(to.getDate() + 120);
    const range = `?from=${from.toISOString().slice(0, 10)}&to=${to.toISOString().slice(0, 10)}`;

    const [staffRes, offRes] = await Promise.all([
      fetch('/api/admin/staff', { headers: authHeaders }),
      fetch(`/api/admin/time-off${range}`, { headers: authHeaders }),
    ]);
    const staffJson = staffRes.ok
      ? ((await staffRes.json()) as { staff?: StaffMember[] })
      : {};
    const offJson = offRes.ok
      ? ((await offRes.json()) as { blocks?: TimeOffRow[] })
      : {};
    return {
      members: staffJson.staff ?? [],
      blocks: offJson.blocks ?? [],
    };
  }, [authHeaders]);

  const apply = useCallback((data: { members: StaffMember[]; blocks: TimeOffRow[] }) => {
    setMembers(data.members);
    setBlocks(data.blocks);
  }, []);

  const reload = useCallback(async () => {
    apply(await fetchAll());
  }, [apply, fetchAll]);

  useEffect(() => {
    let active = true;
    fetchAll()
      .then((data) => {
        if (active) apply(data);
      })
      .catch(() => {
        if (active) setError('Could not load the groomers and time off.');
      });
    return () => {
      active = false;
    };
  }, [apply, fetchAll]);

  async function saveMember(values: {
    id?: number;
    name: string;
    email: string;
    phone: string;
    colorHex: string;
    commissionPercent: number;
    notes: string;
    active?: boolean;
  }) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/admin/staff', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify(values),
      });
      const json = (await res.json()) as { staff?: StaffMember; error?: string };
      if (!res.ok) {
        setError(json.error ?? 'Could not save this groomer.');
        return;
      }
      setNotice(values.id ? `Saved ${values.name}.` : `Added ${values.name}.`);
      if (!values.id) setForm(EMPTY_FORM);
      await reload();
    } catch {
      setError('Could not save this groomer.');
    } finally {
      setBusy(false);
    }
  }

  async function removeMember(member: StaffMember) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/admin/staff?id=${member.id}`, {
        method: 'DELETE',
        headers: authHeaders,
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error ?? 'Could not remove this groomer.');
        return;
      }
      setNotice(`Removed ${member.name}. Past visits keep their history.`);
      await reload();
    } catch {
      setError('Could not remove this groomer.');
    } finally {
      setBusy(false);
    }
  }

  async function addTimeOff(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/admin/time-off', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          staffId: offForm.staffId ? Number(offForm.staffId) : null,
          date: offForm.date,
          startTime: offForm.startTime,
          endTime: offForm.endTime,
          reason: offForm.reason,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error ?? 'Could not save this time off.');
        return;
      }
      setNotice('Saved. Online booking skips this time now.');
      setOffForm((prev) => ({ ...prev, reason: '' }));
      await reload();
    } catch {
      setError('Could not save this time off.');
    } finally {
      setBusy(false);
    }
  }

  async function removeTimeOff(row: TimeOffRow) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/admin/time-off?id=${row.id}`, {
        method: 'DELETE',
        headers: authHeaders,
      });
      if (!res.ok) {
        const json = (await res.json()) as { error?: string };
        setError(json.error ?? 'Could not remove this time off.');
        return;
      }
      setNotice('Time off removed. The slots are open again.');
      await reload();
    } catch {
      setError('Could not remove this time off.');
    } finally {
      setBusy(false);
    }
  }

  const nameById = useMemo(
    () => new Map(members.map((m) => [m.id, m.name] as const)),
    [members],
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Groomers &amp; time off</h2>
        <p className="text-sm text-slate-500">
          Add each groomer. Close a lunch break, a vet run or a holiday. Online
          booking then skips that time. Commission is a share of the visit total
          in {settings.currency}.
        </p>
      </div>

      {notice && (
        <p className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-3 py-2">
          {notice}
        </p>
      )}
      {error && (
        <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
          {error}
        </p>
      )}

      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-slate-500" />
          <h3 className="text-sm font-semibold text-slate-900">Groomers</h3>
        </div>

        {members.length === 0 ? (
          <p className="text-xs text-slate-500">
            No groomers yet. The diary runs as one team until you add one.
          </p>
        ) : (
          <div className="space-y-2">
            {members.map((member) => (
              <div
                key={member.id}
                className="flex flex-wrap items-center gap-3 border border-slate-200 rounded-md px-3 py-2.5"
              >
                <span
                  className="w-3 h-3 rounded-full shrink-0"
                  style={{ backgroundColor: member.colorHex }}
                />
                <p className="text-sm font-semibold text-slate-900">{member.name}</p>
                <p className="text-xs text-slate-500">
                  {member.email || 'No email'} · {member.phone || 'No phone'}
                </p>
                <p className="text-xs text-slate-500">{member.commissionPercent}% commission</p>
                <p className="text-xs text-slate-500">{member.active ? 'Active' : 'Not working'}</p>
                <div className="ml-auto flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      saveMember({
                        id: member.id,
                        name: member.name,
                        email: member.email,
                        phone: member.phone,
                        colorHex: member.colorHex,
                        commissionPercent: member.commissionPercent,
                        notes: member.notes,
                        active: !member.active,
                      })
                    }
                    className="px-3 py-1.5 text-xs font-semibold border border-slate-200 text-slate-700 rounded-md hover:bg-slate-50 disabled:opacity-50"
                  >
                    {member.active ? 'Mark not working' : 'Mark active'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => removeMember(member)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-red-600 border border-red-200 rounded-md hover:bg-red-50 disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void saveMember(form);
          }}
          className="grid gap-3 sm:grid-cols-2 border-t border-slate-100 pt-4"
        >
          <label className="text-xs font-semibold text-slate-600">
            Name
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
            />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Email
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
            />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Phone
            <input
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
            />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Calendar colour
            <input
              type="color"
              value={form.colorHex}
              onChange={(e) => setForm({ ...form, colorHex: e.target.value })}
              className="mt-1 w-full h-9 border border-slate-200 rounded-md"
            />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Commission (percent)
            <input
              type="number"
              min={0}
              max={100}
              value={form.commissionPercent}
              onChange={(e) =>
                setForm({ ...form, commissionPercent: Number(e.target.value) })
              }
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
            />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Notes
            <input
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
            />
          </label>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" /> Add groomer
            </button>
          </div>
        </form>
      </section>

      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex items-center gap-2">
          <CalendarOff className="w-4 h-4 text-slate-500" />
          <h3 className="text-sm font-semibold text-slate-900">Time off</h3>
        </div>
        <p className="text-xs text-slate-500">
          Leave the groomer empty to close the whole studio.
        </p>

        <form onSubmit={addTimeOff} className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-semibold text-slate-600">
            Groomer
            <select
              value={offForm.staffId}
              onChange={(e) => setOffForm({ ...offForm, staffId: e.target.value })}
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-200 rounded-md bg-white"
            >
              <option value="">Whole studio</option>
              {members
                .filter((m) => m.active)
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
            </select>
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Date
            <input
              type="date"
              value={offForm.date}
              onChange={(e) => setOffForm({ ...offForm, date: e.target.value })}
              required
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
            />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            From
            <input
              type="time"
              value={offForm.startTime}
              onChange={(e) => setOffForm({ ...offForm, startTime: e.target.value })}
              required
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
            />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            To
            <input
              type="time"
              value={offForm.endTime}
              onChange={(e) => setOffForm({ ...offForm, endTime: e.target.value })}
              required
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
            />
          </label>
          <label className="text-xs font-semibold text-slate-600 sm:col-span-2">
            Reason
            <input
              value={offForm.reason}
              onChange={(e) => setOffForm({ ...offForm, reason: e.target.value })}
              placeholder="Lunch, vet run, holiday"
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
            />
          </label>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" /> Close this time
            </button>
          </div>
        </form>

        {blocks.length === 0 ? (
          <p className="text-xs text-slate-500">No time off saved for the next four months.</p>
        ) : (
          <ul className="divide-y divide-slate-100 border-t border-slate-100">
            {blocks.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center gap-2 py-2.5 text-sm">
                <span className="font-semibold text-slate-900">{row.date}</span>
                <span className="text-slate-600">
                  {formatTimeDisplay(row.startTime)} to {formatTimeDisplay(row.endTime)}
                </span>
                <span className="text-xs text-slate-500">
                  {row.staffId ? nameById.get(row.staffId) ?? 'Groomer' : 'Whole studio'}
                </span>
                {row.reason && <span className="text-xs text-slate-500">· {row.reason}</span>}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void removeTimeOff(row)}
                  className="ml-auto inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-red-600 border border-red-200 rounded-md hover:bg-red-50 disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
