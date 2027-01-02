import type { Look, MissionId, Stage, Worn } from "./types";

export type Line = [speaker: string, text: string];
type Npc = { name: string; at: string; look: Look; worn: Partial<Worn>; face: number; chat: string[] };
const L = (skin: string, hair: string, style: Look["style"], top: string, bottom: string): Look => ({ skin, hair, style, top, bottom });

export const NPCS: Record<string, Npc> = {
  lila: { name: "Lila", at: "lila", face: -2.7, look: L("#c68642", "#1f1a1a", "curly", "#ff6fae", "#3d5a80"), worn: { top: "sunset-hoodie", bottom: "city-jeans", extra: "star-clip" },
    chat: ["Have you found any sparks? They're hidden all over the map.", "The Gear Garage across Yonge Street from the Galleria sells some amazing upgrades.", "I heard the Starlings pick one fan to join them on stage!"] },
  cam: { name: "Cam", at: "cam", face: -0.5, look: L("#f1c7a5", "#7c5cff", "short", "#3ccfc0", "#2c3446"), worn: { extra: "beat-phones", bottom: "comet-pants" },
    chat: ["Lighting is everything. Well, lighting and a good pose.", "You can film at any gold ring, any time. Check your feed later!"] },
  courier: { name: "Courier Max", at: "courier", face: Math.PI / 2, look: L("#8d5524", "#1f1a1a", "short", "#ffc93c", "#2c3446"), worn: { extra: "cat-pack", shoes: "street-sneakers" },
    chat: ["The Lake Line from Union Station is the fastest way out of downtown. Trust me, I deliver things for a living.", "My scooter and I have seen every corner of this city."] },
  producer: { name: "Producer Juno", at: "producer", face: 0, look: L("#f1c7a5", "#c2456b", "bob", "#7c6cff", "#2c3446"), worn: { top: "director-jacket", extra: "heart-shades" },
    chat: ["Rooftop Rangers started with one camera and a very patient dog.", "Biscuit the dog has more fans than the rest of the cast combined."] },
  dee: { name: "Stage manager Dee", at: "arena", face: -Math.PI / 2, look: L("#a0663a", "#1f1a1a", "ponytail", "#2c3446", "#2c3446"), worn: { top: "moon-jacket", extra: "beat-phones" },
    chat: ["Sound check is going great. Mostly. Someone's amp is buzzing the alphabet.", "The Starlight Social is the biggest night of the year!"] },
  wren: { name: "Grove host Wren", at: "grove", face: 0, look: L("#fbe0cc", "#2bb3a3", "long", "#9b5cff", "#3d2a55"), worn: { bottom: "galaxy-skirt", extra: "fairy-wings" },
    chat: ["Every lantern here holds a little piece of a song.", "Breathe in, watch closely, and let the pattern sing."] },
  rio: { name: "Coach Rio", at: "racer", face: 1.2, look: L("#d9a273", "#7a4a24", "buns", "#4caf6a", "#2c3446"), worn: { shoes: "glow-sneakers", extra: "heart-shades" },
    chat: ["Races open once you've made your first viral video. Come back soon!"] },
  noor: { name: "Barista Noor", at: "cafe", face: -Math.PI / 2, look: L("#c68642", "#7a2d5a", "scarf", "#ffffff", "#6b3f2a"), worn: { top: "mint-hoodie" },
    chat: ["Welcome to Maple Bean! Our maple hot chocolate is famous across Richmond Hill.", "Lantern Grove is just east of here, in Town Park."] },
  rosa: { name: "Captain Rosa", at: "harbour", face: Math.PI, look: L("#f1c7a5", "#f2e6d8", "bob", "#1d6f9a", "#f4f4f4"), worn: { top: "moon-jacket", shoes: "ruby-boots" },
    chat: ["Ahoy! Whitby Harbour has the prettiest sunsets on the lake.", "See the lighthouse? It's been guiding boats home for a hundred years. Ish."] },
};

export const INTRO: Line[] = [
  ["Lila", "You made it! Welcome to downtown Toronto! 🎉"],
  ["Lila", "The Starlings are playing the Starlight Social, and this year one lucky fan gets invited on stage."],
  ["Lila", "That fan is going to be YOU. Come say hi and I'll tell you the plan!"],
];

export const BRIEFS: Partial<Record<Stage, Line[]>> = {
  outfit: [
    ["Lila", "Step one: look the part. Sparkle Galleria is right across Yonge Street."],
    ["Lila", "You've got a budget and a dress code. Lots of things are on sale, so work out those prices carefully!"],
  ],
  viral: [
    ["Cam", "Whoa, great outfit. I'm Cam, and I make videos. Want to go viral?"],
    ["Cam", "I wrote the shot list in riddles, because where's the fun otherwise? Figure out each place AND the right order."],
    ["Cam", "Stand in a gold ring, point the camera at the landmark, and hit record. Your journal keeps the clues."],
  ],
  route: [
    ["Courier Max", "Perfect timing! I've got VIP bags for today's shows and my scooter has a flat."],
    ["Courier Max", "Deliver them in order, earliest show first. My notes are a bit jumbled, so you'll have to work out the times."],
    ["Courier Max", "For Richmond Hill and Whitby, catch the Lake Line at Union Station or drive from the Gardiner Expressway ramp. The subway kiosk across the street will zip you down to Union!"],
  ],
  tv: [
    ["Producer Juno", "Oh thank goodness, a fresh brain! I'm Juno, producer of Rooftop Rangers."],
    ["Producer Juno", "Biscuit the dog sat on my laptop. The broadcast schedule is scrambled and tonight's episode is all out of order!"],
    ["Producer Juno", "Help me fix both before we go live?"],
  ],
  pattern: [
    ["Grove host Wren", "Welcome to Lantern Grove. The Starlings practise their harmonies here."],
    ["Grove host Wren", "Watch the lanterns sing, then play the pattern back. Three rounds, and careful: the last one may have a twist."],
  ],
  rising: [
    ["Lila", "You're SO close. The Starlings' team checks one last thing: your followers."],
    ["Lila", "Time to grow your fan club! Everyone in town has gigs for you. Stylish outfits earn bonus followers, too."],
  ],
};

export const OUTROS: Record<MissionId, Line[]> = {
  outfit: [["Lila", "Iconic! 😍 Cam over by the big screens in Spark Square wants to film with you."]],
  viral: [["Cam", "It's blowing up! Also, Courier Max outside the Galleria says it's an emergency. A friendly one."]],
  route: [["Courier Max", "Every bag on time! Producer Juno at Channel Maple Studios, on Front Street near the Sky Needle, asked for you by name."]],
  tv: [["Producer Juno", "That's a wrap! Keep the Director's Jacket, you earned it."], ["Stage manager Dee", "Psst. To get backstage you'll need the door code. The clues are on three posters around downtown."]],
  backstage: [["Stage manager Dee", "Code accepted! One more test: the lantern challenge in Richmond Hill. Head north!"]],
  pattern: [["Grove host Wren", "Beautiful. The whole grove is glowing. Go tell Lila!"]],
  rising: [["Lila", "LOOK at those numbers! The Starlings just called. They want you on stage TONIGHT!"], ["Lila", "Get to Lakeside Arena. I'll be in the front row screaming. Supportively."]],
  finale: [["The Starlings", "Toronto, give it up for our newest star! 🌟"], ["Lila", "You did it! The city's yours now. Come find me for remix puzzles, or try the Grand City Tour!"]],
};
