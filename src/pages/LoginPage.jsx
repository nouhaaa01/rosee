import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { useAuth } from '../context/AuthContext.jsx';
import { useI18n } from '../context/I18nContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { Input } from '../components/ui/Input.jsx';
import { Button } from '../components/ui/Button.jsx';

/**
 * Page de connexion avec validation des champs en temps réel,
 * état de chargement animé et comptes de démonstration.
 */
export function LoginPage() {
  const { login } = useAuth();
  const { t } = useI18n();
  const { reducedMotion } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [authError, setAuthError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    const nextErrors = {};
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      nextErrors.email = t('auth.errorRequired');
    }
    if (!password.trim()) {
      nextErrors.password = t('auth.errorRequired');
    }
    setErrors(nextErrors);
    setAuthError('');

    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    setTimeout(() => {
      const result = login(email, password);
      setSubmitting(false);

      if (!result.success) {
        setAuthError(t('auth.errorInvalid'));
        return;
      }

      const from = location.state?.from?.pathname;
      if (from) {
        navigate(from, { replace: true });
      } else {
        navigate(result.user.role === 'admin' ? '/admin' : '/account', { replace: true });
      }
    }, reducedMotion ? 10 : 240);
  };

  const fillDemo = (role) => {
    if (role === 'admin') {
      setEmail('admin@app.com');
      setPassword('admin123');
    } else {
      setEmail('user@app.com');
      setPassword('user123');
    }
    setErrors({});
    setAuthError('');
  };

  return (
    <main className="pt-32 pb-24 max-w-md mx-auto px-5 sm:px-8">
      <header className="mb-10">
        <h1 className="font-display text-4xl sm:text-5xl tracking-tight">{t('auth.title')}</h1>
        <p className="mt-3 text-sm leading-relaxed" style={{ color: 'var(--color-text-muted)' }}>
          {t('auth.subtitle')}
        </p>
      </header>

      <form onSubmit={handleSubmit} className="flex flex-col gap-6" noValidate>
        <Input
          label={t('auth.email')}
          type="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (errors.email) setErrors((prev) => ({ ...prev, email: '' }));
          }}
          error={errors.email}
          placeholder="user@app.com"
        />

        <Input
          label={t('auth.password')}
          type="password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (errors.password) setErrors((prev) => ({ ...prev, password: '' }));
          }}
          error={errors.password}
          placeholder="••••••••"
        />

        <AnimatePresence mode="wait">
          {authError && (
            <motion.p
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2 }}
              className="text-xs flex items-center gap-1.5"
              style={{ color: 'var(--color-danger)' }}
              role="alert"
            >
              <i className="bi bi-exclamation-circle" aria-hidden="true" />
              <span>{authError}</span>
            </motion.p>
          )}
        </AnimatePresence>

        <Button type="submit" size="lg" loading={submitting} className="w-full mt-2">
          {t('auth.submit')}
        </Button>
      </form>

      <div className="mt-10 pt-6 border-t" style={{ borderColor: 'var(--color-border)' }}>
        <span
          className="text-[11px] uppercase tracking-[0.18em] block mb-3"
          style={{ color: 'var(--color-text-muted)' }}
        >
          {t('auth.demoAccounts')}
        </span>
        <div className="grid grid-cols-2 gap-3">
          <Button variant="secondary" size="sm" onClick={() => fillDemo('user')}>
            {t('auth.fillUser')}
          </Button>
          <Button variant="secondary" size="sm" onClick={() => fillDemo('admin')}>
            {t('auth.fillAdmin')}
          </Button>
        </div>
      </div>
    </main>
  );
}
