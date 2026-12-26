import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../features/auth/AuthContext';
import AuthPage from '../features/auth/pages/AuthPage';
import EmailVerificationPage from '../features/auth/pages/EmailVerificationPage';
import { login, requestAccountVerificationOtp, verifyAccountVerificationOtp } from '../features/auth/api/authApi';
import Layout from './Layout';
import { PrivateRoute } from './PrivateRoute';

jest.mock('react-router-dom', () => {
  const { TextEncoder, TextDecoder } = require('util');
  Object.assign(globalThis, { TextEncoder, TextDecoder });
  // CRA's Jest resolver cannot resolve the React Router DOM package's conditional exports.
  return jest.requireActual('react-router');
}, { virtual: true });
jest.mock('../features/auth/api/authApi', () => ({
  login: jest.fn(),
  requestAccountVerificationOtp: jest.fn(),
  verifyAccountVerificationOtp: jest.fn(),
}));
jest.mock('../features/auth/api/passwordResetApi', () => ({}));
jest.mock('../features/chat/chatApi', () => ({ getAllChatSessions: jest.fn().mockResolvedValue([]) }));

function testToken(verified: boolean) {
  const payload = btoa(JSON.stringify({ sub: 'test@example.invalid', verified, exp: Math.floor(Date.now() / 1000) + 3600 }));
  return `e30.${payload}.test`;
}

function renderRoutes(path: string, state?: object) {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[{ pathname: path, state }]}>
        <Routes>
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/account/verify" element={<EmailVerificationPage />} />
          <Route path="/user/email" element={<h1>Verify account first</h1>} />
          <Route path="/" element={<h1>Sign in first</h1>} />
          <Route element={<PrivateRoute />}>
            <Route path="/chat" element={<Layout><h1>Chat workspace</h1></Layout>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </AuthProvider>
  );
}

beforeEach(() => {
  localStorage.clear();
  jest.clearAllMocks();
});

test.each([true, false])('login routes a verified=%s account appropriately', async verified => {
  (login as jest.Mock).mockResolvedValue({ token: testToken(verified) });
  renderRoutes('/auth');
  fireEvent.change(screen.getByPlaceholderText('Enter your email'), { target: { value: 'test@example.invalid' } });
  fireEvent.change(screen.getByPlaceholderText('Enter your password'), { target: { value: 'test-password' } });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(await screen.findByRole('heading', { name: verified ? 'Chat workspace' : 'Verify account first' })).toBeTruthy();
});

test('email verification opens chat and retains account navigation', async () => {
  localStorage.setItem('token', testToken(false));
  (requestAccountVerificationOtp as jest.Mock).mockResolvedValue(undefined);
  (verifyAccountVerificationOtp as jest.Mock).mockResolvedValue({ token: testToken(true) });
  renderRoutes('/account/verify', { mode: 'VERIFY_EMAIL' });
  fireEvent.change(screen.getByPlaceholderText('000000'), { target: { value: '123456' } });
  fireEvent.click(screen.getByRole('button', { name: 'Verify email' }));
  expect(await screen.findByRole('heading', { name: 'Chat workspace' })).toBeTruthy();
  expect(verifyAccountVerificationOtp).toHaveBeenCalledWith('123456');
  expect(screen.getByRole('link', { name: 'Settings' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'History' })).toBeTruthy();
});

test('direct chat access still rejects an unverified account', async () => {
  localStorage.setItem('token', testToken(false));
  renderRoutes('/chat');
  expect(await screen.findByRole('heading', { name: 'Verify account first' })).toBeTruthy();
});
