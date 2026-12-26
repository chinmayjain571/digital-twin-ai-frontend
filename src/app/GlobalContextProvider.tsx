import { AuthProvider, useAuth } from "../features/auth/AuthContext";
import { WebSocketProvider } from "../shared/websocket/WebSocketContext";

// Accept children and pass them through all providers
// WebSocketProvider - depends on AuthProvider for user state
const SessionProviders: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  return (
    <WebSocketProvider key={user?.email ?? 'anonymous'}>
      {children}
    </WebSocketProvider>
  );
};

const GlobalContextProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  return (
    <AuthProvider>
      <SessionProviders>{children}</SessionProviders>
    </AuthProvider>
  );
};

export default GlobalContextProvider;
