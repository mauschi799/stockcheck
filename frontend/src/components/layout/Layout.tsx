import { useEffect, useState } from 'react';
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { PackageSearch, Search, Star, Users, ScrollText, Settings, LogOut, Paintbrush, Terminal, Menu, X, ChevronDown, Info, Database, ClipboardList, Tag, BookOpen } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { useBrandStore } from '../../store/brandStore';
import { authApi, stockApi } from '../../api';
import { ROLE_LABELS, cn } from '../../utils';

export default function Layout() {
  const { user, clearAuth, hasRole } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();
  const { settings } = useBrandStore();
  const { colors, logos, appName, appSubtitle, features } = settings;
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Drawer bei Seitenwechsel automatisch schließen (Tablet/Handy)
  useEffect(() => { setMobileNavOpen(false); }, [location.pathname]);
  // Menü mit Esc schließen (Tastatur am iPad oder Rechner)
  useEffect(() => {
    if (!mobileNavOpen) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMobileNavOpen(false); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [mobileNavOpen]);

  const logoutMutation = useMutation({
    mutationFn: authApi.logout,
    onSettled: () => { clearAuth(); navigate('/login'); }
  });

  const isAdmin = hasRole('administrator');
  // Menüpunkt AKTION nur, solange eine Preisaktion läuft
  const { data: aktionInfo } = useQuery<{ aktion: { name: string } | null }>({
    queryKey: ['aktion-info'], queryFn: stockApi.aktionInfo, staleTime: 10 * 60_000, refetchInterval: 30 * 60_000,
  });

  type NavItem = { to: string; label: string; icon: any };
  // `standalone` = flacher Link ohne eigene Gruppen-Überschrift (z.B. Audit-Log,
  // API Tester); `collapsible` = Gruppe ist standardmäßig zugeklappt und wird
  // per Klick auf die Überschrift auf-/zugeklappt.
  type NavGroup = { label: string; items: NavItem[]; collapsible?: boolean; standalone?: boolean };

  const navGroups = [
    {
      label: 'Bestand',
      items: [
        { to: '/bestand', label: 'Bestandsabfrage', icon: Search },
        { to: '/merkliste', label: 'Merkliste', icon: Star },
        ...(aktionInfo?.aktion ? [{ to: '/aktion', label: 'AKTION', icon: Tag }] : []),
      ]
    },
    {
      label: 'Verkauf',
      items: [
        { to: '/verkaufsscheine', label: 'Verkaufsschein', icon: ClipboardList },
      ]
    },
    isAdmin && {
      label: 'Verwaltung',
      items: [
        { to: '/benutzer', label: 'Benutzer', icon: Users },
        { to: '/selectline', label: 'SelectLine & Artikel', icon: Database },
        ...(features?.showAuditLog !== false ? [{ to: '/audit', label: 'Audit-Log', icon: ScrollText }] : []),
        { to: '/api-tester', label: 'API Tester', icon: Terminal },
      ]
    },
    {
      label: 'Einstellungen',
      items: [
        ...(isAdmin ? [{ to: '/whitelabel', label: 'Whitelabel', icon: Paintbrush }] : []),
        ...(isAdmin ? [{ to: '/application', label: 'Application', icon: Info }] : []),
        { to: '/einstellungen', label: 'Mein Konto', icon: Settings },
      ]
    },
  ].filter(g => g && g.items.length > 0) as NavGroup[];

  // Gruppen, deren aktuelle Seite gerade aktiv ist, sollen beim Laden schon
  // aufgeklappt sein - sonst verschwindet die eigene Position aus der Sidebar.
  const isGroupActive = (group: NavGroup) => group.items.some(i => location.pathname === i.to || location.pathname.startsWith(i.to + '/'));
  const [openOverrides, setOpenOverrides] = useState<Record<string, boolean>>({});
  const isGroupOpen = (group: NavGroup) => openOverrides[group.label] ?? isGroupActive(group);
  const toggleGroup = (label: string, currentlyOpen: boolean) => {
    setOpenOverrides(prev => ({ ...prev, [label]: !currentlyOpen }));
  };

  return (
    <div className="flex h-screen h-[100dvh] overflow-hidden" style={{ background: '#f8f9fb' }}>
      {/* Mobile/Tablet Backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-40 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside className={cn(
        'w-72 lg:w-60 flex-shrink-0 flex flex-col fixed lg:static inset-y-0 left-0 z-50 transition-transform duration-200 ease-out safe-top safe-bottom',
        mobileNavOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
      )} style={{ background: colors.sidebar }}>
        {/* Logo */}
        <div className="flex items-center gap-3 px-5 py-4 border-b" style={{ borderColor: 'rgba(255,255,255,0.08)' }}>
          {logos.sidebar ? (
            <img src={logos.sidebar} alt={appName} className="h-8 w-auto object-contain max-w-[140px]" />
          ) : (
            <>
              <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: colors.primary }}>
                <PackageSearch className="w-4 h-4 text-white" />
              </div>
              <div>
                <div className="font-bold text-sm leading-tight text-white">{appName}</div>
                <div className="text-xs" style={{ color: colors.sidebarText }}>{appSubtitle}</div>
              </div>
            </>
          )}
          <button
            onClick={() => setMobileNavOpen(false)}
            className="ml-auto p-1.5 rounded-lg lg:hidden"
            style={{ color: colors.sidebarText }}
            aria-label="Menü schließen"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Nav */}
        <nav className="flex-1 py-3 px-3 overflow-y-auto space-y-4">
          {navGroups.map(group => {
            const open = isGroupOpen(group);
            return (
              <div key={group.label}>
                {group.standalone ? null : group.collapsible ? (
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.label, open)}
                    className="w-full flex items-center justify-between px-3 pb-1.5 text-[10px] font-bold uppercase tracking-widest transition-opacity hover:opacity-80"
                    style={{ color: colors.sidebarText + '80' }}
                  >
                    <span>{group.label}</span>
                    <ChevronDown className={cn('w-3 h-3 transition-transform', open ? 'rotate-180' : '')} />
                  </button>
                ) : (
                  <div className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-widest" style={{ color: colors.sidebarText + '80' }}>
                    {group.label}
                  </div>
                )}
                {(!group.collapsible || open) && (
                  <div className="space-y-0.5">
                    {group.items.map(({ to, label, icon: Icon }) => (
                      <NavLink key={to} to={to} end={to !== '/bestand' && to !== '/verkaufsscheine'} className={({ isActive }) =>
                        cn('flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all',
                          isActive ? 'text-white' : 'hover:text-white')
                      } style={({ isActive }) => ({
                        background: isActive ? colors.sidebarActive : 'transparent',
                        color: isActive ? 'white' : colors.sidebarText,
                        boxShadow: isActive ? `0 4px 12px ${colors.sidebarActive}30` : 'none',
                      })}>
                        <Icon className="w-4 h-4 flex-shrink-0" />
                        <span className="flex-1">{label}</span>
                      </NavLink>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
          {/* Bebilderte Kurzanleitung (statische Seite, öffnet in eigenem Tab) */}
          <a
            href="/anleitung/index.html"
            target="_blank"
            rel="noopener"
            className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all hover:text-white"
            style={{ color: colors.sidebarText }}
          >
            <BookOpen className="w-4 h-4 flex-shrink-0" />
            <span className="flex-1">Anleitung</span>
          </a>
        </nav>

        {/* User */}
        <div className="p-3" style={{ borderTop: '1px solid rgba(255,255,255,0.08)' }}>
          <div className="flex items-center gap-3 px-2 py-2">
            <div className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: colors.primary }}>
              <span className="text-white text-xs font-bold">{user?.name?.charAt(0).toUpperCase()}</span>
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-white text-xs font-semibold truncate">{user?.name}</div>
              <div className="text-xs" style={{ color: colors.sidebarText }}>{ROLE_LABELS[user?.role||'']}</div>
            </div>
            <button onClick={() => logoutMutation.mutate()} className="p-1.5 rounded-lg transition-all" style={{ color: colors.sidebarText }} title="Abmelden">
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        {/* Mobile/Tablet Top-Bar */}
        <div className="lg:hidden flex items-center gap-3 px-4 py-3 bg-white border-b border-slate-200 safe-top flex-shrink-0">
          <button
            onClick={() => setMobileNavOpen(true)}
            className="p-2 -ml-2 rounded-lg hover:bg-slate-100 text-slate-600"
            aria-label="Menü öffnen"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2 flex-1 min-w-0">
            {logos.sidebar ? (
              <img src={logos.sidebar} alt={appName} className="h-6 w-auto object-contain max-w-[120px]" />
            ) : (
              <>
                <div className="w-6 h-6 rounded-md flex items-center justify-center flex-shrink-0" style={{ background: colors.primary }}>
                  <PackageSearch className="w-3.5 h-3.5 text-white" />
                </div>
                <span className="font-bold text-sm text-slate-800 truncate">{appName}</span>
              </>
            )}
          </div>
        </div>

        <main className="flex-1 overflow-auto safe-bottom safe-left safe-right"><Outlet /></main>
      </div>
    </div>
  );
}
