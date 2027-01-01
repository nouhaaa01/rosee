import { createContext, useContext, useState } from 'react';

const STORAGE_SESSION_KEY = 'rosee_session';

// Comptes autorisés pour l'authentification locale
const VALID_ACCOUNTS = [
  {
    id: 'usr-admin',
    clientId: null,
    name: 'Hanae Chaib',
    email: 'admin@app.com',
    password: 'admin123',
    role: 'admin',
    city: 'Casablanca',
  },
  {
    id: 'usr-client',
    clientId: 'cli-01',
    name: 'Salma Bennani',
    email: 'user@app.com',
    password: 'user123',
    role: 'user',
    city: 'Casablanca',
  },
];

const AuthContext = createContext(null);

/**
 * Gère la session utilisateur dans localStorage et la validation des identifiants.
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_SESSION_KEY);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  /**
   * Vérifie l'email et le mot de passe puis enregistre la session.
   */
  const login = (email, password) => {
    try {
      const cleanEmail = String(email || '').trim().toLowerCase();
      const cleanPassword = String(password || '').trim();
      const matched = VALID_ACCOUNTS.find(
        (acc) => acc.email === cleanEmail && acc.password === cleanPassword
      );
      if (!matched) {
        return { success: false, message: 'invalid' };
      }
      const sessionUser = {
        id: matched.id,
        clientId: matched.clientId,
        name: matched.name,
        email: matched.email,
        role: matched.role,
        city: matched.city,
      };
      setUser(sessionUser);
      localStorage.setItem(STORAGE_SESSION_KEY, JSON.stringify(sessionUser));
      return { success: true, user: sessionUser };
    } catch (error) {
      console.error('Erreur de connexion:', error);
      return { success: false, message: 'error' };
    }
  };

  /**
   * Met à jour les informations de profil en session (nom, ville).
   */
  const updateProfile = (updates) => {
    if (!user) return;
    const nextUser = { ...user, ...updates };
    setUser(nextUser);
    try {
      localStorage.setItem(STORAGE_SESSION_KEY, JSON.stringify(nextUser));
    } catch {
      // Ignorer
    }
  };

  /**
   * Déconnecte l'utilisateur et supprime la session.
   */
  const logout = () => {
    setUser(null);
    try {
      localStorage.removeItem(STORAGE_SESSION_KEY);
    } catch {
      // Ignorer
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        isAdmin: user?.role === 'admin',
        login,
        logout,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

/** Lit la session partagée et exige que le composant soit sous AuthProvider. */
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth doit être utilisé dans un AuthProvider');
  }
  return ctx;
}
