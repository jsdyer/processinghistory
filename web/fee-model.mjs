export function costs(n, offers, applications) {
  if (!Number.isSafeInteger(n) || n < 1 || n > 10000) return null;
  const eligible = n >= 3;
  return {
    lmia: 1000*n,
    standard: 230*n,
    employer: eligible && offers ? 690 : 230*n,
    applicants: eligible && applications ? 465 : 155*n,
    cappedOffer: eligible && offers,
    cappedApplication: eligible && applications
  };
}
