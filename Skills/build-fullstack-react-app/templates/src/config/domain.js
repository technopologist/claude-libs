// Everything domain-specific that both the server and the React app need:
// names, opening hours, slot rules, booking limits. server/api.js imports
// this file, so keep it free of browser-only APIs. Changing a rule here
// changes it on both sides at once.
export const DOMAIN = {
  appName: '{{APP_NAME}}',
  emoji: '{{APP_EMOJI}}',
  tagline: 'Pick a time, book in seconds.',

  // UI wording. "resource" is the thing being booked (court, doctor,
  // chair, room, kayak); "booking" is one reservation of it.
  resource: { singular: 'court', plural: 'courts' },
  booking: { singular: 'booking', plural: 'bookings' },

  // All slot times are generated and displayed in this IANA time zone,
  // whatever the visitor's or the server's own zone is.
  timezone: 'America/New_York',

  // Bookable unit. 60 = hourly slots; 1440 with hours ['00:00','24:00']
  // = whole-day rentals.
  slotMinutes: 60,
  minSlots: 1, // shortest booking, in slots
  maxSlots: 3, // longest booking, in slots

  // Opening hours per weekday (0 = Sunday). null = closed that day.
  // '24:00' is allowed as a closing time.
  hours: {
    0: ['08:00', '20:00'],
    1: ['07:00', '22:00'],
    2: ['07:00', '22:00'],
    3: ['07:00', '22:00'],
    4: ['07:00', '22:00'],
    5: ['07:00', '22:00'],
    6: ['08:00', '20:00'],
  },

  horizonDays: 14, // how far ahead people can book (today + N days)
  minLeadMinutes: 0, // slots starting sooner than this are not bookable
  cancelCutoffHours: 24, // self-service cancellation closes this long before start

  requirePhone: false, // ask for a phone number at booking
  requirePayment: true, // show the demo card form (only last4 reaches the server)
};

export const label = (key, n = 1) => (n === 1 ? DOMAIN[key].singular : DOMAIN[key].plural);
export const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);
