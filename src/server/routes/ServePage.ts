import crypto from 'crypto';
import fs from 'fs';
import zlib from 'zlib';
import * as responses from '@/server/server/responses';
import {Handler} from './Handler';
import {Context} from './IHandler';
import {Request} from '@/server/Request';
import {Response} from '@/server/Response';

type Page = {
  plain: Buffer;
  gzip: Buffer;
  etag: string;
};

/**
 * Serves a page that is one self-contained file in assets/, one file per language.
 *
 * `?lang=pl` picks the language. English is used when there is no such file.
 *
 * Such a file is large and nothing in front of the server compresses it, so it is compressed on the
 * first request and kept in memory.
 */
export class ServePage extends Handler {
  public static readonly PROPOSAL: ServePage = new ServePage('assets/proposal.html', new Map([['pl', 'assets/proposal-pl.html']]));
  private readonly pages = new Map<string, Page>();

  private constructor(private readonly file: string, private readonly translations: ReadonlyMap<string, string>) {
    super();
  }

  public override get(req: Request, res: Response, ctx: Context): Promise<void> {
    const page = this.load(this.translations.get(ctx.urlParams.stringOrUndefined('lang') ?? '') ?? this.file);
    if (req.headers['if-none-match'] === page.etag) {
      responses.notModified(res);
      return Promise.resolve();
    }

    const acceptsGzip = String(req.headers['accept-encoding']).split(',').some((encoding) => encoding.trim() === 'gzip');
    const body = acceptsGzip ? page.gzip : page.plain;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('ETag', page.etag);
    res.setHeader('Vary', 'Accept-Encoding');
    if (acceptsGzip) {
      res.setHeader('Content-Encoding', 'gzip');
    }
    res.setHeader('Content-Length', body.length);
    res.end(body);
    return Promise.resolve();
  }

  private load(file: string): Page {
    const loaded = this.pages.get(file);
    if (loaded !== undefined) {
      return loaded;
    }
    const plain = fs.readFileSync(file);
    const page = {
      plain,
      gzip: zlib.gzipSync(plain, {level: zlib.constants.Z_BEST_COMPRESSION}),
      etag: crypto.createHash('md5').update(plain).digest('hex'),
    };
    this.pages.set(file, page);
    return page;
  }
}
