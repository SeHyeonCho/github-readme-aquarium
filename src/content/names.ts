// English fish names. The Korean ones come with the art (assets/generated/species). The README uses the same names:
// test/unit/core.test.ts compares them, and fails when a new fish has no English name.
import { SPECIES as ART, EVENT_FISH } from '../assets/generated/species';

const EN: Record<string, string> = {
  goldfish: 'Goldfish', 'white-goldfish': 'White goldfish', 'black-goldfish': 'Black goldfish', 'neon-tetra': 'Neon tetra', guppy: 'Guppy', 'blue-guppy': 'Blue guppy',
  betta: 'Betta', 'sky-betta': 'Sky betta', clownfish: 'Clownfish', 'blue-tang': 'Blue tang', 'yellow-tang': 'Yellow tang', pufferfish: 'Pufferfish',
  discus: 'Discus', 'zebra-danio': 'Zebra danio', corydoras: 'Corydoras', catfish: 'Catfish', koi: 'Koi', 'golden-carp': 'Golden carp',
  medaka: 'Medaka', rasbora: 'Rasbora', platy: 'Platy', swordtail: 'Swordtail', 'baby-manta': 'Baby manta', 'little-shark': 'Small shark',
  lanternfish: 'Lanternfish', angelfish: 'Angelfish', 'golden-angel': 'Golden angelfish', jellyfish: 'Jellyfish', 'pink-jellyfish': 'Pink jellyfish', seahorse: 'Seahorse',
  crab: 'Crab', turtle: 'Turtle', anglerfish: 'Anglerfish', 'humpback-whale': 'Humpback whale', 'great-white': 'Great white shark', 'whale-shark': 'Whale shark',
  salmon: 'Salmon', 'cleaner-wrasse': 'Cleaner wrasse', 'flying-fish': 'Flying fish', sturgeon: 'Sturgeon', 'goby-buddy': 'Goby', 'red-sea-bream': 'Red sea bream',
  orca: 'Orca', 'ribbon-eel': 'Ribbon eel', 'little-shrimp': 'Shrimp', nautilus: 'Nautilus', 'hermit-crab': 'Hermit crab', 'firefly-squid': 'Firefly squid', oarfish: 'Oarfish',
  'royal-gramma': 'Royal gramma', piranha: 'Piranha', 'emperor-angelfish': 'Emperor angelfish', mandarinfish: 'Mandarinfish', 'clown-triggerfish': 'Clown triggerfish',
  'tree-lionfish': 'Tree lionfish', 'rudolph-seahorse': 'Rudolph seahorse', 'pouch-puffer': 'Pouch puffer',
};
export const FISH_NAME = {
  ko: new Map<string, string>([...ART, ...EVENT_FISH].map((s) => [s.id as string, s.ko as string])),
  en: new Map<string, string>(Object.entries(EN)),
};
