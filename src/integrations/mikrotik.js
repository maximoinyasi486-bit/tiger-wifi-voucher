// Development-safe adapter. Real RouterOS operations must be implemented and tested
// against the target RouterOS version before enabling production mode.
async function provisionVoucher({ code, plan }) {
  if ((process.env.MIKROTIK_MODE || 'mock') === 'mock') {
    return { mode: 'mock', provisioned: true, username: code, profile: String(plan.id) };
  }
  throw new Error('RouterOS adapter is not configured. Add a tested RouterOS client and secure router credentials.');
}
module.exports = { provisionVoucher };
