import { joiningPurpose } from './launch.mjs';

export const policies = {
  '/terms': {
    title: 'Terms and conditions',
    links: [['/partner/kitchen-terms', 'Kitchen terms and food safety'], ['/partner/payment-terms', 'Kitchen pricing and payments']],
    note: 'Draft for review before launch.',
    sections: [
      ['Using Qavoo', 'Qavoo helps you find participating neighbourhood kitchens and send order requests. Menus, availability and pickup times depend on the kitchen and location.'],
      ['Orders and payment', 'Check the order total, including tax and fees, before paying by UPI at checkout. After payment succeeds, the kitchen either confirms automatically or reviews and accepts the order. If the kitchen needs to confirm manually, it has 2 minutes from receiving the paid order. After that, the order expires and Qavoo automatically requests a full refund. We round the final bill to the nearest rupee after tax and fees. Amounts below 50 paise round down and amounts of 50 paise or more round up. We show the adjustment at checkout. Qavoo receives any round-up and the kitchen covers any round-down.'],
      ['Cancellations and refunds', 'You can cancel for a full refund at any time before the kitchen accepts, and always during the first 30 seconds after payment succeeds, including when your order confirms automatically. If you cancel after that, the cancellation fee is the full order amount, because the kitchen may already be preparing your food. The app shows the amount you will get back before you confirm. The kitchen can start preparing after it accepts and those seconds have passed. If the kitchen declines or cancels because it cannot fulfil your order, Qavoo automatically requests a full refund to your original payment method. Your order shows the reason and refund status. We aim to process refunds within 72 hours of initiation. Your bank may take longer to credit the refund. If there is a problem after the cancellation window closes, report an issue from your order or contact us with the order reference.'],
      ['Pickup', 'You collect your order from the kitchen. Check the pickup address in the app. Check with the kitchen before ordering if you need to confirm an ingredient or an allergen.'],
      ['Food safety and responsibility', 'Each kitchen is an independent food business. It is responsible for the food it prepares, packs and hands over. Qavoo lists kitchens and handles orders and payments. Qavoo doesn’t cook the food. If you feel ill after eating, get medical help first, then contact us with your order reference. We can pause the kitchen while the cause is checked. If it is proven that a kitchen’s food caused harm, that kitchen is responsible. As far as the law allows, Qavoo isn’t liable for harm caused by a kitchen’s food. This doesn’t limit your legal rights as a consumer, or any responsibility the law places on Qavoo.'],
      ['Contact and complaints', 'Use the contact form to send a question or complaint. Include a relevant order reference and keep payment passwords, UPI PINs and OTPs private.'],
    ],
  },
  '/partner/payment-terms': {
    title: 'Kitchen pricing and payments',
    note: 'What it costs to sell on Qavoo, and when you get paid.',
    sections: [
      ['Joining fee', `${joiningPurpose} The kitchen page shows the current fee. If joining is free when you sign up, we won’t charge you this fee later. It’s separate from the optional setup service, where our team helps you set up your kitchen.`],
      ['Monthly settlement schedule', 'Qavoo schedules settlements for the first calendar day of each month in your kitchen’s local time. Each settlement covers the eligible balance calculated for that kitchen. The scheduled date is the date for processing the payout. When it reaches your account depends on the payment provider and bank. Applicable law and the applicable payment-provider agreement govern processing requirements.'],
      ['Which orders qualify', 'An order is eligible once its payment has been confirmed, the order has been handed to the customer or the customer cancelled it without a refund, payment checks are complete, and any relevant payment dispute has been resolved. Orders that become eligible after a settlement is calculated carry forward to a later settlement. Fully refunded and unpaid orders are excluded.'],
      ['Paid orders and cancellations', 'You receive orders after payment succeeds. You can review and accept orders or use automatic confirmation if enabled for your kitchen. If you confirm manually, you have 2 minutes from receiving the paid order before it expires. If you miss an order, new orders switch off for your kitchen until you turn them on again. The customer can cancel for a full refund until you accept, and always during the first 30 seconds after payment succeeds. Start preparing after the customer’s 30-second cancellation window closes. If the customer cancels later, they get no refund and you are paid for the order as usual. If you decline or cancel an order you cannot fulfil before preparation starts, give the customer a reason. Qavoo automatically requests a full refund to the original payment method when an order expires, is declined, or is cancelled. Fully refunded orders do not earn a payout. Contact support if you cannot fulfil an order after preparation starts.'],
      ['Rounding and your earnings', 'After adding tax and fees, we round the final customer bill once to the nearest rupee. We deduct a round-down of less than 50 paise from your earnings. At 50 paise or more we round up. Qavoo receives the extra amount in addition to the platform fee. GST stays unchanged. For example, if ₹263.45 becomes ₹263, your earnings decrease by ₹0.45. If ₹263.80 becomes ₹264, Qavoo receives ₹0.20 on top of the platform fee.'],
      ['How the amount is calculated', 'Open Payments in Qavoo Partner and choose your kitchen to review earnings, applicable charges, refunds, and the balance available for settlement. A refund or dispute adjustment for a previously settled order can be deducted from a future payout. Any remaining deduction carries forward.'],
      ['Where to check a payout', 'In Qavoo Partner, open Payments, choose the kitchen, then select Payout history. Tap a payout to see its status, included orders, adjustments, and payment reference when available. If a payout fails or the amount looks wrong, contact Qavoo with the kitchen name and payout reference.'],
    ],
    links: [['/faq', 'How partner settlements work']],
  },
  '/privacy': {
    title: 'Our privacy notice',
    note: 'Draft for review before launch. This notice covers the website forms.',
    sections: [
      ['Information you provide', 'The contact form asks for your name, email, topic and message. You can also add your registered mobile number. The account deletion form asks for it. Kitchens and delivery partners sign up in the Qavoo Partner app, which has its own privacy policy.'],
      ['Why we ask', 'Details submitted here are used to respond to your message or request. Please leave payment credentials, OTPs, identity documents and other unrelated sensitive details out of the forms.'],
      ['Questions about your information', 'Choose Privacy request in the contact form if you have a question about how your information is handled.'],
    ],
  },
  '/privacy/customer': {
    title: 'Qavoo Customer Privacy Policy',
    note: 'This policy covers Qavoo, the customer app for discovering neighbourhood kitchens and ordering food.',
    accountDeletion: true,
    sections: [
      ['Account and sign-in', 'Qavoo uses your mobile number and account identifier to sign you in, protect your session and connect you with your orders. Keep your one-time sign-in codes private.'],
      ['Location', 'If you allow location access, Qavoo uses your device location while you use the app to find nearby kitchens. You can choose an area manually and change location permission in device settings. Your chosen area and preferences are kept on your device.'],
      ['Orders and kitchen access', 'Qavoo records items, quantities, extras, notes, pickup details, prices, order history and status to handle requests, cancellations and support. Authorised members of the kitchen handling your order can see the order details needed to complete it.'],
      ['Ratings and reviews', 'After you pick up an order, you can rate its dishes and add a comment. Other customers can read your comment, with your rating, the dishes and the date. Your name and mobile number aren’t shown. The kitchen can see your rating and comment on the order.'],
      ['Phone alerts', 'If you allow notifications, Qavoo saves an ID for your phone to send you order updates. Apple or Google delivers them. An alert can show the kitchen’s name and what happened to your order. You can turn alerts off in the app’s Settings or in your phone settings. Qavoo deletes the ID when you turn off Order updates in the app or sign out.'],
      ['UPI payments and refunds', 'When you use UPI, Razorpay processes the payment and refund. Qavoo uses transaction references, amounts and payment or refund status to reconcile and update the order. Enter your UPI PIN only in your UPI app.'],
      ['Hosting and safeguards', 'Qavoo uses cloud infrastructure providers to run the service and store records. The hosted service uses HTTPS, and access controls restrict orders to the customer and authorised members of the relevant kitchen. Contact Qavoo if you think your account has been accessed without permission.'],
      ['Retention and your choices', 'Account and order records support account access, order history, refunds and dispute handling. When requesting account deletion, Qavoo may ask you to verify ownership. Records needed for legal obligations, accounting or unresolved payment disputes may be retained after account deletion. Use the contact form and choose Privacy request to ask about access, correction, retention or deletion.'],
    ],
  },
  '/privacy/partner': {
    title: 'Qavoo Partner Privacy Policy',
    note: 'This policy covers Qavoo Partner, the app for kitchen partners and delivery partners.',
    accountDeletion: true,
    sections: [
      ['Partner accounts and kitchen access', 'Qavoo reviews your contact details, kitchen information and map pin before granting access. Changes to the approved location require a new review. Qavoo uses your mobile number, account identifier and assigned kitchen membership to sign you in and restrict what you can see or change. Menu edits, kitchen availability and order decisions are recorded to operate the service and resolve order issues.'],
      ['Delivery partner applications', 'If you apply as a delivery partner, Qavoo collects your name, mobile number, date of birth, area, vehicle, a photo of your face and the documents for your vehicle, such as a driving licence or photo ID. Authorised Qavoo staff use them to check who you are and whether you can deliver. Customers and kitchens can’t see them. Please don’t send Aadhaar.'],
      ['What customers can see', 'Customers can see information published for the kitchen, including its name, locality or address, operating hours, food categories, public contact details, owner or business name and food licence information where provided. Published menus may contain meal descriptions, photos, prices and available extras.'],
      ['Phone alerts', 'If you allow notifications, Qavoo saves an ID for your phone to send you alerts. Kitchens get alerts about orders, and delivery partners about their application. Apple or Google delivers them. An alert can show an order number. You can turn alerts off in your phone settings. Qavoo deletes the ID when you sign out.'],
      ['Customer information in order requests', 'Authorised kitchen members can view customer order details and notes for their assigned kitchen. Kitchen members should use these details for handling the order, related support or legal obligations. Do not copy customer information into marketing lists or share it outside the people who need it to fulfil the order.'],
      ['Hosting and safeguards', 'Qavoo uses cloud infrastructure providers to run the service and store records. The hosted service uses HTTPS and checks kitchen membership before granting access to orders and kitchen management functions. Keep your sign-in codes private and contact Qavoo if a kitchen membership should be revoked.'],
      ['Retention and your choices', 'Partner membership and kitchen records support access management and kitchen operations. Order and decision records support reconciliation, dispute handling and applicable legal obligations. When requesting account deletion, Qavoo may ask you to verify ownership and may retain records that are required for legal obligations or unresolved disputes. Use the contact form and choose Privacy request to ask about access, correction, retention or deletion.'],
    ],
  },
};
