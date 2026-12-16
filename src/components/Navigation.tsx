import React from 'react';
import { Button } from '@/components/ui/button';
import { useNavigate, useLocation } from 'react-router-dom';
import { MobileNav } from '@/components/MobileNav';
import { NotificationBell } from '@/components/NotificationBell';
import { GlobalSearch } from '@/components/GlobalSearch';
import ProfileDropdown from '@/components/ProfileDropdown';
import { useAuth } from '@/hooks/useAuth';
import { getNavItems } from '@/config/navigation';
import { motion } from 'framer-motion';

const Navigation: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();

  const navItems = getNavItems(!!user);

  return (
    <>
      <nav
        aria-label="Main navigation"
        className="sticky top-0 z-50 border-b border-border/30 bg-background/80 backdrop-blur-xl"
      >
        <div className="flex items-center justify-between h-16 w-full">
          <div className="flex items-center gap-1 sm:gap-2 pl-1 sm:pl-3">
            <MobileNav />
            <motion.button
              aria-label="The Night Club"
              type="button"
              className="inline-flex items-center gap-2 whitespace-nowrap text-base min-[370px]:text-lg sm:text-xl md:text-2xl font-bold text-foreground cursor-pointer tracking-tight"
              onClick={() => navigate(user ? '/home' : '/')}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              <img src="/favicon.svg" alt="" className="size-8 sm:size-9" />
              <span className="hidden min-[440px]:inline">The Night Club</span>
            </motion.button>
          </div>

          <div className="flex items-center space-x-0.5 sm:space-x-2 md:space-x-3 pr-1 sm:pr-3">
            <GlobalSearch />
            <div className="hidden lg:block">
              <div className="flex items-baseline space-x-0.5">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const isActive =
                    location.pathname === item.path ||
                    location.pathname.startsWith(item.path + '/');
                  return (
                    <Button
                      aria-label={item.label}
                      aria-current={isActive ? 'page' : undefined}
                      key={item.path}
                      variant={isActive ? 'default' : 'ghost'}
                      size="sm"
                      onClick={() => navigate(item.path)}
                      className="flex items-center gap-1.5 relative"
                    >
                      <Icon className="h-4 w-4" />
                      <span className="hidden xl:inline">{item.label}</span>
                      {isActive && (
                        <motion.div
                          layoutId="nav-indicator"
                          className="absolute -bottom-[1px] left-2 right-2 h-[2px] bg-foreground rounded-full"
                          transition={{
                            type: 'spring',
                            stiffness: 400,
                            damping: 30,
                          }}
                        />
                      )}
                    </Button>
                  );
                })}
              </div>
            </div>
            {user && <NotificationBell key={user.id} />}
            <ProfileDropdown />
          </div>
        </div>
      </nav>
      {user &&
        ['/home', '/news', '/community', '/projects', '/collaborate'].includes(
          location.pathname,
        ) && (
          <>
            <nav
              aria-label="Mobile shortcuts"
              className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 bg-background/95 border-t backdrop-blur-lg lg:hidden pb-[env(safe-area-inset-bottom)]"
            >
              {navItems.slice(0, 5).map(({ path, icon: Icon, label }) => (
                <button
                  key={path}
                  aria-current={location.pathname === path ? 'page' : undefined}
                  onClick={() => navigate(path)}
                  className="tnc-shortcut relative flex flex-col items-center gap-1 py-3 text-[10px] text-muted-foreground aria-[current=page]:text-foreground"
                >
                  <Icon size={18} />
                  {label === 'Collaborate' ? 'Rooms' : label}
                </button>
              ))}
            </nav>
          </>
        )}
    </>
  );
};

export default Navigation;
