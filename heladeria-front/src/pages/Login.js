import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { showAlert } from '../component/DialogHost';
import { useAuth } from '../context/AuthContext';
import { useBranding } from '../context/BrandingContext';
import { brandImageSource, DEFAULT_LOGO_URL } from '../utils/branding';
import ButtonSpinner from '../component/ButtonSpinner';
import useSubmitLock from '../utils/useSubmitLock';
import './Login.css';

export default function Login() {
  const { login } = useAuth();
  const { branding } = useBranding();
  const location = useLocation();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, runLockedSubmit] = useSubmitLock('Ingresando...');

  const handleSubmit = (event) => {
    event.preventDefault();
    return runLockedSubmit(async () => {
      setError('');

      try {
        await login(username, password);
        navigate(location.state?.from?.pathname || '/', { replace: true });
      } catch (requestError) {
        const responseMessage = requestError.response?.data;
        setError(typeof responseMessage === 'string'
          ? responseMessage
          : 'No se pudo iniciar sesión. Revisa tus credenciales o la conexión.');
      }
    });
  };

  const handleForgotPassword = () => {
    showAlert({
      title: 'Recuperar contraseña',
      message: 'Para recuperar tu contraseña, contacta al administrador del sistema.',
      variant: 'info',
      acceptLabel: 'Entendido'
    });
  };

  return (
    <main className="login-page">
      <div className="login-card-wrap">
        <section className="login-card" aria-label="Inicio de sesión">
          <div className="login-avatar">
            <img
              src={brandImageSource(branding.sidebarIcon, DEFAULT_LOGO_URL)}
              alt={`Logo de ${branding.systemName || 'El Sin Rival'}`}
            />
          </div>

          <header className="login-header">
            <p className="login-brand-name">{branding.systemName}</p>
            <h1>Iniciar sesión</h1>
          </header>

          <form onSubmit={handleSubmit} className="login-form" noValidate={false}>
            <label htmlFor="username">Usuario</label>
            <input
              id="username"
              name="username"
              type="text"
              autoComplete="username"
              placeholder="Ingresa tu usuario"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              required
              autoFocus
            />

            <label htmlFor="password">Contraseña</label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="Ingresa tu contraseña"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />

            {error && <p className="login-error" role="alert">{error}</p>}

            <button type="submit" className="login-submit" disabled={isSubmitting} aria-busy={isSubmitting}>
              {isSubmitting && <ButtonSpinner />}
              {isSubmitting ? 'Ingresando...' : 'Entrar'}
            </button>

            <button type="button" className="login-forgot" onClick={handleForgotPassword}>
              ¿Olvidaste tu contraseña?
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
