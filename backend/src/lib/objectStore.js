// The five things backups need from an S3-compatible bucket. Requests are
// signed by aws4fetch; nothing here knows what is being stored.
import { AwsClient } from 'aws4fetch';

const tag = (xml, name) => xml.match(new RegExp(`<${name}>([^<]*)</${name}>`))?.[1];

export function openBucket({ endpoint, bucket, region, accessKeyId, secretAccessKey, pathStyle }) {
  const client = new AwsClient({ accessKeyId, secretAccessKey, region, service: 's3', retries: 3 });
  const base = new URL(endpoint);
  if (pathStyle) base.pathname = `/${bucket}/`;
  else base.hostname = `${bucket}.${base.hostname}`;
  const root = base.toString().replace(/\/*$/, '/');

  async function call(path, init = {}) {
    const res = await client.fetch(root + path, { ...init, signal: AbortSignal.timeout(10 * 60_000) });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`Backup storage said ${res.status} ${tag(body, 'Code') || ''} to ${init.method || 'GET'}`.trim());
    }
    return res;
  }

  return {
    // A Blob, so a big file is read from disk as it is sent.
    put: async (key, blob) => {
      await (await call(key, { method: 'PUT', body: blob })).arrayBuffer();
    },
    get: (key) => call(key),
    remove: async (key) => {
      await (await call(key, { method: 'DELETE' })).arrayBuffer();
    },
    /** Every key under a prefix, as a Map of key to size. */
    list: async (prefix) => {
      const found = new Map();
      let token = null;
      do {
        const query = new URLSearchParams({ 'list-type': '2', prefix, ...(token ? { 'continuation-token': token } : {}) });
        const xml = await (await call(`?${query}`)).text();
        for (const [, entry] of xml.matchAll(/<Contents>(.*?)<\/Contents>/gs)) found.set(tag(entry, 'Key'), Number(tag(entry, 'Size')));
        token = tag(xml, 'IsTruncated') === 'true' ? tag(xml, 'NextContinuationToken') : null;
      } while (token);
      return found;
    },
  };
}
