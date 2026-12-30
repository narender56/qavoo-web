/** Customers write to the first address, unless Admin has published another one. */
export const customerEmail = (site) => site?.contactEmail || 'qavooapp@gmail.com';
export const partnerEmail = 'qavoopartner@gmail.com';
