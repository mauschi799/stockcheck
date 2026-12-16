import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Edit, Trash2, User, Shield, Warehouse, X } from 'lucide-react';
import { usersApi, stockApi } from '../api';
import { User as UserType, Role } from '../types';
import { PageHeader, Card, Button, Modal } from '../components/ui';
import { ROLE_LABELS, formatDateTime, cn } from '../utils';
import { useAuthStore } from '../store/authStore';

const ROLES: { value: Role; label: string; icon: any; color: string; hint: string }[] = [
  { value: 'mitarbeiter',   label: 'Mitarbeiter',   icon: User,   color: 'text-blue-500',   hint: 'Bestände abfragen' },
  { value: 'administrator', label: 'Administrator', icon: Shield, color: 'text-orange-500', hint: 'Alles inkl. Verwaltung' },
];

interface UserForm {
  name: string;
  username: string;
  pin: string;
  role: Role;
  lager: string[];
  isActive: boolean;
}

const emptyForm: UserForm = { name: '', username: '', pin: '', role: 'mitarbeiter', lager: [], isActive: true };

export default function UsersPage() {
  const { user: currentUser } = useAuthStore();
  const queryClient = useQueryClient();
  const [showModal, setShowModal] = useState(false);
  const [editingUser, setEditingUser] = useState<UserType | null>(null);
  const [form, setForm] = useState<UserForm>(emptyForm);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState('');

  const { data: users = [], isLoading } = useQuery<UserType[]>({
    queryKey: ['users'],
    queryFn: usersApi.list,
  });

  // Lager, die bei Bestandsabfragen bereits aufgetaucht sind (Auswahlhilfe)
  const { data: bekannteLager = [] } = useQuery<{ lagerNr: string; lagerName: string | null }[]>({
    queryKey: ['stock-lager'],
    queryFn: stockApi.lager,
    staleTime: 60_000,
  });
  const [neuesLager, setNeuesLager] = useState('');
  const lagerName = (nr: string) => bekannteLager.find(l => l.lagerNr === nr)?.lagerName;

  const createMutation = useMutation({
    mutationFn: (data: any) => usersApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      setShowModal(false);
      setForm(emptyForm);
      setPinInput('');
    }
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => usersApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      setShowModal(false);
      setEditingUser(null);
    }
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => usersApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      setDeleteConfirm(null);
    }
  });

  const openCreate = () => {
    setEditingUser(null);
    setForm(emptyForm);
    setPinInput('');
    setShowModal(true);
  };

  const openEdit = (user: UserType) => {
    setEditingUser(user);
    setForm({
      name: user.name,
      username: user.username,
      pin: '',
      role: user.role,
      lager: user.lager || [],
      isActive: user.isActive,
    });
    setPinInput('');
    setShowModal(true);
  };

  const handleSubmit = () => {
    const data = {
      name: form.name,
      username: form.username,
      role: form.role,
      isActive: form.isActive,
      lager: form.role === 'administrator' ? [] : form.lager,
      ...(pinInput && { pin: pinInput }),
      ...(!editingUser && { pin: pinInput }),
    };
    if (editingUser) {
      updateMutation.mutate({ id: editingUser._id, data });
    } else {
      createMutation.mutate(data);
    }
  };

  const handlePinKey = (digit: string) => {
    if (pinInput.length >= 8) return;
    setPinInput(p => p + digit);
  };

  const toggleLager = (nr: string) =>
    setForm(f => ({ ...f, lager: f.lager.includes(nr) ? f.lager.filter(x => x !== nr) : [...f.lager, nr] }));
  const lagerHinzu = () => {
    const nr = neuesLager.trim();
    if (nr && !form.lager.includes(nr)) setForm(f => ({ ...f, lager: [...f.lager, nr] }));
    setNeuesLager('');
  };
  const lagerAuswahl = [...new Set([...bekannteLager.map(l => l.lagerNr), ...form.lager])]
    .sort((a, b) => a.localeCompare(b, 'de', { numeric: true }));

  const isLoading2 = createMutation.isPending || updateMutation.isPending;
  const error = createMutation.error || updateMutation.error;

  return (
    <div>
      <PageHeader
        title="Benutzerverwaltung"
        subtitle={`${users.length} Benutzer`}
        actions={
          <Button size="sm" onClick={openCreate}>
            <Plus className="w-3.5 h-3.5" />
            Neuer Benutzer
          </Button>
        }
      />

      <div className="p-4 md:p-6">
        {/* Schmale Bildschirme: Karten mit sichtbaren Aktionen */}
        <div className="md:hidden space-y-2">
          {isLoading && <Card className="p-6 text-center text-slate-400 text-sm">Lädt...</Card>}
          {users.map(user => (
            <Card key={user._id} className="p-4">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-full bg-orange-100 flex items-center justify-center flex-shrink-0">
                  <span className="text-orange-600 text-sm font-bold">{user.name.charAt(0).toUpperCase()}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-slate-800 truncate">{user.name}</div>
                  <div className="text-xs text-slate-500 font-mono">{user.username}</div>
                  <div className="flex flex-wrap items-center gap-1.5 mt-2 text-xs">
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">{ROLE_LABELS[user.role]}</span>
                    <span className={cn('px-2 py-0.5 rounded-full', user.isActive ? 'bg-green-50 text-green-700' : 'bg-slate-100 text-slate-500')}>
                      {user.isActive ? 'Aktiv' : 'Inaktiv'}
                    </span>
                    {user.role !== 'administrator' && (user.lager?.length ?? 0) > 0
                      ? user.lager.map(nr => (
                          <span key={nr} className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700">{lagerName(nr) || `Lager ${nr}`}</span>
                        ))
                      : <span className="text-slate-400">Alle Lager</span>}
                  </div>
                </div>
              </div>
              <div className="flex gap-2 mt-3 pt-3 border-t border-slate-100">
                <Button size="sm" variant="outline" className="flex-1 justify-center" onClick={() => openEdit(user)}>
                  <Edit className="w-3.5 h-3.5" /> Bearbeiten
                </Button>
                {user._id !== currentUser?._id && (
                  <Button size="sm" variant="outline" className="text-red-600 hover:bg-red-50" onClick={() => setDeleteConfirm(user._id)}>
                    <Trash2 className="w-3.5 h-3.5" /> Löschen
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>

        <Card className="hidden md:block">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-100">
                  {['Name', 'Benutzername', 'Rolle', 'Sichtbare Lager', 'Status', 'Letzter Login', ''].map(h => (
                    <th key={h} className="text-left text-xs font-semibold text-slate-500 uppercase tracking-wider px-4 py-3">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {isLoading && (
                  <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-400">Lädt...</td></tr>
                )}
                {users.map((user) => {
                  const roleConf = ROLES.find(r => r.value === user.role);
                  const RoleIcon = roleConf?.icon || User;
                  return (
                    <tr key={user._id} onClick={() => openEdit(user)} className="hover:bg-slate-50 transition-colors cursor-pointer" title="Klicken zum Bearbeiten">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-orange-100 flex items-center justify-center">
                            <span className="text-orange-600 text-xs font-bold">
                              {user.name.charAt(0).toUpperCase()}
                            </span>
                          </div>
                          <span className="font-medium text-slate-800 text-sm">{user.name}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-mono text-sm text-slate-600">{user.username}</span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <RoleIcon className={cn('w-3.5 h-3.5', roleConf?.color)} />
                          <span className="text-sm text-slate-700">{ROLE_LABELS[user.role]}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600">
                        {user.role === 'administrator' || !user.lager?.length ? (
                          <span className="text-slate-400">Alle Lager</span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {user.lager.map(nr => (
                              <span key={nr} className="inline-flex items-center gap-1 text-xs px-1.5 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200">
                                <Warehouse className="w-3 h-3" />{lagerName(nr) || `Lager ${nr}`}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className={cn(
                          'text-xs font-medium px-2 py-1 rounded-full',
                          user.isActive
                            ? 'bg-green-50 text-green-700'
                            : 'bg-slate-100 text-slate-500'
                        )}>
                          {user.isActive ? 'Aktiv' : 'Inaktiv'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-400">
                        {user.lastLogin ? formatDateTime(user.lastLogin) : '–'}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1 justify-end">
                          <button
                            onClick={e => { e.stopPropagation(); openEdit(user); }}
                            title="Bearbeiten"
                            className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-600 transition-colors"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          {user._id !== currentUser?._id && (
                            <button
                              onClick={e => { e.stopPropagation(); setDeleteConfirm(user._id); }}
                              title="Löschen"
                              className="p-1.5 hover:bg-red-50 rounded-lg text-slate-400 hover:text-red-500 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {/* Create/Edit Modal */}
      <Modal
        isOpen={showModal}
        onClose={() => { setShowModal(false); setEditingUser(null); }}
        title={editingUser ? 'Benutzer bearbeiten' : 'Neuer Benutzer'}
        size="md"
      >
        <div className="p-4 sm:p-6 space-y-4">
          {/* Name */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Name *</label>
            <input
              value={form.name}
              onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
              placeholder="Max Mustermann"
            />
          </div>

          {/* Username */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Benutzername *</label>
            <input
              value={form.username}
              onChange={e => setForm(f => ({ ...f, username: e.target.value.toLowerCase() }))}
              disabled={!!editingUser}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-400 disabled:bg-slate-50 font-mono"
              placeholder="benutzername"
            />
          </div>

          {/* PIN */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              PIN {editingUser ? '(leer lassen = unverändert)' : '*'}
            </label>
            <div className="flex items-center gap-3 mb-2">
              <div className="flex gap-2">
                {Array.from({ length: Math.max(pinInput.length, 4) }).map((_, i) => (
                  <div
                    key={i}
                    className={cn(
                      'w-3 h-3 rounded-full border-2 transition-all',
                      i < pinInput.length
                        ? 'bg-orange-500 border-orange-500'
                        : 'border-slate-300'
                    )}
                  />
                ))}
              </div>
              {pinInput && (
                <button
                  onClick={() => setPinInput('')}
                  className="text-xs text-slate-400 hover:text-slate-600"
                >
                  Löschen
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 gap-1.5 max-w-[180px]">
              {['1','2','3','4','5','6','7','8','9','','0','⌫'].map((k, i) => {
                if (k === '') return <div key={i} />;
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => k === '⌫' ? setPinInput(p => p.slice(0,-1)) : handlePinKey(k)}
                    className="h-9 text-sm font-semibold border border-slate-200 rounded-lg hover:bg-orange-50 hover:border-orange-300 hover:text-orange-600 transition-all"
                  >
                    {k}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Role */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">Rolle *</label>
            <div className="grid grid-cols-2 gap-2">
              {ROLES.map(r => {
                const Icon = r.icon;
                return (
                  <button
                    key={r.value}
                    type="button"
                    onClick={() => setForm(f => ({ ...f, role: r.value }))}
                    className={cn(
                      'flex items-center gap-2 px-3 py-2.5 rounded-xl border text-sm font-medium transition-all text-left',
                      form.role === r.value
                        ? 'border-orange-400 bg-orange-50 text-orange-700'
                        : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-slate-700'
                    )}
                  >
                    <Icon className={cn('w-4 h-4 flex-shrink-0', form.role === r.value ? 'text-orange-500' : r.color)} />
                    <span>
                      <span className="block">{r.label}</span>
                      <span className="block text-xs font-normal text-slate-400">{r.hint}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sichtbare Lager (nur Mitarbeiter) */}
          {form.role === 'mitarbeiter' && (
            <div className="rounded-xl border border-slate-200 p-4 space-y-3">
              <div>
                <div className="text-sm font-medium text-slate-700">Sichtbare Lager</div>
                <div className="text-xs text-slate-400">
                  Keine Auswahl = alle Lager. Sonst sieht der Mitarbeiter nur die Bestände der gewählten SelectLine-Lager.
                </div>
              </div>
              {lagerAuswahl.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {lagerAuswahl.map(nr => (
                    <label key={nr} className={cn(
                      'flex items-center gap-2 px-3 py-1.5 rounded-lg border text-sm cursor-pointer transition-all',
                      form.lager.includes(nr) ? 'border-orange-400 bg-orange-50 text-orange-700' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    )}>
                      <input type="checkbox" className="accent-orange-500" checked={form.lager.includes(nr)} onChange={() => toggleLager(nr)} />
                      {lagerName(nr) ? `${lagerName(nr)} (${nr})` : `Lager ${nr}`}
                    </label>
                  ))}
                </div>
              )}
              <div className="flex gap-2">
                <input
                  value={neuesLager}
                  onChange={e => setNeuesLager(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); lagerHinzu(); } }}
                  placeholder="Lagernummer hinzufügen"
                  className="flex-1 px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-400 font-mono"
                />
                <Button type="button" variant="outline" size="sm" onClick={lagerHinzu} disabled={!neuesLager.trim()}>
                  <Plus className="w-3.5 h-3.5" /> Hinzufügen
                </Button>
              </div>
              {form.lager.length > 0 && (
                <button type="button" onClick={() => setForm(f => ({ ...f, lager: [] }))} className="flex items-center gap-1 text-xs text-slate-400 hover:text-slate-600">
                  <X className="w-3 h-3" /> Auswahl aufheben (alle Lager)
                </button>
              )}
              {bekannteLager.length === 0 && (
                <p className="text-xs text-slate-400">
                  Tipp: Sobald einmal ein Bestand abgefragt wurde, stehen die SelectLine-Lager hier zur Auswahl.
                </p>
              )}
            </div>
          )}

          {/* Active toggle */}
          <div className="flex items-center justify-between py-2">
            <div>
              <div className="text-sm font-medium text-slate-700">Benutzer aktiv</div>
              <div className="text-xs text-slate-400">Inaktive Benutzer können sich nicht anmelden</div>
            </div>
            <button
              type="button"
              onClick={() => setForm(f => ({ ...f, isActive: !f.isActive }))}
              className={cn(
                'w-12 h-6 rounded-full transition-colors relative',
                form.isActive ? 'bg-orange-500' : 'bg-slate-200'
              )}
            >
              <span className={cn(
                'absolute top-1 w-4 h-4 bg-white rounded-full shadow transition-all',
                form.isActive ? 'left-7' : 'left-1'
              )} />
            </button>
          </div>

          {/* Error */}
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-600">
              {(error as any)?.response?.data?.message || 'Fehler beim Speichern'}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => { setShowModal(false); setEditingUser(null); }}>
              Abbrechen
            </Button>
            <Button
              loading={isLoading2}
              disabled={!form.name || !form.username || (!editingUser && !pinInput)}
              onClick={handleSubmit}
            >
              {editingUser ? 'Speichern' : 'Erstellen'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Delete Confirm */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setDeleteConfirm(null)} />
          <div className="relative bg-white rounded-2xl shadow-2xl p-6 max-w-sm w-full animate-slide-in">
            <h3 className="font-bold text-slate-900 mb-2">Benutzer löschen?</h3>
            <p className="text-sm text-slate-600 mb-5">
              Diese Aktion kann nicht rückgängig gemacht werden.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setDeleteConfirm(null)}>Abbrechen</Button>
              <Button
                variant="danger"
                loading={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate(deleteConfirm)}
              >
                Löschen
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
