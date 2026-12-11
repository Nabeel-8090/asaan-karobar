/**
 * Synthetic / Anonymized Demo Data (Hackathon Rule #4)
 * Clearly labeled as made-up sample applicants & 7-day training curriculum.
 */
(function (global) {
  'use strict';

  const SAMPLE_WHATSAPP_CVS = [
    {
      name: 'Zainab Tariq (Demo)',
      phone: '+92-300-0001101',
      roleApplied: 'Store & Operations Associate',
      cvText: '3 years experience in retail inventory management, POS billing, cash handling, and WhatsApp customer orders. Fluent in Urdu and English. Proficient in Excel stock sheets.'
    },
    {
      name: 'Bilal Ahmed (Demo)',
      phone: '+92-321-0002202',
      roleApplied: 'Store & Operations Associate',
      cvText: '2 years experience in delivery coordination, customer service, and WhatsApp order follow-ups. Familiar with basic POS and Urdu communication.'
    },
    {
      name: 'Hamza Raza (Demo)',
      phone: '+92-333-0003303',
      roleApplied: 'Store & Operations Associate',
      cvText: 'Fresh graduate interested in office administration. Basic computer skills.'
    }
  ];

  const TRAINING_CURRICULUM = [
    { day: 1, title: 'Day 1: Karobar Culture & Store Basics' },
    { day: 2, title: 'Day 2: POS & Cash Handling' },
    { day: 3, title: 'Day 3: Inventory & Stock Intake' },
    { day: 4, title: 'Day 4: WhatsApp Customer Care' },
    { day: 5, title: 'Day 5: Order Dispatch & Returns' },
    { day: 6, title: 'Day 6: Safety & Shift Handover' },
    { day: 7, title: 'Day 7: Final Assessment' }
  ];

  global.KarobarHiring = global.KarobarHiring || {};
  global.KarobarHiring.SampleData = {
    SAMPLE_WHATSAPP_CVS,
    TRAINING_CURRICULUM
  };
})(window);
