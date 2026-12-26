import api from './axios';
import { getAllChatSessions } from '../../features/chat/chatApi';
import { clearPrivateCaches } from './privateCache';

jest.mock('./axios', () => ({ __esModule: true, default: { get: jest.fn() } }));

const get = api.get as jest.Mock;

beforeEach(() => {
  localStorage.clear();
  clearPrivateCaches();
  get.mockReset();
});

test('chat caches are isolated across accounts', async () => {
  localStorage.setItem('token', 'account-a-test-token');
  get.mockResolvedValueOnce({ data: [{ id: 'a-chat' }] });
  expect(await getAllChatSessions('')).toEqual([{ id: 'a-chat' }]);
  expect(await getAllChatSessions('')).toEqual([{ id: 'a-chat' }]);

  localStorage.setItem('token', 'account-b-test-token');
  get.mockResolvedValueOnce({ data: [{ id: 'b-chat' }] });
  expect(await getAllChatSessions('')).toEqual([{ id: 'b-chat' }]);
  expect(get).toHaveBeenCalledTimes(2);
});

test('a pending response from an earlier login cannot enter the new cache', async () => {
  localStorage.setItem('token', 'account-a-test-token');
  let resolveOld: (value: unknown) => void = () => {};
  get.mockReturnValueOnce(new Promise(resolve => { resolveOld = resolve; }));
  const oldRequest = getAllChatSessions('');
  const rejected = expect(oldRequest).rejects.toThrow('Authentication session changed');

  clearPrivateCaches();
  localStorage.setItem('token', 'account-b-test-token');
  get.mockResolvedValueOnce({ data: [{ id: 'b-chat' }] });
  expect(await getAllChatSessions('')).toEqual([{ id: 'b-chat' }]);
  resolveOld({ data: [{ id: 'a-chat' }] });
  await rejected;
  expect(await getAllChatSessions('')).toEqual([{ id: 'b-chat' }]);
  expect(get).toHaveBeenCalledTimes(2);
});

test('logout invalidates the cache even when the same token is restored', async () => {
  localStorage.setItem('token', 'account-a-test-token');
  get.mockResolvedValueOnce({ data: [{ id: 'old' }] });
  await getAllChatSessions('');
  localStorage.removeItem('token');
  clearPrivateCaches();
  localStorage.setItem('token', 'account-a-test-token');
  get.mockResolvedValueOnce({ data: [{ id: 'fresh' }] });
  expect(await getAllChatSessions('')).toEqual([{ id: 'fresh' }]);
  expect(get).toHaveBeenCalledTimes(2);
});
