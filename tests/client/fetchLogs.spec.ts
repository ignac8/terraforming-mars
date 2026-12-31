import {expect} from 'chai';
import {afterEach, vi} from 'vitest';
import {fetchLogs} from '@/client/utils/fetchLogs';
import {PlayerViewModel, ViewModel} from '@/common/models/PlayerModel';

describe('fetchLogs', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.history.replaceState({}, '', '/');
  });

  // Runs fetchLogs for a view at `search` and returns the URL it requested.
  async function requestedUrl(search: string, view: Partial<PlayerViewModel>): Promise<string> {
    window.history.replaceState({}, '', '/judge' + search);
    const fetchStub = vi.fn(async () => ({ok: true, status: 200, json: async () => ({from: 0, messages: [], cursor: undefined})}) as unknown as Response);
    vi.stubGlobal('fetch', fetchStub);
    await fetchLogs({id: 'j1', ...view} as ViewModel, {lines: 7, timestamp: 1000, view: 'end.3'});
    return (fetchStub.mock.calls[0] as unknown as Array<string>)[0];
  }

  it('forwards the serverId of the address bar', async () => {
    const url = await requestedUrl('?id=j1&serverId=a%26b', {});

    expect(new URL(url, 'http://x').searchParams.get('serverId')).eq('a&b');
  });

  it('sends no serverId when the address bar has none', async () => {
    const url = await requestedUrl('?id=j1', {});

    expect(url).does.not.include('serverId');
  });

  it('asks for the lines after the cursor, and says what it may see of those before', async () => {
    const params = new URL(await requestedUrl('?id=j1', {}), 'http://x').searchParams;

    expect([params.get('from'), params.get('last'), params.get('view')]).deep.eq(['7', '1000', 'end.3']);
  });

  it('still sends the seat password', async () => {
    const url = await requestedUrl('?id=j1&serverId=1', {password: 'abc'});

    expect(new URL(url, 'http://x').searchParams.get('password')).eq('abc');
  });
});
