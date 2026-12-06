import type { IncomingMessage, ServerResponse } from 'node:http';

export type Handler = (req: Request) => Promise<Response>;

export const json = (data: unknown, status = 200, maxAge = 0) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': maxAge ? `public, s-maxage=${maxAge}, stale-while-revalidate=${maxAge * 3}` : 'no-store' } });

/** Runs a Web-standard GET handler behind a Node (req, res) listener: Vercel's Node launcher and src/server.ts both use it. */
export const toNode = (h: Handler) => async (req: IncomingMessage, res: ServerResponse) => {
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
    const r = await h(new Request(new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`)));
    res.writeHead(r.status, Object.fromEntries(r.headers)).end(Buffer.from(await r.arrayBuffer()));
  } catch (e) {
    console.error(req.url, e);
    res.writeHead(502, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify({ error: (e as Error).message }));
  }
};
