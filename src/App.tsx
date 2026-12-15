import {ThemeProvider} from 'next-themes';
import RequireSession from "./components/RequireSession";
import ErrorBoundary from "./components/ErrorBoundary";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createBrowserRouter, RouterProvider, Routes, Route, useLocation, useNavigationType, Navigate } from "react-router-dom";
import { useEffect, Suspense, lazy } from "react";

import { motion, MotionConfig, useReducedMotion } from "framer-motion";
import { TopLoadingBar } from "@/components/TopLoadingBar";
import { NoiseOverlay, SmoothCursor } from "@/components/animations/FluidBackground";
import { AmbientBackground } from "@/components/animations/AmbientBackground";
import Index from "./pages/Index";
const MemberHome = lazy(() => import("./pages/MemberHome"));
const Portfolio = lazy(() => import("./pages/Portfolio"));
const Projects = lazy(() => import("./pages/Projects"));
const ProjectDetail = lazy(() => import("./pages/ProjectDetail"));
const Editor = lazy(() => import("./pages/Editor"));
const Collaborate = lazy(() => import("./pages/Collaborate"));
const CollaborationRoom = lazy(() => import("./pages/CollaborationRoom"));
const Community = lazy(() => import("./pages/Community"));
const Connections = lazy(() => import("./pages/Connections"));
const News = lazy(() => import("./pages/News"));
const NewsArticle = lazy(() => import("./components/NewsArticle"));
const GitHub = import.meta.env.VITE_GITHUB_WORKSPACE === "true" ? lazy(() => import("./pages/GitHub")) : null;
const Auth = lazy(() => import("./pages/Auth"));
const UsernameSetup = lazy(() => import("./pages/UsernameSetup"));
const Settings = lazy(() => import("./pages/Settings"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const JoinRoom = lazy(() => import("./pages/JoinRoom"));
const Pricing = lazy(() => import("./pages/Pricing"));
const About = lazy(() => import("./pages/Information").then(m => ({ default: m.About })));
const Security = lazy(() => import("./pages/Information").then(m => ({ default: m.Security })));
const DataRights = lazy(() => import("./pages/Information").then(m => ({ default: m.DataRights })));
const Cookies = lazy(() => import("./pages/Information").then(m => ({ default: m.Cookies })));
const Privacy = lazy(() => import("./pages/Privacy"));
const Terms = lazy(() => import("./pages/Terms"));
const NotFound = lazy(() => import("./pages/NotFound"));
const UserProfile = lazy(() => import("./pages/UserProfile"));
const SharedSnippet = lazy(() => import("./pages/SharedSnippet"));
const Notifications = lazy(() => import("./pages/Notifications"));

const queryClient = new QueryClient();

const PageLoader = () => {
  const path = useLocation().pathname.split('/')[1];
  const area:Record<string,string> = {home:'your workspace',news:'stories',community:'discussions',settings:'preferences',collaborate:'collaboration',editor:'editor',portfolio:'profile'};
  return <main className="club-main" role="status">
    <p className="club-label mb-6">The Night Club · Loading {area[path] || 'page'}…</p>
    <div className="club-grid"><div className="space-y-4"><div className="club-skeleton"/><div className="club-skeleton"/></div><div className="club-skeleton"/></div>
  </main>;
};

const AnimatedRoutes = () => {
  const location = useLocation();
  const reduced = useReducedMotion();

  const navigation = useNavigationType();
  useEffect(() => {
    if(navigation !== "POP") window.scrollTo({ top: 0, behavior: "auto" });
  }, [location.pathname,navigation]);

  return (
    <>
      {!reduced && <TopLoadingBar />}
      <motion.div
        key={location.pathname}
        initial={reduced ? false : { opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -4 }}
        transition={{ duration: reduced ? 0 : 0.18, ease: [0.22, 1, 0.36, 1] }}
        className="min-h-screen"
      >
        <Suspense fallback={<PageLoader />}>
          <Routes location={location}>
            <Route element={<RequireSession />}>
              {GitHub && <Route path="/github" element={<GitHub />} />}
              <Route path="/portfolio" element={<Portfolio />} />
              <Route path="/editor/:projectId" element={<Editor />} />
              <Route path="/collaborate" element={<Collaborate />} />
              <Route path="/collaborate/:roomId" element={<CollaborationRoom />} />
              <Route path="/connections" element={<Connections />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/notifications" element={<Notifications />} />
            </Route>
            <Route path="/" element={<Index />} />
            <Route path="/home" element={<MemberHome />} />
            <Route path="/dashboard" element={<Navigate to="/home" replace />} />
            <Route path="/in/:username" element={<UserProfile />} />
            <Route path="/@:username" element={<UserProfile />} />
            <Route path="/projects" element={<Projects />} />
            <Route path="/projects/:projectId" element={<ProjectDetail />} />
            <Route path="/collaborate/join" element={<JoinRoom />} />
            <Route path="/community" element={<Community />} />
            <Route path="/user/:userId" element={<UserProfile />} />
            <Route path="/news" element={<News />} />
            <Route path="/news/:id" element={<NewsArticle />} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/setup-username" element={<UsernameSetup />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/pricing" element={<Pricing />} />
            <Route path="/vibe-code" element={<Navigate to="/collaborate" replace />} />
            <Route path="/about" element={<About />} />
            <Route path="/security" element={<Security />} />
            <Route path="/data-rights" element={<DataRights />} />
            <Route path="/cookies" element={<Cookies />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="/terms" element={<Terms />} />
            <Route path="/snippet/:shortCode" element={<SharedSnippet />} />
            {/* Fallback: catches /@username style URLs since React Router v6 requires
                dynamic params to occupy a whole segment. */}
            <Route path="/:handle" element={<UserProfile />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </motion.div>
    </>
  );
};

const Site = () => {
  const reduced = useReducedMotion();
  return (
    <>
      {!reduced && <AmbientBackground />}
      <NoiseOverlay />
      {!reduced && <SmoothCursor />}
      <ErrorBoundary><AnimatedRoutes /></ErrorBoundary>
    </>
  );
};

const router = createBrowserRouter([{ path: "*", element: <Site /> }]);

const App = () => {


  return (
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem storageKey="tnc-theme">
    <MotionConfig reducedMotion="user">
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <RouterProvider router={router} />
      </TooltipProvider>
    </QueryClientProvider>
    </MotionConfig>
    </ThemeProvider>
  );
};

export default App;
