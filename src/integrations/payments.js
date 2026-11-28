const providers = new Set(['mpesa', 'tigopesa', 'airtelmoney']);

async function initiatePayment({ provider, phone, amount, reference }) {
  if (!providers.has(provider)) throw new Error('Unsupported payment provider');
  if ((process.env.PAYMENT_MODE || 'mock') === 'mock') {
    return { mode: 'mock', status: 'pending', provider, phone, amount, reference,
      message: 'Development simulation only; no money has been charged.' };
  }
  throw new Error(`Live ${provider} integration requires approved merchant API credentials and webhook verification.`);
}
module.exports = { initiatePayment };
