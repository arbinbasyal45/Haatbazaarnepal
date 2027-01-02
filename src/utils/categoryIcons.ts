/**
 * Pure category icon mapping and image-guardrail helpers.
 * Intentionally free of React and Supabase imports so it can be unit-tested in Node.
 */

export type CategoryIconKey =
  | 'shirt'
  | 'cpu'
  | 'smartphone'
  | 'laptop'
  | 'headphones'
  | 'camera'
  | 'tv'
  | 'watch'
  | 'footprints'
  | 'sparkles'
  | 'heart-pulse'
  | 'utensils'
  | 'sofa'
  | 'dumbbell'
  | 'book'
  | 'baby'
  | 'gamepad'
  | 'car'
  | 'shopping-basket'
  | 'palette'
  | 'gem'
  | 'shopping-bag'
  | 'music'
  | 'paw'
  | 'flower'
  | 'wrench'
  | 'package';

export interface CategoryIconInput {
  name?: string | null;
  slug?: string | null;
  iconName?: string | null;
}

/**
 * Legacy hardcoded Unsplash stock URLs that previously leaked into unrelated
 * category and product cards as defaults.
 */
const LEGACY_PLACEHOLDER_MARKERS = [
  'photo-1550009158-9ebf69173e03', // old default category electronics/headphones image
  'photo-1560343090-f0409e92791a', // old default product card stock shoe image
] as const;

export const CATEGORY_ICON_LABELS: Record<CategoryIconKey, string> = {
  shirt: 'Fashion & Clothing',
  cpu: 'Electronics',
  smartphone: 'Mobile Phones',
  laptop: 'Computers & Laptops',
  headphones: 'Audio & Headphones',
  camera: 'Cameras & Photography',
  tv: 'TV & Displays',
  watch: 'Watches',
  footprints: 'Shoes & Footwear',
  sparkles: 'Beauty & Personal Care',
  'heart-pulse': 'Health & Wellness',
  utensils: 'Home & Kitchen',
  sofa: 'Furniture',
  dumbbell: 'Sports & Fitness',
  book: 'Books & Education',
  baby: 'Baby & Kids',
  gamepad: 'Toys & Games',
  car: 'Vehicles & Accessories',
  'shopping-basket': 'Grocery & Organic Food',
  palette: 'Other Products & Crafts',
  gem: 'Jewelry & Ornaments',
  'shopping-bag': 'Bags & Luggage',
  music: 'Musical Instruments',
  paw: 'Pet Supplies',
  flower: 'Garden & Plants',
  wrench: 'Tools & Hardware',
  package: 'General Products',
};

const KNOWN_ICON_NAME_ALIASES: Record<string, CategoryIconKey> = {
  shirt: 'shirt',
  clothing: 'shirt',
  fashion: 'shirt',
  apparel: 'shirt',
  cpu: 'cpu',
  electronics: 'cpu',
  smartphone: 'smartphone',
  phone: 'smartphone',
  mobile: 'smartphone',
  laptop: 'laptop',
  computer: 'laptop',
  camera: 'camera',
  tv: 'tv',
  watch: 'watch',
  footprints: 'footprints',
  shoe: 'footprints',
  shoes: 'footprints',
  footwear: 'footprints',
  sparkles: 'sparkles',
  beauty: 'sparkles',
  'heart-pulse': 'heart-pulse',
  heartpulse: 'heart-pulse',
  health: 'heart-pulse',
  utensils: 'utensils',
  utensilscrossed: 'utensils',
  kitchen: 'utensils',
  home: 'utensils',
  sofa: 'sofa',
  furniture: 'sofa',
  dumbbell: 'dumbbell',
  sports: 'dumbbell',
  fitness: 'dumbbell',
  book: 'book',
  bookopen: 'book',
  books: 'book',
  education: 'book',
  baby: 'baby',
  gamepad: 'gamepad',
  gamepad2: 'gamepad',
  toys: 'gamepad',
  games: 'gamepad',
  car: 'car',
  vehicle: 'car',
  vehicles: 'car',
  'shopping-basket': 'shopping-basket',
  shoppingbasket: 'shopping-basket',
  grocery: 'shopping-basket',
  food: 'shopping-basket',
  palette: 'palette',
  crafts: 'palette',
  handicraft: 'palette',
  gem: 'gem',
  jewelry: 'gem',
  'shopping-bag': 'shopping-bag',
  shoppingbag: 'shopping-bag',
  bags: 'shopping-bag',
  music: 'music',
  paw: 'paw',
  pawprint: 'paw',
  pets: 'paw',
  flower: 'flower',
  flower2: 'flower',
  garden: 'flower',
  wrench: 'wrench',
  tools: 'wrench',
  package: 'package',
};

/**
 * Ordered matching rules using strict word boundaries so narrow sub-categories
 * match before broad parents and substrings never trigger false matches
 * (e.g. "car" never matches "Personal Care", "art" never matches "Smartphones").
 */
const CATEGORY_MATCH_RULES: ReadonlyArray<{ key: CategoryIconKey; pattern: RegExp }> = [
  // Specific electronics sub-categories first
  {
    key: 'smartphone',
    pattern: /\b(mobile|mobiles|smartphone|smartphones|phone|phones|iphone|android|tablet|tablets|ipad|telecom|sim)\b/i,
  },
  {
    key: 'laptop',
    pattern: /\b(computer|computers|laptop|laptops|desktop|desktops|macbook|pc|monitor|monitors|printer|printers|keyboard|keyboards|webcam|router)\b/i,
  },
  {
    key: 'headphones',
    pattern: /\b(headphone|headphones|headset|headsets|earphone|earphones|earbud|earbuds|audio|speaker|speakers|microphone|soundbar)\b/i,
  },
  {
    key: 'camera',
    pattern: /\b(camera|cameras|dslr|photography|lens|lenses|tripod|drone|drones)\b/i,
  },
  {
    key: 'tv',
    pattern: /\b(tv|tvs|television|televisions|projector|projectors|smart\s+tv)\b/i,
  },
  {
    key: 'watch',
    pattern: /\b(watch|watches|smartwatch|smartwatches|timepiece)\b/i,
  },

  // Vehicles & auto before generic "accessories"
  {
    key: 'car',
    pattern: /\b(vehicle|vehicles|automotive|auto|car|cars|bike|bikes|motorbike|motorcycle|motorcycles|scooter|scooters|ev|helmet|helmets|spare\s+parts|tire|tires|tyre|tyres)\b/i,
  },

  // Footwear before fashion/clothing
  {
    key: 'footprints',
    pattern: /\b(shoe|shoes|footwear|boot|boots|sneaker|sneakers|sandal|sandals|slipper|slippers|heel|heels|loafer|loafers|goldstar)\b/i,
  },

  // Fashion & Clothing (including traditional Nepali wear)
  {
    key: 'shirt',
    pattern: /\b(fashion|clothing|clothes|apparel|garment|garments|shirt|shirts|t-?shirt|t-?shirts|dress|dresses|kurta|kurtas|saree|sarees|sari|lehenga|dhaka|jacket|jackets|hoodie|hoodies|sweater|sweaters|jeans|trouser|trousers|pants|denim|scarf|scarves|shawl|shawls|pashmina|textile|textiles|menswear|womenswear|kidswear|wear|outfits?|tops?)\b/i,
  },

  // Jewelry & Bags
  {
    key: 'gem',
    pattern: /\b(jewelry|jewellery|necklace|necklaces|ring|rings|bracelet|bracelets|earring|earrings|bangle|bangles|pendant|gem|gems|ornaments?)\b/i,
  },
  {
    key: 'shopping-bag',
    pattern: /\b(bag|bags|backpack|backpacks|luggage|suitcase|wallet|wallets|purse|purses|handbag|handbags|tote|travel\s+gear)\b/i,
  },

  // Beauty & Health
  {
    key: 'sparkles',
    pattern: /\b(beauty|personal\s+care|cosmetic|cosmetics|skincare|skin\s+care|makeup|make-?up|hair\s*care|hair|perfume|perfumes|fragrance|salon|hygiene|grooming|lotion|serum|soap|shampoo|lipstick)\b/i,
  },
  {
    key: 'heart-pulse',
    pattern: /\b(health|healthcare|medical|pharmacy|medicine|medicines|supplement|supplements|vitamin|vitamins|wellness|first\s+aid|ayurveda|ayurvedic)\b/i,
  },

  // Furniture before Home & Kitchen
  {
    key: 'sofa',
    pattern: /\b(furniture|sofa|sofas|couch|couches|chair|chairs|table|tables|desk|desks|bed|beds|mattress|mattresses|wardrobe|wardrobes|cabinet|cabinets|bookshelf|shelf|shelves|almirah|dining\s+set)\b/i,
  },
  {
    key: 'utensils',
    pattern: /\b(kitchen|cookware|utensil|utensils|dining|home|household|appliance|appliances|blender|mixer|kettle|cooker|crockery|cutlery|bedding|curtain|curtains|lamp|lamps|decor|living)\b/i,
  },

  // Sports & Fitness
  {
    key: 'dumbbell',
    pattern: /\b(sport|sports|fitness|gym|exercise|workout|yoga|football|cricket|badminton|basketball|tennis|trekking|camping|hiking|cycling|outdoor|outdoors|athletic)\b/i,
  },

  // Books & Education
  {
    key: 'book',
    pattern: /\b(book|books|education|educational|stationery|stationary|notebook|notebooks|textbook|textbooks|novel|novels|study|school|college|office\s+supplies|diary|pens?|pencils?)\b/i,
  },

  // Baby & Toys/Games
  {
    key: 'gamepad',
    pattern: /\b(toy|toys|game|games|gaming|console|playstation|xbox|nintendo|board\s+game|puzzle|puzzles|doll|dolls|lego|action\s+figure|rc)\b/i,
  },
  {
    key: 'baby',
    pattern: /\b(baby|babies|infant|infants|newborn|toddler|diaper|diapers|stroller|nursery|kids?)\b/i,
  },

  // Grocery & Organic Food
  {
    key: 'shopping-basket',
    pattern: /\b(grocery|groceries|organic|food|foods|beverage|beverages|snack|snacks|tea|coffee|honey|spice|spices|masala|rice|grain|grains|dal|lentil|lentils|ghee|oil|dairy|fruit|fruits|vegetable|vegetables|dry\s+fruit|dry\s+fruits|nuts|bakery|drink|drinks)\b/i,
  },

  // Musical Instruments, Pets, Garden, Tools
  {
    key: 'music',
    pattern: /\b(music|musical|instrument|instruments|guitar|flute|bansuri|madal|tabla|singing\s+bowl|piano|ukulele|violin|drum|drums)\b/i,
  },
  {
    key: 'paw',
    pattern: /\b(pet|pets|dog|dogs|cat|cats|aquarium|pet\s+supplies|pet\s+food)\b/i,
  },
  {
    key: 'flower',
    pattern: /\b(garden|gardening|plant|plants|seed|seeds|flower|flowers|nursery|planter|planters|succulent|fertilizer)\b/i,
  },
  {
    key: 'wrench',
    pattern: /\b(tool|tools|hardware|repair|plumbing|industrial|drill|wrench|hammer|screwdriver|paint|construction)\b/i,
  },

  // Broad Electronics after all specific tech sub-categories
  {
    key: 'cpu',
    pattern: /\b(electronic|electronics|gadget|gadgets|tech|technology|device|devices|charger|chargers|cable|cables|adapter|adapters|power\s*bank|powerbank|circuit|component|electrical)\b/i,
  },

  // Crafts & Other Products (default bucket for "Other Products & Crafts")
  {
    key: 'palette',
    pattern: /\b(craft|crafts|handicraft|handicrafts|handmade|artisan|artisans|art|arts|pottery|thangka|statue|statues|sculpture|souvenir|souvenirs|gift|gifts|heritage|cultural|traditional|other\s+products|misc|miscellaneous|other)\b/i,
  },
];

export function isSafeImageUrl(url: string | undefined | null): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isLegacyPlaceholderImageUrl(url: string | undefined | null): boolean {
  if (!url) return false;
  const normalized = url.toLowerCase();
  return LEGACY_PLACEHOLDER_MARKERS.some((marker) => normalized.includes(marker));
}

/**
 * Returns a clean, usable product image URL or null when missing, invalid,
 * or matching a known legacy fallback stock photo.
 */
export function getUsableProductImageUrl(
  images?: ReadonlyArray<string | null | undefined> | null,
  preferredIndex = 0
): string | null {
  if (!Array.isArray(images) || images.length === 0) return null;
  const candidate = images[preferredIndex] ?? images[0];
  if (typeof candidate !== 'string') return null;
  const trimmed = candidate.trim();
  if (!isSafeImageUrl(trimmed)) return null;
  if (isLegacyPlaceholderImageUrl(trimmed)) return null;
  return trimmed;
}

/**
 * Resolves the canonical dark-outline Lucide icon key for any category or
 * sub-category. Always prioritizes the category name & slug over stale DB
 * iconName values, and never falls back to a headphone icon.
 */
export function resolveCategoryIconKey(category: CategoryIconInput): CategoryIconKey {
  const combined = `${category.name || ''} ${category.slug || ''}`
    .replace(/[-_/&]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (combined) {
    for (const rule of CATEGORY_MATCH_RULES) {
      if (rule.pattern.test(combined)) {
        return rule.key;
      }
    }
  }

  const rawIconName = String(category.iconName || '')
    .trim()
    .toLowerCase();

  if (rawIconName && rawIconName !== 'boxes' && rawIconName !== 'headphones') {
    const mapped = KNOWN_ICON_NAME_ALIASES[rawIconName];
    if (mapped) return mapped;
  }

  return 'package';
}
