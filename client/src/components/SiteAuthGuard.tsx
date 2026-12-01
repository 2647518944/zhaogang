import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useSiteAuth } from '@client/src/hooks/useSiteAuth';

/** 访客个人中心守卫：与 AdminGuard 的管理员鉴权相互独立。 */
const SiteAuthGuard = ({ children }: { children: ReactNode }) => {
  const { user, isLoading } = useSiteAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="flex min-h-[calc(100vh-5rem)] items-center justify-center text-sm text-muted-foreground">
        正在确认登录状态…
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/" replace state={{ from: location.pathname }} />;
  }

  return children;
};

export default SiteAuthGuard;
