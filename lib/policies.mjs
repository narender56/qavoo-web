export const policies = {
  '/terms': {
    title: 'Terms and conditions',
    note: 'Draft for review before launch.',
    sections: [
      ['Using Qavoo', 'Qavoo helps you find participating neighbourhood kitchens and send order requests. Menus, availability and pickup or delivery options depend on the kitchen and location.'],
      ['Requests and payment', 'A kitchen can accept or decline a request. Acceptance makes the payment option available. Your order is confirmed when payment succeeds. Check the order total, including any delivery charge and other fees shown, before paying.'],
      ['Cancellations and refunds', 'You can cancel an unpaid request. Once payment succeeds, the app offers 30 seconds to cancel and request a refund. If an order or payment goes wrong, contact us with your order reference so it can be reviewed.'],
      ['Delivery and pickup', 'Use accurate contact and address details. For pickup, check the collection address in the app. Check with the kitchen before ordering if you need to confirm an ingredient or an allergen.'],
      ['Contact and complaints', 'Use the contact form to send a question or complaint. Include a relevant order reference and keep payment passwords, UPI PINs and OTPs private.'],
    ],
  },
  '/privacy': {
    title: 'Website privacy notice',
    note: 'Draft for review before launch. This notice covers the website forms.',
    sections: [
      ['Information you provide', 'The contact form asks for your name, email, topic and message. The kitchen partner form also asks for a phone number and details about your kitchen, locality and food.'],
      ['Why we ask', 'Details submitted here are used to respond to your message or review your kitchen partner enquiry. Please leave payment credentials, OTPs, identity documents and other unrelated sensitive details out of the forms.'],
      ['Questions about your information', 'Choose Privacy request in the contact form if you have a question about how your information is handled.'],
    ],
  },
  '/privacy/customer': {
    title: 'Qavoo Customer Privacy Policy',
    note: 'This policy covers Qavoo, the customer app for discovering neighbourhood kitchens and ordering food.',
    accountDeletion: true,
    sections: [
      ['Account and sign-in', 'Qavoo uses your mobile number and account identifier to sign you in, protect your session and connect you with your orders. Keep your one-time sign-in codes private.'],
      ['Location and saved addresses', 'If you allow location access, Qavoo uses your device location while you use the app to find nearby kitchens or help you set a delivery location. You can choose an area manually and change location permission in device settings. Saved addresses and preferences are kept on your device. When you request delivery, the selected address, recipient name and phone number, and any supplied coordinates, instructions or photo are sent with the order. The app reads an address photo when you choose one from your photo library.'],
      ['Orders and kitchen access', 'Qavoo records items, quantities, extras, notes, fulfilment details, prices, order history and status to handle requests, cancellations and support. Authorised members of the kitchen handling your order can see the order details and, for delivery, the recipient and delivery information needed to complete it. If you enter somebody else’s details, make sure they agree to their use for the delivery.'],
      ['UPI payments and refunds', 'When you use UPI, Razorpay processes the payment and refund. Qavoo uses transaction references, amounts and payment or refund status to reconcile and update the order. Enter your UPI PIN only in your UPI app.'],
      ['Hosting and safeguards', 'Qavoo uses cloud infrastructure providers to run the service and store records. The hosted service uses HTTPS, and access controls restrict orders to the customer and authorised members of the relevant kitchen. Contact Qavoo if you think your account has been accessed without permission.'],
      ['Retention and your choices', 'Account and order records support account access, order history, refunds and dispute handling. When requesting account deletion, Qavoo may ask you to verify ownership. Records needed for legal obligations, accounting or unresolved payment disputes may be retained after account deletion. Use the contact form and choose Privacy request to ask about access, correction, retention or deletion.'],
    ],
  },
  '/privacy/partner': {
    title: 'Qavoo Partner Privacy Policy',
    note: 'This policy covers Qavoo Partner, the app for authorised kitchen members who manage menus and order requests.',
    accountDeletion: true,
    sections: [
      ['Partner accounts and kitchen access', 'Qavoo uses your mobile number, account identifier and assigned kitchen membership to sign you in and restrict what you can see or change. Menu edits, kitchen availability and order decisions are recorded to operate the service and resolve order issues.'],
      ['What customers can see', 'Customers can see information published for the kitchen, including its name, locality or address, operating hours, food categories, public contact details, owner or business name and food licence information where provided. Published menus may contain meal descriptions, photos, prices and available extras.'],
      ['Customer information in order requests', 'Authorised kitchen members can view customer order details and notes for their assigned kitchen. For delivery orders, this may include recipient names, phone numbers, addresses, coordinates, instructions and photos. Kitchen members should use these details for handling the order, related support or legal obligations. Do not copy customer information into marketing lists or share it outside the people who need it to fulfil the order.'],
      ['Hosting and safeguards', 'Qavoo uses cloud infrastructure providers to run the service and store records. The hosted service uses HTTPS and checks kitchen membership before granting access to orders and kitchen management functions. Keep your sign-in codes private and contact Qavoo if a kitchen membership should be revoked.'],
      ['Retention and your choices', 'Partner membership and kitchen records support access management and kitchen operations. Order and decision records support reconciliation, dispute handling and applicable legal obligations. When requesting account deletion, Qavoo may ask you to verify ownership and may retain records that are required for legal obligations or unresolved disputes. Use the contact form and choose Privacy request to ask about access, correction, retention or deletion.'],
    ],
  },
};
