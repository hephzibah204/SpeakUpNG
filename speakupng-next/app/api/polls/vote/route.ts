import { NextResponse } from 'next/server';
import { castPollVote } from '@/lib/polls/vote-logic';
import { pollVoteStore } from '@/lib/polls/vote-store';
import { accrueForPollVote } from '@/lib/dosr/hook';

export async function POST(request: Request) {
  try {
    const { poll_id, anon_id, option_index, device_hash } = await request.json();

    if (!poll_id || !anon_id || typeof option_index !== 'number') {
      return NextResponse.json({ error: 'Invalid data' }, { status: 400 });
    }

    // Votes can be cast and changed, anonymously, always. Under
    // the claim model a first vote by a fingerprinted user
    // ACCRUES a DOSR pending claim on the device — nothing is
    // credited until a user with an Evote account claims it.
    // The accrual is fire-and-log and never affects this
    // response beyond reporting whether it accrued.
    const result = await castPollVote(
      {
        store: pollVoteStore,
        accrue: ({ deviceHash, pollId }) => accrueForPollVote(deviceHash, pollId),
      },
      { pollId: poll_id, anonId: anon_id, optionIndex: option_index, deviceHash: device_hash },
    );

    return NextResponse.json({
      success: true,
      vote_status: result.status,
      dosr_accrued: result.dosrAccrued,
    });
  } catch (error: any) {
    if (error?.message === 'Invalid data') {
      return NextResponse.json({ error: 'Invalid data' }, { status: 400 });
    }
    console.error('Error submitting vote:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
