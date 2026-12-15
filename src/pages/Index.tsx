import { Navigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import React from 'react';
import Navigation from '@/components/Navigation';
import Home from '@/pages/Home';
import Footer from '@/components/Footer';

const Index = () => {
  const { user, loading } = useAuth();
  if (loading) return <div role="status" className="min-h-screen grid place-items-center">The Night Club</div>;
  if (user) return <Navigate to="/home" replace />;
  return (
    <div className="min-h-screen bg-transparent flex flex-col">
      <Navigation />
      <div className="flex-1">
        <Home />
      </div>
      <Footer />
    </div>
  );
};

export default Index;
