import { INEC_2027_PRESIDENTIAL } from "./inec-2027-presidential";
/** A presidential mock vote must name a real INEC-listed ticket.
 * Returns the canonical name/party, or null for invented candidates
 * (which would otherwise pollute results and accrue DOSR). */
export function canonicalPresidentialTicket(candidateName: unknown, party: unknown) {
  if (typeof candidateName !== "string") return null;
  const name = candidateName.trim().toLowerCase();
  const ticket = INEC_2027_PRESIDENTIAL.find(
    (t) => t.candidate_name.toLowerCase() === name,
  );
  if (!ticket) return null;
  if (typeof party === "string" && party.trim()) {
    const p = party.trim().toLowerCase();
    if (p !== ticket.party.toLowerCase() && p !== ticket.party_code.toLowerCase()) return null;
  }
  return { candidateName: ticket.candidate_name, party: ticket.party };
}
