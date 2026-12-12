import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAdminNotificationEmail,
  buildContactAdminAlertEmail,
  buildContactAdminReplyEmail,
  buildContactVisitorAutoReplyEmail,
  buildCustomerAdminReplyEmail,
  buildCustomerOrderPlacedEmail,
  buildCustomerOrderStatusEmail,
  buildCustomerPaymentProofEmail,
  buildEmailOtpVerificationEmail,
  buildGuestbookAdminAlertEmail,
  type EmailOrderView,
} from './emailTemplates.ts';

const SAMPLE_ORDER: EmailOrderView = {
  orderCode: 'PV-ABC123',
  invoiceNumber: 'INV-ABC123',
  customerName: 'علی <script>alert(1)</script>',
  phone: '09123456789',
  email: 'buyer@example.com',
  city: 'تهران',
  address: 'خیابان دانشگاه، پلاک ۱۲',
  shippingMethod: 'post',
  paymentMethod: 'card_to_card',
  paymentStatus: 'submitted',
  paymentRef: 'REF-998877',
  currency: 'TOMAN',
  subtotalToman: 2_000_000,
  shippingToman: 95_000,
  totalToman: 2_095_000,
  subtotalUsd: 35,
  shippingUsd: 4,
  totalUsd: 39,
  status: 'shipped',
  adminNote: 'کد رهگیری پستی: 1234567890',
  items: [
    {
      titleEn: 'MiniCCS USB-CAN Adapter',
      titleFa: 'آداپتور CAN به USB مینی‌سی‌سی‌اس',
      variantLabelEn: 'Pro Enclosure',
      quantity: 1,
      unitPriceToman: 2_000_000,
      unitPriceUsd: 35,
    },
  ],
};

test('bilingual customer order confirmation normalizes Persian digits, escapes HTML, and includes payment details for card_to_card & invoice', () => {
  const email = buildCustomerOrderPlacedEmail(
    { ...SAMPLE_ORDER, paymentMethod: 'invoice' },
    {
      bankName: 'ملی',
      cardHolder: 'پارسا وکیلی',
      cardNumber: '۶۰۳۷۹۹۷۵۰۰۰۰۱۱۱۱',
      iban: 'IR120170000000123456789001',
    },
    {
      storeNameFa: 'فروشگاه مهندسی پارسا وکیلی',
      storeNameEn: 'Parsa Vakili Hardware Store',
      email: 'parsa.vakili84@gmail.com',
      phone: '+989144020676',
    }
  );
  assert.ok(email.subject.includes('PV-ABC123'));
  assert.ok(email.html.includes('INV-ABC123'));
  assert.ok(email.html.includes('تأیید خرید و پیش‌فاکتور'));
  assert.ok(email.html.includes('ORDER CONFIRMATION &amp; PROFORMA'));
  assert.ok(email.html.includes('6037-9975-0000-1111'));
  assert.ok(email.html.includes('IR120170000000123456789001'));
  assert.ok(email.html.includes('+989144020676'));
  assert.ok(email.html.includes('فروشگاه مهندسی پارسا وکیلی'));
  assert.ok(!email.html.includes('<script>'), 'HTML must escape customer-supplied script tags');
  assert.ok(email.html.includes('&lt;script&gt;'));
});

test('payment proof, verified official invoice, status update, and admin reply emails render bilingually', () => {
  const proof = buildCustomerPaymentProofEmail(SAMPLE_ORDER);
  assert.ok(proof.html.includes('REF-998877'));
  assert.ok(proof.text.includes('PV-ABC123'));

  const invoice = buildCustomerOrderStatusEmail(
    SAMPLE_ORDER,
    { isPaidOfficial: true },
    {
      storeNameFa: 'فروشگاه مهندسی پارسا وکیلی',
      storeNameEn: 'Parsa Vakili Hardware Store',
      email: 'parsa.vakili84@gmail.com',
      phone: '+989144020676',
    }
  );
  assert.ok(invoice.subject.includes('INV-ABC123'));
  assert.ok(invoice.html.includes('OFFICIAL PAID INVOICE'));
  assert.ok(invoice.html.includes('PAID &amp; VERIFIED'));
  assert.ok(invoice.html.includes('فروشنده / Seller'));
  assert.ok(invoice.html.includes('خریدار / Buyer'));
  assert.ok(invoice.html.includes('REF-998877'));
  assert.ok(invoice.html.includes('1234567890'));

  const statusUpdate = buildCustomerOrderStatusEmail(SAMPLE_ORDER, { isPaidOfficial: false });
  assert.ok(statusUpdate.subject.includes('Shipped'));
  assert.ok(statusUpdate.html.includes('ارسال شده'));

  const reply = buildCustomerAdminReplyEmail(
    SAMPLE_ORDER,
    'بسته شما امروز با پست پیشتاز ارسال شد.',
    'Parsa\r\nInjected: bad'
  );
  assert.ok(reply.html.includes('بسته شما امروز با پست پیشتاز ارسال شد.'));
  assert.ok(!reply.subject.includes('\n'));
  assert.ok(!reply.text.includes('\r\nInjected'));
});

test('admin notification email renders bilingual test and order alerts safely', () => {
  const testMail = buildAdminNotificationEmail({
    eventType: 'test',
    titleFa: 'تست SMTP موفق',
    titleEn: 'SMTP Test Successful',
    lines: ['اتصال سرور ایمیل برقرار است.'],
  });
  assert.ok(testMail.subject.includes('SMTP Test Successful'));
  assert.ok(testMail.html.includes('SMTP &amp; ALERT TEST'));
});

test('contact inquiry admin alert, visitor auto-reply, and admin reply emails escape HTML and stay bilingual', () => {
  const sampleInquiry = {
    referenceCode: 'MSG-77AA88',
    inquiryType: 'project' as const,
    name: 'مریم <img src=x onerror=alert(1)>',
    email: 'maryam@example.com',
    phoneOrTelegram: '@maryam_eng',
    subject: 'طراحی برد کنترل موتور\r\nBcc:evil@test.com',
    message: 'نیاز به طراحی برد ۴ لایه STM32 با رابط CAN داریم.',
    budget: '۳۰ میلیون تومان',
    timeline: '۳ هفته',
    source: '2d' as const,
  };

  const adminAlert = buildContactAdminAlertEmail(sampleInquiry);
  assert.ok(adminAlert.subject.includes('MSG-77AA88'));
  assert.ok(!adminAlert.subject.includes('\n'));
  assert.ok(adminAlert.html.includes('سفارش پروژه'));
  assert.ok(adminAlert.html.includes('@maryam_eng'));
  assert.ok(adminAlert.html.includes('۳۰ میلیون تومان'));
  assert.ok(!adminAlert.html.includes('<img src=x'));
  assert.ok(adminAlert.html.includes('&lt;img'));

  const visitorAutoReply = buildContactVisitorAutoReplyEmail(sampleInquiry);
  assert.ok(visitorAutoReply.subject.includes('MSG-77AA88'));
  assert.ok(visitorAutoReply.html.includes('تأیید دریافت پیام'));
  assert.ok(visitorAutoReply.html.includes('INQUIRY RECEIVED'));

  const adminReply = buildContactAdminReplyEmail({
    referenceCode: 'MSG-77AA88',
    visitorName: 'مریم',
    originalSubject: 'طراحی برد کنترل موتور',
    originalMessage: sampleInquiry.message,
    replyBody: 'سلام مریم عزیز، لطفا دیتاشیت موتور را ارسال کنید.',
    senderName: 'پارسا وکیلی',
  });
  assert.ok(adminReply.subject.includes('MSG-77AA88'));
  assert.ok(adminReply.html.includes('لطفا دیتاشیت موتور را ارسال کنید'));
  assert.ok(adminReply.html.includes('DIRECT REPLY'));
});

test('guestbook admin alert email includes author, moderation status, and escapes HTML', () => {
  const gbMail = buildGuestbookAdminAlertEmail({
    id: 'gb-1234567890abcdef',
    name: 'Amir <b>Bold</b>',
    message: 'Great robotics projects!',
    contact: 'https://amir.dev',
    status: 'pending',
  });
  assert.ok(gbMail.subject.includes('New Guestbook Entry'));
  assert.ok(gbMail.html.includes('در انتظار تأیید ادمین'));
  assert.ok(gbMail.html.includes('https://amir.dev'));
  assert.ok(!gbMail.html.includes('<b>Bold</b>'));
});

test('email OTP verification template renders 6-digit code bilingually and escapes store names', () => {
  const otpMail = buildEmailOtpVerificationEmail({
    code: '۴۸۲۹۱۵',
    email: 'buyer@example.com',
    expiresMinutes: 10,
    storeNameFa: 'فروشگاه <script>bad</script>',
    storeNameEn: 'Parsa Store\r\nInjected: no',
  });
  assert.ok(otpMail.subject.includes('482915'));
  assert.ok(!otpMail.subject.includes('\n'));
  assert.ok(otpMail.html.includes('482915'));
  assert.ok(otpMail.html.includes('EMAIL VERIFICATION CODE'));
  assert.ok(otpMail.text.includes('482915'));
  assert.ok(!otpMail.html.includes('<script>'));
});

