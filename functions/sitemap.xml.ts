// /sitemap.xml — the address crawlers try first, and the one robots.txt and
// llms.txt announce. Same document as /sitemap-dynamic.xml, which stays for
// crawlers that already know it.
export { onRequest } from './sitemap-dynamic.xml'
