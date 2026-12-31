// Deal calculations from the playbook. Pure functions; every answer is an estimate and is labelled so on screen.

const PER_SQFT = { sqft: 1, sqyd: 9, sqm: 10.7639 };

/** Price from a rate, and what that rate means on carpet area. */
export function areaPrice({ area, rate, carpet }) {
  if (!area || !rate) return null;
  const price = Math.round(area * rate);
  return { price, perCarpet: carpet ? Math.round(price / carpet) : null, loading: carpet && area > carpet ? ((area - carpet) / carpet) * 100 : null };
}

/** Yearly rent against price. Net takes off empty months and yearly costs, and counts what buying cost on top. */
export function rentalYield({ price, rent, emptyMonths = 0, yearlyCosts = 0, buyingCosts = 0 }) {
  if (!price || !rent) return null;
  const income = rent * (12 - Math.min(12, emptyMonths)) - yearlyCosts;
  return { gross: (rent * 12 / price) * 100, net: (income / (price + buyingCosts)) * 100, yearlyRent: rent * 12, yearlyNet: income };
}

/** Brokerage as a percentage, a fixed sum or a number of months' rent, and each side's part. */
export function brokerage({ value, basis, amount, taxPercent = 0, sharePercent = 100 }) {
  if (!amount || (basis !== 'fixed' && !value)) return null;
  const fee = Math.round(basis === 'percent' ? (value * amount) / 100 : basis === 'months' ? value * amount : amount);
  const mine = Math.round((fee * sharePercent) / 100);
  return { fee, tax: Math.round((fee * taxPercent) / 100), total: Math.round(fee * (1 + taxPercent / 100)), mine, partner: fee - mine };
}

/** Everything a buyer pays. Rates are typed in, because they change by state, buyer and project. */
export function allInCost({ price, stampPercent = 0, registration = 0, gstPercent = 0, brokeragePercent = 0, parking = 0, plc = 0, floorRise = 0, area = 0, floorsUp = 0, maintDeposit = 0, corpus = 0, transfer = 0, legal = 0 }) {
  if (!price) return null;
  const rise = Math.round(floorRise * area * floorsUp);
  const agreement = price + parking + plc + rise;
  const of = (p) => Math.round((agreement * p) / 100);
  const lines = [['Price', price], ['Parking', parking], ['PLC', plc], ['Floor rise', rise], ['Stamp duty', of(stampPercent)], ['Registration', registration], ['GST', of(gstPercent)], ['Brokerage', of(brokeragePercent)], ['Maintenance deposit', maintDeposit], ['Corpus fund', corpus], ['Transfer charges', transfer], ['Legal and other', legal]].filter(([, v]) => v > 0);
  return { agreement, lines, total: lines.reduce((n, [, v]) => n + v, 0) };
}

/** Monthly instalment, and the interest-only amount while a loan is paid out in stages. */
export function emi({ loan, ratePercent, years, paidOutPercent = 100 }) {
  if (!loan || !years || ratePercent == null || ratePercent < 0) return null;
  const n = Math.round(years * 12); const r = ratePercent / 1200;
  const monthly = r === 0 ? loan / n : (loan * r * (1 + r) ** n) / ((1 + r) ** n - 1);
  return { monthly: Math.round(monthly), total: Math.round(monthly * n), interest: Math.round(monthly * n - loan), preEmi: Math.round(((loan * paidOutPercent) / 100) * r) };
}
export const toSqft = (n, unit) => n * PER_SQFT[unit];
