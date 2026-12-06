import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { getApiError } from '../api/client';
import Notice from '../components/Notice';
import Loading from '../components/Loading';

function AuthFrame({ title, subtitle, children }) {
  return <div className="auth-page"><div className="auth-card"><div className="auth-brand"><span className="brand-mark">EE</span><span>estate<span className="brand-accent">ease</span></span></div><div className="auth-heading"><span className="eyebrow eyebrow-dark">WELCOME TO ESTATE EASE</span><h1>{title}</h1><p>{subtitle}</p></div>{children}<div className="auth-trust"><ShieldCheck size={15} /> Your account is protected by secure authentication.</div></div><div className="auth-aside"><div className="auth-aside-content"><span>YOUR NEXT CHAPTER STARTS HERE</span><h2>Find a space<br />that feels like <em>yours.</em></h2><p>Discover properties, connect with trusted people and keep your real estate journey organised.</p></div></div></div>;
}

export function LoginPage() {
  const { login, isAuthenticated, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  if (loading) return <Loading />;
  if (isAuthenticated) return <Navigate to="/dashboard" replace />;

  const handleSubmit = async (event) => {
    event.preventDefault(); setError(''); setBusy(true);
    try {
      await login({ email: form.email.trim(), password: form.password });
      navigate(location.state?.from?.pathname || '/dashboard', { replace: true });
    } catch (err) { setError(getApiError(err)); }
    finally { setBusy(false); }
  };

  return <AuthFrame title="Welcome back" subtitle="Sign in to continue your property journey.">
    <form className="auth-form" onSubmit={handleSubmit}>
      <Notice type="error">{error}</Notice>
      <label className="form-label">Email address<input type="email" autoComplete="email" required placeholder="you@example.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
      <label className="form-label">Password<div className="password-wrap"><input type={showPassword ? 'text' : 'password'} autoComplete="current-password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /><button type="button" onClick={() => setShowPassword((v) => !v)} aria-label="Toggle password visibility">{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>
      <button className="button button-primary auth-submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'} <ArrowRight size={17} /></button>
    </form>
    <p className="auth-switch">New to Estate Ease? <Link to="/register">Create an account</Link></p>
  </AuthFrame>;
}

export function RegisterPage() {
  const { register, isAuthenticated, loading } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', password: '', confirmPassword: '', accountType: 'buyer' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  if (loading) return <Loading />;
  if (isAuthenticated) return <Navigate to="/dashboard" replace />;

  const handleSubmit = async (event) => {
    event.preventDefault(); setError('');
    if (form.password !== form.confirmPassword) { setError('Passwords do not match.'); return; }
    if (form.password.length < 8) { setError('Password must contain at least 8 characters.'); return; }
    setBusy(true);
    try {
      const roles = form.accountType === 'seller' ? ['buyer', 'seller'] : ['buyer'];
      await register({ fullName: form.fullName.trim(), email: form.email.trim(), phone: form.phone.trim(), password: form.password, roles });
      navigate('/dashboard', { replace: true });
    } catch (err) { setError(getApiError(err)); }
    finally { setBusy(false); }
  };

  return <AuthFrame title="Create your account" subtitle="Join the marketplace to save properties and connect with sellers.">
    <form className="auth-form" onSubmit={handleSubmit}>
      <Notice type="error">{error}</Notice>
      <label className="form-label">Full name<input required minLength="2" autoComplete="name" placeholder="Your full name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></label>
      <label className="form-label">Email address<input type="email" required autoComplete="email" placeholder="you@example.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
      <label className="form-label">Phone number<input required autoComplete="tel" placeholder="+251 9…" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
      <label className="form-label">I want to<select value={form.accountType} onChange={(e) => setForm({ ...form, accountType: e.target.value })}><option value="buyer">Find a property</option><option value="seller">Find and list properties</option></select></label>
      <label className="form-label">Password<div className="password-wrap"><input type={showPassword ? 'text' : 'password'} required minLength="8" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /><button type="button" onClick={() => setShowPassword((v) => !v)} aria-label="Toggle password visibility">{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>
      <label className="form-label">Confirm password<input type="password" required autoComplete="new-password" value={form.confirmPassword} onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })} /></label>
      <button className="button button-primary auth-submit" disabled={busy}>{busy ? 'Creating account…' : 'Create account'} <ArrowRight size={17} /></button>
      <p className="auth-legal">By creating an account, you agree to use the marketplace responsibly. Administrator and agent permissions are assigned separately.</p>
    </form>
    <p className="auth-switch">Already registered? <Link to="/login">Sign in</Link></p>
  </AuthFrame>;
}
