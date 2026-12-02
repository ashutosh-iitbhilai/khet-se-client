/** Google Maps links (open the app on phones): a place, and driving directions. */
type Point = { lat: number; lng: number };

export const googleMapsUrl = (to: Point) => `https://www.google.com/maps/search/?api=1&query=${to.lat},${to.lng}`;

export const googleDirectionsUrl = (from: Point, to: Point) =>
  `https://www.google.com/maps/dir/?api=1&origin=${from.lat},${from.lng}&destination=${to.lat},${to.lng}&travelmode=driving`;
