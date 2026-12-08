import { vi } from 'vitest';

// Keep test output readable: the server logs migrations, sign-ups mode, etc.
vi.spyOn(console, 'log').mockImplementation(() => {});
