// The Orders service and the Partner app check this version. Change it in all three when any wording here changes.
export const deliveryTermsVersion = 'delivery-terms-v1';

// The boxes shown in the Partner app. Keep the wording the same there.
export const deliveryRules = [
  'My details and documents are true and belong to me.',
  'I’ll follow traffic rules, ride safely and keep food clean and closed.',
  'I accept the delivery partner terms, and Qavoo can check my details and contact me.',
];

export const deliveryTerms = [
  ['start', 'Before deliveries start', [
    'Signing up lets us check your details early. Deliveries haven’t started yet, and being approved doesn’t promise you work.',
    'Before your first delivery, we’ll show you how pay works and ask you to accept it. You don’t pay Qavoo to sign up.',
  ]],
  ['who', 'Who can join', [
    ['You are 18 or older and allowed to work in India.',
      'You apply with your own name, photo, documents and mobile number.',
      'For a motorbike or scooter, you have a valid driving licence, registration certificate and insurance.',
      'For a bicycle or a slow e-scooter (up to 25 km/h), you have a photo ID.'],
    'Only you can use your account. Never let someone else deliver in your name.',
  ]],
  ['documents', 'Your documents', [
    'We use your details and documents to check who you are and whether you can deliver. Please don’t send Aadhaar.',
    'Tell us straight away if your licence, insurance or vehicle changes. We pause your account if a document expires.',
  ]],
  ['road', 'Riding safely', [
    ['Follow traffic rules and speed limits.',
      'Wear a helmet on a scooter or motorbike.',
      'Never ride after drinking alcohol or taking drugs, or when you are too ill or tired.',
      'Don’t use your phone while riding. Stop somewhere safe first.',
      'Keep your vehicle in safe condition.'],
    'No order is worth an accident. Being late is always better than riding unsafely.',
  ]],
  ['food', 'Keeping food safe', [
    ['Carry food in a clean, closed bag.',
      'Never open, taste or repack an order.',
      'Keep food away from fuel, chemicals, pets and rubbish.',
      'Don’t deliver when you have a stomach illness, fever or an open wound on your hands.',
      'Tell Qavoo if an order is damaged, spilled or opened.'],
  ]],
  ['people', 'Customers and kitchens', [
    'Be polite and treat everyone fairly. Harassment, threats and discrimination are never allowed.',
    'Use a customer’s name, address and phone number only to deliver that order. Don’t save or share them.',
  ]],
  ['responsibility', 'Who is responsible', [
    'You work independently, and you decide whether to accept deliveries. These terms don’t make you a Qavoo employee.',
    'You are responsible for how you ride and for your vehicle. If you break the law or these rules and someone is harmed, you may have to pay fines, damages or legal costs.',
    'As far as the law allows, Qavoo isn’t liable for harm caused by the way you ride or handle an order.',
    'These terms don’t take away anyone’s legal rights, including yours, or any responsibility the law places on Qavoo.',
  ]],
  ['ending', 'Pausing or leaving', [
    'We can pause or end your account if your details are false, a document expires, or you put people or food at risk. We tell you the reason, and you can contact us if you think it’s wrong.',
    'You can stop at any time.',
  ]],
  ['changes', 'Changes to these terms', [
    'If we change these terms in a way that matters, we ask you to read and accept them again. Indian law applies to these terms.',
  ]],
];
