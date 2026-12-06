import { createBrowserRouter, Navigate, RouterProvider } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import { AuthProvider, RequireAuth, homeFor, useAuth } from './lib/auth.jsx';
import Landing from './pages/Landing.jsx';
import NotFound from './pages/NotFound.jsx';
import { DoctorSignIn, SignIn, SignUp, SignUpDoctor } from './pages/Auth.jsx';
import ScanNew from './pages/ScanNew.jsx';
import Analyzing from './pages/Analyzing.jsx';
import Result from './pages/Result.jsx';
import Doctors from './pages/Doctors.jsx';
import Dashboard, { Overview, Scans, Profiles, ProfileTimeline, Shared, Settings } from './pages/Dashboard.jsx';
import DoctorArea, { Inbox, CaseReview, DoctorProfilePage, DoctorStats } from './pages/DoctorArea.jsx';
import Admin from './pages/Admin.jsx';
import { AboutModel, PrintReport, Privacy, PublicReport, Terms } from './pages/PublicPages.jsx';

function GuestOnly({ children }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  return user ? <Navigate to={homeFor(user)} replace /> : children;
}

const router = createBrowserRouter([
  { path: '/scan/:id/print', element: <PrintReport /> },
  {
    element: <Layout />,
    children: [
      { path: '/', element: <Landing /> },
      { path: '/signin', element: <GuestOnly><SignIn /></GuestOnly> },
      { path: '/signup', element: <GuestOnly><SignUp /></GuestOnly> },
      { path: '/signup/doctor', element: <GuestOnly><SignUpDoctor /></GuestOnly> },
      { path: '/doctor/signin', element: <GuestOnly><DoctorSignIn /></GuestOnly> },
      { path: '/scan/new', element: <ScanNew /> },
      { path: '/scan/:id/analyzing', element: <Analyzing /> },
      { path: '/scan/:id', element: <Result /> },
      { path: '/doctors', element: <Doctors /> },
      { path: '/r/:token', element: <PublicReport /> },
      { path: '/about-model', element: <AboutModel /> },
      { path: '/privacy', element: <Privacy /> },
      { path: '/terms', element: <Terms /> },
      {
        path: '/app',
        element: <RequireAuth role="patient"><Dashboard /></RequireAuth>,
        children: [
          { index: true, element: <Overview /> },
          { path: 'scans', element: <Scans /> },
          { path: 'profiles', element: <Profiles /> },
          { path: 'profiles/:id', element: <ProfileTimeline /> },
          { path: 'shared', element: <Shared /> },
          { path: 'settings', element: <Settings /> },
        ],
      },
      {
        path: '/doctor',
        element: <RequireAuth role="doctor"><DoctorArea /></RequireAuth>,
        children: [
          { index: true, element: <Inbox /> },
          { path: 'cases/:id', element: <CaseReview /> },
          { path: 'profile', element: <DoctorProfilePage /> },
          { path: 'stats', element: <DoctorStats /> },
        ],
      },
      { path: '/admin', element: <RequireAuth role="admin"><Admin /></RequireAuth> },
      { path: '*', element: <NotFound /> },
    ],
  },
]);

export default function App() {
  return (
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>
  );
}
