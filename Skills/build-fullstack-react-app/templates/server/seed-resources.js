// Seed data. Inserted into the resources table the first time the server
// starts against an empty database (see server/db.js). Replace with the
// real domain's resources. capacity = how many bookings may overlap on
// one resource (1 for a court or a doctor, 6 for a rack of kayaks).
export const resources = [
  {
    id: 'c1', name: 'Center Court', category: 'Hard court',
    description: 'Our show court with stadium seating, night lighting and a fresh acrylic surface.',
    emoji: '🎾', color: '#dcfce7', capacity: 1, price_per_slot: 40,
    features: ['Floodlit', 'Spectator seating', 'Ball machine available'],
  },
  {
    id: 'c2', name: 'Court 2', category: 'Hard court',
    description: 'Standard hard court, great for singles and doubles practice.',
    emoji: '🎾', color: '#e0f2fe', capacity: 1, price_per_slot: 28,
    features: ['Floodlit', 'Bench and shade'],
  },
  {
    id: 'c3', name: 'Clay Court A', category: 'Clay court',
    description: 'Red clay with slower bounce. Swept and lined before every booking.',
    emoji: '🟠', color: '#ffedd5', capacity: 1, price_per_slot: 35,
    features: ['Red clay', 'Groomed between sessions'],
  },
  {
    id: 'c4', name: 'Clay Court B', category: 'Clay court',
    description: 'Quiet corner court next to the clubhouse.',
    emoji: '🟠', color: '#fef3c7', capacity: 1, price_per_slot: 32,
    features: ['Red clay', 'Close to locker rooms'],
  },
  {
    id: 'c5', name: 'Pickleball Courts', category: 'Pickleball',
    description: 'Four pickleball courts booked as a block; up to four groups at once.',
    emoji: '🏓', color: '#ede9fe', capacity: 4, price_per_slot: 15,
    features: ['Paddles to borrow', 'Up to 4 groups per hour'],
  },
];
