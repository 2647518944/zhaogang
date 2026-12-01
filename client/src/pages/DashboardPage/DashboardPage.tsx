import React from 'react';
import { Camera, ChevronRight, Circle, LogOut, UserRound } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useSiteAuth } from '@client/src/hooks/useSiteAuth';

const DashboardPage = () => {
  const navigate = useNavigate();
  const { user, logout } = useSiteAuth();

  const handleLogout = () => {
    logout.mutate(undefined, { onSuccess: () => navigate('/') });
  };

  return (
    <div className="bg-[#101010] px-5 pb-10 pt-5 md:px-10 lg:px-12">
      <div className="mx-auto max-w-[110rem]">
        <div className="mb-4 flex items-center gap-2 text-xs tracking-[0.08em] text-muted-foreground">
          <span>个人中心</span>
          <ChevronRight className="size-3.5" />
          <span className="text-foreground/80">账号管理</span>
        </div>

        <div className="min-h-[calc(100vh-11rem)] overflow-hidden rounded-xl border border-white/5 bg-[#181818] p-5 md:p-8">
          <div className="max-w-2xl rounded-xl border border-white/5 bg-white/[0.02] p-6 md:p-8">
            <div className="flex items-center gap-5 border-b border-border/60 pb-6">
              <div className="flex size-16 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Camera className="size-7" strokeWidth={1.4} />
              </div>
              <div className="min-w-0">
                <p className="truncate text-xl font-medium">{user?.username}</p>
                <p className="mt-2 text-xs tracking-[0.12em] text-muted-foreground">
                  光影集注册用户
                </p>
              </div>
            </div>
            <dl className="divide-y divide-border/60 text-sm">
              <div className="flex items-center justify-between gap-5 py-5">
                <dt className="text-muted-foreground">用户名</dt>
                <dd className="truncate">{user?.username}</dd>
              </div>
              <div className="flex items-center justify-between gap-5 py-5">
                <dt className="text-muted-foreground">登录方式</dt>
                <dd>用户名 / 密码</dd>
              </div>
              <div className="flex items-center justify-between gap-5 py-5">
                <dt className="text-muted-foreground">账号状态</dt>
                <dd className="flex items-center gap-2 text-primary">
                  <Circle className="size-2 fill-current" />
                  正常
                </dd>
              </div>
            </dl>
            <button
              type="button"
              onClick={handleLogout}
              disabled={logout.isPending}
              className="mt-8 inline-flex h-10 items-center gap-2 rounded-full border border-border px-5 text-sm text-muted-foreground transition-colors hover:border-primary hover:text-primary disabled:opacity-60"
            >
              <LogOut className="size-4" />
              {logout.isPending ? '正在退出…' : '退出当前账号'}
            </button>
          </div>
        </div>

        <div className="mt-5 flex items-center gap-2 text-xs text-muted-foreground/60">
          <UserRound className="size-3.5" />
          当前账号：{user?.username}
        </div>
      </div>
    </div>
  );
};

export default DashboardPage;
