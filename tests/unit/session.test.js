import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { UserService } from '../../js/services/user-service.js';

vi.mock('../../js/template-builder.js', () => ({ notify: vi.fn() }));

const now = 1800000000;
const stored = exp =>
    JSON.stringify({
        username: 'fixture',
        token: 'stub.' + Buffer.from(JSON.stringify({ exp })).toString('base64url') + '.stub',
    });

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(now * 1000);
    vi.stubGlobal('localStorage', { getItem: vi.fn(), removeItem: vi.fn() });
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

test.each([
    '{',
    'null',
    '{"token":"invalid"}',
    '{"username":"fixture","token":"a.b.c"}',
    stored(now),
    stored(now - 1),
    stored('invalid'),
])('discards invalid saved session %#', raw => {
    localStorage.getItem.mockReturnValue(raw);
    const user = new UserService();
    user.loadUser();
    expect(user.isLoggedIn()).toBe(false);
    expect(localStorage.removeItem).toHaveBeenCalledWith('user');
});

test('session expires on schedule and dispatches cleanup once', () => {
    localStorage.getItem.mockReturnValue(stored(now + 60));
    const user = new UserService();
    const logout = vi.fn();
    user.addEventListener('logout', logout);
    user.loadUser();
    expect(user.isLoggedIn()).toBe(true);
    vi.advanceTimersByTime(60000);
    expect(user.session).toBeNull();
    expect(logout).toHaveBeenCalledTimes(1);
    expect(localStorage.removeItem).toHaveBeenCalledWith('user');
});

test('refuses to send session headers to other origins', async () => {
    const user = new UserService();
    user.session = user.readSession(JSON.parse(stored(now + 60)));
    await expect(user.protectedRequest('get', 'https://other.invalid/cart')).rejects.toThrow(
        'Invalid API origin',
    );
});
