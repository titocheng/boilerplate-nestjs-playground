import * as geoip from 'geoip-lite';

export class IpLocationHelper {
  private static cache = new Map<string, string>();
  private static readonly MAX_CACHE_SIZE = 1000;

  /**
   * Resolve IP address to location string (City, Country)
   * Returns cached result if available
   */
  static async resolve(ip: string): Promise<string | null> {
    if (!ip) return null;

    // Check cache first
    if (this.cache.has(ip)) {
      return this.cache.get(ip)!;
    }

    try {
      const geo = geoip.lookup(ip);
      
      if (!geo) {
        return null;
      }

      const location = geo.city 
        ? `${geo.city}, ${geo.country}` 
        : geo.country;

      // Add to cache with size limit
      if (this.cache.size >= this.MAX_CACHE_SIZE) {
        // Remove oldest entry (first entry)
        const firstKey = this.cache.keys().next().value;
        this.cache.delete(firstKey);
      }
      
      this.cache.set(ip, location);
      return location;
    } catch (error) {
      // Silently fail - logging should never break the app
      return null;
    }
  }

  /**
   * Clear the cache
   */
  static clearCache(): void {
    this.cache.clear();
  }
}

