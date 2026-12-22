/**
 * Never seen: an address that leads nowhere gets the page in "[locale]/missing". Without this file
 * the framework writes a 404 page of its own into every page of the site.
 */
export default function NotFound() {
  return null;
}
