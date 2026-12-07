import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { toast } from 'sonner';
import {
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Loader2,
  ShieldCheck,
  UserRound,
} from 'lucide-react';

import { Button } from '@client/src/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@client/src/components/ui/dialog';
import { Input } from '@client/src/components/ui/input';
import { Label } from '@client/src/components/ui/label';
import { useAdminLogin, useAdminRecoveryContact, useAdminStatus } from '@client/src/hooks/useAdmin';
import { useIsMobile } from '@client/src/hooks/use-mobile';

const fieldIconClassName =
  'pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground';

const resetSteps = [
  '在服务器上进入网站所在的项目目录。',
  '运行 pnpm run admin:reset，按提示输入两遍新密码（至少 12 个字符）。',
  '重置成功后，该账号所有已登录的后台会话会立即退出，用新密码重新登录即可。',
];

const ResetPasswordHelp: React.FC = () => {
  const { data: contact } = useAdminRecoveryContact();
  const hasContact = Boolean(contact?.hasEmail || contact?.hasPhone);

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          className="h-auto px-2 py-1 text-sm font-normal text-muted-foreground hover:text-primary"
        >
          忘记密码？
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-semibold">
            <KeyRound aria-hidden="true" className="size-4 text-primary" />
            找回登录密码
          </DialogTitle>
          <DialogDescription className="text-sm leading-relaxed">
            {'后台仅有一个管理员账号，不提供自助重置链接。请由站点管理员在服务器上执行下面的步骤重置密码。'}
          </DialogDescription>
        </DialogHeader>

        {hasContact && (
          <div className="rounded-xl border border-border bg-muted/30 p-3">
            <p className="text-xs text-muted-foreground">已绑定的联系方式</p>
            <dl className="mt-2 space-y-1 text-sm text-foreground">
              {contact?.hasEmail && (
                <div className="flex gap-2">
                  <dt className="text-muted-foreground">邮箱</dt>
                  <dd className="font-mono">{contact.email}</dd>
                </div>
              )}
              {contact?.hasPhone && (
                <div className="flex gap-2">
                  <dt className="text-muted-foreground">电话</dt>
                  <dd className="tnum font-mono">{contact.phone}</dd>
                </div>
              )}
            </dl>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              出于安全考虑这里只显示脱敏信息，用于确认这是谁的账号。找回密码仍需站点管理员操作。
            </p>
          </div>
        )}

        <ol className="space-y-3">
          {resetSteps.map((step, index) => (
            <li key={step} className="flex gap-3 text-sm leading-relaxed text-foreground">
              <span className="tnum mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border border-border text-[11px] text-muted-foreground">
                {index + 1}
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ol>

        <div className="min-w-0 rounded-xl border border-border bg-muted/30 p-3">
          <p className="text-xs text-muted-foreground">示例（数据库路径按实际部署填写）</p>
          <pre className="mt-2 whitespace-pre-wrap break-all font-mono text-xs leading-relaxed text-foreground">
            {`cd /srv/photoblock/app
DB_PATH=/srv/photoblock/shared/photoblock.sqlite \\
pnpm run admin:reset`}
          </pre>
        </div>

        <p className="text-xs leading-relaxed text-muted-foreground">
          如果你不是站点管理员，请联系摄影师本人协助重置；重置完成后无需重启服务。
          {!hasContact && ' 管理员登录后台后可在「账号设置」中绑定邮箱和电话，方便以后找回。'}
        </p>

        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="secondary" className="h-10 w-full sm:w-auto">
              我知道了
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

const getErrMsg = (err: unknown): string => {
  if (err instanceof Error && err.message) return err.message;
  if (
    err &&
    typeof err === 'object' &&
    'response' in err &&
    err.response &&
    typeof err.response === 'object'
  ) {
    const data = (err.response as Record<string, unknown>).data as Record<
      string,
      unknown
    >;
    if (data.error && typeof data.error === 'object') {
      const e = data.error as Record<string, unknown>;
      if (typeof e.message === 'string') return e.message;
    }
  }
  return '登录失败，请稍后重试';
};

const AdminLoginPage: React.FC = () => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const loginMutation = useAdminLogin();
  const { data: status } = useAdminStatus();
  const isMobile = useIsMobile();

  const from = (location.state as { from?: string })?.from || '/admin';
  const passwordLogin = new URLSearchParams(location.search).get('mode') === 'password';

  useEffect(() => {
    if (status?.isLoggedIn && !(passwordLogin && status.authMethod === 'access')) {
      navigate(from, { replace: true });
    }
  }, [status, navigate, from, passwordLogin]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      toast.error('请输入用户名和密码');
      return;
    }
    try {
      await loginMutation.mutateAsync({
        username: username.trim(),
        password,
      });
      toast.success('登录成功');
      navigate(from, { replace: true });
    } catch (err) {
      toast.error(getErrMsg(err));
    }
  };

  return (
    <div className="admin-login-screen flex min-h-dvh items-center justify-center bg-background">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-5 sm:p-10">
        <div className="flex flex-col items-center text-center">
          <div className="w-14 h-14 rounded-full border border-border flex items-center justify-center mb-5">
            <ShieldCheck className="h-6 w-6 text-primary" />
          </div>
          <h1 className="font-display text-2xl tracking-wide text-foreground">
            管理后台登录
          </h1>
          <p className="mt-3 text-sm text-muted-foreground leading-relaxed">
            请输入管理员账号和密码
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-8 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="username">用户名</Label>
            <div className="relative">
              <UserRound aria-hidden="true" className={fieldIconClassName} />
              <Input
                id="username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="请输入用户名"
                autoFocus={!isMobile && window.matchMedia('(hover: hover)').matches}
                autoComplete="username"
                autoCapitalize="none"
                className="h-11 pl-9"
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">密码</Label>
            <div className="relative">
              <Lock aria-hidden="true" className={fieldIconClassName} />
              <Input
                id="password"
                type={isPasswordVisible ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="请输入密码"
                className="h-11 pl-9 pr-11 [&::-ms-reveal]:hidden"
                autoComplete="current-password"
                autoCapitalize="none"
                spellCheck={false}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={isPasswordVisible ? '隐藏密码' : '显示密码'}
                aria-controls="password"
                className="absolute inset-y-0 right-0 size-11 text-muted-foreground hover:text-foreground"
                onClick={() => setIsPasswordVisible((visible) => !visible)}
              >
                {isPasswordVisible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
              </Button>
            </div>
          </div>
          <Button
            type="submit"
            className="h-11 w-full"
            disabled={loginMutation.isPending}
          >
            {loginMutation.isPending && (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            )}
            登录
          </Button>
        </form>

        <div className="mt-4 flex justify-center">
          <ResetPasswordHelp />
        </div>
      </div>
    </div>
  );
};

export default AdminLoginPage;
