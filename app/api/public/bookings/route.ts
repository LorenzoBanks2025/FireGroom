import { NextResponse } from 'next/server';
import { and, eq, ne } from 'drizzle-orm';
import crypto from 'node:crypto';
import { db } from '../../../../src/db/index.ts';
import {
  bookings,
  clients,
  dogs,
  notificationLogs,
  services,
  siteSettings,
} from '../../../../src/db/schema.ts';
import { ensureSeeded } from '../../../../src/db/seed.ts';
import {
  buildCalendarSyncLinks,
  calculateMultiDogBookingTotals,
  computeNextRecurrenceDate,
  fitsBeforeClose,
  getZonedNow,
  hoursUntilAppointment,
  isBookableStart,
  renderTemplateString,
  timesOverlap,
} from '../../../../src/lib/booking-logic.ts';
import { clientKey, rateLimit, rateLimitShared } from '../../../../src/lib/rate-limit.ts';
import { sendSms } from '../../../../src/lib/notifications/sms.ts';
import { sendEmail } from '../../../../src/lib/notifications/email.ts';
import { createCheckoutSession, isStripeConfigured } from '../../../../src/lib/payments/stripe.ts';
import { createPaypalCheckout } from '../../../../src/lib/payments/paypal.ts';
import { createCashAppCheckout, isCashAppConfigured } from '../../../../src/lib/payments/cashapp.ts';
import { createAchCheckout } from '../../../../src/lib/payments/ach.ts';
import { newManageToken } from '../../../../src/lib/payments/shared.ts';
import { buildChargePlan } from '../../../../src/lib/payments/plan.ts';
import { verifyCaptcha } from '../../../../src/lib/captcha.ts';
import { computeTax, formatMoney, formatTaxLine } from '../../../../src/lib/tax.ts';
import { discountFor, normalizePromoCode } from '../../../../src/lib/promo.ts';
import { claimPromoUse, findPromo, isNewClientEmail } from '../../../../src/lib/promo-store.ts';
import { getSecret } from '../../../../src/lib/secrets.ts';
import type {
  BookingDogLineItem,
  DogSize,
  MessagingConfig,
  OperatingDay,
  PaymentConfig,
  PaymentGatewayId,
  PaymentTiming,
  RecurrenceCadence,
  ServiceItem,
} from '../../../../src/lib/types.ts';

const RECURRENCE_OPTIONS: RecurrenceCadence[] = [
  'none',
  'weekly',
  'biweekly',
  'every_4_weeks',
  'monthly',
];
const GATEWAY_OPTIONS: PaymentGatewayId[] = [
  'stripe',
  'paypal',
  'venmo',
  'cashapp',
  'authorize_net',
  'ach',
  'pay_at_studio',
];

export const dynamic = 'force-dynamic';

/** Staff-only notes stay in the studio; clients never receive them. */
function withoutStaffNotes<T extends { groomerNotes?: string | null }>(
  booking: T,
): Omit<T, 'groomerNotes'> {
  const { groomerNotes, ...rest } = booking;
  void groomerNotes;
  return rest;
}

export async function GET(req: Request) {
  const limit = rateLimit(`lookup:${clientKey(req)}`, 20, 60_000);
  if (!limit.ok) {
    return NextResponse.json(
      { error: 'Too many requests. Please wait a minute.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } },
    );
  }
  try {
    await ensureSeeded();
    const url = new URL(req.url);
    const code = (url.searchParams.get('code') ?? '').trim().toUpperCase();
    const email = (url.searchParams.get('email') ?? '').trim().toLowerCase();

    if (!code || !email) {
      return NextResponse.json(
        { error: 'Booking code and email are required.' },
        { status: 400 },
      );
    }

    const rows = await db
      .select({
        booking: bookings,
        client: clients,
      })
      .from(bookings)
      .innerJoin(clients, eq(bookings.clientId, clients.id))
      .where(and(eq(bookings.bookingCode, code), eq(clients.email, email)))
      .limit(1);

    if (rows.length === 0) {
      return NextResponse.json(
        { error: 'No appointment found matching that confirmation code and email.' },
        { status: 404 },
      );
    }

    const { booking, client } = rows[0];
    const [settingsRow] = await db.select().from(siteSettings).limit(1);
    const items = booking.items as BookingDogLineItem[];
    const dogNames = items.map((d) => d.dogName).join(', ');
    const calendarLinks = buildCalendarSyncLinks({
      title: `${settingsRow?.businessName ?? 'FireGroom'}: ${dogNames}`,
      description: `Booking ${booking.bookingCode} (${items.map((i) => i.serviceName).join(', ')})`,
      location: settingsRow?.address ?? 'FireGroom Studio',
      date: booking.appointmentDate,
      time: booking.appointmentTime,
      durationMinutes: booking.totalDurationMinutes,
    });

    return NextResponse.json({
      booking: {
        ...withoutStaffNotes(booking),
        clientName: client.fullName,
        clientEmail: client.email,
        clientPhone: client.phone,
      },
      calendarLinks,
    });
  } catch (error) {
    console.error('Lookup booking error:', error);
    return NextResponse.json({ error: 'Unable to look up booking.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  // Six visits per caller, sixty for the studio, so a script with a fresh
  // address on every call cannot fill the calendar.
  const limit = rateLimitShared('book', clientKey(req), 6, 10 * 60_000, 60);
  if (!limit.ok) {
    return NextResponse.json(
      { error: 'Too many booking attempts. Please wait a few minutes.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } },
    );
  }
  try {
    await ensureSeeded();
    const body = (await req.json()) as {
      ownerName?: string;
      ownerEmail?: string;
      ownerPhone?: string;
      smsOptIn?: boolean;
      appointmentDate?: string;
      appointmentTime?: string;
      recurrence?: RecurrenceCadence;
      paymentGateway?: PaymentGatewayId;
      /** Token from the Cloudflare Turnstile widget, when it is switched on. */
      captchaToken?: string;
      promoCode?: string;
      notes?: string;
      dogs?: Array<{
        name: string;
        breed: string;
        size: DogSize;
        weightLbs?: number;
        coatType?: string;
        notes?: string;
        serviceId: number;
        addonIds?: number[];
      }>;
    };

    const ownerName = (body.ownerName ?? '').trim();
    const ownerEmail = (body.ownerEmail ?? '').trim().toLowerCase();
    const ownerPhone = (body.ownerPhone ?? '').trim();
    const appointmentDate = (body.appointmentDate ?? '').trim();
    const appointmentTime = (body.appointmentTime ?? '').trim();
    const recurrence: RecurrenceCadence = body.recurrence ?? 'none';
    const paymentGateway: PaymentGatewayId = body.paymentGateway ?? 'stripe';
    const bookingDogs = body.dogs ?? [];

    // The bot check shuts out scripted bookings. It stays off until the studio
    // saves the Turnstile keys, so the form always works.
    if (!(await verifyCaptcha(body.captchaToken ?? null))) {
      return NextResponse.json(
        { error: 'Please finish the quick bot check and try again.' },
        { status: 400 },
      );
    }

    if (!ownerName || !ownerEmail || !ownerPhone) {
      return NextResponse.json(
        { error: 'Owner name, email, and phone number are required.' },
        { status: 400 },
      );
    }
    if (!appointmentDate || !appointmentTime) {
      return NextResponse.json(
        { error: 'Please select an appointment date and time slot.' },
        { status: 400 },
      );
    }
    if (bookingDogs.length === 0) {
      return NextResponse.json(
        { error: 'Please add at least one dog to your booking.' },
        { status: 400 },
      );
    }
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(appointmentDate) ||
      !/^\d{2}:\d{2}$/.test(appointmentTime)
    ) {
      return NextResponse.json(
        { error: 'Please provide a valid appointment date and time.' },
        { status: 400 },
      );
    }
    if (!RECURRENCE_OPTIONS.includes(recurrence)) {
      return NextResponse.json({ error: 'Unknown recurring schedule.' }, { status: 400 });
    }
    if (!GATEWAY_OPTIONS.includes(paymentGateway)) {
      return NextResponse.json({ error: 'Unknown payment gateway.' }, { status: 400 });
    }
    for (const d of bookingDogs) {
      if (!d.name?.trim() || !d.breed?.trim() || !d.serviceId) {
        return NextResponse.json(
          { error: 'Every dog must include a name, breed, and grooming package.' },
          { status: 400 },
        );
      }
    }

    const catalogRows = (await db.select().from(services)) as unknown as ServiceItem[];
    let calc: ReturnType<typeof calculateMultiDogBookingTotals>;
    try {
      calc = calculateMultiDogBookingTotals(
        bookingDogs.map((d) => ({
          size: d.size || 'medium',
          serviceId: Number(d.serviceId),
          addonIds: (d.addonIds ?? []).map(Number),
        })),
        catalogRows,
      );
    } catch {
      return NextResponse.json(
        { error: 'One of the selected grooming packages is no longer available.' },
        { status: 400 },
      );
    }

    const [settingsRow] = await db.select().from(siteSettings).limit(1);

    // A promo code comes off the visit before tax, so the studio never charges
    // tax on money the client does not pay. A bad code stops the booking with
    // a reason, because silently dropping it would mislead the client.
    let promo: Awaited<ReturnType<typeof findPromo>> = null;
    let promoDiscountCents = 0;
    const typedPromo = normalizePromoCode(body.promoCode);
    if (typedPromo) {
      promo = await findPromo(typedPromo);
      const check = discountFor({
        promo,
        totalCents: calc.finalTotalCents,
        isNewClient: await isNewClientEmail(ownerEmail),
      });
      if (!check.ok) {
        return NextResponse.json({ error: check.reason }, { status: 400 });
      }
      promoDiscountCents = check.discountCents;
    }
    const discountedTotalCents = Math.max(0, calc.finalTotalCents - promoDiscountCents);

    // Tax follows one rule: the visit total is always what the client pays.
    // Tax is either a part of that total or an amount added on top of it.
    const taxBreakdown = computeTax({
      totalCents: discountedTotalCents,
      config: settingsRow?.taxConfig,
    });

    // Only the methods this studio turned on are accepted.
    const paymentCfg = settingsRow?.paymentConfig as PaymentConfig | undefined;
    const enabledGateways = new Set(
      Object.entries(paymentCfg?.gateways ?? {})
        .filter(([, cfg]) => Boolean(cfg?.enabled))
        .map(([id]) => id),
    );
    if (paymentGateway !== 'pay_at_studio' && !enabledGateways.has(paymentGateway)) {
      return NextResponse.json(
        { error: 'That payment method is not available. Please choose another one.' },
        { status: 400 },
      );
    }
    // One money rule for the whole app: the studio picks the timing, and the
    // gateway decides if it can hold money until pickup.
    const plan = buildChargePlan({
      gateway: paymentGateway,
      timing: (paymentCfg?.paymentTiming ?? 'pay_now') as PaymentTiming,
      depositPercent: Number(paymentCfg?.depositPercent ?? 0),
      totalCents: taxBreakdown.totalCents,
      currency: settingsRow?.currency ?? 'USD',
    });
    const depositPercent = plan.depositPercent;
    const chargeCents = plan.amountCents;
    const paymentKind: 'full' | 'deposit' = plan.mode === 'deposit' ? 'deposit' : 'full';

    // A method with no charge at booking needs no keys. Any other method needs
    // its keys before the booking is written, so the studio never holds a
    // booking it cannot collect.
    const gatewayReady: Record<string, boolean> = { pay_at_studio: true };
    if (plan.mode !== 'none' && paymentGateway === 'stripe') {
      gatewayReady.stripe = await isStripeConfigured();
    }
    if (plan.mode !== 'none' && (paymentGateway === 'paypal' || paymentGateway === 'venmo')) {
      const [paypalId, paypalSecret] = await Promise.all([
        getSecret('PAYPAL_CLIENT_ID'),
        getSecret('PAYPAL_CLIENT_SECRET'),
      ]);
      gatewayReady.paypal = Boolean(paypalId && paypalSecret);
      gatewayReady.venmo = gatewayReady.paypal;
    }
    if (plan.mode !== 'none' && paymentGateway === 'authorize_net') {
      const [loginId, transactionKey] = await Promise.all([
        getSecret('AUTHORIZE_NET_API_LOGIN_ID'),
        getSecret('AUTHORIZE_NET_TRANSACTION_KEY'),
      ]);
      gatewayReady.authorize_net = Boolean(loginId && transactionKey);
    }
    if (plan.mode !== 'none' && paymentGateway === 'cashapp') {
      gatewayReady.cashapp = await isCashAppConfigured();
    }
    if (plan.mode !== 'none' && paymentGateway === 'ach') {
      gatewayReady.ach = Boolean(await getSecret('GOCARDLESS_ACCESS_TOKEN'));
    }
    if (plan.mode !== 'none' && gatewayReady[paymentGateway] === false) {
      return NextResponse.json(
        {
          error:
            'That payment method is not ready yet. Please choose another one or call the studio.',
        },
        { status: 503 },
      );
    }
    const now = getZonedNow(settingsRow?.timezone ?? 'UTC');
    const hoursAhead = hoursUntilAppointment(appointmentDate, appointmentTime, now);
    if (hoursAhead < 0) {
      return NextResponse.json(
        { error: 'That date and time has already passed. Please pick a new slot.' },
        { status: 400 },
      );
    }
    const operatingHours = (settingsRow?.operatingHours ?? []) as OperatingDay[];
    if (
      !isBookableStart(
        appointmentDate,
        appointmentTime,
        operatingHours,
        settingsRow?.slotIntervalMinutes ?? 60,
      )
    ) {
      return NextResponse.json(
        { error: 'The studio is closed at that time. Please pick another slot.' },
        { status: 400 },
      );
    }
    if (!fitsBeforeClose(appointmentDate, appointmentTime, calc.totalDurationMinutes, operatingHours)) {
      return NextResponse.json(
        { error: 'That visit would run past closing time. Please pick an earlier slot.' },
        { status: 400 },
      );
    }

    // The studio can only groom one household at a time.
    const sameDay = await db
      .select({
        appointmentTime: bookings.appointmentTime,
        totalDurationMinutes: bookings.totalDurationMinutes,
      })
      .from(bookings)
      .where(
        and(
          eq(bookings.appointmentDate, appointmentDate),
          ne(bookings.status, 'cancelled'),
        ),
      );
    const clashes = sameDay.some((b) =>
      timesOverlap(
        appointmentTime,
        calc.totalDurationMinutes,
        b.appointmentTime,
        b.totalDurationMinutes,
      ),
    );
    if (clashes) {
      return NextResponse.json(
        { error: 'That start time is no longer open. Please pick another slot.' },
        { status: 409 },
      );
    }

    // Upsert client
    const [client] = await db
      .insert(clients)
      .values({
        fullName: ownerName,
        email: ownerEmail,
        phone: ownerPhone,
        smsOptIn: body.smsOptIn ?? true,
      })
      .onConflictDoUpdate({
        target: clients.email,
        set: {
          fullName: ownerName,
          phone: ownerPhone,
          smsOptIn: body.smsOptIn ?? true,
        },
      })
      .returning();

    const byId = new Map(catalogRows.map((s) => [s.id, s]));
    const lineItems: BookingDogLineItem[] = [];

    for (let i = 0; i < bookingDogs.length; i++) {
      const d = bookingDogs[i];
      const dogName = d.name.trim();
      const dogValues = {
        name: dogName,
        breed: d.breed.trim(),
        size: d.size || 'medium',
        weightLbs: Number(d.weightLbs) || 25,
        coatType: d.coatType?.trim() || 'Double Coat',
        notes: d.notes?.trim() || '',
      };

      // A returning client keeps one record per dog instead of a new copy.
      const clientDogs = await db
        .select()
        .from(dogs)
        .where(eq(dogs.clientId, client.id));
      const knownDog = clientDogs.find(
        (row) => row.name.trim().toLowerCase() === dogName.toLowerCase(),
      );
      const [savedDog] = knownDog
        ? await db.update(dogs).set(dogValues).where(eq(dogs.id, knownDog.id)).returning()
        : await db
            .insert(dogs)
            .values({ clientId: client.id, vaccinated: true, ...dogValues })
            .returning();

      const mainSvc = byId.get(Number(d.serviceId))!;
      const addonIds = (d.addonIds ?? []).map(Number);
      const addons = addonIds
        .map((aid) => byId.get(aid))
        .filter((a): a is ServiceItem => Boolean(a));

      lineItems.push({
        dogId: savedDog.id,
        dogName: savedDog.name,
        breed: savedDog.breed,
        size: (savedDog.size as DogSize) || 'medium',
        weightLbs: savedDog.weightLbs,
        coatType: savedDog.coatType,
        notes: savedDog.notes,
        serviceId: mainSvc.id,
        serviceName: mainSvc.name,
        addonIds,
        addonNames: addons.map((a) => a.name),
        durationMinutes:
          mainSvc.durationMinutes +
          addons.reduce((sum, a) => sum + a.durationMinutes, 0),
        subtotalCents: calc.lineSubtotals[i],
      });
    }

    const nextOccurrenceDate = computeNextRecurrenceDate(appointmentDate, recurrence);
    const messaging = settingsRow?.messagingConfig as MessagingConfig | undefined;
    const smsEnabled = Boolean(messaging?.sendSmsOnBookingConfirm && client.smsOptIn);
    const emailEnabled = Boolean(messaging?.sendEmailOnBookingConfirm);
    const manageBase = (process.env['APP_URL'] ?? new URL(req.url).origin).replace(/\/+$/, '');

    // Retry when the random code is already taken.
    let bookingCode = '';
    let manageToken = '';
    let createdBooking: typeof bookings.$inferSelect | undefined;
    for (let attempt = 0; attempt < 5; attempt += 1) {
              bookingCode = `FG-${crypto.randomInt(2000, 9999)}`;
        manageToken = newManageToken();
      try {
        [createdBooking] = await db
          .insert(bookings)
          .values({
        bookingCode,
        clientId: client.id,
        appointmentDate,
        appointmentTime,
        totalDurationMinutes: calc.totalDurationMinutes,
        status: 'confirmed',
        recurrence,
        nextOccurrenceDate,
        paymentGateway,
        paymentStatus: 'pending',
        totalCents: taxBreakdown.totalCents,
        taxCents: taxBreakdown.taxCents,
        promoCode: promo?.code ?? '',
        discountCents: promoDiscountCents,
        // The private key for the client cancel or move link.
        manageToken,
        items: lineItems,
        notes: (body.notes ?? '').trim(),
        groomerNotes: '',
        reminderSent: false,
        smsConfirmationSent: false,
          })
          .returning();
        break;
      } catch (error) {
        const code = (error as { code?: string }).code;
        if (code === '23505' && attempt < 4) continue;
        throw error;
      }
    }
    if (!createdBooking) {
      throw new Error('Could not allocate a booking code.');
    }

    // One use per booking. The guarded update makes two clients who press
    // Confirm at the same moment safe: only the use that fits the limit wins.
    if (promo) {
      const claimed = await claimPromoUse(promo.id, promo.maxUses);
      if (!claimed) {
        await db
          .update(bookings)
          .set({ status: 'cancelled', updatedAt: new Date() })
          .where(eq(bookings.id, createdBooking.id));
        return NextResponse.json(
          { error: 'That code ran out while you were booking. Please try again without it.' },
          { status: 409 },
        );
      }
    }

    const manageUrl = `${manageBase}/booking/manage?t=${encodeURIComponent(manageToken)}`;

    const dogNames = lineItems.map((l) => l.dogName).join(' & ');
    const templateVars = {
      dogs: dogNames,
      date: appointmentDate,
      time: appointmentTime,
      code: bookingCode,
    };

    // Real confirmations. The logged status comes from the provider response.
    let smsSent = false;
    let emailSent = false;

    if (smsEnabled && messaging) {
      const preview = renderTemplateString(messaging.confirmSmsTemplate, templateVars);
      const result = await sendSms({ to: client.phone, body: preview });
      smsSent = result.status === 'sent';
      await db.insert(notificationLogs).values({
        bookingId: createdBooking.id,
        channel: 'sms',
        type: 'booking_confirmation',
        recipient: client.phone,
        subjectOrPreview: preview,
        status: result.status,
      });
    }
    if (emailEnabled && messaging) {
      const subject = renderTemplateString(messaging.confirmEmailSubject, templateVars);
      const currency = settingsRow?.currency ?? 'USD';
      const taxLine = formatTaxLine(taxBreakdown, currency);
      const text = [
        `Your ${lineItems.map((i) => `${i.dogName} (${i.serviceName})`).join(', ')} appointment is booked.`,
        `Date: ${appointmentDate} at ${appointmentTime}`,
        `Booking code: ${bookingCode}`,
        '',
        `Visit total: ${formatMoney(taxBreakdown.totalCents, currency)}`,
        ...(taxBreakdown.taxCents > 0 && taxLine
          ? [
              taxBreakdown.pricesIncludeTax
                ? `${taxLine} is included in the total.`
                : `${taxLine} is added to the total.`,
            ]
          : []),
        '',
        `Change or cancel this visit: ${manageUrl}`,
        '',
        `See you soon, ${settingsRow?.businessName ?? 'FireGroom'}`,
      ].join('\n');
      const result = await sendEmail({
        to: client.email,
        subject,
        text,
        fromName: settingsRow?.businessName ?? 'FireGroom',
      });
      emailSent = result.status === 'sent';
      await db.insert(notificationLogs).values({
        bookingId: createdBooking.id,
        channel: 'email',
        type: 'booking_confirmation',
        recipient: client.email,
        subjectOrPreview: subject,
        status: result.status,
      });
    }
    if (smsSent || emailSent) {
      await db
        .update(bookings)
        .set({ smsConfirmationSent: smsSent, emailConfirmationSent: emailSent })
        .where(eq(bookings.id, createdBooking.id));
    }

    // Hosted checkouts. The client pays on the provider page and the booking
    // turns paid, or holds the money, when the provider confirms it.
    let checkoutUrl: string | null = null;
    const gatewayMode = paymentCfg?.gateways?.[paymentGateway]?.mode ?? 'live';
    const sandbox = gatewayMode === 'sandbox';
    const origin = new URL(req.url).origin;
    const gatewayRequest = {
      bookingCode,
      amountCents: chargeCents,
      currency: settingsRow?.currency ?? 'USD',
      description: `${lineItems.map((i) => i.serviceName).join(' + ')} for ${dogNames}`,
      customerEmail: client.email,
      origin,
      sandbox,
      authorizeOnly: plan.mode === 'authorize',
    };

    if (plan.mode === 'none') {
      // Nothing is charged now. The studio takes the money at pickup.
      checkoutUrl = null;
    } else if (paymentGateway === 'paypal' || paymentGateway === 'venmo') {
      checkoutUrl = await createPaypalCheckout(gatewayRequest);
    } else if (paymentGateway === 'authorize_net') {
      // The hosted form token lives for 15 minutes, so it is made on click.
      checkoutUrl = `${origin}/api/payments/authorize-net/start?code=${encodeURIComponent(bookingCode)}&amount=${chargeCents}${sandbox ? '&sandbox=1' : ''}${plan.mode === 'authorize' ? '&auth=1' : ''}`;
    } else if (paymentGateway === 'cashapp') {
      checkoutUrl = await createCashAppCheckout(gatewayRequest);
    } else if (paymentGateway === 'ach') {
      checkoutUrl = await createAchCheckout(gatewayRequest);
    }

    if (paymentGateway === 'stripe' && plan.mode !== 'none') {
      const session = await createCheckoutSession({
        bookingId: createdBooking.id,
        bookingCode,
        amountCents: chargeCents,
        paymentKind,
        authorizeOnly: plan.mode === 'authorize',
        currency: settingsRow?.currency ?? 'USD',
        description:
          plan.mode === 'deposit'
            ? `${depositPercent}% deposit for ${lineItems.map((i) => i.serviceName).join(' + ')}`
            : `${lineItems.map((i) => i.serviceName).join(' + ')} for ${dogNames}`,
        customerEmail: client.email,
        origin: new URL(req.url).origin,
      });
      if (!session) {
        return NextResponse.json(
          {
            error:
              'The card payment could not start. Please choose another payment method or call the studio.',
          },
          { status: 502 },
        );
      }
      checkoutUrl = session.url;
    }

    if (plan.mode !== 'none' && paymentGateway !== 'pay_at_studio' && !checkoutUrl) {
      // Free the slot instead of holding a booking that can never be paid.
      await db
        .update(bookings)
        .set({ status: 'cancelled', updatedAt: new Date() })
        .where(eq(bookings.id, createdBooking.id));
      return NextResponse.json(
        {
          error:
            'The payment page could not open. Please try again, choose another payment method, or call the studio.',
        },
        { status: 502 },
      );
    }

    const calendarLinks = buildCalendarSyncLinks({
      title: `${settingsRow?.businessName ?? 'FireGroom'}: ${dogNames}`,
      description: `Booking ${createdBooking.bookingCode} — ${lineItems.map((i) => `${i.dogName} (${i.serviceName})`).join(', ')}`,
      location: settingsRow?.address ?? 'FireGroom Studio',
      date: appointmentDate,
      time: appointmentTime,
      durationMinutes: calc.totalDurationMinutes,
    });

    return NextResponse.json(
      {
        booking: {
          ...createdBooking,
          clientName: client.fullName,
          clientEmail: client.email,
          clientPhone: client.phone,
        },
        pricingBreakdown: {
          ...calc,
          promoCode: promo?.code ?? '',
          discountCents: promoDiscountCents,
          taxCents: taxBreakdown.taxCents,
          finalTotalCents: taxBreakdown.totalCents,
        },
        taxBreakdown,
        calendarLinks,
        checkoutUrl,
        manageUrl,
        paymentPlan: {
          ...plan,
          chargeCents: plan.amountCents,
          paymentKind: plan.mode,
        },
        notificationsDispatched: {
          sms: smsSent,
          email: emailSent,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    console.error('Create booking error:', error);
    return NextResponse.json(
      { error: 'Could not complete your booking. Please verify your entries.' },
      { status: 500 },
    );
  }
}

export async function PATCH(req: Request) {
  const limit = rateLimit(`manage:${clientKey(req)}`, 10, 60_000);
  if (!limit.ok) {
    return NextResponse.json(
      { error: 'Too many requests. Please wait a minute.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } },
    );
  }
  try {
    await ensureSeeded();
    const body = (await req.json()) as {
      bookingCode?: string;
      email?: string;
      action?: 'reschedule' | 'cancel';
      appointmentDate?: string;
      appointmentTime?: string;
    };

    const code = (body.bookingCode ?? '').trim().toUpperCase();
    const email = (body.email ?? '').trim().toLowerCase();

    if (!code || !email || !body.action) {
      return NextResponse.json(
        { error: 'Booking code, email, and action are required.' },
        { status: 400 },
      );
    }

    const rows = await db
      .select({ booking: bookings, client: clients })
      .from(bookings)
      .innerJoin(clients, eq(bookings.clientId, clients.id))
      .where(and(eq(bookings.bookingCode, code), eq(clients.email, email)))
      .limit(1);

    if (rows.length === 0) {
      return NextResponse.json(
        { error: 'No booking found matching that code and email.' },
        { status: 404 },
      );
    }

    const { booking, client } = rows[0];

    if (booking.status === 'cancelled') {
      return NextResponse.json(
        { error: 'This booking is already cancelled.' },
        { status: 409 },
      );
    }

    const [changeSettings] = await db.select().from(siteSettings).limit(1);
    const zonedNow = getZonedNow(changeSettings?.timezone ?? 'UTC');
    const windowHours = changeSettings?.cancellationWindowHours ?? 0;
    const hoursLeft = hoursUntilAppointment(
      booking.appointmentDate,
      booking.appointmentTime,
      zonedNow,
    );
    if (hoursLeft < 0) {
      return NextResponse.json(
        { error: 'This appointment has already passed. Please call the studio.' },
        { status: 400 },
      );
    }
    if (hoursLeft < windowHours) {
      return NextResponse.json(
        {
          error: `Online changes close ${windowHours} hours before the appointment. Please call the studio.`,
        },
        { status: 400 },
      );
    }

    if (body.action === 'cancel') {
      const [updated] = await db
        .update(bookings)
        .set({ status: 'cancelled', updatedAt: new Date() })
        .where(eq(bookings.id, booking.id))
        .returning();

      const cancelMessage = `Booking ${booking.bookingCode} has been cancelled as requested.`;
      const cancelResult = await sendSms({ to: client.phone, body: cancelMessage });
      await db.insert(notificationLogs).values({
        bookingId: booking.id,
        channel: 'sms',
        type: 'cancellation',
        recipient: client.phone,
        subjectOrPreview: cancelMessage,
        status: cancelResult.status,
      });

      return NextResponse.json({
        booking: {
          ...withoutStaffNotes(updated),
          clientName: client.fullName,
          clientEmail: client.email,
          clientPhone: client.phone,
        },
      });
    }

    if (body.action === 'reschedule') {
      const newDate = (body.appointmentDate ?? '').trim();
      const newTime = (body.appointmentTime ?? '').trim();
      if (!newDate || !newTime) {
        return NextResponse.json(
          { error: 'Please select a new date and time.' },
          { status: 400 },
        );
      }
      if (hoursUntilAppointment(newDate, newTime, zonedNow) < 0) {
        return NextResponse.json(
          { error: 'The new date and time has already passed.' },
          { status: 400 },
        );
      }
      const changeHours = (changeSettings?.operatingHours ?? []) as OperatingDay[];
      if (
        !isBookableStart(
          newDate,
          newTime,
          changeHours,
          changeSettings?.slotIntervalMinutes ?? 60,
        )
      ) {
        return NextResponse.json(
          { error: 'The studio is closed at that time. Please pick another slot.' },
          { status: 400 },
        );
      }
      if (!fitsBeforeClose(newDate, newTime, booking.totalDurationMinutes, changeHours)) {
        return NextResponse.json(
          { error: 'That visit would run past closing time. Please pick an earlier slot.' },
          { status: 400 },
        );
      }

      const sameDay = await db
        .select({
          appointmentTime: bookings.appointmentTime,
          totalDurationMinutes: bookings.totalDurationMinutes,
        })
        .from(bookings)
        .where(
          and(
            eq(bookings.appointmentDate, newDate),
            ne(bookings.status, 'cancelled'),
            ne(bookings.id, booking.id),
          ),
        );
      const clash = sameDay.some((b) =>
        timesOverlap(
          newTime,
          booking.totalDurationMinutes,
          b.appointmentTime,
          b.totalDurationMinutes,
        ),
      );
      if (clash) {
        return NextResponse.json(
          { error: 'That start time is no longer open. Please pick another slot.' },
          { status: 409 },
        );
      }

      const nextOccurrenceDate = computeNextRecurrenceDate(
        newDate,
        booking.recurrence as RecurrenceCadence,
      );

      const [updated] = await db
        .update(bookings)
        .set({
          appointmentDate: newDate,
          appointmentTime: newTime,
          nextOccurrenceDate,
          status: 'rescheduled',
          updatedAt: new Date(),
        })
        .where(eq(bookings.id, booking.id))
        .returning();

      const movedMessage = `Booking ${booking.bookingCode} rescheduled to ${newDate} at ${newTime}.`;
      const movedResult = await sendSms({ to: client.phone, body: movedMessage });
      await db.insert(notificationLogs).values({
        bookingId: booking.id,
        channel: 'sms',
        type: 'reschedule',
        recipient: client.phone,
        subjectOrPreview: movedMessage,
        status: movedResult.status,
      });

      return NextResponse.json({
        booking: {
          ...withoutStaffNotes(updated),
          clientName: client.fullName,
          clientEmail: client.email,
          clientPhone: client.phone,
        },
      });
    }

    return NextResponse.json({ error: 'Invalid action.' }, { status: 400 });
  } catch (error) {
    console.error('Update booking error:', error);
    return NextResponse.json(
      { error: 'Unable to update booking.' },
      { status: 500 },
    );
  }
}
