import { NextResponse } from 'next/server';
import { queryAll, execute } from '@/lib/db';
import { randomUUID } from 'crypto';
import { canonicalPresidentialTicket } from '@/lib/election-vote-validation';
import {
  accrueForElectionVote,
  ELECTION_2027_PRESIDENTIAL_REF_ID,
} from '@/lib/dosr/hook';

export async function GET() {
  try {
    // 1. Get total votes per candidate
    const totalVotes = await queryAll(`
      SELECT candidate_name, party, COUNT(*) as vote_count
      FROM mock_votes_2027
      GROUP BY candidate_name, party
      ORDER BY vote_count DESC
    `);

    // 2. Get regional breakdowns
    const regionalBreakdowns = await queryAll(`
      SELECT voter_region, candidate_name, COUNT(*) as vote_count
      FROM mock_votes_2027
      GROUP BY voter_region, candidate_name
    `);

    return NextResponse.json({ totalVotes, regionalBreakdowns });
  } catch (error: any) {
    console.error('2027 API error:', error);
    return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { candidate_name, party, voter_region, device_hash } = body;

    if (!candidate_name || !party || !voter_region) {
      return NextResponse.json({ error: 'Missing required parameters' }, { status: 400 });
    }
    const ticket = canonicalPresidentialTicket(candidate_name, party);
    if (!ticket) {
      return NextResponse.json({ error: 'That candidate is not on the 2027 presidential list.' }, { status: 400 });
    }

    const id = randomUUID();

    if (device_hash) {
      // Cryptographically enforces 1 device = 1 ballot (upsert on duplicate device_hash)
      await execute(
        `INSERT INTO mock_votes_2027 (id, candidate_name, party, voter_region, device_hash, updated_at)
         VALUES (?, ?, ?, ?, ?, NOW())
         ON CONFLICT (device_hash)
         DO UPDATE SET
           candidate_name = EXCLUDED.candidate_name,
           party = EXCLUDED.party,
           voter_region = EXCLUDED.voter_region,
           updated_at = NOW()`,
        [id, ticket.candidateName, ticket.party, voter_region, device_hash]
      );
    } else {
      await execute(
        `INSERT INTO mock_votes_2027 (id, candidate_name, party, voter_region)
         VALUES (?, ?, ?, ?)`,
        [id, ticket.candidateName, ticket.party, voter_region]
      );
    }

    // Vote & Earn (claim model): a fingerprinted device's vote
    // accrues the 5 DOSR poll_vote pending claim for the
    // presidential race — once per device, however often the vote
    // is cast or changed. Fire-and-log: it never fails or delays
    // the vote; the response only reports whether it accrued.
    const dosrAccrued = await accrueForElectionVote(
      device_hash,
      ELECTION_2027_PRESIDENTIAL_REF_ID,
    );

    return NextResponse.json({
      success: true,
      voteId: id,
      verifiedDevice: Boolean(device_hash),
      dosr_accrued: dosrAccrued,
    });
  } catch (error: any) {
    console.error('Cast mock vote error:', error);
    return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
  }
}
