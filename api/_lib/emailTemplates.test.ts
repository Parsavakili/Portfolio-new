import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAdminNotificationEmail,
  buildCustomerAdminReplyEmail,
  buildCustomerOrderPlacedEmail,
  buildCustomerOrderStatusEmail,
  buildCustomerPaymentProofEmail,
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

test('bilingual customer order confirmation escapes HTML and includes payment details', () => {
  const email = buildCustomerOrderPlacedEmail(SAMPLE_ORDER, {
    bankName: 'ملی',
    cardHolder: 'پارسا وکیلی',
    cardNumber: '6037-9975-0000-1111',
  });
  assert.ok(email.subject.includes('PV-ABC123'));
  assert.ok(email.html.includes('تأیید ثبت سفارش'));
  assert.ok(email.html.includes('Order Confirmed') || email.html.includes('ORDER CONFIRMATION'));
  assert.ok(email.html.includes('6037-9975-0000-1111'));
  assert.ok(!email.html.includes('<script>'), 'HTML must escape customer-supplied script tags');
  assert.ok(email.html.includes('&lt;script&gt;'));
});

test('payment proof, verified official invoice, status update, and admin reply emails render bilingually', () => {
  const proof = buildCustomerPaymentProofEmail(SAMPLE_ORDER);
  assert.ok(proof.html.includes('REF-998877'));
  assert.ok(proof.text.includes('PV-ABC123'));

  const invoice = buildCustomerOrderStatusEmail(SAMPLE_ORDER, { isPaidOfficial: true });
  assert.ok(invoice.subject.includes('INV-ABC123'));
  assert.ok(invoice.html.includes('OFFICIAL PAID INVOICE'));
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
