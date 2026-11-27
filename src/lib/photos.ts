/**
 * Placeholder photography (Unsplash, free for commercial use under the Unsplash licence).
 * Images load from Unsplash's CDN at the size requested; every place that shows one falls
 * back to an illustration or initials if it can't load (e.g. offline).
 *
 * To go live with your own photos, put them in /public/images and point these at
 * '/images/your-file.jpg' instead.
 */
const u = (id: string, w: number, h?: number) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&q=70&w=${w}${h ? `&h=${h}` : ''}`;

export const photo = {
  // Insurance / asset heroes
  home: (w = 800) => u('1568605114967-8130f3a36994', w),         // house at dusk
  buildings: (w = 800) => u('1600585154340-be6161a56a0c', w),    // modern house exterior
  vehicle: (w = 800) => u('1519641471654-76ce0107ad1b', w),      // white SUV, wet road
  gadget: (w = 800) => u('1517336714731-489689fd1ca8', w),       // laptop
  geyser: (w = 800) => u('1607472586893-edb57bdc0e39', w),       // pipes / hot water

  // FIXA technician (round badge beside the main call-to-action)
  technician: (w = 240) => `${u('1621905252507-b35492cc74b4', w, w)}&crop=faces`,
};

/** Photo for each trade on the home-page service tiles. */
export const TRADE_PHOTO: Record<string, string> = {
  Plumber: u('1585704032915-c3400ca199e7', 360, 220),
  Electrician: u('1621905251189-08b45d6a269e', 360, 220),
  Mechanic: u('1486262715619-67b85e0b08d3', 360, 220),
  'Pool Services': u('1576013551627-0cc20b96c2a7', 360, 220),
  Security: u('1558002038-1055907df827', 360, 220),
  Solar: u('1509391366360-2e959784a276', 360, 220),
  Renovation: u('1504307651254-35680f356dfd', 360, 220),
  Printing: u('1562564055-71e051d33c19', 360, 220),
  Other: u('1619642751034-765dfdf7c58e', 360, 220),
};

/** Faces for the demo providers (demo mode only — real providers show their own photo or initials). */
export const DEMO_FACES: Record<string, string> = {
  SE: `${u('1522529599102-193c0d76b5b6', 160, 160)}&crop=faces`, // Sipho the Electrician
  JP: `${u('1507003211169-0a1dd7228f2d', 160, 160)}&crop=faces`, // Jason's Plumbing
  ME: `${u('1531123897727-8f129e1688ce', 160, 160)}&crop=faces`, // Maya Electrical
  MH: `${u('1506277886164-e25aa3f4ef7f', 160, 160)}&crop=faces`, // Mike the Handyman
};
