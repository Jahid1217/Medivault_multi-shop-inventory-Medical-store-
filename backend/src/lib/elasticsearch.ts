// ============================================================
// Elasticsearch Integration for Medicine Search
// ============================================================
// This module powers the master medicine catalog search.
// When a user types a medicine name in the POS or Inventory
// form, Elasticsearch provides fast fuzzy matching against
// the imported catalog (brand_name, generic_name, etc.).
//
// If Elasticsearch is not configured, the app falls back to
// SQL-based search (handled in the medicine controller).
// ============================================================

const elasticsearchUrl = process.env.ELASTICSEARCH_URL?.replace(/\/$/, '');
const indexName = process.env.ELASTICSEARCH_MEDICINES_INDEX || 'medicines-index';

/** Document schema for the master medicine catalog in Elasticsearch */
export interface MasterMedicineDocument {
  id: string;             // Matches the medicines_master_data.id in PostgreSQL
  brand_name: string;     // Commercial name (e.g., "Panadol")
  type: string | null;    // Category (e.g., "Analgesic")
  dosage_form: string | null; // Form (e.g., "Tablet")
  generic_name: string;   // Generic name (e.g., "Paracetamol")
  strength: string | null; // e.g., "500mg"
  manufacturer: string | null;
  created_at?: string;
}

/** Checks if Elasticsearch is configured and reachable */
export function isElasticsearchEnabled() {
  return Boolean(elasticsearchUrl);
}

/**
 * Generic helper for making requests to the Elasticsearch REST API.
 * Handles error responses and JSON parsing.
 */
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

/**
 * Ensures the Elasticsearch index exists with the correct mapping.
 * Creates the index with field mappings if it doesn't exist.
 * brand_name and generic_name use the 'text' analyzer for full-text
 * search with a 'keyword' sub-field for exact matches and sorting.
 */
export async function ensureMedicinesIndex() {
  if (!isElasticsearchEnabled()) return false;

  try {
    // HEAD request: check if index already exists
    await elasticRequest(`/${indexName}`, { method: 'HEAD' });
    return true;
  } catch {
    // Index doesn't exist — create it with mappings
    await elasticRequest(`/${indexName}`, {
      method: 'PUT',
      body: JSON.stringify({
        mappings: {
          properties: {
            id: { type: 'keyword' },
            brand_name: {
              type: 'text',
              analyzer: 'standard',            // Tokenizes and lowercases for fuzzy matching
              fields: { keyword: { type: 'keyword' } }, // Exact-match sub-field
            },
            generic_name: {
              type: 'text',
              analyzer: 'standard',
              fields: { keyword: { type: 'keyword' } },
            },
            type: { type: 'keyword' },           // Exact match only (category)
            dosage_form: { type: 'keyword' },    // Exact match only
            strength: { type: 'text' },          // Full-text for searching "500mg"
            manufacturer: { type: 'keyword' },   // Exact match only
            created_at: { type: 'date' },
          },
        },
      }),
    });
    return true;
  }
}

/**
 * Bulk-indexes master medicine documents into Elasticsearch.
 * Used after CSV import to make the catalog searchable.
 * Processes in chunks of 1000 to avoid overwhelming the cluster.
 *
 * @param documents - Array of master medicine records to index
 * @returns true if indexing succeeded, false if ES is not configured
 */
export async function indexMedicines(documents: MasterMedicineDocument[]) {
  if (!isElasticsearchEnabled() || documents.length === 0) return false;

  await ensureMedicinesIndex();
  const chunkSize = 1000;

  // Process in chunks to avoid request size limits
  for (let start = 0; start < documents.length; start += chunkSize) {
    const chunk = documents.slice(start, start + chunkSize);
    // Build NDJSON body for Elasticsearch _bulk API:
    // Each line is an action (index) followed by the document source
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

/**
 * Searches the master medicine catalog using Elasticsearch.
 * Uses multi_match with fuzziness to handle typos (e.g., "panadl" → "Panadol").
 * brand_name is boosted (2x) so exact brand matches rank higher.
 *
 * @param query - User's search input (e.g., "panadol 500")
 * @param limit - Maximum results to return (typically 10)
 * @returns Array of matching medicine documents, or null if ES is not configured
 */
export async function searchMedicines(query: string, limit: number) {
  if (!isElasticsearchEnabled()) return null;

  await ensureMedicinesIndex();
  const response = await elasticRequest(`/${indexName}/_search`, {
    method: 'POST',
    body: JSON.stringify({
      query: {
        multi_match: {
          query,
          fields: ['brand_name^2', 'generic_name'],  // brand_name gets 2x relevance boost
          fuzziness: 'AUTO',                           // Allows typos (edit distance auto-calculated)
          type: 'best_fields',                         // Uses the best matching field's score
        },
      },
      size: limit,
      highlight: {
        fields: {
          brand_name: {},   // Returns highlighted matching fragments
          generic_name: {},
        },
      },
    }),
  });

  return response.hits.hits.map((hit: any) => hit._source as MasterMedicineDocument);
}
