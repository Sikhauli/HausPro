export function formatMoney(amount, currency = 'ZAR') {
    const n = Number(amount || 0);
    const symbols = { ZAR: 'R', USD: '$', EUR: '€', GBP: '£' };
    const symbol = symbols[currency] || '';
    return `${symbol} ${n.toLocaleString('en-ZA', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  
  export function maskAccount(num) {
    if (!num) return '';
    const s = String(num).replace(/\s+/g, '');
    if (s.length <= 4) return s;
    return `${'•'.repeat(Math.min(s.length - 4, 8))} ${s.slice(-4)}`;
  }