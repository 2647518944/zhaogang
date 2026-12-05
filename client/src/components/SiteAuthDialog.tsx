import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@client/src/components/ui/dialog';
import { Input } from '@client/src/components/ui/input';
import { Label } from '@client/src/components/ui/label';
import { useSiteAuth, type SiteAuthMode } from '@client/src/hooks/useSiteAuth';
import { cn } from '@client/src/lib/utils';

interface SiteAuthDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 登录 / 注册成功后调用；未提供时默认进入个人中心。 */
  onAuthenticated?: () => void;
}

const MODES: Array<{ key: SiteAuthMode; label: string }> = [
  { key: 'login', label: '登录' },
  { key: 'register', label: '注册' },
];

const SiteAuthDialog: React.FC<SiteAuthDialogProps> = ({
  open,
  onOpenChange,
  onAuthenticated,
}) => {
  const { authenticate } = useSiteAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<SiteAuthMode>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  useEffect(() => {
    if (open) {
      setPassword('');
      setConfirmPassword('');
    }
  }, [open, mode]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const normalizedUsername = username.trim();
    if (!normalizedUsername || !password) {
      toast.error('请输入用户名和密码');
      return;
    }
    if (mode === 'register' && password !== confirmPassword) {
      toast.error('两次输入的密码不一致');
      return;
    }

    try {
      const user = await authenticate.mutateAsync({
        mode,
        username: normalizedUsername,
        password,
      });
      toast.success(
        mode === 'register'
          ? `注册成功，欢迎你，${user.username}`
          : `欢迎回来，${user.username}`,
      );
      onOpenChange(false);
      if (onAuthenticated) {
        onAuthenticated();
      } else {
        navigate('/dashboard');
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : '操作失败，请稍后重试',
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="mobile-form-dialog border-border bg-card text-foreground sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl tracking-[0.08em]">
            {mode === 'login' ? '登录光影集' : '注册新账号'}
          </DialogTitle>
          <DialogDescription className="text-muted-foreground">
            {mode === 'login'
              ? '使用已注册的用户名和密码登录'
              : '用户名 2-24 个字符，密码至少 8 个字符'}
          </DialogDescription>
        </DialogHeader>

        <div className="flex gap-2 border-b border-border">
          {MODES.map((item) => (
            <button
              key={item.key}
              type="button"
              aria-pressed={mode === item.key}
              onClick={() => setMode(item.key)}
              className={cn(
                'min-h-11 border-b-2 px-4 text-sm tracking-[0.14em] transition-colors',
                mode === item.key
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div className="space-y-2">
            <Label htmlFor="site-auth-username">用户名</Label>
            <Input
              id="site-auth-username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="请输入用户名"
              autoComplete="username"
              autoCapitalize="none"
              maxLength={24}
              className="h-11 border-border bg-background/60"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="site-auth-password">密码</Label>
            <Input
              id="site-auth-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder={mode === 'register' ? '至少 8 个字符' : '请输入密码'}
              autoComplete={
                mode === 'register' ? 'new-password' : 'current-password'
              }
              maxLength={64}
              className="h-11 border-border bg-background/60"
            />
          </div>
          {mode === 'register' && (
            <div className="space-y-2">
              <Label htmlFor="site-auth-confirm">确认密码</Label>
              <Input
                id="site-auth-confirm"
                type="password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                placeholder="再次输入密码"
                autoComplete="new-password"
                maxLength={64}
                className="h-11 border-border bg-background/60"
              />
            </div>
          )}
          <button
            type="submit"
            disabled={authenticate.isPending}
            className="h-11 w-full rounded-sm bg-primary text-sm font-semibold tracking-[0.16em] text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60"
          >
            {authenticate.isPending
              ? '正在提交…'
              : mode === 'login'
                ? '登录'
                : '注册并登录'}
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default SiteAuthDialog;
