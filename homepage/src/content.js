// Copy for the hero, operator card, and squad. Projects live in projects.js.

export const site = {
  url: 'https://murtazaagha.com/',
  name: 'Murtaza Agha',
  title: 'Murtaza Agha: apps, games, and guitar tools from Toronto',
  description:
    'Guitar trainers, a weeknight dinner planner, and a kid-friendly Toronto game. Built with AI by Murtaza Agha, a Toronto dad and self-certified Warzone crack.',
  shareText: 'Apps, games, and guitar tools built by Murtaza Agha in Toronto.',
  ogImage: 'https://murtazaagha.com/og-image.png',
  ogAlt: 'Murtaza Agha: Certified Warzone crack. Cartoon of Murtaza parachuting over Toronto with a guitar.',
};

export const modes = {
  solo: {
    label: 'Solo queue',
    callsign: 'RISK ADJUSTED',
    status: 'Online. Probably camping.',
    stats: [
      { k: 'K/D ratio', v: 'Classified', n: 'I work in risk. I know what not to disclose.' },
      { k: 'Gulag record', v: 'Undefeated*', n: '*In matches I have agreed to count.' },
      { k: 'Favourite loadout', v: 'Les Paul + masoor daal', n: 'One for the riffs, one for recovery.' },
      { k: 'Commute', v: '3h a day', n: 'Longest deployment on record.' },
    ],
    perks: ['Dad reflexes (delayed)', 'Credit-checked loot', 'Extra chai'],
  },
  dad: {
    label: 'Dad mode',
    callsign: 'PLAYER TWO’S DAD',
    status: 'Off duty. My daughter’s home this week.',
    stats: [
      { k: 'K/D ratio', v: 'Kids fed / Dishes done', n: 'Elite on the first. Working on the second.' },
      { k: 'Chain of command', v: 'She outranks me', n: 'Every negotiation ends in dessert.' },
      { k: 'Favourite loadout', v: 'Snacks + patience', n: 'Both run out around 7 PM.' },
      { k: 'Comms', v: '“Five more minutes”', n: 'Hers, for once. Fair enough.' },
    ],
    perks: ['Double servings', 'Aux cord surrendered', 'Bedtime enforcer'],
  },
};

export const squad = [
  { name: 'Murtaza', role: 'Squad leader', line: 'Calls every rotation. Follows none of them.', tone: 'amber', state: 'Ready' },
  { name: 'xX_Carry_Xx', role: 'Actual carry', line: 'Revives me, sighs, and calls me “unc.”', tone: 'green', state: 'Ready' },
  { name: 'The AI', role: 'Support', line: 'Builds whatever I describe at 11 PM. Never loots my stuff.', tone: 'violet', state: 'Ready' },
];

export const openSlot = [
  'Invite sent. Requirements: patience, snacks, and tolerance for dad jokes.',
  'Running a background check on you. Occupational habit.',
  'You’re in. Please don’t tell anyone how I play.',
  'Match found. I have to leave in ten minutes for dinner.',
];

export const rewards = [
  { at: 1, name: 'Chai drop', line: 'Emergency karak, air-dropped.' },
  { at: 2, name: 'Dad radar', line: 'Reveals every unfinished side project.' },
  { at: 3, name: 'Riff strike', line: 'Precision-guided pentatonic solo.' },
  { at: 4, name: 'Commute cloak', line: 'Turns traffic into product planning.' },
  { at: 5, name: 'Next app', line: 'Classified. Mostly because I haven’t picked it.' },
];

export const about = [
  { icon: 'shield', title: 'Risk by day', text: 'I work in fraud and credit risk at a big bank. Spotting a suspicious transaction and spotting a camper use the same instincts.' },
  { icon: 'guitar', title: 'Riffs by night', text: 'Four years of guitar, mostly chasing Guns N’ Roses and Pearl Jam. My neighbours have been very understanding.' },
  { icon: 'ball', title: 'Loyal to a fault', text: 'I cheer for Toronto teams and Pakistan cricket, so hope and heartbreak are both part of my cardio.' },
  { icon: 'spark', title: 'Learning in public', text: 'I’m teaching myself to build apps with AI. Each one started as a problem in my own week, and you’re welcome to use them.' },
];
