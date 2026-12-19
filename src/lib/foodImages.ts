const RESTAURANT_IMAGES: Record<string, string> = {
  'rest-campus-spice': '/images/rest-campus-spice.jpg',
  'rest-bowl-republic': '/images/rest-bowl-republic.jpg',
  'rest-dakshin-express': '/images/rest-dakshin-express.jpg',
  'rest-wrap-stack': '/images/rest-wrap-stack.jpg',
};

export function getRestaurantImage(restaurantId: string): string {
  return RESTAURANT_IMAGES[restaurantId] ?? '/images/rest-campus-spice.jpg';
}

export function getCategoryImage(category: string): string {
  const c = category.toLowerCase();
  if (c.includes('bowl') || c.includes('asian') || c.includes('noodle')) {
    return '/images/rest-bowl-republic.jpg';
  }
  if (c.includes('dosa') || c.includes('idli') || c.includes('tiffin') || c.includes('south')) {
    return '/images/rest-dakshin-express.jpg';
  }
  if (c.includes('roll') || c.includes('wrap') || c.includes('sandwich') || c.includes('beverage')) {
    return '/images/rest-wrap-stack.jpg';
  }
  return '/images/rest-campus-spice.jpg';
}
