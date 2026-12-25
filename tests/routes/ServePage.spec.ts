import {expect} from 'chai';
import {ServePage} from '@/server/routes/ServePage';
import {MockResponse} from './HttpMocks';
import {RouteTestScaffolding} from './RouteTestScaffolding';

describe('ServePage', () => {
  let scaffolding: RouteTestScaffolding;
  let res: MockResponse;

  beforeEach(() => {
    scaffolding = new RouteTestScaffolding();
    scaffolding.url = '/proposal';
    res = new MockResponse();
  });

  it('serves the proposal with the details of every card', async () => {
    await scaffolding.get(ServePage.PROPOSAL, res);

    expect(res.headers.get('Content-Type')).eq('text/html; charset=utf-8');
    const data = /<script type="application\/json" id="all-cards">(.*?)<\/script>/s.exec(res.content);
    expect(JSON.parse(data?.[1] ?? '[]')).has.length(208);
  });

  for (const run of [
    {url: '/proposal', expected: 'en'},
    {url: '/proposal?lang=pl', expected: 'pl'},
    {url: '/proposal?lang=xx', expected: 'en'},
  ] as const) {
    it('language of ' + run.url, async () => {
      scaffolding.url = run.url;
      await scaffolding.get(ServePage.PROPOSAL, res);

      expect(/<html lang="(.*?)">/.exec(res.content)?.[1]).eq(run.expected);
    });
  }

  it('compresses the page for a browser that accepts gzip', async () => {
    scaffolding.req.headers['accept-encoding'] = 'gzip, deflate, br';
    await scaffolding.get(ServePage.PROPOSAL, res);

    expect(res.headers.get('Content-Encoding')).eq('gzip');
  });

  it('answers not modified to a browser that already has the page', async () => {
    await scaffolding.get(ServePage.PROPOSAL, res);
    const again = new MockResponse();
    scaffolding.req.headers['if-none-match'] = res.headers.get('ETag') ?? '';
    await scaffolding.get(ServePage.PROPOSAL, again);

    expect(again.statusCode).eq(304);
    expect(again.content).eq('');
  });
});
