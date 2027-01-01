import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const userId = req.nextUrl.searchParams.get('userId')?.trim();
  if (!userId) {
    return NextResponse.json({ error: 'Missing userId' }, { status: 400 });
  }

  const apiUrl =
    process.env.INTERNAL_API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    'https://feedguard.onrender.com';

  try {
    const res = await fetch(`${apiUrl}/api/user?userId=${encodeURIComponent(userId)}`, {
      cache: 'no-store',
    });
    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch (err) {
    console.error('[Dashboard /api/user proxy] Error:', err);
    return NextResponse.json({ error: 'Failed to reach backend' }, { status: 502 });
  }
}
