import { NextResponse } from 'next/server';
import { castPollVote } from '@/lib/polls/vote-logic';
import { pollVoteStore } from '@/lib/polls/vote-store';
import { earnForPollVote } from '@/lib/dosr/hook';

export async function POST(request: Request) {
  try {
    const { poll_id, anon_id, option_index, device_hash } = await request.json();

    if (!poll_id || !anon_id || typeof option_index !== 'number') {
      return NextResponse.json({ error: 'Invalid data' }, { status: 400 });
    }

    // Votes can be cast and changed. DOSR is earned on the first
    // vote only, and only by fingerprinted ("verified device")
    // users; the earn is fire-and-log and never affects this
    // response beyond reporting whether it credited.
    const result = await castPollVote(
      {
        store: pollVoteStore,
        earn: ({ deviceHash, pollId }) => earnForPollVote(deviceHash, pollId),
      },
      { pollId: poll_id, anonId: anon_id, optionIndex: option_index, deviceHash: device_hash },
    );

    return NextResponse.json({
      success: true,
      vote_status: result.status,
      dosr_earned: result.dosrEarned,
    });
  } catch (error: any) {
    if (error?.message === 'Invalid data') {
      return NextResponse.json({ error: 'Invalid data' }, { status: 400 });
    }
    console.error('Error submitting vote:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
