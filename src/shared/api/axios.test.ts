import api from './axios';
import { resetForgottenPassword } from '../../features/auth/api/passwordResetApi';

test('forgotten password reset preserves its purpose-specific authorization header', async () => {
  const originalAdapter = api.defaults.adapter;
  localStorage.setItem('token', 'signed-in-test-token');
  const adapter = jest.fn(async (config) => ({ config, status: 200, statusText: 'OK', headers: {}, data: 'OK' }));
  api.defaults.adapter = adapter;
  try {
    await resetForgottenPassword('reset-test-token', { newPassword: 'test-password', confirmPassword: 'test-password' });
    expect(adapter.mock.calls[0][0].headers.Authorization).toBe('Bearer reset-test-token');
  } finally {
    localStorage.removeItem('token');
    api.defaults.adapter = originalAdapter;
  }
});
