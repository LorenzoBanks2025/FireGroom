import { NextResponse } from 'next/server';
import { getAdminBranding } from '../../../../src/lib/public-data.ts';

export const dynamic = 'force-dynamic';

/** Public brand details for the admin sign-in screen. No secrets here. */
export async function GET() {
  try {
    const { branding, businessName, logoUrl } = await getAdminBranding();
    return NextResponse.json(
      { branding, businessName, logoUrl },
      { headers: { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=300' } },
    );
  } catch (error) {
    console.error('Branding API error:', error);
    return NextResponse.json({ error: 'Failed to load branding.' }, { status: 500 });
  }
}
