import biosData from '@/lib/inec-2027/bios.json';

/**
 * Verified candidate biographies, keyed by the stable candidate id.
 *
 * Produced by the research pipeline in ~/workspace/evote-audit/bios-out:
 * a biography is stored ONLY when a Wikipedia article matched the
 * person conservatively (name tokens + Nigeria + state/party/office
 * context in the article text). Candidates without an entry have no
 * verified public biography — their profile says so plainly and shows
 * the confirmed INEC record instead of invented prose.
 */
export interface PersonBio {
  text: string;
  source_url: string;
  wiki_title: string;
}

export interface TicketBios {
  candidate?: PersonBio | null;
  running_mate?: PersonBio | null;
}

const BIOS = biosData as Record<string, TicketBios>;

export function getTicketBios(candidateId: string): TicketBios {
  return BIOS[candidateId] || {};
}
