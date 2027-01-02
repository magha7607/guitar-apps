// The one place to add, remove, or reorder projects.
// Cards appear in this order, and the "apps shipped" streak counts them.
//
// Fields:
//   id       unique slug
//   name     card title
//   url      full https:// link
//   category short label above the title
//   pitch    one or two sentences
//   tags     a few short feature chips
//   cta      link text
//   art      key from src/art/thumbs.js; unknown keys get the default crate art
//   accent   colour used for the card's glow and details
//   isNew    optional, shows a "New" badge
//   note     optional small print under the pitch

export const projects = [
  {
    id: 'fretboard-trainer',
    name: 'Fretboard Trainer',
    url: 'https://trainer.murtazaagha.com',
    category: 'Guitar',
    pitch:
      'Four years in, I still got lost above the fifth fret. So I built a studio for the whole neck: note drills, chords, scales, tabs, a tuner, and the circle of fifths.',
    tags: ['Fretboard', 'Chords', 'Scales', 'Tuner', 'Circle of fifths', 'Tabs'],
    cta: 'Start training',
    art: 'fretboard',
    accent: '#ffb547',
  },
  {
    id: 'cook-by-eight',
    name: 'Cook by Eight',
    url: 'https://cook.murtazaagha.com',
    category: 'Kitchen',
    pitch:
      'A weeknight dinner planner for people who get home late. It fits meals into the time you actually have, writes the grocery list, and puts dinner on your calendar.',
    tags: ['Dinner by 8 PM', 'Grocery lists', 'Calendar invites'],
    cta: 'Plan dinner',
    art: 'kitchen',
    accent: '#ff8a65',
  },
  {
    id: 'fret-path',
    name: 'Fret Path',
    url: 'https://fret-path-14fd.apps.grok.bot',
    category: 'Guitar',
    pitch:
      'Bite-sized guitar lessons on a winding path, the way language apps do it. Learn a few notes, nail a riff, earn XP, and protect that streak.',
    tags: ['Daily lessons', 'Streaks', 'XP', 'Riffs'],
    cta: 'Follow the path',
    art: 'path',
    accent: '#6ee7a8',
  },
  {
    id: 'toronto-dreams',
    name: 'Toronto Dreams',
    url: 'https://torontodreams.murtazaagha.com',
    category: 'Game',
    pitch:
      'A kid-friendly 3D open world inspired by Toronto, built for my daughter and nieces. Scoot around the city, shop on a budget, and solve missions on the way to a big concert.',
    tags: ['3D open world', 'Kid-friendly', 'No combat', 'No chat'],
    cta: 'Explore the city',
    art: 'city',
    accent: '#c4a1ff',
    isNew: true,
  },
];
