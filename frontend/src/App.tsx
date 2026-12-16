import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from './store/authStore';
import { useBrandStore } from './store/brandStore';
import LoginPage from './pages/LoginPage';
import Layout from './components/layout/Layout';
import BestandSuchePage from './pages/BestandSuchePage';
import ArtikelBestandPage from './pages/ArtikelBestandPage';
import MerklistePage from './pages/MerklistePage';
import AktionPage from './pages/AktionPage';
import UsersPage from './pages/UsersPage';
import AuditPage from './pages/AuditPage';
import SettingsPage from './pages/SettingsPage';
import ApplicationPage from './pages/ApplicationPage';
import WhitelabelPage from './pages/WhitelabelPage';
import ApiTesterPage from './pages/ApiTesterPage';
import SelectLinePage from './pages/SelectLinePage';
import VerkaufsscheinListePage from './pages/VerkaufsscheinListePage';
import VerkaufsscheinFormPage from './pages/VerkaufsscheinFormPage';
import VerkaufsscheinDruckPage from './pages/VerkaufsscheinDruckPage';

function PrivateRoute({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useAuthStore(s => s.isAuthenticated);
  return isAuthenticated ? <>{children}</> : <Navigate to="/login" replace />;
}
function AdminRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, hasRole } = useAuthStore();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (!hasRole('administrator')) return <Navigate to="/" replace />;
  return <>{children}</>;
}

export default function App() {
  const { features } = useBrandStore(s => s.settings);
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/" element={<PrivateRoute><Layout /></PrivateRoute>}>
          <Route index element={<Navigate to="/bestand" replace />} />
          <Route path="bestand" element={<BestandSuchePage />} />
          <Route path="bestand/:nr" element={<ArtikelBestandPage />} />
          <Route path="merkliste" element={<MerklistePage />} />
          <Route path="aktion" element={<AktionPage />} />
          <Route path="verkaufsscheine" element={<VerkaufsscheinListePage />} />
          <Route path="verkaufsscheine/neu" element={<VerkaufsscheinFormPage key="neu" />} />
          <Route path="verkaufsscheine/:id" element={<VerkaufsscheinFormPage />} />
          {features?.showAuditLog !== false && <Route path="audit" element={<AdminRoute><AuditPage /></AdminRoute>} />}
          <Route path="selectline" element={<AdminRoute><SelectLinePage /></AdminRoute>} />
          <Route path="api-tester" element={<AdminRoute><ApiTesterPage /></AdminRoute>} />
          <Route path="benutzer" element={<AdminRoute><UsersPage /></AdminRoute>} />
          <Route path="application" element={<AdminRoute><ApplicationPage /></AdminRoute>} />
          <Route path="whitelabel" element={<AdminRoute><WhitelabelPage /></AdminRoute>} />
          <Route path="einstellungen" element={<SettingsPage />} />
        </Route>
        {/* Druckansicht ohne Seitenleiste */}
        <Route path="/verkaufsscheine/:id/druck" element={<PrivateRoute><VerkaufsscheinDruckPage /></PrivateRoute>} />
        <Route path="*" element={<Navigate to="/bestand" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
