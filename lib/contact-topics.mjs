export const topicCodes = {
  'Order or payment': 'ORDER',
  'Missing or incorrect items': 'MISSING_ITEMS',
  'Food quality or safety': 'FOOD_SAFETY',
  'Duplicate payment': 'DUPLICATE_PAYMENT',
  'Charged without an order': 'CAPTURE_WITHOUT_ORDER',
  'Delayed refund': 'DELAYED_REFUND',
  'Delivery': 'DELIVERY',
  'Account access': 'ACCOUNT',
  'Kitchen or partnership': 'SETUP',
  'Kitchen location': 'LOCATION',
  'Payout': 'PAYOUT',
  'Uncollected pickup': 'UNCOLLECTED_PICKUP',
  'Refund deduction': 'REFUND_DEDUCTION',
  'Menu or photo review': 'PHOTO_MENU',
  'Subscription': 'SUBSCRIPTION',
  'Technical issue': 'TECHNICAL',
  'Privacy request': 'PRIVACY',
  'Legal enquiry': 'LEGAL',
  'Something else': 'OTHER',
};
export const contactTopics = Object.keys(topicCodes);

export const accountDeletionSlug = 'delete-account';
export const accountDeletionUrl = `/contact?topic=${accountDeletionSlug}`;
export const accountDeletionTopic = 'Delete account request';
export const accountApps = ['Qavoo', 'Qavoo Partner'];
