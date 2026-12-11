'use client';

import React, { useMemo, useState } from 'react';
import { Check, Save, Search } from 'lucide-react';
import { formatCurrencyCents } from '../../lib/booking-logic.ts';
import type { BookingRecord } from '../../lib/types.ts';

interface ClientRow {
  id: number;
  fullName: string;
  email: string;
  phone: string;
  notes: string;
  smsOptIn: boolean;
}

interface DogRow {
  id: number;
  clientId: number;
  name: string;
  breed: string;
  size: string;
  weightLbs: number;
  coatType: string;
  vaccinated: boolean;
  notes: string;
}

interface ClientsDogsTabProps {
  clients: ClientRow[];
  dogs: DogRow[];
  bookings: BookingRecord[];
  currency: string;
  bearerToken: string;
  onRefresh: () => void;
}

export default function ClientsDogsTab({
  clients,
  dogs,
  bookings,
  currency,
  bearerToken,
  onRefresh,
}: ClientsDogsTabProps) {
  const [subTab, setSubTab] = useState<'clients' | 'dogs'>('clients');
  const [query, setQuery] = useState('');
  const [clientNotes, setClientNotes] = useState<Record<number, string>>({});
  const [dogNotes, setDogNotes] = useState<Record<number, string>>({});
  const [savedMsg, setSavedMsg] = useState('');

  const clientById = useMemo(
    () => new Map(clients.map((c) => [c.id, c])),
    [clients],
  );

  const clientStats = useMemo(() => {
    const map = new Map<number, { count: number; spendCents: number }>();
    for (const b of bookings) {
      if (b.status === 'cancelled') continue;
      const cur = map.get(b.clientId) ?? { count: 0, spendCents: 0 };
      cur.count += 1;
      cur.spendCents += b.totalCents;
      map.set(b.clientId, cur);
    }
    return map;
  }, [bookings]);

  const filteredClients = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.fullName.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q),
    );
  }, [clients, query]);

  const filteredDogs = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return dogs;
    return dogs.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.breed.toLowerCase().includes(q) ||
        d.coatType.toLowerCase().includes(q),
    );
  }, [dogs, query]);

  async function saveNote(entity: 'client' | 'dog', id: number, notes: string) {
    setSavedMsg('');
    const res = await fetch('/api/admin/clients', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${bearerToken}`,
      },
      body: JSON.stringify({ entity, id, notes }),
    });
    if (res.ok) {
      setSavedMsg(`Saved ${entity} profile notes.`);
      onRefresh();
    }
  }

  async function toggleVaccination(dog: DogRow) {
    const res = await fetch('/api/admin/clients', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${bearerToken}`,
      },
      body: JSON.stringify({ entity: 'dog', id: dog.id, vaccinated: !dog.vaccinated }),
    });
    if (res.ok) {
      setSavedMsg(`Updated vaccination status for ${dog.name}.`);
      onRefresh();
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-slate-200 rounded-lg p-4">
        <div role="tablist" className="inline-flex p-1 bg-slate-100 rounded-md gap-1">
          <button
            type="button"
            onClick={() => setSubTab('clients')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded whitespace-nowrap shrink-0 ${
              subTab === 'clients' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Clients ({clients.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('dogs')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded whitespace-nowrap shrink-0 ${
              subTab === 'dogs' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Dogs ({dogs.length})
          </button>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="search"
            aria-label="Search clients or dogs"
            placeholder="Search by name, breed, email..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-md bg-white text-slate-900"
          />
        </div>
      </div>

      {savedMsg && (
        <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-4 py-2">
          <Check className="w-4 h-4" />
          <span>{savedMsg}</span>
        </div>
      )}

      {subTab === 'clients' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredClients.map((c) => {
            const st = clientStats.get(c.id) ?? { count: 0, spendCents: 0 };
            const clientDogs = dogs.filter((d) => d.clientId === c.id);
            const noteVal = clientNotes[c.id] ?? c.notes;
            return (
              <div
                key={c.id}
                className="bg-white border border-slate-200 rounded-lg p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">{c.fullName}</h3>
                    <p className="text-xs text-slate-500">
                      {c.email} · {c.phone}
                    </p>
                  </div>
                  <div className="text-right text-xs tabular-nums">
                    <p className="font-bold text-slate-900">
                      {formatCurrencyCents(st.spendCents, currency)}
                    </p>
                    <p className="text-slate-500">{st.count} visits</p>
                  </div>
                </div>

                <p className="text-xs text-slate-600">
                  Dogs:{' '}
                  {clientDogs.length > 0
                    ? clientDogs.map((d) => `${d.name} (${d.breed})`).join(', ')
                    : 'None listed'}
                </p>

                <div className="flex items-center gap-2 pt-2">
                  <input
                    type="text"
                    aria-label={`Notes for client ${c.fullName}`}
                    value={noteVal}
                    onChange={(e) =>
                      setClientNotes((prev) => ({ ...prev, [c.id]: e.target.value }))
                    }
                    placeholder="Client preferences or notes..."
                    className="flex-1 px-3 py-1.5 text-xs border border-slate-200 rounded-md bg-slate-50"
                  />
                  <button
                    type="button"
                    onClick={() => saveNote('client', c.id, noteVal)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded-md"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Save
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredDogs.map((d) => {
            const owner = clientById.get(d.clientId);
            const noteVal = dogNotes[d.id] ?? d.notes;
            return (
              <div
                key={d.id}
                className="bg-white border border-slate-200 rounded-lg p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">
                      {d.name} · <span className="font-normal text-slate-600">{d.breed}</span>
                    </h3>
                    <p className="text-xs text-slate-500">
                      Owner: {owner?.fullName ?? 'Unknown'} · {d.size.toUpperCase()} ({d.weightLbs}{' '}
                      lbs) · {d.coatType}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleVaccination(d)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded border ${
                      d.vaccinated
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-amber-50 text-amber-700 border-amber-200'
                    }`}
                  >
                    {d.vaccinated ? 'Vaccinated' : 'Needs Vax'}
                  </button>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    aria-label={`Grooming notes for ${d.name}`}
                    value={noteVal}
                    onChange={(e) =>
                      setDogNotes((prev) => ({ ...prev, [d.id]: e.target.value }))
                    }
                    placeholder="Blade sizes, coat notes, behavioral sensitivities..."
                    className="flex-1 px-3 py-1.5 text-xs border border-slate-200 rounded-md bg-slate-50"
                  />
                  <button
                    type="button"
                    onClick={() => saveNote('dog', d.id, noteVal)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded-md"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Save
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
