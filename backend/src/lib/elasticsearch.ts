const elasticsearchUrl = process.env.ELASTICSEARCH_URL?.replace(/\/$/, '');
const indexName = process.env.ELASTICSEARCH_MEDICINES_INDEX || 'medicines-index';

export interface MasterMedicineDocument {
  id: string;
  brand_name: string;
  type: string | null;
  dosage_form: string | null;
  generic_name: string;
  strength: string | null;
  manufacturer: string | null;
  created_at?: string;
}

export function isElasticsearchEnabled() {
  return Boolean(elasticsearchUrl);
}

async function elasticRequest(path: string, init: RequestInit = {}) {
  if (!elasticsearchUrl) {
    throw new Error('Elasticsearch is not configured.');
  }

  const response = await fetch(`${elasticsearchUrl}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Elasticsearch ${response.status}: ${body}`);
  }

  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

export async function ensureMedicinesIndex() {
  if (!isElasticsearchEnabled()) return false;

  try {
    await elasticRequest(`/${indexName}`, { method: 'HEAD' });
    return true;
  } catch {
    await elasticRequest(`/${indexName}`, {
      method: 'PUT',
      body: JSON.stringify({
        mappings: {
          properties: {
            id: { type: 'keyword' },
            brand_name: {
              type: 'text',
              analyzer: 'standard',
              fields: { keyword: { type: 'keyword' } },
            },
            generic_name: {
              type: 'text',
              analyzer: 'standard',
              fields: { keyword: { type: 'keyword' } },
            },
            type: { type: 'keyword' },
            dosage_form: { type: 'keyword' },
            strength: { type: 'text' },
            manufacturer: { type: 'keyword' },
            created_at: { type: 'date' },
          },
        },
      }),
    });
    return true;
  }
}

export async function indexMedicines(documents: MasterMedicineDocument[]) {
  if (!isElasticsearchEnabled() || documents.length === 0) return false;

  await ensureMedicinesIndex();
  const chunkSize = 1000;

  for (let start = 0; start < documents.length; start += chunkSize) {
    const chunk = documents.slice(start, start + chunkSize);
    const body = chunk
      .flatMap((document) => [
        JSON.stringify({ index: { _index: indexName, _id: document.id } }),
        JSON.stringify(document),
      ])
      .join('\n') + '\n';

    await elasticRequest('/_bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-ndjson' },
      body,
    });
  }

  return true;
}

export async function searchMedicines(query: string, limit: number) {
  if (!isElasticsearchEnabled()) return null;

  await ensureMedicinesIndex();
  const response = await elasticRequest(`/${indexName}/_search`, {
    method: 'POST',
    body: JSON.stringify({
      query: {
        multi_match: {
          query,
          fields: ['brand_name^2', 'generic_name'],
          fuzziness: 'AUTO',
          type: 'best_fields',
        },
      },
      size: limit,
      highlight: {
        fields: {
          brand_name: {},
          generic_name: {},
        },
      },
    }),
  });

  return response.hits.hits.map((hit: any) => hit._source as MasterMedicineDocument);
}
